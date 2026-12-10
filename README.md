# SkyPath

[![CI](https://github.com/dhruvpatel1706/skypath/actions/workflows/ci.yml/badge.svg)](https://github.com/dhruvpatel1706/skypath/actions/workflows/ci.yml)

A flight connection search. Enter an origin, a destination and a date, and it lists every valid itinerary in `flights.json` with up to two stops, shortest trip first.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshot-dark.png">
  <img src="docs/screenshot-light.png" alt="Search results for San Francisco to Tokyo, with two nonstop flights and a connection through Los Angeles" width="820">
</picture>

## Run it

```bash
git clone https://github.com/dhruvpatel1706/skypath.git
cd skypath
docker-compose up
```

Then open http://localhost:3000. The first build takes a minute or two. `docker compose up` works the same way if you have the newer plugin.

- App: http://localhost:3000
- API: http://localhost:8000/api/search?origin=JFK&destination=LAX&date=2024-03-15
- API docs: http://localhost:8000/api/docs

All but two of the flights in the file leave on 2024-03-15, so the date field starts there.

If port 3000 or 8000 is already taken on your machine, pick others:

```bash
FRONTEND_PORT=3001 BACKEND_PORT=8001 docker-compose up
```

## The six test cases

All searched on 2024-03-15.

| Search | Result |
| --- | --- |
| JFK&nbsp;to&nbsp;LAX | 27 itineraries: 3 nonstop, 14 with one stop, 10 with two. |
| SFO&nbsp;to&nbsp;NRT | 6 itineraries. One of them, SP998 then SP500, connects in Los Angeles with exactly 90 minutes, which is the international minimum. |
| BOS&nbsp;to&nbsp;SEA | 13 itineraries and no nonstop. The shortest is 10h 30m through Denver. |
| JFK&nbsp;to&nbsp;JFK | The form stops it. Sent straight to the API, it comes back as a 422 with the code `same_origin_and_destination`. |
| XXX&nbsp;to&nbsp;LAX | The form says XXX isn't in the schedule, under the origin field. Sent straight to the API, it is a 422 with the code `unknown_airport`. |
| SYD&nbsp;to&nbsp;LAX | 2 nonstops. SP540 leaves Sydney at 9:00 AM and lands in Los Angeles at 6:00 AM the same day, 15 hours later. The result card says why. |

The other half of the SFO to NRT case shows up on DEN to NRT. SP210 lands in Los Angeles 45 minutes before SP500 leaves for Tokyo. That would be enough for a domestic connection, but SP500 is an international flight, so the pair is rejected.

With the stack running, `python3 scripts/smoke_test.py` runs these six searches through the nginx proxy and checks the answers.

## How it's built

```
backend/app/
  dataset.py     loads and validates flights.json, records what it fixed or skipped
  localtime.py   airport clock time to UTC
  models.py      Airport, Flight, Layover, Itinerary
  rules.py       layover limits, domestic vs international
  network.py     flights indexed by origin and sorted by departure
  search.py      the itinerary search
  api/           routes, response models, error handling
  main.py        loads the file at startup and wires the app together
frontend/src/
  api/           fetch client and response types
  lib/           time formatting, validation, sorting (no React in here)
  hooks/         loading the schedule, running a search
  components/    form, airport field, sort menu, result cards
frontend/e2e/    browser tests
scripts/         smoke test for the six cases above
```

The backend is FastAPI on Python 3.14. The frontend is React and TypeScript, built with Vite and styled with Tailwind. In Docker, nginx serves the built frontend and proxies `/api` to the backend, so the browser only ever talks to one origin and there is no CORS setup.

### Time

Every time in the file is local to its airport and has no offset. I convert each one to UTC once, when the file loads, and do all the arithmetic there: flight durations, layovers and total travel time. Local time is used in two places. It decides which flights depart on the date you searched, and it is what the page shows.

Python makes this easy to get wrong. Subtracting two aware datetimes that share a `tzinfo` ignores the offset, so a layover worked out from local times is an hour off whenever it spans a clock change. `test_rules.py` has a test for exactly that. In UTC the problem goes away, and so does the date line case. SYD to LAX "arriving before it leaves" is two instants 15 hours apart.

The API sends times back as ISO strings with the airport's offset, for example `2024-03-15T21:00:00+11:00`. The frontend reads the clock time straight out of that string. Passing it through `new Date()` would shift it into the viewer's time zone.

### Search

Flights are grouped by origin airport and sorted by UTC departure. For a flight that has just landed, the candidates for the next leg are the departures from that airport between 45 minutes and 6 hours later. A binary search finds that window, and each candidate then gets the exact check, 45 or 90 minutes depending on the connection.

The search itself is a depth-first walk, at most three flights deep. An itinerary never visits the same airport twice, and a branch is dropped as soon as the destination can't be reached with the flights it has left. Those hop counts come from one breadth-first pass per destination when the file loads.

I enumerate because the brief asks for every valid itinerary, and a shortest-path algorithm would only give the best one. The stop limit and the 6-hour cap keep the walk small. JFK to LAX takes under a tenth of a millisecond, and all 600 airport pairs together take about 13 ms on my laptop.

### Connection rules

The limits live in one small dataclass in `rules.py`. The search asks it whether two flights can connect and doesn't know the numbers itself.

- A layover has to be at least 45 minutes for a domestic connection and 90 for an international one, and no longer than 6 hours. All three limits are inclusive.
- A connection is domestic when both flights are domestic, which means all four airports are in the same country. SFO to LAX to NRT is an international connection at LAX even though the first leg stays in the US.
- The next flight has to leave from the airport the last one landed at.

The file has 41 pairs of flights that meet at an airport 45 to 89 minutes apart with a border crossing on one side or the other. Those are the pairs a 45-minute rule applied everywhere would let through.

### Bad data

`flights.json` has a few records that look planted. The loader checks every record and keeps a list of what it did.

- SP995 departs from `JKF`, which isn't an airport in the file. It is almost certainly JFK with two letters swapped. I skip it anyway, because guessing would put a flight on sale that may not exist. The log line says which airport it resembles.
- SP996 and SP998 carry their price as text (`"99"` and `"95.00"`). There is only one way to read those, so they are converted and noted.

That list is logged at startup, served at `/api/dataset` and shown at the bottom of the page. Other problems get the same treatment: a missing field, a time that doesn't parse, an arrival that isn't after the departure, a price that isn't positive, a duplicate. If the file is missing or isn't valid JSON, the server refuses to start instead of serving an empty schedule.

### API

| Endpoint | Returns |
| --- | --- |
| `GET /api/search?origin=JFK&destination=LAX&date=2024-03-15` | Itineraries, shortest first |
| `GET /api/airports` | Airports, for the form's suggestions |
| `GET /api/dataset` | Counts, the date range and the load report |
| `GET /api/health` | Used by the compose health check |

Each itinerary has its segments, the layovers between them, the total minutes and the total price. Ties on travel time go to the lower price and then the earlier departure, so the order is the same on every request.

Every error has the same shape:

```json
{
  "error": {
    "code": "unknown_airport",
    "message": "No airport with the code XXX is in the schedule.",
    "field": "origin"
  }
}
```

Validation problems return 422 and name the field. That is how the form knows where to put the message.

### Frontend

- The airport fields are comboboxes that work from the keyboard. They still accept free text, so you can type a code that isn't in the list and see how it's handled.
- The form validates before sending, using the same rules as the API. Errors appear under the field and focus moves to the first one.
- The search is kept in the URL. A result can be linked or reloaded, and the back button returns to the previous search.
- Each result shows its segments with local times, the UTC offset, a `+1` when the date changes, and the layovers with their type.
- There are loading, empty and error states. The empty state says so when the date is outside the schedule, and the error state has a retry.
- Sorting and the stop filter run in the browser on the list that came back.
- It follows the system light or dark setting and works down to phone width.

I didn't add a state or data-fetching library. There are three endpoints and one screen, and a small hook that ignores stale responses covers it.

## Assumptions

Where the brief left room, this is what I chose.

- The date is the local departure date of the first flight at the origin. A later leg can leave the next day as long as the layover rules hold.
- The layover limits are inclusive, so a layover of exactly 45, 90 or 360 minutes is valid.
- An itinerary doesn't pass through the same airport twice, and doesn't touch the destination before its last flight.
- The same airport as origin and destination is a validation error.
- Prices are in US dollars, since the file doesn't name a currency. The total is the sum of the segments.

## Tradeoffs

- Everything is in memory. 303 flights load in a few milliseconds and never change, so a database would be one more moving part with nothing to show for it. A real schedule would need one.
- The API returns every itinerary, with no pagination. The largest result in this file is 27. With real data I would cap the list and rank it on the server.
- Sorting and filtering happen in the browser, which is instant at this size and stops working the day the server paginates.
- The response models in Python and the TypeScript types are kept in sync by hand. Generating the TypeScript from the OpenAPI schema would fix that.
- The date field is the browser's own. It is accessible and uses the phone's picker, but it looks a little different in each browser.
- Times and prices are formatted for US English only.
- Validation errors are 422, where some APIs use 400. FastAPI already returns 422 for a missing parameter, and I wanted one status for every kind of bad input.

## With more time

- Generate the frontend types from the OpenAPI schema.
- Hide or push down an itinerary when another one is both faster and cheaper.
- Minimum connection times per airport. A real international arrival needs time for immigration, which a flat 90 minutes only approximates.
- A schedule that repeats by day of the week, so any date can be searched.
- Request IDs, structured logs, and a cache keyed on origin, destination and date.
- A date picker that only offers the days that have flights.

## Tests

```bash
cd backend && uv sync && uv run pytest      # 141 tests
cd frontend && npm install && npm test      # 88 tests
```

The backend test I lean on most is in `test_search.py`. `tests/oracle.py` is a second search, written straight from the brief with no index and no pruning, reading the raw JSON on its own. The real search has to agree with it for every pair of airports on four dates, which comes to 2,482 itineraries. The other backend tests cover time conversion, including the daylight saving edges, the loader, the rules at their limits, and the HTTP layer.

The frontend tests render the whole app against a fake API. They cover validation, the loading, empty and error states, picking an airport from the keyboard, sorting and filtering, overlapping searches and the back button.

The tests in `frontend/e2e` drive the real page through the six searches in Chromium, Firefox and WebKit, and once more at phone size. They need the stack to be up:

```bash
docker-compose up -d
cd frontend && npm install && npx playwright install && npm run test:e2e
```

CI runs all of it on every push: lint, type checks and unit tests for both halves, then `docker compose up`, the smoke test and the browser tests against the containers. The container job runs on x86 and on arm64, which is what Docker uses on an Apple Silicon Mac.

## Running without Docker

You need [uv](https://docs.astral.sh/uv/), which fetches Python 3.14 if you don't have it, and Node 24 (22.22 or later also works).

```bash
cd backend && uv sync && uv run uvicorn app.main:app --reload
cd frontend && npm install && npm run dev
```

The dev server runs on http://localhost:5173 and proxies `/api` to port 8000.
