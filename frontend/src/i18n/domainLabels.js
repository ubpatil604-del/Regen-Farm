const SOIL_KEY_MAP = {
  'Deep Black Cotton (Calcareous Vertisol)': 'soils.deepBlackCalcareous',
  'Medium-to-Deep Black Cotton (Calcareous Vertisol)': 'soils.mediumDeepBlack',
  'Deep Black Cotton (Heavy Calcareous Clay)': 'soils.deepBlackHeavy',
  'Medium Black Cotton & Red Loam': 'soils.mediumBlackRed',
  'Red Loam & Medium Black Cotton Mix': 'soils.redLoamMediumBlack',
  'Red Sandy Loam & Shallow Calcareous Black': 'soils.redSandyShallowBlack',
  'Red Sandy Loam with Shallow Black Pockets': 'soils.redSandyShallowPockets',
};

const CROP_KEY_MAP = {
  'Kharif Sorghum': 'crops.sorghum',
  'Kharif Pearl Millet': 'crops.pearlMillet',
  'Kharif Maize': 'crops.maize',
  'Kharif Groundnut': 'crops.groundnut',
  'Kharif Sunflower': 'crops.sunflower',
  'Kharif Green Gram': 'crops.greenGram',
  'Kharif Cotton': 'crops.cotton',
  Fallow: 'crops.fallow',
};

const APMC_KEY_MAP = {
  Gadag: 'apmcs.gadag',
  Rona: 'apmcs.rona',
  Laxmeshwar: 'apmcs.laxmeshwar',
  Mundaragi: 'apmcs.mundaragi',
  Nargund: 'apmcs.nargund',
};

const DISEASE_KEY_MAP = {
  Healthy: 'diseaseClasses.healthy',
  'Fusarium Wilt': 'diseaseClasses.fusariumWilt',
  'Ascochyta Blight': 'diseaseClasses.ascochytaBlight',
  'Dry Root Rot': 'diseaseClasses.dryRootRot',
  'Gram Pod Borer': 'diseaseClasses.gramPodBorer',
  'Phosphorus Deficiency': 'diseaseClasses.phosphorusDeficiency',
  'Not Bengal Gram': 'diseaseClasses.notBengalGram',
};

const PLANT_PART_KEY_MAP = {
  emergence: 'plantParts.emergence',
  flowers: 'plantParts.flowers',
  leaves: 'plantParts.leaves',
  pods: 'plantParts.pods',
  stems: 'plantParts.stems',
  whole_plant: 'plantParts.whole_plant',
};

export function formatRatingLabel(rating, t) {
  if (rating === 'Optimal') return t('ratings.optimal');
  if (rating === 'Moderate') return t('ratings.moderate');
  if (rating === 'Needs Attention') return t('ratings.attention');
  return rating;
}

export function formatSoilLabel(soil, t) {
  const key = SOIL_KEY_MAP[soil];
  return key ? t(key) : soil;
}

export function formatCropLabel(crop, t) {
  const key = CROP_KEY_MAP[crop];
  return key ? t(key) : crop;
}

export function formatApmcName(name, t) {
  const key = APMC_KEY_MAP[name];
  return key ? t(key) : name;
}

export function formatDiseaseClass(cls, t) {
  const key = DISEASE_KEY_MAP[cls];
  return key ? t(key) : cls;
}

export function formatPlantPart(part, t) {
  if (!part) return '';
  const key = PLANT_PART_KEY_MAP[String(part).toLowerCase()];
  return key ? t(key) : part;
}

export function formatAgroZoneLabel(zone, lang) {
  if (lang !== 'kn' || !zone) return zone;
  if (String(zone).includes('3-8')) {
    return 'ಉತ್ತರ ಒಣ / ಸಂಕ್ರಮಣ ವಲಯ (ವಲಯ 3-8)';
  }
  if (String(zone).includes('Zone 3')) {
    return 'ಉತ್ತರ ಒಣ ವಲಯ (ವಲಯ-3)';
  }
  return zone;
}
