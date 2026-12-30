"""Automated tests for KadaleKendra Farmer Help Desk (ರೈತ ಸಹಾಯ ಕೇಂದ್ರ)."""

from __future__ import annotations

from datetime import date, timedelta
from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_helpdesk_home_kvk_hulkoti_and_categories() -> None:
    resp = client.get("/api/helpdesk/home?taluk_id=gadag")
    assert resp.status_code == 200
    data = resp.json()
    kvk = data["primary_institution"]
    assert kvk["id"] == "kvk_hulkoti"
    assert kvk["phone"] == "+91 9480552339"
    assert kvk["email"] == "kvkhulkoti@gmail.com"
    assert len(data["categories"]) == 6


def test_query_submission_approval_and_external_email_status() -> None:
    # Reject internal submission without explicit farmer approval
    bad = client.post(
        "/api/helpdesk/queries",
        json={
            "category_id": "soil",
            "subtopic": "Soil testing",
            "farmer_name": "Basavaraj",
            "taluk_id": "gadag",
            "subject": "Soil pH check",
            "description": "Need advice on pH 8.1",
            "submission_mode": "internal",
            "farmer_approved_share": False,
        },
    )
    assert bad.status_code == 400

    # External email draft must NOT be marked as Submitted/Delivered
    ext = client.post(
        "/api/helpdesk/queries",
        json={
            "category_id": "soil",
            "subtopic": "Nutrient deficiencies",
            "farmer_name": "Basavaraj",
            "taluk_id": "rona",
            "subject": "Zn deficiency",
            "description": "Yellowing at 25 DAS",
            "submission_mode": "external_email_draft",
            "farmer_approved_share": True,
        },
    )
    assert ext.status_code == 200
    assert ext.json()["status"] == "External Email Prepared"

    # Internal submission + follow-up status transition
    ok = client.post(
        "/api/helpdesk/queries",
        json={
            "category_id": "pest_disease",
            "subtopic": "Pod borer",
            "farmer_name": "Mallikarjun",
            "taluk_id": "nargund",
            "subject": "Pod damage",
            "description": "Seeing holes in young pods",
            "submission_mode": "internal",
            "farmer_approved_share": True,
        },
    )
    assert ok.status_code == 200
    qid = ok.json()["id"]
    assert ok.json()["recommended_specialist"]["specialist_role"] == "Entomologist"

    fu = client.post(
        f"/api/helpdesk/queries/{qid}/followup",
        json={"author_name": "KVK Reviewer", "author_role": "expert", "message": "Inspect 5 plants/row."},
    )
    assert fu.status_code == 200
    assert fu.json()["status"] == "Expert Responded"


def test_alerts_honest_empty_and_verified_publish_expiry() -> None:
    empty_resp = client.get("/api/helpdesk/alerts?taluk_id=gadag")
    assert empty_resp.status_code == 200
    assert empty_resp.json()["alerts"] == []
    assert "No verified active" in empty_resp.json()["availability_message_en"]

    today = date.today()
    pub = client.post(
        "/api/helpdesk/alerts",
        json={
            "pest_or_disease": "Helicoverpa Pod Borer",
            "affected_taluks": ["gadag"],
            "symptoms": "Circular holes on pods",
            "risk_level": "ORANGE",
            "recommended_action": "Install pheromone traps (5/acre) and consult KVK Hulkoti.",
            "expert_contact": "KVK Hulkoti (+91 9480552339)",
            "official_source": "KVK Hulkoti Bulletin",
            "publication_date": today.isoformat(),
            "expiry_date": (today + timedelta(days=5)).isoformat(),
        },
    )
    assert pub.status_code == 200

    active_resp = client.get("/api/helpdesk/alerts?taluk_id=gadag")
    assert len(active_resp.json()["alerts"]) == 1


def test_community_pest_report_duplicate_and_review_workflow() -> None:
    payload = {
        "taluk_id": "shirahatti",
        "crop_stage": "Flowering",
        "symptoms": "Sudden wilting in patches",
        "first_observed_date": "2026-12-30",
        "description": "Observed in 1 acre patch after rain",
        "reporter_approved_privacy": True,
    }
    r1 = client.post("/api/helpdesk/pest-reports", json=payload)
    assert r1.status_code == 200
    rid = r1.json()["id"]

    # Duplicate prevention
    r_dup = client.post("/api/helpdesk/pest-reports", json=payload)
    assert r_dup.status_code == 409

    # Expert verification
    rev = client.patch(
        f"/api/helpdesk/admin/pest-reports/{rid}/review",
        json={"verification_stage": "Verified Incident", "expert_note": "Confirmed Fusarium wilt"},
    )
    assert rev.status_code == 200
    assert rev.json()["verification_stage"] == "Verified Incident"
