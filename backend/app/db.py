"""Singleton Supabase Python client and FastAPI dependency provider."""

from __future__ import annotations

import threading
from typing import Optional

import httpx
from supabase import Client, ClientOptions, create_client

from app.config import get_settings


class SupabaseNotConfiguredError(RuntimeError):
    """Raised when SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is missing."""


_client_lock = threading.Lock()
_supabase_client: Optional[Client] = None


def _build_resilient_httpx_client() -> httpx.Client:
    """HTTP/1.1 pooled client avoids HTTP/2 ConnectionTerminated across FastAPI worker threads."""
    return httpx.Client(
        http2=False,
        timeout=httpx.Timeout(15.0, connect=8.0),
        limits=httpx.Limits(
            max_connections=30,
            max_keepalive_connections=15,
            keepalive_expiry=20.0,
        ),
    )


def get_supabase_client() -> Client:
    """Return the process-wide singleton Supabase client."""
    global _supabase_client
    if _supabase_client is not None:
        return _supabase_client

    with _client_lock:
        if _supabase_client is not None:
            return _supabase_client

        settings = get_settings()
        if not settings.is_supabase_configured:
            raise SupabaseNotConfiguredError(
                "Supabase is not configured. Set SUPABASE_URL and "
                "SUPABASE_SERVICE_ROLE_KEY in backend/.env."
            )

        options = ClientOptions(
            httpx_client=_build_resilient_httpx_client(),
            postgrest_client_timeout=15.0,
            postgrest_client_retry=True,
            storage_client_timeout=30,
        )
        _supabase_client = create_client(
            settings.supabase_url,
            settings.supabase_service_role_key,
            options=options,
        )
        return _supabase_client


def reset_supabase_client() -> None:
    """Reset the cached client (used in tests, transport recovery, or settings reloads)."""
    global _supabase_client
    with _client_lock:
        old = _supabase_client
        _supabase_client = None
    if old is not None:
        try:
            http_client = getattr(getattr(old, "options", None), "httpx_client", None)
            if http_client is not None:
                http_client.close()
        except Exception:
            pass


def get_db() -> Client:
    """FastAPI dependency returning the singleton Supabase client."""
    return get_supabase_client()
