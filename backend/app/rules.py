"""Rules that decide whether one flight can connect to the next."""

from dataclasses import dataclass
from datetime import timedelta

from app.models import ConnectionType, Flight, Layover


@dataclass(frozen=True, slots=True)
class ConnectionRules:
    """Layover limits. Both ends are inclusive, so exactly 45 minutes or exactly 6 hours passes."""

    min_domestic_layover: timedelta = timedelta(minutes=45)
    min_international_layover: timedelta = timedelta(minutes=90)
    max_layover: timedelta = timedelta(hours=6)
    max_stops: int = 2

    @property
    def shortest_min_layover(self) -> timedelta:
        return min(self.min_domestic_layover, self.min_international_layover)

    def classify(self, arriving: Flight, departing: Flight) -> ConnectionType:
        """Domestic only when both flights stay inside one country.

        JFK to ORD to LAX is domestic. SFO to LAX to NRT is international even though the
        first flight never leaves the US, because the passenger still crosses a border.
        """
        countries = {
            arriving.origin.country,
            arriving.destination.country,
            departing.origin.country,
            departing.destination.country,
        }
        if len(countries) == 1:
            return ConnectionType.DOMESTIC
        return ConnectionType.INTERNATIONAL

    def min_layover(self, connection: ConnectionType) -> timedelta:
        if connection is ConnectionType.DOMESTIC:
            return self.min_domestic_layover
        return self.min_international_layover

    def layover(self, arriving: Flight, departing: Flight) -> Layover | None:
        """Return the layover between two flights, or None if they cannot be connected."""
        if arriving.destination.code != departing.origin.code:
            return None
        duration = departing.departs_at - arriving.arrives_at
        connection = self.classify(arriving, departing)
        if not self.min_layover(connection) <= duration <= self.max_layover:
            return None
        return Layover(airport=arriving.destination, duration=duration, connection=connection)
