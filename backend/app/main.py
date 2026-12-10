"""Application factory and startup."""

import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI

from app.api.errors import install_error_handlers
from app.api.routes import Services, router
from app.dataset import Dataset, DatasetError, Severity, load_dataset
from app.network import FlightNetwork
from app.search import ItinerarySearch
from app.settings import Settings

logger = logging.getLogger("skypath")


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or Settings.from_env()

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
        try:
            dataset = load_dataset(settings.schedule_file)
        except DatasetError:
            logger.critical("Cannot start without a schedule: %s", settings.schedule_file)
            raise
        network = FlightNetwork(dataset.airports, dataset.flights)
        app.state.services = Services(dataset, network, ItinerarySearch(network))
        _log_summary(dataset, settings)
        yield

    app = FastAPI(
        title="SkyPath",
        summary="Flight connection search over a fixed schedule.",
        version="0.1.0",
        lifespan=lifespan,
        docs_url="/api/docs",
        redoc_url=None,
        openapi_url="/api/openapi.json",
    )
    install_error_handlers(app)
    app.include_router(router)
    return app


def _log_summary(dataset: Dataset, settings: Settings) -> None:
    logger.info(
        "Loaded %d flights and %d airports from %s",
        len(dataset.flights),
        len(dataset.airports),
        settings.schedule_file,
    )
    for issue in dataset.issues:
        if issue.severity is Severity.ERROR:
            logger.warning("Skipped %s: %s", issue.record, issue.message)
        else:
            logger.info("Kept %s: %s", issue.record, issue.message)


app = create_app()
