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
