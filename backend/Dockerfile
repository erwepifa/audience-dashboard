# syntax=docker/dockerfile:1
FROM python:3.13-slim AS base
COPY --from=ghcr.io/astral-sh/uv:0.11.7 /uv /usr/local/bin/uv
ENV UV_LINK_MODE=copy UV_PYTHON_DOWNLOADS=never PYTHONUNBUFFERED=1 PATH="/srv/.venv/bin:$PATH"
WORKDIR /srv
COPY pyproject.toml uv.lock ./

# Dépendances de production, exactement celles du fichier de verrouillage.
FROM base AS dependencies
RUN uv sync --locked --no-dev

FROM base AS test
RUN uv sync --locked
COPY . .
CMD ["sh", "-c", "ruff check . && ruff format --check . && mypy && pytest"]

# Image de service : ni uv, ni outils de test, et un utilisateur sans privilèges.
FROM python:3.13-slim AS runtime
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 PATH="/srv/.venv/bin:$PATH"
WORKDIR /srv
COPY --from=dependencies /srv/.venv ./.venv
COPY alembic.ini ./
COPY migrations ./migrations
COPY app ./app
RUN useradd --system --no-create-home audience
USER audience
EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
