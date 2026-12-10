"""Authentication & Google OAuth farmer_accounts endpoint tests."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Optional

import pytest
from fastapi.testclient import TestClient

from app.db import get_db
from app.main import create_app
from tests.test_api import FakeSupabaseClient


@dataclass
class _FakeAuthUserObj:
    id: str
    email: str
    user_metadata: dict[str, Any] = field(default_factory=dict)
    app_metadata: dict[str, Any] = field(default_factory=dict)
    phone: Optional[str] = None


@dataclass
class _FakeUserResponse:
    user: Optional[_FakeAuthUserObj]


class _FakeAuthNamespace:
    def __init__(self, tokens: dict[str, _FakeAuthUserObj]) -> None:
        self._tokens = tokens

    def get_user(self, jwt: Optional[str] = None) -> _FakeUserResponse:
        if jwt not in self._tokens:
            raise ValueError("Invalid JWT")
        return _FakeUserResponse(user=self._tokens[jwt])


class FakeAuthSupabaseClient(FakeSupabaseClient):
    """Extends FakeSupabaseClient with JWT verification and upsert support on farmer_accounts."""

    def __init__(self, tokens: dict[str, _FakeAuthUserObj]) -> None:
        super().__init__()
        self.tables["farmer_accounts"] = []
        self.auth = _FakeAuthNamespace(tokens)


# Patch upsert into _FakeTableQuery only for local fake DB usage when needed
def _ensure_fake_table_upsert() -> None:
    from tests.test_api import _FakeTableQuery

    if not hasattr(_FakeTableQuery, "upsert"):

        def _upsert(self: _FakeTableQuery, payload: dict[str, Any], on_conflict: str = "id") -> _FakeTableQuery:
            rows = self._tables.setdefault(self._name, [])
            key_val = payload.get(on_conflict)
            for row in rows:
                if row.get(on_conflict) == key_val:
                    row.update(payload)
                    self._insert_payload = None
                    self._filters = [(on_conflict, key_val)]
                    return self
            self._insert_payload = dict(payload)
            return self

        _FakeTableQuery.upsert = _upsert  # type: ignore[attr-defined]


@pytest.fixture()
def auth_client() -> tuple[TestClient, FakeAuthSupabaseClient]:
    _ensure_fake_table_upsert()
    google_user = _FakeAuthUserObj(
        id="00000000-0000-0000-0000-000000000101",
        email="basavaraj.gadag@example.com",
        user_metadata={
            "full_name": "Basavaraj Gadag",
            "picture": "https://lh3.googleusercontent.com/a/example-avatar",
        },
        app_metadata={"provider": "google"},
    )
    fake_db = FakeAuthSupabaseClient({"valid-google-jwt": google_user})

    application = create_app()
    application.dependency_overrides[get_db] = lambda: fake_db
    with TestClient(application) as tc:
        yield tc, fake_db
    application.dependency_overrides.clear()


def test_account_me_requires_bearer_token(auth_client: tuple[TestClient, FakeAuthSupabaseClient]) -> None:
    tc, _ = auth_client
    resp = tc.get("/api/account/me")
    assert resp.status_code == 401

    bad = tc.get("/api/account/me", headers={"Authorization": "Bearer wrong-jwt"})
    assert bad.status_code == 401


def test_google_user_auto_upserts_and_patch_completes_onboarding(
    auth_client: tuple[TestClient, FakeAuthSupabaseClient],
) -> None:
    tc, fake_db = auth_client
    headers = {"Authorization": "Bearer valid-google-jwt"}

    # 1. GET /api/account/me auto-creates minimal Google OAuth row instead of 404
    me_resp = tc.get("/api/account/me", headers=headers)
    assert me_resp.status_code == 200
    me_body = me_resp.json()
    assert me_body["id"] == "00000000-0000-0000-0000-000000000101"
    assert me_body["full_name"] == "Basavaraj Gadag"
    assert me_body["avatar_url"] == "https://lh3.googleusercontent.com/a/example-avatar"
    assert me_body["auth_provider"] == "google"
    assert me_body["default_taluk_id"] is None
    assert me_body["onboarding_completed"] is False
    assert len(fake_db.tables["farmer_accounts"]) == 1

    # 2. Invalid Gadag taluk rejected cleanly (422)
    bad_patch = tc.patch(
        "/api/account/me",
        headers=headers,
        json={"default_taluk_id": "dharwad"},
    )
    assert bad_patch.status_code == 422

    # 3. Valid PATCH /api/account/me updates default_taluk_id and flips onboarding_completed -> True
    patch_resp = tc.patch(
        "/api/account/me",
        headers=headers,
        json={
            "default_taluk_id": "rona",
            "preferred_lang": "kn",
            "phone": "+91 9845012345",
        },
    )
    assert patch_resp.status_code == 200
    updated = patch_resp.json()
    assert updated["default_taluk_id"] == "rona"
    assert updated["preferred_lang"] == "kn"
    assert updated["phone"] == "+91 9845012345"
    assert updated["onboarding_completed"] is True
    assert updated["avatar_url"] == "https://lh3.googleusercontent.com/a/example-avatar"
    assert fake_db.tables["farmer_accounts"][0]["onboarding_completed"] is True
