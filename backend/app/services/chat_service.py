"""Grounded bilingual farmer assistant ("Kadale Sathi" / ಕಡಲೆ ಸಾಥಿ) service.

Answers the full range of Bengal gram (Cicer arietinum / ಕಡಲೆ) farming questions
for Gadag District AND how-to questions about every KadaleKendra website feature.
Deterministic-first using verified Gadag Supabase tables, weather service, organic
protocols, and KVK Hulkoti / UAS Dharwad rules. Optionally uses Gemini REST API
with a compact KadaleKendra fact pack for open-ended phrasing when GEMINI_API_KEY
is valid and low_bandwidth is False.
"""

from __future__ import annotations

import logging
import re
from dataclasses import dataclass, field
from difflib import SequenceMatcher
from typing import Any, Callable, Optional

import httpx
from fastapi import HTTPException
from supabase import Client

from app.config import Settings, get_settings
from app.schemas.chat import ChatQuickReply, EvidenceType, HelplineContact
from app.schemas.common import (
    APMCName,
    MSP_BENCHMARKS_INR_QTL,
    PRODUCTION_COST_INR_QTL,
    TALUK_TO_APMC_DISTANCE_KM,
    TalukId,
    TalukInfo,
    normalize_taluk_id,
)
from app.schemas.translate import SupportedLang
from app.services.organic_remedies import get_organic_protocol
from app.services.supabase_repo import fetch_latest_apmc_price, fetch_taluk_by_id
from app.services.translator import localize_weather
from app.services.voice_service import synthesize_speech
from app.services.weather_service import get_taluk_weather

logger = logging.getLogger("rfin.chat")

_HTTP_CLIENT_FACTORY: Callable[[float], httpx.Client] = lambda timeout: httpx.Client(
    timeout=timeout
)

# Banned jargon words never permitted in farmer-facing replies
_BANNED_JARGON_RE = re.compile(
    r"\b(ai|artificial intelligence|llm|chatbot|machine learning|neural|model|confidence score|rag|token|algorithm|pipeline|prompt|system instruction)\b",
    re.IGNORECASE,
)

# Taluk detection (Kannada script + common Gadag-Dharwad transliterations)
_TALUK_PATTERNS: tuple[tuple[TalukId, tuple[str, ...]], ...] = (
    ("rona", ("ರೋಣ", "rona", "ron")),
    ("nargund", ("ನರಗುಂದ", "nargund", "naragund")),
    ("shirahatti", ("ಶಿರಹಟ್ಟಿ", "shirahatti", "shirhatti")),
    ("mundaragi", ("ಮುಂಡರಗಿ", "mundaragi", "mundargi")),
    ("gajendragad", ("ಗಜೇಂದ್ರಗಡ", "gajendragad")),
    ("lakshmeshwar", ("ಲಕ್ಷ್ಮೇಶ್ವರ", "lakshmeshwar", "laxmeshwar", "lakshmeshwara")),
    ("gadag", ("ಗದಗ", "gadag", "betageri")),
)

# Out-of-scope crops (checked only when Bengal gram / rotation is NOT mentioned)
_OUT_OF_SCOPE_CROPS: tuple[str, ...] = (
    "tomato",
    "ಟೊಮ್ಯಾಟೊ",
    "ಟೊಮೆಟೊ",
    "onion",
    "ಈರುಳ್ಳಿ",
    "potato",
    "ಆಲೂಗಡ್ಡೆ",
    "chilli",
    "chilly",
    "ಮೆಣಸಿನಕಾಯಿ",
    "paddy",
    "rice",
    "ಭತ್ತ",
    "cotton",
    "ಹತ್ತಿ",
    "sugarcane",
    "ಕಬ್ಬು",
    "groundnut",
    "ಶೇಂಗಾ",
    "soybean",
    "ಸೋಯಾಬೀನ್",
    "banana",
    "ಬಾಳೆ",
    "mango",
    "ಮಾವು",
    "grapes",
    "ದ್ರಾಕ್ಷಿ",
    "turmeric",
    "ಅರಿಶಿನ",
)

# Out-of-scope non-Gadag districts
_OUT_OF_SCOPE_DISTRICTS: tuple[str, ...] = (
    "hubli",
    "dharwad",
    "ಧಾರವಾಡ",
    "haveri",
    "ಹಾವೇರಿ",
    "koppal",
    "ಕೊಪ್ಪಳ",
    "bagalkot",
    "ಬಾಗಲಕೋಟೆ",
    "belagavi",
    "belgaum",
    "ಬೆಳಗಾವಿ",
    "ballari",
    "bellary",
    "ಬಳ್ಳಾರಿ",
    "kalaburagi",
    "gulbarga",
    "ಕಲಬುರಗಿ",
    "vijayapura",
    "bijapur",
    "ವಿಜಯಪುರ",
    "mysuru",
    "mysore",
    "ಮೈಸೂರು",
    "bengaluru",
    "bangalore",
    "ಬೆಂಗಳೂರು",
)

_VARIETY_INFO: dict[str, tuple[str, str]] = {
    "JG-11": (
        "JG-11 matures in about 98 days and tolerates Fusarium wilt well in Gadag dryland soils.",
        "JG-11 ತಳಿಯು ಸುಮಾರು 98 ದಿನಗಳಲ್ಲಿ ಕಟಾವಿಗೆ ಬರುತ್ತದೆ ಮತ್ತು ಗದಗ ಒಣ ಮಣ್ಣಿನಲ್ಲಿ ಸೊರಗು ರೋಗ ತಡೆದುಕೊಳ್ಳುತ್ತದೆ.",
    ),
    "Super Annigeri-1": (
        "Super Annigeri-1 matures in about 100 days and suits Gadag black cotton soils for reliable grain fill.",
        "Super Annigeri-1 ಸುಮಾರು 100 ದಿನಗಳ ತಳಿಯಾಗಿದ್ದು ಗದಗ ಕಪ್ಪು ಮಣ್ಣಿಗೆ ಚೆನ್ನಾಗಿ ಹೊಂದಿಕೊಳ್ಳುತ್ತದೆ.",
    ),
    "JAKI-9218": (
        "JAKI-9218 matures in about 105 days with strong wilt resistance and bold desi seed size.",
        "JAKI-9218 ಸುಮಾರು 105 ದಿನಗಳ ತಳಿಯಾಗಿದ್ದು ಸೊರಗು ರೋಗಕ್ಕೆ ಉತ್ತಮ ಪ್ರತಿರೋಧ ಹೊಂದಿದೆ.",
    ),
    "JG-14": (
        "JG-14 is an early 95-day variety helpful when sowing is slightly delayed or heat comes early.",
        "JG-14 ಬೇಗ ಬರುವ 95 ದಿನಗಳ ತಳಿಯಾಗಿದ್ದು ತಡವಾದ ಬಿತ್ತನೆ ಅಥವಾ ಬೇಗನೆ ಬಿಸಿಲು ಬರುವ ಸಂದರ್ಭಕ್ಕೆ ಸೂಕ್ತ.",
    ),
    "Kabuli Kripa": (
        "Kabuli Kripa takes about 110 days and needs dependable moisture for its large white seeds.",
        "Kabuli Kripa ಸುಮಾರು 110 ದಿನಗಳ ದೊಡ್ಡ ಬಿಳಿ ಕಾಳಿನ ತಳಿಯಾಗಿದ್ದು ಉತ್ತಮ ತೇವಾಂಶ ಅಗತ್ಯವಿದೆ.",
    ),
}


@dataclass
class ChatTurnResult:
    reply_en: str
    reply_kn: str
    topic: str
    evidence_type: EvidenceType
    source_ref: str
    quick_replies: list[ChatQuickReply] = field(default_factory=list)
    deep_link_route: Optional[str] = None
    deep_link_label_en: Optional[str] = None
    deep_link_label_kn: Optional[str] = None
    needs_confirmation: bool = False
    escalation_recommended: bool = False
    next_slots: dict[str, Any] = field(default_factory=dict)
    next_unclear_count: int = 0
    provider_mode: str = "verified_template"


def _contains_any(text_lower: str, terms: tuple[str, ...], *, fuzzy: bool = False) -> bool:
    """Match Kannada substrings and English terms, with optional safe typo tolerance."""
    words = re.findall(r"[a-z0-9]+", text_lower) if fuzzy else ()
    for term in terms:
        if any(ord(ch) > 127 for ch in term):
            if term in text_lower:
                return True
            continue
        if re.search(rf"\b{re.escape(term)}\b", text_lower):
            return True
        if fuzzy and " " not in term and "-" not in term and len(term) >= 8:
            # Safe prefix stem + tight typo match (never matches shorter words like "kadale" -> "kadalekendra")
            stem = term[: len(term) - 2]
            for w in words:
                if len(w) >= len(term) - 2 and w.startswith(stem):
                    return True
                if abs(len(w) - len(term)) <= 2 and len(w) >= 7:
                    if SequenceMatcher(None, w, term).ratio() >= 0.84:
                        return True
    return False


def _detect_taluk(text_lower: str, default_taluk: TalukId) -> TalukId:
    for tid, tokens in _TALUK_PATTERNS:
        if _contains_any(text_lower, tokens):
            return tid
    return normalize_taluk_id(default_taluk)  # type: ignore[return-value]


def _nearest_apmc(taluk_id: TalukId) -> APMCName:
    dist_map = TALUK_TO_APMC_DISTANCE_KM.get(taluk_id) or TALUK_TO_APMC_DISTANCE_KM["gadag"]
    return min(dist_map.items(), key=lambda pair: pair[1])[0]


def _detect_variety(text_lower: str) -> Optional[str]:
    if "jg-14" in text_lower or "jg 14" in text_lower or "jg14" in text_lower:
        return "JG-14"
    if "jg-11" in text_lower or "jg 11" in text_lower or "jg11" in text_lower:
        return "JG-11"
    if "jaki" in text_lower or "9218" in text_lower:
        return "JAKI-9218"
    if "annigeri" in text_lower or "ಅಣ್ಣಿಗೇರಿ" in text_lower:
        return "Super Annigeri-1"
    if "kabuli" in text_lower or "kripa" in text_lower or "ಕಾಬೂಲಿ" in text_lower:
        return "Kabuli Kripa"
    return None


def _qr(qid: str, label_en: str, label_kn: str, msg_en: str, msg_kn: str) -> ChatQuickReply:
    return ChatQuickReply(
        id=qid,
        label_en=label_en,
        label_kn=label_kn,
        message_en=msg_en,
        message_kn=msg_kn,
    )


def starter_quick_replies() -> list[ChatQuickReply]:
    return [
        _qr("regen", "Regenerative farming", "ಪುನರುತ್ಪಾದಕ ಕೃಷಿ", "What is regenerative farming for Bengal gram?", "ಕಡಲೆಗೆ ಪುನರುತ್ಪಾದಕ ಕೃಷಿ ಎಂದರೇನು?"),
        _qr("mandi", "Mandi rate", "ಮಂಡಿ ದರ", "What is today's APMC rate?", "ಇಂದಿನ ಎಪಿಎಂಸಿ ಕಡಲೆ ಬೆಲೆ ಎಷ್ಟು?"),
        _qr("plant", "Plant problem", "ಗಿಡದ ಸಮಸ್ಯೆ", "My Bengal gram plant has a problem", "ನನ್ನ ಕಡಲೆ ಗಿಡಕ್ಕೆ ರೋಗ ಬಂದಿದೆ"),
        _qr("sow", "Sowing & seeds", "ಬಿತ್ತನೆ ಮತ್ತು ಬೀಜ", "How should I sow Bengal gram?", "ಕಡಲೆ ಬಿತ್ತನೆ ಮತ್ತು ಬೀಜೋಪಚಾರ ಹೇಗೆ?"),
        _qr("site", "How to use site", "ವೆಬ್‌ಸೈಟ್ ಬಳಕೆ", "How do I use KadaleKendra?", "ಕಡಲೆ ಕೇಂದ್ರ ವೆಬ್‌ಸೈಟ್ ಹೇಗೆ ಬಳಸುವುದು?"),
    ]


def _symptom_clarification_replies() -> list[ChatQuickReply]:
    return [
        _qr("yellow", "Yellow leaves", "ಎಲೆ ಹಳದಿ", "Leaves are turning yellow", "ಎಲೆಗಳು ಹಳದಿ ಆಗಿವೆ"),
        _qr("wilt", "Wilting or dry", "ಗಿಡ ಬಾಡಿ ಒಣಗಿವೆ", "Plants are wilting and drying", "ಗಿಡಗಳು ಬಾಡಿ ಒಣಗುತ್ತಿವೆ"),
        _qr("spots", "Brown spots", "ಕಂದು ಚುಕ್ಕೆ", "There are brown spots on leaves", "ಎಲೆ ಮೇಲೆ ಕಂದು ಚುಕ್ಕೆಗಳಿವೆ"),
    ]


def get_helpline_contacts(settings: Optional[Settings] = None) -> list[HelplineContact]:
    cfg = settings or get_settings()
    contacts: list[HelplineContact] = []
    if cfg.kvk_hulkoti_phone.strip():
        contacts.append(
            HelplineContact(
                label_en="KVK Hulkoti (Gadag)",
                label_kn="ಕೆವಿಕೆ ಹುಲಕೋಟಿ (ಗದಗ)",
                phone=cfg.kvk_hulkoti_phone.strip(),
                note_en="Local Bengal gram agronomy guidance",
                note_kn="ಸ್ಥಳೀಯ ಕಡಲೆ ಬೇಸಾಯ ತಜ್ಞರ ಮಾರ್ಗದರ್ಶನ",
            )
        )
    if cfg.rsk_gadag_phone.strip():
        contacts.append(
            HelplineContact(
                label_en="Raita Samparka Kendra (Gadag)",
                label_kn="ರೈತ ಸಂಪರ್ಕ ಕೇಂದ್ರ (ಗದಗ)",
                phone=cfg.rsk_gadag_phone.strip(),
                note_en="Taluk agricultural extension office",
                note_kn="ತಾಲೂಕು ಕೃಷಿ ವಿಸ್ತರಣಾ ಕಚೇರಿ",
            )
        )
    if cfg.kisan_call_centre.strip():
        contacts.append(
            HelplineContact(
                label_en="Kisan Call Centre (Toll-Free)",
                label_kn="ಕಿಸಾನ್ ಕಾಲ್ ಸೆಂಟರ್ (ಉಚಿತ)",
                phone=cfg.kisan_call_centre.strip(),
                note_en="Free farmer helpline in Kannada (6 AM – 10 PM)",
                note_kn="ಕನ್ನಡದಲ್ಲಿ ಉಚಿತ ರೈತ ಸಹಾಯವಾಣಿ (ಬೆಳಿಗ್ಗೆ 6 – ರಾತ್ರಿ 10)",
            )
        )
    return contacts


def _sanitize_reply(text: str) -> str:
    """Keep farmer-facing text plain, clean, max 3 sentences, and free of technical jargon."""
    cleaned = re.sub(r"[*_`#•]+", " ", str(text or "")).strip()
    cleaned = re.sub(r"\s+", " ", cleaned)
    cleaned = _BANNED_JARGON_RE.sub("guide", cleaned)
    parts = [p.strip() for p in re.split(r"(?<=[.!?।])\s+", cleaned) if p.strip()]
    if len(parts) > 3:
        cleaned = " ".join(parts[:3])
    return cleaned.strip()


def _detect_topic(
    text_lower: str,
    prev_topic: Optional[str],
    slots: dict[str, Any],
) -> str:
    # 1. Explicit request for human / extension officer
    if _contains_any(
        text_lower,
        (
            "officer",
            "expert",
            "scientist",
            "kvk",
            "helpline",
            "phone number",
            "call centre",
            "talk to",
            "human",
            "rsk",
            "ಅಧಿಕಾರಿ",
            "ತಜ್ಞ",
            "ವಿಜ್ಞಾನಿ",
            "ಸಹಾಯವಾಣಿ",
            "ಮಾತನಾಡಬೇಕು",
            "ಕೆವಿಕೆ",
            "ಸಂಪರ್ಕ",
        ),
    ):
        return "human_support"

    # 2. Chemical pesticide request (organic-first safety boundary)
    if _contains_any(
        text_lower,
        (
            "chemical",
            "pesticide",
            "fungicide",
            "insecticide",
            "herbicide",
            "bavistin",
            "carbendazim",
            "mancozeb",
            "chlorpyrifos",
            "monocrotophos",
            "ರಾಸಾಯನಿಕ",
            "ಕ್ರಿಮಿನಾಶಕ",
            "ಶಿಲೀಂಧ್ರನಾಶಕ",
            "ಕೀಟನಾಶಕ",
            "ಕಳೆನಾಶಕ",
            "ಬಾವಿಸ್ಟಿನ್",
        ),
    ):
        return "chemical_query"

    # 3. Severe loss / widespread wilt escalation
    if _contains_any(
        text_lower,
        (
            "whole field",
            "half field",
            "entire crop",
            "severe loss",
            "heavy loss",
            "completely dead",
            "all plants dying",
            "ಪೂರ್ತಿ ಹೊಲ",
            "ಇಡೀ ಹೊಲ",
            "ಅರ್ಧ ಹೊಲ",
            "ಎಲ್ಲಾ ಗಿಡ",
            "ತೀವ್ರ ನಷ್ಟ",
            "ಸಂಪೂರ್ಣ ಒಣಗಿ",
        ),
    ):
        return "severe_loss"

    # 4. Greeting / thanks
    if _contains_any(
        text_lower,
        ("hello", "hi", "hey", "namaskara", "namaste", "ನಮಸ್ಕಾರ", "ಹಲೋ", "ಧನ್ಯವಾದ", "thanks", "thank you"),
    ) and len(text_lower.split()) <= 5:
        return "greeting"

    # 5. Follow-up ("what next", "then what", "next step", "more details")
    if _contains_any(
        text_lower,
        (
            "what next",
            "next step",
            "next",
            "then what",
            "after this",
            "after that",
            "what now",
            "what else",
            "more details",
            "tell me more",
            "now what",
            "what should i do",
            "ಮುಂದೆ ಏನು",
            "ಮುಂದಿನ ಹಂತ",
            "ಆಮೇಲೆ ಏನು",
            "ಇನ್ನು ಏನು",
            "ಮತ್ತೇನು",
            "ಹೆಚ್ಚಿನ ಮಾಹಿತಿ",
        ),
    ):
        return "next_step"

    # 6. Dedicated Regenerative Farming intents (checked BEFORE generic capabilities/website!)
    if _contains_any(
        text_lower,
        (
            "regenerative score", "regenerative index", "regen score", "5 indicators",
            "five indicators", "improve score", "increase score", "score calculated",
            "ಪುನರುತ್ಪಾದಕ ಸೂಚ್ಯಂಕ", "ಸ್ಕೋರ್ ಹೆಚ್ಚಿಸುವುದು",
        ),
    ):
        return "regen_score"

    if _contains_any(
        text_lower,
        (
            "3 year", "3-year", "three year", "transition plan", "year 1", "year 2", "year 3",
            "step by step regenerative", "start regenerative", "convert to regenerative",
            "ಮೂರು ವರ್ಷ", "ಪರಿವರ್ತನೆ ಯೋಜನೆ",
        ),
    ):
        return "regen_3year_plan"

    if _contains_any(
        text_lower,
        (
            "trap crop", "marigold", "coriander", "bird perch", "hanpv",
            "beneficial insect", "natural predator", "pollinator", "biodiversity",
            "ಮೋಹಕ ಬೆಳೆ", "ಚೆಂಡು ಹೂ", "ಕೊತ್ತಂಬರಿ", "ಪಕ್ಷಿ ನೆಲೆ", "ಜೀವವೈವಿಧ್ಯ",
        ),
    ):
        return "regen_trap_crops"

    if _contains_any(
        text_lower,
        (
            "stubble", "crop residue", "burn stubble", "burning residue", "cover crop",
            "ground cover", "surface mulch", "retained residue", "live mulch",
            "ಬೆಳೆ ಉಳಿಕೆ", "ಸುಡಬೇಡಿ", "ಹೊದಿಕೆ ಬೆಳೆ", "ಮಲ್ಚ್",
        ),
    ):
        return "regen_cover_residue"

    if _contains_any(
        text_lower,
        (
            "soil carbon", "organic carbon", "organic matter", "living soil", "soil life",
            "microbes", "earthworm", "humus", "mycorrhiza", "green manure", "gliricidia",
            "zero till", "no till", "no-till", "strip till", "minimum tillage", "reduced tillage",
            "ಮಣ್ಣಿನ ಜೀವ", "ಇಂಗಾಲ", "ಎರೆಹುಳು", "ಹಸಿರು ಎಲೆ", "ಶೂನ್ಯ ಉಳುಮೆ", "ಗ್ಲಿರಿಸಿಡಿಯಾ",
        ),
    ):
        return "regen_soil_carbon"

    if _contains_any(
        text_lower,
        (
            "regenerative", "regenerativ", "regen", "sustainable", "natural farming",
            "eco friendly", "soil health", "climate resilient", "zero budget", "zbnf",
            "ಪುನರುತ್ಪಾದಕ", "ನೈಸರ್ಗಿಕ ಕೃಷಿ", "ಸುಸ್ಥಿರ", "ಮಣ್ಣಿನ ಆರೋಗ್ಯ",
        ),
        fuzzy=True,
    ):
        if _contains_any(
            text_lower,
            ("benefit", "benefits", "why", "advantage", "profit", "save", "drought", "ಲಾಭ", "ಏಕೆ", "ಉಪಯೋಗ"),
        ):
            return "regen_benefits"
        return "regen_overview"

    # 6b. Capabilities / menu ("what can you do", "help me")
    if _contains_any(
        text_lower,
        (
            "what can you",
            "how can you help",
            "all topics",
            "what questions",
            "what do you know",
            "who are you",
            "your name",
            "list topics",
            "ಏನು ಕೇಳಬಹುದು",
            "ಏನೆಲ್ಲಾ ಹೇಳುತ್ತೀರಿ",
            "ನೀವು ಯಾರು",
        ),
    ):
        return "capabilities"

    # 7. Website / app how-to questions (before crop checks so "wheat strips" or general mentions pass)
    if _contains_any(
        text_lower,
        (
            "upload",
            "photo",
            "image",
            "camera",
            "15 mb",
            "15mb",
            "leaf scan",
            "disease screen",
            "heatmap",
            "sample image",
            "ಫೋಟೋ",
            "ಚಿತ್ರ",
            "ಕ್ಯಾಮೆರಾ",
            "ಅಪ್‌ಲೋಡ್",
            "ಎಲೆ ಪರೀಕ್ಷೆ",
        ),
    ):
        return "site_disease_tool"

    if _contains_any(
        text_lower,
        (
            "low bandwidth",
            "low-bandwidth",
            "data save",
            "save data",
            "slow internet",
            "slow network",
            "offline",
            "kannada",
            "english",
            "language",
            "switch language",
            "change language",
            "voice",
            "mic",
            "microphone",
            "listen",
            "slow voice",
            "tap mode",
            "speak",
            "ಕನ್ನಡ",
            "ಭಾಷೆ",
            "ಧ್ವನಿ",
            "ಮೈಕ್",
            "ಕಡಿಮೆ ನೆಟ್",
            "ಬ್ಯಾಂಡ್",
            "ಕೇಳಿ",
        ),
    ):
        return "site_voice_lang"

    if _contains_any(
        text_lower,
        (
            "sign in",
            "login",
            "log in",
            "sign up",
            "register",
            "account",
            "google",
            "password",
            "logout",
            "sign out",
            "profile",
            "change taluk",
            "ಲಾಗಿನ್",
            "ನೋಂದಣಿ",
            "ಖಾತೆ",
            "ಗೂಗಲ್",
            "ಪಾಸ್‌ವರ್ಡ್",
            "ಲಾಗ್ ಔಟ್",
        ),
    ):
        return "site_account"

    if _contains_any(
        text_lower,
        (
            "csv",
            "export",
            "download",
            "field log",
            "feedback log",
            "dictate",
            "record note",
            "save note",
            "diary",
            "baredukolli",
            "ದಾಖಲೆ",
            "ಬರೆದುಕೊಳ್ಳಿ",
            "ನಮೂದಿಸಿ",
            "ಡೌನ್‌ಲೋಡ್",
        ),
    ):
        return "site_logs_tool"

    if _contains_any(
        text_lower,
        (
            "calculator",
            "realization",
            "net profit",
            "take home",
            "haulage",
            "hamali",
            "commission",
            "price chart",
            "ledger",
            "compare apmc",
            "2026-27",
            "2027-28",
            "ಲೆಕ್ಕ",
            "ನಿವ್ವಳ",
            "ಸಾಗಾಣಿಕೆ",
            "ಹಮಾಲಿ",
            "ಚಾರ್ಟ್",
        ),
    ):
        return "site_market_tool"

    if _contains_any(
        text_lower,
        (
            "plot advisory",
            "ph slider",
            "3 year",
            "3-year",
            "transition plan",
            "kvk review",
            "regenerative score",
            "regenerative index",
            "map",
            "district overview",
            "ನಕ್ಷೆ",
            "ಜಿಲ್ಲಾ ಅವಲೋಕನ",
            "ಪುನರುತ್ಪಾದಕ",
            "ಮೂರು ವರ್ಷ",
        ),
    ):
        return "site_advisory_tool"

    if _contains_any(
        text_lower,
        (
            "kadalekendra",
            "website",
            "web site",
            "this site",
            "this app",
            "how to use",
            "how does this work",
            "features",
            "modules",
            "pages",
            "menu",
            "platform",
            "rfin",
            "ವೆಬ್‌ಸೈಟ್",
            "ಈ ಆಪ್",
            "ಹೇಗೆ ಬಳಸುವುದು",
            "ವಿಭಾಗಗಳು",
        ),
    ):
        return "site_overview"

    # 8. Out-of-scope crop or district check (skip if farmer mentions rotation/previous crop)
    is_rotation = _contains_any(
        text_lower, ("previous", "before", "rotation", "last season", "intercrop", "ಮುಂಗಾರು", "ಪರಿವರ್ತನೆ", "ಹಿಂದಿನ ಬೆಳೆ", "ಮಿಶ್ರ ಬೆಳೆ")
    )
    mentions_bengalgram = _contains_any(
        text_lower, ("bengal gram", "chickpea", "kadale", "chana", "ಕಡಲೆ")
    )
    if not is_rotation and not mentions_bengalgram and _contains_any(text_lower, _OUT_OF_SCOPE_CROPS):
        return "out_of_scope"
    if _contains_any(text_lower, _OUT_OF_SCOPE_DISTRICTS) and not any(
        _contains_any(text_lower, toks) for _, toks in _TALUK_PATTERNS
    ):
        return "out_of_scope"

    # 9. Multi-turn follow-up on awaiting symptom clue
    if slots.get("awaiting_symptom") or prev_topic == "disease_clarify":
        if _contains_any(
            text_lower,
            (
                "yellow", "pale", "chlorosis", "ಹಳದಿ", "haladi",
                "wilt", "droop", "dry", "drying", "dead", "ಬಾಡಿ", "ಸೊರಗು", "ಒಣಗಿ", "badive", "badide",
                "spot", "brown", "black", "lesion", "blight", "ಚುಕ್ಕೆ", "ಕಂದು", "ಕಪ್ಪು", "chukke", "kandu",
                "root", "collar", "ಬೇರು", "beru",
            ),
        ):
            return "disease_symptom"

    # 10. Market / APMC / MSP
    if _contains_any(
        text_lower,
        (
            "apmc", "mandi", "market", "rate", "price", "msp", "sell", "selling", "quintal", "bele", "bajar",
            "ಮಂಡಿ", "ಎಪಿಎಂಸಿ", "ದರ", "ಬೆಲೆ", "ಮಾರುಕಟ್ಟೆ", "ಎಂಎಸ್‌ಪಿ", "ಮಾರಾಟ", "ಕ್ವಿಂಟಲ್",
        ),
    ):
        return "apmc_price"

    # 11. Weather / rain / spray timing / humidity / heat
    # Skip bare weather match when the farmer asks what to grow/plant or crop suitability in this weather
    if _contains_any(
        text_lower,
        (
            "weather", "rain", "rainfall", "forecast", "temperature", "heat", "humidity",
            "cloud", "cloudy", "wind", "havaman", "male", "bisi",
            "ಹವಾಮಾನ", "ಮಳೆ", "ಬಿಸಿಲು", "ತೇವಾಂಶ", "ಮೋಡ", "ಗಾಳಿ",
        ),
    ) and not _contains_any(
        text_lower,
        (
            "grow", "plant", "suitable", "which crop", "what crop", "what to sow",
            "best crop", "best variety", "recommend",
            "ಬೆಳೆಯ", "ಬೆಳೆಯುವುದು", "ಸೂಕ್ತ", "ಏನನ್ನು", "ಯಾವ ಬೆಳೆ", "ಯಾವ ತಳಿ", "ಶಿಫಾರಸು",
        ),
    ):
        return "weather"

    # 12. Plant Morphology & Botanical Description (before disease/flower/soil checks!)
    if _contains_any(
        text_lower,
        (
            "morphology", "morphological", "botany", "botanical", "anatomy", "plant structure",
            "describe the plant", "plant description", "how does bengal gram look",
            "how to identify", "leaf shape", "leaflet", "leaflets", "imparipinnate",
            "taproot", "root system", "glandular hair", "malic acid", "flower color",
            "flower colour", "pod shape", "seed shape", "plant height", "stem structure",
            "parts of the plant", "desi vs kabuli", "kabuli vs desi",
            "ರೂಪಶಾಸ್ತ್ರ", "ಸಸ್ಯ ರಚನೆ", "ಗಿಡದ ಭಾಗಗಳು", "ಎಲೆ ಆಕಾರ", "ಬೇರಿನ ರಚನೆ",
            "ಕಾಂಡದ ರಚನೆ", "ಹೂವಿನ ಬಣ್ಣ", "ಕಾಯಿ ಆಕಾರ", "ಬೀಜದ ಆಕಾರ", "ಗುರುತಿಸುವುದು ಹೇಗೆ",
        ),
        fuzzy=True,
    ):
        return "morphology"

    # 12b. Priority Crop / Plant Nutrition & Deficiency Check (must beat disease "yellow"!)
    if _contains_any(
        text_lower,
        (
            "nutrition", "nutrient", "nutrients", "micronutrient", "micronutrients",
            "deficiency", "deficency", "effieciency", "fertilizer", "fertiliser",
            "iron deficiency", "zinc deficiency", "nitrogen deficiency", "boron", "potash",
            "potassium", "ssp", "dap", "urea", "znso4", "feso4", "gypsum", "citric",
            "sulfur", "sulphur", "phosphorus", "phosphate", "calcium", "magnesium",
            "nodule", "nodules", "foliar", "stunted", "manure", "gobbara",
            "ಪೋಷಕಾಂಶ", "ಪೌಷ್ಟಿಕ", "ಸೂಕ್ಷ್ಮ ಪೋಷಕಾಂಶ", "ಕೊರತೆ", "ಜಿಂಕ್", "ಸತು",
            "ಕಬ್ಬಿಣ", "ಸಲ್ಫರ್", "ಜಿಪ್ಸಮ್", "ಯೂರಿಯಾ", "ಡಿಎಪಿ", "ಪೊಟ್ಯಾಶ್", "ಬೋರಾನ್",
        ),
        fuzzy=True,
    ) and not _contains_any(
        text_lower,
        (
            "protein", "calorie", "calories", "fiber", "fibre", "diet", "eating", "eat",
            "food value", "grain nutrition", "human health", "nutritional value", "ಪ್ರೋಟೀನ್", "ಕ್ಯಾಲೊರಿ",
        ),
    ):
        return "fertilizer_nutrients"

    # 12c. Pests & Pod Borer (Helicoverpa)
    if _contains_any(
        text_lower,
        (
            "pest", "worm", "borer", "helicoverpa", "caterpillar", "cutworm", "aphid",
            "insect", "trap", "pheromone", "nske", "bird perch", "hula", "keeta",
            "ಹುಳು", "ಕೀಟ", "ಕಾಯಿ ಕೊರೆಯುವ", "ಮೋಹಕ ಬಲೆ", "ಬೇವಿನ ಕಷಾಯ",
        ),
    ):
        return "pest_management"

    # 13. Disease / symptoms
    if _contains_any(
        text_lower,
        (
            "disease", "wilt", "rot", "blight", "fusarium", "ascochyta", "yellow", "pale",
            "spot", "brown", "dry", "drying", "droop", "sick", "problem", "fungus",
            "roga", "badive", "badide", "haladi", "chukke", "ರೋಗ", "ಸೊರಗು", "ಕೊಳೆ",
            "ಹಳದಿ", "ಬಾಡಿ", "ಒಣಗಿ", "ಚುಕ್ಕೆ", "ಕಂದು", "ಸಮಸ್ಯೆ",
        ),
    ):
        return "disease_symptom"

    # 14. Seed treatment / biopriming
    if _contains_any(
        text_lower,
        (
            "seed treatment", "bioprim", "biopriming", "treat seed", "rhizobium", "psb",
            "inoculate", "coating", "beeja opachara", "ಬೀಜೋಪಚಾರ", "ರೈಜೋಬಿಯಂ", "ಪಿಎಸ್‌ಬಿ",
        ),
    ):
        return "seed_treatment"

    # 15. Harvest, threshing, drying & storage
    if _contains_any(
        text_lower,
        (
            "harvest", "thresh", "drying", "dry seed", "storage", "store", "bruchid", "weevil",
            "sack", "bag", "moisture percent", "post harvest", "kataavu", "sangaraha",
            "ಕಟಾವು", "ಕೊಯ್ಲು", "ಒಣಗಿಸುವ", "ಶೇಖರಣೆ", "ಸಂಗ್ರಹ", "ಚೀಲ", "ಹುಳು ಬೀಳ", "ನುಸಿ",
        ),
    ):
        return "harvest_storage"

    # 16. Rotation & intercropping
    if _contains_any(
        text_lower,
        (
            "rotation", "intercrop", "mixed crop", "previous crop", "next season", "sorghum",
            "jowar", "millet", "sajje", "safflower", "mustard", "wheat", "parivartane",
            "ಪರಿವರ್ತನೆ", "ಮಿಶ್ರ ಬೆಳೆ", "ಜೋಳ", "ಸಜ್ಜೆ", "ಹಿಂದಿನ ಬೆಳೆ", "ಮುಂದಿನ ಹಂಗಾಮು",
        ),
    ):
        return "rotation_intercrop"

    # 17. Land preparation & tillage
    if _contains_any(
        text_lower,
        (
            "land prep", "prepare land", "plough", "plowing", "tillage", "deep plough",
            "solarization", "furrow", "reduced tillage", "no till", "ulu", "bhoomi",
            "ಉಳುಮೆ", "ಭೂಮಿ ಸಿದ್ಧತೆ", "ಸಾಲು", "ಬಿಸಿಲಿಗೆ", "ಆಳ ಉಳುಮೆ",
        ),
    ):
        return "land_prep"

    # 18. Spacing, weeding & dust mulch
    if _contains_any(
        text_lower,
        (
            "weed", "weeding", "hoeing", "dust mulch", "mulch", "spacing", "row distance",
            "intercultivation", "crack", "kale", "edekunte",
            "ಕಳೆ", "ಎಡೆಕುಂಟೆ", "ಮಲ್ಚ್", "ಅಂತರ", "ಸಾಲಿನ ಅಂತರ", "ಬಿರುಕು",
        ),
    ):
        return "spacing_weeding"

    # 19. Flowering, pod drop & nipping
    if _contains_any(
        text_lower,
        (
            "flower", "flowering", "blossom", "pod", "pod drop", "pod fill", "nipping",
            "topping", "branching", "hoo", "kayi", "ಹೂವು", "ಹೂ ಉದುರು", "ಕಾಯಿ", "ಕುಡಿ ಚಿವುಟ",
        ),
    ):
        return "flowering_pod"

    # 19b. Human food / grain nutritional value (distinct from crop/plant nutrition!)
    if _contains_any(
        text_lower,
        (
            "protein", "calorie", "calories", "fiber", "fibre", "carb", "carbs",
            "folate", "vitamin", "diet", "eating", "eat", "food value", "grain nutrition",
            "human health", "nutrition value", "nutritional value", "ಪ್ರೋಟೀನ್", "ಕ್ಯಾಲೊರಿ", "ಆಹಾರ",
        ),
    ):
        return "grain_nutrition"

    # 20. Crop / Plant Nutrition, Fertilizers & Micronutrients
    if _contains_any(
        text_lower,
        (
            "fertilizer", "fertiliser", "nutrient", "nutrients", "nutrition", "micronutrient",
            "micronutrients", "deficiency", "ssp", "dap", "urea", "nitrogen",
            "phosphorus", "phosphate", "potash", "potassium", "mop",
            "sulfur", "sulphur", "zinc", "znso4", "iron", "feso4",
            "gypsum", "citric", "boron", "borax", "molybdenum", "calcium", "magnesium",
            "nodule", "nodules", "foliar", "stunted", "manure", "gobbara",
            "ಗೊಬ್ಬರ", "ಪೋಷಕಾಂಶ", "ಪೌಷ್ಟಿಕ", "ಸೂಕ್ಷ್ಮ ಪೋಷಕಾಂಶ", "ಕೊರತೆ",
            "ಜಿಂಕ್", "ಸತು", "ಕಬ್ಬಿಣ", "ಸಲ್ಫರ್", "ಜಿಪ್ಸಮ್", "ಯೂರಿಯಾ", "ಡಿಎಪಿ", "ಪೊಟ್ಯಾಶ್", "ಬೋರಾನ್",
        ),
        fuzzy=True,
    ):
        return "fertilizer_nutrients"

    # 21. Organic remedies & bio-inputs
    if _contains_any(
        text_lower,
        (
            "organic", "trichoderma", "pseudomonas", "neem", "fym", "compost", "vermicompost",
            "bio", "savayava", "bevu", "gobar", "jeevamrutha", "panchagavya",
            "ಸಾವಯವ", "ಟ್ರೈಕೋಡರ್ಮಾ", "ಸ್ಯೂಡೋಮೊನಾಸ್", "ಬೇವಿನ", "ಕೊಟ್ಟಿಗೆ", "ಜೈವಿಕ", "ಎರೆಹುಳು",
        ),
    ):
        return "organic_remedy"

    # 22. Soil pH / calcareous / irrigation / moisture
    if _contains_any(
        text_lower,
        (
            "ph", "soil", "alkaline", "calcareous", "lime", "water", "irrigate", "irrigation",
            "drip", "borewell", "rainfed", "moisture", "vertisol", "black soil", "red soil",
            "mannu", "neeru", "ಮಣ್ಣು", "ಪಿಹೆಚ್", "ಸುಣ್ಣ", "ಕ್ಷಾರೀಯ", "ನೀರು", "ನೀರಾವರಿ", "ಹನಿ", "ತೇವಾಂಶ",
        ),
        fuzzy=True,
    ):
        return "soil_ph"

    # 23. Rabi calendar / crop stages / duration
    if _contains_any(
        text_lower,
        (
            "calendar", "stage", "stages", "lifecycle", "life cycle", "duration",
            "how many days", "das", "timeline", "hanta", "dinagalu",
            "ಕ್ಯಾಲೆಂಡರ್", "ಹಂತ", "ಎಷ್ಟು ದಿನ", "ಅವಧಿ", "ದಿನಗಳು",
        ),
    ):
        return "rabi_calendar"

    # 24. Yield, profit & cost
    if _contains_any(
        text_lower,
        (
            "yield", "profit", "income", "cost", "expense", "earning", "how much per acre",
            "iluwari", "labha", "karchu", "ಇಳುವರಿ", "ಲಾಭ", "ಖರ್ಚು", "ವೆಚ್ಚ", "ಆದಾಯ", "ಎಕರೆಗೆ",
        ),
    ):
        return "yield_economics"

    # 25. Sowing timing, seed rate & varieties
    if _contains_any(
        text_lower,
        (
            "variety", "varieties", "seed", "sow", "sowing", "seed rate", "when to sow",
            "kabuli", "desi", "which is best", "best seed", "beeja", "bittane", "tali",
            "ಬೀಜ", "ಬಿತ್ತನೆ", "ತಳಿ", "ಕಾಬೂಲಿ", "ಯಾವುದು ಉತ್ತಮ", "ಬಿತ್ತನೆ ಸಮಯ",
        ),
    ) or _detect_variety(text_lower):
        return "sowing_variety"

    # 26. Taluk-specific profile check (if user asks "about Rona", "tell me Nargund")
    if any(_contains_any(text_lower, toks) for _, toks in _TALUK_PATTERNS):
        return "taluk_info"

    # 27. Basics / overview of Bengal gram itself
    if _contains_any(
        text_lower,
        (
            "bengal gram", "chickpea", "kadale", "chana", "cicer",
            "benefit", "benefits", "why grow", "about gram", "ಕಡಲೆ ಬಗ್ಗೆ", "ಕಡಲೆ ಎಂದರೆ", "ಲಾಭಗಳು",
        ),
    ):
        return "crop_basics"

    return "unknown"


def _handle_next_step(prev_topic: Optional[str], taluk_en: str, taluk_kn: str, slots: dict[str, Any]) -> ChatTurnResult:
    """Guide the farmer smoothly to the logical next step from whatever they just asked."""
    if prev_topic == "apmc_price":
        return ChatTurnResult(
            reply_en=(
                "Next, compare hauling distance and handling costs before choosing a mandi yard. "
                "Open the Mandi Ledger calculator to estimate take-home money, then record your sale or harvest in Field Log."
            ),
            reply_kn=(
                "ಮುಂದೆ, ಮಂಡಿ ಆಯ್ಕೆ ಮಾಡುವ ಮೊದಲು ಸಾಗಾಣಿಕೆ ಮತ್ತು ಹಮಾಲಿ ವೆಚ್ಚ ಹೋಲಿಸಿ. "
                "ನಿವ್ವಳ ಹಣ ಲೆಕ್ಕ ಹಾಕಲು ಮಂಡಿ ದರಪಟ್ಟಿ ತೆರೆಯಿರಿ, ನಂತರ ಕ್ಷೇತ್ರ ದಾಖಲೆಯಲ್ಲಿ ನಿಮ್ಮ ಫಲಿತಾಂಶ ಉಳಿಸಿ."
            ),
            topic="site_market_tool",
            evidence_type="general_tip",
            source_ref="Next step after mandi rate check",
            quick_replies=[
                _qr("calc", "Net profit calc", "ನಿವ್ವಳ ಆದಾಯ ಲೆಕ್ಕ", "How do I use the profit calculator?", "ನಿವ್ವಳ ಆದಾಯ ಲೆಕ್ಕಾಚಾರ ಹೇಗೆ?"),
                _qr("log", "Save harvest log", "ಕಟಾವು ದಾಖಲೆ", "How do I save a field log?", "ಕ್ಷೇತ್ರ ದಾಖಲೆ ಹೇಗೆ ಉಳಿಸುವುದು?"),
                _qr("harvest", "Storage tips", "ಶೇಖರಣೆ ಸಲಹೆ", "How should I store harvested Bengal gram?", "ಕಟಾವು ಮಾಡಿದ ಕಡಲೆ ಶೇಖರಣೆ ಹೇಗೆ?"),
            ],
            deep_link_route="/app/market",
            deep_link_label_en="Open Mandi Ledger",
            deep_link_label_kn="ಮಂಡಿ ದರಪಟ್ಟಿ ತೆರೆಯಿರಿ",
            next_slots=slots,
        )

    if prev_topic in ("disease_clarify", "disease_symptom", "organic_remedy", "pest_management"):
        return ChatTurnResult(
            reply_en=(
                "Next, inspect 3–5 lower stems in the field and upload a clear leaf photo in Disease Screening. "
                "If damage keeps spreading after organic care, request a KVK Hulkoti officer check right away."
            ),
            reply_kn=(
                "ಮುಂದೆ, ಹೊಲದಲ್ಲಿ 3–5 ಕೆಳಗಿನ ಕಾಂಡಗಳನ್ನು ಪರಿಶೀಲಿಸಿ ಮತ್ತು ರೋಗ ತಪಾಸಣೆಯಲ್ಲಿ ಸ್ಪಷ್ಟ ಎಲೆ ಫೋಟೋ ಅಪ್‌ಲೋಡ್ ಮಾಡಿ. "
                "ಸಾವಯವ ಕ್ರಮದ ನಂತರವೂ ಹಾನಿ ಹೆಚ್ಚಾದರೆ ತಕ್ಷಣ ಕೆವಿಕೆ ಹುಲಕೋಟಿ ಅಧಿಕಾರಿ ಸಹಾಯ ಕೇಳಿ."
            ),
            topic="site_disease_tool",
            evidence_type="verified_guide",
            source_ref="Next step after plant health check",
            quick_replies=[
                _qr("cam", "How photo check works", "ಫೋಟೋ ಪರೀಕ್ಷೆ ಹೇಗೆ", "How do I upload a leaf photo?", "ಎಲೆ ಫೋಟೋ ಅಪ್‌ಲೋಡ್ ಹೇಗೆ?"),
                _qr("weather", "Spray weather", "ಸಿಂಪರಣೆ ಹವಾಮಾನ", "What is today's weather?", "ಇಂದಿನ ಹವಾಮಾನ ಹೇಗಿದೆ?"),
                _qr("officer", "Talk to officer", "ಅಧಿಕಾರಿ ಸಹಾಯ", "I want to talk to an officer", "ನನಗೆ ಅಧಿಕಾರಿಯೊಂದಿಗೆ ಮಾತನಾಡಬೇಕು"),
            ],
            deep_link_route="/app/disease",
            deep_link_label_en="Open Disease Screening",
            deep_link_label_kn="ರೋಗ ತಪಾಸಣೆ ತೆರೆಯಿರಿ",
            next_slots=slots,
        )

    if prev_topic in ("sowing_variety", "land_prep", "seed_treatment", "soil_ph", "fertilizer_nutrients"):
        return ChatTurnResult(
            reply_en=(
                f"Next, open Plot & Advisory for {taluk_en} to set your exact soil pH, acreage, and water source. "
                "You will get a 4-stage Rabi crop calendar and a 3-year rotation plan."
            ),
            reply_kn=(
                f"ಮುಂದೆ, {taluk_kn} ತಾಲೂಕಿನ ನಿಮ್ಮ ನಿಖರ ಮಣ್ಣಿನ pH, ಎಕರೆ ಮತ್ತು ನೀರಿನ ಮೂಲ ಹಾಕಲು ತಾಕು ಮತ್ತು ಸಲಹೆ ತೆರೆಯಿರಿ. "
                "ಅಲ್ಲಿ 4 ಹಂತದ ರಬಿ ವೇಳಾಪಟ್ಟಿ ಮತ್ತು 3 ವರ್ಷದ ಬೆಳೆ ಪರಿವರ್ತನೆ ಯೋಜನೆ ಸಿಗುತ್ತದೆ."
            ),
            topic="site_advisory_tool",
            evidence_type="verified_guide",
            source_ref="Next step after plot & seed check",
            quick_replies=[
                _qr("cal", "4-stage calendar", "4 ಹಂತದ ವೇಳಾಪಟ್ಟಿ", "Explain Bengal gram growth stages", "ಕಡಲೆ ಬೆಳೆ ಹಂತಗಳನ್ನು ತಿಳಿಸಿ"),
                _qr("irr", "Watering plan", "ನೀರಾವರಿ ಯೋಜನೆ", "When should I water Bengal gram?", "ಕಡಲೆಗೆ ಯಾವಾಗ ನೀರು ಕೊಡಬೇಕು?"),
                _qr("weed", "Weeding & mulch", "ಕಳೆ ಮತ್ತು ಮಲ್ಚ್", "How do I manage weeds and mulch?", "ಕಳೆ ಮತ್ತು ಮಲ್ಚ್ ನಿರ್ವಹಣೆ ಹೇಗೆ?"),
            ],
            deep_link_route="/app/advisory",
            deep_link_label_en="Open Plot & Advisory",
            deep_link_label_kn="ತಾಕು ಮತ್ತು ಸಲಹೆ ತೆರೆಯಿರಿ",
            next_slots=slots,
        )

    # General guided crop journey when starting or after unknown
    return ChatTurnResult(
        reply_en=(
            "Here is the easiest order to follow for Bengal gram in Gadag: first check soil pH and seed treatment, "
            "then track leaf health and weather, and finally compare APMC rates vs MSP before selling. "
            "Tap any step below to jump right in."
        ),
        reply_kn=(
            "ಗದಗ ಕಡಲೆಗೆ ಈ ಸರಳ ಕ್ರಮ ಅನುಸರಿಸಿ: ಮೊದಲು ಮಣ್ಣಿನ pH ಮತ್ತು ಬೀಜೋಪಚಾರ ನೋಡಿ, "
            "ನಂತರ ಎಲೆ ಆರೋಗ್ಯ ಮತ್ತು ಹವಾಮಾನ ಪರಿಶೀಲಿಸಿ, ಕೊನೆಗೆ ಮಾರುವ ಮುನ್ನ ಎಪಿಎಂಸಿ ದರ ಮತ್ತು ಎಂಎಸ್‌ಪಿ ಹೋಲಿಸಿ. "
            "ಯಾವುದಾದರೂ ಹಂತವನ್ನು ಆಯ್ಕೆ ಮಾಡಿ."
        ),
        topic="capabilities",
        evidence_type="verified_guide",
        source_ref="KadaleKendra guided crop checklist",
        quick_replies=[
            _qr("sow", "1. Sowing & seeds", "1. ಬಿತ್ತನೆ ಮತ್ತು ಬೀಜ", "How should I sow Bengal gram?", "ಕಡಲೆ ಬಿತ್ತನೆ ಮತ್ತು ಬೀಜೋಪಚಾರ ಹೇಗೆ?"),
            _qr("plant", "2. Leaf & pest care", "2. ಎಲೆ ಮತ್ತು ಕೀಟ", "My Bengal gram plant has a problem", "ನನ್ನ ಕಡಲೆ ಗಿಡಕ್ಕೆ ರೋಗ ಬಂದಿದೆ"),
            _qr("mandi", "3. Mandi & MSP", "3. ಮಂಡಿ ಮತ್ತು ಎಂಎಸ್‌ಪಿ", "What is today's APMC rate?", "ಇಂದಿನ ಎಪಿಎಂಸಿ ಕಡಲೆ ಬೆಲೆ ಎಷ್ಟು?"),
        ],
        next_slots=slots,
    )


def _handle_disease_symptom(
    text_lower: str,
    taluk_info: Optional[TalukInfo],
    slots: dict[str, Any],
) -> ChatTurnResult:
    taluk_en = taluk_info.name_en if taluk_info else "Gadag"
    taluk_kn = taluk_info.name_kn if taluk_info else "ಗದಗ"
    ph_val = float(taluk_info.default_ph) if taluk_info else 7.6

    has_yellow = _contains_any(text_lower, ("yellow", "pale", "chlorosis", "ಹಳದಿ", "haladi"))
    has_wilt = _contains_any(text_lower, ("wilt", "droop", "badive", "badide", "ಸೊರಗು", "ಬಾಡಿ", "badi"))
    has_dry_root = _contains_any(text_lower, ("dry", "drying", "root", "collar", "ಒಣಗಿ", "ಬೇರು", "beru"))
    has_spots = _contains_any(text_lower, ("spot", "brown", "black", "blight", "lesion", "ಚುಕ್ಕೆ", "ಕಂದು", "ಕಪ್ಪು", "chukke", "kandu"))

    if has_spots:
        protocol_en = get_organic_protocol("Ascochyta Blight", "en")
        protocol_kn = get_organic_protocol("Ascochyta Blight", "kn")
        bio_hint = "Pseudomonas fluorescens (5 g/L) or Neem oil (3 ml/L)" if protocol_en else "Neem oil (3 ml/L)"
        bio_hint_kn = "ಸ್ಯೂಡೋಮೊನಾಸ್ (5 ಗ್ರಾಂ/ಲೀ) ಅಥವಾ ಬೇವಿನ ಎಣ್ಣೆ (3 ಮಿಲಿ/ಲೀ)" if protocol_kn else "ಬೇವಿನ ಎಣ್ಣೆ (3 ಮಿಲಿ/ಲೀ)"
        return ChatTurnResult(
            reply_en=(
                f"Brown spots on leaves can point to Ascochyta Blight, especially in cool damp weather. "
                f"Avoid overhead watering and spray {bio_hint} early morning. "
                "Please show a clear leaf photo in Disease Screening or ask an officer to confirm."
            ),
            reply_kn=(
                f"ಎಲೆಗಳ ಮೇಲೆ ಕಂದು ಚುಕ್ಕೆಗಳು ಅಸ್ಕೋಕೈಟಾ ಬ್ಲೈಟ್ ಲಕ್ಷಣವಾಗಿರಬಹುದು, ವಿಶೇಷವಾಗಿ ತಂಪು ತೇವ ಹವೆಯಲ್ಲಿ. "
                f"ಮೇಲಿನಿಂದ ನೀರು ಹಾಯಿಸಬೇಡಿ ಮತ್ತು ಬೆಳಿಗ್ಗೆ {bio_hint_kn} ಸಿಂಪಡಿಸಿ. "
                "ಖಚಿತಪಡಿಸಲು ರೋಗ ತಪಾಸಣೆಯಲ್ಲಿ ಫೋಟೋ ತೋರಿಸಿ ಅಥವಾ ಅಧಿಕಾರಿಯನ್ನು ಕೇಳಿ."
            ),
            topic="disease_symptom",
            evidence_type="verified_guide",
            source_ref="KVK Hulkoti Organic Protocol · Ascochyta Blight",
            quick_replies=[
                _qr("cam", "Upload leaf photo", "ಎಲೆ ಫೋಟೋ ಪರೀಕ್ಷೆ", "How do I upload a leaf photo?", "ಎಲೆ ಫೋಟೋ ಅಪ್‌ಲೋಡ್ ಹೇಗೆ?"),
                _qr("org_more", "More organic steps", "ಇನ್ನಷ್ಟು ಸಾವಯವ ಕ್ರಮ", "Tell me organic care steps", "ಸಾವಯವ ಆರೈಕೆ ಕ್ರಮ ಹೇಳಿ"),
                _qr("officer", "Talk to officer", "ಅಧಿಕಾರಿ ಸಹಾಯ", "I want to talk to an officer", "ನನಗೆ ಅಧಿಕಾರಿಯೊಂದಿಗೆ ಮಾತನಾಡಬೇಕು"),
            ],
            deep_link_route="/app/disease",
            deep_link_label_en="Open Disease Screening",
            deep_link_label_kn="ರೋಗ ತಪಾಸಣೆ ತೆರೆಯಿರಿ",
            next_slots={"taluk": taluk_info.id if taluk_info else "gadag", "condition": "Ascochyta Blight", "awaiting_symptom": False},
        )

    if has_wilt:
        return ChatTurnResult(
            reply_en=(
                "Sudden wilting can be Fusarium Wilt; already-wilted plants cannot recover, so remove them early to protect healthy rows. "
                "Drench nearby healthy roots with Trichoderma viride (5 g/L) plus Pseudomonas (5 g/L). "
                "Split 3 lower stems lengthwise to check for dark-brown lines inside before treating."
            ),
            reply_kn=(
                "ಗಿಡಗಳು ಹಠಾತ್ ಬಾಡಿದರೆ ಅದು ಫ್ಯುಸೇರಿಯಂ ಸೊರಗು ರೋಗವಿರಬಹುದು; ಪೂರ್ತಿ ಬಾಡಿದ ಗಿಡಗಳು ಚೇತರಿಸಿಕೊಳ್ಳುವುದಿಲ್ಲ, ಅವನ್ನು ತಕ್ಷಣ ಕಿತ್ತುಹಾಕಿ. "
                "ಪಕ್ಕದ ಆರೋಗ್ಯಕರ ಸಾಲುಗಳ ಬುಡಕ್ಕೆ ಟ್ರೈಕೋಡರ್ಮಾ (5 ಗ್ರಾಂ/ಲೀ) ಮತ್ತು ಸ್ಯೂಡೋಮೊನಾಸ್ (5 ಗ್ರಾಂ/ಲೀ) ಸುರಿಯಿರಿ. "
                "ಖಚಿತಪಡಿಸಲು ಕೆಳಗಿನ ಕಾಂಡವನ್ನು ಉದ್ದವಾಗಿ ಸೀಳಿ ಕಂದು ಗೆರೆ ಇದೆಯೇ ನೋಡಿ."
            ),
            topic="disease_symptom",
            evidence_type="verified_guide",
            source_ref="KVK Hulkoti Organic Protocol · Fusarium Wilt",
            quick_replies=[
                _qr("cam", "Check leaf photo", "ಎಲೆ ಫೋಟೋ ಪರೀಕ್ಷೆ", "How do I upload a leaf photo?", "ಎಲೆ ಫೋಟೋ ಅಪ್‌ಲೋಡ್ ಹೇಗೆ?"),
                _qr("rot", "Rotation tip", "ಬೆಳೆ ಪರಿವರ್ತನೆ", "What crop rotation prevents wilt?", "ಸೊರಗು ತಡೆಯಲು ಬೆಳೆ ಪರಿವರ್ತನೆ ಹೇಗೆ?"),
                _qr("officer", "Talk to officer", "ಅಧಿಕಾರಿ ಸಹಾಯ", "I want to talk to an officer", "ನನಗೆ ಅಧಿಕಾರಿಯೊಂದಿಗೆ ಮಾತನಾಡಬೇಕು"),
            ],
            deep_link_route="/app/disease",
            deep_link_label_en="Open Disease Screening",
            deep_link_label_kn="ರೋಗ ತಪಾಸಣೆ ತೆರೆಯಿರಿ",
            next_slots={"taluk": taluk_info.id if taluk_info else "gadag", "condition": "Fusarium Wilt", "awaiting_symptom": False},
        )

    if has_dry_root:
        return ChatTurnResult(
            reply_en=(
                "Drying plants with brittle roots can point to Dry Root Rot during heat or low soil moisture. "
                "Give one light protective irrigation if the soil is parched, and drench nearby healthy rows with Trichoderma viride (5 g/L). "
                "Check the lower stem near the soil for dry dark rot, or consult an officer."
            ),
            reply_kn=(
                "ಬಿಸಿಲು ಮತ್ತು ತೇವಾಂಶ ಕೊರತೆಯಲ್ಲಿ ಗಿಡ ಒಣಗಿದರೆ ಅದು ಒಣ ಬೇರು ಕೊಳೆ ರೋಗವಿರಬಹುದು. "
                "ಮಣ್ಣು ತುಂಬಾ ಒಣಗಿದ್ದರೆ ಒಂದು ಹಗುರ ರಕ್ಷಣಾ ನೀರು ಕೊಟ್ಟು, ಪಕ್ಕದ ಆರೋಗ್ಯಕರ ಗಿಡಗಳಿಗೆ ಟ್ರೈಕೋಡರ್ಮಾ (5 ಗ್ರಾಂ/ಲೀ) ಸುರಿಯಿರಿ. "
                "ಬೇರಿನ ಬುಡದಲ್ಲಿ ಕಪ್ಪು ಒಣ ಕೊಳೆ ಇದೆಯೇ ನೋಡಿ ಅಥವಾ ಅಧಿಕಾರಿಯನ್ನು ಕೇಳಿ."
            ),
            topic="disease_symptom",
            evidence_type="verified_guide",
            source_ref="KVK Hulkoti Organic Protocol · Dry Root Rot",
            quick_replies=[
                _qr("irr", "Watering tip", "ನೀರಾವರಿ ಸಲಹೆ", "When should I water Bengal gram?", "ಕಡಲೆಗೆ ಯಾವಾಗ ನೀರು ಕೊಡಬೇಕು?"),
                _qr("weather", "Check weather", "ಹವಾಮಾನ ನೋಡಿ", "What is today's weather?", "ಇಂದಿನ ಹವಾಮಾನ ಹೇಗಿದೆ?"),
                _qr("officer", "Talk to officer", "ಅಧಿಕಾರಿ ಸಹಾಯ", "I want to talk to an officer", "ನನಗೆ ಅಧಿಕಾರಿಯೊಂದಿಗೆ ಮಾತನಾಡಬೇಕು"),
            ],
            deep_link_route="/app/disease",
            deep_link_label_en="Open Disease Screening",
            deep_link_label_kn="ರೋಗ ತಪಾಸಣೆ ತೆರೆಯಿರಿ",
            next_slots={"taluk": taluk_info.id if taluk_info else "gadag", "condition": "Dry Root Rot", "awaiting_symptom": False},
        )

    if has_yellow:
        if ph_val > 7.8:
            return ChatTurnResult(
                reply_en=(
                    f"In {taluk_en}, soil pH is {ph_val:.1f}, so yellow young leaves are often linked to alkaline lime soil locking out iron. "
                    "Do not assume wilt right away — check if the stem inside stays green or turns brown. "
                    "KVK Hulkoti recommends foliar 0.5% FeSO4 with 0.1% citric acid at 25–30 DAS plus basal ZnSO4 (10 kg/acre)."
                ),
                reply_kn=(
                    f"{taluk_kn} ತಾಲೂಕಿನ ಮಣ್ಣಿನ pH {ph_val:.1f} ಇರುವುದರಿಂದ ಹೊಸ ಎಲೆ ಹಳದಿಯಾಗಲು ಸುಣ್ಣದ ಕ್ಷಾರೀಯತೆ ಕಾರಣವಿರಬಹುದು. "
                    "ತಕ್ಷಣ ಸೊರಗು ರೋಗ ಎಂದು ಭಾವಿಸಬೇಡಿ; ಕಾಂಡವನ್ನು ಸೀಳಿ ಒಳಗೆ ಹಸಿರು ಇದೆಯೇ ಅಥವಾ ಕಂದು ಬಣ್ಣವಿದೆಯೇ ನೋಡಿ. "
                    "ಕೆವಿಕೆ ಹುಲಕೋಟಿ ಪ್ರಕಾರ 25–30 ದಿನಗಳಲ್ಲಿ 0.5% FeSO4 ಮತ್ತು 0.1% ಸಿಟ್ರಿಕ್ ಆಮ್ಲ ಸಿಂಪರಣೆ ಉಪಯುಕ್ತ."
                ),
                topic="disease_symptom",
                evidence_type="verified_guide",
                source_ref=f"{taluk_en} Soil Baseline (pH {ph_val:.1f}) · KVK Hulkoti",
                quick_replies=[
                    _qr("cam", "Check leaf photo", "ಎಲೆ ಫೋಟೋ ಪರೀಕ್ಷೆ", "How do I upload a leaf photo?", "ಎಲೆ ಫೋಟೋ ಅಪ್‌ಲೋಡ್ ಹೇಗೆ?"),
                    _qr("soil", "Soil pH details", "ಮಣ್ಣಿನ pH ವಿವರ", "Tell me about my soil pH", "ನನ್ನ ಮಣ್ಣಿನ pH ಬಗ್ಗೆ ಹೇಳಿ"),
                    _qr("officer", "Talk to officer", "ಅಧಿಕಾರಿ ಸಹಾಯ", "I want to talk to an officer", "ನನಗೆ ಅಧಿಕಾರಿಯೊಂದಿಗೆ ಮಾತನಾಡಬೇಕು"),
                ],
                deep_link_route="/app/disease",
                deep_link_label_en="Open Disease Screening",
                deep_link_label_kn="ರೋಗ ತಪಾಸಣೆ ತೆರೆಯಿರಿ",
                next_slots={"taluk": taluk_info.id if taluk_info else "gadag", "awaiting_symptom": False},
            )
        return ChatTurnResult(
            reply_en=(
                "Yellow leaves can come from moisture stress, weak nutrients, or early wilt. "
                "Check whether plants stay firm or droop during the afternoon, and split one lower stem if wilting starts. "
                "Take a clear photo in Disease Screening so we can check it together."
            ),
            reply_kn=(
                "ಎಲೆಗಳು ಹಳದಿಯಾಗಲು ತೇವಾಂಶದ ಒತ್ತಡ, ಪೋಷಕಾಂಶ ಕೊರತೆ ಅಥವಾ ಆರಂಭಿಕ ಸೊರಗು ಕಾರಣವಿರಬಹುದು. "
                "ಮಧ್ಯಾಹ್ನದ ವೇಳೆ ಗಿಡಗಳು ನೇರವಾಗಿವೆಯೇ ಅಥವಾ ಬಾಡುತ್ತವೆಯೇ ನೋಡಿ. "
                "ಇನ್ನಷ್ಟು ಸ್ಪಷ್ಟವಾಗಿ ನೋಡಲು ರೋಗ ತಪಾಸಣೆಯಲ್ಲಿ ಫೋಟೋ ತೆಗೆಯಿರಿ."
            ),
            topic="disease_symptom",
            evidence_type="general_tip",
            source_ref="General Bengal gram field check",
            quick_replies=[
                _qr("cam", "Check leaf photo", "ಎಲೆ ಫೋಟೋ ಪರೀಕ್ಷೆ", "How do I upload a leaf photo?", "ಎಲೆ ಫೋಟೋ ಅಪ್‌ಲೋಡ್ ಹೇಗೆ?"),
                _qr("wilt", "Plants are wilting", "ಗಿಡ ಬಾಡಿವೆ", "Plants are wilting and drying", "ಗಿಡಗಳು ಬಾಡಿ ಒಣಗುತ್ತಿವೆ"),
                _qr("officer", "Talk to officer", "ಅಧಿಕಾರಿ ಸಹಾಯ", "I want to talk to an officer", "ನನಗೆ ಅಧಿಕಾರಿಯೊಂದಿಗೆ ಮಾತನಾಡಬೇಕು"),
            ],
            deep_link_route="/app/disease",
            deep_link_label_en="Open Disease Screening",
            deep_link_label_kn="ರೋಗ ತಪಾಸಣೆ ತೆರೆಯಿರಿ",
            next_slots={"taluk": taluk_info.id if taluk_info else "gadag", "awaiting_symptom": False},
        )

    return ChatTurnResult(
        reply_en=(
            "I am here to help check your Bengal gram plants step by step. "
            "Are the leaves turning yellow, are the plants wilting and drying, or do you see brown spots on the leaves?"
        ),
        reply_kn=(
            "ನಿಮ್ಮ ಕಡಲೆ ಗಿಡದ ಸಮಸ್ಯೆಯನ್ನು ಒಟ್ಟಿಗೆ ಹಂತ ಹಂತವಾಗಿ ನೋಡೋಣ. "
            "ಎಲೆಗಳು ಹಳದಿ ಆಗಿವೆಯಾ, ಗಿಡಗಳು ಬಾಡಿ ಒಣಗುತ್ತಿವೆಯಾ, ಅಥವಾ ಎಲೆ ಮೇಲೆ ಕಂದು ಚುಕ್ಕೆಗಳಿವೆಯಾ?"
        ),
        topic="disease_clarify",
        evidence_type="verified_guide",
        source_ref="Symptom check · Step 1 of 2",
        quick_replies=_symptom_clarification_replies(),
        deep_link_route="/app/disease",
        deep_link_label_en="Open Disease Screening",
        deep_link_label_kn="ರೋಗ ತಪಾಸಣೆ ತೆರೆಯಿರಿ",
        next_slots={**slots, "awaiting_symptom": True},
    )


def _build_fact_pack(
    taluk_info: Optional[TalukInfo],
    latest_apmc_text: str,
    live_weather_text: str = "",
) -> str:
    taluk_line = (
        f"Active taluk: {taluk_info.name_en} ({taluk_info.dominant_soil}, pH {taluk_info.default_ph:.1f}, "
        f"avg Rabi rain {taluk_info.avg_rabi_rainfall_mm:.0f} mm, moisture {taluk_info.avg_moisture_index:.2f}, "
        f"nearest APMC {taluk_info.nearest_apmc} at {taluk_info.haulage_km:.1f} km)."
        if taluk_info
        else "District: Gadag, Karnataka (7 taluks: Gadag, Rona, Nargund, Shirahatti, Mundaragi, Gajendragad, Lakshmeshwar)."
    )
    return (
        f"{taluk_line} {live_weather_text} {latest_apmc_text} "
        "MSP: RMS 2026-27 ₹5,875/qtl, RMS 2027-28 ₹5,958/qtl, CACP cost ₹3,751/qtl. "
        "Varieties: JG-11 (98d, wilt-tolerant), Super Annigeri-1 (100d), JAKI-9218 (105d, bold desi), JG-14 (95d, late sowing), Kabuli Kripa (110d, needs moisture). "
        "Seed biopriming: Trichoderma viride 4 g/kg + Rhizobium & PSB 25 g/kg. "
        "Alkaline pH >7.8: basal ZnSO4 10 kg/acre + gypsum 50 kg/acre, foliar 0.5% FeSO4 + 0.1% citric acid at 25-30 DAS. "
        "Spacing & harvest: 30x10 cm (45x10 cm rainfed) at 5-7 cm depth; harvest at 85% straw-yellow pods, sun-dry to 10-11% moisture. "
        "Morphology: erect/semi-spreading herb (30-60 cm tall) with glandular hairs secreting mild malic acid, deep taproot + pink Rhizobium nodules, "
        "ribbed branching stems, imparipinnate compound leaves (11-17 paired serrated leaflets), solitary axillary white (Kabuli) or pink/violet (Desi) flowers, "
        "inflated beaked 1.5-3 cm pods with 1-2 seeds (angular brown Desi vs larger smooth cream-white Kabuli). "
        "Yellow-leaf nutrition rule: young top leaves yellow w/ green veins = Iron (Fe) in pH >7.8; older lower leaves pale = Nitrogen/nodulation; stunted pale young leaves = Zinc/Sulfur. "
        "Regenerative farming: 5 indicators x 20 pts = 100 (Soil Organic Matter, Ground Cover, Rotation Diversity, Moisture Efficiency, Nutrient Cycling); "
        "3-year plan — Y1 biopriming + Kharif stubble mulch + 2 t/acre compost, Y2 sorghum/millet break + zero/strip-till + marigold/coriander borders, "
        "Y3 continuous residue + bund Gliricidia loppings + 20-25% less synthetic phosphate. "
        "Water: rainfed dust mulch 22-25 DAS; borewell 35-40 & 55-60 DAS; drip 18-22 mm/week; never pond water. "
        "Pests: 4 Helicoverpa pheromone traps/acre + 10 bird perches/acre at 35 DAS, NSKE 5% or HaNPV (250 LE/acre) when >5 moths/night. "
        "Diseases: Fusarium Wilt, Dry Root Rot, Ascochyta Blight — organic only (Trichoderma/Pseudomonas 5 g/L, Neem oil 3 ml/L). "
        "Website pages: District Overview (/app/overview), Plot & Advisory (/app/advisory), Disease Screening (/app/disease, camera + 15 MB upload + organic steps), "
        "APMC Mandi & MSP (/app/market, chart + net calculator), Field Feedback Log (/app/logs, voice/text + CSV), Ask Kadale Sathi (/app/assistant). "
        "Features: Kannada/English toggle, Low-Bandwidth Mode, Hold to Speak / Tap Mode, 0.85x Slow replay, Google or Email login."
    )


def _try_gemini_grounded_reply(
    *,
    lang: SupportedLang,
    farmer_message: str,
    fact_pack: str,
    draft_reply: Optional[str],
    source_ref: str,
    settings: Settings,
) -> Optional[str]:
    """Use Gemini REST API strictly grounded in KadaleKendra facts for open-ended Q&A or phrasing polish."""
    if not settings.has_gemini_key:
        return None
    lang_label = "simple everyday Gadag-Dharwad Kannada (ಕನ್ನಡ script)" if lang == "kn" else "simple plain Indian English"
    if draft_reply:
        prompt = (
            "Rewrite this verified Gadag Bengal gram farming reply so it sounds warm, patient, "
            f"respectful, and natural in {lang_label}.\n"
            "STRICT RULES:\n"
            "- Use ONLY facts already in the draft reply below. Do NOT add numbers, chemical names, dosages, or promises.\n"
            "- Return 1 to 3 short sentences only (plain text, no markdown, no bullets, no emojis).\n"
            "- Never mention AI, chatbot, LLM, model, algorithm, confidence score, or token.\n"
            f"Farmer asked: {farmer_message[:300]}\n"
            f"Verified draft ({source_ref}): {draft_reply}"
        )
    else:
        prompt = (
            f"You are Kadale Sathi, a warm, knowledgeable agricultural advisor for KadaleKendra in Gadag District, Karnataka (primary focus: Bengal gram / chickpea, plus practical Gadag dryland crop context when asked what to grow). "
            f"Directly analyze and answer the user's exact question in {lang_label} using the live weather, taluk, soil, APMC data, and agronomy facts below.\n"
            "STRICT RULES:\n"
            "- Answer what the user ACTUALLY asked! Never just repeat the weather summary unless they asked for the weather.\n"
            "- Return 2 to 3 concise, helpful, practical plain sentences (no markdown, no bullets, no emojis).\n"
            "- Ground numbers in the fact pack; do NOT invent live prices, guaranteed yields, or chemical pesticide/fungicide dosages (refer chemical choices to KVK Hulkoti, +91 9480552339).\n"
            "- Never mention AI, chatbot, LLM, model, algorithm, confidence score, or token.\n"
            f"Live context & verified fact pack: {fact_pack}\n"
            f"User question: {farmer_message[:500]}"
        )
    url = (
        f"https://generativelanguage.googleapis.com/v1beta/models/"
        f"{settings.gemini_vision_model}:generateContent"
    )
    gen_config: dict[str, Any] = {
        "temperature": 0.35,
        "maxOutputTokens": 512,
    }
    if "2.5" in settings.gemini_vision_model:
        gen_config["thinkingConfig"] = {"thinkingBudget": 0}
    payload = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": gen_config,
    }
    try:
        with _HTTP_CLIENT_FACTORY(min(max(settings.gemini_timeout_seconds, 10.0), 15.0)) as client:
            resp = client.post(url, params={"key": settings.gemini_api_key.strip()}, json=payload)
            resp.raise_for_status()
            data = resp.json()
        text = (
            data.get("candidates", [{}])[0]
            .get("content", {})
            .get("parts", [{}])[0]
            .get("text", "")
        )
        cleaned = _sanitize_reply(text)
        if cleaned and not _BANNED_JARGON_RE.search(cleaned):
            return cleaned
    except Exception as exc:
        logger.warning("Gemini chat request skipped (%s); using verified template.", exc)
    return None


def generate_chat_turn(
    *,
    db: Client,
    message: str,
    lang: SupportedLang,
    active_taluk: TalukId,
    prev_topic: Optional[str] = None,
    slots: Optional[dict[str, Any]] = None,
    unclear_count: int = 0,
    low_bandwidth: bool = False,
    settings: Optional[Settings] = None,
) -> ChatTurnResult:
    cfg = settings or get_settings()
    clean_msg = message.strip()
    text_lower = clean_msg.lower()
    active_slots = dict(slots or {})

    detected_taluk = _detect_taluk(text_lower, active_taluk)
    try:
        taluk_info: Optional[TalukInfo] = fetch_taluk_by_id(db, detected_taluk)
    except HTTPException:
        taluk_info = None

    taluk_en = taluk_info.name_en if taluk_info else detected_taluk.title()
    taluk_kn = taluk_info.name_kn if taluk_info else detected_taluk

    topic = _detect_topic(text_lower, prev_topic, active_slots)
    apmc_name = _nearest_apmc(detected_taluk)
    msp = int(round(MSP_BENCHMARKS_INR_QTL["2027-28"]))
    cost = int(round(PRODUCTION_COST_INR_QTL))

    result: ChatTurnResult

    if topic == "greeting":
        result = ChatTurnResult(
            reply_en=(
                f"Namaskara! I am Kadale Sathi, here to help with Bengal gram in {taluk_en} and how to use KadaleKendra. "
                "Ask me anything about sowing, soil, diseases, pests, harvest, storage, weather, or mandi rates."
            ),
            reply_kn=(
                f"ನಮಸ್ಕಾರ! ನಾನು ಕಡಲೆ ಸಾಥಿ, {taluk_kn} ಕಡಲೆ ಬೆಳೆ ಮತ್ತು ಕಡಲೆ ಕೇಂದ್ರ ವೆಬ್‌ಸೈಟ್ ಬಳಕೆಗೆ ಸಹಾಯ ಮಾಡುತ್ತೇನೆ. "
                "ಬಿತ್ತನೆ, ಮಣ್ಣು, ರೋಗ, ಕೀಟ, ಕಟಾವು, ಹವಾಮಾನ ಅಥವಾ ಮಂಡಿ ದರ ಬಗ್ಗೆ ಏನು ಬೇಕಾದರೂ ಕೇಳಿ."
            ),
            topic="greeting",
            evidence_type="general_tip",
            source_ref="KadaleKendra welcome guide",
            quick_replies=starter_quick_replies()[:3],
            next_slots={"taluk": detected_taluk},
        )

    elif topic == "next_step":
        result = _handle_next_step(prev_topic, taluk_en, taluk_kn, {"taluk": detected_taluk})

    elif topic == "capabilities":
        result = ChatTurnResult(
            reply_en=(
                "I can answer questions on Bengal gram sowing, varieties, soil pH, watering, fertilizers, weeds, diseases, pests, harvest, storage, and regenerative farming. "
                "I also share live Gadag weather, APMC rates vs MSP, and step-by-step help for every page on KadaleKendra."
            ),
            reply_kn=(
                "ಕಡಲೆ ಬಿತ್ತನೆ, ತಳಿಗಳು, ಮಣ್ಣಿನ pH, ನೀರಾವರಿ, ಗೊಬ್ಬರ, ಕಳೆ, ರೋಗ, ಕೀಟ, ಕಟಾವು, ಶೇಖರಣೆ ಮತ್ತು ಪುನರುತ್ಪಾದಕ ಕೃಷಿ ಬಗ್ಗೆ ಕೇಳಬಹುದು. "
                "ಹಾಗೆಯೇ ಗದಗ ಹವಾಮಾನ, ಎಪಿಎಂಸಿ ದರ ಮತ್ತು ಕಡಲೆ ಕೇಂದ್ರದ ಎಲ್ಲಾ ವಿಭಾಗಗಳ ಬಳಕೆಯನ್ನೂ ವಿವರಿಸುತ್ತೇನೆ."
            ),
            topic="capabilities",
            evidence_type="verified_guide",
            source_ref="KadaleKendra full topic guide",
            quick_replies=[
                _qr("regen", "Regenerative farming", "ಪುನರುತ್ಪಾದಕ ಕೃಷಿ", "What is regenerative farming for Bengal gram?", "ಕಡಲೆಗೆ ಪುನರುತ್ಪಾದಕ ಕೃಷಿ ಎಂದರೇನು?"),
                _qr("sow", "Sowing & seeds", "ಬಿತ್ತನೆ ಮತ್ತು ಬೀಜ", "How should I sow Bengal gram?", "ಕಡಲೆ ಬಿತ್ತನೆ ಮತ್ತು ಬೀಜೋಪಚಾರ ಹೇಗೆ?"),
                _qr("site", "Website guide", "ವೆಬ್‌ಸೈಟ್ ಮಾರ್ಗದರ್ಶಿ", "How do I use KadaleKendra?", "ಕಡಲೆ ಕೇಂದ್ರ ವೆಬ್‌ಸೈಟ್ ಹೇಗೆ ಬಳಸುವುದು?"),
            ],
            next_slots={"taluk": detected_taluk},
        )

    elif topic == "regen_overview":
        result = ChatTurnResult(
            reply_en=(
                "Regenerative farming rebuilds living soil instead of wearing it out: keep crop stubble as surface mulch, disturb soil less, rotate Bengal gram with sorghum or millet, and rely on compost and bio-inputs. "
                "In Gadag dryland black soils, this holds more rain moisture, suppresses wilt spores, and cuts chemical spray costs over time."
            ),
            reply_kn=(
                "ಪುನರುತ್ಪಾದಕ ಕೃಷಿ ಎಂದರೆ ಮಣ್ಣನ್ನು ಸವಕಳಿಯಾಗದಂತೆ ಜೀವಂತವಾಗಿ ಬೆಳೆಸುವ ವಿಧಾನ: ಬೆಳೆ ಉಳಿಕೆಯನ್ನು ಮಲ್ಚ್ ಆಗಿ ಇಡಿ, ಉಳುಮೆ ಕಡಿಮೆ ಮಾಡಿ, ಜೋಳ ಅಥವಾ ಸಜ್ಜೆಯೊಂದಿಗೆ ಬೆಳೆ ಪರಿವರ್ತನೆ ಮಾಡಿ ಮತ್ತು ಕಾಂಪೋಸ್ಟ್-ಜೈವಿಕ ಒಳಸುರಿ ಬಳಸಿ. "
                "ಗದಗ ಕಪ್ಪು ಮಣ್ಣಿನಲ್ಲಿ ಇದು ಮಳೆ ತೇವಾಂಶ ಉಳಿಸಿ ಸೊರಗು ರೋಗ ತಗ್ಗಿಸುತ್ತದೆ."
            ),
            topic="regen_overview",
            evidence_type="verified_guide",
            source_ref="KVK Hulkoti regenerative Bengal gram guide",
            quick_replies=[
                _qr("r3", "3-year transition plan", "3 ವರ್ಷದ ಯೋಜನೆ", "Show the 3-year regenerative plan", "3 ವರ್ಷದ ಪುನರುತ್ಪಾದಕ ಯೋಜನೆ ಹೇಳಿ"),
                _qr("rscore", "How score works", "ಸ್ಕೋರ್ ಲೆಕ್ಕಾಚಾರ", "How is my regenerative score calculated?", "ಪುನರುತ್ಪಾದಕ ಸೂಚ್ಯಂಕ ಹೇಗೆ ಲೆಕ್ಕ ಹಾಕಲಾಗುತ್ತದೆ?"),
                _qr("rben", "Farmer benefits", "ರೈತರಿಗೆ ಲಾಭ", "What are the benefits of regenerative farming?", "ಪುನರುತ್ಪಾದಕ ಕೃಷಿಯ ಲಾಭಗಳೇನು?"),
            ],
            deep_link_route="/app/advisory",
            deep_link_label_en="Open 3-Year Plan",
            deep_link_label_kn="3 ವರ್ಷದ ಯೋಜನೆ ನೋಡಿ",
            next_slots={"taluk": detected_taluk},
        )

    elif topic == "regen_score":
        result = ChatTurnResult(
            reply_en=(
                "Your Regenerative Score (0–100) sums 5 equal 20-point checks: Soil Organic Matter, Ground Cover, Crop Rotation Diversity, Residual Moisture Efficiency, and Nutrient Cycling. "
                "Fastest boosts are retaining crop residue (+6.5 cover, +2 moisture), adding FYM/compost (+5.5), rotating after sorghum/millet (18/20), and Trichoderma seed priming (+4.5)."
            ),
            reply_kn=(
                "ನಿಮ್ಮ ಪುನರುತ್ಪಾದಕ ಸೂಚ್ಯಂಕ (0–100) 5 ಸಮಾನ 20 ಅಂಕದ ಅಂಶಗಳನ್ನು ಸೇರಿಸುತ್ತದೆ: ಮಣ್ಣಿನ ಸಾವಯವ ಪದಾರ್ಥ, ನೆಲದ ಹೊದಿಕೆ, ಬೆಳೆ ಪರಿವರ್ತನೆ, ತೇವಾಂಶ ದಕ್ಷತೆ ಮತ್ತು ಪೋಷಕಾಂಶ ಚಕ್ರೀಕರಣ. "
                "ಬೆಳೆ ಉಳಿಕೆ ಮಲ್ಚ್, ಕೊಟ್ಟಿಗೆ ಗೊಬ್ಬರ, ಜೋಳ/ಸಜ್ಜೆ ಪರಿವರ್ತನೆ ಮತ್ತು ಟ್ರೈಕೋಡರ್ಮಾ ಬೀಜೋಪಚಾರದಿಂದ ಸ್ಕೋರ್ ವೇಗವಾಗಿ ಹೆಚ್ಚುತ್ತದೆ."
            ),
            topic="regen_score",
            evidence_type="verified_guide",
            source_ref="KadaleKendra 5-indicator Regenerative Score",
            quick_replies=[
                _qr("r3", "3-year transition plan", "3 ವರ್ಷದ ಯೋಜನೆ", "Show the 3-year regenerative plan", "3 ವರ್ಷದ ಪುನರುತ್ಪಾದಕ ಯೋಜನೆ ಹೇಳಿ"),
                _qr("rmulch", "Residue mulch", "ಬೆಳೆ ಉಳಿಕೆ ಮಲ್ಚ್", "Should I keep or burn crop stubble?", "ಬೆಳೆ ಉಳಿಕೆ ಇಡಬೇಕಾ ಅಥವಾ ಸುಡಬೇಕಾ?"),
            ],
            deep_link_route="/app/overview",
            deep_link_label_en="View District Score",
            deep_link_label_kn="ಜಿಲ್ಲಾ ಸೂಚ್ಯಂಕ ನೋಡಿ",
            next_slots={"taluk": detected_taluk},
        )

    elif topic == "regen_3year_plan":
        result = ChatTurnResult(
            reply_en=(
                "Year 1: bioprime seeds, retain Kharif stubble, and add 2 tonnes/acre enriched compost with Zn/Fe where pH > 7.8. "
                "Year 2: rotate with sorghum or millet using strip-till plus marigold/coriander borders and NSKE 5%. "
                "Year 3: keep continuous residue with bund Gliricidia loppings and trim synthetic phosphate by 20–25%."
            ),
            reply_kn=(
                "ವರ್ಷ 1: ಬೀಜೋಪಚಾರ, ಮುಂಗಾರು ಬೆಳೆ ಉಳಿಕೆ ಮಲ್ಚ್ ಮತ್ತು ಎಕರೆಗೆ 2 ಟನ್ ಪುಷ್ಟೀಕರಿಸಿದ ಕಾಂಪೋಸ್ಟ್ ಹಾಕಿ. "
                "ವರ್ಷ 2: ಜೋಳ/ಸಜ್ಜೆ ಪರಿವರ್ತನೆ, ಕಡಿಮೆ ಉಳುಮೆ, ಚೆಂಡು ಹೂ/ಕೊತ್ತಂಬರಿ ಗಡಿ ಮತ್ತು NSKE 5% ಬಳಸಿ. "
                "ವರ್ಷ 3: ನಿರಂತರ ಹೊದಿಕೆ, ಬದುವಿನ ಗ್ಲಿರಿಸಿಡಿಯಾ ಸೊಪ್ಪು ಮತ್ತು ರಾಸಾಯನಿಕ ಫಾಸ್ಫೇಟ್ 20–25% ಕಡಿಮೆ ಮಾಡಿ."
            ),
            topic="regen_3year_plan",
            evidence_type="verified_guide",
            source_ref="KadaleKendra 3-Year Regenerative Transition Plan",
            quick_replies=[
                _qr("rsoil", "Build soil carbon", "ಮಣ್ಣಿನ ಇಂಗಾಲ ಹೆಚ್ಚಿಸಿ", "How do I build living soil and carbon?", "ಮಣ್ಣಿನ ಜೀವ ಮತ್ತು ಇಂಗಾಲ ಹೆಚ್ಚಿಸುವುದು ಹೇಗೆ?"),
                _qr("rtrap", "Trap crops & IPM", "ಮೋಹಕ ಬೆಳೆ", "How do marigold and coriander borders help?", "ಚೆಂಡು ಹೂ ಮತ್ತು ಕೊತ್ತಂಬರಿ ಗಡಿ ಹೇಗೆ ಸಹಾಯ ಮಾಡುತ್ತದೆ?"),
            ],
            deep_link_route="/app/advisory",
            deep_link_label_en="Open Plot & Advisory",
            deep_link_label_kn="ತಾಕು ಮತ್ತು ಸಲಹೆ ತೆರೆಯಿರಿ",
            next_slots={"taluk": detected_taluk},
        )

    elif topic == "regen_soil_carbon":
        result = ChatTurnResult(
            reply_en=(
                "To build living soil carbon in Gadag Vertisols, switch from deep inversion ploughing to shallow harrowing or strip-till and keep chopped stubble on top. "
                "Add 2 tonnes/acre well-decomposed FYM or vermicompost plus Trichoderma/Rhizobium seed priming and bund Gliricidia loppings to feed microbes and earthworms."
            ),
            reply_kn=(
                "ಗದಗ ಕಪ್ಪು ಮಣ್ಣಿನಲ್ಲಿ ಜೀವಂತ ಇಂಗಾಲ ಬೆಳೆಸಲು ಆಳ ಉಳುಮೆ ಕಡಿಮೆ ಮಾಡಿ ಹಗುರ ಉಳುಮೆ ಅಥವಾ ಸ್ಟ್ರಿಪ್-ಟಿಲ್ ಬಳಸಿ ಮತ್ತು ಕತ್ತರಿಸಿದ ಬೆಳೆ ಉಳಿಕೆ ಮೇಲೆ ಇಡಿ. "
                "ಎಕರೆಗೆ 2 ಟನ್ ಕೊಳೆತ ಕೊಟ್ಟಿಗೆ ಗೊಬ್ಬರ, ಟ್ರೈಕೋಡರ್ಮಾ/ರೈಜೋಬಿಯಂ ಮತ್ತು ಬದುವಿನ ಗ್ಲಿರಿಸಿಡಿಯಾ ಸೊಪ್ಪು ಮಣ್ಣಿನ ಸೂಕ್ಷ್ಮಾಣು ಮತ್ತು ಎರೆಹುಳುಗಳನ್ನು ಬೆಳೆಸುತ್ತದೆ."
            ),
            topic="regen_soil_carbon",
            evidence_type="verified_guide",
            source_ref="Regenerative soil carbon & biology guide",
            quick_replies=[
                _qr("rmulch", "Crop stubble tip", "ಬೆಳೆ ಉಳಿಕೆ ಸಲಹೆ", "Should I keep or burn crop stubble?", "ಬೆಳೆ ಉಳಿಕೆ ಇಡಬೇಕಾ ಅಥವಾ ಸುಡಬೇಕಾ?"),
                _qr("rscore", "Regenerative score", "ಪುನರುತ್ಪಾದಕ ಸೂಚ್ಯಂಕ", "How is my regenerative score calculated?", "ಪುನರುತ್ಪಾದಕ ಸೂಚ್ಯಂಕ ಹೇಗೆ ಲೆಕ್ಕ ಹಾಕಲಾಗುತ್ತದೆ?"),
            ],
            next_slots={"taluk": detected_taluk},
        )

    elif topic == "regen_cover_residue":
        result = ChatTurnResult(
            reply_en=(
                "Never burn Kharif stubble — chopped crop residue left on the surface cuts soil evaporation, cools roots, and slows Vertisol cracking. "
                "Retaining residue alone adds +6.5 to Ground Cover, +2.0 to Soil Organic Matter, and +2.0 to Rainfed Moisture Efficiency in your Regenerative Score."
            ),
            reply_kn=(
                "ಮುಂಗಾರು ಬೆಳೆ ಉಳಿಕೆಯನ್ನು ಎಂದಿಗೂ ಸುಡಬೇಡಿ — ನೆಲದ ಮೇಲೆ ಉಳಿದ ಕತ್ತರಿಸಿದ ಹುಲ್ಲು ತೇವಾಂಶ ಆವಿಯಾಗುವುದನ್ನು ತಡೆದು ಕಪ್ಪು ಮಣ್ಣಿನ ಬಿರುಕುಗಳನ್ನು ಕಡಿಮೆ ಮಾಡುತ್ತದೆ. "
                "ಇದೊಂದೇ ಕ್ರಮ ನಿಮ್ಮ ಪುನರುತ್ಪಾದಕ ಸೂಚ್ಯಂಕದಲ್ಲಿ ಹೊದಿಕೆಗೆ +6.5 ಮತ್ತು ತೇವಾಂಶಕ್ಕೆ +2.0 ಅಂಕ ಸೇರಿಸುತ್ತದೆ."
            ),
            topic="regen_cover_residue",
            evidence_type="verified_guide",
            source_ref="Ground cover & residue mulch rule",
            next_slots={"taluk": detected_taluk},
        )

    elif topic == "regen_trap_crops":
        result = ChatTurnResult(
            reply_en=(
                "Border rows of marigold and coriander attract beneficial insects while distracting pod borer moths away from Bengal gram pods. "
                "Pair them with 10 bird perches/acre and 4 pheromone traps/acre at 35 DAS, spraying NSKE 5% or HaNPV (250 LE/acre) when trap counts cross 5 moths/night."
            ),
            reply_kn=(
                "ಚೆಂಡು ಹೂ ಮತ್ತು ಕೊತ್ತಂಬರಿ ಗಡಿ ಸಾಲುಗಳು ಉಪಯುಕ್ತ ಕೀಟಗಳನ್ನು ಆಕರ್ಷಿಸಿ ಕಾಯಿ ಕೊರೆಯುವ ಹುಳುಗಳನ್ನು ಕಡಲೆಯಿಂದ ದೂರ ಇಡುತ್ತವೆ. "
                "35 ದಿನಗಳಲ್ಲಿ ಎಕರೆಗೆ 10 ಪಕ್ಷಿ ನೆಲೆ ಮತ್ತು 4 ಮೋಹಕ ಬಲೆ ಇಟ್ಟು, ರಾತ್ರಿಗೆ 5 ಕ್ಕಿಂತ ಹೆಚ್ಚು ಪತಂಗ ಕಂಡರೆ NSKE 5% ಅಥವಾ HaNPV (250 LE/ಎಕರೆ) ಸಿಂಪಡಿಸಿ."
            ),
            topic="regen_trap_crops",
            evidence_type="verified_guide",
            source_ref="KVK Hulkoti ecological pest management",
            next_slots={"taluk": detected_taluk},
        )

    elif topic == "regen_benefits":
        result = ChatTurnResult(
            reply_en=(
                "Regenerative practices help Gadag Bengal gram survive dry Rabi spells by storing more soil moisture, cutting wilt pressure via cereal rotation, and gradually trimming synthetic spray and phosphate costs (20–25% by Year 3). "
                "Keep realistic expectations: soil builds steadily over 2–3 seasons, not overnight."
            ),
            reply_kn=(
                "ಪುನರುತ್ಪಾದಕ ಕೃಷಿಯಿಂದ ಗದಗ ಕಪ್ಪು ಮಣ್ಣಿನಲ್ಲಿ ಹೆಚ್ಚು ತೇವಾಂಶ ಉಳಿದು ಒಣ ಹವೆ ತಡೆದುಕೊಳ್ಳುವ ಶಕ್ತಿ ಹೆಚ್ಚುತ್ತದೆ, ಸೊರಗು ರೋಗ ಕಡಿಮೆಯಾಗುತ್ತದೆ ಮತ್ತು 3ನೇ ವರ್ಷದ ವೇಳೆಗೆ ರಾಸಾಯನಿಕ ಖರ್ಚು 20–25% ತಗ್ಗುತ್ತದೆ. "
                "ಮಣ್ಣಿನ ಫಲವತ್ತತೆ ರಾತ್ರೋರಾತ್ರಿ ಬದಲಾಗುವುದಿಲ್ಲ, 2–3 ಹಂಗಾಮಿನಲ್ಲಿ ಸ್ಥಿರವಾಗಿ ಬೆಳೆಯುತ್ತದೆ."
            ),
            topic="regen_benefits",
            evidence_type="verified_guide",
            source_ref="Regenerative benefits · Gadag 3-year plan",
            quick_replies=[
                _qr("r3", "3-year plan", "3 ವರ್ಷದ ಯೋಜನೆ", "Show the 3-year regenerative plan", "3 ವರ್ಷದ ಪುನರುತ್ಪಾದಕ ಯೋಜನೆ ಹೇಳಿ"),
                _qr("rscore", "5 score indicators", "5 ಸೂಚ್ಯಂಕಗಳು", "How is my regenerative score calculated?", "ಪುನರುತ್ಪಾದಕ ಸೂಚ್ಯಂಕ ಹೇಗೆ ಲೆಕ್ಕ ಹಾಕಲಾಗುತ್ತದೆ?"),
            ],
            next_slots={"taluk": detected_taluk},
        )

    elif topic == "site_overview":
        result = ChatTurnResult(
            reply_en=(
                "KadaleKendra is your complete Bengal gram farming companion for Gadag: Home Dashboard, My Farm Advisory, My Crop Journey (9 growth stages), "
                "SoilTest & Nutrition (17-parameter Soil Health Card analyzer), Crop Disease Scan, Weather Forecast, Mandi & Profit, Field Records, and Farmer Help Desk (KVK Hulkoti)."
            ),
            reply_kn=(
                "ಕಡಲೆ ಕೇಂದ್ರವು ಗದಗ ಕಡಲೆ ರೈತರಿಗಾಗಿ ಸಂಪೂರ್ಣ ವೇದಿಕೆಯಾಗಿದೆ: ಮುಖಪುಟ, ನನ್ನ ಹೊಲ ಸಲಹೆ, ನನ್ನ ಬೆಳೆ ಬೆಳವಣಿಗೆ (9 ಹಂತಗಳು), "
                "ಮಣ್ಣು ಪರೀಕ್ಷೆ ಮತ್ತು ಪೋಷಣೆ (17 ಪ್ಯಾರಾಮೀಟರ್), ಬೆಳೆ ರೋಗ ಸ್ಕ್ಯಾನ್, ಹವಾಮಾನ, ಮಂಡಿ ಮತ್ತು ಲಾಭ, ಹೊಲದ ದಾಖಲೆಗಳು ಮತ್ತು ರೈತ ಸಹಾಯ ಕೇಂದ್ರ (KVK ಹುಲಕೋಟಿ)."
            ),
            topic="site_overview",
            evidence_type="verified_guide",
            source_ref="KadaleKendra platform guide",
            quick_replies=[
                _qr("photo", "Leaf photo help", "ಎಲೆ ಫೋಟೋ ಸಹಾಯ", "How do I upload a leaf photo?", "ಎಲೆ ಫೋಟೋ ಅಪ್‌ಲೋಡ್ ಹೇಗೆ?"),
                _qr("adv", "Plot & Advisory", "ತಾಕು ಮತ್ತು ಸಲಹೆ", "How does Plot & Advisory work?", "ತಾಕು ಮತ್ತು ಸಲಹೆ ಹೇಗೆ ಕೆಲಸ ಮಾಡುತ್ತದೆ?"),
                _qr("voice", "Voice & Kannada", "ಧ್ವನಿ ಮತ್ತು ಕನ್ನಡ", "How do I use voice and Kannada?", "ಧ್ವನಿ ಮತ್ತು ಕನ್ನಡ ಹೇಗೆ ಬಳಸುವುದು?"),
            ],
            deep_link_route="/app/overview",
            deep_link_label_en="Open District Overview",
            deep_link_label_kn="ಜಿಲ್ಲಾ ಅವಲೋಕನ ತೆರೆಯಿರಿ",
            next_slots={"taluk": detected_taluk},
        )

    elif topic == "site_disease_tool":
        result = ChatTurnResult(
            reply_en=(
                "Open Disease Screening to take a photo with Live Camera, upload a JPG or PNG up to 15 MB, or test the 4 sample leaves. "
                "It checks that the image is Bengal gram, highlights affected leaf zones, and gives 100% organic care steps."
            ),
            reply_kn=(
                "ರೋಗ ತಪಾಸಣೆ ಪುಟದಲ್ಲಿ ಲೈವ್ ಕ್ಯಾಮೆರಾ ಬಳಸಿ ಫೋಟೋ ತೆಗೆಯಿರಿ, 15 MB ವರೆಗಿನ JPG/PNG ಅಪ್‌ಲೋಡ್ ಮಾಡಿ, ಅಥವಾ 4 ಮಾದರಿ ಎಲೆಗಳನ್ನು ಪರೀಕ್ಷಿಸಿ. "
                "ಅದು ಕಡಲೆ ಎಲೆಯೇ ಎಂದು ಪರಿಶೀಲಿಸಿ, ತೊಂದರೆಯ ಭಾಗ ತೋರಿಸಿ, 100% ಸಾವಯವ ಕ್ರಮ ನೀಡುತ್ತದೆ."
            ),
            topic="site_disease_tool",
            evidence_type="verified_guide",
            source_ref="Website guide · Disease Screening",
            quick_replies=[
                _qr("org", "Organic care", "ಸಾವಯವ ಆರೈಕೆ", "Tell me organic care steps", "ಸಾವಯವ ಆರೈಕೆ ಕ್ರಮ ಹೇಳಿ"),
                _qr("officer", "Talk to officer", "ಅಧಿಕಾರಿ ಸಹಾಯ", "I want to talk to an officer", "ನನಗೆ ಅಧಿಕಾರಿಯೊಂದಿಗೆ ಮಾತನಾಡಬೇಕು"),
            ],
            deep_link_route="/app/disease",
            deep_link_label_en="Open Disease Screening",
            deep_link_label_kn="ರೋಗ ತಪಾಸಣೆ ತೆರೆಯಿರಿ",
            next_slots={"taluk": detected_taluk},
        )

    elif topic == "site_advisory_tool":
        result = ChatTurnResult(
            reply_en=(
                "In Plot & Advisory, choose your taluk, variety, soil pH, acreage, and water source to get a clear 5-part plan plus a 4-stage Rabi calendar. "
                "You can also toggle KVK Hulkoti review and view a 3-year soil recovery plan."
            ),
            reply_kn=(
                "ತಾಕು ಮತ್ತು ಸಲಹೆ ಪುಟದಲ್ಲಿ ನಿಮ್ಮ ತಾಲೂಕು, ತಳಿ, ಮಣ್ಣಿನ pH, ಎಕರೆ ಮತ್ತು ನೀರಿನ ಮೂಲ ಆರಿಸಿದರೆ 5 ಭಾಗದ ಸಲಹೆ ಮತ್ತು 4 ಹಂತದ ರಬಿ ವೇಳಾಪಟ್ಟಿ ಸಿಗುತ್ತದೆ. "
                "ಅಲ್ಲಿ ಕೆವಿಕೆ ಹುಲಕೋಟಿ ಪರಿಶೀಲನೆ ಮತ್ತು 3 ವರ್ಷದ ಮಣ್ಣಿನ ಸುಧಾರಣಾ ಯೋಜನೆಯೂ ಇದೆ."
            ),
            topic="site_advisory_tool",
            evidence_type="verified_guide",
            source_ref="Website guide · Plot & Advisory",
            quick_replies=[
                _qr("soil", "Check soil pH", "ಮಣ್ಣಿನ pH ನೋಡಿ", "Tell me about my soil pH", "ನನ್ನ ಮಣ್ಣಿನ pH ಬಗ್ಗೆ ಹೇಳಿ"),
                _qr("var", "Best varieties", "ಉತ್ತಮ ತಳಿಗಳು", "Which Bengal gram variety is best?", "ಯಾವ ಕಡಲೆ ತಳಿ ಉತ್ತಮ?"),
            ],
            deep_link_route="/app/advisory",
            deep_link_label_en="Open Plot & Advisory",
            deep_link_label_kn="ತಾಕು ಮತ್ತು ಸಲಹೆ ತೆರೆಯಿರಿ",
            next_slots={"taluk": detected_taluk},
        )

    elif topic == "site_market_tool":
        result = ChatTurnResult(
            reply_en=(
                "In APMC Mandi & MSP, switch between RMS 2026-27 (₹5,875) and 2027-28 (₹5,958) benchmarks and sort all 5 Gadag mandi yards. "
                "Use the Net Harvest Realization calculator below the table to subtract transport and hamali costs."
            ),
            reply_kn=(
                "ಎಪಿಎಂಸಿ ಮಂಡಿ ಮತ್ತು ಎಂಎಸ್‌ಪಿ ಪುಟದಲ್ಲಿ RMS 2026-27 (₹5,875) ಮತ್ತು 2027-28 (₹5,958) ಹೋಲಿಸಿ 5 ಗದಗ ಮಂಡಿಗಳನ್ನು ವಿಂಗಡಿಸಬಹುದು. "
                "ಕೆಳಗಿನ ನಿವ್ವಳ ಆದಾಯ ಲೆಕ್ಕಾಚಾರದಲ್ಲಿ ಸಾಗಾಣಿಕೆ ಮತ್ತು ಹಮಾಲಿ ಕಳೆದು ಕೈಸೇರುವ ಹಣ ನೋಡಬಹುದು."
            ),
            topic="site_market_tool",
            evidence_type="verified_guide",
            source_ref="Website guide · APMC Mandi & MSP",
            quick_replies=[
                _qr("mandi", "Today's mandi rate", "ಇಂದಿನ ಮಂಡಿ ದರ", "What is today's APMC rate?", "ಇಂದಿನ ಎಪಿಎಂಸಿ ಕಡಲೆ ಬೆಲೆ ಎಷ್ಟು?"),
                _qr("profit", "Typical yield & cost", "ಇಳುವರಿ ಮತ್ತು ವೆಚ್ಚ", "What is typical yield and cost?", "ಸಾಮಾನ್ಯ ಇಳುವರಿ ಮತ್ತು ಖರ್ಚು ಎಷ್ಟು?"),
            ],
            deep_link_route="/app/market",
            deep_link_label_en="Open Mandi Ledger",
            deep_link_label_kn="ಮಂಡಿ ದರಪಟ್ಟಿ ತೆರೆಯಿರಿ",
            next_slots={"taluk": detected_taluk},
        )

    elif topic == "site_logs_tool":
        result = ChatTurnResult(
            reply_en=(
                "In Field Feedback Log, record whether advice worked, your actual yield, and field notes by typing or tapping Dictate Field Note. "
                "You can filter entries by taluk and click Export CSV anytime to download a copy."
            ),
            reply_kn=(
                "ಕ್ಷೇತ್ರ ದಾಖಲೆ ಪುಟದಲ್ಲಿ ಸಲಹೆ ಉಪಯುಕ್ತವಾಯಿತೇ, ಬಂದ ಇಳುವರಿ ಮತ್ತು ಟಿಪ್ಪಣಿಗಳನ್ನು ಬರೆದು ಅಥವಾ ಧ್ವನಿ ಮೂಲಕ ಉಳಿಸಬಹುದು. "
                "ತಾಲೂಕು ಪ್ರಕಾರ ನೋಡಬಹುದು ಮತ್ತು Export CSV ಒತ್ತಿ ಪ್ರತಿಯನ್ನು ಡೌನ್‌ಲೋಡ್ ಮಾಡಬಹುದು."
            ),
            topic="site_logs_tool",
            evidence_type="verified_guide",
            source_ref="Website guide · Field Feedback Log",
            deep_link_route="/app/logs",
            deep_link_label_en="Open Field Log",
            deep_link_label_kn="ಕ್ಷೇತ್ರ ದಾಖಲೆ ತೆರೆಯಿರಿ",
            next_slots={"taluk": detected_taluk},
        )

    elif topic == "site_voice_lang":
        result = ChatTurnResult(
            reply_en=(
                "Use the top bar to switch between English and ಕನ್ನಡ or turn on Low-Bandwidth Mode to save mobile data on slow networks. "
                "Tap Hold to Speak (or turn on Tap Mode) to ask aloud, and use Listen or 0.85x Slow on any card to hear replies clearly."
            ),
            reply_kn=(
                "ಮೇಲ್ಭಾಗದ ಬಾರ್‌ನಲ್ಲಿ English ಅಥವಾ ಕನ್ನಡ ಬದಲಿಸಬಹುದು ಮತ್ತು ನಿಧಾನ ನೆಟ್‌ವರ್ಕ್‌ನಲ್ಲಿ ಡೇಟಾ ಉಳಿಸಲು Low-Bandwidth Mode ಆನ್ ಮಾಡಬಹುದು. "
                "ಮಾತನಾಡಲು ಒತ್ತಿ ಹಿಡಿಯಿರಿ (ಅಥವಾ ಟ್ಯಾಪ್ ಮೋಡ್) ಬಳಸಿ, ಹಾಗೂ ಉತ್ತರ ನಿಧಾನವಾಗಿ ಕೇಳಲು 0.85x Slow ಒತ್ತಿರಿ."
            ),
            topic="site_voice_lang",
            evidence_type="verified_guide",
            source_ref="Website guide · Language, Voice & Data Saver",
            quick_replies=[
                _qr("site", "All site pages", "ಎಲ್ಲಾ ವಿಭಾಗಗಳು", "How do I use KadaleKendra?", "ಕಡಲೆ ಕೇಂದ್ರ ವೆಬ್‌ಸೈಟ್ ಹೇಗೆ ಬಳಸುವುದು?"),
                _qr("acct", "Account & login", "ಖಾತೆ ಮತ್ತು ಲಾಗಿನ್", "How do I manage my account?", "ನನ್ನ ಖಾತೆ ಹೇಗೆ ನಿರ್ವಹಿಸುವುದು?"),
            ],
            next_slots={"taluk": detected_taluk},
        )

    elif topic == "site_account":
        result = ChatTurnResult(
            reply_en=(
                "Sign in or register using Email & Password or Google Sign-In, then pick your default Gadag taluk once. "
                "To switch taluks temporarily use the top dropdown, and use Sign Out at the bottom of the left menu."
            ),
            reply_kn=(
                "ಇಮೇಲ್ ಮತ್ತು ಪಾಸ್‌ವರ್ಡ್ ಅಥವಾ ಗೂಗಲ್ ಲಾಗಿನ್ ಬಳಸಿ ಪ್ರವೇಶಿಸಿ ಮತ್ತು ನಿಮ್ಮ ಗದಗ ತಾಲೂಕನ್ನು ಆಯ್ಕೆ ಮಾಡಿ. "
                "ತಾಲೂಕು ಬದಲಿಸಲು ಮೇಲ್ಭಾಗದ ಮೆನು ಬಳಸಿ ಮತ್ತು ಹೊರಗೆ ಬರಲು ಎಡ ಮೆನುವಿನ ಕೆಳಗಿನ Sign Out ಒತ್ತಿರಿ."
            ),
            topic="site_account",
            evidence_type="verified_guide",
            source_ref="Website guide · Account & Sign In",
            next_slots={"taluk": detected_taluk},
        )

    elif topic == "human_support":
        result = ChatTurnResult(
            reply_en=(
                "Of course — talking directly with a trained agriculture officer is always safe for complex doubts. "
                "Tap Request Officer Help below to share your question with KVK Hulkoti or call the free Kisan Call Centre."
            ),
            reply_kn=(
                "ಖಂಡಿತ, ಜಟಿಲ ಸಮಸ್ಯೆಗಳಿಗೆ ತರಬೇತಿ ಪಡೆದ ಕೃಷಿ ಅಧಿಕಾರಿಯೊಂದಿಗೆ ಮಾತನಾಡುವುದೇ ಉತ್ತಮ. "
                "ಕೆಳಗಿನ ಅಧಿಕಾರಿ ಸಹಾಯ ಬಟನ್ ಒತ್ತಿ ನಿಮ್ಮ ಪ್ರಶ್ನೆಯನ್ನು ಕಳುಹಿಸಿ ಅಥವಾ ಉಚಿತ ಕಿಸಾನ್ ಕಾಲ್ ಸೆಂಟರ್‌ಗೆ ಕರೆ ಮಾಡಿ."
            ),
            topic="human_support",
            evidence_type="expert_help",
            source_ref="Human escalation · KVK Hulkoti / Kisan Call Centre",
            escalation_recommended=True,
            needs_confirmation=True,
            next_slots={"taluk": detected_taluk},
        )

    elif topic == "chemical_query":
        result = ChatTurnResult(
            reply_en=(
                "KadaleKendra focuses on safe organic first-line care and does not recommend chemical fungicide or pesticide doses here. "
                "For chemical spray decisions, please ask a licensed agriculture officer or KVK Hulkoti specialist. "
                "Would you like organic options for your crop instead?"
            ),
            reply_kn=(
                "ಕಡಲೆ ಕೇಂದ್ರವು ಸುರಕ್ಷಿತ ಸಾವಯವ ಆರೈಕೆಯನ್ನು ಮಾತ್ರ ಸೂಚಿಸುತ್ತದೆ; ಇಲ್ಲಿ ರಾಸಾಯನಿಕ ಔಷಧ ಪ್ರಮಾಣ ನೀಡಲಾಗುವುದಿಲ್ಲ. "
                "ರಾಸಾಯನಿಕ ಸಿಂಪರಣೆ ಬಗ್ಗೆ ಪರವಾನಗಿ ಪಡೆದ ಕೃಷಿ ಅಧಿಕಾರಿ ಅಥವಾ ಕೆವಿಕೆ ಹುಲಕೋಟಿ ತಜ್ಞರನ್ನು ಕೇಳಿ. "
                "ಅದಕ್ಕೆ ಬದಲು ಸಾವಯವ ಉಪಾಯ ಹೇಳಲೇ?"
            ),
            topic="chemical_query",
            evidence_type="expert_help",
            source_ref="Organic-first safety rule · KVK Hulkoti",
            escalation_recommended=True,
            quick_replies=[
                _qr("organic", "Show organic option", "ಸಾವಯವ ಉಪಾಯ ಹೇಳಿ", "Show organic remedies", "ಸಾವಯವ ಉಪಾಯಗಳನ್ನು ಹೇಳಿ"),
                _qr("officer", "Talk to officer", "ಅಧಿಕಾರಿ ಸಹಾಯ", "I want to talk to an officer", "ನನಗೆ ಅಧಿಕಾರಿಯೊಂದಿಗೆ ಮಾತನಾಡಬೇಕು"),
            ],
            next_slots={"taluk": detected_taluk},
        )

    elif topic == "severe_loss":
        result = ChatTurnResult(
            reply_en=(
                "I am sorry you are seeing heavy damage in your field. "
                "When many plants wilt or dry together, please do not wait — an agriculture officer should inspect the plot directly. "
                "Tap below to request KVK Hulkoti follow-up right away."
            ),
            reply_kn=(
                "ನಿಮ್ಮ ಹೊಲದಲ್ಲಿ ಹೆಚ್ಚು ಹಾನಿಯಾಗುತ್ತಿರುವುದಕ್ಕೆ ವಿಷಾದವಿದೆ. "
                "ಹಲವು ಗಿಡಗಳು ಒಟ್ಟಿಗೆ ಒಣಗುತ್ತಿದ್ದರೆ ತಡಮಾಡದೆ ಕೃಷಿ ಅಧಿಕಾರಿಯಿಂದ ತಾಕನ್ನು ನೇರವಾಗಿ ಪರಿಶೀಲಿಸಿ. "
                "ತಕ್ಷಣ ಕೆವಿಕೆ ಹುಲಕೋಟಿ ಸಂಪರ್ಕಕ್ಕಾಗಿ ಕೆಳಗೆ ಒತ್ತಿರಿ."
            ),
            topic="severe_loss",
            evidence_type="expert_help",
            source_ref="Urgent field inspection referral",
            escalation_recommended=True,
            needs_confirmation=True,
            next_slots={"taluk": detected_taluk},
        )

    elif topic == "out_of_scope":
        result = ChatTurnResult(
            reply_en=(
                "KadaleKendra gives verified guidance only for Bengal gram in Gadag District so we stay accurate. "
                "For other crops or districts, please check with your local Raita Samparka Kendra or the free Kisan Call Centre."
            ),
            reply_kn=(
                "ನಿಖರ ಮಾಹಿತಿ ನೀಡಲು ಕಡಲೆ ಕೇಂದ್ರವು ಗದಗ ಜಿಲ್ಲೆಯ ಕಡಲೆ ಬೆಳೆಗೆ ಮಾತ್ರ ಸಲಹೆ ನೀಡುತ್ತದೆ. "
                "ಇತರ ಬೆಳೆ ಅಥವಾ ಜಿಲ್ಲೆಗಳಿಗೆ ದಯವಿಟ್ಟು ನಿಮ್ಮ ಸ್ಥಳೀಯ ರೈತ ಸಂಪರ್ಕ ಕೇಂದ್ರ ಅಥವಾ ಉಚಿತ ಕಿಸಾನ್ ಕಾಲ್ ಸೆಂಟರ್ ಸಂಪರ್ಕಿಸಿ."
            ),
            topic="out_of_scope",
            evidence_type="expert_help",
            source_ref="Gadag Bengal gram scope boundary",
            escalation_recommended=True,
            quick_replies=starter_quick_replies()[:2],
            next_slots={"taluk": detected_taluk},
        )

    elif topic == "land_prep":
        result = ChatTurnResult(
            reply_en=(
                "Deep summer ploughing helps expose soil-borne wilt spores and root grubs to heat before the Rabi season. "
                "Mix well-decomposed farmyard compost or neem cake before final harrowing and keep shallow furrows to trap moisture."
            ),
            reply_kn=(
                "ಬೇಸಿಗೆಯಲ್ಲಿ ಆಳ ಉಳುಮೆ ಮಾಡಿದರೆ ಮಣ್ಣಿನಲ್ಲಿರುವ ಸೊರಗು ರೋಗಾಣು ಮತ್ತು ಹುಳುಗಳು ಬಿಸಿಲಿಗೆ ನಾಶವಾಗುತ್ತವೆ. "
                "ಬಿತ್ತನೆಗೂ ಮುನ್ನ ಕೊಳೆತ ಕೊಟ್ಟಿಗೆ ಗೊಬ್ಬರ ಅಥವಾ ಬೇವಿನ ಹಿಂಡಿ ಬೆರೆಸಿ, ತೇವಾಂಶ ಉಳಿಸಲು ಹಗುರ ಸಾಲು ತೆಗೆಯಿರಿ."
            ),
            topic="land_prep",
            evidence_type="verified_guide",
            source_ref="KVK Hulkoti land preparation guide",
            quick_replies=[
                _qr("seed", "Seed treatment", "ಬೀಜೋಪಚಾರ", "How do I treat Bengal gram seeds?", "ಕಡಲೆ ಬೀಜೋಪಚಾರ ಹೇಗೆ?"),
                _qr("sow", "Sowing & varieties", "ಬಿತ್ತನೆ ಮತ್ತು ತಳಿ", "Which Bengal gram variety is best?", "ಯಾವ ಕಡಲೆ ತಳಿ ಉತ್ತಮ?"),
            ],
            next_slots={"taluk": detected_taluk},
        )

    elif topic == "seed_treatment":
        result = ChatTurnResult(
            reply_en=(
                "Before sowing, coat Bengal gram seeds with Trichoderma viride (4 g/kg seed), then shade-dry briefly. "
                "Next inoculate with Rhizobium and PSB (25 g/kg seed each) right before sowing for stronger roots and natural nitrogen."
            ),
            reply_kn=(
                "ಬಿತ್ತನೆಗೂ ಮುನ್ನ ಕಡಲೆ ಬೀಜಕ್ಕೆ ಟ್ರೈಕೋಡರ್ಮಾ ವಿರಿಡೆ (4 ಗ್ರಾಂ/ಕೆಜಿ) ಲೇಪಿಸಿ ನೆರಳಿನಲ್ಲಿ ಸ್ವಲ್ಪ ಒಣಗಿಸಿ. "
                "ನಂತರ ಬಿತ್ತನೆಗೆ ಸ್ವಲ್ಪ ಮುನ್ನ ರೈಜೋಬಿಯಂ ಮತ್ತು ಪಿಎಸ್‌ಬಿ (ತಲಾ 25 ಗ್ರಾಂ/ಕೆಜಿ) ಬೆರೆಸಿದರೆ ಬೇರು ಬಲವಾಗಿ ನೈಸರ್ಗಿಕ ಸಾರಜನಕ ಸಿಗುತ್ತದೆ."
            ),
            topic="seed_treatment",
            evidence_type="verified_guide",
            source_ref="UAS Dharwad / KVK Hulkoti biopriming rule",
            quick_replies=[
                _qr("var", "Best varieties", "ಉತ್ತಮ ತಳಿಗಳು", "Which Bengal gram variety is best?", "ಯಾವ ಕಡಲೆ ತಳಿ ಉತ್ತಮ?"),
                _qr("fert", "Basal fertilizer", "ಮೂಲ ಗೊಬ್ಬರ", "What fertilizer should I apply?", "ಯಾವ ಗೊಬ್ಬರ ಹಾಕಬೇಕು?"),
            ],
            deep_link_route="/app/advisory",
            deep_link_label_en="Open Plot & Advisory",
            deep_link_label_kn="ತಾಕು ಮತ್ತು ಸಲಹೆ ತೆರೆಯಿರಿ",
            next_slots={"taluk": detected_taluk},
        )

    elif topic == "spacing_weeding":
        result = ChatTurnResult(
            reply_en=(
                "Sow in lines at 30 x 10 cm (or 45 x 10 cm in strict rainfed black soil) at 5–7 cm depth into moisture. "
                "Do shallow blade hoeing (dust mulch) at 22–25 DAS to control early weeds and seal Vertisol shrinkage cracks."
            ),
            reply_kn=(
                "ತೇವಾಂಶವಿರುವ 5–7 ಸೆಂ.ಮೀ ಆಳದಲ್ಲಿ 30 x 10 ಸೆಂ.ಮೀ (ಒಣ ಮಣ್ಣಿನಲ್ಲಿ 45 x 10 ಸೆಂ.ಮೀ) ಅಂತರದಲ್ಲಿ ಸಾಲು ಬಿತ್ತನೆ ಮಾಡಿ. "
                "22–25 ದಿನಗಳಲ್ಲಿ ಹಗುರ ಎಡೆಕುಂಟೆ (ಧೂಳು ಮಲ್ಚ್) ಹೊಡೆದರೆ ಕಳೆ ನಿಯಂತ್ರಣವಾಗಿ ಕಪ್ಪು ಮಣ್ಣಿನ ಬಿರುಕುಗಳು ಮುಚ್ಚುತ್ತವೆ."
            ),
            topic="spacing_weeding",
            evidence_type="verified_guide",
            source_ref="KVK Hulkoti Vertisol moisture conservation",
            quick_replies=[
                _qr("irr", "When to water", "ಯಾವಾಗ ನೀರು", "When should I water Bengal gram?", "ಕಡಲೆಗೆ ಯಾವಾಗ ನೀರು ಕೊಡಬೇಕು?"),
                _qr("pest", "Pest control", "ಕೀಟ ನಿಯಂತ್ರಣ", "How do I control pod borer worms?", "ಕಾಯಿ ಕೊರೆಯುವ ಹುಳು ನಿಯಂತ್ರಣ ಹೇಗೆ?"),
            ],
            next_slots={"taluk": detected_taluk},
        )

    elif topic == "flowering_pod":
        result = ChatTurnResult(
            reply_en=(
                "Flowering and pod initiation (46–75 DAS) are the most moisture-sensitive days for Bengal gram. "
                "If dry winds hit, give one light protective furrow irrigation without waterlogging, and scout flowers early morning for pod borer eggs."
            ),
            reply_kn=(
                "ಹೂ ಮತ್ತು ಕಾಯಿ ಕಟ್ಟುವ ಹಂತ (46–75 ದಿನ) ಕಡಲೆಗೆ ತೇವಾಂಶಕ್ಕೆ ಅತಿ ಸೂಕ್ಷ್ಮ ಸಮಯವಾಗಿದೆ. "
                "ಒಣ ಗಾಳಿ ಹೆಚ್ಚಾದರೆ ನೀರು ನಿಲ್ಲದಂತೆ ಒಂದು ಹಗುರ ರಕ್ಷಣಾ ನೀರು ಕೊಡಿ ಮತ್ತು ಬೆಳಿಗ್ಗೆ ಹೂಗಳಲ್ಲಿ ಹುಳು ಮೊಟ್ಟೆಗಳಿವೆಯೇ ನೋಡಿ."
            ),
            topic="flowering_pod",
            evidence_type="verified_guide",
            source_ref="Rabi stage S3 · 46–75 DAS guidance",
            quick_replies=[
                _qr("pest", "Pod borer control", "ಹುಳು ನಿಯಂತ್ರಣ", "How do I control pod borer worms?", "ಕಾಯಿ ಕೊರೆಯುವ ಹುಳು ನಿಯಂತ್ರಣ ಹೇಗೆ?"),
                _qr("harv", "Harvest & storage", "ಕಟಾವು ಮತ್ತು ಶೇಖರಣೆ", "How should I harvest and store Bengal gram?", "ಕಡಲೆ ಕಟಾವು ಮತ್ತು ಶೇಖರಣೆ ಹೇಗೆ?"),
            ],
            next_slots={"taluk": detected_taluk},
        )

    elif topic == "pest_management":
        result = ChatTurnResult(
            reply_en=(
                "For pod borer (Helicoverpa), place 4 pheromone traps per acre around 35 DAS to spot moths early. "
                "Spray NSKE 5% or neem oil (3 ml/L) early morning at early podding (50–55 DAS), and check with KVK Hulkoti if heavy damage continues."
            ),
            reply_kn=(
                "ಕಾಯಿ ಕೊರೆಯುವ ಹುಳುವಿಗೆ 35 ದಿನಗಳ ವೇಳೆ ಎಕರೆಗೆ 4 ಮೋಹಕ ಬಲೆಗಳನ್ನು ಅಳವಡಿಸಿ. "
                "50–55 ದಿನಗಳಲ್ಲಿ ಬೆಳಿಗ್ಗೆ 5% ಬೇವಿನ ಬೀಜದ ಕಷಾಯ (NSKE) ಅಥವಾ ಬೇವಿನ ಎಣ್ಣೆ (3 ಮಿಲಿ/ಲೀ) ಸಿಂಪಡಿಸಿ; ಹಾನಿ ಹೆಚ್ಚಾದರೆ ಕೆವಿಕೆ ಅಧಿಕಾರಿಯನ್ನು ಕೇಳಿ."
            ),
            topic="pest_management",
            evidence_type="verified_guide",
            source_ref="KVK Hulkoti organic IPM · Helicoverpa",
            quick_replies=[
                _qr("weather", "Check spray weather", "ಸಿಂಪರಣೆ ಹವಾಮಾನ", "What is today's weather?", "ಇಂದಿನ ಹವಾಮಾನ ಹೇಗಿದೆ?"),
                _qr("cam", "Check leaf photo", "ಎಲೆ ಫೋಟೋ ಪರೀಕ್ಷೆ", "How do I upload a leaf photo?", "ಎಲೆ ಫೋಟೋ ಅಪ್‌ಲೋಡ್ ಹೇಗೆ?"),
                _qr("officer", "Talk to officer", "ಅಧಿಕಾರಿ ಸಹಾಯ", "I want to talk to an officer", "ನನಗೆ ಅಧಿಕಾರಿಯೊಂದಿಗೆ ಮಾತನಾಡಬೇಕು"),
            ],
            next_slots={"taluk": detected_taluk},
        )

    elif topic == "morphology":
        if _contains_any(text_lower, ("root", "taproot", "nodule", "nodules", "ಬೇರು")):
            result = ChatTurnResult(
                reply_en=(
                    "Bengal gram develops a strong, deep taproot with branching lateral roots that pull residual moisture from deep Gadag black cotton soils. "
                    "Healthy roots carry round pink Rhizobium nodules that fix natural nitrogen from the air for the plant."
                ),
                reply_kn=(
                    "ಕಡಲೆ ಗಿಡವು ಗದಗ ಕಪ್ಪು ಮಣ್ಣಿನ ಆಳದಿಂದ ತೇವಾಂಶ ಹೀರುವ ಬಲವಾದ ತಾಯಿಬೇರು ಮತ್ತು ಪಾರ್ಶ್ವ ಬೇರುಗಳನ್ನು ಹೊಂದಿದೆ. "
                    "ಆರೋಗ್ಯಕರ ಬೇರುಗಳಲ್ಲಿ ಗಾಳಿಯಿಂದ ನೈಸರ್ಗಿಕ ಸಾರಜನಕ ಒದಗಿಸುವ ಗುಲಾಬಿ ಬಣ್ಣದ ರೈಜೋಬಿಯಂ ಗಂಟುಗಳಿರುತ್ತವೆ."
                ),
                topic="morphology",
                evidence_type="verified_guide",
                source_ref="Bengal gram root morphology (Cicer arietinum)",
                quick_replies=[
                    _qr("m_leaf", "Leaves & flowers", "ಎಲೆ ಮತ್ತು ಹೂವು", "Describe Bengal gram leaves and flowers", "ಕಡಲೆ ಎಲೆ ಮತ್ತು ಹೂವಿನ ರಚನೆ ತಿಳಿಸಿ"),
                    _qr("m_pod", "Pods & seeds", "ಕಾಯಿ ಮತ್ತು ಬೀಜ", "Describe Bengal gram pods and seeds", "ಕಡಲೆ ಕಾಯಿ ಮತ್ತು ಬೀಜದ ಆಕಾರ ತಿಳಿಸಿ"),
                    _qr("urea", "Nodules & urea", "ಗಂಟು ಮತ್ತು ಯೂರಿಯಾ", "Should I apply urea to Bengal gram?", "ಕಡಲೆಗೆ ಯೂರಿಯಾ ಹಾಕಬೇಕಾ?"),
                ],
                next_slots={"taluk": detected_taluk},
            )
        elif _contains_any(text_lower, ("leaf", "leaves", "leaflet", "leaflets", "flower", "flowers", "blossom", "hair", "malic", "ಎಲೆ", "ಹೂವು")):
            result = ChatTurnResult(
                reply_en=(
                    "Its imparipinnate compound leaves carry 11–17 small, oval, serrated (toothed) paired leaflets covered in fine glandular hairs that secrete mild malic acid. "
                    "Flowers grow singly in leaf axils: pink, violet, or purple in Desi types (JG-11, Super Annigeri-1, JAKI-9218, JG-14) and white in Kabuli Kripa."
                ),
                reply_kn=(
                    "ಕಡಲೆಯ ಸಂಯುಕ್ತ ಎಲೆಗಳಲ್ಲಿ 11–17 ಚಿಕ್ಕ ಅಂಚು ಕತ್ತರಿಸಿದ (ದಂತುರ) ಎಲೆಗಳಿದ್ದು, ಅವುಗಳ ಮೇಲೆ ಹುಳಿ ಮಾಲಿಕ್ ಆಮ್ಲ ಸ್ರವಿಸುವ ಸೂಕ್ಷ್ಮ ಕೂದಲುಗಳಿರುತ್ತವೆ. "
                    "ಹೂವುಗಳು ಒಂಟಿಯಾಗಿ ಅರಳುತ್ತವೆ: ದೇಸಿ ತಳಿಗಳಲ್ಲಿ ಗುಲಾಬಿ/ನೇರಳೆ ಬಣ್ಣ ಮತ್ತು ಕಾಬೂಲಿ ತಳಿಯಲ್ಲಿ ಬಿಳಿ ಬಣ್ಣ ಇರುತ್ತದೆ."
                ),
                topic="morphology",
                evidence_type="verified_guide",
                source_ref="Bengal gram leaf & flower morphology",
                quick_replies=[
                    _qr("m_root", "Root & stem", "ಬೇರು ಮತ್ತು ಕಾಂಡ", "Tell me about the Bengal gram root system", "ಕಡಲೆ ಬೇರಿನ ರಚನೆ ತಿಳಿಸಿ"),
                    _qr("m_pod", "Pods & seeds", "ಕಾಯಿ ಮತ್ತು ಬೀಜ", "Describe Bengal gram pods and seeds", "ಕಡಲೆ ಕಾಯಿ ಮತ್ತು ಬೀಜದ ಆಕಾರ ತಿಳಿಸಿ"),
                    _qr("cam", "Check leaf photo", "ಎಲೆ ಫೋಟೋ ಪರೀಕ್ಷೆ", "How do I upload a leaf photo?", "ಎಲೆ ಫೋಟೋ ಅಪ್‌ಲೋಡ್ ಹೇಗೆ?"),
                ],
                deep_link_route="/app/disease",
                deep_link_label_en="Open Disease Screening",
                deep_link_label_kn="ರೋಗ ತಪಾಸಣೆ ತೆರೆಯಿರಿ",
                next_slots={"taluk": detected_taluk},
            )
        elif _contains_any(text_lower, ("pod", "pods", "seed", "seeds", "desi", "kabuli", "ಕಾಯಿ", "ಬೀಜ")):
            result = ChatTurnResult(
                reply_en=(
                    "Pods are short, inflated, oval, and beaked (about 1.5–3 cm long), usually holding 1–2 seeds that rattle when ripe. "
                    "Desi seeds are smaller, angular, and brown/yellow-brown with a beak, while Kabuli Kripa seeds are larger, smooth, and cream-white."
                ),
                reply_kn=(
                    "ಕಾಯಿಗಳು ಚಿಕ್ಕದಾಗಿ, ಉಬ್ಬಿಕೊಂಡು, ಕೊಕ್ಕಿನಾಕಾರದಲ್ಲಿ (1.5–3 ಸೆಂ.ಮೀ) ಇದ್ದು ಸಾಮಾನ್ಯವಾಗಿ 1–2 ಕಾಳುಗಳನ್ನು ಹೊಂದಿರುತ್ತವೆ. "
                    "ದೇಸಿ ಕಾಳುಗಳು ಚಿಕ್ಕದಾಗಿ ಕಂದು/ಹಳದಿ-ಕಂದು ಬಣ್ಣದ ಕೋನಾಕಾರದಲ್ಲಿದ್ದರೆ, ಕಾಬೂಲಿ ಕ್ರಿಪಾ ಕಾಳುಗಳು ದೊಡ್ಡ ಬಿಳಿ-ಕೆನೆ ಬಣ್ಣದಲ್ಲಿರುತ್ತವೆ."
                ),
                topic="morphology",
                evidence_type="verified_guide",
                source_ref="Bengal gram pod & seed morphology",
                quick_replies=[
                    _qr("var", "Compare varieties", "ತಳಿಗಳ ಹೋಲಿಕೆ", "Which Bengal gram variety is best?", "ಯಾವ ಕಡಲೆ ತಳಿ ಉತ್ತಮ?"),
                    _qr("harv", "Harvest signs", "ಕಟಾವು ಲಕ್ಷಣ", "How should I harvest and store Bengal gram?", "ಕಡಲೆ ಕಟಾವು ಮತ್ತು ಶೇಖರಣೆ ಹೇಗೆ?"),
                ],
                next_slots={"taluk": detected_taluk},
            )
        else:
            result = ChatTurnResult(
                reply_en=(
                    "Bengal gram (Cicer arietinum) is an erect or semi-spreading annual herb (30–60 cm tall) with ribbed branching stems, a deep taproot with pink Rhizobium nodules, and fine acidic hairs on leaves and pods. "
                    "It has compound leaves with 11–17 small serrated leaflets, solitary pink/violet (Desi) or white (Kabuli) flowers, and short inflated 1–2 seed pods. "
                    "Use the small toothed leaflets to tell it apart from other crops in Disease Screening."
                ),
                reply_kn=(
                    "ಕಡಲೆ (Cicer arietinum) 30–60 ಸೆಂ.ಮೀ ಎತ್ತರದ ಕವಲೊಡೆಯುವ ವಾರ್ಷಿಕ ಸಸ್ಯವಾಗಿದ್ದು ಆಳವಾದ ತಾಯಿಬೇರು, ಗುಲಾಬಿ ರೈಜೋಬಿಯಂ ಗಂಟುಗಳು ಮತ್ತು ಹುಳಿ ಸ್ರವಿಸುವ ಸೂಕ್ಷ್ಮ ಕೂದಲುಗಳನ್ನು ಹೊಂದಿದೆ. "
                    "11–17 ಚಿಕ್ಕ ದಂತುರ ಉಪ-ಎಲೆಗಳು, ದೇಸಿ ಗುಲಾಬಿ/ನೇರಳೆ ಅಥವಾ ಕಾಬೂಲಿ ಬಿಳಿ ಹೂಗಳು ಮತ್ತು 1–2 ಕಾಳಿನ ಉಬ್ಬಿದ ಕಾಯಿಗಳು ಇದರ ಗುರುತು. "
                    "ರೋಗ ತಪಾಸಣೆಯಲ್ಲಿ ಈ ಎಲೆ ಆಕಾರದಿಂದ ಬೇರೆ ಬೆಳೆಗಳನ್ನು ಸುಲಭವಾಗಿ ಗುರುತಿಸಬಹುದು."
                ),
                topic="morphology",
                evidence_type="verified_guide",
                source_ref="Botanical morphology · Cicer arietinum",
                quick_replies=[
                    _qr("m_root", "Root & stem", "ಬೇರು ಮತ್ತು ಕಾಂಡ", "Tell me about the Bengal gram root system", "ಕಡಲೆ ಬೇರಿನ ರಚನೆ ತಿಳಿಸಿ"),
                    _qr("m_leaf", "Leaves & flowers", "ಎಲೆ ಮತ್ತು ಹೂವು", "Describe Bengal gram leaves and flowers", "ಕಡಲೆ ಎಲೆ ಮತ್ತು ಹೂವಿನ ರಚನೆ ತಿಳಿಸಿ"),
                    _qr("m_pod", "Pods & seeds", "ಕಾಯಿ ಮತ್ತು ಬೀಜ", "Describe Bengal gram pods and seeds", "ಕಡಲೆ ಕಾಯಿ ಮತ್ತು ಬೀಜದ ಆಕಾರ ತಿಳಿಸಿ"),
                ],
                next_slots={"taluk": detected_taluk},
            )

    elif topic == "grain_nutrition":
        result = ChatTurnResult(
            reply_en=(
                "Dry Bengal gram grain typically provides about 19–20 g protein per 100 g, along with high dietary fiber, plant iron, and folate. "
                "Exact values vary slightly by variety (desi vs Kabuli) and soil moisture."
            ),
            reply_kn=(
                "ಒಣ ಕಡಲೆ ಕಾಳಿನಲ್ಲಿ ಪ್ರತಿ 100 ಗ್ರಾಂಗೆ ಸುಮಾರು 19–20 ಗ್ರಾಂ ಪ್ರೋಟೀನ್, ಉತ್ತಮ ನಾರಿನಂಶ, ಕಬ್ಬಿಣ ಮತ್ತು ಫೋಲೇಟ್ ಇರುತ್ತದೆ. "
                "ತಳಿ (ದೇಸಿ/ಕಾಬೂಲಿ) ಮತ್ತು ತೇವಾಂಶದ ಮೇಲೆ ಈ ಪ್ರಮಾಣ ಸ್ವಲ್ಪ ಬದಲಾಗುತ್ತದೆ."
            ),
            topic="grain_nutrition",
            evidence_type="general_tip",
            source_ref="General dry chickpea grain nutrition",
            quick_replies=[
                _qr("nutr", "Crop plant nutrition", "ಬೆಳೆ ಪೋಷಕಾಂಶ", "What nutrition does a Bengal gram plant need?", "ಕಡಲೆ ಗಿಡಕ್ಕೆ ಯಾವ ಪೋಷಕಾಂಶ ಬೇಕು?"),
                _qr("var", "Best varieties", "ಉತ್ತಮ ತಳಿಗಳು", "Which Bengal gram variety is best?", "ಯಾವ ಕಡಲೆ ತಳಿ ಉತ್ತಮ?"),
            ],
            next_slots={"taluk": detected_taluk},
        )

    elif topic == "fertilizer_nutrients":
        ph_val = float(taluk_info.default_ph) if taluk_info else 7.6
        asks_yellow = _contains_any(text_lower, ("yellow", "pale", "chlorosis", "haladi", "ಹಳದಿ"))
        asks_young = _contains_any(text_lower, ("young", "top", "upper", "new leaf", "new leaves", "vein", "veins", "ಹೊಸ ಎಲೆ", "ಮೇಲಿನ ಎಲೆ"))
        asks_old = _contains_any(text_lower, ("old", "older", "lower", "bottom", "ಹಳೆಯ ಎಲೆ", "ಕೆಳಗಿನ ಎಲೆ"))

        if asks_yellow and asks_young:
            result = ChatTurnResult(
                reply_en=(
                    f"Yellow young upper leaves with green veins point to Iron (Fe) deficiency — very common in calcareous Gadag soils above pH 7.8 (current {taluk_en} default pH {ph_val:.1f}). "
                    "Spray foliar 0.5% FeSO4 + 0.1% citric acid early morning at 25–30 DAS and avoid flood watering."
                ),
                reply_kn=(
                    f"ಮೇಲಿನ ಹೊಸ ಎಲೆಗಳು ಹಳದಿಯಾಗಿ ನರಗಳು ಹಸಿರು ಉಳಿದಿದ್ದರೆ ಅದು ಕಬ್ಬಿಣ (Fe) ಕೊರತೆ — pH 7.8 ಕ್ಕಿಂತ ಹೆಚ್ಚಿರುವ ಗದಗ ಮಣ್ಣಿನಲ್ಲಿ ({taluk_kn} pH {ph_val:.1f}) ಇದು ಸಾಮಾನ್ಯ. "
                    "25–30 ದಿನಗಳಲ್ಲಿ ಬೆಳಿಗ್ಗೆ 0.5% FeSO4 + 0.1% ಸಿಟ್ರಿಕ್ ಆಮ್ಲ ಸಿಂಪಡಿಸಿ ಮತ್ತು ಪ್ರವಾಹ ನೀರಾವರಿ ತಪ್ಪಿಸಿ."
                ),
                topic="fertilizer_nutrients",
                evidence_type="verified_guide",
                source_ref=f"KVK Hulkoti Fe chlorosis check · pH {ph_val:.1f}",
                quick_replies=[
                    _qr("zinc", "Zinc deficiency", "ಜಿಂಕ್ / ಸತು ಕೊರತೆ", "How much zinc does Bengal gram need?", "ಕಡಲೆಗೆ ಎಷ್ಟು ಜಿಂಕ್ ಬೇಕು?"),
                    _qr("soil", "Soil pH tip", "ಮಣ್ಣಿನ pH ಸಲಹೆ", "Tell me about my soil pH", "ನನ್ನ ಮಣ್ಣಿನ pH ಬಗ್ಗೆ ಹೇಳಿ"),
                ],
                deep_link_route="/app/advisory",
                deep_link_label_en="Open Plot & Advisory",
                deep_link_label_kn="ತಾಕು ಮತ್ತು ಸಲಹೆ ತೆರೆಯಿರಿ",
                next_slots={"taluk": detected_taluk},
            )
        elif asks_yellow and asks_old:
            result = ChatTurnResult(
                reply_en=(
                    "Uniform yellowing starting on older lower leaves points to Nitrogen (N) deficiency or weak Rhizobium nodulation (sometimes low moisture too). "
                    "Gently dig one plant to check if root nodules are pink inside — avoid heavy urea and focus on Rhizobium seed priming (25 g/kg) plus basal compost."
                ),
                reply_kn=(
                    "ಕೆಳಗಿನ ಹಳೆಯ ಎಲೆಗಳು ಒಂದೇ ರೀತಿ ಹಳದಿಯಾದರೆ ಅದು ಸಾರಜನಕ (N) ಕೊರತೆ ಅಥವಾ ದುರ್ಬಲ ರೈಜೋಬಿಯಂ ಗಂಟುಗಳ ಲಕ್ಷಣ. "
                    "ಒಂದು ಗಿಡದ ಬೇರನ್ನು ನಿಧಾನವಾಗಿ ತೆಗೆದು ಗಂಟುಗಳು ಒಳಗೆ ಗುಲಾಬಿ ಬಣ್ಣದಲ್ಲಿವೆಯೇ ನೋಡಿ; ಹೆಚ್ಚು ಯೂರಿಯಾ ತಪ್ಪಿಸಿ."
                ),
                topic="fertilizer_nutrients",
                evidence_type="verified_guide",
                source_ref="Nitrogen & Rhizobium nodule check",
                quick_replies=[
                    _qr("seed", "Seed biopriming", "ಬೀಜೋಪಚಾರ", "How do I treat Bengal gram seeds?", "ಕಡಲೆ ಬೀಜೋಪಚಾರ ಹೇಗೆ?"),
                    _qr("wilt", "Check wilt stem", "ಸೊರಗು ಪರೀಕ್ಷೆ", "Plants are wilting and drying", "ಗಿಡಗಳು ಬಾಡಿ ಒಣಗುತ್ತಿವೆ"),
                ],
                next_slots={"taluk": detected_taluk},
            )
        elif asks_yellow:
            result = ChatTurnResult(
                reply_en=(
                    "Yellow leaves usually point to one of 3 nutrient gaps by leaf position: young top leaves with green veins = Iron (Fe) in pH > 7.8; older lower leaves = Nitrogen (N) / weak nodules; stunted pale young leaves = Zinc (Zn) or Sulfur (S). "
                    "Also split one lower stem to be sure it stays green inside and is not Fusarium Wilt."
                ),
                reply_kn=(
                    "ಎಲೆ ಹಳದಿಯಾಗಲು ಸ್ಥಳದ ಆಧಾರದ ಮೇಲೆ 3 ಮುಖ್ಯ ಪೋಷಕಾಂಶ ಕೊರತೆಗಳಿರುತ್ತವೆ: ಮೇಲಿನ ಹೊಸ ಎಲೆ + ಹಸಿರು ನರ = ಕಬ್ಬಿಣ (Fe); ಕೆಳಗಿನ ಹಳೆಯ ಎಲೆ = ಸಾರಜನಕ (N) / ಗಂಟು ಕೊರತೆ; ಕುಂಠಿತ ಸಣ್ಣ ಎಲೆ = ಜಿಂಕ್ (Zn) ಅಥವಾ ಸಲ್ಫರ್ (S). "
                    "ಇದು ಸೊರಗು ರೋಗವಲ್ಲ ಎಂದು ಖಚಿತಪಡಿಸಲು ಕೆಳಗಿನ ಕಾಂಡ ಸೀಳಿ ಒಳಗೆ ಹಸಿರಿದೆಯೇ ನೋಡಿ."
                ),
                topic="fertilizer_nutrients",
                evidence_type="verified_guide",
                source_ref="Nutrient deficiency diagnostic · Leaf position rule",
                quick_replies=[
                    _qr("young_y", "Young top leaves yellow", "ಮೇಲಿನ ಹೊಸ ಎಲೆ ಹಳದಿ", "Young top leaves are yellow with green veins nutrition deficiency", "ಮೇಲಿನ ಹೊಸ ಎಲೆಗಳು ಹಳದಿಯಾಗಿವೆ ಪೋಷಕಾಂಶ ಕೊರತೆ"),
                    _qr("old_y", "Old lower leaves yellow", "ಕೆಳಗಿನ ಹಳೆಯ ಎಲೆ ಹಳದಿ", "Older lower leaves are yellow nutrition deficiency", "ಕೆಳಗಿನ ಹಳೆಯ ಎಲೆಗಳು ಹಳದಿಯಾಗಿವೆ ಪೋಷಕಾಂಶ ಕೊರತೆ"),
                    _qr("wilt", "Check stem for wilt", "ಸೊರಗು ಕಾಂಡ ಪರೀಕ್ಷೆ", "Plants are wilting and drying", "ಗಿಡಗಳು ಬಾಡಿ ಒಣಗುತ್ತಿವೆ"),
                ],
                deep_link_route="/app/disease",
                deep_link_label_en="Open Disease Screening",
                deep_link_label_kn="ರೋಗ ತಪಾಸಣೆ ತೆರೆಯಿರಿ",
                next_slots={"taluk": detected_taluk},
            )
        elif _contains_any(text_lower, ("iron", "feso4", "citric", "chlorosis", "ಕಬ್ಬಿಣ")):
            result = ChatTurnResult(
                reply_en=(
                    "Yellowing on young upper leaves with green veins usually signals iron deficiency in high-pH calcareous black soil (pH > 7.8). "
                    "KVK Hulkoti recommends a foliar spray of 0.5% FeSO4 + 0.1% citric acid at 25–30 DAS — avoid spraying during midday heat."
                ),
                reply_kn=(
                    "ಹೊಸ ಮೇಲಿನ ಎಲೆಗಳು ಹಳದಿಯಾಗಿ ನರಗಳು ಹಸಿರು ಉಳಿದಿದ್ದರೆ ಅದು ಕ್ಷಾರೀಯ ಮಣ್ಣಿನಲ್ಲಿ (pH > 7.8) ಕಬ್ಬಿಣದ ಕೊರತೆ ಲಕ್ಷಣ. "
                    "ಕೆವಿಕೆ ಹುಲಕೋಟಿ ಪ್ರಕಾರ 25–30 ದಿನಗಳಲ್ಲಿ 0.5% FeSO4 + 0.1% ಸಿಟ್ರಿಕ್ ಆಮ್ಲ ಬೆಳಿಗ್ಗೆ ಸಿಂಪಡಿಸಿ."
                ),
                topic="fertilizer_nutrients",
                evidence_type="verified_guide",
                source_ref="KVK Hulkoti iron chlorosis protocol",
                quick_replies=[
                    _qr("zinc", "Zinc nutrition", "ಜಿಂಕ್ / ಸತು", "How much zinc does Bengal gram need?", "ಕಡಲೆಗೆ ಎಷ್ಟು ಜಿಂಕ್ ಬೇಕು?"),
                    _qr("soil", "Check soil pH", "ಮಣ್ಣಿನ pH ನೋಡಿ", "Tell me about my soil pH", "ನನ್ನ ಮಣ್ಣಿನ pH ಬಗ್ಗೆ ಹೇಳಿ"),
                ],
                deep_link_route="/app/advisory",
                deep_link_label_en="Open Plot & Advisory",
                deep_link_label_kn="ತಾಕು ಮತ್ತು ಸಲಹೆ ತೆರೆಯಿರಿ",
                next_slots={"taluk": detected_taluk},
            )
        elif _contains_any(text_lower, ("zinc", "znso4", "stunted", "ಜಿಂಕ್", "ಸತು")):
            result = ChatTurnResult(
                reply_en=(
                    "Zinc deficiency causes stunted growth and pale small young leaves, common in Gadag soils above pH 7.8. "
                    "Apply basal ZnSO4 (10 kg/acre) incorporated into the soil before sowing, separated from direct phosphatic band contact."
                ),
                reply_kn=(
                    "ಸತು (ಜಿಂಕ್) ಕೊರತೆಯಿಂದ ಗಿಡ ಬೆಳವಣಿಗೆ ಕುಂಠಿತವಾಗಿ ಎಳೆಯ ಎಲೆಗಳು ಸಣ್ಣದಾಗಿ ಬಿಳಿಚಿಕೊಳ್ಳುತ್ತವೆ. "
                    "pH 7.8 ಕ್ಕಿಂತ ಹೆಚ್ಚಿರುವ ಗದಗ ಮಣ್ಣಿನಲ್ಲಿ ಬಿತ್ತನೆಗೂ ಮುನ್ನ ಎಕರೆಗೆ 10 ಕೆಜಿ ZnSO4 ಮಣ್ಣಿನಲ್ಲಿ ಬೆರೆಸಿ."
                ),
                topic="fertilizer_nutrients",
                evidence_type="verified_guide",
                source_ref="KVK Hulkoti zinc nutrition guide",
                quick_replies=[
                    _qr("iron", "Iron chlorosis", "ಕಬ್ಬಿಣ ಕೊರತೆ", "How to fix iron deficiency in Bengal gram?", "ಕಡಲೆಯಲ್ಲಿ ಕಬ್ಬಿಣ ಕೊರತೆ ಸರಿಪಡಿಸುವುದು ಹೇಗೆ?"),
                    _qr("ssp", "Phosphorus / SSP", "ಫಾಸ್ಫೇಟ್ / SSP", "Should I use SSP or DAP?", "SSP ಅಥವಾ DAP ಯಾವುದು ಉತ್ತಮ?"),
                ],
                next_slots={"taluk": detected_taluk},
            )
        elif _contains_any(text_lower, ("urea", "nitrogen", "nodule", "nodules", "ಸಾರಜನಕ", "ಯೂರಿಯಾ")):
            result = ChatTurnResult(
                reply_en=(
                    "Bengal gram fixes most of its own nitrogen once seeds are treated with Rhizobium (25 g/kg seed), so avoid heavy urea which makes plants overly leafy and delays pods. "
                    "If older lower leaves turn pale, gently uproot one plant to check whether root nodules are healthy and pink inside."
                ),
                reply_kn=(
                    "ರೈಜೋಬಿಯಂ (25 ಗ್ರಾಂ/ಕೆಜಿ) ಬೀಜೋಪಚಾರ ಮಾಡಿದರೆ ಕಡಲೆ ತಾನೇ ಸಾರಜನಕ ಪಡೆದುಕೊಳ್ಳುತ್ತದೆ, ಆದ್ದರಿಂದ ಹೆಚ್ಚು ಯೂರಿಯಾ ಹಾಕಬೇಡಿ. "
                    "ಕೆಳಗಿನ ಹಳೆಯ ಎಲೆ ಹಳದಿಯಾದರೆ ಬೇರು ಗಂಟುಗಳು ಒಳಗೆ ಗುಲಾಬಿ ಬಣ್ಣದಲ್ಲಿ ಆರೋಗ್ಯವಾಗಿವೆಯೇ ನೋಡಿ."
                ),
                topic="fertilizer_nutrients",
                evidence_type="verified_guide",
                source_ref="Rhizobium nitrogen fixation rule · UAS Dharwad",
                quick_replies=[
                    _qr("seed", "Seed biopriming", "ಬೀಜೋಪಚಾರ", "How do I treat Bengal gram seeds?", "ಕಡಲೆ ಬೀಜೋಪಚಾರ ಹೇಗೆ?"),
                    _qr("ssp", "Phosphorus / SSP", "ಫಾಸ್ಫೇಟ್ / SSP", "Should I use SSP or DAP?", "SSP ಅಥವಾ DAP ಯಾವುದು ಉತ್ತಮ?"),
                ],
                next_slots={"taluk": detected_taluk},
            )
        elif _contains_any(text_lower, ("ssp", "dap", "phosphorus", "phosphate", "sulfur", "sulphur", "gypsum", "calcium", "ಫಾಸ್ಫೇಟ್", "ಡಿಎಪಿ", "ಸಲ್ಫರ್", "ಜಿಪ್ಸಮ್", "ಕ್ಯಾಲ್ಸಿಯಂ")):
            result = ChatTurnResult(
                reply_en=(
                    "Place basal 10:20:0 kg N:P2O5/acre 5 cm below the seed row — SSP is preferred over DAP because it also supplies sulfur for nodulation and grain protein. "
                    "On high-pH black soils (pH > 7.8), add gypsum (50 kg/acre) basally and treat seeds with PSB (25 g/kg) to unlock soil phosphorus."
                ),
                reply_kn=(
                    "ಬೀಜಕ್ಕಿಂತ 5 ಸೆಂ.ಮೀ ಕೆಳಗೆ 10:20:0 ಕೆಜಿ N:P2O5/ಎಕರೆ ಹಾಕಿ — ಡಿಎಪಿಗಿಂತ ಎಸ್‌ಎಸ್‌ಪಿ ಉತ್ತಮ, ಏಕೆಂದರೆ ಅದು ಗಂಟು ಬೆಳವಣಿಗೆ ಮತ್ತು ಕಾಳಿನ ಪ್ರೋಟೀನ್‌ಗೆ ಬೇಕಾದ ಸಲ್ಫರ್ ನೀಡುತ್ತದೆ. "
                    "pH > 7.8 ಮಣ್ಣಿನಲ್ಲಿ ಎಕರೆಗೆ 50 ಕೆಜಿ ಜಿಪ್ಸಮ್ ಮತ್ತು PSB (25 ಗ್ರಾಂ/ಕೆಜಿ) ಬೀಜೋಪಚಾರ ಮಾಡಿ."
                ),
                topic="fertilizer_nutrients",
                evidence_type="verified_guide",
                source_ref="UAS Dharwad / KVK Hulkoti basal P & S guide",
                next_slots={"taluk": detected_taluk},
            )
        elif _contains_any(text_lower, ("potash", "potassium", "mop", "boron", "borax", "molybdenum", "magnesium", "ಪೊಟ್ಯಾಶ್", "ಬೋರಾನ್", "ಮೆಗ್ನೀಷಿಯಂ")):
            result = ChatTurnResult(
                reply_en=(
                    "Gadag black cotton soils usually contain enough potassium, so add potash only if a soil test shows low levels. "
                    "Likewise, apply trace nutrients like boron or molybdenum only after soil-test confirmation with KVK Hulkoti so you do not waste money or burn young leaves."
                ),
                reply_kn=(
                    "ಗದಗ ಕಪ್ಪು ಮಣ್ಣಿನಲ್ಲಿ ಸಾಮಾನ್ಯವಾಗಿ ಸಾಕಷ್ಟು ಪೊಟ್ಯಾಶ್ ಇರುತ್ತದೆ; ಮಣ್ಣು ಪರೀಕ್ಷೆಯಲ್ಲಿ ಕಡಿಮೆ ಬಂದರೆ ಮಾತ್ರ ಹಾಕಿ. "
                    "ಬೋರಾನ್ ಅಥವಾ ಮಾಲಿಬ್ಡಿನಂ ಮುಂತಾದ ಸೂಕ್ಷ್ಮ ಪೋಷಕಾಂಶಗಳನ್ನು ಮಣ್ಣು ಪರೀಕ್ಷೆ ಮತ್ತು ಕೆವಿಕೆ ಹುಲಕೋಟಿ ಸಲಹೆ ಪಡೆದ ನಂತರವೇ ಬಳಸಿ."
                ),
                topic="fertilizer_nutrients",
                evidence_type="verified_guide",
                source_ref="Soil-test-based K & trace nutrient rule",
                quick_replies=[
                    _qr("officer", "Soil test help", "ಮಣ್ಣು ಪರೀಕ್ಷೆ ಸಹಾಯ", "I want to talk to an officer", "ನನಗೆ ಅಧಿಕಾರಿಯೊಂದಿಗೆ ಮಾತನಾಡಬೇಕು"),
                    _qr("nutr", "Full nutrient plan", "ಪೂರ್ಣ ಪೋಷಕಾಂಶ", "What nutrition does Bengal gram need?", "ಕಡಲೆಗೆ ಯಾವ ಪೋಷಕಾಂಶ ಬೇಕು?"),
                ],
                next_slots={"taluk": detected_taluk},
            )
        elif ph_val > 7.8:
            result = ChatTurnResult(
                reply_en=(
                    f"For {taluk_en} (soil pH {ph_val:.1f} > 7.8), combine 2 tonnes/acre enriched compost, Rhizobium + PSB (25 g/kg seed), and basal ZnSO4 (10 kg/acre) + gypsum (50 kg/acre). "
                    "Avoid heavy urea, and schedule foliar 0.5% FeSO4 + 0.1% citric acid at 25–30 DAS for iron-chlorosis protection."
                ),
                reply_kn=(
                    f"{taluk_kn} (ಮಣ್ಣಿನ pH {ph_val:.1f} > 7.8) ತಾಲೂಕಿಗೆ ಎಕರೆಗೆ 2 ಟನ್ ಕಾಂಪೋಸ್ಟ್, ರೈಜೋಬಿಯಂ+PSB (25 ಗ್ರಾಂ/ಕೆಜಿ), 10 ಕೆಜಿ ZnSO4 ಮತ್ತು 50 ಕೆಜಿ ಜಿಪ್ಸಮ್ ನೀಡಿ. "
                    "ಹೆಚ್ಚು ಯೂರಿಯಾ ತಪ್ಪಿಸಿ ಮತ್ತು 25–30 ದಿನಗಳಲ್ಲಿ 0.5% FeSO4 + 0.1% ಸಿಟ್ರಿಕ್ ಆಮ್ಲ ಸಿಂಪಡಿಸಿ."
                ),
                topic="fertilizer_nutrients",
                evidence_type="verified_guide",
                source_ref=f"KVK Hulkoti calcareous nutrition · pH {ph_val:.1f}",
                quick_replies=[
                    _qr("iron", "Iron deficiency", "ಕಬ್ಬಿಣ ಕೊರತೆ", "How to fix iron deficiency?", "ಕಬ್ಬಿಣ ಕೊರತೆ ಸರಿಪಡಿಸುವುದು ಹೇಗೆ?"),
                    _qr("urea", "Urea & nitrogen", "ಯೂರಿಯಾ / ಸಾರಜನಕ", "Should I apply urea to Bengal gram?", "ಕಡಲೆಗೆ ಯೂರಿಯಾ ಹಾಕಬೇಕಾ?"),
                    _qr("boron", "Boron & potash", "ಬೋರಾನ್ / ಪೊಟ್ಯಾಶ್", "Does Bengal gram need boron or potash?", "ಬೋರಾನ್ ಅಥವಾ ಪೊಟ್ಯಾಶ್ ಬೇಕಾ?"),
                ],
                deep_link_route="/app/advisory",
                deep_link_label_en="Open Plot & Advisory",
                deep_link_label_kn="ತಾಕು ಮತ್ತು ಸಲಹೆ ತೆರೆಯಿರಿ",
                next_slots={"taluk": detected_taluk},
            )
        else:
            result = ChatTurnResult(
                reply_en=(
                    "Bengal gram needs balanced basal phosphorus and sulfur (10:20:0 kg N:P2O5/acre via SSP, 5 cm below seed), 2 tonnes/acre compost, and Rhizobium + PSB (25 g/kg seed). "
                    "Avoid heavy urea; get a soil test before adding potash, boron, or extra trace elements."
                ),
                reply_kn=(
                    "ಕಡಲೆಗೆ ಬಿತ್ತನೆ ವೇಳೆ ಎಸ್‌ಎಸ್‌ಪಿ ಮೂಲಕ 10:20:0 ಕೆಜಿ N:P2O5/ಎಕರೆ (5 ಸೆಂ.ಮೀ ಕೆಳಗೆ), 2 ಟನ್ ಕಾಂಪೋಸ್ಟ್ ಮತ್ತು ರೈಜೋಬಿಯಂ+PSB (25 ಗ್ರಾಂ/ಕೆಜಿ) ಬೀಜೋಪಚಾರ ಸಾಕು. "
                    "ಹೆಚ್ಚು ಯೂರಿಯಾ ಬೇಡ; ಪೊಟ್ಯಾಶ್ ಅಥವಾ ಬೋರಾನ್ ಹಾಕುವ ಮುನ್ನ ಮಣ್ಣು ಪರೀಕ್ಷೆ ಮಾಡಿಸಿ."
                ),
                topic="fertilizer_nutrients",
                evidence_type="verified_guide",
                source_ref="UAS Dharwad / KVK Hulkoti nutrition plan",
                quick_replies=[
                    _qr("iron", "Iron & zinc", "ಕಬ್ಬಿಣ ಮತ್ತು ಜಿಂಕ್", "How to fix iron deficiency?", "ಕಬ್ಬಿಣ ಕೊರತೆ ಸರಿಪಡಿಸುವುದು ಹೇಗೆ?"),
                    _qr("urea", "Urea & nitrogen", "ಯೂರಿಯಾ / ಸಾರಜನಕ", "Should I apply urea to Bengal gram?", "ಕಡಲೆಗೆ ಯೂರಿಯಾ ಹಾಕಬೇಕಾ?"),
                    _qr("boron", "Boron & potash", "ಬೋರಾನ್ / ಪೊಟ್ಯಾಶ್", "Does Bengal gram need boron or potash?", "ಬೋರಾನ್ ಅಥವಾ ಪೊಟ್ಯಾಶ್ ಬೇಕಾ?"),
                ],
                deep_link_route="/app/advisory",
                deep_link_label_en="Open Plot & Advisory",
                deep_link_label_kn="ತಾಕು ಮತ್ತು ಸಲಹೆ ತೆರೆಯಿರಿ",
                next_slots={"taluk": detected_taluk},
            )

    elif topic == "harvest_storage":
        result = ChatTurnResult(
            reply_en=(
                "Withdraw irrigation after 75–80 DAS and harvest in the morning when 85% of pods turn straw-yellow and rattle dry. "
                "Sun-dry grain on a clean tarpaulin to 10–11% moisture, then store in clean sacks with dried neem leaves to deter storage beetles."
            ),
            reply_kn=(
                "75–80 ದಿನಗಳ ನಂತರ ನೀರು ನಿಲ್ಲಿಸಿ, 85% ಕಾಯಿಗಳು ಒಣ-ಹಳದಿ ಬಣ್ಣಕ್ಕೆ ತಿರುಗಿ ಶಬ್ದ ಬಂದಾಗ ಬೆಳಿಗ್ಗೆ ಕಟಾವು ಮಾಡಿ. "
                "ಶುದ್ಧ ಟಾರ್ಪಾಲಿನ್ ಮೇಲೆ 10–11% ತೇವಾಂಶ ಬರುವವರೆಗೆ ಒಣಗಿಸಿ, ಒಣ ಬೇವಿನ ಎಲೆಗಳೊಂದಿಗೆ ಶುದ್ಧ ಚೀಲದಲ್ಲಿ ಸಂಗ್ರಹಿಸಿ."
            ),
            topic="harvest_storage",
            evidence_type="general_tip",
            source_ref="General Bengal gram harvest & storage guide",
            quick_replies=[
                _qr("mandi", "Check mandi rate", "ಮಂಡಿ ದರ ನೋಡಿ", "What is today's APMC rate?", "ಇಂದಿನ ಎಪಿಎಂಸಿ ಕಡಲೆ ಬೆಲೆ ಎಷ್ಟು?"),
                _qr("log", "Log your yield", "ಇಳುವರಿ ದಾಖಲಿಸಿ", "How do I save a field log?", "ಕ್ಷೇತ್ರ ದಾಖಲೆ ಹೇಗೆ ಉಳಿಸುವುದು?"),
            ],
            next_slots={"taluk": detected_taluk},
        )

    elif topic == "rotation_intercrop":
        result = ChatTurnResult(
            reply_en=(
                "Rotate Bengal gram with Kharif sorghum (jowar) or pearl millet (sajje) for 3–4 years to starve wilt fungi in Gadag soils. "
                "Avoid sowing chickpea right after cotton, pigeonpea, or gram; strip-intercropping with mustard or wheat also helps airflow."
            ),
            reply_kn=(
                "ಸೊರಗು ಶಿಲೀಂಧ್ರ ಕಡಿಮೆ ಮಾಡಲು ಗದಗ ಮಣ್ಣಿನಲ್ಲಿ 3–4 ವರ್ಷ ಜೋಳ ಅಥವಾ ಸಜ್ಜೆಯೊಂದಿಗೆ ಬೆಳೆ ಪರಿವರ್ತನೆ ಮಾಡಿ. "
                "ಹತ್ತಿ, ತೊಗರಿ ಅಥವಾ ಕಡಲೆಯ ನಂತರ ತಕ್ಷಣ ಕಡಲೆ ಬಿತ್ತಬೇಡಿ; ಸಾಸಿವೆ ಅಥವಾ ಗೋಧಿ ಸಾಲು ಮಿಶ್ರ ಬೆಳೆ ಗಾಳಿಯಾಡಲು ಸಹಕಾರಿ."
            ),
            topic="rotation_intercrop",
            evidence_type="verified_guide",
            source_ref="KVK Hulkoti 3-year rotation rule",
            deep_link_route="/app/advisory",
            deep_link_label_en="View 3-Year Plan",
            deep_link_label_kn="3 ವರ್ಷದ ಯೋಜನೆ ನೋಡಿ",
            next_slots={"taluk": detected_taluk},
        )

    elif topic == "rabi_calendar":
        result = ChatTurnResult(
            reply_en=(
                "Gadag Rabi Bengal gram follows 4 stages over 95–110 days: 0–15 DAS Sowing & Biopriming, 16–45 DAS Vegetative & Mulching, "
                "46–75 DAS Flowering & Pod Initiation, and 76–105 DAS Pod Fill & Harvest. "
                "Open Plot & Advisory to view your exact stage checklist."
            ),
            reply_kn=(
                "ಗದಗ ರಬಿ ಕಡಲೆ 95–110 ದಿನಗಳಲ್ಲಿ 4 ಹಂತ ಹೊಂದಿದೆ: 0–15 ದಿನ ಬಿತ್ತನೆ ಮತ್ತು ಬೀಜೋಪಚಾರ, 16–45 ದಿನ ಬೆಳವಣಿಗೆ ಮತ್ತು ಮಲ್ಚ್, "
                "46–75 ದಿನ ಹೂ ಮತ್ತು ಕಾಯಿ ಕಟ್ಟುವಿಕೆ, 76–105 ದಿನ ಕಾಳು ತುಂಬುವುದು ಮತ್ತು ಕಟಾವು. "
                "ಪೂರ್ಣ ವಿವರಕ್ಕೆ ತಾಕು ಮತ್ತು ಸಲಹೆ ತೆರೆಯಿರಿ."
            ),
            topic="rabi_calendar",
            evidence_type="verified_guide",
            source_ref="4-Stage Rabi Bengal Gram Calendar",
            deep_link_route="/app/advisory",
            deep_link_label_en="Open Rabi Calendar",
            deep_link_label_kn="ರಬಿ ವೇಳಾಪಟ್ಟಿ ತೆರೆಯಿರಿ",
            next_slots={"taluk": detected_taluk},
        )

    elif topic == "yield_economics":
        result = ChatTurnResult(
            reply_en=(
                f"Benchmark district yield is about 5.8 qtl/acre, though weather, soil, and care make actual harvests vary. "
                f"Official CACP cost benchmark is ₹{cost}/qtl against RMS 2027-28 MSP ₹{msp}/qtl — open Mandi Ledger to compute your take-home figure."
            ),
            reply_kn=(
                f"ಗದಗ ಜಿಲ್ಲೆಯ ಅಂದಾಜು ಮಾದರಿ ಇಳುವರಿ ಎಕರೆಗೆ 5.8 ಕ್ವಿಂಟಲ್, ಆದರೆ ಮಳೆ ಮತ್ತು ಆರೈಕೆ ಮೇಲೆ ಇದು ಬದಲಾಗುತ್ತದೆ. "
                f"ಅಧಿಕೃತ ಉತ್ಪಾದನಾ ವೆಚ್ಚ ₹{cost}/qtl ಮತ್ತು RMS 2027-28 ಎಂಎಸ್‌ಪಿ ₹{msp}/qtl ಇದೆ; ನಿವ್ವಳ ಆದಾಯಕ್ಕೆ ಮಂಡಿ ದರಪಟ್ಟಿ ನೋಡಿ."
            ),
            topic="yield_economics",
            evidence_type="verified_guide",
            source_ref=f"CACP cost ₹{cost}/qtl · RMS 2027-28 MSP ₹{msp}/qtl",
            deep_link_route="/app/market",
            deep_link_label_en="Open Calculator",
            deep_link_label_kn="ಲೆಕ್ಕಾಚಾರ ತೆರೆಯಿರಿ",
            next_slots={"taluk": detected_taluk},
        )

    elif topic == "taluk_info":
        if taluk_info:
            risk_en = "above the 7.8 alkaline alert" if taluk_info.default_ph > 7.8 else "in a balanced range"
            risk_kn = "7.8 ಕ್ಷಾರೀಯ ಎಚ್ಚರಿಕೆಗಿಂತ ಹೆಚ್ಚಿದೆ" if taluk_info.default_ph > 7.8 else "ಸಾಮಾನ್ಯ ಮಟ್ಟದಲ್ಲಿದೆ"
            result = ChatTurnResult(
                reply_en=(
                    f"{taluk_info.name_en} has {taluk_info.dominant_soil} (default pH {taluk_info.default_ph:.1f}, {risk_en}) and ~{taluk_info.avg_rabi_rainfall_mm:.0f} mm average Rabi rain. "
                    f"Nearest yard is {taluk_info.nearest_apmc} APMC ({taluk_info.haulage_km:.1f} km haulage)."
                ),
                reply_kn=(
                    f"{taluk_info.name_kn} ತಾಲೂಕಿನ ಮಣ್ಣಿನ pH {taluk_info.default_ph:.1f} ({risk_kn}) ಮತ್ತು ಸರಾಸರಿ ರಬಿ ಮಳೆ {taluk_info.avg_rabi_rainfall_mm:.0f} ಮಿ.ಮೀ ಇದೆ. "
                    f"ಹತ್ತಿರದ ಮಂಡಿ {taluk_info.nearest_apmc} ಎಪಿಎಂಸಿ ({taluk_info.haulage_km:.1f} ಕಿ.ಮೀ ದೂರ)."
                ),
                topic="taluk_info",
                evidence_type="live_data",
                source_ref=f"Gadag baseline · {taluk_info.name_en}",
                deep_link_route="/app/overview",
                deep_link_label_en="Open District Overview",
                deep_link_label_kn="ಜಿಲ್ಲಾ ಅವಲೋಕನ ತೆರೆಯಿರಿ",
                next_slots={"taluk": detected_taluk},
            )
        else:
            result = ChatTurnResult(
                reply_en="KadaleKendra covers all 7 Gadag taluks: Gadag, Rona, Nargund, Shirahatti, Mundaragi, Gajendragad, and Lakshmeshwar.",
                reply_kn="ಕಡಲೆ ಕೇಂದ್ರವು ಗದಗ, ರೋಣ, ನರಗುಂದ, ಶಿರಹಟ್ಟಿ, ಮುಂಡರಗಿ, ಗಜೇಂದ್ರಗಡ ಮತ್ತು ಲಕ್ಷ್ಮೇಶ್ವರ — 7 ತಾಲೂಕುಗಳನ್ನು ಒಳಗೊಂಡಿದೆ.",
                topic="taluk_info",
                evidence_type="verified_guide",
                source_ref="Gadag 7-taluk scope",
                next_slots={"taluk": detected_taluk},
            )

    elif topic == "crop_basics":
        result = ChatTurnResult(
            reply_en=(
                "Bengal gram (Cicer arietinum / ಕಡಲೆ) is a hardy, protein-rich Rabi pulse that thrives on Gadag's residual black-soil moisture. "
                "Its roots fix natural nitrogen in the soil, helping future cereal crops like sorghum or millet."
            ),
            reply_kn=(
                "ಕಡಲೆ (Cicer arietinum) ಗದಗ ಕಪ್ಪು ಮಣ್ಣಿನ ತೇವಾಂಶದಲ್ಲಿ ಚೆನ್ನಾಗಿ ಬೆಳೆಯುವ ಪೌಷ್ಟಿಕ ರಬಿ ದ್ವಿದಳ ಧಾನ್ಯವಾಗಿದೆ. "
                "ಇದರ ಬೇರುಗಳು ಮಣ್ಣಿಗೆ ನೈಸರ್ಗಿಕ ಸಾರಜನಕ ಸೇರಿಸಿ ಮುಂದಿನ ಜೋಳ ಅಥವಾ ಸಜ್ಜೆ ಬೆಳೆಗೆ ಸಹಾಯ ಮಾಡುತ್ತವೆ."
            ),
            topic="crop_basics",
            evidence_type="general_tip",
            source_ref="General Bengal gram overview",
            quick_replies=[
                _qr("sow", "Sowing & seeds", "ಬಿತ್ತನೆ ಮತ್ತು ಬೀಜ", "How should I sow Bengal gram?", "ಕಡಲೆ ಬಿತ್ತನೆ ಮತ್ತು ಬೀಜೋಪಚಾರ ಹೇಗೆ?"),
                _qr("var", "Best varieties", "ಉತ್ತಮ ತಳಿಗಳು", "Which Bengal gram variety is best?", "ಯಾವ ಕಡಲೆ ತಳಿ ಉತ್ತಮ?"),
                _qr("cal", "Growth stages", "ಬೆಳೆ ಹಂತಗಳು", "Explain Bengal gram growth stages", "ಕಡಲೆ ಬೆಳೆ ಹಂತಗಳನ್ನು ತಿಳಿಸಿ"),
            ],
            next_slots={"taluk": detected_taluk},
        )

    elif topic == "apmc_price":
        variety = _detect_variety(text_lower) or "JG-11"
        price_row = fetch_latest_apmc_price(db, apmc_name, variety)  # type: ignore[arg-type]
        if not price_row and variety != "JG-11":
            price_row = fetch_latest_apmc_price(db, apmc_name, "JG-11")
        if price_row:
            modal = int(round(float(price_row.get("modal_price_qtl") or 0)))
            diff = modal - msp
            diff_en = f"₹{diff} above" if diff >= 0 else f"₹{abs(diff)} below"
            diff_kn = f"ಎಂಎಸ್‌ಪಿಗಿಂತ ₹{diff} ಹೆಚ್ಚು" if diff >= 0 else f"ಎಂಎಸ್‌ಪಿಗಿಂತ ₹{abs(diff)} ಕಡಿಮೆ"
            result = ChatTurnResult(
                reply_en=(
                    f"{apmc_name} APMC Bengal gram modal rate is ₹{modal}/qtl ({diff_en} the ₹{msp} MSP). "
                    f"Actual take-home depends on transport and grain quality; benchmark cost is ₹{cost}/qtl. "
                    "Prices change daily, so confirm at the yard before hauling."
                ),
                reply_kn=(
                    f"{apmc_name} ಎಪಿಎಂಸಿಯಲ್ಲಿ ಕಡಲೆ ದರ ₹{modal}/qtl ಇದೆ ({diff_kn}, ಎಂಎಸ್‌ಪಿ ₹{msp}). "
                    "ಸಾಗಾಣಿಕೆ ವೆಚ್ಚ ಮತ್ತು ಕಾಳಿನ ಗುಣಮಟ್ಟದ ಮೇಲೆ ಕೈಸೇರುವ ಹಣ ಬದಲಾಗುತ್ತದೆ. "
                    "ಬೆಲೆ ದಿನವೂ ಬದಲಾಗಬಹುದು; ಕಳುಹಿಸುವ ಮೊದಲು ಮಂಡಿ ಪರಿಶೀಲಿಸಿ."
                ),
                topic="apmc_price",
                evidence_type="live_data",
                source_ref=f"{apmc_name} APMC · RMS 2027-28 MSP ₹{msp}/qtl",
                quick_replies=[
                    _qr("calc", "Net profit calc", "ನಿವ್ವಳ ಆದಾಯ ಲೆಕ್ಕ", "How do I use the profit calculator?", "ನಿವ್ವಳ ಆದಾಯ ಲೆಕ್ಕಾಚಾರ ಹೇಗೆ?"),
                    _qr("harv", "Storage tips", "ಶೇಖರಣೆ ಸಲಹೆ", "How should I store Bengal gram?", "ಕಡಲೆ ಶೇಖರಣೆ ಹೇಗೆ?"),
                ],
                deep_link_route="/app/market",
                deep_link_label_en="Open Mandi Ledger",
                deep_link_label_kn="ಮಂಡಿ ದರಪಟ್ಟಿ ತೆರೆಯಿರಿ",
                next_slots={"taluk": detected_taluk, "apmc_name": apmc_name},
            )
        else:
            result = ChatTurnResult(
                reply_en=(
                    f"I could not load a recent {apmc_name} APMC price right now. "
                    f"The official RMS 2027-28 Bengal gram MSP benchmark is ₹{msp}/qtl."
                ),
                reply_kn=(
                    f"ಈಗ {apmc_name} ಎಪಿಎಂಸಿಯ ತಾಜಾ ದರ ಸಿಗಲಿಲ್ಲ. "
                    f"ಅಧಿಕೃತ RMS 2027-28 ಕಡಲೆ ಎಂಎಸ್‌ಪಿ ದರ ₹{msp}/qtl ಆಗಿದೆ."
                ),
                topic="apmc_price",
                evidence_type="general_tip",
                source_ref=f"RMS 2027-28 MSP ₹{msp}/qtl",
                deep_link_route="/app/market",
                deep_link_label_en="Open Mandi Ledger",
                deep_link_label_kn="ಮಂಡಿ ದರಪಟ್ಟಿ ತೆರೆಯಿರಿ",
                next_slots={"taluk": detected_taluk, "apmc_name": apmc_name},
            )

    elif topic == "weather":
        if taluk_info is not None:
            try:
                raw_weather = get_taluk_weather(taluk_info, settings=cfg)
                localized = localize_weather(raw_weather, lang=lang, settings=cfg)
                temp = localized.temp_c
                humidity = localized.humidity_pct
                cond = localized.condition
                rain_mm = float(localized.rain_1h_mm or 0.0)
                rain_5d = float(localized.rain_next_5d_mm or 0.0)
                if not localized.live or temp is None:
                    result = ChatTurnResult(
                        reply_en=(
                            f"Live weather for {taluk_en} could not load just now. "
                            "In general, avoid spraying during midday heat, strong wind, or cloudy humid spells."
                        ),
                        reply_kn=(
                            f"{taluk_kn} ತಾಲೂಕಿನ ತಾಜಾ ಹವಾಮಾನ ಈಗ ಲೋಡ್ ಆಗಲಿಲ್ಲ. "
                            "ಸಾಮಾನ್ಯವಾಗಿ ಮಧ್ಯಾಹ್ನದ ಬಿಸಿಲು, ಜೋರು ಗಾಳಿ ಅಥವಾ ಮೋಡ ತೇವದಲ್ಲಿ ಸಿಂಪರಣೆ ತಪ್ಪಿಸಿ."
                        ),
                        topic="weather",
                        evidence_type="general_tip",
                        source_ref="General field spray safety tip",
                        next_slots={"taluk": detected_taluk},
                    )
                else:
                    humid_val = int(humidity) if humidity is not None else 0
                    wet_or_humid = rain_mm > 0.5 or rain_5d >= 10.0 or humid_val >= 75
                    rain_tip_en = (
                        "Avoid spraying today if rain is likely, and avoid overhead watering in humid air."
                        if wet_or_humid
                        else "Dry conditions favor early-morning field checks and light moisture conservation."
                    )
                    rain_tip_kn = (
                        "ಮಳೆ ಸಾಧ್ಯತೆ ಅಥವಾ ಹೆಚ್ಚು ತೇವಾಂಶ ಇದ್ದರೆ ಇಂದು ಸಿಂಪರಣೆ ಮತ್ತು ಮೇಲಿನ ನೀರಾವರಿ ತಪ್ಪಿಸಿ."
                        if wet_or_humid
                        else "ಒಣ ಹವೆಯಲ್ಲಿ ಬೆಳಿಗ್ಗೆ ಬೆಳೆ ಪರಿಶೀಲನೆ ಮತ್ತು ತೇವಾಂಶ ಉಳಿಸುವ ಆರೈಕೆ ಸೂಕ್ತ."
                    )
                    humidity_en = f" with {humid_val}% humidity" if humidity is not None else ""
                    humidity_kn = f" ಮತ್ತು ತೇವಾಂಶ {humid_val}%" if humidity is not None else ""
                    result = ChatTurnResult(
                        reply_en=f"{taluk_en} right now is {cond}, {temp:.0f}°C{humidity_en}. {rain_tip_en}",
                        reply_kn=f"{taluk_kn}ದಲ್ಲಿ ಈಗ {cond}, ತಾಪಮಾನ {temp:.0f}°C{humidity_kn} ಇದೆ. {rain_tip_kn}",
                        topic="weather",
                        evidence_type="live_data",
                        source_ref=f"Live weather · {taluk_en}",
                        quick_replies=[
                            _qr("pest", "Pest scouting", "ಕೀಟ ಪರಿಶೀಲನೆ", "How do I control pod borer worms?", "ಕಾಯಿ ಕೊರೆಯುವ ಹುಳು ನಿಯಂತ್ರಣ ಹೇಗೆ?"),
                            _qr("irr", "Watering plan", "ನೀರಾವರಿ ಯೋಜನೆ", "When should I water Bengal gram?", "ಕಡಲೆಗೆ ಯಾವಾಗ ನೀರು ಕೊಡಬೇಕು?"),
                        ],
                        deep_link_route="/app/overview",
                        deep_link_label_en="Open Overview",
                        deep_link_label_kn="ಜಿಲ್ಲಾ ಅವಲೋಕನ",
                        next_slots={"taluk": detected_taluk},
                    )
            except Exception as exc:
                logger.warning("Chat weather fetch failed (%s).", exc)
                result = ChatTurnResult(
                    reply_en=(
                        f"Live weather for {taluk_en} could not load just now. "
                        "In general, avoid spraying during midday heat, strong wind, or cloudy humid spells."
                    ),
                    reply_kn=(
                        f"{taluk_kn} ತಾಲೂಕಿನ ತಾಜಾ ಹವಾಮಾನ ಈಗ ಲೋಡ್ ಆಗಲಿಲ್ಲ. "
                        "ಸಾಮಾನ್ಯವಾಗಿ ಮಧ್ಯಾಹ್ನದ ಬಿಸಿಲು, ಜೋರು ಗಾಳಿ ಅಥವಾ ಮೋಡ ತೇವದಲ್ಲಿ ಸಿಂಪರಣೆ ತಪ್ಪಿಸಿ."
                    ),
                    topic="weather",
                    evidence_type="general_tip",
                    source_ref="General field spray safety tip",
                    next_slots={"taluk": detected_taluk},
                )
        else:
            result = ChatTurnResult(
                reply_en="Please select a Gadag taluk at the top so I can check local weather for you.",
                reply_kn="ನಿಮ್ಮ ತಾಲೂಕಿನ ಹವಾಮಾನ ನೋಡಲು ಮೇಲ್ಭಾಗದಲ್ಲಿ ಗದಗ ತಾಲೂಕು ಆಯ್ಕೆ ಮಾಡಿ.",
                topic="weather",
                evidence_type="general_tip",
                source_ref="Taluk selection needed",
                next_slots={"taluk": detected_taluk},
            )

    elif topic == "disease_symptom":
        result = _handle_disease_symptom(text_lower, taluk_info, active_slots)

    elif topic == "organic_remedy":
        cond_key = active_slots.get("condition") or "Healthy"
        proto_en = get_organic_protocol(cond_key, "en")
        proto_kn = get_organic_protocol(cond_key, "kn")
        if cond_key != "Healthy" and proto_en is not None and proto_kn is not None:
            en_step = proto_en.bio_inputs.steps[0] if proto_en.bio_inputs.steps else proto_en.bio_inputs.summary
            kn_step = proto_kn.bio_inputs.steps[0] if proto_kn.bio_inputs.steps else proto_kn.bio_inputs.summary
            result = ChatTurnResult(
                reply_en=f"For {cond_key}, organic first-line care is: {en_step} Protect nearby healthy rows first.",
                reply_kn=f"{cond_key} ಸಮಸ್ಯೆಗೆ ಸಾವಯವ ಕ್ರಮ: {kn_step} ಪಕ್ಕದ ಆರೋಗ್ಯಕರ ಸಾಲುಗಳನ್ನು ಮೊದಲು ಕಾಪಾಡಿ.",
                topic="organic_remedy",
                evidence_type="verified_guide",
                source_ref=f"KVK Hulkoti Organic Protocol · {cond_key}",
                quick_replies=[
                    _qr("cam", "Upload leaf photo", "ಎಲೆ ಫೋಟೋ ಪರೀಕ್ಷೆ", "How do I upload a leaf photo?", "ಎಲೆ ಫೋಟೋ ಅಪ್‌ಲೋಡ್ ಹೇಗೆ?"),
                    _qr("officer", "Talk to officer", "ಅಧಿಕಾರಿ ಸಹಾಯ", "I want to talk to an officer", "ನನಗೆ ಅಧಿಕಾರಿಯೊಂದಿಗೆ ಮಾತನಾಡಬೇಕು"),
                ],
                deep_link_route="/app/disease",
                deep_link_label_en="Full Organic Steps",
                deep_link_label_kn="ಪೂರ್ಣ ಸಾವಯವ ಕ್ರಮ",
                next_slots={**active_slots, "taluk": detected_taluk},
            )
        else:
            result = ChatTurnResult(
                reply_en=(
                    "Coat seeds with Trichoderma viride (4 g/kg) plus Rhizobium/PSB (25 g/kg each), and mix neem cake into compost. "
                    "Keep shallow dust mulch to save Gadag soil moisture and avoid heavy flood watering."
                ),
                reply_kn=(
                    "ಬೀಜಕ್ಕೆ ಟ್ರೈಕೋಡರ್ಮಾ (4 ಗ್ರಾಂ/ಕೆಜಿ) ಮತ್ತು ರೈಜೋಬಿಯಂ/ಪಿಎಸ್‌ಬಿ (ತಲಾ 25 ಗ್ರಾಂ/ಕೆಜಿ) ಲೇಪಿಸಿ, ಕೊಟ್ಟಿಗೆ ಗೊಬ್ಬರಕ್ಕೆ ಬೇವಿನ ಹಿಂಡಿ ಬೆರೆಸಿ. "
                    "ತೇವಾಂಶ ಉಳಿಸಲು ಹಗುರ ಮಲ್ಚ್ ಇಟ್ಟು ಪ್ರವಾಹ ನೀರಾವರಿ ತಪ್ಪಿಸಿ."
                ),
                topic="organic_remedy",
                evidence_type="verified_guide",
                source_ref="KVK Hulkoti Organic Care Guide",
                quick_replies=[
                    _qr("pest", "Organic pest tip", "ಸಾವಯವ ಕೀಟ ನಿಯಂತ್ರಣ", "How do I control pod borer worms?", "ಕಾಯಿ ಕೊರೆಯುವ ಹುಳು ನಿಯಂತ್ರಣ ಹೇಗೆ?"),
                    _qr("fert", "Soil nutrients", "ಮಣ್ಣಿನ ಪೋಷಕಾಂಶ", "What fertilizer should I apply?", "ಯಾವ ಗೊಬ್ಬರ ಹಾಕಬೇಕು?"),
                ],
                deep_link_route="/app/advisory",
                deep_link_label_en="Open Plot & Advisory",
                deep_link_label_kn="ತಾಕು ಮತ್ತು ಸಲಹೆ ತೆರೆಯಿರಿ",
                next_slots={"taluk": detected_taluk},
            )

    elif topic == "soil_ph":
        ph_val = float(taluk_info.default_ph) if taluk_info else 7.6
        soil = taluk_info.dominant_soil if taluk_info else "Black Cotton Soil"
        if _contains_any(text_lower, ("water", "irrigate", "irrigation", "drip", "borewell", "rainfed", "ನೀರು", "ನೀರಾವರಿ", "ಹನಿ")):
            result = ChatTurnResult(
                reply_en=(
                    "Under rainfed soil, use dust mulch at 22–25 DAS; with borewell, give 1–2 light alternate-furrow waters at 35–40 and 55–60 DAS. "
                    "With drip, pulse 18–22 mm per week during flowering and pod fill — never flood or let water stand."
                ),
                reply_kn=(
                    "ಮಳೆಯಾಶ್ರಿತ ಬೆಳೆಗೆ 22–25 ದಿನಗಳಲ್ಲಿ ಧೂಳು ಮಲ್ಚ್ ಮಾಡಿ; ಬೋರ್‌ವೆಲ್ ಇದ್ದರೆ 35–40 ಮತ್ತು 55–60 ದಿನಗಳಲ್ಲಿ ಹಗುರ ನೀರು ಕೊಡಿ. "
                    "ಹನಿ ನೀರಾವರಿಯಲ್ಲಿ ವಾರಕ್ಕೆ 18–22 ಮಿ.ಮೀ ಸಾಕು; ಹೊಲದಲ್ಲಿ ನೀರು ನಿಲ್ಲಲು ಬಿಡಬೇಡಿ."
                ),
                topic="soil_ph",
                evidence_type="verified_guide",
                source_ref="KVK Hulkoti irrigation & moisture budget",
                deep_link_route="/app/advisory",
                deep_link_label_en="Plan Water Budget",
                deep_link_label_kn="ನೀರಾವರಿ ಯೋಜನೆ ನೋಡಿ",
                next_slots={"taluk": detected_taluk},
            )
        elif ph_val > 7.8:
            result = ChatTurnResult(
                reply_en=(
                    f"{taluk_en} baseline {soil} has pH {ph_val:.1f}, above the 7.8 alkaline alert level. "
                    "Use basal ZnSO4 (10 kg/acre) + gypsum (50 kg/acre), plus foliar 0.5% FeSO4 + 0.1% citric acid at 25–30 DAS."
                ),
                reply_kn=(
                    f"{taluk_kn} ತಾಲೂಕಿನ ಮಣ್ಣಿನ pH {ph_val:.1f} ಇದ್ದು, 7.8 ಕ್ಷಾರೀಯ ಎಚ್ಚರಿಕೆಗಿಂತ ಹೆಚ್ಚಿದೆ. "
                    "ಎಕರೆಗೆ 10 ಕೆಜಿ ZnSO4, 50 ಕೆಜಿ ಜಿಪ್ಸಮ್ ಮತ್ತು 25–30 ದಿನಗಳಲ್ಲಿ 0.5% FeSO4 + 0.1% ಸಿಟ್ರಿಕ್ ಆಮ್ಲ ಬಳಸಿ."
                ),
                topic="soil_ph",
                evidence_type="live_data",
                source_ref=f"{taluk_en} soil baseline · KVK Hulkoti",
                deep_link_route="/app/advisory",
                deep_link_label_en="Open Plot & Advisory",
                deep_link_label_kn="ತಾಕು ಮತ್ತು ಸಲಹೆ ತೆರೆಯಿರಿ",
                next_slots={"taluk": detected_taluk},
            )
        else:
            result = ChatTurnResult(
                reply_en=(
                    f"{taluk_en} baseline {soil} has pH {ph_val:.1f}, which is well suited for Bengal gram. "
                    "Conserve residual moisture with shallow hoeing and give only light protective water if the soil cracks dry."
                ),
                reply_kn=(
                    f"{taluk_kn} ತಾಲೂಕಿನ ಮಣ್ಣಿನ pH {ph_val:.1f} ಕಡಲೆ ಬೆಳೆಗೆ ಉತ್ತಮ ಮಟ್ಟದಲ್ಲಿದೆ. "
                    "ಹಗುರ ಎಡೆಕುಂಟೆ ಹೊಡೆದು ತೇವಾಂಶ ಉಳಿಸಿ ಮತ್ತು ಮಣ್ಣು ತುಂಬಾ ಒಣಗಿದರೆ ಮಾತ್ರ ರಕ್ಷಣಾ ನೀರು ಕೊಡಿ."
                ),
                topic="soil_ph",
                evidence_type="live_data",
                source_ref=f"{taluk_en} soil baseline",
                deep_link_route="/app/advisory",
                deep_link_label_en="Open Plot & Advisory",
                deep_link_label_kn="ತಾಕು ಮತ್ತು ಸಲಹೆ ತೆರೆಯಿರಿ",
                next_slots={"taluk": detected_taluk},
            )

    elif topic == "sowing_variety":
        chosen_variety = _detect_variety(text_lower)
        if chosen_variety and chosen_variety in _VARIETY_INFO:
            v_en, v_kn = _VARIETY_INFO[chosen_variety]
            result = ChatTurnResult(
                reply_en=f"{v_en} Coat seeds with Trichoderma (4 g/kg) plus Rhizobium and PSB (25 g/kg each) before sowing.",
                reply_kn=f"{v_kn} ಬಿತ್ತನೆಗೂ ಮುನ್ನ ಟ್ರೈಕೋಡರ್ಮಾ (4 ಗ್ರಾಂ/ಕೆಜಿ) ಮತ್ತು ರೈಜೋಬಿಯಂ/ಪಿಎಸ್‌ಬಿ (ತಲಾ 25 ಗ್ರಾಂ/ಕೆಜಿ) ಬೀಜೋಪಚಾರ ಮಾಡಿ.",
                topic="sowing_variety",
                evidence_type="verified_guide",
                source_ref=f"Gadag approved variety · {chosen_variety}",
                deep_link_route="/app/advisory",
                deep_link_label_en="Plan Plot & Advisory",
                deep_link_label_kn="ತಾಕು ಸಲಹೆ ಯೋಜಿಸಿ",
                next_slots={"taluk": detected_taluk, "variety": chosen_variety},
            )
        else:
            result = ChatTurnResult(
                reply_en=(
                    "Sow between mid-October and early November (~30 kg/acre, or 33 kg/acre of JG-14 if delayed past Nov 10). "
                    "JG-11, Super Annigeri-1, and JAKI-9218 are dependable wilt-tolerant picks for Gadag; Kabuli Kripa needs assured moisture."
                ),
                reply_kn=(
                    "ಅಕ್ಟೋಬರ್ ಮಧ್ಯದಿಂದ ನವೆಂಬರ್ ಮೊದಲ ವಾರದೊಳಗೆ ಬಿತ್ತನೆ ಮಾಡಿ (ಎಕರೆಗೆ ~30 ಕೆಜಿ; ತಡವಾದರೆ JG-14 33 ಕೆಜಿ). "
                    "ಗದಗ ಮಣ್ಣಿಗೆ JG-11, Super Annigeri-1, JAKI-9218 ಉತ್ತಮ; Kabuli Kripa ತಳಿಗೆ ಖಚಿತ ತೇವಾಂಶ ಬೇಕು."
                ),
                topic="sowing_variety",
                evidence_type="verified_guide",
                source_ref="UAS Dharwad / KVK Hulkoti sowing guide",
                quick_replies=[
                    _qr("seed", "Seed treatment", "ಬೀಜೋಪಚಾರ", "How do I treat Bengal gram seeds?", "ಕಡಲೆ ಬೀಜೋಪಚಾರ ಹೇಗೆ?"),
                    _qr("jg11", "About JG-11", "JG-11 ಬಗ್ಗೆ", "Tell me about JG-11 variety", "JG-11 ತಳಿ ಬಗ್ಗೆ ಹೇಳಿ"),
                    _qr("jaki", "About JAKI-9218", "JAKI-9218 ಬಗ್ಗೆ", "Tell me about JAKI-9218", "JAKI-9218 ತಳಿ ಬಗ್ಗೆ ಹೇಳಿ"),
                ],
                deep_link_route="/app/advisory",
                deep_link_label_en="Open Plot & Advisory",
                deep_link_label_kn="ತಾಕು ಮತ್ತು ಸಲಹೆ ತೆರೆಯಿರಿ",
                next_slots={"taluk": detected_taluk},
            )

    else:
        # Open-ended grounded Gemini Q&A when GEMINI_API_KEY works and not in low_bandwidth mode
        price_summary = ""
        try:
            pr = fetch_latest_apmc_price(db, apmc_name, "JG-11")
            if pr:
                price_summary = f"Latest {apmc_name} APMC modal rate: ₹{int(round(float(pr.get('modal_price_qtl') or 0)))}/qtl."
        except Exception:
            price_summary = ""
        weather_summary = ""
        if taluk_info is not None and not low_bandwidth and cfg.has_gemini_key:
            try:
                wx = get_taluk_weather(taluk_info, settings=cfg)
                if wx.live and wx.temp_c is not None:
                    rh_txt = f"{int(wx.humidity_pct)}%" if wx.humidity_pct is not None else "N/A"
                    wind_txt = f"{float(wx.wind_kmh):.1f} km/h" if wx.wind_kmh is not None else "N/A"
                    rain_txt = (
                        f"{float(wx.rain_next_5d_mm):.1f} mm"
                        if wx.rain_next_5d_mm is not None
                        else "0.0 mm"
                    )
                    weather_summary = (
                        f"Live weather in {taluk_info.name_en}: {wx.condition}, "
                        f"temperature {float(wx.temp_c):.1f}°C, humidity {rh_txt}, "
                        f"wind {wind_txt}, 5-day rain forecast {rain_txt}."
                    )
            except Exception:
                weather_summary = ""
        fact_pack = _build_fact_pack(taluk_info, price_summary, weather_summary)

        gemini_answer = (
            _try_gemini_grounded_reply(
                lang=lang,
                farmer_message=clean_msg,
                fact_pack=fact_pack,
                draft_reply=None,
                source_ref="KadaleKendra verified fact pack",
                settings=cfg,
            )
            if not low_bandwidth and cfg.has_gemini_key
            else None
        )

        if gemini_answer:
            result = ChatTurnResult(
                reply_en=gemini_answer if lang == "en" else gemini_answer,
                reply_kn=gemini_answer if lang == "kn" else gemini_answer,
                topic="open_qa",
                evidence_type="general_tip",
                source_ref="KadaleKendra Bengal gram guide",
                quick_replies=starter_quick_replies()[:3],
                next_slots={"taluk": detected_taluk},
                next_unclear_count=0,
                provider_mode="gemini_grounded",
            )
        else:
            next_unclear = unclear_count + 1
            if next_unclear >= 2:
                result = ChatTurnResult(
                    reply_en=(
                        "I want to be honest — I am not fully sure about that specific question, so I will not guess. "
                        "Tap any topic below (or ask about sowing, pests, storage, or website steps) or request KVK Hulkoti officer help."
                    ),
                    reply_kn=(
                        "ಪ್ರಾಮಾಣಿಕವಾಗಿ ಹೇಳುತ್ತೇನೆ — ಈ ಪ್ರಶ್ನೆಗೆ ನಿಖರ ಉತ್ತರ ಖಚಿತವಾಗಿಲ್ಲ, ಆದ್ದರಿಂದ ಊಹಿಸಿ ಹೇಳುವುದಿಲ್ಲ. "
                        "ಬಿತ್ತನೆ, ಕೀಟ, ಶೇಖರಣೆ, ವೆಬ್‌ಸೈಟ್ ಬಳಕೆ ಬಗ್ಗೆ ಕೇಳಿ ಅಥವಾ ಕೆವಿಕೆ ಹುಲಕೋಟಿ ಅಧಿಕಾರಿ ಸಹಾಯ ಪಡೆಯಿರಿ."
                    ),
                    topic="unknown",
                    evidence_type="expert_help",
                    source_ref="Unclear question · Safe escalation",
                    quick_replies=[
                        _qr("sow", "Sowing & seeds", "ಬಿತ್ತನೆ ಮತ್ತು ಬೀಜ", "How should I sow Bengal gram?", "ಕಡಲೆ ಬಿತ್ತನೆ ಮತ್ತು ಬೀಜೋಪಚಾರ ಹೇಗೆ?"),
                        _qr("pest", "Pests & diseases", "ಕೀಟ ಮತ್ತು ರೋಗ", "How do I control pod borer worms?", "ಕಾಯಿ ಕೊರೆಯುವ ಹುಳು ನಿಯಂತ್ರಣ ಹೇಗೆ?"),
                        _qr("site", "Website guide", "ವೆಬ್‌ಸೈಟ್ ಬಳಕೆ", "How do I use KadaleKendra?", "ಕಡಲೆ ಕೇಂದ್ರ ವೆಬ್‌ಸೈಟ್ ಹೇಗೆ ಬಳಸುವುದು?"),
                    ],
                    escalation_recommended=True,
                    next_slots={"taluk": detected_taluk},
                    next_unclear_count=next_unclear,
                )
            else:
                result = ChatTurnResult(
                    reply_en=(
                        "You can ask me about Bengal gram sowing, varieties, soil pH, fertilizers, watering, weeds, diseases, pod borer, harvest, storage, weather, mandi prices, or any page on KadaleKendra. "
                        "Try rephrasing in a few simple words or tap a topic below."
                    ),
                    reply_kn=(
                        "ಕಡಲೆ ಬಿತ್ತನೆ, ತಳಿಗಳು, ಮಣ್ಣಿನ pH, ಗೊಬ್ಬರ, ನೀರಾವರಿ, ಕಳೆ, ರೋಗ, ಹುಳು, ಕಟಾವು, ಶೇಖರಣೆ, ಹವಾಮಾನ, ಮಂಡಿ ದರ ಅಥವಾ ವೆಬ್‌ಸೈಟ್ ಬಳಕೆ ಬಗ್ಗೆ ಕೇಳಿ. "
                        "ಸರಳವಾಗಿ ಮತ್ತೊಮ್ಮೆ ಕೇಳಿ ಅಥವಾ ಕೆಳಗಿನ ಬಟನ್ ಒತ್ತಿರಿ."
                    ),
                    topic="unknown",
                    evidence_type="general_tip",
                    source_ref="Topic suggestions",
                    quick_replies=starter_quick_replies()[:3],
                    next_slots={"taluk": detected_taluk},
                    next_unclear_count=next_unclear,
                )

    # Grounded Gemini reasoning so Kadale Sathi genuinely answers the farmer's exact question
    # instead of echoing a rigid template (skipped in low_bandwidth mode or without API key).
    if (
        not low_bandwidth
        and cfg.has_gemini_key
        and result.provider_mode != "gemini_grounded"
        and result.topic not in ("unknown", "out_of_scope", "greeting", "open_qa", "human_escalation")
    ):
        draft = result.reply_kn if lang == "kn" else result.reply_en
        wx_context = ""
        if taluk_info is not None:
            try:
                wx = get_taluk_weather(taluk_info, settings=cfg)
                if wx.live and wx.temp_c is not None:
                    rh_txt = f"{int(wx.humidity_pct)}%" if wx.humidity_pct is not None else "N/A"
                    rain_txt = (
                        f"{float(wx.rain_next_5d_mm):.1f} mm"
                        if wx.rain_next_5d_mm is not None
                        else "0.0 mm"
                    )
                    wx_context = (
                        f"Live weather in {taluk_info.name_en}: {wx.condition}, "
                        f"{float(wx.temp_c):.1f}°C, humidity {rh_txt}, "
                        f"5-day rain {rain_txt}."
                    )
            except Exception:
                wx_context = ""
        combined_facts = f"{_build_fact_pack(taluk_info, '', wx_context)} Relevant KadaleKendra note: {draft}"
        answered = _try_gemini_grounded_reply(
            lang=lang,
            farmer_message=clean_msg,
            fact_pack=combined_facts,
            draft_reply=None,
            source_ref=result.source_ref,
            settings=cfg,
        )
        if answered:
            if lang == "kn":
                result.reply_kn = answered
            else:
                result.reply_en = answered
            result.provider_mode = "gemini_grounded"

    result.reply_en = _sanitize_reply(result.reply_en)
    result.reply_kn = _sanitize_reply(result.reply_kn)
    return result


def build_chat_tts(
    reply_text: str,
    lang: SupportedLang,
    *,
    low_bandwidth: bool = False,
    settings: Optional[Settings] = None,
) -> dict[str, Any]:
    """Always use zero-data on-device TTS when low_bandwidth is enabled."""
    cfg = settings or get_settings()
    if low_bandwidth:
        local_cfg = cfg.model_copy(update={"voice_provider": "browser_only"})
        return synthesize_speech(reply_text, lang=lang, slow=False, settings=local_cfg)
    return synthesize_speech(reply_text, lang=lang, slow=False, settings=cfg)
