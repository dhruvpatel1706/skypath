"""Small builders for hand-made schedules. Zones default to UTC so times read plainly."""

from datetime import datetime
from decimal import Decimal
from zoneinfo import ZoneInfo

from app.localtime import to_utc
from app.models import Airport, Flight
from app.network import FlightNetwork


def airport(code: str, country: str = "US", zone: str = "UTC") -> Airport:
    return Airport(
        code=code,
        name=f"{code} Airport",
        city=f"{code} City",
        country=country,
        timezone=ZoneInfo(zone),
    )


def flight(
    number: str,
    origin: Airport,
    destination: Airport,
    departs: str,
    arrives: str,
    price: str = "100",
) -> Flight:
    return Flight(
        number=number,
        airline="SkyPath Airways",
        aircraft="A320",
        origin=origin,
        destination=destination,
        departs_at=to_utc(datetime.fromisoformat(departs), origin.timezone),
        arrives_at=to_utc(datetime.fromisoformat(arrives), destination.timezone),
        price=Decimal(price),
    )


def network_of(*flights: Flight) -> FlightNetwork:
    airports = {}
    for item in flights:
        airports[item.origin.code] = item.origin
        airports[item.destination.code] = item.destination
    return FlightNetwork(airports, flights)
