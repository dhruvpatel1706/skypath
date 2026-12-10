"""Runtime settings, read from the environment."""

import os
from dataclasses import dataclass
from pathlib import Path

DEFAULT_SCHEDULE_FILE = Path(__file__).resolve().parents[2] / "flights.json"


@dataclass(frozen=True, slots=True)
class Settings:
    schedule_file: Path = DEFAULT_SCHEDULE_FILE

    @classmethod
    def from_env(cls) -> Settings:
        configured = os.environ.get("SKYPATH_SCHEDULE_FILE")
        return cls(schedule_file=Path(configured)) if configured else cls()
