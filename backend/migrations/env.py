"""Branche Alembic sur la base désignée par DATABASE_URL."""

from alembic import context
from sqlalchemy import create_engine

from app.db import database_url

# SQLAlchemy (utilisé seulement par Alembic) a besoin du nom du pilote dans l'adresse.
engine = create_engine(database_url().replace("postgresql://", "postgresql+psycopg://", 1))

with engine.connect() as connection:
    context.configure(connection=connection)
    with context.begin_transaction():
        context.run_migrations()
