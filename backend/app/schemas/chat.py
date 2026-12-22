"""Pydantic v2 schemas for Kadale Sathi bilingual farmer assistant chatbot."""

from __future__ import annotations

from typing import Any, Literal, Optional

from pydantic import BaseModel, Field, field_validator

from app.schemas.common import TalukId, normalize_taluk_id
from app.schemas.translate import SupportedLang
from app.schemas.voice import VoiceTtsPayload

EvidenceType = Literal["live_data", "verified_guide", "general_tip", "expert_help"]
ChatInputMode = Literal["text", "voice", "chip"]
ChatRole = Literal["farmer", "assistant"]
ChatStatus = Literal["active", "escalated", "resolved"]
EscalationStatus = Literal["open", "in_review", "answered"]


class ChatQuickReply(BaseModel):
    id: str
    label_en: str
    label_kn: str
    message_en: str
    message_kn: str


class HelplineContact(BaseModel):
    label_en: str
    label_kn: str
    phone: str
    note_en: str
    note_kn: str


class ChatMessageRequest(BaseModel):
    conversation_id: Optional[str] = None
    message: str = Field(..., min_length=1, max_length=1000)
    input_mode: ChatInputMode = "text"
    lang: SupportedLang = "kn"
    active_taluk: TalukId = "gadag"
    low_bandwidth: bool = False

    @field_validator("active_taluk", mode="before")
    @classmethod
    def _norm_taluk(cls, value: str) -> str:
        return normalize_taluk_id(value or "gadag")


class ChatMessageRecord(BaseModel):
    id: str
    role: ChatRole
    input_mode: ChatInputMode = "text"
    content_text: str
    evidence_type: Optional[EvidenceType] = None
    source_ref: Optional[str] = None
    quick_replies: list[ChatQuickReply] = Field(default_factory=list)
    needs_confirmation: bool = False
    created_at: Optional[str] = None


class ChatMessageResponse(BaseModel):
    conversation_id: str
    message_id: str
    reply_text: str
    reply_text_en: str
    reply_text_kn: str
    lang: SupportedLang
    topic: str
    evidence_type: EvidenceType
    source_ref: str
    quick_replies: list[ChatQuickReply] = Field(default_factory=list)
    deep_link_route: Optional[str] = None
    deep_link_label_en: Optional[str] = None
    deep_link_label_kn: Optional[str] = None
    needs_confirmation: bool = False
    escalation_recommended: bool = False
    helplines: list[HelplineContact] = Field(default_factory=list)
    slots: dict[str, Any] = Field(default_factory=dict)
    tts: VoiceTtsPayload
    provider_mode: Literal["verified_template", "gemini_grounded"] = "verified_template"


class ChatConversationSummary(BaseModel):
    id: str
    taluk_id: Optional[str] = None
    lang: SupportedLang = "kn"
    active_topic: Optional[str] = None
    status: ChatStatus = "active"
    updated_at: Optional[str] = None
    created_at: Optional[str] = None


class ChatConversationDetail(BaseModel):
    conversation: ChatConversationSummary
    messages: list[ChatMessageRecord] = Field(default_factory=list)


class ChatEscalateRequest(BaseModel):
    conversation_id: Optional[str] = None
    taluk_id: TalukId = "gadag"
    topic: Optional[str] = Field(default=None, max_length=120)
    summary: str = Field(..., min_length=3, max_length=1000)
    farmer_phone: Optional[str] = Field(default=None, max_length=32)

    @field_validator("taluk_id", mode="before")
    @classmethod
    def _norm_taluk(cls, value: str) -> str:
        return normalize_taluk_id(value or "gadag")


class ChatEscalateResponse(BaseModel):
    escalation_id: str
    status: EscalationStatus = "open"
    message_en: str
    message_kn: str
    helplines: list[HelplineContact] = Field(default_factory=list)


class ChatResetRequest(BaseModel):
    conversation_id: Optional[str] = None
    taluk_id: TalukId = "gadag"
    lang: SupportedLang = "kn"

    @field_validator("taluk_id", mode="before")
    @classmethod
    def _norm_taluk(cls, value: str) -> str:
        return normalize_taluk_id(value or "gadag")


class ChatResetResponse(BaseModel):
    conversation_id: str
    message_en: str
    message_kn: str
    quick_replies: list[ChatQuickReply] = Field(default_factory=list)
