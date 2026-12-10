from collections.abc import Iterator
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.dataset import DatasetError
from app.main import create_app
from app.search import ItinerarySearch
from app.settings import Settings
from tests.conftest import SCHEDULE_FILE

JFK = {
    "code": "JFK",
    "name": "John F. Kennedy International",
    "city": "New York",
    "country": "US",
    "timezone": "America/New_York",
}
LAX = {
    "code": "LAX",
    "name": "Los Angeles International",
    "city": "Los Angeles",
    "country": "US",
    "timezone": "America/Los_Angeles",
}
ORD = {
    "code": "ORD",
    "name": "O'Hare International",
    "city": "Chicago",
    "country": "US",
    "timezone": "America/Chicago",
}


@pytest.fixture(scope="module")
def client() -> Iterator[TestClient]:
    with TestClient(create_app(Settings(schedule_file=SCHEDULE_FILE))) as test_client:
        yield test_client


def search(client: TestClient, origin: str, destination: str, date: str = "2024-03-15") -> Any:
    return client.get(
        "/api/search", params={"origin": origin, "destination": destination, "date": date}
    )


def error(response: Any) -> dict[str, Any]:
    body: dict[str, Any] = response.json()
    assert set(body) == {"error"}
    return dict(body["error"])


class TestSearch:
    def test_jfk_to_lax_returns_direct_and_connecting_options(self, client: TestClient) -> None:
        response = search(client, "JFK", "LAX")
        assert response.status_code == 200
        body = response.json()

        assert body["origin"] == JFK
        assert body["destination"] == LAX
        assert body["date"] == "2024-03-15"
        assert body["count"] == 27
        assert len(body["itineraries"]) == 27
        assert sorted({itinerary["stops"] for itinerary in body["itineraries"]}) == [0, 1, 2]

    def test_a_direct_itinerary_has_the_full_shape(self, client: TestClient) -> None:
        first = search(client, "JFK", "LAX").json()["itineraries"][0]
        assert first == {
            "id": "SP103",
            "stops": 0,
            "segments": [
                {
                    "flightNumber": "SP103",
                    "airline": "SkyPath Airways",
                    "aircraft": "A321",
                    "origin": JFK,
                    "destination": LAX,
                    "departureTime": "2024-03-15T19:30:00-04:00",
                    "arrivalTime": "2024-03-15T22:45:00-07:00",
                    "durationMinutes": 375,
                    "price": 279.0,
                }
            ],
            "layovers": [],
            "departureTime": "2024-03-15T19:30:00-04:00",
            "arrivalTime": "2024-03-15T22:45:00-07:00",
            "totalDurationMinutes": 375,
            "totalPrice": 279.0,
        }

    def test_a_connection_lists_its_layover_and_totals(self, client: TestClient) -> None:
        connection = search(client, "JFK", "LAX").json()["itineraries"][3]
        assert connection["id"] == "SP110-SP120"
        assert connection["stops"] == 1
        assert [segment["flightNumber"] for segment in connection["segments"]] == ["SP110", "SP120"]
        assert connection["layovers"] == [
            {"airport": ORD, "durationMinutes": 45, "type": "domestic"}
        ]
        assert connection["departureTime"] == "2024-03-15T07:00:00-04:00"
        assert connection["arrivalTime"] == "2024-03-15T11:30:00-07:00"
        assert connection["totalDurationMinutes"] == 450
        assert connection["totalPrice"] == 414.0
        assert sum(segment["price"] for segment in connection["segments"]) == 414.0

    def test_results_are_sorted_by_total_travel_time(self, client: TestClient) -> None:
        durations = [
            itinerary["totalDurationMinutes"]
            for itinerary in search(client, "JFK", "LAX").json()["itineraries"]
        ]
        assert durations == sorted(durations)
        assert durations[0] == 375

    def test_sfo_to_nrt_applies_the_international_minimum(self, client: TestClient) -> None:
        body = search(client, "SFO", "NRT").json()
        assert [itinerary["id"] for itinerary in body["itineraries"]] == [
            "SP511",
            "SP510",
            "SP998-SP500",
            "SP981-SP212-SP501",
            "SP971-SP232-SP501",
            "SP990-SP122-SP501",
        ]
        one_stop = body["itineraries"][2]
        assert one_stop["layovers"][0]["durationMinutes"] == 90
        assert one_stop["layovers"][0]["type"] == "international"
        assert one_stop["arrivalTime"] == "2024-03-16T15:00:00+09:00"
        # SP998 carries its price as text in the file.
        assert one_stop["segments"][0]["price"] == 95.0
        assert one_stop["totalPrice"] == 944.0

    def test_bos_to_sea_only_has_connections(self, client: TestClient) -> None:
        body = search(client, "BOS", "SEA").json()
        assert body["count"] == 13
        assert all(itinerary["stops"] >= 1 for itinerary in body["itineraries"])

    def test_syd_to_lax_crosses_the_date_line(self, client: TestClient) -> None:
        body = search(client, "SYD", "LAX").json()
        assert [itinerary["id"] for itinerary in body["itineraries"]] == ["SP541", "SP540"]
        morning = body["itineraries"][1]
        assert morning["departureTime"] == "2024-03-15T09:00:00+11:00"
        assert morning["arrivalTime"] == "2024-03-15T06:00:00-07:00"
        assert morning["totalDurationMinutes"] == 900

    def test_codes_are_trimmed_and_case_insensitive(self, client: TestClient) -> None:
        assert search(client, " jfk ", "Lax").json()["count"] == 27

    def test_a_valid_search_with_no_flights_is_not_an_error(self, client: TestClient) -> None:
        response = search(client, "JFK", "LAX", "2025-01-01")
        assert response.status_code == 200
        assert response.json()["count"] == 0
        assert response.json()["itineraries"] == []


class TestSearchValidation:
    def test_same_origin_and_destination(self, client: TestClient) -> None:
        response = search(client, "JFK", "JFK")
        assert response.status_code == 422
        assert error(response) == {
            "code": "same_origin_and_destination",
            "message": "Origin and destination must be different airports.",
            "field": "destination",
        }

    def test_unknown_origin(self, client: TestClient) -> None:
        response = search(client, "XXX", "LAX")
        assert response.status_code == 422
        assert error(response) == {
            "code": "unknown_airport",
            "message": "No airport with the code XXX is in the schedule.",
            "field": "origin",
        }

    def test_unknown_destination(self, client: TestClient) -> None:
        response = search(client, "LAX", "ZZZ")
        assert response.status_code == 422
        assert error(response)["field"] == "destination"
        assert error(response)["code"] == "unknown_airport"

    @pytest.mark.parametrize("code", ["JF", "JFKK", "J1K", "", "   ", "J F"])
    def test_malformed_airport_code(self, client: TestClient, code: str) -> None:
        response = search(client, code, "LAX")
        assert response.status_code == 422
        assert error(response) == {
            "code": "invalid_airport_code",
            "message": "Origin must be a 3-letter airport code such as JFK.",
            "field": "origin",
        }

    @pytest.mark.parametrize(
        ("date", "message"),
        [
            ("2024-3-15", "Date must look like 2024-03-15 (YYYY-MM-DD)."),
            ("15-03-2024", "Date must look like 2024-03-15 (YYYY-MM-DD)."),
            ("20240315", "Date must look like 2024-03-15 (YYYY-MM-DD)."),
            ("2024-03-15T10:00", "Date must look like 2024-03-15 (YYYY-MM-DD)."),
            ("tomorrow", "Date must look like 2024-03-15 (YYYY-MM-DD)."),
            ("2024-02-30", "2024-02-30 is not a real calendar date."),
            ("2024-13-01", "2024-13-01 is not a real calendar date."),
        ],
    )
    def test_bad_date(self, client: TestClient, date: str, message: str) -> None:
        response = search(client, "JFK", "LAX", date)
        assert response.status_code == 422
        assert error(response) == {"code": "invalid_date", "message": message, "field": "date"}

    @pytest.mark.parametrize("missing", ["origin", "destination", "date"])
    def test_missing_parameter(self, client: TestClient, missing: str) -> None:
        params = {"origin": "JFK", "destination": "LAX", "date": "2024-03-15"}
        del params[missing]
        response = client.get("/api/search", params=params)
        assert response.status_code == 422
        assert error(response) == {
            "code": "missing_parameter",
            "message": f"Missing required parameter: {missing}.",
            "field": missing,
        }


class TestScheduleEndpoints:
    def test_health(self, client: TestClient) -> None:
        response = client.get("/api/health")
        assert response.status_code == 200
        assert response.json() == {"status": "ok"}

    def test_airports_are_listed_by_code(self, client: TestClient) -> None:
        airports = client.get("/api/airports").json()["airports"]
        codes = [airport["code"] for airport in airports]
        assert len(codes) == 25
        assert codes == sorted(codes)
        assert JFK in airports

    def test_dataset_reports_what_was_loaded_and_skipped(self, client: TestClient) -> None:
        body = client.get("/api/dataset").json()
        assert body["airports"] == 25
        assert body["flights"] == 302
        assert body["departureDates"] == {"first": "2024-03-15", "last": "2024-03-16"}
        assert body["issues"] == [
            {
                "severity": "error",
                "record": "flight SP995",
                "message": "unknown origin airport 'JKF' (same letters as JFK)",
            },
            {
                "severity": "warning",
                "record": "flight SP996",
                "message": "price was the text '99', read as 99.00",
            },
            {
                "severity": "warning",
                "record": "flight SP998",
                "message": "price was the text '95.00', read as 95.00",
            },
        ]


class TestErrors:
    def test_unknown_path_uses_the_error_shape(self, client: TestClient) -> None:
        response = client.get("/api/nope")
        assert response.status_code == 404
        assert error(response) == {"code": "not_found", "message": "Not Found", "field": None}

    def test_wrong_method_uses_the_error_shape(self, client: TestClient) -> None:
        response = client.post("/api/search")
        assert response.status_code == 405
        assert error(response)["code"] == "method_not_allowed"

    def test_unexpected_failure_is_reported_without_details(
        self, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        def explode(*_: object) -> None:
            raise RuntimeError("secret internal detail")

        monkeypatch.setattr(ItinerarySearch, "find", explode)
        app = create_app(Settings(schedule_file=SCHEDULE_FILE))
        with TestClient(app, raise_server_exceptions=False) as failing_client:
            response = search(failing_client, "JFK", "LAX")
        assert response.status_code == 500
        assert error(response) == {
            "code": "internal_error",
            "message": "Something went wrong on our side. Please try again.",
            "field": None,
        }
        assert "secret" not in response.text

    def test_startup_fails_without_a_schedule(self, tmp_path: Path) -> None:
        app = create_app(Settings(schedule_file=tmp_path / "missing.json"))
        with pytest.raises(DatasetError), TestClient(app):
            pass


def test_openapi_documents_the_error_shape(client: TestClient) -> None:
    spec = client.get("/api/openapi.json").json()
    responses = spec["paths"]["/api/search"]["get"]["responses"]
    assert set(responses) == {"200", "422"}
    assert responses["422"]["content"]["application/json"]["schema"]["$ref"].endswith(
        "/ErrorResponse"
    )
    parameters = {item["name"]: item for item in spec["paths"]["/api/search"]["get"]["parameters"]}
    assert set(parameters) == {"origin", "destination", "date"}
    assert all(item["required"] for item in parameters.values())
