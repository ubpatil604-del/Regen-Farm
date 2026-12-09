"""Schemas for `/api/advisory/generate`."""

from __future__ import annotations

from typing import Optional
from pydantic import BaseModel, Field, field_validator

from app.schemas.common import (
    BengalGramVariety,
    DatasetMode,
    TalukId,
    TalukInfo,
    WaterSource,
    normalize_taluk_id,
)
from app.schemas.overview import RegenerativeIndicatorRow
from app.schemas.weather import TalukWeatherSummary


class AdvisoryGenerateRequest(BaseModel):
    farmer_name: str = Field(..., min_length=1, max_length=120)
    taluk_id: TalukId
    variety: BengalGramVariety
    soil_type: str = Field(..., min_length=2, max_length=120)
    soil_ph: float = Field(..., ge=4.5, le=9.5)
    acreage: float = Field(..., gt=0.0, le=500.0)
    water_source: WaterSource
    previous_crop: str = Field(..., min_length=2, max_length=80)
    kvk_review_requested: bool = False
    organic_amendment_applied: bool = False
    residue_mulch_retained: bool = False
    seed_treated_trichoderma: bool = False
    soil_test_based_fertilizer: bool = False
    sowing_month: Optional[str] = Field(default=None, max_length=32)

    @field_validator("taluk_id", mode="before")
    @classmethod
    def _normalize_taluk(cls, value: str) -> str:
        return normalize_taluk_id(value)

    @field_validator("farmer_name", "soil_type", "previous_crop")
    @classmethod
    def _strip_non_empty(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Field cannot be empty or whitespace only.")
        return cleaned


class ExplainableAdvisory(BaseModel):
    what_to_do: str
    when_to_do: str
    why_recommended: str
    expected_benefit: str
    confidence_score: float = Field(..., ge=0.0, le=1.0)
    risk_caveats: str
    alternative_action: str


class RabiStageItem(BaseModel):
    stage_code: str
    window: str
    title: str
    key_actions: list[str]
    moisture_budget_mm: float = Field(..., ge=0.0)
    watch_for: str


class TransitionYearPlan(BaseModel):
    year: int = Field(..., ge=1, le=3)
    season_focus: str
    cropping_sequence: str
    tillage_and_residue: str
    bio_inputs: str
    expected_soil_outcome: str


class AdvisoryGenerateResponse(BaseModel):
    farm_profile_id: str
    advisory_id: str
    taluk: TalukInfo
    variety: BengalGramVariety
    calcareous_alkalinity_flag: bool
    calcareous_risk_note: str
    moisture_regime: WaterSource
    moisture_budget_mm: float
    regenerative_score: float = Field(..., ge=0.0, le=100.0)
    regenerative_breakdown: list[RegenerativeIndicatorRow]
    advisory: ExplainableAdvisory
    rabi_calendar: list[RabiStageItem]
    three_year_plan: list[TransitionYearPlan]
    kvk_review_requested: bool
    dataset_mode: DatasetMode
    weather_context: Optional[TalukWeatherSummary] = None
    created_at: str
