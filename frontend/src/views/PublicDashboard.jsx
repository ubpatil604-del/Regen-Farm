import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CloudSun,
  Droplets,
  Leaf,
  Pause,
  Play,
  Sprout,
  Sun,
  TrendingUp,
  Wind,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import '../styles/public.css';

const ScrollCropBackground = lazy(() =>
  import('../components/public/ScrollCropBackground')
);

const SLIDES = [
  { id: 'overview', en: 'Home', kn: 'ಮುಖಪುಟ' },
  { id: 'fields', en: 'Live Farm', kn: 'ಲೈವ್ ಹೊಲ' },
  { id: 'insights', en: 'Start', kn: 'ಪ್ರಾರಂಭಿಸಿ' },
];

export function PublicDashboard() {
  const { lang, setLang, selectedTalukRecord, weatherData } = useApp();
  const { isAuthenticated, accountProfile, signInWithGoogle } = useAuth();
  const isKn = lang === 'kn';

  const [webglOk, setWebglOk] = useState(true);
  const [paused, setPaused] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [googleNotice, setGoogleNotice] = useState('');
  const scrollProgressRef = { current: activeIdx / 2 };

  const handleWebGLUnavailable = useCallback(() => setWebglOk(false), []);

  useEffect(() => {
    const onScroll = () => {
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const p = Math.max(0, Math.min(1, window.scrollY / maxScroll));
      scrollProgressRef.current = p;
      setActiveIdx(Math.min(2, Math.max(0, Math.round(p * 2))));
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  });

  function jumpTo(id) {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function handleGoogleContinue() {
    setGoogleNotice('');
    setGoogleBusy(true);
    try {
      const { error } = await signInWithGoogle('/app/overview');
      if (error) {
        setGoogleNotice(error.message || 'Could not start Google sign-in.');
        setGoogleBusy(false);
      }
    } catch (err) {
      setGoogleNotice(err?.message || 'Could not start Google sign-in.');
      setGoogleBusy(false);
    }
  }

  const appHref =
    isAuthenticated && accountProfile?.onboarding_completed === false
      ? '/auth/callback'
      : '/app/overview';

  // Use real weather if loaded; otherwise clearly show seasonal Gadag reference
  const curWx = weatherData?.current || null;
  const tempDisplay = curWx ? `${Math.round(Number(curWx.temperature_c))}°` : '30°';
  const humidityDisplay = curWx ? `${curWx.humidity_pct}%` : '45%';
  const windDisplay = curWx ? `${Math.round(Number(curWx.wind_speed_kmh))} km/h` : '12 km/h';
  const condDisplay = curWx?.condition_label || (isKn ? 'ಸ್ಪಷ್ಟ ಆಕಾಶ' : 'Sunny');
  const moisturePct = Math.round(Number(selectedTalukRecord?.avg_moisture_index ?? 0.45) * 100);
  const talukName = isKn ? selectedTalukRecord?.name_kn : selectedTalukRecord?.name_en;

  return (
    <div className="da-shell" data-lang={lang}>
      {/* Live Sunlit 3D Regenerative Farm & Hexacopter Drone */}
      {webglOk && (
        <Suspense fallback={null}>
          <ScrollCropBackground
            scrollProgressRef={scrollProgressRef}
            paused={paused}
            onWebGLUnavailable={handleWebGLUnavailable}
          />
        </Suspense>
      )}

      {/* Cinematic Top-to-Bottom Deep Emerald Readability Gradient */}
      <div className="da-vignette" aria-hidden="true" />

      {/* Minimal Floating Header */}
      <header className="da-header">
        <a
          href="#overview"
          className="da-brand"
          onClick={(e) => {
            e.preventDefault();
            jumpTo('overview');
          }}
        >
          <span className="da-brand-mark">
            <Sprout size={18} color="#A3E635" />
          </span>
          <span className="da-brand-text">KadaleKendra</span>
        </a>

        <nav className="da-nav" aria-label="Primary">
          {SLIDES.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              onClick={() => jumpTo(s.id)}
              className={`da-nav-btn ${activeIdx === idx ? 'is-active' : ''}`}
            >
              {isKn ? s.kn : s.en}
            </button>
          ))}
        </nav>

        <div className="da-header-actions">
          <button
            type="button"
            className="da-pill-btn"
            onClick={() => setLang(isKn ? 'en' : 'kn')}
          >
            {isKn ? 'EN' : 'ಕನ್ನಡ'}
          </button>
          <button
            type="button"
            className="da-circle-icon"
            aria-label={paused ? 'Play 3D' : 'Pause 3D'}
            onClick={() => setPaused((p) => !p)}
          >
            {paused ? <Play size={14} /> : <Pause size={14} />}
          </button>
        </div>
      </header>

      {/* Right-Edge 3-Dot Indicator */}
      <div className="da-dot-rail" aria-label="Slides">
        {SLIDES.map((s, idx) => (
          <button
            key={s.id}
            type="button"
            aria-label={isKn ? s.kn : s.en}
            className={`da-dot ${activeIdx === idx ? 'is-active' : ''}`}
            onClick={() => jumpTo(s.id)}
          />
        ))}
      </div>

      <main className="da-main">
        {/* ============================================================
            SLIDE 1 — DIGITAL AGRICULTURE HERO (Matches Reference Left)
           ============================================================ */}
        <section id="overview" className="da-slide da-slide--hero">
          <div className="da-hero-bottom">
            <span className="da-tag-pill">
              <Leaf size={13} />
              <span>{isKn ? `${talukName} · ಕಡಲೆ ಕೃಷಿ` : `${talukName} · Bengal Gram`}</span>
            </span>
            <h1 className="da-hero-title">
              {isKn ? 'ಡಿಜಿಟಲ್ ಕೃಷಿ' : 'DIGITAL AGRICULTURE'}
            </h1>
            <p className="da-hero-sub">
              {isKn
                ? 'ಸರಳ ಬೆಳೆ ಸಲಹೆ, ರೋಗ ಪತ್ತೆ, ಮಂಡಿ ದರ ಮತ್ತು ಡ್ರೋನ್ ಸಿಂಪರಣೆ — ಒಂದೇ ಆ್ಯಪ್‌ನಲ್ಲಿ.'
                : 'Digital farming solutions in practice for Gadag Bengal gram farmers.'}
            </p>
            <div className="da-hero-cta-row">
              <Link to={appHref} className="da-ring-cta" aria-label="Open KadaleKendra">
                <svg className="da-ring-svg" viewBox="0 0 76 76" aria-hidden="true">
                  <circle cx="38" cy="38" r="34" fill="none" stroke="rgba(255,255,255,0.2)" strokeWidth="4" />
                  <circle
                    cx="38"
                    cy="38"
                    r="34"
                    fill="none"
                    stroke="#84CC16"
                    strokeWidth="4"
                    strokeLinecap="round"
                    strokeDasharray="155 214"
                    transform="rotate(-90 38 38)"
                  />
                </svg>
                <span className="da-ring-inner">
                  <ArrowRight size={24} color="#0C2A1A" />
                </span>
              </Link>
              <Link to={appHref} className="da-ghost-pill">
                {isKn ? 'ಆ್ಯಪ್ ತೆರೆಯಿರಿ' : 'Open KadaleKendra'}
              </Link>
            </div>
          </div>
        </section>

        {/* ============================================================
            SLIDE 2 — WEATHER & WATER GLASS CARDS (Matches Reference Mid)
           ============================================================ */}
        <section id="fields" className="da-slide">
          <div className="da-slide-head">
            <span className="da-tag-pill">
              <Sun size={13} />
              <span>{isKn ? 'ಲೈವ್ ಹೊಲದ ಸ್ಥಿತಿ' : 'Live Field View'}</span>
            </span>
            <h2 className="da-slide-title">
              {isKn ? 'ಹವಾಮಾನ ಮತ್ತು ತೇವಾಂಶ ನಿಗಾ' : 'Weather & Soil Moisture'}
            </h2>
          </div>

          <div className="da-glass-grid">
            {/* Weather Glass Card with Rainbow Spectrum Bar */}
            <article className="da-glass-card">
              <div className="da-card-top">
                <span className="da-card-label">
                  <CloudSun size={16} />
                  <span>{isKn ? 'ಹವಾಮಾನ' : 'Weather'} · {talukName}</span>
                </span>
                <span className="da-card-meta">{condDisplay}</span>
              </div>

              <div className="da-temp-row">
                <span className="da-big-num mono-num">{tempDisplay}C</span>
                <div className="da-mini-stats">
                  <span><Wind size={13} /> {windDisplay}</span>
                  <span><Droplets size={13} /> {humidityDisplay}</span>
                </div>
              </div>

              <div className="da-spectrum-bar" aria-hidden="true" />
              <div className="da-spectrum-labels mono-num">
                <span>6 AM</span>
                <span>9 AM</span>
                <span>12 PM</span>
                <span>3 PM</span>
                <span>6 PM</span>
              </div>
            </article>

            {/* Water / Moisture Glass Card */}
            <article className="da-glass-card">
              <div className="da-card-top">
                <span className="da-card-label">
                  <Droplets size={16} />
                  <span>{isKn ? 'ಮಣ್ಣಿನ ತೇವಾಂಶ' : 'Soil Moisture'}</span>
                </span>
                <span className="da-card-meta" style={{ color: '#FDE047' }}>
                  {moisturePct < 42 ? (isKn ? 'ಕಡಿಮೆ' : 'Monitor') : (isKn ? 'ಉತ್ತಮ' : 'Steady')}
                </span>
              </div>

              <div className="da-temp-row">
                <span className="da-big-num mono-num">{moisturePct}%</span>
                <span className="da-card-meta">
                  {isKn ? 'ತಾಲೂಕು ಸರಾಸರಿ' : 'Taluk index'}
                </span>
              </div>

              <div className="da-spark-bars" aria-hidden="true">
                {[38, 52, 46, 62, 55, 48, 42, moisturePct, 44, 50].map((h, i) => (
                  <span
                    key={i}
                    style={{
                      height: `${Math.max(18, Math.min(100, h))}%`,
                      backgroundColor: i === 7 ? '#F2B84B' : 'rgba(163, 230, 53, 0.55)',
                    }}
                  />
                ))}
              </div>

              <div className="da-card-actions">
                <Link to="/app/disease" className="da-pill-action">
                  + {isKn ? 'ಬೆಳೆ ಸ್ಕ್ಯಾನ್' : 'Scan Crop'}
                </Link>
                <Link to="/app/drone-booking" className="da-pill-action">
                  + {isKn ? 'ಡ್ರೋನ್ ಬುಕ್' : 'Book Drone'}
                </Link>
              </div>
            </article>
          </div>
        </section>

        {/* ============================================================
            SLIDE 3 — ARC GAUGE & QUICK TILES (Matches Reference Right)
           ============================================================ */}
        <section id="insights" className="da-slide">
          <div className="da-slide-head">
            <span className="da-tag-pill">
              <TrendingUp size={13} />
              <span>{isKn ? 'ಪ್ರಾರಂಭಿಸಿ' : 'Ready to Grow'}</span>
            </span>
            <h2 className="da-slide-title">
              {isKn ? 'ಗದಗ ಕಡಲೆ ಕೃಷಿ ವೇದಿಕೆ' : 'Complete Farm Intelligence'}
            </h2>
          </div>

          <div className="da-glass-card da-gauge-card">
            <div className="da-gauge-wrap">
              <svg viewBox="0 0 240 135" className="da-arc-svg" aria-hidden="true">
                <defs>
                  <linearGradient id="daArcGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#4ADE80" />
                    <stop offset="50%" stopColor="#FACC15" />
                    <stop offset="100%" stopColor="#F97316" />
                  </linearGradient>
                </defs>
                <path
                  d="M 24 120 A 96 96 0 0 1 216 120"
                  fill="none"
                  stroke="rgba(255,255,255,0.16)"
                  strokeWidth="12"
                  strokeLinecap="round"
                />
                <path
                  d="M 24 120 A 96 96 0 0 1 198 62"
                  fill="none"
                  stroke="url(#daArcGrad)"
                  strokeWidth="12"
                  strokeLinecap="round"
                />
              </svg>
              <div className="da-gauge-center">
                <span className="da-gauge-label">{isKn ? 'ಗದಗ ತಾಲೂಕುಗಳು' : 'Gadag Taluks'}</span>
                <span className="da-gauge-val mono-num">7</span>
              </div>
            </div>

            <div className="da-tile-pair">
              <Link to="/app/soil-test" className="da-mini-tile">
                <Sprout size={24} color="#A3E635" />
                <strong>{isKn ? 'ಮಣ್ಣು & ಸಲಹೆ' : 'Soil & Advice'}</strong>
                <span>{isKn ? '17 ಪ್ಯಾರಾಮೀಟರ್' : '17-param SHC'}</span>
              </Link>
              <Link to="/app/market" className="da-mini-tile">
                <TrendingUp size={24} color="#F2B84B" />
                <strong>{isKn ? 'ಮಂಡಿ & ಲಾಭ' : 'Mandi & Profit'}</strong>
                <span>{isKn ? '5 ಎಪಿಎಂಸಿ ದರ' : '5 APMC yards'}</span>
              </Link>
            </div>

            <div className="da-cta-stack">
              <Link to={appHref} className="da-solid-cta">
                <span>{isKn ? 'ಕಡಲೆ ಕೇಂದ್ರ ತೆರೆಯಿರಿ' : 'Open KadaleKendra'}</span>
                <ArrowRight size={18} />
              </Link>
              {!isAuthenticated && (
                <button
                  type="button"
                  className="da-pill-action da-pill-action--wide"
                  disabled={googleBusy}
                  onClick={handleGoogleContinue}
                >
                  {googleBusy ? 'Connecting...' : (isKn ? 'Google ಮೂಲಕ ಲಾಗಿನ್' : 'Continue with Google')}
                </button>
              )}
              {googleNotice && <span className="da-notice">{googleNotice}</span>}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}

export default PublicDashboard;
