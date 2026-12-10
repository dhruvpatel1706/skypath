from pathlib import Path

import pytest

from app.dataset import Dataset, load_dataset
from app.network import FlightNetwork

SCHEDULE_FILE = Path(__file__).resolve().parents[2] / "flights.json"


@pytest.fixture(scope="session")
def schedule() -> Dataset:
    return load_dataset(SCHEDULE_FILE)


@pytest.fixture(scope="session")
def network(schedule: Dataset) -> FlightNetwork:
    return FlightNetwork(schedule.airports, schedule.flights)
