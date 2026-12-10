"""In-memory index over the schedule, built once at startup and never mutated."""

from bisect import bisect_left, bisect_right
from collections import defaultdict, deque
from collections.abc import Iterable, Mapping
from datetime import date, datetime

from app.models import Airport, Flight


class FlightNetwork:
    def __init__(self, airports: Mapping[str, Airport], flights: Iterable[Flight]) -> None:
        self._airports = dict(sorted(airports.items()))
        self._flights = tuple(
            sorted(flights, key=lambda flight: (flight.departs_at, flight.number))
        )

        by_origin: defaultdict[str, list[Flight]] = defaultdict(list)
        by_origin_and_day: defaultdict[tuple[str, date], list[Flight]] = defaultdict(list)
        inbound: defaultdict[str, set[str]] = defaultdict(set)
        for flight in self._flights:
            by_origin[flight.origin.code].append(flight)
            by_origin_and_day[flight.origin.code, flight.local_departure.date()].append(flight)
            inbound[flight.destination.code].add(flight.origin.code)

        self._by_origin = {code: tuple(group) for code, group in by_origin.items()}
        self._departure_times = {
            code: [flight.departs_at for flight in group] for code, group in self._by_origin.items()
        }
        self._by_origin_and_day = {key: tuple(group) for key, group in by_origin_and_day.items()}
        self._hops = {code: _hops_to(code, inbound) for code in self._airports}

    @property
    def airports(self) -> tuple[Airport, ...]:
        return tuple(self._airports.values())

    @property
    def flights(self) -> tuple[Flight, ...]:
        return self._flights

    def airport(self, code: str) -> Airport | None:
        return self._airports.get(code)

    def departures_on(self, origin: str, day: date) -> tuple[Flight, ...]:
        """Flights leaving ``origin`` on ``day``, where the day is read in the origin's zone."""
        return self._by_origin_and_day.get((origin, day), ())

    def departures_between(
        self, origin: str, earliest: datetime, latest: datetime
    ) -> tuple[Flight, ...]:
        """Flights leaving ``origin`` in the closed UTC window, found by binary search."""
        times = self._departure_times.get(origin)
        if times is None:
            return ()
        start = bisect_left(times, earliest)
        end = bisect_right(times, latest)
        return self._by_origin[origin][start:end]

    def hops_to(self, destination: str) -> Mapping[str, int]:
        """Fewest flights needed to reach ``destination`` from every airport that can.

        This ignores times, so it is a lower bound. The search uses it to skip branches
        that cannot arrive within the stops it has left.
        """
        return self._hops.get(destination, {})

    def departure_dates(self) -> tuple[date, date] | None:
        """First and last local departure dates in the schedule."""
        days = [day for _, day in self._by_origin_and_day]
        if not days:
            return None
        return min(days), max(days)


def _hops_to(destination: str, inbound: Mapping[str, set[str]]) -> dict[str, int]:
    hops = {destination: 0}
    queue = deque([destination])
    while queue:
        current = queue.popleft()
        for origin in inbound.get(current, ()):
            if origin not in hops:
                hops[origin] = hops[current] + 1
                queue.append(origin)
    return hops
