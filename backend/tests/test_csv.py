"""Export CSV : contenu exact du fichier, et accord avec le JSON."""

import csv
import io

import pytest
from fastapi.testclient import TestClient

from tests.conftest import Db

FILTERED = {
    "start": "2026-12-01",
    "end": "2026-12-02",
    "country": "FR",
    "device": "mobile",
    "section": "environment",
}
FRENCH = (
    '"Date";"Visiteurs uniques";"Pages vues";"Durée moyenne (s)";"Taux de rebond (%)";'
    '"Sessions";"Mobile";"Ordinateur";"Tablette";"Recherche organique";"Accès direct";'
    '"Réseaux sociaux";"Sites référents";"Newsletter"\r\n'
    '"2026-12-01";"2";"3";"75,00";"50,00";"2";"2";"0";"0";"2";"0";"0";"0";"0"\r\n'
    '"2026-12-02";"0";"0";"";"";"0";"0";"0";"0";"0";"0";"0";"0";"0"\r\n'
)
ENGLISH = (
    '"Date","Unique visitors","Page views","Average time (s)","Bounce rate (%)",'
    '"Sessions","Mobile","Desktop","Tablet","Organic search","Direct",'
    '"Social media","Referrals","Newsletter"\r\n'
    '"2026-12-01","2","3","75.00","50.00","2","2","0","0","2","0","0","0","0"\r\n'
    '"2026-12-02","0","0","","","0","0","0","0","0","0","0","0","0"\r\n'
)


@pytest.mark.parametrize(("lang", "text"), [("fr", FRENCH), ("en", ENGLISH)])
def test_exact_bytes(client: TestClient, reference: Db, lang: str, text: str) -> None:
    response = client.get("/api/audience.csv", params=FILTERED | {"lang": lang})

    assert response.content == b"\xef\xbb\xbf" + text.encode()
    assert response.headers["content-type"] == "text/csv; charset=utf-8"
    assert response.headers["content-disposition"] == (
        'attachment; filename="audience_2026-12-01_2026-12-02_FR_environment_mobile.csv"'
    )


def test_csv_matches_json(client: TestClient, reference: Db) -> None:
    period = {"start": "2026-11-29", "end": "2026-12-02"}
    text = client.get("/api/audience.csv", params=period | {"lang": "en"}).content
    rows = list(csv.DictReader(io.StringIO(text.decode("utf-8-sig"))))
    body = client.get("/api/audience", params=period).json()

    assert len(rows) == len(body["daily"]) == 4
    for row, day in zip(rows, body["daily"], strict=True):
        assert row["Date"] == day["start"]
        assert int(row["Unique visitors"]) == day["visitors"]
        assert int(row["Page views"]) == day["views"]
        assert int(row["Sessions"]) == day["sessions"]
        assert float(row["Average time (s)"]) == round(day["avg_session_seconds"], 2)
        assert float(row["Bounce rate (%)"]) == round(day["bounce_pct"], 2)
    for column, share in zip(["Mobile", "Desktop", "Tablet"], body["devices"], strict=True):
        assert sum(int(row[column]) for row in rows) == share["sessions"]["current"]
    names = ["Organic search", "Direct", "Social media", "Referrals", "Newsletter"]
    for column, share in zip(names, body["sources"], strict=True):
        assert sum(int(row[column]) for row in rows) == share["sessions"]["current"]
