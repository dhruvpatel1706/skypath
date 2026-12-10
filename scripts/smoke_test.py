#!/usr/bin/env python3
"""Run the six searches from the brief against a running stack.

    python3 scripts/smoke_test.py [base URL]

The base URL defaults to http://localhost:3000, which goes through the nginx
proxy and so covers both containers. Needs nothing beyond the standard library.
"""

import json
import sys
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime

DATE = "2024-03-15"


def get(base, path, **params):
    url = base + path
    if params:
        url += "?" + urllib.parse.urlencode(params)
    try:
        with urllib.request.urlopen(url, timeout=10) as response:
            return response.status, response.read()
    except urllib.error.HTTPError as error:
        return error.code, error.read()


def search(base, origin, destination):
    status, body = get(base, "/api/search", origin=origin, destination=destination, date=DATE)
    return status, json.loads(body)


def itineraries(base, origin, destination):
    status, body = search(base, origin, destination)
    assert status == 200, f"expected 200, got {status}: {body}"
    return body["itineraries"]


def jfk_to_lax(base):
    trips = itineraries(base, "JFK", "LAX")
    stops = sorted({trip["stops"] for trip in trips})
    assert stops == [0, 1, 2], f"expected nonstop, one-stop and two-stop options, got {stops}"
    durations = [trip["totalDurationMinutes"] for trip in trips]
    assert durations == sorted(durations), "itineraries are not sorted by travel time"
    return f"{len(trips)} itineraries, shortest first, with 0, 1 and 2 stops"


def sfo_to_nrt(base):
    trips = itineraries(base, "SFO", "NRT")
    layovers = [layover for trip in trips for layover in trip["layovers"]]
    for layover in layovers:
        minimum = 90 if layover["type"] == "international" else 45
        waited = layover["durationMinutes"]
        assert minimum <= waited <= 360, f"{waited} minute {layover['type']} layover"
    international = [item for item in layovers if item["type"] == "international"]
    assert international, "expected at least one international connection"
    shortest = min(item["durationMinutes"] for item in international)
    return f"{len(trips)} itineraries, shortest international layover {shortest} min"


def bos_to_sea(base):
    trips = itineraries(base, "BOS", "SEA")
    assert trips, "expected connecting itineraries"
    assert all(trip["stops"] > 0 for trip in trips), "there should be no nonstop flight"
    return f"{len(trips)} itineraries, all with connections"


def same_airport(base):
    status, body = search(base, "JFK", "JFK")
    assert status == 422, f"expected 422, got {status}"
    assert body["error"]["code"] == "same_origin_and_destination", body
    return body["error"]["message"]


def unknown_airport(base):
    status, body = search(base, "XXX", "LAX")
    assert status == 422, f"expected 422, got {status}"
    assert body["error"]["code"] == "unknown_airport", body
    assert body["error"]["field"] == "origin", body
    return body["error"]["message"]


def syd_to_lax(base):
    trips = itineraries(base, "SYD", "LAX")
    assert trips, "expected at least one itinerary"
    for trip in trips:
        departs, arrives = trip["departureTime"], trip["arrivalTime"]
        assert arrives[:19] < departs[:19], f"{trip['id']} should land earlier on the local clock"
        elapsed = datetime.fromisoformat(arrives) - datetime.fromisoformat(departs)
        assert elapsed.total_seconds() / 60 == trip["totalDurationMinutes"], trip["id"]
    hours = trips[0]["totalDurationMinutes"] / 60
    return f"lands earlier on the local clock, after {hours:g} hours in the air"


def frontend(base):
    status, body = get(base, "/")
    assert status == 200, f"expected 200, got {status}"
    assert b'id="root"' in body, "the page is not the built frontend"
    return "serves the app"


def trailing_slash(base):
    # The API answers /api/search/ with a redirect. Following it only works when
    # the proxy passed the original host and port along.
    status, _ = get(base, "/api/search/", origin="JFK", destination="LAX", date=DATE)
    assert status == 200, f"expected 200 after the redirect, got {status}"
    return "a redirect from the API comes back through the same port"


CHECKS = [
    ("JFK to LAX", jfk_to_lax),
    ("SFO to NRT", sfo_to_nrt),
    ("BOS to SEA", bos_to_sea),
    ("JFK to JFK", same_airport),
    ("XXX to LAX", unknown_airport),
    ("SYD to LAX", syd_to_lax),
    ("Frontend", frontend),
    ("Proxy", trailing_slash),
]


def main():
    base = (sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3000").rstrip("/")
    failed = 0
    for name, check in CHECKS:
        try:
            print(f"ok    {name}: {check(base)}")
        except (AssertionError, KeyError, ValueError, OSError) as problem:
            failed += 1
            print(f"FAIL  {name}: {problem}")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
