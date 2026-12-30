"""Bilingual Kannada & English Speech Service (Gadag-Dharwad dialect + Bhashini/Browser TTS)."""

from __future__ import annotations

import base64
import logging
import re
from typing import Any, Callable, Optional
from urllib.parse import quote_plus

import httpx

from app.config import Settings, get_settings
from app.schemas.common import TALUK_TO_APMC_DISTANCE_KM, TalukId, normalize_taluk_id

logger = logging.getLogger("rfin.voice")

_HTTP_CLIENT_FACTORY: Callable[[float], httpx.Client] = lambda timeout: httpx.Client(
    timeout=timeout
)

_BHASHINI_ASR_URL = "https://dhruva-api.bhashini.gov.in/services/inference/pipeline"

# ---------------------------------------------------------------------------
# Indian Number-to-Words Converters (English & Kannada)
# ---------------------------------------------------------------------------

_EN_ONES = (
    "zero",
    "one",
    "two",
    "three",
    "four",
    "five",
    "six",
    "seven",
    "eight",
    "nine",
    "ten",
    "eleven",
    "twelve",
    "thirteen",
    "fourteen",
    "fifteen",
    "sixteen",
    "seventeen",
    "eighteen",
    "nineteen",
)
_EN_TENS = (
    "",
    "",
    "twenty",
    "thirty",
    "forty",
    "fifty",
    "sixty",
    "seventy",
    "eighty",
    "ninety",
)

_KN_DIGITS = (
    "ಸೊನ್ನೆ",
    "ಒಂದು",
    "ಎರಡು",
    "ಮೂರು",
    "ನಾಲ್ಕು",
    "ಐದು",
    "ಆರು",
    "ಏಳು",
    "ಎಂಟು",
    "ಒಂಬತ್ತು",
)
_KN_TEENS = (
    "ಹತ್ತು",
    "ಹನ್ನೊಂದು",
    "ಹನ್ನೆರಡು",
    "ಹದಿಮೂರು",
    "ಹದಿನಾಲ್ಕು",
    "ಹದಿನೈದು",
    "ಹದಿನಾರು",
    "ಹದಿನೇಳು",
    "ಹದಿನೆಂಟು",
    "ಹತ್ತೊಂಬತ್ತು",
)
_KN_TENS_EXACT = {
    2: "ಇಪ್ಪತ್ತು",
    3: "ಮೂವತ್ತು",
    4: "ನಲವತ್ತು",
    5: "ಐವತ್ತು",
    6: "ಅರವತ್ತು",
    7: "ಎಪ್ಪತ್ತು",
    8: "ಎಂಬತ್ತು",
    9: "ತೊಂಬತ್ತು",
}
_KN_TENS_PREFIX = {
    2: "ಇಪ್ಪತ್ತ",
    3: "ಮೂವತ್ತ",
    4: "ನಲವತ್ತ",
    5: "ಐವತ್ತ",
    6: "ಅರವತ್ತ",
    7: "ಎಪ್ಪತ್ತ",
    8: "ಎಂಬತ್ತ",
    9: "ತೊಂಬತ್ತ",
}
_KN_HUNDRED_PREFIX = (
    "",
    "ನೂರ",
    "ಇನ್ನೂರ",
    "ಮುನ್ನೂರ",
    "ನಾನೂರ",
    "ಐನೂರ",
    "ಆರನೂರ",
    "ಏಳನೂರ",
    "ಎಂಟನೂರ",
    "ಒಂಬೈನೂರ",
)
_KN_HUNDRED_EXACT = (
    "",
    "ನೂರು",
    "ಇನ್ನೂರು",
    "ಮುನ್ನೂರು",
    "ನಾನೂರು",
    "ಐನೂರು",
    "ಆರನೂರು",
    "ಏಳನೂರು",
    "ಎಂಟನೂರು",
    "ಒಂಬೈನೂರು",
)


def _int_to_words_en(n: int) -> str:
    if n < 0:
        return f"minus {_int_to_words_en(-n)}"
    if n < 20:
        return _EN_ONES[n]
    if n < 100:
        t, r = divmod(n, 10)
        return _EN_TENS[t] if r == 0 else f"{_EN_TENS[t]} {_EN_ONES[r]}"
    if n < 1000:
        h, r = divmod(n, 100)
        return f"{_EN_ONES[h]} hundred" if r == 0 else f"{_EN_ONES[h]} hundred {_int_to_words_en(r)}"
    if n < 100_000:
        th, r = divmod(n, 1000)
        base = f"{_int_to_words_en(th)} thousand"
        return base if r == 0 else f"{base} {_int_to_words_en(r)}"
    if n < 10_000_000:
        lk, r = divmod(n, 100_000)
        base = f"{_int_to_words_en(lk)} lakh"
        return base if r == 0 else f"{base} {_int_to_words_en(r)}"
    cr, r = divmod(n, 10_000_000)
    base = f"{_int_to_words_en(cr)} crore"
    return base if r == 0 else f"{base} {_int_to_words_en(r)}"


def _int_to_words_kn(n: int) -> str:
    if n < 0:
        return f"ಮೈನಸ್ {_int_to_words_kn(-n)}"
    if n < 10:
        return _KN_DIGITS[n]
    if n < 20:
        return _KN_TEENS[n - 10]
    if n < 100:
        t, r = divmod(n, 10)
        return _KN_TENS_EXACT[t] if r == 0 else f"{_KN_TENS_PREFIX[t]}{_KN_DIGITS[r]}"
    if n < 1000:
        h, r = divmod(n, 100)
        return _KN_HUNDRED_EXACT[h] if r == 0 else f"{_KN_HUNDRED_PREFIX[h]} {_int_to_words_kn(r)}"
    if n < 100_000:
        th, r = divmod(n, 1000)
        lead = "ಒಂದು" if th == 1 else _int_to_words_kn(th)
        return f"{lead} ಸಾವಿರ" if r == 0 else f"{lead} ಸಾವಿರದ {_int_to_words_kn(r)}"
    if n < 10_000_000:
        lk, r = divmod(n, 100_000)
        lead = "ಒಂದು" if lk == 1 else _int_to_words_kn(lk)
        return f"{lead} ಲಕ್ಷ" if r == 0 else f"{lead} ಲಕ್ಷದ {_int_to_words_kn(r)}"
    cr, r = divmod(n, 10_000_000)
    lead = "ಒಂದು" if cr == 1 else _int_to_words_kn(cr)
    return f"{lead} ಕೋಟಿ" if r == 0 else f"{lead} ಕೋಟಿಯ {_int_to_words_kn(r)}"


def _number_token_to_words(raw_num: str, lang: str) -> str:
    clean = raw_num.replace(",", "").strip()
    if "." in clean:
        whole_str, frac_str = clean.split(".", 1)
        whole = int(whole_str) if whole_str.isdigit() else 0
        if lang == "kn":
            frac_words = " ".join(_KN_DIGITS[int(ch)] for ch in frac_str if ch.isdigit())
            return f"{_int_to_words_kn(whole)} ದಶಾಂಶ {frac_words}".strip()
        frac_words = " ".join(_EN_ONES[int(ch)] for ch in frac_str if ch.isdigit())
        return f"{_int_to_words_en(whole)} point {frac_words}".strip()
    val = int(clean) if clean.isdigit() else 0
    return _int_to_words_kn(val) if lang == "kn" else _int_to_words_en(val)


def format_for_speech(text: str, lang: str = "kn") -> str:
    """Strip formatting symbols and expand farm units/currencies into natural speech."""
    if not text:
        return ""

    out = str(text)
    out = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", out)
    out = re.sub(r"[*_`#•]+", " ", out)
    out = re.sub(r"(?m)^\s*[-–—]+\s+", "", out)
    out = out.replace("—", ", ").replace("–", " to ")
    out = out.replace("·", ", ")

    is_kn = str(lang).lower().startswith("kn")

    # 1. Currency + unit patterns: ₹6,140/qtl or Rs. 5958/qtl
    def _replace_currency_per_unit(match: re.Match[str]) -> str:
        num_words = _number_token_to_words(match.group(1), "kn" if is_kn else "en")
        unit = match.group(2).lower()
        if is_kn:
            unit_label = "ಪ್ರತಿ ಕ್ವಿಂಟಲ್‌ಗೆ" if "qtl" in unit or "quintal" in unit else "ಪ್ರತಿ ಎಕರೆಗೆ"
            return f"{unit_label} {num_words} ರೂಪಾಯಿ"
        unit_label = "rupees per quintal" if "qtl" in unit or "quintal" in unit else "rupees per acre"
        return f"{num_words} {unit_label}"

    out = re.sub(
        r"(?:₹|rs\.?)\s*([0-9][0-9,]*(?:\.[0-9]+)?)\s*/\s*(qtl|quintal|acre)",
        _replace_currency_per_unit,
        out,
        flags=re.IGNORECASE,
    )

    # 2. Standalone currency amounts: ₹5,958 or ₹1,200
    def _replace_currency(match: re.Match[str]) -> str:
        num_words = _number_token_to_words(match.group(1), "kn" if is_kn else "en")
        return f"{num_words} ರೂಪಾಯಿ" if is_kn else f"{num_words} rupees"

    out = re.sub(
        r"(?:₹|rs\.?)\s*([0-9][0-9,]*(?:\.[0-9]+)?)",
        _replace_currency,
        out,
        flags=re.IGNORECASE,
    )

    # 3. Dosage & yield expressions (5 g/L, 10 g/kg, 3 ml/L, 100 kg/acre, 6 qtl/acre)
    def _replace_dosage(match: re.Match[str]) -> str:
        num_words = _number_token_to_words(match.group(1), "kn" if is_kn else "en")
        num_unit = match.group(2).lower()
        den_unit = match.group(3).lower()
        if is_kn:
            kn_num_map = {
                "g": "ಗ್ರಾಂ",
                "gm": "ಗ್ರಾಂ",
                "kg": "ಕಿಲೋಗ್ರಾಂ",
                "ml": "ಮಿಲಿಲೀಟರ್",
                "qtl": "ಕ್ವಿಂಟಲ್",
            }
            kn_den_map = {
                "l": "ಪ್ರತಿ ಲೀಟರ್‌ಗೆ",
                "litre": "ಪ್ರತಿ ಲೀಟರ್‌ಗೆ",
                "kg": "ಪ್ರತಿ ಕೆಜಿಗೆ",
                "acre": "ಪ್ರತಿ ಎಕರೆಗೆ",
            }
            return f"{kn_den_map.get(den_unit, '')} {num_words} {kn_num_map.get(num_unit, num_unit)}".strip()
        en_num_map = {
            "g": "grams",
            "gm": "grams",
            "kg": "kilograms",
            "ml": "millilitres",
            "qtl": "quintals",
        }
        en_den_map = {
            "l": "per litre",
            "litre": "per litre",
            "kg": "per kilogram",
            "acre": "per acre",
        }
        return f"{num_words} {en_num_map.get(num_unit, num_unit)} {en_den_map.get(den_unit, den_unit)}".strip()

    out = re.sub(
        r"\b([0-9]+(?:\.[0-9]+)?)\s*(g|gm|kg|ml|qtl)\s*/\s*(l|litre|kg|acre)\b",
        _replace_dosage,
        out,
        flags=re.IGNORECASE,
    )

    # Expand unit shortcuts & domain abbreviations cleanly
    if is_kn:
        out = re.sub(r"\bqtl/acre\b", "ಪ್ರತಿ ಎಕರೆಗೆ ಕ್ವಿಂಟಲ್", out, flags=re.IGNORECASE)
        out = re.sub(r"\bkg/acre\b", "ಪ್ರತಿ ಎಕರೆಗೆ ಕೆಜಿ", out, flags=re.IGNORECASE)
        out = re.sub(r"/qtl\b", " ಪ್ರತಿ ಕ್ವಿಂಟಲ್‌ಗೆ", out, flags=re.IGNORECASE)
        out = re.sub(r"/acre\b", " ಪ್ರತಿ ಎಕರೆಗೆ", out, flags=re.IGNORECASE)
        out = re.sub(r"\bqtl\b", "ಕ್ವಿಂಟಲ್", out, flags=re.IGNORECASE)
        out = re.sub(r"\bAPMC\b", "ಎಪಿಎಂಸಿ", out, flags=re.IGNORECASE)
        out = re.sub(r"\bMSP\b", "ಎಂಎಸ್‌ಪಿ", out, flags=re.IGNORECASE)
        out = re.sub(r"\bKVK\b", "ಕೆವಿಕೆ", out, flags=re.IGNORECASE)
        out = re.sub(r"\bDAS\b", "ಬಿತ್ತನೆ ದಿನಗಳು", out, flags=re.IGNORECASE)
        out = re.sub(r"\bpH\b", "ಪಿಹೆಚ್", out, flags=re.IGNORECASE)
    else:
        out = re.sub(r"\bqtl/acre\b", "quintals per acre", out, flags=re.IGNORECASE)
        out = re.sub(r"\bkg/acre\b", "kilograms per acre", out, flags=re.IGNORECASE)
        out = re.sub(r"/qtl\b", " per quintal", out, flags=re.IGNORECASE)
        out = re.sub(r"/acre\b", " per acre", out, flags=re.IGNORECASE)
        out = re.sub(r"\bqtl\b", "quintals", out, flags=re.IGNORECASE)
        out = re.sub(r"\bDAS\b", "days after sowing", out)
        out = re.sub(r"\bRMS\b", "Rabi marketing season", out)

    out = re.sub(r"([0-9]+(?:\.[0-9]+)?)\s*%", lambda m: f"{m.group(1)} percent", out)
    out = out.replace("₹", " rupees " if not is_kn else " ರೂಪಾಯಿ ")
    out = out.replace("/", ", ")
    out = re.sub(r"\s+", " ", out).strip()
    return out


# ---------------------------------------------------------------------------
# Gadag-Dharwad Spoken Intent & Entity Parser (Kannada, Kanglish & English)
# ---------------------------------------------------------------------------

_TALUK_PATTERNS: list[tuple[TalukId, tuple[str, ...]]] = [
    ("rona", ("rona", "ron ", "ರೋಣ", "ರೋಣಾ", "ronadalli", "ronada")),
    ("nargund", ("nargund", "naragund", "ನರಗುಂದ")),
    ("lakshmeshwar", ("lakshmeshwar", "laxmeshwar", "ಲಕ್ಷ್ಮೇಶ್ವರ")),
    ("mundaragi", ("mundaragi", "mundargi", "ಮುಂಡರಗಿ")),
    ("shirahatti", ("shirahatti", "ಶಿರಹಟ್ಟಿ")),
    ("gajendragad", ("gajendragad", "ಗಜೇಂದ್ರಗಡ")),
    ("gadag", ("gadag", "ಗದಗ", "gadaga")),
]

_LOG_KEYWORDS = (
    "ಬರೆದುಕೊಳ್ಳಿ",
    "ಬರೆದು",
    "ದಾಖಲಿಸಿ",
    "ದಾಖಲೆ",
    "ನೋಂದಣಿ",
    "ಇಳುವರಿ ಬಂದಿದೆ",
    "ಬಂದಿದೆ",
    "log field",
    "log note",
    "field note",
    "record outcome",
    "dictate",
    "save note",
    "baredukolli",
    "baredu",
    "dakhalisi",
)

_CAMERA_KEYWORDS = (
    "ಕ್ಯಾಮೆರಾ",
    "ಫೋಟೋ",
    "ಚಿತ್ರ ತೆಗೆ",
    "ಎಲೆ ತಪಾಸಣೆ",
    "ರೋಗ ಪರೀಕ್ಷೆ",
    "ರೋಗ ನೋಡಿ",
    "ಕಡಲೆ ರೋಗ",
    "ಬಾಡು",
    "ಹಳದಿ",
    "ಚುಕ್ಕೆ",
    "camera",
    "open leaf",
    "scan leaf",
    "disease",
    "wilt",
    "blight",
    "rust",
    "pod borer",
    "chlorosis",
    "screen leaf",
    "roga",
    "photo",
)

_ORGANIC_KEYWORDS = (
    "ಸಾವಯವ",
    "ಔಷಧಿ",
    "ಪರಿಹಾರ",
    "ಚಿಕಿತ್ಸೆ",
    "ಟ್ರೈಕೋಡರ್ಮಾ",
    "ಬೇವಿನ",
    "savayava",
    "organic",
    "remedy",
    "remedies",
    "treatment",
    "trichoderma",
    "pseudomonas",
    "neem",
)

_APMC_KEYWORDS = (
    "ಬೆಲೆ",
    "ದರ",
    "ಎಪಿಎಂಸಿ",
    "ಮಂಡಿ",
    "ಮಂಡಿಯಲ್ಲಿ",
    "ಮಾರುಕಟ್ಟೆ",
    "ಎಂಎಸ್‌ಪಿ",
    "bele",
    "mandiyalli",
    "mandi",
    "apmc",
    "price",
    "rate",
    "msp",
    "market",
)

_ADVISORY_KEYWORDS = (
    "ಸಲಹೆ",
    "ಮಣ್ಣು",
    "ನೀರು",
    "ತೇವಾಂಶ",
    "ಬಿತ್ತನೆ",
    "ಜೋಳ",
    "ಜಿಪ್ಸಮ್",
    "ಗೊಬ್ಬರ",
    "salaha",
    "salahe",
    "advisory",
    "advice",
    "soil",
    "ph",
    "calcareous",
    "alkaline",
    "moisture",
    "irrigation",
    "sowing",
    "gypsum",
    "zinc",
    "fertilizer",
    "variety",
    "cultivar",
    "crop plan",
)

_WEATHER_KEYWORDS = (
    "ಹವಾಮಾನ",
    "ಮಳೆ",
    "ಬಿಸಿಲು",
    "ತಾಪಮಾನ",
    "ಗಾಳಿ",
    "ತೇವ",
    "havamaana",
    "male",
    "weather",
    "rain",
    "rainfall",
    "temperature",
    "temp",
    "forecast",
    "climate",
    "humidity",
    "wind",
    "heat",
    "monsoon",
)

_OVERVIEW_KEYWORDS = (
    "ಮುಖಪುಟ",
    "ಜಿಲ್ಲೆ",
    "ತಾಲೂಕು",
    "ಅವಲೋಕನ",
    "overview",
    "dashboard",
    "home",
    "summary",
    "district",
    "switch to",
    "open gadag",
    "taluk",
)

_LOGS_VIEW_KEYWORDS = (
    "field log",
    "field logs",
    "my logs",
    "open logs",
    "view logs",
    "history",
    "feedback log",
    "ದಾಖಲೆಗಳು",
    "ಹಿಂದಿನ ದಾಖಲೆ",
)

_ASSISTANT_KEYWORDS = (
    "ಸಹಾಯ",
    "ಸಂದೇಹ",
    "ಕೇಳು",
    "ಚಾಟ್",
    "assistant",
    "chatbot",
    "chat",
    "doubt",
    "question",
    "ask",
    "help",
    "explain",
    "why",
    "how",
    "what",
)


def _detect_taluk(text_lower: str, default_taluk: str) -> TalukId:
    for tid, tokens in _TALUK_PATTERNS:
        if any(tok in text_lower for tok in tokens):
            return tid
    try:
        return normalize_taluk_id(default_taluk)  # type: ignore[return-value]
    except Exception:
        return "gadag"


def _detect_variety(text_lower: str) -> Optional[str]:
    if "jg-11" in text_lower or "jg 11" in text_lower or "ಜೆಜಿ 11" in text_lower:
        return "JG-11"
    if "annigeri" in text_lower or "ಅಣ್ಣಿಗೇರಿ" in text_lower:
        return "Super Annigeri-1"
    if "jaki" in text_lower or "9218" in text_lower or "ಜಾಕಿ" in text_lower:
        return "JAKI-9218"
    if "jg-14" in text_lower or "jg 14" in text_lower or "ಜೆಜಿ 14" in text_lower:
        return "JG-14"
    if "kabuli" in text_lower or "ಕಾಬೂಲಿ" in text_lower:
        return "Kabuli Kripa"
    return None


def parse_farmer_intent(
    transcript: str,
    lang: str = "kn",
    active_taluk: str = "gadag",
) -> dict[str, Any]:
    """Classify Gadag Kannada/Kanglish/English farmer voice commands deterministically."""
    raw = (transcript or "").strip()
    norm = re.sub(r"\s+", " ", raw.lower())

    taluk = _detect_taluk(norm, active_taluk)
    apmc_name = min(
        TALUK_TO_APMC_DISTANCE_KM[taluk].items(), key=lambda item: item[1]
    )[0]
    variety = _detect_variety(norm)

    if not raw or len(raw) < 2:
        return {
            "intent": "unknown",
            "confidence": 0.25,
            "entities": {
                "taluk": taluk,
                "apmc_name": apmc_name,
                "field_note": None,
                "variety": variety,
                "target_route": None,
            },
            "needs_confirmation": True,
            "target_route": None,
            "open_camera": False,
            "spoken_reply_kn": "ಕ್ಷಮಿಸಿ, ಧ್ವನಿ ಸ್ಪಷ್ಟವಾಗಿ ಕೇಳಿಸಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಗದಗ ಬೆಲೆ, ಸಲಹೆ ಅಥವಾ ಎಲೆ ಕ್ಯಾಮೆರಾ ಎಂದು ಮತ್ತೆ ಹೇಳಿ.",
            "spoken_reply_en": "Sorry, I could not hear clearly. Please say check Gadag rate, read advisory, or open leaf camera.",
        }

    # Priority ordering handles realistic combined phrases cleanly
    if any(kw in norm for kw in _LOG_KEYWORDS):
        cleaned_note = raw
        for prefix_kw in ("log field note:", "log note:", "ಬರೆದುಕೊಳ್ಳಿ:", "ದಾಖಲಿಸಿ:"):
            if cleaned_note.lower().startswith(prefix_kw):
                cleaned_note = cleaned_note[len(prefix_kw) :].strip()
        return {
            "intent": "log_field_note",
            "confidence": 0.90,
            "entities": {
                "taluk": taluk,
                "apmc_name": apmc_name,
                "field_note": cleaned_note or raw,
                "variety": variety or "JG-11",
                "target_route": "/app/logs",
            },
            "needs_confirmation": True,
            "target_route": "/app/logs",
            "open_camera": False,
            "spoken_reply_kn": f"ಕ್ಷೇತ್ರ ದಾಖಲೆ ಸಿದ್ಧವಾಗಿದೆ: {cleaned_note or raw}. ಇದನ್ನು ಉಳಿಸಬೇಕೆ? ಹೌದು ಅಥವಾ ಮತ್ತೆ ಹೇಳಿ ಒತ್ತಿರಿ.",
            "spoken_reply_en": f"Field note ready: {cleaned_note or raw}. Should I save this log? Tap Yes or Retry.",
        }

    if any(kw in norm for kw in _ORGANIC_KEYWORDS):
        return {
            "intent": "read_organic_remedy",
            "confidence": 0.91,
            "entities": {
                "taluk": taluk,
                "apmc_name": apmc_name,
                "field_note": None,
                "variety": variety,
                "target_route": "/app/disease",
            },
            "needs_confirmation": False,
            "target_route": "/app/disease",
            "open_camera": False,
            "spoken_reply_kn": "ಕೆವಿಕೆ ಹುಲಕೋಟಿ 100 ಶೇಕಡಾ ಸಾವಯವ ಚಿಕಿತ್ಸೆ: ಬಾಡು ಅಥವಾ ಬೇರು ಕೊಳೆಗೆ ಪ್ರತಿ ಲೀಟರ್ ನೀರಿಗೆ 5 ಗ್ರಾಂ ಟ್ರೈಕೋಡರ್ಮಾ ವಿರಿಡೆ ಮತ್ತು 5 ಗ್ರಾಂ ಸ್ಯೂಡೋಮೊನಾಸ್ ಬೇರಿಗೆ ಸಿಂಪಡಿಸಿ.",
            "spoken_reply_en": "KVK Hulkoti organic remedy: drench healthy neighboring root zones with 5 g/L Trichoderma viride and 5 g/L Pseudomonas fluorescens along moist rows.",
        }

    if any(kw in norm for kw in _CAMERA_KEYWORDS):
        return {
            "intent": "open_disease_camera",
            "confidence": 0.93,
            "entities": {
                "taluk": taluk,
                "apmc_name": apmc_name,
                "field_note": None,
                "variety": variety,
                "target_route": "/app/disease",
            },
            "needs_confirmation": False,
            "target_route": "/app/disease",
            "open_camera": True,
            "spoken_reply_kn": "ಕಡಲೆ ಎಲೆ ರೋಗ ತಪಾಸಣೆ ಪುಟ ಮತ್ತು ಕ್ಯಾಮೆರಾ ತೆರೆಯಲು ಸಿದ್ಧವಾಗಿದೆ. ಮುಂದುವರಿಯಲು ಹೌದು ಒತ್ತಿರಿ.",
            "spoken_reply_en": "Ready to open Bengal gram leaf disease screening and field camera. Tap Yes to proceed.",
        }

    if any(kw in norm for kw in _APMC_KEYWORDS) or "eshtu" in norm or "ಎಷ್ಟು" in norm:
        return {
            "intent": "check_apmc",
            "confidence": 0.92,
            "entities": {
                "taluk": taluk,
                "apmc_name": apmc_name,
                "field_note": None,
                "variety": variety,
                "target_route": "/app/market",
            },
            "needs_confirmation": False,
            "target_route": "/app/market",
            "open_camera": False,
            "spoken_reply_kn": f"{apmc_name} ಎಪಿಎಂಸಿ ಕಡಲೆ ಬೆಲೆ ಮತ್ತು ಎಂಎಸ್‌ಪಿ ಮಾಹಿತಿ ಸಿದ್ಧವಾಗಿದೆ.",
            "spoken_reply_en": f"{apmc_name} APMC Bengal gram price and MSP comparison is ready.",
        }

    if any(kw in norm for kw in _WEATHER_KEYWORDS):
        return {
            "intent": "check_weather",
            "confidence": 0.91,
            "entities": {
                "taluk": taluk,
                "apmc_name": apmc_name,
                "field_note": None,
                "variety": variety,
                "target_route": "/app/overview",
            },
            "needs_confirmation": False,
            "target_route": "/app/overview",
            "open_camera": False,
            "spoken_reply_kn": f"{taluk} ತಾಲೂಕಿನ ಹವಾಮಾನ ಮತ್ತು ತೇವಾಂಶ ಅವಲೋಕನ ಪುಟ ಸಿದ್ಧವಾಗಿದೆ.",
            "spoken_reply_en": f"Live weather and moisture overview for {taluk.title()} taluk is ready.",
        }

    if any(kw in norm for kw in _LOGS_VIEW_KEYWORDS):
        return {
            "intent": "log_field_note",
            "confidence": 0.87,
            "entities": {
                "taluk": taluk,
                "apmc_name": apmc_name,
                "field_note": None,
                "variety": variety or "JG-11",
                "target_route": "/app/logs",
            },
            "needs_confirmation": False,
            "target_route": "/app/logs",
            "open_camera": False,
            "spoken_reply_kn": f"{taluk} ತಾಲೂಕಿನ ಕ್ಷೇತ್ರ ದಾಖಲೆಗಳ ಪುಟ ತೆರೆಯಲು ಸಿದ್ಧವಾಗಿದೆ.",
            "spoken_reply_en": f"Ready to open Field Feedback Logs for {taluk.title()} taluk.",
        }

    if any(kw in norm for kw in _ADVISORY_KEYWORDS) or variety is not None:
        return {
            "intent": "read_advisory",
            "confidence": 0.88,
            "entities": {
                "taluk": taluk,
                "apmc_name": apmc_name,
                "field_note": None,
                "variety": variety,
                "target_route": "/app/advisory",
            },
            "needs_confirmation": False,
            "target_route": "/app/advisory",
            "open_camera": False,
            "spoken_reply_kn": f"{taluk} ತಾಲೂಕಿನ ಕಡಲೆ ಮಣ್ಣು ಮತ್ತು ರಬಿ ಬೆಳೆ ಸಲಹೆ ಪುಟಕ್ಕೆ ಹೋಗಲು ಸಿದ್ಧವಾಗಿದೆ.",
            "spoken_reply_en": f"Plot soil advisory for {taluk.title()} taluk is ready to inspect.",
        }

    if any(kw in norm for kw in _OVERVIEW_KEYWORDS) or any(
        tok in norm for _, tokens in _TALUK_PATTERNS for tok in tokens
    ):
        return {
            "intent": "open_overview",
            "confidence": 0.88,
            "entities": {
                "taluk": taluk,
                "apmc_name": apmc_name,
                "field_note": None,
                "variety": variety,
                "target_route": "/app/overview",
            },
            "needs_confirmation": False,
            "target_route": "/app/overview",
            "open_camera": False,
            "spoken_reply_kn": f"{taluk} ತಾಲೂಕಿನ ಜಿಲ್ಲಾ ಅವಲೋಕನ ಪುಟ ಸಿದ್ಧವಾಗಿದೆ.",
            "spoken_reply_en": f"District overview for {taluk.title()} taluk is ready.",
        }

    # Route general questions, doubts, or any natural phrase to Farmer Assistant
    encoded_q = quote_plus(raw)
    assistant_route = f"/app/assistant?q={encoded_q}"
    return {
        "intent": "ask_assistant",
        "confidence": 0.78 if any(kw in norm for kw in _ASSISTANT_KEYWORDS) else 0.72,
        "entities": {
            "taluk": taluk,
            "apmc_name": apmc_name,
            "field_note": None,
            "variety": variety,
            "target_route": assistant_route,
        },
        "needs_confirmation": False,
        "target_route": assistant_route,
        "open_camera": False,
        "spoken_reply_kn": f"ನಿಮ್ಮ ಪ್ರಶ್ನೆಗೆ ಕಡಲೆ ಕೇಂದ್ರ ಸಹಾಯಕವನ್ನು ತೆರೆಯಲು ಸಿದ್ಧವಾಗಿದೆ: {raw}",
        "spoken_reply_en": f"Ready to ask KadaleKendra Assistant: {raw}",
    }


def transcribe_audio(
    audio_bytes: bytes,
    lang: str = "kn",
    *,
    settings: Optional[Settings] = None,
) -> str:
    """
    Transcribe voice audio bytes using Bhashini ULCA ASR when configured,
    or accept clean UTF-8 text pass-through when VOICE_PROVIDER=browser_only.
    """
    cfg = settings or get_settings()
    provider = (cfg.voice_provider or "browser_only").strip().lower()

    if not audio_bytes:
        raise ValueError("Audio payload is empty.")

    if provider == "bhashini" and cfg.has_bhashini_keys:
        source_lang = "kn" if str(lang).lower().startswith("kn") else "en"
        payload = {
            "pipelineTasks": [
                {
                    "taskType": "asr",
                    "config": {
                        "language": {"sourceLanguage": source_lang},
                        "audioFormat": "webm",
                    },
                }
            ],
            "inputData": {
                "audio": [{"audioContent": base64.b64encode(audio_bytes).decode("ascii")}]
            },
        }
        headers = {
            "userID": cfg.bhashini_user_id.strip(),
            "ulcaApiKey": cfg.bhashini_api_key.strip(),
        }
        with _HTTP_CLIENT_FACTORY(cfg.voice_timeout_seconds) as client:
            resp = client.post(_BHASHINI_ASR_URL, json=payload, headers=headers)
            resp.raise_for_status()
            data = resp.json()
        outputs = (
            data.get("pipelineResponse", [{}])[0]
            .get("output", [{}])[0]
            .get("source", "")
        )
        cleaned = str(outputs).strip()
        if not cleaned:
            raise ValueError("Bhashini ASR returned an empty transcript.")
        return cleaned

    # browser_only pass-through: if raw text bytes arrive (e.g. direct transcript fallback), decode safely
    if not audio_bytes.startswith(b"\x1aE\xdf\xa3") and not audio_bytes.startswith(b"OggS"):
        try:
            decoded = audio_bytes.decode("utf-8").strip()
            if decoded and all(ch.isprintable() or ch.isspace() for ch in decoded):
                return decoded
        except UnicodeDecodeError:
            pass

    raise ValueError(
        "Raw audio transcription requires VOICE_PROVIDER=bhashini credentials on the server, "
        "or use browser Web Speech recognition on-device."
    )


def synthesize_speech(
    text: str,
    lang: str = "kn",
    slow: bool = False,
    *,
    settings: Optional[Settings] = None,
) -> dict[str, Any]:
    """Format text cleanly for speech and return either Bhashini MP3 or browser TTS instructions."""
    cfg = settings or get_settings()
    target_lang = "kn" if str(lang).lower().startswith("kn") else "en"
    formatted = format_for_speech(text, target_lang)
    bcp47_lang = "kn-IN" if target_lang == "kn" else "en-IN"
    rate = 0.82 if slow else 0.96

    provider = (cfg.voice_provider or "browser_only").strip().lower()
    if provider == "bhashini" and cfg.has_bhashini_keys and formatted:
        try:
            payload = {
                "pipelineTasks": [
                    {
                        "taskType": "tts",
                        "config": {
                            "language": {"sourceLanguage": target_lang},
                            "gender": "female",
                        },
                    }
                ],
                "inputData": {"input": [{"source": formatted}]},
            }
            headers = {
                "userID": cfg.bhashini_user_id.strip(),
                "ulcaApiKey": cfg.bhashini_api_key.strip(),
            }
            with _HTTP_CLIENT_FACTORY(cfg.voice_timeout_seconds) as client:
                resp = client.post(_BHASHINI_ASR_URL, json=payload, headers=headers)
                resp.raise_for_status()
                data = resp.json()
            audio_b64 = (
                data.get("pipelineResponse", [{}])[0]
                .get("audio", [{}])[0]
                .get("audioContent")
            )
            if audio_b64:
                return {
                    "mode": "bhashini_audio",
                    "text": formatted,
                    "lang": bcp47_lang,
                    "rate": rate,
                    "audio_base64": str(audio_b64),
                    "mime_type": "audio/mp3",
                }
        except Exception as exc:
            logger.warning("Bhashini TTS failed (%s); falling back to client_tts.", exc)

    return {
        "mode": "client_tts",
        "text": formatted,
        "lang": bcp47_lang,
        "rate": rate,
        "audio_base64": None,
        "mime_type": None,
    }
