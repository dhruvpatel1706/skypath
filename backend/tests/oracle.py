"""A deliberately naive reference search used to cross-check the real one.

It reads the raw JSON itself and shares no code with the application: no index, no
pruning, its own time zone conversion and its own copy of the connection rules. If the
optimized search and this one ever disagree, one of them is wrong.
"""

import json
from collections import defaultdict
from datetime import UTC, datetime
from pathlib import Path
from typing import Any
from zoneinfo import ZoneInfo

Chain = tuple[str, ...]


def reference_itineraries(schedule_file: Path) -> dict[tuple[str, str, str], set[Chain]]:
    """Map (origin, destination, local departure date) to the valid flight-number chains."""
    raw = json.loads(schedule_file.read_text())
    airports = {row["code"]: row for row in raw["airports"]}

    def instant(local: str, code: str) -> datetime:
        zone = ZoneInfo(airports[code]["timezone"])
        return datetime.fromisoformat(local).replace(tzinfo=zone).astimezone(UTC)

    flights: list[dict[str, Any]] = []
    for row in raw["flights"]:
        if row["origin"] not in airports or row["destination"] not in airports:
            continue
        flights.append(
            {
                **row,
                "dep": instant(row["departureTime"], row["origin"]),
                "arr": instant(row["arrivalTime"], row["destination"]),
            }
        )

    def country(code: str) -> str:
        return str(airports[code]["country"])

    def connects(first: dict[str, Any], second: dict[str, Any]) -> bool:
        if first["destination"] != second["origin"]:
            return False
        minutes = float((second["dep"] - first["arr"]).total_seconds()) / 60
        same_country = (
            country(first["origin"])
            == country(first["destination"])
            == country(second["destination"])
        )
        return (45 if same_country else 90) <= minutes <= 360

    found: defaultdict[tuple[str, str, str], set[Chain]] = defaultdict(set)

    def record(chain: list[dict[str, Any]]) -> None:
        visited = [chain[0]["origin"], *(leg["destination"] for leg in chain)]
        if len(set(visited)) != len(visited):
            return
        key = (chain[0]["origin"], chain[-1]["destination"], chain[0]["departureTime"][:10])
        found[key].add(tuple(leg["flightNumber"] for leg in chain))

    for a in flights:
        record([a])
        for b in flights:
            if not connects(a, b):
                continue
            record([a, b])
            for c in flights:
                if connects(b, c):
                    record([a, b, c])

    # A chain that touches its own destination before the end is caught above, because
    # the destination would then appear twice in the visited list.
    return dict(found)
