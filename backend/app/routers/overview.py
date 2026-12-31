"""Overview workbench endpoint: 4 KPIs, 7 taluks map data, calcareous risk, Regenerative Index."""

from __future__ import annotations

import statistics
from fastapi import APIRouter, Depends, HTTPException, Query
from supabase import Client

from app.config import get_settings
from app.db import get_db
from app.schemas.common import MSP_BENCHMARKS_INR_QTL
from app.schemas.overview import CalcareousRiskStatus, KPIItem, OverviewResponse
from app.schemas.translate import SupportedLang
from app.services.dataset_loader import get_dataset_context
from app.services.regenerative_score import (
    compute_live_regenerative_assessment,
    compute_taluk_baseline_score,
)
from app.services.supabase_repo import (
    fetch_all_taluks,
    fetch_latest_apmc_price,
    parse_taluk_or_422,
)
from app.services.translator import localize_overview
from app.services.weather_service import get_taluk_weather

router = APIRouter(prefix="/api", tags=["overview"])


@router.get("/overview", response_model=OverviewResponse)
def get_overview(
    taluk: str = Query(default="gadag", description="Gadag District taluk ID or name"),
    lang: SupportedLang = Query(default="en", description="Display language: 'en' or 'kn'"),
    db: Client = Depends(get_db),
) -> OverviewResponse:
    taluk_id = parse_taluk_or_422(taluk)

    taluks = fetch_all_taluks(db)
    selected = next((t for t in taluks if t.id == taluk_id), None)
    if selected is None:
        raise HTTPException(
            status_code=404,
            detail=f"Taluk '{taluk_id}' missing from Supabase public.taluks.",
        )

    ctx = get_dataset_context()
    regen_score, regen_rows = compute_taluk_baseline_score(selected)

    # Calcareous alkalinity risk status
    is_risk = selected.default_ph > 7.8
    if selected.default_ph > 8.0:
        severity = "high"
        risk_summary = (
            f"Calcareous Vertisol alkalinity risk active (pH {selected.default_ph:.1f} > 7.8): "
            "high Fe/Zn chlorosis risk; pre-schedule ZnSO4 + FeSO4 foliar sprays."
        )
    elif selected.default_ph > 7.8:
        severity = "high"
        risk_summary = (
            f"Calcareous alkalinity threshold exceeded (pH {selected.default_ph:.1f} > 7.8): "
            "monitor 25-30 DAS foliage for interveinal yellowing."
        )
    elif selected.default_ph >= 7.7:
        severity = "moderate"
        risk_summary = (
            f"Near-threshold calcareous soil (pH {selected.default_ph:.1f}); "
            "maintain SSP + Trichoderma seed priming and avoid over-irrigation."
        )
    else:
        severity = "low"
        risk_summary = (
            f"Default pH {selected.default_ph:.1f} sits below the 7.8 calcareous lockout threshold."
        )

    calcareous_risk = CalcareousRiskStatus(
        taluk_id=selected.id,
        taluk_name=selected.name_en,
        default_ph=selected.default_ph,
        is_calcareous_risk=is_risk,
        severity=severity,
        summary=risk_summary,
    )

    # Nearest APMC JG-11 modal price vs RMS 2027-28 MSP (₹5,958/qtl)
    latest_price = fetch_latest_apmc_price(db, selected.nearest_apmc, variety="JG-11")
    msp_27_28 = MSP_BENCHMARKS_INR_QTL["2027-28"]
    modal_qtl: float | None = None
    delta_msp: float | None = None
    price_date: str | None = None
    if latest_price is not None:
        modal_qtl = float(latest_price["modal_price_qtl"])
        delta_msp = round(modal_qtl - msp_27_28, 2)
        price_date = str(latest_price["recorded_date"])
        price_val = f"₹{modal_qtl:,.0f}"
        price_detail = (
            f"{selected.nearest_apmc} APMC ({price_date}) · "
            f"{'+' if delta_msp >= 0 else ''}{delta_msp:,.0f} vs ₹5,958 MSP"
        )
        price_status = "nominal" if delta_msp >= 0 else "caution"
    else:
        price_val = "N/A"
        price_detail = f"No APMC rows yet for {selected.nearest_apmc}"
        price_status = "caution"

    regen_status = (
        "nominal" if regen_score >= 65.0 else ("caution" if regen_score >= 50.0 else "alert")
    )

    kpis = [
        KPIItem(
            key="moisture_index",
            label="Residual Moisture Index",
            value=f"{selected.avg_moisture_index:.2f}",
            unit="0-1 idx",
            detail=f"{selected.avg_rabi_rainfall_mm:.0f} mm avg Rabi rain · {selected.haulage_km:.1f} km to {selected.nearest_apmc}",
            status="caution" if selected.avg_moisture_index < 0.42 else "nominal",
        ),
        KPIItem(
            key="soil_ph",
            label="Dominant Soil & Default pH",
            value=f"{selected.default_ph:.1f}",
            unit="pH",
            detail=f"{selected.dominant_soil}",
            status="alert" if is_risk else ("caution" if selected.default_ph >= 7.7 else "nominal"),
        ),
        KPIItem(
            key="regenerative_index",
            label="Regenerative Index",
            value=f"{regen_score:.1f}",
            unit="/100",
            detail=f"5-indicator Gadag baseline ({selected.name_en})",
            status=regen_status,
        ),
        KPIItem(
            key="apmc_modal",
            label=f"Nearest APMC Modal Price",
            value=price_val,
            unit="₹/qtl",
            detail=price_detail,
            status=price_status,
        ),
    ]

    weather = get_taluk_weather(selected)

    response = OverviewResponse(
        selected_taluk=selected,
        dataset_mode=ctx.mode,
        kpis=kpis,
        taluks=taluks,
        calcareous_risk=calcareous_risk,
        regenerative_score=regen_score,
        regenerative_index=regen_rows,
        msp_benchmarks=MSP_BENCHMARKS_INR_QTL,
        nearest_apmc_modal_qtl=modal_qtl,
        nearest_apmc_vs_msp_2027_28=delta_msp,
        nearest_apmc_date=price_date,
        weather=weather,
    )
    return localize_overview(response, lang=lang, settings=get_settings())


@router.get("/overview/regenerative-assessment")
def get_live_regenerative_assessment(
    taluk: str = Query(default="gadag", description="Gadag District taluk ID or name"),
    lang: SupportedLang = Query(default="en", description="Display language: 'en' or 'kn'"),
    db: Client = Depends(get_db),
) -> dict:
    """Compute a valid, evidence-driven 0-100 Regenerative Score from real scan, weather, mandi & logs."""
    taluk_id = parse_taluk_or_422(taluk)
    taluks = fetch_all_taluks(db)
    selected = next((t for t in taluks if t.id == taluk_id), None)
    if selected is None:
        raise HTTPException(
            status_code=404,
            detail=f"Taluk '{taluk_id}' missing from Supabase public.taluks.",
        )
    return compute_live_regenerative_assessment(db=db, taluk=selected, lang=lang)
