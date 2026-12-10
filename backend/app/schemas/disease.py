"""Schemas for `/api/disease/analyze` and `/api/disease/scans`."""

from __future__ import annotations

from typing import Any, Literal, Optional
from pydantic import BaseModel, Field

from app.schemas.common import LeafDiagnosisLabel, TalukId

CaptureSource = Literal["camera", "upload", "sample"]
XAIMethod = Literal["gradcam_mobilenetv2", "opencv_lesion_saliency"]


class AttentionRegion(BaseModel):
    region: str
    label: str
    intensity: float = Field(..., ge=0.0, le=1.0)
    symptom: str
    bbox_pct: Optional[list[int]] = None


class XAIEvidenceMetric(BaseModel):
    label: str
    value: str


class XAIExplanation(BaseModel):
    method: XAIMethod
    method_label: str
    heatmap_url: Optional[str] = None
    heatmap_base64: Optional[str] = None
    explanation: str
    uncertainty_note: str
    evidence_metrics: list[XAIEvidenceMetric] = Field(default_factory=list)
    attention_regions: list[AttentionRegion] = Field(default_factory=list)


class OrganicProtocolSection(BaseModel):
    title: str
    summary: str
    steps: list[str] = Field(default_factory=list)


class OrganicTreatmentProtocol(BaseModel):
    is_organic_only: bool = True
    target_condition: str
    summary_banner: str
    containment: OrganicProtocolSection
    bio_inputs: OrganicProtocolSection
    soil_water_rule: OrganicProtocolSection
    next_season_prevention: OrganicProtocolSection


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
    capture_source: CaptureSource = "upload"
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
    xai: Optional[XAIExplanation] = None
    organic_protocol: Optional[OrganicTreatmentProtocol] = None
    kvk_referral_recommended: bool
    created_at: str


class LeafScanHistoryRow(BaseModel):
    id: str
    taluk_id: TalukId
    capture_source: Optional[CaptureSource] = "upload"
    image_url: str
    heatmap_url: Optional[str] = None
    xai_method: Optional[str] = None
    xai_explanation_en: Optional[str] = None
    xai_explanation_kn: Optional[str] = None
    attention_regions: Optional[list[dict[str, Any]]] = Field(default_factory=list)
    organic_protocol: Optional[dict[str, Any]] = None
    predicted_class: LeafDiagnosisLabel
    confidence: float = Field(..., ge=0.0, le=1.0)
    green_pct: float = Field(..., ge=0.0, le=100.0)
    chlorosis_pct: float = Field(..., ge=0.0, le=100.0)
    necrosis_pct: float = Field(..., ge=0.0, le=100.0)
    recommended_actions: list[str] = Field(default_factory=list)
    created_at: str
