"""Bilingual translation endpoint (`/api/translate`) using curated KVK glossary + Gemini / MyMemory."""

from __future__ import annotations

from fastapi import APIRouter

from app.config import get_settings
from app.schemas.translate import TranslateBatchRequest, TranslateBatchResponse
from app.services.translator import translate_texts

router = APIRouter(prefix="/api", tags=["translate"])


@router.post("/translate", response_model=TranslateBatchResponse)
def translate_batch(payload: TranslateBatchRequest) -> TranslateBatchResponse:
    translations, provider = translate_texts(
        payload.texts,
        target_lang=payload.target_lang,
        settings=get_settings(),
    )
    return TranslateBatchResponse(
        target_lang=payload.target_lang,
        provider=provider,
        translations=translations,
    )
