from collections import Counter
from datetime import date, timedelta
from decimal import Decimal

import pytest

from app.models import ConnectionType, Itinerary
from app.network import FlightNetwork
from app.rules import ConnectionRules
from app.search import ItinerarySearch
from tests.conftest import SCHEDULE_FILE
from tests.factories import airport, flight, network_of
from tests.oracle import reference_itineraries

MARCH_15 = date(2024, 3, 15)
MARCH_16 = date(2024, 3, 16)


def chains(itineraries: list[Itinerary]) -> list[tuple[str, ...]]:
    return [tuple(segment.number for segment in itinerary.segments) for itinerary in itineraries]


def minutes(itinerary: Itinerary) -> list[int]:
    return [int(layover.duration.total_seconds() // 60) for layover in itinerary.layovers]


@pytest.fixture(scope="module")
def search(network: FlightNetwork) -> ItinerarySearch:
    return ItinerarySearch(network)


def find(
    search: ItinerarySearch, network: FlightNetwork, origin: str, destination: str, day: date
) -> list[Itinerary]:
    start, end = network.airport(origin), network.airport(destination)
    assert start is not None
    assert end is not None
    return search.find(start, end, day)


class TestProvidedSchedule:
    """The searches listed in the brief, run against the real file."""

    def test_jfk_to_lax_returns_direct_and_connecting_options(
        self, search: ItinerarySearch, network: FlightNetwork
    ) -> None:
        results = find(search, network, "JFK", "LAX", MARCH_15)

        assert Counter(itinerary.stops for itinerary in results) == {0: 3, 1: 14, 2: 10}
        # The three nonstops all take 6h15, so they are ordered by price.
        assert chains(results[:3]) == [("SP103",), ("SP101",), ("SP102",)]
        assert all(
            itinerary.duration == timedelta(hours=6, minutes=15) for itinerary in results[:3]
        )

        fastest_connection = results[3]
        assert chains([fastest_connection]) == [("SP110", "SP120")]
        assert minutes(fastest_connection) == [45]
        assert fastest_connection.layovers[0].connection is ConnectionType.DOMESTIC
        assert fastest_connection.layovers[0].airport.code == "ORD"
        assert fastest_connection.duration == timedelta(hours=7, minutes=30)
        assert fastest_connection.price == Decimal("414.00")

    def test_sfo_to_nrt_applies_the_international_minimum(
        self, search: ItinerarySearch, network: FlightNetwork
    ) -> None:
        results = find(search, network, "SFO", "NRT", MARCH_15)

        assert chains(results) == [
            ("SP511",),
            ("SP510",),
            ("SP998", "SP500"),
            ("SP981", "SP212", "SP501"),
            ("SP971", "SP232", "SP501"),
            ("SP990", "SP122", "SP501"),
        ]
        one_stop = results[2]
        # Exactly 90 minutes in Los Angeles before an international leg. Right on the limit.
        assert minutes(one_stop) == [90]
        assert one_stop.layovers[0].connection is ConnectionType.INTERNATIONAL
        assert one_stop.price == Decimal("944.00")
        assert [layover.connection for layover in results[3].layovers] == [
            ConnectionType.DOMESTIC,
            ConnectionType.INTERNATIONAL,
        ]

    def test_a_45_minute_connection_to_an_international_flight_is_rejected(
        self, search: ItinerarySearch, network: FlightNetwork
    ) -> None:
        # SP210 lands in Los Angeles at 10:15 and SP500 leaves for Tokyo at 11:00.
        results = find(search, network, "DEN", "NRT", MARCH_15)
        assert results
        assert ("SP210", "SP500") not in chains(results)
        for itinerary in results:
            for layover in itinerary.layovers:
                if layover.connection is ConnectionType.INTERNATIONAL:
                    assert layover.duration >= timedelta(minutes=90)

    def test_bos_to_sea_has_no_direct_flight_and_finds_connections(
        self, search: ItinerarySearch, network: FlightNetwork
    ) -> None:
        results = find(search, network, "BOS", "SEA", MARCH_15)

        assert Counter(itinerary.stops for itinerary in results) == {1: 4, 2: 9}
        assert chains(results[:2]) == [("SP260", "SP221"), ("SP960", "SP831")]
        assert results[0].duration == timedelta(hours=10, minutes=30)
        assert results[0].price == Decimal("428.00")

    def test_same_origin_and_destination_returns_nothing(
        self, search: ItinerarySearch, network: FlightNetwork
    ) -> None:
        assert find(search, network, "JFK", "JFK", MARCH_15) == []

    def test_syd_to_lax_crosses_the_date_line(
        self, search: ItinerarySearch, network: FlightNetwork
    ) -> None:
        results = find(search, network, "SYD", "LAX", MARCH_15)

        assert chains(results) == [("SP541",), ("SP540",)]
        for itinerary in results:
            (segment,) = itinerary.segments
            assert itinerary.duration == timedelta(hours=15)
            # Lands earlier on the clock than it took off, on the same calendar day.
            assert segment.local_arrival.replace(tzinfo=None) < segment.local_departure.replace(
                tzinfo=None
            )

    def test_a_day_without_departures_returns_nothing(
        self, search: ItinerarySearch, network: FlightNetwork
    ) -> None:
        assert find(search, network, "JFK", "LAX", date(2024, 3, 14)) == []
        assert find(search, network, "JFK", "LAX", MARCH_16) == []

    def test_flights_leaving_on_the_16th_belong_to_that_day(
        self, search: ItinerarySearch, network: FlightNetwork
    ) -> None:
        assert chains(find(search, network, "NRT", "LAX", MARCH_16)) == [("SP503",)]
        assert ("SP503",) not in chains(find(search, network, "NRT", "LAX", MARCH_15))

    def test_results_are_ordered_by_total_travel_time(
        self, search: ItinerarySearch, network: FlightNetwork
    ) -> None:
        for origin, destination in [("JFK", "LAX"), ("BOS", "SEA"), ("LHR", "SIN"), ("MIA", "SEA")]:
            durations = [
                itinerary.duration
                for itinerary in find(search, network, origin, destination, MARCH_15)
            ]
            assert durations == sorted(durations)


def test_matches_the_reference_search_for_every_route(
    search: ItinerarySearch, network: FlightNetwork
) -> None:
    expected = reference_itineraries(SCHEDULE_FILE)
    assert sum(len(found) for found in expected.values()) == 2482

    checked = 0
    for origin in network.airports:
        for destination in network.airports:
            if origin == destination:
                continue
            for day in (date(2024, 3, 14), MARCH_15, MARCH_16, date(2024, 3, 17)):
                actual = chains(search.find(origin, destination, day))
                assert len(actual) == len(set(actual))
                wanted = expected.get((origin.code, destination.code, day.isoformat()), set())
                assert set(actual) == wanted, (origin.code, destination.code, day)
                checked += len(actual)
    assert checked == 2482


class TestSearchRules:
    """Hand-made schedules that isolate one rule each."""

    A, B, C, D, E = (airport(code) for code in ("AAA", "BBB", "CCC", "DDD", "EEE"))

    def test_never_returns_more_than_two_stops(self) -> None:
        network = network_of(
            flight("F1", self.A, self.B, "2024-03-15T06:00", "2024-03-15T07:00"),
            flight("F2", self.B, self.C, "2024-03-15T08:00", "2024-03-15T09:00"),
            flight("F3", self.C, self.D, "2024-03-15T10:00", "2024-03-15T11:00"),
            flight("F4", self.D, self.E, "2024-03-15T12:00", "2024-03-15T13:00"),
        )
        search = ItinerarySearch(network)
        assert chains(search.find(self.A, self.D, MARCH_15)) == [("F1", "F2", "F3")]
        assert search.find(self.A, self.E, MARCH_15) == []

    def test_stop_limit_follows_the_rules(self) -> None:
        network = network_of(
            flight("F1", self.A, self.B, "2024-03-15T06:00", "2024-03-15T07:00"),
            flight("F2", self.B, self.C, "2024-03-15T08:00", "2024-03-15T09:00"),
            flight("F3", self.A, self.C, "2024-03-15T06:00", "2024-03-15T12:00"),
        )
        nonstop_only = ItinerarySearch(network, ConnectionRules(max_stops=0))
        assert chains(nonstop_only.find(self.A, self.C, MARCH_15)) == [("F3",)]

    def test_does_not_revisit_an_airport(self) -> None:
        network = network_of(
            flight("OUT", self.A, self.B, "2024-03-15T06:00", "2024-03-15T07:00"),
            flight("BACK", self.B, self.A, "2024-03-15T08:00", "2024-03-15T09:00"),
            flight("AGAIN", self.A, self.C, "2024-03-15T10:00", "2024-03-15T11:00"),
            flight("ON", self.B, self.C, "2024-03-15T08:00", "2024-03-15T09:00"),
        )
        results = chains(ItinerarySearch(network).find(self.A, self.C, MARCH_15))
        assert results == [("AGAIN",), ("OUT", "ON")]

    def test_does_not_fly_on_through_the_destination(self) -> None:
        network = network_of(
            flight("F1", self.A, self.C, "2024-03-15T06:00", "2024-03-15T07:00"),
            flight("F2", self.C, self.B, "2024-03-15T08:00", "2024-03-15T09:00"),
            flight("F3", self.B, self.C, "2024-03-15T10:00", "2024-03-15T11:00"),
        )
        assert chains(ItinerarySearch(network).find(self.A, self.C, MARCH_15)) == [("F1",)]

    def test_does_not_connect_across_airports_in_the_same_city(self) -> None:
        jfk, lga = airport("JFK"), airport("LGA")
        network = network_of(
            flight("F1", self.A, jfk, "2024-03-15T06:00", "2024-03-15T07:00"),
            flight("F2", lga, self.C, "2024-03-15T09:00", "2024-03-15T10:00"),
        )
        assert ItinerarySearch(network).find(self.A, self.C, MARCH_15) == []

    def test_a_layover_may_run_past_midnight(self) -> None:
        network = network_of(
            flight("F1", self.A, self.B, "2024-03-15T21:00", "2024-03-15T23:00"),
            flight("F2", self.B, self.C, "2024-03-16T01:00", "2024-03-16T03:00"),
        )
        (itinerary,) = ItinerarySearch(network).find(self.A, self.C, MARCH_15)
        assert minutes(itinerary) == [120]
        assert itinerary.duration == timedelta(hours=6)

    def test_search_day_is_the_local_day_at_the_origin(self) -> None:
        tokyo = airport("NRT", country="JP", zone="Asia/Tokyo")
        # 00:30 on the 16th in Tokyo is 15:30 on the 15th in UTC.
        network = network_of(flight("F1", tokyo, self.B, "2024-03-16T00:30", "2024-03-15T23:00"))
        search = ItinerarySearch(network)
        assert chains(search.find(tokyo, self.B, MARCH_16)) == [("F1",)]
        assert search.find(tokyo, self.B, MARCH_15) == []

    def test_ties_on_duration_go_to_price_then_departure(self) -> None:
        network = network_of(
            flight("LATE", self.A, self.B, "2024-03-15T12:00", "2024-03-15T14:00", "150"),
            flight("EARLY", self.A, self.B, "2024-03-15T08:00", "2024-03-15T10:00", "150"),
            flight("CHEAP", self.A, self.B, "2024-03-15T16:00", "2024-03-15T18:00", "120"),
            flight("QUICK", self.A, self.B, "2024-03-15T20:00", "2024-03-15T21:30", "900"),
        )
        results = chains(ItinerarySearch(network).find(self.A, self.B, MARCH_15))
        assert results == [("QUICK",), ("CHEAP",), ("EARLY",), ("LATE",)]

    def test_totals_add_up_across_segments(self) -> None:
        network = network_of(
            flight("F1", self.A, self.B, "2024-03-15T06:00", "2024-03-15T07:30", "120.50"),
            flight("F2", self.B, self.C, "2024-03-15T09:00", "2024-03-15T10:15", "79.75"),
        )
        (itinerary,) = ItinerarySearch(network).find(self.A, self.C, MARCH_15)
        assert itinerary.stops == 1
        assert itinerary.price == Decimal("200.25")
        assert itinerary.duration == timedelta(hours=4, minutes=15)
        assert minutes(itinerary) == [90]
