"""Export CSV quotidien, avec les mêmes calculs SQL que le JSON."""

import csv
import io

from app.filters import CsvFilters
from app.queries import BucketMetrics, Conn, metrics_by_bucket

HEADERS = {
    "fr": [
        "Date",
        "Visiteurs uniques",
        "Pages vues",
        "Durée moyenne (s)",
        "Taux de rebond (%)",
        "Sessions",
        "Mobile",
        "Ordinateur",
        "Tablette",
        "Recherche organique",
        "Accès direct",
        "Réseaux sociaux",
        "Sites référents",
        "Newsletter",
    ],
    "en": [
        "Date",
        "Unique visitors",
        "Page views",
        "Average time (s)",
        "Bounce rate (%)",
        "Sessions",
        "Mobile",
        "Desktop",
        "Tablet",
        "Organic search",
        "Direct",
        "Social media",
        "Referrals",
        "Newsletter",
    ],
}


def _decimal(value: float | None, lang: str) -> str:
    """Deux décimales ; une moyenne indéfinie donne un champ vide, pas un zéro."""
    if value is None:
        return ""
    text = f"{value:.2f}"
    return text.replace(".", ",") if lang == "fr" else text


def _line(row: BucketMetrics, lang: str) -> list[str | int]:
    return [
        row.start.isoformat(),
        row.visitors,
        row.views,
        _decimal(row.avg_session_seconds, lang),
        _decimal(row.bounce_pct, lang),
        row.sessions,
        row.mobile,
        row.desktop,
        row.tablet,
        row.organic,
        row.direct,
        row.social,
        row.referral,
        row.newsletter,
    ]


def build_csv(conn: Conn, filters: CsvFilters) -> bytes:
    rows = metrics_by_bucket(conn, filters, filters.start, filters.end, bucket_days=1)
    output = io.StringIO(newline="")
    writer = csv.writer(
        output,
        delimiter=";" if filters.lang == "fr" else ",",
        quoting=csv.QUOTE_ALL,
        lineterminator="\r\n",
    )
    writer.writerow(HEADERS[filters.lang])
    writer.writerows(_line(row, filters.lang) for row in rows)
    # « utf-8-sig » ajoute le BOM : Excel reconnaît alors les accents.
    return output.getvalue().encode("utf-8-sig")


def filename(filters: CsvFilters) -> str:
    codes = [code for code in (filters.country, filters.section, filters.device) if code]
    return "_".join(["audience", str(filters.start), str(filters.end), *codes]) + ".csv"
