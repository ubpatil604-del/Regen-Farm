"""Authenticated farmer account & Google OAuth onboarding endpoints."""

from __future__ import annotations

from typing import Any, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import TypeAdapter, ValidationError
from supabase import Client

from app.db import get_db
from app.dependencies.auth import AuthenticatedUser, get_current_user
from app.schemas.account import FarmerAccountResponse, FarmerAccountUpdateRequest
from app.schemas.common import TalukId, normalize_taluk_id
from app.services.supabase_repo import fetch_taluk_by_id

router = APIRouter(prefix="/api/account", tags=["account"])
_TALUK_ADAPTER = TypeAdapter(TalukId)


def _extract_taluk_from_user(current_user: AuthenticatedUser) -> Optional[TalukId]:
    raw = current_user.raw_user_metadata.get("default_taluk_id")
    if not raw or not str(raw).strip():
        return None
    try:
        return _TALUK_ADAPTER.validate_python(normalize_taluk_id(str(raw)))
    except ValidationError:
        return None


def _ensure_farmer_account_row(db: Client, current_user: AuthenticatedUser) -> dict[str, Any]:
    """Fetch existing farmer_accounts row or idempotently auto-create minimal OAuth/email row."""
    res = (
        db.table("farmer_accounts")
        .select("*")
        .eq("id", current_user.id)
        .limit(1)
        .execute()
    )
    rows = res.data or []
    if rows:
        return rows[0]

    default_taluk = _extract_taluk_from_user(current_user)
    raw_lang = str(current_user.raw_user_metadata.get("preferred_lang") or "").strip().lower()
    preferred_lang = "kn" if raw_lang == "kn" else "en"

    seed_payload: dict[str, Any] = {
        "id": current_user.id,
        "full_name": current_user.full_name or "Gadag Farmer",
        "email": current_user.email,
        "phone": current_user.phone,
        "avatar_url": current_user.avatar_url,
        "auth_provider": current_user.auth_provider or "email",
        "default_taluk_id": default_taluk,
        "preferred_lang": preferred_lang,
        "onboarding_completed": default_taluk is not None,
    }
    upsert_res = (
        db.table("farmer_accounts")
        .upsert(seed_payload, on_conflict="id")
        .execute()
    )
    upserted = upsert_res.data or []
    return upserted[0] if upserted else seed_payload


def _row_to_response(row: dict[str, Any], current_user: AuthenticatedUser) -> FarmerAccountResponse:
    raw_taluk = row.get("default_taluk_id")
    valid_taluk: Optional[TalukId] = None
    if raw_taluk:
        try:
            valid_taluk = _TALUK_ADAPTER.validate_python(normalize_taluk_id(str(raw_taluk)))
        except ValidationError:
            valid_taluk = None

    lang_val = "kn" if str(row.get("preferred_lang") or "en") == "kn" else "en"
    onboarding_flag = row.get("onboarding_completed")
    if onboarding_flag is None:
        onboarding_flag = valid_taluk is not None

    return FarmerAccountResponse(
        id=str(row.get("id") or current_user.id),
        email=row.get("email") or current_user.email,
        full_name=str(row.get("full_name") or current_user.full_name or "Gadag Farmer"),
        phone=row.get("phone") or current_user.phone,
        avatar_url=row.get("avatar_url") or current_user.avatar_url,
        auth_provider=str(row.get("auth_provider") or current_user.auth_provider or "email"),
        default_taluk_id=valid_taluk,
        preferred_lang=lang_val,
        onboarding_completed=bool(onboarding_flag),
        created_at=str(row["created_at"]) if row.get("created_at") else None,
        updated_at=str(row["updated_at"]) if row.get("updated_at") else None,
    )


@router.get("/me", response_model=FarmerAccountResponse)
def get_my_account(
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Client = Depends(get_db),
) -> FarmerAccountResponse:
    row = _ensure_farmer_account_row(db, current_user)
    return _row_to_response(row, current_user)


@router.patch("/me", response_model=FarmerAccountResponse)
def update_my_account(
    payload: FarmerAccountUpdateRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Client = Depends(get_db),
) -> FarmerAccountResponse:
    existing = _ensure_farmer_account_row(db, current_user)

    updates: dict[str, Any] = {}
    if payload.full_name is not None:
        clean_name = payload.full_name.strip()
        if not clean_name:
            raise HTTPException(status_code=422, detail="full_name cannot be blank.")
        updates["full_name"] = clean_name

    if payload.phone is not None:
        clean_phone = payload.phone.strip()
        updates["phone"] = clean_phone or None

    if payload.preferred_lang is not None:
        updates["preferred_lang"] = payload.preferred_lang

    if payload.default_taluk_id is not None:
        raw_taluk = payload.default_taluk_id.strip()
        if not raw_taluk:
            raise HTTPException(status_code=422, detail="default_taluk_id cannot be empty.")
        try:
            valid_taluk: TalukId = _TALUK_ADAPTER.validate_python(normalize_taluk_id(raw_taluk))
        except ValidationError:
            raise HTTPException(
                status_code=422,
                detail=(
                    f"Invalid default_taluk_id '{payload.default_taluk_id}'. Must be one of Gadag District's "
                    "7 taluks: gadag, rona, nargund, shirahatti, mundaragi, gajendragad, lakshmeshwar."
                ),
            )
        fetch_taluk_by_id(db, valid_taluk)
        updates["default_taluk_id"] = valid_taluk
        updates["onboarding_completed"] = True

    # Sync missing Google OAuth metadata if absent on pre-existing profile row
    if not existing.get("avatar_url") and current_user.avatar_url:
        updates["avatar_url"] = current_user.avatar_url
    if not existing.get("auth_provider") and current_user.auth_provider:
        updates["auth_provider"] = current_user.auth_provider

    if not updates:
        return _row_to_response(existing, current_user)

    upd_res = (
        db.table("farmer_accounts")
        .update(updates)
        .eq("id", current_user.id)
        .execute()
    )
    updated_rows = upd_res.data or []
    merged = updated_rows[0] if updated_rows else {**existing, **updates}
    return _row_to_response(merged, current_user)
