"""Schemas for `/api/market/prices` and `/api/market/realization`."""

from __future__ import annotations

from typing import Optional
from pydantic import BaseModel, Field, field_validator

from app.schemas.common import (
    APMCName,
    BengalGramVariety,
    DatasetMode,
    MSPYear,
    TalukId,
    normalize_apmc_name,
    normalize_taluk_id,
)


class APMCPriceRow(BaseModel):
    id: int
    apmc_name: APMCName
    taluk_id: TalukId
    commodity: str = "Bengal Gram"
    variety: BengalGramVariety
    modal_price_qtl: float
    min_price_qtl: float
    max_price_qtl: float
    arrivals_tonnes: float
    recorded_date: str


class APMCLedgerRow(BaseModel):
    apmc_name: APMCName
    taluk_id: TalukId
    latest_date: str
    variety: BengalGramVariety
    modal_price_qtl: float
    min_price_qtl: float
    max_price_qtl: float
    arrivals_tonnes: float
    vs_msp_delta: float
    vs_msp_pct: float
    haulage_km: Optional[float] = None


class MSPBenchmark(BaseModel):
    msp_year: MSPYear
    msp_inr_qtl: float
    production_cost_inr_qtl: float
    msp_margin_over_cost_pct: float
    all_benchmarks: dict[MSPYear, float]


class MarketPricesResponse(BaseModel):
    selected_apmc: Optional[APMCName] = None
    variety_filter: Optional[BengalGramVariety] = None
    ledger_variety: BengalGramVariety
    msp_benchmark: MSPBenchmark
    series: list[APMCPriceRow]
    ledger: list[APMCLedgerRow]
    dataset_mode: DatasetMode


class RealizationRequest(BaseModel):
    taluk_id: TalukId
    apmc_name: Optional[APMCName] = None
    variety: BengalGramVariety = "JG-11"
    yield_qtl: float = Field(..., gt=0.0, le=5000.0)
    modal_price_qtl: Optional[float] = Field(default=None, gt=0.0, le=50000.0)
    msp_year: MSPYear = "2026-27"

    @field_validator("taluk_id", mode="before")
    @classmethod
    def _normalize_taluk(cls, value: str) -> str:
        return normalize_taluk_id(value)

    @field_validator("apmc_name", mode="before")
    @classmethod
    def _normalize_apmc(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        return normalize_apmc_name(value)


class RealizationResponse(BaseModel):
    taluk_id: TalukId
    apmc_name: APMCName
    variety: BengalGramVariety
    haulage_km: float
    yield_qtl: float
    modal_price_qtl: float
    gross_revenue_inr: float
    transport_cost_inr: float
    hamali_weighment_inr: float
    apmc_commission_inr: float
    total_marketing_cost_inr: float
    net_realization_inr: float
    net_price_per_qtl: float
    msp_year: MSPYear
    msp_inr_qtl: float
    production_cost_qtl: float
    msp_gross_benchmark_inr: float
    net_vs_msp_inr: float
    net_vs_cost_inr: float
    recommendation_note: str
