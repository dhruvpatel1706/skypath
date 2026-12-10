"""Itinerary search: a depth-first expansion bounded by the stop limit."""

from datetime import date, datetime, timedelta
from decimal import Decimal

from app.models import Airport, Flight, Itinerary, Layover
from app.network import FlightNetwork
from app.rules import ConnectionRules


class ItinerarySearch:
    def __init__(self, network: FlightNetwork, rules: ConnectionRules | None = None) -> None:
        self._network = network
        self._rules = rules or ConnectionRules()

    def find(self, origin: Airport, destination: Airport, day: date) -> list[Itinerary]:
        """Every valid itinerary whose first flight leaves ``origin`` on ``day`` local time.

        Results are ordered by total travel time. Ties go to the lower price, then the
        earlier departure, so the order is stable from one request to the next.
        """
        if origin.code == destination.code:
            return []

        rules = self._rules
        network = self._network
        max_segments = rules.max_stops + 1
        hops = network.hops_to(destination.code)
        found: list[Itinerary] = []

        def can_still_arrive(airport: str, flights_left: int) -> bool:
            return hops.get(airport, max_segments) <= flights_left

        def extend(
            segments: tuple[Flight, ...], layovers: tuple[Layover, ...], visited: frozenset[str]
        ) -> None:
            last = segments[-1]
            if last.destination.code == destination.code:
                found.append(Itinerary(segments, layovers))
                return
            flights_left = max_segments - len(segments)
            window = network.departures_between(
                last.destination.code,
                last.arrives_at + rules.shortest_min_layover,
                last.arrives_at + rules.max_layover,
            )
            for candidate in window:
                stop = candidate.destination.code
                if stop in visited or not can_still_arrive(stop, flights_left - 1):
                    continue
                layover = rules.layover(last, candidate)
                if layover is None:
                    continue
                extend((*segments, candidate), (*layovers, layover), visited | {stop})

        for first in network.departures_on(origin.code, day):
            stop = first.destination.code
            if can_still_arrive(stop, max_segments - 1):
                extend((first,), (), frozenset({origin.code, stop}))

        found.sort(key=_sort_key)
        return found


def _sort_key(itinerary: Itinerary) -> tuple[timedelta, Decimal, datetime, tuple[str, ...]]:
    return (
        itinerary.duration,
        itinerary.price,
        itinerary.departs_at,
        tuple(segment.number for segment in itinerary.segments),
    )
