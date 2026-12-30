"""Refus et pannes : un seul format d'erreur."""

from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient

from app.db import create_pool
from app.main import app
from tests.conftest import Db

ROUTES = ["/api/audience", "/api/audience.csv", "/api/articles/A"]


@pytest.mark.parametrize("route", ROUTES)
@pytest.mark.parametrize(
    ("query", "code", "field"),
    [
        ("start=2026-02-30", "invalid_parameter", "start"),
        ("start=1764547200", "invalid_parameter", "start"),
        ("end=2026-12-02T10:00:00", "invalid_parameter", "end"),
        ("start=", "invalid_parameter", "start"),
        ("country=XX", "invalid_parameter", "country"),
        ("country=fr", "invalid_parameter", "country"),
        ("section=politics", "invalid_parameter", "section"),
        ("device=watch", "invalid_parameter", "device"),
        ("pays=FR", "unknown_parameter", "pays"),
        ("start=2025-12-31", "date_out_of_range", "start"),
        ("end=2026-12-31", "date_out_of_range", "end"),
        ("start=2026-12-10&end=2026-12-09", "dates_reversed", "end"),
        ("start=2026-01-01&end=2026-04-01", "range_too_long", "end"),  # 91 jours
    ],
)
def test_refused_filters(client: TestClient, route: str, query: str, code: str, field: str) -> None:
    response = client.get(f"{route}?{query}")

    assert response.status_code == 422
    error = response.json()["error"]
    assert (error["code"], error["field"]) == (code, field)
    assert error["message"]


@pytest.mark.parametrize(
    ("url", "code"),
    [
        ("/api/audience?granularity=month", "invalid_parameter"),
        ("/api/audience?lang=fr", "unknown_parameter"),
        ("/api/audience.csv?lang=de", "invalid_parameter"),
        ("/api/audience.csv?granularity=week", "unknown_parameter"),
        ("/api/articles/A?granularity=week", "unknown_parameter"),
    ],
)
def test_options_belong_to_one_route(client: TestClient, url: str, code: str) -> None:
    response = client.get(url)

    assert response.status_code == 422
    assert response.json()["error"]["code"] == code


def test_not_found(client: TestClient, reference: Db) -> None:
    unknown_article = client.get("/api/articles/unknown")
    unknown_page = client.get("/api/unknown")

    assert unknown_article.status_code == unknown_page.status_code == 404
    assert unknown_article.json()["error"]["code"] == "article_not_found"
    assert unknown_page.json()["error"]["code"] == "not_found"


def test_health(client: TestClient) -> None:
    response = client.get("/api/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok", "database": "ok"}


@pytest.fixture
def database_down(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> Iterator[None]:
    """Branche l'API sur une adresse où rien n'écoute, puis rétablit la vraie base."""
    monkeypatch.setenv("DATABASE_URL", "postgresql://secret_user:secret@127.0.0.1:1/none")
    working_pool = app.state.pool
    with create_pool() as unreachable:
        app.state.pool = unreachable
        yield
        app.state.pool = working_pool


@pytest.mark.parametrize("route", ["/api/health", "/api/audience"])
def test_database_down(client: TestClient, database_down: None, route: str) -> None:
    response = client.get(route)

    assert response.status_code == 503
    assert response.json()["error"]["code"] == "database_unavailable"
    assert "secret" not in response.text


def test_recovers_after_connections_are_cut(client: TestClient, db: Db) -> None:
    assert client.get("/api/health").status_code == 200
    db.execute(
        "SELECT pg_terminate_backend(pid) FROM pg_stat_activity"
        " WHERE datname = current_database() AND pid <> pg_backend_pid()"
    )
    assert client.get("/api/health").status_code == 200


def test_unexpected_error_hides_details(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    def fail(*args: object) -> None:
        raise ValueError("détail interne")

    monkeypatch.setattr("app.main.build_audience", fail)
    # Ce client renvoie la réponse 500 au lieu de relancer l'exception Python.
    response = TestClient(app, raise_server_exceptions=False).get("/api/audience")

    assert response.status_code == 500
    assert response.json()["error"]["code"] == "internal_error"
    assert "détail interne" not in response.text


def test_documentation_lists_filters_and_errors(client: TestClient) -> None:
    assert client.get("/docs").status_code == 200
    operation = client.get("/openapi.json").json()["paths"]["/api/audience"]["get"]

    names = {parameter["name"] for parameter in operation["parameters"]}
    assert names == {"start", "end", "country", "section", "device", "granularity"}
    assert set(operation["responses"]) == {"200", "422", "503"}
    assert "example" in operation["responses"]["200"]["content"]["application/json"]
