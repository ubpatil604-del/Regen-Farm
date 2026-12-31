import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CloudRain,
  Droplets,
  Eye,
  EyeOff,
  FlaskConical,
  Leaf,
  PhoneCall,
  ShieldAlert,
  ShieldCheck,
  Sprout,
  Thermometer,
  CalendarClock,
  Layers,
  Bug,
} from 'lucide-react';
import { ReadAloudButton } from './voice/ReadAloudButton';
import { formatDiseaseClass, formatPlantPart } from '../i18n/domainLabels';

/**
 * Concise, scientifically grounded visual data for all 6 Bengal gram classes.
 * Chemical entries strictly present verified active-ingredient CLASSES / ETL triggers
 * without prescribing unverified field dosages — farmers are always directed to
 * confirm exact product, label & dose with KVK Hulkoti / UAS Dharwad before spraying.
 */
const VISUAL_DIAGNOSIS_DATA = {
  Healthy: {
    severityOverride: 'healthy',
    fieldCheckEn: 'Keep weekly check of 10 random plants per acre.',
    fieldCheckKn: 'ವಾರಕ್ಕೊಮ್ಮೆ ಎಕರೆಗೆ 10 ಗಿಡಗಳನ್ನು ಪರಿಶೀಲಿಸಿ.',
    triggers: [
      { icon: 'temp', en: '20–30°C Warm', kn: '20–30°C ತಾಪ' },
      { icon: 'drop', en: 'Balanced Moisture', kn: 'ಸಮತೋಲನ ತೇವಾಂಶ' },
      { icon: 'layers', en: 'pH 6.0–7.8 Soil', kn: 'pH 6.0–7.8 ಮಣ್ಣು' },
      { icon: 'sprout', en: 'Good Drainage', kn: 'ಒಳ್ಳೆಯ ಬಸಿದುಕೊಳ್ಳುವಿಕೆ' },
    ],
    quickChecklist: [
      { en: 'Scout 10 plants / acre', kn: 'ಎಕರೆಗೆ 10 ಗಿಡ ನೋಡಿ' },
      { en: 'Keep dust mulch intact', kn: 'ಧೂಳು ಮುಚ್ಚಿಗೆ ಉಳಿಸಿ' },
      { en: 'Check 4 pheromone traps', kn: '4 ಮೋಹಕ ಬಲೆ ನೋಡಿ' },
      { en: 'Avoid unneeded spray', kn: 'ಬೇಡದ ಸಿಂಪರಣೆ ಬೇಡ' },
    ],
    organicSteps: [
      { labelEn: 'Soil Cover', labelKn: 'ಮಣ್ಣು ಮುಚ್ಚಿಗೆ', valueEn: 'Keep dry straw mulch', valueKn: 'ಒಣ ಹುಲ್ಲು ಮುಚ್ಚಿಗೆ ಉಳಿಸಿ' },
      { labelEn: 'Trap Check', labelKn: 'ಬಲೆ ತಪಾಸಣೆ', valueEn: '4 pheromone traps/ac', valueKn: 'ಎಕರೆಗೆ 4 ಮೋಹಕ ಬಲೆ' },
      { labelEn: 'Microbes', labelKn: 'ಸೂಕ್ಷ್ಮಾಣುಗಳು', valueEn: 'Avoid flood waterlogging', valueKn: 'ನೀರು ನಿಲ್ಲದಂತೆ ನೋಡಿ' },
      { labelEn: 'Next Crop', labelKn: 'ಮುಂದಿನ ಬೆಳೆ', valueEn: 'Rotate with jowar/bajra', valueKn: 'ಜೋಳ/ಸಜ್ಜೆ ಬೆಳೆ ಬದಲಾವಣೆ' },
    ],
    technical: {
      whenEn: 'No treatment needed now',
      whenKn: 'ಈಗ ಯಾವುದೇ ಔಷಧಿ ಬೇಡ',
      inputEn: 'None — healthy foliage',
      inputKn: 'ಯಾವುದೂ ಇಲ್ಲ — ಆರೋಗ್ಯಕರ ಬೆಳೆ',
      methodEn: 'Routine scouting only',
      methodKn: 'ನಿಯಮಿತ ತಪಾಸಣೆ ಮಾತ್ರ',
      safetyEn: 'Unneeded fungicides harm friendly soil Trichoderma.',
      safetyKn: 'ಅಗತ್ಯವಿಲ್ಲದ ಶಿಲೀಂಧ್ರನಾಶಕ ಉಪಯುಕ್ತ ಜೀವಿಗಳಿಗೆ ಹಾನಿ.',
      isChemicalNeeded: false,
    },
  },

  'Dry Root Rot': {
    fieldCheckEn: 'Pull 1 dry plant: brittle shredded root + black charcoal specks confirm Dry Root Rot.',
    fieldCheckKn: '1 ಒಣ ಗಿಡ ಕಿತ್ತು ನೋಡಿ: ಒಡೆದ ಬೇರು + ಕಪ್ಪು ಇದ್ದಿಲು ಚುಕ್ಕೆಗಳು ಈ ರೋಗದ ಗುರುತು.',
    triggers: [
      { icon: 'temp', en: '>30°C Hot Soil', kn: '>30°C ಬಿಸಿ ಮಣ್ಣು' },
      { icon: 'cal', en: '55–95 DAS Stage', kn: '55–95 ದಿನದ ಬೆಳೆ' },
      { icon: 'drop', en: 'Low Moisture', kn: 'ಕಡಿಮೆ ತೇವಾಂಶ' },
      { icon: 'layers', en: 'Cracked Black Soil', kn: 'ಬಿರುಕು ಬಿಟ್ಟ ಕಪ್ಪು ಮಣ್ಣು' },
    ],
    quickChecklist: [
      { en: 'Check root for black specks', kn: 'ಬೇರಿನಲ್ಲಿ ಕಪ್ಪು ಚುಕ್ಕೆ ನೋಡಿ' },
      { en: '1 light drip/sprinkler pulse', kn: '1 ಲಘು ನೀರಾವರಿ ನೀಡಿ' },
      { en: 'Spread straw mulch in rows', kn: 'ಸಾಲುಗಳಲ್ಲಿ ಹುಲ್ಲು ಹಾಸಿ' },
      { en: 'Remove dried plants cleanly', kn: 'ಒಣ ಗಿಡ ಹೊರಗೆ ತೆಗೆಯಿರಿ' },
    ],
    organicSteps: [
      { labelEn: 'Cool Soil', labelKn: 'ಮಣ್ಣು ತಂಪು', valueEn: 'Light irrigation (no flood)', valueKn: 'ಲಘು ನೀರು (ನೆರೆ ಬೇಡ)' },
      { labelEn: 'Bio-Drench', labelKn: 'ಜೈವಿಕ ದ್ರಾವಣ', valueEn: 'Trichoderma viride 5 g/L', valueKn: 'ಟ್ರೈಕೋಡರ್ಮಾ 5 ಗ್ರಾಂ/ಲೀ' },
      { labelEn: 'Mulch', labelKn: 'ಹುಲ್ಲು ಮುಚ್ಚಿಗೆ', valueEn: '1.5–2 t/ac dry straw', valueKn: 'ಎಕರೆಗೆ 1.5–2 ಟನ್ ಹುಲ್ಲು' },
      { labelEn: 'Clean Plot', labelKn: 'ಸ್ವಚ್ಛ ಹೊಲ', valueEn: 'Bag dry roots; do not shake', valueKn: 'ಬೇರನ್ನು ಹೊಲದಲ್ಲಿ ಕೊಡವಬೇಡಿ' },
    ],
    technical: {
      whenEn: 'Sudden whole-plant browning + root bark shredded',
      whenKn: 'ಒಮ್ಮೆಲೇ ಗಿಡ ಒಣಗುವುದು + ಬೇರಿನ ಸಿಪ್ಪೆ ಉದುರುವುದು',
      inputEn: 'Foliar chemical sprays are NOT effective on established root rot. Next sowing: Carbendazim / Captan seed-treat class + Trichoderma',
      inputKn: 'ಎಲೆ ಸಿಂಪರಣೆ ಈ ರೋಗಕ್ಕೆ ಕೆಲಸ ಮಾಡುವುದಿಲ್ಲ. ಮುಂದಿನ ಬಿತ್ತನೆಗೆ: ಬೀಜೋಪಚಾರ + ಟ್ರೈಕೋಡರ್ಮಾ',
      methodEn: 'Moisture rescue + bio-drench now; seed treatment next Rabi',
      methodKn: 'ಈಗ ಲಘು ನೀರು + ಜೈವಿಕ ದ್ರಾವಣ; ಮುಂದಿನ ಹಿಂಗಾರಿಗೆ ಬೀಜೋಪಚಾರ',
      safetyEn: 'Never flood hot cracked Vertisol. Confirm any chemical & dose with KVK Hulkoti.',
      safetyKn: 'ಬಿರುಕು ಬಿಟ್ಟ ಕಪ್ಪು ಮಣ್ಣಿನಲ್ಲಿ ಭಾರಿ ನೀರು ಹರಿಸಬೇಡಿ. ಔಷಧಿ ಪ್ರಮಾಣವನ್ನು KVK ಯಿಂದ ಖಚಿತಪಡಿಸಿ.',
      isChemicalNeeded: false,
    },
  },

  'Fusarium Wilt': {
    fieldCheckEn: 'Split lower stem vertically: dark brown inner ring confirms Wilt (white = iron deficiency).',
    fieldCheckKn: 'ಕಾಂಡವನ್ನು ಉದ್ದಕ್ಕೆ ಸೀಳಿ ನೋಡಿ: ಒಳಗೆ ಕಂದು ಗೆರೆ ಇದ್ದರೆ ಸೊರಗು ರೋಗ (ಬಿಳಿ ಇದ್ದರೆ ಕಬ್ಬಿಣ ಕೊರತೆ).',
    triggers: [
      { icon: 'temp', en: '25–30°C Soil', kn: '25–30°C ಮಣ್ಣು' },
      { icon: 'layers', en: 'Heavy Black Soil', kn: 'ಆಳವಾದ ಕಪ್ಪು ಮಣ್ಣು' },
      { icon: 'cal', en: 'Same Crop Yearly', kn: 'ಪುನರಾವರ್ತಿತ ಕಡಲೆ' },
      { icon: 'drop', en: 'Flood Spreading', kn: 'ನೀರಿನಿಂದ ಹರಡುವಿಕೆ' },
    ],
    quickChecklist: [
      { en: 'Split stem to check brown ring', kn: 'ಕಾಂಡ ಸೀಳಿ ಕಂದು ಗೆರೆ ನೋಡಿ' },
      { en: 'Remove & bury wilted plants', kn: 'ಸೊರಗಿದ ಗಿಡ ಹೂತುಹಾಕಿ' },
      { en: 'Stop flood water on patch', kn: 'ಆ ಭಾಗಕ್ಕೆ ನೆರೆ ನೀರು ನಿಲ್ಲಿಸಿ' },
      { en: 'Drench nearby healthy roots', kn: 'ಪಕ್ಕದ ಆರೋಗ್ಯ ಗಿಡಕ್ಕೆ ದ್ರಾವಣ' },
    ],
    organicSteps: [
      { labelEn: 'Rogue', labelKn: 'ಗಿಡ ತೆಗೆಯಿರಿ', valueEn: 'Remove dead plants off-field', valueKn: 'ಸತ್ತ ಗಿಡ ಹೊಲದಿಂದ ಹೊರಕ್ಕೆ' },
      { labelEn: 'Bio-Drench', labelKn: 'ಜೈವಿಕ ದ್ರಾವಣ', valueEn: 'Trichoderma viride 5 g/L', valueKn: 'ಟ್ರೈಕೋಡರ್ಮಾ 5 ಗ್ರಾಂ/ಲೀ' },
      { labelEn: 'Resistant', labelKn: 'ತಳಿ ಬದಲಾವಣೆ', valueEn: 'JG-11 / JAKI-9218 next Rabi', valueKn: 'ಮುಂದೆ JG-11 / JAKI-9218' },
      { labelEn: 'Rotate', labelKn: 'ಬೆಳೆ ಬದಲಾವಣೆ', valueEn: '2-yr jowar / bajra break', valueKn: '2 ವರ್ಷ ಜೋಳ / ಸಜ್ಜೆ' },
    ],
    technical: {
      whenEn: 'Confirmed dark xylem ring in stem (seed/soil-borne)',
      whenKn: 'ಕಾಂಡದ ಒಳಗೆ ಕಪ್ಪು/ಕಂದು ಗೆರೆ ಖಚಿತವಾದಾಗ',
      inputEn: 'Seed treatment class (next sowing): Carbendazim or Carboxin + Thiram',
      inputKn: 'ಮುಂದಿನ ಬಿತ್ತನೆ ಬೀಜೋಪಚಾರ: ಕಾರ್ಬೆಂಡಾಜಿಮ್ ಅಥವಾ ಕಾರ್ಬಾಕ್ಸಿನ್ + ಥೈರಾಮ್',
      methodEn: 'Pre-sowing seed coat only — foliar sprays do NOT cure wilted plants',
      methodKn: 'ಬಿತ್ತನೆ ಮುನ್ನ ಬೀಜೋಪಚಾರ ಮಾತ್ರ — ಎಲೆ ಸಿಂಪರಣೆ ಕೆಲಸ ಮಾಡುವುದಿಲ್ಲ',
      safetyEn: 'Do NOT compost wilted plants or flood across infected patches. Verify dose with KVK.',
      safetyKn: 'ಸೊರಗಿದ ಗಿಡಗಳನ್ನು ಗೊಬ್ಬರಕ್ಕೆ ಹಾಕಬೇಡಿ. ಔಷಧಿ ಪ್ರಮಾಣವನ್ನು KVK ಯಿಂದ ಖಚಿತಪಡಿಸಿ.',
      isChemicalNeeded: true,
    },
  },

  'Ascochyta Blight': {
    fieldCheckEn: 'Look for round brown spots with tiny black dots on leaves, stems, or green pods.',
    fieldCheckKn: 'ಎಲೆ, ಕಾಂಡ ಅಥವಾ ಕಾಯಿಗಳ ಮೇಲೆ ಕಪ್ಪು ಚುಕ್ಕೆ ಇರುವ ಗುಂಡು ಕಂದು ಕಲೆ ನೋಡಿ.',
    triggers: [
      { icon: 'rain', en: '>75% Humidity', kn: '>75% ತೇವಾಂಶ' },
      { icon: 'temp', en: '15–25°C Cool', kn: '15–25°C ತಂಪು' },
      { icon: 'drop', en: 'Rain / Heavy Dew', kn: 'ಮಳೆ / ಹೆಚ್ಚು ಇಬ್ಬನಿ' },
      { icon: 'sprout', en: 'Dense Wet Canopy', kn: 'ದಟ್ಟವಾದ ಒದ್ದೆ ಗಿಡ' },
    ],
    quickChecklist: [
      { en: 'Spot black dots in lesions', kn: 'ಕಲೆಗಳಲ್ಲಿ ಕಪ್ಪು ಚುಕ್ಕೆ ನೋಡಿ' },
      { en: 'Stop overhead watering', kn: 'ಮೇಲಿನ ನೀರಾವರಿ ನಿಲ್ಲಿಸಿ' },
      { en: 'Avoid walking in wet field', kn: 'ಒದ್ದೆ ಹೊಲದಲ್ಲಿ ನಡೆಯಬೇಡಿ' },
      { en: 'Do NOT save blighted seed', kn: 'ಈ ಬೀಜವನ್ನು ಉಳಿಸಬೇಡಿ' },
    ],
    organicSteps: [
      { labelEn: 'Dry Canopy', labelKn: 'ಗಾಳಿ ಹರಿವು', valueEn: 'Weed dense rows; no sprinkler', valueKn: 'ಕಳೆ ತೆಗೆಯಿರಿ; ಸ್ಪ್ರಿಂಕ್ಲರ್ ಬೇಡ' },
      { labelEn: 'Bio-Spray', labelKn: 'ಜೈವಿಕ ಸಿಂಪರಣೆ', valueEn: 'Pseudomonas 5 g/L (morning)', valueKn: 'ಸ್ಯೂಡೋಮೊನಾಸ್ 5 ಗ್ರಾಂ/ಲೀ' },
      { labelEn: 'Neem / S', labelKn: 'ಬೇವು / ಗಂಧಕ', valueEn: 'Neem oil 3 ml/L or Wet. S', valueKn: 'ಬೇವಿನ ಎಣ್ಣೆ 3 ಮಿ.ಲೀ/ಲೀ' },
      { labelEn: 'Seed Rule', labelKn: 'ಬೀಜ ನಿಯಮ', valueEn: 'Use certified clean seed next', valueKn: 'ಮುಂದೆ ಪ್ರಮಾಣಿತ ಬೀಜ ಬಳಸಿ' },
    ],
    technical: {
      whenEn: 'Expanding leaf/pod spots during cool, humid (>75% RH) spell',
      whenKn: 'ತಂಪು, ಹೆಚ್ಚು ತೇವಾಂಶದಲ್ಲಿ ಎಲೆ/ಕಾಯಿ ಕಲೆಗಳು ಹರಡುವಾಗ',
      inputEn: 'Preventive protectant class: Mancozeb or Chlorothalonil (fungicide)',
      inputKn: 'ರಕ್ಷಣಾತ್ಮಕ ಶಿಲೀಂಧ್ರನಾಶಕ: ಮ್ಯಾಂಕೋಜೆಬ್ ಅಥವಾ ಕ್ಲೋರೋಥಾಲೋನಿಲ್',
      methodEn: 'Early morning foliar spray before stem breakage exceeds 15%',
      methodKn: 'ಕಾಂಡ ಮುರಿಯುವಿಕೆ 15% ಮೀರುವ ಮೊದಲು ಬೆಳಿಗ್ಗೆ ಎಲೆ ಸಿಂಪರಣೆ',
      safetyEn: 'Rotate fungicide groups to avoid resistance. Confirm exact label & dose with KVK.',
      safetyKn: 'ಒಂದೇ ಔಷಧಿ ಮತ್ತೆ ಮತ್ತೆ ಸಿಂಪಡಿಸಬೇಡಿ. ಪ್ರಮಾಣವನ್ನು KVK ಯಿಂದ ಖಚಿತಪಡಿಸಿ.',
      isChemicalNeeded: true,
    },
  },

  'Gram Pod Borer': {
    fieldCheckEn: 'Check flower buds & green pods for round entry holes and striped caterpillars.',
    fieldCheckKn: 'ಹೂ ಮೊಗ್ಗು ಮತ್ತು ಹಸಿರು ಕಾಯಿಗಳ ಮೇಲೆ ಗುಂಡು ರಂಧ್ರ ಮತ್ತು ಪಟ್ಟೆ ಹುಳು ನೋಡಿ.',
    triggers: [
      { icon: 'bug', en: '1–2 Larvae / Plant', kn: 'ಗಿಡಕ್ಕೆ 1–2 ಹುಳು' },
      { icon: 'cal', en: '45–80 DAS Pods', kn: '45–80 ದಿನದ ಕಾಯಿ' },
      { icon: 'temp', en: 'Warm Evenings', kn: 'ಬೆಚ್ಚನೆಯ ಸಂಜೆ' },
      { icon: 'sprout', en: 'Flowering / Bud Stage', kn: 'ಹೂವು / ಮೊಗ್ಗು ಹಂತ' },
    ],
    quickChecklist: [
      { en: 'Put 4 pheromone traps/ac', kn: 'ಎಕರೆಗೆ 4 ಮೋಹಕ ಬಲೆ ಇಡಿ' },
      { en: 'Place 10 bird perches/ac', kn: 'ಎಕರೆಗೆ 10 ಪಕ್ಷಿ ಗೂಟ ಇಡಿ' },
      { en: 'Spray NSKE / HaNPV evening', kn: 'ಸಂಜೆ ಬೇವು / HaNPV ಸಿಂಪಡಿಸಿ' },
      { en: 'Skip synthetic pyrethroids', kn: 'ತೀವ್ರ ಪೈರೆಥ್ರಾಯ್ಡ್ ಬೇಡ' },
    ],
    organicSteps: [
      { labelEn: 'Traps', labelKn: 'ಬಲೆಗಳು', valueEn: '4 pheromone + 10 perches/ac', valueKn: '4 ಬಲೆ + 10 ಪಕ್ಷಿ ಗೂಟ' },
      { labelEn: 'Botanical', labelKn: 'ಸಸ್ಯಜನ್ಯ', valueEn: 'NSKE 5% or Neem 3 ml/L', valueKn: 'NSKE 5% / ಬೇವು 3 ಮಿ.ಲೀ/ಲೀ' },
      { labelEn: 'Bio-Virus', labelKn: 'ಜೈವಿಕ ನಿಯಂತ್ರಣ', valueEn: 'HaNPV 250 LE/ac or Bt 1 g/L', valueKn: 'HaNPV / Bt 1 ಗ್ರಾಂ/ಲೀ' },
      { labelEn: 'Borders', labelKn: 'ಗಡಿ ಬೆಳೆ', valueEn: 'Marigold / coriander strips', valueKn: 'ಚೆಂಡು ಹೂ / ಕೊತ್ತಂಬರಿ ಸಾಲು' },
    ],
    technical: {
      whenEn: 'Only above ETL: 1–2 larvae/plant OR >5 moths/trap/night',
      whenKn: 'ಮಿತಿಯನ್ನು ಮೀರಿದಾಗ ಮಾತ್ರ: ಗಿಡಕ್ಕೆ 1–2 ಹುಳು / ರಾತ್ರಿ >5 ಪತಂಗ',
      inputEn: 'Selective class: Emamectin benzoate or Chlorantraniliprole (if bio fails)',
      inputKn: 'ಆಯ್ದ ಕೀಟನಾಶಕ: ಎಮಾಮೆಕ್ಟಿನ್ ಬೆಂಜೊಯೇಟ್ / ಕ್ಲೋರಾಂಟ್ರಾನಿಲಿಪ್ರೋಲ್',
      methodEn: 'Targeted cool-evening foliar spray on buds & young pods',
      methodKn: 'ಸಂಜೆ ತಂಪಿನಲ್ಲಿ ಹೂ ಮೊಗ್ಗು ಮತ್ತು ಎಳೆಯ ಕಾಯಿಗಳ ಮೇಲೆ ಸಿಂಪರಣೆ',
      safetyEn: 'Avoid pyrethroids (causes resurgence). Confirm label, dose & waiting period with KVK.',
      safetyKn: 'ಪೈರೆಥ್ರಾಯ್ಡ್ ಬಳಸಬೇಡಿ. ಪ್ರಮಾಣ ಮತ್ತು ಕಾಯುವ ದಿನಗಳನ್ನು KVK ಯಿಂದ ಖಚಿತಪಡಿಸಿ.',
      isChemicalNeeded: true,
    },
  },

  'Phosphorus Deficiency': {
    fieldCheckEn: 'Check older lower leaves for purple-red edges while stems stay firm & green.',
    fieldCheckKn: 'ಹಳೆಯ ಕೆಳ ಎಲೆಗಳ ಅಂಚು ನೇರಳೆ-ಕೆಂಪು ಬಣ್ಣಕ್ಕೆ ತಿರುಗಿ ಕಾಂಡ ಗಟ್ಟಿಯಾಗಿದೆಯೇ ನೋಡಿ.',
    triggers: [
      { icon: 'layers', en: 'High-pH Soil (>7.8)', kn: 'ಹೆಚ್ಚು pH ಮಣ್ಣು (>7.8)' },
      { icon: 'drop', en: 'Dry Topsoil (30–45 DAS)', kn: 'ಒಣ ಮೇಲ್ಮಣ್ಣು' },
      { icon: 'temp', en: 'Cool Root Zone', kn: 'ತಂಪು ಬೇರು ವಲಯ' },
      { icon: 'cal', en: 'Low Available P', kn: 'ಕಡಿಮೆ ರಂಜಕ (P)' },
    ],
    quickChecklist: [
      { en: 'Check lower leaf purple edge', kn: 'ಕೆಳ ಎಲೆ ನೇರಳೆ ಅಂಚು ನೋಡಿ' },
      { en: 'Apply PSB along moist row', kn: 'ತೇವ ಸಾಲಿಗೆ PSB ನೀಡಿ' },
      { en: 'Give 1 light irrigation pulse', kn: 'ಒಣ ಮಣ್ಣಿಗೆ ಲಘು ನೀರು' },
      { en: 'Book SoilTest for exact P dose', kn: 'ನಿಖರ P ಗಾಗಿ ಮಣ್ಣು ಪರೀಕ್ಷೆ' },
    ],
    organicSteps: [
      { labelEn: 'PSB Bio', labelKn: 'PSB ಜೈವಿಕ', valueEn: '2 kg/ac in 100 kg moist FYM', valueKn: '100 ಕೆಜಿ ತಿಪ್ಪೆಗೊಬ್ಬರದೊಂದಿಗೆ 2 ಕೆಜಿ' },
      { labelEn: 'Moisture', labelKn: 'ತೇವಾಂಶ', valueEn: '1 light pulse helps P uptake', valueKn: 'ಲಘು ನೀರು ರಂಜಕ ಹೀರುವಿಕೆಗೆ ಸಹಾಯ' },
      { labelEn: 'Next Basal', labelKn: 'ಮುಂದಿನ ಬಿತ್ತನೆ', valueEn: 'FYM + Rock phosphate + PSB', valueKn: 'ತಿಪ್ಪೆಗೊಬ್ಬರ + ರಾಕ್ ಫಾಸ್ಫೇಟ್' },
      { labelEn: 'Seed Coat', labelKn: 'ಬೀಜೋಪಚಾರ', valueEn: 'Rhizobium + PSB (10 g/kg)', valueKn: 'ರೈಜೋಬಿಯಂ + PSB (10 ಗ್ರಾಂ/ಕೆಜಿ)' },
    ],
    technical: {
      whenEn: 'Soil-test P confirmed low (no pesticide required)',
      whenKn: 'ಮಣ್ಣು ಪರೀಕ್ಷೆಯಲ್ಲಿ ರಂಜಕ ಕಡಿಮೆ ಎಂದು ದೃಢಪಟ್ಟಾಗ (ಕೀಟನಾಶಕ ಬೇಡ)',
      inputEn: 'Phosphorus fertilizer: SSP or DAP (use SoilTest calculator for exact kg/ac)',
      inputKn: 'ರಂಜಕ ಗೊಬ್ಬರ: SSP ಅಥವಾ DAP (ನಿಖರ ಪ್ರಮಾಣಕ್ಕೆ ಮಣ್ಣು ಪರೀಕ್ಷೆ ಬಳಸಿ)',
      methodEn: 'Basal band placement at sowing; PSB root drench for standing crop',
      methodKn: 'ಬಿತ್ತನೆ ವೇಳೆ ಮಣ್ಣಿಗೆ; ನಿಂತ ಬೆಳೆಗೆ PSB ದ್ರಾವಣ',
      safetyEn: 'Do not guess fertilizer rates — verify P2O5 dose in SoilTest & Nutrition.',
      safetyKn: 'ಅಂದಾಜಿನ ಮೇಲೆ ಗೊಬ್ಬರ ಹಾಕಬೇಡಿ — ಮಣ್ಣು ಪರೀಕ್ಷೆ ವರದಿಯಂತೆ ಬಳಸಿ.',
      isChemicalNeeded: false,
    },
  },
};

function TriggerIcon({ type }) {
  const props = { size: 14, strokeWidth: 2, 'aria-hidden': true };
  if (type === 'temp') return <Thermometer {...props} />;
  if (type === 'drop') return <Droplets {...props} />;
  if (type === 'rain') return <CloudRain {...props} />;
  if (type === 'cal') return <CalendarClock {...props} />;
  if (type === 'layers') return <Layers {...props} />;
  if (type === 'bug') return <Bug {...props} />;
  return <Sprout {...props} />;
}

/** Crisp SVG semicircular severity gauge */
function SeverityGauge({ affectedPct, isHealthy, confidencePct, isKn }) {
  const radius = 50;
  const circumference = Math.PI * radius; // semicircle length ~157.08
  const clamped = isHealthy
    ? Math.max(4, Math.min(18, affectedPct))
    : Math.max(10, Math.min(100, affectedPct));
  const dashOffset = circumference - (clamped / 100) * circumference;

  let level = 'mild';
  let labelEn = 'Mild';
  let labelKn = 'ಲಘು';
  let color = '#E9AB3C';
  if (isHealthy) {
    level = 'healthy';
    labelEn = 'Healthy';
    labelKn = 'ಆರೋಗ್ಯಕರ';
    color = '#176B45';
  } else if (affectedPct >= 45) {
    level = 'severe';
    labelEn = 'Severe';
    labelKn = 'ತೀವ್ರ';
    color = '#B42318';
  } else if (affectedPct >= 20) {
    level = 'moderate';
    labelEn = 'Moderate';
    labelKn = 'ಮಧ್ಯಮ';
    color = '#D97706';
  }

  return (
    <div className="dv-metric-card">
      <span className="dv-card-eyebrow">{isKn ? 'ರೋಗದ ತೀವ್ರತೆ' : 'Severity Level'}</span>
      <svg
        viewBox="0 0 120 72"
        className="dv-gauge-svg"
        role="img"
        aria-label={`${labelEn} severity, ${Math.round(affectedPct)}% affected`}
      >
        {/* Background track */}
        <path
          d="M 10 62 A 50 50 0 0 1 110 62"
          fill="none"
          stroke="#E3ECE1"
          strokeWidth="12"
          strokeLinecap="round"
        />
        {/* Active arc */}
        <path
          d="M 10 62 A 50 50 0 0 1 110 62"
          fill="none"
          stroke={color}
          strokeWidth="12"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          style={{ transition: 'stroke-dashoffset 450ms ease' }}
        />
        <text x="60" y="48" textAnchor="middle" className="dv-gauge-main" fill={color}>
          {isKn ? labelKn : labelEn}
        </text>
        <text x="60" y="64" textAnchor="middle" className="dv-gauge-sub">
          {Math.round(affectedPct)}% {isKn ? 'ಬಾಧಿತ' : 'affected'}
        </text>
      </svg>
      <div className={`dv-conf-pill dv-conf-pill--${level}`}>
        <span className="mono-num">{confidencePct}%</span>{' '}
        {isKn ? 'ವಿಶ್ವಾಸ' : 'match confidence'}
      </div>
    </div>
  );
}

/** Crisp SVG tissue health donut chart */
function TissueDonut({ greenPct, yellowPct, brownPct, isKn }) {
  const g = Math.max(0, Number(greenPct) || 0);
  const y = Math.max(0, Number(yellowPct) || 0);
  const b = Math.max(0, Number(brownPct) || 0);
  const total = g + y + b || 100;
  const gFrac = g / total;
  const yFrac = y / total;
  const bFrac = b / total;

  const r = 38;
  const c = 2 * Math.PI * r; // ~238.76
  const gLen = gFrac * c;
  const yLen = yFrac * c;
  const bLen = bFrac * c;

  return (
    <div className="dv-metric-card dv-metric-card--donut">
      <span className="dv-card-eyebrow">{isKn ? 'ಎಲೆ ಆರೋಗ್ಯ' : 'Tissue Health'}</span>
      <div className="dv-donut-wrap">
        <svg
          viewBox="0 0 100 100"
          className="dv-donut-svg"
          role="img"
          aria-label={`Healthy ${g.toFixed(0)}%, Yellow ${y.toFixed(0)}%, Brown ${b.toFixed(0)}%`}
        >
          <circle cx="50" cy="50" r={r} fill="none" stroke="#EAF0E8" strokeWidth="14" />
          {/* Healthy Green segment */}
          {gLen > 0.2 && (
            <circle
              cx="50"
              cy="50"
              r={r}
              fill="none"
              stroke="#176B45"
              strokeWidth="14"
              strokeDasharray={`${gLen} ${c - gLen}`}
              strokeDashoffset={0}
              transform="rotate(-90 50 50)"
            />
          )}
          {/* Yellow Chlorosis segment */}
          {yLen > 0.2 && (
            <circle
              cx="50"
              cy="50"
              r={r}
              fill="none"
              stroke="#E9AB3C"
              strokeWidth="14"
              strokeDasharray={`${yLen} ${c - yLen}`}
              strokeDashoffset={-gLen}
              transform="rotate(-90 50 50)"
            />
          )}
          {/* Brown Necrosis segment */}
          {bLen > 0.2 && (
            <circle
              cx="50"
              cy="50"
              r={r}
              fill="none"
              stroke="#B42318"
              strokeWidth="14"
              strokeDasharray={`${bLen} ${c - bLen}`}
              strokeDashoffset={-(gLen + yLen)}
              transform="rotate(-90 50 50)"
            />
          )}
          <text x="50" y="48" textAnchor="middle" className="dv-donut-val">
            {g.toFixed(0)}%
          </text>
          <text x="50" y="61" textAnchor="middle" className="dv-donut-sub">
            {isKn ? 'ಹಸಿರು' : 'Green'}
          </text>
        </svg>

        <div className="dv-donut-legend">
          <div className="dv-legend-row">
            <span className="dv-dot" style={{ background: '#176B45' }} />
            <span className="dv-legend-label">{isKn ? 'ಹಸಿರು' : 'Healthy'}</span>
            <strong className="mono-num">{g.toFixed(1)}%</strong>
          </div>
          <div className="dv-legend-row">
            <span className="dv-dot" style={{ background: '#E9AB3C' }} />
            <span className="dv-legend-label">{isKn ? 'ಹಳದಿ' : 'Yellow'}</span>
            <strong className="mono-num">{y.toFixed(1)}%</strong>
          </div>
          <div className="dv-legend-row">
            <span className="dv-dot" style={{ background: '#B42318' }} />
            <span className="dv-legend-label">{isKn ? 'ಒಣ / ಕಂದು' : 'Dry / Brown'}</span>
            <strong className="mono-num">{b.toFixed(1)}%</strong>
          </div>
        </div>
      </div>
    </div>
  );
}

export function DiseaseVisualReport({
  scanResult,
  previewUrl,
  lowBandwidth,
  lang,
  talukName,
  showHeatmap,
  setShowHeatmap,
  heatmapOpacity,
  setHeatmapOpacity,
  checkedSteps,
  toggleChecklistStep,
  t,
}) {
  const isKn = lang === 'kn';
  const [showFullDetails, setShowFullDetails] = useState(false);

  const predictedClass = scanResult.predicted_class || 'Healthy';
  const isHealthy = predictedClass === 'Healthy';
  const info = VISUAL_DIAGNOSIS_DATA[predictedClass] || VISUAL_DIAGNOSIS_DATA.Healthy;

  const greenPct = Math.max(0, Number(scanResult.green_pct) || 0);
  const chlorosisPct = Math.max(0, Number(scanResult.chlorosis_pct) || 0);
  const necrosisPct = Math.max(0, Number(scanResult.necrosis_pct) || 0);
  const affectedPct = Math.min(100, chlorosisPct + necrosisPct);
  const confidencePct = Math.min(95, Math.round(Number(scanResult.confidence || 0) * 100));

  const xaiOverlaySrc =
    scanResult.xai?.heatmap_base64 || scanResult.xai?.heatmap_url || '';
  const regions = (scanResult.xai?.attention_regions || []).slice(0, 3);

  const classLabel = formatDiseaseClass(predictedClass, t);
  const plantPartLabel = scanResult.plant_part
    ? formatPlantPart(scanResult.plant_part, t)
    : '';

  // Concise spoken summary (3 short sentences — fast to listen!)
  const speechEn = `${classLabel} detected at ${confidencePct} percent confidence. ${Math.round(
    affectedPct
  )} percent leaf area affected. ${info.fieldCheckEn} Organic first: ${info.organicSteps
    .slice(0, 2)
    .map((s) => `${s.labelEn}: ${s.valueEn}`)
    .join('. ')}.`;

  const speechKn = `${classLabel} ಪತ್ತೆಯಾಗಿದೆ, ವಿಶ್ವಾಸಾರ್ಹತೆ ${confidencePct} ಶೇಕಡಾ. ಶೇಕಡಾ ${Math.round(
    affectedPct
  )} ಭಾಗ ಬಾಧಿತವಾಗಿದೆ. ${info.fieldCheckKn} ಮೊದಲು ಜೈವಿಕ ಕ್ರಮ: ${info.organicSteps
    .slice(0, 2)
    .map((s) => `${s.labelKn}: ${s.valueKn}`)
    .join('. ')}.`;

  const doneCount = info.quickChecklist.filter((_, i) => Boolean(checkedSteps[i])).length;

  return (
    <section
      className="dv-report-card"
      aria-labelledby="diagnostic-output-heading"
    >
      {/* Top Compact Header */}
      <div className={`dv-header ${isHealthy ? 'dv-header--ok' : 'dv-header--alert'}`}>
        <div className="dv-header-left">
          <div className="dv-header-icon">
            {isHealthy ? (
              <ShieldCheck size={24} strokeWidth={2.1} aria-hidden="true" />
            ) : (
              <ShieldAlert size={24} strokeWidth={2.1} aria-hidden="true" />
            )}
          </div>
          <div>
            <div className="dv-header-meta">
              {talukName}
              {plantPartLabel ? ` · ${plantPartLabel}` : ''}
              {scanResult.scan_id ? ` · #${scanResult.scan_id.slice(0, 6)}` : ''}
            </div>
            <h3 id="diagnostic-output-heading" className="dv-header-title">
              {classLabel}
            </h3>
            {scanResult.disease_info?.causal_agent && !isHealthy && (
              <div className="dv-header-agent">
                {scanResult.disease_info.causal_agent.split('(')[0].trim()}
              </div>
            )}
          </div>
        </div>

        <ReadAloudButton
          speakKey="disease_visual_summary"
          labelEn="Listen Summary"
          labelKn="ಸಾರಾಂಶ ಕೇಳಿ"
          textEn={speechEn}
          textKn={speechKn}
        />
      </div>

      {/* Row 1: Graphical Gauges + Trigger Conditions */}
      <div className="dv-visual-grid">
        <SeverityGauge
          affectedPct={affectedPct}
          isHealthy={isHealthy}
          confidencePct={confidencePct}
          isKn={isKn}
        />

        <TissueDonut
          greenPct={greenPct}
          yellowPct={chlorosisPct}
          brownPct={necrosisPct}
          isKn={isKn}
        />

        <div className="dv-metric-card dv-metric-card--triggers">
          <span className="dv-card-eyebrow">
            {isKn ? 'ರೋಗ ಬರುವ ಪರಿಸ್ಥಿತಿ' : 'Diagnosis Conditions'}
          </span>
          <div className="dv-trigger-grid">
            {info.triggers.map((tr) => (
              <div key={tr.en} className="dv-trigger-pill">
                <TriggerIcon type={tr.icon} />
                <span>{isKn ? tr.kn : tr.en}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Row 2: Photo + Heatmap & Short Focus Bars */}
      <div className="dv-scan-focus-row">
        <div className="dv-photo-panel">
          {lowBandwidth ? (
            <div className="dv-lowbw-box">
              {isKn ? 'ಕಡಿಮೆ ಡೇಟಾ ಮೋಡ್ — ಚಿತ್ರ ಮರೆಮಾಡಲಾಗಿದೆ' : 'Low-bandwidth mode — preview hidden'}
            </div>
          ) : (
            <>
              <div className="xai-image-stage dv-image-stage">
                <img
                  src={scanResult.image_url || previewUrl}
                  alt={classLabel}
                  className="xai-base-img"
                />
                {xaiOverlaySrc && (
                  <img
                    src={xaiOverlaySrc}
                    alt="Affected zone overlay"
                    className="xai-overlay-img"
                    style={{ opacity: showHeatmap ? heatmapOpacity / 100 : 0 }}
                  />
                )}
              </div>

              {xaiOverlaySrc && (
                <div className="dv-heatmap-bar">
                  <button
                    type="button"
                    className="dv-chip-btn"
                    onClick={() => setShowHeatmap((prev) => !prev)}
                  >
                    {showHeatmap ? <EyeOff size={13} /> : <Eye size={13} />}
                    <span>
                      {showHeatmap
                        ? isKn ? 'ಗುರುತು ಮರೆಮಾಡಿ' : 'Hide Spots'
                        : isKn ? 'ಗುರುತು ತೋರಿಸಿ' : 'Show Spots'}
                    </span>
                  </button>
                  <label className="dv-opacity-label">
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      disabled={!showHeatmap}
                      value={heatmapOpacity}
                      onChange={(e) => setHeatmapOpacity(Number(e.target.value))}
                      aria-label={isKn ? 'ಸ್ಪಷ್ಟತೆ' : 'Overlay opacity'}
                    />
                    <span className="mono-num">{heatmapOpacity}%</span>
                  </label>
                </div>
              )}
            </>
          )}
        </div>

        <div className="dv-focus-panel">
          <div className="dv-focus-head">
            <span className="dv-card-eyebrow">
              {isKn ? 'ಹೆಚ್ಚು ಬಾಧಿತ ಭಾಗಗಳು' : 'Top Affected Spots'}
            </span>
          </div>

          {regions.length > 0 ? (
            <div className="dv-bars-stack">
              {regions.map((reg) => {
                const pct = Math.min(100, Math.round(Number(reg.intensity) * 100));
                const barColor = pct >= 60 ? '#B42318' : pct >= 30 ? '#D97706' : '#176B45';
                return (
                  <div key={reg.region} className="dv-bar-row">
                    <div className="dv-bar-label">
                      <span>{reg.label}</span>
                      <strong className="mono-num" style={{ color: barColor }}>
                        {pct}%
                      </strong>
                    </div>
                    <div className="dv-bar-track">
                      <div
                        className="dv-bar-fill"
                        style={{ width: `${pct}%`, backgroundColor: barColor }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="dv-no-regions">
              {isKn ? 'ಸ್ಪಷ್ಟ ಒಣ ಅಥವಾ ಹಳದಿ ಕಲೆ ಕಂಡುಬಂದಿಲ್ಲ.' : 'Uniform canopy — no dense stress spots.'}
            </div>
          )}

          {/* 1-Line Quick Physical Field Check */}
          <div className="dv-field-check">
            <AlertTriangle size={16} aria-hidden="true" />
            <div>
              <strong>{isKn ? 'ಹೊಲದಲ್ಲಿ ಖಚಿತಪಡಿಸಿ: ' : 'Quick Check: '}</strong>
              <span>{isKn ? info.fieldCheckKn : info.fieldCheckEn}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Row 3: Quick Action Plan — Organic First vs Technical / Chemical Usage */}
      <div className="dv-action-grid">
        {/* Card A: Organic & Biological First */}
        <article className="dv-plan-card dv-plan-card--organic">
          <div className="dv-plan-head">
            <span className="dv-plan-icon dv-plan-icon--organic">
              <Leaf size={17} aria-hidden="true" />
            </span>
            <div>
              <h4 className="dv-plan-title">
                {isKn ? 'ಜೈವಿಕ / ಸಾವಯವ ಕ್ರಮ (ಮೊದಲು)' : 'Organic & Bio Practices'}
              </h4>
              <span className="dv-plan-sub">
                {isKn ? 'ಮಣ್ಣಿಗೆ ಸುರಕ್ಷಿತ · ಮೊದಲ ಆಯ್ಕೆ' : 'Soil-safe · Recommended first'}
              </span>
            </div>
          </div>

          <div className="dv-kv-list">
            {info.organicSteps.map((step) => (
              <div key={step.labelEn} className="dv-kv-row">
                <span className="dv-kv-key">{isKn ? step.labelKn : step.labelEn}</span>
                <strong className="dv-kv-val">{isKn ? step.valueKn : step.valueEn}</strong>
              </div>
            ))}
          </div>
        </article>

        {/* Card B: Technical / Chemical Usage & Conditions */}
        <article className="dv-plan-card dv-plan-card--tech">
          <div className="dv-plan-head">
            <span className="dv-plan-icon dv-plan-icon--tech">
              <FlaskConical size={17} aria-hidden="true" />
            </span>
            <div>
              <h4 className="dv-plan-title">
                {isKn ? 'ತಾಂತ್ರಿಕ / ರಾಸಾಯನಿಕ ಬಳಕೆ ನಿಯಮ' : 'Technical & Chemical Usage'}
              </h4>
              <span className="dv-plan-sub">
                {isKn ? 'ಉಲ್ಲೇಖ ಮಾತ್ರ — KVK ದೃಢೀಕರಣ ಅಗತ್ಯ' : 'Condition-based reference · Verify with KVK'}
              </span>
            </div>
          </div>

          <div className="dv-kv-list">
            <div className="dv-kv-row">
              <span className="dv-kv-key">{isKn ? 'ಯಾವಾಗ ಬಳಸಬೇಕು' : 'When Needed'}</span>
              <strong className="dv-kv-val">{isKn ? info.technical.whenKn : info.technical.whenEn}</strong>
            </div>
            <div className="dv-kv-row">
              <span className="dv-kv-key">{isKn ? 'ಔಷಧಿ / ಪೋಷಕ' : 'Active Class'}</span>
              <strong className="dv-kv-val">{isKn ? info.technical.inputKn : info.technical.inputEn}</strong>
            </div>
            <div className="dv-kv-row">
              <span className="dv-kv-key">{isKn ? 'ಬಳಕೆ ವಿಧಾನ' : 'Method'}</span>
              <strong className="dv-kv-val">{isKn ? info.technical.methodKn : info.technical.methodEn}</strong>
            </div>
          </div>

          <div className="dv-safety-note">
            <CheckCircle2 size={14} aria-hidden="true" />
            <span>{isKn ? info.technical.safetyKn : info.technical.safetyEn}</span>
          </div>
        </article>
      </div>

      {/* Row 4: Short 4-Chip Interactive Action Checklist */}
      <div className="dv-checklist-card">
        <div className="dv-checklist-head">
          <span className="dv-card-eyebrow">
            {isKn ? 'ಇಂದಿನ 4 ಸರಳ ಕೆಲಸಗಳು' : 'Today’s 4 Quick Steps'}
          </span>
          <span className="mono-num dv-checklist-count">
            {doneCount} / {info.quickChecklist.length}
          </span>
        </div>

        <div className="dv-chip-checklist">
          {info.quickChecklist.map((item, idx) => {
            const checked = Boolean(checkedSteps[idx]);
            return (
              <button
                key={item.en}
                type="button"
                aria-pressed={checked}
                className={`dv-check-chip ${checked ? 'is-done' : ''}`}
                onClick={() => toggleChecklistStep(idx)}
              >
                <span className="dv-check-box" aria-hidden="true">
                  {checked && <Check size={13} strokeWidth={3} />}
                </span>
                <span>{isKn ? item.kn : item.en}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Primary Action CTAs */}
      <div className="dv-cta-row">
        <a href="tel:+919480552339" className="btn-secondary">
          <PhoneCall size={16} aria-hidden="true" />
          <span>{isKn ? 'KVK ಹುಲಕೋಟಿ ಕರೆ' : 'Call KVK Hulkoti'}</span>
        </a>
        <Link
          to={`/app/help-desk?source=disease&summary=${encodeURIComponent(
            `Preliminary AI Screening: ${predictedClass} (${confidencePct}% match, ${Math.round(
              affectedPct
            )}% leaf area affected). Please confirm diagnosis & exact dose.`
          )}`}
          className="btn-secondary"
        >
          <span>{isKn ? 'ತಜ್ಞರ ಸಲಹೆ ಪಡೆಯಿರಿ' : 'Ask Crop Expert'}</span>
        </Link>
        <Link to="/app/regenerative" className="btn-primary">
          <span>{isKn ? 'ಪುನರುತ್ಪಾದಕ ಅಂಕ ನೋಡಿ →' : 'View Live Regen Score →'}</span>
        </Link>
      </div>

      {/* Collapsible Full Details (Preserves all existing protocol/dossier text without clutter) */}
      {(scanResult.organic_protocol || scanResult.disease_info) && (
        <div className="dv-details-wrap">
          <button
            type="button"
            className="dv-details-toggle"
            aria-expanded={showFullDetails}
            onClick={() => setShowFullDetails((prev) => !prev)}
          >
            {showFullDetails ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
            <span>
              {showFullDetails
                ? isKn ? 'ವಿವರಗಳನ್ನು ಮರೆಮಾಡಿ' : 'Hide Full Details'
                : isKn ? 'ಪೂರ್ಣ ತಾಂತ್ರಿಕ ವಿವರಗಳನ್ನು ನೋಡಿ' : 'View Full Technical & Protocol Details'}
            </span>
          </button>

          {showFullDetails && (
            <div className="dv-details-body">
              {scanResult.organic_protocol && (
                <div className="organic-grid">
                  {[
                    scanResult.organic_protocol.containment,
                    scanResult.organic_protocol.bio_inputs,
                    scanResult.organic_protocol.soil_water_rule,
                    scanResult.organic_protocol.next_season_prevention,
                  ]
                    .filter(Boolean)
                    .map((sec) => (
                      <div key={sec.title} className="organic-quadrant">
                        <span className="dossier-label">{sec.title}</span>
                        <ul className="dossier-list">
                          {(sec.steps || []).map((st) => (
                            <li key={st}>{st}</li>
                          ))}
                        </ul>
                      </div>
                    ))}
                </div>
              )}

              {scanResult.disease_info && (
                <div className="disease-dossier-grid" style={{ marginTop: 12 }}>
                  <div className="dossier-box">
                    <span className="dossier-label">{t('disease.symptomsLabel')}</span>
                    <ul className="dossier-list">
                      {(scanResult.disease_info.symptoms || []).map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="dossier-box">
                    <span className="dossier-label">{t('disease.precautionsLabel')}</span>
                    <ul className="dossier-list">
                      {(scanResult.disease_info.precautions || []).map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="dossier-box">
                    <span className="dossier-label">{t('disease.triggersLabel')}</span>
                    <p className="dossier-text">{scanResult.disease_info.favorable_conditions}</p>
                  </div>
                  <div className="dossier-box">
                    <span className="dossier-label">{t('disease.relatedLabel')}</span>
                    <ul className="dossier-list">
                      {(scanResult.disease_info.related_risks || []).map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}

              <p className="dv-disclaimer">
                {isKn
                  ? 'ಗಮನಿಸಿ: ಇದು ಪ್ರಾಥಮಿಕ AI ತಪಾಸಣೆ ಮಾತ್ರ. ಯಾವುದೇ ರಾಸಾಯನಿಕ ಸಿಂಪರಣೆಗೆ ಮೊದಲು KVK ಹುಲಕೋಟಿ (+91 9480552339) ಅಥವಾ ರೈತ ಸಂಪರ್ಕ ಕೇಂದ್ರದಿಂದ ಖಚಿತಪಡಿಸಿಕೊಳ್ಳಿ.'
                  : 'Note: Preliminary AI screening only. Confirm root/pod symptoms and exact chemical product, dosage & waiting period with KVK Hulkoti (+91 9480552339) or your local RSK before spraying.'}
              </p>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
