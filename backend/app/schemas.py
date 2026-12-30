"""Forme des réponses JSON. Ces modèles alimentent aussi la documentation /docs."""

from datetime import date
from typing import Literal

from pydantic import BaseModel

from app.filters import CountryCode, DeviceCode, SectionCode, SourceCode


class Health(BaseModel):
    status: Literal["ok"] = "ok"
    database: Literal["ok"] = "ok"


class ErrorDetail(BaseModel):
    code: str
    message: str
    field: str | None = None


class ErrorResponse(BaseModel):
    error: ErrorDetail


class PeriodOut(BaseModel):
    start: date
    end: date
    days: int


class CountChange(BaseModel):
    """Un nombre comparé à la période précédente."""

    current: int
    previous: int
    change_pct: float | None


class RatioChange(BaseModel):
    """Une moyenne ou un taux ; null si le dénominateur est nul."""

    current: float | None
    previous: float | None
    change_pct: float | None


class Point(BaseModel):
    start: date
    end: date
    visitors: int
    sessions: int
    views: int
    avg_session_seconds: float | None
    bounce_pct: float | None


class TrendPoint(BaseModel):
    current: Point
    previous: Point


class Summary(BaseModel):
    visitors: CountChange
    sessions: CountChange
    views: CountChange
    avg_session_seconds: RatioChange
    bounce_pct: RatioChange


class DeviceShare(BaseModel):
    code: DeviceCode
    sessions: CountChange
    share_pct: float | None


class SourceShare(BaseModel):
    code: SourceCode
    sessions: CountChange
    share_pct: float | None


class Title(BaseModel):
    fr: str
    en: str


class Article(BaseModel):
    id: str
    section: SectionCode
    title: Title


class ArticleRow(Article):
    views: CountChange
    avg_read_seconds: RatioChange


class Units(BaseModel):
    visitors: Literal["count"] = "count"
    sessions: Literal["count"] = "count"
    views: Literal["count"] = "count"
    avg_session_seconds: Literal["seconds"] = "seconds"
    avg_read_seconds: Literal["seconds"] = "seconds"
    bounce_pct: Literal["percent"] = "percent"
    share_pct: Literal["percent"] = "percent"
    change_pct: Literal["percent"] = "percent"


class FiltersOut(BaseModel):
    start: date
    end: date
    country: CountryCode | None
    section: SectionCode | None
    device: DeviceCode | None


class AudienceFiltersOut(FiltersOut):
    granularity: Literal["day", "week"]


class AudienceResponse(BaseModel):
    filters: AudienceFiltersOut
    period: PeriodOut
    previous_period: PeriodOut
    units: Units
    summary: Summary
    daily: list[Point]
    trend: list[TrendPoint]
    devices: list[DeviceShare]
    sources: list[SourceShare]
    articles: list[ArticleRow]


class DayViews(BaseModel):
    date: date
    views: int


class DayViewsPair(BaseModel):
    current: DayViews
    previous: DayViews


class ArticleResponse(BaseModel):
    filters: FiltersOut
    period: PeriodOut
    previous_period: PeriodOut
    article: Article
    views: CountChange
    avg_read_seconds: RatioChange
    daily: list[DayViewsPair]
