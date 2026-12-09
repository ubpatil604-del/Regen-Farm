"""Health check endpoint verifying FastAPI, dataset loader, and Supabase connectivity."""

from __future__ import annotations

from datetime import datetime, timezone
from fastapi import APIRouter, Request

from app.db import SupabaseNotConfiguredError, get_db, get_supabase_client
from app.schemas.overview import HealthResponse
from app.services.dataset_loader import get_dataset_context

router = APIRouter(prefix="/api", tags=["health"])


@router.get("/health", response_model=HealthResponse)
def health_check(request: Request) -> HealthResponse:
    ctx = get_dataset_context()
    supabase_connected = False
    supabase_detail = "ok"

    try:
        db_override = request.app.dependency_overrides.get(get_db)
        db = db_override() if db_override is not None else get_supabase_client()
        res = db.table("taluks").select("id", count="exact").limit(1).execute()
        count = res.count if res.count is not None else len(res.data or [])
        supabase_connected = True
        supabase_detail = f"Connected (public.taluks reachable, sample_count={count})"
    except SupabaseNotConfiguredError as exc:
        supabase_detail = str(exc)
    except Exception as exc:
        supabase_detail = f"Supabase query failed: {exc}"

    return HealthResponse(
        status="ok" if supabase_connected else "degraded",
        dataset_mode=ctx.mode,
        vision_model_loaded=ctx.vision_model_loaded,
        vision_model_name=ctx.vision_model_name,
        supabase_connected=supabase_connected,
        supabase_detail=supabase_detail,
        timestamp=datetime.now(timezone.utc).isoformat(),
    )
