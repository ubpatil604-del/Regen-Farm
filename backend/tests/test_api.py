"""Comprehensive API and service tests for RFIN Gadag Bengal Gram backend."""

from __future__ import annotations

import copy
import csv
import io
import json
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional

import cv2
import httpx
import numpy as np
import pytest
from fastapi.testclient import TestClient

from app.config import Settings, get_settings
from app.db import get_db
from app.main import app
from app.schemas.common import TalukInfo
from app.services import leaf_classifier, translator, weather_service
from app.services.dataset_loader import load_data_context

# ---------------------------------------------------------------------------
# In-memory Fake Supabase Client (isolates tests from live Supabase creds)
# ---------------------------------------------------------------------------

SEED_TALUKS = [
    {
        "id": "gadag",
        "name_en": "Gadag",
        "name_kn": "ಗದಗ",
        "lat": 15.4298,
        "lng": 75.6297,
        "agro_zone": "Northern Dry Zone (Zone 3)",
        "dominant_soil": "Medium-to-Deep Black Cotton (Calcareous Vertisol)",
        "default_ph": 7.8,
        "avg_rabi_rainfall_mm": 128.0,
        "avg_moisture_index": 0.46,
        "nearest_apmc": "Gadag",
        "haulage_km": 3.0,
    },
    {
        "id": "rona",
        "name_en": "Rona",
        "name_kn": "ರೋಣ",
        "lat": 15.6994,
        "lng": 75.7341,
        "agro_zone": "Northern Dry Zone (Zone 3)",
        "dominant_soil": "Deep Black Cotton (Calcareous Vertisol)",
        "default_ph": 8.1,
        "avg_rabi_rainfall_mm": 118.0,
        "avg_moisture_index": 0.48,
        "nearest_apmc": "Rona",
        "haulage_km": 2.5,
    },
    {
        "id": "nargund",
        "name_en": "Nargund",
        "name_kn": "ನರಗುಂದ",
        "lat": 15.7230,
        "lng": 75.3867,
        "agro_zone": "Northern Dry Zone (Zone 3)",
        "dominant_soil": "Deep Black Cotton (Heavy Calcareous Clay)",
        "default_ph": 8.2,
        "avg_rabi_rainfall_mm": 112.0,
        "avg_moisture_index": 0.52,
        "nearest_apmc": "Nargund",
        "haulage_km": 2.5,
    },
    {
        "id": "shirahatti",
        "name_en": "Shirahatti",
        "name_kn": "ಶಿರಹಟ್ಟಿ",
        "lat": 15.2313,
        "lng": 75.5772,
        "agro_zone": "Northern Dry Zone / Transitional Margin (Zone 3-8)",
        "dominant_soil": "Red Loam & Medium Black Cotton Mix",
        "default_ph": 7.4,
        "avg_rabi_rainfall_mm": 138.0,
        "avg_moisture_index": 0.44,
        "nearest_apmc": "Laxmeshwar",
        "haulage_km": 20.0,
    },
    {
        "id": "mundaragi",
        "name_en": "Mundaragi",
        "name_kn": "ಮುಂಡರಗಿ",
        "lat": 15.2068,
        "lng": 75.8839,
        "agro_zone": "Northern Dry Zone (Zone 3)",
        "dominant_soil": "Red Sandy Loam & Shallow Calcareous Black",
        "default_ph": 7.7,
        "avg_rabi_rainfall_mm": 105.0,
        "avg_moisture_index": 0.39,
        "nearest_apmc": "Mundaragi",
        "haulage_km": 2.5,
    },
    {
        "id": "gajendragad",
        "name_en": "Gajendragad",
        "name_kn": "ಗಜೇಂದ್ರಗಡ",
        "lat": 15.7363,
        "lng": 75.9698,
        "agro_zone": "Northern Dry Zone (Zone 3)",
        "dominant_soil": "Red Sandy Loam with Shallow Black Pockets",
        "default_ph": 7.5,
        "avg_rabi_rainfall_mm": 110.0,
        "avg_moisture_index": 0.40,
        "nearest_apmc": "Rona",
        "haulage_km": 27.0,
    },
    {
        "id": "lakshmeshwar",
        "name_en": "Lakshmeshwar",
        "name_kn": "ಲಕ್ಷ್ಮೇಶ್ವರ",
        "lat": 15.1269,
        "lng": 75.4694,
        "agro_zone": "Northern Dry Zone / Transitional Margin (Zone 3-8)",
        "dominant_soil": "Medium Black Cotton & Red Loam",
        "default_ph": 7.6,
        "avg_rabi_rainfall_mm": 142.0,
        "avg_moisture_index": 0.47,
        "nearest_apmc": "Laxmeshwar",
        "haulage_km": 2.0,
    },
]

SEED_APMC_PRICES = [
    {"id": 1, "apmc_name": "Gadag", "taluk_id": "gadag", "commodity": "Bengal Gram", "variety": "JG-11", "modal_price_qtl": 6115.0, "min_price_qtl": 5865.0, "max_price_qtl": 6360.0, "arrivals_tonnes": 114.8, "recorded_date": "2026-11-30"},
    {"id": 2, "apmc_name": "Gadag", "taluk_id": "gadag", "commodity": "Bengal Gram", "variety": "JG-11", "modal_price_qtl": 6185.0, "min_price_qtl": 5930.0, "max_price_qtl": 6430.0, "arrivals_tonnes": 108.3, "recorded_date": "2026-12-07"},
    {"id": 3, "apmc_name": "Rona", "taluk_id": "rona", "commodity": "Bengal Gram", "variety": "JG-11", "modal_price_qtl": 6110.0, "min_price_qtl": 5860.0, "max_price_qtl": 6350.0, "arrivals_tonnes": 76.4, "recorded_date": "2026-12-07"},
    {"id": 4, "apmc_name": "Nargund", "taluk_id": "nargund", "commodity": "Bengal Gram", "variety": "JG-11", "modal_price_qtl": 6150.0, "min_price_qtl": 5900.0, "max_price_qtl": 6390.0, "arrivals_tonnes": 72.1, "recorded_date": "2026-12-07"},
    {"id": 5, "apmc_name": "Laxmeshwar", "taluk_id": "lakshmeshwar", "commodity": "Bengal Gram", "variety": "JG-11", "modal_price_qtl": 6055.0, "min_price_qtl": 5810.0, "max_price_qtl": 6290.0, "arrivals_tonnes": 55.9, "recorded_date": "2026-12-07"},
    {"id": 6, "apmc_name": "Mundaragi", "taluk_id": "mundaragi", "commodity": "Bengal Gram", "variety": "JG-11", "modal_price_qtl": 5995.0, "min_price_qtl": 5750.0, "max_price_qtl": 6230.0, "arrivals_tonnes": 38.9, "recorded_date": "2026-12-07"},
]

SEED_FIELD_LOGS = [
    {
        "id": "11111111-1111-4111-8111-000000000001",
        "taluk_id": "gadag",
        "variety": "JG-11",
        "advisory_followed": True,
        "observed_outcome": "Uniform crop stand; negligible Fusarium wilt (<2% incidence)",
        "yield_qtl_per_acre": 6.80,
        "notes": "Trichoderma viride seed treatment before sowing.",
        "created_at": "2026-11-28T09:15:00+05:30",
    },
    {
        "id": "11111111-1111-4111-8111-000000000002",
        "taluk_id": "rona",
        "variety": "Super Annigeri-1",
        "advisory_followed": True,
        "observed_outcome": "Early calcareous iron chlorosis reversed within 10 days",
        "yield_qtl_per_acre": 6.45,
        "notes": "Foliar 0.5% FeSO4 + 0.1% citric acid at 28 DAS.",
        "created_at": "2026-11-30T11:30:00+05:30",
    },
]


class _FakeResult:
    def __init__(self, data: list[dict[str, Any]], count: Optional[int] = None) -> None:
        self.data = data
        self.count = count


class _FakeTableQuery:
    def __init__(self, tables: dict[str, list[dict[str, Any]]], name: str) -> None:
        self._tables = tables
        self._name = name
        self._filters: list[tuple[str, Any]] = []
        self._order_col: Optional[str] = None
        self._order_desc: bool = False
        self._limit: Optional[int] = None
        self._insert_payload: Optional[dict[str, Any]] = None
        self._update_payload: Optional[dict[str, Any]] = None
        self._count_mode: Optional[str] = None

    def select(self, _cols: str = "*", count: Optional[str] = None) -> _FakeTableQuery:
        self._count_mode = count
        return self

    def eq(self, col: str, val: Any) -> _FakeTableQuery:
        self._filters.append((col, val))
        return self

    def order(self, col: str, desc: bool = False) -> _FakeTableQuery:
        self._order_col = col
        self._order_desc = desc
        return self

    def limit(self, n: int) -> _FakeTableQuery:
        self._limit = n
        return self

    def insert(self, payload: dict[str, Any]) -> _FakeTableQuery:
        self._insert_payload = copy.deepcopy(payload)
        return self

    def update(self, payload: dict[str, Any]) -> _FakeTableQuery:
        self._update_payload = copy.deepcopy(payload)
        return self

    def execute(self) -> _FakeResult:
        rows = self._tables.setdefault(self._name, [])
        if self._insert_payload is not None:
            record = dict(self._insert_payload)
            record.setdefault("id", str(uuid.uuid4()))
            record.setdefault("created_at", datetime.now(timezone.utc).isoformat())
            rows.append(record)
            return _FakeResult([copy.deepcopy(record)])

        if self._update_payload is not None:
            updated: list[dict[str, Any]] = []
            for row in rows:
                if all(row.get(col) == val for col, val in self._filters):
                    row.update(self._update_payload)
                    updated.append(copy.deepcopy(row))
            return _FakeResult(updated)

        filtered = [
            copy.deepcopy(r)
            for r in rows
            if all(r.get(col) == val for col, val in self._filters)
        ]
        total_count = len(filtered) if self._count_mode == "exact" else None
        if self._order_col:
            filtered.sort(
                key=lambda r: str(r.get(self._order_col) or ""),
                reverse=self._order_desc,
            )
        if self._limit is not None:
            filtered = filtered[: self._limit]
        return _FakeResult(filtered, count=total_count)


class _FakeStorageBucket:
    def __init__(self, store: dict[str, bytes], bucket: str) -> None:
        self._store = store
        self._bucket = bucket

    def upload(self, path: str, file: bytes, file_options: Optional[dict[str, Any]] = None) -> dict[str, str]:
        self._store[f"{self._bucket}/{path}"] = file
        return {"Key": f"{self._bucket}/{path}"}

    def get_public_url(self, path: str) -> str:
        return f"https://example.supabase.co/storage/v1/object/public/{self._bucket}/{path}"


class _FakeStorage:
    def __init__(self) -> None:
        self.objects: dict[str, bytes] = {}

    def from_(self, bucket: str) -> _FakeStorageBucket:
        return _FakeStorageBucket(self.objects, bucket)


class FakeSupabaseClient:
    def __init__(self) -> None:
        self.tables: dict[str, list[dict[str, Any]]] = {
            "taluks": copy.deepcopy(SEED_TALUKS),
            "farm_profiles": [],
            "advisory_records": [],
            "leaf_scans": [],
            "apmc_prices": copy.deepcopy(SEED_APMC_PRICES),
            "field_logs": copy.deepcopy(SEED_FIELD_LOGS),
        }
        self.storage = _FakeStorage()

    def table(self, name: str) -> _FakeTableQuery:
        return _FakeTableQuery(self.tables, name)


def _default_open_meteo_payload(
    *,
    temp_c: float = 27.4,
    humidity_pct: int = 52,
    precip_now: float = 0.0,
    wind_kmh: float = 11.2,
    weather_code: int = 1,
    daily_precip: list[float] | None = None,
    daily_tmax: list[float] | None = None,
) -> dict[str, Any]:
    precips = daily_precip or [0.0, 0.4, 0.0, 0.0, 0.0]
    tmaxs = daily_tmax or [29.5, 29.8, 30.1, 30.0, 29.4]
    return {
        "current": {
            "time": "2026-12-09T22:00",
            "temperature_2m": temp_c,
            "relative_humidity_2m": humidity_pct,
            "precipitation": precip_now,
            "wind_speed_10m": wind_kmh,
            "weather_code": weather_code,
        },
        "daily": {
            "time": [
                "2026-12-09",
                "2026-12-10",
                "2026-12-11",
                "2026-12-12",
                "2026-12-13",
            ],
            "weather_code": [1, 2, 1, 0, 1],
            "temperature_2m_max": tmaxs,
            "temperature_2m_min": [17.2, 17.6, 17.4, 16.9, 17.0],
            "precipitation_sum": precips,
            "precipitation_probability_max": [10, 20, 5, 5, 10],
            "et0_fao_evapotranspiration": [3.8, 3.9, 4.1, 4.0, 3.9],
        },
    }


@pytest.fixture(autouse=True)
def mock_open_meteo_weather(monkeypatch: pytest.MonkeyPatch) -> None:
    """Keep API tests offline and deterministic by isolating env keys and mocking external APIs."""
    monkeypatch.setenv("OPENWEATHER_API_KEY", "")
    monkeypatch.setenv("GEMINI_API_KEY", "")
    monkeypatch.setenv("GOOGLE_API_KEY", "")
    monkeypatch.setenv("WEATHER_API_KEY", "")
    monkeypatch.setenv("MYMEMORY_EMAIL", "")
    get_settings.cache_clear()
    weather_service.clear_weather_cache()
    translator.clear_translation_cache()

    def _handler(request: httpx.Request) -> httpx.Response:
        if "open-meteo.com" in str(request.url):
            return httpx.Response(200, json=_default_open_meteo_payload())
        return httpx.Response(404, json={"detail": "unexpected external host"})

    transport = httpx.MockTransport(_handler)
    monkeypatch.setattr(
        weather_service,
        "_HTTP_CLIENT_FACTORY",
        lambda timeout: httpx.Client(transport=transport, timeout=timeout),
    )

    def _default_trans_handler(request: httpx.Request) -> httpx.Response:
        if "mymemory.translated.net" in str(request.url):
            q_val = request.url.params.get("q", "")
            return httpx.Response(
                200,
                json={
                    "responseStatus": 200,
                    "quotaFinished": False,
                    "responseData": {"translatedText": f"[ಕನ್ನಡ] {q_val}"},
                },
            )
        return httpx.Response(404, json={"detail": "unexpected"})

    trans_transport = httpx.MockTransport(_default_trans_handler)
    monkeypatch.setattr(
        translator,
        "_TRANSLATOR_CLIENT_FACTORY",
        lambda timeout: httpx.Client(transport=trans_transport, timeout=timeout),
    )


@pytest.fixture()
def fake_db() -> FakeSupabaseClient:
    return FakeSupabaseClient()


@pytest.fixture()
def client(fake_db: FakeSupabaseClient) -> TestClient:
    app.dependency_overrides[get_db] = lambda: fake_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


def _make_png_bytes(bgr_color: tuple[int, int, int]) -> bytes:
    img = np.full((120, 120, 3), bgr_color, dtype=np.uint8)
    ok, encoded = cv2.imencode(".png", img)
    assert ok
    return encoded.tobytes()


def _make_bengalgram_png(variant: str = "healthy", bg_bgr: tuple[int, int, int] = (255, 255, 255)) -> bytes:
    """Render an authentic Bengal gram pinnate compound-leaf diagram PNG for endpoint testing."""
    img = np.full((280, 280, 3), bg_bgr, dtype=np.uint8)
    stem_color = (42, 130, 35)
    if variant in ("dry_root_rot", "dry_root_straw"):
        stem_color = (28, 58, 105) if variant == "dry_root_rot" else (68, 115, 165)
    elif variant == "fusarium_wilt":
        stem_color = (45, 185, 195)
    cv2.line(img, (140, 250), (140, 38), stem_color, 4)

    for idx, (y, dx) in enumerate([(215, 42), (180, 46), (145, 46), (110, 42), (76, 34)]):
        fill = (50, 165, 45)
        if variant == "fusarium_wilt":
            fill = (42, 212, 232) if idx <= 3 else (45, 198, 165)
        elif variant == "dry_root_rot":
            fill = (34, 68, 122)
        elif variant == "dry_root_straw":
            fill = (92, 145, 192)
        cv2.ellipse(img, (140 - dx, y), (28, 13), -20, 0, 360, fill, -1)
        cv2.ellipse(img, (140 + dx, y), (28, 13), 20, 0, 360, fill, -1)

    tip_fill = (50, 165, 45)
    if variant == "fusarium_wilt":
        tip_fill = (44, 208, 225)
    elif variant == "dry_root_rot":
        tip_fill = (30, 60, 112)
    elif variant == "dry_root_straw":
        tip_fill = (84, 138, 184)
    cv2.ellipse(img, (140, 36), (14, 24), 0, 0, 360, tip_fill, -1)

    if variant == "ascochyta":
        for sx, sy, r in [(98, 212, 10), (182, 180, 11), (94, 144, 12), (186, 145, 10)]:
            cv2.circle(img, (sx, sy), r, (35, 70, 125), -1)
            cv2.circle(img, (sx, sy), max(3, r // 2), (22, 40, 72), -1)
    elif variant == "ascochyta_mild":
        for sx, sy, r in [(98, 212, 7), (182, 180, 7), (94, 144, 8), (186, 145, 7)]:
            cv2.circle(img, (sx, sy), r, (35, 70, 125), -1)

    ok, encoded = cv2.imencode(".png", img)
    assert ok
    return encoded.tobytes()


def _make_other_crop_png(crop_type: str) -> bytes:
    """Generate distinct non-Bengal-gram green crop morphology PNGs to verify false-positive rejection."""
    img = np.full((320, 320, 3), (248, 248, 248), dtype=np.uint8)
    if crop_type == "mango":
        cv2.ellipse(img, (160, 160), (58, 128), -15, 0, 360, (42, 145, 42), -1)
        # Add dark spots inside single broad leaf to confirm hole-filling doesn't mimic leaflets
        for sx, sy in [(145, 110), (170, 150), (155, 200), (175, 225), (145, 165), (165, 95)]:
            cv2.circle(img, (sx, sy), 7, (30, 60, 110), -1)
    elif crop_type == "cotton":
        pts = np.array(
            [
                [160, 260], [105, 220], [52, 205], [78, 155], [40, 105], [110, 115],
                [160, 40], [210, 115], [280, 105], [242, 155], [268, 205], [215, 220],
            ],
            np.int32,
        )
        cv2.fillPoly(img, [pts], (45, 140, 48))
    elif crop_type == "paddy":
        pts = np.array(
            [[60, 290], [95, 200], [180, 95], [290, 35], [265, 75], [195, 140], [110, 235], [75, 300]],
            np.int32,
        )
        cv2.fillPoly(img, [pts], (40, 155, 50))
    elif crop_type == "soybean":
        cv2.line(img, (160, 290), (160, 120), (35, 120, 40), 4)
        cv2.ellipse(img, (160, 90), (42, 58), 0, 0, 360, (42, 155, 48), -1)
        cv2.ellipse(img, (88, 175), (38, 52), -45, 0, 360, (42, 155, 48), -1)
        cv2.ellipse(img, (232, 175), (38, 52), 45, 0, 360, (42, 155, 48), -1)
    elif crop_type == "tomato":
        cv2.line(img, (160, 300), (160, 90), (38, 128, 42), 5)
        for cx, cy, rx, ry in [(160, 68, 42, 46), (100, 140, 42, 28), (220, 140, 42, 28), (105, 225, 40, 26), (215, 225, 40, 26)]:
            cv2.ellipse(img, (cx, cy), (rx, ry), 0, 0, 360, (42, 148, 45), -1)
    elif crop_type == "green_ui":
        cv2.rectangle(img, (0, 0), (320, 48), (45, 83, 20), -1)
        for x in range(25, 280, 55):
            cv2.rectangle(img, (x, 140), (x + 36, 260), (50, 145, 42), -1)

    ok, encoded = cv2.imencode(".png", img)
    assert ok
    return encoded.tobytes()


# ---------------------------------------------------------------------------
# Endpoint & Service Tests
# ---------------------------------------------------------------------------


def test_health_check_and_docs(client: TestClient) -> None:
    resp = client.get("/api/health")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "ok"
    assert body["supabase_connected"] is True
    assert body["dataset_mode"] in ("CUSTOM_DATASET_MODE", "CALIBRATED_FALLBACK_MODE")

    docs_resp = client.get("/docs")
    assert docs_resp.status_code == 200
    openapi_resp = client.get("/openapi.json")
    assert openapi_resp.status_code == 200
    paths = openapi_resp.json()["paths"]
    for expected_path in (
        "/api/health",
        "/api/overview",
        "/api/weather",
        "/api/translate",
        "/api/advisory/generate",
        "/api/disease/analyze",
        "/api/market/prices",
        "/api/market/realization",
        "/api/field-logs",
        "/api/field-logs/export.csv",
    ):
        assert expected_path in paths


def test_overview_endpoint_and_domain_lock(client: TestClient) -> None:
    resp = client.get("/api/overview?taluk=rona")
    assert resp.status_code == 200
    data = resp.json()
    assert data["selected_taluk"]["id"] == "rona"
    assert len(data["kpis"]) == 4
    assert len(data["taluks"]) == 7
    assert data["calcareous_risk"]["is_calcareous_risk"] is True
    assert data["calcareous_risk"]["severity"] == "high"
    assert len(data["regenerative_index"]) == 5
    assert round(sum(r["score"] for r in data["regenerative_index"]), 2) == data["regenerative_score"]
    assert data["msp_benchmarks"]["2026-27"] == 5875.0
    assert data["msp_benchmarks"]["2027-28"] == 5958.0
    assert [k["key"] for k in data["kpis"]] == [
        "moisture_index",
        "soil_ph",
        "regenerative_index",
        "apmc_modal",
    ]
    assert data["nearest_apmc_modal_qtl"] == 6110.0
    assert data["nearest_apmc_vs_msp_2027_28"] == 152.0
    assert data["weather"]["live"] is True
    assert data["weather"]["provider"] == "open-meteo"
    assert len(data["weather"]["forecast_5d"]) == 5

    bad = client.get("/api/overview?taluk=dharwad")
    assert bad.status_code == 422


def test_advisory_generate_with_ph_8_2_calcareous_alert(
    client: TestClient,
    fake_db: FakeSupabaseClient,
) -> None:
    payload = {
        "farmer_name": "Basavaraj Patil",
        "taluk_id": "nargund",
        "variety": "JG-11",
        "soil_type": "Deep Black Cotton (Calcareous Vertisol)",
        "soil_ph": 8.2,
        "acreage": 5.5,
        "water_source": "rainfed_residual",
        "previous_crop": "Kharif Sorghum",
        "kvk_review_requested": True,
        "residue_mulch_retained": True,
        "seed_treated_trichoderma": True,
    }
    resp = client.post("/api/advisory/generate", json=payload)
    assert resp.status_code == 200
    body = resp.json()

    # Mandatory pH > 7.8 calcareous alert
    assert body["calcareous_alkalinity_flag"] is True
    assert "FeSO4" in body["calcareous_risk_note"]
    assert "ZnSO4" in body["advisory"]["what_to_do"]
    assert 0.0 <= body["regenerative_score"] <= 100.0
    assert len(body["regenerative_breakdown"]) == 5

    # Explainable advisory + 4-stage Rabi calendar + 3-year plan
    for key in (
        "what_to_do",
        "when_to_do",
        "why_recommended",
        "expected_benefit",
        "confidence_score",
        "risk_caveats",
        "alternative_action",
    ):
        assert key in body["advisory"]

    windows = [s["window"] for s in body["rabi_calendar"]]
    assert windows == [
        "0-15 DAS Sowing",
        "16-45 DAS Vegetative",
        "46-75 DAS Flowering & Pod Initiation",
        "76-105 DAS Pod Filling & Harvest",
    ]
    assert [y["year"] for y in body["three_year_plan"]] == [1, 2, 3]
    assert len(fake_db.tables["farm_profiles"]) == 1
    assert len(fake_db.tables["advisory_records"]) == 1

    # Toggle KVK Hulkoti review flag via PATCH endpoint
    toggle_resp = client.patch(
        f"/api/advisory/{body['advisory_id']}/kvk-review",
        json={"kvk_review_requested": False},
    )
    assert toggle_resp.status_code == 200
    assert toggle_resp.json()["kvk_review_requested"] is False
    assert fake_db.tables["advisory_records"][0]["kvk_review_requested"] is False

    # Verify moisture budget scales across rainfed_residual < protective_borewell < drip
    rainfed_budget = body["moisture_budget_mm"]
    borewell_resp = client.post(
        "/api/advisory/generate",
        json={**payload, "soil_ph": 7.5, "water_source": "protective_borewell"},
    )
    assert borewell_resp.status_code == 200
    assert borewell_resp.json()["calcareous_alkalinity_flag"] is False
    assert borewell_resp.json()["moisture_budget_mm"] > rainfed_budget

    drip_resp = client.post(
        "/api/advisory/generate",
        json={**payload, "soil_ph": 7.5, "water_source": "drip"},
    )
    assert drip_resp.status_code == 200
    assert drip_resp.json()["moisture_budget_mm"] >= borewell_resp.json()["moisture_budget_mm"]

    # Reject out-of-range pH or non-Gadag taluk
    bad_ph = client.post("/api/advisory/generate", json={**payload, "soil_ph": 9.9})
    assert bad_ph.status_code == 422


def test_disease_analyze_upload_and_segmentation(
    client: TestClient,
    fake_db: FakeSupabaseClient,
) -> None:
    # 1. Healthy Bengal gram compound leaf (including on tan desk background -> foreground isolated!)
    green_png = _make_bengalgram_png("healthy", bg_bgr=(125, 158, 188))
    resp = client.post(
        "/api/disease/analyze",
        data={"taluk_id": "gadag"},
        files={"file": ("healthy_leaf.png", green_png, "image/png")},
    )
    assert resp.status_code == 200
    green_body = resp.json()
    assert green_body["predicted_class"] == "Healthy"
    assert green_body["is_bengal_gram"] is True
    assert green_body["persisted"] is True
    assert green_body["disease_info"]["causal_agent"]
    assert len(green_body["disease_info"]["precautions"]) >= 2
    assert green_body["green_pct"] > 90.0
    assert green_body["image_url"].startswith("https://example.supabase.co/storage/v1/object/public/leaf-images/")
    assert green_body["xai"]["heatmap_url"].startswith(
        "https://example.supabase.co/storage/v1/object/public/leaf-images/heatmaps/"
    )
    assert len(fake_db.storage.objects) == 2
    assert len(fake_db.tables["leaf_scans"]) == 1

    # 2. Yellow chlorosis leaf -> Fusarium Wilt
    yellow_png = _make_bengalgram_png("fusarium_wilt")
    resp_y = client.post(
        "/api/disease/analyze",
        data={"taluk_id": "rona"},
        files={"file": ("chlorotic_leaf.png", yellow_png, "image/png")},
    )
    assert resp_y.status_code == 200
    yellow_body = resp_y.json()
    assert yellow_body["predicted_class"] == "Fusarium Wilt"
    assert yellow_body["chlorosis_pct"] > 70.0
    assert yellow_body["kvk_referral_recommended"] is True
    assert len(yellow_body["recommended_actions"]) >= 3

    # 3. Mild spotted necrotic lesions on green compound leaf -> Ascochyta Blight
    blight_png = _make_bengalgram_png("ascochyta_mild")
    resp_b = client.post(
        "/api/disease/analyze",
        data={"taluk_id": "shirahatti"},
        files={"file": ("blight_leaf.png", blight_png, "image/png")},
    )
    assert resp_b.status_code == 200
    blight_body = resp_b.json()
    assert blight_body["predicted_class"] == "Ascochyta Blight"
    assert blight_body["necrosis_pct"] >= 3.5

    # 4. Predominantly straw/brown necrotic tissue -> Dry Root Rot
    rot_png = _make_bengalgram_png("dry_root_straw")
    resp_r = client.post(
        "/api/disease/analyze",
        data={"taluk_id": "mundaragi"},
        files={"file": ("root_rot_leaf.png", rot_png, "image/png")},
    )
    assert resp_r.status_code == 200
    rot_body = resp_r.json()
    assert rot_body["predicted_class"] == "Dry Root Rot"
    assert rot_body["necrosis_pct"] > 90.0

    # 5. Verify recent scans history endpoint returns persisted scans
    history_resp = client.get("/api/disease/scans?limit=10")
    assert history_resp.status_code == 200
    history = history_resp.json()
    assert len(history) == 4
    assert history[0]["predicted_class"] == "Dry Root Rot"


def test_market_prices_and_realization_math(client: TestClient) -> None:
    prices_resp = client.get("/api/market/prices?apmc=Gadag&msp_year=2027-28&taluk=shirahatti")
    assert prices_resp.status_code == 200
    prices_body = prices_resp.json()
    assert prices_body["msp_benchmark"]["msp_inr_qtl"] == 5958.0
    assert prices_body["msp_benchmark"]["production_cost_inr_qtl"] == 3751.0
    assert len(prices_body["ledger"]) == 5
    assert all(r["apmc_name"] == "Gadag" for r in prices_body["series"])
    lax_row = next(r for r in prices_body["ledger"] if r["apmc_name"] == "Laxmeshwar")
    assert lax_row["haulage_km"] == 20.0

    # Shirahatti -> Laxmeshwar (haulage 20.0 km), 10 qtl at ₹6,055/qtl vs 2026-27 MSP (₹5,875)
    real_resp = client.post(
        "/api/market/realization",
        json={
            "taluk_id": "shirahatti",
            "variety": "JG-11",
            "yield_qtl": 10.0,
            "msp_year": "2026-27",
        },
    )
    assert real_resp.status_code == 200
    real = real_resp.json()
    assert real["apmc_name"] == "Laxmeshwar"
    assert real["haulage_km"] == 20.0
    assert real["gross_revenue_inr"] == 60550.0
    # transport = 10 * (45 + 3.5 * 20) = 1150.0; hamali = 280.0; commission = 60550 * 0.015 = 908.25
    assert real["transport_cost_inr"] == 1150.0
    assert real["hamali_weighment_inr"] == 280.0
    assert real["apmc_commission_inr"] == 908.25
    assert real["total_marketing_cost_inr"] == 2338.25
    assert real["net_realization_inr"] == 58211.75
    assert real["net_vs_msp_inr"] == round(58211.75 - 58750.0, 2)


def test_field_logs_crud_and_csv_export(client: TestClient) -> None:
    list_resp = client.get("/api/field-logs")
    assert list_resp.status_code == 200
    initial_count = len(list_resp.json())
    assert initial_count == 2

    create_resp = client.post(
        "/api/field-logs",
        json={
            "taluk_id": "lakshmeshwar",
            "variety": "JG-14",
            "advisory_followed": True,
            "observed_outcome": "Clean pod maturity with minimal pod borer loss",
            "yield_qtl_per_acre": 6.15,
            "notes": "NSKE 5% spray at 52 DAS",
        },
    )
    assert create_resp.status_code == 201
    created = create_resp.json()
    assert created["taluk_id"] == "lakshmeshwar"

    csv_resp = client.get("/api/field-logs/export.csv")
    assert csv_resp.status_code == 200
    assert "text/csv" in csv_resp.headers["content-type"]
    rows = list(csv.DictReader(io.StringIO(csv_resp.text)))
    assert len(rows) == initial_count + 1
    assert any(r["taluk_id"] == "lakshmeshwar" and r["variety"] == "JG-14" for r in rows)


def test_dataset_loader_modes(tmp_path: Path) -> None:
    empty_ctx = load_data_context(tmp_path)
    assert empty_ctx.mode == "CALIBRATED_FALLBACK_MODE"
    assert empty_ctx.vision_model_loaded is False

    csv_file = tmp_path / "gadag_bengalgram.csv"
    csv_file.write_text(
        "taluk_id,soil_ph,rabi_rainfall_mm,yield_qtl_per_acre\n"
        "gadag,7.8,130,6.4\n"
        "rona,8.1,120,6.1\n",
        encoding="utf-8",
    )
    custom_ctx = load_data_context(tmp_path)
    assert custom_ctx.mode == "CUSTOM_DATASET_MODE"
    assert custom_ctx.csv_row_count == 2
    assert custom_ctx.taluk_yield_baselines["gadag"] == 6.4


def test_weather_endpoint_providers_fallbacks_and_advisory_integration(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    # 1. Default Open-Meteo endpoint returns 5-day forecast + Gadag signals
    resp = client.get("/api/weather?taluk=gadag")
    assert resp.status_code == 200
    body = resp.json()
    assert body["taluk_id"] == "gadag"
    assert body["provider"] == "open-meteo"
    assert body["live"] is True
    assert body["temp_c"] == 27.4
    assert body["humidity_pct"] == 52
    assert len(body["forecast_5d"]) == 5
    assert body["signals"][0]["code"] == "favorable_rabi_window"

    bad_taluk = client.get("/api/weather?taluk=dharwad")
    assert bad_taluk.status_code == 422

    # 2. High humidity + rainfall triggers Ascochyta alert & propagates into advisory caveats
    weather_service.clear_weather_cache()

    def _blight_handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            json=_default_open_meteo_payload(
                temp_c=23.5,
                humidity_pct=84,
                daily_precip=[6.0, 8.0, 4.0, 0.0, 0.0],
                daily_tmax=[26.0, 26.5, 27.0, 27.5, 28.0],
            ),
        )

    blight_transport = httpx.MockTransport(_blight_handler)
    monkeypatch.setattr(
        weather_service,
        "_HTTP_CLIENT_FACTORY",
        lambda timeout: httpx.Client(transport=blight_transport, timeout=timeout),
    )
    blight_weather = client.get("/api/weather?taluk=rona").json()
    signal_codes = {s["code"]: s for s in blight_weather["signals"]}
    assert "ascochyta_humidity_risk" in signal_codes
    assert signal_codes["ascochyta_humidity_risk"]["severity"] == "alert"

    adv_resp = client.post(
        "/api/advisory/generate",
        json={
            "farmer_name": "Mallikarjun Patil",
            "taluk_id": "rona",
            "variety": "JG-11",
            "soil_type": "Deep Black Cotton (Calcareous Vertisol)",
            "soil_ph": 8.1,
            "acreage": 3.0,
            "water_source": "rainfed_residual",
            "previous_crop": "Kharif Sorghum",
        },
    )
    assert adv_resp.status_code == 200
    adv = adv_resp.json()
    assert adv["weather_context"]["taluk_id"] == "rona"
    assert "Ascochyta" in adv["advisory"]["risk_caveats"]

    # 3. Direct OpenWeatherMap support + 401 fallback + full offline degradation
    weather_service.clear_weather_cache()
    gadag_taluk = TalukInfo.model_validate(SEED_TALUKS[0])

    def _owm_handler(request: httpx.Request) -> httpx.Response:
        if "openweathermap.org/data/2.5/weather" in str(request.url):
            return httpx.Response(
                200,
                json={
                    "dt": 1796832000,
                    "main": {"temp": 35.2, "humidity": 30},
                    "wind": {"speed": 4.0},
                    "rain": {"1h": 0.0},
                    "weather": [{"description": "clear sky"}],
                },
            )
        if "openweathermap.org/data/2.5/forecast" in str(request.url):
            slots = []
            base_dt = 1796832000
            for idx in range(10):
                slots.append(
                    {
                        "dt": base_dt + idx * 43200,
                        "main": {"temp_max": 35.5, "temp_min": 20.0},
                        "pop": 0.05,
                        "weather": [{"description": "clear sky"}],
                    }
                )
            return httpx.Response(200, json={"list": slots})
        return httpx.Response(500, json={"detail": "unexpected"})

    owm_transport = httpx.MockTransport(_owm_handler)
    monkeypatch.setattr(
        weather_service,
        "_HTTP_CLIENT_FACTORY",
        lambda timeout: httpx.Client(transport=owm_transport, timeout=timeout),
    )
    owm_cfg = Settings(openweather_api_key="test-owm-key-123")
    owm_res = weather_service.get_taluk_weather(gadag_taluk, settings=owm_cfg, use_cache=False)
    assert owm_res.provider == "openweathermap"
    assert owm_res.live is True
    assert owm_res.wind_kmh == 14.4
    assert len(owm_res.forecast_5d) == 5
    assert any(s.code == "heat_pod_fill_risk" and s.severity == "alert" for s in owm_res.signals)

    # 401 OWM falls back cleanly to Open-Meteo
    def _owm_401_handler(request: httpx.Request) -> httpx.Response:
        if "openweathermap.org" in str(request.url):
            return httpx.Response(401, json={"message": "Invalid API key"})
        return httpx.Response(200, json=_default_open_meteo_payload())

    owm_401_transport = httpx.MockTransport(_owm_401_handler)
    monkeypatch.setattr(
        weather_service,
        "_HTTP_CLIENT_FACTORY",
        lambda timeout: httpx.Client(transport=owm_401_transport, timeout=timeout),
    )
    fallback_res = weather_service.get_taluk_weather(gadag_taluk, settings=owm_cfg, use_cache=False)
    assert fallback_res.provider == "open-meteo"
    assert fallback_res.live is True
    assert fallback_res.fallback_note and "401" in fallback_res.fallback_note

    # Both unreachable -> graceful unavailable payload without raising
    def _offline_handler(_request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("offline")

    offline_transport = httpx.MockTransport(_offline_handler)
    monkeypatch.setattr(
        weather_service,
        "_HTTP_CLIENT_FACTORY",
        lambda timeout: httpx.Client(transport=offline_transport, timeout=timeout),
    )
    offline_res = weather_service.get_taluk_weather(gadag_taluk, settings=Settings(), use_cache=False)
    assert offline_res.provider == "unavailable"
    assert offline_res.live is False
    assert offline_res.signals[0].code == "weather_unavailable"


def test_disease_bengalgram_verification_rejection_and_gemini_hybrid(
    client: TestClient,
    fake_db: FakeSupabaseClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    # 1. Offline non-foliage rejection (blue graphic / blank white image -> Not Bengal Gram, NOT persisted)
    blue_png = _make_png_bytes((205, 85, 25))
    resp_blue = client.post(
        "/api/disease/analyze",
        data={"taluk_id": "gadag"},
        files={"file": ("not_plant.png", blue_png, "image/png")},
    )
    assert resp_blue.status_code == 200
    rejected = resp_blue.json()
    assert rejected["is_bengal_gram"] is False
    assert rejected["persisted"] is False
    assert rejected["scan_id"] is None
    assert rejected["image_url"] is None
    assert rejected["predicted_class"] == "Not Bengal Gram"
    assert len(rejected["disease_info"]["precautions"]) >= 2
    assert len(fake_db.tables["leaf_scans"]) == 0
    assert len(fake_db.storage.objects) == 0

    white_png = _make_png_bytes((250, 250, 250))
    resp_white = client.post(
        "/api/disease/analyze",
        data={"taluk_id": "gadag"},
        files={"file": ("blank.png", white_png, "image/png")},
    )
    assert resp_white.status_code == 200
    assert resp_white.json()["is_bengal_gram"] is False
    assert resp_white.json()["predicted_class"] == "Not Bengal Gram"

    # 1b. Other green crops & green UI screenshots must ALL be rejected offline!
    for crop in ("mango", "cotton", "paddy", "soybean", "tomato", "green_ui"):
        other_png = _make_other_crop_png(crop)
        resp_other = client.post(
            "/api/disease/analyze",
            data={"taluk_id": "gadag"},
            files={"file": (f"{crop}.png", other_png, "image/png")},
        )
        assert resp_other.status_code == 200
        body_other = resp_other.json()
        assert body_other["is_bengal_gram"] is False, f"{crop} leaked past Bengal gram gate!"
        assert body_other["persisted"] is False
        assert body_other["predicted_class"] == "Not Bengal Gram"
    assert len(fake_db.tables["leaf_scans"]) == 0
    assert len(fake_db.storage.objects) == 0

    # 2. Gemini Vision hybrid: valid Bengal Gram diagram -> accepted & merges specific symptoms/precautions
    green_png = _make_png_bytes((45, 165, 45))

    def _gemini_accept_handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            json={
                "candidates": [
                    {
                        "content": {
                            "parts": [
                                {
                                    "text": json.dumps(
                                        {
                                            "is_bengal_gram": True,
                                            "bengal_gram_confidence": 0.94,
                                            "detected_subject": "Bengal gram pinnate compound leaf diagram with concentric blight lesions",
                                            "verification_reason": "Opposite oval serrated leaflets along central rachis match Cicer arietinum.",
                                            "predicted_class": "Ascochyta Blight",
                                            "disease_confidence": 0.91,
                                            "visual_symptoms_observed": [
                                                "Dark circular necrotic rings on middle leaflets"
                                            ],
                                            "specific_precautions": [
                                                "Avoid canopy movement during morning dew around these spotted leaflets"
                                            ],
                                        }
                                    )
                                }
                            ]
                        }
                    }
                ]
            },
        )

    accept_transport = httpx.MockTransport(_gemini_accept_handler)
    monkeypatch.setattr(
        leaf_classifier,
        "_GEMINI_CLIENT_FACTORY",
        lambda timeout: httpx.Client(transport=accept_transport, timeout=timeout),
    )
    gem_accept = leaf_classifier.analyze_leaf_image(
        green_png,
        content_type="image/png",
        settings=Settings(gemini_api_key="test-gemini-key"),
    )
    assert gem_accept.is_bengal_gram is True
    assert gem_accept.inference_mode == "GEMINI_VISION_HYBRID"
    assert gem_accept.predicted_class == "Ascochyta Blight"
    assert "Avoid canopy movement" in gem_accept.disease_info.precautions[0]

    # 3. Gemini Vision hybrid: rejects another green crop (e.g. Cotton / Tomato leaf) cleanly
    def _gemini_reject_crop_handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            json={
                "candidates": [
                    {
                        "content": {
                            "parts": [
                                {
                                    "text": json.dumps(
                                        {
                                            "is_bengal_gram": False,
                                            "bengal_gram_confidence": 0.06,
                                            "detected_subject": "Broad lobed cotton leaf",
                                            "verification_reason": "Palmate lobed broad lamina does not match Bengal gram compound leaflets.",
                                            "predicted_class": "Not Bengal Gram",
                                            "disease_confidence": 0.06,
                                            "visual_symptoms_observed": [],
                                            "specific_precautions": [
                                                "Upload an authentic Cicer arietinum (Bengal gram) compound leaf photo."
                                            ],
                                        }
                                    )
                                }
                            ]
                        }
                    }
                ]
            },
        )

    reject_transport = httpx.MockTransport(_gemini_reject_crop_handler)
    monkeypatch.setattr(
        leaf_classifier,
        "_GEMINI_CLIENT_FACTORY",
        lambda timeout: httpx.Client(transport=reject_transport, timeout=timeout),
    )
    gem_reject = leaf_classifier.analyze_leaf_image(
        green_png,
        content_type="image/png",
        settings=Settings(gemini_api_key="test-gemini-key"),
    )
    assert gem_reject.is_bengal_gram is False
    assert gem_reject.predicted_class == "Not Bengal Gram"
    assert "cotton leaf" in gem_reject.detected_subject.lower()


def test_bilingual_translation_and_kannada_endpoints(
    client: TestClient,
    fake_db: FakeSupabaseClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    # 1. Curated agricultural Kannada glossary returns instantly with provider='curated'
    curated_resp = client.post(
        "/api/translate",
        json={"texts": ["Fusarium Wilt", "Optimal"], "target_lang": "kn"},
    )
    assert curated_resp.status_code == 200
    assert curated_resp.json()["provider"] == "curated"
    assert curated_resp.json()["translations"] == [
        "ಫ್ಯುಸೇರಿಯಂ ಸೊರಗು ರೋಗ",
        "ಅತ್ಯುತ್ತಮ",
    ]

    # 2. Keyless MyMemory translation fallback handles dynamic farmer strings
    dyn_resp = client.post(
        "/api/translate",
        json={"texts": ["Uniform pod fill in Rona plot"], "target_lang": "kn"},
    )
    assert dyn_resp.status_code == 200
    assert dyn_resp.json()["provider"] == "mymemory"
    assert dyn_resp.json()["translations"][0].startswith("[ಕನ್ನಡ]")

    # 3. Kannada ?lang=kn endpoints localize weather, overview, advisory, and disease dossiers
    #    while persisting canonical English text in Supabase!
    ov_kn = client.get("/api/overview?taluk=gadag&lang=kn")
    assert ov_kn.status_code == 200
    ov_data = ov_kn.json()
    assert ov_data["kpis"][0]["label"] == "ಉಳಿದ ತೇವಾಂಶ ಸೂಚ್ಯಂಕ"
    assert ov_data["weather"]["condition"] == "ಬಹುತೇಕ ಸ್ವಚ್ಛ ಆಕಾಶ"

    adv_kn = client.post(
        "/api/advisory/generate?lang=kn",
        json={
            "farmer_name": "Basavaraj Patil",
            "taluk_id": "rona",
            "variety": "JG-11",
            "soil_type": "Deep Black Cotton (Calcareous Vertisol)",
            "soil_ph": 8.1,
            "acreage": 3.0,
            "water_source": "rainfed_residual",
            "previous_crop": "Kharif Sorghum",
        },
    )
    assert adv_kn.status_code == 200
    adv_body = adv_kn.json()
    assert "[ಕನ್ನಡ]" in adv_body["advisory"]["what_to_do"]
    assert adv_body["rabi_calendar"][0]["window"] == "0-15 ದಿನ ಬಿತ್ತನೆ ಹಂತ"
    # Verify Supabase persisted record remains canonical English
    assert "Trichoderma" in fake_db.tables["advisory_records"][0]["what_to_do"]
    assert "[ಕನ್ನಡ]" not in fake_db.tables["advisory_records"][0]["what_to_do"]

    # Disease screening with ?lang=kn translates dossier & checklist while preserving canonical predicted_class
    green_png = _make_bengalgram_png("healthy")
    dis_kn = client.post(
        "/api/disease/analyze?lang=kn",
        data={"taluk_id": "gadag"},
        files={"file": ("healthy.png", green_png, "image/png")},
    )
    assert dis_kn.status_code == 200
    dis_body = dis_kn.json()
    assert dis_body["predicted_class"] == "Healthy"
    assert "ರೋಗಾಣು" in dis_body["disease_info"]["causal_agent"]
    assert "ಎಕರೆಗೆ 10 ಕಡಲೆ ಗಿಡಗಳನ್ನು" in dis_body["recommended_actions"][0]

    # 4. Gemini batch translation works cleanly when GEMINI_API_KEY is present
    translator.clear_translation_cache()

    def _gem_trans_handler(request: httpx.Request) -> httpx.Response:
        if "generativelanguage.googleapis.com" in str(request.url):
            return httpx.Response(
                200,
                json={
                    "candidates": [
                        {
                            "content": {
                                "parts": [
                                    {
                                        "text": json.dumps(
                                            ["ಬೆಳೆಗೆ ತೇವಾಂಶ ಅಗತ್ಯವಿದೆ"]
                                        )
                                    }
                                ]
                            }
                        }
                    ]
                },
            )
        return httpx.Response(404, json={"detail": "unexpected"})

    gem_transport = httpx.MockTransport(_gem_trans_handler)
    monkeypatch.setattr(
        translator,
        "_TRANSLATOR_CLIENT_FACTORY",
        lambda timeout: httpx.Client(transport=gem_transport, timeout=timeout),
    )
    out, provider = translator.translate_texts(
        ["Plot requires moisture check"],
        target_lang="kn",
        settings=Settings(gemini_api_key="test-gemini-key"),
    )
    assert provider == "gemini"
    assert out == ["ಬೆಳೆಗೆ ತೇವಾಂಶ ಅಗತ್ಯವಿದೆ"]


def test_two_stage_onnx_crop_gate_and_subclass_routing(
    client: TestClient,
    fake_db: FakeSupabaseClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Verify Stage 1 ONNX crop gate and Stage 2 ONNX plant-part routing end-to-end."""
    import io
    import numpy as np
    from PIL import Image
    from app.services import leaf_classifier
    from app.services.dataset_loader import load_data_context

    ctx = load_data_context()
    assert ctx.vision_model_loaded is True
    assert ctx.vision_model_name == "stage1_bengalgram_classifier.onnx"

    # 1. Real Stage 1 ONNX rejects a textured non-crop RGB image (non-diagram camera noise)
    rng = np.random.default_rng(7)
    textured = rng.integers(30, 210, size=(224, 224, 3), dtype=np.uint8)
    buf_noise = io.BytesIO()
    Image.fromarray(textured).save(buf_noise, format="PNG")
    rej = leaf_classifier.analyze_leaf_image(
        buf_noise.getvalue(),
        model_path=ctx.model_path,
        content_type="image/png",
    )
    assert rej.is_bengal_gram is False
    assert rej.predicted_class == "Not Bengal Gram"
    assert rej.inference_mode == "TRAINED_MODEL"
    assert rej.stage1_model == "MobileNetV2 (ONNX)"
    assert rej.stage2_model is None

    # 2. Verify Stage 1 -> Stage 2 propagation through FastAPI endpoint when Stage 1 confirms Bengal gram
    class _StubInput:
        name = "input"
        shape = [1, 3, 224, 224]

    class _StubSession:
        def __init__(self, logits: np.ndarray) -> None:
            self._logits = logits

        def get_inputs(self) -> list[_StubInput]:
            return [_StubInput()]

        def run(self, _out: Any, _feed: dict[str, Any]) -> list[np.ndarray]:
            return [self._logits]

    def _stub_bundle(model_path_str: str, _mtime_ns: int) -> tuple[Any, dict[str, Any]]:
        if "stage1" in model_path_str:
            return (
                _StubSession(np.array([[-1.6, 2.4]], dtype=np.float32)),
                {"classes": ["non_bengalgram", "bengalgram"], "decision_threshold": 0.45},
            )
        return (
            _StubSession(np.array([[0.1, 0.2, 0.4, 2.8, 0.3, 0.1]], dtype=np.float32)),
            {"classes": ["emergence", "flowers", "leaves", "pods", "stems", "whole_plant"]},
        )

    monkeypatch.setattr(leaf_classifier, "_load_onnx_bundle", _stub_bundle)
    green_png = _make_bengalgram_png("healthy", bg_bgr=(125, 158, 188))
    resp = client.post(
        "/api/disease/analyze?lang=en",
        data={"taluk_id": "gadag"},
        files={"file": ("field_pod.png", green_png, "image/png")},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["is_bengal_gram"] is True
    assert body["stage1_model"] == "MobileNetV2 (ONNX)"
    assert body["stage2_model"] == "MobileNetV2 (ONNX)"
    assert body["inference_mode"] == "TRAINED_MODEL"
    assert body["plant_part"] == "pods"
    assert body["plant_part_confidence"] > 0.5
    assert set(body["plant_part_probabilities"].keys()) == {
        "emergence",
        "flowers",
        "leaves",
        "pods",
        "stems",
        "whole_plant",
    }
    assert len(fake_db.tables["leaf_scans"]) >= 1


def test_xai_heatmap_camera_capture_and_organic_protocols(
    client: TestClient,
    fake_db: FakeSupabaseClient,
) -> None:
    """Verify Phase 5B capture_source validation, XAI heatmap rendering, and 100% organic remedies in EN/KN."""
    import base64
    import cv2
    import numpy as np

    wilt_png = _make_bengalgram_png("fusarium_wilt")

    # 1. Invalid capture_source fails validation cleanly (422)
    bad_src = client.post(
        "/api/disease/analyze",
        data={"taluk_id": "gadag", "capture_source": "drone"},
        files={"file": ("camera_wilt.png", wilt_png, "image/png")},
    )
    assert bad_src.status_code == 422

    # 2. Camera capture + Fusarium Wilt triggers XAI saliency & 100% organic bio-control protocol
    resp_en = client.post(
        "/api/disease/analyze?lang=en",
        data={"taluk_id": "rona", "capture_source": "camera"},
        files={"file": ("camera_capture.png", wilt_png, "image/png")},
    )
    assert resp_en.status_code == 200
    body_en = resp_en.json()
    assert body_en["capture_source"] == "camera"
    assert body_en["predicted_class"] == "Fusarium Wilt"

    xai = body_en["xai"]
    assert xai is not None
    assert xai["method"] == "opencv_lesion_saliency"
    assert xai["heatmap_url"].endswith(".png")
    assert xai["heatmap_base64"].startswith("data:image/png;base64,")
    assert len(xai["evidence_metrics"]) == 3
    assert len(xai["attention_regions"]) >= 1
    assert "xylem" in xai["uncertainty_note"].lower()

    # Decode PNG overlay and verify RGBA transparency + clinical amber/crimson palette (no blue/purple neon)
    raw_png = base64.b64decode(xai["heatmap_base64"].split(",", 1)[1])
    rgba = cv2.imdecode(np.frombuffer(raw_png, dtype=np.uint8), cv2.IMREAD_UNCHANGED)
    assert rgba is not None and rgba.shape[2] == 4
    active_px = rgba[rgba[:, :, 3] > 20]
    assert active_px.shape[0] > 0
    # BGR channels: red channel dominates blue channel on active stress pixels
    assert float(np.mean(active_px[:, 2])) > float(np.mean(active_px[:, 0])) + 80.0

    # Verify stored DB row captured Phase 5B fields
    saved_row = fake_db.tables["leaf_scans"][-1]
    assert saved_row["capture_source"] == "camera"
    assert saved_row["xai_method"] == "opencv_lesion_saliency"
    assert saved_row["xai_explanation_en"]
    assert saved_row["xai_explanation_kn"]
    assert len(saved_row["attention_regions"]) >= 1
    assert saved_row["organic_protocol"]["is_organic_only"] is True

    # Verify organic protocol never suggests synthetic fungicides
    org_en = body_en["organic_protocol"]
    assert org_en["is_organic_only"] is True
    org_blob = json.dumps(org_en).lower()
    assert "trichoderma" in org_blob
    assert "pseudomonas fluorescens" in org_blob
    assert "neem cake" in org_blob
    assert "chlorothalonil" not in org_blob
    assert "azoxystrobin" not in org_blob

    # 3. Kannada mode (?lang=kn) returns localized XAI explanation & native Kannada organic remedies
    blight_png = _make_bengalgram_png("ascochyta_mild")
    resp_kn = client.post(
        "/api/disease/analyze?lang=kn",
        data={"taluk_id": "gadag", "capture_source": "sample"},
        files={"file": ("ascochyta.png", blight_png, "image/png")},
    )
    assert resp_kn.status_code == 200
    body_kn = resp_kn.json()
    assert body_kn["capture_source"] == "sample"
    assert body_kn["xai"]["explanation"] == fake_db.tables["leaf_scans"][-1]["xai_explanation_kn"]
    org_kn_blob = json.dumps(body_kn["organic_protocol"], ensure_ascii=False)
    assert "ಸ್ಯೂಡೋಮೊನಾಸ್" in org_kn_blob
    assert "ಬೇವಿನ ಎಣ್ಣೆ" in org_kn_blob
    assert "100% ಸಾವಯವ" in body_kn["organic_protocol"]["summary_banner"]


def test_disease_upload_limit_15mb(client: TestClient) -> None:
    from app.routers.disease import MAX_LEAF_UPLOAD_BYTES

    assert MAX_LEAF_UPLOAD_BYTES == 15 * 1024 * 1024

    # 5 MB valid PNG (> former 4 MB cap) must now pass size validation cleanly
    base_png = _make_bengalgram_png("healthy")
    padded_5mb = base_png + b"\x00" * ((5 * 1024 * 1024) - len(base_png))
    ok_resp = client.post(
        "/api/disease/analyze",
        data={"taluk_id": "gadag", "capture_source": "upload"},
        files={"file": ("large_leaf_5mb.png", padded_5mb, "image/png")},
    )
    assert ok_resp.status_code == 200

    # Above 15 MB must return 413 Payload Too Large mentioning 15 MB
    oversized = b"\x89PNG\r\n\x1a\n" + b"\x00" * (15 * 1024 * 1024 + 128)
    too_large_resp = client.post(
        "/api/disease/analyze",
        data={"taluk_id": "gadag", "capture_source": "upload"},
        files={"file": ("oversized_16mb.png", oversized, "image/png")},
    )
    assert too_large_resp.status_code == 413
    assert "15 MB" in too_large_resp.json()["detail"]
