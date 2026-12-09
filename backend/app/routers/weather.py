"""Live taluk weather & agronomic risk signals endpoint."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from supabase import Client

from app.config import get_settings
from app.db import get_db
from app.schemas.translate import SupportedLang
from app.schemas.weather import TalukWeatherSummary
from app.services.supabase_repo import fetch_taluk_by_id, parse_taluk_or_422
from app.services.translator import localize_weather
from app.services.weather_service import get_taluk_weather

router = APIRouter(prefix="/api", tags=["weather"])


@router.get("/weather", response_model=TalukWeatherSummary)
def get_weather(
    taluk: str = Query(default="gadag", description="Gadag District taluk ID or name"),
    lang: SupportedLang = Query(default="en", description="Response language: 'en' or 'kn'"),
    db: Client = Depends(get_db),
) -> TalukWeatherSummary:
    taluk_id = parse_taluk_or_422(taluk)
    taluk_record = fetch_taluk_by_id(db, taluk_id)
    summary = get_taluk_weather(taluk_record, settings=get_settings())
    return localize_weather(summary, lang=lang, settings=get_settings())
