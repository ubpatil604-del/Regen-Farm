/**
 * Shared Bengal Gram (Cicer arietinum) 9-Stage Crop Journey model for Gadag District.
 * Uses Asia/Kolkata local date and variety-specific maturity windows (not a fixed 105 days).
 */

export const VARIETY_MATURITY_DAYS = {
  'JG-11': { min: 95, max: 100, default: 98 },
  'Super Annigeri-1': { min: 98, max: 102, default: 100 },
  'JAKI-9218': { min: 100, max: 105, default: 105 },
  'JG-14': { min: 92, max: 96, default: 95 },
  'Kabuli Kripa': { min: 108, max: 112, default: 110 },
};

export const CROP_PROFILE_STORAGE_KEY = 'kadalekendra_crop_profile_v1';
export const CROP_TASKS_STORAGE_KEY = 'kadalekendra_crop_tasks_v1';

export function getTodayKolkataDateStr() {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export function computeDaysAfterSowing(sowingDateStr) {
  if (!sowingDateStr) return null;
  const todayStr = getTodayKolkataDateStr();
  const sowMs = Date.parse(`${sowingDateStr}T00:00:00+05:30`);
  const todayMs = Date.parse(`${todayStr}T00:00:00+05:30`);
  if (Number.isNaN(sowMs) || Number.isNaN(todayMs)) return null;
  return Math.floor((todayMs - sowMs) / 86400000);
}

export const NINE_GROWTH_STAGES = [
  {
    id: 1,
    dasRange: [0, 3],
    windowLabel: '0–3 DAS',
    enTitle: 'Seed Preparation & Sowing',
    knTitle: 'ಬೀಜೋಪಚಾರ ಮತ್ತು ಬಿತ್ತನೆ',
    insidePlant: 'Dormant chickpea seed absorbs residual furrow moisture to activate germination enzymes.',
    insidePlantKn: 'ಕಡಲೆ ಬೀಜವು ಮಣ್ಣಿನ ತೇವಾಂಶವನ್ನು ಹೀರಿಕೊಂಡು ಮೊಳಕೆಯೊಡೆಯಲು ಸಿದ್ಧವಾಗುತ್ತದೆ.',
    doToday: 'Treat seed with Trichoderma viride (4–10 g/kg) + Rhizobium + PSB (25 g/kg). Sow 8–10 cm deep into moist furrow.',
    doTodayKn: 'ಬೀಜಕ್ಕೆ ಟ್ರೈಕೋಡರ್ಮಾ + ರೈಜೋಬಿಯಂ + PSB ಲೇಪನ ಮಾಡಿ 8-10 ಸೆಂ.ಮೀ ಆಳದಲ್ಲಿ ಬಿತ್ತನೆ ಮಾಡಿ.',
    waterNeed: 'Requires moist seedbed; avoid standing water.',
    nutrientNeed: 'Basal P2O5 (SSP) + starter N placed 5 cm below seed.',
    risks: 'Seed rot or damping-off in wet depressions.',
    precautions: 'Shade-dry treated seeds for 20 minutes before sowing.',
    avoid: 'Do not sow in waterlogged patches or flood-irrigate right after sowing.',
    nextStage: 'Germination & Emergence (4–10 DAS)',
  },
  {
    id: 2,
    dasRange: [4, 10],
    windowLabel: '4–10 DAS',
    enTitle: 'Germination & Emergence',
    knTitle: 'ಮೊಳಕೆ ಮತ್ತು ಹೊರಹೊಮ್ಮುವಿಕೆ',
    insidePlant: 'Primary taproot anchors downward while the shoot pushes through the soil crust.',
    insidePlantKn: 'ಮುಖ್ಯ ಬೇರು ಮಣ್ಣಿನೊಳಗೆ ಇಳಿಯುತ್ತದೆ ಮತ್ತು ಮೊಳಕೆ ಮೇಲಕ್ಕೆ ಬರುತ್ತದೆ.',
    doToday: 'Check emergence uniformity across rows and gently break any rain-induced surface crust.',
    doTodayKn: 'ಸಾಲುಗಳಲ್ಲಿ ಮೊಳಕೆ ಸಮನಾಗಿ ಬಂದಿದೆಯೇ ಪರಿಶೀಲಿಸಿ.',
    waterNeed: 'Conserve residual moisture; no irrigation unless soil cracks severely.',
    nutrientNeed: 'Seedling draws energy from cotyledons.',
    risks: 'Cutworm clipping young shoots at soil level.',
    precautions: 'Monitor early morning for cutworm damage.',
    avoid: 'Avoid heavy inter-cultivation before seedlings anchor.',
    nextStage: 'Seedling Development (11–20 DAS)',
  },
  {
    id: 3,
    dasRange: [11, 20],
    windowLabel: '11–20 DAS',
    enTitle: 'Seedling Development',
    knTitle: 'ಸಸಿ ಬೆಳವಣಿಗೆ',
    insidePlant: 'First pinnate leaves unfold and Rhizobium bacteria begin forming pink root nodules.',
    insidePlantKn: 'ಮೊದಲ ಎಲೆಗಳು ಬಿಚ್ಚಿಕೊಳ್ಳುತ್ತವೆ ಮತ್ತು ಬೇರು ಗಂಟುಗಳು ರೂಪುಗೊಳ್ಳುತ್ತವೆ.',
    doToday: 'Perform light manual weeding and check 2–3 plants for early pink root nodules.',
    doTodayKn: 'ಲಘು ಕಳೆ ತೆಗೆಯಿರಿ ಮತ್ತು ಬೇರು ಗಂಟುಗಳನ್ನು ಗಮನಿಸಿ.',
    waterNeed: 'Moderate residual moisture suffices.',
    nutrientNeed: 'Check Zinc status if leaves look small or bronzed.',
    risks: 'Collar rot / early wilt in poorly drained clay.',
    precautions: 'Keep drainage furrows open if late rains occur.',
    avoid: 'Avoid excess urea top-dressing (suppresses nodulation).',
    nextStage: 'Vegetative Growth & Branching (21–42 DAS)',
  },
  {
    id: 4,
    dasRange: [21, 42],
    windowLabel: '21–42 DAS',
    enTitle: 'Vegetative Growth & Branching',
    knTitle: 'ಕವಲು ಮತ್ತು ಎಲೆ ಬೆಳವಣಿಗೆ',
    insidePlant: 'Secondary branches multiply and deep taproots extract subsoil moisture; active N-fixation peaks.',
    insidePlantKn: 'ಕವಲುಗಳು ಹೆಚ್ಚಾಗುತ್ತವೆ ಮತ್ತು ಬೇರುಗಳು ಆಳದಿಂದ ತೇವಾಂಶ ಹೀರುತ್ತವೆ.',
    doToday: 'Do blade hoeing (dust mulch) at 22–25 DAS. If soil pH > 7.8, spray 0.5% FeSO4 + 0.1% citric acid at 25–30 DAS.',
    doTodayKn: '22-25 ದಿನದಲ್ಲಿ ಎಡೆಕುಂಟೆ ಹೊಡೆಯಿರಿ. ಮಣ್ಣಿನ pH > 7.8 ಇದ್ದರೆ 0.5% FeSO4 ಸಿಂಪಡಿಸಿ.',
    waterNeed: 'First protective irrigation at 30–35 DAS on shallow red soils (Masari) or irrigated plots.',
    nutrientNeed: 'Iron & Zinc foliar correction if interveinal yellowing appears.',
    risks: 'Iron chlorosis in calcareous black soils; Ascochyta leaf spot if humidity > 75%.',
    precautions: 'Inspect lower leaves with the Disease Scanner.',
    avoid: 'Never flood-irrigate; standing water > 24h triggers Fusarium wilt.',
    nextStage: 'Flowering (43–60 DAS)',
  },
  {
    id: 5,
    dasRange: [43, 60],
    windowLabel: '43–60 DAS',
    enTitle: 'Flowering',
    knTitle: 'ಹೂವು ಬಿಡುವ ಹಂತ',
    insidePlant: 'Pink/white chickpea blossoms open; pollination and ovule fertilization decide final pod count.',
    insidePlantKn: 'ಕಡಲೆ ಹೂವುಗಳು ಅರಳುತ್ತವೆ; ಈ ಹಂತವು ಕಾಯಿ ಸಂಖ್ಯೆಯನ್ನು ನಿರ್ಧರಿಸುತ್ತದೆ.',
    doToday: 'Install 5 pheromone traps/acre for Helicoverpa pod borer monitoring and screen leaves for blight.',
    doTodayKn: 'ಕಾಯಿ ಕೊರೆಯುವ ಹುಳು ಗಮನಿಸಲು ಪ್ರತಿ ಎಕರೆಗೆ 5 ಫೆರೋಮೋನ್ ಬಲೆ ಹಾಕಿ.',
    waterNeed: 'Avoid moisture stress; avoid spraying pesticides during peak morning bee/pollinator hours.',
    nutrientNeed: '0.1–0.2% Borax/Solubor spray only if Boron < 0.5 ppm.',
    risks: 'Flower drop under >34°C heat; early pod borer larvae.',
    precautions: 'Monitor weather heat alerts.',
    avoid: 'Avoid heavy nitrogen sprays or standing water.',
    nextStage: 'Pod Formation (61–75 DAS)',
  },
  {
    id: 6,
    dasRange: [61, 75],
    windowLabel: '61–75 DAS',
    enTitle: 'Pod Formation',
    knTitle: 'ಕಾಯಿ ಕಟ್ಟುವ ಹಂತ',
    insidePlant: 'Fertilized flowers form inflated green pods containing 1–2 developing ovules.',
    insidePlantKn: 'ಹೂವುಗಳು ಹಸಿರು ಕಾಯಿಗಳಾಗಿ ಬೆಳೆಯುತ್ತವೆ.',
    doToday: 'Apply 2nd light protective irrigation (if available) at pod initiation and scout for pod borer.',
    doTodayKn: 'ಲಭ್ಯವಿದ್ದರೆ ಲಘು ನೀರಾವರಿ ನೀಡಿ ಮತ್ತು ಕಾಯಿ ಹುಳು ಗಮನಿಸಿ.',
    waterNeed: 'Critical moisture stage; light furrow/drip irrigation boosts pod retention.',
    nutrientNeed: 'Nutrients translocate from leaves to young pods.',
    risks: 'Helicoverpa armigera pod borer boring into green pods.',
    precautions: 'Use neem-based NSKE 5% or KVK-advised bio-control first.',
    avoid: 'Avoid flood irrigation.',
    nextStage: 'Seed Filling (76–90 DAS)',
  },
  {
    id: 7,
    dasRange: [76, 90],
    windowLabel: '76–90 DAS',
    enTitle: 'Seed Filling',
    knTitle: 'ಕಾಳು ತುಂಬುವ ಹಂತ',
    insidePlant: 'Starch and protein accumulate rapidly inside chickpea seeds, determining 100-seed weight.',
    insidePlantKn: 'ಕಾಯಿಗಳ ಒಳಗೆ ಕಾಳುಗಳು ತುಂಬಿ ತೂಕ ಹೆಚ್ಚಾಗುತ್ತದೆ.',
    doToday: 'Check Gadag APMC mandi prices & calculate net earnings before harvest planning.',
    doTodayKn: 'ಗದಗ ಎಪಿಎಂಸಿ ಮಂಡಿ ದರಗಳನ್ನು ಪರಿಶೀಲಿಸಿ.',
    waterNeed: 'Stop irrigation once pods begin turning yellow-green.',
    nutrientNeed: 'Foliar nutrition no longer economical unless severe late deficit.',
    risks: 'Dry root rot in cracked dry soils; late pod borer.',
    precautions: 'Check pod maturity uniformity.',
    avoid: 'Do not irrigate maturing pods (delays harvest & invites mould).',
    nextStage: 'Maturity & Harvest (91–105 DAS)',
  },
  {
    id: 8,
    dasRange: [91, 108],
    windowLabel: '91–108 DAS',
    enTitle: 'Maturity & Harvest',
    knTitle: 'ಪಕ್ವತೆ ಮತ್ತು ಕೊಯ್ಲು',
    insidePlant: 'Leaves senesce and pods turn golden-brown; seeds dry down to 10–12% moisture.',
    insidePlantKn: 'ಎಲೆಗಳು ಒಣಗಿ ಕಾಯಿಗಳು ಹೊಂಬಣ್ಣಕ್ಕೆ ತಿರುಗುತ್ತವೆ.',
    doToday: 'Harvest in the morning when 80–90% pods turn golden-brown to minimize shattering.',
    doTodayKn: '80-90% ಕಾಯಿಗಳು ಹೊಂಬಣ್ಣಕ್ಕೆ ಬಂದಾಗ ಬೆಳಗಿನ ವೇಳೆ ಕೊಯ್ಲು ಮಾಡಿ.',
    waterNeed: 'Dry conditions required.',
    nutrientNeed: 'None.',
    risks: 'Pod shattering if delayed in midday heat; storage bruchids.',
    precautions: 'Sun-dry threshed grain to <10% moisture before bagging.',
    avoid: 'Avoid storing damp grain.',
    nextStage: 'Post-Harvest & Soil Restoration',
  },
  {
    id: 9,
    dasRange: [109, 365],
    windowLabel: 'Post-Harvest',
    enTitle: 'Post-Harvest & Soil Restoration',
    knTitle: 'ಕೊಯ್ಲು ನಂತರ ಮತ್ತು ಮಣ್ಣು ಪುನರುಜ್ಜೀವನ',
    insidePlant: 'Crop residues and root nodules decompose, returning fixed nitrogen and organic carbon to the soil.',
    insidePlantKn: 'ಬೆಳೆ ಅವಶೇಷಗಳು ಮಣ್ಣಿನಲ್ಲಿ ಕೊಳೆತು ಸಾವಯವ ಇಂಗಾಲ ಮತ್ತು ಸಾರಜನಕವನ್ನು ಹೆಚ್ಚಿಸುತ್ತವೆ.',
    doToday: 'Retain chickpea haulms as mulch, log final yield in Field Records, and plan Kharif sorghum/green gram rotation.',
    doTodayKn: 'ಬೆಳೆ ಅವಶೇಷಗಳನ್ನು ಹೊಲದಲ್ಲಿ ಉಳಿಸಿ, ಇಳುವರಿ ದಾಖಲಿಸಿ ಮತ್ತು ಮುಂದಿನ ಮುಂಗಾರಿಗೆ ಜೋಳ/ಹೆಸರು ಯೋಜಿಸಿ.',
    waterNeed: 'Prepare Kharif compartmental bunding (chaukattu) before pre-monsoon showers.',
    nutrientNeed: 'Schedule next Soil Health Card test before next Rabi.',
    risks: 'Continuous chickpea planting builds Fusarium wilt inoculum.',
    precautions: 'Rotate with cereals (Sorghum / Pearl Millet) in Kharif.',
    avoid: 'Do not burn crop residues.',
    nextStage: 'Cycle complete — Ready for Kharif rotation',
  },
];

export function estimateStageIndexFromDas(das, variety = 'JG-11') {
  if (das === null || das === undefined) return 0;
  if (das < 0) return 0;
  const mat = VARIETY_MATURITY_DAYS[variety]?.default || 98;
  const scale = mat / 98;
  for (let i = 0; i < NINE_GROWTH_STAGES.length; i += 1) {
    const maxDas = Math.round(NINE_GROWTH_STAGES[i].dasRange[1] * scale);
    if (das <= maxDas) return i;
  }
  return NINE_GROWTH_STAGES.length - 1;
}

export function loadSavedCropProfile() {
  try {
    const raw = window.localStorage.getItem(CROP_PROFILE_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveCropProfile(profile) {
  try {
    window.localStorage.setItem(CROP_PROFILE_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage errors
  }
}
