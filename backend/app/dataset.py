"""Loading and validating the schedule file.

A record that cannot be trusted is skipped and reported, because one typo in a feed of
a few hundred rows should not take the service down. A file that is missing or has the
wrong overall shape is fatal, because there is nothing sensible left to serve.
"""

import json
import re
from collections.abc import Mapping
from dataclasses import dataclass
from datetime import datetime
from decimal import ROUND_HALF_UP, Decimal, InvalidOperation
from enum import StrEnum
from pathlib import Path
from types import MappingProxyType
from typing import Any
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from app.localtime import NonexistentLocalTimeError, to_utc
from app.models import Airport, Flight

AIRPORT_CODE = re.compile(r"[A-Z]{3}")
LOCAL_DATE_TIME = re.compile(r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?")
CENT = Decimal("0.01")


class DatasetError(Exception):
    """The schedule file cannot be used at all."""


class Severity(StrEnum):
    ERROR = "error"
    WARNING = "warning"


@dataclass(frozen=True, slots=True)
class DataIssue:
    """One problem found while loading. Errors drop the record, warnings keep it."""

    severity: Severity
    record: str
    message: str


@dataclass(frozen=True, slots=True)
class Dataset:
    airports: Mapping[str, Airport]
    flights: tuple[Flight, ...]
    issues: tuple[DataIssue, ...]


class _RejectedError(Exception):
    pass


def load_dataset(path: Path) -> Dataset:
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
    except OSError as exc:
        raise DatasetError(f"cannot read schedule file {path}: {exc.strerror}") from exc
    except ValueError as exc:
        raise DatasetError(f"schedule file {path} is not valid JSON: {exc}") from exc
    return parse_dataset(raw)


def parse_dataset(raw: object) -> Dataset:
    if not isinstance(raw, dict):
        raise DatasetError("schedule must be a JSON object with 'airports' and 'flights'")
    airport_rows = raw.get("airports")
    flight_rows = raw.get("flights")
    if not isinstance(airport_rows, list) or not isinstance(flight_rows, list):
        raise DatasetError("schedule must contain 'airports' and 'flights' lists")

    issues: list[DataIssue] = []
    airports = _parse_airports(airport_rows, issues)
    flights = _parse_flights(flight_rows, airports, issues)
    return Dataset(MappingProxyType(airports), tuple(flights), tuple(issues))


def _parse_airports(rows: list[Any], issues: list[DataIssue]) -> dict[str, Airport]:
    airports: dict[str, Airport] = {}
    for position, row in enumerate(rows, start=1):
        try:
            airport = _parse_airport(row)
            if airport.code in airports:
                raise _RejectedError("duplicate airport code, kept the first entry")
        except _RejectedError as exc:
            label = _label("airport", row, "code", position)
            issues.append(DataIssue(Severity.ERROR, label, str(exc)))
            continue
        airports[airport.code] = airport
    return airports


def _parse_airport(row: Any) -> Airport:
    if not isinstance(row, dict):
        raise _RejectedError("expected a JSON object")
    code = _text(row, "code").upper()
    if not AIRPORT_CODE.fullmatch(code):
        raise _RejectedError(f"airport code {code!r} is not three letters")
    zone_name = _text(row, "timezone")
    try:
        zone = ZoneInfo(zone_name)
    except (ZoneInfoNotFoundError, ValueError, OSError) as exc:
        raise _RejectedError(f"unknown time zone {zone_name!r}") from exc
    return Airport(
        code=code,
        name=_text(row, "name"),
        city=_text(row, "city"),
        country=_text(row, "country").upper(),
        timezone=zone,
    )


def _parse_flights(
    rows: list[Any], airports: Mapping[str, Airport], issues: list[DataIssue]
) -> list[Flight]:
    flights: list[Flight] = []
    seen: set[tuple[str, str, datetime]] = set()
    for position, row in enumerate(rows, start=1):
        label = _label("flight", row, "flightNumber", position)
        notes: list[str] = []
        try:
            flight = _parse_flight(row, airports, notes)
            key = (flight.number, flight.origin.code, flight.departs_at)
            if key in seen:
                raise _RejectedError("duplicate of an earlier flight, kept the first entry")
        except _RejectedError as exc:
            issues.append(DataIssue(Severity.ERROR, label, str(exc)))
            continue
        seen.add(key)
        flights.append(flight)
        issues.extend(DataIssue(Severity.WARNING, label, note) for note in notes)
    return flights


def _parse_flight(row: Any, airports: Mapping[str, Airport], notes: list[str]) -> Flight:
    if not isinstance(row, dict):
        raise _RejectedError("expected a JSON object")
    number = _text(row, "flightNumber")
    origin = _known_airport(row, "origin", airports)
    destination = _known_airport(row, "destination", airports)
    if origin == destination:
        raise _RejectedError("origin and destination are the same airport")
    departs_at = _instant(row, "departureTime", origin)
    arrives_at = _instant(row, "arrivalTime", destination)
    if arrives_at <= departs_at:
        raise _RejectedError("arrival is not after departure once both times are in UTC")
    return Flight(
        number=number,
        airline=_optional_text(row, "airline"),
        aircraft=_optional_text(row, "aircraft"),
        origin=origin,
        destination=destination,
        departs_at=departs_at,
        arrives_at=arrives_at,
        price=_price(row.get("price"), notes),
    )


def _known_airport(row: dict[str, Any], key: str, airports: Mapping[str, Airport]) -> Airport:
    code = _text(row, key).upper()
    airport = airports.get(code)
    if airport is None:
        swapped = [known for known in airports if sorted(known) == sorted(code)]
        hint = f" (same letters as {swapped[0]})" if len(swapped) == 1 else ""
        raise _RejectedError(f"unknown {key} airport {code!r}{hint}")
    return airport


def _instant(row: dict[str, Any], key: str, airport: Airport) -> datetime:
    value = _text(row, key)
    if not LOCAL_DATE_TIME.fullmatch(value):
        raise _RejectedError(f"{key} {value!r} is not a local date-time like 2024-03-15T08:30:00")
    try:
        return to_utc(datetime.fromisoformat(value), airport.timezone)
    except NonexistentLocalTimeError as exc:
        raise _RejectedError(f"{key} {exc}") from exc
    except ValueError as exc:
        raise _RejectedError(f"{key} {value!r} is not a real date-time") from exc


def _price(value: Any, notes: list[str]) -> Decimal:
    if isinstance(value, bool) or not isinstance(value, int | float | str):
        raise _RejectedError(f"price {value!r} is not a number")
    try:
        amount = Decimal(value.strip()) if isinstance(value, str) else Decimal(str(value))
    except InvalidOperation as exc:
        raise _RejectedError(f"price {value!r} is not a number") from exc
    if not amount.is_finite() or amount <= 0:
        raise _RejectedError(f"price {value!r} is not a positive amount")
    price = amount.quantize(CENT, rounding=ROUND_HALF_UP)
    if isinstance(value, str):
        notes.append(f"price was the text {value!r}, read as {price}")
    return price


def _text(row: dict[str, Any], key: str) -> str:
    value = row.get(key)
    if not isinstance(value, str) or not value.strip():
        raise _RejectedError(f"missing {key}")
    return value.strip()


def _optional_text(row: dict[str, Any], key: str) -> str | None:
    value = row.get(key)
    if isinstance(value, str) and value.strip():
        return value.strip()
    return None


def _label(kind: str, row: Any, key: str, position: int) -> str:
    if isinstance(row, dict):
        value = row.get(key)
        if isinstance(value, str) and value.strip():
            return f"{kind} {value.strip()}"
    return f"{kind} #{position}"
