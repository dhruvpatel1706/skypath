"""Domain types for the flight schedule.

Flights keep their departure and arrival as UTC instants. Local wall-clock times are
derived from the airport's time zone when they are needed for display, so there is
one source of truth and every duration is computed on a single timeline.
"""

from dataclasses import dataclass
from datetime import datetime, timedelta
from decimal import Decimal
from enum import StrEnum
from zoneinfo import ZoneInfo


@dataclass(frozen=True, slots=True)
class Airport:
    code: str
    name: str
    city: str
    country: str
    timezone: ZoneInfo


@dataclass(frozen=True, slots=True)
class Flight:
    number: str
    airline: str | None
    aircraft: str | None
    origin: Airport
    destination: Airport
    departs_at: datetime
    arrives_at: datetime
    price: Decimal

    @property
    def local_departure(self) -> datetime:
        return self.departs_at.astimezone(self.origin.timezone)

    @property
    def local_arrival(self) -> datetime:
        return self.arrives_at.astimezone(self.destination.timezone)

    @property
    def duration(self) -> timedelta:
        return self.arrives_at - self.departs_at


class ConnectionType(StrEnum):
    DOMESTIC = "domestic"
    INTERNATIONAL = "international"


@dataclass(frozen=True, slots=True)
class Layover:
    airport: Airport
    duration: timedelta
    connection: ConnectionType


@dataclass(frozen=True, slots=True)
class Itinerary:
    segments: tuple[Flight, ...]
    layovers: tuple[Layover, ...]

    @property
    def departs_at(self) -> datetime:
        return self.segments[0].departs_at

    @property
    def arrives_at(self) -> datetime:
        return self.segments[-1].arrives_at

    @property
    def duration(self) -> timedelta:
        return self.arrives_at - self.departs_at

    @property
    def price(self) -> Decimal:
        return sum((segment.price for segment in self.segments), Decimal(0))

    @property
    def stops(self) -> int:
        return len(self.segments) - 1
