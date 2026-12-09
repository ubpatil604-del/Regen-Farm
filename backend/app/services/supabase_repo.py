"""Shared Supabase repository query helpers for Gadag Bengal Gram tables."""

from __future__ import annotations

from typing import Any, Optional
from fastapi import HTTPException
from pydantic import TypeAdapter, ValidationError
from supabase import Client

from app.schemas.common import APMCName, BengalGramVariety, TalukId, TalukInfo, normalize_taluk_id

_TALUK_ID_ADAPTER = TypeAdapter(TalukId)


def parse_taluk_or_422(taluk: str) -> TalukId:
    """Validate a Gadag taluk query parameter against the District domain lock."""
    try:
        return _TALUK_ID_ADAPTER.validate_python(normalize_taluk_id(taluk))
    except ValidationError:
        raise HTTPException(
            status_code=422,
            detail=(
                f"Taluk '{taluk}' is outside the Gadag District domain lock. "
                "Allowed taluks: gadag, rona, nargund, shirahatti, mundaragi, gajendragad, lakshmeshwar."
            ),
        )


def fetch_all_taluks(db: Client) -> list[TalukInfo]:
    res = db.table("taluks").select("*").order("name_en").execute()
    rows = res.data or []
    return [TalukInfo.model_validate(row) for row in rows]


def fetch_taluk_by_id(db: Client, taluk_id: TalukId) -> TalukInfo:
    res = db.table("taluks").select("*").eq("id", taluk_id).limit(1).execute()
    rows = res.data or []
    if not rows:
        raise HTTPException(
            status_code=404,
            detail=f"Taluk '{taluk_id}' not found in public.taluks. Ensure seed_gadag.sql has been executed.",
        )
    return TalukInfo.model_validate(rows[0])


def fetch_latest_apmc_price(
    db: Client,
    apmc_name: APMCName,
    variety: BengalGramVariety = "JG-11",
) -> Optional[dict[str, Any]]:
    res = (
        db.table("apmc_prices")
        .select("*")
        .eq("apmc_name", apmc_name)
        .eq("variety", variety)
        .order("recorded_date", desc=True)
        .limit(1)
        .execute()
    )
    rows = res.data or []
    return rows[0] if rows else None
