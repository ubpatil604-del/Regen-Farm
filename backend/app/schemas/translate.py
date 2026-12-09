"""Schemas for `/api/translate` bilingual English <-> Kannada translation."""

from __future__ import annotations

from typing import Literal
from pydantic import BaseModel, Field

SupportedLang = Literal["en", "kn"]
TranslationProvider = Literal["passthrough", "curated", "gemini", "mymemory", "fallback"]


class TranslateBatchRequest(BaseModel):
    texts: list[str] = Field(..., min_length=1, max_length=60)
    target_lang: SupportedLang = "kn"


class TranslateBatchResponse(BaseModel):
    target_lang: SupportedLang
    provider: TranslationProvider
    translations: list[str]
