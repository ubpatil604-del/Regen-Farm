import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Calendar,
  CloudSun,
  Crosshair,
  Droplets,
  Leaf,
  Minus,
  Plus,
  Sprout,
  Sun,
  TrendingUp,
  Wind,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import '../styles/public.css';

const SLIDES = [
  { id: 'overview', en: 'Home', kn: 'ಮುಖಪುಟ' },
  { id: 'fields', en: 'My Fields', kn: 'ನನ್ನ ಹೊಲಗಳು' },
  { id: 'schedule', en: 'Schedule', kn: 'ದಿನದ ಯೋಜನೆ' },
];

export function PublicDashboard() {
  const { lang, setLang, selectedTalukRecord, weatherData } = useApp();
  const { isAuthenticated, accountProfile, signInWithGoogle } = useAuth();
  const isKn = lang === 'kn';

  const [activeIdx, setActiveIdx] = useState(0);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [googleNotice, setGoogleNotice] = useState('');
  const [fieldZoom, setFieldZoom] = useState(1.0);

  useEffect(() => {
    const onScroll = () => {
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const p = Math.max(0, Math.min(1, window.scrollY / maxScroll));
      setActiveIdx(Math.min(2, Math.max(0, Math.round(p * 2))));
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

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

  const curWx = weatherData?.current || null;
  const tempNum = curWx ? Math.round(Number(curWx.temperature_c)) : 30;
  const humidityDisplay = curWx ? `${curWx.humidity_pct}%` : '45%';
  const windDisplay = curWx ? `${Math.round(Number(curWx.wind_speed_kmh))} km/h` : '12 km/h';
  const condDisplay = curWx?.condition_label || (isKn ? 'ಸ್ಪಷ್ಟ ಆಕಾಶ' : 'Sunny');
  const moisturePct = Math.round(Number(selectedTalukRecord?.avg_moisture_index ?? 0.45) * 100);
  const talukName = isKn ? selectedTalukRecord?.name_kn : selectedTalukRecord?.name_en;

  const todayDay = new Intl.DateTimeFormat('en-IN', { day: '2-digit', timeZone: 'Asia/Kolkata' }).format(new Date());
  const todayMonthYear = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' }).format(new Date());

  return (
    <div className="da-shell" data-lang={lang}>
      {/* Floating Header */}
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
          <Link to={appHref} className="da-pill-btn da-pill-btn--green">
            {isKn ? 'ತೆರೆಯಿರಿ →' : 'Open App →'}
          </Link>
        </div>
      </header>

      <main className="da-main">
        {/* ============================================================
            SLIDE 1 — DIGITAL AGRICULTURE (Photorealistic Farm + Drones)
           ============================================================ */}
        <section id="overview" className="da-photo-slide da-photo-slide--hero">
          <img
            src="/images/hero-farm-drones.jpg"
            alt="Gadag Bengal gram farm with agricultural drones at golden hour"
            className="da-bg-photo"
          />
          <div className="da-photo-overlay da-photo-overlay--hero" aria-hidden="true" />

          <div className="da-slide-inner da-slide-inner--hero">
            <div className="da-floating-chip">
              <span className="da-chip-dot">
                <Leaf size={13} color="#0B2418" />
              </span>
              <span>{isKn ? 'ಡಿಜಿಟಲ್ ಕೃಷಿ · ಗದಗ' : 'Digitalization'}</span>
            </div>

            <div className="da-hero-bottom">
              <h1 className="da-hero-title">
                {isKn ? 'ಡಿಜಿಟಲ್ ಕೃಷಿ' : 'DIGITAL AGRICULTURE'}
              </h1>
              <p className="da-hero-sub">
                {isKn
                  ? 'ಗದಗ ಕಡಲೆ ರೈತರಿಗಾಗಿ ಆಧುನಿಕ ಕೃಷಿ ಸಲಹೆ, ರೋಗ ಪತ್ತೆ, ಮಂಡಿ ದರ ಮತ್ತು ಡ್ರೋನ್ ಸಿಂಪರಣೆ.'
                  : 'Digital farming solutions in practice for Gadag Bengal gram farmers.'}
              </p>
              <div className="da-hero-cta-row">
                <Link to={appHref} className="da-ring-cta" aria-label="Open KadaleKendra">
                  <svg className="da-ring-svg" viewBox="0 0 76 76" aria-hidden="true">
                    <circle cx="38" cy="38" r="34" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="4" />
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
                    <ArrowRight size={22} color="#0C2A1A" />
                  </span>
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* ============================================================
            SLIDE 2 — MY FIELDS (Aerial Farm Photo + Weather & Water)
           ============================================================ */}
        <section id="fields" className="da-photo-slide">
          <img
            src="/images/aerial-fields.jpg"
            alt="Aerial view of Karnataka agricultural fields"
            className="da-bg-photo"
            style={{ transform: `scale(${fieldZoom})`, transition: 'transform 300ms ease' }}
          />
          <div className="da-photo-overlay da-photo-overlay--fields" aria-hidden="true" />

          <div className="da-slide-inner">
            <div className="da-fields-top-row">
              <div className="da-map-tools" aria-label="Field Zoom">
                <button
                  type="button"
                  className="da-circle-icon"
                  aria-label="Zoom in"
                  onClick={() => setFieldZoom((z) => Math.min(1.24, +(z + 0.08).toFixed(2)))}
                >
                  <Plus size={16} />
                </button>
                <button
                  type="button"
                  className="da-circle-icon"
                  aria-label="Zoom out"
                  onClick={() => setFieldZoom((z) => Math.max(1.0, +(z - 0.08).toFixed(2)))}
                >
                  <Minus size={16} />
                </button>
                <button
                  type="button"
                  className="da-circle-icon"
                  aria-label="Reset zoom"
                  onClick={() => setFieldZoom(1.0)}
                >
                  <Crosshair size={15} />
                </button>
              </div>

              <div className="da-fields-title-pill">
                <span>{isKn ? `ನನ್ನ ಹೊಲಗಳು · ${talukName}` : `My Fields · ${talukName}`}</span>
              </div>

              {/* Mini-map thumbnail inset matching reference */}
              <div className="da-minimap" aria-hidden="true">
                <img src="/images/aerial-fields.jpg" alt="" className="da-minimap-img" />
                <span className="da-minimap-box" />
              </div>
            </div>

            <div className="da-glass-grid">
              {/* Weather Card with Hourly Temperatures + Segmented Rainbow Pill */}
              <article className="da-glass-card">
                <div className="da-card-top">
                  <span className="da-card-label">
                    <Sun size={16} color="#FDE047" />
                    <span>{isKn ? 'ಹವಾಮಾನ' : 'Weather'}</span>
                  </span>
                  <div className="da-mini-stats">
                    <span><CloudSun size={13} /> {condDisplay}</span>
                    <span><Wind size={13} /> {windDisplay}</span>
                    <span><Droplets size={13} /> {humidityDisplay}</span>
                  </div>
                </div>

                <div className="da-temp-row" style={{ justifyContent: 'center', margin: '4px 0' }}>
                  <span className="da-big-num mono-num">{tempNum}°<sup style={{ fontSize: 20 }}>C</sup></span>
                </div>

                <div className="da-hourly-temps mono-num">
                  {[tempNum - 4, tempNum - 3, tempNum - 2, tempNum - 1, tempNum + 1, tempNum + 2, tempNum + 3].map((t, i) => (
                    <span key={i}>{t}°</span>
                  ))}
                </div>
                <div className="da-spectrum-segmented" aria-hidden="true">
                  <span className="da-seg da-seg--cool" />
                  <span className="da-seg da-seg--warm" />
                </div>
                <div className="da-spectrum-labels mono-num">
                  <span>9 AM</span>
                  <span>11 AM</span>
                  <span>1 PM</span>
                  <span>3 PM</span>
                  <span>5 PM</span>
                </div>
              </article>

              {/* Water / Soil Moisture Card */}
              <article className="da-glass-card">
                <div className="da-card-top">
                  <span className="da-card-label">
                    <Droplets size={16} color="#60A5FA" />
                    <span>{isKn ? 'ನೀರು ಮತ್ತು ತೇವಾಂಶ' : 'Water & Moisture'}</span>
                  </span>
                  <span className="da-card-meta" style={{ color: '#FDE047' }}>
                    {moisturePct < 42 ? (isKn ? 'ಎಚ್ಚರಿಕೆ ಮಟ್ಟ' : 'Monitor level') : (isKn ? 'ಸೂಕ್ತ' : 'Balanced')}
                  </span>
                </div>

                <div className="da-temp-row">
                  <div className="da-spark-bars" style={{ flex: 1 }} aria-hidden="true">
                    {[42, 56, 48, 60, 52, 46, 38, moisturePct, 44, 49].map((h, i) => (
                      <span
                        key={i}
                        style={{
                          height: `${Math.max(18, Math.min(100, h))}%`,
                          backgroundColor: i === 7 ? '#F2B84B' : 'rgba(163, 230, 53, 0.6)',
                        }}
                      />
                    ))}
                  </div>
                  <span className="da-big-num mono-num" style={{ fontSize: 34 }}>
                    <Droplets size={20} style={{ verticalAlign: 'middle', marginRight: 4, color: '#60A5FA' }} />
                    {moisturePct}%
                  </span>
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
          </div>
        </section>

        {/* ============================================================
            SLIDE 3 — SCHEDULE FOR THE DAY (Farmstead + Arc Gauge + Photo Cards)
           ============================================================ */}
        <section id="schedule" className="da-photo-slide">
          <img
            src="/images/farmhouse-morning.jpg"
            alt="Morning Karnataka farmstead surrounded by Bengal gram fields"
            className="da-bg-photo"
          />
          <div className="da-photo-overlay da-photo-overlay--schedule" aria-hidden="true" />

          <div className="da-slide-inner">
            <div className="da-schedule-head">
              <div className="da-date-block">
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span className="da-date-day mono-num">{todayDay}</span>
                  <Calendar size={16} color="#D9F99D" />
                </div>
                <span className="da-date-sub">{todayMonthYear}</span>
              </div>
              <h2 className="da-slide-title" style={{ textAlign: 'right' }}>
                {isKn ? 'ಇಂದಿನ ಕೃಷಿ ಯೋಜನೆ' : 'Schedule For The Day'}
              </h2>
            </div>

            <div className="da-glass-card da-gauge-card">
              <div className="da-gauge-top-row">
                <span className="da-card-label">
                  <Sun size={16} color="#D9F99D" />
                  <span>{isKn ? 'ಬೆಳೆ ವ್ಯಾಪ್ತಿ' : 'Crop Coverage'}</span>
                </span>
                <div className="da-dist-list">
                  <span>{isKn ? 'ಕಡಲೆ (JG-11 / Annigeri)' : 'Bengal Gram · Gadag'}</span>
                  <span>{isKn ? '7 ತಾಲೂಕುಗಳು · 5 ಎಪಿಎಂಸಿ' : '7 Taluks · 5 APMCs'}</span>
                </div>
              </div>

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
                    strokeWidth="11"
                    strokeLinecap="round"
                  />
                  <path
                    d="M 24 120 A 96 96 0 0 1 200 66"
                    fill="none"
                    stroke="url(#daArcGrad)"
                    strokeWidth="11"
                    strokeLinecap="round"
                  />
                  <path
                    d="M 36 116 A 84 84 0 0 1 204 116"
                    fill="none"
                    stroke="rgba(255,255,255,0.3)"
                    strokeWidth="3"
                    strokeDasharray="2 9"
                  />
                </svg>
                <div className="da-gauge-center">
                  <span className="da-gauge-label">{isKn ? 'ತಾಲೂಕುಗಳು' : 'Gadag Taluks'}</span>
                  <span className="da-gauge-val mono-num">7</span>
                </div>
              </div>

              {/* 2 Photo-Backed Quick Action Tiles matching bottom of Reference Screen 3 */}
              <div className="da-tile-pair">
                <Link to="/app/soil-test" className="da-photo-tile">
                  <img src="/images/aerial-fields.jpg" alt="" className="da-photo-tile-bg" />
                  <span className="da-photo-tile-veil" />
                  <span className="da-photo-tile-label">
                    <Sprout size={15} color="#A3E635" />
                    <span>{isKn ? 'ಮಣ್ಣು & ಸಲಹೆ' : 'Soil & Advice'}</span>
                  </span>
                </Link>
                <Link to="/app/drone-booking" className="da-photo-tile">
                  <img src="/images/hero-farm-drones.jpg" alt="" className="da-photo-tile-bg" />
                  <span className="da-photo-tile-veil" />
                  <span className="da-photo-tile-label">
                    <TrendingUp size={15} color="#F2B84B" />
                    <span>{isKn ? 'ಡ್ರೋನ್ & ಮಂಡಿ' : 'Drone & Mandi'}</span>
                  </span>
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
          </div>
        </section>
      </main>
    </div>
  );
}

export default PublicDashboard;
