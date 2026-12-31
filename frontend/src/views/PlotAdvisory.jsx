import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, ChevronDown, ChevronLeft, ChevronRight, ClipboardCheck, Droplets, Sprout } from 'lucide-react';
import { generateAdvisory, toggleAdvisoryKvkReview } from '../api/client';
import { AlertBanner } from '../components/AlertBanner';
import {
  BengalGramPodIllustration,
  HelpDeskIllustration,
  SoilRootsIllustration,
} from '../components/illustrations/AgriIllustrations';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { ReadAloudButton } from '../components/voice/ReadAloudButton';
import { WeatherTelemetryCard } from '../components/WeatherTelemetryCard';
import { useApp } from '../context/AppContext';
import { useVoice } from '../context/VoiceContext';
import { formatCropLabel, formatSoilLabel } from '../i18n/domainLabels';
import { translateAdvisoryResultToKn } from '../i18n/dynamicTranslate';

const VARIETIES = [
  'JG-11',
  'Super Annigeri-1',
  'JAKI-9218',
  'JG-14',
  'Kabuli Kripa',
];

const SOIL_TYPES = [
  'Deep Black Cotton (Calcareous Vertisol)',
  'Medium-to-Deep Black Cotton (Calcareous Vertisol)',
  'Deep Black Cotton (Heavy Calcareous Clay)',
  'Medium Black Cotton & Red Loam',
  'Red Loam & Medium Black Cotton Mix',
  'Red Sandy Loam & Shallow Calcareous Black',
];

const PREVIOUS_CROPS = [
  'Kharif Sorghum',
  'Kharif Pearl Millet',
  'Kharif Maize',
  'Kharif Groundnut',
  'Kharif Sunflower',
  'Kharif Green Gram',
  'Kharif Cotton',
  'Fallow',
];

export function PlotAdvisory() {
  const {
    lang,
    taluksList,
    selectedTalukRecord,
    setActiveTaluk,
    overviewData,
    overviewLang,
    isLoadingOverview,
    weatherData,
    weatherLang,
    isLoadingWeather,
    refreshWeather,
    translateDynamicTexts,
    t,
  } = useApp();

  const [form, setForm] = useState({
    farmer_name: 'Basavaraj Patil',
    taluk_id: selectedTalukRecord.id,
    variety: 'JG-11',
    soil_type: selectedTalukRecord.dominant_soil,
    soil_ph: String(selectedTalukRecord.default_ph),
    acreage: '4.0',
    water_source: 'rainfed_residual',
    previous_crop: 'Kharif Sorghum',
    organic_amendment_applied: false,
    residue_mulch_retained: true,
    seed_treated_trichoderma: true,
    soil_test_based_fertilizer: false,
    kvk_review_requested: false,
  });

  const [phTouched, setPhTouched] = useState(false);
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [advisoryByLang, setAdvisoryByLang] = useState({});
  const [activeStageIdx, setActiveStageIdx] = useState(0);
  const [showAlternative, setShowAlternative] = useState(false);
  const [isUpdatingKvk, setIsUpdatingKvk] = useState(false);
  const [step, setStep] = useState('details'); // 'details' | 'soil' | 'practices' | 'result'

  const advisoryResult = advisoryByLang[lang] || advisoryByLang.en || null;
  const { activeSpeakKey, activeStepId } = useVoice();

  const advEn = advisoryByLang.en?.advisory || advisoryResult?.advisory || null;
  const advKn = advisoryByLang.kn?.advisory || advisoryResult?.advisory || null;
  const advisoryVoiceSteps = advisoryResult
    ? [
        {
          id: 'step1',
          textEn: `Step 1, What to do: ${advEn?.what_to_do || ''}`,
          textKn: `ಹಂತ 1, ಏನು ಮಾಡಬೇಕು: ${advKn?.what_to_do || ''}`,
        },
        {
          id: 'step2',
          textEn: `Step 2, When to do it: ${advEn?.when_to_do || ''}`,
          textKn: `ಹಂತ 2, ಯಾವಾಗ ಮಾಡಬೇಕು: ${advKn?.when_to_do || ''}`,
        },
        {
          id: 'step3',
          textEn: `Step 3, Why it fits your plot: ${advEn?.why_recommended || ''}`,
          textKn: `ಹಂತ 3, ತಾಕಿಗೆ ಏಕೆ ಸೂಕ್ತ: ${advKn?.why_recommended || ''}`,
        },
        {
          id: 'step4',
          textEn: `Step 4, Expected benefit: ${advEn?.expected_benefit || ''}`,
          textKn: `ಹಂತ 4, ನಿರೀಕ್ಷಿತ ಲಾಭ: ${advKn?.expected_benefit || ''}`,
        },
        {
          id: 'step5',
          textEn: `Step 5, Risk caveats: ${advEn?.risk_caveats || ''}`,
          textKn: `ಹಂತ 5, ಅಪಾಯ ಮತ್ತು ಎಚ್ಚರಿಕೆಗಳು: ${advKn?.risk_caveats || ''}`,
        },
      ]
    : [];

  useEffect(() => {
    let active = true;
    if (lang === 'kn' && advisoryByLang.en && !advisoryByLang.kn) {
      translateAdvisoryResultToKn(advisoryByLang.en, translateDynamicTexts).then(
        (translated) => {
          if (active && translated) {
            setAdvisoryByLang((prev) => ({ ...prev, kn: translated }));
          }
        }
      );
    }
    return () => {
      active = false;
    };
  }, [lang, advisoryByLang.en, advisoryByLang.kn, translateDynamicTexts]);

  // Sync left rail Taluk & baseline soil/pH when global activeTaluk changes
  useEffect(() => {
    setForm((prev) => ({
      ...prev,
      taluk_id: selectedTalukRecord.id,
      soil_type: selectedTalukRecord.dominant_soil,
      soil_ph: phTouched ? prev.soil_ph : String(selectedTalukRecord.default_ph),
    }));
  }, [selectedTalukRecord, phTouched]);

  const numericPh = Number(form.soil_ph);
  const isFormCalcareous = Number.isFinite(numericPh) && numericPh > 7.8;
  const activeTalukLabel =
    lang === 'kn' ? selectedTalukRecord.name_kn : selectedTalukRecord.name_en;
  const matchesOverviewTaluk =
    overviewData?.selected_taluk?.id === selectedTalukRecord.id &&
    overviewLang === lang;
  const preSubmitWeather =
    weatherData &&
    weatherData.taluk_id === selectedTalukRecord.id &&
    weatherLang === lang
      ? weatherData
      : matchesOverviewTaluk
      ? overviewData.weather
      : null;

  function handleTalukSelect(newTalukId) {
    setPhTouched(false);
    setActiveTaluk(newTalukId);
    const matched = taluksList.find((item) => item.id === newTalukId);
    if (matched) {
      setForm((prev) => ({
        ...prev,
        taluk_id: matched.id,
        soil_type: matched.dominant_soil,
        soil_ph: String(matched.default_ph),
      }));
    }
  }

  function handlePhChange(rawVal) {
    setPhTouched(true);
    setForm((prev) => ({ ...prev, soil_ph: rawVal }));
    setErrors((prev) => ({ ...prev, soil_ph: undefined }));
  }

  function validateForm() {
    const nextErrors = {};
    if (!form.farmer_name.trim()) {
      nextErrors.farmer_name = t('validation.farmerRequired');
    }
    const ph = Number(form.soil_ph);
    if (!Number.isFinite(ph) || ph < 4.5 || ph > 9.5) {
      nextErrors.soil_ph = t('validation.phRange');
    }
    const acres = Number(form.acreage);
    if (!Number.isFinite(acres) || acres <= 0 || acres > 500) {
      nextErrors.acreage = t('validation.acreageRange');
    }
    if (!form.soil_type.trim()) {
      nextErrors.soil_type = t('validation.soilRequired');
    }
    if (!form.previous_crop.trim()) {
      nextErrors.previous_crop = t('validation.cropRequired');
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitError('');
    if (!validateForm()) {
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        farmer_name: form.farmer_name.trim(),
        taluk_id: form.taluk_id,
        variety: form.variety,
        soil_type: form.soil_type,
        soil_ph: Number(form.soil_ph),
        acreage: Number(form.acreage),
        water_source: form.water_source,
        previous_crop: form.previous_crop,
        organic_amendment_applied: form.organic_amendment_applied,
        residue_mulch_retained: form.residue_mulch_retained,
        seed_treated_trichoderma: form.seed_treated_trichoderma,
        soil_test_based_fertilizer: form.soil_test_based_fertilizer,
        kvk_review_requested: form.kvk_review_requested,
      };
      const data = await generateAdvisory(payload, { lang });
      setAdvisoryByLang({ [lang]: data });
      setActiveStageIdx(0);
      setShowAlternative(false);
      setStep('result');
    } catch (err) {
      setSubmitError(err?.message || 'Failed to generate advisory.');
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleToggleKvkReview() {
    if (!advisoryResult) return;
    const nextVal = !advisoryResult.kvk_review_requested;
    setIsUpdatingKvk(true);
    setSubmitError('');
    try {
      const updated = await toggleAdvisoryKvkReview(advisoryResult.advisory_id, nextVal);
      setAdvisoryByLang((prev) => {
        const next = { ...prev };
        Object.keys(next).forEach((k) => {
          if (next[k]) {
            next[k] = {
              ...next[k],
              kvk_review_requested: updated.kvk_review_requested,
            };
          }
        });
        return next;
      });
      setForm((prev) => ({
        ...prev,
        kvk_review_requested: updated.kvk_review_requested,
      }));
    } catch (err) {
      setSubmitError(err?.message || 'Could not update KVK review status.');
    } finally {
      setIsUpdatingKvk(false);
    }
  }

  const activeStage =
    advisoryResult &&
    Array.isArray(advisoryResult.rabi_calendar) &&
    advisoryResult.rabi_calendar[activeStageIdx]
      ? advisoryResult.rabi_calendar[activeStageIdx]
      : null;

  const isKn = lang === 'kn';
  const wizardTabs = [
    { id: 'details', en: '1. Farm Details', kn: '1. ಹೊಲದ ವಿವರ', disabled: false },
    { id: 'soil', en: '2. Soil & Water', kn: '2. ಮಣ್ಣು & ನೀರು', disabled: false },
    { id: 'practices', en: '3. Farming Practices', kn: '3. ಕೃಷಿ ಪದ್ಧತಿಗಳು', disabled: false },
    { id: 'result', en: '4. My Advice', kn: '4. ನನ್ನ ಸಲಹೆ', disabled: !advisoryResult && !isSubmitting },
  ];

  const waterOptions = [
    {
      id: 'rainfed_residual',
      label: t('advisory.waterRainfed'),
      sub: isKn ? 'ಮಳೆ ಆಧಾರಿತ ಉಳಿದ ತೇವಾಂಶ' : 'Best for black cotton soils',
    },
    {
      id: 'protective_borewell',
      label: t('advisory.waterBorewell'),
      sub: isKn ? '1-2 ರಕ್ಷಣಾತ್ಮಕ ನೀರಾವರಿ' : '1–2 critical-stage irrigations',
    },
    {
      id: 'drip',
      label: t('advisory.waterDrip'),
      sub: isKn ? 'ಹನಿ ನೀರಾವರಿ ವ್ಯವಸ್ಥೆ' : 'Controlled root-zone moisture',
    },
  ];

  const practiceOptions = [
    {
      key: 'organic_amendment_applied',
      title: t('advisory.pracOrganic'),
      sub: isKn ? 'ಮಣ್ಣಿನ ಸಾವಯವ ಶಕ್ತಿ ಹೆಚ್ಚಳ' : 'Boosts soil carbon & microbes',
    },
    {
      key: 'residue_mulch_retained',
      title: t('advisory.pracMulch'),
      sub: isKn ? 'ತೇವಾಂಶ ಉಳಿತಾಯಕ್ಕೆ ಸಹಾಯಕ' : 'Retains residual Rabi moisture',
    },
    {
      key: 'seed_treated_trichoderma',
      title: t('advisory.pracTrichoderma'),
      sub: isKn ? 'ಸೊರಗು ರೋಗ ತಡೆ ಮತ್ತು ಬೇರು ಗಂಟು' : 'Protects roots & aids nitrogen',
    },
    {
      key: 'soil_test_based_fertilizer',
      title: t('advisory.pracSoilTest'),
      sub: isKn ? 'ಖರ್ಚು ಕಡಿಮೆ, ಸಮತೋಲಿತ ಪೋಷಣೆ' : 'Avoids excess urea / saves cost',
    },
  ];

  const phStatusLabel = !Number.isFinite(numericPh)
    ? '—'
    : numericPh < 6.0
    ? isKn ? 'ಆಮ್ಲೀಯ (ಕಡಿಮೆ pH)' : 'Acidic (Below 6.0)'
    : numericPh <= 7.5
    ? isKn ? 'ಕಡಲೆಗೆ ಸೂಕ್ತ pH' : 'Ideal for Bengal Gram'
    : numericPh <= 7.8
    ? isKn ? 'ಸ್ವಲ್ಪ ಕ್ಷಾರೀಯ' : 'Mildly Alkaline'
    : isKn ? 'ಹೆಚ್ಚು ಕ್ಷಾರೀಯ (Fe/Zn ಗಮನ)' : 'High Alkalinity (Watch Fe/Zn)';

  return (
    <div className="view-stack">
      {/* Top Guided Step Tabs — Identical to SoilTest */}
      <div
        className="kk-wizard-tabs"
        role="tablist"
        aria-label={isKn ? 'ಬೆಳೆ ಸಲಹಾ ಹಂತಗಳು' : 'Farm Advisory Steps'}
      >
        {wizardTabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={step === tab.id}
            disabled={tab.disabled}
            onClick={() => setStep(tab.id)}
            className={step === tab.id ? 'btn-primary' : 'btn-secondary'}
            style={{
              minHeight: 42,
              padding: '6px 14px',
              fontSize: 13,
              whiteSpace: 'nowrap',
              opacity: tab.disabled ? 0.45 : 1,
            }}
          >
            {isKn ? tab.kn : tab.en}
          </button>
        ))}
      </div>

      {/* SoilTest-matched Forest Green Hero Banner */}
      <section className="kk-banner-card">
        <div>
          <span className="kk-banner-eyebrow">
            {isKn ? 'ಕಡಲೆ ಬೆಳೆ ಸಲಹೆ · ಗದಗ' : 'Personalized Crop Advisory · Gadag'}
          </span>
          <h2 className="kk-banner-title">{t('advisory.title')}</h2>
          <p className="kk-banner-desc">{t('advisory.subtitle')}</p>
          <div className="kk-summary-chip-row" style={{ marginBottom: 12 }}>
            <span
              className="kk-summary-chip"
              style={{ backgroundColor: 'rgba(255,255,255,0.16)', color: '#FFFFFF', borderColor: 'rgba(255,255,255,0.28)' }}
            >
              {activeTalukLabel}
            </span>
            <span
              className="kk-summary-chip"
              style={{ backgroundColor: 'rgba(255,255,255,0.16)', color: '#FFFFFF', borderColor: 'rgba(255,255,255,0.28)' }}
            >
              {form.variety}
            </span>
            <span
              className="kk-summary-chip"
              style={{ backgroundColor: 'rgba(255,255,255,0.16)', color: '#FFFFFF', borderColor: 'rgba(255,255,255,0.28)' }}
            >
              pH {Number.isFinite(numericPh) ? numericPh.toFixed(1) : '—'}
            </span>
          </div>
          <button
            type="button"
            className="kk-banner-cta"
            onClick={() => setStep(step === 'result' ? 'details' : 'practices')}
          >
            <span>
              {step === 'result'
                ? isKn ? 'ಹೊಲದ ವಿವರ ಬದಲಾಯಿಸಿ' : 'Edit Farm Details'
                : t('advisory.submitBtn')}
            </span>
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        </div>
        <div className="kk-banner-art">
          <BengalGramPodIllustration size={88} />
        </div>
      </section>

      {submitError && (
        <AlertBanner
          severity="alert"
          title={t('alerts.advisoryErrorTitle')}
          message={submitError}
          actionLabel={t('alerts.retry')}
          onAction={() => handleSubmit({ preventDefault: () => {} })}
          dismissLabel={t('alerts.dismiss')}
          onDismiss={() => setSubmitError('')}
        />
      )}

      {/* Full-Width Guided Form (Zero Empty Space, Zero Nested Scrollbars) */}
      <form onSubmit={handleSubmit} noValidate>
        {step === 'details' && (
          <div className="kk-home-stack">
            <section className="kk-step-card">
              <div className="kk-step-head">
                <div>
                  <h3 className="kk-step-title">
                    {isKn ? 'ಹಂತ 1: ನಿಮ್ಮ ಹೊಲದ ಮೂಲ ವಿವರ' : 'Step 1: Tell Us About Your Farm'}
                  </h3>
                  <p className="kk-step-sub">
                    {isKn
                      ? 'ನಿಮ್ಮ ತಾಲೂಕು, ವಿಸ್ತೀರ್ಣ ಮತ್ತು ಕಡಲೆ ತಳಿಯನ್ನು ಆಯ್ಕೆ ಮಾಡಿ.'
                      : 'Choose your taluk, plot size, previous crop, and Bengal gram variety.'}
                  </p>
                </div>
              </div>

              <div className="kk-form-grid-2">
                <div className="form-field">
                  <label htmlFor="plot-farmer" className="form-label">
                    <span>{t('advisory.farmerName')}</span>
                  </label>
                  <input
                    id="plot-farmer"
                    type="text"
                    className={`form-input ${errors.farmer_name ? 'form-input--error' : ''}`}
                    placeholder={t('advisory.farmerPlaceholder')}
                    value={form.farmer_name}
                    onChange={(e) => {
                      setForm((prev) => ({ ...prev, farmer_name: e.target.value }));
                      setErrors((prev) => ({ ...prev, farmer_name: undefined }));
                    }}
                  />
                  {errors.farmer_name && (
                    <span className="field-error">{errors.farmer_name}</span>
                  )}
                </div>

                <div className="form-field">
                  <label htmlFor="plot-taluk" className="form-label">
                    <span>{t('advisory.taluk')}</span>
                  </label>
                  <select
                    id="plot-taluk"
                    className="form-select"
                    value={form.taluk_id}
                    onChange={(e) => handleTalukSelect(e.target.value)}
                  >
                    {taluksList.map((taluk) => (
                      <option key={taluk.id} value={taluk.id}>
                        {isKn ? taluk.name_kn : taluk.name_en} (pH{' '}
                        {Number(taluk.default_ph).toFixed(1)})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-field">
                  <label htmlFor="plot-acreage" className="form-label">
                    <span>{t('advisory.acreage')}</span>
                  </label>
                  <input
                    id="plot-acreage"
                    type="number"
                    min="0.1"
                    max="500"
                    step="0.1"
                    className={`form-input mono-num ${errors.acreage ? 'form-input--error' : ''}`}
                    value={form.acreage}
                    onChange={(e) => {
                      setForm((prev) => ({ ...prev, acreage: e.target.value }));
                      setErrors((prev) => ({ ...prev, acreage: undefined }));
                    }}
                  />
                  {errors.acreage && (
                    <span className="field-error">{errors.acreage}</span>
                  )}
                </div>

                <div className="form-field">
                  <label htmlFor="plot-prev-crop" className="form-label">
                    <span>{t('advisory.previousCrop')}</span>
                  </label>
                  <select
                    id="plot-prev-crop"
                    className="form-select"
                    value={form.previous_crop}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, previous_crop: e.target.value }))
                    }
                  >
                    {PREVIOUS_CROPS.map((crop) => (
                      <option key={crop} value={crop}>
                        {formatCropLabel(crop, t)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="form-field">
                <span className="form-label" style={{ marginBottom: 4 }}>
                  {t('advisory.variety')}
                </span>
                <div className="kk-choice-grid" role="radiogroup" aria-label={t('advisory.variety')}>
                  {VARIETIES.map((v) => {
                    const selected = form.variety === v;
                    return (
                      <button
                        key={v}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        className={`kk-choice-tile ${selected ? 'is-selected' : ''}`}
                        onClick={() => setForm((prev) => ({ ...prev, variety: v }))}
                      >
                        <Sprout size={20} color="#176B45" aria-hidden="true" />
                        <span>{v}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="kk-step-footer">
                <span className="kk-choice-tile-sub">
                  {isKn ? 'ಹಂತ 1 / 3' : 'Step 1 of 3'}
                </span>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => setStep('soil')}
                >
                  <span>{isKn ? 'ಮುಂದೆ: ಮಣ್ಣು & ನೀರು' : 'Next: Soil & Water'}</span>
                  <ChevronRight size={18} aria-hidden="true" />
                </button>
              </div>
            </section>

            <WeatherTelemetryCard
              compact
              weather={preSubmitWeather}
              talukLabel={activeTalukLabel}
              isLoading={isLoadingWeather || (isLoadingOverview && !matchesOverviewTaluk)}
              onRefresh={() => refreshWeather(form.taluk_id)}
            />
          </div>
        )}

        {step === 'soil' && (
          <section className="kk-step-card" id="soil">
            <div className="kk-step-head">
              <div>
                <h3 className="kk-step-title">
                  {isKn ? 'ಹಂತ 2: ಮಣ್ಣಿನ ಗುಣಮಟ್ಟ ಮತ್ತು ನೀರು' : 'Step 2: Soil Condition & Water Source'}
                </h3>
                <p className="kk-step-sub">
                  {isKn
                    ? 'ನಿಮ್ಮ ಮಣ್ಣು ಪರೀಕ್ಷೆ pH ಮೌಲ್ಯ ಮತ್ತು ನೀರಾವರಿ ಮೂಲವನ್ನು ಹೊಂದಿಸಿ.'
                    : 'Set your soil type, measured pH, and how your crop gets water.'}
                </p>
              </div>
              <Link to="/app/soil-test" className="btn-secondary" style={{ minHeight: 40, fontSize: 13 }}>
                <SoilRootsIllustration size={20} />
                <span>{isKn ? 'SHC ವರದಿ ಇದೆಯೇ?' : 'Have a Soil Card?'}</span>
              </Link>
            </div>

            <div className="form-field">
              <label htmlFor="plot-soil-type" className="form-label">
                <span>{t('advisory.soilType')}</span>
              </label>
              <select
                id="plot-soil-type"
                className="form-select"
                value={form.soil_type}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, soil_type: e.target.value }))
                }
              >
                {!SOIL_TYPES.includes(form.soil_type) && (
                  <option value={form.soil_type}>
                    {formatSoilLabel(form.soil_type, t)}
                  </option>
                )}
                {SOIL_TYPES.map((s) => (
                  <option key={s} value={s}>
                    {formatSoilLabel(s, t)}
                  </option>
                ))}
              </select>
            </div>

            <div className="kk-ph-panel">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <label htmlFor="plot-ph-number" className="form-label" style={{ margin: 0 }}>
                  <span>{t('advisory.soilPh')}</span>
                </label>
                <span
                  className="kk-summary-chip"
                  style={{
                    backgroundColor: isFormCalcareous ? '#FDECEC' : '#EAF5E9',
                    color: isFormCalcareous ? '#9E2A2B' : '#176B45',
                    borderColor: isFormCalcareous ? '#F5C2C2' : '#CBE3CA',
                  }}
                >
                  {phStatusLabel}
                </span>
              </div>

              <div className="ph-control-row">
                <input
                  id="plot-ph-number"
                  type="number"
                  min="4.5"
                  max="9.5"
                  step="0.1"
                  className={`form-input mono-num ${errors.soil_ph ? 'form-input--error' : ''}`}
                  value={form.soil_ph}
                  onChange={(e) => handlePhChange(e.target.value)}
                />
                <input
                  aria-label="Soil pH slider"
                  type="range"
                  min="4.5"
                  max="9.5"
                  step="0.1"
                  className="ph-slider"
                  value={
                    Number.isFinite(numericPh)
                      ? Math.min(9.5, Math.max(4.5, numericPh))
                      : 7.5
                  }
                  onChange={(e) => handlePhChange(e.target.value)}
                />
              </div>
              <div className="ph-band-bar" aria-hidden="true">
                <div className="ph-band-acidic" />
                <div className="ph-band-optimal" />
                <div className="ph-band-mild" />
                <div className="ph-band-calcareous" />
              </div>
              <div className="ph-band-legend mono-num">
                <span>4.5</span>
                <span style={{ color: 'var(--accent-green)' }}>{t('advisory.phBandOptimal')}</span>
                <span style={{ color: 'var(--alert-red)' }}>{t('advisory.phBandAlert')}</span>
              </div>
              {errors.soil_ph && <span className="field-error">{errors.soil_ph}</span>}
            </div>

            {isFormCalcareous && (
              <AlertBanner
                severity="alert"
                title={t('alerts.calcareousTitle', { ph: numericPh.toFixed(1) })}
                message={t('alerts.calcareousBody', { taluk: activeTalukLabel })}
              />
            )}

            <div className="form-field">
              <span className="form-label" style={{ marginBottom: 4 }}>
                {t('advisory.waterSource')}
              </span>
              <div className="kk-choice-grid" role="radiogroup" aria-label={t('advisory.waterSource')}>
                {waterOptions.map((opt) => {
                  const selected = form.water_source === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      className={`kk-choice-tile ${selected ? 'is-selected' : ''}`}
                      onClick={() => setForm((prev) => ({ ...prev, water_source: opt.id }))}
                    >
                      <Droplets size={22} color="#176B45" aria-hidden="true" />
                      <span className="kk-choice-tile-meta">
                        <span>{opt.label}</span>
                        <span className="kk-choice-tile-sub">{opt.sub}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="kk-step-footer">
              <button type="button" className="btn-secondary" onClick={() => setStep('details')}>
                <ChevronLeft size={18} aria-hidden="true" />
                <span>{isKn ? 'ಹಿಂದೆ' : 'Back'}</span>
              </button>
              <button type="button" className="btn-primary" onClick={() => setStep('practices')}>
                <span>{isKn ? 'ಮುಂದೆ: ಕೃಷಿ ಪದ್ಧತಿಗಳು' : 'Next: Practices'}</span>
                <ChevronRight size={18} aria-hidden="true" />
              </button>
            </div>
          </section>
        )}

        {step === 'practices' && (
          <section className="kk-step-card">
            <div className="kk-step-head">
              <div>
                <h3 className="kk-step-title">
                  {isKn ? 'ಹಂತ 3: ನಿಮ್ಮ ಈಗಿನ ಕೃಷಿ ಪದ್ಧತಿಗಳು' : 'Step 3: Current Farming Practices'}
                </h3>
                <p className="kk-step-sub">
                  {isKn
                    ? 'ನೀವು ಈಗಾಗಲೇ ಅನುಸರಿಸುತ್ತಿರುವ ಪದ್ಧತಿಗಳನ್ನು ಟ್ಯಾಪ್ ಮಾಡಿ.'
                    : 'Tap the practices you already follow so your advice fits your field.'}
                </p>
              </div>
            </div>

            <div className="kk-choice-grid--practices">
              {practiceOptions.map((item) => {
                const checked = Boolean(form[item.key]);
                return (
                  <button
                    key={item.key}
                    type="button"
                    role="checkbox"
                    aria-checked={checked}
                    className={`kk-choice-tile ${checked ? 'is-selected' : ''}`}
                    onClick={() =>
                      setForm((prev) => ({ ...prev, [item.key]: !prev[item.key] }))
                    }
                  >
                    <span className="kk-choice-check" aria-hidden="true">
                      {checked && <Check size={14} strokeWidth={3} />}
                    </span>
                    <span className="kk-choice-tile-meta">
                      <span>{item.title}</span>
                      <span className="kk-choice-tile-sub">{item.sub}</span>
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="kk-ph-panel" style={{ gap: 8 }}>
              <strong style={{ fontSize: 13.5, color: 'var(--ink-primary)' }}>
                {isKn ? 'ನಿಮ್ಮ ಆಯ್ಕೆಯ ಸಾರಾಂಶ' : 'Your Farm Snapshot'}
              </strong>
              <div className="kk-summary-chip-row">
                <span className="kk-summary-chip">{form.farmer_name || '—'}</span>
                <span className="kk-summary-chip">{activeTalukLabel}</span>
                <span className="kk-summary-chip">{form.variety}</span>
                <span className="kk-summary-chip">{form.acreage} ac</span>
                <span className="kk-summary-chip">pH {Number.isFinite(numericPh) ? numericPh.toFixed(1) : '—'}</span>
                <span className="kk-summary-chip">{formatCropLabel(form.previous_crop, t)}</span>
              </div>
            </div>

            <div className="kk-step-footer">
              <button type="button" className="btn-secondary" onClick={() => setStep('soil')}>
                <ChevronLeft size={18} aria-hidden="true" />
                <span>{isKn ? 'ಹಿಂದೆ' : 'Back'}</span>
              </button>
              <button type="submit" className="btn-primary" disabled={isSubmitting}>
                <span>{isSubmitting ? t('advisory.submittingBtn') : t('advisory.submitBtn')}</span>
                <ChevronRight size={18} aria-hidden="true" />
              </button>
            </div>
          </section>
        )}
      </form>

      {/* Step 4 — Full-Width Advisory Output */}
      {step === 'result' && (
        <div className="advisory-workspace">
          {isSubmitting ? (
            <section className="section-card">
              <div className="section-card-header">
                <h3 className="section-card-title">{t('advisory.submittingBtn')}</h3>
              </div>
              <LoadingSkeleton rows={6} label="Generating advisory" />
            </section>
          ) : !advisoryResult ? (
            <section className="kk-step-card">
              <h3 className="kk-step-title">{t('advisory.emptyTitle')}</h3>
              <p className="kk-step-sub">{t('advisory.emptyBody')}</p>
              <div>
                <button type="button" className="btn-primary" onClick={() => setStep('details')}>
                  <span>{isKn ? 'ಹೊಲದ ವಿವರ ಭರ್ತಿ ಮಾಡಿ' : 'Start Farm Details'}</span>
                  <ChevronRight size={18} aria-hidden="true" />
                </button>
              </div>
            </section>
          ) : (
            <>
              {advisoryResult.calcareous_alkalinity_flag && (
                <AlertBanner
                  severity="alert"
                  title={t('alerts.calcareousTitle', {
                    ph: Number(form.soil_ph).toFixed(1),
                  })}
                  message={advisoryResult.calcareous_risk_note}
                />
              )}

              {/* Persistence & Metric Receipt Strip */}
              <div className="receipt-strip">
                <div className="receipt-cell">
                  <div className="receipt-label">{t('advisory.receiptRegen')}</div>
                  <div className="receipt-val mono-num">
                    {Number(advisoryResult.regenerative_score).toFixed(1)} / 100
                  </div>
                </div>
                <div className="receipt-cell">
                  <div className="receipt-label">{t('advisory.receiptMoisture')}</div>
                  <div className="receipt-val mono-num">
                    {Number(advisoryResult.moisture_budget_mm).toFixed(0)} mm
                  </div>
                </div>
                <div className="receipt-cell">
                  <div className="receipt-label">{t('advisory.receiptProfile')}</div>
                  <div className="receipt-val mono-num" style={{ fontSize: '12px' }}>
                    {advisoryResult.farm_profile_id.slice(0, 8)}
                  </div>
                </div>
                <div className="receipt-cell">
                  <div className="receipt-label">{t('advisory.receiptAdvisory')}</div>
                  <div className="receipt-val mono-num" style={{ fontSize: '12px' }}>
                    {advisoryResult.advisory_id.slice(0, 8)}
                  </div>
                </div>
              </div>

              {(advisoryResult.weather_context || preSubmitWeather) && (
                <WeatherTelemetryCard
                  compact
                  weather={advisoryResult.weather_context || preSubmitWeather}
                  talukLabel={
                    lang === 'kn' && advisoryResult.taluk?.name_kn
                      ? advisoryResult.taluk.name_kn
                      : advisoryResult.taluk?.name_en || activeTalukLabel
                  }
                />
              )}

              {/* 5-Part Explainable Advisory Brief */}
              <section className="section-card" aria-labelledby="advisory-brief-heading">
                <div className="section-card-header">
                  <div>
                    <h3 id="advisory-brief-heading" className="section-card-title">
                      {t('advisory.briefTitle')}
                    </h3>
                    <span className="mono-num" style={{ fontSize: '12px', color: 'var(--ink-muted)' }}>
                      {advisoryResult.variety} · {advisoryResult.dataset_mode}
                    </span>
                  </div>
                  <ReadAloudButton
                    speakKey="plot_advisory_steps"
                    steps={advisoryVoiceSteps}
                  />
                </div>

                <div className="advisory-brief-list">
                  <div
                    className={`advisory-brief-item advisory-brief-item--primary ${
                      activeSpeakKey === 'plot_advisory_steps' && activeStepId === 'step1'
                        ? 'is-voice-active'
                        : ''
                    }`}
                  >
                    <div className="advisory-brief-label">
                      <span className="mono-num">01</span> · {t('advisory.whatToDo')}
                    </div>
                    <p className="advisory-brief-text">
                      {advisoryResult.advisory.what_to_do}
                    </p>
                  </div>
                  <div
                    className={`advisory-brief-item ${
                      activeSpeakKey === 'plot_advisory_steps' && activeStepId === 'step2'
                        ? 'is-voice-active'
                        : ''
                    }`}
                  >
                    <div className="advisory-brief-label">
                      <span className="mono-num">02</span> · {t('advisory.whenToDo')}
                    </div>
                    <p className="advisory-brief-text">
                      {advisoryResult.advisory.when_to_do}
                    </p>
                  </div>
                  <div
                    className={`advisory-brief-item ${
                      activeSpeakKey === 'plot_advisory_steps' && activeStepId === 'step3'
                        ? 'is-voice-active'
                        : ''
                    }`}
                  >
                    <div className="advisory-brief-label">
                      <span className="mono-num">03</span> · {t('advisory.whyFits')}
                    </div>
                    <p className="advisory-brief-text">
                      {advisoryResult.advisory.why_recommended}
                    </p>
                  </div>
                  <div
                    className={`advisory-brief-item ${
                      activeSpeakKey === 'plot_advisory_steps' && activeStepId === 'step4'
                        ? 'is-voice-active'
                        : ''
                    }`}
                  >
                    <div className="advisory-brief-label">
                      <span className="mono-num">04</span> · {t('advisory.expectedBenefit')}
                    </div>
                    <p className="advisory-brief-text">
                      {advisoryResult.advisory.expected_benefit}
                    </p>
                  </div>
                  <div
                    className={`advisory-brief-item ${
                      activeSpeakKey === 'plot_advisory_steps' && activeStepId === 'step5'
                        ? 'is-voice-active'
                        : ''
                    }`}
                  >
                    <div className="advisory-brief-head">
                      <div className="advisory-brief-label">
                        <span className="mono-num">05</span> · {t('advisory.confidenceCaveats')}
                      </div>
                      <div className="advisory-confidence-row mono-num">
                        <span>
                          {t('advisory.confidenceLabel')}:{' '}
                          {(Number(advisoryResult.advisory.confidence_score) * 100).toFixed(0)}%
                        </span>
                        <span className="advisory-confidence-track" aria-hidden="true">
                          <span
                            className="advisory-confidence-fill"
                            style={{
                              width: `${Math.min(
                                100,
                                Math.max(0, Number(advisoryResult.advisory.confidence_score) * 100)
                              )}%`,
                              display: 'block',
                            }}
                          />
                        </span>
                      </div>
                    </div>
                    <p className="advisory-brief-text">
                      {advisoryResult.advisory.risk_caveats}
                    </p>
                  </div>
                </div>

                <div className="advisory-actions-bar">
                  <button
                    type="button"
                    className="disclosure-btn"
                    aria-expanded={showAlternative}
                    onClick={() => setShowAlternative((prev) => !prev)}
                  >
                    {showAlternative ? (
                      <ChevronDown size={14} aria-hidden="true" />
                    ) : (
                      <ChevronRight size={14} aria-hidden="true" />
                    )}
                    <span>
                      {showAlternative
                        ? t('advisory.altToggleHide')
                        : t('advisory.altToggleShow')}
                    </span>
                  </button>

                  <button
                    type="button"
                    className={`secondary-btn ${
                      advisoryResult.kvk_review_requested ? 'is-active' : ''
                    }`}
                    aria-pressed={advisoryResult.kvk_review_requested}
                    disabled={isUpdatingKvk}
                    onClick={handleToggleKvkReview}
                  >
                    <ClipboardCheck size={14} aria-hidden="true" />
                    <span>
                      {isUpdatingKvk
                        ? t('advisory.kvkUpdating')
                        : advisoryResult.kvk_review_requested
                        ? t('advisory.kvkRequestedBtn')
                        : t('advisory.kvkRequestBtn')}
                    </span>
                  </button>
                </div>

                {showAlternative && (
                  <div className="disclosure-panel">
                    {advisoryResult.advisory.alternative_action}
                  </div>
                )}
              </section>

              {/* 4-Stage Rabi Crop Calendar */}
              <section className="section-card" aria-labelledby="rabi-calendar-heading">
                <div className="section-card-header">
                  <div>
                    <h3 id="rabi-calendar-heading" className="section-card-title">
                      {t('advisory.calendarTitle')}
                    </h3>
                    <div className="section-card-sub">{t('advisory.calendarSub')}</div>
                  </div>
                </div>

                <div className="calendar-grid">
                  {advisoryResult.rabi_calendar.map((stage, idx) => (
                    <button
                      key={stage.stage_code}
                      type="button"
                      aria-pressed={idx === activeStageIdx}
                      className={`stage-card-btn ${
                        idx === activeStageIdx ? 'is-active' : ''
                      }`}
                      onClick={() => setActiveStageIdx(idx)}
                    >
                      <span className="stage-window">{stage.window}</span>
                      <span className="stage-title">{stage.title}</span>
                      <span className="stage-budget mono-num">
                        {Number(stage.moisture_budget_mm).toFixed(1)} {t('commonUnits.budgetSuffix')}
                      </span>
                    </button>
                  ))}
                </div>

                {activeStage && (
                  <div className="stage-detail-pane">
                    <ul className="stage-actions-list">
                      {activeStage.key_actions.map((action) => (
                        <li key={action}>{action}</li>
                      ))}
                    </ul>
                    <div className="stage-watch-line">
                      <strong>{t('advisory.watchFor')}:</strong> {activeStage.watch_for}
                    </div>
                  </div>
                )}
              </section>

              {/* 3-Year Regenerative Transition Table */}
              <section className="section-card" aria-labelledby="transition-plan-heading">
                <div className="section-card-header">
                  <div>
                    <h3 id="transition-plan-heading" className="section-card-title">
                      {t('advisory.planTitle')}
                    </h3>
                    <div className="section-card-sub">{t('advisory.planSub')}</div>
                  </div>
                </div>

                <div className="table-scroll-hint" aria-hidden="true">
                  {t('overview.scrollTableHint')}
                </div>
                <div className="table-scroll">
                  <table className="data-table data-table--sticky-col">
                    <thead>
                      <tr>
                        <th>{t('advisory.colYear')}</th>
                        <th>{t('advisory.colSequence')}</th>
                        <th>{t('advisory.colTillage')}</th>
                        <th>{t('advisory.colBio')}</th>
                        <th>{t('advisory.colOutcome')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {advisoryResult.three_year_plan.map((item) => (
                        <tr key={item.year}>
                          <td className="mono-num">
                            <strong>Y{item.year}</strong>
                            <div style={{ fontSize: '11px', color: 'var(--ink-muted)' }}>
                              {item.season_focus}
                            </div>
                          </td>
                          <td>{item.cropping_sequence}</td>
                          <td>{item.tillage_and_residue}</td>
                          <td>{item.bio_inputs}</td>
                          <td>{item.expected_soil_outcome}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          )}
        </div>
      )}

      {/* Compact Quick Links Footer (SoilTest Style) */}
      <div className="kk-quick-grid">
        <Link to="/app/soil-test" className="kk-quick-tile">
          <span className="kk-tile-icon-ring">
            <SoilRootsIllustration size={30} />
          </span>
          <span className="kk-quick-tile-label">
            {isKn ? 'ಮಣ್ಣು ಪರೀಕ್ಷೆ' : 'SoilTest & Nutrition'}
          </span>
          <span className="kk-quick-tile-sub">
            {`${activeTalukLabel} · pH ${Number.isFinite(numericPh) ? numericPh.toFixed(1) : '—'}`}
          </span>
        </Link>

        <Link to="/app/lifecycle" className="kk-quick-tile">
          <span className="kk-tile-icon-ring">
            <BengalGramPodIllustration size={30} />
          </span>
          <span className="kk-quick-tile-label">
            {isKn ? 'ಬೆಳೆ ಬೆಳವಣಿಗೆ' : 'My Crop Journey'}
          </span>
          <span className="kk-quick-tile-sub">
            {isKn ? '9 ಹಂತಗಳ ಮಾರ್ಗದರ್ಶನ' : '9-stage Rabi timeline'}
          </span>
        </Link>

        <Link to="/app/help-desk" className="kk-quick-tile">
          <span className="kk-tile-icon-ring">
            <HelpDeskIllustration size={30} />
          </span>
          <span className="kk-quick-tile-label">
            {isKn ? 'ರೈತ ಸಹಾಯ ಕೇಂದ್ರ' : 'KVK Help Desk'}
          </span>
          <span className="kk-quick-tile-sub">
            {isKn ? 'ತಜ್ಞರನ್ನು ಕೇಳಿ' : 'Ask Hulkoti experts'}
          </span>
        </Link>
      </div>
    </div>
  );
}
