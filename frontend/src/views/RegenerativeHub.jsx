import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Camera,
  ChevronRight,
  ClipboardList,
  CloudSun,
  Droplets,
  Leaf,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Sprout,
  TrendingUp,
} from 'lucide-react';
import { fetchLiveRegenAssessment } from '../api/client';
import {
  BengalGramPodIllustration,
  FieldRecordIllustration,
  HarvestProfitIllustration,
  HelpDeskIllustration,
  SoilRootsIllustration,
} from '../components/illustrations/AgriIllustrations';
import { ReadAloudButton } from '../components/voice/ReadAloudButton';
import { useApp } from '../context/AppContext';

function ScoreRing({ score }) {
  const hasScore = score !== null && score !== undefined && Number.isFinite(Number(score));
  const numScore = hasScore ? Number(score) : 0;
  const radius = 52;
  const stroke = 10;
  const circ = 2 * Math.PI * radius;
  const pct = Math.max(0, Math.min(100, numScore));
  const offset = circ - (pct / 100) * circ;
  const ringColor = !hasScore
    ? 'rgba(255,255,255,0.4)'
    : pct >= 72
    ? '#F2B84B'
    : pct >= 50
    ? '#A3E635'
    : '#FCA5A5';

  return (
    <div
      style={{
        position: 'relative',
        width: 132,
        height: 132,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
      }}
      aria-label={hasScore ? `Regenerative score ${numScore} out of 100` : 'Insufficient data'}
    >
      <svg width="132" height="132" viewBox="0 0 132 132" style={{ transform: 'rotate(-90deg)' }}>
        <circle
          cx="66"
          cy="66"
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.22)"
          strokeWidth={stroke}
        />
        <circle
          cx="66"
          cy="66"
          r={radius}
          fill="none"
          stroke={ringColor}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={hasScore ? offset : circ}
          style={{ transition: 'stroke-dashoffset 450ms ease' }}
        />
      </svg>
      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          color: '#FFFFFF',
          lineHeight: 1.05,
        }}
      >
        <span className="mono-num" style={{ fontSize: 30, fontWeight: 800 }}>
          {hasScore ? numScore.toFixed(0) : '—'}
        </span>
        <span style={{ fontSize: 12, color: '#EAF5E9', fontWeight: 600 }}>/ 100</span>
      </div>
    </div>
  );
}

const THREE_YEAR_ROADMAP = [
  {
    year: 1,
    enTitle: 'Foundation & Biopriming',
    knTitle: 'ಬೀಜೋಪಚಾರ ಮತ್ತು ಹೊದಿಕೆ',
    enBody: 'Stop burning stubble, treat seeds with Trichoderma + Rhizobium + PSB, and apply 2 tonnes/acre compost.',
    knBody: 'ಬೆಳೆ ಉಳಿಕೆಯನ್ನು ಸುಡಬೇಡಿ; ಟ್ರೈಕೋಡರ್ಮಾ + ರೈಜೋಬಿಯಂ ಬೀಜೋಪಚಾರ ಮಾಡಿ ಮತ್ತು ಎಕರೆಗೆ 2 ಟನ್ ಗೊಬ್ಬರ ಬಳಸಿ.',
    enBefore: 'Bare soil & higher wilt risk',
    knBefore: 'ತೆರೆದ ಮಣ್ಣು, ಸೊರಗು ರೋಗ ಭೀತಿ',
    enAfter: 'Protected roots & saved moisture',
    knAfter: 'ಸುರಕ್ಷಿತ ಬೇರುಗಳು, ತೇವಾಂಶ ಉಳಿತಾಯ',
    Illustration: SoilRootsIllustration,
  },
  {
    year: 2,
    enTitle: 'Cereal-Pulse Break & Strip-Till',
    knTitle: 'ಜೋಳ/ಸಜ್ಜೆ ನಂತರ ಕಡಲೆ',
    enBody: 'Rotate Kharif sorghum or pearl millet before Rabi Bengal gram, add marigold/coriander border strips, and use NSKE 5%.',
    knBody: 'ಮುಂಗಾರು ಜೋಳ/ಸಜ್ಜೆ ನಂತರ ರಬಿ ಕಡಲೆ ಬೆಳೆಯಿರಿ; ಚೆಂಡು ಹೂವು/ಕೊತ್ತಂಬರಿ ಗಡಿ ಬೆಳೆ ಮತ್ತು ಬೇವಿನ ಕಷಾಯ ಬಳಸಿ.',
    enBefore: 'Repeating host-crop pressure',
    knBefore: 'ಮತ್ತೆ ಅದೇ ರೋಗದ ಒತ್ತಡ',
    enAfter: 'Natural pest balance & stronger roots',
    knAfter: 'ನೈಸರ್ಗಿಕ ಕೀಟ ನಿಯಂತ್ರಣ, ಬಲಿಷ್ಠ ಬೇರು',
    Illustration: BengalGramPodIllustration,
  },
  {
    year: 3,
    enTitle: 'Self-Sustaining Living Soil',
    knTitle: 'ಸ್ವಾವಲಂಬಿ ಜೀವಂತ ಮಣ್ಣು',
    enBody: 'Keep continuous residue cover, add bund Gliricidia loppings, and trim synthetic phosphate by 20–25% using SoilTest results.',
    knBody: 'ನಿರಂತರ ಬೆಳೆ ಹೊದಿಕೆ ಉಳಿಸಿ, ಬದುಗಳ ಹಸಿರೆಲೆ ಗೊಬ್ಬರ ಬಳಸಿ ಮತ್ತು ಮಣ್ಣು ಪರೀಕ್ಷೆ ಆಧರಿಸಿ ರಾಸಾಯನಿಕ ಗೊಬ್ಬರ 20–25% ಕಡಿಮೆ ಮಾಡಿ.',
    enBefore: 'Higher chemical input bills',
    knBefore: 'ಹೆಚ್ಚಿನ ರಾಸಾಯನಿಕ ಖರ್ಚು',
    enAfter: 'Drought-resilient & lower cost',
    knAfter: 'ಬರಗಾಲ ಸಹನೆ ಮತ್ತು ಕಡಿಮೆ ಖರ್ಚು',
    Illustration: HarvestProfitIllustration,
  },
];

const INDICATOR_ICONS = {
  canopy: Leaf,
  resilience: ShieldCheck,
  weather_moisture: Droplets,
  market_margin: TrendingUp,
  adoption: ClipboardList,
};

export function RegenerativeHub() {
  const { lang, selectedTalukRecord, taluksList, setActiveTaluk } = useApp();
  const isKn = lang === 'kn';

  const [tab, setTab] = useState('live'); // 'live' | 'roadmap'
  const [assessment, setAssessment] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [reloadNonce, setReloadNonce] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setErrorMsg('');
    fetchLiveRegenAssessment({ taluk: selectedTalukRecord.id, lang })
      .then((res) => {
        if (active) setAssessment(res);
      })
      .catch((err) => {
        if (active) setErrorMsg(err?.message || 'Could not load live regenerative assessment.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedTalukRecord.id, lang, reloadNonce]);

  const totalScore = assessment?.total_score ?? null;
  const signals = assessment?.signals || {};
  const scan = signals.crop_scan;
  const wx = signals.weather;
  const mkt = signals.market;
  const fLogs = signals.field_logs || { count: 0 };
  const indicators = Array.isArray(assessment?.indicators) ? assessment.indicators : [];
  const practices = Array.isArray(assessment?.practices) ? assessment.practices : [];

  const tier =
    totalScore === null
      ? { en: 'Waiting for Live Data', kn: 'ಲೈವ್ ಮಾಹಿತಿಗಾಗಿ ಕಾಯುತ್ತಿದೆ' }
      : totalScore >= 75
      ? { en: 'Regenerative Leader', kn: 'ಮಾದರಿ ಪುನರುತ್ಪಾದಕ ರೈತ' }
      : totalScore >= 55
      ? { en: 'Growing Strong', kn: 'ಉತ್ತಮ ಪ್ರಗತಿ' }
      : { en: 'Needs Attention', kn: 'ತಕ್ಷಣ ಗಮನ ಅಗತ್ಯ' };

  const speakEn =
    totalScore !== null
      ? `Your live evidence-based regenerative score for ${selectedTalukRecord.name_en} is ${totalScore} out of 100 based on ${assessment?.signals_connected || 0} of 4 live signals. ${practices[0] ? `Top action: ${practices[0].title}. ${practices[0].action}` : ''}`
      : 'Upload a crop photo and log your field practices to calculate your live regenerative score.';

  const speakKn =
    totalScore !== null
      ? `${selectedTalukRecord.name_kn} ತಾಲೂಕಿಗೆ ನಿಮ್ಮ ನೈಜ ಪುನರುತ್ಪಾದಕ ಅಂಕ ನೂರಕ್ಕೆ ${totalScore} ಇದೆ (${assessment?.signals_connected || 0}/4 ಲೈವ್ ಮಾಹಿತಿ ಆಧರಿಸಿ). ${practices[0] ? `ಮೊದಲ ಕ್ರಮ: ${practices[0].title}. ${practices[0].action}` : ''}`
      : 'ನಿಮ್ಮ ನೈಜ ಪುನರುತ್ಪಾದಕ ಅಂಕ ಲೆಕ್ಕಿಸಲು ಬೆಳೆ ಫೋಟೋ ಸ್ಕ್ಯಾನ್ ಮಾಡಿ.';

  return (
    <div className="view-stack">
      {/* Top Tabs */}
      <div className="kk-wizard-tabs" role="tablist" aria-label={isKn ? 'ಪುನರುತ್ಪಾದಕ ಕೃಷಿ' : 'Regenerative Score'}>
        {[
          { id: 'live', en: 'Live Analysis & Score', kn: 'ಲೈವ್ ವಿಶ್ಲೇಷಣೆ ಮತ್ತು ಅಂಕ' },
          { id: 'roadmap', en: '3-Year Roadmap', kn: '3-ವರ್ಷದ ಯೋಜನೆ' },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => setTab(item.id)}
            className={tab === item.id ? 'btn-primary' : 'btn-secondary'}
            style={{ minHeight: 42, padding: '6px 14px', fontSize: 13, whiteSpace: 'nowrap' }}
          >
            {isKn ? item.kn : item.en}
          </button>
        ))}

        <select
          aria-label={isKn ? 'ತಾಲೂಕು ಆಯ್ಕೆ' : 'Select Taluk'}
          className="form-select"
          value={selectedTalukRecord.id}
          onChange={(e) => setActiveTaluk(e.target.value)}
          style={{ marginLeft: 'auto', minHeight: 42, width: 'auto', minWidth: 140 }}
        >
          {taluksList.map((tItem) => (
            <option key={tItem.id} value={tItem.id}>
              {isKn ? tItem.name_kn : tItem.name_en}
            </option>
          ))}
        </select>
      </div>

      {/* Forest Green Hero with Live SVG Gauge */}
      <section className="kk-banner-card" style={{ alignItems: 'center' }}>
        <div>
          <span className="kk-banner-eyebrow">
            {isKn
              ? `${tier.kn} · ${assessment?.signals_connected ?? 0}/4 ಲೈವ್ ಮಾಹಿತಿ`
              : `${tier.en} · ${assessment?.signals_connected ?? 0}/4 Live Signals`}
          </span>
          <h2 className="kk-banner-title">
            {isKn
              ? 'ಬೆಳೆ, ಹವಾಮಾನ ಮತ್ತು ಮಂಡಿ ಆಧಾರಿತ ಅಂಕ'
              : 'Live Evidence-Based Regenerative Score'}
          </h2>
          <p className="kk-banner-desc">
            {isKn
              ? 'ಯಾವುದೇ ಸ್ಥಿರ (hardcoded) ಅಂಕವಲ್ಲ — ನಿಮ್ಮ ಅಪ್‌ಲೋಡ್ ಮಾಡಿದ ಬೆಳೆ ಫೋಟೋ, ಲೈವ್ ಹವಾಮಾನ, ಎಪಿಎಂಸಿ ಮಂಡಿ ದರ ಮತ್ತು ಹೊಲದ ದಾಖಲೆಗಳಿಂದ ನೇರವಾಗಿ ಲೆಕ್ಕಿಸಲಾಗಿದೆ.'
              : 'Calculated live (not hardcoded) from your uploaded crop scan, current weather, APMC mandi price vs MSP, and logged field records.'}
          </p>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <ReadAloudButton speakKey="regen_live_summary" textEn={speakEn} textKn={speakKn} />
            <button
              type="button"
              className="kk-banner-cta"
              disabled={loading}
              onClick={() => setReloadNonce((n) => n + 1)}
            >
              <RefreshCw size={15} aria-hidden="true" />
              <span>{isKn ? 'ಮರು ವಿಶ್ಲೇಷಿಸಿ' : 'Re-Analyze Live'}</span>
            </button>
          </div>
        </div>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: 'rgba(255,255,255,0.1)',
            borderRadius: 20,
            padding: 10,
          }}
        >
          <ScoreRing score={loading ? null : totalScore} />
        </div>
      </section>

      {errorMsg && (
        <div className="kk-ph-panel" style={{ borderColor: '#F5C2C2', backgroundColor: '#FDECEC' }}>
          <strong style={{ color: '#9E2A2B' }}>{errorMsg}</strong>
          <button type="button" className="btn-secondary" onClick={() => setReloadNonce((n) => n + 1)}>
            {isKn ? 'ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ' : 'Retry'}
          </button>
        </div>
      )}

      {tab === 'live' && (
        <>
          {/* 4 Live Input Signal Cards */}
          <section className="kk-step-card">
            <div className="kk-step-head">
              <div>
                <h3 className="kk-step-title">
                  {isKn ? 'ವಿಶ್ಲೇಷಣೆಗೆ ಬಳಸಿದ 4 ನೈಜ ಮೂಲಗಳು' : '4 Live Inputs Analyzed'}
                </h3>
                <p className="kk-step-sub">
                  {isKn
                    ? 'ಬೆಳೆ ಚಿತ್ರ + ಹವಾಮಾನ + ಮಂಡಿ ದರ + ಹೊಲದ ದಾಖಲೆಗಳು'
                    : 'Real data pulled automatically from across KadaleKendra.'}
                </p>
              </div>
              {assessment?.practice_engine === 'gemini_live_analysis' && (
                <span className="kk-summary-chip">
                  <Sparkles size={13} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                  {isKn ? 'ಜೆಮಿನಿ ಲೈವ್ ವಿಶ್ಲೇಷಣೆ' : 'Live Smart Analysis'}
                </span>
              )}
            </div>

            <div className="kk-form-grid-2">
              <Link to="/app/disease" className="kk-ph-panel" style={{ textDecoration: 'none', gap: 6 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong style={{ color: 'var(--ink-primary)', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Camera size={17} color="#176B45" />
                    <span>{isKn ? 'ಇತ್ತೀಚಿನ ಬೆಳೆ ಸ್ಕ್ಯಾನ್' : 'Latest Crop Scan'}</span>
                  </strong>
                  <span className="kk-summary-chip" style={{ fontSize: 11 }}>
                    {scan ? (isKn ? 'ಲೈವ್' : 'Connected') : (isKn ? 'ಇಲ್ಲ' : 'Missing')}
                  </span>
                </div>
                <span style={{ fontSize: 13.5, fontWeight: 700, color: '#176B45' }}>
                  {scan
                    ? `${scan.predicted_class} · ${scan.green_pct}% green / ${scan.necrosis_pct}% brown`
                    : isKn ? 'ಫೋಟೋ ಅಪ್‌ಲೋಡ್ ಮಾಡಿ →' : 'Upload a crop photo →'}
                </span>
              </Link>

              <Link to="/app/weather" className="kk-ph-panel" style={{ textDecoration: 'none', gap: 6 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong style={{ color: 'var(--ink-primary)', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <CloudSun size={17} color="#176B45" />
                    <span>{isKn ? 'ಲೈವ್ ಹವಾಮಾನ' : 'Live Weather'}</span>
                  </strong>
                  <span className="kk-summary-chip" style={{ fontSize: 11 }}>
                    {wx ? (isKn ? 'ಲೈವ್' : 'Live') : (isKn ? 'ಲಭ್ಯವಿಲ್ಲ' : 'Offline')}
                  </span>
                </div>
                <span style={{ fontSize: 13.5, fontWeight: 700, color: '#176B45' }}>
                  {wx
                    ? `${wx.temperature_c}°C · ${wx.humidity_pct}% RH · ${wx.forecast_5d_rain_total_mm} mm 5d rain`
                    : isKn ? 'ಹವಾಮಾನ ಲಭ್ಯವಿಲ್ಲ' : 'Weather unavailable'}
                </span>
              </Link>

              <Link to="/app/market" className="kk-ph-panel" style={{ textDecoration: 'none', gap: 6 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong style={{ color: 'var(--ink-primary)', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <TrendingUp size={17} color="#176B45" />
                    <span>{isKn ? 'ಎಪಿಎಂಸಿ ಮಂಡಿ ದರ' : 'APMC Mandi Price'}</span>
                  </strong>
                  <span className="kk-summary-chip" style={{ fontSize: 11 }}>
                    {mkt ? mkt.apmc_name : isKn ? 'ಇಲ್ಲ' : 'Missing'}
                  </span>
                </div>
                <span style={{ fontSize: 13.5, fontWeight: 700, color: '#176B45' }}>
                  {mkt
                    ? `₹${mkt.modal_price_qtl}/qtl (${mkt.vs_msp_inr >= 0 ? '+' : ''}₹${mkt.vs_msp_inr} vs MSP)`
                    : isKn ? 'ಮಂಡಿ ದರ ನೋಡಿ →' : 'View Mandi prices →'}
                </span>
              </Link>

              <Link to="/app/logs" className="kk-ph-panel" style={{ textDecoration: 'none', gap: 6 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong style={{ color: 'var(--ink-primary)', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <ClipboardList size={17} color="#176B45" />
                    <span>{isKn ? 'ಹೊಲದ ದಾಖಲೆಗಳು' : 'Field Records'}</span>
                  </strong>
                  <span className="kk-summary-chip" style={{ fontSize: 11 }}>
                    {fLogs.count > 0 ? `${fLogs.count} logs` : isKn ? 'ಇಲ್ಲ' : 'Empty'}
                  </span>
                </div>
                <span style={{ fontSize: 13.5, fontWeight: 700, color: '#176B45' }}>
                  {fLogs.count > 0
                    ? `${fLogs.adoption_pct ?? 0}% adoption · Avg ${fLogs.avg_yield_qtl_acre ?? '—'} qtl/ac`
                    : isKn ? 'ಮೊದಲ ದಾಖಲೆ ಸೇರಿಸಿ →' : 'Log field practices →'}
                </span>
              </Link>
            </div>
          </section>

          {/* Tailored Regenerative Practices Generated From All Signals */}
          <section className="kk-step-card">
            <div>
              <h3 className="kk-step-title">
                {isKn ? 'ನಿಮಗಾಗಿ ಶಿಫಾರಸು ಮಾಡಲಾದ ಪುನರುತ್ಪಾದಕ ಅಭ್ಯಾಸಗಳು' : 'Recommended Regenerative Practices'}
              </h3>
              <p className="kk-step-sub">
                {isKn
                  ? 'ನಿಮ್ಮ ಬೆಳೆ ರೋಗ, ಇಂದಿನ ಹವಾಮಾನ ಮತ್ತು ಮಂಡಿ ಲಾಭವನ್ನು ಒಟ್ಟಿಗೆ ವಿಶ್ಲೇಷಿಸಿ ನೀಡಲಾಗಿದೆ.'
                  : 'Tailored directly from your uploaded crop condition, live weather, and current mandi margin.'}
              </p>
            </div>

            {loading ? (
              <p style={{ margin: 0, color: 'var(--ink-secondary)' }}>
                {isKn ? 'ಎಲ್ಲಾ ಮಾಹಿತಿಯನ್ನು ವಿಶ್ಲೇಷಿಸಲಾಗುತ್ತಿದೆ...' : 'Analyzing crop scan, weather, and mandi prices...'}
              </p>
            ) : (
              <div className="kk-form-grid-2">
                {practices.map((item, idx) => {
                  const pColor =
                    item.priority === 'high' ? '#9E2A2B' : item.priority === 'medium' ? '#9A6700' : '#176B45';
                  const pBg =
                    item.priority === 'high' ? '#FDECEC' : item.priority === 'medium' ? '#FFF2D6' : '#EAF5E9';
                  return (
                    <article key={idx} className="kk-ph-panel" style={{ gap: 8 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                        <strong style={{ fontSize: 15, color: 'var(--ink-primary)', display: 'flex', alignItems: 'center', gap: 6 }}>
                          <Sprout size={17} color="#176B45" />
                          <span>{item.title}</span>
                        </strong>
                        <span
                          className="kk-summary-chip"
                          style={{ backgroundColor: pBg, color: pColor, borderColor: pColor + '44', fontSize: 11, textTransform: 'uppercase' }}
                        >
                          {item.priority}
                        </span>
                      </div>
                      {item.why_now && (
                        <p style={{ margin: 0, fontSize: 12.5, color: 'var(--ink-secondary)', lineHeight: 1.4 }}>
                          <strong>{isKn ? 'ಏಕೆ?' : 'Why now:'}</strong> {item.why_now}
                        </p>
                      )}
                      <p style={{ margin: 0, fontSize: 13.5, color: 'var(--ink-primary)', lineHeight: 1.5 }}>
                        {item.action}
                      </p>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* 5 Valid Calculated Indicators */}
          <section className="kk-step-card">
            <div>
              <h3 className="kk-step-title">
                {isKn ? 'ಅಂಕದ ಲೆಕ್ಕಾಚಾರದ ವಿವರ' : 'How Your Score Was Calculated'}
              </h3>
              <p className="kk-step-sub">
                {isKn
                  ? 'ಪ್ರತಿ ಭಾಗವೂ ನೈಜ ಡೇಟಾದಿಂದ ಮಾತ್ರ ಲೆಕ್ಕಿಸಲ್ಪಟ್ಟಿದೆ (ಯಾವುದೇ ಊಹೆಯ ಸಂಖ್ಯೆ ಇಲ್ಲ).'
                  : 'Every scored dimension comes strictly from real data — missing signals stay Pending instead of using fake defaults.'}
              </p>
            </div>
            <div className="kk-form-grid-2">
              {indicators.map((ind) => {
                const Icon = INDICATOR_ICONS[ind.id] || Leaf;
                const hasVal = ind.score !== null && ind.score !== undefined;
                const pct = hasVal ? Math.round((ind.score / 20) * 100) : 0;
                const color = !hasVal
                  ? '#7A857E'
                  : ind.rating === 'Optimal'
                  ? '#176B45'
                  : ind.rating === 'Moderate'
                  ? '#C98A1C'
                  : '#B42318';

                return (
                  <article key={ind.id} className="kk-ph-panel" style={{ gap: 8 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <strong style={{ fontSize: 14, color: 'var(--ink-primary)', display: 'flex', alignItems: 'center', gap: 8 }}>
                        <Icon size={17} color="#176B45" />
                        <span>{isKn ? ind.name_kn : ind.name_en}</span>
                      </strong>
                      <span className="mono-num" style={{ fontSize: 13.5, fontWeight: 800, color }}>
                        {hasVal ? `${Number(ind.score).toFixed(1)} / 20` : (isKn ? 'ಬಾಕಿ' : 'Pending')}
                      </span>
                    </div>
                    <div style={{ height: 9, borderRadius: 999, backgroundColor: '#EAE2CC', overflow: 'hidden' }}>
                      <div style={{ width: `${pct}%`, height: '100%', backgroundColor: color, borderRadius: 999 }} />
                    </div>
                    <p style={{ margin: 0, fontSize: 12.5, color: 'var(--ink-secondary)', lineHeight: 1.4 }}>
                      {isKn ? ind.basis_kn : ind.basis_en}
                    </p>
                    <Link
                      to={ind.link_to}
                      style={{
                        fontSize: 12.5,
                        fontWeight: 700,
                        color: '#176B45',
                        textDecoration: 'none',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                      }}
                    >
                      <span>{hasVal ? (isKn ? 'ವಿವರ ನೋಡಿ' : 'Update / View') : (isKn ? 'ಈ ಮಾಹಿತಿ ಸೇರಿಸಿ' : 'Add this signal')}</span>
                      <ChevronRight size={14} aria-hidden="true" />
                    </Link>
                  </article>
                );
              })}
            </div>
          </section>
        </>
      )}

      {tab === 'roadmap' && (
        <section className="kk-step-card">
          <div>
            <h3 className="kk-step-title">
              {isKn ? '3-ವರ್ಷದ ಮಣ್ಣು ಪುನರುಜ್ಜೀವನ ಪಯಣ' : '3-Year Living Soil Journey'}
            </h3>
            <p className="kk-step-sub">
              {isKn
                ? 'ಗದಗ ಕಪ್ಪು ಮತ್ತು ಕೆಂಪು ಮಣ್ಣಿಗೆ ಹಂತ ಹಂತವಾಗಿ ಫಲವತ್ತತೆ ಹೆಚ್ಚಿಸುವ ಮಾರ್ಗ.'
                : 'Simple year-by-year steps to build deeper, drought-resilient Bengal gram soil.'}
            </p>
          </div>
          <div className="kk-home-stack">
            {THREE_YEAR_ROADMAP.map(({ year, enTitle, knTitle, enBody, knBody, enBefore, knBefore, enAfter, knAfter, Illustration }) => (
              <article
                key={year}
                className="kk-ph-panel"
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'auto minmax(0, 1fr)',
                  gap: 16,
                  alignItems: 'center',
                }}
              >
                <div
                  style={{
                    width: 82,
                    height: 82,
                    borderRadius: 18,
                    backgroundColor: '#EAF5E9',
                    border: '1px solid #CBE3CA',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 2,
                  }}
                >
                  <Illustration size={46} />
                  <span className="mono-num" style={{ fontSize: 11, fontWeight: 800, color: '#176B45' }}>
                    {isKn ? `ವರ್ಷ ${year}` : `YEAR ${year}`}
                  </span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
                  <strong style={{ fontSize: 16, color: 'var(--ink-primary)' }}>
                    {isKn ? knTitle : enTitle}
                  </strong>
                  <p style={{ margin: 0, fontSize: 13.5, color: 'var(--ink-primary)', lineHeight: 1.5 }}>
                    {isKn ? knBody : enBody}
                  </p>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 2 }}>
                    <span
                      className="kk-summary-chip"
                      style={{ backgroundColor: '#FFFFFF', color: '#7A5636', borderColor: '#E5D3B3', fontSize: 11.5 }}
                    >
                      {isKn ? `ಮೊದಲು: ${knBefore}` : `Before: ${enBefore}`}
                    </span>
                    <span
                      className="kk-summary-chip"
                      style={{ backgroundColor: '#EAF5E9', color: '#176B45', borderColor: '#CBE3CA', fontSize: 11.5 }}
                    >
                      {isKn ? `ನಂತರ: ${knAfter}` : `After: ${enAfter}`}
                    </span>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* Quick Action Footer */}
      <div className="kk-quick-grid">
        <Link to="/app/disease" className="kk-quick-tile">
          <span className="kk-tile-icon-ring">
            <BengalGramPodIllustration size={30} />
          </span>
          <span className="kk-quick-tile-label">{isKn ? 'ಬೆಳೆ ಸ್ಕ್ಯಾನ್' : 'Scan Crop Photo'}</span>
        </Link>
        <Link to="/app/logs" className="kk-quick-tile">
          <span className="kk-tile-icon-ring">
            <FieldRecordIllustration size={30} />
          </span>
          <span className="kk-quick-tile-label">{isKn ? 'ಹೊಲದ ದಾಖಲೆಗಳು' : 'Field Records'}</span>
        </Link>
        <Link to="/app/help-desk" className="kk-quick-tile">
          <span className="kk-tile-icon-ring">
            <HelpDeskIllustration size={30} />
          </span>
          <span className="kk-quick-tile-label">{isKn ? 'ಕೆವಿಕೆ ಸಹಾಯ' : 'KVK Help Desk'}</span>
        </Link>
      </div>
    </div>
  );
}
