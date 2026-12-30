"""Pydantic schemas for the 3-Level Bengal Gram Soil Intelligence & SoilTest Engine."""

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

IrrigationRegime = Literal["rainfed", "irrigated", "residual_moisture"]
EcMethod = Literal["saturation_paste_ece", "soil_water_1_2_5", "unknown"]
SuitabilityClass = Literal[
    "Highly Suitable",
    "Suitable",
    "Suitable With Improvements",
    "Significant Risk",
    "Insufficient Data",
]


class SoilMeasurementsInput(BaseModel):
    """Complete 17-parameter SoilTest input (all lab values optional; missing = Not Tested)."""

    # Standard 12 Soil Health Card parameters
    nitrogen_kg_ha: Optional[float] = Field(default=None, ge=0, le=5000)
    phosphorus_kg_ha: Optional[float] = Field(default=None, ge=0, le=1000)
    potassium_kg_ha: Optional[float] = Field(default=None, ge=0, le=5000)
    sulphur_ppm: Optional[float] = Field(default=None, ge=0, le=1000)
    zinc_ppm: Optional[float] = Field(default=None, ge=0, le=500)
    iron_ppm: Optional[float] = Field(default=None, ge=0, le=1000)
    copper_ppm: Optional[float] = Field(default=None, ge=0, le=500)
    manganese_ppm: Optional[float] = Field(default=None, ge=0, le=1000)
    boron_ppm: Optional[float] = Field(default=None, ge=0, le=200)
    ph: Optional[float] = Field(default=None, ge=2.5, le=11.5)
    ec_ds_m: Optional[float] = Field(default=None, ge=0, le=50)
    organic_carbon_pct: Optional[float] = Field(default=None, ge=0, le=25)

    # Optional 5 Advanced Soil Parameters
    cec_cmol_kg: Optional[float] = Field(default=None, ge=0, le=150)
    esp_pct: Optional[float] = Field(default=None, ge=0, le=100)
    sar: Optional[float] = Field(default=None, ge=0, le=150)
    base_saturation_pct: Optional[float] = Field(default=None, ge=0, le=100)
    caco3_pct: Optional[float] = Field(default=None, ge=0, le=100)

    # Optional Exchangeable Ca / Mg
    exchangeable_ca_bs_pct: Optional[float] = Field(default=None, ge=0, le=100)
    exchangeable_mg_bs_pct: Optional[float] = Field(default=None, ge=0, le=100)

    # Method & Unit Integrity Metadata
    ec_method: EcMethod = "soil_water_1_2_5"
    phosphorus_form: Literal["elemental_P", "P2O5"] = "elemental_P"
    potassium_form: Literal["elemental_K", "K2O"] = "elemental_K"
    reported_units: dict[str, str] = Field(default_factory=dict)
    sampling_depth_cm: Optional[float] = Field(default=None, gt=0, le=200)
    bulk_density_g_cm3: Optional[float] = Field(default=None, gt=0.5, le=2.2)

    # Physical & Field Context
    local_soil_class: Optional[Literal["Yere Bhumi", "Masari", "Mixed", "Unknown"]] = "Unknown"
    effective_depth_cm: Optional[float] = Field(default=None, ge=5, le=300)
    waterlogging_hours: Optional[float] = Field(default=None, ge=0, le=720)
    poor_drainage: bool = False
    soil_compaction: bool = False
    soil_color: Optional[str] = None
    soil_texture: Optional[str] = None


class SoilAnalyzeRequest(BaseModel):
    farmer_name: str = Field(default="Farmer", min_length=1, max_length=120)
    taluk_id: TalukId = "gadag"
    acreage: float = Field(default=2.0, gt=0, le=500)
    irrigation_regime: IrrigationRegime = "rainfed"
    variety: str = Field(default="JG-11")
    previous_crop: str = Field(default="Kharif Sorghum")
    fym_applied_recently: bool = False
    cartloads_count: Optional[float] = Field(default=None, ge=0)
    cart_capacity_kg: Optional[float] = Field(default=None, gt=0)
    lang: Literal["en", "kn"] = "en"
    shc_card_number: Optional[str] = None
    measurements: SoilMeasurementsInput


class NutrientAssessmentItem(BaseModel):
    key: str
    parameter_name: str
    category: str
    measured_display: str
    measured_value: Optional[float] = None
    unit: str
    reference_range: str
    status: Literal["Deficient", "Sufficient", "Excess", "High", "Low", "Not Tested"]
    importance: str
    symptoms: str
    causes: str
    corrective: str
    organic_alternative: str
    expert_required: bool
    scientific_reference: str
    verification_status: str


class ProblemSoilFinding(BaseModel):
    id: str
    name: str
    severity: Literal["alert", "caution", "info"]
    meaning: str
    supporting_measurements: list[str]
    impact_on_bengal_gram: str
    additional_tests_required: list[str]
    management_options: list[str]
    expert_role_needed: str
    verification_status: str


class ExpertMatchItem(BaseModel):
    specialist_role: str
    institution_name: str
    location: str
    official_portal: Optional[str] = None
    reason: str
    verification_status: str


class EightQuestionReport(BaseModel):
    what_is_problem_en: str
    what_is_problem_kn: str
    why_happening_en: str
    why_happening_kn: str
    crop_impact_en: str
    crop_impact_kn: str
    what_to_do_en: str
    what_to_do_kn: str
    how_much_en: str
    how_much_kn: str
    when_to_apply_en: str
    when_to_apply_kn: str
    estimated_cost_en: str
    estimated_cost_kn: str
    expert_advice_en: str
    expert_advice_kn: str


class SoilAnalyzeResponse(BaseModel):
    report_id: Optional[str] = None
    disclaimer: str
    taluk_id: str
    taluk_name_en: str
    taluk_name_kn: str
    acreage: float
    irrigation_regime: IrrigationRegime
    variety: str

    # Level 1: General Soil Health
    level1_general_health: dict[str, Any]
    # Level 2: Bengal Gram Suitability
    level2_suitability: dict[str, Any]
    # Level 3: Gadag Regional Reference (clearly separated from measured values)
    level3_gadag_context: dict[str, Any]

    # Detailed 17-parameter & nutrient diagnostics
    tested_parameter_count: int
    not_tested_parameters: list[str]
    unit_warnings: list[str]
    nutrients: list[NutrientAssessmentItem]
    problem_soils: list[ProblemSoilFinding]

    # Nutrition & Cost Plan
    nutrition_plan: dict[str, Any]
    organic_practices: list[dict[str, Any]]

    # Expert Connect
    matched_experts: list[ExpertMatchItem]
    consultation_summary: str

    # Bilingual 8-Question Farmer Report
    farmer_report: EightQuestionReport
    next_testing_requirements: list[str]


class ExpertConsultRequest(BaseModel):
    farmer_name: str = Field(..., min_length=1, max_length=120)
    taluk_id: TalukId = "gadag"
    phone: Optional[str] = None
    specialist_role: str
    institution_name: str
    farmer_question: str = Field(..., min_length=3, max_length=1000)
    consultation_summary: str
    farmer_approved_share: bool
    report_id: Optional[str] = None


class OcrParseRequest(BaseModel):
    raw_text: Optional[str] = None
    qr_payload: Optional[str] = None
