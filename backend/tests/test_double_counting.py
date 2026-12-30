"""Le piège du double comptage, expliqué par l'exemple.

Du 1er au 2 décembre, quatre sessions :

    session  visiteur  durée   pages
    s1       v1        120 s   2
    s2       v2         60 s   1
    s3       v3         30 s   1
    s4       v1        210 s   3   <- le visiteur v1 revient

Une jointure directe entre sessions et pages répète s4 trois fois, donc ses 210 s aussi.
"""

import pytest
from fastapi.testclient import TestClient

from tests.conftest import Db

TWO_DAYS = {"start": "2026-12-01", "end": "2026-12-02"}


def test_a_session_with_three_pages_counts_once(client: TestClient, reference: Db) -> None:
    summary = client.get("/api/audience", params=TWO_DAYS).json()["summary"]

    assert summary["sessions"]["current"] == 4
    assert summary["views"]["current"] == 7
    # (120 + 60 + 30 + 210) / 4 = 105. La moyenne des deux jours, (70 + 210) / 2, donnerait 140.
    assert summary["avg_session_seconds"]["current"] == pytest.approx(105)


def test_a_naive_join_gives_the_wrong_average(reference: Db) -> None:
    """La requête à ne pas écrire : elle prouve que ces données révèlent bien l'erreur."""
    row = reference.execute("""
        SELECT avg(duration_seconds)::float8
        FROM sessions JOIN page_views ON page_views.session_id = sessions.id
        WHERE started_at >= '2026-12-01T00:00:00+01:00'
    """).fetchone()

    assert row is not None
    assert row[0] == pytest.approx((120 * 2 + 60 + 30 + 210 * 3) / 7)  # environ 137, pas 105


def test_a_returning_visitor_counts_once(client: TestClient, reference: Db) -> None:
    body = client.get("/api/audience", params=TWO_DAYS).json()

    assert [day["visitors"] for day in body["daily"]] == [3, 1]
    # v1 est venu les deux jours : 3 visiteurs distincts sur la période, pas 3 + 1 = 4.
    assert body["summary"]["visitors"]["current"] == 3
