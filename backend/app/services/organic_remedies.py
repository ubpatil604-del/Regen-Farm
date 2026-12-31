"""100% Organic & Regenerative Disease Management Protocols for Gadag Bengal Gram.

Aligned strictly with KVK Hulkoti / UAS Dharwad non-chemical bio-control guidelines:
never recommends synthetic chemical fungicides as primary treatment.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Optional

from app.schemas.common import LeafDiagnosisLabel
from app.schemas.disease import OrganicProtocolSection, OrganicTreatmentProtocol
from app.schemas.translate import SupportedLang


@dataclass(frozen=True)
class _BilingualSection:
    title_en: str
    title_kn: str
    summary_en: str
    summary_kn: str
    steps_en: tuple[str, ...]
    steps_kn: tuple[str, ...]

    def to_schema(self, lang: SupportedLang) -> OrganicProtocolSection:
        if lang == "kn":
            return OrganicProtocolSection(
                title=self.title_kn,
                summary=self.summary_kn,
                steps=list(self.steps_kn),
            )
        return OrganicProtocolSection(
            title=self.title_en,
            summary=self.summary_en,
            steps=list(self.steps_en),
        )


@dataclass(frozen=True)
class _BilingualOrganicProtocol:
    target_condition_en: str
    target_condition_kn: str
    summary_banner_en: str
    summary_banner_kn: str
    containment: _BilingualSection
    bio_inputs: _BilingualSection
    soil_water_rule: _BilingualSection
    next_season_prevention: _BilingualSection

    def to_schema(self, lang: SupportedLang) -> OrganicTreatmentProtocol:
        return OrganicTreatmentProtocol(
            is_organic_only=True,
            target_condition=(
                self.target_condition_kn if lang == "kn" else self.target_condition_en
            ),
            summary_banner=(
                self.summary_banner_kn if lang == "kn" else self.summary_banner_en
            ),
            containment=self.containment.to_schema(lang),
            bio_inputs=self.bio_inputs.to_schema(lang),
            soil_water_rule=self.soil_water_rule.to_schema(lang),
            next_season_prevention=self.next_season_prevention.to_schema(lang),
        )


_ORGANIC_PROTOCOLS: dict[str, _BilingualOrganicProtocol] = {
    "Fusarium Wilt": _BilingualOrganicProtocol(
        target_condition_en="Fusarium Wilt (Fusarium oxysporum f. sp. ciceri)",
        target_condition_kn="ಫ್ಯುಸೇರಿಯಂ ಸೊರಗು ರೋಗ (Fusarium oxysporum f. sp. ciceri)",
        summary_banner_en=(
            "100% Organic Bio-Control Protocol (Zero Synthetic Fungicides): Already-wilted "
            "plants cannot be revived; focus immediately on halting root-zone spread to healthy rows."
        ),
        summary_banner_kn=(
            "100% ಸಾವಯವ ಜೈವಿಕ ನಿಯಂತ್ರಣ ಕ್ರಮ (ರಾಸಾಯನಿಕ ಶಿಲೀಂಧ್ರನಾಶಕ ರಹಿತ): ಈಗಾಗಲೇ ಬಾಡಿದ "
            "ಗಿಡಗಳನ್ನು ಪುನರುಜ್ಜೀವನಗೊಳಿಸಲು ಸಾಧ್ಯವಿಲ್ಲ; ಪಕ್ಕದ ಆರೋಗ್ಯಕರ ಸಾಲುಗಳಿಗೆ ಹರಡುವುದನ್ನು ತಕ್ಷಣ ತಡೆಯಿರಿ."
        ),
        containment=_BilingualSection(
            title_en="1. Standing-Crop Containment (Honest Field Rule)",
            title_kn="1. ನಿಂತ ಬೆಳೆ ನಿಯಂತ್ರಣ (ವಾಸ್ತವಿಕ ಕ್ಷೇತ್ರ ನಿಯಮ)",
            summary_en=(
                "Vascular xylem blockage in wilted stems is irreversible — remove infected hosts promptly."
            ),
            summary_kn=(
                "ಸೊರಗಿದ ಕಾಂಡಗಳಲ್ಲಿ ನೀರು ಸಾಗಿಸುವ ನಾಳಗಳು ಮುಚ್ಚಿಹೋಗಿರುತ್ತವೆ — ಬಾಡಿದ ಗಿಡಗಳನ್ನು ತಕ್ಷಣ ತೆಗೆದುಹಾಕಿ."
            ),
            steps_en=(
                "Note: Already-wilted Bengal gram plants cannot recover; rogue and destroy severely wilted plants immediately.",
                "Carry uprooted plants carefully outside the field and deep-bury or burn away from bunds to cut chlamydospore buildup.",
                "Split 3–5 lower stems lengthwise to confirm dark-brown xylem browning (distinguishes wilt from Gadag Fe chlorosis).",
            ),
            steps_kn=(
                "ಗಮನಿಸಿ: ಈಗಾಗಲೇ ಸಂಪೂರ್ಣ ಬಾಡಿದ ಕಡಲೆ ಗಿಡಗಳು ಚೇತರಿಸಿಕೊಳ್ಳುವುದಿಲ್ಲ; ತೀವ್ರವಾಗಿ ಬಾಡಿದ ಗಿಡಗಳನ್ನು ತಕ್ಷಣ ಕಿತ್ತು ನಾಶಪಡಿಸಿ.",
                "ಕಿತ್ತ ಗಿಡಗಳನ್ನು ಹೊಲದಿಂದ ಹೊರಗೆ ಸಾಗಿಸಿ ಆಳವಾಗಿ ಹೂಳಿ ಅಥವಾ ಸುಟ್ಟು ಮಣ್ಣಿನಲ್ಲಿ ಬೀಜಕಾಣು ಹೆಚ್ಚಾಗದಂತೆ ತಡೆಯಿರಿ.",
                "3–5 ಕೆಳಗಿನ ಕಾಂಡಗಳನ್ನು ಉದ್ದವಾಗಿ ಸೀಳಿ ಕಪ್ಪು-ಕಂದು ನಾಳ ಬಣ್ಣವನ್ನು ಖಚಿತಪಡಿಸಿಕೊಳ್ಳಿ (ಸುಣ್ಣದ ಕಬ್ಬಿಣ ಕೊರತೆಯಿಂದ ಬೇರ್ಪಡಿಸಲು).",
            ),
        ),
        bio_inputs=_BilingualSection(
            title_en="2. Organic Bio-Input Treatment",
            title_kn="2. ಸಾವಯವ ಜೈವಿಕ ಒಳಸುರಿ ಚಿಕಿತ್ಸೆ",
            summary_en=(
                "Suppress soil Fusarium around adjacent healthy plants using beneficial antagonistic microbes."
            ),
            summary_kn=(
                "ಪಕ್ಕದ ಆರೋಗ್ಯಕರ ಗಿಡಗಳ ಬೇರು ವಲಯದಲ್ಲಿ ಉಪಯುಕ್ತ ಜೈವಿಕ ಸೂಕ್ಷ್ಮಾಣುಗಳಿಂದ ಫ್ಯುಸೇರಿಯಂ ಶಿಲೀಂಧ್ರವನ್ನು ನಿಗ್ರಹಿಸಿ."
            ),
            steps_en=(
                "Drench root zones of surrounding healthy rows with Trichoderma viride / T. harzianum (5 g/L water) + Pseudomonas fluorescens (5 g/L water).",
                "Apply Trichoderma-enriched FYM (1 kg Trichoderma incubated in 1 quintal well-decomposed FYM for 15–20 days) near root collars.",
                "Incorporate Neem cake (100 kg/acre) along moist rows to boost native soil antagonism and starve wilt spores.",
            ),
            steps_kn=(
                "ಸುತ್ತಮುತ್ತಲಿನ ಆರೋಗ್ಯಕರ ಸಾಲುಗಳ ಬೇರುಗಳಿಗೆ ಟ್ರೈಕೋಡರ್ಮಾ ವಿರಿಡೆ / ಹಾರ್ಜಿಯಾನಂ (5 ಗ್ರಾಂ/ಲೀ ನೀರು) + ಸ್ಯೂಡೋಮೊನಾಸ್ ಫ್ಲೋರೆಸೆನ್ಸ್ (5 ಗ್ರಾಂ/ಲೀ) ದ್ರಾವಣ ಸುರಿಯಿರಿ.",
                "ಟ್ರೈಕೋಡರ್ಮಾ ಪುಷ್ಟೀಕರಿಸಿದ ಕೊಟ್ಟಿಗೆ ಗೊಬ್ಬರ (1 ಕೆಜಿ ಟ್ರೈಕೋಡರ್ಮಾ + 1 ಕ್ವಿಂಟಾಲ್ ಕೊಳೆತ ಗೊಬ್ಬರದಲ್ಲಿ 15–20 ದಿನ ಬೆಳೆಸಿದ್ದು) ಸಾಲುಗಳಿಗೆ ಹಾಕಿ.",
                "ತೇವಾಂಶವಿರುವ ಸಾಲುಗಳಲ್ಲಿ ಬೇವಿನ ಹಿಂಡಿ (100 ಕೆಜಿ/ಎಕರೆ) ಸೇರಿಸಿ ಬೇರು ವಲಯದ ಜೈವಿಕ ಪ್ರತಿರೋಧ ಹೆಚ್ಚಿಸಿ.",
            ),
        ),
        soil_water_rule=_BilingualSection(
            title_en="3. Gadag Soil & Water Rule",
            title_kn="3. ಗದಗ ಮಣ್ಣು ಮತ್ತು ನೀರಾವರಿ ನಿಯಮ",
            summary_en=(
                "Heavy black cotton Vertisols spread Fusarium rapidly when surface water flows down-slope."
            ),
            summary_kn=(
                "ಗದಗದ ಆಳ ಕಪ್ಪು ಮಣ್ಣಿನಲ್ಲಿ ಹರಿಯುವ ನೀರಿನ ಮೂಲಕ ಫ್ಯುಸೇರಿಯಂ ಬೀಜಕಾಣುಗಳು ವೇಗವಾಗಿ ಇತರ ಭಾಗಗಳಿಗೆ ಹರಡುತ್ತವೆ."
            ),
            steps_en=(
                "Stop heavy flood irrigation on Gadag black cotton soils immediately — flowing water carries spores into healthy patches.",
                "Give only light protective furrow/drip moisture to unaffected rows when soil cracks worsen.",
            ),
            steps_kn=(
                "ಗದಗದ ಕಪ್ಪು ಹತ್ತಿ ಮಣ್ಣಿನಲ್ಲಿ ಭಾರೀ ಹರಿವು ನೀರಾವರಿಯನ್ನು ತಕ್ಷಣ ನಿಲ್ಲಿಸಿ — ನೀರಿನೊಂದಿಗೆ ರೋಗಾಣುಗಳು ಆರೋಗ್ಯಕರ ಸಾಲುಗಳಿಗೆ ಹರಡುತ್ತವೆ.",
                "ಮಣ್ಣು ಬಿರುಕು ತೀವ್ರವಾದಾಗ ಮಾತ್ರ ರೋಗರಹಿತ ಸಾಲುಗಳಿಗೆ ಹಗುರ ರಕ್ಷಣಾತ್ಮಕ ಸಾಲು ಅಥವಾ ಹನಿ ನೀರಾವರಿ ನೀಡಿ.",
            ),
        ),
        next_season_prevention=_BilingualSection(
            title_en="4. Next-Season Regenerative Prevention",
            title_kn="4. ಮುಂದಿನ ಹಂಗಾಮಿನ ಪುನರುತ್ಪಾದಕ ತಡೆಗಟ್ಟುವಿಕೆ",
            summary_en=(
                "Starve persistent 6-year chlamydospores with cereal breaks, solar heat, and bioprimed resistant seed."
            ),
            summary_kn=(
                "ಮಣ್ಣಿನಲ್ಲಿ 6 ವರ್ಷ ಉಳಿಯುವ ಬೀಜಕಾಣುಗಳನ್ನು ತಡೆಯಲು ಏಕದಳ ಬೆಳೆ ಬದಲಾವಣೆ, ಬೇಸಿಗೆ ಸೂರ್ಯತಾಪ ಮತ್ತು ಜೈವಿಕ ಬೀಜೋಪಚಾರ ಅನುಸರಿಸಿ."
            ),
            steps_en=(
                "Rotate infected fields for 3–4 years with Rabi sorghum (Jowar) or millets before planting Bengal gram again.",
                "Execute deep summer ploughing during peak May heat for natural soil solarization.",
                "Bioprime certified seed organically with Trichoderma (10 g/kg seed) and choose wilt-resistant cultivars (JG-11, JG-14, or JAKI-9218).",
            ),
            steps_kn=(
                "ರೋಗ ಪೀಡಿತ ತಾಕಿನಲ್ಲಿ ಮತ್ತೆ ಕಡಲೆ ಬಿತ್ತುವ ಮೊದಲು 3–4 ವರ್ಷ ರಬಿ ಜೋಳ ಅಥವಾ ಸಿರಿಧಾನ್ಯಗಳೊಂದಿಗೆ ಬೆಳೆ ಪರಿವರ್ತನೆ ಮಾಡಿ.",
                "ಮೇ ತಿಂಗಳ ಬಿಸಿಲಿನಲ್ಲಿ ಆಳವಾದ ಬೇಸಿಗೆ ಉಳುಮೆ ಮಾಡಿ ನೈಸರ್ಗಿಕ ಸೂರ್ಯತಾಪದಿಂದ (Solarization) ಮಣ್ಣಿನ ರೋಗಾಣು ನಾಶಪಡಿಸಿ.",
                "ಪ್ರತಿ ಕೆಜಿ ಬೀಜಕ್ಕೆ 10 ಗ್ರಾಂ ಟ್ರೈಕೋಡರ್ಮಾ ಸಾವಯವ ಬೀಜೋಪಚಾರ ಮಾಡಿ ಮತ್ತು ಸೊರಗು ನಿರೋಧಕ JG-11, JG-14 ಅಥವಾ JAKI-9218 ತಳಿ ಆಯ್ಕೆ ಮಾಡಿ.",
            ),
        ),
    ),
    "Dry Root Rot": _BilingualOrganicProtocol(
        target_condition_en="Dry Root Rot (Rhizoctonia bataticola / Macrophomina phaseolina)",
        target_condition_kn="ಒಣ ಬೇರು ಕೊಳೆ ರೋಗ (Rhizoctonia bataticola / Macrophomina)",
        summary_banner_en=(
            "100% Organic Bio-Control Protocol (Zero Synthetic Fungicides): Break drought-heat stress promptly "
            "and build antagonistic soil biology around the taproot basin."
        ),
        summary_banner_kn=(
            "100% ಸಾವಯವ ಜೈವಿಕ ನಿಯಂತ್ರಣ ಕ್ರಮ (ರಾಸಾಯನಿಕ ರಹಿತ): ತೀವ್ರ ಬಿಸಿ ಮತ್ತು ತೇವಾಂಶ ಒತ್ತಡವನ್ನು ತಕ್ಷಣ ತಗ್ಗಿಸಿ "
            "ಬೇರು ವಲಯದಲ್ಲಿ ಉಪಯುಕ್ತ ಜೈವಿಕ ರಕ್ಷಣೆ ನೀಡಿ."
        ),
        containment=_BilingualSection(
            title_en="1. Standing-Crop Containment",
            title_kn="1. ನಿಂತ ಬೆಳೆ ನಿಯಂತ್ರಣ",
            summary_en=(
                "Macrophomina accelerates abruptly above 30°C soil temperature when residual moisture drops."
            ),
            summary_kn=(
                "ಮಣ್ಣಿನ ಉಷ್ಣತೆ 30°C ಮೀರಿದಾಗ ಮತ್ತು ತೇವಾಂಶ ಕೊರತೆಯಾದಾಗ ಒಣ ಬೇರು ಕೊಳೆ ವೇಗವಾಗಿ ಹರಡುತ್ತದೆ."
            ),
            steps_en=(
                "Relieve acute moisture and heat stress with one light protective sprinkler or drip irrigation pulse (strictly avoid waterlogging).",
                "Drench base of neighboring green plants with Trichoderma viride (5 g/L water) + Pseudomonas fluorescens (5 g/L water).",
                "Remove brittle dried plants cleanly without shaking charcoal-like sclerotial taproot soil over adjacent plants.",
            ),
            steps_kn=(
                "ತೇವಾಂಶ ಮತ್ತು ಬಿಸಿ ಒತ್ತಡ ತಗ್ಗಿಸಲು ಒಂದು ಹಗುರ ರಕ್ಷಣಾತ್ಮಕ ತುಂತುರು ಅಥವಾ ಹನಿ ನೀರಾವರಿ ನೀಡಿ (ನೀರು ನಿಲ್ಲದಂತೆ ಎಚ್ಚರವಹಿಸಿ).",
                "ಪಕ್ಕದ ಹಸಿರು ಗಿಡಗಳ ಬುಡಕ್ಕೆ ಟ್ರೈಕೋಡರ್ಮಾ ವಿರಿಡೆ (5 ಗ್ರಾಂ/ಲೀ) + ಸ್ಯೂಡೋಮೊನಾಸ್ ಫ್ಲೋರೆಸೆನ್ಸ್ (5 ಗ್ರಾಂ/ಲೀ) ದ್ರಾವಣ ಸುರಿಯಿರಿ.",
                "ಒಣಗಿದ ಗಿಡಗಳನ್ನು ಬೇರಿನ ಕಪ್ಪು ಮಣ್ಣನ್ನು ಇತರ ಗಿಡಗಳ ಮೇಲೆ ಉದುರಿಸದೆ ಜಾಗ್ರತೆಯಿಂದ ಹೊರಗೆ ತೆಗೆದುಹಾಕಿ.",
            ),
        ),
        bio_inputs=_BilingualSection(
            title_en="2. Organic Soil Amendment & Bio-Inputs",
            title_kn="2. ಸಾವಯವ ಮಣ್ಣಿನ ಪೋಷಣೆ ಮತ್ತು ಜೈವಿಕ ಒಳಸುರಿ",
            summary_en=(
                "Organic carbon plus neem-based bio-amendments suppress long-lived black sclerotia."
            ),
            summary_kn=(
                "ಸಾವಯವ ಗೊಬ್ಬರ ಮತ್ತು ಬೇವಿನ ಹಿಂಡಿ ಮಣ್ಣಿನಲ್ಲಿನ ಕಪ್ಪು ಸ್ಕ್ಲಿರೋಷಿಯಾ ಬೀಜಕಾಣುಗಳನ್ನು ತಗ್ಗಿಸುತ್ತವೆ."
            ),
            steps_en=(
                "Incorporate Neem cake + Trichoderma-enriched compost/FYM along inter-rows to suppress sclerotial survival.",
                "Apply kharif sorghum or dry straw mulch (1.5–2 t/acre) between rows to cool upper soil profiles by 3–5°C.",
            ),
            steps_kn=(
                "ಸಾಲುಗಳ ನಡುವೆ ಬೇವಿನ ಹಿಂಡಿ + ಟ್ರೈಕೋಡರ್ಮಾ ಪುಷ್ಟೀಕರಿಸಿದ ಕಾಂಪೋಸ್ಟ್/ಕೊಟ್ಟಿಗೆ ಗೊಬ್ಬರ ಸೇರಿಸಿ ಸ್ಕ್ಲಿರೋಷಿಯಾ ಬದುಕುವಿಕೆಯನ್ನು ಕುಗ್ಗಿಸಿ.",
                "ಮೇಲ್ಮಣ್ಣಿನ ಉಷ್ಣತೆಯನ್ನು 3–5°C ಕಡಿಮೆ ಮಾಡಲು ಸಾಲುಗಳ ನಡುವೆ ಜೋಳದ ಕಡ್ಡಿ ಅಥವಾ ಒಣ ಹುಲ್ಲಿನ ಹೊದಿಕೆ (ಮಲ್ಚ್) ಹಾಕಿ.",
            ),
        ),
        soil_water_rule=_BilingualSection(
            title_en="3. Gadag Soil & Water Rule",
            title_kn="3. ಗದಗ ಮಣ್ಣು ಮತ್ತು ನೀರಾವರಿ ನಿಯಮ",
            summary_en=(
                "Prevent deep Vertisol cracking and root desiccation on Mundaragi / Gajendragad red loams & black soils."
            ),
            summary_kn=(
                "ಮುಂಡರಗಿ / ಗಜೇಂದ್ರಗಡ ಕೆಂಪು ಗೋಡು ಮತ್ತು ಕಪ್ಪು ಮಣ್ಣುಗಳಲ್ಲಿ ಬಿರುಕು ಮತ್ತು ಬೇರು ಒಣಗುವಿಕೆಯನ್ನು ತಡೆಯಿರಿ."
            ),
            steps_en=(
                "Never pond heavy water onto hot cracked black soil; use slow drip or light alternate-furrow pulses.",
                "Close surface shrinkage cracks early via shallow inter-row hoeing at 22–25 DAS.",
            ),
            steps_kn=(
                "ಬಿಸಿಯಾಗಿ ಬಿರುಕು ಬಿಟ್ಟ ಕಪ್ಪು ಮಣ್ಣಿನಲ್ಲಿ ಒಮ್ಮೆಲೆ ಹೆಚ್ಚು ನೀರು ನಿಲ್ಲಿಸಬೇಡಿ; ನಿಧಾನ ಹನಿ ಅಥವಾ ಹಗುರ ಸಾಲು ನೀರು ನೀಡಿ.",
                "22–25 ದಿನಗಳ ಹಂತದಲ್ಲಿ ಹಗುರ ಎಡೆಕುಂಟೆ (ಧೂಳು ಹೊದಿಕೆ) ಹೊಡೆದು ಮಣ್ಣಿನ ಬಿರುಕುಗಳನ್ನು ಮುಚ್ಚಿ ತೇವಾಂಶ ಉಳಿಸಿ.",
            ),
        ),
        next_season_prevention=_BilingualSection(
            title_en="4. Next-Season Regenerative Prevention",
            title_kn="4. ಮುಂದಿನ ಹಂಗಾಮಿನ ಪುನರುತ್ಪಾದಕ ತಡೆಗಟ್ಟುವಿಕೆ",
            summary_en=(
                "Combine early sowing escape, moisture retention tillage, and biological seed coating."
            ),
            summary_kn=(
                "ಸಕಾಲಿಕ ಅಕ್ಟೋಬರ್ ಬಿತ್ತನೆ, ತೇವಾಂಶ ಸಂರಕ್ಷಣೆ ಮತ್ತು ಟ್ರೈಕೋಡರ್ಮಾ ಬೀಜೋಪಚಾರದಿಂದ ರೋಗ ತಪ್ಪಿಸಿ."
            ),
            steps_en=(
                "Complete timely October sowing in Gadag so pod filling finishes before late-season February heat (>32°C).",
                "Use shallow hoeing (dust mulch) cleanly to preserve residual monsoon soil moisture.",
                "Always bioprime Bengal gram seeds with Trichoderma viride (10 g/kg seed) + FYM enrichment before sowing.",
            ),
            steps_kn=(
                "ಕಾಯಿ ಕಟ್ಟುವ ಹಂತವು ಫೆಬ್ರವರಿ ಬಿಸಿಲಿಗೆ ಸಿಲುಕದಂತೆ ಅಕ್ಟೋಬರ್‌ನಲ್ಲಿ ಸಕಾಲಿಕ ಬಿತ್ತನೆ ಪೂರ್ಣಗೊಳಿಸಿ.",
                "ಮುಂಗಾರಿನ ಉಳಿದ ತೇವಾಂಶ ಕಾಪಾಡಲು ನಿಯಮಿತವಾಗಿ ಹಗುರ ಎಡೆಕುಂಟೆ (ಧೂಳು ಹೊದಿಕೆ) ಕಾರ್ಯ ಕೈಗೊಳ್ಳಿ.",
                "ಬಿತ್ತನೆಗೂ ಮುನ್ನ ಪ್ರತಿ ಕೆಜಿ ಬೀಜಕ್ಕೆ 10 ಗ್ರಾಂ ಟ್ರೈಕೋಡರ್ಮಾ ವಿರಿಡೆ ಜೈವಿಕ ಬೀಜೋಪಚಾರ ತಪ್ಪದೆ ಮಾಡಿ.",
            ),
        ),
    ),
    "Ascochyta Blight": _BilingualOrganicProtocol(
        target_condition_en="Ascochyta Blight (Ascochyta rabiei)",
        target_condition_kn="ಅಸ್ಕೋಕೈಟಾ ಬ್ಲೈಟ್ ಚುಕ್ಕೆ ರೋಗ (Ascochyta rabiei)",
        summary_banner_en=(
            "100% Organic Bio-Control Protocol (Zero Synthetic Fungicides): Stop leaf wetness immediately "
            "and coat green foliage with Pseudomonas fluorescens, Neem oil 1500 ppm, or organic Wettable Sulphur."
        ),
        summary_banner_kn=(
            "100% ಸಾವಯವ ಜೈವಿಕ ನಿಯಂತ್ರಣ ಕ್ರಮ (ರಾಸಾಯನಿಕ ರಹಿತ): ಎಲೆ ತೇವಾಂಶವನ್ನು ತಕ್ಷಣ ತಡೆಯಿರಿ ಮತ್ತು "
            "ಸ್ಯೂಡೋಮೊನಾಸ್ ಫ್ಲೋರೆಸೆನ್ಸ್, ಬೇವಿನ ಎಣ್ಣೆ 1500 ppm ಅಥವಾ ಸಾವಯವ ಗಂಧಕ (Wettable Sulphur) ಸಿಂಪಡಿಸಿ."
        ),
        containment=_BilingualSection(
            title_en="1. Standing-Crop Containment",
            title_kn="1. ನಿಂತ ಬೆಳೆ ನಿಯಂತ್ರಣ",
            summary_en=(
                "Pycnidiospores splash explosively from leaf to pod in damp, unventilated canopies."
            ),
            summary_kn=(
                "ತಂಪು, ಆರ್ದ್ರತೆ ಮತ್ತು ಗಾಳಿಯಾಡದ ದಟ್ಟ ಬೆಳೆಯಲ್ಲಿ ಬ್ಲೈಟ್ ಬೀಜಕಾಣುಗಳು ನೀರಿನ ಹನಿಗಳ ಮೂಲಕ ವೇಗವಾಗಿ ಹರಡುತ್ತವೆ."
            ),
            steps_en=(
                "Avoid overhead or sprinkler irrigation strictly during cool, humid, or cloudy weather spells.",
                "Carefully remove severely blighted twigs/debris and bury at least 10 cm deep away from the plot.",
                "Never walk or hand-weed through a wet blighted canopy, as clothing spreads sticky spores along rows.",
            ),
            steps_kn=(
                "ತಂಪಾದ, ಮೋಡ ಕವಿದ ಅಥವಾ ಹೆಚ್ಚಿನ ಆರ್ದ್ರತೆ ಇರುವ ದಿನಗಳಲ್ಲಿ ತುಂತುರು (ಸ್ಪ್ರಿಂಕ್ಲರ್) ನೀರಾವರಿಯನ್ನು ಕಡ್ಡಾಯವಾಗಿ ನಿಲ್ಲಿಸಿ.",
                "ತೀವ್ರವಾಗಿ ರೋಗಗ್ರಸ್ತವಾದ ಟೊಂಗೆಗಳು ಮತ್ತು ಕಸವನ್ನು ಜಾಗ್ರತೆಯಿಂದ ಸಂಗ್ರಹಿಸಿ ಹೊಲದಿಂದ ಹೊರಗೆ ಕನಿಷ್ಠ 10 ಸೆಂ.ಮೀ ಆಳದಲ್ಲಿ ಹೂಳಿ.",
                "ಬೆಳೆ ಒದ್ದೆಯಾಗಿರುವಾಗ ಹೊಲದೊಳಗೆ ಓಡಾಡಬೇಡಿ ಅಥವಾ ಕಳೆ ತೆಗೆಯಬೇಡಿ; ಬಟ್ಟೆ ಮತ್ತು ಉಪಕರಣಗಳಿಂದ ಬೀಜಕಾಣು ಹರಡುತ್ತದೆ.",
            ),
        ),
        bio_inputs=_BilingualSection(
            title_en="2. Organic Foliar Bio-Sprays",
            title_kn="2. ಸಾವಯವ ಎಲೆ ಸಿಂಪಡಣೆ ಕ್ರಮಗಳು",
            summary_en=(
                "Rotate approved microbial and botanical protectants cleanly in early morning sunshine."
            ),
            summary_kn=(
                "ಬೆಳಗಿನ ಶಾಂತ ವಾತಾವರಣದಲ್ಲಿ ಜೈವಿಕ ಮತ್ತು ಸಸ್ಯಜನ್ಯ ಸಿಂಪಡಣೆಯನ್ನು ಅನುಸರಿಸಿ."
            ),
            steps_en=(
                "Spray Pseudomonas fluorescens (5 g/L water) thoroughly over upper and lower leaf surfaces.",
                "Alternatively spray Neem oil 1500 ppm (3 ml/L + mild soap emulsifier) OR organic-permitted Wettable Sulphur (2.5 g/L water) early morning.",
                "Repeat one organic spray round after 10–12 days if humid dew or cloudy showers continue.",
            ),
            steps_kn=(
                "ಸ್ಯೂಡೋಮೊನಾಸ್ ಫ್ಲೋರೆಸೆನ್ಸ್ (5 ಗ್ರಾಂ/ಲೀ ನೀರು) ದ್ರಾವಣವನ್ನು ಎಲೆಗಳ ಮೇಲ್ಭಾಗ ಮತ್ತು ಕೆಳಭಾಗಕ್ಕೆ ಚೆನ್ನಾಗಿ ಸಿಂಪಡಿಸಿ.",
                "ಪರ್ಯಾಯವಾಗಿ ಬೆಳಗಿನ ಜಾವ ಬೇವಿನ ಎಣ್ಣೆ 1500 ppm (3 ಮಿ.ಲೀ/ಲೀ + ಸೌಮ್ಯ ಸಾಬೂನು ಮಿಶ್ರಕ) ಅಥವಾ ಸಾವಯವ ಅನುಮೋದಿತ ವೆಟೇಬಲ್ ಸಲ್ಫರ್ (2.5 ಗ್ರಾಂ/ಲೀ) ಸಿಂಪಡಿಸಿ.",
                "ಮಂಜು ಅಥವಾ ಆರ್ದ್ರ ಹವಾಮಾನ ಮುಂದುವರಿದರೆ 10–12 ದಿನಗಳ ನಂತರ ಮತ್ತೊಂದು ಸುತ್ತು ಸಿಂಪಡಣೆ ಪುನರಾವರ್ತಿಸಿ.",
            ),
        ),
        soil_water_rule=_BilingualSection(
            title_en="3. Canopy Airflow & Microclimate Rule",
            title_kn="3. ಬೆಳೆ ಗಾಳಿಯಾಡುವಿಕೆ ಮತ್ತು ತೇವಾಂಶ ನಿಯಮ",
            summary_en=(
                "Shorten morning leaf-wetness duration to halt spore germination."
            ),
            summary_kn=(
                "ಬೆಳಗಿನ ಇಬ್ಬನಿ ಬೇಗ ಆರುವಂತೆ ನೋಡಿಕೊಂಡರೆ ಬ್ಲೈಟ್ ಬೀಜಕಾಣುಗಳ ಮೊಳಕೆಯೊಡೆಯುವಿಕೆ ನಿಲ್ಲುತ್ತದೆ."
            ),
            steps_en=(
                "Keep inter-rows free of tall damp weeds so Gadag morning breezes dry leaflets rapidly.",
                "Apply foliar sprays strictly before wind rises or temperature peaks (07:00–09:30 AM).",
            ),
            steps_kn=(
                "ಸಾಲುಗಳ ನಡುವಿನ ಎತ್ತರದ ಕಳೆಗಳನ್ನು ತೆಗೆದು ಗದಗದ ಗಾಳಿಯಿಂದ ಎಲೆಗಳ ಇಬ್ಬನಿ ಬೇಗ ಆರುವಂತೆ ಮಾಡಿ.",
                "ಎಲೆ ಸಿಂಪಡಣೆಯನ್ನು ಬೆಳಗ್ಗೆ 7:00–9:30 ಗಂಟೆಯೊಳಗೆ ಗಾಳಿ ಕಡಿಮೆ ಇರುವಾಗ ಮಾತ್ರ ಕೈಗೊಳ್ಳಿ.",
            ),
        ),
        next_season_prevention=_BilingualSection(
            title_en="4. Canopy Architecture & Clean-Seed Prevention",
            title_kn="4. ಮುಂದಿನ ಹಂಗಾಮಿನ ಸ್ವಚ್ಛ ಬೀಜ ಮತ್ತು ಅಂತರ ಬೆಳೆ ತಡೆ",
            summary_en=(
                "Break spore rain-splash pathways and eliminate infected farm-saved seed."
            ),
            summary_kn=(
                "ರೋಗಮುಕ್ತ ಪ್ರಮಾಣಿತ ಬೀಜ ಮತ್ತು ಅಂತರ ಬೆಳೆ ಸಾಲುಗಳಿಂದ ಮುಂದಿನ ಹಂಗಾಮಿನ ಬ್ಲೈಟ್ ತಡೆಗಟ್ಟಿ."
            ),
            steps_en=(
                "Use wider row spacing (35–45 cm) for open airflow and fast canopy drying.",
                "Intercrop Bengal gram with protective strips of mustard or wheat to physically block wind-rain spore drift.",
                "Use only certified disease-free seed (do not reuse seed from blighted fields) primed with Trichoderma.",
            ),
            steps_kn=(
                "ಉತ್ತಮ ಗಾಳಿಯಾಡುವಿಕೆ ಮತ್ತು ಎಲೆ ಬೇಗ ಒಣಗಲು ಸ್ವಲ್ಪ ಅಗಲವಾದ ಸಾಲು ಅಂತರ (35–45 ಸೆಂ.ಮೀ) ಅನುಸರಿಸಿ.",
                "ಗಾಳಿ-ಮಳೆಯಿಂದ ಬೀಜಕಾಣು ಹರಡುವುದನ್ನು ತಡೆಯಲು ಕಡಲೆಯೊಂದಿಗೆ ಸಾಸಿವೆ ಅಥವಾ ಗೋಧಿ ಪಟ್ಟಿ ಅಂತರ ಬೆಳೆ ಬೆಳೆಯಿರಿ.",
                "ರೋಗ ಪೀಡಿತ ಹೊಲದ ಬೀಜವನ್ನು ಮರುಬಳಕೆ ಮಾಡಬೇಡಿ; ಪ್ರಮಾಣಿತ ರೋಗಮುಕ್ತ ಬೀಜಕ್ಕೆ ಟ್ರೈಕೋಡರ್ಮಾ ಬೀಜೋಪಚಾರ ಮಾಡಿ ಬಿತ್ತಿ.",
            ),
        ),
    ),
    "Healthy": _BilingualOrganicProtocol(
        target_condition_en="Healthy Foliage — Preventive Organic Maintenance",
        target_condition_kn="ಆರೋಗ್ಯಕರ ಎಲೆ — ಸಾವಯವ ಪೋಷಣೆ ಮತ್ತು ತಡೆಗಟ್ಟುವಿಕೆ",
        summary_banner_en=(
            "100% Chemical-Free Baseline: Leaf tissue appears healthy — keep zero prophylactic chemical sprays "
            "to preserve native Trichoderma and beneficial insect predators."
        ),
        summary_banner_kn=(
            "100% ರಾಸಾಯನಿಕ ರಹಿತ ಸ್ಥಿತಿ: ಬೆಳೆ ಆರೋಗ್ಯಕರವಾಗಿದೆ — ಮಣ್ಣಿನ ಉಪಯುಕ್ತ ಟ್ರೈಕೋಡರ್ಮಾ ಮತ್ತು ಮಿತ್ರ ಕೀಟಗಳನ್ನು ಉಳಿಸಲು "
            "ಅನಾವಶ್ಯಕ ರಾಸಾಯನಿಕ ಸಿಂಪಡಣೆ ಮಾಡಬೇಡಿ."
        ),
        containment=_BilingualSection(
            title_en="1. Preventive Canopy Surveillance",
            title_kn="1. ನಿಯಮಿತ ಬೆಳೆ ನಿಗಾ",
            summary_en="Maintain early scouting without chemical intervention.",
            summary_kn="ರಾಸಾಯನಿಕ ಸಿಂಪಡಣೆಯಿಲ್ಲದೆ ವಾರಕ್ಕೊಮ್ಮೆ ಹೊಲದ ತಪಾಸಣೆ ಮುಂದುವರಿಸಿ.",
            steps_en=(
                "Scout 10 random Bengal gram plants per acre weekly along plot diagonals.",
                "Maintain 4 Helicoverpa pheromone traps/acre from 35–40 DAS onward for early pod-borer alerts.",
            ),
            steps_kn=(
                "ಎಕರೆಗೆ 10 ಕಡಲೆ ಗಿಡಗಳನ್ನು ಹೊಲದ ಮೂಲೆಗಳಿಂದ ವಾರಕ್ಕೊಮ್ಮೆ ಪರಿಶೀಲಿಸಿ.",
                "ಕಾಯಿ ಕೊರಕ ಹುಳು (Helicoverpa) ಮುನ್ಸೂಚನೆಗಾಗಿ 35–40 ದಿನದಿಂದ ಎಕರೆಗೆ 4 ಲಿಂಗಾಕರ್ಷಕ ಬಲೆಗಳನ್ನು ಅಳವಡಿಸಿ.",
            ),
        ),
        bio_inputs=_BilingualSection(
            title_en="2. Regenerative Bio-Inputs Maintenance",
            title_kn="2. ಪುನರುತ್ಪಾದಕ ಜೈವಿಕ ಪೋಷಣೆ",
            summary_en="Protect active soil biology and symbiotic Rhizobium nodulation.",
            summary_kn="ಮಣ್ಣಿನ ಜೈವಿಕ ಚಟುವಟಿಕೆ ಮತ್ತು ಬೇರಿನ ರೈಜೋಬಿಯಂ ಗಂಟುಗಳನ್ನು ಸಂರಕ್ಷಿಸಿ.",
            steps_en=(
                "Avoid preventative synthetic fungicide sprays — let native Trichoderma and Rhizobium remain active.",
                "If calcareous high-pH zones (pH > 7.8) show pale young leaf tips, support with organic compost tea or humic-rich bio-extract alongside soil-test guidance.",
            ),
            steps_kn=(
                "ಮುಂಜಾಗ್ರತೆಗಾಗಿ ರಾಸಾಯನಿಕ ಶಿಲೀಂಧ್ರನಾಶಕ ಸಿಂಪಡಿಸಬೇಡಿ; ಮಣ್ಣಿನಲ್ಲಿನ ನೈಸರ್ಗಿಕ ಟ್ರೈಕೋಡರ್ಮಾ ಮತ್ತು ರೈಜೋಬಿಯಂ ಜೀವಂತವಾಗಿರಲಿ.",
                "ಕ್ಷಾರೀಯ ಮಣ್ಣಿನಲ್ಲಿ (pH > 7.8) ಮೇಲಿನ ಎಲೆಗಳು ಹಳದಿಯಾದರೆ ಸಾವಯವ ಕಾಂಪೋಸ್ಟ್ ದ್ರಾವಣ ಮತ್ತು ಮಣ್ಣು ಪರೀಕ್ಷಾ ಸಲಹೆ ಅನುಸರಿಸಿ.",
            ),
        ),
        soil_water_rule=_BilingualSection(
            title_en="3. Gadag Moisture & Mulch Balance",
            title_kn="3. ಗದಗ ತೇವಾಂಶ ಮತ್ತು ಮಲ್ಚ್ ನಿರ್ವಹಣೆ",
            summary_en="Preserve Zone 3 residual black-soil water for flowering and pod fill.",
            summary_kn="ಹೂ ಮತ್ತು ಕಾಯಿ ತುಂಬುವ ಹಂತಕ್ಕೆ ಕಪ್ಪು ಮಣ್ಣಿನ ತೇವಾಂಶವನ್ನು ಉಳಿಸಿಕೊಳ್ಳಿ.",
            steps_en=(
                "Keep shallow inter-row dust mulch and Kharif residue intact; avoid water stagnation in Vertisols.",
            ),
            steps_kn=(
                "ಸಾಲುಗಳ ನಡುವೆ ಧೂಳು ಹೊದಿಕೆ ಮತ್ತು ಬೆಳೆ ಉಳಿಕೆ ಮಲ್ಚ್ ಕಾಪಾಡಿ; ಕಪ್ಪು ಮಣ್ಣಿನಲ್ಲಿ ನೀರು ನಿಲ್ಲದಂತೆ ನೋಡಿಕೊಳ್ಳಿ.",
            ),
        ),
        next_season_prevention=_BilingualSection(
            title_en="4. Seasonal Rotation Commitment",
            title_kn="4. ಮುಂದಿನ ಹಂಗಾಮಿನ ಬೆಳೆ ಪರಿವರ್ತನೆ",
            summary_en="Lock in multi-year soil immunity against Wilt and Dry Root Rot.",
            summary_kn="ಸೊರಗು ಮತ್ತು ಒಣ ಬೇರು ಕೊಳೆ ರೋಗಗಳನ್ನು ತಡೆಯಲು ಬೆಳೆ ಬದಲಾವಣೆ ಕಾಯ್ದುಕೊಳ್ಳಿ.",
            steps_en=(
                "Plan Kharif sorghum or pearl millet rotation plus FYM enriched with Trichoderma (10 g/kg seed) next Rabi.",
            ),
            steps_kn=(
                "ಮುಂದಿನ ಮುಂಗಾರಿನಲ್ಲಿ ಜೋಳ ಅಥವಾ ಸಜ್ಜೆ ಬೆಳೆ ಪರಿವರ್ತನೆ ಹಾಗೂ ಟ್ರೈಕೋಡರ್ಮಾ (10 ಗ್ರಾಂ/ಕೆಜಿ) ಬೀಜೋಪಚಾರ ಮುಂದುವರಿಸಿ.",
            ),
        ),
    ),
    "Gram Pod Borer": _BilingualOrganicProtocol(
        target_condition_en="Gram Pod Borer (Helicoverpa armigera)",
        target_condition_kn="ಕಡಲೆ ಕಾಯಿ ಕೊರಕ ಹುಳು (Helicoverpa armigera)",
        summary_banner_en=(
            "100% Organic IPM Protocol (Zero Synthetic Insecticides): Install pheromone traps & bird perches, "
            "and spray Neem (NSKE 5% / Azadirachtin 1500 ppm 3 ml/L) + HaNPV (250 LE/acre) at early larval instars."
        ),
        summary_banner_kn=(
            "100% ಸಾವಯವ ಸಮಗ್ರ ಕೀಟ ನಿರ್ವಹಣೆ (ರಾಸಾಯನಿಕ ಕೀಟನಾಶಕ ರಹಿತ): ಲಿಂಗಾಕರ್ಷಕ ಬಲೆ ಮತ್ತು ಪಕ್ಷಿ ಆಸರೆಗಳನ್ನು ಅಳವಡಿಸಿ, "
            "ಹುಳುವಿನ ಆರಂಭಿಕ ಹಂತದಲ್ಲಿ ಬೇವಿನ ಎಣ್ಣೆ 1500 ppm (3 ಮಿ.ಲೀ/ಲೀ) ಅಥವಾ HaNPV (250 LE/ಎಕರೆ) ಸಿಂಪಡಿಸಿ."
        ),
        containment=_BilingualSection(
            title_en="1. Monitoring & Mechanical Control",
            title_kn="1. ನಿಗಾ ಮತ್ತು ಯಾಂತ್ರಿಕ ನಿಯಂತ್ರಣ",
            summary_en="Catch adult moths early and encourage natural insectivorous birds in Gadag plots.",
            summary_kn="ತಾಯಿ ಪತಂಗಗಳನ್ನು ಆರಂಭದಲ್ಲಿಯೇ ಹಿಡಿಯಿರಿ ಮತ್ತು ಹೊಲದಲ್ಲಿ ಪಕ್ಷಿಗಳ ಸಹಾಯ ಪಡೆಯಿರಿ.",
            steps_en=(
                "Install 4 Helicoverpa pheromone traps/acre and 10 T-shaped bird perches/acre from bud initiation.",
                "Hand-pick and destroy visible grown green/brown caterpillars from bored pods in small patches.",
            ),
            steps_kn=(
                "ಮೊಗ್ಗು ಹಂತದಿಂದ ಎಕರೆಗೆ 4 ಲಿಂಗಾಕರ್ಷಕ ಬಲೆಗಳು ಮತ್ತು 10 ಟಿ-ಆಕಾರದ ಪಕ್ಷಿ ಆಸರೆ ಕಂಬಗಳನ್ನು ನೆಡಿ.",
                "ಸಣ್ಣ ಪ್ರದೇಶದಲ್ಲಿ ಕಾಯಿ ಕೊರೆಯುತ್ತಿರುವ ದೊಡ್ಡ ಹುಳುಗಳನ್ನು ಕೈಯಿಂದ ಆರಿಸಿ ನಾಶಪಡಿಸಿ.",
            ),
        ),
        bio_inputs=_BilingualSection(
            title_en="2. Organic Bio-Larvicide Sprays",
            title_kn="2. ಸಾವಯವ ಜೈವಿಕ ಸಿಂಪಡಣೆ",
            summary_en="Target 1st–2nd instar larvae before they bore deep inside developing pods.",
            summary_kn="ಹುಳುಗಳು ಕಾಯಿಯೊಳಗೆ ಸೇರುವ ಮುನ್ನವೇ ಆರಂಭಿಕ ಹಂತದಲ್ಲಿ ಜೈವಿಕ ದ್ರಾವಣ ಸಿಂಪಡಿಸಿ.",
            steps_en=(
                "Spray Neem Seed Kernel Extract (NSKE 5%) or Azadirachtin 1500 ppm (3 ml/L water) as egg-laying deterrent.",
                "Apply HaNPV (Helicoverpa armigera Nuclear Polyhedrosis Virus @ 250 LE/acre) or Bacillus thuringiensis (Bt @ 1 g/L) during cool evening hours.",
            ),
            steps_kn=(
                "ಮೊಟ್ಟೆ ಇಡುವುದನ್ನು ತಡೆಯಲು ಬೇವಿನ ಬೀಜದ ಕಷಾಯ (NSKE 5%) ಅಥವಾ ಅಜಾಡಿರಾಕ್ಟಿನ್ 1500 ppm (3 ಮಿ.ಲೀ/ಲೀ) ಸಿಂಪಡಿಸಿ.",
                "ಸಂಜೆಯ ತಂಪಾದ ವೇಳೆಯಲ್ಲಿ HaNPV (250 LE/ಎಕರೆ) ಅಥವಾ ಬ್ಯಾಸಿಲಸ್ ತುರಿಂಜಿಯೆನ್ಸಿಸ್ (Bt @ 1 ಗ್ರಾಂ/ಲೀ) ಸಿಂಪಡಿಸಿ.",
            ),
        ),
        soil_water_rule=_BilingualSection(
            title_en="3. Canopy & Trap-Crop Rule",
            title_kn="3. ಬೆಳೆ ಮತ್ತು ಬಲೆ ಬೆಳೆ ನಿಯಮ",
            summary_en="Use marigold/coriander border strips to attract natural parasitic wasps.",
            summary_kn="ಮಿತ್ರ ಪರಾವಲಂಬಿ ಕೀಟಗಳನ್ನು ಆಕರ್ಷಿಸಲು ಚೆಂಡು ಹೂ ಅಥವಾ ಕೊತ್ತಂಬರಿ ಅಂಚು ಬೆಳೆ ಬೆಳೆಯಿರಿ.",
            steps_en=(
                "Retain border marigold or coriander rows to sustain Trichogramma and Ichneumonid natural enemies.",
                "Avoid late evening overhead irrigation during peak moth flight.",
            ),
            steps_kn=(
                "ಟ್ರೈಕೋಗ್ರಾಮಾ ಮತ್ತು ಮಿತ್ರ ಕೀಟಗಳನ್ನು ಉಳಿಸಲು ಹೊಲದ ಅಂಚಿನಲ್ಲಿ ಚೆಂಡು ಹೂ ಅಥವಾ ಕೊತ್ತಂಬರಿ ಬೆಳೆಯಿರಿ.",
                "ಪತಂಗಗಳ ಹಾರಾಟ ಹೆಚ್ಚಿರುವಾಗ ಸಂಜೆಯ ತುಂತುರು ನೀರಾವರಿ ತಪ್ಪಿಸಿ.",
            ),
        ),
        next_season_prevention=_BilingualSection(
            title_en="4. Next-Season Pupa Destruction",
            title_kn="4. ಮುಂದಿನ ಹಂಗಾಮಿನ ಕೋಶ ನಾಶ",
            summary_en="Expose overwintering soil pupae to sunlight and birds after harvest.",
            summary_kn="ಕೊಯ್ಲಿನ ನಂತರ ಮಣ್ಣಿನಲ್ಲಿರುವ ಕೀಟದ ಕೋಶಗಳನ್ನು ಬಿಸಿಲು ಮತ್ತು ಪಕ್ಷಿಗಳಿಗೆ ತೆರೆದಿಡಿ.",
            steps_en=(
                "Execute deep summer ploughing after harvest to expose resting pupae in black cotton soil.",
                "Follow synchronous October sowing across neighboring Gadag plots to avoid prolonged staggered pod availability.",
            ),
            steps_kn=(
                "ಕೊಯ್ಲಿನ ನಂತರ ಬೇಸಿಗೆಯಲ್ಲಿ ಆಳವಾದ ಉಳುಮೆ ಮಾಡಿ ಮಣ್ಣಿನಲ್ಲಿರುವ ಕೋಶಗಳನ್ನು ನಾಶಪಡಿಸಿ.",
                "ಅಕ್ಕಪಕ್ಕದ ಹೊಲಗಳಲ್ಲಿ ಏಕಕಾಲಕ್ಕೆ ಅಕ್ಟೋಬರ್ ಬಿತ್ತನೆ ಮಾಡಿ ಹುಳುಗಳ ಸಂತಾನೋತ್ಪತ್ತಿ ತಡೆಯಿರಿ.",
            ),
        ),
    ),
    "Phosphorus Deficiency": _BilingualOrganicProtocol(
        target_condition_en="Phosphorus Deficiency (Nutrient Stress)",
        target_condition_kn="ರಂಜಕ ಪೋಷಕಾಂಶದ ಕೊರತೆ (Phosphorus Deficiency)",
        summary_banner_en=(
            "100% Organic Bio-Nutrition Protocol: Mobilize locked soil phosphorus using PSB (Phosphate Solubilizing Bacteria), "
            "enriched vermicompost/FYM, and organic foliar nutrition without harsh acidifying chemicals."
        ),
        summary_banner_kn=(
            "100% ಸಾವಯವ ಪೋಷಕಾಂಶ ನಿರ್ವಹಣೆ: ಮಣ್ಣಿನಲ್ಲಿರುವ ರಂಜಕವನ್ನು ಬಿಡುಗಡೆ ಮಾಡಲು ಪಿಎಸ್‌ಬಿ (PSB) ಜೈವಿಕ ಗೊಬ್ಬರ, "
            "ಸಮೃದ್ಧ ಎರೆಹುಳು ಗೊಬ್ಬರ/ಕೊಟ್ಟಿಗೆ ಗೊಬ್ಬರ ಮತ್ತು ಸಾವಯವ ದ್ರಾವಣ ಬಳಸಿ."
        ),
        containment=_BilingualSection(
            title_en="1. Diagnosis & Soil pH Check",
            title_kn="1. ರೋಗನಿರ್ಣಯ ಮತ್ತು ಮಣ್ಣಿನ ಪಿಹೆಚ್ ಪರೀಕ್ಷೆ",
            summary_en="Distinguish older-leaf purple/reddish bronzing from root rot and check calcareous pH lockup.",
            summary_kn="ಕೆಳಗಿನ ಹಳೆಯ ಎಲೆಗಳ ನೇರಳೆ/ಕೆಂಪು ಬಣ್ಣವನ್ನು ಬೇರು ಕೊಳೆಯಿಂದ ಬೇರ್ಪಡಿಸಿ ಮತ್ತು ಮಣ್ಣಿನ ಪಿಹೆಚ್ ಪರಿಶೀಲಿಸಿ.",
            steps_en=(
                "Verify purplish-reddish discoloration starting on older lower leaflets while stems remain firm and intact.",
                "Check soil pH: in Gadag calcareous black soils (pH > 7.8), free calcium locks native phosphorus into insoluble forms.",
            ),
            steps_kn=(
                "ಕೆಳಗಿನ ಹಳೆಯ ಎಲೆಗಳ ಅಂಚುಗಳಲ್ಲಿ ನೇರಳೆ-ಕೆಂಪು ಬಣ್ಣ ಕಾಣಿಸಿಕೊಂಡು ಕಾಂಡ ಗಟ್ಟಿಯಾಗಿರುವುದನ್ನು ಖಚಿತಪಡಿಸಿ.",
                "ಮಣ್ಣಿನ ಪಿಹೆಚ್ ಪರಿಶೀಲಿಸಿ: ಗದಗದ ಸುಣ್ಣಯುಕ್ತ ಕಪ್ಪು ಮಣ್ಣಿನಲ್ಲಿ (pH > 7.8) ರಂಜಕವು ಬೇರುಗಳಿಗೆ ಸಿಗದಂತೆ ಬಂಧಿತವಾಗುತ್ತದೆ.",
            ),
        ),
        bio_inputs=_BilingualSection(
            title_en="2. Organic PSB & Compost Mobilization",
            title_kn="2. ಸಾವಯವ ಪಿಎಸ್‌ಬಿ ಮತ್ತು ಕಾಂಪೋಸ್ಟ್ ಬಳಕೆ",
            summary_en="Apply Phosphate Solubilizing Bacteria (PSB) and organic humic acids to unlock root-zone P.",
            summary_kn="ಬೇರಿನ ವಲಯದಲ್ಲಿ ರಂಜಕ ಲಭ್ಯವಾಗಿಸಲು ಪಿಎಸ್‌ಬಿ (PSB) ಮತ್ತು ಸಾವಯವ ಗೊಬ್ಬರ ನೀಡಿ.",
            steps_en=(
                "Drench root zones along moist furrows with PSB (Phosphate Solubilizing Bacteria @ 10 ml/L or 2 kg/acre mixed in 100 kg moist FYM).",
                "Apply vermicompost / enriched compost tea + Panchagavya (3%) foliar spray to support early flowering and nodulation.",
            ),
            steps_kn=(
                "ತೇವಾಂಶವಿರುವ ಸಾಲುಗಳ ಬೇರಿಗೆ ಪಿಎಸ್‌ಬಿ (PSB @ 10 ಮಿ.ಲೀ/ಲೀ ಅಥವಾ 100 ಕೆಜಿ ಕೊಟ್ಟಿಗೆ ಗೊಬ್ಬರದೊಂದಿಗೆ 2 ಕೆಜಿ/ಎಕರೆ) ನೀಡಿ.",
                "ಹೂ ಮತ್ತು ಬೇರಿನ ಗಂಟುಗಳ ಬೆಳವಣಿಗೆಗೆ ಎರೆಹುಳು ಗೊಬ್ಬರದ ಕಷಾಯ ಅಥವಾ ಪಂಚಗವ್ಯ (3%) ಎಲೆ ಸಿಂಪಡಣೆ ಮಾಡಿ.",
            ),
        ),
        soil_water_rule=_BilingualSection(
            title_en="3. Moisture & Root Activity Rule",
            title_kn="3. ತೇವಾಂಶ ಮತ್ತು ಬೇರಿನ ಚಟುವಟಿಕೆ ನಿಯಮ",
            summary_en="Phosphorus moves by diffusion in soil water; dry topsoil halts P uptake.",
            summary_kn="ಮಣ್ಣಿನ ತೇವಾಂಶವಿದ್ದರೆ ಮಾತ್ರ ಬೇರುಗಳು ರಂಜಕವನ್ನು ಹೀರಿಕೊಳ್ಳಲು ಸಾಧ್ಯ.",
            steps_en=(
                "Give one light protective irrigation pulse if topsoil is bone-dry at 30–45 DAS, followed by shallow dust mulching.",
            ),
            steps_kn=(
                "30–45 ದಿನಗಳ ಹಂತದಲ್ಲಿ ಮೇಲ್ಮಣ್ಣು ಒಣಗಿದ್ದರೆ ಒಂದು ಹಗುರ ನೀರಾವರಿ ನೀಡಿ, ನಂತರ ಎಡೆಕುಂಟೆಯಿಂದ ಧೂಳು ಹೊದಿಕೆ ಮಾಡಿ.",
            ),
        ),
        next_season_prevention=_BilingualSection(
            title_en="4. Basal Organic P Enrichment",
            title_kn="4. ಮುಂದಿನ ಬಿತ್ತನೆ ಪೂರ್ವ ಸಾವಯವ ರಂಜಕ ಪೂರೈಕೆ",
            summary_en="Pre-incubate rock phosphate / bone meal with FYM + PSB before Rabi sowing.",
            summary_kn="ಬಿತ್ತನೆಗೆ ಮುನ್ನ ರಾಕ್ ಫಾಸ್ಫೇಟ್ ಅನ್ನು ಕೊಟ್ಟಿಗೆ ಗೊಬ್ಬರ ಮತ್ತು ಪಿಎಸ್‌ಬಿ ಜೊತೆ ಮಾಗಿಸಿ ಬಳಸಿ.",
            steps_en=(
                "Co-compost rock phosphate with FYM + PSB for 21 days before October sowing and bioprime seeds with Rhizobium + PSB (10 g/kg seed).",
            ),
            steps_kn=(
                "ಅಕ್ಟೋಬರ್ ಬಿತ್ತನೆಗೂ 21 ದಿನ ಮುನ್ನ ಕೊಟ್ಟಿಗೆ ಗೊಬ್ಬರ, ರಾಕ್ ಫಾಸ್ಫೇಟ್ ಮತ್ತು ಪಿಎಸ್‌ಬಿ ಮಿಶ್ರಣವನ್ನು ಕೊಳೆಸಿ ಹಾಕಿ ಹಾಗೂ ಬೀಜಕ್ಕೆ ರೈಜೋಬಿಯಂ + ಪಿಎಸ್‌ಬಿ ಲೇಪಿಸಿ.",
            ),
        ),
    ),
}


def build_organic_protocol(
    predicted_class: LeafDiagnosisLabel,
    lang: SupportedLang = "en",
) -> Optional[OrganicTreatmentProtocol]:
    """Return 100% Organic & Regenerative protocol for verified Bengal gram scans."""
    entry = _ORGANIC_PROTOCOLS.get(predicted_class)
    if entry is None:
        return None
    return entry.to_schema(lang)


def get_organic_protocol(
    predicted_class: LeafDiagnosisLabel,
    lang: SupportedLang = "en",
) -> Optional[OrganicTreatmentProtocol]:
    """Public read helper exposing verified KVK Hulkoti organic protocols across services."""
    return build_organic_protocol(predicted_class, lang=lang)
