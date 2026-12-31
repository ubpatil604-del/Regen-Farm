"""Hybrid English -> Kannada translation service (Curated KVK glossary + Gemini / keyless MyMemory)."""

from __future__ import annotations

import json
import logging
import re
from concurrent.futures import ThreadPoolExecutor
from threading import Lock
from typing import Callable, Optional

import httpx

from app.config import Settings, get_settings
from app.schemas.advisory import AdvisoryGenerateResponse
from app.schemas.disease import LeafScanResponse
from app.schemas.overview import OverviewResponse
from app.schemas.translate import SupportedLang, TranslationProvider
from app.schemas.weather import TalukWeatherSummary
from app.services.organic_remedies import build_organic_protocol

logger = logging.getLogger("rfin.translator")

MYMEMORY_URL = "https://api.mymemory.translated.net/get"
GEMINI_TRANSLATE_URL_TEMPLATE = (
    "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
)

# Injectable HTTP client factory for deterministic offline tests
_TRANSLATOR_CLIENT_FACTORY: Callable[[float], httpx.Client] = lambda timeout: httpx.Client(
    timeout=timeout
)

_CACHE_LOCK = Lock()
_TRANSLATION_CACHE: dict[tuple[str, str], str] = {}

# Curated agricultural English -> Kannada glossary for zero-latency accurate KVK terminology
_CURATED_EN_TO_KN: dict[str, str] = {
    # Disease Classes & Verification Status
    "Healthy": "ಆರೋಗ್ಯಕರ",
    "Fusarium Wilt": "ಫ್ಯುಸೇರಿಯಂ ಸೊರಗು ರೋಗ",
    "Ascochyta Blight": "ಅಸ್ಕೋಕೈಟಾ ಬ್ಲೈಟ್ (ಚುಕ್ಕೆ ರೋಗ)",
    "Dry Root Rot": "ಒಣ ಬೇರು ಕೊಳೆ ರೋಗ",
    "Gram Pod Borer": "ಕಡಲೆ ಕಾಯಿ ಕೊರಕ ಹುಳು (Gram Pod Borer)",
    "Phosphorus Deficiency": "ರಂಜಕ ಪೋಷಕಾಂಶದ ಕೊರತೆ (Phosphorus Deficiency)",
    "Not Bengal Gram": "ಕಡಲೆ ಬೆಳೆಯಲ್ಲ (ತಿರಸ್ಕೃತ)",
    "Foliar specimen / diagram (offline HSV check)": "ಎಲೆ ಮಾದರಿ / ರೇಖಾಚಿತ್ರ (ಆಫ್‌ಲೈನ್ HSV ಪರಿಶೀಲನೆ)",
    "Blank, monochrome, or non-plant scene": "ಖಾಲಿ, ಏಕವರ್ಣದ ಅಥವಾ ಸಸ್ಯವಲ್ಲದ ಚಿತ್ರ",
    "Non-foliage blue/magenta/bright-red subject": "ಎಲೆಯಲ್ಲದ ನೀಲಿ/ಕೆಂಪು/ಕೃತಕ ಬಣ್ಣದ ಚಿತ್ರ",
    "Mixed non-plant scene / insufficient leaf area": "ಮಿಶ್ರ ಸಸ್ಯವಲ್ಲದ ದೃಶ್ಯ / ಕಡಿಮೆ ಎಲೆ ಭಾಗ",
    "Bengal Gram foliage confirmed (MobileNetV2 Stage 1)": "ಕಡಲೆ ಬೆಳೆ ದೃಢಪಟ್ಟಿದೆ (MobileNetV2 ಹಂತ-1)",
    "Rejected by MobileNetV2 Stage 1 Bengal Gram crop gate": "ಕಡಲೆ ಬೆಳೆಯಲ್ಲ ಎಂದು MobileNetV2 ಹಂತ-1 ರಲ್ಲಿ ತಿರಸ್ಕೃತವಾಗಿದೆ",
    "Non-Bengal Gram crop / non-chickpea image": "ಕಡಲೆಯಲ್ಲದ ಬೆಳೆ ಅಥವಾ ಬೇರೆ ಚಿತ್ರ",
    "Bengal Gram (Cicer arietinum) — Seedling Emergence": "ಕಡಲೆ ಬೆಳೆ (Cicer arietinum) — ಸಸಿ ಮೊಳಕೆ ಹಂತ",
    "Bengal Gram (Cicer arietinum) — Flowering Stage": "ಕಡಲೆ ಬೆಳೆ (Cicer arietinum) — ಹೂ ಬಿಡುವ ಹಂತ",
    "Bengal Gram (Cicer arietinum) — Compound Foliage / Leaves": "ಕಡಲೆ ಬೆಳೆ (Cicer arietinum) — ಕಡಲೆ ಎಲೆ ಭಾಗ",
    "Bengal Gram (Cicer arietinum) — Pod Development": "ಕಡಲೆ ಬೆಳೆ (Cicer arietinum) — ಕಾಯಿ ಕಟ್ಟುವ ಹಂತ",
    "Bengal Gram (Cicer arietinum) — Stem & Branching": "ಕಡಲೆ ಬೆಳೆ (Cicer arietinum) — ಕಾಂಡ ಮತ್ತು ಕೊಂಬೆ ಭಾಗ",
    "Bengal Gram (Cicer arietinum) — Whole Crop Canopy": "ಕಡಲೆ ಬೆಳೆ (Cicer arietinum) — ಸಂಪೂರ್ಣ ಕಡಲೆ ಗಿಡ",
    # Overview KPI & Indicators
    "Residual Moisture Index": "ಉಳಿದ ತೇವಾಂಶ ಸೂಚ್ಯಂಕ",
    "Dominant Soil & Default pH": "ಪ್ರಮುಖ ಮಣ್ಣು ಮತ್ತು ಮೂಲ pH",
    "Regenerative Index": "ಪುನರುತ್ಪಾದಕ ಸೂಚ್ಯಂಕ",
    "Nearest APMC Modal Price": "ಹತ್ತಿರದ ಎಪಿಎಂಸಿ ಮಾದರಿ ದರ",
    "Soil Organic Matter": "ಮಣ್ಣಿನ ಸಾವಯವ ಪದಾರ್ಥ",
    "Ground Cover": "ನೆಲದ ಹೊದಿಕೆ",
    "Crop Rotation Diversity": "ಬೆಳೆ ಪರಿವರ್ತನೆ ವೈವಿಧ್ಯತೆ",
    "Residual Moisture Efficiency": "ಉಳಿದ ತೇವಾಂಶ ದಕ್ಷತೆ",
    "Nutrient Cycling": "ಪೋಷಕಾಂಶ ಚಕ್ರೀಕರಣ",
    "Optimal": "ಅತ್ಯುತ್ತಮ",
    "Moderate": "ಮಧ್ಯಮ",
    "Needs Attention": "ಗಮನ ಅಗತ್ಯ",
    # Soils & Zones
    "Northern Dry Zone (Zone 3)": "ಉತ್ತರ ಒಣ ವಲಯ (ವಲಯ-3)",
    "Northern Dry Zone / Transitional Margin (Zone 3-8)": "ಉತ್ತರ ಒಣ / ಸಂಕ್ರಮಣ ವಲಯ (ವಲಯ 3-8)",
    "Deep Black Cotton (Calcareous Vertisol)": "ಆಳವಾದ ಕಪ್ಪು ಹತ್ತಿ ಮಣ್ಣು (ಸುಣ್ಣಯುಕ್ತ ವರ್ಟಿಸೋಲ್)",
    "Medium-to-Deep Black Cotton (Calcareous Vertisol)": "ಮಧ್ಯಮ-ಆಳದ ಕಪ್ಪು ಹತ್ತಿ ಮಣ್ಣು (ಸುಣ್ಣಯುಕ್ತ ವರ್ಟಿಸೋಲ್)",
    "Deep Black Cotton (Heavy Calcareous Clay)": "ಆಳವಾದ ಕಪ್ಪು ಹತ್ತಿ ಮಣ್ಣು (ಭಾರೀ ಸುಣ್ಣಯುಕ್ತ ಜೇಡಿ)",
    "Medium Black Cotton & Red Loam": "ಮಧ್ಯಮ ಕಪ್ಪು ಹತ್ತಿ ಮತ್ತು ಕೆಂಪು ಗೋಡು ಮಣ್ಣು",
    "Red Loam & Medium Black Cotton Mix": "ಕೆಂಪು ಗೋಡು ಮತ್ತು ಮಧ್ಯಮ ಕಪ್ಪು ಮಣ್ಣಿನ ಮಿಶ್ರಣ",
    "Red Sandy Loam & Shallow Calcareous Black": "ಕೆಂಪು ಮರಳು ಗೋಡು ಮತ್ತು ಆಳವಿಲ್ಲದ ಸುಣ್ಣಯುಕ್ತ ಕಪ್ಪು ಮಣ್ಣು",
    "Red Sandy Loam with Shallow Black Pockets": "ಕೆಂಪು ಮರಳು ಗೋಡು ಮತ್ತು ಆಳವಿಲ್ಲದ ಕಪ್ಪು ಮಣ್ಣಿನ ಭಾಗಗಳು",
    # Weather Conditions & Signal Titles
    "Clear sky": "ಸ್ವಚ್ಛ ಆಕಾಶ",
    "Mainly clear": "ಬಹುತೇಕ ಸ್ವಚ್ಛ ಆಕಾಶ",
    "Few clouds": "ಕೆಲವು ಮೋಡಗಳು",
    "Scattered clouds": "ಚದುರಿದ ಮೋಡಗಳು",
    "Broken clouds": "ತುಂಡು ಮೋಡಗಳು",
    "Overcast clouds": "ದಟ್ಟ ಮೋಡ ಕವಿದ ವಾತಾವರಣ",
    "Partly cloudy": "ಭಾಗಶಃ ಮೋಡ ಕವಿದ ವಾತಾವರಣ",
    "Overcast": "ಮೋಡ ಕವಿದ ವಾತಾವರಣ",
    "Mist": "ಮಂಜು",
    "Haze": "ಮಬ್ಬು ವಾತಾವರಣ",
    "Morning fog": "ಮುಂಜಾನೆ ಮಂಜು",
    "Depositing rime fog": "ದಟ್ಟ ಮಂಜು",
    "Light drizzle": "ತುಂತುರು ಮಳೆ",
    "Moderate drizzle": "ಮಧ್ಯಮ ತುಂತುರು ಮಳೆ",
    "Dense drizzle": "ದಟ್ಟ ತುಂತುರು ಮಳೆ",
    "Light rain": "ಸಣ್ಣ ಮಳೆ",
    "Moderate rain": "ಮಧ್ಯಮ ಮಳೆ",
    "Heavy rain": "ಭಾರೀ ಮಳೆ",
    "Slight rain showers": "ಸಣ್ಣ ಮಳೆ ಹನಿಗಳು",
    "Moderate rain showers": "ಮಧ್ಯಮ ಮಳೆ ಸುರಿತ",
    "Violent rain showers": "ತೀವ್ರ ಮಳೆ ಸುರಿತ",
    "Thunderstorm": "ಗುಡುಗು ಸಹಿತ ಮಳೆ",
    "Live weather unavailable": "ನೈಜ ಹವಾಮಾನ ಮಾಹಿತಿ ಲಭ್ಯವಿಲ್ಲ",
    "High Ascochyta & Leaf Wetness Risk": "ಅಸ್ಕೋಕೈಟಾ ಬ್ಲೈಟ್ ಮತ್ತು ಎಲೆ ತೇವಾಂಶದ ಹೆಚ್ಚಿನ ಅಪಾಯ",
    "Elevated Canopy Humidity Watch": "ಬೆಳೆ ಆರ್ದ್ರತೆ ಹೆಚ್ಚಳದ ಎಚ್ಚರಿಕೆ",
    "Vertisol Waterlogging & Damping-Off Alert": "ಕಪ್ಪು ಮಣ್ಣಿನಲ್ಲಿ ನೀರು ನಿಲ್ಲುವ ಮತ್ತು ಸಸಿ ಕೊಳೆಯುವ ಎಚ್ಚರಿಕೆ",
    "Pause Pre-Sowing / Furrow Irrigation": "ಬಿತ್ತನೆ ಪೂರ್ವ / ಸಾಲು ನೀರಾವರಿ ತಾತ್ಕಾಲಿಕವಾಗಿ ನಿಲ್ಲಿಸಿ",
    "Pod-Fill Terminal Heat Alert": "ಕಾಯಿ ತುಂಬುವ ಹಂತದ ಉಷ್ಣಾಂಶ ಒತ್ತಡ ಎಚ್ಚರಿಕೆ",
    "Warm Canopy Window (>32°C)": "ಬೆಚ್ಚಗಿನ ವಾತಾವರಣ (>32°C) ನಿಗಾ",
    "Elevated Moisture Evapotranspiration": "ತೇವಾಂಶ ಆವಿಯಾಗುವಿಕೆ ಹೆಚ್ಚಳ",
    "Favorable Rabi Chickpea Weather Window": "ರಬಿ ಕಡಲೆ ಬೆಳೆಗೆ ಅನುಕೂಲಕರ ಹವಾಮಾನ",
    "Live Weather Feed Offline": "ಲೈವ್ ಹವಾಮಾನ ಸೇವೆ ಆಫ್‌ಲೈನ್‌ನಲ್ಲಿದೆ",
    # Rabi Stage Titles & Windows
    "0-15 DAS Sowing": "0-15 ದಿನ ಬಿತ್ತನೆ ಹಂತ",
    "16-45 DAS Vegetative": "16-45 ದಿನ ಬೆಳವಣಿಗೆ ಹಂತ",
    "46-75 DAS Flowering & Pod Initiation": "46-75 ದಿನ ಹೂವು ಮತ್ತು ಕಾಯಿ ಕಟ್ಟುವ ಹಂತ",
    "76-105 DAS Pod Filling & Harvest": "76-105 ದಿನ ಕಾಳು ತುಂಬುವ ಮತ್ತು ಕೊಯ್ಲು ಹಂತ",
    "Biopriming, Basal Sulfur/Zinc & Line Sowing": "ಜೈವಿಕ ಬೀಜೋಪಚಾರ, ಸಲ್ಫರ್/ಜಿಂಕ್ ಮತ್ತು ಸಾಲು ಬಿತ್ತನೆ",
    "Moisture Conservation & Chlorosis Correction": "ತೇವಾಂಶ ಸಂರಕ್ಷಣೆ ಮತ್ತು ಕಬ್ಬಿಣ-ಕ್ಲೋರೋಸಿಸ್ ನಿಯಂತ್ರಣ",
    "Critical Moisture Pulse & Pod Borer IPM": "ನಿರ್ಣಾಯಕ ತೇವಾಂಶ ಮತ್ತು ಕಾಯಿ ಕೊರೆಯುವ ಹುಳು ನಿರ್ವಹಣೆ",
    "Dry-Down, Grading & APMC Marketing": "ಒಣಗಿಸುವಿಕೆ, ಶ್ರೇಣೀಕರಣ ಮತ್ತು ಎಪಿಎಂಸಿ ಮಾರಾಟ",
    # Disease Knowledge Base Core Strings & Limitations
    "No active foliar pathogen signature detected (healthy physiological baseline).": "ಯಾವುದೇ ಸಕ್ರಿಯ ಎಲೆ ರೋಗಾಣು ಲಕ್ಷಣಗಳು ಕಂಡುಬಂದಿಲ್ಲ (ಆರೋಗ್ಯಕರ ಬೆಳೆ ಸ್ಥಿತಿ).",
    "Fusarium oxysporum f. sp. ciceri (soil- & seed-borne vascular fungus; survives up to 6 years in soil).": "ಫ್ಯುಸೇರಿಯಂ ಆಕ್ಸಿಸ್ಪೋರಮ್ (Fusarium oxysporum f. sp. ciceri) — ಮಣ್ಣು ಮತ್ತು ಬೀಜದ ಮೂಲಕ ಹರಡುವ ಶಿಲೀಂಧ್ರ (ಮಣ್ಣಿನಲ್ಲಿ 6 ವರ್ಷಗಳವರೆಗೆ ಬದುಕಬಲ್ಲದು).",
    "Ascochyta rabiei (teleomorph Didymella rabiei; seed-borne and splash-dispersed fungus).": "ಅಸ್ಕೋಕೈಟಾ ರೇಬಿಯೈ (Ascochyta rabiei) — ಬೀಜ ಮತ್ತು ಮಳೆ ಹನಿಗಳಿಂದ ಹರಡುವ ಶಿಲೀಂಧ್ರ.",
    "Macrophomina phaseolina / Rhizoctonia bataticola (necrotrophic soil fungus active under heat/drought stress).": "ಮ್ಯಾಕ್ರೋಫೋಮಿನಾ ಫೇಸಿಯೋಲಿನಾ / ರೈಜೋಕ್ಟೋನಿಯಾ ಬ್ಯಾಟಾಟಿಕೋಲಾ (ಉಷ್ಣಾಂಶ ಮತ್ತು ಬರ ಒತ್ತಡದಲ್ಲಿ ಸಕ್ರಿಯವಾಗುವ ಮಣ್ಣಿನ ಶಿಲೀಂಧ್ರ).",
    "Non-Bengal-Gram / Non-Foliage Subject Detected (Gate Triggered Before Storage).": "ಕಡಲೆಯಲ್ಲದ / ಸಸ್ಯವಲ್ಲದ ಚಿತ್ರ ಗುರುತಿಸಲಾಗಿದೆ (ಸಂಗ್ರಹಣೆಗೂ ಮುನ್ನ ತಡೆಹಿಡಿಯಲಾಗಿದೆ).",
    "OpenCV HSV/RGB color-index segmentation measures surface greenness, chlorosis, and brown necrosis. It cannot directly observe internal stem vascular browning (Fusarium wilt), pycnidia fruiting bodies (Ascochyta), root sclerotia (Dry Root Rot), or distinguish other green plant species without Gemini Vision verification or a trained Cicer arietinum model.": "OpenCV HSV/RGB ಬಣ್ಣ ವಿಶ್ಲೇಷಣೆಯು ಮೇಲ್ಮೈ ಹಸಿರು, ಹಳದಿ ಮತ್ತು ಕಂದು ಚುಕ್ಕೆಗಳನ್ನು ಅಳೆಯುತ್ತದೆ. ಕಾಂಡದ ಒಳಗಿನ ಕಂದು ಬಣ್ಣ (ಸೊರಗು ರೋಗ), ಕಪ್ಪು ಚುಕ್ಕೆ ಬೀಜಕೋಶ (ಬ್ಲೈಟ್) ಅಥವಾ ಬೇರಿನ ಕೊಳೆಯನ್ನು ಇದು ನೇರವಾಗಿ ನೋಡಲಾರದು. ಕಡಲೆ ತಳಿ ದೃಢೀಕರಣಕ್ಕಾಗಿ GEMINI_API_KEY ಬಳಸಿ ಅಥವಾ ಕೆವಿಕೆ ಹುಲಕೋಟಿ ತಜ್ಞರನ್ನು ಸಂಪರ್ಕಿಸಿ.",
    # KVK Action Checklists & Disease Dossier Exact Kannada Translations
    "Continue weekly diagonal scouting of 10 random Bengal gram plants per acre.": "ಪ್ರತಿ ಎಕರೆಗೆ 10 ಕಡಲೆ ಗಿಡಗಳನ್ನು ವಾರಕ್ಕೊಮ್ಮೆ ಹೊಲದ ಮೂಲೆಮೂಲೆಯಲ್ಲಿ ಪರೀಕ್ಷಿಸಿ.",
    "Maintain shallow inter-row dust mulching at 22-25 DAS to conserve Zone 3 soil moisture.": "22-25 ದಿನಗಳಲ್ಲಿ (DAS) ಎಡೆಕುಂಟೆ ಹೊಡೆದು ಮಣ್ಣಿನ ತೇವಾಂಶವನ್ನು ಉಳಿಸಿ.",
    "Keep Helicoverpa pheromone traps (4 traps/acre) active before flower bud initiation.": "ಹೂಮೊಗ್ಗು ಬರುವ ಮುನ್ನವೇ ಎಕರೆಗೆ 4 ಹೆಲಿಕೋವರ್ಪಾ ಮೋಹಕ ಬಲೆಗಳನ್ನು ಅಳವಡಿಸಿ.",
    "Retain crop-residue mulch between rows and schedule periodic iron-chlorosis checks if pH > 7.8.": "ಸಾಲುಗಳ ನಡುವೆ ಬೆಳೆ ಉಳಿಕೆ ಹೊದಿಕೆ ಉಳಿಸಿ ಮತ್ತು ಮಣ್ಣಿನ pH 7.8 ಕ್ಕಿಂತ ಹೆಚ್ಚಿದ್ದರೆ ಕಬ್ಬಿಣದ ಕೊರತೆ (ಹಳದಿ ಎಲೆ) ಗಮನಿಸಿ.",
    "Split lower stems of 3-5 symptomatic plants lengthwise to verify dark-brown vascular xylem discoloration (distinguishes Fusarium wilt from calcareous Fe chlorosis).": "ಲಕ್ಷಣವಿರುವ 3-5 ಗಿಡಗಳ ಕೆಳಗಿನ ಕಾಂಡವನ್ನು ಉದ್ದಕ್ಕೆ ಸೀಳಿ ಒಳಗೆ ಕಪ್ಪು-ಕಂದು ಬಣ್ಣವಿದೆಯೇ ಪರೀಕ್ಷಿಸಿ (ಸುಣ್ಣದ ಹಳದಿ ಮತ್ತು ಸೊರಗು ರೋಗದ ವ್ಯತ್ಯಾಸ ತಿಳಿಯುತ್ತದೆ).",
    "Carefully uproot and remove severely wilted plants away from the plot without shaking root soil onto healthy rows.": "ತೀವ್ರವಾಗಿ ಸೊರಗಿದ ಗಿಡಗಳನ್ನು ಬೇರು ಮಣ್ಣನ್ನು ಆರೋಗ್ಯಕರ ಗಿಡಗಳ ಮೇಲೆ ಉದುರಿಸದೆ ಜಾಗರೂಕತೆಯಿಂದ ಕಿತ್ತು ಹೊಲದಿಂದ ಹೊರಹಾಕಿ.",
    "Stop surface flood irrigation across infected patches; spot-drench adjacent healthy root zones with Trichoderma viride (5 g/L water) per KVK Hulkoti protocol.": "ರೋಗಪೀಡಿತ ಜಾಗಕ್ಕೆ ಹರಿಯುವ ನೀರಾವರಿ ನಿಲ್ಲಿಸಿ; ಪಕ್ಕದ ಆರೋಗ್ಯಕರ ಬೇರುಗಳಿಗೆ ಕೆವಿಕೆ ಹುಲಕೋಟಿ ಶಿಫಾರಸಿನಂತೆ ಟ್ರೈಕೋಡರ್ಮಾ ವಿರಿಡೆ (5 ಗ್ರಾಂ/ಲೀಟರ್ ನೀರು) ದ್ರಾವಣವನ್ನು ಬುಡಕ್ಕೆ ಸುರಿಯಿರಿ.",
    "Record affected patch coordinates for next season: switch to wilt-resistant JG-11 or JAKI-9218 and rotate Kharif with sorghum or pearl millet.": "ಮುಂದಿನ ಹಂಗಾಮಿಗಾಗಿ ರೋಗಪೀಡಿತ ಭಾಗವನ್ನು ಗುರುತಿಸಿಕೊಳ್ಳಿ: ಸೊರಗು ನಿರೋಧಕ JG-11 ಅಥವಾ JAKI-9218 ತಳಿ ಬೆಳೆಯಿರಿ ಮತ್ತು ಮುಂಗಾರಿನಲ್ಲಿ ಜೋಳ/ಸಜ್ಜೆ ಬೆಳೆ ಪರಿವರ್ತನೆ ಮಾಡಿ.",
    "Inspect leaflets, petioles, stems, and pods under a hand lens for concentric dark-brown lesions dotted with black pycnidia specks.": "ಎಲೆ, ದಂಟು, ಕಾಂಡ ಮತ್ತು ಕಾಯಿಗಳ ಮೇಲೆ ಕಪ್ಪು ಚುಕ್ಕೆಗಳಿರುವ ಕಂದು ವರ್ತುಲ ಮಚ್ಚೆಗಳಿವೆಯೇ ಎಂದು ಪರೀಕ್ಷಿಸಿ.",
    "Halt overhead or evening irrigation immediately and weed dense rows to improve canopy ventilation.": "ಮೇಲಿನಿಂದ ನೀರು ಸಿಂಪರಣೆ ಅಥವಾ ಸಂಜೆ ನೀರಾವರಿ ತಕ್ಷಣ ನಿಲ್ಲಿಸಿ ಮತ್ತು ಗಾಳಿಯಾಡಲು ದಟ್ಟ ಕಳೆಗಳನ್ನು ತೆಗೆಯಿರಿ.",
    "Apply KVK Hulkoti organic foliar spray (Pseudomonas fluorescens 5 g/L or Neem oil 1500 ppm 3 ml/L or Wettable Sulphur 2.5 g/L) early morning.": "ಬೆಳಗ್ಗೆ ಸ್ಯೂಡೋಮೊನಾಸ್ ಫ್ಲೋರೆಸೆನ್ಸ್ (5 ಗ್ರಾಂ/ಲೀ), ಬೇವಿನ ಎಣ್ಣೆ 1500 ppm (3 ಮಿ.ಲೀ/ಲೀ) ಅಥವಾ ಸಾವಯವ ವೆಟೇಬಲ್ ಸಲ್ಫರ್ (2.5 ಗ್ರಾಂ/ಲೀ) ಸಿಂಪಡಣೆ ಮಾಡಿ.",
    "Apply KVK Hulkoti protective fungicide spray (chlorothalonil 75 WP at 2 g/L or azoxystrobin + difenoconazole) before rainy/humid spells spread spores.": "ಮಳೆ ಅಥವಾ ಹೆಚ್ಚು ತೇವಾಂಶ ಹರಡುವ ಮುನ್ನ ಕೆವಿಕೆ ಹುಲಕೋಟಿ ಶಿಫಾರಸಿನಂತೆ ಕ್ಲೋರೋಥಲೋನಿಲ್ 75 WP (2 ಗ್ರಾಂ/ಲೀಟರ್) ಅಥವಾ ಅಜೋಕ್ಸಿಸ್ಟ್ರೋಬಿನ್ + ಡೈಫೆನೊಕೊನಜೋಲ್ ಸಿಂಪರಣೆ ಮಾಡಿ.",
    "Mark affected plot clearly and do NOT save seed from blighted plots for next Rabi sowing.": "ಬ್ಲೈಟ್ ರೋಗ ಬಂದ ತಾಕಿನ ಕಾಳುಗಳನ್ನು ಮುಂದಿನ ಬಿತ್ತನೆ ಬೀಜವಾಗಿ ಬಳಸಬೇಡಿ.",
    "Pull symptomatic plants gently to inspect the taproot for brittle shredded bark and minute black sclerotial specks.": "ಒಣಗಿದ ಗಿಡವನ್ನು ನಿಧಾನವಾಗಿ ಕಿತ್ತು ತಾಯಿಬೇರಿನ ತೊಗಟೆ ಸೀಳಿದೆಯೇ ಮತ್ತು ಕಪ್ಪು ಚುಕ್ಕೆಗಳಿವೆಯೇ ಪರೀಕ್ಷಿಸಿ.",
    "If borewell or farm-pond water is available, deliver one light protective irrigation pulse immediately to cool soil temperature and halt terminal drought.": "ಕೊಳವೆಬಾವಿ ಅಥವಾ ಕೃಷಿ ಹೊಂಡದ ನೀರಿದ್ದರೆ, ಮಣ್ಣಿನ ಉಷ್ಣಾಂಶ ತಗ್ಗಿಸಲು ತಕ್ಷಣ ಒಂದು ಹಗುರ ರಕ್ಷಣಾತ್ಮಕ ನೀರು ಕೊಡಿ.",
    "Spread sorghum/kharif straw mulch in inter-rows to lower black-soil surface cracking and moisture evaporation.": "ಕಪ್ಪು ಮಣ್ಣು ಬಿರುಕು ಬಿಡುವುದನ್ನು ಮತ್ತು ತೇವಾಂಶ ಆವಿಯಾಗುವುದನ್ನು ತಡೆಯಲು ಸಾಲುಗಳ ನಡುವೆ ಜೋಳದ ಕಡ್ಡಿ/ಹೊದಿಕೆ ಹರಡಿ.",
    "Send collar/root specimen to KVK Hulkoti (Gadag) and plan 2 tonnes/acre enriched compost + cereal rotation before next Rabi.": "ಬೇರಿನ ಮಾದರಿಯನ್ನು ಕೆವಿಕೆ ಹುಲಕೋಟಿ (ಗದಗ) ಗೆ ಕಳುಹಿಸಿ ಹಾಗೂ ಮುಂದಿನ ರಬಿಗೂ ಮುನ್ನ ಎಕರೆಗೆ 2 ಟನ್ ಕೊಟ್ಟಿಗೆ ಗೊಬ್ಬರ ಮತ್ತು ಏಕದಳ ಬೆಳೆ ಬದಲಾವಣೆ ಯೋಜಿಸಿ.",
    "Capture a close-up image of an intact Bengal gram (Cicer arietinum) pinnate compound leaf (small oval serrated leaflets on a central stem) in diffused daylight.": "ಹಗಲಿನ ಬೆಳಕಿನಲ್ಲಿ ಕಡಲೆ ಗಿಡದ ಜೋಡಿ ಸಣ್ಣ ಎಲೆಗಳ (Cicer arietinum) ಸ್ಪಷ್ಟ ಹತ್ತಿರದ ಚಿತ್ರವನ್ನು ತೆಗೆಯಿರಿ.",
    "Place the leaf against a clean light/neutral surface (e.g., paper or clear soil) keeping sky, hands, vehicles, screenshots, and unrelated crops out of frame.": "ಆಕಾಶ, ಕೈ, ವಾಹನಗಳು, ಸ್ಕ್ರೀನ್‌ಶಾಟ್ ಅಥವಾ ಇತರ ಬೆಳೆಗಳು ಬಾರದಂತೆ ಶುಭ್ರ ಬಿಳಿ ಕಾಗದ ಅಥವಾ ಮಣ್ಣಿನ ಮೇಲೆ ಎಲೆ ಇಟ್ಟು ಫೋಟೋ ತೆಗೆಯಿರಿ.",
    "Alternatively, select one of the 4 Gadag Bengal gram field reference diagrams in the Sample Bench to verify disease behavior.": "ಅಥವಾ ಪರೀಕ್ಷಿಸಲು ಎಡಭಾಗದ ಮಾದರಿ ಪಟ್ಟಿಯಲ್ಲಿರುವ 4 ಗದಗ ಕಡಲೆ ಉಲ್ಲೇಖ ಚಿತ್ರಗಳಲ್ಲಿ ಒಂದನ್ನು ಆಯ್ಕೆ ಮಾಡಿ.",
}


def clear_translation_cache() -> None:
    """Clear in-memory translation cache (for tests)."""
    with _CACHE_LOCK:
        _TRANSLATION_CACHE.clear()


def _split_chunks_utf8(text: str, max_bytes: int = 430) -> list[str]:
    """Split text into sentence/word chunks under MyMemory's ~500-byte per-request limit."""
    encoded = text.encode("utf-8")
    if len(encoded) <= max_bytes:
        return [text]

    sentences = re.split(r"(?<=[.!?;])\s+", text)
    chunks: list[str] = []
    current = ""
    for sentence in sentences:
        candidate = f"{current} {sentence}".strip() if current else sentence
        if len(candidate.encode("utf-8")) <= max_bytes:
            current = candidate
        else:
            if current:
                chunks.append(current)
                current = ""
            if len(sentence.encode("utf-8")) <= max_bytes:
                current = sentence
            else:
                words = sentence.split(" ")
                part = ""
                for w in words:
                    w_cand = f"{part} {w}".strip() if part else w
                    if len(w_cand.encode("utf-8")) <= max_bytes:
                        part = w_cand
                    else:
                        if part:
                            chunks.append(part)
                        part = w
                if part:
                    current = part
    if current:
        chunks.append(current)
    return chunks or [text[:300]]


def _translate_via_gemini(
    texts: list[str],
    api_key: str,
    model: str,
    timeout: float,
) -> Optional[list[str]]:
    if not texts:
        return []
    prompt = (
        "Translate each English agricultural string below into clear, natural Kannada (ಕನ್ನಡ) "
        "used by Karnataka KVK agronomists and farmers in Gadag District. "
        "Keep chemical formulas (FeSO4, ZnSO4, Trichoderma viride), numbers, dates, pH values, "
        "units (mm, kg/acre, qtl/acre, km, °C, ₹), and Gadag place names accurate and readable. "
        "Return ONLY a JSON array of translated Kannada strings with the exact same length and order as the input array.\n\n"
        f"INPUT_ARRAY:\n{json.dumps(texts, ensure_ascii=False)}"
    )
    body = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {
            "temperature": 0.1,
            "responseMimeType": "application/json",
        },
    }
    url = GEMINI_TRANSLATE_URL_TEMPLATE.format(model=model)
    try:
        with _TRANSLATOR_CLIENT_FACTORY(timeout) as client:
            resp = client.post(
                url,
                headers={"x-goog-api-key": api_key.strip(), "Content-Type": "application/json"},
                json=body,
            )
            resp.raise_for_status()
            data = resp.json() or {}
        candidates = data.get("candidates") or []
        parts = ((candidates[0] or {}).get("content") or {}).get("parts") or []
        raw_text = "".join(str(p.get("text") or "") for p in parts).strip()
        parsed = json.loads(raw_text)
        if isinstance(parsed, list) and len(parsed) == len(texts):
            return [str(item) for item in parsed]
    except Exception as exc:
        logger.warning("Gemini translation batch failed (%s); falling back to MyMemory.", exc)
    return None


def _translate_single_mymemory(
    text: str,
    valid_email: str,
    client: httpx.Client,
) -> tuple[str, bool]:
    chunks = _split_chunks_utf8(text, max_bytes=420)
    chunk_results: list[str] = []
    for chunk in chunks:
        params = {"q": chunk, "langpair": "en|kn"}
        if valid_email:
            params["de"] = valid_email
        resp = client.get(MYMEMORY_URL, params=params)
        resp.raise_for_status()
        payload = resp.json() or {}
        status_code = int(payload.get("responseStatus") or 200)
        out_text = (payload.get("responseData") or {}).get("translatedText")
        if status_code != 200 or not out_text or payload.get("quotaFinished"):
            return text, False
        chunk_results.append(str(out_text).strip())
    return (" ".join(chunk_results), True) if len(chunk_results) == len(chunks) else (text, False)


def _translate_via_mymemory(
    texts: list[str],
    email: str,
    timeout: float,
) -> tuple[list[str], bool]:
    """Translate list of texts concurrently using free keyless MyMemory GET API."""
    if not texts:
        return [], True

    clean_email = email.strip()
    valid_email = (
        clean_email
        if ("@" in clean_email and "." in clean_email.split("@", 1)[-1])
        else ""
    )

    try:
        with _TRANSLATOR_CLIENT_FACTORY(timeout) as client:
            if len(texts) == 1:
                out, ok = _translate_single_mymemory(texts[0], valid_email, client)
                return [out], ok

            def _worker(item: str) -> tuple[str, bool]:
                try:
                    return _translate_single_mymemory(item, valid_email, client)
                except Exception as exc:
                    logger.debug("MyMemory item failed (%s)", exc)
                    return item, False

            with ThreadPoolExecutor(max_workers=min(6, len(texts))) as pool:
                pairs = list(pool.map(_worker, texts))
            results = [p[0] for p in pairs]
            any_success = any(p[1] for p in pairs)
            return results, any_success
    except Exception as exc:
        logger.warning("MyMemory translation failed (%s); keeping original text cleanly.", exc)
        return list(texts), False


def translate_texts(
    texts: list[str],
    target_lang: SupportedLang = "kn",
    settings: Optional[Settings] = None,
) -> tuple[list[str], TranslationProvider]:
    """Translate arbitrary English strings into Kannada using cache -> curated glossary -> Gemini/MyMemory."""
    if target_lang != "kn" or not texts:
        return list(texts), "passthrough"

    cfg = settings or get_settings()
    resolved: dict[str, str] = {}
    pending_unique: list[str] = []

    for item in texts:
        key = str(item)
        if not key or not key.strip() or key in resolved:
            resolved.setdefault(key, key)
            continue

        curated = _CURATED_EN_TO_KN.get(key.strip())
        if curated:
            resolved[key] = curated
            continue

        with _CACHE_LOCK:
            cached = _TRANSLATION_CACHE.get(("kn", key))
        if cached is not None:
            resolved[key] = cached
            continue

        pending_unique.append(key)

    provider_used: TranslationProvider = "curated"

    if pending_unique:
        translated_batch: Optional[list[str]] = None
        if cfg.has_gemini_key:
            translated_batch = _translate_via_gemini(
                pending_unique,
                api_key=cfg.gemini_api_key,
                model=cfg.gemini_vision_model,
                timeout=cfg.gemini_timeout_seconds,
            )
            if translated_batch is not None:
                provider_used = "gemini"

        if translated_batch is None:
            mm_out, ok = _translate_via_mymemory(
                pending_unique,
                email=cfg.mymemory_email,
                timeout=cfg.translate_timeout_seconds,
            )
            translated_batch = mm_out
            provider_used = "mymemory" if ok else "fallback"

        with _CACHE_LOCK:
            for src, dst in zip(pending_unique, translated_batch):
                resolved[src] = dst
                if dst and dst != src:
                    _TRANSLATION_CACHE[("kn", src)] = dst

    return [resolved.get(str(t), str(t)) for t in texts], provider_used


def translate_mapping_fields(
    items: list[tuple[object, str]],
    target_lang: SupportedLang,
    settings: Optional[Settings] = None,
) -> None:
    """Translate list of (mutable_model_or_dict_attr_holder, field_name) cleanly in one batch."""
    if target_lang != "kn" or not items:
        return
    sources = [str(getattr(obj, attr)) for obj, attr in items]
    translated, _ = translate_texts(sources, target_lang=target_lang, settings=settings)
    for (obj, attr), val in zip(items, translated):
        setattr(obj, attr, val)


def _translate_list_inplace(
    values: list[str],
    target_lang: SupportedLang,
    settings: Optional[Settings] = None,
) -> list[str]:
    if target_lang != "kn" or not values:
        return values
    out, _ = translate_texts(values, target_lang=target_lang, settings=settings)
    return out


def _collect_weather_fields(
    weather: TalukWeatherSummary,
    refs: list[tuple[object, str]],
) -> None:
    refs.append((weather, "condition"))
    if weather.fallback_note:
        refs.append((weather, "fallback_note"))
    for sig in weather.signals:
        refs.append((sig, "title"))
        refs.append((sig, "detail"))
    for day in weather.forecast_5d:
        refs.append((day, "condition"))


def localize_weather(
    weather: TalukWeatherSummary,
    lang: SupportedLang,
    settings: Optional[Settings] = None,
) -> TalukWeatherSummary:
    if lang != "kn":
        return weather
    copy_w = weather.model_copy(deep=True)
    refs: list[tuple[object, str]] = []
    _collect_weather_fields(copy_w, refs)
    translate_mapping_fields(refs, target_lang=lang, settings=settings)
    return copy_w


def localize_overview(
    overview: OverviewResponse,
    lang: SupportedLang,
    settings: Optional[Settings] = None,
) -> OverviewResponse:
    if lang != "kn":
        return overview
    copy_ov = overview.model_copy(deep=True)
    refs: list[tuple[object, str]] = [
        (copy_ov.calcareous_risk, "summary"),
        (copy_ov.selected_taluk, "agro_zone"),
        (copy_ov.selected_taluk, "dominant_soil"),
    ]
    for kpi in copy_ov.kpis:
        refs.append((kpi, "label"))
        refs.append((kpi, "detail"))
    for row in copy_ov.regenerative_index:
        refs.append((row, "indicator"))
        refs.append((row, "basis"))
    if copy_ov.weather is not None:
        _collect_weather_fields(copy_ov.weather, refs)
    translate_mapping_fields(refs, target_lang=lang, settings=settings)
    return copy_ov


def localize_advisory_response(
    response: AdvisoryGenerateResponse,
    lang: SupportedLang,
    settings: Optional[Settings] = None,
) -> AdvisoryGenerateResponse:
    if lang != "kn":
        return response
    copy_res = response.model_copy(deep=True)
    refs: list[tuple[object, str]] = [
        (copy_res, "calcareous_risk_note"),
        (copy_res.advisory, "what_to_do"),
        (copy_res.advisory, "when_to_do"),
        (copy_res.advisory, "why_recommended"),
        (copy_res.advisory, "expected_benefit"),
        (copy_res.advisory, "risk_caveats"),
        (copy_res.advisory, "alternative_action"),
    ]
    for row in copy_res.regenerative_breakdown:
        refs.append((row, "indicator"))
        refs.append((row, "basis"))
    for stage in copy_res.rabi_calendar:
        refs.append((stage, "window"))
        refs.append((stage, "title"))
        refs.append((stage, "watch_for"))
    for yr in copy_res.three_year_plan:
        refs.append((yr, "season_focus"))
        refs.append((yr, "cropping_sequence"))
        refs.append((yr, "tillage_and_residue"))
        refs.append((yr, "bio_inputs"))
        refs.append((yr, "expected_soil_outcome"))
    if copy_res.weather_context is not None:
        _collect_weather_fields(copy_res.weather_context, refs)

    # Include stage.key_actions inside the same single batch call!
    flat_inputs = [str(getattr(obj, attr)) for obj, attr in refs]
    action_slices: list[tuple[int, int]] = []
    for stage in copy_res.rabi_calendar:
        start = len(flat_inputs)
        flat_inputs.extend(stage.key_actions)
        action_slices.append((start, len(flat_inputs)))

    translated_all, _ = translate_texts(flat_inputs, target_lang=lang, settings=settings)
    for (obj, attr), val in zip(refs, translated_all[: len(refs)]):
        setattr(obj, attr, val)
    for stage, (start, end) in zip(copy_res.rabi_calendar, action_slices):
        stage.key_actions = translated_all[start:end]

    return copy_res


def localize_leaf_response(
    response: LeafScanResponse,
    lang: SupportedLang,
    settings: Optional[Settings] = None,
    prelocalized_xai_and_organic: bool = False,
) -> LeafScanResponse:
    if lang != "kn":
        return response
    copy_res = response.model_copy(deep=True)
    refs: list[tuple[object, str]] = [
        (copy_res, "detected_subject"),
        (copy_res, "verification_reason"),
        (copy_res, "confidence_bounds"),
        (copy_res, "limitations"),
        (copy_res.disease_info, "overview"),
        (copy_res.disease_info, "causal_agent"),
        (copy_res.disease_info, "favorable_conditions"),
        (copy_res.disease_info, "recovery_outlook"),
    ]
    if copy_res.xai is not None and not prelocalized_xai_and_organic:
        refs.append((copy_res.xai, "method_label"))
        refs.append((copy_res.xai, "explanation"))
        refs.append((copy_res.xai, "uncertainty_note"))
        for metric in copy_res.xai.evidence_metrics:
            refs.append((metric, "label"))
        for reg in copy_res.xai.attention_regions:
            refs.append((reg, "label"))

    list_holders = [
        (copy_res, "recommended_actions"),
        (copy_res.disease_info, "symptoms"),
        (copy_res.disease_info, "precautions"),
        (copy_res.disease_info, "preventive_measures"),
        (copy_res.disease_info, "related_risks"),
    ]

    flat_inputs = [str(getattr(obj, attr)) for obj, attr in refs]
    slices: list[tuple[int, int]] = []
    for holder, attr in list_holders:
        vals = list(getattr(holder, attr) or [])
        start = len(flat_inputs)
        flat_inputs.extend(vals)
        slices.append((start, len(flat_inputs)))

    translated_all, _ = translate_texts(flat_inputs, target_lang=lang, settings=settings)
    for (obj, attr), val in zip(refs, translated_all[: len(refs)]):
        setattr(obj, attr, val)
    for (holder, attr), (start, end) in zip(list_holders, slices):
        setattr(holder, attr, translated_all[start:end])

    if copy_res.organic_protocol is not None and not prelocalized_xai_and_organic:
        native_kn = build_organic_protocol(copy_res.predicted_class, lang="kn")
        if native_kn is not None:
            copy_res.organic_protocol = native_kn

    return copy_res
