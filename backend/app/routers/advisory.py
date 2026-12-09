"""Advisory generation endpoint persisting farm_profiles and advisory_records to Supabase."""

from __future__ import annotations

from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from supabase import Client

from app.config import get_settings
from app.db import get_db
from app.schemas.advisory import AdvisoryGenerateRequest, AdvisoryGenerateResponse
from app.schemas.translate import SupportedLang
from app.services.agronomy_engine import evaluate_agronomy
from app.services.dataset_loader import get_dataset_context
from app.services.regenerative_score import compute_regenerative_score
from app.services.supabase_repo import fetch_taluk_by_id
from app.services.translator import localize_advisory_response
from app.services.weather_service import get_taluk_weather

router = APIRouter(prefix="/api/advisory", tags=["advisory"])


@router.post("/generate", response_model=AdvisoryGenerateResponse)
def generate_advisory(
    payload: AdvisoryGenerateRequest,
    lang: SupportedLang = Query(default="en", description="Response language: 'en' or 'kn'"),
    db: Client = Depends(get_db),
) -> AdvisoryGenerateResponse:
    taluk = fetch_taluk_by_id(db, payload.taluk_id)
    ctx = get_dataset_context()
    weather = get_taluk_weather(taluk)

    regen_score, regen_breakdown = compute_regenerative_score(
        taluk=taluk,
        soil_type=payload.soil_type,
        soil_ph=payload.soil_ph,
        variety=payload.variety,
        water_source=payload.water_source,
        previous_crop=payload.previous_crop,
        organic_amendment_applied=payload.organic_amendment_applied,
        residue_mulch_retained=payload.residue_mulch_retained,
        seed_treated_trichoderma=payload.seed_treated_trichoderma,
        soil_test_based_fertilizer=payload.soil_test_based_fertilizer,
    )

    eval_out = evaluate_agronomy(
        request=payload,
        taluk=taluk,
        regenerative_score=regen_score,
        dataset_ctx=ctx,
        weather=weather,
    )

    profile_insert = {
        "farmer_name": payload.farmer_name,
        "taluk_id": payload.taluk_id,
        "variety": payload.variety,
        "soil_type": payload.soil_type,
        "soil_ph": payload.soil_ph,
        "acreage": payload.acreage,
        "water_source": payload.water_source,
        "previous_crop": payload.previous_crop,
        "regenerative_score": regen_score,
    }
    profile_res = db.table("farm_profiles").insert(profile_insert).execute()
    profile_rows = profile_res.data or []
    if not profile_rows:
        raise HTTPException(status_code=500, detail="Failed to persist farm_profile to Supabase.")
    farm_profile_id = str(profile_rows[0]["id"])

    advisory_insert = {
        "farm_profile_id": farm_profile_id,
        "what_to_do": eval_out.advisory.what_to_do,
        "when_to_do": eval_out.advisory.when_to_do,
        "why_recommended": eval_out.advisory.why_recommended,
        "expected_benefit": eval_out.advisory.expected_benefit,
        "confidence_score": eval_out.advisory.confidence_score,
        "risk_caveats": eval_out.advisory.risk_caveats,
        "alternative_action": eval_out.advisory.alternative_action,
        "kvk_review_requested": payload.kvk_review_requested,
    }
    advisory_res = db.table("advisory_records").insert(advisory_insert).execute()
    advisory_rows = advisory_res.data or []
    if not advisory_rows:
        raise HTTPException(status_code=500, detail="Failed to persist advisory_record to Supabase.")

    advisory_row = advisory_rows[0]
    created_at = str(advisory_row.get("created_at") or datetime.now(timezone.utc).isoformat())

    response = AdvisoryGenerateResponse(
        farm_profile_id=farm_profile_id,
        advisory_id=str(advisory_row["id"]),
        taluk=taluk,
        variety=payload.variety,
        calcareous_alkalinity_flag=eval_out.calcareous_alkalinity_flag,
        calcareous_risk_note=eval_out.calcareous_risk_note,
        moisture_regime=eval_out.moisture_regime,
        moisture_budget_mm=eval_out.moisture_budget_mm,
        regenerative_score=regen_score,
        regenerative_breakdown=regen_breakdown,
        advisory=eval_out.advisory,
        rabi_calendar=eval_out.rabi_calendar,
        three_year_plan=eval_out.three_year_plan,
        kvk_review_requested=payload.kvk_review_requested,
        dataset_mode=ctx.mode,
        weather_context=weather,
        created_at=created_at,
    )
    return localize_advisory_response(response, lang=lang, settings=get_settings())


class KVKReviewToggleRequest(BaseModel):
    kvk_review_requested: bool


class KVKReviewToggleResponse(BaseModel):
    advisory_id: str
    kvk_review_requested: bool


@router.patch("/{advisory_id}/kvk-review", response_model=KVKReviewToggleResponse)
def update_kvk_review_flag(
    advisory_id: str,
    payload: KVKReviewToggleRequest,
    db: Client = Depends(get_db),
) -> KVKReviewToggleResponse:
    res = (
        db.table("advisory_records")
        .update({"kvk_review_requested": payload.kvk_review_requested})
        .eq("id", advisory_id)
        .execute()
    )
    rows = res.data or []
    if not rows:
        raise HTTPException(status_code=404, detail=f"Advisory '{advisory_id}' not found.")
    return KVKReviewToggleResponse(
        advisory_id=str(rows[0]["id"]),
        kvk_review_requested=bool(rows[0]["kvk_review_requested"]),
    )
