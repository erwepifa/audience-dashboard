"""Règles garanties par la base elle-même."""

import psycopg
import pytest

from tests.conftest import Db


def test_a_session_stays_in_one_section(reference: Db) -> None:
    # s1 est une session « environment », l'article C est dans « sport » : aucune rubrique
    # ne peut satisfaire les deux clés étrangères.
    for section in ("environment", "sport"):
        with pytest.raises(psycopg.errors.ForeignKeyViolation):
            reference.execute("INSERT INTO page_views VALUES (99, 's1', 'C', %s, 10)", [section])


def test_codes_and_durations_are_checked(reference: Db) -> None:
    for change in ("country = 'XX'", "device = 'watch'", "duration_seconds = -1"):
        with pytest.raises(psycopg.errors.CheckViolation):
            reference.execute(f"UPDATE sessions SET {change} WHERE id = 's1'")
