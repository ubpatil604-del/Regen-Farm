"""Voice I/O dialect intent parsing, speech formatting, and auth endpoint tests."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from app.db import get_db
from app.main import create_app
from app.services.voice_service import format_for_speech, parse_farmer_intent
from tests.test_auth import FakeAuthSupabaseClient, _FakeAuthUserObj, _ensure_fake_table_upsert


@pytest.fixture()
def voice_client() -> tuple[TestClient, FakeAuthSupabaseClient]:
    _ensure_fake_table_upsert()
    farmer_user = _FakeAuthUserObj(
        id="00000000-0000-0000-0000-000000000202",
        email="mallikarjun.rona@example.com",
        user_metadata={"full_name": "Mallikarjun Rona", "default_taluk_id": "rona"},
        app_metadata={"provider": "email"},
    )
    fake_db = FakeAuthSupabaseClient({"valid-farmer-jwt": farmer_user})
    fake_db.tables["voice_sessions"] = []

    application = create_app()
    application.dependency_overrides[get_db] = lambda: fake_db
    with TestClient(application) as tc:
        yield tc, fake_db
    application.dependency_overrides.clear()


def test_parse_gadag_kannada_apmc_intent() -> None:
    res = parse_farmer_intent("Rona mandiyalli kadale bele eshtu", lang="kn", active_taluk="gadag")
    assert res["intent"] == "check_apmc"
    assert res["entities"]["taluk"] == "rona"
    assert res["entities"]["apmc_name"] == "Rona"
    assert res["confidence"] >= 0.80

    kn_res = parse_farmer_intent("ರೋಣ ಮಂಡಿಯಲ್ಲಿ ಕಡಲೆ ಬೆಲೆ ಎಷ್ಟು", lang="kn", active_taluk="gadag")
    assert kn_res["intent"] == "check_apmc"
    assert kn_res["entities"]["taluk"] == "rona"


def test_parse_disease_camera_and_log_confirmation() -> None:
    cam_kn = parse_farmer_intent("ಎಲೆ ಕ್ಯಾಮೆರಾ ತೆರೆಯಿರಿ", lang="kn", active_taluk="gadag")
    assert cam_kn["intent"] == "open_disease_camera"
    assert cam_kn["open_camera"] is True
    assert cam_kn["target_route"] == "/app/disease"

    cam_en = parse_farmer_intent("Open leaf camera", lang="en", active_taluk="gadag")
    assert cam_en["intent"] == "open_disease_camera"
    assert cam_en["open_camera"] is True

    note_res = parse_farmer_intent("Bale 5.5 quintal bandide baredukolli", lang="kn", active_taluk="rona")
    assert note_res["intent"] == "log_field_note"
    assert note_res["needs_confirmation"] is True


def test_parse_full_workflow_weather_overview_and_assistant() -> None:
    weather_res = parse_farmer_intent("Weather", lang="en", active_taluk="gadag")
    assert weather_res["intent"] == "check_weather"
    assert weather_res["target_route"] == "/app/overview"

    overview_res = parse_farmer_intent("Switch to Rona overview", lang="en", active_taluk="gadag")
    assert overview_res["intent"] == "open_overview"
    assert overview_res["entities"]["taluk"] == "rona"
    assert overview_res["target_route"] == "/app/overview"

    logs_res = parse_farmer_intent("Open field logs", lang="en", active_taluk="gadag")
    assert logs_res["intent"] == "log_field_note"
    assert logs_res["target_route"] == "/app/logs"
    assert logs_res["needs_confirmation"] is False

    doubt_res = parse_farmer_intent("Why are lower leaves turning yellow?", lang="en", active_taluk="gadag")
    assert doubt_res["intent"] == "ask_assistant"
    assert doubt_res["target_route"].startswith("/app/assistant?q=")


def test_format_for_speech_strips_symbols_and_expands_units() -> None:
    raw_en = "**Gadag APMC** modal rate is ₹6,140/qtl. Apply *Trichoderma* at 5 g/L."
    spoken_en = format_for_speech(raw_en, "en")
    for bad in ("₹", "/", "*"):
        assert bad not in spoken_en
    assert "six thousand one hundred forty rupees per quintal" in spoken_en.lower()
    assert "five grams per litre" in spoken_en.lower()

    raw_kn = "• ರೋಣ APMC ದರ **₹6,140/qtl**. ಟ್ರೈಕೋಡರ್ಮಾ 5 g/L ಬಳಸಿ."
    spoken_kn = format_for_speech(raw_kn, "kn")
    for bad in ("₹", "/", "*", "•"):
        assert bad not in spoken_kn
    assert "ರೂಪಾಯಿ" in spoken_kn
    assert "ಗ್ರಾಂ" in spoken_kn


def test_voice_routes_enforce_401_without_jwt(voice_client: tuple[TestClient, FakeAuthSupabaseClient]) -> None:
    tc, _ = voice_client
    for path, body in (
        ("/api/voice/command", {"transcript": "Gadag rate", "lang": "en", "active_taluk": "gadag"}),
        ("/api/voice/speak", {"text": "Hello farmer", "lang": "en", "slow": False}),
        ("/api/voice/confirm", {"confirmed": True, "save_as_field_log": False}),
    ):
        resp = tc.post(path, json=body)
        assert resp.status_code == 401


def test_voice_command_and_confirm_saves_voice_field_log(
    voice_client: tuple[TestClient, FakeAuthSupabaseClient],
) -> None:
    tc, fake_db = voice_client
    headers = {"Authorization": "Bearer valid-farmer-jwt"}

    cmd_resp = tc.post(
        "/api/voice/command",
        headers=headers,
        json={
            "transcript": "Rona mandiyalli kadale bele eshtu",
            "lang": "kn",
            "active_taluk": "gadag",
        },
    )
    assert cmd_resp.status_code == 200
    cmd_data = cmd_resp.json()
    assert cmd_data["intent"] == "check_apmc"
    assert cmd_data["entities"]["taluk"] == "rona"
    assert cmd_data["entities"]["apmc_name"] == "Rona"
    assert cmd_data["tts"]["mode"] == "client_tts"
    assert "₹" not in cmd_data["tts"]["text"]
    assert len(fake_db.tables["voice_sessions"]) == 1

    # Confirm logging a dictated voice field note
    confirm_resp = tc.post(
        "/api/voice/confirm",
        headers=headers,
        json={
            "session_id": cmd_data["session_id"],
            "confirmed": True,
            "save_as_field_log": True,
            "note_payload": {
                "taluk_id": "rona",
                "variety": "JG-11",
                "advisory_followed": True,
                "observed_outcome": "Good flowering after Trichoderma drench",
                "spoken_transcript": "Rona plot flowering good baredukolli",
            },
        },
    )
    assert confirm_resp.status_code == 200
    conf_data = confirm_resp.json()
    assert conf_data["confirmed"] is True
    assert conf_data["saved_field_log"] is not None
    assert conf_data["saved_field_log"]["input_mode"] == "voice"
    assert conf_data["saved_field_log"]["spoken_transcript"] == "Rona plot flowering good baredukolli"
    assert fake_db.tables["voice_sessions"][0]["confirmed_by_user"] is True
