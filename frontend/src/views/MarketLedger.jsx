import { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import { computeMarketRealization, fetchMarketPrices } from '../api/client';
import { AlertBanner } from '../components/AlertBanner';
import { MandiMarketIllustration } from '../components/illustrations/AgriIllustrations';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { PriceChart } from '../components/PriceChart';
import { ReadAloudButton } from '../components/voice/ReadAloudButton';
import { useApp } from '../context/AppContext';
import { formatApmcName } from '../i18n/domainLabels';

const APMC_TABS = [
  { id: 'all', labelKey: 'market.allGadagAvg' },
  { id: 'Gadag', label: 'Gadag' },
  { id: 'Rona', label: 'Rona' },
  { id: 'Laxmeshwar', label: 'Laxmeshwar' },
  { id: 'Mundaragi', label: 'Mundaragi' },
  { id: 'Nargund', label: 'Nargund' },
];

const VARIETIES = [
  'JG-11',
  'Super Annigeri-1',
  'JAKI-9218',
  'JG-14',
  'Kabuli Kripa',
];

const APMC_LIST = ['Gadag', 'Rona', 'Laxmeshwar', 'Mundaragi', 'Nargund'];

export function MarketLedger() {
  const { lang, selectedTalukRecord, translateDynamicTexts, t } = useApp();

  const [selectedApmc, setSelectedApmc] = useState('all');
  const [variety, setVariety] = useState('JG-11');
  const [mspYear, setMspYear] = useState('2027-28');
  const [showMsp2627, setShowMsp2627] = useState(true);
  const [showMsp2728, setShowMsp2728] = useState(true);

  const [marketData, setMarketData] = useState(null);
  const [loadingPrices, setLoadingPrices] = useState(false);
  const [marketError, setMarketError] = useState('');
  const [reloadNonce, setReloadNonce] = useState(0);

  const [sortCol, setSortCol] = useState('modal_price_qtl');
  const [sortDir, setSortDir] = useState('desc');

  // Net Harvest Realization Calculator state
  const [calcForm, setCalcForm] = useState({
    yield_qtl: '24',
    apmc_name: selectedTalukRecord.nearest_apmc || 'Gadag',
    acreage: '4',
  });
  const [calcErrors, setCalcErrors] = useState({});
  const [calcLoading, setCalcLoading] = useState(false);
  const [calcError, setCalcError] = useState('');
  const [realization, setRealization] = useState(null);

  useEffect(() => {
    setCalcForm((prev) => ({
      ...prev,
      apmc_name: selectedTalukRecord.nearest_apmc || prev.apmc_name,
    }));
  }, [selectedTalukRecord]);

  useEffect(() => {
    let active = true;
    if (!realization) return;
    if (lang === 'en' && realization._origNote && realization.recommendation_note !== realization._origNote) {
      setRealization((prev) =>
        prev ? { ...prev, recommendation_note: prev._origNote, _noteLang: 'en' } : prev
      );
      return;
    }
    if (lang === 'kn' && realization._noteLang !== 'kn' && realization._origNote) {
      translateDynamicTexts([realization._origNote], 'kn').then((out) => {
        if (active && out?.[0]) {
          setRealization((prev) =>
            prev ? { ...prev, recommendation_note: out[0], _noteLang: 'kn' } : prev
          );
        }
      });
    }
    return () => {
      active = false;
    };
  }, [lang, realization, translateDynamicTexts]);

  useEffect(() => {
    const controller = new AbortController();
    setLoadingPrices(true);
    setMarketError('');

    fetchMarketPrices(
      {
        apmc: selectedApmc,
        mspYear,
        variety,
        taluk: selectedTalukRecord.id,
      },
      { signal: controller.signal, timeoutMs: 15000 }
    )
      .then((res) => {
        setMarketData(res);
      })
      .catch((err) => {
        if (err && err.name === 'AbortError') return;
        setMarketError(err?.message || 'Failed to fetch APMC market prices.');
      })
      .finally(() => {
        setLoadingPrices(false);
      });

    return () => controller.abort();
  }, [selectedApmc, mspYear, variety, selectedTalukRecord.id, reloadNonce]);

  const sortedLedger = useMemo(() => {
    const rows = marketData?.ledger ? [...marketData.ledger] : [];
    rows.sort((a, b) => {
      const av = a[sortCol];
      const bv = b[sortCol];
      let cmp = 0;
      if (typeof av === 'number' && typeof bv === 'number') {
        cmp = av - bv;
      } else {
        cmp = String(av ?? '').localeCompare(String(bv ?? ''));
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return rows;
  }, [marketData, sortCol, sortDir]);

  function handleSort(columnKey) {
    if (sortCol === columnKey) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortCol(columnKey);
      setSortDir(
        columnKey === 'apmc_name' || columnKey === 'variety' ? 'asc' : 'desc'
      );
    }
  }

  function renderSortIcon(columnKey) {
    if (sortCol !== columnKey) {
      return <ArrowUpDown size={12} aria-hidden="true" />;
    }
    return sortDir === 'asc' ? (
      <ArrowUp size={12} aria-hidden="true" />
    ) : (
      <ArrowDown size={12} aria-hidden="true" />
    );
  }

  async function handleComputeRealization(e) {
    e.preventDefault();
    setCalcError('');
    const nextErr = {};
    const yld = Number(calcForm.yield_qtl);
    const acres = Number(calcForm.acreage);
    if (!Number.isFinite(yld) || yld <= 0 || yld > 5000) {
      nextErr.yield_qtl = t('validation.yieldPositive');
    }
    if (!Number.isFinite(acres) || acres <= 0 || acres > 500) {
      nextErr.acreage = t('validation.acreagePositive');
    }
    setCalcErrors(nextErr);
    if (Object.keys(nextErr).length > 0) return;

    setCalcLoading(true);
    try {
      const res = await computeMarketRealization(
        {
          taluk_id: selectedTalukRecord.id,
          apmc_name: calcForm.apmc_name,
          variety,
          yield_qtl: yld,
          msp_year: mspYear,
        },
        { lang }
      );
      setRealization({ ...res, _noteLang: lang, _origNote: res.recommendation_note });
    } catch (err) {
      setCalcError(err?.message || 'Failed to compute net realization.');
    } finally {
      setCalcLoading(false);
    }
  }

  const activeMspVal = mspYear === '2027-28' ? 5958 : 5875;
  const prodCost = marketData?.msp_benchmark?.production_cost_inr_qtl || 3751;
  const mspDiffOverCost = activeMspVal - prodCost;
  const mspMarginPct = ((mspDiffOverCost / prodCost) * 100).toFixed(1);

  const activeTalukLabel =
    lang === 'kn' ? selectedTalukRecord.name_kn : selectedTalukRecord.name_en;

  const parsedAcreage = Number(calcForm.acreage) > 0 ? Number(calcForm.acreage) : 1;

  const topYardRow = sortedLedger[0] || marketData?.ledger?.[0] || null;
  const topYardEn = topYardRow
    ? `Top yard ${topYardRow.apmc_name} modal price is ₹${Number(
        topYardRow.modal_price_qtl
      )}/qtl, ${
        Number(topYardRow.vs_msp_inr) >= 0
          ? `₹${Number(topYardRow.vs_msp_inr)} above`
          : `₹${Math.abs(Number(topYardRow.vs_msp_inr))} below`
      } RMS ${mspYear} MSP of ₹${Number(activeMspVal)}.`
    : `RMS ${mspYear} MSP benchmark is ₹${Number(activeMspVal)}/qtl.`;

  const topYardKn = topYardRow
    ? `ಮುಂಚೂಣಿ ${formatApmcName(topYardRow.apmc_name, t)} ಎಪಿಎಂಸಿ ದರ ₹${Number(
        topYardRow.modal_price_qtl
      )}/qtl ಆಗಿದ್ದು, RMS ${mspYear} ಎಂಎಸ್‌ಪಿ ₹${Number(activeMspVal)} ಗಿಂತ ${
        Number(topYardRow.vs_msp_inr) >= 0
          ? `${Number(topYardRow.vs_msp_inr)} ರೂಪಾಯಿ ಹೆಚ್ಚು`
          : `${Math.abs(Number(topYardRow.vs_msp_inr))} ರೂಪಾಯಿ ಕಡಿಮೆ`
      }.`
    : `RMS ${mspYear} ಎಂಎಸ್‌ಪಿ ಬೆಲೆ ₹${Number(activeMspVal)}/qtl ಇದೆ.`;

  const realEn = realization
    ? ` Calculated net harvest realization is ₹${Math.round(
        Number(realization.net_realization_inr)
      )} after ₹${Math.round(Number(realization.total_marketing_cost_inr))} haulage and mandi deductions.`
    : '';
  const realKn = realization
    ? ` ಸಾಗಾಣಿಕೆ ಮತ್ತು ಮಂಡಿ ವೆಚ್ಚ ₹${Math.round(
        Number(realization.total_marketing_cost_inr)
      )} ಕಳೆದು ನಿಮ್ಮ ನಿವ್ವಳ ಆದಾಯ ₹${Math.round(Number(realization.net_realization_inr))} ರೂಪಾಯಿ ಆಗಿದೆ.`
    : '';

  return (
    <div className="view-stack">
      <section className="kk-banner-card">
        <div>
          <span className="kk-banner-eyebrow">
            {lang === 'kn'
              ? `ಮಾರುಕಟ್ಟೆ ಮತ್ತು ಲಾಭ · ${activeTalukLabel}`
              : `Mandi & Profit · ${activeTalukLabel} · ${variety}`}
          </span>
          <h2 className="kk-banner-title">{t('market.title')}</h2>
          <p className="kk-banner-desc">{t('market.subtitle')}</p>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <ReadAloudButton
              speakKey="market_msp_summary"
              textEn={`${topYardEn}${realEn}`}
              textKn={`${topYardKn}${realKn}`}
            />
          </div>
        </div>
        <div className="kk-banner-art">
          <MandiMarketIllustration size={86} />
        </div>
      </section>

      {marketError && (
        <AlertBanner
          severity="warn"
          title={t('alerts.marketErrorTitle')}
          message={marketError}
          actionLabel={t('alerts.retry')}
          onAction={() => setReloadNonce((n) => n + 1)}
          dismissLabel={t('alerts.dismiss')}
          onDismiss={() => setMarketError('')}
        />
      )}

      {/* OWID Price Chart Card */}
      <section className="section-card" aria-labelledby="owid-chart-heading">
        <div className="section-card-header">
          <div>
            <h3 id="owid-chart-heading" className="section-card-title">
              {t('market.chartTitle')}
            </h3>
            <div className="section-card-sub">{t('market.chartSub')}</div>
          </div>
          <span className="mono-num" style={{ fontSize: '12px', color: 'var(--ink-muted)' }}>
            {loadingPrices
              ? t('commonUnits.syncing')
              : `${marketData?.series?.length || 0} ${t('commonUnits.pointsSuffix')}`}
          </span>
        </div>

        {/* APMC Filter Tabs + Cultivar Selector */}
        <div className="market-toolbar">
          <div className="filter-tabs" role="tablist" aria-label="APMC Yard Filter">
            {APMC_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={selectedApmc === tab.id}
                className={`tab-btn ${selectedApmc === tab.id ? 'is-active' : ''}`}
                onClick={() => setSelectedApmc(tab.id)}
              >
                {tab.labelKey ? t(tab.labelKey) : formatApmcName(tab.label, t)}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <label htmlFor="market-variety-select" className="topbar-field-label">
              {t('market.varietyLabel')}
            </label>
            <select
              id="market-variety-select"
              className="topbar-select"
              value={variety}
              onChange={(e) => setVariety(e.target.value)}
            >
              {VARIETIES.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* RMS Season Switcher + Reference Line Toggles + Production Cost Margin */}
        <div className="msp-controls-bar">
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <div
              className="segmented-control"
              role="group"
              aria-label="MSP Benchmark Year"
            >
              <button
                type="button"
                className={`segmented-btn ${mspYear === '2026-27' ? 'is-active' : ''}`}
                aria-pressed={mspYear === '2026-27'}
                onClick={() => {
                  setMspYear('2026-27');
                  setShowMsp2627(true);
                }}
              >
                {t('market.mspToggle2627')}
              </button>
              <button
                type="button"
                className={`segmented-btn ${mspYear === '2027-28' ? 'is-active' : ''}`}
                aria-pressed={mspYear === '2027-28'}
                onClick={() => {
                  setMspYear('2027-28');
                  setShowMsp2728(true);
                }}
              >
                {t('market.mspToggle2728')}
              </button>
            </div>

            <label className="checkbox-row" style={{ fontSize: '12px' }}>
              <input
                type="checkbox"
                checked={showMsp2627}
                onChange={(e) => setShowMsp2627(e.target.checked)}
              />
              <span>{t('market.showMsp2627')}</span>
            </label>

            <label className="checkbox-row" style={{ fontSize: '12px' }}>
              <input
                type="checkbox"
                checked={showMsp2728}
                onChange={(e) => setShowMsp2728(e.target.checked)}
              />
              <span>{t('market.showMsp2728')}</span>
            </label>
          </div>

          <div className="cost-annotation mono-num">
            {t('market.marginNote', {
              pct: mspMarginPct,
              diff: mspDiffOverCost.toLocaleString('en-IN'),
            })}
          </div>
        </div>

        {loadingPrices && !marketData ? (
          <div className="skeleton-chart-box" aria-busy="true">
            {t('market.chartTitle')} — Loading...
          </div>
        ) : (
          <PriceChart
            series={marketData?.series || []}
            selectedApmc={selectedApmc}
            mspYear={mspYear}
            showMsp2627={showMsp2627}
            showMsp2728={showMsp2728}
          />
        )}
      </section>

      {/* Sortable 5-APMC Ledger Table */}
      <section className="section-card" aria-labelledby="apmc-ledger-heading">
        <div className="section-card-header">
          <div>
            <h3 id="apmc-ledger-heading" className="section-card-title">
              {t('market.ledgerTitle')}
            </h3>
            <div className="section-card-sub">
              {t('market.ledgerSub', { taluk: activeTalukLabel })}
            </div>
          </div>
          <span className="mono-num" style={{ fontSize: '12px', color: 'var(--ink-muted)' }}>
            MSP {mspYear}: ₹{activeMspVal.toLocaleString('en-IN')}/qtl
          </span>
        </div>

        <div className="table-scroll-hint" aria-hidden="true">
          {t('overview.scrollTableHint')}
        </div>
        <div className="table-scroll">
          <table className="data-table data-table--sticky-col">
            <thead>
              <tr>
                {[
                  ['apmc_name', t('market.colApmc')],
                  ['variety', t('market.colVariety')],
                  ['arrivals_tonnes', t('market.colArrivals')],
                  ['min_price_qtl', t('market.colMin')],
                  ['modal_price_qtl', t('market.colModal')],
                  ['max_price_qtl', t('market.colMax')],
                  ['vs_msp_delta', t('market.colSpread')],
                  ['haulage_km', t('market.colHaulage')],
                ].map(([key, label]) => (
                  <th
                    key={key}
                    aria-sort={
                      sortCol === key
                        ? sortDir === 'asc'
                          ? 'ascending'
                          : 'descending'
                        : 'none'
                    }
                  >
                    <button
                      type="button"
                      className={`sort-th-btn ${sortCol === key ? 'is-sorted' : ''}`}
                      onClick={() => handleSort(key)}
                    >
                      <span>{label}</span>
                      {renderSortIcon(key)}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loadingPrices && sortedLedger.length === 0 ? (
                <tr>
                  <td colSpan={8}>
                    <LoadingSkeleton rows={4} label="Loading APMC ledger" />
                  </td>
                </tr>
              ) : sortedLedger.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ color: 'var(--ink-secondary)' }}>
                    {t('market.chartEmpty')}
                  </td>
                </tr>
              ) : (
                sortedLedger.map((row) => {
                  const spreadPos = Number(row.vs_msp_delta) >= 0;
                  const isNearest =
                    String(row.apmc_name || '').toLowerCase() ===
                    String(selectedTalukRecord.nearest_apmc || '').toLowerCase();
                  return (
                    <tr
                      key={row.apmc_name}
                      className={isNearest ? 'is-selected' : undefined}
                    >
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                          <strong>{formatApmcName(row.apmc_name, t)}</strong>
                          {isNearest && (
                            <span className="status-tag status-tag--optimal">
                              {t('overview.nearestTag')}
                            </span>
                          )}
                        </div>
                      </td>
                      <td>{row.variety}</td>
                      <td className="mono-num">
                        {Number(row.arrivals_tonnes).toFixed(1)}
                      </td>
                      <td className="mono-num">
                        ₹{Number(row.min_price_qtl).toLocaleString('en-IN')}
                      </td>
                      <td className="mono-num">
                        <strong>
                          ₹{Number(row.modal_price_qtl).toLocaleString('en-IN')}
                        </strong>
                      </td>
                      <td className="mono-num">
                        ₹{Number(row.max_price_qtl).toLocaleString('en-IN')}
                      </td>
                      <td
                        className={`mono-num ${
                          spreadPos ? 'kpi-delta--pos' : 'kpi-delta--neg'
                        }`}
                      >
                        {spreadPos ? '+' : ''}
                        ₹{Number(row.vs_msp_delta).toLocaleString('en-IN')} (
                        {spreadPos ? '+' : ''}
                        {Number(row.vs_msp_pct).toFixed(1)}%)
                      </td>
                      <td className="mono-num">
                        {row.haulage_km !== null && row.haulage_km !== undefined
                          ? `${Number(row.haulage_km).toFixed(1)} km`
                          : '—'}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Net Harvest Realization Calculator */}
      <section id="calculator" className="section-card" aria-labelledby="realization-heading">
        <div className="section-card-header">
          <div>
            <h3 id="realization-heading" className="section-card-title">
              {t('market.realizationTitle')}
            </h3>
            <div className="section-card-sub">{t('market.realizationSub')}</div>
          </div>
          <span className="mono-num" style={{ fontSize: '12px', color: 'var(--ink-muted)' }}>
            {activeTalukLabel} · RMS {mspYear}
          </span>
        </div>

        <div className="section-card-body">
          <div className="realization-grid">
            <form
              className="advisory-form"
              style={{
                padding: '12px',
                border: '1px solid var(--border-hairline)',
                borderRadius: '2px',
              }}
              onSubmit={handleComputeRealization}
              noValidate
            >
              <div className="form-field">
                <label htmlFor="real-yield" className="form-label">
                  <span>{t('market.expectedYield')}</span>
                </label>
                <input
                  id="real-yield"
                  type="number"
                  step="0.5"
                  min="0.5"
                  max="5000"
                  className={`form-input mono-num ${
                    calcErrors.yield_qtl ? 'form-input--error' : ''
                  }`}
                  value={calcForm.yield_qtl}
                  onChange={(e) => {
                    setCalcForm((prev) => ({ ...prev, yield_qtl: e.target.value }));
                    setCalcErrors((prev) => ({ ...prev, yield_qtl: undefined }));
                  }}
                />
                {calcErrors.yield_qtl && (
                  <span className="field-error">{calcErrors.yield_qtl}</span>
                )}
              </div>

              <div className="form-field">
                <label htmlFor="real-apmc" className="form-label">
                  <span>{t('market.targetApmc')}</span>
                </label>
                <select
                  id="real-apmc"
                  className="form-select"
                  value={calcForm.apmc_name}
                  onChange={(e) =>
                    setCalcForm((prev) => ({ ...prev, apmc_name: e.target.value }))
                  }
                >
                  {APMC_LIST.map((yard) => (
                    <option key={yard} value={yard}>
                      {formatApmcName(yard, t)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-field">
                <label htmlFor="real-acreage" className="form-label">
                  <span>{t('market.acreage')}</span>
                </label>
                <input
                  id="real-acreage"
                  type="number"
                  step="0.25"
                  min="0.25"
                  max="500"
                  className={`form-input mono-num ${
                    calcErrors.acreage ? 'form-input--error' : ''
                  }`}
                  value={calcForm.acreage}
                  onChange={(e) => {
                    setCalcForm((prev) => ({ ...prev, acreage: e.target.value }));
                    setCalcErrors((prev) => ({ ...prev, acreage: undefined }));
                  }}
                />
                {calcErrors.acreage && (
                  <span className="field-error">{calcErrors.acreage}</span>
                )}
              </div>

              <button type="submit" className="primary-btn" disabled={calcLoading}>
                {calcLoading ? t('market.calculatingBtn') : t('market.calcBtn')}
              </button>
            </form>

            <div className="advisory-workspace">
              {calcError && (
                <AlertBanner
                  severity="alert"
                  title={t('alerts.realizationErrorTitle')}
                  message={calcError}
                  actionLabel={t('alerts.retry')}
                  onAction={() => handleComputeRealization({ preventDefault: () => {} })}
                  dismissLabel={t('alerts.dismiss')}
                  onDismiss={() => setCalcError('')}
                />
              )}

              {calcLoading ? (
                <div style={{ border: '1px solid var(--border-hairline)', borderRadius: '2px' }}>
                  <LoadingSkeleton rows={4} label="Calculating net realization" />
                </div>
              ) : !realization ? (
                <div
                  style={{
                    padding: '16px',
                    border: '1px solid var(--border-hairline)',
                    borderRadius: '2px',
                    color: 'var(--ink-secondary)',
                    fontSize: '13px',
                  }}
                >
                  {t('commonUnits.realizationPrompt', {
                    msp: activeMspVal.toLocaleString('en-IN'),
                  })}
                </div>
              ) : (
                <>
                  <div className="realization-metrics">
                    <div className="realization-cell">
                      <div className="receipt-label">{t('market.grossValue')}</div>
                      <div className="receipt-val mono-num">
                        ₹{Number(realization.gross_revenue_inr).toLocaleString('en-IN')}
                      </div>
                      <div style={{ fontSize: '11px', color: 'var(--ink-muted)' }} className="mono-num">
                        @ ₹{Number(realization.modal_price_qtl).toLocaleString('en-IN')}/qtl
                      </div>
                    </div>

                    <div className="realization-cell">
                      <div className="receipt-label">{t('market.deductions')}</div>
                      <div className="receipt-val mono-num" style={{ color: 'var(--alert-red)' }}>
                        -₹{Number(realization.total_marketing_cost_inr).toLocaleString('en-IN')}
                      </div>
                      <div style={{ fontSize: '11px', color: 'var(--ink-muted)' }} className="mono-num">
                        {Number(realization.haulage_km).toFixed(1)} km · Trans ₹
                        {Number(realization.transport_cost_inr).toLocaleString('en-IN')} + Hamali ₹
                        {Number(realization.hamali_weighment_inr).toLocaleString('en-IN')} + Fee ₹
                        {Number(realization.apmc_commission_inr).toLocaleString('en-IN')}
                      </div>
                    </div>

                    <div className="realization-cell">
                      <div className="receipt-label">{t('market.netInHand')}</div>
                      <div
                        className="receipt-val mono-num"
                        style={{ color: 'var(--accent-green)' }}
                      >
                        ₹{Number(realization.net_realization_inr).toLocaleString('en-IN')}
                      </div>
                      <div style={{ fontSize: '11px', color: 'var(--ink-muted)' }} className="mono-num">
                        {t('market.netPerQtl')}: ₹
                        {Number(realization.net_price_per_qtl).toLocaleString('en-IN')}
                      </div>
                    </div>
                  </div>

                  <div className="realization-metrics">
                    <div className="realization-cell">
                      <div className="receipt-label">{t('market.vsNafedMsp')}</div>
                      <div
                        className={`receipt-val mono-num ${
                          realization.net_vs_msp_inr >= 0
                            ? 'kpi-delta--pos'
                            : 'kpi-delta--neg'
                        }`}
                      >
                        {realization.net_vs_msp_inr >= 0 ? '+' : ''}
                        ₹{Number(realization.net_vs_msp_inr).toLocaleString('en-IN')}
                      </div>
                      <div style={{ fontSize: '11px', color: 'var(--ink-muted)' }} className="mono-num">
                        RMS {realization.msp_year} (₹
                        {Number(realization.msp_inr_qtl).toLocaleString('en-IN')}/qtl)
                      </div>
                    </div>

                    <div className="realization-cell">
                      <div className="receipt-label">{t('market.perAcreNet')}</div>
                      <div className="receipt-val mono-num">
                        ₹
                        {Math.round(
                          Number(realization.net_realization_inr) / parsedAcreage
                        ).toLocaleString('en-IN')}
                      </div>
                      <div style={{ fontSize: '11px', color: 'var(--ink-muted)' }} className="mono-num">
                        {parsedAcreage} {t('commonUnits.acresLabel')}
                      </div>
                    </div>

                    <div className="realization-cell">
                      <div className="receipt-label">{t('market.productivity')}</div>
                      <div className="receipt-val mono-num">
                        {(Number(realization.yield_qtl) / parsedAcreage).toFixed(2)} {t('commonUnits.qtlPerAcre')}
                      </div>
                      <div style={{ fontSize: '11px', color: 'var(--ink-muted)' }}>
                        {formatApmcName(realization.apmc_name, t)} ({realization.variety})
                      </div>
                    </div>
                  </div>

                  <div
                    style={{
                      padding: '10px 12px',
                      border: '1px solid var(--border-hairline)',
                      borderLeft: `4px solid ${
                        realization.net_vs_msp_inr >= 0
                          ? 'var(--accent-green)'
                          : 'var(--alert-red)'
                      }`,
                      backgroundColor: 'var(--bg-subtle)',
                      fontSize: '13px',
                    }}
                  >
                    {realization.recommendation_note}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
