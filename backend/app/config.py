"""Application configuration loaded from backend/.env."""

from functools import lru_cache
from pathlib import Path

from pydantic import AliasChoices, Field
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_ENV_FILE = BACKEND_ROOT / ".env"


class Settings(BaseSettings):
    """Runtime settings for the RFIN Gadag Bengal Gram backend."""

    model_config = SettingsConfigDict(
        env_file=str(DEFAULT_ENV_FILE),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_env: str = "development"
    api_host: str = "0.0.0.0"
    api_port: int = 8000
    allowed_origins: str = Field(
        default="http://localhost:5173,http://127.0.0.1:5173",
        validation_alias=AliasChoices("ALLOWED_ORIGINS", "CORS_ORIGINS"),
    )

    supabase_url: str = ""
    supabase_anon_key: str = ""
    supabase_service_role_key: str = ""
    supabase_storage_bucket: str = "leaf-images"

    # Optional OpenWeatherMap 2.5 API key; falls back to keyless Open-Meteo when blank
    openweather_api_key: str = Field(
        default="",
        validation_alias=AliasChoices("OPENWEATHER_API_KEY", "WEATHER_API_KEY"),
    )
    weather_timeout_seconds: float = 4.0

    # Optional Google Gemini API key for hybrid Bengal Gram species + disease vision check
    gemini_api_key: str = Field(
        default="",
        validation_alias=AliasChoices("GEMINI_API_KEY", "GOOGLE_API_KEY"),
    )
    gemini_vision_model: str = "gemini-3.1-flash-lite"
    gemini_timeout_seconds: float = 12.0

    # Optional email for MyMemory free translation tier (lifts limit from 5k to 50k chars/day; keyless fallback)
    mymemory_email: str = ""
    translate_timeout_seconds: float = 5.0

    # Pluggable Bilingual Voice I/O (browser_only | bhashini | whisper)
    voice_provider: str = "browser_only"
    bhashini_user_id: str = ""
    bhashini_api_key: str = ""
    voice_timeout_seconds: float = 10.0

    # Configurable Gadag Extension Helplines (leave local numbers blank until verified)
    kvk_hulkoti_phone: str = ""
    rsk_gadag_phone: str = ""
    kisan_call_centre: str = "1800-180-1551"

    data_dir: str = "./data"

    @property
    def allowed_origin_list(self) -> list[str]:
        return [
            origin.strip()
            for origin in self.allowed_origins.split(",")
            if origin.strip()
        ]

    @property
    def resolved_data_dir(self) -> Path:
        raw = Path(self.data_dir)
        return raw if raw.is_absolute() else (BACKEND_ROOT / raw).resolve()

    @property
    def is_supabase_configured(self) -> bool:
        return bool(
            self.supabase_url
            and self.supabase_service_role_key
            and "your-project-ref" not in self.supabase_url
            and "your-supabase" not in self.supabase_service_role_key
        )

    @property
    def has_openweather_key(self) -> bool:
        key = self.openweather_api_key.strip()
        return bool(key) and not key.lower().startswith("your-")

    @property
    def has_gemini_key(self) -> bool:
        key = self.gemini_api_key.strip()
        return bool(key) and not key.lower().startswith("your-")

    @property
    def has_bhashini_keys(self) -> bool:
        uid = self.bhashini_user_id.strip()
        key = self.bhashini_api_key.strip()
        return (
            bool(uid)
            and bool(key)
            and not uid.lower().startswith("your-")
            and not key.lower().startswith("your-")
        )


@lru_cache
def get_settings() -> Settings:
    return Settings()
