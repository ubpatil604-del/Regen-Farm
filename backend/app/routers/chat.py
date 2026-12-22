"""Protected endpoints for Kadale Sathi bilingual farmer assistant chatbot."""

from __future__ import annotations

import logging
import uuid
from datetime import datetime, timezone
from typing import Any, Optional

from fastapi import APIRouter, Depends, HTTPException
from supabase import Client

from app.config import get_settings
from app.db import get_db
from app.dependencies.auth import AuthenticatedUser, get_current_user
from app.schemas.chat import (
    ChatConversationDetail,
    ChatConversationSummary,
    ChatEscalateRequest,
    ChatEscalateResponse,
    ChatMessageRecord,
    ChatMessageRequest,
    ChatMessageResponse,
    ChatQuickReply,
    ChatResetRequest,
    ChatResetResponse,
)
from app.schemas.voice import VoiceTtsPayload
from app.services.chat_service import (
    build_chat_tts,
    generate_chat_turn,
    get_helpline_contacts,
    starter_quick_replies,
)
from app.services.supabase_repo import fetch_taluk_by_id

logger = logging.getLogger("rfin.chat.router")

router = APIRouter(prefix="/api/chat", tags=["chat"])


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _load_owned_conversation(
    db: Client,
    conversation_id: str,
    user_id: str,
) -> Optional[dict[str, Any]]:
    try:
        res = (
            db.table("chat_conversations")
            .select("*")
            .eq("id", conversation_id)
            .eq("user_id", user_id)
            .limit(1)
            .execute()
        )
        rows = res.data or []
        return dict(rows[0]) if rows else None
    except Exception as exc:
        logger.warning("Could not load chat_conversations row (%s).", exc)
        return None


@router.post("/message", response_model=ChatMessageResponse)
def send_chat_message(
    payload: ChatMessageRequest,
    db: Client = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> ChatMessageResponse:
    settings = get_settings()
    now_iso = _now_iso()

    conv_row: Optional[dict[str, Any]] = None
    if payload.conversation_id:
        conv_row = _load_owned_conversation(db, payload.conversation_id, current_user.id)

    if conv_row is None:
        conversation_id = str(uuid.uuid4())
        prev_topic = None
        prev_slots: dict[str, Any] = {}
        prev_unclear = 0
        try:
            ins = (
                db.table("chat_conversations")
                .insert(
                    {
                        "id": conversation_id,
                        "user_id": current_user.id,
                        "taluk_id": payload.active_taluk,
                        "lang": payload.lang,
                        "active_topic": None,
                        "slots_json": {},
                        "unclear_count": 0,
                        "status": "active",
                        "updated_at": now_iso,
                    }
                )
                .execute()
            )
            if ins.data:
                conversation_id = str(ins.data[0].get("id") or conversation_id)
        except Exception as exc:
            logger.warning("Could not persist new chat_conversations row (%s).", exc)
    else:
        conversation_id = str(conv_row["id"])
        prev_topic = conv_row.get("active_topic")
        prev_slots = conv_row.get("slots_json") or {}
        prev_unclear = int(conv_row.get("unclear_count") or 0)

    # Persist incoming farmer message
    try:
        db.table("chat_messages").insert(
            {
                "id": str(uuid.uuid4()),
                "conversation_id": conversation_id,
                "user_id": current_user.id,
                "role": "farmer",
                "input_mode": payload.input_mode,
                "content_text": payload.message.strip(),
            }
        ).execute()
    except Exception as exc:
        logger.warning("Could not persist farmer chat message (%s).", exc)

    turn = generate_chat_turn(
        db=db,
        message=payload.message,
        lang=payload.lang,
        active_taluk=payload.active_taluk,
        prev_topic=prev_topic,
        slots=prev_slots,
        unclear_count=prev_unclear,
        low_bandwidth=payload.low_bandwidth,
        settings=settings,
    )

    reply_text = turn.reply_kn if payload.lang == "kn" else turn.reply_en
    assistant_msg_id = str(uuid.uuid4())
    quick_reply_dicts = [qr.model_dump() for qr in turn.quick_replies]

    try:
        db.table("chat_messages").insert(
            {
                "id": assistant_msg_id,
                "conversation_id": conversation_id,
                "user_id": current_user.id,
                "role": "assistant",
                "input_mode": "text",
                "content_text": reply_text,
                "evidence_type": turn.evidence_type,
                "source_ref": turn.source_ref,
                "quick_replies": quick_reply_dicts,
                "needs_confirmation": turn.needs_confirmation,
            }
        ).execute()
    except Exception as exc:
        logger.warning("Could not persist assistant chat message (%s).", exc)

    try:
        (
            db.table("chat_conversations")
            .update(
                {
                    "taluk_id": turn.next_slots.get("taluk") or payload.active_taluk,
                    "lang": payload.lang,
                    "active_topic": turn.topic,
                    "slots_json": turn.next_slots,
                    "unclear_count": turn.next_unclear_count,
                    "updated_at": _now_iso(),
                }
            )
            .eq("id", conversation_id)
            .eq("user_id", current_user.id)
            .execute()
        )
    except Exception as exc:
        logger.warning("Could not update chat_conversations state (%s).", exc)

    tts_dict = build_chat_tts(
        reply_text,
        lang=payload.lang,
        low_bandwidth=payload.low_bandwidth,
        settings=settings,
    )

    return ChatMessageResponse(
        conversation_id=conversation_id,
        message_id=assistant_msg_id,
        reply_text=reply_text,
        reply_text_en=turn.reply_en,
        reply_text_kn=turn.reply_kn,
        lang=payload.lang,
        topic=turn.topic,
        evidence_type=turn.evidence_type,
        source_ref=turn.source_ref,
        quick_replies=turn.quick_replies,
        deep_link_route=turn.deep_link_route,
        deep_link_label_en=turn.deep_link_label_en,
        deep_link_label_kn=turn.deep_link_label_kn,
        needs_confirmation=turn.needs_confirmation,
        escalation_recommended=turn.escalation_recommended,
        helplines=get_helpline_contacts(settings) if turn.escalation_recommended else [],
        slots=turn.next_slots,
        tts=VoiceTtsPayload.model_validate(tts_dict),
        provider_mode=turn.provider_mode,  # type: ignore[arg-type]
    )


@router.get("/conversations", response_model=list[ChatConversationSummary])
def list_chat_conversations(
    db: Client = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> list[ChatConversationSummary]:
    try:
        res = (
            db.table("chat_conversations")
            .select("id, taluk_id, lang, active_topic, status, created_at, updated_at")
            .eq("user_id", current_user.id)
            .order("updated_at", desc=True)
            .limit(10)
            .execute()
        )
        rows = res.data or []
        return [ChatConversationSummary.model_validate(row) for row in rows]
    except Exception as exc:
        logger.warning("Could not list chat_conversations (%s).", exc)
        return []


@router.get("/conversations/{conversation_id}", response_model=ChatConversationDetail)
def get_chat_conversation(
    conversation_id: str,
    db: Client = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> ChatConversationDetail:
    conv = _load_owned_conversation(db, conversation_id, current_user.id)
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found.")

    messages: list[ChatMessageRecord] = []
    try:
        res = (
            db.table("chat_messages")
            .select("*")
            .eq("conversation_id", conversation_id)
            .eq("user_id", current_user.id)
            .order("created_at", desc=False)
            .execute()
        )
        for row in res.data or []:
            qrs = []
            for raw_qr in row.get("quick_replies") or []:
                try:
                    qrs.append(ChatQuickReply.model_validate(raw_qr))
                except Exception:
                    continue
            messages.append(
                ChatMessageRecord(
                    id=str(row.get("id") or uuid.uuid4()),
                    role=row.get("role") or "assistant",
                    input_mode=row.get("input_mode") or "text",
                    content_text=str(row.get("content_text") or ""),
                    evidence_type=row.get("evidence_type"),
                    source_ref=row.get("source_ref"),
                    quick_replies=qrs,
                    needs_confirmation=bool(row.get("needs_confirmation")),
                    created_at=row.get("created_at"),
                )
            )
    except Exception as exc:
        logger.warning("Could not read chat_messages (%s).", exc)

    return ChatConversationDetail(
        conversation=ChatConversationSummary.model_validate(conv),
        messages=messages,
    )


@router.post("/escalate", response_model=ChatEscalateResponse)
def escalate_to_extension_officer(
    payload: ChatEscalateRequest,
    db: Client = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> ChatEscalateResponse:
    settings = get_settings()
    fetch_taluk_by_id(db, payload.taluk_id)

    escalation_id = str(uuid.uuid4())
    row = {
        "id": escalation_id,
        "conversation_id": payload.conversation_id,
        "user_id": current_user.id,
        "taluk_id": payload.taluk_id,
        "topic": payload.topic or "general_doubt",
        "summary": payload.summary.strip(),
        "farmer_phone": payload.farmer_phone.strip() if payload.farmer_phone else None,
        "status": "open",
    }
    res = db.table("chat_escalations").insert(row).execute()
    rows = res.data or []
    if rows:
        escalation_id = str(rows[0].get("id") or escalation_id)

    if payload.conversation_id:
        try:
            (
                db.table("chat_conversations")
                .update({"status": "escalated", "updated_at": _now_iso()})
                .eq("id", payload.conversation_id)
                .eq("user_id", current_user.id)
                .execute()
            )
        except Exception as exc:
            logger.warning("Could not mark conversation escalated (%s).", exc)

    return ChatEscalateResponse(
        escalation_id=escalation_id,
        status="open",
        message_en=(
            "Your question has been saved for KVK Hulkoti review. "
            "You can also call the free Kisan Call Centre below for quicker help."
        ),
        message_kn=(
            "ನಿಮ್ಮ ಪ್ರಶ್ನೆಯನ್ನು ಕೆವಿಕೆ ಹುಲಕೋಟಿ ಪರಿಶೀಲನೆಗೆ ಉಳಿಸಲಾಗಿದೆ. "
            "ತ್ವರಿತ ಸಹಾಯಕ್ಕಾಗಿ ಕೆಳಗಿನ ಉಚಿತ ಕಿಸಾನ್ ಕಾಲ್ ಸೆಂಟರ್‌ಗೆ ಸಹ ಕರೆ ಮಾಡಬಹುದು."
        ),
        helplines=get_helpline_contacts(settings),
    )


@router.post("/reset", response_model=ChatResetResponse)
def reset_chat_topic(
    payload: ChatResetRequest,
    db: Client = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> ChatResetResponse:
    if payload.conversation_id:
        try:
            (
                db.table("chat_conversations")
                .update({"status": "resolved", "updated_at": _now_iso()})
                .eq("id", payload.conversation_id)
                .eq("user_id", current_user.id)
                .execute()
            )
        except Exception as exc:
            logger.warning("Could not mark prior chat resolved (%s).", exc)

    new_id = str(uuid.uuid4())
    try:
        ins = (
            db.table("chat_conversations")
            .insert(
                {
                    "id": new_id,
                    "user_id": current_user.id,
                    "taluk_id": payload.taluk_id,
                    "lang": payload.lang,
                    "active_topic": None,
                    "slots_json": {},
                    "unclear_count": 0,
                    "status": "active",
                    "updated_at": _now_iso(),
                }
            )
            .execute()
        )
        if ins.data:
            new_id = str(ins.data[0].get("id") or new_id)
    except Exception as exc:
        logger.warning("Could not create fresh chat_conversations row (%s).", exc)

    return ChatResetResponse(
        conversation_id=new_id,
        message_en="Started a fresh question. Ask about mandi rate, plant health, weather, or organic care.",
        message_kn="ಹೊಸ ಪ್ರಶ್ನೆ ಆರಂಭವಾಗಿದೆ. ಮಂಡಿ ದರ, ಗಿಡದ ಆರೋಗ್ಯ, ಹವಾಮಾನ ಅಥವಾ ಸಾವಯವ ಆರೈಕೆ ಬಗ್ಗೆ ಕೇಳಿ.",
        quick_replies=starter_quick_replies(),
    )
