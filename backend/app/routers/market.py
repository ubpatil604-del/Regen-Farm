"""Market telemetry & Net Harvest Realization endpoints across Gadag's 5 APMCs."""

from __future__ import annotations

from typing import Optional
import time
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import TypeAdapter, ValidationError
from supabase import Client

from app.config import get_settings
from app.db import get_db
from app.schemas.translate import SupportedLang
from app.services.translator import translate_texts
from app.schemas.common import (
    MSP_BENCHMARKS_INR_QTL,
    PRODUCTION_COST_INR_QTL,
    TALUK_TO_APMC_DISTANCE_KM,
    APMCName,
    BengalGramVariety,
    MSPYear,
    TalukId,
    normalize_apmc_name,
    normalize_taluk_id,
)
from app.schemas.market import (
    APMCLedgerRow,
    APMCPriceRow,
    MarketPricesResponse,
    MSPBenchmark,
    RealizationRequest,
    RealizationResponse,
)
from app.services.dataset_loader import get_dataset_context
from app.services.supabase_repo import fetch_latest_apmc_price, fetch_taluk_by_id

router = APIRouter(prefix="/api/market", tags=["market"])

_APMC_ADAPTER = TypeAdapter(APMCName)
_TALUK_ADAPTER = TypeAdapter(TalukId)
_ALL_APMCS: tuple[APMCName, ...] = ("Gadag", "Rona", "Laxmeshwar", "Mundaragi", "Nargund")

# Transparent Gadag APMC mandi cost parameters
_BASE_LOADING_UNLOADING_INR_QTL = 45.0
_TRANSPORT_INR_PER_QTL_KM = 3.5
_HAMALI_WEIGHMENT_INR_QTL = 28.0
_APMC_COMMISSION_RATE = 0.015

# Short in-memory cache keyed by client instance so tab/variety switches stay fast without leaking across test DBs
_PRICES_CACHE_TTL_SEC = 300.0
_prices_cache: dict[int, tuple[float, list[APMCPriceRow]]] = {}


def _load_apmc_prices_cached(db: Client) -> list[APMCPriceRow]:
    key = id(db)
    now = time.monotonic()
    cached = _prices_cache.get(key)
    if cached is not None and (now - cached[0]) < _PRICES_CACHE_TTL_SEC:
        return cached[1]
    try:
        query = db.table("apmc_prices").select("*").order("recorded_date", desc=False)
        res = query.execute()
        rows = [APMCPriceRow.model_validate(r) for r in (res.data or [])]
        _prices_cache[key] = (now, rows)
        return rows
    except Exception:
        # Serve stale real Supabase snapshot if network blips instead of failing hard
        if cached is not None:
            return cached[1]
        raise


@router.get("/prices", response_model=MarketPricesResponse)
def get_market_prices(
    apmc: Optional[str] = Query(default=None, description="Gadag APMC yard name or omit for all 5"),
    msp_year: MSPYear = Query(default="2026-27", description="MSP season: 2026-27 or 2027-28"),
    variety: Optional[BengalGramVariety] = Query(default=None, description="Optional cultivar filter"),
    taluk: str = Query(default="gadag", description="Origin taluk for haulage distance calculation"),
    db: Client = Depends(get_db),
) -> MarketPricesResponse:
    try:
        origin_taluk: TalukId = _TALUK_ADAPTER.validate_python(normalize_taluk_id(taluk))
    except ValidationError:
        raise HTTPException(
            status_code=422,
            detail=f"Taluk '{taluk}' is outside Gadag District.",
        )

    selected_apmc: Optional[APMCName] = None
    if apmc and apmc.strip().lower() != "all":
        try:
            selected_apmc = _APMC_ADAPTER.validate_python(normalize_apmc_name(apmc))
        except ValidationError:
            raise HTTPException(
                status_code=422,
                detail=(
                    f"APMC '{apmc}' is outside Gadag District. "
                    "Allowed APMCs: Gadag, Rona, Laxmeshwar, Mundaragi, Nargund."
                ),
            )

    ctx = get_dataset_context()
    msp_val = MSP_BENCHMARKS_INR_QTL[msp_year]
    margin_over_cost = round(
        ((msp_val - PRODUCTION_COST_INR_QTL) / PRODUCTION_COST_INR_QTL) * 100.0,
        2,
    )
    benchmark = MSPBenchmark(
        msp_year=msp_year,
        msp_inr_qtl=msp_val,
        production_cost_inr_qtl=PRODUCTION_COST_INR_QTL,
        msp_margin_over_cost_pct=margin_over_cost,
        all_benchmarks=MSP_BENCHMARKS_INR_QTL,
    )

    # Query all apmc_prices (cached briefly) so both filtered series & 5-APMC ledger work fast
    all_rows = _load_apmc_prices_cached(db)

    series = [
        r
        for r in all_rows
        if (selected_apmc is None or r.apmc_name == selected_apmc)
        and (variety is None or r.variety == variety)
    ]

    ledger_variety: BengalGramVariety = variety or "JG-11"
    latest_by_apmc: dict[APMCName, APMCPriceRow] = {}
    for row in all_rows:
        if row.variety != ledger_variety:
            continue
        existing = latest_by_apmc.get(row.apmc_name)
        if existing is None or row.recorded_date > existing.recorded_date:
            latest_by_apmc[row.apmc_name] = row

    ledger: list[APMCLedgerRow] = []
    for yard in _ALL_APMCS:
        row = latest_by_apmc.get(yard)
        if row is None:
            continue
        delta = round(row.modal_price_qtl - msp_val, 2)
        pct = round((delta / msp_val) * 100.0, 2)
        haulage_km = TALUK_TO_APMC_DISTANCE_KM[origin_taluk].get(row.apmc_name)
        ledger.append(
            APMCLedgerRow(
                apmc_name=row.apmc_name,
                taluk_id=row.taluk_id,
                latest_date=row.recorded_date,
                variety=row.variety,
                modal_price_qtl=row.modal_price_qtl,
                min_price_qtl=row.min_price_qtl,
                max_price_qtl=row.max_price_qtl,
                arrivals_tonnes=row.arrivals_tonnes,
                vs_msp_delta=delta,
                vs_msp_pct=pct,
                haulage_km=haulage_km,
            )
        )

    ledger.sort(key=lambda item: item.modal_price_qtl, reverse=True)

    return MarketPricesResponse(
        selected_apmc=selected_apmc,
        variety_filter=variety,
        ledger_variety=ledger_variety,
        msp_benchmark=benchmark,
        series=series,
        ledger=ledger,
        dataset_mode=ctx.mode,
    )


@router.post("/realization", response_model=RealizationResponse)
def compute_net_realization(
    payload: RealizationRequest,
    lang: SupportedLang = Query(default="en", description="Response language: 'en' or 'kn'"),
    db: Client = Depends(get_db),
) -> RealizationResponse:
    taluk = fetch_taluk_by_id(db, payload.taluk_id)
    target_apmc: APMCName = payload.apmc_name or taluk.nearest_apmc

    if target_apmc == taluk.nearest_apmc:
        haulage_km = float(taluk.haulage_km)
    else:
        haulage_km = float(TALUK_TO_APMC_DISTANCE_KM[taluk.id][target_apmc])

    if payload.modal_price_qtl is not None:
        modal_price = float(payload.modal_price_qtl)
    else:
        latest = fetch_latest_apmc_price(db, target_apmc, variety=payload.variety)
        if latest is None:
            raise HTTPException(
                status_code=404,
                detail=f"No APMC price record found for {target_apmc} ({payload.variety}); supply modal_price_qtl explicitly.",
            )
        modal_price = float(latest["modal_price_qtl"])

    gross_revenue = round(payload.yield_qtl * modal_price, 2)
    transport_cost = round(
        payload.yield_qtl * (_BASE_LOADING_UNLOADING_INR_QTL + _TRANSPORT_INR_PER_QTL_KM * haulage_km),
        2,
    )
    hamali_weighment = round(payload.yield_qtl * _HAMALI_WEIGHMENT_INR_QTL, 2)
    apmc_commission = round(gross_revenue * _APMC_COMMISSION_RATE, 2)
    total_cost = round(transport_cost + hamali_weighment + apmc_commission, 2)
    net_realization = round(gross_revenue - total_cost, 2)
    net_price_per_qtl = round(net_realization / payload.yield_qtl, 2)

    msp_qtl = MSP_BENCHMARKS_INR_QTL[payload.msp_year]
    msp_gross_benchmark = round(payload.yield_qtl * msp_qtl, 2)
    net_vs_msp = round(net_realization - msp_gross_benchmark, 2)
    net_vs_cost = round(net_realization - (payload.yield_qtl * PRODUCTION_COST_INR_QTL), 2)

    if net_vs_msp >= 0:
        note = (
            f"Net farm-gate realization at {target_apmc} APMC (₹{net_price_per_qtl:,.2f}/qtl after "
            f"{haulage_km:.1f} km haulage, hamali, and 1.5% commission) beats RMS {payload.msp_year} MSP "
            f"(₹{msp_qtl:,.0f}/qtl) by ₹{net_vs_msp:,.2f} total."
        )
    else:
        note = (
            f"Net farm-gate realization at {target_apmc} APMC (₹{net_price_per_qtl:,.2f}/qtl) falls "
            f"₹{abs(net_vs_msp):,.2f} below RMS {payload.msp_year} MSP gross benchmark (₹{msp_qtl:,.0f}/qtl) "
            "after mandi and haulage deductions; evaluate NAFED/MSP procurement or Gadag main-yard cleaning/grading."
        )

    if lang == "kn":
        translated_notes, _ = translate_texts([note], target_lang="kn", settings=get_settings())
        note = translated_notes[0]

    return RealizationResponse(
        taluk_id=taluk.id,
        apmc_name=target_apmc,
        variety=payload.variety,
        haulage_km=haulage_km,
        yield_qtl=payload.yield_qtl,
        modal_price_qtl=modal_price,
        gross_revenue_inr=gross_revenue,
        transport_cost_inr=transport_cost,
        hamali_weighment_inr=hamali_weighment,
        apmc_commission_inr=apmc_commission,
        total_marketing_cost_inr=total_cost,
        net_realization_inr=net_realization,
        net_price_per_qtl=net_price_per_qtl,
        msp_year=payload.msp_year,
        msp_inr_qtl=msp_qtl,
        production_cost_qtl=PRODUCTION_COST_INR_QTL,
        msp_gross_benchmark_inr=msp_gross_benchmark,
        net_vs_msp_inr=net_vs_msp,
        net_vs_cost_inr=net_vs_cost,
        recommendation_note=note,
    )
