"""Comprehensive automated tests for the 3-Level Bengal Gram Soil Intelligence Engine."""

from __future__ import annotations

from fastapi.testclient import TestClient

from app.main import app
from app.schemas.soil import SoilAnalyzeRequest, SoilMeasurementsInput
from app.services.soil_intelligence import analyze_soil_profile, parse_soil_report_text

client = TestClient(app)


def _analyze(**kwargs) -> dict:
    meas_kwargs = kwargs.pop("measurements", {})
    req = SoilAnalyzeRequest(
        farmer_name=kwargs.pop("farmer_name", "Test Farmer"),
        taluk_id=kwargs.pop("taluk_id", "gadag"),
        acreage=kwargs.pop("acreage", 2.0),
        irrigation_regime=kwargs.pop("irrigation_regime", "rainfed"),
        variety=kwargs.pop("variety", "JG-11"),
        previous_crop=kwargs.pop("previous_crop", "Kharif Sorghum"),
        lang=kwargs.pop("lang", "en"),
        measurements=SoilMeasurementsInput(**meas_kwargs),
    )
    return analyze_soil_profile(req).model_dump()


def test_ideal_bengal_gram_soil() -> None:
    res = _analyze(
        measurements={
            "ph": 6.8,
            "ec_ds_m": 0.45,
            "ec_method": "saturation_paste_ece",
            "organic_carbon_pct": 0.68,
            "nitrogen_kg_ha": 320,
            "phosphorus_kg_ha": 18,
            "potassium_kg_ha": 210,
            "sulphur_ppm": 14,
            "zinc_ppm": 0.9,
            "iron_ppm": 6.2,
            "boron_ppm": 0.8,
            "esp_pct": 3.2,
            "caco3_pct": 2.5,
            "effective_depth_cm": 85,
        }
    )
    assert res["level2_suitability"]["classification"] == "Highly Suitable"
    assert res["problem_soils"] == []


def test_alkaline_black_cotton_soil_yere_bhumi() -> None:
    res = _analyze(
        taluk_id="rona",
        measurements={
            "local_soil_class": "Yere Bhumi",
            "ph": 8.1,
            "ec_ds_m": 0.7,
            "organic_carbon_pct": 0.42,
            "caco3_pct": 8.5,
            "zinc_ppm": 0.4,
            "iron_ppm": 3.2,
        },
    )
    assert res["level2_suitability"]["classification"] == "Suitable With Improvements"
    prob_ids = {p["id"] for p in res["problem_soils"]}
    assert "calcareous_soil" in prob_ids
    assert "low_organic_carbon" in prob_ids
    assert res["nutrition_plan"]["products_per_acre"]["znso4_kg"] > 0
    assert res["nutrition_plan"]["products_per_acre"]["feso4_foliar_kg"] > 0


def test_acidic_soil_and_expert_match() -> None:
    res = _analyze(measurements={"ph": 5.1, "ec_ds_m": 0.4, "organic_carbon_pct": 0.6})
    assert res["level2_suitability"]["classification"] == "Significant Risk"
    prob_ids = {p["id"] for p in res["problem_soils"]}
    assert "acidic_soil" in prob_ids
    roles = {e["specialist_role"] for e in res["matched_experts"]}
    assert "Soil Chemistry Specialist" in roles


def test_saline_soil() -> None:
    res = _analyze(
        taluk_id="nargund",
        measurements={
            "ph": 7.9,
            "ec_ds_m": 4.6,
            "ec_method": "saturation_paste_ece",
            "esp_pct": 9.0,
        },
    )
    assert res["level2_suitability"]["classification"] == "Significant Risk"
    prob_ids = {p["id"] for p in res["problem_soils"]}
    assert "saline_soil" in prob_ids


def test_sodic_soil() -> None:
    res = _analyze(
        taluk_id="nargund",
        measurements={
            "ph": 8.8,
            "ec_ds_m": 1.2,
            "ec_method": "saturation_paste_ece",
            "esp_pct": 18.5,
        },
    )
    assert res["level2_suitability"]["classification"] == "Significant Risk"
    prob_ids = {p["id"] for p in res["problem_soils"]}
    assert "sodic_soil" in prob_ids
    roles = {e["specialist_role"] for e in res["matched_experts"]}
    assert "Soil Reclamation Specialist" in roles


def test_saline_sodic_soil() -> None:
    res = _analyze(
        measurements={
            "ph": 8.6,
            "ec_ds_m": 5.2,
            "ec_method": "saturation_paste_ece",
            "esp_pct": 21.0,
        }
    )
    prob_ids = {p["id"] for p in res["problem_soils"]}
    assert "saline_sodic_soil" in prob_ids


def test_low_organic_carbon_and_nutrients() -> None:
    res = _analyze(
        measurements={
            "ph": 7.4,
            "organic_carbon_pct": 0.28,
            "phosphorus_kg_ha": 7.5,
            "zinc_ppm": 0.35,
            "iron_ppm": 3.1,
            "potassium_kg_ha": 320.0,
        }
    )
    by_key = {n["key"]: n for n in res["nutrients"]}
    assert by_key["phosphorus_kg_ha"]["status"] == "Deficient"
    assert by_key["zinc_ppm"]["status"] == "Deficient"
    assert by_key["iron_ppm"]["status"] == "Deficient"
    assert by_key["potassium_kg_ha"]["status"] == "High"
    # High K must skip unnecessary K2O
    assert res["nutrition_plan"]["npk_kg_ha"]["K2O"] == 0.0


def test_red_soil_moisture_poor_drainage_and_waterlogging() -> None:
    res = _analyze(
        taluk_id="gajendragad",
        measurements={
            "local_soil_class": "Masari",
            "ph": 7.2,
            "effective_depth_cm": 42.0,
            "waterlogging_hours": 36.0,
            "poor_drainage": True,
        },
    )
    assert res["level2_suitability"]["classification"] == "Significant Risk"
    prob_ids = {p["id"] for p in res["problem_soils"]}
    assert "waterlogged_soil" in prob_ids
    assert "poor_drainage" in prob_ids
    assert "compacted_soil" in prob_ids


def test_incomplete_report_and_missing_advanced_params() -> None:
    res = _analyze(measurements={})
    assert res["level2_suitability"]["classification"] == "Insufficient Data"
    assert res["tested_parameter_count"] == 0
    assert "Cation Exchange Capacity (CEC)" in res["not_tested_parameters"]
    assert res["nutrients"][0]["measured_display"] == "Not Tested"


def test_unit_validation_and_oxide_conversions() -> None:
    res = _analyze(
        measurements={
            "ph": 7.4,
            "ec_ds_m": 0.8,
            "ec_method": "unknown",
            "phosphorus_kg_ha": 22.9,
            "phosphorus_form": "P2O5",
            "potassium_kg_ha": 240.0,
            "potassium_form": "K2O",
            "reported_units": {"nitrogen": "ppm"},
        }
    )
    warnings_text = " ".join(res["unit_warnings"])
    assert "extraction method is unspecified" in warnings_text
    assert "sampling depth" in warnings_text
    assert "elemental P" in warnings_text
    assert "elemental K" in warnings_text


def test_unspecified_transitional_intervals() -> None:
    res = _analyze(
        measurements={
            "ph": 8.35,
            "ec_ds_m": 1.75,
            "ec_method": "saturation_paste_ece",
            "esp_pct": 12.5,
            "caco3_pct": 12.0,
        }
    )
    notes = " ".join(res["level2_suitability"]["uncovered_interval_notes"])
    assert "8.2-8.5" in notes
    assert "1.5-2.0" in notes
    assert "10-15%" in notes


def test_rainfed_vs_irrigated_fertilizer_and_kannada_report() -> None:
    rainfed = _analyze(irrigation_regime="rainfed", acreage=2.0, measurements={"ph": 7.4})
    irrigated = _analyze(irrigation_regime="irrigated", acreage=2.0, measurements={"ph": 7.4})
    assert rainfed["nutrition_plan"]["npk_kg_ha"]["P2O5"] == 25.0
    assert irrigated["nutrition_plan"]["npk_kg_ha"]["P2O5"] == 50.0
    assert "ಕಡಲೆ" in rainfed["farmer_report"]["what_is_problem_kn"]
    assert "Not an official Government Soil Health Card" in rainfed["disclaimer"]


def test_ocr_parse_does_not_fabricate_missing() -> None:
    parsed = parse_soil_report_text("Soil pH: 7.9\nOrganic Carbon: 0.44\nZinc: 0.5")
    assert parsed["extracted"]["ph"] == 7.9
    assert parsed["extracted"]["organic_carbon_pct"] == 0.44
    assert parsed["extracted"]["zinc_ppm"] == 0.5
    assert parsed["extracted"]["nitrogen_kg_ha"] is None
    assert parsed["extracted_count"] == 3


def test_soil_api_endpoints_and_expert_approval_gate() -> None:
    kb_resp = client.get("/api/soil/knowledge-base")
    assert kb_resp.status_code == 200
    assert len(kb_resp.json()["taluks"]) == 7

    labs_resp = client.get("/api/soil/labs")
    assert labs_resp.status_code == 200
    assert labs_resp.json()["government_shc_portal"] == "https://soilhealth.dac.gov.in/home"

    analyze_resp = client.post(
        "/api/soil/analyze",
        json={
            "farmer_name": "Basavaraj",
            "taluk_id": "gadag",
            "acreage": 3.0,
            "irrigation_regime": "rainfed",
            "variety": "JG-11",
            "measurements": {"ph": 7.9, "organic_carbon_pct": 0.41, "zinc_ppm": 0.4},
        },
    )
    assert analyze_resp.status_code == 200
    data = analyze_resp.json()
    assert data["report_id"]

    # Reject expert consultation without farmer approval
    bad_consult = client.post(
        "/api/soil/expert-consult",
        json={
            "farmer_name": "Basavaraj",
            "taluk_id": "gadag",
            "specialist_role": "Plant Nutrition Specialist",
            "institution_name": "KVK Hulkoti",
            "farmer_question": "Need Zn/Fe advice",
            "consultation_summary": data["consultation_summary"],
            "farmer_approved_share": False,
        },
    )
    assert bad_consult.status_code == 400

    ok_consult = client.post(
        "/api/soil/expert-consult",
        json={
            "farmer_name": "Basavaraj",
            "taluk_id": "gadag",
            "specialist_role": "Plant Nutrition Specialist",
            "institution_name": "KVK Hulkoti",
            "farmer_question": "Need Zn/Fe advice",
            "consultation_summary": data["consultation_summary"],
            "farmer_approved_share": True,
            "report_id": data["report_id"],
        },
    )
    assert ok_consult.status_code == 200
