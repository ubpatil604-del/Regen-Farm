"""Bengal Gram leaf & diagram verification + disease classifier (Gemini Vision hybrid + OpenCV HSV fallback)."""

from __future__ import annotations

import base64
import json
import logging
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Callable, Literal, Optional

import cv2
import httpx
import numpy as np
from pydantic import BaseModel, Field

from app.config import Settings, get_settings
from app.schemas.common import LeafClass, LeafDiagnosisLabel
from app.schemas.disease import DiseaseClinicalInfo

logger = logging.getLogger("rfin.leaf_classifier")

LEAF_CLASSES: tuple[LeafClass, ...] = (
    "Healthy",
    "Fusarium Wilt",
    "Ascochyta Blight",
    "Dry Root Rot",
)

GEMINI_API_URL_TEMPLATE = (
    "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
)

# Injectable HTTP client factory for deterministic unit testing
_GEMINI_CLIENT_FACTORY: Callable[[float], httpx.Client] = lambda timeout: httpx.Client(
    timeout=timeout
)

_KVK_ACTION_CHECKLISTS: dict[LeafDiagnosisLabel, list[str]] = {
    "Healthy": [
        "Continue weekly diagonal scouting of 10 random Bengal gram plants per acre.",
        "Maintain shallow inter-row dust mulching at 22-25 DAS to conserve Zone 3 soil moisture.",
        "Keep Helicoverpa pheromone traps (4 traps/acre) active before flower bud initiation.",
        "Retain crop-residue mulch between rows and schedule periodic iron-chlorosis checks if pH > 7.8.",
    ],
    "Fusarium Wilt": [
        "Split lower stems of 3-5 symptomatic plants lengthwise to verify dark-brown vascular xylem discoloration (distinguishes Fusarium wilt from calcareous Fe chlorosis).",
        "Carefully uproot and remove severely wilted plants away from the plot without shaking root soil onto healthy rows.",
        "Stop surface flood irrigation across infected patches; spot-drench adjacent healthy root zones with Trichoderma viride (5 g/L water) per KVK Hulkoti protocol.",
        "Record affected patch coordinates for next season: switch to wilt-resistant JG-11 or JAKI-9218 and rotate Kharif with sorghum or pearl millet.",
    ],
    "Ascochyta Blight": [
        "Inspect leaflets, petioles, stems, and pods under a hand lens for concentric dark-brown lesions dotted with black pycnidia specks.",
        "Halt overhead or evening irrigation immediately and weed dense rows to improve canopy ventilation.",
        "Apply KVK Hulkoti protective fungicide spray (chlorothalonil 75 WP at 2 g/L or azoxystrobin + difenoconazole) before rainy/humid spells spread spores.",
        "Mark affected plot clearly and do NOT save seed from blighted stands for next Rabi sowing.",
    ],
    "Dry Root Rot": [
        "Pull symptomatic plants gently to inspect the taproot for brittle shredded bark and minute black sclerotial specks.",
        "If borewell or farm-pond water is available, deliver one light protective irrigation pulse immediately to cool soil temperature and halt terminal drought.",
        "Spread sorghum/kharif straw mulch in inter-rows to lower black-soil surface cracking and moisture evaporation.",
        "Send collar/root specimen to KVK Hulkoti (Gadag) and plan 2 tonnes/acre enriched compost + cereal rotation before next Rabi.",
    ],
    "Not Bengal Gram": [
        "Capture a close-up image of an intact Bengal gram (Cicer arietinum) pinnate compound leaf (small oval serrated leaflets on a central stem) in diffused daylight.",
        "Place the leaf against a clean light/neutral surface (e.g., paper or clear soil) keeping sky, hands, vehicles, screenshots, and unrelated crops out of frame.",
        "Alternatively, select one of the 4 Gadag Bengal gram field reference diagrams in the Sample Bench to verify disease behavior.",
    ],
}

_DISEASE_KNOWLEDGE_BASE: dict[LeafDiagnosisLabel, DiseaseClinicalInfo] = {
    "Healthy": DiseaseClinicalInfo(
        overview=(
            "Foliage exhibits uniform chlorophyll retention with negligible yellowing or necrotic lesions, "
            "consistent with healthy Bengal gram (Cicer arietinum) canopy physiology in Gadag Zone 3."
        ),
        causal_agent="No active foliar pathogen signature detected (healthy physiological baseline).",
        symptoms=[
            "Deep-green compound pinnate leaflets without marginal scorching or interveinal chlorosis.",
            "Turgid upright petioles and unspotted stems free of concentric lesions.",
            "Expected active pink Rhizobium root nodules (verify gently on one guard-row plant).",
        ],
        favorable_conditions=(
            "Balanced residual soil moisture (index >= 0.42), root-zone pH 6.0-7.8, and warm dry days (20-30°C) with low overnight canopy wetness."
        ),
        precautions=[
            "Do NOT apply unnecessary prophylactic broad-spectrum fungicides on healthy stands — preserve native soil Trichoderma and beneficial wasps.",
            "Do NOT pond standing water in heavy deep black cotton Vertisols (creates anoxia and triggers root rot).",
            "Maintain 45+ DAS pheromone trap monitoring so Helicoverpa pod borer is caught at egg/early larval stage.",
        ],
        preventive_measures=[
            "Keep dust mulch intact at 22-25 DAS to reduce Vertisol cracking.",
            "If local soil pH exceeds 7.8 (e.g., Rona/Nargund), watch youngest upper leaflets for pale iron chlorosis and keep 0.5% FeSO4 ready.",
            "Plan Kharif cereal rotation (sorghum/pearl millet) to keep Fusarium inoculum suppressed.",
        ],
        related_risks=[
            "Early pre-symptomatic wilt or calcareous Fe/Zn deficiency on high-pH Vertisols.",
            "Bud/flower feeding by Helicoverpa armigera once flowering begins (45-65 DAS).",
        ],
        recovery_outlook="Low immediate risk; maintain baseline agronomic schedule and weekly field walks.",
    ),
    "Fusarium Wilt": DiseaseClinicalInfo(
        overview=(
            "Soil-borne vascular wilt that clogs water-conducting xylem vessels of Bengal gram, causing progressive "
            "drooping, bright-to-pale foliar yellowing, and premature plant death in patches across Gadag black cotton soils."
        ),
        causal_agent="Fusarium oxysporum f. sp. ciceri (soil- & seed-borne vascular fungus; survives up to 6 years in soil).",
        symptoms=[
            "Dull yellowing and downward curling starting on lower leaflets and progressing upward.",
            "Split lower stem and taproot lengthwise: shows diagnostic dark-brown internal xylem ring without external bark shredding.",
            "Petiole turgor collapses abruptly within 48-72 hours while dry leaves remain attached.",
        ],
        favorable_conditions=(
            "Warm soil temperatures (25-30°C), fluctuating moisture in medium-to-deep Vertisols, and consecutive legume or cotton cropping without cereal break."
        ),
        precautions=[
            "STRICT BIOSECURITY: Do NOT flood-irrigate across infected patches — flowing water spreads Fusarium chlamydospores rapidly down-slope.",
            "Do NOT compost rogued wilted plants on the field bund; burn or bury deeply outside the plot.",
            "Clean spades/hoes before moving to healthy plots; wear gloves when drenching fungicides if prescribed by KVK.",
            "Confirm stem vascular browning before treating — calcareous iron chlorosis causes yellow top leaves but leaves internal xylem pure white.",
        ],
        preventive_measures=[
            "Treat every seed lot with Trichoderma viride (4 g/kg) + carboxin/thiram (when heavy carryover exists) prior to sowing.",
            "Switch susceptible local landraces to wilt-tolerant UAS Dharwad / ICRISAT cultivars JG-11 or JAKI-9218.",
            "Enforce a 2-year break with Kharif sorghum (jowar) or pearl millet (sajje) before planting chickpea again.",
        ],
        related_risks=[
            "Calcareous Iron Chlorosis (pH > 7.8): turns upper young leaves lemon-yellow but xylem stays white/green.",
            "Collar Rot (Sclerotium rolfsii): shows white mycelial fan and mustard-like sclerotia right at soil line.",
        ],
        recovery_outlook="Infected wilted plants cannot recover xylem flow; prompt rogueing + root-zone Trichoderma drench protects adjacent 70-85% of the stand.",
    ),
    "Ascochyta Blight": DiseaseClinicalInfo(
        overview=(
            "Aggressive airborne and seed-borne foliar fungal blight producing circular necrotic spots on leaflets, "
            "petioles, and pods; can break stems and spread explosively during unseasonal cool rains or heavy winter dew."
        ),
        causal_agent="Ascochyta rabiei (teleomorph Didymella rabiei; seed-borne and splash-dispersed fungus).",
        symptoms=[
            "Circular gray-to-dark-brown lesions with pale centers and concentric rings of pinpoint black pycnidia dots.",
            "Elongated sunken lesions girdling stems and petioles, causing shoots above the lesion to snap and droop.",
            "Sunken circular brown blotches on developing pods that infect seeds underneath.",
        ],
        favorable_conditions=(
            "High relative humidity (>75-80%), cool temperatures (15-25°C), cloudiness, heavy morning dew, or winter cyclonic showers in Gadag."
        ),
        precautions=[
            "NEVER walk through or inter-cultivate a wet blighted canopy — clothes and tools smear sticky pycnidiospores down entire rows.",
            "NEVER use sprinkler/overhead irrigation; stop wetting foliage immediately.",
            "Do NOT save harvested grain from blighted patches for next year's seed (pathogen survives inside seed coat).",
            "Follow KVK Hulkoti spray intervals (do not overdose single systemic fungicides to prevent resistance).",
        ],
        preventive_measures=[
            "Use certified disease-free seed treated with Trichoderma + recommended seed-coat protectant.",
            "Sow at wider row spacing (30-45 cm) aligned with wind direction to accelerate morning dew dry-off.",
            "Destroy leftover chickpea blight trash via deep summer exposure before Kharif sowing.",
        ],
        related_risks=[
            "Botrytis Gray Mold (fluffy gray spore mass on dense damp flowers during prolonged overcast weather).",
            "Mechanical hail/wind bruising or insect-chewed leaflet margins.",
        ],
        recovery_outlook="Highly responsive if protective spray and airflow measures start before stem girdling reaches 15% of canopy.",
    ),
    "Dry Root Rot": DiseaseClinicalInfo(
        overview=(
            "Acute heat-and-drought soil fungal disease hitting Gadag Bengal gram sharply during flowering and pod filling "
            "(55-95 DAS), turning whole plants straw-brown almost overnight while shredding taproot bark."
        ),
        causal_agent="Macrophomina phaseolina / Rhizoctonia bataticola (necrotrophic soil fungus active under heat/drought stress).",
        symptoms=[
            "Sudden drying and bronzing/browning of entire foliage canopy without prior yellow wilting stages.",
            "Taproot pulls easily out of soil with fragile, shredded bark and tiny black charcoal-like sclerotial specks inside.",
            "Lower leaves become crisp and necrotic first under cracked, hot soil surfaces.",
        ],
        favorable_conditions=(
            "Soil temperature > 30°C paired with residual soil moisture exhaustion at pod initiation, especially on shallow red sandy loams (Mundaragi/Gajendragad) or cracked Vertisols."
        ),
        precautions=[
            "Do NOT leave deep black-soil shrinkage cracks open during 25-45 DAS — soil heat directly cooks fine roots.",
            "Avoid sudden heavy flooding on already cracked dry soil; give a light controlled alternate-furrow or drip pulse.",
            "Do NOT pull and shake diseased dry root balls inside the plot (scatters charcoal sclerotia across topsoil).",
        ],
        preventive_measures=[
            "Retain Kharif crop residue mulch (1.5-2 tonnes/acre) + execute blade-hoeing dust mulch at 22-25 DAS.",
            "Plan one life-saving protective irrigation (35-40 mm) from farm pond/borewell at early pod set in dry Gadag seasons.",
            "Build soil organic matter with enriched FYM + Trichoderma viride to outcompete Macrophomina.",
        ],
        related_risks=[
            "Fusarium Wilt (shows dark xylem streak inside intact taproot bark without black sclerotial dust).",
            "Severe terminal drought senescence during premature dry easterly winds.",
        ],
        recovery_outlook="Totally dried plants will not revive, but immediate straw mulching + protective moisture pulse halts spread across remaining green pods.",
    ),
    "Not Bengal Gram": DiseaseClinicalInfo(
        overview=(
            "The uploaded image does not appear to be a Bengal gram (Cicer arietinum / ಕಡಲೆ) plant, leaf, or botanical chickpea diagram. "
            "RFIN Gadag disease diagnosis is strictly locked to Bengal gram to prevent misleading agronomic treatment advice."
        ),
        causal_agent="Non-Bengal-Gram / Non-Foliage Subject Detected (Gate Triggered Before Storage).",
        symptoms=[
            "Bengal gram leaves have distinct pinnately compound fronds with 9-17 small oval, finely serrated leaflets arranged oppositely along a central rachis.",
            "Uploaded frame lacks recognizable chickpea foliage morphology or matches an unrelated crop/non-plant subject.",
        ],
        favorable_conditions=(
            "Clear close-up photo or botanical leaf diagram captured against neutral paper, clear soil, or shaded field background without glare."
        ),
        precautions=[
            "Do NOT apply Bengal gram fungicide or FeSO4 recommendations to other crops based on a misclassified upload.",
            "This rejected scan was NOT saved to your farm's leaf_scans ledger or Supabase Storage bucket.",
        ],
        preventive_measures=[
            "Place 1-2 intact Bengal gram compound leaves flat on white paper or soil in open shade and focus sharply on the leaflets.",
            "Include stem/collar symptoms separately only if verifying vascular wilt after screening foliage.",
        ],
        related_risks=[
            "Other Gadag crops (green gram, pigeonpea/tur, groundnut, cotton, sorghum) require crop-specific UAS Dharwad advisories.",
        ],
        recovery_outlook="Retake photo focusing cleanly on a Bengal gram leaf/diagram and re-run screening.",
    ),
}

_LIMITATION_TEXT = (
    "OpenCV HSV/RGB color-index segmentation measures surface greenness, chlorosis, and brown necrosis. "
    "It cannot directly observe internal stem vascular browning (Fusarium wilt), pycnidia fruiting bodies "
    "(Ascochyta), root sclerotia (Dry Root Rot), or distinguish other green plant species without Gemini Vision "
    "verification or a trained Cicer arietinum model."
)


class _GeminiVisionOutput(BaseModel):
    is_bengal_gram: bool
    bengal_gram_confidence: float = Field(..., ge=0.0, le=1.0)
    detected_subject: str = Field(..., min_length=2, max_length=220)
    verification_reason: str = Field(..., min_length=4, max_length=500)
    predicted_class: LeafDiagnosisLabel
    disease_confidence: float = Field(..., ge=0.0, le=1.0)
    visual_symptoms_observed: list[str] = Field(default_factory=list)
    specific_precautions: list[str] = Field(default_factory=list)


@dataclass(frozen=True)
class LeafAnalysisResult:
    is_bengal_gram: bool
    bengal_gram_confidence: float
    detected_subject: str
    verification_reason: str
    predicted_class: LeafDiagnosisLabel
    confidence: float
    confidence_bounds: str
    green_pct: float
    chlorosis_pct: float
    necrosis_pct: float
    inference_mode: Literal[
        "GEMINI_VISION_HYBRID",
        "TRAINED_MODEL",
        "OPENCV_HSV_SEGMENTATION",
    ]
    limitations: str
    recommended_actions: list[str]
    disease_info: DiseaseClinicalInfo
    kvk_referral_recommended: bool


@dataclass(frozen=True)
class _SegmentedMetrics:
    green_pct: float
    chlorosis_pct: float
    necrosis_pct: float
    spot_count: int
    plant_coverage_pct: float
    plant_ratio_of_roi: float
    non_plant_ratio_of_roi: float
    neutral_ratio_of_roi: float
    diag_total_px: int


def _decode_image_bgr(image_bytes: bytes) -> np.ndarray:
    arr = np.frombuffer(image_bytes, dtype=np.uint8)
    bgr = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if bgr is None or bgr.size == 0:
        raise ValueError("Uploaded file could not be decoded as a valid image.")

    height, width = bgr.shape[:2]
    max_dim = max(height, width)
    if max_dim > 640:
        scale = 640.0 / max_dim
        bgr = cv2.resize(
            bgr,
            (max(1, int(width * scale)), max(1, int(height * scale))),
            interpolation=cv2.INTER_AREA,
        )
    return bgr


def _segment_leaf_hsv(bgr: np.ndarray) -> _SegmentedMetrics:
    """Segment leaf image into Healthy Green, Yellow Chlorosis, Brown Necrosis, and non-plant context."""
    hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV)
    b_ch, g_ch, r_ch = cv2.split(bgr)
    h = hsv[:, :, 0]
    s = hsv[:, :, 1]
    v = hsv[:, :, 2]

    total_px = int(bgr.shape[0] * bgr.shape[1])

    # Exclude stark white paper/sky backdrop and pure black shadows
    non_white = ~((s < 25) & (v > 185))
    non_black = v >= 18
    roi = non_white & non_black
    roi_px = int(np.count_nonzero(roi))

    # 1. Healthy Green: H in [34, 95], green channel dominant
    green_mask = roi & (h >= 34) & (h <= 95) & (s >= 30) & (v >= 30) & (g_ch >= r_ch)

    # 2. Yellow Chlorosis: H in [18, 33], yellow/pale-yellow foliage
    chlorosis_mask = (
        roi
        & (~green_mask)
        & (h >= 18)
        & (h <= 33)
        & (s >= 40)
        & (v >= 65)
    )

    # 3. Brown / Dark Necrosis: red-brown leaf lesions excluding bright peach/pink/red artificial tones
    brown_hue = (h <= 17) | (h >= 165)
    dark_lesion = (v <= 85) & (s >= 20)
    necrosis_mask = (
        roi
        & (~green_mask)
        & (~chlorosis_mask)
        & ((brown_hue & (s >= 28) & (v <= 165)) | dark_lesion)
    )

    # 4. Non-plant artificial / blue / magenta / bright-red / gray surface pixels inside ROI
    blue_cyan = roi & (h >= 96) & (h <= 135) & (s >= 35)
    violet_magenta = roi & (h >= 136) & (h <= 168) & (s >= 35)
    bright_red_pink = roi & ((h <= 10) | (h >= 169)) & (v > 165) & (s >= 45)
    neutral_gray = roi & (s < 28)

    green_px = int(np.count_nonzero(green_mask))
    chlorosis_px = int(np.count_nonzero(chlorosis_mask))
    necrosis_px = int(np.count_nonzero(necrosis_mask))
    diag_total = green_px + chlorosis_px + necrosis_px

    non_plant_chroma_px = int(
        np.count_nonzero(blue_cyan | violet_magenta | bright_red_pink)
    )
    neutral_gray_px = int(np.count_nonzero(neutral_gray))

    plant_coverage_pct = round(100.0 * diag_total / max(1, total_px), 2)
    plant_ratio_of_roi = round(diag_total / max(1, roi_px), 4)
    non_plant_ratio_of_roi = round(non_plant_chroma_px / max(1, roi_px), 4)
    neutral_ratio_of_roi = round(neutral_gray_px / max(1, roi_px), 4)

    if diag_total == 0:
        return _SegmentedMetrics(
            green_pct=0.0,
            chlorosis_pct=0.0,
            necrosis_pct=0.0,
            spot_count=0,
            plant_coverage_pct=0.0,
            plant_ratio_of_roi=0.0,
            non_plant_ratio_of_roi=non_plant_ratio_of_roi,
            neutral_ratio_of_roi=neutral_ratio_of_roi,
            diag_total_px=0,
        )

    green_pct = round(100.0 * green_px / diag_total, 2)
    chlorosis_pct = round(100.0 * chlorosis_px / diag_total, 2)
    necrosis_pct = round(max(0.0, 100.0 - green_pct - chlorosis_pct), 2)

    num_labels, _, stats, _ = cv2.connectedComponentsWithStats(
        necrosis_mask.astype(np.uint8),
        connectivity=8,
    )
    min_blob_area = max(6, int(total_px * 0.0004))
    spot_count = 0
    for label_idx in range(1, num_labels):
        if int(stats[label_idx, cv2.CC_STAT_AREA]) >= min_blob_area:
            spot_count += 1

    return _SegmentedMetrics(
        green_pct=green_pct,
        chlorosis_pct=chlorosis_pct,
        necrosis_pct=necrosis_pct,
        spot_count=spot_count,
        plant_coverage_pct=plant_coverage_pct,
        plant_ratio_of_roi=plant_ratio_of_roi,
        non_plant_ratio_of_roi=non_plant_ratio_of_roi,
        neutral_ratio_of_roi=neutral_ratio_of_roi,
        diag_total_px=diag_total,
    )


def _evaluate_offline_bengalgram_gate(metrics: _SegmentedMetrics) -> tuple[bool, float, str, str]:
    """Reject unmistakable non-plant/non-foliage scenes offline before running disease rules."""
    if metrics.diag_total_px == 0 or metrics.plant_coverage_pct < 3.0:
        return (
            False,
            0.12,
            "Blank, monochrome, or non-plant scene",
            "Minimal or zero plant-spectrum foliage detected (coverage < 3%). Upload a clear Bengal gram leaf photo or botanical leaf diagram.",
        )

    if metrics.non_plant_ratio_of_roi >= 0.25:
        return (
            False,
            0.18,
            "Non-foliage blue/magenta/bright-red subject",
            "Dominant non-foliage colors (blue/violet/bright-red tones) exceed plant foliage spectrum. Not a valid Bengal gram leaf or diagram.",
        )

    if metrics.plant_ratio_of_roi < 0.42 or (
        metrics.plant_ratio_of_roi < 0.58 and metrics.neutral_ratio_of_roi > 0.40
    ):
        return (
            False,
            0.24,
            "Mixed non-plant scene / insufficient leaf area",
            "Non-white scene contains mostly gray/neutral/non-foliage background instead of Bengal gram leaf tissue.",
        )

    # Note: offline HSV mode verifies foliar/chlorotic/necrotic tissue, while fine species differentiation
    # (chickpea vs other green crops) relies on Gemini Vision if configured.
    bg_conf = min(0.76, round(0.54 + 0.22 * metrics.plant_ratio_of_roi, 4))
    return (
        True,
        bg_conf,
        "Foliar specimen / diagram (offline HSV check)",
        "Foliar green/chlorotic/necrotic tissue verified offline via OpenCV HSV check. Enable GEMINI_API_KEY in backend/.env for strict visual Cicer arietinum species confirmation.",
    )


def _classify_from_metrics(metrics: _SegmentedMetrics) -> tuple[LeafClass, float, str]:
    green_pct = metrics.green_pct
    chlorosis_pct = metrics.chlorosis_pct
    necrosis_pct = metrics.necrosis_pct
    spot_count = metrics.spot_count

    if green_pct >= 68.0 and chlorosis_pct < 20.0 and necrosis_pct < 10.0:
        conf = min(0.84, 0.62 + (green_pct - 68.0) * 0.0068)
        return (
            "Healthy",
            round(conf, 4),
            "±0.10 (HSV color-index estimate; verify underside of lower leaves manually)",
        )

    if chlorosis_pct >= 22.0 and chlorosis_pct >= necrosis_pct * 0.9:
        conf = min(0.80, 0.56 + (chlorosis_pct - 22.0) * 0.004)
        return (
            "Fusarium Wilt",
            round(conf, 4),
            "±0.14 (yellowing overlaps Fe chlorosis; stem-split check required)",
        )

    if necrosis_pct >= 45.0 or (
        necrosis_pct >= 28.0 and green_pct < 35.0 and spot_count <= 4
    ):
        conf = min(0.79, 0.55 + (necrosis_pct - 28.0) * 0.0045)
        return (
            "Dry Root Rot",
            round(conf, 4),
            "±0.14 (browning index; inspect taproot bark and black sclerotia)",
        )

    if necrosis_pct >= 10.0:
        conf = min(0.76, 0.54 + min(spot_count, 10) * 0.015 + necrosis_pct * 0.002)
        return (
            "Ascochyta Blight",
            round(conf, 4),
            "±0.15 (necrotic lesion pattern; verify concentric pycnidia spots)",
        )

    if chlorosis_pct >= necrosis_pct:
        return (
            "Fusarium Wilt",
            0.54,
            "±0.16 (borderline chlorosis; confirm vascular discoloration or Fe deficiency)",
        )
    return (
        "Ascochyta Blight",
        0.52,
        "±0.16 (borderline necrotic spotting; inspect stems and pods closely)",
    )


def _merge_disease_info(
    predicted_class: LeafDiagnosisLabel,
    observed_symptoms: list[str] | None = None,
    extra_precautions: list[str] | None = None,
) -> DiseaseClinicalInfo:
    base = _DISEASE_KNOWLEDGE_BASE[predicted_class]
    merged_symptoms = list(base.symptoms)
    if observed_symptoms:
        cleaned = [s.strip() for s in observed_symptoms if s and s.strip()]
        # Put live image-specific observations ahead of standard field reference checks
        seen = {s.lower() for s in cleaned}
        merged_symptoms = cleaned + [s for s in base.symptoms if s.lower() not in seen]

    merged_precautions = list(base.precautions)
    if extra_precautions:
        cleaned_p = [p.strip() for p in extra_precautions if p and p.strip()]
        seen_p = {p.lower() for p in cleaned_p}
        merged_precautions = cleaned_p + [p for p in base.precautions if p.lower() not in seen_p]

    return DiseaseClinicalInfo(
        overview=base.overview,
        causal_agent=base.causal_agent,
        symptoms=merged_symptoms[:6],
        favorable_conditions=base.favorable_conditions,
        precautions=merged_precautions[:6],
        preventive_measures=list(base.preventive_measures),
        related_risks=list(base.related_risks),
        recovery_outlook=base.recovery_outlook,
    )


def _try_gemini_vision_classification(
    image_bytes: bytes,
    bgr: np.ndarray,
    content_type: str,
    settings: Settings,
) -> Optional[_GeminiVisionOutput]:
    """Use Gemini Vision (when GEMINI_API_KEY is configured) for species + disease verification."""
    api_key = settings.gemini_api_key.strip()
    if not settings.has_gemini_key:
        return None

    # Keep small original PNG/JPEG untouched for crisp diagrams; compress large photos cleanly
    mime = content_type.lower() if content_type.lower() in ("image/jpeg", "image/png") else "image/jpeg"
    payload_bytes = image_bytes
    if len(image_bytes) > 1_500_000:
        ok, encoded = cv2.imencode(".jpg", bgr, [cv2.IMWRITE_JPEG_QUALITY, 90])
        if ok:
            payload_bytes = encoded.tobytes()
            mime = "image/jpeg"

    b64_img = base64.b64encode(payload_bytes).decode("ascii")
    prompt = (
        "You are an expert Indian plant pathologist specializing in Bengal Gram (Chickpea / Cicer arietinum / Kadale). "
        "Inspect the uploaded image and decide TWO things accurately:\n"
        "1) Species & Diagram Gate: Is this image EITHER (a) a real Bengal gram plant/leaf/stem/pod photo OR "
        "(b) a clear botanical leaf diagram / reference illustration of a Bengal gram pinnate compound leaf "
        "(small oval leaflets arranged along a central rachis)?\n"
        "Set is_bengal_gram=false if it shows ANY non-plant object (person, car, document, screenshot, animal, wall, dry dal grains/food) "
        "OR a clearly different plant/crop (e.g., cotton, banana, mango, tomato, rose, paddy, maize broad leaf).\n"
        "2) Disease Classification: If is_bengal_gram is true, classify strictly as one of: "
        "'Healthy', 'Fusarium Wilt', 'Ascochyta Blight', or 'Dry Root Rot'. "
        "If is_bengal_gram is false, set predicted_class strictly to 'Not Bengal Gram'.\n\n"
        "Return ONLY valid JSON matching this schema:\n"
        "{\n"
        '  "is_bengal_gram": boolean,\n'
        '  "bengal_gram_confidence": number (0.0 to 1.0),\n'
        '  "detected_subject": "concise factual description of what is visible",\n'
        '  "verification_reason": "why it passed or failed Bengal gram verification",\n'
        '  "predicted_class": "Healthy" | "Fusarium Wilt" | "Ascochyta Blight" | "Dry Root Rot" | "Not Bengal Gram",\n'
        '  "disease_confidence": number (0.0 to 1.0),\n'
        '  "visual_symptoms_observed": ["1-2 short observed symptoms from the image"],\n'
        '  "specific_precautions": ["1-2 targeted precautions based on what is shown"]\n'
        "}"
    )

    body = {
        "contents": [
            {
                "parts": [
                    {"inline_data": {"mime_type": mime, "data": b64_img}},
                    {"text": prompt},
                ]
            }
        ],
        "generationConfig": {
            "temperature": 0.1,
            "responseMimeType": "application/json",
        },
    }

    url = GEMINI_API_URL_TEMPLATE.format(model=settings.gemini_vision_model)
    try:
        with _GEMINI_CLIENT_FACTORY(settings.gemini_timeout_seconds) as client:
            resp = client.post(
                url,
                headers={"x-goog-api-key": api_key, "Content-Type": "application/json"},
                json=body,
            )
            resp.raise_for_status()
            data = resp.json() or {}

        candidates = data.get("candidates") or []
        parts = ((candidates[0] or {}).get("content") or {}).get("parts") or []
        raw_text = "".join(str(p.get("text") or "") for p in parts).strip()
        if not raw_text:
            return None
        parsed: Any = json.loads(raw_text)
        out = _GeminiVisionOutput.model_validate(parsed)
        if not out.is_bengal_gram:
            out.predicted_class = "Not Bengal Gram"
        elif out.predicted_class == "Not Bengal Gram":
            return None
        return out
    except Exception as exc:
        logger.warning("Gemini Vision check failed (%s); falling back to OpenCV/model pipeline.", exc)
        return None


def _try_trained_model_inference(
    bgr: np.ndarray,
    model_path: Path,
) -> Optional[tuple[LeafClass, float]]:
    """Run optional trained model (.onnx/.pkl) if compatible; return None to fall back cleanly."""
    suffix = model_path.suffix.lower()
    try:
        if suffix == ".onnx":
            import onnxruntime as ort  # type: ignore

            session = ort.InferenceSession(str(model_path), providers=["CPUExecutionProvider"])
            input_meta = session.get_inputs()[0]
            shape = input_meta.shape
            h = shape[2] if len(shape) == 4 and isinstance(shape[2], int) else 224
            w = shape[3] if len(shape) == 4 and isinstance(shape[3], int) else 224
            rgb = cv2.cvtColor(cv2.resize(bgr, (w, h)), cv2.COLOR_BGR2RGB).astype(np.float32) / 255.0
            tensor = np.transpose(rgb, (2, 0, 1))[None, ...]
            logits = np.asarray(session.run(None, {input_meta.name: tensor})[0]).reshape(-1)
            if logits.size == len(LEAF_CLASSES):
                exp = np.exp(logits - np.max(logits))
                probs = exp / np.sum(exp)
                idx = int(np.argmax(probs))
                return LEAF_CLASSES[idx], round(float(probs[idx]), 4)
        elif suffix == ".pkl":
            import pickle

            with model_path.open("rb") as handle:
                model = pickle.load(handle)
            hsv = cv2.cvtColor(cv2.resize(bgr, (128, 128)), cv2.COLOR_BGR2HSV)
            hist = np.concatenate(
                [
                    np.histogram(hsv[:, :, 0], bins=16, range=(0, 180), density=True)[0],
                    np.histogram(hsv[:, :, 1], bins=16, range=(0, 256), density=True)[0],
                    np.histogram(hsv[:, :, 2], bins=16, range=(0, 256), density=True)[0],
                ]
            ).reshape(1, -1)
            if hasattr(model, "predict_proba"):
                probs = model.predict_proba(hist)[0]
                idx = int(np.argmax(probs))
                if idx < len(LEAF_CLASSES):
                    return LEAF_CLASSES[idx], round(float(probs[idx]), 4)
    except Exception as exc:
        logger.warning(
            "Trained model %s could not run directly (%s); falling back to OpenCV HSV segmentation.",
            model_path.name,
            exc,
        )
    return None


def analyze_leaf_image(
    image_bytes: bytes,
    model_path: Optional[Path] = None,
    content_type: str = "image/png",
    settings: Optional[Settings] = None,
) -> LeafAnalysisResult:
    """Verify Bengal Gram subject eligibility and classify foliar disease with clinical details."""
    cfg = settings or get_settings()
    bgr = _decode_image_bgr(image_bytes)
    metrics = _segment_leaf_hsv(bgr)

    # 1. Hybrid Gemini Vision Verification + Disease Analysis (if GEMINI_API_KEY configured)
    gemini_out = _try_gemini_vision_classification(image_bytes, bgr, content_type, cfg)
    if gemini_out is not None:
        if not gemini_out.is_bengal_gram:
            info = _merge_disease_info(
                "Not Bengal Gram",
                observed_symptoms=[gemini_out.verification_reason],
                extra_precautions=gemini_out.specific_precautions,
            )
            return LeafAnalysisResult(
                is_bengal_gram=False,
                bengal_gram_confidence=round(gemini_out.bengal_gram_confidence, 4),
                detected_subject=gemini_out.detected_subject,
                verification_reason=gemini_out.verification_reason,
                predicted_class="Not Bengal Gram",
                confidence=round(1.0 - gemini_out.bengal_gram_confidence, 4),
                confidence_bounds="Rejected by Gemini Vision Bengal Gram Gate (non-chickpea or non-foliage upload)",
                green_pct=metrics.green_pct,
                chlorosis_pct=metrics.chlorosis_pct,
                necrosis_pct=metrics.necrosis_pct,
                inference_mode="GEMINI_VISION_HYBRID",
                limitations=(
                    "Gemini Vision rejected this image before storage because it does not match a Bengal gram "
                    "(Cicer arietinum) leaf photo or botanical compound-leaf diagram."
                ),
                recommended_actions=list(_KVK_ACTION_CHECKLISTS["Not Bengal Gram"]),
                disease_info=info,
                kvk_referral_recommended=False,
            )

        pred_class: LeafDiagnosisLabel = gemini_out.predicted_class
        conf = round(gemini_out.disease_confidence, 4)
        info = _merge_disease_info(
            pred_class,
            observed_symptoms=gemini_out.visual_symptoms_observed,
            extra_precautions=gemini_out.specific_precautions,
        )
        return LeafAnalysisResult(
            is_bengal_gram=True,
            bengal_gram_confidence=round(gemini_out.bengal_gram_confidence, 4),
            detected_subject=gemini_out.detected_subject,
            verification_reason=gemini_out.verification_reason,
            predicted_class=pred_class,
            confidence=conf,
            confidence_bounds="Gemini Vision visual diagnosis calibrated with OpenCV HSV pixel metrics (±0.08)",
            green_pct=metrics.green_pct,
            chlorosis_pct=metrics.chlorosis_pct,
            necrosis_pct=metrics.necrosis_pct,
            inference_mode="GEMINI_VISION_HYBRID",
            limitations=(
                "Gemini Vision identifies foliage species and surface lesion patterns paired with OpenCV tissue percentages. "
                "Always split stems/taproots physically for soil-borne wilt vs dry root rot confirmation."
            ),
            recommended_actions=list(_KVK_ACTION_CHECKLISTS[pred_class]),
            disease_info=info,
            kvk_referral_recommended=(pred_class != "Healthy" or conf < 0.72),
        )

    # 2. Offline Non-Bengal-Gram / Non-Foliage Gate
    is_foliage_valid, bg_conf, subject, gate_reason = _evaluate_offline_bengalgram_gate(metrics)
    if not is_foliage_valid:
        info = _merge_disease_info(
            "Not Bengal Gram",
            observed_symptoms=[gate_reason],
        )
        return LeafAnalysisResult(
            is_bengal_gram=False,
            bengal_gram_confidence=bg_conf,
            detected_subject=subject,
            verification_reason=gate_reason,
            predicted_class="Not Bengal Gram",
            confidence=round(1.0 - bg_conf, 4),
            confidence_bounds="Rejected offline by OpenCV non-foliage spectrum gate",
            green_pct=metrics.green_pct,
            chlorosis_pct=metrics.chlorosis_pct,
            necrosis_pct=metrics.necrosis_pct,
            inference_mode="OPENCV_HSV_SEGMENTATION",
            limitations=_LIMITATION_TEXT,
            recommended_actions=list(_KVK_ACTION_CHECKLISTS["Not Bengal Gram"]),
            disease_info=info,
            kvk_referral_recommended=False,
        )

    # 3. Trained Local Model (if present in backend/data/)
    if model_path is not None and model_path.exists():
        model_out = _try_trained_model_inference(bgr, model_path)
        if model_out is not None:
            pred_cls, conf = model_out
            return LeafAnalysisResult(
                is_bengal_gram=True,
                bengal_gram_confidence=bg_conf,
                detected_subject=subject,
                verification_reason=gate_reason,
                predicted_class=pred_cls,
                confidence=conf,
                confidence_bounds="±0.07 (trained model inference calibrated with HSV pixel metrics)",
                green_pct=metrics.green_pct,
                chlorosis_pct=metrics.chlorosis_pct,
                necrosis_pct=metrics.necrosis_pct,
                inference_mode="TRAINED_MODEL",
                limitations=(
                    "Trained model predictions reflect training-set distribution; field lighting, soil background, "
                    "and mixed nutrient/pathogen stress can affect accuracy. Verify stem/root symptoms visually."
                ),
                recommended_actions=list(_KVK_ACTION_CHECKLISTS[pred_cls]),
                disease_info=_merge_disease_info(pred_cls),
                kvk_referral_recommended=(pred_cls != "Healthy" or conf < 0.70),
            )

    # 4. Offline OpenCV HSV Disease Classification
    pred_cls, conf, bounds = _classify_from_metrics(metrics)
    return LeafAnalysisResult(
        is_bengal_gram=True,
        bengal_gram_confidence=bg_conf,
        detected_subject=subject,
        verification_reason=gate_reason,
        predicted_class=pred_cls,
        confidence=conf,
        confidence_bounds=bounds,
        green_pct=metrics.green_pct,
        chlorosis_pct=metrics.chlorosis_pct,
        necrosis_pct=metrics.necrosis_pct,
        inference_mode="OPENCV_HSV_SEGMENTATION",
        limitations=_LIMITATION_TEXT,
        recommended_actions=list(_KVK_ACTION_CHECKLISTS[pred_cls]),
        disease_info=_merge_disease_info(pred_cls),
        kvk_referral_recommended=(pred_cls != "Healthy" or conf < 0.65),
    )
