"""Singleton Supabase Python client and FastAPI dependency provider."""

from __future__ import annotations

import threading
from typing import Optional

from supabase import Client, create_client

from app.config import get_settings


class SupabaseNotConfiguredError(RuntimeError):
    """Raised when SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is missing."""


_client_lock = threading.Lock()
_supabase_client: Optional[Client] = None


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

        _supabase_client = create_client(
            settings.supabase_url,
            settings.supabase_service_role_key,
        )
        return _supabase_client


def reset_supabase_client() -> None:
    """Reset the cached client (used in tests or settings reloads)."""
    global _supabase_client
    with _client_lock:
        _supabase_client = None


def get_db() -> Client:
    """FastAPI dependency returning the singleton Supabase client."""
    return get_supabase_client()
