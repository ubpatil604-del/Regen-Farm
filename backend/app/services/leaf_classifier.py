"""Bengal Gram leaf & diagram verification + disease classifier (Gemini Vision hybrid + OpenCV HSV fallback)."""

from __future__ import annotations

import base64
import json
import logging
from dataclasses import dataclass, replace
from pathlib import Path
from typing import Any, Callable, Literal, Optional

import cv2
import httpx
import numpy as np
from pydantic import BaseModel, Field

from app.config import Settings, get_settings
from app.schemas.common import LeafClass, LeafDiagnosisLabel
from app.schemas.disease import DiseaseClinicalInfo, OrganicTreatmentProtocol
from app.services.organic_remedies import build_organic_protocol
from app.services.xai_heatmap import ComputedXAIResult, generate_xai_explanation

logger = logging.getLogger("rfin.leaf_classifier")

LEAF_CLASSES: tuple[LeafClass, ...] = (
    "Healthy",
    "Fusarium Wilt",
    "Ascochyta Blight",
    "Dry Root Rot",
    "Gram Pod Borer",
    "Phosphorus Deficiency",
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
        "Apply KVK Hulkoti organic foliar spray (Pseudomonas fluorescens 5 g/L or Neem oil 1500 ppm 3 ml/L or Wettable Sulphur 2.5 g/L) early morning.",
        "Mark affected plot clearly and do NOT save seed from blighted stands for next Rabi sowing.",
    ],
    "Dry Root Rot": [
        "Pull symptomatic plants gently to inspect the taproot for brittle shredded bark and minute black sclerotial specks.",
        "If borewell or farm-pond water is available, deliver one light protective irrigation pulse immediately to cool soil temperature and halt terminal drought.",
        "Spread sorghum/kharif straw mulch in inter-rows to lower black-soil surface cracking and moisture evaporation.",
        "Send collar/root specimen to KVK Hulkoti (Gadag) and plan 2 tonnes/acre enriched compost + cereal rotation before next Rabi.",
    ],
    "Gram Pod Borer": [
        "Install 4 Helicoverpa pheromone traps/acre and 10 T-shaped bird perches/acre immediately across the Bengal gram stand.",
        "Inspect flower buds and young green pods for circular entry holes and green/brown striped caterpillars.",
        "Spray Neem (NSKE 5% or Azadirachtin 1500 ppm @ 3 ml/L) or HaNPV (250 LE/acre) / Bt (1 g/L) during cool evening hours.",
        "Avoid synthetic pyrethroids; retain border marigold/coriander strips to protect natural parasitic wasps.",
    ],
    "Phosphorus Deficiency": [
        "Inspect older lower leaflets for purplish-reddish margin discoloration while stems remain firm (rules out Dry Root Rot).",
        "Apply Phosphate Solubilizing Bacteria (PSB @ 10 ml/L root drench or 2 kg/acre in 100 kg moist FYM) along moist rows.",
        "Deliver one light irrigation pulse if topsoil is dry at 30-45 DAS so roots can absorb diffused phosphorus.",
        "Pre-enrich next Rabi basal FYM with rock phosphate + PSB and bioprime seeds with Rhizobium + PSB (10 g/kg).",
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
    "Gram Pod Borer": DiseaseClinicalInfo(
        overview=(
            "Major pod-damaging lepidopteran pest (Helicoverpa armigera) in Gadag Bengal gram that skeletonizes young leaflets "
            "early and bores circular holes into developing pods, consuming seeds from outside while keeping half its body exposed."
        ),
        causal_agent="Helicoverpa armigera (Gram Pod Borer / ಕಡಲೆ ಕಾಯಿ ಕೊರಕ ಹುಳು).",
        symptoms=[
            "Circular neat holes bored into green Bengal gram pods with frass pellets nearby.",
            "Green, yellowish, or brownish caterpillars with pale lateral stripes feeding with head inside the pod.",
            "Scraped/skeletonized tender leaflets and chewed flower buds during vegetative-to-flowering transition.",
        ],
        favorable_conditions=(
            "Warm dry spells (25-32°C) during bud initiation and pod formation (45-80 DAS), especially with staggered sowing across neighboring plots."
        ),
        precautions=[
            "Do NOT spray broad-spectrum synthetic pyrethroids — they kill beneficial Ichneumonid wasps and trigger pest resurgence.",
            "Target larvae at 1st–2nd instar stage before they bore deep inside pods.",
        ],
        preventive_measures=[
            "Install 4 pheromone traps/acre and 10 bird perches/acre from 35 DAS onward.",
            "Sow marigold or coriander border trap strips and execute deep summer ploughing after harvest to destroy resting pupae.",
        ],
        related_risks=[
            "Ascochyta Blight pod blotches (sunken dark fungal spots without circular larval bore holes).",
        ],
        recovery_outlook="Prompt NSKE 5% + HaNPV/Bt bio-spray at early larval stages protects 80-90% of remaining developing pods.",
    ),
    "Phosphorus Deficiency": DiseaseClinicalInfo(
        overview=(
            "Macronutrient deficiency (Phosphorus) common in Gadag's high-pH calcareous black soils (pH > 7.8) and dryland plots, "
            "causing stunted root/nodule growth and purplish-reddish tinting on older lower Bengal gram leaflets."
        ),
        causal_agent="Abiotic Phosphorus (P) lockup / low soil available P2O5 (< 11 kg/ha) or dry topsoil limiting diffusion.",
        symptoms=[
            "Purplish, reddish-bronze, or dark dull-green tinting starting along margins of older lower leaves.",
            "Stunted shoot branching, delayed flowering, and sparse Rhizobium root nodules.",
            "Firm, intact taproot bark (unlike Dry Root Rot or Fusarium Wilt).",
        ],
        favorable_conditions=(
            "Calcareous Vertisols (pH > 7.8) binding P as calcium phosphate, cool early Rabi mornings, or moisture-stressed topsoil."
        ),
        precautions=[
            "Do NOT confuse purplish phosphorus-deficient lower leaves with fungal Dry Root Rot — check taproot firmness first.",
            "Avoid broadcasting raw phosphorus on dry soil surface without moisture or organic matter.",
        ],
        preventive_measures=[
            "Co-compost FYM with rock phosphate and PSB for 21 days prior to sowing.",
            "Bioprime Bengal gram seeds with Rhizobium + PSB (10 g/kg) and maintain dust mulch.",
        ],
        related_risks=[
            "Calcareous Iron Chlorosis (causes pale yellow young top leaves, whereas P deficiency shows purple older bottom leaves).",
        ],
        recovery_outlook="PSB + moist FYM drench paired with light protective moisture restores active branching and pod set within 10-14 days.",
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
    "Offline OpenCV analysis isolates the foreground leaf from surrounding backgrounds, checks pinnate "
    "compound leaflet morphology, and measures green/chlorotic/necrotic lesion patterns. Without a configured "
    "GEMINI_API_KEY Vision model or trained local classifier, visually similar fine compound species (e.g. neem "
    "or wild vetches) cannot be separated genetically; always verify internal stem vascular browning or taproot "
    "bark before applying soil drenches."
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
    stage1_model: Optional[str] = None
    stage2_model: Optional[str] = None
    plant_part: Optional[str] = None
    plant_part_confidence: Optional[float] = None
    plant_part_probabilities: Optional[dict[str, float]] = None
    xai_result: Optional[ComputedXAIResult] = None
    organic_protocol_en: Optional[OrganicTreatmentProtocol] = None
    organic_protocol_kn: Optional[OrganicTreatmentProtocol] = None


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
    silhouette_solidity: float
    compactness: float
    open_leaflet_count: int
    dt_peak_count: int
    effective_top_share: float
    median_leaflet_ar: float
    median_rect_extent: float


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
    """Isolate foreground foliage/lesions from background and extract HSV + pinnate morphology."""
    import math

    hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV)
    _, g_ch, r_ch = cv2.split(bgr)
    h_ch = hsv[:, :, 0]
    s_ch = hsv[:, :, 1]
    v_ch = hsv[:, :, 2]

    height, width = bgr.shape[:2]
    total_px = int(height * width)

    # Exclude uniform studio/paper/desk/soil perimeter background when borders share consistent color
    pad = max(4, min(10, min(height, width) // 25))
    border_pixels = np.concatenate(
        [
            bgr[:pad, :, :].reshape(-1, 3),
            bgr[-pad:, :, :].reshape(-1, 3),
            bgr[:, :pad, :].reshape(-1, 3),
            bgr[:, -pad:, :].reshape(-1, 3),
        ],
        axis=0,
    )
    bg_bgr = np.median(border_pixels, axis=0)
    border_spread = float(
        np.percentile(
            np.linalg.norm(border_pixels.astype(np.float32) - bg_bgr.astype(np.float32), axis=1),
            75,
        )
    )
    if border_spread < 26.0:
        dist_bg = np.linalg.norm(bgr.astype(np.float32) - bg_bgr.astype(np.float32), axis=2)
        fg_bg_mask = dist_bg > 24.0
    else:
        fg_bg_mask = np.ones((height, width), dtype=bool)

    # Exclude stark white paper/sky backdrop and pure black shadows
    non_white = ~((s_ch < 25) & (v_ch > 185))
    non_black = v_ch >= 18
    roi = non_white & non_black & fg_bg_mask
    roi_px = int(np.count_nonzero(roi))

    # 1. Healthy Green: H in [34, 95], green channel dominant
    green_mask = roi & (h_ch >= 34) & (h_ch <= 95) & (s_ch >= 24) & (v_ch >= 28) & (g_ch >= r_ch)

    # 2. Yellow Chlorosis: H in [18, 33], yellow/pale-yellow foliage
    chlorosis_mask = (
        roi
        & (~green_mask)
        & (h_ch >= 18)
        & (h_ch <= 33)
        & (s_ch >= 34)
        & (v_ch >= 60)
    )

    # 3. Brown / Straw / Dark Necrosis: red-brown & dry straw lesions
    brown_hue = (h_ch <= 17) | (h_ch >= 165)
    dark_lesion = (v_ch <= 85) & (s_ch >= 20)
    necrosis_mask = (
        roi
        & (~green_mask)
        & (~chlorosis_mask)
        & ((brown_hue & (s_ch >= 26) & (v_ch <= 215)) | dark_lesion)
    )

    # 4. Non-plant artificial / blue / magenta / bright-red / gray surface pixels inside ROI
    blue_cyan = roi & (h_ch >= 96) & (h_ch <= 135) & (s_ch >= 35)
    violet_magenta = roi & (h_ch >= 136) & (h_ch <= 168) & (s_ch >= 35)
    bright_red_pink = roi & ((h_ch <= 10) | (h_ch >= 169)) & (v_ch > 165) & (s_ch >= 45)
    neutral_gray = roi & (s_ch < 28)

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
            silhouette_solidity=0.0,
            compactness=0.0,
            open_leaflet_count=0,
            dt_peak_count=0,
            effective_top_share=1.0,
            median_leaflet_ar=0.0,
            median_rect_extent=0.0,
        )

    green_pct = round(100.0 * green_px / diag_total, 2)
    chlorosis_pct = round(100.0 * chlorosis_px / diag_total, 2)
    necrosis_pct = round(max(0.0, 100.0 - green_pct - chlorosis_pct), 2)

    num_labels, _, stats, _ = cv2.connectedComponentsWithStats(
        necrosis_mask.astype(np.uint8),
        connectivity=8,
    )
    min_blob_area = max(6, int(total_px * 0.0003))
    spot_count = 0
    for label_idx in range(1, num_labels):
        if int(stats[label_idx, cv2.CC_STAT_AREA]) >= min_blob_area:
            spot_count += 1

    # Compound leaflet morphology analysis on cleaned & hole-filled foreground plant mask
    plant_mask = (green_mask | chlorosis_mask | necrosis_mask).astype(np.uint8)
    k_small = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))
    clean_mask = cv2.morphologyEx(plant_mask, cv2.MORPH_OPEN, k_small)
    ext_contours, _ = cv2.findContours(clean_mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)

    if ext_contours:
        # Fill internal holes so spotted broad leaves cannot pose as multi-leaflet sprigs
        filled_mask = np.zeros_like(clean_mask)
        cv2.drawContours(filled_mask, ext_contours, -1, 1, thickness=cv2.FILLED)

        all_pts = np.vstack(ext_contours)
        hull = cv2.convexHull(all_pts)
        hull_area = max(1.0, cv2.contourArea(hull))
        tot_area = sum(cv2.contourArea(c) for c in ext_contours)
        tot_perim = sum(cv2.arcLength(c, True) for c in ext_contours)
        silhouette_solidity = round(tot_area / hull_area, 4)
        compactness = round((tot_perim ** 2) / max(1.0, 4.0 * math.pi * tot_area), 2)

        dist_tf = cv2.distanceTransform(filled_mask, cv2.DIST_L2, 5)
        nz_dist = dist_tf[filled_mask > 0]
        p85_radius = float(np.percentile(nz_dist, 85)) if nz_dist.size else 4.0
        stem_r = max(3, min(15, int(round(p85_radius * 0.90))))
        if stem_r % 2 == 0:
            stem_r += 1
        k_stem = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (stem_r, stem_r))
        opened = cv2.morphologyEx(filled_mask, cv2.MORPH_OPEN, k_stem)

        max_dt = float(np.max(dist_tf)) if dist_tf.size else 0.0
        dt_thresh = (dist_tf > max(1.8, max_dt * 0.38)).astype(np.uint8)
        n_dt, _, dt_stats, _ = cv2.connectedComponentsWithStats(dt_thresh, connectivity=8)
        min_dt_area = max(4, int(diag_total * 0.002))
        dt_areas = sorted(
            (
                int(dt_stats[i, cv2.CC_STAT_AREA])
                for i in range(1, n_dt)
                if int(dt_stats[i, cv2.CC_STAT_AREA]) >= min_dt_area
            ),
            reverse=True,
        )
        dt_peak_count = len(dt_areas)
        top_dt_share = (dt_areas[0] / max(1, sum(dt_areas))) if dt_areas else 1.0

        leaf_contours, _ = cv2.findContours(opened, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        min_leaf_px = max(20, int(diag_total * 0.01))
        leaf_areas: list[float] = []
        rot_ars: list[float] = []
        rect_extents: list[float] = []
        for c in leaf_contours:
            area_c = cv2.contourArea(c)
            if area_c < min_leaf_px:
                continue
            leaf_areas.append(area_c)
            rect = cv2.minAreaRect(c)
            rw, rh = rect[1]
            if rw > 0 and rh > 0:
                rot_ars.append(max(rw, rh) / min(rw, rh))
            _, _, bw, bh = cv2.boundingRect(c)
            rect_extents.append(area_c / max(1.0, bw * bh))

        leaf_areas.sort(reverse=True)
        open_leaflet_count = len(leaf_areas)
        top_open_share = (leaf_areas[0] / max(1.0, float(diag_total))) if leaf_areas else 1.0
        effective_top_share = round(top_dt_share if dt_peak_count >= 7 else top_open_share, 4)
        median_leaflet_ar = round(float(np.median(rot_ars)) if rot_ars else 0.0, 3)
        median_rect_extent = round(float(np.median(rect_extents)) if rect_extents else 0.0, 3)
    else:
        silhouette_solidity = 0.0
        compactness = 0.0
        open_leaflet_count = 0
        dt_peak_count = 0
        effective_top_share = 1.0
        median_leaflet_ar = 0.0
        median_rect_extent = 0.0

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
        silhouette_solidity=silhouette_solidity,
        compactness=compactness,
        open_leaflet_count=open_leaflet_count,
        dt_peak_count=dt_peak_count,
        effective_top_share=effective_top_share,
        median_leaflet_ar=median_leaflet_ar,
        median_rect_extent=median_rect_extent,
    )


def _evaluate_offline_bengalgram_gate(metrics: _SegmentedMetrics) -> tuple[bool, float, str, str]:
    """Verify foreground pinnate compound leaflet geometry before accepting offline leaf images."""
    if metrics.diag_total_px == 0 or metrics.plant_coverage_pct < 3.0:
        return (
            False,
            0.08,
            "Blank, monochrome, or uniform background scene",
            "No distinct plant leaflets separated from background. Upload a clear Bengal gram compound-leaf photo or diagram.",
        )

    if metrics.non_plant_ratio_of_roi >= 0.25:
        return (
            False,
            0.12,
            "Non-foliage blue/magenta/bright-red object",
            "Dominant non-foliage colors exceed plant spectrum. Upload an actual Bengal gram leaf or botanical diagram.",
        )

    if metrics.plant_ratio_of_roi < 0.42 or (
        metrics.plant_ratio_of_roi < 0.58 and metrics.neutral_ratio_of_roi > 0.40
    ):
        return (
            False,
            0.16,
            "Mixed non-plant scene / insufficient foliage clarity",
            "Foreground contains mostly gray/neutral/non-foliage background instead of clear chickpea leaflets.",
        )

    if metrics.compactness > 120.0:
        return (
            False,
            0.15,
            "Unsegmented grass lawn / dense canopy texture",
            "Image shows dense continuous green texture rather than distinct Bengal gram compound leaflets.",
        )

    if metrics.median_rect_extent >= 0.84 and metrics.dt_peak_count < 6:
        return (
            False,
            0.14,
            "Green UI graphic, bar chart, or rectangular shapes",
            "Rectangular block geometry detected rather than organic oval plant leaflets.",
        )

    leaflet_n = max(metrics.open_leaflet_count, metrics.dt_peak_count)
    if (
        metrics.silhouette_solidity > 0.72
        or (metrics.open_leaflet_count < 6 and metrics.dt_peak_count < 6)
        or metrics.effective_top_share > 0.28
        or metrics.compactness < 10.0
    ):
        if leaflet_n <= 1 or metrics.effective_top_share >= 0.65:
            detected_desc = "Single broad leaf or grass blade (non-chickpea crop)"
        elif leaflet_n == 3:
            detected_desc = "Trifoliate broad crop leaf (e.g. soybean / green gram / tur)"
        elif leaflet_n in (4, 5):
            detected_desc = f"{leaflet_n}-leaflet broad compound crop leaf (e.g. groundnut / tomato)"
        else:
            detected_desc = f"Irregular fused foliage cluster ({leaflet_n} regions)"

        return (
            False,
            0.19,
            detected_desc,
            (
                f"Rejected: measured {leaflet_n} discrete leaf regions (solidity {metrics.silhouette_solidity:.2f}). "
                "Bengal gram leaves have 7-17 small separate oval leaflets along a central stem."
            ),
        )

    if metrics.median_leaflet_ar > 2.75 or metrics.median_leaflet_ar < 1.05:
        return (
            False,
            0.22,
            "Narrow lanceolate compound leaf (e.g. neem / curry leaf / cereal)",
            (
                f"Leaflet length-to-width ratio ({metrics.median_leaflet_ar:.2f}) falls outside "
                "Bengal gram's oval-oblong leaflet proportions (1.2-2.6)."
            ),
        )

    bg_conf = min(0.86, round(0.62 + min(leaflet_n, 14) * 0.015, 4))
    return (
        True,
        bg_conf,
        f"Pinnate compound leaf structure ({leaflet_n} oval leaflets)",
        (
            f"Offline shape check matched {leaflet_n} oval compound leaflets "
            f"(aspect {metrics.median_leaflet_ar:.2f}, solidity {metrics.silhouette_solidity:.2f}). "
            "Enable GEMINI_API_KEY in backend/.env for AI botanical species confirmation."
        ),
    )


def _classify_from_metrics(metrics: _SegmentedMetrics) -> tuple[LeafClass, float, str]:
    green_pct = metrics.green_pct
    chlorosis_pct = metrics.chlorosis_pct
    necrosis_pct = metrics.necrosis_pct
    spot_count = metrics.spot_count

    if green_pct >= 68.0 and chlorosis_pct < 18.0 and necrosis_pct < 6.0 and spot_count <= 1:
        conf = min(0.88, 0.72 + (green_pct - 68.0) * 0.005)
        return (
            "Healthy",
            round(conf, 4),
            "±0.09 (dominant green compound leaflets; inspect lower foliage underside periodically)",
        )

    if necrosis_pct >= 45.0 or (necrosis_pct >= 32.0 and green_pct < 35.0):
        conf = min(0.85, 0.66 + (necrosis_pct - 32.0) * 0.003)
        return (
            "Dry Root Rot",
            round(conf, 4),
            "±0.11 (widespread straw/brown desiccation; inspect taproot bark and black sclerotia)",
        )

    if chlorosis_pct >= 20.0 and chlorosis_pct >= necrosis_pct * 1.1:
        conf = min(0.84, 0.64 + (chlorosis_pct - 20.0) * 0.003)
        return (
            "Fusarium Wilt",
            round(conf, 4),
            "±0.12 (systemic yellowing overlaps calcareous Fe chlorosis; split stem lengthwise)",
        )

    if spot_count >= 2 and necrosis_pct >= 3.5:
        conf = min(0.83, 0.63 + min(spot_count, 10) * 0.015 + necrosis_pct * 0.002)
        return (
            "Ascochyta Blight",
            round(conf, 4),
            "±0.11 (focal necrotic lesions across green foliage; verify black pycnidia specks)",
        )

    if chlorosis_pct >= necrosis_pct:
        return (
            "Fusarium Wilt",
            0.58,
            "±0.15 (borderline yellowing; confirm vascular discoloration or Fe deficiency)",
        )
    return (
        "Ascochyta Blight",
        0.56,
        "±0.15 (borderline necrotic spotting; inspect stems and pods closely)",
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
        "'Healthy', 'Fusarium Wilt', 'Ascochyta Blight', 'Dry Root Rot', 'Gram Pod Borer', or 'Phosphorus Deficiency'. "
        "If is_bengal_gram is false, set predicted_class strictly to 'Not Bengal Gram'.\n\n"
        "Return ONLY valid JSON matching this schema:\n"
        "{\n"
        '  "is_bengal_gram": boolean,\n'
        '  "bengal_gram_confidence": number (0.0 to 1.0),\n'
        '  "detected_subject": "concise factual description of what is visible",\n'
        '  "verification_reason": "why it passed or failed Bengal gram verification",\n'
        '  "predicted_class": "Healthy" | "Fusarium Wilt" | "Ascochyta Blight" | "Dry Root Rot" | "Gram Pod Borer" | "Phosphorus Deficiency" | "Not Bengal Gram",\n'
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


import io as _io
import json as _json
from functools import lru_cache as _lru_cache
from PIL import Image as _PilImage, ImageOps as _PilImageOps

_ONNX_BACKBONE_LABEL = "MobileNetV2 (ONNX)"
_STAGE1_MODEL_FILENAME = "stage1_bengalgram_classifier.onnx"
_STAGE2_MODEL_FILENAME = "stage2_bengalgram_subclass_classifier.onnx"
_STAGE3_MODEL_FILENAME = "stage3_disease_classifier.onnx"
_STAGE1_META_FILENAME = "stage1_metadata.json"
_STAGE2_META_FILENAME = "stage2_metadata.json"
_STAGE3_META_FILENAME = "stage3_metadata.json"

_STAGE2_PART_LABELS: dict[str, str] = {
    "emergence": "Seedling Emergence",
    "flowers": "Flowering Stage",
    "leaves": "Compound Foliage / Leaves",
    "pods": "Pod Development",
    "stems": "Stem & Branching",
    "whole_plant": "Whole Crop Canopy",
}


def _bundle_cache_version(model_file: Path) -> int:
    """Combine model and companion metadata mtimes so threshold/calibration edits reload cleanly."""
    meta_name = (
        _STAGE1_META_FILENAME
        if model_file.name == _STAGE1_MODEL_FILENAME
        else _STAGE2_META_FILENAME
        if model_file.name == _STAGE2_MODEL_FILENAME
        else _STAGE3_META_FILENAME
        if model_file.name == _STAGE3_MODEL_FILENAME
        else f"{model_file.stem}_metadata.json"
    )
    meta_path = model_file.parent / meta_name
    model_mtime = model_file.stat().st_mtime_ns
    meta_mtime = meta_path.stat().st_mtime_ns if meta_path.is_file() else 0
    return max(model_mtime, meta_mtime) ^ (meta_mtime & 0xFFFF)


@_lru_cache(maxsize=4)
def _load_onnx_bundle(model_path_str: str, _mtime_ns: int) -> tuple[Any, dict[str, Any]]:
    """Load cached ONNX Runtime CPU session and companion metadata JSON."""
    import onnxruntime as ort  # type: ignore

    model_file = Path(model_path_str)
    session = ort.InferenceSession(str(model_file), providers=["CPUExecutionProvider"])
    meta_name = (
        _STAGE1_META_FILENAME
        if model_file.name == _STAGE1_MODEL_FILENAME
        else _STAGE2_META_FILENAME
        if model_file.name == _STAGE2_MODEL_FILENAME
        else _STAGE3_META_FILENAME
        if model_file.name == _STAGE3_MODEL_FILENAME
        else f"{model_file.stem}_metadata.json"
    )
    meta_path = model_file.parent / meta_name
    meta: dict[str, Any] = {}
    if meta_path.is_file():
        try:
            meta = _json.loads(meta_path.read_text(encoding="utf-8"))
        except Exception as exc:
            logger.warning("Could not parse metadata %s: %s", meta_path.name, exc)
    return session, meta


def _preprocess_onnx_tensor(
    image_bytes: bytes,
    bgr: np.ndarray,
    size_hw: tuple[int, int] = (224, 224),
) -> np.ndarray:
    """Match training torchvision preprocessing: EXIF-transposed RGB bilinear [0,1] NCHW."""
    h, w = size_hw
    try:
        with _PilImage.open(_io.BytesIO(image_bytes)) as im:
            rgb_im = _PilImageOps.exif_transpose(im).convert("RGB").resize(
                (w, h), _PilImage.BILINEAR
            )
            arr = np.asarray(rgb_im, dtype=np.float32) / 255.0
    except Exception:
        arr = cv2.cvtColor(cv2.resize(bgr, (w, h)), cv2.COLOR_BGR2RGB).astype(np.float32) / 255.0
    return np.transpose(arr, (2, 0, 1))[None, ...]


def _is_synthetic_diagram(bgr: np.ndarray) -> bool:
    """Detect flat low-noise solid-background digital botanical diagrams vs real photos."""
    h, w = bgr.shape[:2]
    b = max(4, min(h, w) // 16)
    border = np.concatenate(
        [
            bgr[:b, :].reshape(-1, 3),
            bgr[-b:, :].reshape(-1, 3),
            bgr[:, :b].reshape(-1, 3),
            bgr[:, -b:].reshape(-1, 3),
        ],
        axis=0,
    )
    med = np.median(border, axis=0)
    if int(np.max(med) - np.min(med)) > 75:
        return False
    diff = np.max(np.abs(bgr.astype(np.int16) - med.astype(np.int16)), axis=2)
    flat_ratio = float(np.mean(diff <= 3))
    grad = np.abs(np.diff(bgr.astype(np.int16), axis=1))
    zero_grad = float(np.mean(np.max(grad, axis=2) <= 2))
    return flat_ratio >= 0.48 and zero_grad >= 0.48


def _softmax(logits: np.ndarray) -> np.ndarray:
    shifted = logits - np.max(logits)
    exp = np.exp(shifted)
    return exp / np.sum(exp)


def _run_two_stage_onnx(
    image_bytes: bytes,
    bgr: np.ndarray,
    stage1_path: Path,
) -> Optional[dict[str, Any]]:
    """Run Stage 1 crop gate MobileNetV2 ONNX and, if Bengal gram, Stage 2 subclass ONNX."""
    try:
        s1_session, s1_meta = _load_onnx_bundle(str(stage1_path), _bundle_cache_version(stage1_path))
        input_meta = s1_session.get_inputs()[0]
        shape = input_meta.shape
        h = shape[2] if len(shape) == 4 and isinstance(shape[2], int) else 224
        w = shape[3] if len(shape) == 4 and isinstance(shape[3], int) else 224

        tensor = _preprocess_onnx_tensor(image_bytes, bgr, (h, w))
        logits1 = np.asarray(s1_session.run(None, {input_meta.name: tensor})[0]).reshape(-1)
        if logits1.size != 2:
            return None

        probs1 = _softmax(logits1)
        classes1 = list(s1_meta.get("classes") or ["non_bengalgram", "bengalgram"])
        bg_idx = classes1.index("bengalgram") if "bengalgram" in classes1 else 1
        nb_idx = 1 - bg_idx
        p_bg = float(probs1[bg_idx])
        p_non_bg = float(probs1[nb_idx])
        threshold = float(s1_meta.get("decision_threshold", 0.78))
        borderline_below = float(s1_meta.get("borderline_gemini_verify_below", 0.88))
        is_bg = p_bg >= threshold

        plant_part: Optional[str] = None
        plant_part_conf: Optional[float] = None
        plant_part_probs: dict[str, float] = {}
        stage2_loaded = False

        stage2_path = stage1_path.parent / _STAGE2_MODEL_FILENAME
        if is_bg and stage2_path.is_file():
            s2_session, s2_meta = _load_onnx_bundle(str(stage2_path), _bundle_cache_version(stage2_path))
            s2_in = s2_session.get_inputs()[0]
            logits2 = np.asarray(s2_session.run(None, {s2_in.name: tensor})[0]).reshape(-1)
            probs2 = _softmax(logits2)
            classes2 = list(
                s2_meta.get("classes")
                or ["emergence", "flowers", "leaves", "pods", "stems", "whole_plant"]
            )
            if logits2.size == len(classes2):
                top_idx = int(np.argmax(probs2))
                plant_part = classes2[top_idx]
                plant_part_conf = round(float(probs2[top_idx]), 4)
                plant_part_probs = {
                    cls_name: round(float(prob), 4) for cls_name, prob in zip(classes2, probs2)
                }
                stage2_loaded = True

        return {
            "is_bengalgram": is_bg,
            "p_bengalgram": round(p_bg, 4),
            "p_non_bengalgram": round(p_non_bg, 4),
            "threshold": round(threshold, 4),
            "borderline_gemini_verify_below": round(borderline_below, 4),
            "plant_part": plant_part,
            "plant_part_confidence": plant_part_conf,
            "plant_part_probabilities": plant_part_probs,
            "stage2_loaded": stage2_loaded,
        }
    except Exception as exc:
        logger.warning(
            "Two-stage ONNX inference failed on %s (%s); falling back.",
            stage1_path.name,
            exc,
        )
        return None


def _try_stage3_disease_onnx(
    image_bytes: bytes,
    bgr: np.ndarray,
    models_dir: Path,
) -> Optional[tuple[LeafClass, float, str]]:
    """Run optional Stage-3 Bengal gram disease/pest ONNX classifier if trained and present."""
    s3_path = models_dir / _STAGE3_MODEL_FILENAME
    if not s3_path.is_file():
        return None
    try:
        s3_sess, s3_meta = _load_onnx_bundle(str(s3_path), _bundle_cache_version(s3_path))
        classes = s3_meta.get("classes") or []
        if not classes:
            return None
        size_hw = tuple(s3_meta.get("preprocessing", {}).get("image_size") or [224, 224])
        tensor = _preprocess_onnx_tensor(image_bytes, bgr, (int(size_hw[0]), int(size_hw[1])))
        input_name = s3_sess.get_inputs()[0].name
        logits = np.asarray(s3_sess.run(None, {input_name: tensor})[0]).reshape(-1)
        temperature = max(1.0, float(s3_meta.get("temperature", 2.2)))
        max_conf = min(0.96, max(0.60, float(s3_meta.get("max_displayed_confidence", 0.95))))
        probs = _softmax(logits / temperature)
        idx = int(np.argmax(probs))
        if idx >= len(classes):
            return None
        label = str(classes[idx])
        if label not in LEAF_CLASSES:
            return None
        raw_top = float(probs[idx])
        threshold = float(s3_meta.get("decision_threshold", 0.55))
        if raw_top < threshold:
            return None
        conf = round(min(max_conf, raw_top), 4)
        summary = ", ".join(
            f"{classes[i]}={round(float(probs[i]) * 100, 1)}%"
            for i in range(min(len(classes), len(probs)))
        )
        return (
            label,  # type: ignore[return-value]
            conf,
            f"MobileNetV2 Stage 3 disease ONNX (calibrated T={temperature:.1f}, cap={int(max_conf * 100)}%: {summary})",
        )
    except Exception as exc:
        logger.warning("Stage 3 disease ONNX inference failed: %s", exc)
        return None


def _try_stage2_part_onnx(
    image_bytes: bytes,
    bgr: np.ndarray,
    models_dir: Path,
) -> Optional[tuple[str, float, dict[str, float]]]:
    """Run Stage-2 Bengal gram plant-part ONNX classifier when Stage 1 is absent."""
    s2_path = models_dir / _STAGE2_MODEL_FILENAME
    if not s2_path.is_file():
        return None
    try:
        s2_sess, s2_meta = _load_onnx_bundle(str(s2_path), _bundle_cache_version(s2_path))
        classes = list(s2_meta.get("classes") or [])
        if not classes:
            return None
        size_hw = tuple(s2_meta.get("preprocessing", {}).get("image_size") or [224, 224])
        tensor = _preprocess_onnx_tensor(image_bytes, bgr, (int(size_hw[0]), int(size_hw[1])))
        input_name = s2_sess.get_inputs()[0].name
        logits = np.asarray(s2_sess.run(None, {input_name: tensor})[0]).reshape(-1)
        if logits.size != len(classes):
            return None
        probs = _softmax(logits)
        top_idx = int(np.argmax(probs))
        return (
            classes[top_idx],
            round(float(probs[top_idx]), 4),
            {cls_name: round(float(prob), 4) for cls_name, prob in zip(classes, probs)},
        )
    except Exception as exc:
        logger.warning("Stage 2 plant-part ONNX inference failed: %s", exc)
        return None


def _try_trained_model_inference(
    bgr: np.ndarray,
    model_path: Path,
) -> Optional[tuple[LeafClass, float]]:
    """Run optional single-stage trained disease model (.onnx/.pkl) if compatible."""
    suffix = model_path.suffix.lower()
    try:
        if suffix == ".onnx" and model_path.name not in (
            _STAGE1_MODEL_FILENAME,
            _STAGE2_MODEL_FILENAME,
            _STAGE3_MODEL_FILENAME,
        ):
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
                probs = _softmax(logits)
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
    """Verify Bengal Gram subject eligibility, screen foliar disease, and attach XAI & organic protocols."""
    cfg = settings or get_settings()
    bgr = _decode_image_bgr(image_bytes)
    result = _classify_leaf_core(
        image_bytes=image_bytes,
        bgr=bgr,
        model_path=model_path,
        content_type=content_type,
        cfg=cfg,
    )
    if not result.is_bengal_gram or result.predicted_class == "Not Bengal Gram":
        return result

    xai_result = generate_xai_explanation(
        bgr=bgr,
        predicted_class=result.predicted_class,
        green_pct=result.green_pct,
        chlorosis_pct=result.chlorosis_pct,
        necrosis_pct=result.necrosis_pct,
        model_path=model_path,
    )
    organic_en = build_organic_protocol(result.predicted_class, lang="en")
    organic_kn = build_organic_protocol(result.predicted_class, lang="kn")
    return replace(
        result,
        xai_result=xai_result,
        organic_protocol_en=organic_en,
        organic_protocol_kn=organic_kn,
    )


def _classify_leaf_core(
    image_bytes: bytes,
    bgr: np.ndarray,
    model_path: Optional[Path],
    content_type: str,
    cfg: Settings,
) -> LeafAnalysisResult:
    """Internal Bengal Gram crop gate, Stage 2 plant-part routing, and disease classification."""
    metrics = _segment_leaf_hsv(bgr)
    models_dir = (
        model_path.parent
        if model_path is not None
        else Path(__file__).resolve().parent.parent.parent / "models"
    )

    # 0. Two-Stage MobileNetV2 ONNX Pipeline (Stage 1 crop gate -> Stage 2 subclass -> foliar screening)
    if (
        model_path is not None
        and model_path.exists()
        and model_path.name == _STAGE1_MODEL_FILENAME
    ):
        onnx_out = _run_two_stage_onnx(image_bytes, bgr, model_path)
        if onnx_out is not None:
            p_bg = float(onnx_out["p_bengalgram"])
            p_non_bg = float(onnx_out["p_non_bengalgram"])
            threshold = float(onnx_out["threshold"])

            if onnx_out["is_bengalgram"]:
                borderline_below = float(onnx_out.get("borderline_gemini_verify_below", 0.88))
                if p_bg < borderline_below and cfg.has_gemini_key:
                    verify_out = _try_gemini_vision_classification(image_bytes, bgr, content_type, cfg)
                    if verify_out is not None and not verify_out.is_bengal_gram:
                        reject_reason = (
                            f"Secondary species verification rejected this upload "
                            f"({verify_out.detected_subject}): {verify_out.verification_reason} "
                            f"[Stage 1 was borderline at {round(p_bg * 100, 1)}% < {round(borderline_below * 100, 1)}%]"
                        )
                        return LeafAnalysisResult(
                            is_bengal_gram=False,
                            bengal_gram_confidence=round(min(p_bg, verify_out.bengal_gram_confidence), 4),
                            detected_subject=verify_out.detected_subject,
                            verification_reason=reject_reason,
                            stage1_model=f"{_ONNX_BACKBONE_LABEL} + Gemini Species Check",
                            stage2_model=None,
                            plant_part=None,
                            plant_part_confidence=None,
                            plant_part_probabilities={},
                            predicted_class="Not Bengal Gram",
                            confidence=round(max(0.78, 1.0 - verify_out.bengal_gram_confidence), 4),
                            confidence_bounds=(
                                f"Borderline Stage 1 ({round(p_bg * 100, 1)}%) verified and rejected by "
                                "Gemini Vision species gate"
                            ),
                            green_pct=metrics.green_pct,
                            chlorosis_pct=metrics.chlorosis_pct,
                            necrosis_pct=metrics.necrosis_pct,
                            inference_mode="GEMINI_VISION_HYBRID",
                            limitations=(
                                "Stage 1 was uncertain for this crop image, and secondary species verification "
                                "confirmed it is not Bengal gram (Cicer arietinum). Disease screening was skipped."
                            ),
                            recommended_actions=list(_KVK_ACTION_CHECKLISTS["Not Bengal Gram"]),
                            disease_info=_merge_disease_info(
                                "Not Bengal Gram",
                                observed_symptoms=[reject_reason],
                                extra_precautions=verify_out.specific_precautions,
                            ),
                            kvk_referral_recommended=False,
                        )

                part = onnx_out["plant_part"]
                part_conf = onnx_out["plant_part_confidence"]
                part_probs = dict(onnx_out["plant_part_probabilities"] or {})
                stage2_name = _ONNX_BACKBONE_LABEL if onnx_out["stage2_loaded"] else None
                part_label = _STAGE2_PART_LABELS.get(part or "", "Foliage / Crop Specimen")
                subject_str = f"Bengal Gram (Cicer arietinum) — {part_label}"
                reason_str = (
                    f"Confirmed by MobileNetV2 Stage 1 ({round(p_bg * 100, 1)}% >= "
                    f"{round(threshold * 100, 1)}% threshold)"
                )
                if part and part_conf is not None:
                    reason_str += (
                        f"; Stage 2 classified plant part as {part_label} "
                        f"({round(part_conf * 100, 1)}%)."
                    )

                s3_result = _try_stage3_disease_onnx(image_bytes, bgr, models_dir)
                if s3_result is not None:
                    s3_cls, s3_conf, s3_bounds = s3_result
                    return LeafAnalysisResult(
                        is_bengal_gram=True,
                        bengal_gram_confidence=p_bg,
                        detected_subject=subject_str,
                        verification_reason=reason_str,
                        stage1_model=_ONNX_BACKBONE_LABEL,
                        stage2_model=stage2_name,
                        plant_part=part,
                        plant_part_confidence=part_conf,
                        plant_part_probabilities=part_probs,
                        predicted_class=s3_cls,
                        confidence=s3_conf,
                        confidence_bounds=s3_bounds,
                        green_pct=metrics.green_pct,
                        chlorosis_pct=metrics.chlorosis_pct,
                        necrosis_pct=metrics.necrosis_pct,
                        inference_mode="TRAINED_MODEL",
                        limitations=(
                            "Stage 1/2/3 MobileNetV2 ONNX models verified Bengal gram species, plant part, and disease/pest class. "
                            "Physically inspect lower stems/taproots or pod interiors to confirm before field intervention."
                        ),
                        recommended_actions=list(_KVK_ACTION_CHECKLISTS[s3_cls]),
                        disease_info=_merge_disease_info(s3_cls),
                        kvk_referral_recommended=(s3_cls != "Healthy" or s3_conf < 0.72),
                    )

                gemini_out = _try_gemini_vision_classification(image_bytes, bgr, content_type, cfg)
                if gemini_out is not None and gemini_out.is_bengal_gram:
                    pred_class = gemini_out.predicted_class
                    conf = round(gemini_out.disease_confidence, 4)
                    info = _merge_disease_info(
                        pred_class,
                        observed_symptoms=gemini_out.visual_symptoms_observed,
                        extra_precautions=gemini_out.specific_precautions,
                    )
                    return LeafAnalysisResult(
                        is_bengal_gram=True,
                        bengal_gram_confidence=p_bg,
                        detected_subject=subject_str,
                        verification_reason=reason_str,
                        stage1_model=_ONNX_BACKBONE_LABEL,
                        stage2_model=stage2_name,
                        plant_part=part,
                        plant_part_confidence=part_conf,
                        plant_part_probabilities=part_probs,
                        predicted_class=pred_class,
                        confidence=conf,
                        confidence_bounds="MobileNetV2 Stage 1/2 + Gemini Vision foliar screening",
                        green_pct=metrics.green_pct,
                        chlorosis_pct=metrics.chlorosis_pct,
                        necrosis_pct=metrics.necrosis_pct,
                        inference_mode="GEMINI_VISION_HYBRID",
                        limitations=(
                            "MobileNetV2 Stage 1/2 verified crop species and plant part, paired with Gemini Vision "
                            "and OpenCV HSV tissue percentages. Physically split collar stems/roots to confirm wilt vs root rot."
                        ),
                        recommended_actions=list(_KVK_ACTION_CHECKLISTS[pred_class]),
                        disease_info=info,
                        kvk_referral_recommended=(pred_class != "Healthy" or conf < 0.72),
                    )

                pred_cls, conf, bounds = _classify_from_metrics(metrics)
                return LeafAnalysisResult(
                    is_bengal_gram=True,
                    bengal_gram_confidence=p_bg,
                    detected_subject=subject_str,
                    verification_reason=reason_str,
                    stage1_model=_ONNX_BACKBONE_LABEL,
                    stage2_model=stage2_name,
                    plant_part=part,
                    plant_part_confidence=part_conf,
                    plant_part_probabilities=part_probs,
                    predicted_class=pred_cls,
                    confidence=conf,
                    confidence_bounds=f"Stage 1/2 MobileNetV2 + HSV tissue screen ({bounds})",
                    green_pct=metrics.green_pct,
                    chlorosis_pct=metrics.chlorosis_pct,
                    necrosis_pct=metrics.necrosis_pct,
                    inference_mode="TRAINED_MODEL",
                    limitations=(
                        "Stage 1 & Stage 2 MobileNetV2 ONNX identify Bengal gram and growth stage/plant part; "
                        "foliar disease labels (Healthy / Wilt / Blight / Root Rot) come from OpenCV HSV lesion "
                        "segmentation. Physically inspect split stems/taproots for soil-borne disease confirmation."
                    ),
                    recommended_actions=list(_KVK_ACTION_CHECKLISTS[pred_cls]),
                    disease_info=_merge_disease_info(pred_cls),
                    kvk_referral_recommended=(pred_cls != "Healthy" or conf < 0.65),
                )

            # Stage 1 rejected as Non-Bengal-Gram: allow clean digital botanical compound-leaf diagrams
            if _is_synthetic_diagram(bgr):
                diag_valid, diag_bg_conf, diag_subject, diag_reason = _evaluate_offline_bengalgram_gate(
                    metrics
                )
                if diag_valid:
                    pred_cls, conf, bounds = _classify_from_metrics(metrics)
                    return LeafAnalysisResult(
                        is_bengal_gram=True,
                        bengal_gram_confidence=diag_bg_conf,
                        detected_subject=diag_subject,
                        verification_reason=(
                            f"Flat-paper botanical diagram passed OpenCV pinnate-compound chickpea gate "
                            f"({diag_reason})"
                        ),
                        stage1_model="OpenCV Compound-Leaf Diagram Gate",
                        stage2_model=None,
                        plant_part="leaves",
                        plant_part_confidence=diag_bg_conf,
                        plant_part_probabilities={},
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

            reject_reason = (
                f"Rejected by MobileNetV2 Stage 1 crop gate (Bengal gram probability "
                f"{round(p_bg * 100, 1)}% < {round(threshold * 100, 1)}% required threshold)."
            )
            return LeafAnalysisResult(
                is_bengal_gram=False,
                bengal_gram_confidence=p_bg,
                detected_subject="Non-Bengal Gram crop / non-chickpea image",
                verification_reason=reject_reason,
                stage1_model=_ONNX_BACKBONE_LABEL,
                stage2_model=None,
                plant_part=None,
                plant_part_confidence=None,
                plant_part_probabilities={},
                predicted_class="Not Bengal Gram",
                confidence=p_non_bg,
                confidence_bounds=(
                    f"MobileNetV2 Stage 1 decision gate (non_bengalgram={round(p_non_bg * 100, 1)}%, "
                    f"bengalgram={round(p_bg * 100, 1)}%)"
                ),
                green_pct=metrics.green_pct,
                chlorosis_pct=metrics.chlorosis_pct,
                necrosis_pct=metrics.necrosis_pct,
                inference_mode="TRAINED_MODEL",
                limitations=(
                    "MobileNetV2 Stage 1 rejected this upload because it does not match Bengal gram "
                    "(Cicer arietinum) field imagery. Stage 2 and disease screening were skipped automatically."
                ),
                recommended_actions=list(_KVK_ACTION_CHECKLISTS["Not Bengal Gram"]),
                disease_info=_merge_disease_info("Not Bengal Gram", observed_symptoms=[reject_reason]),
                kvk_referral_recommended=False,
            )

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
                confidence=round(max(0.78, 1.0 - gemini_out.bengal_gram_confidence), 4),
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

        s3_result = (
            _try_stage3_disease_onnx(image_bytes, bgr, models_dir)
            if (model_path is not None and not _is_synthetic_diagram(bgr))
            else None
        )
        use_s3 = s3_result is not None and s3_result[1] >= 0.70
        pred_class: LeafDiagnosisLabel = s3_result[0] if use_s3 else gemini_out.predicted_class
        conf = s3_result[1] if use_s3 else round(gemini_out.disease_confidence, 4)
        bounds_str = (
            s3_result[2]
            if use_s3
            else "Gemini Vision visual diagnosis calibrated with OpenCV HSV pixel metrics (±0.08)"
        )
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
            confidence_bounds=bounds_str,
            green_pct=metrics.green_pct,
            chlorosis_pct=metrics.chlorosis_pct,
            necrosis_pct=metrics.necrosis_pct,
            inference_mode="TRAINED_MODEL" if use_s3 else "GEMINI_VISION_HYBRID",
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
            confidence=round(max(0.78, 1.0 - bg_conf), 4),
            confidence_bounds="Rejected offline by OpenCV Bengal gram morphology gate",
            green_pct=metrics.green_pct,
            chlorosis_pct=metrics.chlorosis_pct,
            necrosis_pct=metrics.necrosis_pct,
            inference_mode="OPENCV_HSV_SEGMENTATION",
            limitations=_LIMITATION_TEXT,
            recommended_actions=list(_KVK_ACTION_CHECKLISTS["Not Bengal Gram"]),
            disease_info=info,
            kvk_referral_recommended=False,
        )

    # 3. Trained Stage 2/3 ONNX classifiers on real field photos when Stage 1 ONNX is absent
    if not _is_synthetic_diagram(bgr):
        s3_result = _try_stage3_disease_onnx(image_bytes, bgr, models_dir)
        if s3_result is not None:
            s3_cls, s3_conf, s3_bounds = s3_result
            part_out = _try_stage2_part_onnx(image_bytes, bgr, models_dir)
            part = part_out[0] if part_out else None
            part_conf = part_out[1] if part_out else None
            part_probs = part_out[2] if part_out else {}
            return LeafAnalysisResult(
                is_bengal_gram=True,
                bengal_gram_confidence=bg_conf,
                detected_subject=subject,
                verification_reason=gate_reason,
                stage1_model=None,
                stage2_model=_ONNX_BACKBONE_LABEL if part_out else None,
                plant_part=part,
                plant_part_confidence=part_conf,
                plant_part_probabilities=part_probs,
                predicted_class=s3_cls,
                confidence=s3_conf,
                confidence_bounds=s3_bounds,
                green_pct=metrics.green_pct,
                chlorosis_pct=metrics.chlorosis_pct,
                necrosis_pct=metrics.necrosis_pct,
                inference_mode="TRAINED_MODEL",
                limitations=(
                    "Stage 1 crop-gate ONNX weights are not installed; OpenCV morphology verified the foliage, "
                    "and Stage 3 MobileNetV2 ONNX classified disease/pest symptoms (trained on 3 classes: "
                    "Dry Root Rot, Gram Pod Borer, Phosphorus Deficiency). Physically confirm in the field before treatment."
                ),
                recommended_actions=list(_KVK_ACTION_CHECKLISTS[s3_cls]),
                disease_info=_merge_disease_info(s3_cls),
                kvk_referral_recommended=(s3_cls != "Healthy" or s3_conf < 0.72),
            )

    # 3b. Trained single-stage custom model (if present in backend/data/)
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
