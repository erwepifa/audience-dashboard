"""Générateur de données, essayé sur quelques jours."""

from collections import Counter
from datetime import date

from app.seed import PARIS, generate, load
from tests.conftest import Db

FIRST, LAST = date(2026, 12, 23), date(2026, 12, 26)


def count(db: Db) -> tuple[object, ...]:
    row = db.execute("""
        SELECT (SELECT count(*) FROM articles), (SELECT count(*) FROM sessions),
               (SELECT count(*) FROM page_views), (SELECT count(*) FROM demo_dataset)
    """).fetchone()
    assert row is not None
    return row


def test_same_rows_every_time() -> None:
    assert generate(FIRST, LAST) == generate(FIRST, LAST)


def test_generated_rows_are_coherent() -> None:
    sessions, page_views = generate(FIRST, LAST)

    days = Counter(row[2].astimezone(PARIS).date() for row in sessions)
    assert set(days) == {date(2026, 12, day) for day in (23, 24, 25, 26)}
    assert max(days, key=lambda day: days[day]) == date(2026, 12, 24)  # le pic

    reading: Counter[str] = Counter()
    for _, session_id, _, _, seconds in page_views:
        reading[session_id] += seconds
    assert all(reading[row[0]] <= row[7] for row in sessions)
    assert len({row[1] for row in sessions}) < len(sessions)  # des visiteurs reviennent


def test_loading_twice_adds_nothing(db: Db) -> None:
    assert load(db, FIRST, LAST) is True
    first_load = count(db)
    assert first_load[0] == 15

    assert load(db, FIRST, LAST) is False
    assert count(db) == first_load

    assert load(db, FIRST, LAST, reset=True) is True
    assert count(db) == first_load
