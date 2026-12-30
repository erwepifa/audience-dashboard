"""Assemble les réponses : lance les requêtes, compare les périodes, range les résultats."""

from app import queries
from app.filters import DEVICES, SOURCES, AudienceFilters, Filters, Period
from app.queries import ArticleMetrics, BucketMetrics, Conn
from app.schemas import (
    Article,
    ArticleResponse,
    ArticleRow,
    AudienceFiltersOut,
    AudienceResponse,
    CountChange,
    DayViews,
    DayViewsPair,
    DeviceShare,
    FiltersOut,
    PeriodOut,
    Point,
    RatioChange,
    SourceShare,
    Summary,
    Title,
    TrendPoint,
    Units,
)


class ArticleNotFoundError(Exception):
    """L'identifiant demandé ne correspond à aucun article."""


def change_pct(current: float | None, previous: float | None) -> float | None:
    """Variation relative en %. Sans base de comparaison, elle n'existe pas : None."""
    if current is None or not previous:
        return None
    return 100 * (current - previous) / previous


def _count(current: int, previous: int) -> CountChange:
    return CountChange(current=current, previous=previous, change_pct=change_pct(current, previous))


def _ratio(current: float | None, previous: float | None) -> RatioChange:
    return RatioChange(current=current, previous=previous, change_pct=change_pct(current, previous))


def _share(sessions: int, total: int) -> float | None:
    return 100 * sessions / total if total else None


def _period(period: Period) -> PeriodOut:
    return PeriodOut(start=period.start, end=period.end, days=period.days)


def _point(row: BucketMetrics) -> Point:
    return Point(
        start=row.start,
        end=row.end,
        visitors=row.visitors,
        sessions=row.sessions,
        views=row.views,
        avg_session_seconds=row.avg_session_seconds,
        bounce_pct=row.bounce_pct,
    )


def _summary(now: BucketMetrics, before: BucketMetrics) -> Summary:
    return Summary(
        visitors=_count(now.visitors, before.visitors),
        sessions=_count(now.sessions, before.sessions),
        views=_count(now.views, before.views),
        avg_session_seconds=_ratio(now.avg_session_seconds, before.avg_session_seconds),
        bounce_pct=_ratio(now.bounce_pct, before.bounce_pct),
    )


def _title(row: ArticleMetrics) -> Title:
    return Title(fr=row.title_fr, en=row.title_en)


def build_audience(conn: Conn, filters: AudienceFilters) -> AudienceResponse:
    """Réponse de /api/audience : le même calcul SQL, à trois tailles de bloc."""
    current = filters.period
    previous = current.previous()

    def metrics(period: Period, bucket_days: int) -> list[BucketMetrics]:
        return queries.metrics_by_bucket(conn, filters, period.start, period.end, bucket_days)

    # Un seul bloc couvre toute la période : ses visiteurs distincts sont ceux de la période.
    [now] = metrics(current, current.days)
    [before] = metrics(previous, current.days)

    daily = metrics(current, 1)
    if filters.granularity == "day":
        trend, previous_trend = daily, metrics(previous, 1)
    else:
        trend, previous_trend = metrics(current, 7), metrics(previous, 7)

    return AudienceResponse(
        filters=AudienceFiltersOut(**filters.model_dump()),
        period=_period(current),
        previous_period=_period(previous),
        units=Units(),
        summary=_summary(now, before),
        daily=[_point(row) for row in daily],
        trend=[
            TrendPoint(current=_point(row), previous=_point(previous_row))
            for row, previous_row in zip(trend, previous_trend, strict=True)
        ],
        devices=[
            DeviceShare(
                code=code,
                sessions=_count(getattr(now, code), getattr(before, code)),
                share_pct=_share(getattr(now, code), now.sessions),
            )
            for code in DEVICES
        ],
        sources=[
            SourceShare(
                code=code,
                sessions=_count(getattr(now, code), getattr(before, code)),
                share_pct=_share(getattr(now, code), now.sessions),
            )
            for code in SOURCES
        ],
        articles=[
            ArticleRow(
                id=row.id,
                section=row.section,
                title=_title(row),
                views=_count(row.views, row.previous_views),
                avg_read_seconds=_ratio(row.avg_read_seconds, row.previous_avg_read_seconds),
            )
            for row in queries.article_metrics(conn, filters, current)
        ],
    )


def build_article(conn: Conn, filters: Filters, article_id: str) -> ArticleResponse:
    """Réponse de /api/articles/{id}."""
    current = filters.period
    previous = current.previous()

    rows = queries.article_metrics(conn, filters, current, article_id)
    if not rows:
        raise ArticleNotFoundError
    [row] = rows

    days = queries.article_views_by_day(conn, filters, article_id, previous.start, current.end)
    previous_days, current_days = days[: current.days], days[current.days :]

    return ArticleResponse(
        filters=FiltersOut(**filters.model_dump()),
        period=_period(current),
        previous_period=_period(previous),
        article=Article(id=row.id, section=row.section, title=_title(row)),
        views=_count(row.views, row.previous_views),
        avg_read_seconds=_ratio(row.avg_read_seconds, row.previous_avg_read_seconds),
        daily=[
            DayViewsPair(
                current=DayViews(date=day, views=views),
                previous=DayViews(date=previous_day, views=previous_views),
            )
            for (day, views), (previous_day, previous_views) in zip(
                current_days, previous_days, strict=True
            )
        ],
    )
