"""Pydantic schemas for the KadaleKendra Farmer Help Desk (ರೈತ ಸಹಾಯ ಕೇಂದ್ರ)."""

from __future__ import annotations

from typing import Any, Literal, Optional
from pydantic import BaseModel, Field

TalukId = Literal[
    "gadag",
    "rona",
    "nargund",
    "shirahatti",
    "mundaragi",
    "gajendragad",
    "lakshmeshwar",
]

HelpCategoryId = Literal[
    "soil",
    "seeds",
    "pest_disease",
    "organic",
    "regenerative",
    "other_advisories",
]

QueryStatus = Literal[
    "Draft",
    "External Email Prepared",
    "Submitted",
    "Assigned",
    "Under Review",
    "Expert Responded",
    "Follow-up Required",
    "Resolved",
    "Closed",
]

AlertLevel = Literal["RED", "ORANGE", "GREEN"]


class QueryCreateRequest(BaseModel):
    category_id: HelpCategoryId
    subtopic: str = Field(..., min_length=2, max_length=120)
    farmer_name: str = Field(..., min_length=1, max_length=120)
    village: Optional[str] = Field(default=None, max_length=120)
    taluk_id: TalukId = "gadag"
    crop_variety: str = Field(default="JG-11", max_length=80)
    crop_age_days: Optional[int] = Field(default=None, ge=0, le=200)
    land_area_acres: Optional[float] = Field(default=None, gt=0, le=500)
    irrigation_type: Literal["rainfed", "irrigated", "residual_moisture"] = "rainfed"
    lang: Literal["en", "kn"] = "en"
    subject: str = Field(..., min_length=3, max_length=200)
    description: str = Field(..., min_length=5, max_length=2000)
    attached_summary: Optional[str] = Field(default=None, max_length=3000)
    attachment_names: list[str] = Field(default_factory=list)
    submission_mode: Literal["internal", "external_email_draft", "draft"] = "internal"
    farmer_approved_share: bool = False


class QueryFollowUpRequest(BaseModel):
    author_name: str = Field(..., min_length=1, max_length=120)
    author_role: Literal["farmer", "expert", "admin"] = "farmer"
    message: str = Field(..., min_length=2, max_length=2000)
    next_status: Optional[QueryStatus] = None


class PestReportCreateRequest(BaseModel):
    taluk_id: TalukId = "gadag"
    village_general: Optional[str] = Field(default=None, max_length=100)
    crop_stage: str = Field(..., min_length=2, max_length=100)
    symptoms: str = Field(..., min_length=5, max_length=1500)
    first_observed_date: str = Field(..., min_length=4, max_length=30)
    affected_area_acres: Optional[float] = Field(default=None, gt=0, le=500)
    preliminary_ai_screening: Optional[str] = Field(default=None, max_length=500)
    description: str = Field(..., min_length=5, max_length=1500)
    photo_attached: bool = False
    reporter_approved_privacy: bool = False


class AlertPublishRequest(BaseModel):
    pest_or_disease: str = Field(..., min_length=2, max_length=150)
    affected_crop: str = Field(default="Bengal Gram (Cicer arietinum)")
    affected_taluks: list[TalukId] = Field(..., min_length=1)
    symptoms: str = Field(..., min_length=5, max_length=1000)
    risk_level: AlertLevel
    recommended_action: str = Field(..., min_length=5, max_length=1200)
    expert_contact: str = Field(..., min_length=3, max_length=200)
    official_source: str = Field(..., min_length=3, max_length=200)
    publication_date: str = Field(..., min_length=4, max_length=30)
    expiry_date: str = Field(..., min_length=4, max_length=30)
    advisory_kn: Optional[str] = None


class AlertSubscriptionRequest(BaseModel):
    taluk_id: TalukId
    in_app_enabled: bool = True
    browser_enabled: bool = False
    preferred_lang: Literal["en", "kn"] = "kn"


class AdminAssignRequest(BaseModel):
    assigned_institution: str = Field(..., min_length=2, max_length=200)
    assigned_specialist: str = Field(..., min_length=2, max_length=150)
    status: QueryStatus = "Assigned"


class PestReviewRequest(BaseModel):
    verification_stage: Literal[
        "Agricultural Expert Review",
        "Verified Incident",
        "Not Confirmed / Routine",
    ]
    expert_note: str = Field(..., min_length=3, max_length=1000)
