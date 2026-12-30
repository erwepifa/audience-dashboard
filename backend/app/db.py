"""Connexion à PostgreSQL."""

import os
from typing import Any

from psycopg import Connection, IsolationLevel
from psycopg_pool import ConnectionPool

type Database = ConnectionPool[Connection[tuple[Any, ...]]]


def database_url() -> str:
    """Adresse de la base, fournie par l'environnement."""
    url = os.environ.get("DATABASE_URL")
    if not url:
        raise RuntimeError("La variable d'environnement DATABASE_URL est absente.")
    return url


def _configure(conn: Connection[tuple[Any, ...]]) -> None:
    # Une réponse assemble plusieurs requêtes : REPEATABLE READ leur montre à toutes
    # la même photo de la base. L'API ne fait que lire.
    conn.isolation_level = IsolationLevel.REPEATABLE_READ
    conn.read_only = True


def create_pool() -> Database:
    """Prépare les connexions. L'API démarre même si la base est encore absente."""
    return ConnectionPool(
        database_url(),
        min_size=1,
        max_size=5,
        timeout=3,  # attente maximale d'une connexion avant de répondre 503
        reconnect_timeout=5,  # abandon rapide : la requête suivante relance un essai
        configure=_configure,
        check=ConnectionPool.check_connection,  # écarte les connexions coupées
        # La compilation JIT de PostgreSQL coûte ici plus de temps qu'elle n'en gagne.
        # Sans requête préparée, il choisit son plan selon la période vraiment demandée.
        kwargs={"connect_timeout": 3, "options": "-c jit=off", "prepare_threshold": None},
        open=False,
    )
