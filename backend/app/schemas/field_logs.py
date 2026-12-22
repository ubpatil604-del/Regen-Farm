"""Schemas for `/api/field-logs` and `/api/field-logs/export.csv`."""

from __future__ import annotations

from typing import Literal, Optional
from pydantic import BaseModel, Field, field_validator

from app.schemas.common import BengalGramVariety, TalukId, normalize_taluk_id

InputMode = Literal["text", "voice"]


class FieldLogCreate(BaseModel):
    taluk_id: TalukId
    variety: BengalGramVariety
    advisory_followed: bool = True
    observed_outcome: str = Field(..., min_length=2, max_length=500)
    yield_qtl_per_acre: Optional[float] = Field(default=None, ge=0.0, le=25.0)
    notes: Optional[str] = Field(default=None, max_length=2000)
    input_mode: InputMode = "text"
    spoken_transcript: Optional[str] = Field(default=None, max_length=1000)

    @field_validator("taluk_id", mode="before")
    @classmethod
    def _normalize_taluk(cls, value: str) -> str:
        return normalize_taluk_id(value)

    @field_validator("observed_outcome")
    @classmethod
    def _clean_outcome(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("observed_outcome cannot be empty.")
        return cleaned


class FieldLogRecord(BaseModel):
    id: str
    taluk_id: TalukId
    variety: BengalGramVariety
    advisory_followed: bool
    observed_outcome: str
    yield_qtl_per_acre: Optional[float] = None
    notes: Optional[str] = None
    input_mode: InputMode = "text"
    spoken_transcript: Optional[str] = None
    created_at: str
