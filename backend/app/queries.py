"""Toutes les requêtes SQL. Les valeurs passent toujours en paramètres, jamais dans le texte."""

from dataclasses import dataclass
from datetime import date
from typing import Any

from psycopg import Connection
from psycopg.rows import class_row

from app.filters import Filters, Period, SectionCode

type Conn = Connection[tuple[Any, ...]]


@dataclass(frozen=True)
class BucketMetrics:
    """Mesures d'un bloc de jours."""

    start: date
    end: date
    visitors: int
    sessions: int
    views: int
    avg_session_seconds: float | None
    bounce_pct: float | None
    mobile: int
    desktop: int
    tablet: int
    organic: int
    direct: int
    social: int
    referral: int
    newsletter: int


@dataclass(frozen=True)
class ArticleMetrics:
    """Mesures d'un article sur la période courante et sur la précédente."""

    id: str
    section: SectionCode
    title_fr: str
    title_en: str
    views: int
    previous_views: int
    avg_read_seconds: float | None
    previous_avg_read_seconds: float | None


# Sessions retenues par les filtres. Le jour civil de Paris est converti en instants précis :
# de minuit le premier jour (inclus) à minuit le lendemain du dernier jour (exclu).
# La colonne started_at reste nue dans le WHERE, donc son index est utilisable.
SELECTED_SESSIONS = """
    SELECT id, visitor_id, device, source, duration_seconds,
           (started_at AT TIME ZONE 'Europe/Paris')::date AS day
    FROM sessions
    WHERE started_at >= %(start)s::date::timestamp AT TIME ZONE 'Europe/Paris'
      AND started_at < (%(end)s::date + 1)::timestamp AT TIME ZONE 'Europe/Paris'
      AND (%(country)s::text IS NULL OR country = %(country)s)
      AND (%(section)s::text IS NULL OR section = %(section)s)
      AND (%(device)s::text IS NULL OR device = %(device)s)
"""

METRICS_BY_BUCKET = f"""
WITH selected_sessions AS ({SELECTED_SESSIONS}),

-- Une session de 3 pages donne 3 lignes dans page_views. On compte donc les pages AVANT
-- de joindre : il reste une seule ligne par session, et sa durée n'est ajoutée qu'une fois.
pages_per_session AS (
    SELECT page_views.session_id, count(*) AS pages
    FROM page_views
    JOIN selected_sessions ON selected_sessions.id = page_views.session_id
    GROUP BY page_views.session_id
),

-- Tous les blocs de la période, même ceux qui n'ont aucune session.
buckets AS (
    SELECT first_day::date AS bucket_start,
           least(first_day::date + %(bucket_days)s::int - 1, %(end)s::date) AS bucket_end
    FROM generate_series(
        %(start)s::date::timestamp, %(end)s::date::timestamp,
        make_interval(days => %(bucket_days)s::int)
    ) AS first_day
)

SELECT bucket_start AS start,
       bucket_end AS "end",
       count(DISTINCT s.visitor_id) AS visitors,
       count(s.id) AS sessions,
       coalesce(sum(p.pages), 0)::bigint AS views,
       (sum(s.duration_seconds)::numeric / nullif(count(s.id), 0))::float8 AS avg_session_seconds,
       (100.0 * count(s.id) FILTER (WHERE p.pages = 1)
           / nullif(count(s.id), 0))::float8 AS bounce_pct,
       count(s.id) FILTER (WHERE s.device = 'mobile') AS mobile,
       count(s.id) FILTER (WHERE s.device = 'desktop') AS desktop,
       count(s.id) FILTER (WHERE s.device = 'tablet') AS tablet,
       count(s.id) FILTER (WHERE s.source = 'organic') AS organic,
       count(s.id) FILTER (WHERE s.source = 'direct') AS direct,
       count(s.id) FILTER (WHERE s.source = 'social') AS social,
       count(s.id) FILTER (WHERE s.source = 'referral') AS referral,
       count(s.id) FILTER (WHERE s.source = 'newsletter') AS newsletter
FROM buckets
-- Division entière : elle ramène chaque jour au premier jour de son bloc.
LEFT JOIN selected_sessions AS s
       ON bucket_start = %(start)s::date
                         + (s.day - %(start)s::date) / %(bucket_days)s::int * %(bucket_days)s::int
LEFT JOIN pages_per_session AS p ON p.session_id = s.id
GROUP BY bucket_start, bucket_end
ORDER BY bucket_start
"""

# « start » est ici le début de la période précédente : les deux périodes se touchent,
# une seule lecture suffit, puis FILTER sépare les deux.
ARTICLES = f"""
WITH selected_sessions AS ({SELECTED_SESSIONS}),

reads AS (
    SELECT page_views.article_id,
           count(*) FILTER (WHERE day >= %(current_start)s) AS views,
           count(*) FILTER (WHERE day < %(current_start)s) AS previous_views,
           sum(read_seconds) FILTER (WHERE day >= %(current_start)s) AS seconds,
           sum(read_seconds) FILTER (WHERE day < %(current_start)s) AS previous_seconds
    FROM page_views
    JOIN selected_sessions ON selected_sessions.id = page_views.session_id
    GROUP BY page_views.article_id
)

SELECT id, section, title_fr, title_en,
       coalesce(views, 0) AS views,
       coalesce(previous_views, 0) AS previous_views,
       (seconds::numeric / nullif(views, 0))::float8 AS avg_read_seconds,
       (previous_seconds::numeric / nullif(previous_views, 0))::float8 AS previous_avg_read_seconds
FROM articles
LEFT JOIN reads ON reads.article_id = articles.id
WHERE CASE WHEN %(article_id)s::text IS NULL
           THEN %(section)s::text IS NULL OR section = %(section)s
           ELSE id = %(article_id)s
      END
ORDER BY coalesce(views, 0) DESC, id
LIMIT 15
"""

ARTICLE_VIEWS_BY_DAY = f"""
WITH selected_sessions AS ({SELECTED_SESSIONS}),

views_by_day AS (
    SELECT day, count(*) AS views
    FROM page_views
    JOIN selected_sessions ON selected_sessions.id = page_views.session_id
    WHERE page_views.article_id = %(article_id)s
    GROUP BY day
)

SELECT calendar_day::date, coalesce(views, 0)
FROM generate_series(
    %(start)s::date::timestamp, %(end)s::date::timestamp, interval '1 day'
) AS calendar_day
LEFT JOIN views_by_day ON views_by_day.day = calendar_day::date
ORDER BY calendar_day
"""


def _parameters(filters: Filters, start: date, end: date) -> dict[str, Any]:
    return {
        "start": start,
        "end": end,
        "country": filters.country,
        "section": filters.section,
        "device": filters.device,
    }


def ping(conn: Conn) -> None:
    conn.execute("SELECT 1")


def metrics_by_bucket(
    conn: Conn, filters: Filters, start: date, end: date, bucket_days: int
) -> list[BucketMetrics]:
    """Mesures par bloc : 1 jour, 7 jours, ou la période entière.

    Ratios et visiteurs distincts sont recalculés pour chaque bloc. Un visiteur venu
    deux jours compte une fois par jour, mais une seule fois sur la période.
    """
    parameters = _parameters(filters, start, end) | {"bucket_days": bucket_days}
    with conn.cursor(row_factory=class_row(BucketMetrics)) as cursor:
        return cursor.execute(METRICS_BY_BUCKET, parameters).fetchall()


def article_metrics(
    conn: Conn, filters: Filters, current: Period, article_id: str | None = None
) -> list[ArticleMetrics]:
    """Vues et lecture par article (ou pour un seul), sur les deux périodes."""
    parameters = _parameters(filters, current.previous().start, current.end) | {
        "current_start": current.start,
        "article_id": article_id,
    }
    with conn.cursor(row_factory=class_row(ArticleMetrics)) as cursor:
        return cursor.execute(ARTICLES, parameters).fetchall()


def article_views_by_day(
    conn: Conn, filters: Filters, article_id: str, start: date, end: date
) -> list[tuple[date, int]]:
    """Vues quotidiennes d'un article, jours sans vue compris."""
    parameters = _parameters(filters, start, end) | {"article_id": article_id}
    rows = conn.execute(ARTICLE_VIEWS_BY_DAY, parameters).fetchall()
    return [(day, views) for day, views in rows]
