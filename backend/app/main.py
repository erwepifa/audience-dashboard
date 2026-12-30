"""API Audience : les routes et le format d'erreur unique."""

import json
import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Annotated, Any

import psycopg
from fastapi import FastAPI, Query, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException

from app.csv_export import build_csv, filename
from app.db import Database, create_pool
from app.filters import AudienceFilters, CsvFilters, Filters
from app.queries import ping
from app.schemas import ArticleResponse, AudienceResponse, ErrorDetail, ErrorResponse, Health
from app.service import ArticleNotFoundError, build_article, build_audience

logger = logging.getLogger("audience")


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    pool = create_pool()
    pool.open()
    app.state.pool = pool
    yield
    pool.close()


# Exemple montré dans /docs. Un test vérifie que l'API renvoie exactement cette réponse.
AUDIENCE_EXAMPLE = json.loads(
    Path(__file__).with_name("example_response.json").read_text(encoding="utf-8")
)


def _error_doc(description: str, code: str, message: str, field: str | None) -> dict[str, Any]:
    example = {"error": {"code": code, "message": message, "field": field}}
    return {
        "model": ErrorResponse,
        "description": description,
        "content": {"application/json": {"example": example}},
    }


ERROR_422 = _error_doc(
    "Paramètre refusé : invalid_parameter, unknown_parameter, date_out_of_range, "
    "dates_reversed ou range_too_long",
    "range_too_long",
    "La période ne peut pas dépasser 90 jours.",
    "end",
)
ERROR_404 = _error_doc(
    "Article inconnu", "article_not_found", "Cet article n'existe pas.", "article_id"
)
ERROR_503 = _error_doc(
    "PostgreSQL ne répond pas",
    "database_unavailable",
    "La base de données ne répond pas. Réessayez dans un instant.",
    None,
)

app = FastAPI(
    title="Audience",
    version="1.0.0",
    description=(
        "Audience d'un média européen fictif. Dates en jours civils Europe/Paris, bornes "
        "incluses. Durées en secondes, pourcentages sur 100, nombres non arrondis. "
        "`null` = valeur indéfinie."
    ),
    lifespan=lifespan,
)


@app.get("/api/health", responses={503: ERROR_503}, summary="État de l'API et de la base")
def health(request: Request) -> Health:
    pool: Database = request.app.state.pool
    with pool.connection() as conn:
        ping(conn)
    return Health()


@app.get(
    "/api/audience",
    responses={
        200: {"content": {"application/json": {"example": AUDIENCE_EXAMPLE}}},
        422: ERROR_422,
        503: ERROR_503,
    },
    summary="Indicateurs, courbe, appareils, sources et articles",
)
def audience(request: Request, filters: Annotated[AudienceFilters, Query()]) -> AudienceResponse:
    pool: Database = request.app.state.pool
    # Une connexion = une transaction : toutes les requêtes voient les mêmes données.
    with pool.connection() as conn:
        return build_audience(conn, filters)


@app.get(
    "/api/audience.csv",
    responses={
        200: {"content": {"text/csv": {}}, "description": "Un fichier CSV, une ligne par jour"},
        422: ERROR_422,
        503: ERROR_503,
    },
    response_class=Response,
    summary="Export quotidien",
)
def audience_csv(request: Request, filters: Annotated[CsvFilters, Query()]) -> Response:
    pool: Database = request.app.state.pool
    with pool.connection() as conn:
        content = build_csv(conn, filters)
    return Response(
        content,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename(filters)}"'},
    )


@app.get(
    "/api/articles/{article_id}",
    responses={404: ERROR_404, 422: ERROR_422, 503: ERROR_503},
    summary="Détail d'un article",
)
def article(
    request: Request, article_id: str, filters: Annotated[Filters, Query()]
) -> ArticleResponse:
    pool: Database = request.app.state.pool
    with pool.connection() as conn:
        return build_article(conn, filters, article_id)


# --- Erreurs : toujours {"error": {"code", "message", "field"}} ---


def _error(status: int, code: str, message: str, field: str | None = None) -> JSONResponse:
    body = ErrorResponse(error=ErrorDetail(code=code, message=message, field=field))
    return JSONResponse(body.model_dump(), status_code=status)


OUR_CODES = {"invalid_parameter", "date_out_of_range", "dates_reversed", "range_too_long"}


@app.exception_handler(RequestValidationError)
def on_invalid_request(request: Request, exc: RequestValidationError) -> JSONResponse:
    first = exc.errors()[0]
    # Erreur sur un paramètre : son nom termine « loc ». Erreur sur la période : voir « ctx ».
    field = first.get("ctx", {}).get("field") or str(first["loc"][-1])
    if first["type"] == "extra_forbidden":
        return _error(422, "unknown_parameter", f"Le paramètre « {field} » n'existe pas.", field)
    if first["type"] in OUR_CODES:
        return _error(422, first["type"], first["msg"], field)
    return _error(422, "invalid_parameter", f"Valeur refusée pour « {field} ».", field)


@app.exception_handler(ArticleNotFoundError)
def on_article_not_found(request: Request, exc: ArticleNotFoundError) -> JSONResponse:
    return _error(404, "article_not_found", "Cet article n'existe pas.", "article_id")


@app.exception_handler(psycopg.OperationalError)
def on_database_error(request: Request, exc: psycopg.OperationalError) -> JSONResponse:
    logger.warning("Base de données indisponible : %s", type(exc).__name__)
    return _error(
        503, "database_unavailable", "La base de données ne répond pas. Réessayez dans un instant."
    )


@app.exception_handler(HTTPException)
def on_http_error(request: Request, exc: HTTPException) -> JSONResponse:
    if exc.status_code == 404:
        return _error(404, "not_found", "Cette adresse n'existe pas.")
    return _error(exc.status_code, "invalid_request", "Cette requête n'est pas acceptée.")


@app.exception_handler(Exception)
def on_unexpected_error(request: Request, exc: Exception) -> JSONResponse:
    # Le serveur consigne le détail dans son journal ; le client n'en voit rien.
    return _error(500, "internal_error", "Une erreur inattendue est survenue.")
