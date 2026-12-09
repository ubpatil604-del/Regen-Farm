"""Schemas for `/api/health` and `/api/overview`."""

from __future__ import annotations

from typing import Literal, Optional
from pydantic import BaseModel, Field

from app.schemas.common import DatasetMode, MSPYear, TalukId, TalukInfo
from app.schemas.weather import TalukWeatherSummary


class HealthResponse(BaseModel):
    status: Literal["ok", "degraded"]
    service: str = "rfin-gadag-bengalgram"
    version: str = "0.2.0"
    dataset_mode: DatasetMode
    vision_model_loaded: bool
    vision_model_name: Optional[str] = None
    supabase_connected: bool
    supabase_detail: str
    timestamp: str


class KPIItem(BaseModel):
    key: str
    label: str
    value: str
    unit: str
    detail: str
    status: Literal["nominal", "caution", "alert"]


class RegenerativeIndicatorRow(BaseModel):
    indicator: str
    score: float = Field(..., ge=0.0, le=20.0)
    max_score: float = 20.0
    weight_pct: float = 20.0
    rating: Literal["Optimal", "Moderate", "Needs Attention"]
    basis: str


class CalcareousRiskStatus(BaseModel):
    taluk_id: TalukId
    taluk_name: str
    default_ph: float
    threshold_ph: float = 7.8
    is_calcareous_risk: bool
    severity: Literal["high", "moderate", "low"]
    summary: str


class OverviewResponse(BaseModel):
    selected_taluk: TalukInfo
    dataset_mode: DatasetMode
    kpis: list[KPIItem]
    taluks: list[TalukInfo]
    calcareous_risk: CalcareousRiskStatus
    regenerative_score: float = Field(..., ge=0.0, le=100.0)
    regenerative_index: list[RegenerativeIndicatorRow]
    msp_benchmarks: dict[MSPYear, float]
    nearest_apmc_modal_qtl: Optional[float] = None
    nearest_apmc_vs_msp_2027_28: Optional[float] = None
    nearest_apmc_date: Optional[str] = None
    weather: Optional[TalukWeatherSummary] = None
