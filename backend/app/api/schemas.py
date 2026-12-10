"""Response bodies. Field names are camelCase to match the schedule file."""

import datetime as dt
from datetime import timedelta
from typing import Literal, Self

from pydantic import BaseModel, ConfigDict
from pydantic.alias_generators import to_camel

from app.dataset import DataIssue, Dataset, Severity
from app.models import Airport, ConnectionType, Flight, Itinerary, Layover
from app.network import FlightNetwork


class ApiModel(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, frozen=True)


class AirportOut(ApiModel):
    code: str
    name: str
    city: str
    country: str
    timezone: str

    @classmethod
    def of(cls, airport: Airport) -> Self:
        return cls(
            code=airport.code,
            name=airport.name,
            city=airport.city,
            country=airport.country,
            timezone=airport.timezone.key,
        )


class SegmentOut(ApiModel):
    flight_number: str
    airline: str | None
    aircraft: str | None
    origin: AirportOut
    destination: AirportOut
    departure_time: dt.datetime
    arrival_time: dt.datetime
    duration_minutes: int
    price: float

    @classmethod
    def of(cls, flight: Flight) -> Self:
        return cls(
            flight_number=flight.number,
            airline=flight.airline,
            aircraft=flight.aircraft,
            origin=AirportOut.of(flight.origin),
            destination=AirportOut.of(flight.destination),
            departure_time=flight.local_departure,
            arrival_time=flight.local_arrival,
            duration_minutes=_minutes(flight.duration),
            price=float(flight.price),
        )


class LayoverOut(ApiModel):
    airport: AirportOut
    duration_minutes: int
    type: ConnectionType

    @classmethod
    def of(cls, layover: Layover) -> Self:
        return cls(
            airport=AirportOut.of(layover.airport),
            duration_minutes=_minutes(layover.duration),
            type=layover.connection,
        )


class ItineraryOut(ApiModel):
    id: str
    stops: int
    segments: list[SegmentOut]
    layovers: list[LayoverOut]
    departure_time: dt.datetime
    arrival_time: dt.datetime
    total_duration_minutes: int
    total_price: float

    @classmethod
    def of(cls, itinerary: Itinerary) -> Self:
        first, last = itinerary.segments[0], itinerary.segments[-1]
        return cls(
            id="-".join(segment.number for segment in itinerary.segments),
            stops=itinerary.stops,
            segments=[SegmentOut.of(segment) for segment in itinerary.segments],
            layovers=[LayoverOut.of(layover) for layover in itinerary.layovers],
            departure_time=first.local_departure,
            arrival_time=last.local_arrival,
            total_duration_minutes=_minutes(itinerary.duration),
            total_price=float(itinerary.price),
        )


class SearchResponse(ApiModel):
    origin: AirportOut
    destination: AirportOut
    date: dt.date
    count: int
    itineraries: list[ItineraryOut]


class AirportsResponse(ApiModel):
    airports: list[AirportOut]


class DateRange(ApiModel):
    first: dt.date
    last: dt.date


class DataIssueOut(ApiModel):
    severity: Severity
    record: str
    message: str

    @classmethod
    def of(cls, issue: DataIssue) -> Self:
        return cls(severity=issue.severity, record=issue.record, message=issue.message)


class DatasetResponse(ApiModel):
    airports: int
    flights: int
    departure_dates: DateRange | None
    issues: list[DataIssueOut]

    @classmethod
    def of(cls, dataset: Dataset, network: FlightNetwork) -> Self:
        dates = network.departure_dates()
        return cls(
            airports=len(dataset.airports),
            flights=len(dataset.flights),
            departure_dates=DateRange(first=dates[0], last=dates[1]) if dates else None,
            issues=[DataIssueOut.of(issue) for issue in dataset.issues],
        )


class HealthResponse(ApiModel):
    status: Literal["ok"]


def _minutes(duration: timedelta) -> int:
    return int(duration.total_seconds() // 60)
