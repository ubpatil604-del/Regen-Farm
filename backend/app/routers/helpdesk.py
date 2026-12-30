"""Farmer Help Desk (ರೈತ ಸಹಾಯ ಕೇಂದ್ರ) API router."""

from __future__ import annotations

import uuid
from datetime import date, datetime, timezone
from typing import Any, Optional

from fastapi import APIRouter, HTTPException, Query

from app.schemas.helpdesk import (
    AdminAssignRequest,
    AlertPublishRequest,
    AlertSubscriptionRequest,
    PestReportCreateRequest,
    PestReviewRequest,
    QueryCreateRequest,
    QueryFollowUpRequest,
)
from app.services.helpdesk_service import (
    HELP_CATEGORIES,
    KVK_HULKOTI_INSTITUTION,
    NEARBY_INSTITUTIONS,
    recommend_specialist,
)

router = APIRouter(prefix="/api/helpdesk", tags=["Farmer Help Desk"])

# Clean in-memory stores for local/offline mode (no dummy/fabricated records seeded)
_QUERIES: list[dict[str, Any]] = []
_PEST_REPORTS: list[dict[str, Any]] = []
_REGIONAL_ALERTS: list[dict[str, Any]] = []
_SUBSCRIPTIONS: dict[str, dict[str, Any]] = {}


def _is_alert_active(alert: dict[str, Any]) -> bool:
    if not alert.get("active", True):
        return False
    exp = alert.get("expiry_date")
    if not exp:
        return True
    try:
        return date.fromisoformat(str(exp)[:10]) >= date.today()
    except ValueError:
        return True


@router.get("/home")
def get_helpdesk_home(taluk_id: str = Query(default="gadag")) -> dict[str, Any]:
    """Return Help Desk home metadata: KVK Hulkoti primary, categories, institutions, and active alert count."""
    active_alerts = [
        a
        for a in _REGIONAL_ALERTS
        if _is_alert_active(a) and taluk_id in a.get("affected_taluks", [])
    ]
    return {
        "primary_institution": KVK_HULKOTI_INSTITUTION,
        "nearby_institutions": NEARBY_INSTITUTIONS,
        "categories": HELP_CATEGORIES,
        "active_alerts_count": len(active_alerts),
        "queries_count": len(_QUERIES),
    }


@router.post("/queries")
def create_farmer_query(req: QueryCreateRequest) -> dict[str, Any]:
    """Create a Draft, External Email Draft, or Submitted internal query with explicit approval."""
    if req.submission_mode == "internal" and not req.farmer_approved_share:
        raise HTTPException(
            status_code=400,
            detail="Explicit farmer approval is required before submitting farm details.",
        )

    rec = recommend_specialist(req.category_id, req.subtopic)
    query_id = f"KKQ-{uuid.uuid4().hex[:8].upper()}"
    now = datetime.now(timezone.utc).isoformat()

    if req.submission_mode == "draft":
        status = "Draft"
    elif req.submission_mode == "external_email_draft":
        # Never mark as delivered simply because an email app or dialer was opened
        status = "External Email Prepared"
    else:
        status = "Submitted"

    summary_lines = [
        f"Query ID: {query_id}",
        f"Farmer: {req.farmer_name} | Taluk: {req.taluk_id.title()}"
        + (f" | Village: {req.village}" if req.village else ""),
        f"Crop: Bengal Gram ({req.crop_variety})"
        + (f", Age: {req.crop_age_days} DAS" if req.crop_age_days is not None else "")
        + (f", Area: {req.land_area_acres} acres" if req.land_area_acres is not None else "")
        + f", Irrigation: {req.irrigation_type}",
        f"Category: {req.category_id} — {req.subtopic}",
        f"Recommended Specialist: {rec['specialist_role']} ({rec['institution_name']})",
        f"Problem: {req.description}",
    ]
    if req.attached_summary:
        summary_lines.append(f"Attached Telemetry/Report: {req.attached_summary}")

    record = {
        "id": query_id,
        "created_at": now,
        "updated_at": now,
        "category_id": req.category_id,
        "subtopic": req.subtopic,
        "farmer_name": req.farmer_name,
        "village": req.village,
        "taluk_id": req.taluk_id,
        "crop_variety": req.crop_variety,
        "crop_age_days": req.crop_age_days,
        "land_area_acres": req.land_area_acres,
        "irrigation_type": req.irrigation_type,
        "lang": req.lang,
        "subject": req.subject,
        "description": req.description,
        "attached_summary": req.attached_summary,
        "attachment_names": req.attachment_names,
        "consultation_summary": "\n".join(summary_lines),
        "status": status,
        "submission_mode": req.submission_mode,
        "recommended_specialist": rec,
        "assigned_institution": rec["institution_name"] if status == "Submitted" else None,
        "assigned_specialist": rec["specialist_role"] if status == "Submitted" else None,
        "farmer_approved_share": req.farmer_approved_share,
        "responses": [],
        "history": [
            {
                "timestamp": now,
                "status": status,
                "note": (
                    "External email draft prepared (not automatically marked delivered)."
                    if status == "External Email Prepared"
                    else f"Query {status.lower()} by farmer."
                ),
            }
        ],
    }
    _QUERIES.insert(0, record)
    del _QUERIES[100:]
    return record


@router.get("/queries")
def list_farmer_queries(status: Optional[str] = None) -> dict[str, Any]:
    """List farmer queries and consultation history."""
    rows = _QUERIES if not status else [q for q in _QUERIES if q["status"] == status]
    return {"queries": rows}


@router.post("/queries/{query_id}/followup")
def add_query_followup(query_id: str, req: QueryFollowUpRequest) -> dict[str, Any]:
    """Append a farmer follow-up or expert response and transition query status."""
    target = next((q for q in _QUERIES if q["id"] == query_id), None)
    if not target:
        raise HTTPException(status_code=404, detail="Query not found.")

    now = datetime.now(timezone.utc).isoformat()
    target["responses"].append(
        {
            "id": str(uuid.uuid4()),
            "created_at": now,
            "author_name": req.author_name,
            "author_role": req.author_role,
            "message": req.message,
        }
    )

    if req.next_status:
        target["status"] = req.next_status
    elif req.author_role in ("expert", "admin"):
        target["status"] = "Expert Responded"
    else:
        target["status"] = "Follow-up Required"

    target["updated_at"] = now
    target["history"].append(
        {
            "timestamp": now,
            "status": target["status"],
            "note": f"Message from {req.author_role} ({req.author_name}).",
        }
    )
    return target


@router.patch("/admin/queries/{query_id}/assign")
def admin_assign_query(query_id: str, req: AdminAssignRequest) -> dict[str, Any]:
    """Assign a query to an institution/specialist and update status."""
    target = next((q for q in _QUERIES if q["id"] == query_id), None)
    if not target:
        raise HTTPException(status_code=404, detail="Query not found.")

    now = datetime.now(timezone.utc).isoformat()
    target["assigned_institution"] = req.assigned_institution
    target["assigned_specialist"] = req.assigned_specialist
    target["status"] = req.status
    target["updated_at"] = now
    target["history"].append(
        {
            "timestamp": now,
            "status": req.status,
            "note": f"Assigned to {req.assigned_specialist} at {req.assigned_institution}.",
        }
    )
    return target


@router.get("/alerts")
def get_regional_alerts(taluk_id: Optional[str] = None) -> dict[str, Any]:
    """Return verified, non-expired agricultural alerts; never fabricate outbreaks."""
    active = [a for a in _REGIONAL_ALERTS if _is_alert_active(a)]
    if taluk_id:
        active = [a for a in active if taluk_id in a.get("affected_taluks", [])]

    return {
        "alerts": active,
        "availability_message_en": (
            "No verified active pest or disease alerts are currently published for this taluk."
            if not active
            else None
        ),
        "availability_message_kn": (
            "ಈ ತಾಲೂಕಿಗೆ ಪ್ರಸ್ತುತ ಯಾವುದೇ ಅಧಿಕೃತ ಕೀಟ ಅಥವಾ ರೋಗ ಎಚ್ಚರಿಕೆ ಪ್ರಕಟವಾಗಿಲ್ಲ."
            if not active
            else None
        ),
    }


@router.post("/alerts")
def publish_verified_alert(req: AlertPublishRequest) -> dict[str, Any]:
    """Publish a verified agricultural alert from an authorized source (Expert/Admin)."""
    alert_id = f"KKA-{uuid.uuid4().hex[:8].upper()}"
    entry = {
        "id": alert_id,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "pest_or_disease": req.pest_or_disease,
        "affected_crop": req.affected_crop,
        "affected_taluks": req.affected_taluks,
        "symptoms": req.symptoms,
        "risk_level": req.risk_level,
        "recommended_action": req.recommended_action,
        "expert_contact": req.expert_contact,
        "official_source": req.official_source,
        "publication_date": req.publication_date,
        "expiry_date": req.expiry_date,
        "advisory_kn": req.advisory_kn,
        "active": True,
    }
    _REGIONAL_ALERTS.insert(0, entry)
    return entry


@router.post("/alerts/subscribe")
def subscribe_taluk_alerts(req: AlertSubscriptionRequest) -> dict[str, Any]:
    """Save farmer notification preferences for a Gadag taluk."""
    _SUBSCRIPTIONS[req.taluk_id] = {
        "taluk_id": req.taluk_id,
        "in_app_enabled": req.in_app_enabled,
        "browser_enabled": req.browser_enabled,
        "preferred_lang": req.preferred_lang,
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }
    return _SUBSCRIPTIONS[req.taluk_id]


@router.get("/alerts/subscriptions")
def get_alert_subscriptions() -> dict[str, Any]:
    return {"subscriptions": list(_SUBSCRIPTIONS.values())}


@router.post("/pest-reports")
def submit_pest_report(req: PestReportCreateRequest) -> dict[str, Any]:
    """Submit a community pest/disease observation (anonymized; never auto-declares outbreak)."""
    if not req.reporter_approved_privacy:
        raise HTTPException(
            status_code=400,
            detail="Privacy confirmation is required to submit a community observation.",
        )

    # Duplicate report prevention (same taluk + observed date + symptoms)
    norm_sym = req.symptoms.strip().lower()
    dup = next(
        (
            r
            for r in _PEST_REPORTS
            if r["taluk_id"] == req.taluk_id
            and r["first_observed_date"] == req.first_observed_date
            and r["symptoms"].strip().lower() == norm_sym
        ),
        None,
    )
    if dup:
        raise HTTPException(
            status_code=409,
            detail="A matching observation for this taluk and date has already been logged.",
        )

    report_id = f"KKP-{uuid.uuid4().hex[:8].upper()}"
    initial_stage = (
        "Preliminary AI Screening"
        if req.preliminary_ai_screening
        else "Agricultural Expert Review"
    )

    similar_count = sum(
        1
        for r in _PEST_REPORTS
        if r["taluk_id"] == req.taluk_id and r["crop_stage"].lower() == req.crop_stage.lower()
    )
    review_trigger_note = (
        "Multiple similar reports in this taluk — flagged for KVK expert review (not an outbreak)."
        if similar_count >= 2
        else "Queued for agricultural expert verification."
    )

    entry = {
        "id": report_id,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "taluk_id": req.taluk_id,
        "village_general": req.village_general,
        "crop_stage": req.crop_stage,
        "symptoms": req.symptoms,
        "first_observed_date": req.first_observed_date,
        "affected_area_acres": req.affected_area_acres,
        "preliminary_ai_screening": req.preliminary_ai_screening,
        "description": req.description,
        "photo_attached": req.photo_attached,
        "verification_stage": initial_stage,
        "review_trigger_note": review_trigger_note,
        "expert_note": None,
    }
    _PEST_REPORTS.insert(0, entry)
    return entry


@router.get("/pest-reports")
def list_pest_reports(taluk_id: Optional[str] = None) -> dict[str, Any]:
    rows = (
        _PEST_REPORTS
        if not taluk_id
        else [r for r in _PEST_REPORTS if r["taluk_id"] == taluk_id]
    )
    return {"reports": rows}


@router.patch("/admin/pest-reports/{report_id}/review")
def admin_review_pest_report(report_id: str, req: PestReviewRequest) -> dict[str, Any]:
    """Expert/Admin verification of a community pest/disease report."""
    target = next((r for r in _PEST_REPORTS if r["id"] == report_id), None)
    if not target:
        raise HTTPException(status_code=404, detail="Pest report not found.")
    target["verification_stage"] = req.verification_stage
    target["expert_note"] = req.expert_note
    return target
