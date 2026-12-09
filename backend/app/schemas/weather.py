"""Schemas for `/api/weather` and embedded weather telemetry."""

from __future__ import annotations

from typing import Literal, Optional
from pydantic import BaseModel, Field

from app.schemas.common import TalukId

WeatherProvider = Literal["openweathermap", "open-meteo", "unavailable"]
WeatherSeverity = Literal["nominal", "caution", "alert"]
WeatherSignalCode = Literal[
    "ascochyta_humidity_risk",
    "rain_sowing_caution",
    "heat_pod_fill_risk",
    "dry_wind_stress",
    "favorable_rabi_window",
    "weather_unavailable",
]


class WeatherForecastDay(BaseModel):
    date: str
    temp_max_c: float
    temp_min_c: float
    precip_mm: float = Field(default=0.0, ge=0.0)
    precip_prob_pct: Optional[int] = Field(default=None, ge=0, le=100)
    et0_mm: Optional[float] = Field(default=None, ge=0.0)
    condition: str


class WeatherAgronomySignal(BaseModel):
    code: WeatherSignalCode
    severity: WeatherSeverity
    title: str
    detail: str


class TalukWeatherSummary(BaseModel):
    taluk_id: TalukId
    taluk_name: str
    lat: float
    lng: float
    provider: WeatherProvider
    live: bool
    observed_at: Optional[str] = None
    temp_c: Optional[float] = None
    humidity_pct: Optional[int] = Field(default=None, ge=0, le=100)
    rain_1h_mm: Optional[float] = Field(default=None, ge=0.0)
    wind_kmh: Optional[float] = Field(default=None, ge=0.0)
    condition: str
    rain_next_5d_mm: Optional[float] = Field(default=None, ge=0.0)
    avg_et0_mm_day: Optional[float] = Field(default=None, ge=0.0)
    forecast_5d: list[WeatherForecastDay] = Field(default_factory=list)
    signals: list[WeatherAgronomySignal] = Field(default_factory=list)
    fallback_note: Optional[str] = None
