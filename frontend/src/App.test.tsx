import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import App from "./App";
import type { SearchResponse } from "./api/types";
import {
  AIRPORTS,
  DATASET,
  DATE_LINE,
  DIRECT,
  LAX,
  ONE_STOP,
  SYD,
  itinerary,
  searchResponse,
  segment,
} from "./test/fixtures";

type SearchHandler = (params: URLSearchParams) => Response | Promise<Response>;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

// Fakes the three endpoints. Returns the query strings of the searches it was asked for.
function mockApi(search: SearchHandler, options: { schedule?: boolean } = {}): string[] {
  const searches: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input), "http://localhost");
      if (url.pathname === "/api/search") {
        searches.push(url.search);
        return search(url.searchParams);
      }
      if (options.schedule === false) return json({}, 503);
      if (url.pathname === "/api/airports") return json({ airports: AIRPORTS });
      if (url.pathname === "/api/dataset") return json(DATASET);
      return json({ error: { code: "not_found", message: "Not Found", field: null } }, 404);
    }),
  );
  return searches;
}

const found = (response: SearchResponse) => () => json(response);
const origin = () => screen.getByRole("combobox", { name: "From" });
const destination = () => screen.getByRole("combobox", { name: "To" });
const date = () => screen.getByLabelText("Departure date");
const submit = () => screen.getByRole("button", { name: /^Search(ing…)?$/ });

async function renderApp() {
  const user = userEvent.setup();
  render(<App />);
  await screen.findByText(/^Schedule data:/);
  return user;
}

describe("searching", () => {
  it("lists the itineraries the API returns", async () => {
    const searches = mockApi(found(searchResponse([DIRECT, ONE_STOP])));
    const user = await renderApp();

    expect(date()).toHaveValue("2024-03-15");
    await user.type(origin(), "jfk");
    await user.type(destination(), "lax");
    await user.click(submit());

    expect(
      await screen.findByRole("heading", {
        name: "2 itineraries from New York (JFK) to Los Angeles (LAX)",
      }),
    ).toBeInTheDocument();
    expect(searches).toEqual(["?origin=JFK&destination=LAX&date=2024-03-15"]);
    expect(window.location.search).toBe("?origin=JFK&destination=LAX&date=2024-03-15");
    expect(origin()).toHaveValue("JFK");

    const cards = screen.getAllByRole("article");
    expect(cards).toHaveLength(2);
    expect(within(cards[0]!).getByText("$299")).toBeInTheDocument();
    expect(within(cards[1]!).getByText("45m layover")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("2 itineraries found.");
  });

  it("shows a loading state until the answer arrives", async () => {
    const answer = deferred<Response>();
    mockApi(() => answer.promise);
    const user = await renderApp();

    await user.type(origin(), "JFK");
    await user.type(destination(), "LAX");
    await user.click(submit());

    expect(screen.getByRole("button", { name: "Searching…" })).toHaveAttribute("aria-busy", "true");
    expect(screen.getByRole("status")).toHaveTextContent("Searching for itineraries.");
    expect(screen.getByRole("region", { name: "Search results" })).toHaveAttribute(
      "aria-busy",
      "true",
    );

    answer.resolve(json(searchResponse([DIRECT])));
    expect(await screen.findByRole("article")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Search" })).toBeInTheDocument();
  });

  it("runs the search held in the address bar", async () => {
    window.history.replaceState(null, "", "/?origin=syd&destination=LAX&date=2024-03-15");
    const searches = mockApi(found(searchResponse([DATE_LINE], { origin: SYD, destination: LAX })));
    await renderApp();

    expect(
      await screen.findByRole("heading", {
        name: "1 itinerary from Sydney (SYD) to Los Angeles (LAX)",
      }),
    ).toBeInTheDocument();
    expect(searches).toEqual(["?origin=SYD&destination=LAX&date=2024-03-15"]);
    expect(origin()).toHaveValue("SYD");
    expect(destination()).toHaveValue("LAX");
    expect(screen.getByText(/Lands earlier on the local clock/)).toBeInTheDocument();
  });

  it("starts a search from an example route", async () => {
    const searches = mockApi(found(searchResponse([DIRECT])));
    const user = await renderApp();

    await user.click(screen.getByRole("button", { name: /BOS to SEA/ }));

    expect(await screen.findByRole("article")).toBeInTheDocument();
    expect(searches).toEqual(["?origin=BOS&destination=SEA&date=2024-03-15"]);
    expect(origin()).toHaveValue("BOS");
  });

  it("shows only the latest answer when two searches overlap", async () => {
    const slow = deferred<Response>();
    const searches = mockApi((params) =>
      params.get("destination") === "LAX" ? slow.promise : json(searchResponse([ONE_STOP])),
    );
    const user = await renderApp();

    await user.type(origin(), "JFK");
    await user.type(destination(), "LAX");
    await user.click(submit());
    await user.clear(destination());
    await user.type(destination(), "ORD");
    await user.click(submit());
    expect(await screen.findByText("45m layover")).toBeInTheDocument();

    slow.resolve(json(searchResponse([DIRECT])));
    await waitFor(() => expect(searches).toHaveLength(2));
    await new Promise((done) => setTimeout(done, 0));

    expect(screen.getAllByRole("article")).toHaveLength(1);
    expect(screen.getByText("45m layover")).toBeInTheDocument();
  });

  it("goes back to the previous search with the browser's back button", async () => {
    const searches = mockApi((params) =>
      json(searchResponse(params.get("destination") === "LAX" ? [DIRECT] : [ONE_STOP])),
    );
    const user = await renderApp();

    await user.type(origin(), "JFK");
    await user.type(destination(), "LAX");
    await user.click(submit());
    await screen.findByText("$299");
    await user.clear(destination());
    await user.type(destination(), "ORD");
    await user.click(submit());
    await screen.findByText("$414");

    window.history.back();

    expect(await screen.findByText("$299")).toBeInTheDocument();
    expect(destination()).toHaveValue("LAX");
    expect(searches.at(-1)).toBe("?origin=JFK&destination=LAX&date=2024-03-15");
  });
});

describe("validation", () => {
  it("asks for missing fields without calling the API", async () => {
    const searches = mockApi(found(searchResponse([DIRECT])));
    const user = await renderApp();

    await user.click(submit());

    expect(screen.getByText("Enter where you're flying from.")).toBeInTheDocument();
    expect(screen.getByText("Enter where you're flying to.")).toBeInTheDocument();
    expect(origin()).toHaveFocus();
    expect(origin()).toBeInvalid();
    expect(origin()).toHaveAccessibleDescription("Enter where you're flying from.");
    expect(searches).toEqual([]);
  });

  it("rejects an airport that is not in the schedule", async () => {
    const searches = mockApi(found(searchResponse([DIRECT])));
    const user = await renderApp();

    await user.type(origin(), "XXX");
    await user.type(destination(), "LAX");
    await user.click(submit());

    expect(
      screen.getByText("XXX isn't in the schedule. Pick an airport from the list."),
    ).toBeInTheDocument();
    expect(origin()).toHaveFocus();
    expect(searches).toEqual([]);
  });

  it("rejects the same airport at both ends", async () => {
    const searches = mockApi(found(searchResponse([DIRECT])));
    const user = await renderApp();

    await user.type(origin(), "JFK");
    await user.type(destination(), "JFK");
    await user.click(submit());

    expect(
      screen.getByText("Origin and destination need to be different airports."),
    ).toBeInTheDocument();
    expect(destination()).toHaveFocus();
    expect(searches).toEqual([]);
  });

  it("asks for a date when it has been cleared", async () => {
    const searches = mockApi(found(searchResponse([DIRECT])));
    const user = await renderApp();

    await user.type(origin(), "JFK");
    await user.type(destination(), "LAX");
    fireEvent.change(date(), { target: { value: "" } });
    await user.click(submit());

    expect(screen.getByText("Choose a departure date.")).toBeInTheDocument();
    expect(date()).toHaveFocus();
    expect(searches).toEqual([]);
  });

  it("clears a field's error as soon as the field is edited", async () => {
    mockApi(found(searchResponse([DIRECT])));
    const user = await renderApp();

    await user.click(submit());
    await user.type(origin(), "J");

    expect(screen.queryByText("Enter where you're flying from.")).not.toBeInTheDocument();
    expect(screen.getByText("Enter where you're flying to.")).toBeInTheDocument();
  });

  it("puts a rejection from the server on the field it names", async () => {
    const searches = mockApi(
      () =>
        json(
          {
            error: {
              code: "unknown_airport",
              message: "No airport with the code XXX is in the schedule.",
              field: "origin",
            },
          },
          422,
        ),
      { schedule: false },
    );
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText(/airport list didn't load/);

    await user.type(origin(), "XXX");
    await user.type(destination(), "LAX");
    fireEvent.change(date(), { target: { value: "2024-03-15" } });
    await user.click(submit());

    expect(
      await screen.findByText("No airport with the code XXX is in the schedule."),
    ).toBeInTheDocument();
    expect(origin()).toBeInvalid();
    expect(
      screen.getByRole("heading", { name: "Check the highlighted field" }),
    ).toBeInTheDocument();
    expect(searches).toHaveLength(1);

    await user.clear(origin());
    await user.type(origin(), "JFK");
    expect(
      screen.queryByText("No airport with the code XXX is in the schedule."),
    ).not.toBeInTheDocument();
  });
});

describe("empty and failed searches", () => {
  it("says so when nothing is found and offers a date the schedule covers", async () => {
    const searches = mockApi((params) =>
      json(
        searchResponse(params.get("date") === "2024-03-15" ? [DIRECT] : [], {
          date: params.get("date") ?? "",
        }),
      ),
    );
    const user = await renderApp();

    await user.type(origin(), "JFK");
    await user.type(destination(), "LAX");
    fireEvent.change(date(), { target: { value: "2024-03-20" } });
    await user.click(submit());

    expect(
      await screen.findByRole("heading", { name: "No itineraries found" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Nothing in the schedule gets from New York \(JFK\) to Los Angeles \(LAX\)/),
    ).toHaveTextContent("on Wed, Mar 20, 2024");
    expect(
      screen.getByText("The schedule only has departures from Mar 15 to Mar 16, 2024."),
    ).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("No itineraries found.");

    await user.click(screen.getByRole("button", { name: "Search Fri, Mar 15 instead" }));

    expect(await screen.findByRole("article")).toBeInTheDocument();
    expect(date()).toHaveValue("2024-03-15");
    expect(searches.at(-1)).toBe("?origin=JFK&destination=LAX&date=2024-03-15");
  });

  it("does not suggest another date when the searched date is inside the schedule", async () => {
    mockApi(found(searchResponse([])));
    const user = await renderApp();

    await user.type(origin(), "JFK");
    await user.type(destination(), "LAX");
    await user.click(submit());

    expect(
      await screen.findByRole("heading", { name: "No itineraries found" }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/only has departures/)).not.toBeInTheDocument();
  });

  it("explains a network failure and retries on request", async () => {
    let attempts = 0;
    mockApi(() => {
      attempts += 1;
      if (attempts === 1) throw new TypeError("Failed to fetch");
      return json(searchResponse([DIRECT]));
    });
    const user = await renderApp();

    await user.type(origin(), "JFK");
    await user.type(destination(), "LAX");
    await user.click(submit());

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("We couldn't complete that search");
    expect(alert).toHaveTextContent("We couldn't reach the flight search service.");

    await user.click(within(alert).getByRole("button", { name: "Try again" }));

    expect(await screen.findByRole("article")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(attempts).toBe(2);
  });

  it("shows the server's own message for a server error", async () => {
    mockApi(() =>
      json(
        {
          error: {
            code: "internal_error",
            message: "Something went wrong on our side. Please try again.",
            field: null,
          },
        },
        500,
      ),
    );
    const user = await renderApp();

    await user.type(origin(), "JFK");
    await user.type(destination(), "LAX");
    await user.click(submit());

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Something went wrong on our side. Please try again.",
    );
  });

  it("copes with an error response that is not JSON", async () => {
    mockApi(() => new Response("<html>Bad Gateway</html>", { status: 502 }));
    const user = await renderApp();

    await user.type(origin(), "JFK");
    await user.type(destination(), "LAX");
    await user.click(submit());

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The flight search service returned an error (HTTP 502).",
    );
  });
});

describe("sorting and filtering", () => {
  const cheapOneStop = itinerary(
    [
      segment({ flightNumber: "SP210", destination: AIRPORTS[4]!, price: 100 }),
      segment({ flightNumber: "SP220", origin: AIRPORTS[4]!, price: 120 }),
    ],
    [{ airport: AIRPORTS[4]!, durationMinutes: 60, type: "domestic" }],
  );
  const ids = () =>
    screen
      .getAllByRole("article")
      .map((card) => within(card).getAllByText(/^SP\d+$/)[0]!.textContent);

  it("filters by number of stops and disables counts of zero", async () => {
    mockApi(found(searchResponse([DIRECT, ONE_STOP, cheapOneStop])));
    const user = await renderApp();
    await user.click(screen.getByRole("button", { name: /JFK to LAX/ }));
    await screen.findAllByRole("article");

    expect(screen.getByRole("radio", { name: "All 3" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "2 stops 0" })).toBeDisabled();

    await user.click(screen.getByRole("radio", { name: "Nonstop 1" }));
    expect(ids()).toEqual(["SP101"]);

    await user.click(screen.getByRole("radio", { name: "1 stop 2" }));
    expect(ids()).toEqual(["SP110", "SP210"]);
  });

  it("re-sorts by price and by departure time", async () => {
    mockApi(found(searchResponse([DIRECT, ONE_STOP, cheapOneStop])));
    const user = await renderApp();
    await user.click(screen.getByRole("button", { name: /JFK to LAX/ }));
    await screen.findAllByRole("article");
    expect(ids()).toEqual(["SP101", "SP110", "SP210"]);

    const sort = screen.getByRole("combobox", { name: "Sort by" });
    expect(sort).toHaveTextContent("Shortest trip");

    await user.click(sort);
    await user.click(screen.getByRole("option", { name: "Lowest price" }));
    expect(ids()).toEqual(["SP210", "SP101", "SP110"]);
    expect(sort).toHaveTextContent("Lowest price");
    expect(sort).toHaveAttribute("aria-expanded", "false");

    sort.focus();
    await user.keyboard("{ArrowDown}{ArrowDown}{Enter}");
    expect(ids()).toEqual(["SP110", "SP101", "SP210"]);
    expect(sort).toHaveTextContent("Earliest departure");

    await user.keyboard("{Enter}{Home}{Escape}");
    expect(sort).toHaveTextContent("Earliest departure");
    expect(sort).toHaveAttribute("aria-expanded", "false");
  });
});

describe("airport suggestions", () => {
  it("picks an airport with the keyboard", async () => {
    mockApi(found(searchResponse([DIRECT])));
    const user = await renderApp();

    await user.type(origin(), "new");
    const options = screen.getAllByRole("option");
    expect(options).toHaveLength(1);
    expect(options[0]).toHaveTextContent("JFKNew YorkJohn F. Kennedy InternationalUS");
    expect(origin()).toHaveAttribute("aria-expanded", "true");

    await user.keyboard("{ArrowDown}");
    expect(options[0]).toHaveAttribute("aria-selected", "true");
    expect(origin()).toHaveAttribute("aria-activedescendant", options[0]!.id);

    await user.keyboard("{Enter}");
    expect(origin()).toHaveValue("JFK");
    expect(origin()).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByText("New York · John F. Kennedy International")).toBeInTheDocument();
  });

  it("picks an airport with the mouse and closes on Escape", async () => {
    mockApi(found(searchResponse([DIRECT])));
    const user = await renderApp();

    await user.type(destination(), "l");
    expect(screen.getAllByRole("option").map((option) => option.id.slice(-3))).toEqual([
      "LAX",
      "LHR",
    ]);
    await user.keyboard("{Escape}");
    expect(screen.queryAllByRole("option")).toHaveLength(0);

    await user.click(destination());
    await user.click(screen.getByRole("option", { name: /LHR/ }));
    expect(destination()).toHaveValue("LHR");
  });

  it("swaps the two airports", async () => {
    mockApi(found(searchResponse([DIRECT])));
    const user = await renderApp();

    await user.type(origin(), "JFK");
    await user.type(destination(), "LAX");
    await user.click(screen.getByRole("button", { name: "Swap origin and destination" }));

    expect(origin()).toHaveValue("LAX");
    expect(destination()).toHaveValue("JFK");
  });
});

describe("schedule details", () => {
  it("lists what the server fixed or skipped while loading the file", async () => {
    mockApi(found(searchResponse([DIRECT])));
    await renderApp();

    expect(
      screen.getByText(
        "Schedule data: 302 flights between 25 airports. 2 notes from loading the file.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Skipped flight SP995: unknown origin airport 'JKF' (same letters as JFK)"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Kept flight SP996: price was the text '99', read as 99.00"),
    ).toBeInTheDocument();
  });

  it("still lets you search by code when the airport list fails to load", async () => {
    const searches = mockApi(found(searchResponse([DIRECT])), { schedule: false });
    const user = userEvent.setup();
    render(<App />);

    expect(await screen.findByText(/airport list didn't load/)).toBeInTheDocument();
    expect(date()).toHaveValue("");

    await user.type(origin(), "JFK");
    await user.type(destination(), "LAX");
    fireEvent.change(date(), { target: { value: "2024-03-15" } });
    await user.click(submit());

    expect(await screen.findByRole("article")).toBeInTheDocument();
    expect(searches).toEqual(["?origin=JFK&destination=LAX&date=2024-03-15"]);
  });
});
