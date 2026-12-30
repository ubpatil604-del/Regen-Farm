import { useEffect, useState } from 'react';
import { ChevronDown, ChevronRight, ClipboardCheck } from 'lucide-react';
import { generateAdvisory, toggleAdvisoryKvkReview } from '../api/client';
import { AlertBanner } from '../components/AlertBanner';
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

  return (
    <div className="view-stack">
      <div className="view-header-bar">
        <div>
          <h2 className="view-title">{t('advisory.title')}</h2>
          <div className="view-meta-line">{t('advisory.subtitle')}</div>
        </div>
        <div className="view-meta-tag mono-num">
          {activeTalukLabel} · pH {Number.isFinite(numericPh) ? numericPh.toFixed(1) : '—'}
        </div>
      </div>

      <div className="advisory-layout">
        {/* Left Fixed 340px Configuration Rail (sticky on desktop) */}
        <aside className="advisory-rail advisory-rail--sticky" aria-label={t('advisory.formHeader')}>
          <div className="section-card-header">
            <h3 className="section-card-title">{t('advisory.formHeader')}</h3>
            <span className="mono-num" style={{ fontSize: '11px', color: 'var(--ink-muted)' }}>
              Cicer arietinum
            </span>
          </div>

          <form className="advisory-form" onSubmit={handleSubmit} noValidate>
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
                    {lang === 'kn' ? taluk.name_kn : taluk.name_en} (pH{' '}
                    {Number(taluk.default_ph).toFixed(1)})
                  </option>
                ))}
              </select>
            </div>

            <div className="form-field">
              <label htmlFor="plot-variety" className="form-label">
                <span>{t('advisory.variety')}</span>
              </label>
              <select
                id="plot-variety"
                className="form-select"
                value={form.variety}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, variety: e.target.value }))
                }
              >
                {VARIETIES.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </div>

            <div id="soil" className="form-field">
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

            {/* Soil pH numeric input + synchronized range slider */}
            <div className="form-field">
              <label htmlFor="plot-ph-number" className="form-label">
                <span>{t('advisory.soilPh')}</span>
                <span
                  className="mono-num"
                  style={{
                    color: isFormCalcareous ? 'var(--alert-red)' : 'var(--accent-green)',
                  }}
                >
                  {Number.isFinite(numericPh) ? numericPh.toFixed(1) : '—'}
                </span>
              </label>
              <div className="ph-control-row">
                <input
                  id="plot-ph-number"
                  type="number"
                  min="4.5"
                  max="9.5"
                  step="0.1"
                  className={`form-input mono-num ${
                    errors.soil_ph ? 'form-input--error' : ''
                  }`}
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
                <span style={{ color: 'var(--accent-green)' }}>
                  {t('advisory.phBandOptimal')}
                </span>
                <span style={{ color: 'var(--alert-red)' }}>
                  {t('advisory.phBandAlert')}
                </span>
              </div>
              {errors.soil_ph && <span className="field-error">{errors.soil_ph}</span>}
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
                className={`form-input mono-num ${
                  errors.acreage ? 'form-input--error' : ''
                }`}
                value={form.acreage}
                onChange={(e) => {
                  setForm((prev) => ({ ...prev, acreage: e.target.value }));
                  setErrors((prev) => ({ ...prev, acreage: undefined }));
                }}
              />
              {errors.acreage && <span className="field-error">{errors.acreage}</span>}
            </div>

            <div className="form-field">
              <label htmlFor="plot-water" className="form-label">
                <span>{t('advisory.waterSource')}</span>
              </label>
              <select
                id="plot-water"
                className="form-select"
                value={form.water_source}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, water_source: e.target.value }))
                }
              >
                <option value="rainfed_residual">{t('advisory.waterRainfed')}</option>
                <option value="protective_borewell">{t('advisory.waterBorewell')}</option>
                <option value="drip">{t('advisory.waterDrip')}</option>
              </select>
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

            <div className="checkbox-stack">
              <span className="form-label">{t('advisory.practicesHeader')}</span>
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={form.organic_amendment_applied}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      organic_amendment_applied: e.target.checked,
                    }))
                  }
                />
                <span>{t('advisory.pracOrganic')}</span>
              </label>
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={form.residue_mulch_retained}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      residue_mulch_retained: e.target.checked,
                    }))
                  }
                />
                <span>{t('advisory.pracMulch')}</span>
              </label>
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={form.seed_treated_trichoderma}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      seed_treated_trichoderma: e.target.checked,
                    }))
                  }
                />
                <span>{t('advisory.pracTrichoderma')}</span>
              </label>
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={form.soil_test_based_fertilizer}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      soil_test_based_fertilizer: e.target.checked,
                    }))
                  }
                />
                <span>{t('advisory.pracSoilTest')}</span>
              </label>
            </div>

            <button
              type="submit"
              className="primary-btn"
              disabled={isSubmitting}
            >
              {isSubmitting ? t('advisory.submittingBtn') : t('advisory.submitBtn')}
            </button>
          </form>
        </aside>

        {/* Right Fluid Clinical Advisory Workspace */}
        <div className="advisory-workspace">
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

          {isFormCalcareous && !advisoryResult && (
            <AlertBanner
              severity="alert"
              title={t('alerts.calcareousTitle', { ph: numericPh.toFixed(1) })}
              message={t('alerts.calcareousBody', {
                taluk: activeTalukLabel,
              })}
            />
          )}

          {!advisoryResult && !isSubmitting && (
            <WeatherTelemetryCard
              compact
              weather={preSubmitWeather}
              talukLabel={activeTalukLabel}
              isLoading={isLoadingWeather || (isLoadingOverview && !matchesOverviewTaluk)}
              onRefresh={() => refreshWeather(form.taluk_id)}
            />
          )}

          {isSubmitting ? (
            <section className="section-card">
              <div className="section-card-header">
                <h3 className="section-card-title">{t('advisory.submittingBtn')}</h3>
              </div>
              <LoadingSkeleton rows={6} label="Generating advisory" />
            </section>
          ) : !advisoryResult ? (
            <section className="section-card">
              <div className="section-card-header">
                <h3 className="section-card-title">{t('advisory.briefTitle')}</h3>
              </div>
              <div className="section-card-body">
                <p style={{ margin: '0 0 8px', fontWeight: 600 }}>
                  {t('advisory.emptyTitle')}
                </p>
                <p style={{ margin: 0, color: 'var(--ink-secondary)', fontSize: '13px' }}>
                  {t('advisory.emptyBody')}
                </p>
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
      </div>
    </div>
  );
}
