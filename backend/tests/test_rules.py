from datetime import datetime, timedelta

import pytest

from app.models import Airport, ConnectionType, Layover
from app.rules import ConnectionRules
from tests.factories import airport, flight

RULES = ConnectionRules()
ARRIVAL = datetime(2024, 3, 15, 10, 0)


def connect(first: Airport, hub: Airport, last: Airport, gap_minutes: int) -> Layover | None:
    arriving = flight("IN", first, hub, "2024-03-15T08:00", ARRIVAL.isoformat())
    departs = ARRIVAL + timedelta(minutes=gap_minutes)
    departing = flight(
        "OUT", hub, last, departs.isoformat(), (departs + timedelta(hours=2)).isoformat()
    )
    return RULES.layover(arriving, departing)


@pytest.mark.parametrize(
    ("countries", "expected"),
    [
        (("US", "US", "US"), ConnectionType.DOMESTIC),
        (("JP", "JP", "JP"), ConnectionType.DOMESTIC),
        (("US", "US", "MX"), ConnectionType.INTERNATIONAL),
        (("GB", "US", "US"), ConnectionType.INTERNATIONAL),
        (("US", "CA", "US"), ConnectionType.INTERNATIONAL),
        (("US", "GB", "FR"), ConnectionType.INTERNATIONAL),
    ],
)
def test_a_connection_is_domestic_only_when_both_flights_stay_in_one_country(
    countries: tuple[str, str, str], expected: ConnectionType
) -> None:
    first, hub, last = (
        airport(code, country) for code, country in zip("ABC", countries, strict=True)
    )
    layover = connect(first, hub, last, gap_minutes=120)
    assert layover is not None
    assert layover.connection is expected
    assert layover.airport == hub


@pytest.mark.parametrize(
    ("last_country", "gap_minutes", "allowed"),
    [
        ("US", 44, False),
        ("US", 45, True),
        ("US", 360, True),
        ("US", 361, False),
        ("CA", 45, False),
        ("CA", 89, False),
        ("CA", 90, True),
        ("CA", 360, True),
        ("CA", 361, False),
    ],
)
def test_layover_limits_are_inclusive(last_country: str, gap_minutes: int, allowed: bool) -> None:
    layover = connect(airport("AAA"), airport("BBB"), airport("CCC", last_country), gap_minutes)
    if allowed:
        assert layover is not None
        assert layover.duration == timedelta(minutes=gap_minutes)
    else:
        assert layover is None


def test_the_next_flight_cannot_leave_before_the_first_one_lands() -> None:
    assert connect(airport("AAA"), airport("BBB"), airport("CCC"), gap_minutes=-30) is None
    assert connect(airport("AAA"), airport("BBB"), airport("CCC"), gap_minutes=0) is None


def test_passengers_cannot_change_airports_during_a_layover() -> None:
    jfk, lga = airport("JFK"), airport("LGA")
    arriving = flight("IN", airport("BOS"), jfk, "2024-03-15T08:00", "2024-03-15T10:00")
    departing = flight("OUT", lga, airport("ORD"), "2024-03-15T12:00", "2024-03-15T14:00")
    assert RULES.layover(arriving, departing) is None


def test_layovers_are_measured_in_elapsed_time_across_a_clock_change() -> None:
    # New York skipped 02:00 to 03:00 on 10 March 2024. Landing at 01:30 and leaving at
    # 03:15 looks like 1h45 on the clock but is only 45 minutes of real time.
    hub = airport("JFK", zone="America/New_York")
    arriving = flight("IN", airport("BOS"), hub, "2024-03-10T05:00", "2024-03-10T01:30")
    on_time = flight("OUT", hub, airport("ORD"), "2024-03-10T03:15", "2024-03-10T09:00")
    too_tight = flight("OUT", hub, airport("ORD"), "2024-03-10T03:14", "2024-03-10T09:00")

    layover = RULES.layover(arriving, on_time)
    assert layover is not None
    assert layover.duration == timedelta(minutes=45)
    assert RULES.layover(arriving, too_tight) is None


def test_limits_can_be_changed_without_touching_the_search() -> None:
    relaxed = ConnectionRules(min_domestic_layover=timedelta(minutes=30))
    arriving = flight("IN", airport("AAA"), airport("BBB"), "2024-03-15T08:00", "2024-03-15T10:00")
    departing = flight(
        "OUT", airport("BBB"), airport("CCC"), "2024-03-15T10:30", "2024-03-15T12:00"
    )
    assert RULES.layover(arriving, departing) is None
    assert relaxed.layover(arriving, departing) is not None
