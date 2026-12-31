import { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  ArrowRight,
  Calculator,
  MapPin,
  TrendingDown,
  TrendingUp,
  Truck,
  Wallet,
} from 'lucide-react';
import { computeMarketRealization, fetchMarketPrices } from '../api/client';
import { AlertBanner } from '../components/AlertBanner';
import { MandiMarketIllustration } from '../components/illustrations/AgriIllustrations';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { ReadAloudButton } from '../components/voice/ReadAloudButton';
import { useApp } from '../context/AppContext';
import { formatApmcName } from '../i18n/domainLabels';

const APMC_TABS = [
  { id: 'all', labelEn: 'All Avg', labelKn: 'ಸರಾಸರಿ' },
  { id: 'Gadag', labelEn: 'Gadag', labelKn: 'ಗದಗ' },
  { id: 'Rona', labelEn: 'Rona', labelKn: 'ರೋಣ' },
  { id: 'Laxmeshwar', labelEn: 'Laxmeshwar', labelKn: 'ಲಕ್ಷ್ಮೇಶ್ವರ' },
  { id: 'Mundaragi', labelEn: 'Mundaragi', labelKn: 'ಮುಂಡರಗಿ' },
  { id: 'Nargund', labelEn: 'Nargund', labelKn: 'ನರಗುಂದ' },
];

const VARIETIES = [
  'JG-11',
  'Super Annigeri-1',
  'JAKI-9218',
  'JG-14',
  'Kabuli Kripa',
];

const APMC_LIST = ['Gadag', 'Rona', 'Laxmeshwar', 'Mundaragi', 'Nargund'];

function formatShortDate(iso) {
  if (!iso) return '';
  const parts = String(iso).split('-');
  if (parts.length !== 3) return iso;
  const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
}

/** Responsive inline-SVG trend chart (scales smoothly 320px → desktop, zero horizontal scroll) */
function ResponsiveTrendChart({ series, activeMsp, mspYear, isKn }) {
  const [selectedIdx, setSelectedIdx] = useState(null);

  const points = useMemo(() => {
    if (!Array.isArray(series) || series.length === 0) return [];
    const byDate = new Map();
    for (const row of series) {
      const date = row.recorded_date;
      if (!byDate.has(date)) byDate.set(date, []);
      byDate.get(date).push(row);
    }
    return [...byDate.entries()]
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([date, rows]) => {
        const modal = Math.round(
          rows.reduce((sum, r) => sum + Number(r.modal_price_qtl || 0), 0) / rows.length
        );
        const min = Math.min(...rows.map((r) => Number(r.min_price_qtl || modal)));
        const max = Math.max(...rows.map((r) => Number(r.max_price_qtl || modal)));
        const arrivals = Number(
          rows.reduce((sum, r) => sum + Number(r.arrivals_tonnes || 0), 0).toFixed(1)
        );
        return { date, label: formatShortDate(date), modal, min, max, arrivals };
      });
  }, [series]);

  if (points.length === 0) {
    return (
      <div className="mk-empty">
        {isKn ? 'ಈ ಆಯ್ಕೆಗೆ ಬೆಲೆ ಇತಿಹಾಸ ಲಭ್ಯವಿಲ್ಲ.' : 'No price history available for this selection.'}
      </div>
    );
  }

  const activeIdx =
    selectedIdx !== null && selectedIdx < points.length ? selectedIdx : points.length - 1;
  const activePt = points[activeIdx];
  const delta = activePt.modal - activeMsp;

  // Compact SVG coordinate space (fits mobile screens with large crisp text)
  const W = 400;
  const H = 205;
  const P = { top: 22, right: 18, bottom: 32, left: 52 };
  const PW = W - P.left - P.right;
  const PH = H - P.top - P.bottom;

  const vals = points.flatMap((p) => [p.min, p.max, p.modal]).concat([activeMsp]);
  const rawMin = Math.min(...vals);
  const rawMax = Math.max(...vals);
  const pad = Math.max(80, (rawMax - rawMin) * 0.16);
  const yMin = Math.floor((rawMin - pad) / 50) * 50;
  const yMax = Math.ceil((rawMax + pad) / 50) * 50;

  const xFor = (i) =>
    points.length === 1 ? P.left + PW / 2 : P.left + (i / (points.length - 1)) * PW;
  const yFor = (v) => P.top + PH - ((v - yMin) / Math.max(1, yMax - yMin)) * PH;

  const linePath = points
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${xFor(i).toFixed(1)} ${yFor(pt.modal).toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L ${xFor(points.length - 1).toFixed(1)} ${(P.top + PH).toFixed(1)} L ${xFor(0).toFixed(1)} ${(P.top + PH).toFixed(1)} Z`;

  const yTicks = [yMin, Math.round((yMin + yMax) / 2), yMax];
  const mspY = yFor(activeMsp);
  // Show at most 4 evenly spaced x labels so labels never collide on 320px phones
  const labelStep = Math.max(1, Math.ceil((points.length - 1) / 3));

  return (
    <div className="mk-chart-box">
      <div className="mk-chart-legend">
        <span className="mk-legend-item">
          <span className="mk-leg-line" style={{ background: '#176B45' }} />
          <span>{isKn ? 'ಮಂಡಿ ದರ' : 'Modal Price'}</span>
        </span>
        <span className="mk-legend-item">
          <span className="mk-leg-dash" />
          <span>MSP ₹{activeMsp.toLocaleString('en-IN')}</span>
        </span>
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="mk-trend-svg"
        role="img"
        aria-label={isKn ? 'ವಾರದ ಕಡಲೆ ಬೆಲೆ ಗ್ರಾಫ್' : 'Weekly Bengal gram price trend'}
      >
        <defs>
          <linearGradient id="mkAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#176B45" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#176B45" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {/* Horizontal gridlines + Y ticks */}
        {yTicks.map((val) => {
          const y = yFor(val);
          return (
            <g key={val}>
              <line x1={P.left} x2={W - P.right} y1={y} y2={y} stroke="#E4ECE2" strokeWidth="1" />
              <text x={P.left - 7} y={y + 4} textAnchor="end" fontSize="11" fill="#52645A" fontWeight="600">
                ₹{val.toLocaleString('en-IN')}
              </text>
            </g>
          );
        })}

        {/* MSP Dashed Benchmark Line */}
        <line
          x1={P.left}
          x2={W - P.right}
          y1={mspY}
          y2={mspY}
          stroke="#B45309"
          strokeWidth="1.6"
          strokeDasharray="5 4"
        />
        <text x={W - P.right} y={Math.max(12, mspY - 5)} textAnchor="end" fontSize="10" fill="#B45309" fontWeight="800">
          MSP ₹{activeMsp.toLocaleString('en-IN')}
        </text>

        {/* Soft area + main modal line */}
        <path d={areaPath} fill="url(#mkAreaGrad)" />
        <path d={linePath} fill="none" stroke="#176B45" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />

        {/* Tap points + X axis labels */}
        {points.map((pt, i) => {
          const cx = xFor(i);
          const cy = yFor(pt.modal);
          const isSel = i === activeIdx;
          const showLbl = i === 0 || i === points.length - 1 || i % labelStep === 0;
          return (
            <g key={pt.date}>
              {isSel && (
                <line x1={cx} x2={cx} y1={P.top} y2={P.top + PH} stroke="#9EB39C" strokeWidth="1" strokeDasharray="3 3" />
              )}
              <circle
                cx={cx}
                cy={cy}
                r={isSel ? 6 : 3.5}
                fill={isSel ? '#F2B84B' : '#176B45'}
                stroke="#FFFFFF"
                strokeWidth={isSel ? 2 : 1.5}
              />
              <circle
                cx={cx}
                cy={cy}
                r="18"
                fill="transparent"
                style={{ cursor: 'pointer' }}
                onClick={() => setSelectedIdx(i)}
              />
              {showLbl && (
                <text x={cx} y={H - 8} textAnchor="middle" fontSize="10.5" fill="#52645A" fontWeight="600">
                  {pt.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>

      {/* Selected point instant readout */}
      <div className="mk-readout-grid">
        <div className="mk-readout-cell">
          <span>{activePt.label}</span>
          <strong className="mono-num">₹{activePt.modal.toLocaleString('en-IN')}/qtl</strong>
        </div>
        <div className="mk-readout-cell">
          <span>{isKn ? 'ಕನಿಷ್ಠ–ಗರಿಷ್ಠ' : 'Min – Max'}</span>
          <strong className="mono-num">
            ₹{activePt.min.toLocaleString('en-IN')}–{activePt.max.toLocaleString('en-IN')}
          </strong>
        </div>
        <div className="mk-readout-cell">
          <span>vs MSP ({mspYear})</span>
          <strong className={`mono-num ${delta >= 0 ? 'mk-pos' : 'mk-neg'}`}>
            {delta >= 0 ? '+' : ''}₹{delta.toLocaleString('en-IN')}
          </strong>
        </div>
        <div className="mk-readout-cell">
          <span>{isKn ? 'ಆವಕ' : 'Arrivals'}</span>
          <strong className="mono-num">{activePt.arrivals} t</strong>
        </div>
      </div>
    </div>
  );
}

export function MarketLedger() {
  const { lang, selectedTalukRecord, translateDynamicTexts, t } = useApp();
  const location = useLocation();
  const isKn = lang === 'kn';

  const [activeTab, setActiveTab] = useState(
    location.hash === '#calculator' ? 'profit' : 'prices'
  ); // 'prices' | 'trend' | 'profit'

  useEffect(() => {
    if (location.hash === '#calculator') {
      setActiveTab('profit');
    }
  }, [location.hash]);
  const [selectedApmc, setSelectedApmc] = useState('all');
  const [variety, setVariety] = useState('JG-11');
  const [mspYear, setMspYear] = useState('2027-28');
  const [sortBy, setSortBy] = useState('price'); // 'price' | 'nearest' | 'arrivals'

  const [marketData, setMarketData] = useState(null);
  const [loadingPrices, setLoadingPrices] = useState(false);
  const [marketError, setMarketError] = useState('');
  const [reloadNonce, setReloadNonce] = useState(0);

  // Profit calculator state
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
      { apmc: selectedApmc, mspYear, variety, taluk: selectedTalukRecord.id },
      { signal: controller.signal, timeoutMs: 15000 }
    )
      .then((res) => setMarketData(res))
      .catch((err) => {
        if (err && err.name === 'AbortError') return;
        setMarketError(err?.message || 'Failed to fetch APMC market prices.');
      })
      .finally(() => setLoadingPrices(false));
    return () => controller.abort();
  }, [selectedApmc, mspYear, variety, selectedTalukRecord.id, reloadNonce]);

  const activeMspVal = mspYear === '2027-28' ? 5958 : 5875;
  const prodCost = marketData?.msp_benchmark?.production_cost_inr_qtl || 3751;
  const activeTalukLabel = isKn ? selectedTalukRecord.name_kn : selectedTalukRecord.name_en;

  const sortedLedger = useMemo(() => {
    const rows = marketData?.ledger ? [...marketData.ledger] : [];
    rows.sort((a, b) => {
      if (sortBy === 'nearest') {
        return Number(a.haulage_km ?? 999) - Number(b.haulage_km ?? 999);
      }
      if (sortBy === 'arrivals') {
        return Number(b.arrivals_tonnes ?? 0) - Number(a.arrivals_tonnes ?? 0);
      }
      return Number(b.modal_price_qtl ?? 0) - Number(a.modal_price_qtl ?? 0);
    });
    return rows;
  }, [marketData, sortBy]);

  const bestYard = useMemo(() => {
    const rows = marketData?.ledger || [];
    if (rows.length === 0) return null;
    return rows.reduce((best, r) =>
      Number(r.modal_price_qtl) > Number(best.modal_price_qtl) ? r : best
    );
  }, [marketData]);

  // Scale for horizontal bar comparison chart (MSP sits clearly visible inside track)
  const barBounds = useMemo(() => {
    const vals = (marketData?.ledger || []).map((r) => Number(r.modal_price_qtl || 0));
    vals.push(activeMspVal);
    const min = Math.floor((Math.min(...vals) - 250) / 100) * 100;
    const max = Math.ceil((Math.max(...vals) + 150) / 100) * 100;
    const span = Math.max(400, max - min);
    return {
      min,
      max,
      pctFor: (v) => Math.max(4, Math.min(100, ((v - min) / span) * 100)),
    };
  }, [marketData, activeMspVal]);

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
      setCalcError(err?.message || 'Failed to compute profit.');
    } finally {
      setCalcLoading(false);
    }
  }

  function openCalculatorForYard(yardName) {
    setCalcForm((prev) => ({ ...prev, apmc_name: yardName }));
    setActiveTab('profit');
  }

  const parsedAcreage = Number(calcForm.acreage) > 0 ? Number(calcForm.acreage) : 1;
  const bestDelta = bestYard ? Number(bestYard.modal_price_qtl) - activeMspVal : 0;
  const recordedDate = bestYard?.recorded_date ? formatShortDate(bestYard.recorded_date) : '';

  const speechEn = bestYard
    ? `Highest rate is ${bestYard.apmc_name} at ₹${Number(bestYard.modal_price_qtl)} per quintal, ${
        bestDelta >= 0 ? `₹${bestDelta} above` : `₹${Math.abs(bestDelta)} below`
      } MSP ₹${activeMspVal}.`
    : `MSP benchmark is ₹${activeMspVal} per quintal.`;

  const speechKn = bestYard
    ? `ಇಂದಿನ ಅತಿ ಹೆಚ್ಚು ದರ ${formatApmcName(bestYard.apmc_name, t)} ಮಂಡಿಯಲ್ಲಿ ₹${Number(
        bestYard.modal_price_qtl
      )} ಇದೆ. ಇದು ಎಂಎಸ್‌ಪಿ ₹${activeMspVal} ಗಿಂತ ₹${Math.abs(bestDelta)} ${
        bestDelta >= 0 ? 'ಹೆಚ್ಚು' : 'ಕಡಿಮೆ'
      }.`
    : `ಎಂಎಸ್‌ಪಿ ದರ ₹${activeMspVal} ಇದೆ.`;

  return (
    <div className="view-stack">
      {/* Compact Earnings-First Hero */}
      <section className="mk-hero">
        <div className="mk-hero-main">
          <div className="mk-hero-eyebrow">
            {isKn ? `ಮಂಡಿ ದರ · ${activeTalukLabel}` : `Mandi & Profit · ${activeTalukLabel}`}
            {recordedDate ? ` · ${recordedDate}` : ''}
          </div>

          {bestYard ? (
            <div className="mk-hero-price-row">
              <div>
                <div className="mk-hero-yard">
                  {isKn ? 'ಅತಿ ಹೆಚ್ಚು ದರ:' : 'Best Rate:'}{' '}
                  {formatApmcName(bestYard.apmc_name, t)}
                </div>
                <div className="mk-hero-price mono-num">
                  ₹{Number(bestYard.modal_price_qtl).toLocaleString('en-IN')}
                  <span>/{isKn ? 'ಕ್ವಿಂ' : 'qtl'}</span>
                </div>
              </div>
              <div className={`mk-msp-badge ${bestDelta >= 0 ? 'is-pos' : 'is-neg'}`}>
                {bestDelta >= 0 ? <TrendingUp size={15} /> : <TrendingDown size={15} />}
                <span className="mono-num">
                  {bestDelta >= 0 ? '+' : ''}₹{bestDelta.toLocaleString('en-IN')} vs MSP
                </span>
              </div>
            </div>
          ) : (
            <div className="mk-hero-price mono-num">
              MSP ₹{activeMspVal.toLocaleString('en-IN')}
              <span>/{isKn ? 'ಕ್ವಿಂ' : 'qtl'}</span>
            </div>
          )}

          <div className="mk-hero-controls">
            <select
              aria-label={isKn ? 'ತಳಿ ಆಯ್ಕೆ' : 'Crop variety'}
              className="mk-hero-select"
              value={variety}
              onChange={(e) => setVariety(e.target.value)}
            >
              {VARIETIES.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="mk-hero-msp-btn"
              onClick={() => setMspYear((y) => (y === '2027-28' ? '2026-27' : '2027-28'))}
            >
              MSP {mspYear}: ₹{activeMspVal.toLocaleString('en-IN')}
            </button>
            <ReadAloudButton speakKey="market_hero_summary" textEn={speechEn} textKn={speechKn} />
          </div>
        </div>

        <div className="mk-hero-art">
          <MandiMarketIllustration size={76} />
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

      {/* Clean 3-Tab Pill Switcher (No endless scrolling!) */}
      <div className="mk-tabs" role="tablist" aria-label={isKn ? 'ಮಾರುಕಟ್ಟೆ ವಿಭಾಗಗಳು' : 'Market sections'}>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'prices'}
          className={`mk-tab ${activeTab === 'prices' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('prices')}
        >
          <TrendingUp size={16} />
          <span>{isKn ? 'ಇಂದಿನ ದರ' : "Today's Rates"}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'trend'}
          className={`mk-tab ${activeTab === 'trend' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('trend')}
        >
          <Wallet size={16} />
          <span>{isKn ? 'ಬೆಲೆ ಏರಿಳಿತ' : 'Price Trend'}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'profit'}
          className={`mk-tab ${activeTab === 'profit' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('profit')}
        >
          <Calculator size={16} />
          <span>{isKn ? 'ಲಾಭ ಲೆಕ್ಕ' : 'Profit Calc'}</span>
        </button>
      </div>

      {/* TAB 1: Visual 5-APMC Bar Comparison (Zero sideways scroll!) */}
      {activeTab === 'prices' && (
        <section className="mk-card">
          <div className="mk-card-head">
            <div>
              <h3 className="mk-card-title">
                {isKn ? '5 ಎಪಿಎಂಸಿ ಮಂಡಿ ಹೋಲಿಕೆ' : '5-APMC Price Comparison'}
              </h3>
              <p className="mk-card-sub">
                {isKn
                  ? `ಕೋಡು = ಎಂಎಸ್‌ಪಿ ₹${activeMspVal.toLocaleString('en-IN')} · ಮಂಡಿ ಟ್ಯಾಪ್ ಮಾಡಿ ಲಾಭ ಲೆಕ್ಕಿಸಿ`
                  : `Dashed line = MSP ₹${activeMspVal.toLocaleString('en-IN')} · Tap any market for net profit`}
              </p>
            </div>
            <div className="mk-sort-pills">
              {[
                { id: 'price', en: 'High Rate', kn: 'ಹೆಚ್ಚು ದರ' },
                { id: 'nearest', en: 'Nearest', kn: 'ಹತ್ತಿರ' },
                { id: 'arrivals', en: 'Arrivals', kn: 'ಆವಕ' },
              ].map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className={`mk-sort-pill ${sortBy === s.id ? 'is-active' : ''}`}
                  onClick={() => setSortBy(s.id)}
                >
                  {isKn ? s.kn : s.en}
                </button>
              ))}
            </div>
          </div>

          {loadingPrices && sortedLedger.length === 0 ? (
            <LoadingSkeleton rows={4} label="Loading APMC prices" />
          ) : sortedLedger.length === 0 ? (
            <div className="mk-empty">{t('market.chartEmpty')}</div>
          ) : (
            <div className="mk-yard-list">
              {sortedLedger.map((row) => {
                const modal = Number(row.modal_price_qtl || 0);
                const delta = Number(row.vs_msp_delta ?? modal - activeMspVal);
                const isPos = delta >= 0;
                const isNearest =
                  String(row.apmc_name || '').toLowerCase() ===
                  String(selectedTalukRecord.nearest_apmc || '').toLowerCase();
                const isBest = bestYard && row.apmc_name === bestYard.apmc_name;
                const barWidth = barBounds.pctFor(modal);
                const mspLeft = barBounds.pctFor(activeMspVal);

                return (
                  <button
                    key={row.apmc_name}
                    type="button"
                    className={`mk-yard-card ${isBest ? 'is-best' : ''}`}
                    onClick={() => openCalculatorForYard(row.apmc_name)}
                  >
                    <div className="mk-yard-top">
                      <div className="mk-yard-name-wrap">
                        <strong>{formatApmcName(row.apmc_name, t)}</strong>
                        {isBest && (
                          <span className="mk-chip mk-chip--best">
                            {isKn ? 'ಅತಿ ಹೆಚ್ಚು' : 'Best'}
                          </span>
                        )}
                        {isNearest && (
                          <span className="mk-chip mk-chip--near">
                            <MapPin size={10} />
                            {isKn ? 'ಹತ್ತಿರ' : 'Nearest'}
                          </span>
                        )}
                      </div>
                      <div className="mk-yard-price-wrap">
                        <strong className="mk-yard-price mono-num">
                          ₹{modal.toLocaleString('en-IN')}
                        </strong>
                        <span className={`mk-yard-delta mono-num ${isPos ? 'mk-pos' : 'mk-neg'}`}>
                          {isPos ? '+' : ''}₹{Math.round(delta).toLocaleString('en-IN')}
                        </span>
                      </div>
                    </div>

                    {/* Visual Horizontal Comparison Bar with MSP Marker */}
                    <div className="mk-bar-track" aria-hidden="true">
                      <div
                        className={`mk-bar-fill ${isPos ? 'is-pos' : 'is-neg'}`}
                        style={{ width: `${barWidth}%` }}
                      />
                      <span className="mk-bar-msp-line" style={{ left: `${mspLeft}%` }} />
                    </div>

                    <div className="mk-yard-meta">
                      <span className="mono-num">
                        {isKn ? 'ಕನಿಷ್ಠ–ಗರಿಷ್ಠ' : 'Range'}: ₹{Number(row.min_price_qtl).toLocaleString('en-IN')}–{Number(row.max_price_qtl).toLocaleString('en-IN')}
                      </span>
                      <span className="mono-num">
                        {row.haulage_km != null ? `${Number(row.haulage_km).toFixed(1)} km · ` : ''}
                        {Number(row.arrivals_tonnes).toFixed(1)} t
                      </span>
                      <span className="mk-calc-hint">
                        {isKn ? 'ಲಾಭ →' : 'Profit'} <ArrowRight size={12} />
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          <div className="mk-cost-strip">
            <span>
              {isKn ? 'ಸರಾಸರಿ ಉತ್ಪಾದನಾ ವೆಚ್ಚ:' : 'Est. Farming Cost:'}{' '}
              <strong className="mono-num">₹{prodCost.toLocaleString('en-IN')}/qtl</strong>
            </span>
            <span>
              {isKn ? 'ಎಂಎಸ್‌ಪಿ ಲಾಭ:' : 'MSP Margin:'}{' '}
              <strong className="mk-pos mono-num">
                +₹{(activeMspVal - prodCost).toLocaleString('en-IN')}/qtl
              </strong>
            </span>
          </div>
        </section>
      )}

      {/* TAB 2: Responsive Weekly Price Trend Chart (Zero clipping!) */}
      {activeTab === 'trend' && (
        <section className="mk-card">
          <div className="mk-card-head">
            <div>
              <h3 className="mk-card-title">
                {isKn ? '8-ವಾರದ ಬೆಲೆ ಏರಿಳಿತ' : '8-Week Price Trend'}
              </h3>
              <p className="mk-card-sub">
                {isKn
                  ? 'ವಿವರ ನೋಡಲು ಗ್ರಾಫ್‌ನ ಯಾವುದೇ ಬಿಂದುವನ್ನು ಟ್ಯಾಪ್ ಮಾಡಿ'
                  : 'Tap any point on the chart to inspect rate & arrivals'}
              </p>
            </div>
          </div>

          <div className="mk-apmc-scroll" role="tablist" aria-label="APMC Yard Filter">
            {APMC_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={selectedApmc === tab.id}
                className={`mk-apmc-pill ${selectedApmc === tab.id ? 'is-active' : ''}`}
                onClick={() => setSelectedApmc(tab.id)}
              >
                {isKn ? tab.labelKn : tab.labelEn}
              </button>
            ))}
          </div>

          {loadingPrices && !marketData ? (
            <LoadingSkeleton rows={4} label="Loading chart" />
          ) : (
            <ResponsiveTrendChart
              series={marketData?.series || []}
              activeMsp={activeMspVal}
              mspYear={mspYear}
              isKn={isKn}
            />
          )}
        </section>
      )}

      {/* TAB 3: Visual Net Profit Calculator */}
      {activeTab === 'profit' && (
        <section id="calculator" className="mk-card">
          <div className="mk-card-head">
            <div>
              <h3 className="mk-card-title">
                {isKn ? 'ನಿವ್ವಳ ಲಾಭ ಲೆಕ್ಕಾಚಾರ' : 'Net Profit Calculator'}
              </h3>
              <p className="mk-card-sub">
                {isKn
                  ? 'ಸಾಗಾಣಿಕೆ, ಹಮಾಲಿ ಮತ್ತು 1.5% ಶುಲ್ಕ ಕಳೆದು ಕೈಗೆ ಸಿಗುವ ಹಣ'
                  : 'Money in hand after transport, hamali & 1.5% mandi fee'}
              </p>
            </div>
          </div>

          <div className="mk-calc-layout">
            <form className="mk-calc-form" onSubmit={handleComputeRealization} noValidate>
              <div className="mk-field">
                <label htmlFor="real-yield">{isKn ? 'ಇಳುವರಿ (ಕ್ವಿಂಟಾಲ್)' : 'Expected Yield (qtl)'}</label>
                <input
                  id="real-yield"
                  type="number"
                  step="0.5"
                  min="0.5"
                  max="5000"
                  className={`form-control mono-num ${calcErrors.yield_qtl ? 'form-input--error' : ''}`}
                  value={calcForm.yield_qtl}
                  onChange={(e) => {
                    setCalcForm((prev) => ({ ...prev, yield_qtl: e.target.value }));
                    setCalcErrors((prev) => ({ ...prev, yield_qtl: undefined }));
                  }}
                />
                {calcErrors.yield_qtl && <span className="field-error">{calcErrors.yield_qtl}</span>}
              </div>

              <div className="mk-field">
                <label htmlFor="real-apmc">{isKn ? 'ಮಂಡಿ ಆಯ್ಕೆ' : 'Mandi Yard'}</label>
                <select
                  id="real-apmc"
                  className="form-control"
                  value={calcForm.apmc_name}
                  onChange={(e) => setCalcForm((prev) => ({ ...prev, apmc_name: e.target.value }))}
                >
                  {APMC_LIST.map((yard) => (
                    <option key={yard} value={yard}>
                      {formatApmcName(yard, t)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="mk-field">
                <label htmlFor="real-acreage">{isKn ? 'ಭೂಮಿ (ಎಕರೆ)' : 'Area (Acres)'}</label>
                <input
                  id="real-acreage"
                  type="number"
                  step="0.25"
                  min="0.25"
                  max="500"
                  className={`form-control mono-num ${calcErrors.acreage ? 'form-input--error' : ''}`}
                  value={calcForm.acreage}
                  onChange={(e) => {
                    setCalcForm((prev) => ({ ...prev, acreage: e.target.value }));
                    setCalcErrors((prev) => ({ ...prev, acreage: undefined }));
                  }}
                />
                {calcErrors.acreage && <span className="field-error">{calcErrors.acreage}</span>}
              </div>

              <button type="submit" className="btn-primary" disabled={calcLoading}>
                <Calculator size={17} />
                <span>
                  {calcLoading
                    ? isKn ? 'ಲೆಕ್ಕಿಸುತ್ತಿದೆ...' : 'Calculating...'
                    : isKn ? 'ನಿವ್ವಳ ಆದಾಯ ಲೆಕ್ಕಿಸಿ' : 'Calculate Profit'}
                </span>
              </button>
            </form>

            <div className="mk-calc-result">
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
                <LoadingSkeleton rows={4} label="Calculating profit" />
              ) : !realization ? (
                <div className="mk-calc-placeholder">
                  <Truck size={30} color="#176B45" />
                  <strong>
                    {isKn
                      ? 'ಮೇಲಿನ ಬಟನ್ ಒತ್ತಿ ನಿಮ್ಮ ನಿವ್ವಳ ಆದಾಯ ನೋಡಿ'
                      : 'Tap Calculate Profit to see your in-hand earnings'}
                  </strong>
                  <span>
                    {isKn
                      ? `MSP ₹${activeMspVal.toLocaleString('en-IN')}/ಕ್ವಿಂ ಹೋಲಿಕೆಯೊಂದಿಗೆ`
                      : `Includes transport, hamali, 1.5% fee & MSP ₹${activeMspVal.toLocaleString('en-IN')} check`}
                  </span>
                </div>
              ) : (
                <>
                  {/* Visual Earnings Split Bar */}
                  {(() => {
                    const gross = Math.max(1, Number(realization.gross_revenue_inr || 0));
                    const net = Math.max(0, Number(realization.net_realization_inr || 0));
                    const ded = Math.max(0, Number(realization.total_marketing_cost_inr || 0));
                    const netPct = Math.round((net / gross) * 100);
                    const dedPct = Math.max(1, 100 - netPct);
                    return (
                      <div className="mk-split-card">
                        <div className="mk-split-head">
                          <span>{isKn ? 'ಕೈಗೆ ಸಿಗುವ ಹಣ' : 'You Keep'} ({netPct}%)</span>
                          <span className="mk-neg">{isKn ? 'ಖರ್ಚು' : 'Costs'} ({dedPct}%)</span>
                        </div>
                        <div className="mk-split-bar">
                          <div className="mk-split-net" style={{ width: `${netPct}%` }} />
                          <div className="mk-split-ded" style={{ width: `${dedPct}%` }} />
                        </div>
                      </div>
                    );
                  })()}

                  <div className="mk-kpi-grid">
                    <div className="mk-kpi-box mk-kpi-box--net">
                      <span>{isKn ? 'ನಿವ್ವಳ ಆದಾಯ (ಕೈಗೆ)' : 'Net In-Hand'}</span>
                      <strong className="mono-num">
                        ₹{Number(realization.net_realization_inr).toLocaleString('en-IN')}
                      </strong>
                      <small className="mono-num">
                        ₹{Number(realization.net_price_per_qtl).toLocaleString('en-IN')}/qtl
                      </small>
                    </div>

                    <div className="mk-kpi-box">
                      <span>{isKn ? 'MSP ಹೋಲಿಕೆ' : 'vs MSP'}</span>
                      <strong className={`mono-num ${realization.net_vs_msp_inr >= 0 ? 'mk-pos' : 'mk-neg'}`}>
                        {realization.net_vs_msp_inr >= 0 ? '+' : ''}
                        ₹{Number(realization.net_vs_msp_inr).toLocaleString('en-IN')}
                      </strong>
                      <small className="mono-num">RMS {realization.msp_year}</small>
                    </div>

                    <div className="mk-kpi-box">
                      <span>{isKn ? 'ಒಟ್ಟು ಮೌಲ್ಯ' : 'Gross Value'}</span>
                      <strong className="mono-num">
                        ₹{Number(realization.gross_revenue_inr).toLocaleString('en-IN')}
                      </strong>
                      <small className="mono-num">
                        @ ₹{Number(realization.modal_price_qtl).toLocaleString('en-IN')}/qtl
                      </small>
                    </div>

                    <div className="mk-kpi-box">
                      <span>{isKn ? 'ಒಟ್ಟು ಕಡಿತ' : 'Total Costs'}</span>
                      <strong className="mono-num mk-neg">
                        -₹{Number(realization.total_marketing_cost_inr).toLocaleString('en-IN')}
                      </strong>
                      <small className="mono-num">
                        {Number(realization.haulage_km).toFixed(1)} km · Trans ₹{Number(realization.transport_cost_inr).toLocaleString('en-IN')}
                      </small>
                    </div>
                  </div>

                  <div className="mk-per-acre-strip">
                    <span>
                      {isKn ? 'ಎಕರೆಗೆ ಆದಾಯ:' : 'Per Acre Net:'}{' '}
                      <strong className="mono-num">
                        ₹{Math.round(Number(realization.net_realization_inr) / parsedAcreage).toLocaleString('en-IN')}
                      </strong>
                    </span>
                    <span className="mono-num">
                      {(Number(realization.yield_qtl) / parsedAcreage).toFixed(1)} qtl/ac
                    </span>
                  </div>

                  <div
                    className={`mk-advice-note ${realization.net_vs_msp_inr >= 0 ? 'is-pos' : 'is-warn'}`}
                  >
                    {realization.recommendation_note}
                  </div>
                </>
              )}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
