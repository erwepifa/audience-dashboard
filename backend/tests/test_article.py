"""Détail d'un article."""

import pytest
from fastapi.testclient import TestClient

from tests.conftest import Db

TWO_DAYS = {"start": "2026-12-01", "end": "2026-12-02"}


def test_article_detail(client: TestClient, reference: Db) -> None:
    body = client.get("/api/articles/A", params=TWO_DAYS).json()

    assert body["article"]["title"]["en"] == "How the glaciers of the Alps are changing"
    assert body["views"] == {"current": 4, "previous": 1, "change_pct": 300}
    # (50 + 25 + 80 + 70) / 4 vues
    assert body["avg_read_seconds"]["current"] == pytest.approx(56.25)
    assert body["daily"] == [
        {
            "current": {"date": "2026-12-01", "views": 2},
            "previous": {"date": "2026-11-29", "views": 1},
        },
        {
            "current": {"date": "2026-12-02", "views": 2},
            "previous": {"date": "2026-11-30", "views": 0},
        },
    ]


def test_detail_and_list_agree_with_the_same_filters(client: TestClient, reference: Db) -> None:
    filters = TWO_DAYS | {"country": "FR", "device": "mobile", "section": "environment"}
    rows = client.get("/api/audience", params=filters).json()["articles"]

    for row in rows:
        detail = client.get(f"/api/articles/{row['id']}", params=filters).json()
        assert detail["views"] == row["views"]
        assert detail["avg_read_seconds"] == row["avg_read_seconds"]
        assert sum(day["current"]["views"] for day in detail["daily"]) == row["views"]["current"]


def test_article_outside_the_filtered_section_has_no_view(
    client: TestClient, reference: Db
) -> None:
    body = client.get("/api/articles/C", params=TWO_DAYS | {"section": "culture"}).json()

    assert body["views"] == {"current": 0, "previous": 0, "change_pct": None}
    assert body["avg_read_seconds"]["current"] is None
