"""SoilTest & 3-Level Gadag Bengal Gram Soil Intelligence API router."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, HTTPException

from app.schemas.soil import (
    ExpertConsultRequest,
    OcrParseRequest,
    SoilAnalyzeRequest,
    SoilAnalyzeResponse,
)
from app.services.soil_intelligence import (
    analyze_soil_profile,
    load_soil_knowledge_base,
    parse_soil_report_text,
)

router = APIRouter(prefix="/api/soil", tags=["Soil Intelligence"])

# Lightweight in-session store when running without live Supabase credentials
_IN_MEMORY_REPORTS: list[dict[str, Any]] = []
_IN_MEMORY_CONSULTS: list[dict[str, Any]] = []

_GADAG_VERIFIED_LABS = [
    {
        "id": "lab_ksda_gadag",
        "name": "District Soil Testing Laboratory, Dept. of Agriculture, Gadag",
        "taluk": "Gadag",
        "services": ["12-Parameter Soil Health Card", "pH, EC, OC, N, P, K, S, Zn, Fe, B, Mn, Cu"],
        "portal": "https://soilhealth.dac.gov.in/home",
        "type": "Government Soil Testing Lab",
    },
    {
        "id": "lab_kvk_hulkoti",
        "name": "Krishi Vigyan Kendra (KVK) Hulkoti — Soil & Water Testing Unit",
        "taluk": "Gadag",
        "services": ["Soil & Irrigation Water Testing", "Calcareous pH & Micronutrient Advisory"],
        "portal": "https://gadag.kvk4.in/",
        "type": "ICAR KVK Laboratory",
    },
    {
        "id": "lab_ars_konnur",
        "name": "Agricultural Research Station (ARS), Konnur (UAS Dharwad)",
        "taluk": "Nargund",
        "services": ["Saline/Sodic Soil Reclamation", "Malaprabha Command Soil Analysis"],
        "portal": "https://uasd.edu/",
        "type": "State Agricultural University",
    },
    {
        "id": "lab_rsk_network",
        "name": "Raitha Samparka Kendra (RSK) Sample Collection Centres",
        "taluk": "All 7 Taluks (Gadag, Rona, Nargund, Shirahatti, Mundaragi, Gajendragad, Lakshmeshwar)",
        "services": ["SHC Sample Intake", "Bio-fertilizer (Rhizobium/PSB/Trichoderma) Distribution"],
        "portal": "https://raitamitra.karnataka.gov.in/",
        "type": "Karnataka Dept. of Agriculture",
    },
]


@router.get("/knowledge-base")
def get_soil_knowledge_base() -> dict[str, Any]:
    """Return versioned agricultural knowledge base metadata and scientific sources."""
    kb = load_soil_knowledge_base()
    return {
        "version": kb["general"]["version"],
        "last_reviewed": kb["general"]["last_reviewed"],
        "sources": kb["sources"]["sources"],
        "gadag_disclaimer": kb["gadag"]["disclaimer"],
        "taluks": kb["gadag"]["taluks"],
        "varieties": kb["organic"]["varieties"],
    }


@router.post("/analyze", response_model=SoilAnalyzeResponse)
def analyze_soil(req: SoilAnalyzeRequest) -> SoilAnalyzeResponse:
    """Analyze 17-parameter soil report using the 3-level Gadag Bengal Gram engine."""
    result = analyze_soil_profile(req)
    report_id = str(uuid.uuid4())
    result.report_id = report_id

    record = {
        "id": report_id,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "farmer_name": req.farmer_name,
        "taluk_id": req.taluk_id,
        "acreage": req.acreage,
        "irrigation_regime": req.irrigation_regime,
        "variety": req.variety,
        "suitability": result.level2_suitability["classification"],
        "ph": req.measurements.ph,
        "ec_ds_m": req.measurements.ec_ds_m,
        "organic_carbon_pct": req.measurements.organic_carbon_pct,
        "tested_parameter_count": result.tested_parameter_count,
        "estimated_total_cost_inr": result.nutrition_plan["estimated_total_cost_inr"],
    }
    _IN_MEMORY_REPORTS.insert(0, record)
    del _IN_MEMORY_REPORTS[25:]
    return result


@router.post("/ocr-parse")
def ocr_parse_soil_report(req: OcrParseRequest) -> dict[str, Any]:
    """Parse pasted OCR text or Government SHC QR payload into editable verification fields."""
    combined = "\n".join(filter(None, [req.raw_text, req.qr_payload])).strip()
    if not combined:
        raise HTTPException(status_code=400, detail="Provide OCR text or QR payload to parse.")
    return parse_soil_report_text(combined)


@router.get("/reports")
def list_soil_reports() -> dict[str, Any]:
    """Return previously analyzed soil reports for Soil Progress comparison."""
    return {"reports": _IN_MEMORY_REPORTS}


@router.get("/labs")
def list_verified_labs() -> dict[str, Any]:
    """Return verified Government, KVK, and UAS Dharwad soil laboratories in/near Gadag."""
    return {
        "government_shc_portal": "https://soilhealth.dac.gov.in/home",
        "labs": _GADAG_VERIFIED_LABS,
    }


@router.post("/expert-consult")
def submit_expert_consultation(req: ExpertConsultRequest) -> dict[str, Any]:
    """Submit a farmer-approved soil consultation summary to a verified agricultural institution."""
    if not req.farmer_approved_share:
        raise HTTPException(
            status_code=400,
            detail="Farmer approval is required before sharing soil measurements with an expert.",
        )

    consult_id = str(uuid.uuid4())
    entry = {
        "id": consult_id,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "status": "Queued for Institutional Review",
        "farmer_name": req.farmer_name,
        "taluk_id": req.taluk_id,
        "specialist_role": req.specialist_role,
        "institution_name": req.institution_name,
        "farmer_question": req.farmer_question,
        "consultation_summary": req.consultation_summary,
        "report_id": req.report_id,
    }
    _IN_MEMORY_CONSULTS.insert(0, entry)
    del _IN_MEMORY_CONSULTS[25:]
    return entry


@router.get("/expert-consult")
def list_expert_consultations() -> dict[str, Any]:
    """List submitted consultation requests."""
    return {"consultations": _IN_MEMORY_CONSULTS}
