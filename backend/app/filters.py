"""Validation des paramètres de l'URL et calcul des périodes."""

import re
from dataclasses import dataclass
from datetime import date, timedelta
from typing import Annotated, Literal, Self, get_args

from pydantic import AfterValidator, BaseModel, BeforeValidator, ConfigDict, Field, model_validator
from pydantic_core import PydanticCustomError

CountryCode = Literal["FR", "BE", "CH", "DE", "ES", "IT"]
SectionCode = Literal["society", "environment", "culture", "business", "sport"]
DeviceCode = Literal["mobile", "desktop", "tablet"]
SourceCode = Literal["organic", "direct", "social", "referral", "newsletter"]

# Codes dans l'ordre d'affichage.
COUNTRIES: tuple[CountryCode, ...] = get_args(CountryCode)
SECTIONS: tuple[SectionCode, ...] = get_args(SectionCode)
DEVICES: tuple[DeviceCode, ...] = get_args(DeviceCode)
SOURCES: tuple[SourceCode, ...] = get_args(SourceCode)

FIRST_DAY = date(2026, 1, 1)
LAST_DAY = date(2026, 12, 30)
MAX_DAYS = 90


@dataclass(frozen=True)
class Period:
    """Intervalle de jours civils à Paris, bornes incluses."""

    start: date
    end: date

    @property
    def days(self) -> int:
        return (self.end - self.start).days + 1

    def previous(self) -> "Period":
        """Les N jours placés juste avant."""
        return Period(self.start - timedelta(days=self.days), self.start - timedelta(days=1))


def _require_iso_format(value: object) -> object:
    # Sans ce contrôle, Pydantic accepterait aussi un horodatage comme 1764547200.
    if isinstance(value, str) and not re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", value):
        raise PydanticCustomError("invalid_parameter", "Date attendue au format AAAA-MM-JJ.")
    return value


def _require_known_day(value: date) -> date:
    if not FIRST_DAY <= value <= LAST_DAY:
        raise PydanticCustomError(
            "date_out_of_range", "Les données vont du 2026-01-01 au 2026-12-30."
        )
    return value


Day = Annotated[date, BeforeValidator(_require_iso_format), AfterValidator(_require_known_day)]


class Filters(BaseModel):
    """Filtres communs à toutes les routes. Un paramètre inconnu est refusé."""

    model_config = ConfigDict(extra="forbid")

    start: Day = Field(date(2026, 12, 1), description="Premier jour inclus (AAAA-MM-JJ).")
    end: Day = Field(LAST_DAY, description="Dernier jour inclus, 90 jours au plus.")
    country: CountryCode | None = Field(None, description="Pays ; absent = tous.")
    section: SectionCode | None = Field(None, description="Rubrique ; absente = toutes.")
    device: DeviceCode | None = Field(None, description="Appareil ; absent = tous.")

    @model_validator(mode="after")
    def _check_period(self) -> Self:
        if self.end < self.start:
            raise PydanticCustomError(
                "dates_reversed", "La date de fin précède la date de début.", {"field": "end"}
            )
        if self.period.days > MAX_DAYS:
            raise PydanticCustomError(
                "range_too_long", "La période ne peut pas dépasser 90 jours.", {"field": "end"}
            )
        return self

    @property
    def period(self) -> Period:
        return Period(self.start, self.end)


class AudienceFilters(Filters):
    granularity: Literal["day", "week"] = Field("day", description="Pas de la courbe.")


class CsvFilters(Filters):
    lang: Literal["fr", "en"] = Field("fr", description="Langue du fichier.")
