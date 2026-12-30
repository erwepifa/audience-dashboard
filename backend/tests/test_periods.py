"""Périodes, semaines et jours civils à Paris."""

from datetime import date, timedelta

import pytest
from fastapi.testclient import TestClient

from tests.conftest import Db, add_session


@pytest.mark.parametrize("days", [1, 7, 8, 14, 30, 90])
def test_every_day_is_present(client: TestClient, db: Db, days: int) -> None:
    end = date(2026, 12, 30)
    start = end - timedelta(days=days - 1)
    body = client.get("/api/audience", params={"start": str(start), "end": str(end)}).json()

    calendar = [str(start + timedelta(days=n)) for n in range(days)]
    assert [day["start"] for day in body["daily"]] == calendar
    assert [pair["current"]["start"] for pair in body["trend"]] == calendar
    assert body["period"]["days"] == body["previous_period"]["days"] == days
    assert body["previous_period"]["end"] == str(start - timedelta(days=1))


@pytest.mark.parametrize(
    ("start", "end", "last_block"),
    [
        ("2026-12-01", "2026-12-08", ("2026-12-08", "2026-12-08")),  # 7 + 1
        ("2026-12-01", "2026-12-30", ("2026-12-29", "2026-12-30")),  # 4 x 7 + 2
    ],
)
def test_weeks_keep_the_last_partial_block(
    client: TestClient, db: Db, start: str, end: str, last_block: tuple[str, str]
) -> None:
    params = {"start": start, "end": end, "granularity": "week"}
    trend = client.get("/api/audience", params=params).json()["trend"]

    blocks = [(pair["current"]["start"], pair["current"]["end"]) for pair in trend]
    assert blocks[0] == ("2026-12-01", "2026-12-07")
    assert blocks[-1] == last_block
    assert len(blocks) == (2 if end == "2026-12-08" else 5)


def test_week_counts_a_returning_visitor_once(client: TestClient, db: Db) -> None:
    add_session(db, "a", "2026-12-01T10:00:00+01:00", visitor="v", seconds=10)
    add_session(db, "b", "2026-12-07T10:00:00+01:00", visitor="v", seconds=20, pages=2)
    add_session(db, "c", "2026-12-08T10:00:00+01:00", visitor="v", seconds=90)

    params = {"start": "2026-12-01", "end": "2026-12-08", "granularity": "week"}
    body = client.get("/api/audience", params=params).json()
    first, last = (pair["current"] for pair in body["trend"])

    assert (first["visitors"], first["sessions"], first["views"]) == (1, 2, 3)
    assert (first["avg_session_seconds"], first["bounce_pct"]) == (15, 50)
    assert (last["visitors"], last["sessions"], last["avg_session_seconds"]) == (1, 1, 90)
    assert body["summary"]["visitors"]["current"] == 1


def test_first_quarter_compares_with_the_previous_year(client: TestClient, db: Db) -> None:
    add_session(db, "oldest", "2025-10-03T00:00:00+02:00")
    add_session(db, "too-old", "2025-10-02T23:59:59+02:00")

    params = {"start": "2026-01-01", "end": "2026-03-31"}
    body = client.get("/api/audience", params=params).json()

    assert body["period"]["days"] == 90
    assert body["previous_period"] == {"start": "2025-10-03", "end": "2025-12-31", "days": 90}
    assert body["summary"]["sessions"]["previous"] == 1


@pytest.mark.parametrize(
    ("day", "first_instant", "last_instant", "hours"),
    [
        ("2026-12-10", "2026-12-09T23:00:00Z", "2026-12-10T22:59:59Z", 24),
        ("2026-03-29", "2026-03-28T23:00:00Z", "2026-03-29T21:59:59Z", 23),  # heure d'été
        ("2026-10-25", "2026-10-24T22:00:00Z", "2026-10-25T22:59:59Z", 25),  # heure d'hiver
    ],
)
def test_a_day_runs_from_midnight_to_midnight_in_paris(
    client: TestClient, db: Db, day: str, first_instant: str, last_instant: str, hours: int
) -> None:
    # Quatre sessions : une seconde avant le jour, à ses deux extrémités, une seconde après.
    add_session(db, "first", first_instant)
    add_session(db, "last", last_instant)
    db.execute(
        "INSERT INTO sessions SELECT 'before', 'x', started_at - interval '1 second',"
        " country, device, source, section, 30 FROM sessions WHERE id = 'first'"
    )
    db.execute(
        "INSERT INTO sessions SELECT 'after', 'y', started_at + interval '1 second',"
        " country, device, source, section, 30 FROM sessions WHERE id = 'last'"
    )
    length = db.execute(
        "SELECT extract(epoch FROM %s::timestamptz - %s::timestamptz) + 1",
        [last_instant, first_instant],
    ).fetchone()
    assert length == (hours * 3600,)

    alone = client.get("/api/audience", params={"start": day, "end": day}).json()
    assert alone["summary"]["sessions"]["current"] == 2
    assert alone["summary"]["sessions"]["previous"] == 1

    around = {
        "start": str(date.fromisoformat(day) - timedelta(days=1)),
        "end": str(date.fromisoformat(day) + timedelta(days=1)),
    }
    daily = client.get("/api/audience", params=around).json()["daily"]
    assert [point["sessions"] for point in daily] == [1, 2, 1]
