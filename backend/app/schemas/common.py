"""Shared domain-locked types, constants, and canonical normalizers."""

from __future__ import annotations

from typing import Literal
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

APMCName = Literal["Gadag", "Rona", "Laxmeshwar", "Mundaragi", "Nargund"]

BengalGramVariety = Literal[
    "JG-11",
    "Super Annigeri-1",
    "JAKI-9218",
    "JG-14",
    "Kabuli Kripa",
]

WaterSource = Literal[
    "rainfed_residual",
    "protective_borewell",
    "drip",
]

LeafClass = Literal[
    "Healthy",
    "Fusarium Wilt",
    "Ascochyta Blight",
    "Dry Root Rot",
    "Gram Pod Borer",
    "Phosphorus Deficiency",
]

LeafDiagnosisLabel = Literal[
    "Healthy",
    "Fusarium Wilt",
    "Ascochyta Blight",
    "Dry Root Rot",
    "Gram Pod Borer",
    "Phosphorus Deficiency",
    "Not Bengal Gram",
]

MSPYear = Literal["2026-27", "2027-28"]
DatasetMode = Literal["CUSTOM_DATASET_MODE", "CALIBRATED_FALLBACK_MODE"]

MSP_BENCHMARKS_INR_QTL: dict[MSPYear, float] = {
    "2026-27": 5875.0,
    "2027-28": 5958.0,
}

# CACP A2+FL benchmark production cost (INR/quintal) for Bengal Gram
PRODUCTION_COST_INR_QTL: float = 3751.0

# Inter-yard haulage distance matrix (km) from each Gadag taluk HQ to each of the 5 APMCs
TALUK_TO_APMC_DISTANCE_KM: dict[TalukId, dict[APMCName, float]] = {
    "gadag": {"Gadag": 3.0, "Rona": 32.0, "Laxmeshwar": 42.0, "Mundaragi": 38.0, "Nargund": 45.0},
    "rona": {"Gadag": 32.0, "Rona": 2.5, "Laxmeshwar": 68.0, "Mundaragi": 58.0, "Nargund": 40.0},
    "nargund": {"Gadag": 45.0, "Rona": 40.0, "Laxmeshwar": 76.0, "Mundaragi": 78.0, "Nargund": 2.5},
    "shirahatti": {"Gadag": 36.0, "Rona": 62.0, "Laxmeshwar": 20.0, "Mundaragi": 29.0, "Nargund": 74.0},
    "mundaragi": {"Gadag": 38.0, "Rona": 58.0, "Laxmeshwar": 45.0, "Mundaragi": 2.5, "Nargund": 78.0},
    "gajendragad": {"Gadag": 56.0, "Rona": 27.0, "Laxmeshwar": 92.0, "Mundaragi": 72.0, "Nargund": 66.0},
    "lakshmeshwar": {"Gadag": 42.0, "Rona": 68.0, "Laxmeshwar": 2.0, "Mundaragi": 45.0, "Nargund": 76.0},
}

_TALUK_ALIASES: dict[str, TalukId] = {
    "gadag": "gadag",
    "gadag-betageri": "gadag",
    "rona": "rona",
    "ron": "rona",
    "nargund": "nargund",
    "naragund": "nargund",
    "shirahatti": "shirahatti",
    "shirhatti": "shirahatti",
    "mundaragi": "mundaragi",
    "mundargi": "mundaragi",
    "gajendragad": "gajendragad",
    "lakshmeshwar": "lakshmeshwar",
    "laxmeshwar": "lakshmeshwar",
    "lakshmeshwara": "lakshmeshwar",
}

_APMC_ALIASES: dict[str, APMCName] = {
    "gadag": "Gadag",
    "rona": "Rona",
    "ron": "Rona",
    "laxmeshwar": "Laxmeshwar",
    "lakshmeshwar": "Laxmeshwar",
    "mundaragi": "Mundaragi",
    "mundargi": "Mundaragi",
    "nargund": "Nargund",
    "naragund": "Nargund",
}


def normalize_taluk_id(value: str) -> str:
    """Normalize Gadag taluk names/aliases; non-Gadag strings remain untouched to fail Literal validation."""
    if not isinstance(value, str):
        return value
    cleaned = value.strip().lower()
    return _TALUK_ALIASES.get(cleaned, cleaned)


def normalize_apmc_name(value: str) -> str:
    """Normalize Gadag APMC yard names; non-Gadag yards remain untouched to fail Literal validation."""
    if not isinstance(value, str):
        return value
    cleaned = value.strip().lower()
    return _APMC_ALIASES.get(cleaned, value.strip())


class TalukInfo(BaseModel):
    """Canonical Gadag District taluk record matching `public.taluks`."""

    id: TalukId
    name_en: str
    name_kn: str
    lat: float = Field(..., ge=14.5, le=16.5)
    lng: float = Field(..., ge=74.8, le=76.5)
    agro_zone: str
    dominant_soil: str
    default_ph: float = Field(..., ge=4.5, le=9.5)
    avg_rabi_rainfall_mm: float = Field(..., ge=0.0)
    avg_moisture_index: float = Field(..., ge=0.0, le=1.0)
    nearest_apmc: APMCName
    haulage_km: float = Field(..., ge=0.0)
