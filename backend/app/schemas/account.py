"""Schemas for `/api/account/me` farmer profile and onboarding endpoints."""

from __future__ import annotations

from typing import Literal, Optional
from pydantic import BaseModel, Field

from app.schemas.common import TalukId

PreferredLang = Literal["en", "kn"]


class FarmerAccountResponse(BaseModel):
    id: str
    email: Optional[str] = None
    full_name: str
    phone: Optional[str] = None
    avatar_url: Optional[str] = None
    auth_provider: str = "email"
    default_taluk_id: Optional[TalukId] = None
    preferred_lang: PreferredLang = "en"
    onboarding_completed: bool = False
    created_at: Optional[str] = None
    updated_at: Optional[str] = None


class FarmerAccountUpdateRequest(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    phone: Optional[str] = Field(default=None, max_length=32)
    default_taluk_id: Optional[str] = None
    preferred_lang: Optional[PreferredLang] = None
