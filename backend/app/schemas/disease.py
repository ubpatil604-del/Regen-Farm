"""Schemas for `/api/disease/analyze` and `/api/disease/scans`."""

from __future__ import annotations

from typing import Literal, Optional
from pydantic import BaseModel, Field

from app.schemas.common import LeafDiagnosisLabel, TalukId


class DiseaseClinicalInfo(BaseModel):
    overview: str
    causal_agent: str
    symptoms: list[str] = Field(default_factory=list)
    favorable_conditions: str
    precautions: list[str] = Field(default_factory=list)
    preventive_measures: list[str] = Field(default_factory=list)
    related_risks: list[str] = Field(default_factory=list)
    recovery_outlook: str


class LeafScanResponse(BaseModel):
    scan_id: Optional[str] = None
    persisted: bool = True
    taluk_id: TalukId
    image_url: Optional[str] = None
    is_bengal_gram: bool = True
    bengal_gram_confidence: float = Field(default=0.85, ge=0.0, le=1.0)
    detected_subject: str = "Bengal Gram (Cicer arietinum) foliage"
    verification_reason: str = ""
    stage1_model: Optional[str] = None
    stage2_model: Optional[str] = None
    plant_part: Optional[str] = None
    plant_part_confidence: Optional[float] = Field(default=None, ge=0.0, le=1.0)
    plant_part_probabilities: dict[str, float] = Field(default_factory=dict)
    predicted_class: LeafDiagnosisLabel
    confidence: float = Field(..., ge=0.0, le=1.0)
    confidence_bounds: str
    green_pct: float = Field(..., ge=0.0, le=100.0)
    chlorosis_pct: float = Field(..., ge=0.0, le=100.0)
    necrosis_pct: float = Field(..., ge=0.0, le=100.0)
    inference_mode: Literal[
        "GEMINI_VISION_HYBRID",
        "TRAINED_MODEL",
        "OPENCV_HSV_SEGMENTATION",
    ]
    limitations: str
    recommended_actions: list[str]
    disease_info: DiseaseClinicalInfo
    kvk_referral_recommended: bool
    created_at: str


class LeafScanHistoryRow(BaseModel):
    id: str
    taluk_id: TalukId
    image_url: str
    predicted_class: LeafDiagnosisLabel
    confidence: float = Field(..., ge=0.0, le=1.0)
    green_pct: float = Field(..., ge=0.0, le=100.0)
    chlorosis_pct: float = Field(..., ge=0.0, le=100.0)
    necrosis_pct: float = Field(..., ge=0.0, le=100.0)
    recommended_actions: list[str] = Field(default_factory=list)
    created_at: str
