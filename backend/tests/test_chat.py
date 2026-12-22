"""Tests for Kadale Sathi bilingual grounded farmer chatbot."""

from __future__ import annotations

import re

import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.db import get_db
from app.main import create_app
from app.services.chat_service import generate_chat_turn
from tests.test_auth import FakeAuthSupabaseClient, _FakeAuthUserObj, _ensure_fake_table_upsert

_BANNED_JARGON_RE = re.compile(
    r"\b(ai|llm|chatbot|algorithm|rag|token|pipeline|prompt|confidence score)\b",
    re.IGNORECASE,
)


def _count_sentences(text: str) -> int:
    parts = [p.strip() for p in re.split(r"(?<=[.!?।])\s+", text.strip()) if p.strip()]
    return len(parts)


def _patch_fake_table_update() -> None:
    """Ensure FakeSupabase table query supports .update() and .order(..., desc=...) cleanly."""
    from tests.test_api import _FakeTableQuery

    if not hasattr(_FakeTableQuery, "update"):

        def _update(self: _FakeTableQuery, payload: dict) -> _FakeTableQuery:
            self._update_payload = dict(payload)  # type: ignore[attr-defined]
            return self

        orig_execute = _FakeTableQuery.execute

        def _wrapped_execute(self: _FakeTableQuery):
            update_payload = getattr(self, "_update_payload", None)
            if update_payload is not None:
                rows = self._tables.setdefault(self._name, [])
                matched = []
                for row in rows:
                    if all(row.get(k) == v for k, v in self._filters):
                        row.update(update_payload)
                        matched.append(dict(row))
                self._update_payload = None
                return type("_Res", (), {"data": matched})()
            return orig_execute(self)

        _FakeTableQuery.update = _update  # type: ignore[attr-defined]
        _FakeTableQuery.execute = _wrapped_execute  # type: ignore[method-assign]


@pytest.fixture()
def chat_client() -> tuple[TestClient, FakeAuthSupabaseClient]:
    _ensure_fake_table_upsert()
    _patch_fake_table_update()
    farmer_user = _FakeAuthUserObj(
        id="00000000-0000-0000-0000-000000000303",
        email="sharanappa.gadag@example.com",
        user_metadata={"full_name": "Sharanappa Gadag", "default_taluk_id": "rona"},
        app_metadata={"provider": "email"},
    )
    fake_db = FakeAuthSupabaseClient({"valid-chat-jwt": farmer_user})
    fake_db.tables["chat_conversations"] = []
    fake_db.tables["chat_messages"] = []
    fake_db.tables["chat_escalations"] = []

    application = create_app()
    application.dependency_overrides[get_db] = lambda: fake_db
    with TestClient(application) as tc:
        yield tc, fake_db
    application.dependency_overrides.clear()


def test_chat_routes_require_jwt(chat_client: tuple[TestClient, FakeAuthSupabaseClient]) -> None:
    tc, _ = chat_client
    assert tc.post("/api/chat/message", json={"message": "hi", "lang": "en", "active_taluk": "gadag"}).status_code == 401
    assert tc.get("/api/chat/conversations").status_code == 401
    assert tc.post("/api/chat/escalate", json={"taluk_id": "gadag", "summary": "Help needed"}).status_code == 401
    assert tc.post("/api/chat/reset", json={"taluk_id": "gadag", "lang": "en"}).status_code == 401


def test_kannada_apmc_query_live_data_and_length_guard(
    chat_client: tuple[TestClient, FakeAuthSupabaseClient],
) -> None:
    tc, fake_db = chat_client
    headers = {"Authorization": "Bearer valid-chat-jwt"}
    resp = tc.post(
        "/api/chat/message",
        headers=headers,
        json={
            "message": "Rona mandiyalli kadale bele eshtu",
            "input_mode": "voice",
            "lang": "kn",
            "active_taluk": "gadag",
            "low_bandwidth": True,
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["evidence_type"] == "live_data"
    assert body["topic"] == "apmc_price"
    assert body["tts"]["mode"] == "client_tts"
    assert "₹" not in body["tts"]["text"]
    assert _count_sentences(body["reply_text_kn"]) <= 3
    assert _count_sentences(body["reply_text_en"]) <= 3
    assert not _BANNED_JARGON_RE.search(body["reply_text_en"])
    assert len(fake_db.tables["chat_conversations"]) == 1
    assert len(fake_db.tables["chat_messages"]) == 2


def test_multiturn_disease_clarification_and_wilt_response(
    chat_client: tuple[TestClient, FakeAuthSupabaseClient],
) -> None:
    tc, _ = chat_client
    headers = {"Authorization": "Bearer valid-chat-jwt"}

    # Turn 1: vague problem -> asks 1 gentle clarifying question
    t1 = tc.post(
        "/api/chat/message",
        headers=headers,
        json={"message": "gida roga bandide", "lang": "en", "active_taluk": "gadag"},
    )
    assert t1.status_code == 200
    d1 = t1.json()
    assert d1["topic"] == "disease_clarify"
    assert len(d1["quick_replies"]) == 3
    assert d1["slots"].get("awaiting_symptom") is True

    # Turn 2: farmer answers "gida badive" -> Fusarium Wilt organic protocol + stem-split caveat
    t2 = tc.post(
        "/api/chat/message",
        headers=headers,
        json={
            "conversation_id": d1["conversation_id"],
            "message": "gida badive",
            "lang": "en",
            "active_taluk": "gadag",
        },
    )
    assert t2.status_code == 200
    d2 = t2.json()
    assert d2["evidence_type"] == "verified_guide"
    assert "Trichoderma" in d2["reply_text_en"]
    assert "stem" in d2["reply_text_en"].lower()
    assert _count_sentences(d2["reply_text_en"]) <= 3
    assert not _BANNED_JARGON_RE.search(d2["reply_text_en"])


def test_calcareous_ph_yellow_leaves_and_guardrails() -> None:
    fake_db = FakeAuthSupabaseClient({})
    blank_gemini_cfg = Settings(gemini_api_key="", voice_provider="browser_only")

    # Rona default pH > 7.8 -> flags alkaline iron lockout rather than jumping to wilt
    yellow = generate_chat_turn(
        db=fake_db,  # type: ignore[arg-type]
        message="Leaves are turning yellow",
        lang="en",
        active_taluk="rona",
        settings=blank_gemini_cfg,
    )
    assert yellow.evidence_type == "verified_guide"
    assert yellow.provider_mode == "verified_template"
    assert "7.8" in yellow.reply_en or "alkaline" in yellow.reply_en.lower() or "lime" in yellow.reply_en.lower()

    # Chemical query stays organic-first and recommends officer referral
    chem = generate_chat_turn(
        db=fake_db,  # type: ignore[arg-type]
        message="Which chemical fungicide dose should I spray?",
        lang="en",
        active_taluk="gadag",
        settings=blank_gemini_cfg,
    )
    assert chem.evidence_type == "expert_help"
    assert chem.escalation_recommended is True
    assert not _BANNED_JARGON_RE.search(chem.reply_en)

    # Out-of-scope crop politely redirects to Bengal gram in Gadag
    oos = generate_chat_turn(
        db=fake_db,  # type: ignore[arg-type]
        message="My tomato crop has worms",
        lang="en",
        active_taluk="gadag",
        settings=blank_gemini_cfg,
    )
    assert oos.topic == "out_of_scope"
    assert oos.escalation_recommended is True
    assert "bengal gram" in oos.reply_en.lower()


def test_two_unclear_turns_and_escalation_ticket(
    chat_client: tuple[TestClient, FakeAuthSupabaseClient],
) -> None:
    tc, fake_db = chat_client
    headers = {"Authorization": "Bearer valid-chat-jwt"}

    u1 = tc.post(
        "/api/chat/message",
        headers=headers,
        json={"message": "blorb zqwx", "lang": "en", "active_taluk": "gadag"},
    ).json()
    assert u1["escalation_recommended"] is False

    u2 = tc.post(
        "/api/chat/message",
        headers=headers,
        json={
            "conversation_id": u1["conversation_id"],
            "message": "mumble xyz",
            "lang": "en",
            "active_taluk": "gadag",
        },
    ).json()
    assert u2["evidence_type"] == "expert_help"
    assert u2["escalation_recommended"] is True

    esc = tc.post(
        "/api/chat/escalate",
        headers=headers,
        json={
            "conversation_id": u2["conversation_id"],
            "taluk_id": "rona",
            "topic": "unknown",
            "summary": "Farmer needs KVK follow-up on unusual leaf marks.",
            "farmer_phone": "9845012345",
        },
    )
    assert esc.status_code == 200
    esc_body = esc.json()
    assert esc_body["status"] == "open"
    assert len(fake_db.tables["chat_escalations"]) == 1
    assert any(h["phone"] == "1800-180-1551" for h in esc_body["helplines"])


def test_broad_bengalgram_website_and_what_next_questions(
    chat_client: tuple[TestClient, FakeAuthSupabaseClient],
) -> None:
    tc, _ = chat_client
    headers = {"Authorization": "Bearer valid-chat-jwt"}

    # "what next" gives guided next step instead of "I did not understand"
    wn = tc.post(
        "/api/chat/message",
        headers=headers,
        json={"message": "what next", "lang": "en", "active_taluk": "gadag"},
    ).json()
    assert wn["topic"] == "capabilities"
    assert "did not understand" not in wn["reply_text_en"].lower()

    # Pod borer / pest IPM
    pest = tc.post(
        "/api/chat/message",
        headers=headers,
        json={"message": "how to control pod borer worms", "lang": "en", "active_taluk": "gadag"},
    ).json()
    assert pest["topic"] == "pest_management"
    assert "pheromone" in pest["reply_text_en"].lower()

    # Seed treatment / biopriming
    seed = tc.post(
        "/api/chat/message",
        headers=headers,
        json={"message": "how to do seed treatment", "lang": "en", "active_taluk": "gadag"},
    ).json()
    assert seed["topic"] == "seed_treatment"
    assert "4 g/kg" in seed["reply_text_en"]

    # Harvest & storage
    harv = tc.post(
        "/api/chat/message",
        headers=headers,
        json={"message": "how do I store harvested Bengal gram", "lang": "en", "active_taluk": "gadag"},
    ).json()
    assert harv["topic"] == "harvest_storage"

    # Website how-to: upload leaf photo
    upload_q = tc.post(
        "/api/chat/message",
        headers=headers,
        json={"message": "how do I upload a leaf photo", "lang": "en", "active_taluk": "gadag"},
    ).json()
    assert upload_q["topic"] == "site_disease_tool"
    assert "15 mb" in upload_q["reply_text_en"].lower()
    assert upload_q["deep_link_route"] == "/app/disease"

    # Website how-to: switch Kannada & low-bandwidth mode
    lang_q = tc.post(
        "/api/chat/message",
        headers=headers,
        json={"message": "how to change language to kannada", "lang": "en", "active_taluk": "gadag"},
    ).json()
    assert lang_q["topic"] == "site_voice_lang"

    # Taluk-specific info
    taluk_q = tc.post(
        "/api/chat/message",
        headers=headers,
        json={"message": "tell me about Nargund", "lang": "en", "active_taluk": "gadag"},
    ).json()
    assert taluk_q["topic"] == "taluk_info"
    assert "nargund" in taluk_q["reply_text_en"].lower()

    # Follow-up "what next" after taluk/market stays contextual
    apmc = tc.post(
        "/api/chat/message",
        headers=headers,
        json={"message": "Gadag mandi rate", "lang": "en", "active_taluk": "gadag"},
    ).json()
    wn_after_apmc = tc.post(
        "/api/chat/message",
        headers=headers,
        json={
            "conversation_id": apmc["conversation_id"],
            "message": "what next",
            "lang": "en",
            "active_taluk": "gadag",
        },
    ).json()
    assert wn_after_apmc["deep_link_route"] == "/app/market"
    assert not _BANNED_JARGON_RE.search(wn_after_apmc["reply_text_en"])


def test_regenerative_farming_and_typo_tolerance(
    chat_client: tuple[TestClient, FakeAuthSupabaseClient],
) -> None:
    tc, _ = chat_client
    headers = {"Authorization": "Bearer valid-chat-jwt"}

    # Exact typo from live user screenshot!
    regen = tc.post(
        "/api/chat/message",
        headers=headers,
        json={
            "message": "what you know about regenerativ farming method",
            "lang": "en",
            "active_taluk": "gadag",
        },
    ).json()
    assert regen["topic"] == "regen_overview"
    assert "mulch" in regen["reply_text_en"].lower()
    assert "did not understand" not in regen["reply_text_en"].lower()
    assert _count_sentences(regen["reply_text_en"]) <= 3

    # 3-year transition plan
    plan = tc.post(
        "/api/chat/message",
        headers=headers,
        json={"message": "show the 3-year regenerative plan", "lang": "en", "active_taluk": "gadag"},
    ).json()
    assert plan["topic"] == "regen_3year_plan"
    assert "gliricidia" in plan["reply_text_en"].lower()

    # Regenerative Score 5 indicators
    score = tc.post(
        "/api/chat/message",
        headers=headers,
        json={"message": "how is my regenerative score calculated", "lang": "en", "active_taluk": "gadag"},
    ).json()
    assert score["topic"] == "regen_score"
    assert "soil organic matter" in score["reply_text_en"].lower()

    # Soil carbon & Kannada query
    carbon_kn = tc.post(
        "/api/chat/message",
        headers=headers,
        json={"message": "ಮಣ್ಣಿನ ಜೀವ ಮತ್ತು ಎರೆಹುಳು ಹೆಚ್ಚಿಸುವುದು ಹೇಗೆ", "lang": "kn", "active_taluk": "gadag"},
    ).json()
    assert carbon_kn["topic"] == "regen_soil_carbon"

    # Typo tolerance on fertilizer & irrigation
    fert_typo = tc.post(
        "/api/chat/message",
        headers=headers,
        json={"message": "best fertlizer for kadale", "lang": "en", "active_taluk": "rona"},
    ).json()
    assert fert_typo["topic"] == "fertilizer_nutrients"

    # Crop stubble / residue mulch
    stubble = tc.post(
        "/api/chat/message",
        headers=headers,
        json={"message": "should I burn stubble after harvest", "lang": "en", "active_taluk": "gadag"},
    ).json()
    assert stubble["topic"] == "regen_cover_residue"
    assert "never burn" in stubble["reply_text_en"].lower()

    # Trap crops & ecological pest borders
    trap = tc.post(
        "/api/chat/message",
        headers=headers,
        json={"message": "how do marigold and coriander borders help", "lang": "en", "active_taluk": "gadag"},
    ).json()
    assert trap["topic"] == "regen_trap_crops"


def test_bengalgram_crop_and_grain_nutrition(
    chat_client: tuple[TestClient, FakeAuthSupabaseClient],
) -> None:
    tc, _ = chat_client
    headers = {"Authorization": "Bearer valid-chat-jwt"}

    # General crop nutrition query -> calcareous taluk plan for Rona
    nutr = tc.post(
        "/api/chat/message",
        headers=headers,
        json={"message": "nutrition for bengalgram", "lang": "en", "active_taluk": "rona"},
    ).json()
    assert nutr["topic"] == "fertilizer_nutrients"
    assert "znso4" in nutr["reply_text_en"].lower()
    assert "feso4" in nutr["reply_text_en"].lower()

    # Iron deficiency specific
    iron = tc.post(
        "/api/chat/message",
        headers=headers,
        json={"message": "how to fix iron deficiency in kadale", "lang": "en", "active_taluk": "gadag"},
    ).json()
    assert iron["topic"] == "fertilizer_nutrients"
    assert "0.5% feso4" in iron["reply_text_en"].lower()
    assert "citric acid" in iron["reply_text_en"].lower()

    # Urea / nitrogen / nodules
    urea = tc.post(
        "/api/chat/message",
        headers=headers,
        json={"message": "should I apply urea to bengal gram", "lang": "en", "active_taluk": "gadag"},
    ).json()
    assert "rhizobium" in urea["reply_text_en"].lower()
    assert "pink" in urea["reply_text_en"].lower()

    # SSP / DAP / sulfur / gypsum
    ssp = tc.post(
        "/api/chat/message",
        headers=headers,
        json={"message": "SSP or DAP which is better", "lang": "en", "active_taluk": "gadag"},
    ).json()
    assert "10:20:0" in ssp["reply_text_en"]
    assert "gypsum" in ssp["reply_text_en"].lower()

    # Boron & potash -> honest soil-test-first rule
    boron = tc.post(
        "/api/chat/message",
        headers=headers,
        json={"message": "does bengal gram need boron or potash", "lang": "en", "active_taluk": "gadag"},
    ).json()
    assert "soil test" in boron["reply_text_en"].lower()

    # Grain food protein/nutrition stays accurate and separate
    grain = tc.post(
        "/api/chat/message",
        headers=headers,
        json={"message": "protein in bengal gram grain", "lang": "en", "active_taluk": "gadag"},
    ).json()
    assert grain["topic"] == "grain_nutrition"
    assert "19" in grain["reply_text_en"]


def test_yellow_leaf_deficiency_and_plant_morphology(
    chat_client: tuple[TestClient, FakeAuthSupabaseClient],
) -> None:
    tc, _ = chat_client
    headers = {"Authorization": "Bearer valid-chat-jwt"}

    # Exact question from live user screenshot (with "effieciency" typo!)
    yl = tc.post(
        "/api/chat/message",
        headers=headers,
        json={
            "message": "if the leaf is yellow color what type of nutrition effieciency plants having",
            "lang": "en",
            "active_taluk": "gadag",
        },
    ).json()
    assert yl["topic"] == "fertilizer_nutrients"
    assert "iron" in yl["reply_text_en"].lower()
    assert "nitrogen" in yl["reply_text_en"].lower()
    assert "zinc" in yl["reply_text_en"].lower()

    # Specific young top leaves -> Iron chlorosis
    young = tc.post(
        "/api/chat/message",
        headers=headers,
        json={
            "message": "young top leaves are yellow with green veins nutrition deficiency",
            "lang": "en",
            "active_taluk": "rona",
        },
    ).json()
    assert "0.5% feso4" in young["reply_text_en"].lower()

    # Specific older lower leaves -> Nitrogen / nodulation
    old = tc.post(
        "/api/chat/message",
        headers=headers,
        json={
            "message": "older lower leaves are yellow nutrition deficiency",
            "lang": "en",
            "active_taluk": "gadag",
        },
    ).json()
    assert "rhizobium" in old["reply_text_en"].lower()

    # Full morphological description
    morph = tc.post(
        "/api/chat/message",
        headers=headers,
        json={"message": "morphological description of the plant", "lang": "en", "active_taluk": "gadag"},
    ).json()
    assert morph["topic"] == "morphology"
    assert "11–17" in morph["reply_text_en"] or "11-17" in morph["reply_text_en"]
    assert "taproot" in morph["reply_text_en"].lower()

    # Specific sub-parts: roots, leaves/flowers, pods/seeds
    roots = tc.post(
        "/api/chat/message",
        headers=headers,
        json={"message": "tell me about bengal gram root system", "lang": "en", "active_taluk": "gadag"},
    ).json()
    assert roots["topic"] == "morphology"
    assert "nodules" in roots["reply_text_en"].lower()

    leaves = tc.post(
        "/api/chat/message",
        headers=headers,
        json={"message": "describe bengal gram leaf shape and flower color", "lang": "en", "active_taluk": "gadag"},
    ).json()
    assert leaves["topic"] == "morphology"
    assert "malic acid" in leaves["reply_text_en"].lower()

    pods = tc.post(
        "/api/chat/message",
        headers=headers,
        json={"message": "describe bengal gram pods and seeds desi vs kabuli", "lang": "en", "active_taluk": "gadag"},
    ).json()
    assert pods["topic"] == "morphology"
    assert "kabuli" in pods["reply_text_en"].lower()




