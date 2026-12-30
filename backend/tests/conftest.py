"""Base de test réelle : schéma posé par la migration, tables vidées avant chaque test."""

import csv
import json
import os
from collections.abc import Iterator
from pathlib import Path
from typing import Any

import psycopg
import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from psycopg import sql
from psycopg.conninfo import conninfo_to_dict

BACKEND = Path(__file__).parent.parent
FIXTURES = Path(__file__).parent / "fixtures"
TEST_URL = os.environ.get(
    "TEST_DATABASE_URL", "postgresql://audience:audience@127.0.0.1:54330/audience_test"
)

# Les tests effacent des tables : ils refusent toute base qui n'est pas réservée aux tests.
if not str(conninfo_to_dict(TEST_URL).get("dbname", "")).endswith("_test"):
    pytest.exit("Refus : le nom de la base de test doit finir par « _test ».", returncode=2)

os.environ["DATABASE_URL"] = TEST_URL  # lu par l'API et par Alembic

type Db = psycopg.Connection[tuple[Any, ...]]


@pytest.fixture(scope="session")
def migrated_database() -> None:
    config = Config(BACKEND / "alembic.ini")
    config.set_main_option("script_location", str(BACKEND / "migrations"))
    command.upgrade(config, "head")


@pytest.fixture
def db(migrated_database: None) -> Iterator[Db]:
    """Connexion à une base vide. Chaque instruction est validée aussitôt."""
    with psycopg.connect(TEST_URL, autocommit=True) as conn:
        conn.execute("TRUNCATE demo_dataset, page_views, sessions, articles")
        yield conn


def load_csv(conn: Db, table: str, name: str) -> None:
    """Insère un petit CSV ; la première colonne du fichier est la clé « id »."""
    with (FIXTURES / name).open(encoding="utf-8", newline="") as file:
        header, *rows = csv.reader(file)
    query = sql.SQL("INSERT INTO {} ({}) VALUES ({})").format(
        sql.Identifier(table),
        sql.SQL(", ").join(map(sql.Identifier, ["id", *header[1:]])),
        sql.SQL(", ").join(sql.Placeholder() * len(header)),
    )
    with conn.cursor() as cursor:
        cursor.executemany(query, rows)


@pytest.fixture
def reference(db: Db) -> Db:
    """Le petit jeu de référence : 3 articles, 6 sessions, 9 pages vues."""
    load_csv(db, "articles", "articles.csv")
    load_csv(db, "sessions", "sessions.csv")
    # La rubrique d'une page est toujours celle de sa session.
    with (FIXTURES / "pages.csv").open(encoding="utf-8", newline="") as file:
        for page in csv.DictReader(file):
            db.execute(
                "INSERT INTO page_views (id, session_id, article_id, section, read_seconds)"
                " SELECT %s, id, %s, section, %s FROM sessions WHERE id = %s",
                [page["view_id"], page["article_id"], page["read_seconds"], page["session_id"]],
            )
    return db


@pytest.fixture(scope="session")
def expected() -> dict[str, Any]:
    """Résultats attendus, calculés à part et non par l'API."""
    content: dict[str, Any] = json.loads((FIXTURES / "attendus.json").read_text("utf-8"))
    return content


@pytest.fixture(scope="session")
def client(migrated_database: None) -> Iterator[TestClient]:
    from app.main import app

    with TestClient(app) as test_client:
        yield test_client


def add_session(
    conn: Db,
    session_id: str,
    started_at: str,
    *,
    visitor: str | None = None,
    pages: int = 1,
    seconds: int = 30,
) -> None:
    """Ajoute une session « environnement » en France, sur mobile, lisant l'article A."""
    conn.execute(
        "INSERT INTO articles VALUES ('A', 'environment', 'Titre', 'Title') ON CONFLICT DO NOTHING"
    )
    conn.execute(
        "INSERT INTO sessions VALUES (%s, %s, %s, 'FR', 'mobile', 'organic', 'environment', %s)",
        [session_id, visitor or f"visitor-{session_id}", started_at, seconds],
    )
    conn.execute(
        "INSERT INTO page_views"
        " SELECT coalesce((SELECT max(id) FROM page_views), 0) + n, %s, 'A', 'environment', 10"
        " FROM generate_series(1, %s) AS n",
        [session_id, pages],
    )
