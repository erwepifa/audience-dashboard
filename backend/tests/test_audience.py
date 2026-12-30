"""Calculs de /api/audience, comparés à des résultats connus d'avance."""

from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.main import AUDIENCE_EXAMPLE
from tests.conftest import Db, add_session

TWO_DAYS = {"start": "2026-12-01", "end": "2026-12-02"}
FILTERED = TWO_DAYS | {"country": "FR", "device": "mobile", "section": "environment"}


def get(client: TestClient, **params: str) -> dict[str, Any]:
    response = client.get("/api/audience", params=params)
    assert response.status_code == 200, response.text
    body: dict[str, Any] = response.json()
    return body


def side(summary: dict[str, Any], key: str) -> dict[str, float | None]:
    return {name: values[key] for name, values in summary.items()}


def test_summary_and_days(client: TestClient, reference: Db, expected: dict[str, Any]) -> None:
    body = get(client, **TWO_DAYS)

    assert body["previous_period"] == {
        "start": expected["previous_start"],
        "end": expected["previous_end"],
        "days": 2,
    }
    for key in ("current", "previous", "change_pct"):
        assert side(body["summary"], key) == pytest.approx(expected[key])
    for day in body["daily"]:
        measures = {name: day[name] for name in expected["current"]}
        assert measures == pytest.approx(expected["days"][day["start"]])


def test_devices_sources_and_articles(
    client: TestClient, reference: Db, expected: dict[str, Any]
) -> None:
    body = get(client, **TWO_DAYS)

    devices = {row["code"]: row["sessions"]["current"] for row in body["devices"]}
    sources = {row["code"]: row["sessions"]["current"] for row in body["sources"]}
    assert devices == expected["sessions_by_device"]
    assert sources == expected["sessions_by_source"]
    assert sum(devices.values()) == sum(sources.values()) == 4

    articles = {
        row["id"]: {
            "views": row["views"]["current"],
            "avg_read_seconds": row["avg_read_seconds"]["current"],
            "change_pct": row["views"]["change_pct"],
        }
        for row in body["articles"]
    }
    assert articles == expected["articles"]


def test_documented_example_is_the_real_response(client: TestClient, reference: Db) -> None:
    assert get(client, **TWO_DAYS) == AUDIENCE_EXAMPLE


def test_combined_filters(client: TestClient, reference: Db, expected: dict[str, Any]) -> None:
    body = get(client, **FILTERED)

    for key in ("current", "previous"):
        assert side(body["summary"], key) == pytest.approx(expected["filtered"][key])
    # Seuls les articles de la rubrique restent.
    assert [row["id"] for row in body["articles"]] == ["A", "B"]


def test_empty_day_is_kept(client: TestClient, reference: Db) -> None:
    empty_day = get(client, **FILTERED)["daily"][1]

    assert empty_day == {
        "start": "2026-12-02",
        "end": "2026-12-02",
        "visitors": 0,
        "sessions": 0,
        "views": 0,
        "avg_session_seconds": None,  # indéfini, et non zéro
        "bounce_pct": None,
    }


def test_no_traffic_at_all(client: TestClient, reference: Db) -> None:
    body = get(client, start="2026-06-01", end="2026-06-02")

    assert body["summary"]["visitors"] == {"current": 0, "previous": 0, "change_pct": None}
    assert body["summary"]["bounce_pct"] == {"current": None, "previous": None, "change_pct": None}
    assert [row["share_pct"] for row in body["devices"]] == [None] * 3
    assert [row["views"]["current"] for row in body["articles"]] == [0, 0, 0]


def test_new_session_changes_the_answer(client: TestClient, reference: Db) -> None:
    """La réponse vient bien de la base : une ligne de plus change les chiffres."""
    add_session(reference, "s5", "2026-12-02T16:00:00+01:00", seconds=30)

    summary = get(client, **TWO_DAYS)["summary"]
    assert side(summary, "current") == pytest.approx(
        {"visitors": 4, "sessions": 5, "views": 8, "avg_session_seconds": 90, "bounce_pct": 60}
    )
