import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { AlertBanner } from '../components/AlertBanner';
import { GadagMap } from '../components/GadagMap';
import {
  HomeAgriBanner,
  HomeQuickAccessGrid,
  HomeWeatherPanel,
} from '../components/HomeDashboardSections';
import { BengalGramPodIllustration } from '../components/illustrations/AgriIllustrations';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { ReadAloudButton } from '../components/voice/ReadAloudButton';
import { WeatherTelemetryCard } from '../components/WeatherTelemetryCard';
import { useApp } from '../context/AppContext';
import {
  computeDaysAfterSowing,
  estimateStageIndexFromDas,
  loadSavedCropProfile,
  NINE_GROWTH_STAGES,
  VARIETY_MATURITY_DAYS,
} from '../utils/cropJourneyData';
import {
  formatAgroZoneLabel,
  formatApmcName,
  formatRatingLabel,
  formatSoilLabel,
} from '../i18n/domainLabels';

function computeClientFallbackIndicators(taluk, t) {
  const ph = Number(taluk.default_ph);
  const moisture = Number(taluk.avg_moisture_index);
  const isBlack = taluk.dominant_soil.toLowerCase().includes('black');

  const som = Number((isBlack ? 12.5 : 10.5).toFixed(2));
  const cover = Number((18.5).toFixed(2));
  const rotation = Number((18.0).toFixed(2));
  const moistScore = Number(Math.min(20, 8.5 + moisture * 9.0 + 2.0).toFixed(2));
  const nutrient = Number((ph > 7.8 ? 11.5 : 16.5).toFixed(2));

  const rate = (score) =>
    score >= 14.5 ? 'Optimal' : score >= 10.0 ? 'Moderate' : 'Needs Attention';

  const localizedSoil = formatSoilLabel(taluk.dominant_soil, t);

  const rows = [
    {
      indicator: t('indicators.som'),
      score: som,
      max_score: 20,
      weight_pct: 20,
      rating: rate(som),
      basis: t('indicators.fallbackSomBasis', { soil: localizedSoil }),
    },
    {
      indicator: t('indicators.cover'),
      score: cover,
      max_score: 20,
      weight_pct: 20,
      rating: rate(cover),
      basis: t('indicators.fallbackCoverBasis'),
    },
    {
      indicator: t('indicators.rotation'),
      score: rotation,
      max_score: 20,
      weight_pct: 20,
      rating: rate(rotation),
      basis: t('indicators.fallbackRotationBasis'),
    },
    {
      indicator: t('indicators.moisture'),
      score: moistScore,
      max_score: 20,
      weight_pct: 20,
      rating: rate(moistScore),
      basis: t('indicators.fallbackMoistureBasis', {
        taluk: taluk.name_en,
        index: moisture.toFixed(2),
        rain: Number(taluk.avg_rabi_rainfall_mm).toFixed(0),
      }),
    },
    {
      indicator: t('indicators.nutrient'),
      score: nutrient,
      max_score: 20,
      weight_pct: 20,
      rating: rate(nutrient),
      basis:
        ph > 7.8
          ? t('indicators.fallbackNutrientAlert', { ph: ph.toFixed(1) })
          : t('indicators.fallbackNutrientOk', { ph: ph.toFixed(1) }),
    },
  ];
  const total = Number(rows.reduce((sum, r) => sum + r.score, 0).toFixed(2));
  return { total, rows };
}

function getRatingClass(rating) {
  if (rating === 'Optimal') return 'optimal';
  if (rating === 'Moderate') return 'moderate';
  return 'attention';
}

export function DistrictOverview() {
  const {
    lang,
    selectedTalukRecord,
    overviewData,
    overviewLang,
    isLoadingOverview,
    weatherData,
    weatherLang,
    isLoadingWeather,
    refreshWeather,
    isCalcareousRisk,
    t,
  } = useApp();

  const matchesSelectedTaluk =
    overviewData &&
    overviewData.selected_taluk &&
    overviewData.selected_taluk.id === selectedTalukRecord.id &&
    overviewLang === lang;

  const activeWeather =
    weatherData &&
    weatherData.taluk_id === selectedTalukRecord.id &&
    weatherLang === lang
      ? weatherData
      : matchesSelectedTaluk
      ? overviewData.weather
      : null;

  const activeTaluk = matchesSelectedTaluk
    ? overviewData.selected_taluk
    : selectedTalukRecord;

  const fallbackRegen = useMemo(
    () => computeClientFallbackIndicators(selectedTalukRecord, t),
    [selectedTalukRecord, t]
  );

  const regenScore = matchesSelectedTaluk
    ? Number(overviewData.regenerative_score)
    : fallbackRegen.total;

  const regenRows =
    matchesSelectedTaluk && Array.isArray(overviewData.regenerative_index)
      ? overviewData.regenerative_index
      : fallbackRegen.rows;

  const modalPrice = matchesSelectedTaluk
    ? overviewData.nearest_apmc_modal_qtl
    : null;
  const mspDelta = matchesSelectedTaluk
    ? overviewData.nearest_apmc_vs_msp_2027_28
    : null;
  const priceDate = matchesSelectedTaluk
    ? overviewData.nearest_apmc_date
    : null;

  const activeTalukLabel =
    lang === 'kn' ? activeTaluk.name_kn : activeTaluk.name_en;

  const phNum = Number(activeTaluk.default_ph);
  const moistureIdxStr = Number(activeTaluk.avg_moisture_index).toFixed(2);
  const apmcSpokenName = activeTaluk.nearest_apmc
    ? formatApmcName(activeTaluk.nearest_apmc, t)
    : 'Gadag';

  const overviewSpeechEn = [
    `${activeTaluk.name_en} taluk overview. Residual moisture index is ${moistureIdxStr}.`,
    phNum > 7.8
      ? `Warning: soil pH is ${phNum.toFixed(1)}, above the 7.8 calcareous alkalinity threshold with iron chlorosis risk.`
      : `Soil pH is ${phNum.toFixed(1)}.`,
    `Regenerative index score is ${regenScore.toFixed(1)} out of 100.`,
    modalPrice !== null && modalPrice !== undefined
      ? `Nearest ${activeTaluk.nearest_apmc || 'Gadag'} APMC modal price is ₹${Number(
          modalPrice
        )}/qtl, ${
          Number(mspDelta) >= 0
            ? `₹${Number(mspDelta)} above`
            : `₹${Math.abs(Number(mspDelta))} below`
        } RMS 2027-28 MSP.`
      : '',
  ]
    .filter(Boolean)
    .join(' ');

  const overviewSpeechKn = [
    `${activeTaluk.name_kn} ತಾಲೂಕಿನ ಮಾಹಿತಿ. ಉಳಿಕೆ ತೇವಾಂಶ ಸೂಚ್ಯಂಕ ${moistureIdxStr} ಇದೆ.`,
    phNum > 7.8
      ? `ಎಚ್ಚರಿಕೆ: ಮಣ್ಣಿನ ಪಿಹೆಚ್ ${phNum.toFixed(1)} ಇದ್ದು, 7.8 ಕ್ಕಿಂತ ಹೆಚ್ಚಿರುವುದರಿಂದ ಸುಣ್ಣದ ಕ್ಷಾರೀಯ ಮತ್ತು ಕಬ್ಬಿಣ ಕೊರತೆ ಅಪಾಯವಿದೆ.`
      : `ಮಣ್ಣಿನ ಪಿಹೆಚ್ ${phNum.toFixed(1)} ಇದೆ.`,
    `ಪುನರುತ್ಪಾದಕ ಅಂಕ ನೂರಕ್ಕೆ ${regenScore.toFixed(1)} ಇದೆ.`,
    modalPrice !== null && modalPrice !== undefined
      ? `ಹತ್ತಿರದ ${apmcSpokenName} ಎಪಿಎಂಸಿ ದರ ₹${Number(
          modalPrice
        )}/qtl ಆಗಿದೆ, ಇದು RMS 2027-28 ಎಂಎಸ್‌ಪಿಗಿಂತ ${
          Number(mspDelta) >= 0
            ? `${Number(mspDelta)} ರೂಪಾಯಿ ಹೆಚ್ಚು`
            : `${Math.abs(Number(mspDelta))} ರೂಪಾಯಿ ಕಡಿಮೆ`
        }.`
      : '',
  ]
    .filter(Boolean)
    .join(' ');

  const calcareousSummary =
    matchesSelectedTaluk && overviewData.calcareous_risk?.summary
      ? overviewData.calcareous_risk.summary
      : t('alerts.calcareousBody', { taluk: activeTalukLabel });

  const savedCrop = useMemo(() => loadSavedCropProfile(), []);
  const cropVariety = savedCrop?.variety || 'JG-11';
  const das = computeDaysAfterSowing(savedCrop?.sowingDate);
  const currentStageIdx =
    savedCrop?.confirmedStageIdx !== undefined && savedCrop?.confirmedStageIdx !== null
      ? Number(savedCrop.confirmedStageIdx)
      : estimateStageIndexFromDas(das, cropVariety);
  const currentStage = NINE_GROWTH_STAGES[currentStageIdx] || NINE_GROWTH_STAGES[0];
  const maturityDays = VARIETY_MATURITY_DAYS[cropVariety]?.default || 98;
  const cropProgressPct =
    das === null ? 0 : Math.max(0, Math.min(100, Math.round((das / maturityDays) * 100)));

  return (
    <div className="view-stack">
      <div className="kk-home-stack">
        <HomeWeatherPanel
          weather={activeWeather}
          talukLabel={activeTalukLabel}
          phNum={phNum}
          isCalcareousRisk={isCalcareousRisk}
        />

        {/* Section B: My Crop Today */}
        <section className="section-card" aria-label={lang === 'kn' ? 'ಇಂದು ನನ್ನ ಬೆಳೆ' : 'My Crop Today'}>
          <div className="section-card-body" style={{ padding: 16, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <BengalGramPodIllustration size={56} />
              <div>
                <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--primary-green)', textTransform: 'uppercase' }}>
                  {lang === 'kn' ? 'ಇಂದು ನನ್ನ ಬೆಳೆ' : 'My Crop Today'} · {activeTalukLabel} ({cropVariety})
                </div>
                <div style={{ fontSize: 16.5, fontWeight: 700, marginTop: 2 }}>
                  {lang === 'kn' ? currentStage.knTitle : currentStage.enTitle}
                  {das !== null ? ` (${das} DAS · ${cropProgressPct}%)` : ''}
                </div>
                <div style={{ fontSize: 13, color: 'var(--ink-secondary)', marginTop: 2 }}>
                  {das === null
                    ? lang === 'kn'
                      ? 'ಬಿತ್ತನೆ ದಿನಾಂಕ ನಮೂದಿಸಿದರೆ ದೈನಂದಿನ ಬೆಳೆ ಹಂತ ಸಿಗುತ್ತದೆ.'
                      : 'Set your sowing date to track daily Bengal gram growth & tasks.'
                    : lang === 'kn'
                    ? currentStage.doTodayKn
                    : currentStage.doToday}
                </div>
              </div>
            </div>
            <Link to="/app/lifecycle" className="btn-primary" style={{ minHeight: 42, padding: '6px 14px', fontSize: 13 }}>
              {lang === 'kn' ? 'ಬೆಳೆ ಪ್ರಯಾಣ ನೋಡಿ' : 'View Crop Journey'}
            </Link>
          </div>
        </section>

        <HomeAgriBanner
          talukLabel={activeTalukLabel}
          isCalcareousRisk={isCalcareousRisk}
          modalPrice={modalPrice}
        />

        <HomeQuickAccessGrid />

        {/* Section D & E: Today's Recommendations & Recorded Market Summary */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 12 }}>
          <section className="section-card" style={{ marginBottom: 0 }}>
            <div className="section-card-header">
              <h3 className="section-card-title">{lang === 'kn' ? 'ಇಂದಿನ ಪ್ರಮುಖ ಸಲಹೆ' : "Today's Priority Action"}</h3>
            </div>
            <div className="section-card-body" style={{ padding: 14, fontSize: 13.5 }}>
              {isCalcareousRisk
                ? lang === 'kn'
                  ? `${activeTalukLabel} ಮಣ್ಣಿನ pH ${phNum.toFixed(1)} > 7.8: ಎಲೆ ಹಳದಿ ತಡೆಯಲು ZnSO4 ಮತ್ತು 0.5% FeSO4 ಸಿಂಪಡಣೆ ಯೋಜಿಸಿ.`
                  : `${activeTalukLabel} soil pH ${phNum.toFixed(1)} > 7.8: Plan ZnSO4 + 0.5% FeSO4 foliar spray to prevent iron chlorosis.`
                : lang === 'kn'
                ? currentStage.doTodayKn
                : currentStage.doToday}
            </div>
          </section>

          <section className="section-card" style={{ marginBottom: 0 }}>
            <div className="section-card-header">
              <h3 className="section-card-title">{lang === 'kn' ? 'ದಾಖಲಾದ ಮಂಡಿ ದರ' : 'Recorded APMC Market Summary'}</h3>
            </div>
            <div className="section-card-body" style={{ padding: 14, fontSize: 13.5 }}>
              {modalPrice !== null && modalPrice !== undefined ? (
                <>
                  <div className="mono-num" style={{ fontSize: 18, fontWeight: 700, color: 'var(--primary-green)' }}>
                    ₹{Number(modalPrice).toLocaleString('en-IN')} / qtl
                  </div>
                  <div style={{ fontSize: 12.5, color: 'var(--ink-secondary)', marginTop: 4 }}>
                    {formatApmcName(activeTaluk.nearest_apmc, t)} · Recorded: {priceDate || 'N/A'} ·{' '}
                    {mspDelta >= 0 ? `+₹${Number(mspDelta)}` : `-₹${Math.abs(Number(mspDelta))}`} vs RMS 2027-28 MSP (₹5,958)
                  </div>
                </>
              ) : (
                <span style={{ color: 'var(--ink-secondary)' }}>{t('overview.liveApiNeeded')}</span>
              )}
            </div>
          </section>
        </div>
      </div>

      <div className="view-header-bar" style={{ marginTop: 8 }}>
        <div>
          <h2 className="view-title">
            {t('nav.overview')} — {activeTalukLabel}
          </h2>
          <div className="view-meta-line">{t('overview.subtitle')}</div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <ReadAloudButton
            speakKey="overview_summary"
            textEn={overviewSpeechEn}
            textKn={overviewSpeechKn}
          />
          <div className="view-meta-tag mono-num">
            {Number(activeTaluk.lat).toFixed(4)}°N, {Number(activeTaluk.lng).toFixed(4)}°E ·{' '}
            {formatAgroZoneLabel(activeTaluk.agro_zone, lang)}
          </div>
        </div>
      </div>

      {/* 4-Cell Hairline KPI Strip */}
      <section className="kpi-strip" aria-label="Active Taluk Key Metrics">
        <div className="kpi-cell">
          <span className="kpi-label">{t('overview.kpiMoisture')}</span>
          <div className="kpi-value-row">
            <span className="kpi-value">
              {Number(activeTaluk.avg_moisture_index).toFixed(2)}
            </span>
            <span className="kpi-unit">0-1 idx</span>
          </div>
          <span className="kpi-detail">
            <span className="mono-num">
              {Number(activeTaluk.avg_rabi_rainfall_mm).toFixed(0)} mm
            </span>{' '}
            {activeTaluk.nearest_apmc ? formatApmcName(activeTaluk.nearest_apmc, t) : ''} ({Number(activeTaluk.haulage_km).toFixed(1)} {t('commonUnits.km')})
          </span>
        </div>

        <div className={`kpi-cell ${phNum > 7.8 ? 'kpi-cell--alert' : ''}`}>
          <span className="kpi-label">{t('overview.kpiSoilPh')}</span>
          <div className="kpi-value-row">
            <span
              className={`kpi-value ${phNum > 7.8 ? 'kpi-value--alert' : ''}`}
            >
              {phNum.toFixed(1)}
            </span>
            <span className="kpi-unit">pH</span>
          </div>
          <span className="kpi-detail">
            {matchesSelectedTaluk
              ? activeTaluk.dominant_soil
              : formatSoilLabel(activeTaluk.dominant_soil, t)}
          </span>
        </div>

        <div className={`kpi-cell ${regenScore >= 65 ? 'kpi-cell--green' : ''}`}>
          <span className="kpi-label">{t('overview.kpiRegen')}</span>
          <div className="kpi-value-row">
            <span
              className={`kpi-value ${
                regenScore >= 65 ? 'kpi-value--green' : ''
              }`}
            >
              {regenScore.toFixed(1)}
            </span>
            <span className="kpi-unit">/ 100</span>
          </div>
          <span className="kpi-detail">
            {activeTalukLabel} · {t('indicators.baselineLabel')}
          </span>
        </div>

        <div className="kpi-cell">
          <span className="kpi-label">{t('overview.kpiApmc')}</span>
          {isLoadingOverview && !matchesSelectedTaluk ? (
            <LoadingSkeleton rows={2} label="Loading APMC modal price" />
          ) : (
            <>
              <div className="kpi-value-row">
                <span className="kpi-value">
                  {modalPrice !== null && modalPrice !== undefined
                    ? `₹${Number(modalPrice).toLocaleString('en-IN')}`
                    : '—'}
                </span>
                <span className="kpi-unit">₹/qtl</span>
              </div>
              <span className="kpi-detail">
                {mspDelta !== null && mspDelta !== undefined ? (
                  <>
                    {formatApmcName(activeTaluk.nearest_apmc, t)} ({priceDate}) ·{' '}
                    <span
                      className={`mono-num ${
                        mspDelta >= 0 ? 'kpi-delta--pos' : 'kpi-delta--neg'
                      }`}
                    >
                      {mspDelta >= 0 ? '+' : ''}
                      ₹{Number(mspDelta).toLocaleString('en-IN')}
                    </span>{' '}
                    {t('overview.vsMsp2728')}
                  </>
                ) : (
                  t('overview.liveApiNeeded')
                )}
              </span>
            </>
          )}
        </div>
      </section>

      {/* Conditional GOV.UK Alert Banner when pH > 7.8 */}
      {isCalcareousRisk && (
        <AlertBanner
          severity="alert"
          title={t('alerts.calcareousTitle', { ph: phNum.toFixed(1) })}
          message={calcareousSummary}
        />
      )}

      {/* Interactive Gadag Map (or Low-Bandwidth HTML Table) */}
      <GadagMap />

      {/* Live Taluk Weather & 5-Day Rabi Outlook */}
      <WeatherTelemetryCard
        weather={activeWeather}
        talukLabel={activeTalukLabel}
        isLoading={isLoadingWeather || (isLoadingOverview && !matchesSelectedTaluk)}
        onRefresh={() => refreshWeather(activeTaluk.id)}
      />

      {/* 5-Indicator Regenerative Index Table */}
      <section id="regen" className="section-card" aria-labelledby="regen-table-heading">
        <div className="section-card-header">
          <div>
            <h3 id="regen-table-heading" className="section-card-title">
              {t('overview.regenTitle')}
            </h3>
            <div className="section-card-sub">
              {t('overview.regenSub', { taluk: activeTalukLabel })}
            </div>
          </div>
          <span className="mono-num" style={{ fontSize: '13px', fontWeight: 600 }}>
            {regenScore.toFixed(1)} / 100
          </span>
        </div>

        <div className="table-scroll-hint" aria-hidden="true">
          {t('overview.scrollTableHint')}
        </div>
        <div className="table-scroll">
          <table className="data-table data-table--sticky-col">
            <thead>
              <tr>
                <th>{t('overview.colIndicator')}</th>
                <th style={{ width: '170px' }}>{t('overview.colScore')}</th>
                <th style={{ width: '130px' }}>{t('overview.colRating')}</th>
                <th>{t('overview.colBasis')}</th>
              </tr>
            </thead>
            <tbody>
              {regenRows.map((row) => {
                const pct = Math.max(
                  0,
                  Math.min(100, (Number(row.score) / (Number(row.max_score) || 20)) * 100)
                );
                const cls = getRatingClass(row.rating);

                return (
                  <tr key={row.indicator}>
                    <td>
                      <strong>{row.indicator}</strong>
                    </td>
                    <td>
                      <div className="mono-num">
                        {Number(row.score).toFixed(1)} / {Number(row.max_score || 20).toFixed(0)}
                      </div>
                      <div className="progress-track" aria-hidden="true">
                        <div
                          className={`progress-fill ${
                            cls === 'moderate'
                              ? 'progress-fill--moderate'
                              : cls === 'attention'
                              ? 'progress-fill--attention'
                              : ''
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </td>
                    <td>
                      <span className={`status-tag status-tag--${cls}`}>
                        {formatRatingLabel(row.rating, t)}
                      </span>
                    </td>
                    <td>{row.basis}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
