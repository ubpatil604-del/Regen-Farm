"""Disease scan endpoint uploading leaf image to Supabase Storage and persisting leaf_scans."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Optional
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from pydantic import TypeAdapter, ValidationError
from supabase import Client

from app.config import get_settings
from app.db import get_db
from app.schemas.common import TalukId, normalize_taluk_id
from app.schemas.disease import (
    CaptureSource,
    LeafScanHistoryRow,
    LeafScanResponse,
)
from app.schemas.translate import SupportedLang
from app.services.dataset_loader import get_dataset_context
from app.services.leaf_classifier import analyze_leaf_image
from app.services.supabase_repo import fetch_taluk_by_id
from app.services.translator import localize_leaf_response

router = APIRouter(prefix="/api/disease", tags=["disease"])
_TALUK_ADAPTER = TypeAdapter(TalukId)
_CAPTURE_SOURCE_ADAPTER = TypeAdapter(CaptureSource)
# Allow up to 15 MB uploads directly on FastAPI (frontend compacts >3.5 MB files before Vercel edge upload).
MAX_LEAF_UPLOAD_BYTES = 15 * 1024 * 1024

_CONTENT_TYPE_EXT = {
    "image/jpeg": "jpg",
    "image/jpg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
}


def _extract_public_url(raw: object) -> str:
    if isinstance(raw, str):
        return raw
    if isinstance(raw, dict):
        return str(raw.get("publicUrl") or raw.get("public_url") or "")
    return str(raw)


def _insert_leaf_scan_resilient(
    db: Client,
    full_payload: dict[str, object],
    core_payload: dict[str, object],
) -> list[dict]:
    """Persist full Phase 5B columns, falling back to core columns if DB migration 002 is pending."""
    try:
        res = db.table("leaf_scans").insert(full_payload).execute()
        return res.data or []
    except Exception as exc:
        msg = str(exc).lower()
        if any(
            token in msg
            for token in ("pgrst204", "42703", "does not exist", "schema cache", "column")
        ):
            res = db.table("leaf_scans").insert(core_payload).execute()
            return res.data or []
        raise


@router.post("/analyze", response_model=LeafScanResponse)
async def analyze_leaf_scan(
    file: UploadFile = File(...),
    taluk_id: str = Form(...),
    capture_source: str = Form(default="upload"),
    lang: SupportedLang = Query(default="en", description="Response language: 'en' or 'kn'"),
    db: Client = Depends(get_db),
) -> LeafScanResponse:
    try:
        valid_taluk: TalukId = _TALUK_ADAPTER.validate_python(normalize_taluk_id(taluk_id))
    except ValidationError:
        raise HTTPException(
            status_code=422,
            detail=(
                f"Invalid taluk_id '{taluk_id}'. Must be one of Gadag District's 7 taluks: "
                "gadag, rona, nargund, shirahatti, mundaragi, gajendragad, lakshmeshwar."
            ),
        )

    try:
        valid_source: CaptureSource = _CAPTURE_SOURCE_ADAPTER.validate_python(
            (capture_source or "upload").strip().lower()
        )
    except ValidationError:
        raise HTTPException(
            status_code=422,
            detail="Invalid capture_source. Must be one of: camera, upload, sample.",
        )

    fetch_taluk_by_id(db, valid_taluk)

    image_bytes = await file.read(MAX_LEAF_UPLOAD_BYTES + 1)
    if not image_bytes:
        raise HTTPException(status_code=400, detail="Uploaded image file is empty.")
    if len(image_bytes) > MAX_LEAF_UPLOAD_BYTES:
        raise HTTPException(
            status_code=413,
            detail="Uploaded image exceeds the 15 MB maximum limit.",
        )

    content_type = (file.content_type or "image/jpeg").lower()
    if content_type not in ("image/jpeg", "image/jpg", "image/png"):
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file content type '{content_type}'. Upload a JPEG or PNG leaf image.",
        )

    ctx = get_dataset_context()
    try:
        analysis = analyze_leaf_image(
            image_bytes,
            model_path=ctx.model_path,
            content_type=content_type,
            settings=get_settings(),
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    now_iso = datetime.now(timezone.utc).isoformat()
    if not analysis.is_bengal_gram:
        rejected_resp = LeafScanResponse(
            scan_id=None,
            persisted=False,
            taluk_id=valid_taluk,
            capture_source=valid_source,
            image_url=None,
            is_bengal_gram=False,
            bengal_gram_confidence=analysis.bengal_gram_confidence,
            detected_subject=analysis.detected_subject,
            verification_reason=analysis.verification_reason,
            stage1_model=analysis.stage1_model,
            stage2_model=analysis.stage2_model,
            plant_part=analysis.plant_part,
            plant_part_confidence=analysis.plant_part_confidence,
            plant_part_probabilities=dict(analysis.plant_part_probabilities or {}),
            predicted_class=analysis.predicted_class,
            confidence=analysis.confidence,
            confidence_bounds=analysis.confidence_bounds,
            green_pct=analysis.green_pct,
            chlorosis_pct=analysis.chlorosis_pct,
            necrosis_pct=analysis.necrosis_pct,
            inference_mode=analysis.inference_mode,
            limitations=analysis.limitations,
            recommended_actions=analysis.recommended_actions,
            disease_info=analysis.disease_info,
            xai=None,
            organic_protocol=None,
            kvk_referral_recommended=False,
            created_at=now_iso,
        )
        return localize_leaf_response(rejected_resp, lang=lang, settings=get_settings())

    ext = _CONTENT_TYPE_EXT.get(content_type, "png")
    scan_hex = uuid.uuid4().hex
    date_tag = datetime.now(timezone.utc).strftime("%Y%m%d")
    object_path = f"scans/{valid_taluk}/{date_tag}_{scan_hex}.{ext}"
    bucket_name = get_settings().supabase_storage_bucket

    storage_bucket = db.storage.from_(bucket_name)
    storage_bucket.upload(
        path=object_path,
        file=image_bytes,
        file_options={"content-type": content_type},
    )
    public_url = _extract_public_url(storage_bucket.get_public_url(object_path))

    heatmap_url: Optional[str] = None
    if analysis.xai_result is not None and analysis.xai_result.heatmap_png_bytes:
        heatmap_path = f"heatmaps/{valid_taluk}/{date_tag}_{scan_hex}.png"
        try:
            storage_bucket.upload(
                path=heatmap_path,
                file=analysis.xai_result.heatmap_png_bytes,
                file_options={"content-type": "image/png"},
            )
            heatmap_url = _extract_public_url(storage_bucket.get_public_url(heatmap_path))
        except Exception:
            heatmap_url = None

    core_insert = {
        "taluk_id": valid_taluk,
        "image_url": public_url,
        "predicted_class": analysis.predicted_class,
        "confidence": analysis.confidence,
        "green_pct": analysis.green_pct,
        "chlorosis_pct": analysis.chlorosis_pct,
        "necrosis_pct": analysis.necrosis_pct,
        "recommended_actions": analysis.recommended_actions,
    }
    full_insert = {
        **core_insert,
        "capture_source": valid_source,
        "heatmap_url": heatmap_url,
        "xai_method": analysis.xai_result.method if analysis.xai_result else None,
        "xai_explanation_en": analysis.xai_result.explanation_en if analysis.xai_result else None,
        "xai_explanation_kn": analysis.xai_result.explanation_kn if analysis.xai_result else None,
        "attention_regions": analysis.xai_result.attention_regions if analysis.xai_result else [],
        "organic_protocol": (
            analysis.organic_protocol_en.model_dump() if analysis.organic_protocol_en else {}
        ),
    }

    scan_rows = _insert_leaf_scan_resilient(db, full_insert, core_insert)
    if not scan_rows:
        raise HTTPException(status_code=500, detail="Failed to persist leaf_scan to Supabase.")

    row = scan_rows[0]
    xai_payload = (
        analysis.xai_result.to_schema(lang=lang, heatmap_url=heatmap_url)
        if analysis.xai_result
        else None
    )
    organic_payload = (
        analysis.organic_protocol_kn if lang == "kn" else analysis.organic_protocol_en
    )
    accepted_resp = LeafScanResponse(
        scan_id=str(row["id"]),
        persisted=True,
        taluk_id=valid_taluk,
        capture_source=valid_source,
        image_url=public_url,
        is_bengal_gram=True,
        bengal_gram_confidence=analysis.bengal_gram_confidence,
        detected_subject=analysis.detected_subject,
        verification_reason=analysis.verification_reason,
        stage1_model=analysis.stage1_model,
        stage2_model=analysis.stage2_model,
        plant_part=analysis.plant_part,
        plant_part_confidence=analysis.plant_part_confidence,
        plant_part_probabilities=dict(analysis.plant_part_probabilities or {}),
        predicted_class=analysis.predicted_class,
        confidence=analysis.confidence,
        confidence_bounds=analysis.confidence_bounds,
        green_pct=analysis.green_pct,
        chlorosis_pct=analysis.chlorosis_pct,
        necrosis_pct=analysis.necrosis_pct,
        inference_mode=analysis.inference_mode,
        limitations=analysis.limitations,
        recommended_actions=analysis.recommended_actions,
        disease_info=analysis.disease_info,
        xai=xai_payload,
        organic_protocol=organic_payload,
        kvk_referral_recommended=analysis.kvk_referral_recommended,
        created_at=str(row.get("created_at") or now_iso),
    )
    return localize_leaf_response(
        accepted_resp,
        lang=lang,
        settings=get_settings(),
        prelocalized_xai_and_organic=True,
    )


@router.get("/scans", response_model=list[LeafScanHistoryRow])
def list_leaf_scans(
    taluk_id: Optional[str] = Query(default=None),
    limit: int = Query(default=20, ge=1, le=100),
    db: Client = Depends(get_db),
) -> list[LeafScanHistoryRow]:
    query = db.table("leaf_scans").select("*").order("created_at", desc=True).limit(limit)
    if taluk_id:
        try:
            valid_taluk = _TALUK_ADAPTER.validate_python(normalize_taluk_id(taluk_id))
        except ValidationError:
            raise HTTPException(
                status_code=422,
                detail=f"Invalid taluk_id filter '{taluk_id}'.",
            )
        query = query.eq("taluk_id", valid_taluk)

    res = query.execute()
    rows = res.data or []
    return [LeafScanHistoryRow.model_validate(r) for r in rows]
