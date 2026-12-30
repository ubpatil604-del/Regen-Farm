"""3-Level Scientific Soil Intelligence & Nutrition Engine for Gadag Bengal Gram."""

from __future__ import annotations

import json
import re
from functools import lru_cache
from pathlib import Path
from typing import Any, Optional

from app.schemas.soil import (
    EightQuestionReport,
    ExpertMatchItem,
    NutrientAssessmentItem,
    ProblemSoilFinding,
    SoilAnalyzeRequest,
    SoilAnalyzeResponse,
    SoilMeasurementsInput,
    SuitabilityClass,
)

KNOWLEDGE_DIR = Path(__file__).resolve().parents[2] / "data" / "soil_knowledge"

# Approximate Gadag retail input prices (INR) for planning estimates only
_PRICE_PER_KG_INR = {
    "ssp": 10.5,      # Single Super Phosphate (16% P2O5, 11% S)
    "dap": 27.0,      # Di-Ammonium Phosphate (18% N, 46% P2O5)
    "urea": 6.0,      # Urea (46% N)
    "mop": 34.0,      # Muriate of Potash (60% K2O)
    "znso4": 95.0,    # Zinc Sulphate Heptahydrate (21% Zn)
    "feso4": 65.0,    # Ferrous Sulphate (19% Fe)
    "citric": 180.0,  # Citric acid
    "borax": 220.0,   # Borax
    "biofert_pack": 160.0,  # Rhizobium + PSB + Trichoderma per acre
}


@lru_cache(maxsize=1)
def load_soil_knowledge_base() -> dict[str, Any]:
    """Load all versioned JSON knowledge files from backend/data/soil_knowledge/."""
    files = {
        "general": "general_soil_parameters.json",
        "nutrients": "nutrient_reference_ranges.json",
        "suitability": "bengalgram_suitability.json",
        "gadag": "gadag_soil_benchmarks.json",
        "diagnostics": "soil_diagnostics.json",
        "rainfed": "rainfed_recommendations.json",
        "irrigated": "irrigated_recommendations.json",
        "organic": "organic_practices.json",
        "experts": "expert_matching_rules.json",
        "sources": "scientific_sources.json",
    }
    kb: dict[str, Any] = {}
    for key, filename in files.items():
        path = KNOWLEDGE_DIR / filename
        with path.open("r", encoding="utf-8") as fh:
            kb[key] = json.load(fh)
    return kb


def _fmt_val(val: Optional[float], unit: str = "") -> str:
    if val is None:
        return "Not Tested"
    return f"{val:.2f}".rstrip("0").rstrip(".") + (f" {unit}" if unit else "")


def _check_unit_integrity(m: SoilMeasurementsInput) -> tuple[list[str], Optional[float], Optional[float]]:
    """Validate reported units and P/K chemical forms without guessing unverified conversions."""
    warnings: list[str] = []

    if m.ec_ds_m is not None and m.ec_method == "unknown":
        warnings.append(
            "EC extraction method is unspecified. Salinity thresholds (>4.0 dS/m) require verified saturation paste (ECe) or calibrated 1:2.5 conversion."
        )

    for param, unit_str in (m.reported_units or {}).items():
        u = str(unit_str).strip().lower()
        if param in ("nitrogen", "phosphorus", "potassium") and "ppm" in u:
            if not (m.sampling_depth_cm and m.bulk_density_g_cm3):
                warnings.append(
                    f"Cannot automatically convert {param} from ppm to kg/ha without soil sampling depth (cm) and bulk density (g/cm3)."
                )
        if param == "ec" and u not in ("ds/m", "mmhos/cm", ""):
            warnings.append(f"Unexpected EC unit '{unit_str}'; expected dS/m.")

    elem_p = m.phosphorus_kg_ha
    if elem_p is not None and m.phosphorus_form == "P2O5":
        elem_p = round(elem_p / 2.29, 2)
        warnings.append(
            f"Phosphorus converted from P2O5 ({m.phosphorus_kg_ha} kg/ha) to elemental P ({elem_p} kg/ha) using 1 kg P = 2.29 kg P2O5."
        )

    elem_k = m.potassium_kg_ha
    if elem_k is not None and m.potassium_form == "K2O":
        elem_k = round(elem_k / 1.20, 2)
        warnings.append(
            f"Potassium converted from K2O ({m.potassium_kg_ha} kg/ha) to elemental K ({elem_k} kg/ha) using 1 kg K = 1.20 kg K2O."
        )

    return warnings, elem_p, elem_k


def _evaluate_nutrients(
    m: SoilMeasurementsInput,
    elem_p: Optional[float],
    elem_k: Optional[float],
    kb: dict[str, Any],
) -> list[NutrientAssessmentItem]:
    rules_by_id = {r["id"]: r for r in kb["nutrients"]["rules"]}
    mapping = [
        ("nut_n", "nitrogen_kg_ha", m.nitrogen_kg_ha, "kg/ha", "280 - 560 kg/ha", 560.0),
        ("nut_p", "phosphorus_kg_ha", elem_p, "kg/ha (elemental P)", "10 - 25 kg/ha", 25.0),
        ("nut_k", "potassium_kg_ha", elem_k, "kg/ha (elemental K)", "110 - 280 kg/ha", 280.0),
        ("nut_s", "sulphur_ppm", m.sulphur_ppm, "ppm", "> 10 ppm", None),
        ("nut_ca", "exchangeable_ca_bs_pct", m.exchangeable_ca_bs_pct, "% BS", "65 - 75% BS", 75.0),
        ("nut_mg", "exchangeable_mg_bs_pct", m.exchangeable_mg_bs_pct, "% BS", "10 - 15% BS", 15.0),
        ("nut_zn", "zinc_ppm", m.zinc_ppm, "ppm", "> 0.6 ppm", None),
        ("nut_fe", "iron_ppm", m.iron_ppm, "ppm", "> 4.5 ppm", None),
        ("nut_mn", "manganese_ppm", m.manganese_ppm, "ppm", "> 2.0 ppm", None),
        ("nut_cu", "copper_ppm", m.copper_ppm, "ppm", "> 0.2 ppm", None),
        ("nut_b", "boron_ppm", m.boron_ppm, "ppm", "> 0.5 ppm", 2.0),
    ]

    results: list[NutrientAssessmentItem] = []
    for rule_id, key, val, unit, ref_range, high_cap in mapping:
        rule = rules_by_id[rule_id]
        min_v = rule.get("min_value")
        status: str = "Not Tested"
        expert_req = False

        if val is not None:
            if min_v is not None and val < float(min_v):
                status = "Deficient"
                expert_req = rule_id in ("nut_ca", "nut_mg", "nut_cu", "nut_b")
            elif high_cap is not None and val > float(high_cap):
                status = "High" if rule_id in ("nut_n", "nut_p", "nut_k") else "Excess"
                if rule_id == "nut_b":
                    expert_req = True
            else:
                status = "Sufficient"

        results.append(
            NutrientAssessmentItem(
                key=key,
                parameter_name=rule["parameter_name"],
                category=rule["category"],
                measured_display=_fmt_val(val, unit),
                measured_value=val,
                unit=unit,
                reference_range=ref_range,
                status=status,  # type: ignore[arg-type]
                importance=rule["importance"],
                symptoms=rule["symptoms"],
                causes=rule["causes"],
                corrective=rule["corrective"],
                organic_alternative=rule["organic"],
                expert_required=expert_req,
                scientific_reference=f"{rule['source_document']} (p.{rule['source_page']})",
                verification_status=rule["verification_status"],
            )
        )
    return results


def _evaluate_level1_general_health(
    m: SoilMeasurementsInput,
    nutrients: list[NutrientAssessmentItem],
) -> dict[str, Any]:
    """Level 1: General Physical, Chemical, and Biological Soil Health."""
    ph_status = "Not Tested"
    if m.ph is not None:
        if 6.5 <= m.ph <= 7.5:
            ph_status = "Ideal (6.5-7.5)"
        elif 6.0 <= m.ph <= 8.0:
            ph_status = "Acceptable (6.0-8.0)"
        elif m.ph < 6.0:
            ph_status = "Acidic (<6.0)"
        else:
            ph_status = "Alkaline (>8.0)"

    salinity_status = "Not Tested"
    if m.ec_ds_m is not None:
        if m.ec_ds_m < 1.0:
            salinity_status = "Low Salinity (<1.0 dS/m)"
        elif m.ec_ds_m <= 4.0:
            salinity_status = "Moderate Salinity (1.0-4.0 dS/m)"
        else:
            salinity_status = "Saline Concern (>4.0 dS/m)"

    oc_status = "Not Tested"
    if m.organic_carbon_pct is not None:
        if m.organic_carbon_pct < 0.50:
            oc_status = "Low (<0.50%)"
        elif m.organic_carbon_pct <= 0.75:
            oc_status = "Medium (0.50-0.75%)"
        else:
            oc_status = "High (>0.75%)"

    cec_status = "Not Tested"
    if m.cec_cmol_kg is not None:
        if m.cec_cmol_kg < 5.0:
            cec_status = "Poor Nutrient Retention (<5 cmol(+)/kg)"
        elif m.cec_cmol_kg < 15.0:
            cec_status = "Moderate Retention (5-15 cmol(+)/kg)"
        else:
            cec_status = "Good Retention (15-25+ cmol(+)/kg)"

    esp_status = "Not Tested"
    if m.esp_pct is not None:
        if m.esp_pct < 5.0:
            esp_status = "Preferred (<5%)"
        elif m.esp_pct < 15.0:
            esp_status = "Moderate (5-15%)"
        else:
            esp_status = "Sodicity Hazard (>=15%)"

    sar_status = "Not Tested"
    if m.sar is not None:
        sar_status = "Normal (<13)" if m.sar < 13.0 else "Elevated (>=13)"

    bs_status = "Not Tested"
    if m.base_saturation_pct is not None:
        if 60.0 <= m.base_saturation_pct <= 80.0:
            bs_status = "Reference Range (60-80%)"
        elif m.base_saturation_pct < 60.0:
            bs_status = "Below 60% (Leached/Acidic tendency)"
        else:
            bs_status = "Above 80% (Base-saturated/Calcareous)"

    caco3_status = "Not Tested"
    if m.caco3_pct is not None:
        caco3_status = "Normal (<5%)" if m.caco3_pct < 5.0 else f"Calcareous ({m.caco3_pct:.1f}%)"

    deficient_count = sum(1 for n in nutrients if n.status == "Deficient")
    tested_nutrients = sum(1 for n in nutrients if n.status != "Not Tested")

    return {
        "physical": {
            "local_soil_class": m.local_soil_class or "Unknown",
            "texture": m.soil_texture or "Not Tested",
            "color": m.soil_color or "Not Tested",
            "effective_depth_cm": m.effective_depth_cm if m.effective_depth_cm is not None else "Not Tested",
            "drainage": "Poor Drainage Reported" if m.poor_drainage else "Normal / Not Flagged",
            "water_retention": "High residual retention (Black soil)" if m.local_soil_class == "Yere Bhumi" else "Moderate-to-Low (Red/Mixed)" if m.local_soil_class == "Masari" else "Depends on texture & OC",
        },
        "chemical": {
            "ph": ph_status,
            "salinity_ec": salinity_status,
            "sodicity_esp": esp_status,
            "sar": sar_status,
            "cec": cec_status,
            "base_saturation": bs_status,
            "caco3": caco3_status,
        },
        "biological_and_fertility": {
            "organic_carbon": oc_status,
            "tested_nutrients": tested_nutrients,
            "deficient_nutrients": deficient_count,
            "microbial_note": "Organic matter & neutral pH (6.5-7.5) sustain Rhizobium and earthworm activity.",
        },
    }


def _evaluate_level2_suitability(m: SoilMeasurementsInput) -> dict[str, Any]:
    """Level 2: Dedicated Bengal Gram Suitability (no arbitrary percentages, explicit interval handling)."""
    reasons: list[str] = []
    uncovered_notes: list[str] = []
    has_risk = False
    needs_improvement = False
    tested_core = 0

    # 1. Soil pH
    if m.ph is not None:
        tested_core += 1
        if 6.0 <= m.ph <= 7.5:
            reasons.append(f"pH {m.ph:.1f} is in the Ideal Bengal gram range (6.0-7.5).")
        elif (5.5 <= m.ph < 6.0) or (7.5 < m.ph <= 8.2):
            needs_improvement = True
            reasons.append(f"pH {m.ph:.1f} is Tolerable (5.5-6.0 or 7.5-8.2); monitor nodulation & Fe/Zn.")
        elif 8.2 < m.ph <= 8.5:
            needs_improvement = True
            uncovered_notes.append(
                f"pH {m.ph:.1f} falls in the transitional 8.2-8.5 interval between Tolerable (<=8.2) and High-Risk (>8.5); treat with caution."
            )
            reasons.append(f"pH {m.ph:.1f} is above 8.2 (transitional alkalinity); Fe/Zn/P lockup likely.")
        else:
            has_risk = True
            reasons.append(
                f"pH {m.ph:.1f} poses High Risk (<5.5 inhibits Rhizobium; >8.5 causes severe alkalinity/sodicity risk)."
            )

    # 2. EC
    if m.ec_ds_m is not None:
        tested_core += 1
        if m.ec_method == "unknown":
            uncovered_notes.append("EC extraction method unknown; salinity suitability cannot be strictly confirmed.")
        if m.ec_ds_m < 1.0:
            reasons.append(f"EC {m.ec_ds_m:.2f} dS/m is Ideal (<1.0 dS/m) for salt-sensitive Bengal gram.")
        elif m.ec_ds_m <= 1.5:
            needs_improvement = True
            reasons.append(f"EC {m.ec_ds_m:.2f} dS/m is Tolerable (1.0-1.5 dS/m); avoid saline low spots.")
        elif m.ec_ds_m <= 2.0:
            needs_improvement = True
            uncovered_notes.append(
                f"EC {m.ec_ds_m:.2f} dS/m is in the 1.5-2.0 dS/m transitional band before severe pod-abortion risk (>2.0-3.0 dS/m)."
            )
            reasons.append(f"EC {m.ec_ds_m:.2f} dS/m shows elevated salt stress risk.")
        else:
            has_risk = True
            reasons.append(f"EC {m.ec_ds_m:.2f} dS/m exceeds 2.0 dS/m — significant salinity & pod abortion risk.")

    # 3. ESP
    if m.esp_pct is not None:
        if m.esp_pct < 5.0:
            reasons.append(f"ESP {m.esp_pct:.1f}% is Ideal (<5%).")
        elif m.esp_pct <= 10.0:
            needs_improvement = True
            reasons.append(f"ESP {m.esp_pct:.1f}% is Tolerable (5-10%); protect surface tilth.")
        elif m.esp_pct <= 15.0:
            needs_improvement = True
            uncovered_notes.append("ESP 10-15% is a transitional sodicity band below the 15% high-risk threshold.")
            reasons.append(f"ESP {m.esp_pct:.1f}% indicates emerging sodicity concern.")
        else:
            has_risk = True
            reasons.append(f"ESP {m.esp_pct:.1f}% > 15% — High Risk of clay crusting, poor drainage, and Fusarium wilt.")

    # 4. Organic Carbon
    if m.organic_carbon_pct is not None:
        tested_core += 1
        if m.organic_carbon_pct >= 0.50:
            reasons.append(f"Organic Carbon {m.organic_carbon_pct:.2f}% meets preferred target (>=0.50%).")
        elif m.organic_carbon_pct >= 0.35:
            needs_improvement = True
            reasons.append(f"Organic Carbon {m.organic_carbon_pct:.2f}% is Tolerable (0.35-0.50%); add FYM/compost.")
        else:
            needs_improvement = True
            reasons.append(f"Organic Carbon {m.organic_carbon_pct:.2f}% < 0.35% — low residual moisture storage.")

    # 5. CaCO3
    if m.caco3_pct is not None:
        if m.caco3_pct < 5.0:
            reasons.append(f"Free CaCO3 {m.caco3_pct:.1f}% is Ideal (<5%).")
        elif m.caco3_pct <= 10.0:
            needs_improvement = True
            reasons.append(f"Free CaCO3 {m.caco3_pct:.1f}% is Tolerable (5-10%); monitor P/Fe/Zn.")
        elif m.caco3_pct <= 15.0:
            needs_improvement = True
            uncovered_notes.append("Free CaCO3 10-15% is a transitional calcareous band.")
            reasons.append(f"Free CaCO3 {m.caco3_pct:.1f}% increases Fe/P fixation risk.")
        else:
            has_risk = True
            reasons.append(f"Free CaCO3 {m.caco3_pct:.1f}% > 15% — induces severe iron and phosphorus deficiency.")

    # 6. Physical & Waterlogging
    if m.waterlogging_hours is not None and m.waterlogging_hours > 24.0:
        has_risk = True
        reasons.append(
            f"Standing water ({m.waterlogging_hours:.0f} hrs > 24h) poses severe Fusarium wilt & root rot risk."
        )
    if m.poor_drainage:
        needs_improvement = True
        reasons.append("Poor drainage reported — open surface drainage furrows required.")
    if m.effective_depth_cm is not None and m.effective_depth_cm < 60.0:
        needs_improvement = True
        reasons.append(
            f"Effective depth {m.effective_depth_cm:.0f} cm is below the 60-90 cm candidate benchmark; protective irrigation may be needed."
        )

    classification: SuitabilityClass
    if tested_core == 0 and m.waterlogging_hours is None and m.effective_depth_cm is None:
        classification = "Insufficient Data"
        reasons.append("At least Soil pH, EC, or Organic Carbon is needed to classify Bengal gram suitability.")
    elif has_risk:
        classification = "Significant Risk"
    elif needs_improvement:
        classification = "Suitable With Improvements"
    elif tested_core >= 3:
        classification = "Highly Suitable"
    else:
        classification = "Suitable"

    return {
        "classification": classification,
        "reasons": reasons,
        "uncovered_interval_notes": uncovered_notes,
        "nodulation_outlook": (
            "Favorable for Rhizobium nodulation"
            if (m.ph is not None and 6.0 <= m.ph <= 7.8 and not m.poor_drainage)
            else "Needs Rhizobium + PSB + Trichoderma biopriming due to pH/drainage/missing data"
        ),
    }


def _evaluate_problem_soils(
    m: SoilMeasurementsInput,
    nutrients: list[NutrientAssessmentItem],
    kb: dict[str, Any],
) -> list[ProblemSoilFinding]:
    cond_map = {c["id"]: c for c in kb["diagnostics"]["conditions"]}
    findings: list[ProblemSoilFinding] = []

    def add_finding(cid: str, severity: str, evidence: list[str]) -> None:
        c = cond_map[cid]
        findings.append(
            ProblemSoilFinding(
                id=cid,
                name=c["name"],
                severity=severity,  # type: ignore[arg-type]
                meaning=c["meaning"],
                supporting_measurements=evidence,
                impact_on_bengal_gram=c["impact_on_bengal_gram"],
                additional_tests_required=c["additional_tests"],
                management_options=c["management"],
                expert_role_needed=c["expert_needed"],
                verification_status=c["verification_status"],
            )
        )

    ec_ok_method = m.ec_method != "unknown"
    ec_high = ec_ok_method and m.ec_ds_m is not None and m.ec_ds_m > 4.0
    esp_high = (m.esp_pct is not None and m.esp_pct > 15.0) or (m.sar is not None and m.sar >= 13.0)

    if ec_high and esp_high:
        add_finding("saline_sodic_soil", "alert", [f"EC = {m.ec_ds_m} dS/m", f"ESP/SAR = {m.esp_pct or m.sar}"])
    elif ec_high and (m.ph is None or m.ph < 8.5) and (m.esp_pct is None or m.esp_pct < 15.0):
        add_finding("saline_soil", "alert", [f"EC = {m.ec_ds_m} dS/m (>4.0)", f"pH = {m.ph if m.ph is not None else 'Not Tested'}"])
    elif esp_high and (m.ec_ds_m is None or m.ec_ds_m < 4.0) and (m.ph is None or m.ph > 8.5):
        add_finding("sodic_soil", "alert", [f"ESP = {m.esp_pct}% (>15%)", f"pH = {m.ph if m.ph is not None else 'Not Tested'}"])

    if m.ph is not None and m.ph < 5.5:
        add_finding("acidic_soil", "alert", [f"pH = {m.ph:.1f} (<5.5)"])

    if (m.caco3_pct is not None and m.caco3_pct > 10.0) or (m.ph is not None and m.ph > 7.8):
        ev = []
        if m.ph is not None and m.ph > 7.8:
            ev.append(f"pH = {m.ph:.1f} (>7.8)")
        if m.caco3_pct is not None and m.caco3_pct > 10.0:
            ev.append(f"CaCO3 = {m.caco3_pct:.1f}% (>10%)")
        add_finding("calcareous_soil", "caution", ev)

    if m.waterlogging_hours is not None and m.waterlogging_hours > 24.0:
        add_finding("waterlogged_soil", "alert", [f"Standing water = {m.waterlogging_hours:.0f} hours (>24h)"])

    if m.organic_carbon_pct is not None and m.organic_carbon_pct < 0.50:
        sev = "alert" if m.organic_carbon_pct < 0.35 else "caution"
        add_finding("low_organic_carbon", sev, [f"Organic Carbon = {m.organic_carbon_pct:.2f}% (<0.50%)"])

    if m.cec_cmol_kg is not None and m.cec_cmol_kg < 5.0:
        add_finding("poor_nutrient_retention", "caution", [f"CEC = {m.cec_cmol_kg:.1f} cmol(+)/kg (<5)"])

    def_names = [n.parameter_name for n in nutrients if n.status == "Deficient"]
    if len(def_names) >= 2:
        add_finding("nutrient_depleted_soil", "caution", [f"{len(def_names)} deficient: {', '.join(def_names[:4])}"])

    if m.soil_compaction or (m.effective_depth_cm is not None and m.effective_depth_cm < 60.0):
        ev = []
        if m.effective_depth_cm is not None and m.effective_depth_cm < 60.0:
            ev.append(f"Effective depth = {m.effective_depth_cm:.0f} cm (<60 cm)")
        if m.soil_compaction:
            ev.append("Subsurface compaction reported")
        add_finding("compacted_soil", "caution", ev)

    if m.poor_drainage:
        add_finding("poor_drainage", "caution", ["Poor surface/subsurface drainage reported"])

    return findings


def _compute_nutrition_plan(
    req: SoilAnalyzeRequest,
    elem_p: Optional[float],
    elem_k: Optional[float],
    nutrients: list[NutrientAssessmentItem],
    kb: dict[str, Any],
) -> dict[str, Any]:
    """Separate Rainfed vs Irrigated vs Residual Moisture nutrition planning using Verified rules only."""
    m = req.measurements
    is_irrigated = req.irrigation_regime == "irrigated"
    rule = kb["irrigated"]["rules"][0] if is_irrigated else kb["rainfed"]["rules"][0]
    assert rule["verification_status"] == "Verified"

    # Base N:P2O5:K2O in kg/ha from verified UAS Dharwad / ARS Konnur Gadag rules
    n_kg_ha = 25.0 if is_irrigated else 12.5
    p2o5_kg_ha = 50.0 if is_irrigated else 25.0
    k2o_kg_ha = 25.0 if is_irrigated else 12.5

    adjustments: list[str] = []

    # Account for biological N fixation & previous crop / FYM
    prev_lower = req.previous_crop.lower()
    if any(k in prev_lower for k in ("green gram", "black gram", "soybean", "groundnut")):
        n_kg_ha = max(10.0, n_kg_ha - 5.0)
        adjustments.append("Starter N reduced by 5 kg/ha after Kharif legume residue.")
    if req.fym_applied_recently:
        n_kg_ha = max(10.0, n_kg_ha - 2.5)
        adjustments.append("Starter N adjusted for recent FYM/compost application.")

    # Do not recommend unnecessary K when soil K is High (>280 kg/ha)
    if elem_k is not None and elem_k > 280.0:
        k2o_kg_ha = 0.0
        adjustments.append(f"Potash (K2O) skipped (0 kg/ha) because soil K is High ({elem_k:.0f} > 280 kg/ha).")
    elif elem_k is not None and elem_k >= 110.0 and not is_irrigated:
        k2o_kg_ha = 0.0
        adjustments.append("Potash (K2O) skipped in rainfed plot with Medium soil K (110-280 kg/ha).")

    # Adjust P2O5 if soil P is already High (>25 kg/ha)
    if elem_p is not None and elem_p > 25.0:
        p2o5_kg_ha = round(p2o5_kg_ha * 0.5, 1)
        adjustments.append(f"Phosphorus (P2O5) halved because soil P is High ({elem_p:.1f} > 25 kg/ha).")

    # Convert ha -> acre (1 ha = 2.47105 acres)
    ha_per_acre = 0.404686
    n_acre = round(n_kg_ha * ha_per_acre, 1)
    p2o5_acre = round(p2o5_kg_ha * ha_per_acre, 1)
    k2o_acre = round(k2o_kg_ha * ha_per_acre, 1)

    # Product conversion: SSP (16% P2O5, 11% S) + Urea (46% N) + MOP (60% K2O)
    ssp_kg_acre = round(p2o5_acre / 0.16, 1)
    urea_kg_acre = round(n_acre / 0.46, 1)
    mop_kg_acre = round(k2o_acre / 0.60, 1)

    # Micronutrients triggered by soil test
    zn_needed = m.zinc_ppm is not None and m.zinc_ppm < 0.6
    fe_needed = (m.iron_ppm is not None and m.iron_ppm < 4.5) or (m.ph is not None and m.ph > 7.8)
    b_needed = m.boron_ppm is not None and m.boron_ppm < 0.5

    znso4_kg_acre = 8.0 if zn_needed else 0.0  # ~20 kg/ha
    feso4_kg_acre = 2.0 if fe_needed else 0.0  # 2 foliar sprays of 0.5% (1 kg/200L/acre each)
    borax_kg_acre = 0.4 if b_needed else 0.0   # 0.2% foliar spray

    acres = req.acreage
    cost_per_acre = round(
        ssp_kg_acre * _PRICE_PER_KG_INR["ssp"]
        + urea_kg_acre * _PRICE_PER_KG_INR["urea"]
        + mop_kg_acre * _PRICE_PER_KG_INR["mop"]
        + znso4_kg_acre * _PRICE_PER_KG_INR["znso4"]
        + feso4_kg_acre * _PRICE_PER_KG_INR["feso4"]
        + borax_kg_acre * _PRICE_PER_KG_INR["borax"]
        + _PRICE_PER_KG_INR["biofert_pack"],
        0,
    )
    total_cost = round(cost_per_acre * acres, 0)

    cart_note = None
    if req.cartloads_count is not None:
        if req.cart_capacity_kg is not None:
            tonnes = round((req.cartloads_count * req.cart_capacity_kg) / 1000.0, 2)
            cart_note = f"{req.cartloads_count} cartloads x {req.cart_capacity_kg:.0f} kg = {tonnes} tonnes FYM."
        else:
            cart_note = "Cartloads cannot be converted to tonnes without measured cart capacity (kg)."

    return {
        "regime_label": rule["irrigation_conditions"],
        "rule_source": f"{rule['source_document']} (p.{rule['source_page']})",
        "verification_status": rule["verification_status"],
        "npk_kg_ha": {"N": n_kg_ha, "P2O5": p2o5_kg_ha, "K2O": k2o_kg_ha},
        "npk_kg_acre": {"N": n_acre, "P2O5": p2o5_acre, "K2O": k2o_acre},
        "products_per_acre": {
            "ssp_kg": ssp_kg_acre,
            "urea_kg": urea_kg_acre,
            "mop_kg": mop_kg_acre,
            "znso4_kg": znso4_kg_acre,
            "feso4_foliar_kg": feso4_kg_acre,
            "borax_foliar_kg": borax_kg_acre,
            "biofertilizer_pack": "Rhizobium + PSB + Trichoderma",
        },
        "products_total_field": {
            "acres": acres,
            "ssp_kg": round(ssp_kg_acre * acres, 1),
            "urea_kg": round(urea_kg_acre * acres, 1),
            "mop_kg": round(mop_kg_acre * acres, 1),
            "znso4_kg": round(znso4_kg_acre * acres, 1),
            "feso4_foliar_kg": round(feso4_kg_acre * acres, 1),
        },
        "estimated_cost_inr_per_acre": cost_per_acre,
        "estimated_total_cost_inr": total_cost,
        "adjustments": adjustments,
        "cart_conversion_note": cart_note,
        "application_schedule": [
            {
                "timing": "2-3 weeks before sowing",
                "action": "Apply 5-7.5 t/ha (2-3 t/acre) well-decomposed FYM/compost if organic carbon < 0.50%.",
            },
            {
                "timing": "At sowing (Day 0)",
                "action": f"Treat seed with Trichoderma + Rhizobium + PSB. Band-place {ssp_kg_acre} kg SSP + {urea_kg_acre} kg Urea"
                + (f" + {mop_kg_acre} kg MOP" if mop_kg_acre > 0 else "")
                + (f" + {znso4_kg_acre} kg ZnSO4" if znso4_kg_acre > 0 else "")
                + " per acre 5 cm below seed.",
            },
            {
                "timing": "25-30 DAS (Vegetative)",
                "action": (
                    "Spray 0.5% FeSO4 + 0.1% citric acid if upper leaves show yellowing."
                    if fe_needed
                    else "Inter-row hoeing (dust mulch) to conserve residual moisture."
                ),
            },
        ],
    }


def _match_experts(
    problem_soils: list[ProblemSoilFinding],
    nutrients: list[NutrientAssessmentItem],
    suitability: dict[str, Any],
    kb: dict[str, Any],
) -> list[ExpertMatchItem]:
    rules_by_key = {r["problem_key"]: r for r in kb["experts"]["rules"]}
    institutions = kb["experts"]["verified_institutions"]

    needed_keys: list[str] = []
    for p in problem_soils:
        if p.id == "acidic_soil":
            needed_keys.append("acidic_soil")
        elif p.id in ("saline_soil", "sodic_soil", "saline_sodic_soil"):
            needed_keys.append("saline_sodic")
        elif p.id == "low_organic_carbon":
            needed_keys.append("low_organic_carbon")
        elif p.id in ("waterlogged_soil", "poor_drainage"):
            needed_keys.append("poor_drainage")

    if any(n.status == "Deficient" and n.category == "primary" for n in nutrients):
        needed_keys.append("npk_deficiency")
    if any(n.status == "Deficient" and n.category == "micronutrient" for n in nutrients):
        needed_keys.append("micronutrient_deficiency")
    if suitability["classification"] in ("Significant Risk", "Insufficient Data"):
        needed_keys.append("crop_suitability")

    if not needed_keys:
        needed_keys.append("crop_suitability")

    seen_roles: set[str] = set()
    matches: list[ExpertMatchItem] = []
    for key in needed_keys:
        r = rules_by_key.get(key)
        if not r or r["specialist_role"] in seen_roles:
            continue
        seen_roles.add(r["specialist_role"])
        inst = next(
            (i for i in institutions if r["specialist_role"] in i["specialties"]),
            institutions[0],
        )
        matches.append(
            ExpertMatchItem(
                specialist_role=r["specialist_role"],
                institution_name=inst["name"],
                location=inst["location"],
                official_portal=inst.get("official_portal"),
                reason=r["reason"],
                verification_status=inst["verification_status"],
            )
        )
    return matches


def _build_8_question_report(
    req: SoilAnalyzeRequest,
    taluk_en: str,
    taluk_kn: str,
    suitability: dict[str, Any],
    problem_soils: list[ProblemSoilFinding],
    nutrients: list[NutrientAssessmentItem],
    nutrition_plan: dict[str, Any],
    experts: list[ExpertMatchItem],
) -> EightQuestionReport:
    def_list = [n.parameter_name for n in nutrients if n.status == "Deficient"]
    prob_names = [p.name for p in problem_soils]

    what_en = (
        f"Suitability: {suitability['classification']}. "
        + (f"Key concerns: {', '.join(prob_names)}." if prob_names else "No major problem-soil flags detected.")
    )
    what_kn = (
        f"ಕಡಲೆ ಬೆಳೆಗೆ ಮಣ್ಣಿನ ಯೋಗ್ಯತೆ: {suitability['classification']}. "
        + (f"ಗಮನಿಸಬೇಕಾದ ಅಂಶಗಳು: {', '.join(prob_names)}." if prob_names else "ಪ್ರಮುಖ ಮಣ್ಣಿನ ದೋಷಗಳು ಕಂಡುಬಂದಿಲ್ಲ.")
    )

    why_en = (
        f"In {taluk_en} ({req.measurements.local_soil_class or 'Gadag soil'}), "
        + (f"deficient nutrients: {', '.join(def_list)}. " if def_list else "tested nutrients are adequate. ")
        + (" ".join(suitability["reasons"][:2]))
    )
    why_kn = (
        f"{taluk_kn} ತಾಲೂಕಿನ ನಿಮ್ಮ ಹೊಲದಲ್ಲಿ "
        + (f"ಪೋಷಕಾಂಶ ಕೊರತೆ: {', '.join(def_list)}. " if def_list else "ಪರೀಕ್ಷಿಸಿದ ಪೋಷಕಾಂಶಗಳು ಸಮರ್ಪಕವಾಗಿವೆ. ")
        + "ಮಣ್ಣಿನ pH, ತೇವಾಂಶ ಮತ್ತು ಸಾವಯವ ಇಂಗಾಲ ಇದಕ್ಕೆ ಪ್ರಮುಖ ಕಾರಣ."
    )

    impact_en = (
        problem_soils[0].impact_on_bengal_gram
        if problem_soils
        else "Healthy taproot growth, strong Rhizobium nodulation, and stable pod filling are expected."
    )
    impact_kn = (
        "ಈ ಸಮಸ್ಯೆಯನ್ನು ಸರಿಪಡಿಸದಿದ್ದರೆ ಬೇರು ಬೆಳವಣಿಗೆ, ಹೂವು ಮತ್ತು ಕಾಯಿ ಕಟ್ಟುವಿಕೆಯ ಮೇಲೆ ಪರಿಣಾಮ ಬೀರಬಹುದು."
        if problem_soils
        else "ಬೇರು ಗಂಟುಗಳು ಚೆನ್ನಾಗಿ ಬೆಳೆದು ಉತ್ತಮ ಕಡಲೆ ಇಳುವರಿ ಬರುವ ನಿರೀಕ್ಷೆಯಿದೆ."
    )

    prod = nutrition_plan["products_per_acre"]
    do_en = (
        f"Use wilt-resistant {req.variety} with Trichoderma + Rhizobium + PSB seed treatment. "
        f"Apply basal SSP ({prod['ssp_kg']} kg/acre) + Urea ({prod['urea_kg']} kg/acre)"
        + (f" + ZnSO4 ({prod['znso4_kg']} kg/acre)" if prod["znso4_kg"] > 0 else "")
        + "."
    )
    do_kn = (
        f"{req.variety} ತಳಿಯ ಬೀಜಕ್ಕೆ ಟ್ರೈಕೋಡರ್ಮಾ + ರೈಜೋಬಿಯಂ + PSB ಲೇಪನ ಮಾಡಿ. "
        f"ಬಿತ್ತನೆ ವೇಳೆ ಎಕರೆಗೆ {prod['ssp_kg']} ಕೆಜಿ SSP + {prod['urea_kg']} ಕೆಜಿ ಯೂರಿಯಾ"
        + (f" + {prod['znso4_kg']} ಕೆಜಿ ಜಿಂಕ್ ಸಲ್ಫೇಟ್" if prod["znso4_kg"] > 0 else "")
        + " ನೀಡಿ."
    )

    how_much_en = (
        f"Total for {req.acreage} acres: {nutrition_plan['products_total_field']['ssp_kg']} kg SSP, "
        f"{nutrition_plan['products_total_field']['urea_kg']} kg Urea, "
        f"{nutrition_plan['products_total_field']['mop_kg']} kg MOP, "
        f"{nutrition_plan['products_total_field']['znso4_kg']} kg ZnSO4."
    )
    how_much_kn = (
        f"ಒಟ್ಟು {req.acreage} ಎಕರೆಗೆ: {nutrition_plan['products_total_field']['ssp_kg']} ಕೆಜಿ SSP, "
        f"{nutrition_plan['products_total_field']['urea_kg']} ಕೆಜಿ ಯೂರಿಯಾ, "
        f"{nutrition_plan['products_total_field']['mop_kg']} ಕೆಜಿ MOP, "
        f"{nutrition_plan['products_total_field']['znso4_kg']} ಕೆಜಿ ZnSO4 ಬೇಕಾಗುತ್ತದೆ."
    )

    when_en = "Apply FYM 2-3 weeks before sowing; band-place basal fertilizers at sowing; spray 0.5% FeSO4 at 25-30 DAS if yellowing appears."
    when_kn = "ಬಿತ್ತನೆಗೆ 2-3 ವಾರ ಮೊದಲು ಕೊಟ್ಟಿಗೆ ಗೊಬ್ಬರ ಹಾಕಿ; ಬಿತ್ತನೆ ಸಮಯದಲ್ಲಿ ಮೂಲ ಗೊಬ್ಬರ ನೀಡಿ; ಎಲೆ ಹಳದಿಯಾದರೆ 25-30 ದಿನದಲ್ಲಿ 0.5% FeSO4 ಸಿಂಪಡಿಸಿ."

    cost_en = f"Estimated input cost: ₹{nutrition_plan['estimated_cost_inr_per_acre']:,.0f}/acre (Total ₹{nutrition_plan['estimated_total_cost_inr']:,.0f} for {req.acreage} acres)."
    cost_kn = f"ಅಂದಾಜು ಗೊಬ್ಬರ ವೆಚ್ಚ: ಪ್ರತಿ ಎಕರೆಗೆ ₹{nutrition_plan['estimated_cost_inr_per_acre']:,.0f} (ಒಟ್ಟು ₹{nutrition_plan['estimated_total_cost_inr']:,.0f})."

    top_exp = experts[0]
    exp_en = f"Recommended specialist: {top_exp.specialist_role} at {top_exp.institution_name}. Reason: {top_exp.reason}"
    exp_kn = f"ಸಂಪರ್ಕಿಸಬೇಕಾದ ತಜ್ಞರು: {top_exp.institution_name} ({top_exp.specialist_role})."

    return EightQuestionReport(
        what_is_problem_en=what_en,
        what_is_problem_kn=what_kn,
        why_happening_en=why_en,
        why_happening_kn=why_kn,
        crop_impact_en=impact_en,
        crop_impact_kn=impact_kn,
        what_to_do_en=do_en,
        what_to_do_kn=do_kn,
        how_much_en=how_much_en,
        how_much_kn=how_much_kn,
        when_to_apply_en=when_en,
        when_to_apply_kn=when_kn,
        estimated_cost_en=cost_en,
        estimated_cost_kn=cost_kn,
        expert_advice_en=exp_en,
        expert_advice_kn=exp_kn,
    )


def analyze_soil_profile(req: SoilAnalyzeRequest) -> SoilAnalyzeResponse:
    """Run the complete 3-level Gadag Bengal Gram Soil Intelligence Engine."""
    kb = load_soil_knowledge_base()
    m = req.measurements

    unit_warnings, elem_p, elem_k = _check_unit_integrity(m)
    nutrients = _evaluate_nutrients(m, elem_p, elem_k, kb)
    level1 = _evaluate_level1_general_health(m, nutrients)
    level2 = _evaluate_level2_suitability(m)
    problem_soils = _evaluate_problem_soils(m, nutrients, kb)
    nutrition_plan = _compute_nutrition_plan(req, elem_p, elem_k, nutrients, kb)
    experts = _match_experts(problem_soils, nutrients, level2, kb)

    taluk_info = next(
        (t for t in kb["gadag"]["taluks"] if t["id"] == req.taluk_id),
        kb["gadag"]["taluks"][0],
    )

    all_17 = [
        ("Nitrogen (N)", m.nitrogen_kg_ha),
        ("Phosphorus (P)", m.phosphorus_kg_ha),
        ("Potassium (K)", m.potassium_kg_ha),
        ("Sulphur (S)", m.sulphur_ppm),
        ("Zinc (Zn)", m.zinc_ppm),
        ("Iron (Fe)", m.iron_ppm),
        ("Copper (Cu)", m.copper_ppm),
        ("Manganese (Mn)", m.manganese_ppm),
        ("Boron (B)", m.boron_ppm),
        ("Soil pH", m.ph),
        ("Electrical Conductivity (EC)", m.ec_ds_m),
        ("Organic Carbon (OC)", m.organic_carbon_pct),
        ("Cation Exchange Capacity (CEC)", m.cec_cmol_kg),
        ("Exchangeable Sodium % (ESP)", m.esp_pct),
        ("Sodium Adsorption Ratio (SAR)", m.sar),
        ("Base Saturation (BS)", m.base_saturation_pct),
        ("Calcium Carbonate (CaCO3)", m.caco3_pct),
    ]
    tested_count = sum(1 for _, v in all_17 if v is not None)
    not_tested = [label for label, v in all_17 if v is None]

    next_tests: list[str] = []
    if m.ph is not None and m.ph < 5.5:
        next_tests.append("Shoemaker / SMP buffer pH Lime Requirement (LR) test before applying lime.")
    if (m.esp_pct is not None and m.esp_pct > 15.0) or (m.sar is not None and m.sar >= 13.0):
        next_tests.append("Laboratory Gypsum Requirement (GR) & irrigation water RSC test.")
    if len(not_tested) > 5:
        next_tests.append(f"Test missing Soil Health Card parameters ({', '.join(not_tested[:5])}) at nearest RSK/Govt lab.")
    if not next_tests:
        next_tests.append("Repeat Soil Health Card laboratory testing every 2 years before Rabi sowing.")

    report_8q = _build_8_question_report(
        req=req,
        taluk_en=taluk_info["name_en"],
        taluk_kn=taluk_info["name_kn"],
        suitability=level2,
        problem_soils=problem_soils,
        nutrients=nutrients,
        nutrition_plan=nutrition_plan,
        experts=experts,
    )

    consult_summary = (
        f"Farmer: {req.farmer_name} | Taluk: {taluk_info['name_en']} | Acreage: {req.acreage} ac | "
        f"Regime: {req.irrigation_regime} | Variety: {req.variety} | "
        f"pH: {_fmt_val(m.ph)} | EC: {_fmt_val(m.ec_ds_m, 'dS/m')} | OC: {_fmt_val(m.organic_carbon_pct, '%')} | "
        f"Suitability: {level2['classification']} | "
        f"Flags: {', '.join(p.name for p in problem_soils) or 'None'}."
    )

    return SoilAnalyzeResponse(
        disclaimer="Application-generated agronomic advisory report. Not an official Government Soil Health Card.",
        taluk_id=req.taluk_id,
        taluk_name_en=taluk_info["name_en"],
        taluk_name_kn=taluk_info["name_kn"],
        acreage=req.acreage,
        irrigation_regime=req.irrigation_regime,
        variety=req.variety,
        level1_general_health=level1,
        level2_suitability=level2,
        level3_gadag_context={
            "disclaimer": kb["gadag"]["disclaimer"],
            "agro_zone": kb["gadag"]["agro_climatic_zone"],
            "taluk_reference": taluk_info,
            "regional_observations": kb["gadag"]["regional_observations"],
            "soil_classes": kb["gadag"]["soil_classes"],
        },
        tested_parameter_count=tested_count,
        not_tested_parameters=not_tested,
        unit_warnings=unit_warnings,
        nutrients=nutrients,
        problem_soils=problem_soils,
        nutrition_plan=nutrition_plan,
        organic_practices=kb["organic"]["practices"],
        matched_experts=experts,
        consultation_summary=consult_summary,
        farmer_report=report_8q,
        next_testing_requirements=next_tests,
    )


def parse_soil_report_text(raw_text: str) -> dict[str, Any]:
    """Extract numeric SHC/lab values from OCR text or QR payload without fabricating missing fields."""
    text = raw_text or ""
    extracted: dict[str, Optional[float]] = {}

    patterns = {
        "ph": r"(?:soil\s*ph|\bph\b)\s*[:=\-]?\s*(\d{1,2}(?:\.\d{1,2})?)",
        "ec_ds_m": r"(?:\bec\b|conductivity)\s*[:=\-]?\s*(\d{1,2}(?:\.\d{1,2})?)",
        "organic_carbon_pct": r"(?:organic\s*carbon|\boc\b|\bsoc\b)\s*[:=\-]?\s*(\d{1,2}(?:\.\d{1,2})?)",
        "nitrogen_kg_ha": r"(?:available\s*nitrogen|\bnitrogen\b|\bn\b)\s*[:=\-]?\s*(\d{2,4}(?:\.\d{1,2})?)",
        "phosphorus_kg_ha": r"(?:available\s*phosphorus|\bphosphorus\b|\bp\b)\s*[:=\-]?\s*(\d{1,3}(?:\.\d{1,2})?)",
        "potassium_kg_ha": r"(?:available\s*potassium|\bpotassium\b|\bk\b)\s*[:=\-]?\s*(\d{2,4}(?:\.\d{1,2})?)",
        "sulphur_ppm": r"(?:sulphur|sulfur|\bs\b)\s*[:=\-]?\s*(\d{1,3}(?:\.\d{1,2})?)",
        "zinc_ppm": r"(?:zinc|\bzn\b)\s*[:=\-]?\s*(\d{1,2}(?:\.\d{1,2})?)",
        "iron_ppm": r"(?:iron|\bfe\b)\s*[:=\-]?\s*(\d{1,3}(?:\.\d{1,2})?)",
        "boron_ppm": r"(?:boron|\bb\b)\s*[:=\-]?\s*(\d{1,2}(?:\.\d{1,2})?)",
        "manganese_ppm": r"(?:manganese|\bmn\b)\s*[:=\-]?\s*(\d{1,3}(?:\.\d{1,2})?)",
        "copper_ppm": r"(?:copper|\bcu\b)\s*[:=\-]?\s*(\d{1,2}(?:\.\d{1,2})?)",
    }
    for field, pat in patterns.items():
        m = re.search(pat, text, flags=re.IGNORECASE)
        if m:
            try:
                extracted[field] = float(m.group(1))
            except ValueError:
                extracted[field] = None
        else:
            extracted[field] = None

    return {
        "extracted": extracted,
        "extracted_count": sum(1 for v in extracted.values() if v is not None),
        "note": "Unextracted fields remain null (Not Tested) and must be verified by the farmer.",
    }
