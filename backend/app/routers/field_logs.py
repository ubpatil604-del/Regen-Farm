"""Field logs CRUD and streaming CSV export endpoints."""

from __future__ import annotations

import csv
import io
from datetime import datetime, timezone
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import StreamingResponse
from pydantic import TypeAdapter, ValidationError
from supabase import Client

from app.db import get_db
from app.schemas.common import BengalGramVariety, TalukId, normalize_taluk_id
from app.schemas.field_logs import FieldLogCreate, FieldLogRecord
from app.services.supabase_repo import fetch_taluk_by_id

router = APIRouter(prefix="/api/field-logs", tags=["field-logs"])
_TALUK_ADAPTER = TypeAdapter(TalukId)


def _query_field_logs(
    db: Client,
    taluk_id: Optional[str] = None,
    variety: Optional[BengalGramVariety] = None,
    advisory_followed: Optional[bool] = None,
) -> list[FieldLogRecord]:
    query = db.table("field_logs").select("*").order("created_at", desc=True)

    if taluk_id:
        try:
            valid_taluk = _TALUK_ADAPTER.validate_python(normalize_taluk_id(taluk_id))
        except ValidationError:
            raise HTTPException(
                status_code=422,
                detail=f"Invalid taluk_id filter '{taluk_id}'.",
            )
        query = query.eq("taluk_id", valid_taluk)

    if variety:
        query = query.eq("variety", variety)
    if advisory_followed is not None:
        query = query.eq("advisory_followed", advisory_followed)

    res = query.execute()
    rows = res.data or []
    return [FieldLogRecord.model_validate(r) for r in rows]


@router.get("", response_model=list[FieldLogRecord])
def list_field_logs(
    taluk_id: Optional[str] = Query(default=None),
    variety: Optional[BengalGramVariety] = Query(default=None),
    advisory_followed: Optional[bool] = Query(default=None),
    db: Client = Depends(get_db),
) -> list[FieldLogRecord]:
    return _query_field_logs(
        db,
        taluk_id=taluk_id,
        variety=variety,
        advisory_followed=advisory_followed,
    )


@router.post("", response_model=FieldLogRecord, status_code=status.HTTP_201_CREATED)
def create_field_log(
    payload: FieldLogCreate,
    db: Client = Depends(get_db),
) -> FieldLogRecord:
    fetch_taluk_by_id(db, payload.taluk_id)

    insert_data = {
        "taluk_id": payload.taluk_id,
        "variety": payload.variety,
        "advisory_followed": payload.advisory_followed,
        "observed_outcome": payload.observed_outcome,
        "yield_qtl_per_acre": payload.yield_qtl_per_acre,
        "notes": payload.notes,
        "input_mode": payload.input_mode,
        "spoken_transcript": payload.spoken_transcript,
    }
    try:
        res = db.table("field_logs").insert(insert_data).execute()
    except Exception as exc:
        msg = str(exc).lower()
        if any(tok in msg for tok in ("pgrst204", "42703", "schema cache", "column")):
            core_data = {
                k: v
                for k, v in insert_data.items()
                if k not in ("input_mode", "spoken_transcript")
            }
            res = db.table("field_logs").insert(core_data).execute()
        else:
            raise
    rows = res.data or []
    if not rows:
        raise HTTPException(status_code=500, detail="Failed to insert field_log into Supabase.")

    row = dict(rows[0])
    if not row.get("created_at"):
        row["created_at"] = datetime.now(timezone.utc).isoformat()
    return FieldLogRecord.model_validate(row)


@router.get("/export.csv")
def export_field_logs_csv(
    taluk_id: Optional[str] = Query(default=None),
    variety: Optional[BengalGramVariety] = Query(default=None),
    advisory_followed: Optional[bool] = Query(default=None),
    db: Client = Depends(get_db),
) -> StreamingResponse:
    records = _query_field_logs(
        db,
        taluk_id=taluk_id,
        variety=variety,
        advisory_followed=advisory_followed,
    )

    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(
        [
            "id",
            "taluk_id",
            "variety",
            "advisory_followed",
            "observed_outcome",
            "yield_qtl_per_acre",
            "notes",
            "created_at",
        ]
    )
    for rec in records:
        writer.writerow(
            [
                rec.id,
                rec.taluk_id,
                rec.variety,
                rec.advisory_followed,
                rec.observed_outcome,
                rec.yield_qtl_per_acre if rec.yield_qtl_per_acre is not None else "",
                rec.notes or "",
                rec.created_at,
            ]
        )

    buffer.seek(0)
    return StreamingResponse(
        iter([buffer.getvalue()]),
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": 'attachment; filename="gadag_bengalgram_field_logs.csv"'
        },
    )
