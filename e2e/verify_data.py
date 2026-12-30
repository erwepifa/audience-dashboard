# /// script
# requires-python = ">=3.12"
# dependencies = ["psycopg[binary]>=3.2,<4"]
# ///
"""Recalcule les chiffres en Python, sans agrégation SQL, puis les compare à l'API.

Contrôle du calcul lui-même, sur les petits fichiers de référence :
    uv run e2e/verify_data.py --fixtures backend/tests/fixtures

Comparaison avec l'API et la base de démonstration (lecture seule) :
    uv run e2e/verify_data.py
"""

import argparse
import csv
import io
import json
import random
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
from collections import defaultdict
from dataclasses import dataclass, field, replace
from datetime import date, datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

PARIS = ZoneInfo("Europe/Paris")
ONE_DAY = timedelta(days=1)
TOLERANCE = 1e-6
FIRST_DAY, LAST_DAY = date(2026, 1, 1), date(2026, 12, 30)

COUNTRIES = ["FR", "BE", "CH", "DE", "ES", "IT"]
SECTIONS = ["society", "environment", "culture", "business", "sport"]
DEVICES = ["mobile", "desktop", "tablet"]
SOURCES = ["organic", "direct", "social", "referral", "newsletter"]
UNITS = {
    "visitors": "count",
    "sessions": "count",
    "views": "count",
    "avg_session_seconds": "seconds",
    "avg_read_seconds": "seconds",
    "bounce_pct": "percent",
    "share_pct": "percent",
    "change_pct": "percent",
}
MEASURES = ["visitors", "sessions", "views", "avg_session_seconds", "bounce_pct"]
CSV_HEADERS = {
    "fr": "Date|Visiteurs uniques|Pages vues|Durée moyenne (s)|Taux de rebond (%)|Sessions"
    "|Mobile|Ordinateur|Tablette|Recherche organique|Accès direct|Réseaux sociaux"
    "|Sites référents|Newsletter",
    "en": "Date|Unique visitors|Page views|Average time (s)|Bounce rate (%)|Sessions"
    "|Mobile|Desktop|Tablet|Organic search|Direct|Social media|Referrals|Newsletter",
}


@dataclass
class Session:
    visitor: str
    day: date
    country: str
    device: str
    source: str
    section: str
    seconds: float
    pages: list[tuple[str, float]] = field(default_factory=list)  # (article, lecture)


@dataclass
class Dataset:
    articles: dict[str, dict]
    by_day: dict[date, list[Session]]


@dataclass(frozen=True)
class Query:
    start: date
    end: date
    country: str | None = None
    section: str | None = None
    device: str | None = None
    granularity: str = "day"

    @property
    def days(self) -> int:
        return (self.end - self.start).days + 1

    def previous(self) -> "Query":
        length = timedelta(days=self.days)
        return replace(self, start=self.start - length, end=self.end - length)

    def filters(self) -> dict:
        names = ("country", "section", "device")
        dates = {"start": self.start.isoformat(), "end": self.end.isoformat()}
        return dates | {name: getattr(self, name) for name in names}


# --- Lecture des lignes brutes ---------------------------------------------------


def paris_day(moment: datetime) -> date:
    """Jour civil à Paris, y compris les jours de 23 h et de 25 h."""
    return moment.astimezone(PARIS).date()


def build_dataset(articles, sessions, pages) -> Dataset:
    catalog = {
        row[0]: {"id": row[0], "section": row[1], "title": {"fr": row[2], "en": row[3]}}
        for row in articles
    }
    by_id: dict = {}
    by_day = defaultdict(list)
    for key, visitor, started_at, country, device, source, section, seconds in sessions:
        session = Session(
            str(visitor), paris_day(started_at), country, device, source, section, float(seconds)
        )
        by_id[key] = session
        by_day[session.day].append(session)
    for session_id, article_id, seconds in pages:
        session = by_id[session_id]
        if catalog[article_id]["section"] != session.section:
            raise SystemExit(f"Session {session_id} : une page est d'une autre rubrique.")
        session.pages.append((article_id, float(seconds)))
    return Dataset(catalog, by_day)


def load_csv(folder: Path) -> Dataset:
    def rows(name: str) -> list[dict]:
        with (folder / name).open(encoding="utf-8-sig", newline="") as file:
            return list(csv.DictReader(file))

    return build_dataset(
        [
            (r["article_id"], r["section"], r["title_fr"], r["title_en"])
            for r in rows("articles.csv")
        ],
        [
            (
                r["session_id"],
                r["visitor_id"],
                datetime.fromisoformat(r["started_at"]),
                r["country"],
                r["device"],
                r["source"],
                r["section"],
                r["duration_seconds"],
            )
            for r in rows("sessions.csv")
        ],
        [(r["session_id"], r["article_id"], r["read_seconds"]) for r in rows("pages.csv")],
    )


def load_database(url: str) -> Dataset:
    import psycopg

    with psycopg.connect(url, connect_timeout=5) as connection:
        connection.read_only = True
        connection.isolation_level = psycopg.IsolationLevel.REPEATABLE_READ
        return build_dataset(
            connection.execute("SELECT id, section, title_fr, title_en FROM articles"),
            connection.execute(
                "SELECT id, visitor_id, started_at, country, device, source, section,"
                " duration_seconds FROM sessions"
            ),
            connection.execute("SELECT session_id, article_id, read_seconds FROM page_views"),
        )


# --- Calcul attendu --------------------------------------------------------------


def ratio(total: float, count: float) -> float | None:
    return total / count if count else None


def compared(current, previous) -> dict:
    change = None
    if current is not None and previous:
        change = 100 * (current - previous) / previous
    return {"current": current, "previous": previous, "change_pct": change}


def select(data: Dataset, query: Query) -> list[Session]:
    return [
        session
        for offset in range(query.days)
        for session in data.by_day.get(query.start + offset * ONE_DAY, [])
        if query.country in (None, session.country)
        and query.section in (None, session.section)
        and query.device in (None, session.device)
    ]


def measures(sessions: list[Session]) -> dict:
    count = len(sessions)
    bounces = sum(1 for s in sessions if len(s.pages) == 1)
    return {
        "visitors": len({s.visitor for s in sessions}),
        "sessions": count,
        "views": sum(len(s.pages) for s in sessions),
        "avg_session_seconds": ratio(sum(s.seconds for s in sessions), count),
        "bounce_pct": ratio(100 * bounces, count),
    }


def points(data: Dataset, query: Query, size: int) -> list[dict]:
    """Un point par bloc de `size` jours ; le dernier peut être plus court."""
    result = []
    start = query.start
    while start <= query.end:
        end = min(start + (size - 1) * ONE_DAY, query.end)
        block = select(data, replace(query, start=start, end=end))
        result.append({"start": start.isoformat(), "end": end.isoformat()} | measures(block))
        start = end + ONE_DAY
    return result


def shares(name: str, codes: list[str], current: list[Session], previous: list[Session]) -> list:
    def count(sessions: list[Session], code: str) -> int:
        return sum(1 for s in sessions if getattr(s, name) == code)

    return [
        {
            "code": code,
            "sessions": compared(count(current, code), count(previous, code)),
            "share_pct": ratio(100 * count(current, code), len(current)),
        }
        for code in codes
    ]


def reads_by_article(sessions: list[Session]) -> dict[str, list[float]]:
    reads = defaultdict(list)
    for session in sessions:
        for article_id, seconds in session.pages:
            reads[article_id].append(seconds)
    return reads


def article_measures(article_id: str, current: dict, previous: dict) -> dict:
    now, before = current.get(article_id, []), previous.get(article_id, [])
    return {
        "views": compared(len(now), len(before)),
        "avg_read_seconds": compared(ratio(sum(now), len(now)), ratio(sum(before), len(before))),
    }


def period(query: Query) -> dict:
    return {"start": query.start.isoformat(), "end": query.end.isoformat(), "days": query.days}


def expected_audience(data: Dataset, query: Query) -> dict:
    before = query.previous()
    current, previous = select(data, query), select(data, before)
    totals, old_totals = measures(current), measures(previous)
    size = 7 if query.granularity == "week" else 1
    reads, old_reads = reads_by_article(current), reads_by_article(previous)
    articles = [
        article | article_measures(article["id"], reads, old_reads)
        for article in data.articles.values()
        if query.section in (None, article["section"])
    ]
    articles.sort(key=lambda a: (-a["views"]["current"], a["id"]))
    return {
        "filters": query.filters() | {"granularity": query.granularity},
        "period": period(query),
        "previous_period": period(before),
        "units": UNITS,
        "summary": {name: compared(totals[name], old_totals[name]) for name in MEASURES},
        "daily": points(data, query, 1),
        "trend": [
            {"current": now, "previous": old}
            for now, old in zip(points(data, query, size), points(data, before, size), strict=True)
        ],
        "devices": shares("device", DEVICES, current, previous),
        "sources": shares("source", SOURCES, current, previous),
        "articles": articles[:15],
    }


def expected_article(data: Dataset, query: Query, article_id: str) -> dict:
    before = query.previous()

    def daily(q: Query) -> list[dict]:
        days = [q.start + offset * ONE_DAY for offset in range(q.days)]
        reads = [reads_by_article(select(data, replace(q, start=d, end=d))) for d in days]
        return [
            {"date": d.isoformat(), "views": len(r.get(article_id, []))}
            for d, r in zip(days, reads, strict=True)
        ]

    return {
        "filters": query.filters(),
        "period": period(query),
        "previous_period": period(before),
        "article": data.articles[article_id],
        **article_measures(
            article_id,
            reads_by_article(select(data, query)),
            reads_by_article(select(data, before)),
        ),
        "daily": [
            {"current": now, "previous": old}
            for now, old in zip(daily(query), daily(before), strict=True)
        ],
    }


# --- Comparaisons ----------------------------------------------------------------


def differences(expected, actual, path: str = "") -> list[str]:
    """Liste des écarts. Un null n'est jamais égal à zéro."""
    if isinstance(expected, dict) and isinstance(actual, dict):
        found = [f"{path}.{key} : absent" for key in expected if key not in actual]
        found += [f"{path}.{key} : champ en trop" for key in actual if key not in expected]
        for key in expected.keys() & actual.keys():
            found += differences(expected[key], actual[key], f"{path}.{key}")
        return found
    if isinstance(expected, list) and isinstance(actual, list):
        if len(expected) != len(actual):
            return [f"{path} : {len(expected)} éléments attendus, {len(actual)} reçus"]
        return [
            line
            for index, (left, right) in enumerate(zip(expected, actual, strict=True))
            for line in differences(left, right, f"{path}[{index}]")
        ]
    numbers = all(
        isinstance(v, int | float) and not isinstance(v, bool) for v in (expected, actual)
    )
    equal = abs(expected - actual) <= TOLERANCE if numbers else expected == actual
    return [] if equal else [f"{path} : attendu {expected!r}, reçu {actual!r}"]


def csv_differences(data: Dataset, query: Query, lang: str, body: bytes) -> list[str]:
    separator, decimal = (";", ",") if lang == "fr" else (",", ".")
    if not body.startswith(b"\xef\xbb\xbf"):
        return ["CSV : BOM UTF-8 absent"]
    text = body[3:].decode("utf-8")
    rows = list(csv.reader(io.StringIO(text, newline=""), delimiter=separator))
    rebuilt = "\r\n".join(separator.join(f'"{cell}"' for cell in row) for row in rows)
    if text.removesuffix("\r\n") != rebuilt:
        return ["CSV : guillemets, séparateur ou fins de ligne inattendus"]
    if rows[0] != CSV_HEADERS[lang].split("|"):
        return [f"CSV : en-têtes {rows[0]}"]
    if len(rows) != query.days + 1:
        return [f"CSV : {len(rows) - 1} lignes de données, {query.days} attendues"]

    found = []
    for offset, row in enumerate(rows[1:]):
        day = query.start + offset * ONE_DAY
        sessions = select(data, replace(query, start=day, end=day))
        result = measures(sessions)
        counts = [sum(s.device == code for s in sessions) for code in DEVICES]
        counts += [sum(s.source == code for s in sessions) for code in SOURCES]
        exact = [day.isoformat(), str(result["visitors"]), str(result["views"])]
        if row[:3] + row[5:] != exact + [str(result["sessions"]), *map(str, counts)]:
            found.append(f"CSV {lang} {day} : ligne {row}")
        for cell, name in zip(row[3:5], ("avg_session_seconds", "bounce_pct"), strict=True):
            value = result[name]
            if value is None:
                valid = cell == ""
            else:
                # Deux décimales : l'écart avec la valeur exacte est d'un demi-centième au plus.
                valid = bool(re.fullmatch(rf"\d+{re.escape(decimal)}\d\d", cell)) and (
                    abs(float(cell.replace(decimal, ".")) - value) <= 0.005 + TOLERANCE
                )
            if not valid:
                found.append(f"CSV {lang} {day}.{name} : attendu {value}, reçu {cell!r}")
    return found


# --- Contrôle du calcul sur les fichiers de référence ----------------------------


def check_fixtures(folder: Path, example: Path | None) -> list[str]:
    data = load_csv(folder)
    reference = json.loads((folder / "attendus.json").read_text(encoding="utf-8"))
    start, end = date.fromisoformat(reference["start"]), date.fromisoformat(reference["end"])
    query = Query(start, end)
    result = expected_audience(data, query)

    def side(answer: dict, name: str) -> dict:
        return {measure: answer["summary"][measure][name] for measure in MEASURES}

    computed = {
        "start": result["period"]["start"],
        "end": result["period"]["end"],
        "previous_start": result["previous_period"]["start"],
        "previous_end": result["previous_period"]["end"],
        **{name: side(result, name) for name in ("current", "previous", "change_pct")},
        "days": {p["start"]: {name: p[name] for name in MEASURES} for p in result["daily"]},
        "sessions_by_device": {d["code"]: d["sessions"]["current"] for d in result["devices"]},
        "sessions_by_source": {s["code"]: s["sessions"]["current"] for s in result["sources"]},
        "articles": {
            a["id"]: {
                "views": a["views"]["current"],
                "avg_read_seconds": a["avg_read_seconds"]["current"],
                "change_pct": a["views"]["change_pct"],
            }
            for a in result["articles"]
        },
    }
    filters = reference["filtered"]["filters"]
    filtered = expected_audience(data, replace(query, **filters))
    computed["filtered"] = {
        "filters": filters,
        "current": side(filtered, "current"),
        "previous": side(filtered, "previous"),
    }
    found = differences(reference, computed, "attendus")
    if example:
        contract = json.loads(example.read_text(encoding="utf-8"))
        found += differences(contract, result, "exemple")

    # Instants juste avant et juste après minuit à Paris, autour des changements d'heure.
    for moment, day in {
        "2026-03-28T22:59:59+00:00": "2026-03-28",
        "2026-03-28T23:00:00+00:00": "2026-03-29",
        "2026-03-29T21:59:59+00:00": "2026-03-29",
        "2026-03-29T22:00:00+00:00": "2026-03-30",
        "2026-10-24T21:59:59+00:00": "2026-10-24",
        "2026-10-24T22:00:00+00:00": "2026-10-25",
        "2026-10-25T22:59:59+00:00": "2026-10-25",
        "2026-10-25T23:00:00+00:00": "2026-10-26",
    }.items():
        found += differences(day, paris_day(datetime.fromisoformat(moment)).isoformat(), moment)
    return found


# --- Comparaison avec l'API ------------------------------------------------------


def fetch(url: str, parameters: dict) -> tuple[bytes, str]:
    query = urllib.parse.urlencode({k: v for k, v in parameters.items() if v is not None})
    with urllib.request.urlopen(f"{url}?{query}", timeout=30) as response:
        return response.read(), response.headers.get("Content-Disposition", "")


def cases(seed: int) -> list[tuple[str, Query]]:
    default = Query(date(2026, 12, 1), LAST_DAY)
    listed = [
        ("vue par défaut", default),
        (
            "Belgique, Environnement, Mobile",
            replace(default, country="BE", section="environment", device="mobile"),
        ),
        ("semaine, 30 jours", replace(default, granularity="week")),
        ("1er janvier au 31 mars", Query(FIRST_DAY, date(2026, 3, 31))),
        (
            "1er janvier au 31 mars, semaine",
            Query(FIRST_DAY, date(2026, 3, 31), granularity="week"),
        ),
        ("29 mars (23 heures)", Query(date(2026, 3, 29), date(2026, 3, 29))),
        ("25 octobre (25 heures)", Query(date(2026, 10, 25), date(2026, 10, 25))),
        (
            "semaine autour du 29 mars",
            Query(date(2026, 3, 26), date(2026, 4, 2), granularity="week"),
        ),
        (
            "semaine autour du 25 octobre",
            Query(date(2026, 10, 22), date(2026, 10, 29), granularity="week"),
        ),
    ]
    for days in (1, 7, 8, 14, 90):
        start = LAST_DAY - (days - 1) * ONE_DAY
        listed.append((f"{days} jour(s)", Query(start, LAST_DAY)))
    listed.append(("8 jours, semaine", Query(date(2026, 12, 23), LAST_DAY, granularity="week")))

    draw = random.Random(seed)
    for number in range(1, 21):
        days = draw.randint(1, 90)
        start = FIRST_DAY + draw.randint(0, (LAST_DAY - FIRST_DAY).days + 1 - days) * ONE_DAY
        listed.append(
            (
                f"tirage {number}",
                Query(
                    start,
                    start + (days - 1) * ONE_DAY,
                    draw.choice([None, *COUNTRIES]),
                    draw.choice([None, *SECTIONS]),
                    draw.choice([None, *DEVICES]),
                    draw.choice(["day", "week"]),
                ),
            )
        )
    return listed


def check_case(data: Dataset, api: str, query: Query, draw: random.Random) -> list[str]:
    filters = query.filters()
    expected = expected_audience(data, query)
    body, _ = fetch(f"{api}/api/audience", filters | {"granularity": query.granularity})
    found = differences(expected, json.loads(body), "audience")

    # Le premier du classement, et un autre au hasard (peut-être hors de la rubrique filtrée).
    for article_id in (expected["articles"][0]["id"], draw.choice(sorted(data.articles))):
        body, _ = fetch(f"{api}/api/articles/{article_id}", filters)
        detail = expected_article(data, query, article_id)
        found += differences(detail, json.loads(body), f"article {article_id}")

    codes = [code for code in (query.country, query.section, query.device) if code]
    name = "_".join(["audience", filters["start"], filters["end"], *codes]) + ".csv"
    for lang in ("fr", "en"):
        body, disposition = fetch(f"{api}/api/audience.csv", filters | {"lang": lang})
        found += csv_differences(data, query, lang, body)
        found += differences(f'attachment; filename="{name}"', disposition, "nom du CSV")
    return found


def report(label: str, found: list[str]) -> bool:
    print(f"{'ÉCART' if found else 'ok   '}  {label}")
    for line in found[:10]:
        print(f"         {line}")
    if len(found) > 10:
        print(f"         … et {len(found) - 10} autres écarts")
    return not found


def main() -> int:
    parser = argparse.ArgumentParser(description="Calcul indépendant comparé à l'API.")
    parser.add_argument("--fixtures", type=Path, help="vérifie le calcul sur ces CSV, sans l'API")
    parser.add_argument("--example", type=Path, help="exemple JSON du contrat, avec --fixtures")
    parser.add_argument("--api", default="http://127.0.0.1:8010")
    parser.add_argument(
        "--database", default="postgresql://audience:audience@127.0.0.1:54329/audience"
    )
    parser.add_argument("--seed", type=int, default=2026)
    options = parser.parse_args()

    if options.fixtures:
        return (
            0
            if report("calcul de référence", check_fixtures(options.fixtures, options.example))
            else 1
        )

    data = load_database(options.database)
    print(f"{sum(map(len, data.by_day.values()))} sessions lues, {len(data.articles)} articles")
    draw = random.Random(options.seed)
    listed = cases(options.seed)
    passed = 0
    for label, query in listed:
        try:
            found = check_case(data, options.api, query, draw)
        except urllib.error.HTTPError as error:
            found = [f"HTTP {error.code} : {error.url}"]
        except OSError as error:  # connexion refusée ou coupée
            found = [f"API injoignable : {error}"]
        passed += report(f"{label} · {query.start} → {query.end}", found)
    print(f"{passed} cas sur {len(listed)} sans écart")
    return 0 if passed == len(listed) else 1


if __name__ == "__main__":
    sys.exit(main())
