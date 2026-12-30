"""Pydantic v2 schemas for Gadag Kannada/English Voice I/O endpoints."""

from __future__ import annotations

from typing import Literal, Optional

from pydantic import BaseModel, Field, field_validator

from app.schemas.common import (
    APMCName,
    BengalGramVariety,
    TalukId,
    normalize_taluk_id,
)
from app.schemas.field_logs import FieldLogRecord
from app.schemas.translate import SupportedLang

VoiceIntent = Literal[
    "check_apmc",
    "read_advisory",
    "open_disease_camera",
    "read_organic_remedy",
    "log_field_note",
    "check_weather",
    "open_overview",
    "ask_assistant",
    "unknown",
]


class VoiceCommandJsonRequest(BaseModel):
    transcript: str = Field(..., min_length=1, max_length=1000)
    lang: SupportedLang = "kn"
    active_taluk: TalukId = "gadag"

    @field_validator("active_taluk", mode="before")
    @classmethod
    def _norm_taluk(cls, value: str) -> str:
        return normalize_taluk_id(value or "gadag")


class VoiceEntities(BaseModel):
    taluk: TalukId = "gadag"
    apmc_name: Optional[APMCName] = None
    field_note: Optional[str] = None
    variety: Optional[BengalGramVariety] = None
    target_route: Optional[str] = None


class VoiceTtsPayload(BaseModel):
    mode: Literal["client_tts", "bhashini_audio"] = "client_tts"
    text: str
    lang: str
    rate: float = 0.96
    audio_base64: Optional[str] = None
    mime_type: Optional[str] = None


class VoiceCommandResponse(BaseModel):
    session_id: Optional[str] = None
    transcript: str
    lang: SupportedLang
    intent: VoiceIntent
    confidence: float = Field(..., ge=0.0, le=1.0)
    entities: VoiceEntities
    needs_confirmation: bool
    target_route: Optional[str] = None
    open_camera: bool = False
    spoken_reply_kn: str
    spoken_reply_en: str
    tts: VoiceTtsPayload
    provider_mode: str


class VoiceSpeakRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=3500)
    lang: SupportedLang = "kn"
    slow: bool = False


class VoiceFieldLogPayload(BaseModel):
    taluk_id: TalukId = "gadag"
    variety: BengalGramVariety = "JG-11"
    advisory_followed: bool = True
    observed_outcome: str = Field(..., min_length=2, max_length=500)
    yield_qtl_per_acre: Optional[float] = Field(default=None, ge=0.0, le=25.0)
    notes: Optional[str] = Field(default=None, max_length=2000)
    spoken_transcript: Optional[str] = Field(default=None, max_length=1000)

    @field_validator("taluk_id", mode="before")
    @classmethod
    def _norm_taluk(cls, value: str) -> str:
        return normalize_taluk_id(value or "gadag")


class VoiceConfirmRequest(BaseModel):
    session_id: Optional[str] = None
    confirmed: bool
    save_as_field_log: bool = False
    note_payload: Optional[VoiceFieldLogPayload] = None


class VoiceConfirmResponse(BaseModel):
    session_id: Optional[str] = None
    confirmed: bool
    saved_field_log: Optional[FieldLogRecord] = None
    message: str
