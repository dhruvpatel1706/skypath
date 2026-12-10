"""Conversion from airport wall-clock time to UTC."""

from datetime import UTC, datetime
from zoneinfo import ZoneInfo


class NonexistentLocalTimeError(ValueError):
    """The wall-clock time is skipped by a daylight-saving change in that zone."""


def to_utc(local: datetime, zone: ZoneInfo) -> datetime:
    """Return the UTC instant for a naive wall-clock time read in ``zone``.

    A time that falls in the hour skipped when clocks go forward does not exist, so it
    is rejected instead of being shifted silently. A time that occurs twice when clocks
    go back resolves to the first occurrence.
    """
    if local.tzinfo is not None:
        raise ValueError("expected a wall-clock time without a UTC offset")
    instant = local.replace(tzinfo=zone).astimezone(UTC)
    if instant.astimezone(zone).replace(tzinfo=None) != local:
        raise NonexistentLocalTimeError(f"{local.isoformat()} does not exist in {zone.key}")
    return instant
