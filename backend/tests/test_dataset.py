import json
from collections import Counter
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from pathlib import Path
from typing import Any

import pytest

from app.dataset import Dataset, DatasetError, Severity, load_dataset, parse_dataset

JFK = {
    "code": "JFK",
    "name": "John F. Kennedy International",
    "city": "New York",
    "country": "US",
    "timezone": "America/New_York",
}
LAX = {
    "code": "LAX",
    "name": "Los Angeles International",
    "city": "Los Angeles",
    "country": "US",
    "timezone": "America/Los_Angeles",
}


def flight(**overrides: Any) -> dict[str, Any]:
    row: dict[str, Any] = {
        "flightNumber": "SP101",
        "airline": "SkyPath Airways",
        "origin": "JFK",
        "destination": "LAX",
        "departureTime": "2024-03-15T08:30:00",
        "arrivalTime": "2024-03-15T11:45:00",
        "price": 299.00,
        "aircraft": "A320",
    }
    row.update(overrides)
    return {key: value for key, value in row.items() if value is not ...}


def parse(*flights: Any, airports: list[Any] | None = None) -> Dataset:
    return parse_dataset({"airports": airports or [JFK, LAX], "flights": list(flights)})


def messages(dataset: Dataset) -> list[tuple[str, str, str]]:
    return [(issue.severity, issue.record, issue.message) for issue in dataset.issues]


class TestProvidedSchedule:
    def test_loads_every_airport_and_all_usable_flights(self, schedule: Dataset) -> None:
        assert len(schedule.airports) == 25
        assert len(schedule.flights) == 302

    def test_reports_the_flight_with_the_mistyped_airport(self, schedule: Dataset) -> None:
        errors = [issue for issue in schedule.issues if issue.severity is Severity.ERROR]
        assert [(issue.record, issue.message) for issue in errors] == [
            ("flight SP995", "unknown origin airport 'JKF' (same letters as JFK)")
        ]
        assert "SP995" not in {flight.number for flight in schedule.flights}

    def test_reads_prices_stored_as_text(self, schedule: Dataset) -> None:
        prices = {flight.number: flight.price for flight in schedule.flights}
        assert prices["SP996"] == Decimal("99.00")
        assert prices["SP998"] == Decimal("95.00")
        assert prices["SP997"] == Decimal("109.00")
        warnings = [issue for issue in schedule.issues if issue.severity is Severity.WARNING]
        assert [(issue.record, issue.message) for issue in warnings] == [
            ("flight SP996", "price was the text '99', read as 99.00"),
            ("flight SP998", "price was the text '95.00', read as 95.00"),
        ]

    def test_durations_come_from_utc_instants(self, schedule: Dataset) -> None:
        by_number = {flight.number: flight for flight in schedule.flights}
        # Sydney 09:00 to Los Angeles 06:00 the same calendar day is a 15 hour flight.
        assert by_number["SP540"].duration == timedelta(hours=15)
        assert by_number["SP540"].departs_at == datetime(2024, 3, 14, 22, 0, tzinfo=UTC)
        # Phoenix stays on standard time, so in mid-March it matches Los Angeles.
        assert by_number["SP300"].duration == timedelta(minutes=30)
        # Lands two calendar days later in Tokyo.
        assert by_number["SP501"].duration == timedelta(hours=12)
        assert by_number["SP501"].local_arrival.isoformat() == "2024-03-17T03:00:00+09:00"

    def test_every_flight_has_a_positive_duration(self, schedule: Dataset) -> None:
        assert all(flight.duration > timedelta(0) for flight in schedule.flights)

    def test_local_departure_dates(self, schedule: Dataset) -> None:
        dates = Counter(flight.local_departure.date().isoformat() for flight in schedule.flights)
        assert dates == {"2024-03-15": 300, "2024-03-16": 2}


class TestFlightValidation:
    def test_accepts_a_well_formed_flight(self) -> None:
        dataset = parse(flight())
        assert dataset.issues == ()
        (loaded,) = dataset.flights
        assert loaded.number == "SP101"
        assert loaded.price == Decimal("299.00")
        assert loaded.departs_at == datetime(2024, 3, 15, 12, 30, tzinfo=UTC)
        assert loaded.arrives_at == datetime(2024, 3, 15, 18, 45, tzinfo=UTC)
        assert loaded.local_departure.isoformat() == "2024-03-15T08:30:00-04:00"
        assert loaded.local_arrival.isoformat() == "2024-03-15T11:45:00-07:00"

    @pytest.mark.parametrize(
        ("raw", "expected"),
        [
            (299, "299.00"),
            (299.5, "299.50"),
            ("289.00", "289.00"),
            (" 99 ", "99.00"),
            (0.1 + 0.2, "0.30"),
        ],
    )
    def test_normalizes_prices_to_cents(self, raw: Any, expected: str) -> None:
        (loaded,) = parse(flight(price=raw)).flights
        assert loaded.price == Decimal(expected)

    @pytest.mark.parametrize("raw", [None, "", "free", "12abc", True, 0, -5, "-1", [], "NaN"])
    def test_drops_flights_without_a_usable_price(self, raw: Any) -> None:
        dataset = parse(flight(price=raw))
        assert dataset.flights == ()
        assert dataset.issues[0].severity is Severity.ERROR
        assert dataset.issues[0].message.startswith("price ")

    def test_drops_a_flight_with_no_price_field(self) -> None:
        dataset = parse(flight(price=...))
        assert dataset.flights == ()
        assert messages(dataset) == [("error", "flight SP101", "price None is not a number")]

    @pytest.mark.parametrize(
        ("field", "value", "message"),
        [
            ("origin", "XXX", "unknown origin airport 'XXX'"),
            ("destination", "LGA", "unknown destination airport 'LGA'"),
            ("destination", "JFK", "origin and destination are the same airport"),
            ("origin", None, "missing origin"),
            ("flightNumber", " ", "missing flightNumber"),
            (
                "departureTime",
                "15/03/2024 08:30",
                "departureTime '15/03/2024 08:30' is not a local date-time like "
                "2024-03-15T08:30:00",
            ),
            (
                "departureTime",
                "2024-03-15T08:30:00-04:00",
                "departureTime '2024-03-15T08:30:00-04:00' is not a local date-time like "
                "2024-03-15T08:30:00",
            ),
            (
                "arrivalTime",
                "2024-02-30T10:00:00",
                "arrivalTime '2024-02-30T10:00:00' is not a real date-time",
            ),
            (
                "departureTime",
                "2024-03-10T02:30:00",
                "departureTime 2024-03-10T02:30:00 does not exist in America/New_York",
            ),
            (
                "arrivalTime",
                "2024-03-15T05:00:00",
                "arrival is not after departure once both times are in UTC",
            ),
        ],
    )
    def test_drops_and_reports_a_bad_flight(self, field: str, value: Any, message: str) -> None:
        dataset = parse(flight(**{field: value}))
        assert dataset.flights == ()
        (issue,) = dataset.issues
        assert issue.severity is Severity.ERROR
        assert issue.message == message

    def test_a_bad_flight_does_not_affect_its_neighbours(self) -> None:
        dataset = parse(flight(origin="JKF"), flight(flightNumber="SP102"), "not a flight")
        assert [loaded.number for loaded in dataset.flights] == ["SP102"]
        assert messages(dataset) == [
            ("error", "flight SP101", "unknown origin airport 'JKF' (same letters as JFK)"),
            ("error", "flight #3", "expected a JSON object"),
        ]

    def test_airport_codes_are_matched_case_insensitively(self) -> None:
        (loaded,) = parse(flight(origin=" jfk ", destination="lax")).flights
        assert (loaded.origin.code, loaded.destination.code) == ("JFK", "LAX")

    def test_keeps_the_first_of_two_identical_flights(self) -> None:
        dataset = parse(flight(), flight(price=1))
        assert [loaded.price for loaded in dataset.flights] == [Decimal("299.00")]
        assert messages(dataset) == [
            ("error", "flight SP101", "duplicate of an earlier flight, kept the first entry")
        ]

    def test_the_same_flight_number_may_run_at_different_times(self) -> None:
        later = flight(departureTime="2024-03-16T08:30:00", arrivalTime="2024-03-16T11:45:00")
        assert len(parse(flight(), later).flights) == 2

    def test_airline_and_aircraft_are_optional(self) -> None:
        (loaded,) = parse(flight(airline=..., aircraft="")).flights
        assert loaded.airline is None
        assert loaded.aircraft is None


class TestAirportValidation:
    @pytest.mark.parametrize(
        ("overrides", "message"),
        [
            ({"timezone": "Mars/Olympus"}, "unknown time zone 'Mars/Olympus'"),
            ({"code": "JFKX"}, "airport code 'JFKX' is not three letters"),
            ({"country": ""}, "missing country"),
        ],
    )
    def test_drops_and_reports_a_bad_airport(self, overrides: dict[str, str], message: str) -> None:
        dataset = parse(flight(), airports=[{**JFK, **overrides}, LAX])
        assert "JFK" not in dataset.airports
        assert dataset.issues[0].message == message
        # The flight that used the dropped airport is reported as well.
        assert dataset.flights == ()

    def test_keeps_the_first_of_two_airports_with_the_same_code(self) -> None:
        dataset = parse(airports=[JFK, {**JFK, "city": "Elsewhere"}, LAX])
        assert dataset.airports["JFK"].city == "New York"
        assert messages(dataset) == [
            ("error", "airport JFK", "duplicate airport code, kept the first entry")
        ]


class TestUnusableFile:
    @pytest.mark.parametrize("raw", [[], {"airports": []}, {"airports": {}, "flights": []}, None])
    def test_rejects_the_wrong_shape(self, raw: Any) -> None:
        with pytest.raises(DatasetError):
            parse_dataset(raw)

    def test_rejects_a_missing_file(self, tmp_path: Path) -> None:
        with pytest.raises(DatasetError, match="cannot read schedule file"):
            load_dataset(tmp_path / "nope.json")

    def test_rejects_invalid_json(self, tmp_path: Path) -> None:
        path = tmp_path / "flights.json"
        path.write_text("{not json")
        with pytest.raises(DatasetError, match="not valid JSON"):
            load_dataset(path)

    def test_loads_from_disk(self, tmp_path: Path) -> None:
        path = tmp_path / "flights.json"
        path.write_text(json.dumps({"airports": [JFK, LAX], "flights": [flight()]}))
        assert len(load_dataset(path).flights) == 1
