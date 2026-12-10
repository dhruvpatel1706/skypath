from collections.abc import Iterable
from datetime import UTC, date, datetime

from app.models import Flight
from app.network import FlightNetwork
from tests.factories import airport, flight, network_of

MARCH_15 = date(2024, 3, 15)


def numbers(flights: Iterable[Flight]) -> list[str]:
    return [item.number for item in flights]


def test_airports_are_listed_in_code_order(network: FlightNetwork) -> None:
    codes = [item.code for item in network.airports]
    assert codes == sorted(codes)
    assert len(codes) == 25


def test_departure_day_is_read_in_the_origin_time_zone(network: FlightNetwork) -> None:
    # 09:00 on the 15th in Sydney is still the 14th in UTC.
    sydney = network.departures_on("SYD", MARCH_15)
    assert "SP540" in numbers(sydney)
    assert network.departures_on("SYD", date(2024, 3, 14)) == ()
    assert numbers(network.departures_on("NRT", date(2024, 3, 16))) == ["SP513", "SP503"]


def test_departures_are_sorted_by_time(network: FlightNetwork) -> None:
    times = [item.departs_at for item in network.departures_on("JFK", MARCH_15)]
    assert times == sorted(times)
    assert len(times) == 31


def test_unknown_origin_has_no_departures(network: FlightNetwork) -> None:
    assert network.departures_on("XXX", MARCH_15) == ()
    start = datetime(2024, 3, 15, tzinfo=UTC)
    assert network.departures_between("XXX", start, start) == ()


def test_departure_window_includes_both_ends() -> None:
    hub, far = airport("HUB"), airport("FAR")
    flights = [
        flight("F0959", hub, far, "2024-03-15T09:59", "2024-03-15T12:00"),
        flight("F1000", hub, far, "2024-03-15T10:00", "2024-03-15T12:00"),
        flight("F1200", hub, far, "2024-03-15T12:00", "2024-03-15T14:00"),
        flight("F1500", hub, far, "2024-03-15T15:00", "2024-03-15T17:00"),
        flight("F1501", hub, far, "2024-03-15T15:01", "2024-03-15T17:00"),
    ]
    window = network_of(*flights).departures_between(
        "HUB", datetime(2024, 3, 15, 10, 0, tzinfo=UTC), datetime(2024, 3, 15, 15, 0, tzinfo=UTC)
    )
    assert numbers(window) == ["F1000", "F1200", "F1500"]


def test_hops_count_the_fewest_flights_to_a_destination(network: FlightNetwork) -> None:
    to_seattle = network.hops_to("SEA")
    assert to_seattle["SEA"] == 0
    assert to_seattle["DEN"] == 1
    assert to_seattle["BOS"] == 2
    assert network.hops_to("LAX")["JFK"] == 1
    assert network.hops_to("XXX") == {}


def test_hops_leave_out_airports_with_no_route() -> None:
    a, b, c = airport("AAA"), airport("BBB"), airport("CCC")
    one_way = network_of(
        flight("F1", a, b, "2024-03-15T08:00", "2024-03-15T09:00"),
        flight("F2", b, c, "2024-03-15T10:00", "2024-03-15T11:00"),
    )
    assert one_way.hops_to("CCC") == {"CCC": 0, "BBB": 1, "AAA": 2}
    assert one_way.hops_to("AAA") == {"AAA": 0}


def test_schedule_date_range(network: FlightNetwork) -> None:
    assert network.departure_dates() == (MARCH_15, date(2024, 3, 16))
    assert FlightNetwork({}, []).departure_dates() is None
