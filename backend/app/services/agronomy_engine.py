"""Deterministic KVK Hulkoti / UAS Dharwad agronomic rules engine for Gadag Bengal Gram."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Optional

from app.schemas.advisory import (
    AdvisoryGenerateRequest,
    ExplainableAdvisory,
    RabiStageItem,
    TransitionYearPlan,
)
from app.schemas.common import TalukInfo, WaterSource
from app.schemas.weather import TalukWeatherSummary
from app.services.dataset_loader import DatasetContext

_VARIETY_DAYS: dict[str, int] = {
    "JG-11": 98,
    "Super Annigeri-1": 100,
    "JAKI-9218": 105,
    "JG-14": 95,
    "Kabuli Kripa": 110,
}

_BASE_EVAPOTRANSPIRATION_MM: dict[str, float] = {
    "JG-11": 255.0,
    "Super Annigeri-1": 260.0,
    "JAKI-9218": 270.0,
    "JG-14": 245.0,
    "Kabuli Kripa": 295.0,
}


@dataclass(frozen=True)
class AgronomyEvaluation:
    calcareous_alkalinity_flag: bool
    calcareous_risk_note: str
    moisture_regime: WaterSource
    moisture_budget_mm: float
    advisory: ExplainableAdvisory
    rabi_calendar: list[RabiStageItem]
    three_year_plan: list[TransitionYearPlan]


def _compute_moisture_budget_mm(
    taluk: TalukInfo,
    variety: str,
    water_source: WaterSource,
) -> float:
    # Effective conserved soil moisture + Rabi rainfall fraction in Zone 3 Vertisol/Alfisol
    soil_storage = 55.0 if "black" in taluk.dominant_soil.lower() else 35.0
    effective_rain = taluk.avg_rabi_rainfall_mm * (0.48 + 0.25 * taluk.avg_moisture_index)
    rainfed_effective = soil_storage + effective_rain

    if water_source == "rainfed_residual":
        return round(rainfed_effective, 1)
    if water_source == "protective_borewell":
        # Two targeted supplemental irrigations (~38 mm each) at pre-flowering & pod-fill
        return round(rainfed_effective + 76.0, 1)
    # drip: high-efficiency pulsed scheduling matching evapotranspiration demand
    target_et = _BASE_EVAPOTRANSPIRATION_MM.get(variety, 260.0)
    return round(min(target_et, rainfed_effective + 105.0), 1)


def evaluate_agronomy(
    request: AdvisoryGenerateRequest,
    taluk: TalukInfo,
    regenerative_score: float,
    dataset_ctx: DatasetContext,
    weather: Optional[TalukWeatherSummary] = None,
) -> AgronomyEvaluation:
    """Apply KVK Hulkoti / UAS Dharwad rules strictly for Gadag Bengal Gram."""

    calcareous_flag = request.soil_ph > 7.8
    moisture_budget_mm = _compute_moisture_budget_mm(
        taluk=taluk,
        variety=request.variety,
        water_source=request.water_source,
    )
    target_et = _BASE_EVAPOTRANSPIRATION_MM.get(request.variety, 260.0)
    moisture_deficit = max(0.0, round(target_et - moisture_budget_mm, 1))

    prev_lower = request.previous_crop.lower()
    wilt_host_prev = any(
        k in prev_lower for k in ("gram", "chickpea", "cotton", "pigeonpea", "tur", "lentil")
    )

    # Calcareous Alkalinity Risk Assessment (mandatory trigger when soil_ph > 7.8)
    if calcareous_flag:
        calcareous_risk_note = (
            f"CALCAREOUS ALKALINITY ALERT (pH {request.soil_ph:.1f} > 7.8): "
            "High calcium carbonate in Gadag black soil restricts Fe, Zn, and P availability. "
            "Apply basal Zinc Sulphate (10 kg/acre) + gypsum/elemental sulfur and prepare "
            "foliar 0.5% FeSO4 + 0.1% citric acid spray at 25-30 DAS. Avoid flood irrigation."
        )
    else:
        calcareous_risk_note = (
            f"Soil pH {request.soil_ph:.1f} is within or below the 7.8 calcareous threshold. "
            "Standard basal SSP/DAP and Rhizobium + PSB seed inoculation remain effective."
        )

    # Core 5-part explainable advisory fields
    actions: list[str] = [
        f"Treat {request.variety} seed with Trichoderma viride (4 g/kg) followed by Rhizobium and PSB (25 g/kg each) prior to sowing.",
    ]
    if calcareous_flag:
        actions.append(
            "Incorporate 10 kg/acre ZnSO4 + 50 kg/acre gypsum basally, and schedule a 0.5% FeSO4 + 0.1% citric acid foliar spray at 25-30 DAS."
        )
    else:
        actions.append(
            "Apply soil-test balanced basal nutrition (10:20:0 kg N:P2O5/acre via SSP to supply sulfur) placed 5 cm below seed."
        )

    if request.water_source == "rainfed_residual":
        actions.append(
            "Establish an inter-row dust mulch via blade hoeing at 22-25 DAS to seal Vertisol shrinkage cracks and conserve residual moisture."
        )
    elif request.water_source == "protective_borewell":
        actions.append(
            "Schedule 1-2 protective alternate-furrow irrigations strictly at pre-flowering (35-40 DAS) and pod initiation (55-60 DAS); never pond standing water."
        )
    else:  # drip
        actions.append(
            "Run weekly drip pulses totaling 18-22 mm per cycle during flowering and pod fill while keeping canopy foliage dry to prevent Ascochyta."
        )

    what_to_do = " ".join(actions)
    when_to_do = (
        f"Seed biopriming and basal nutrition immediately at Rabi sowing (mid-October to first week of November for {taluk.name_en}); "
        + (
            "FeSO4 + citric acid foliar correction at 25-30 DAS; "
            if calcareous_flag
            else "dust mulching / inter-cultivation at 22-25 DAS; "
        )
        + "Helicoverpa pheromone trap installation (4 traps/acre) at 35 DAS and NSKE 5% spray at early podding (50-55 DAS)."
    )

    baseline_yld = dataset_ctx.taluk_yield_baselines.get(
        taluk.id,
        dataset_ctx.regional_baselines.get("district_avg_yield_qtl_per_acre", 5.8),
    )
    why_parts = [
        f"{taluk.name_en} ({taluk.dominant_soil}, Rabi rainfall {taluk.avg_rabi_rainfall_mm:.0f} mm, moisture index {taluk.avg_moisture_index:.2f}) "
        f"provides an effective {request.water_source} moisture budget of {moisture_budget_mm:.0f} mm against {target_et:.0f} mm crop demand for {request.variety}.",
        f"District/dataset baseline yield benchmark is {baseline_yld:.2f} qtl/acre ({dataset_ctx.mode}).",
    ]
    if calcareous_flag:
        why_parts.append(
            f"Recorded soil pH {request.soil_ph:.1f} exceeds the 7.8 UAS Dharwad calcareous lockout boundary, making chelated/acidified Fe+Zn correction essential."
        )
    if wilt_host_prev:
        why_parts.append(
            f"Previous crop ({request.previous_crop}) increases Fusarium wilt and dry root rot carryover, elevating Trichoderma seed treatment priority."
        )
    if weather and weather.live:
        temp_str = f"{weather.temp_c:.1f}°C" if weather.temp_c is not None else "N/A"
        rh_str = f"{weather.humidity_pct}%" if weather.humidity_pct is not None else "N/A"
        rain_str = (
            f"{weather.rain_next_5d_mm:.1f} mm"
            if weather.rain_next_5d_mm is not None
            else "0.0 mm"
        )
        why_parts.append(
            f"Current {taluk.name_en} weather ({weather.provider}: {temp_str}, {rh_str} RH, {weather.condition}, "
            f"{rain_str} 5-day rain forecast) is factored into disease & moisture timing."
        )
    why_recommended = " ".join(why_parts)

    expected_lift = "12-18%" if calcareous_flag or wilt_host_prev else "8-14%"
    expected_benefit = (
        f"Protects stand establishment and pod fill across {request.acreage:.1f} acres, targeting a {expected_lift} yield stabilization "
        f"around {round(baseline_yld * 1.1, 2):.2f} qtl/acre while minimizing reactive synthetic sprays."
    )

    # Honest calibrated confidence calculation
    confidence = 0.84
    if calcareous_flag:
        confidence -= 0.05
    if request.soil_ph > 8.5 or request.soil_ph < 5.5:
        confidence -= 0.08
    if request.variety == "Kabuli Kripa" and request.water_source == "rainfed_residual":
        confidence -= 0.10
    if wilt_host_prev and not request.seed_treated_trichoderma:
        confidence -= 0.04
    if dataset_ctx.mode == "CUSTOM_DATASET_MODE":
        confidence += 0.03
    if weather and weather.live and any(sig.severity == "alert" for sig in weather.signals):
        confidence -= 0.02
    confidence_score = round(max(0.50, min(0.95, confidence)), 4)

    caveat_parts = [
        f"Total seasonal moisture budget ({moisture_budget_mm:.0f} mm) leaves an estimated {moisture_deficit:.0f} mm gap vs peak ET demand if mid-November dry winds persist."
        if moisture_deficit > 20.0
        else f"Moisture supply ({moisture_budget_mm:.0f} mm) closely matches {request.variety} seasonal demand ({target_et:.0f} mm)."
    ]
    if request.variety == "Kabuli Kripa" and request.water_source == "rainfed_residual":
        caveat_parts.append(
            "HIGH RISK: Kabuli Kripa is moisture-sensitive; rainfed cultivation in Gadag frequently suffers pod shriveling and dry root rot."
        )
    if request.soil_ph > 8.4:
        caveat_parts.append(
            "Severe alkalinity (pH > 8.4) may require KVK Hulkoti soil saturation extract testing before sowing."
        )
    if wilt_host_prev:
        caveat_parts.append(
            f"Avoid consecutive legume/cotton sowing next year after {request.previous_crop}."
        )
    if weather and weather.live:
        for sig in weather.signals:
            if sig.severity in ("alert", "caution"):
                caveat_parts.append(f"WEATHER ({sig.title}): {sig.detail}")
    risk_caveats = " ".join(caveat_parts)

    if request.variety == "Kabuli Kripa" and request.water_source == "rainfed_residual":
        alternative_action = (
            "Switch to wilt-tolerant early Desi cultivar JG-11 or JG-14 under rainfed residual moisture, "
            "or restrict Kabuli Kripa solely to the acreage reachable by protective borewell/farm-pond irrigation."
        )
    elif calcareous_flag:
        alternative_action = (
            "If FeSO4 foliar spray cannot be applied on schedule, incorporate 1.5 tonnes/acre well-decomposed compost/FYM "
            "enriched with Trichoderma and micronutrient mixture in the seed furrow before sowing."
        )
    else:
        alternative_action = (
            "If late October rains delay sowing past Nov 10, swap to heat-tolerant JG-14 at a 10% higher seed rate (33 kg/acre) "
            "to compensate for shorter vegetative branching."
        )

    advisory = ExplainableAdvisory(
        what_to_do=what_to_do,
        when_to_do=when_to_do,
        why_recommended=why_recommended,
        expected_benefit=expected_benefit,
        confidence_score=confidence_score,
        risk_caveats=risk_caveats,
        alternative_action=alternative_action,
    )

    # 4-Stage Rabi Calendar
    stage_budgets = [
        round(moisture_budget_mm * 0.15, 1),
        round(moisture_budget_mm * 0.30, 1),
        round(moisture_budget_mm * 0.35, 1),
        round(moisture_budget_mm * 0.20, 1),
    ]
    rabi_calendar = [
        RabiStageItem(
            stage_code="S1",
            window="0-15 DAS Sowing",
            title="Biopriming, Basal Sulfur/Zinc & Line Sowing",
            key_actions=[
                f"Treat {request.variety} seed with Trichoderma viride (4 g/kg) + Rhizobium + PSB.",
                (
                    "Band-place 10 kg/acre ZnSO4 + 50 kg/acre gypsum below seed for pH > 7.8 buffering."
                    if calcareous_flag
                    else "Place basal SSP/DAP 5 cm below seed row to support early root nodulation."
                ),
                "Sow at 30 x 10 cm (or 45 x 10 cm under strict rainfed Vertisol) at 5-7 cm depth into moist zone.",
            ],
            moisture_budget_mm=stage_budgets[0],
            watch_for="Cutworm damage and uneven germination in cloddy black soil.",
        ),
        RabiStageItem(
            stage_code="S2",
            window="16-45 DAS Vegetative",
            title="Moisture Conservation & Chlorosis Correction",
            key_actions=[
                "Perform shallow blade hoeing / dust mulching at 22-25 DAS to close black-soil desiccation cracks.",
                (
                    "Spray 0.5% FeSO4 + 0.1% citric acid at 25-30 DAS on upper young leaves showing yellowing."
                    if calcareous_flag
                    else "Monitor lower leaves for uniform green canopy and healthy pink root nodules."
                ),
                "Install 4 Helicoverpa armigera pheromone traps/acre and bird perches (10/acre) at 35 DAS.",
            ],
            moisture_budget_mm=stage_budgets[1],
            watch_for="Calcareous iron chlorosis, early Fusarium wilt drooping, and leaf-eating caterpillars.",
        ),
        RabiStageItem(
            stage_code="S3",
            window="46-75 DAS Flowering & Pod Initiation",
            title="Critical Moisture Pulse & Pod Borer IPM",
            key_actions=[
                (
                    "No flood irrigation; preserve soil mulch and avoid mid-day foliar disturbance during peak flowering."
                    if request.water_source == "rainfed_residual"
                    else f"Deliver controlled {request.water_source.replace('_', ' ')} irrigation at pre-flowering / 50% pod set."
                ),
                "Spray 5% Neem Seed Kernel Extract (NSKE) or HaNPV (250 LE/acre) when trap counts cross 5 moths/night.",
                "Rogue isolated wilted plants carefully without shaking soil onto neighboring rows.",
            ],
            moisture_budget_mm=stage_budgets[2],
            watch_for="Helicoverpa pod borer eggs/larvae, Ascochyta stem lesions after dew/rain, and flower drop.",
        ),
        RabiStageItem(
            stage_code="S4",
            window="76-105 DAS Pod Filling & Harvest",
            title="Dry-Down, Grading & APMC Marketing",
            key_actions=[
                "Withdraw all irrigation after 75-80 DAS so pods mature uniformly (~95-110 days total).",
                f"Harvest when 85% pods turn straw-yellow; sun-dry on clean tarpaulin to 10-11% moisture.",
                f"Grade bold clean lots and compare {taluk.nearest_apmc} ({taluk.haulage_km:.1f} km) vs Gadag APMC net realization against MSP.",
            ],
            moisture_budget_mm=stage_budgets[3],
            watch_for="Dry root rot in terminal moisture stress and bruchid beetle storage hygiene.",
        ),
    ]

    # 3-Year Regenerative Transition Plan
    three_year_plan = [
        TransitionYearPlan(
            year=1,
            season_focus="Year 1 — Biopriming, Residue Cover & Calcareous Buffering",
            cropping_sequence="Existing Kharif crop -> Rabi Bengal Gram (JG-11 / Super Annigeri-1)",
            tillage_and_residue="Retain Kharif crop stubbles as surface mulch; single shallow harrow pass instead of deep inversion plowing.",
            bio_inputs="Trichoderma viride + Rhizobium + PSB seed treatment; 2 tonnes/acre enriched compost; Zn/Fe correction where pH > 7.8.",
            expected_soil_outcome="Stabilizes regenerative score (+8 to +12 pts), cuts wilt incidence, and lowers early soil evaporation.",
        ),
        TransitionYearPlan(
            year=2,
            season_focus="Year 2 — Cereal-Pulse Break & Reduced Tillage",
            cropping_sequence="Kharif Sorghum (Jowar) or Pearl Millet (Sajje) -> Rabi Bengal Gram (JAKI-9218 / JG-11)",
            tillage_and_residue="Zero/strip-till sowing of Bengal Gram directly into chopped sorghum/millet stubble.",
            bio_inputs="Repeat Trichoderma seed biopriming; trap-crop border (marigold/coriander strips) + NSKE 5% IPM.",
            expected_soil_outcome="Breaks soil-borne Fusarium & Rhizoctonia host cycle; builds root-zone organic carbon and aggregate stability.",
        ),
        TransitionYearPlan(
            year=3,
            season_focus="Year 3 — Self-Sustaining Moisture & Nutrient Cycling",
            cropping_sequence="Kharif Green Gram + Millet intercrop -> Rabi Bengal Gram with bund biomass",
            tillage_and_residue="Permanent minimum soil disturbance with continuous cover residues and bund Gliricidia loppings.",
            bio_inputs="Bio-enriched compost + indigenous Rhizobium persistence; reduce synthetic phosphatic fertilizer by 20-25%.",
            expected_soil_outcome="Higher infiltration in black cotton Vertisols, buffered root-zone pH, and resilient yields in low-rainfall Rabi seasons.",
        ),
    ]

    return AgronomyEvaluation(
        calcareous_alkalinity_flag=calcareous_flag,
        calcareous_risk_note=calcareous_risk_note,
        moisture_regime=request.water_source,
        moisture_budget_mm=moisture_budget_mm,
        advisory=advisory,
        rabi_calendar=rabi_calendar,
        three_year_plan=three_year_plan,
    )
