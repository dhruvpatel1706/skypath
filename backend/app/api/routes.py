"""HTTP endpoints. Parsing and error messages live here; the search itself does not."""

import datetime as dt
import re
from dataclasses import dataclass
from typing import Annotated

from fastapi import APIRouter, Depends, Query, Request

from app.api.errors import ApiError, ErrorResponse
from app.api.schemas import (
    AirportOut,
    AirportsResponse,
    DatasetResponse,
    HealthResponse,
    ItineraryOut,
    SearchResponse,
)
from app.dataset import Dataset
from app.models import Airport
from app.network import FlightNetwork
from app.search import ItinerarySearch

AIRPORT_CODE = re.compile(r"[A-Z]{3}")
ISO_DATE = re.compile(r"\d{4}-\d{2}-\d{2}")

router = APIRouter(prefix="/api")


@dataclass(frozen=True, slots=True)
class Services:
    """Everything built from the schedule file at startup."""

    dataset: Dataset
    network: FlightNetwork
    search: ItinerarySearch


def get_services(request: Request) -> Services:
    services: Services = request.app.state.services
    return services


ServicesDep = Annotated[Services, Depends(get_services)]


@router.get("/health", tags=["meta"])
def health() -> HealthResponse:
    return HealthResponse(status="ok")


@router.get("/airports", tags=["schedule"], summary="Airports in the schedule")
def airports(services: ServicesDep) -> AirportsResponse:
    return AirportsResponse(airports=[AirportOut.of(item) for item in services.network.airports])


@router.get("/dataset", tags=["schedule"], summary="What was loaded, and what was skipped")
def dataset(services: ServicesDep) -> DatasetResponse:
    return DatasetResponse.of(services.dataset, services.network)


@router.get(
    "/search",
    tags=["search"],
    summary="Find itineraries between two airports",
    responses={422: {"model": ErrorResponse, "description": "A parameter is missing or invalid"}},
)
def search(
    services: ServicesDep,
    origin: Annotated[str, Query(description="3-letter IATA code", examples=["JFK"])],
    destination: Annotated[str, Query(description="3-letter IATA code", examples=["LAX"])],
    day: Annotated[
        str,
        Query(
            alias="date",
            description="Departure date at the origin airport, YYYY-MM-DD",
            examples=["2024-03-15"],
        ),
    ],
) -> SearchResponse:
    """Direct, one-stop and two-stop itineraries, shortest total travel time first."""
    start = _airport(services.network, origin, "origin")
    end = _airport(services.network, destination, "destination")
    if start.code == end.code:
        raise ApiError(
            "same_origin_and_destination",
            "Origin and destination must be different airports.",
            "destination",
        )
    departure_day = _date(day)

    itineraries = services.search.find(start, end, departure_day)
    return SearchResponse(
        origin=AirportOut.of(start),
        destination=AirportOut.of(end),
        date=departure_day,
        count=len(itineraries),
        itineraries=[ItineraryOut.of(itinerary) for itinerary in itineraries],
    )


def _airport(network: FlightNetwork, raw: str, field: str) -> Airport:
    code = raw.strip().upper()
    if not AIRPORT_CODE.fullmatch(code):
        raise ApiError(
            "invalid_airport_code",
            f"{field.capitalize()} must be a 3-letter airport code such as JFK.",
            field,
        )
    airport = network.airport(code)
    if airport is None:
        raise ApiError(
            "unknown_airport", f"No airport with the code {code} is in the schedule.", field
        )
    return airport


def _date(raw: str) -> dt.date:
    value = raw.strip()
    if not ISO_DATE.fullmatch(value):
        raise ApiError("invalid_date", "Date must look like 2024-03-15 (YYYY-MM-DD).", "date")
    try:
        return dt.date.fromisoformat(value)
    except ValueError as exc:
        raise ApiError("invalid_date", f"{value} is not a real calendar date.", "date") from exc
