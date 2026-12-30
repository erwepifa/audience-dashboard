"""Données de démonstration : entièrement fictives et toujours identiques.

    python -m app.seed           charge les données si elles manquent
    python -m app.seed --reset   efface les tables du projet et recharge

Chaque jour reçoit un volume et des proportions calculés (tendance, semaine, pic du
24 décembre). Les sessions sont ensuite tirées une à une avec un hasard à graine fixe.
"""

import argparse
from collections import deque
from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta
from math import cos, sin
from random import Random
from typing import Any
from zoneinfo import ZoneInfo

import psycopg

from app.db import database_url
from app.filters import COUNTRIES, DEVICES, LAST_DAY, SECTIONS, SOURCES

VERSION = "1"  # à augmenter si les données générées changent
SEED = 2026
FIRST_DAY = date(2025, 10, 3)  # 90 jours d'historique avant le 1er janvier 2026
PARIS = ZoneInfo("Europe/Paris")

# (id, rubrique, titre français, titre anglais, poids, temps de lecture de référence)
ARTICLES = [
    (
        "glaciers-alpes",
        "environment",
        "Dans les Alpes, les glaciers changent de visage",
        "How the glaciers of the Alps are changing",
        16,
        201,
    ),
    (
        "trains-nuit",
        "business",
        "Le grand retour du train de nuit en Europe",
        "Night trains make a comeback across Europe",
        14,
        163,
    ),
    (
        "villes-quartiers",
        "society",
        "Comment les villes réinventent leurs quartiers",
        "How cities are reinventing their neighbourhoods",
        12,
        192,
    ),
    (
        "cinema-independant",
        "culture",
        "Les nouveaux visages du cinéma indépendant",
        "The new faces of independent cinema",
        10,
        147,
    ),
    (
        "depart-transat",
        "sport",
        "Dans les coulisses d’un départ de transat",
        "Behind the scenes at the start of an ocean race",
        9,
        222,
    ),
    (
        "semaine-quatre-jours",
        "society",
        "La semaine de quatre jours, deux ans après",
        "The four-day week, two years on",
        7.9,
        138,
    ),
    (
        "mediterranee-vie",
        "environment",
        "En Méditerranée, la vie reprend sous la surface",
        "New life beneath the Mediterranean",
        6.9,
        217,
    ),
    (
        "solaire-citoyen",
        "business",
        "Le solaire citoyen trouve sa place sur les toits",
        "Community solar takes to the rooftops",
        6.1,
        175,
    ),
    (
        "vinyle-generations",
        "culture",
        "Le vinyle, une passion qui traverse les générations",
        "Vinyl records connect generations",
        5.3,
        154,
    ),
    (
        "routes-tour",
        "sport",
        "Sur les routes du Tour, une autre course",
        "On the Tour route, a different race",
        4.6,
        187,
    ),
    (
        "transport-voile",
        "business",
        "Les ports européens misent sur le transport à voile",
        "European ports invest in sail freight",
        3.9,
        168,
    ),
    (
        "forets-respirer",
        "environment",
        "Pourquoi les forêts nous aident à respirer",
        "Why forests help us breathe",
        3.6,
        165,
    ),
    (
        "course-altitude",
        "sport",
        "Le pari de la course à pied en altitude",
        "Taking on the challenge of high-altitude running",
        3.2,
        158,
    ),
    (
        "habitants-littoral",
        "society",
        "À la rencontre des habitants du littoral",
        "Meeting people who live on the coast",
        2.8,
        146,
    ),
    (
        "musees-nuit",
        "culture",
        "Ces musées qui ouvrent leurs portes la nuit",
        "Museums that come alive at night",
        2.4,
        214,
    ),
]
SECTION_ARTICLES = {
    section: [i for i, article in enumerate(ARTICLES) if article[1] == section]
    for section in SECTIONS
}

# Forme des 30 derniers jours, puis des 30 jours d'avant (le pic est au 24 décembre).
CURRENT_SHAPE = [35, 42, 41, 49, 60, 55, 45, 43, 51, 48, 57, 79, 71, 55, 53]
CURRENT_SHAPE += [61, 57, 48, 53, 64, 69, 62, 70, 88, 81, 65, 57, 61, 70, 75]
PAST_SHAPE = [31, 36, 35, 42, 44, 41, 38, 43, 42, 39, 45, 50, 53, 46, 43]
PAST_SHAPE += [48, 55, 44, 39, 42, 50, 54, 49, 58, 68, 56, 48, 53, 50, 58]

# Poids de chaque heure de la journée à Paris : creux la nuit, pics le matin, à midi, le soir.
HOUR_WEIGHTS = [6, 3, 2, 1, 1, 3, 12, 30, 44, 42, 36, 36, 50, 46, 34, 32, 34, 42, 52, 56, 58, 50]
HOUR_WEIGHTS += [34, 16]

# Retours des visiteurs : dans la même journée, ou dans le mois qui suit une visite.
SAME_DAY_RETURN = 0.10
LATER_RETURN = 0.42
RETURN_DAYS = 30
SAME_DEVICE = 0.85


@dataclass(frozen=True)
class DayProfile:
    """Volume et proportions visés pour un jour."""

    sessions: int
    countries: list[float]
    devices: list[float]
    articles: list[float]
    bounce_rate: float
    pages_per_session: float
    session_seconds: float


@dataclass(frozen=True)
class Visitor:
    id: str
    country: str
    device: str


type Row = tuple[Any, ...]


def _wave(weights: list[float], t: int, phase: int) -> list[float]:
    """Fait légèrement varier des proportions d'un jour à l'autre."""
    return [
        weight
        * (
            1
            + 0.145 * sin(t * 0.87 + i * 1.93 + phase)
            + 0.075 * cos(t * 0.245 - i * 0.48 + 2 * phase)
        )
        for i, weight in enumerate(weights)
    ]


def day_profile(day: date) -> DayProfile:
    t = (day - date(1970, 1, 1)).days
    n = (day - LAST_DAY).days + 29  # 0 à 29 : les 30 derniers jours ; négatif : avant
    recent = n >= 0
    if recent:
        shape: float = CURRENT_SHAPE[n]
    elif n >= -30:
        shape = PAST_SHAPE[n + 30] * 1.105
    else:
        shape = 43 + 8 * sin(n * 0.39) + 4 * sin(n * 0.96) + 3 * cos(n * 1.89)

    # Échelle 1/100 : environ 650 sessions par jour en décembre.
    daily_visitors = (shape * 981 + 540 + 357 * sin(t * 0.17)) / 100
    articles = []
    for i, (_, _, _, _, weight, _) in enumerate(ARTICLES):
        boost = 1.0
        if i == 0 and 21 <= n <= 24:
            boost = 1.70  # l'article sur les glaciers porte le pic de Noël
        elif i == 3 and recent:
            boost = 0.78
        wave = 1 + 0.28 * sin(t * 0.21 + i * 2.34) + 0.18 * cos(t * 0.85 + i * 1.33)
        articles.append(weight * (wave + 0.14 * sin(i * 3.1 - 1)) * boost)

    return DayProfile(
        sessions=round(daily_visitors * (1.145 + 0.034 * sin(t * 0.37) + 0.016 * cos(t * 0.721))),
        countries=_wave([56, 13, 10, 9, 7, 5], t, 1),
        devices=_wave([62, 29, 9], t, 2),
        articles=articles,
        bounce_rate=0.418
        + 0.021 * sin(t * 0.47)
        + 0.019 * cos(t * 0.94)
        - (0.027 if recent else 0),
        pages_per_session=2.46
        + 0.21 * cos(t * 0.37)
        + 0.15 * sin(t * 1.1)
        + (0.07 if recent else 0),
        session_seconds=184
        + 13 * sin(t * 0.26)
        + 10 * cos(t * 0.78)
        + 4 * sin(t * 1.8)
        + (11 if recent else 0),
    )


def _start_times(random: Random, day: date, count: int) -> list[datetime]:
    """Heures de début à Paris, dans l'ordre. Python gère les changements d'heure."""
    hours = random.choices(range(24), HOUR_WEIGHTS, k=count)
    return sorted(
        datetime(
            day.year,
            day.month,
            day.day,
            hour,
            random.randrange(60),
            random.randrange(60),
            tzinfo=PARIS,
        ).astimezone(UTC)
        for hour in hours
    )


def _page_count(random: Random, profile: DayProfile) -> int:
    """Une page (rebond), ou deux pages et plus, en respectant la moyenne visée."""
    if random.random() < profile.bounce_rate:
        return 1
    average = (profile.pages_per_session - profile.bounce_rate) / (1 - profile.bounce_rate)
    one_more = (average - 2) / (average - 1)
    pages = 2
    while pages < 12 and random.random() < one_more:
        pages += 1
    return pages


def _split(total: int, weights: list[float]) -> list[int]:
    """Partage un nombre entier de secondes sans jamais dépasser le total."""
    return [int(total * weight / sum(weights)) for weight in weights]


def generate(first_day: date, last_day: date) -> tuple[list[Row], list[Row]]:
    """Fabrique les lignes de sessions et de pages vues. Même période = mêmes lignes."""
    random = Random(SEED)
    sessions: list[Row] = []
    page_views: list[Row] = []
    visitor_count = 0
    recent_days: deque[list[Visitor]] = deque(maxlen=RETURN_DAYS)

    for offset in range((last_day - first_day).days + 1):
        day = first_day + timedelta(days=offset)
        profile = day_profile(day)
        t = (day - date(1970, 1, 1)).days
        today: list[Visitor] = []

        for started_at in _start_times(random, day, profile.sessions):
            # Qui vient ? Un visiteur du jour, un visiteur du mois, ou quelqu'un de nouveau.
            draw = random.random()
            if today and draw < SAME_DAY_RETURN:
                visitor = random.choice(today)
            elif recent_days and SAME_DAY_RETURN <= draw < SAME_DAY_RETURN + LATER_RETURN:
                visitor = random.choice(random.choice(recent_days))
            else:
                visitor_count += 1
                visitor = Visitor(
                    id=f"v{visitor_count:06d}",
                    country=random.choices(COUNTRIES, profile.countries)[0],
                    device=random.choices(DEVICES, profile.devices)[0],
                )
            today.append(visitor)
            device = visitor.device
            if random.random() > SAME_DEVICE:
                device = random.choices(DEVICES, profile.devices)[0]

            # La rubrique est choisie une fois : toute la session y reste.
            section = random.choices(
                SECTIONS,
                [sum(profile.articles[i] for i in SECTION_ARTICLES[name]) for name in SECTIONS],
            )[0]
            source = random.choices(SOURCES, _wave([42, 26, 17, 9, 6], t, 3))[0]
            pages = _page_count(random, profile)

            # Plus de pages = session plus longue, avec une part de hasard de moyenne 1.
            length = (pages + 0.5) / (profile.pages_per_session + 0.5)
            duration = max(
                5, round(profile.session_seconds * length * random.gammavariate(4, 0.25))
            )

            session_id = f"s{len(sessions) + 1:06d}"
            sessions.append(
                (
                    session_id,
                    visitor.id,
                    started_at,
                    visitor.country,
                    device,
                    source,
                    section,
                    duration,
                )
            )

            # Le temps de lecture est une part de la session, partagée entre ses pages.
            candidates = SECTION_ARTICLES[section]
            chosen = random.choices(candidates, [profile.articles[i] for i in candidates], k=pages)
            reading = int(duration * random.uniform(0.80, 0.98))
            weights = [ARTICLES[i][5] * random.uniform(0.7, 1.3) for i in chosen]
            for i, seconds in zip(chosen, _split(reading, weights), strict=True):
                page_views.append(
                    (len(page_views) + 1, session_id, ARTICLES[i][0], section, seconds)
                )

        recent_days.append(today)
    return sessions, page_views


def _copy(conn: psycopg.Connection[Row], statement: str, rows: list[Row]) -> None:
    with conn.cursor() as cursor, cursor.copy(statement) as copy:
        for row in rows:
            copy.write_row(row)


def load(
    conn: psycopg.Connection[Row],
    first_day: date = FIRST_DAY,
    last_day: date = LAST_DAY,
    reset: bool = False,
) -> bool:
    """Charge les données dans une seule transaction. Renvoie False s'il n'y a rien à faire."""
    with conn.transaction():
        # Deux chargements lancés ensemble passent l'un après l'autre.
        conn.execute("LOCK TABLE demo_dataset IN EXCLUSIVE MODE")
        loaded = conn.execute("SELECT version FROM demo_dataset").fetchone()
        if loaded == (VERSION,) and not reset:
            return False

        conn.execute("TRUNCATE demo_dataset, page_views, sessions, articles")
        _copy(
            conn,
            "COPY articles (id, section, title_fr, title_en) FROM STDIN",
            [article[:4] for article in ARTICLES],
        )
        sessions, page_views = generate(first_day, last_day)
        _copy(
            conn,
            "COPY sessions (id, visitor_id, started_at, country, device, source, section,"
            " duration_seconds) FROM STDIN",
            sessions,
        )
        _copy(
            conn,
            "COPY page_views (id, session_id, article_id, section, read_seconds) FROM STDIN",
            page_views,
        )
        conn.execute("INSERT INTO demo_dataset (version) VALUES (%s)", [VERSION])
    # Met à jour les statistiques et la carte de visibilité : les lectures sont plus rapides.
    conn.execute("VACUUM (ANALYZE) articles, sessions, page_views")
    return True


def main() -> None:
    parser = argparse.ArgumentParser(description="Charge les données de démonstration.")
    parser.add_argument("--reset", action="store_true", help="efface et recharge")
    arguments = parser.parse_args()
    with psycopg.connect(database_url(), autocommit=True) as conn:
        done = load(conn, reset=arguments.reset)
    print("Données de démonstration chargées." if done else "Données déjà présentes.")


if __name__ == "__main__":
    main()
