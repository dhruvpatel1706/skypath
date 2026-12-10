from datetime import UTC, datetime
from zoneinfo import ZoneInfo

import pytest

from app.localtime import NonexistentLocalTimeError, to_utc


def utc(year: int, month: int, day: int, hour: int, minute: int = 0) -> datetime:
    return datetime(year, month, day, hour, minute, tzinfo=UTC)


@pytest.mark.parametrize(
    ("local", "zone", "expected"),
    [
        # US clocks moved forward on 10 March 2024, so New York is already on UTC-4.
        (datetime(2024, 3, 15, 8, 30), "America/New_York", utc(2024, 3, 15, 12, 30)),
        # Europe does not change until 31 March 2024.
        (datetime(2024, 3, 15, 8, 0), "Europe/Paris", utc(2024, 3, 15, 7, 0)),
        (datetime(2024, 3, 15, 9, 0), "Europe/London", utc(2024, 3, 15, 9, 0)),
        # Arizona never observes daylight saving time.
        (datetime(2024, 3, 15, 6, 0), "America/Phoenix", utc(2024, 3, 15, 13, 0)),
        (datetime(2024, 3, 15, 6, 30), "America/Los_Angeles", utc(2024, 3, 15, 13, 30)),
        # Sydney is still on daylight time (UTC+11), so 09:00 is the previous day in UTC.
        (datetime(2024, 3, 15, 9, 0), "Australia/Sydney", utc(2024, 3, 14, 22, 0)),
        (datetime(2024, 3, 16, 15, 0), "Asia/Tokyo", utc(2024, 3, 16, 6, 0)),
    ],
)
def test_converts_wall_clock_time_to_utc(local: datetime, zone: str, expected: datetime) -> None:
    assert to_utc(local, ZoneInfo(zone)) == expected


def test_rejects_a_time_skipped_by_daylight_saving() -> None:
    with pytest.raises(NonexistentLocalTimeError):
        to_utc(datetime(2024, 3, 10, 2, 30), ZoneInfo("America/New_York"))


def test_ambiguous_time_resolves_to_the_first_occurrence() -> None:
    # 01:30 happens twice on 3 November 2024 in New York. The first one is still UTC-4.
    assert to_utc(datetime(2024, 11, 3, 1, 30), ZoneInfo("America/New_York")) == utc(
        2024, 11, 3, 5, 30
    )


def test_rejects_a_time_that_already_carries_an_offset() -> None:
    with pytest.raises(ValueError, match="without a UTC offset"):
        to_utc(datetime(2024, 3, 15, 8, 0, tzinfo=UTC), ZoneInfo("America/New_York"))
