"""Transparent 5-indicator Regenerative Score calculator (0-100) for Gadag Bengal Gram."""

from __future__ import annotations

from app.schemas.common import BengalGramVariety, TalukInfo, WaterSource
from app.schemas.overview import RegenerativeIndicatorRow


def _rating(score: float) -> str:
    if score >= 14.5:
        return "Optimal"
    if score >= 10.0:
        return "Moderate"
    return "Needs Attention"


def _clamp(value: float, low: float = 0.0, high: float = 20.0) -> float:
    return round(max(low, min(high, value)), 2)


def compute_regenerative_score(
    *,
    taluk: TalukInfo,
    soil_type: str,
    soil_ph: float,
    variety: BengalGramVariety,
    water_source: WaterSource,
    previous_crop: str,
    organic_amendment_applied: bool = False,
    residue_mulch_retained: bool = False,
    seed_treated_trichoderma: bool = False,
    soil_test_based_fertilizer: bool = False,
) -> tuple[float, list[RegenerativeIndicatorRow]]:
    """Compute 0-100 Regenerative Score across 5 equal-weighted (20-pt) indicators."""

    soil_lower = soil_type.lower()
    prev_lower = previous_crop.lower()

    # 1. Soil Organic Matter (0-20)
    som_score = 10.5 if "black" in soil_lower or "vertisol" in soil_lower else 8.5
    if organic_amendment_applied:
        som_score += 5.5
    if residue_mulch_retained:
        som_score += 2.0
    if soil_ph > 8.2:
        som_score -= 1.5
    som_score = _clamp(som_score)
    som_basis = (
        f"{soil_type}; "
        + ("FYM/compost applied (+5.5)" if organic_amendment_applied else "no organic amendment yet")
        + ("; extreme alkalinity penalty (-1.5)" if soil_ph > 8.2 else "")
    )

    # 2. Ground Cover (0-20)
    cover_score = 9.0
    if residue_mulch_retained:
        cover_score += 6.5
    if variety in ("JG-11", "Super Annigeri-1", "JAKI-9218"):
        cover_score += 3.0
    else:
        cover_score += 1.5
    if water_source in ("protective_borewell", "drip"):
        cover_score += 1.0
    cover_score = _clamp(cover_score)
    cover_basis = (
        f"Cultivar {variety} canopy vigor; "
        + ("surface crop residue retained (+6.5)" if residue_mulch_retained else "bare fallow / unmulched surface")
    )

    # 3. Crop Rotation Diversity (0-20)
    cereal_keywords = ("sorghum", "jowar", "millet", "bajra", "sajje", "maize", "ragi")
    oilseed_keywords = ("groundnut", "sunflower", "safflower", "sesame")
    legume_wilt_hosts = ("gram", "chickpea", "pigeonpea", "tur", "lentil", "soybean", "cotton")

    if any(k in prev_lower for k in cereal_keywords):
        rot_score = 18.0
        rot_basis = f"Cereal-pulse sequence after {previous_crop} suppresses soil-borne Fusarium inoculum."
    elif any(k in prev_lower for k in oilseed_keywords):
        rot_score = 14.0
        rot_basis = f"Oilseed-pulse rotation ({previous_crop}) provides moderate pathogen break."
    elif "fallow" in prev_lower:
        rot_score = 11.5
        rot_basis = "Kharif fallow conserves moisture but lacks Kharif root-biomass diversity."
    elif any(k in prev_lower for k in legume_wilt_hosts):
        rot_score = 7.5
        rot_basis = f"Consecutive host pressure after {previous_crop}; elevates Fusarium/root-rot risk."
    else:
        rot_score = 12.0
        rot_basis = f"Rotation following {previous_crop}."
    rot_score = _clamp(rot_score)

    # 4. Residual Moisture Efficiency (0-20)
    moisture_idx = taluk.avg_moisture_index
    if water_source == "drip":
        moist_score = 17.0 + moisture_idx * 3.0
        moist_basis = f"Drip precision delivery paired with {taluk.name_en} moisture index ({moisture_idx:.2f})."
    elif water_source == "protective_borewell":
        moist_score = 13.5 + moisture_idx * 5.0
        moist_basis = f"Protective supplemental irrigation matches critical pod stages (index {moisture_idx:.2f})."
    else:  # rainfed_residual
        moist_score = 8.5 + moisture_idx * 9.0 + (2.0 if residue_mulch_retained else 0.0)
        moist_basis = (
            f"Rainfed residual profile in {taluk.name_en} (index {moisture_idx:.2f}, "
            f"{taluk.avg_rabi_rainfall_mm:.0f} mm Rabi avg)"
            + (" + residue mulch conservation" if residue_mulch_retained else "")
        )
    moist_score = _clamp(moist_score)

    # 5. Nutrient Cycling (0-20)
    nutr_score = 9.0
    if seed_treated_trichoderma:
        nutr_score += 4.5
    if soil_test_based_fertilizer:
        nutr_score += 3.5
    if 6.5 <= soil_ph <= 7.8:
        nutr_score += 3.0
        ph_note = f"pH {soil_ph:.1f} within favorable micronutrient window"
    elif soil_ph > 7.8:
        nutr_score -= 2.0
        ph_note = f"calcareous pH {soil_ph:.1f} locks Fe/Zn/P"
    else:
        nutr_score -= 1.0
        ph_note = f"acidic pH {soil_ph:.1f} limits Rhizobium nodulation"
    nutr_score = _clamp(nutr_score)
    nutr_basis = (
        f"{ph_note}; "
        + ("Trichoderma + biofertilizer seed priming" if seed_treated_trichoderma else "untreated seed")
        + ("; soil-test dosing" if soil_test_based_fertilizer else "")
    )

    rows = [
        RegenerativeIndicatorRow(
            indicator="Soil Organic Matter",
            score=som_score,
            rating=_rating(som_score),
            basis=som_basis,
        ),
        RegenerativeIndicatorRow(
            indicator="Ground Cover",
            score=cover_score,
            rating=_rating(cover_score),
            basis=cover_basis,
        ),
        RegenerativeIndicatorRow(
            indicator="Crop Rotation Diversity",
            score=rot_score,
            rating=_rating(rot_score),
            basis=rot_basis,
        ),
        RegenerativeIndicatorRow(
            indicator="Residual Moisture Efficiency",
            score=moist_score,
            rating=_rating(moist_score),
            basis=moist_basis,
        ),
        RegenerativeIndicatorRow(
            indicator="Nutrient Cycling",
            score=nutr_score,
            rating=_rating(nutr_score),
            basis=nutr_basis,
        ),
    ]

    total = round(sum(r.score for r in rows), 2)
    return min(100.0, max(0.0, total)), rows


def compute_taluk_baseline_score(taluk: TalukInfo) -> tuple[float, list[RegenerativeIndicatorRow]]:
    """Compute representative taluk-level baseline Regenerative Index for `/api/overview`."""
    return compute_regenerative_score(
        taluk=taluk,
        soil_type=taluk.dominant_soil,
        soil_ph=taluk.default_ph,
        variety="JG-11",
        water_source="rainfed_residual",
        previous_crop="Kharif Maize",
        organic_amendment_applied=False,
        residue_mulch_retained=True,
        seed_treated_trichoderma=True,
        soil_test_based_fertilizer=False,
    )


def _generate_gemini_regen_practices(
    *,
    lang: str,
    taluk_name: str,
    scan: dict | None,
    weather: dict | None,
    market: dict | None,
    field_stats: dict,
    indicators: list[dict],
) -> tuple[list[dict] | None, str]:
    """Use Gemini (gemini-3.1-flash-lite) to synthesize regenerative practices from live crop+weather+mandi."""
    import json
    import httpx
    from app.config import get_settings

    cfg = get_settings()
    if not cfg.has_gemini_key:
        return None, "deterministic_science"

    lang_name = "simple everyday Gadag Kannada (ಕನ್ನಡ script)" if lang == "kn" else "simple plain Indian English"
    evidence_str = json.dumps(
        {
            "taluk": taluk_name,
            "latest_crop_scan": scan,
            "live_weather": weather,
            "latest_mandi_price": market,
            "field_records": field_stats,
            "indicator_scores": [
                {"name": i["name_en"], "score": i["score"], "max": i["max_score"]}
                for i in indicators
            ],
        },
        ensure_ascii=False,
    )
    prompt = (
        f"You are an expert Bengal gram agronomist for Gadag District, Karnataka. "
        f"Analyze ALL live signals below (uploaded crop scan, live weather, latest APMC mandi price vs MSP, and field records). "
        f"Return STRICT JSON array of 4 tailored, 100% organic/regenerative practices in {lang_name}.\n"
        "Each object must have exactly these string keys:\n"
        '  "title": short action title (4-7 words),\n'
        '  "why_now": 1 sentence linking the specific crop scan / weather / mandi signal,\n'
        '  "action": 1-2 concrete steps the farmer can do today (zero chemical fungicide/pesticide dosages),\n'
        '  "priority": "high" | "medium" | "low"\n'
        f"Live signals:\n{evidence_str}\n"
        "Output ONLY the JSON array (no markdown fences, no commentary)."
    )
    url = (
        f"https://generativelanguage.googleapis.com/v1beta/models/"
        f"{cfg.gemini_vision_model}:generateContent"
    )
    payload = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {"temperature": 0.25, "maxOutputTokens": 900},
    }
    try:
        with httpx.Client(timeout=12.0) as client:
            resp = client.post(url, params={"key": cfg.gemini_api_key.strip()}, json=payload)
            resp.raise_for_status()
            data = resp.json()
        raw = (
            data.get("candidates", [{}])[0]
            .get("content", {})
            .get("parts", [{}])[0]
            .get("text", "")
            .strip()
        )
        if raw.startswith("```"):
            raw = raw.strip("`").lstrip("json").strip()
        parsed = json.loads(raw)
        if isinstance(parsed, list) and len(parsed) >= 2:
            cleaned: list[dict] = []
            for item in parsed[:4]:
                if isinstance(item, dict) and item.get("title") and item.get("action"):
                    cleaned.append(
                        {
                            "title": str(item["title"]).strip(),
                            "why_now": str(item.get("why_now", "")).strip(),
                            "action": str(item["action"]).strip(),
                            "priority": (
                                item.get("priority")
                                if item.get("priority") in ("high", "medium", "low")
                                else "medium"
                            ),
                        }
                    )
            if cleaned:
                return cleaned, "gemini_live_analysis"
    except Exception:
        pass
    return None, "deterministic_science"


def _deterministic_regen_practices(
    *,
    lang: str,
    taluk_name: str,
    scan: dict | None,
    weather: dict | None,
    market: dict | None,
) -> list[dict]:
    """Evidence-backed fallback practices when Gemini is unavailable."""
    is_kn = lang == "kn"
    pred = (scan or {}).get("predicted_class")
    temp_c = float((weather or {}).get("temperature_c") or 28.0)
    rain_5d = float((weather or {}).get("forecast_5d_rain_total_mm") or 0.0)
    vs_msp = float((market or {}).get("vs_msp_inr") or 0.0)

    items: list[dict] = []
    if pred in ("Dry Root Rot", "Fusarium Wilt"):
        items.append(
            {
                "priority": "high",
                "title": "ಮಣ್ಣಿನ ಹೊದಿಕೆ ಮತ್ತು ಟ್ರೈಕೋಡರ್ಮಾ" if is_kn else "Mulch & Trichoderma Root Shield",
                "why_now": (
                    f"ನಿಮ್ಮ ಇತ್ತೀಚಿನ ಸ್ಕ್ಯಾನ್‌ನಲ್ಲಿ {pred} ಕಂಡುಬಂದಿದ್ದು, ತಾಪಮಾನ {temp_c:.0f}°C ಇದೆ."
                    if is_kn
                    else f"Your latest scan detected {pred} while temperature is {temp_c:.1f}°C."
                ),
                "action": (
                    "ಸಾಲಿನ ಮಧ್ಯೆ 1.5–2 ಟನ್ ಒಣ ಹುಲ್ಲು ಹೊದಿಕೆ ಹಾಕಿ ಮತ್ತು ಟ್ರೈಕೋಡರ್ಮಾ (5 ಗ್ರಾಂ/ಲೀ) ನೀರಿನೊಂದಿಗೆ ಬುಡಕ್ಕೆ ಸಿಂಪಡಿಸಿ."
                    if is_kn
                    else "Spread 1.5–2 t/acre dry straw mulch between rows to cool soil and drench neighboring green plants with Trichoderma viride (5 g/L)."
                ),
            }
        )
    elif pred == "Ascochyta Blight":
        items.append(
            {
                "priority": "high",
                "title": "ಗಾಳಿ ಸಂಚಾರ ಮತ್ತು ಬೇವಿನ ಎಣ್ಣೆ" if is_kn else "Canopy Airflow & Neem Bio-Spray",
                "why_now": (
                    "ತೇವಾಂಶದಿಂದ ಬ್ಲೈಟ್ ಹರಡುವ ಸಾಧ್ಯತೆ ಇದೆ."
                    if is_kn
                    else "Ascochyta Blight spreads quickly in cool humid conditions."
                ),
                "action": (
                    "ಮೇಲಿನಿಂದ ನೀರು ಚಿಮುಕಿಸುವುದನ್ನು ನಿಲ್ಲಿಸಿ ಮತ್ತು ಬೇವಿನ ಎಣ್ಣೆ (3 ಮಿ.ಲೀ/ಲೀ) ಸಿಂಪಡಿಸಿ."
                    if is_kn
                    else "Avoid overhead irrigation and apply preventive neem oil (3 ml/L) with good row ventilation."
                ),
            }
        )
    elif pred == "Gram Pod Borer":
        items.append(
            {
                "priority": "high",
                "title": "ಫೆರೋಮೋನ್ ಬಲೆ ಮತ್ತು NSKE 5%" if is_kn else "Pheromone Traps & NSKE 5% Spray",
                "why_now": (
                    "ಕಾಯಿ ಕೊರಕ ಹುಳು ಕಾಣಿಸಿಕೊಂಡಿದೆ."
                    if is_kn
                    else "Gram Pod Borer detected in your latest uploaded crop photo."
                ),
                "action": (
                    "ಎಕರೆಗೆ 4 ಫೆರೋಮೋನ್ ಬಲೆ ಹಾಗೂ 10 ಪಕ್ಷಿ ತಾಣಗಳನ್ನು ಹಾಕಿ, ಸಂಜೆ NSKE 5% ಸಿಂಪಡಿಸಿ."
                    if is_kn
                    else "Install 4 pheromone traps and 10 bird perches/acre; spray NSKE 5% in the evening."
                ),
            }
        )
    else:
        items.append(
            {
                "priority": "medium",
                "title": "ಸಾವಯವ ಇಂಗಾಲ ಮತ್ತು ಮಲ್ಚಿಂಗ್" if is_kn else "Protect Canopy With Residue Mulch",
                "why_now": (
                    f"{taluk_name} ಭಾಗದಲ್ಲಿ ಪ್ರಸ್ತುತ {temp_c:.0f}°C ಬಿಸಿಲು ಇದೆ."
                    if is_kn
                    else f"Current {taluk_name} weather is {temp_c:.1f}°C with {rain_5d:.1f} mm 5-day rain."
                ),
                "action": (
                    "ಬೆಳೆ ಉಳಿಕೆಯನ್ನು ಹೊದಿಕೆಯಾಗಿ ಉಳಿಸಿ ಮತ್ತು ಎಡೆಕುಂಟೆ ಮೂಲಕ ತೇವಾಂಶ ಕಾಪಾಡಿ."
                    if is_kn
                    else "Maintain stubble mulch and shallow dust mulching to conserve residual Rabi moisture."
                ),
            }
        )

    items.append(
        {
            "priority": "high" if rain_5d < 2.0 and temp_c >= 30.0 else "medium",
            "title": "ರಕ್ಷಣಾತ್ಮಕ ತೇವಾಂಶ ನಿರ್ವಹಣೆ" if is_kn else "Smart Weather Moisture Pulse",
            "why_now": (
                f"ಮುಂದಿನ 5 ದಿನಗಳಲ್ಲಿ ಕೇವಲ {rain_5d:.1f} ಮಿ.ಮೀ ಮಳೆ ಮುನ್ಸೂಚನೆ ಇದೆ."
                if is_kn
                else f"5-day forecast shows {rain_5d:.1f} mm rain at {temp_c:.1f}°C."
            ),
            "action": (
                "ಕಪ್ಪು ಮಣ್ಣಿನಲ್ಲಿ ನೀರು ನಿಲ್ಲದಂತೆ ಹಗುರ ಹನಿ ಅಥವಾ ಪರ್ಯಾಯ ಸಾಲಿನ ನೀರಾವರಿ ನೀಡಿ."
                if is_kn
                else "Avoid ponding heavy water; give one light alternate-furrow or drip pulse if soil cracks at pod set."
            ),
        }
    )

    items.append(
        {
            "priority": "medium" if vs_msp < 0 else "low",
            "title": "ರಾಸಾಯನಿಕ ಖರ್ಚು ಕಡಿಮೆ ಮಾಡಿ" if is_kn else "Cut Input Costs for Better Margin",
            "why_now": (
                f"ಇಂದಿನ ಮಂಡಿ ದರ ಎಂಎಸ್‌ಪಿಗಿಂತ ₹{abs(vs_msp):.0f} {'ಹೆಚ್ಚು' if vs_msp >= 0 else 'ಕಡಿಮೆ'} ಇದೆ."
                if is_kn
                else f"Latest mandi rate is ₹{abs(vs_msp):.0f}/qtl {'above' if vs_msp >= 0 else 'below'} MSP."
            ),
            "action": (
                "ಅನಾವಶ್ಯಕ ರಾಸಾಯನಿಕ ಗೊಬ್ಬರ ಬದಲಿಗೆ ರೈಜೋಬಿಯಂ, ಪಿಎಸ್‌ಬಿ ಮತ್ತು ಕೊಟ್ಟಿಗೆ ಗೊಬ್ಬರ ಬಳಸಿ."
                if is_kn
                else "Replace excess synthetic fertilizer with Rhizobium + PSB biofertilizer and FYM to protect net profit."
            ),
        }
    )
    return items


def compute_live_regenerative_assessment(
    *,
    db: object,
    taluk: TalukInfo,
    lang: str = "en",
) -> dict:
    """Compute a valid, non-hardcoded 0-100 Regenerative Score from real crop scan, weather, mandi & logs."""
    from app.schemas.common import MSP_BENCHMARKS_INR_QTL, PRODUCTION_COST_INR_QTL
    from app.services.supabase_repo import fetch_latest_apmc_price
    from app.services.weather_service import get_taluk_weather

    # 1. Latest real crop scan from leaf_scans
    scan_data: dict | None = None
    try:
        res = (
            db.table("leaf_scans")  # type: ignore[attr-defined]
            .select("*")
            .eq("taluk_id", taluk.id)
            .order("created_at", desc=True)
            .limit(1)
            .execute()
        )
        rows = res.data or []
        if not rows:
            res_any = (
                db.table("leaf_scans")  # type: ignore[attr-defined]
                .select("*")
                .order("created_at", desc=True)
                .limit(1)
                .execute()
            )
            rows = res_any.data or []
        if rows:
            r = rows[0]
            scan_data = {
                "predicted_class": r.get("predicted_class"),
                "confidence": round(float(r.get("confidence") or 0), 3),
                "green_pct": round(float(r.get("green_pct") or 0), 1),
                "chlorosis_pct": round(float(r.get("chlorosis_pct") or 0), 1),
                "necrosis_pct": round(float(r.get("necrosis_pct") or 0), 1),
                "taluk_id": r.get("taluk_id"),
                "created_at": r.get("created_at"),
            }
    except Exception:
        scan_data = None

    # 2. Live taluk weather
    weather_data: dict | None = None
    try:
        wx = get_taluk_weather(taluk)
        if wx.live and wx.temp_c is not None:
            weather_data = {
                "condition_label": str(wx.condition or "Clear sky"),
                "temperature_c": round(float(wx.temp_c), 1),
                "humidity_pct": int(wx.humidity_pct) if wx.humidity_pct is not None else 0,
                "wind_speed_kmh": round(float(wx.wind_kmh), 1) if wx.wind_kmh is not None else 0.0,
                "forecast_5d_rain_total_mm": (
                    round(float(wx.rain_next_5d_mm), 1) if wx.rain_next_5d_mm is not None else 0.0
                ),
                "provider": wx.provider,
            }
    except Exception:
        weather_data = None

    # 3. Latest real APMC mandi price vs MSP
    market_data: dict | None = None
    msp_val = MSP_BENCHMARKS_INR_QTL["2027-28"]
    try:
        pr = fetch_latest_apmc_price(db, taluk.nearest_apmc, variety="JG-11")  # type: ignore[arg-type]
        if pr:
            modal = float(pr["modal_price_qtl"])
            market_data = {
                "apmc_name": taluk.nearest_apmc,
                "modal_price_qtl": round(modal, 0),
                "msp_inr_qtl": round(msp_val, 0),
                "vs_msp_inr": round(modal - msp_val, 0),
                "production_cost_inr_qtl": PRODUCTION_COST_INR_QTL,
                "recorded_date": str(pr.get("recorded_date") or ""),
            }
    except Exception:
        market_data = None

    # 4. Real farmer field logs
    field_stats: dict = {"count": 0, "adoption_pct": None, "avg_yield_qtl_acre": None}
    try:
        lres = (
            db.table("field_logs")  # type: ignore[attr-defined]
            .select("*")
            .eq("taluk_id", taluk.id)
            .execute()
        )
        lrows = lres.data or []
        if lrows:
            followed = sum(1 for x in lrows if x.get("advisory_followed"))
            yields = [
                float(x["yield_qtl_acre"])
                for x in lrows
                if x.get("yield_qtl_acre") is not None and float(x["yield_qtl_acre"]) > 0
            ]
            field_stats = {
                "count": len(lrows),
                "adoption_pct": round((followed / len(lrows)) * 100.0, 1),
                "avg_yield_qtl_acre": round(sum(yields) / len(yields), 2) if yields else None,
            }
    except Exception:
        pass

    # --- Compute 5 Transparent Evidence-Driven Indicators (0-20 each) ---
    indicators: list[dict] = []

    # A. Crop Canopy Health (strictly from real leaf scan pixel ratios)
    if scan_data is not None:
        g = scan_data["green_pct"]
        n = scan_data["necrosis_pct"]
        c = scan_data["chlorosis_pct"]
        canopy_score = round(max(0.0, min(20.0, (g * 0.22) - (n * 0.14) - (c * 0.06))), 1)
        canopy_basis_en = f"Measured from uploaded scan ({scan_data['predicted_class']}): {g:.1f}% green, {c:.1f}% yellow, {n:.1f}% brown."
        canopy_basis_kn = f"ಅಪ್‌ಲೋಡ್ ಮಾಡಿದ ಚಿತ್ರದಿಂದ ({scan_data['predicted_class']}): {g:.1f}% ಹಸಿರು, {c:.1f}% ಹಳದಿ, {n:.1f}% ಕಂದು."
        canopy_live = True
    else:
        canopy_score = None
        canopy_basis_en = "No crop photo uploaded yet. Scan a Bengal gram leaf or pod to measure real canopy health."
        canopy_basis_kn = "ಇನ್ನೂ ಬೆಳೆ ಚಿತ್ರ ಅಪ್‌ಲೋಡ್ ಆಗಿಲ್ಲ. ನೈಜ ಆರೋಗ್ಯ ಅಳೆಯಲು ಫೋಟೋ ಸ್ಕ್ಯಾನ್ ಮಾಡಿ."
        canopy_live = False

    indicators.append(
        {
            "id": "canopy",
            "name_en": "Crop Canopy Health",
            "name_kn": "ಬೆಳೆ ಎಲೆ ಆರೋಗ್ಯ",
            "score": canopy_score,
            "max_score": 20.0,
            "live": canopy_live,
            "rating": _rating(canopy_score) if canopy_score is not None else "Pending",
            "basis_en": canopy_basis_en,
            "basis_kn": canopy_basis_kn,
            "link_to": "/app/disease",
        }
    )

    # B. Disease & Root Resilience (strictly from real scan class + live weather stress)
    if scan_data is not None:
        cls_penalties = {
            "Healthy": 19.0,
            "Phosphorus Deficiency": 11.5,
            "Gram Pod Borer": 9.5,
            "Ascochyta Blight": 7.5,
            "Fusarium Wilt": 6.0,
            "Dry Root Rot": 4.5,
        }
        base_res = cls_penalties.get(str(scan_data["predicted_class"]), 10.0)
        if weather_data is not None:
            if scan_data["predicted_class"] == "Dry Root Rot" and weather_data["temperature_c"] >= 30.0:
                base_res -= 1.5
            elif scan_data["predicted_class"] == "Ascochyta Blight" and weather_data["humidity_pct"] >= 75:
                base_res -= 1.5
        res_score = round(max(0.0, min(20.0, base_res)), 1)
        res_basis_en = f"Based on real diagnosis ({scan_data['predicted_class']}) adjusted for live weather stress."
        res_basis_kn = f"ನೈಜ ತಪಾಸಣೆ ({scan_data['predicted_class']}) ಮತ್ತು ಈಗಿನ ಹವಾಮಾನದ ಒತ್ತಡದ ಆಧಾರದ ಮೇಲೆ."
        res_live = True
    else:
        res_score = None
        res_basis_en = "Pending crop image scan for disease/pest resilience scoring."
        res_basis_kn = "ರೋಗ ಮತ್ತು ಕೀಟ ನಿರೋಧಕತೆ ಅಳೆಯಲು ಬೆಳೆ ಫೋಟೋ ಸ್ಕ್ಯಾನ್ ಮಾಡಿ."
        res_live = False

    indicators.append(
        {
            "id": "resilience",
            "name_en": "Disease & Root Resilience",
            "name_kn": "ರೋಗ ಮತ್ತು ಬೇರು ಸದೃಢತೆ",
            "score": res_score,
            "max_score": 20.0,
            "live": res_live,
            "rating": _rating(res_score) if res_score is not None else "Pending",
            "basis_en": res_basis_en,
            "basis_kn": res_basis_kn,
            "link_to": "/app/disease",
        }
    )

    # C. Weather & Moisture Readiness (strictly from live weather)
    if weather_data is not None:
        t_c = weather_data["temperature_c"]
        rh = weather_data["humidity_pct"]
        r5 = weather_data["forecast_5d_rain_total_mm"]
        w_score = 13.0 + (taluk.avg_moisture_index * 6.0)
        if t_c > 31.0:
            w_score -= min(4.5, (t_c - 31.0) * 1.1)
        if rh < 35:
            w_score -= 2.0
        elif rh > 80:
            w_score -= 2.0
        if 1.0 <= r5 <= 20.0:
            w_score += 1.5
        elif r5 > 35.0:
            w_score -= 2.5
        w_score = round(max(0.0, min(20.0, w_score)), 1)
        w_basis_en = f"Live {taluk.name_en}: {t_c:.1f}°C, {rh}% humidity, {r5:.1f} mm 5-day rain ({weather_data['provider']})."
        w_basis_kn = f"ಲೈವ್ {taluk.name_kn}: {t_c:.1f}°C, {rh}% ಆರ್ದ್ರತೆ, {r5:.1f} mm 5-ದಿನದ ಮಳೆ."
        w_live = True
    else:
        w_score = None
        w_basis_en = "Live weather feed temporarily unavailable."
        w_basis_kn = "ಲೈವ್ ಹವಾಮಾನ ಮಾಹಿತಿ ತಾತ್ಕಾಲಿಕವಾಗಿ ಲಭ್ಯವಿಲ್ಲ."
        w_live = False

    indicators.append(
        {
            "id": "weather_moisture",
            "name_en": "Weather & Moisture Readiness",
            "name_kn": "ಹವಾಮಾನ ಮತ್ತು ತೇವಾಂಶ",
            "score": w_score,
            "max_score": 20.0,
            "live": w_live,
            "rating": _rating(w_score) if w_score is not None else "Pending",
            "basis_en": w_basis_en,
            "basis_kn": w_basis_kn,
            "link_to": "/app/weather",
        }
    )

    # D. Market & Margin Resilience (strictly from latest APMC modal price vs MSP)
    if market_data is not None:
        vs_msp = market_data["vs_msp_inr"]
        margin_over_cost = market_data["modal_price_qtl"] - market_data["production_cost_inr_qtl"]
        m_score = 12.0 + (vs_msp / 250.0) + (1.5 if margin_over_cost >= 2000 else 0.0)
        m_score = round(max(0.0, min(20.0, m_score)), 1)
        sign = "+" if vs_msp >= 0 else ""
        m_basis_en = f"{market_data['apmc_name']} APMC ({market_data['recorded_date']}): ₹{market_data['modal_price_qtl']:.0f}/qtl ({sign}₹{vs_msp:.0f} vs MSP)."
        m_basis_kn = f"{market_data['apmc_name']} ಎಪಿಎಂಸಿ: ₹{market_data['modal_price_qtl']:.0f}/ಕ್ವಿಂ ({sign}₹{vs_msp:.0f} ಎಂಎಸ್‌ಪಿ ಹೋಲಿಕೆ)."
        m_live = True
    else:
        m_score = None
        m_basis_en = "No recent APMC mandi price record found."
        m_basis_kn = "ಇತ್ತೀಚಿನ ಎಪಿಎಂಸಿ ಮಂಡಿ ದರ ದಾಖಲೆ ಲಭ್ಯವಿಲ್ಲ."
        m_live = False

    indicators.append(
        {
            "id": "market_margin",
            "name_en": "Market & Margin Resilience",
            "name_kn": "ಮಂಡಿ ಮತ್ತು ಆದಾಯ ಸ್ಥಿರತೆ",
            "score": m_score,
            "max_score": 20.0,
            "live": m_live,
            "rating": _rating(m_score) if m_score is not None else "Pending",
            "basis_en": m_basis_en,
            "basis_kn": m_basis_kn,
            "link_to": "/app/market",
        }
    )

    # E. Logged Practice Adoption (strictly from real field_logs)
    if field_stats["count"] > 0 and field_stats["adoption_pct"] is not None:
        p_score = round(max(0.0, min(20.0, (field_stats["adoption_pct"] / 100.0) * 20.0)), 1)
        p_basis_en = f"{field_stats['adoption_pct']:.0f}% practice adoption across {field_stats['count']} logged field records."
        p_basis_kn = f"{field_stats['count']} ದಾಖಲಿಸಿದ ಹೊಲಗಳಲ್ಲಿ {field_stats['adoption_pct']:.0f}% ಅಭ್ಯಾಸ ಪಾಲನೆ."
        p_live = True
    else:
        p_score = None
        p_basis_en = "No field logs recorded yet. Log your completed practices in Field Records."
        p_basis_kn = "ಇನ್ನೂ ಯಾವುದೇ ಹೊಲದ ದಾಖಲೆ ಇಲ್ಲ. ಪೂರ್ಣಗೊಳಿಸಿದ ಅಭ್ಯಾಸಗಳನ್ನು ದಾಖಲಿಸಿ."
        p_live = False

    indicators.append(
        {
            "id": "adoption",
            "name_en": "Logged Practice Adoption",
            "name_kn": "ದಾಖಲಿಸಿದ ಅಭ್ಯಾಸ ಪಾಲನೆ",
            "score": p_score,
            "max_score": 20.0,
            "live": p_live,
            "rating": _rating(p_score) if p_score is not None else "Pending",
            "basis_en": p_basis_en,
            "basis_kn": p_basis_kn,
            "link_to": "/app/logs",
        }
    )

    live_scores = [i["score"] for i in indicators if i["score"] is not None]
    live_count = sum(
        1 for s in (scan_data, weather_data, market_data, field_stats["count"] > 0) if s
    )
    if live_scores:
        # True weighted scale normalized across ONLY the signals that actually have real data
        total_score = round((sum(live_scores) / (len(live_scores) * 20.0)) * 100.0, 1)
        score_basis = "live_full" if live_count == 4 else "live_partial"
    else:
        total_score = None
        score_basis = "insufficient_data"

    practices, practice_engine = _generate_gemini_regen_practices(
        lang=lang,
        taluk_name=taluk.name_en,
        scan=scan_data,
        weather=weather_data,
        market=market_data,
        field_stats=field_stats,
        indicators=indicators,
    )
    if not practices:
        practices = _deterministic_regen_practices(
            lang=lang,
            taluk_name=taluk.name_en,
            scan=scan_data,
            weather=weather_data,
            market=market_data,
        )

    return {
        "taluk_id": taluk.id,
        "taluk_name_en": taluk.name_en,
        "taluk_name_kn": taluk.name_kn,
        "total_score": total_score,
        "score_basis": score_basis,
        "signals_connected": live_count,
        "signals_total": 4,
        "practice_engine": practice_engine,
        "signals": {
            "crop_scan": scan_data,
            "weather": weather_data,
            "market": market_data,
            "field_logs": field_stats,
        },
        "indicators": indicators,
        "practices": practices,
    }
