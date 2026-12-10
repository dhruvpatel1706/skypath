from pathlib import Path

import pytest

from app.dataset import Dataset, load_dataset

SCHEDULE_FILE = Path(__file__).resolve().parents[2] / "flights.json"


@pytest.fixture(scope="session")
def schedule() -> Dataset:
    return load_dataset(SCHEDULE_FILE)
