"""Protected Kannada & English Voice Command, Synthesis & Audit Confirmation endpoints."""

from __future__ import annotations

import logging
import uuid
from datetime import datetime, timezone
from typing import Any, Optional

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import ValidationError
from supabase import Client

from app.config import get_settings
from app.db import get_db
from app.dependencies.auth import AuthenticatedUser, get_current_user
from app.schemas.common import MSP_BENCHMARKS_INR_QTL, normalize_taluk_id
from app.schemas.field_logs import FieldLogRecord
from app.schemas.voice import (
    VoiceCommandJsonRequest,
    VoiceCommandResponse,
    VoiceConfirmRequest,
    VoiceConfirmResponse,
    VoiceEntities,
    VoiceSpeakRequest,
    VoiceTtsPayload,
)
from app.services.supabase_repo import fetch_latest_apmc_price, fetch_taluk_by_id
from app.services.voice_service import (
    parse_farmer_intent,
    synthesize_speech,
    transcribe_audio,
)

logger = logging.getLogger("rfin.voice.router")

router = APIRouter(prefix="/api/voice", tags=["voice"])
MAX_VOICE_AUDIO_BYTES = 5 * 1024 * 1024  # Bounded 15s voice clip limit


def _is_allowed_audio_content_type(raw_ct: str) -> bool:
    base = raw_ct.split(";", 1)[0].strip().lower()
    if not base:
        return True
    return base in {
        "audio/webm",
        "audio/ogg",
        "audio/wav",
        "audio/x-wav",
        "audio/mp4",
        "audio/mpeg",
        "application/octet-stream",
    }


def _enrich_reply_with_live_data(
    db: Client,
    parsed: dict[str, Any],
) -> tuple[str, str]:
    """Compose plain 2-sentence Kannada/English replies from live Supabase Gadag tables."""
    intent = parsed["intent"]
    entities = parsed["entities"]
    taluk_id = entities["taluk"]
    apmc_name = entities["apmc_name"]
    variety = entities.get("variety") or "JG-11"

    spoken_kn = parsed["spoken_reply_kn"]
    spoken_en = parsed["spoken_reply_en"]

    try:
        taluk_info = fetch_taluk_by_id(db, taluk_id)
    except HTTPException:
        taluk_info = None

    taluk_kn = taluk_info.name_kn if taluk_info else taluk_id
    taluk_en = taluk_info.name_en if taluk_info else taluk_id.title()

    if intent == "check_apmc" and apmc_name:
        price_row = fetch_latest_apmc_price(db, apmc_name, variety)
        if not price_row and variety != "JG-11":
            price_row = fetch_latest_apmc_price(db, apmc_name, "JG-11")
        msp_2728 = MSP_BENCHMARKS_INR_QTL["2027-28"]

        if price_row:
            modal = int(round(float(price_row.get("modal_price_qtl") or 0)))
            diff = modal - int(round(msp_2728))
            diff_kn = (
                f"ಇದು ಎಂಎಸ್‌ಪಿಗಿಂತ {diff} ರೂಪಾಯಿ ಹೆಚ್ಚು."
                if diff >= 0
                else f"ಇದು ಎಂಎಸ್‌ಪಿಗಿಂತ {abs(diff)} ರೂಪಾಯಿ ಕಡಿಮೆ."
            )
            diff_en = (
                f"That is ₹{diff}/qtl above RMS MSP."
                if diff >= 0
                else f"That is ₹{abs(diff)}/qtl below RMS MSP."
            )
            spoken_kn = (
                f"{taluk_kn} ವ್ಯಾಪ್ತಿಯ {apmc_name} ಎಪಿಎಂಸಿಯಲ್ಲಿ ಕಡಲೆ ದರ ₹{modal}/qtl ಇದೆ. {diff_kn}"
            )
            spoken_en = (
                f"{apmc_name} APMC Bengal gram modal price is ₹{modal}/qtl. {diff_en}"
            )

    elif intent == "read_advisory" and taluk_info:
        ph_val = float(taluk_info.default_ph)
        moist = float(taluk_info.avg_moisture_index)
        if ph_val > 7.8:
            spoken_kn = (
                f"{taluk_kn} ತಾಲೂಕಿನ ಮಣ್ಣಿನ ಪಿಹೆಚ್ {ph_val:.1f} ಇದ್ದು ಸುಣ್ಣದ ಕ್ಷಾರೀಯ ಎಚ್ಚರಿಕೆ ಇದೆ. "
                "ಕಬ್ಬಿಣ ಮತ್ತು ಸತು ಕೊರತೆಗೆ ಜಿಪ್ಸಮ್ ಮತ್ತು ಕೊಟ್ಟಿಗೆ ಗೊಬ್ಬರ ಬಳಸಿ."
            )
            spoken_en = (
                f"{taluk_en} taluk soil pH is {ph_val:.1f}, above the calcareous 7.8 alert threshold. "
                f"Residual moisture index is {moist:.2f}; inspect iron chlorosis and organic amendment guidance."
            )
        else:
            spoken_kn = (
                f"{taluk_kn} ತಾಲೂಕಿನ ಮಣ್ಣಿನ ಪಿಹೆಚ್ {ph_val:.1f} ಸಾಮಾನ್ಯ ಮಟ್ಟದಲ್ಲಿದೆ. "
                f"ತೇವಾಂಶ ಸೂಚ್ಯಂಕ {moist:.2f} ಇದ್ದು ಟ್ರೈಕೋಡರ್ಮಾ ಬೀಜೋಪಚಾರ ಸೂಕ್ತವಾಗಿದೆ."
            )
            spoken_en = (
                f"{taluk_en} taluk soil pH is balanced at {ph_val:.1f} with {moist:.2f} residual moisture. "
                "Follow Trichoderma biopriming and row-spacing guidance."
            )

    elif intent in ("check_weather", "open_overview") and taluk_info:
        ph_val = float(taluk_info.default_ph)
        moist = float(taluk_info.avg_moisture_index)
        spoken_kn = (
            f"{taluk_kn} ತಾಲೂಕಿನ ಹವಾಮಾನ ಮತ್ತು ತೇವಾಂಶ ಅವಲೋಕನ ಸಿದ್ಧವಾಗಿದೆ. "
            f"ಮಣ್ಣಿನ ಪಿಹೆಚ್ {ph_val:.1f} ಮತ್ತು ತೇವಾಂಶ ಸೂಚ್ಯಂಕ {moist:.2f} ಇದೆ."
        )
        spoken_en = (
            f"{taluk_en} taluk weather and district overview is ready. "
            f"Current baseline shows soil pH {ph_val:.1f} and residual moisture index {moist:.2f}."
        )

    return spoken_kn, spoken_en


@router.post("/command", response_model=VoiceCommandResponse)
async def handle_voice_command(
    request: Request,
    db: Client = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> VoiceCommandResponse:
    settings = get_settings()
    content_type = (request.headers.get("content-type") or "").lower()

    transcript = ""
    lang = "kn"
    active_taluk = "gadag"

    if "multipart/form-data" in content_type:
        form = await request.form()
        raw_lang = str(form.get("lang") or "kn").strip().lower()
        lang = "en" if raw_lang == "en" else "kn"
        active_taluk = normalize_taluk_id(str(form.get("active_taluk") or "gadag"))
        raw_transcript = str(form.get("transcript") or "").strip()
        audio_upload = form.get("file")

        if audio_upload is not None and hasattr(audio_upload, "read"):
            upload_ct = str(getattr(audio_upload, "content_type", "") or "")
            if not _is_allowed_audio_content_type(upload_ct):
                raise HTTPException(
                    status_code=400,
                    detail=f"Unsupported audio format '{upload_ct}'. Use audio/webm or audio/ogg.",
                )
            audio_bytes = await audio_upload.read(MAX_VOICE_AUDIO_BYTES + 1)
            if len(audio_bytes) > MAX_VOICE_AUDIO_BYTES:
                raise HTTPException(
                    status_code=413,
                    detail="Audio clip exceeds 15-second / 5 MB maximum upload limit.",
                )
            if raw_transcript and settings.voice_provider.lower() == "browser_only":
                transcript = raw_transcript
            else:
                try:
                    transcript = transcribe_audio(audio_bytes, lang=lang, settings=settings)
                except ValueError as exc:
                    if raw_transcript:
                        transcript = raw_transcript
                    else:
                        raise HTTPException(status_code=422, detail=str(exc))
        else:
            transcript = raw_transcript
    else:
        try:
            body_data = await request.json()
        except Exception:
            raise HTTPException(status_code=400, detail="Expected JSON or multipart form payload.")
        try:
            req_model = VoiceCommandJsonRequest.model_validate(body_data)
        except ValidationError as exc:
            raise HTTPException(status_code=422, detail=exc.errors())
        transcript = req_model.transcript
        lang = req_model.lang
        active_taluk = req_model.active_taluk

    if not transcript.strip():
        raise HTTPException(status_code=400, detail="Voice transcript is empty.")

    parsed = parse_farmer_intent(transcript=transcript, lang=lang, active_taluk=active_taluk)
    spoken_kn, spoken_en = _enrich_reply_with_live_data(db, parsed)

    # Persist voice session audit row scoped to authenticated user
    session_id: Optional[str] = str(uuid.uuid4())
    session_row = {
        "id": session_id,
        "user_id": current_user.id,
        "taluk_id": parsed["entities"]["taluk"],
        "lang": lang,
        "raw_transcript": transcript.strip(),
        "detected_intent": parsed["intent"],
        "confidence": round(float(parsed["confidence"]), 3),
        "confirmed_by_user": None,
    }
    try:
        ins_res = db.table("voice_sessions").insert(session_row).execute()
        if ins_res.data:
            session_id = str(ins_res.data[0].get("id") or session_id)
    except Exception as exc:
        logger.warning("Could not persist voice_sessions row (%s); continuing.", exc)

    reply_text = spoken_kn if lang == "kn" else spoken_en
    tts_dict = synthesize_speech(reply_text, lang=lang, slow=False, settings=settings)

    return VoiceCommandResponse(
        session_id=session_id,
        transcript=transcript.strip(),
        lang=lang,  # type: ignore[arg-type]
        intent=parsed["intent"],
        confidence=float(parsed["confidence"]),
        entities=VoiceEntities.model_validate(parsed["entities"]),
        needs_confirmation=bool(parsed["needs_confirmation"]),
        target_route=parsed.get("target_route"),
        open_camera=bool(parsed.get("open_camera")),
        spoken_reply_kn=spoken_kn,
        spoken_reply_en=spoken_en,
        tts=VoiceTtsPayload.model_validate(tts_dict),
        provider_mode=settings.voice_provider,
    )


@router.post("/speak", response_model=VoiceTtsPayload)
def speak_text(
    payload: VoiceSpeakRequest,
    _current_user: AuthenticatedUser = Depends(get_current_user),
) -> VoiceTtsPayload:
    settings = get_settings()
    tts_dict = synthesize_speech(
        payload.text,
        lang=payload.lang,
        slow=payload.slow,
        settings=settings,
    )
    return VoiceTtsPayload.model_validate(tts_dict)


@router.post("/confirm", response_model=VoiceConfirmResponse)
def confirm_voice_action(
    payload: VoiceConfirmRequest,
    db: Client = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> VoiceConfirmResponse:
    if payload.session_id:
        try:
            (
                db.table("voice_sessions")
                .update({"confirmed_by_user": payload.confirmed})
                .eq("id", payload.session_id)
                .eq("user_id", current_user.id)
                .execute()
            )
        except Exception as exc:
            logger.warning("Could not update voice_sessions confirmation (%s).", exc)

    saved_log: Optional[FieldLogRecord] = None
    if payload.confirmed and payload.save_as_field_log:
        if not payload.note_payload:
            raise HTTPException(
                status_code=422,
                detail="note_payload is required when save_as_field_log is true.",
            )

        note = payload.note_payload
        fetch_taluk_by_id(db, note.taluk_id)

        insert_data = {
            "taluk_id": note.taluk_id,
            "variety": note.variety,
            "advisory_followed": note.advisory_followed,
            "observed_outcome": note.observed_outcome,
            "yield_qtl_per_acre": note.yield_qtl_per_acre,
            "notes": note.notes,
            "input_mode": "voice",
            "spoken_transcript": note.spoken_transcript or note.observed_outcome,
        }
        try:
            res = db.table("field_logs").insert(insert_data).execute()
        except Exception as exc:
            msg = str(exc).lower()
            if any(tok in msg for tok in ("pgrst204", "42703", "schema cache", "column")):
                fallback_data = {
                    k: v
                    for k, v in insert_data.items()
                    if k not in ("input_mode", "spoken_transcript")
                }
                res = db.table("field_logs").insert(fallback_data).execute()
            else:
                raise

        rows = res.data or []
        if not rows:
            raise HTTPException(
                status_code=500, detail="Failed to save spoken field_log entry."
            )
        row = dict(rows[0])
        if not row.get("created_at"):
            row["created_at"] = datetime.now(timezone.utc).isoformat()
        row.setdefault("input_mode", "voice")
        saved_log = FieldLogRecord.model_validate(row)

    return VoiceConfirmResponse(
        session_id=payload.session_id,
        confirmed=payload.confirmed,
        saved_field_log=saved_log,
        message="Voice action confirmed." if payload.confirmed else "Voice action cancelled for retry.",
    )
