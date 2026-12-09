"""Live weather service for Gadag District's 7 taluks with OpenWeatherMap + Open-Meteo fallback."""

from __future__ import annotations

import logging
import time
from collections import Counter
from datetime import datetime, timedelta, timezone
from threading import Lock
from typing import Any, Callable, Optional

import httpx

from app.config import Settings, get_settings
from app.schemas.common import TalukInfo
from app.schemas.weather import (
    TalukWeatherSummary,
    WeatherAgronomySignal,
    WeatherForecastDay,
)

logger = logging.getLogger("rfin.weather")

OPEN_METEO_URL = "https://api.open-meteo.com/v1/forecast"
OPENWEATHER_CURRENT_URL = "https://api.openweathermap.org/data/2.5/weather"
OPENWEATHER_FORECAST_URL = "https://api.openweathermap.org/data/2.5/forecast"
IST_TZ = timezone(timedelta(hours=5, minutes=30))
_CACHE_TTL_SECONDS = 900.0

_WEATHER_CACHE: dict[tuple[str, bool], tuple[float, TalukWeatherSummary]] = {}
_CACHE_LOCK = Lock()

# Hook for deterministic unit tests without external network access
_HTTP_CLIENT_FACTORY: Callable[[float], httpx.Client] = lambda timeout: httpx.Client(
    timeout=timeout
)

_WMO_CODE_LABELS: dict[int, str] = {
    0: "Clear sky",
    1: "Mainly clear",
    2: "Partly cloudy",
    3: "Overcast",
    45: "Morning fog",
    48: "Depositing rime fog",
    51: "Light drizzle",
    53: "Moderate drizzle",
    55: "Dense drizzle",
    56: "Freezing drizzle",
    57: "Dense freezing drizzle",
    61: "Light rain",
    63: "Moderate rain",
    65: "Heavy rain",
    80: "Slight rain showers",
    81: "Moderate rain showers",
    82: "Violent rain showers",
    95: "Thunderstorm",
    96: "Thunderstorm with slight hail",
    99: "Thunderstorm with heavy hail",
}


def clear_weather_cache() -> None:
    """Reset the in-memory taluk weather TTL cache."""
    with _CACHE_LOCK:
        _WEATHER_CACHE.clear()


def _wmo_label(code: Any) -> str:
    try:
        int_code = int(code)
    except (TypeError, ValueError):
        return "Partly cloudy"
    return _WMO_CODE_LABELS.get(int_code, f"Weather code {int_code}")


def evaluate_weather_signals(
    taluk: TalukInfo,
    temp_c: Optional[float],
    humidity_pct: Optional[int],
    rain_1h_mm: Optional[float],
    wind_kmh: Optional[float],
    rain_next_5d_mm: float,
    avg_et0_mm_day: Optional[float],
    forecast_5d: list[WeatherForecastDay],
) -> list[WeatherAgronomySignal]:
    """Translate live taluk weather into Gadag Bengal gram agronomic risk signals."""
    signals: list[WeatherAgronomySignal] = []

    peak_max = max(
        [d.temp_max_c for d in forecast_5d]
        + ([float(temp_c)] if temp_c is not None else [0.0])
    )
    rh = int(humidity_pct) if humidity_pct is not None else None
    rain_now = float(rain_1h_mm or 0.0)

    # 1. Ascochyta blight & foliar disease wetness risk
    if rh is not None and rh >= 80 and rain_next_5d_mm >= 10.0:
        signals.append(
            WeatherAgronomySignal(
                code="ascochyta_humidity_risk",
                severity="alert",
                title="High Ascochyta & Leaf Wetness Risk",
                detail=(
                    f"{taluk.name_en} relative humidity ({rh}%) plus {rain_next_5d_mm:.1f} mm 5-day rain forecast "
                    "favors Ascochyta rabiei spore spread. Suspend overhead/foliar sprays in damp canopy and scout lower leaves."
                ),
            )
        )
    elif (rh is not None and rh >= 75) or rain_next_5d_mm >= 15.0:
        signals.append(
            WeatherAgronomySignal(
                code="ascochyta_humidity_risk",
                severity="caution",
                title="Elevated Canopy Humidity Watch",
                detail=(
                    f"Humidity ({rh if rh is not None else 'N/A'}%) and forecast showers ({rain_next_5d_mm:.1f} mm/5d) "
                    "warrant early Ascochyta lesion checks on dense Bengal gram stands."
                ),
            )
        )

    # 2. Sowing / Vertisol drainage caution
    if rain_next_5d_mm >= 35.0 or rain_now >= 10.0:
        signals.append(
            WeatherAgronomySignal(
                code="rain_sowing_caution",
                severity="alert",
                title="Vertisol Waterlogging & Damping-Off Alert",
                detail=(
                    f"Heavy rainfall window ({rain_next_5d_mm:.1f} mm/5d) in {taluk.dominant_soil} risks root aeration "
                    "stress and Fusarium collar rot. Open dead furrows immediately and defer irrigation."
                ),
            )
        )
    elif rain_next_5d_mm >= 25.0:
        signals.append(
            WeatherAgronomySignal(
                code="rain_sowing_caution",
                severity="caution",
                title="Pause Pre-Sowing / Furrow Irrigation",
                detail=(
                    f"Upcoming {rain_next_5d_mm:.1f} mm rainfall covers near-term topsoil moisture; hold protective borewell pulses."
                ),
            )
        )

    # 3. Flowering / pod-fill heat stress
    if peak_max >= 35.0 or (temp_c is not None and temp_c >= 34.0):
        signals.append(
            WeatherAgronomySignal(
                code="heat_pod_fill_risk",
                severity="alert",
                title="Pod-Fill Terminal Heat Alert",
                detail=(
                    f"Daytime highs up to {peak_max:.1f}°C increase chickpea flower drop and shriveled pods. "
                    "Schedule sprays before 09:00 IST and give a single light evening irrigation if borewell/drip is available."
                ),
            )
        )
    elif peak_max >= 32.0:
        signals.append(
            WeatherAgronomySignal(
                code="heat_pod_fill_risk",
                severity="caution",
                title="Warm Canopy Window (>32°C)",
                detail=(
                    f"Forecast highs reach {peak_max:.1f}°C across the next 5 days; preserve inter-row residue mulch to buffer root-zone temperature."
                ),
            )
        )

    # 4. Dry-wind evapotranspiration draw
    high_et0 = avg_et0_mm_day is not None and avg_et0_mm_day >= 5.0
    strong_wind = wind_kmh is not None and wind_kmh >= 22.0
    very_dry = rh is not None and rh <= 32
    if rain_next_5d_mm < 2.0 and (high_et0 or strong_wind or very_dry):
        signals.append(
            WeatherAgronomySignal(
                code="dry_wind_stress",
                severity="caution",
                title="Elevated Moisture Evapotranspiration",
                detail=(
                    f"Zero/minimal 5-day rain ({rain_next_5d_mm:.1f} mm) with dry airflow increases residual moisture loss; "
                    "maintain Vertisol dust mulch via shallow blade hoeing (22-25 DAS)."
                ),
            )
        )

    if not signals:
        temp_text = f"{temp_c:.1f}°C" if temp_c is not None else "nominal temps"
        rh_text = f"{rh}% RH" if rh is not None else "moderate RH"
        signals.append(
            WeatherAgronomySignal(
                code="favorable_rabi_window",
                severity="nominal",
                title="Favorable Rabi Chickpea Weather Window",
                detail=(
                    f"{taluk.name_en} shows calm Rabi conditions ({temp_text}, {rh_text}, {rain_next_5d_mm:.1f} mm 5-day rain forecast), "
                    "suitable for scheduled sowing, foliar FeSO4/Zn sprays, or Helicoverpa IPM scouting."
                ),
            )
        )

    return signals


def _fetch_from_open_meteo(
    taluk: TalukInfo,
    client: httpx.Client,
    fallback_note: Optional[str] = None,
) -> TalukWeatherSummary:
    params = {
        "latitude": taluk.lat,
        "longitude": taluk.lng,
        "current": "temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m,weather_code",
        "daily": (
            "weather_code,temperature_2m_max,temperature_2m_min,"
            "precipitation_sum,precipitation_probability_max,et0_fao_evapotranspiration"
        ),
        "forecast_days": 5,
        "timezone": "Asia/Kolkata",
    }
    resp = client.get(OPEN_METEO_URL, params=params)
    resp.raise_for_status()
    payload = resp.json() or {}

    current = payload.get("current") or {}
    daily = payload.get("daily") or {}

    dates = daily.get("time") or []
    t_max_list = daily.get("temperature_2m_max") or []
    t_min_list = daily.get("temperature_2m_min") or []
    precip_list = daily.get("precipitation_sum") or []
    prob_list = daily.get("precipitation_probability_max") or []
    et0_list = daily.get("et0_fao_evapotranspiration") or []
    wcode_list = daily.get("weather_code") or []

    day_count = min(5, len(dates), len(t_max_list), len(t_min_list))
    forecast_5d: list[WeatherForecastDay] = []
    et0_vals: list[float] = []
    for idx in range(day_count):
        precip_mm = round(float(precip_list[idx] or 0.0), 1) if idx < len(precip_list) else 0.0
        prob = int(round(float(prob_list[idx]))) if idx < len(prob_list) and prob_list[idx] is not None else None
        et0 = round(float(et0_list[idx]), 2) if idx < len(et0_list) and et0_list[idx] is not None else None
        if et0 is not None:
            et0_vals.append(et0)
        wcode = wcode_list[idx] if idx < len(wcode_list) else current.get("weather_code")
        forecast_5d.append(
            WeatherForecastDay(
                date=str(dates[idx]),
                temp_max_c=round(float(t_max_list[idx]), 1),
                temp_min_c=round(float(t_min_list[idx]), 1),
                precip_mm=max(0.0, precip_mm),
                precip_prob_pct=max(0, min(100, prob)) if prob is not None else None,
                et0_mm=max(0.0, et0) if et0 is not None else None,
                condition=_wmo_label(wcode),
            )
        )

    temp_c = (
        round(float(current["temperature_2m"]), 1)
        if current.get("temperature_2m") is not None
        else None
    )
    humidity_pct = (
        max(0, min(100, int(round(float(current["relative_humidity_2m"])))))
        if current.get("relative_humidity_2m") is not None
        else None
    )
    rain_1h_mm = (
        max(0.0, round(float(current["precipitation"]), 1))
        if current.get("precipitation") is not None
        else 0.0
    )
    wind_kmh = (
        max(0.0, round(float(current["wind_speed_10m"]), 1))
        if current.get("wind_speed_10m") is not None
        else None
    )
    condition = _wmo_label(current.get("weather_code"))
    rain_next_5d = round(sum(day.precip_mm for day in forecast_5d), 1)
    avg_et0 = round(sum(et0_vals) / len(et0_vals), 2) if et0_vals else None

    signals = evaluate_weather_signals(
        taluk=taluk,
        temp_c=temp_c,
        humidity_pct=humidity_pct,
        rain_1h_mm=rain_1h_mm,
        wind_kmh=wind_kmh,
        rain_next_5d_mm=rain_next_5d,
        avg_et0_mm_day=avg_et0,
        forecast_5d=forecast_5d,
    )

    return TalukWeatherSummary(
        taluk_id=taluk.id,
        taluk_name=taluk.name_en,
        lat=taluk.lat,
        lng=taluk.lng,
        provider="open-meteo",
        live=True,
        observed_at=str(current.get("time") or datetime.now(IST_TZ).isoformat()),
        temp_c=temp_c,
        humidity_pct=humidity_pct,
        rain_1h_mm=rain_1h_mm,
        wind_kmh=wind_kmh,
        condition=condition,
        rain_next_5d_mm=rain_next_5d,
        avg_et0_mm_day=avg_et0,
        forecast_5d=forecast_5d,
        signals=signals,
        fallback_note=fallback_note,
    )


def _fetch_from_openweathermap(
    taluk: TalukInfo,
    api_key: str,
    client: httpx.Client,
) -> TalukWeatherSummary:
    base_params = {
        "lat": taluk.lat,
        "lon": taluk.lng,
        "appid": api_key.strip(),
        "units": "metric",
    }
    curr_resp = client.get(OPENWEATHER_CURRENT_URL, params=base_params)
    curr_resp.raise_for_status()
    curr = curr_resp.json() or {}

    fc_resp = client.get(OPENWEATHER_FORECAST_URL, params={**base_params, "cnt": 40})
    fc_resp.raise_for_status()
    fc = fc_resp.json() or {}

    main_block = curr.get("main") or {}
    if main_block.get("temp") is None:
        raise ValueError("Invalid OpenWeatherMap current weather payload (missing main.temp).")
    wind_block = curr.get("wind") or {}
    rain_block = curr.get("rain") or {}
    weather_items = curr.get("weather") or [{}]

    temp_c = round(float(main_block["temp"]), 1) if main_block.get("temp") is not None else None
    humidity_pct = (
        max(0, min(100, int(round(float(main_block["humidity"])))))
        if main_block.get("humidity") is not None
        else None
    )
    rain_1h_mm = max(0.0, round(float(rain_block.get("1h") or 0.0), 1))
    wind_kmh = (
        max(0.0, round(float(wind_block["speed"]) * 3.6, 1))
        if wind_block.get("speed") is not None
        else None
    )
    raw_desc = str((weather_items[0] or {}).get("description") or "Clear sky")
    condition = raw_desc[:1].upper() + raw_desc[1:]

    obs_ts = curr.get("dt")
    observed_at = (
        datetime.fromtimestamp(int(obs_ts), tz=IST_TZ).isoformat()
        if obs_ts is not None
        else datetime.now(IST_TZ).isoformat()
    )

    # Aggregate 3-hourly forecast slots into local IST daily summaries (up to 5 days)
    grouped: dict[str, dict[str, Any]] = {}
    for entry in fc.get("list") or []:
        dt_val = entry.get("dt")
        if dt_val is None:
            continue
        date_key = datetime.fromtimestamp(int(dt_val), tz=IST_TZ).strftime("%Y-%m-%d")
        bucket = grouped.setdefault(
            date_key,
            {"maxs": [], "mins": [], "rain": 0.0, "pops": [], "descs": []},
        )
        m = entry.get("main") or {}
        if m.get("temp_max") is not None:
            bucket["maxs"].append(float(m["temp_max"]))
        if m.get("temp_min") is not None:
            bucket["mins"].append(float(m["temp_min"]))
        bucket["rain"] += float((entry.get("rain") or {}).get("3h") or 0.0)
        if entry.get("pop") is not None:
            bucket["pops"].append(float(entry["pop"]) * 100.0)
        wlist = entry.get("weather") or []
        if wlist and wlist[0].get("description"):
            desc = str(wlist[0]["description"])
            bucket["descs"].append(desc[:1].upper() + desc[1:])

    forecast_5d: list[WeatherForecastDay] = []
    for date_key in sorted(grouped.keys())[:5]:
        b = grouped[date_key]
        if not b["maxs"] or not b["mins"]:
            continue
        top_desc = Counter(b["descs"]).most_common(1)[0][0] if b["descs"] else condition
        top_prob = max(0, min(100, int(round(max(b["pops"]))))) if b["pops"] else None
        forecast_5d.append(
            WeatherForecastDay(
                date=date_key,
                temp_max_c=round(max(b["maxs"]), 1),
                temp_min_c=round(min(b["mins"]), 1),
                precip_mm=max(0.0, round(b["rain"], 1)),
                precip_prob_pct=top_prob,
                et0_mm=None,
                condition=top_desc,
            )
        )

    rain_next_5d = round(sum(d.precip_mm for d in forecast_5d), 1)
    signals = evaluate_weather_signals(
        taluk=taluk,
        temp_c=temp_c,
        humidity_pct=humidity_pct,
        rain_1h_mm=rain_1h_mm,
        wind_kmh=wind_kmh,
        rain_next_5d_mm=rain_next_5d,
        avg_et0_mm_day=None,
        forecast_5d=forecast_5d,
    )

    return TalukWeatherSummary(
        taluk_id=taluk.id,
        taluk_name=taluk.name_en,
        lat=taluk.lat,
        lng=taluk.lng,
        provider="openweathermap",
        live=True,
        observed_at=observed_at,
        temp_c=temp_c,
        humidity_pct=humidity_pct,
        rain_1h_mm=rain_1h_mm,
        wind_kmh=wind_kmh,
        condition=condition,
        rain_next_5d_mm=rain_next_5d,
        avg_et0_mm_day=None,
        forecast_5d=forecast_5d,
        signals=signals,
        fallback_note=None,
    )


def get_taluk_weather(
    taluk: TalukInfo,
    settings: Optional[Settings] = None,
    use_cache: bool = True,
) -> TalukWeatherSummary:
    """Return live weather telemetry for a Gadag taluk with automatic provider fallback."""
    cfg = settings or get_settings()
    has_owm_key = cfg.has_openweather_key
    cache_key = (taluk.id, has_owm_key)

    if use_cache:
        now = time.monotonic()
        with _CACHE_LOCK:
            cached = _WEATHER_CACHE.get(cache_key)
            if cached is not None and (now - cached[0]) < _CACHE_TTL_SECONDS:
                return cached[1]

    fallback_note: Optional[str] = None
    result: Optional[TalukWeatherSummary] = None

    with _HTTP_CLIENT_FACTORY(cfg.weather_timeout_seconds) as client:
        if has_owm_key:
            try:
                result = _fetch_from_openweathermap(taluk, cfg.openweather_api_key, client)
            except httpx.HTTPStatusError as exc:
                status = exc.response.status_code
                logger.warning("OpenWeatherMap HTTP %s for %s; falling back to Open-Meteo.", status, taluk.id)
                fallback_note = (
                    f"OpenWeatherMap returned HTTP {status} (new keys can take up to 2h to activate); "
                    "using live keyless Open-Meteo telemetry."
                )
            except Exception as exc:
                logger.warning("OpenWeatherMap failed for %s (%s); falling back to Open-Meteo.", taluk.id, exc)
                fallback_note = f"OpenWeatherMap unreachable ({exc}); using live keyless Open-Meteo telemetry."

        if result is None:
            try:
                result = _fetch_from_open_meteo(taluk, client, fallback_note=fallback_note)
            except Exception as exc:
                logger.warning("Open-Meteo unavailable for %s: %s", taluk.id, exc)
                combined_note = (
                    f"{fallback_note} Open-Meteo also unreachable ({exc})."
                    if fallback_note
                    else f"Live weather upstream unavailable ({exc}); relying on Zone 3 seasonal Rabi baselines."
                )
                result = TalukWeatherSummary(
                    taluk_id=taluk.id,
                    taluk_name=taluk.name_en,
                    lat=taluk.lat,
                    lng=taluk.lng,
                    provider="unavailable",
                    live=False,
                    observed_at=None,
                    temp_c=None,
                    humidity_pct=None,
                    rain_1h_mm=None,
                    wind_kmh=None,
                    condition="Live weather unavailable",
                    rain_next_5d_mm=None,
                    avg_et0_mm_day=None,
                    forecast_5d=[],
                    signals=[
                        WeatherAgronomySignal(
                            code="weather_unavailable",
                            severity="caution",
                            title="Live Weather Feed Offline",
                            detail=(
                                f"Using {taluk.name_en} baseline seasonal Rabi rainfall ({taluk.avg_rabi_rainfall_mm:.0f} mm) "
                                f"and residual moisture index ({taluk.avg_moisture_index:.2f})."
                            ),
                        )
                    ],
                    fallback_note=combined_note,
                )

    if use_cache and result.live:
        with _CACHE_LOCK:
            _WEATHER_CACHE[cache_key] = (time.monotonic(), result)

    return result
