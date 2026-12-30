import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { LifecycleStageIllustration } from '../components/illustrations/AgriIllustrations';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import '../styles/public.css';

const ScrollCropBackground = lazy(() =>
  import('../components/public/ScrollCropBackground')
);

const NAV_LINKS = [
  { id: 'overview', href: '#overview', en: 'Overview', kn: 'ಅವಲೋಕನ' },
  { id: 'workflow', href: '#workflow', en: 'Workflow', kn: 'ಕಾರ್ಯವಿಧಾನ' },
  { id: 'capabilities', href: '#capabilities', en: 'Capabilities', kn: 'ಸಾಮರ್ಥ್ಯಗಳು' },
  { id: 'start', href: '#start', en: 'Start', kn: 'ಪ್ರಾರಂಭಿಸಿ' },
];

const STAGE_TELEMETRY = [
  {
    en: 'STAGE 01 · 0 DAS · LIVING SEED',
    kn: 'ಹಂತ 01 · 0 ದಿನ · ಜೀವಂತ ಬೀಜ',
  },
  {
    en: 'STAGE 02 · 12 DAS · EMERGENCE',
    kn: 'ಹಂತ 02 · 12 ದಿನ · ಮೊಳಕೆ',
  },
  {
    en: 'STAGE 03 · 35 DAS · ROOT & CANOPY',
    kn: 'ಹಂತ 03 · 35 ದಿನ · ಬೇರು-ಎಲೆ',
  },
  {
    en: 'STAGE 04 · 58 DAS · BLOSSOM & XAI',
    kn: 'ಹಂತ 04 · 58 ದಿನ · ಹೂವು-XAI',
  },
  {
    en: 'STAGE 05 · 88 DAS · GOLDEN PODS',
    kn: 'ಹಂತ 05 · 88 ದಿನ · ಬಲಿತ ಕಾಯಿ',
  },
  {
    en: 'STAGE 06 · 105 DAS · MULCH CYCLE',
    kn: 'ಹಂತ 06 · 105 ದಿನ · ಹೊದಿಕೆ ಚಕ್ರ',
  },
];

const RABI_PHASES = [
  {
    das: '0-15 DAS',
    enTitle: 'Furrow Sowing & Biopriming',
    knTitle: 'ಸಾಲು ಬಿತ್ತನೆ ಮತ್ತು ಜೈವಿಕ ಲೇಪನ',
    enDesc:
      'Trichoderma viride seed biopriming (10 g/kg) placed into Oct–Nov residual moisture furrows on black Vertisol.',
    knDesc:
      'ಕಪ್ಪು ಹತ್ತಿ ಮಣ್ಣಿನ ತೇವಾಂಶದ ಸಾಲುಗಳಲ್ಲಿ ಟ್ರೈಕೋಡರ್ಮಾ ವಿರಿಡೆ (10 ಗ್ರಾಂ/ಕೆಜಿ) ಬೀಜೋಪಚಾರದೊಂದಿಗೆ ಬಿತ್ತನೆ.',
  },
  {
    das: '16-45 DAS',
    enTitle: 'Root Nodule & pH Guard',
    knTitle: 'ಬೇರು ಗಂಟು ಮತ್ತು pH ನಿಗಾ',
    enDesc:
      'Triggers calcareous alkalinity alert above pH 7.8, recommends Zn/Fe foliar correction, and dust-mulching moisture conservation.',
    knDesc:
      'pH 7.8 ಕ್ಕಿಂತ ಹೆಚ್ಚಾದರೆ ಸುಣ್ಣದ ಕ್ಷಾರೀಯ ಎಚ್ಚರಿಕೆ, ಕಬ್ಬಿಣ-ಸತು ಪೋಷಣೆ ಮತ್ತು ತೇವಾಂಶ ಸಂರಕ್ಷಣೆ.',
  },
  {
    das: '46-75 DAS',
    enTitle: 'Canopy Flower & Leaf XAI',
    knTitle: 'ಹೂವು ಮತ್ತು ಎಲೆ XAI ಪರೀಕ್ಷೆ',
    enDesc:
      'Leaf screening distinguishes Fusarium wilt, Ascochyta blight, and Dry root rot with visual heatmap reasoning before protective watering.',
    knDesc:
      'ಫ್ಯುಸೇರಿಯಂ ಬಾಡು, ಅಸ್ಕೊಕೈಟಾ ರೋಗ ಮತ್ತು ಬೇರು ಕೊಳೆ ಪತ್ತೆ ಹಾಗೂ ಹೀಟ್‌ಮ್ಯಾಪ್ ವಿವರಣೆ.',
  },
  {
    das: '76-105 DAS',
    enTitle: 'Golden Pod & Mandi Spread',
    knTitle: 'ಕಾಯಿ ಪಕ್ವತೆ ಮತ್ತು ಎಪಿಎಂಸಿ ದರ',
    enDesc:
      'Benchmarks harvest realizations net of Gadag taluk haulage directly against RMS 2026-27 (₹5,875) and 2027-28 (₹5,958) MSP.',
    knDesc:
      'ತಾಲೂಕು ಸಾಗಾಣಿಕೆ ವೆಚ್ಚ ಕಳೆದು RMS 2026-27 (₹5,875) ಮತ್ತು 2027-28 (₹5,958) MSP ಜೊತೆ ಲಾಭ ಹೋಲಿಕೆ.',
  },
];

const CAPABILITIES = [
  {
    variant: 'forest',
    badgeEn: 'KVK HULKOTI RULES',
    badgeKn: 'ಕೆವಿಕೆ ಹುಲಕೋಟಿ ನಿಯಮ',
    titleEn: 'Soil-First Plot Advisory & Regenerative Index',
    titleKn: 'ಮಣ್ಣು-ಆಧಾರಿತ ಸಲಹೆ ಮತ್ತು ಪುನರುತ್ಪಾದಕ ಸೂಚ್ಯಂಕ',
    bodyEn:
      'Evaluates soil pH (4.5–9.5), Vertisol/Alfisol water budgets, 5-indicator soil health scoring (0–100), 4-stage Rabi crop calendars, and 3-year millet rotation plans.',
    bodyKn:
      'ಮಣ್ಣಿನ pH (4.5–9.5), ತೇವಾಂಶ ಅಂದಾಜು, 5-ಸೂಚಕ ಪುನರುತ್ಪಾದಕ ಅಂಕ (0–100), 4-ಹಂತದ ರಬಿ ವೇಳಾಪಟ್ಟಿ ಮತ್ತು 3-ವರ್ಷದ ಜೋಳ-ಕಡಲೆ ಪರ್ಯಾಯ ಯೋಜನೆ.',
    metaEn: 'Calibrated for Gadag · 7 Taluks',
    metaKn: 'ಗದಗ ಜಿಲ್ಲೆಯ 7 ತಾಲೂಕುಗಳಿಗೆ ನಿಗದಿತ',
  },
  {
    variant: 'terracotta',
    badgeEn: 'XAI + 100% ORGANIC',
    badgeKn: 'XAI + ಸಾವಯವ ಚಿಕಿತ್ಸೆ',
    titleEn: 'Leaf Screening & Lesion Explainability',
    titleKn: 'ಕಡಲೆ ಎಲೆ ರೋಗ ಪತ್ತೆ ಮತ್ತು XAI ವಿವರಣೆ',
    bodyEn:
      'Two-stage check filters non-Bengal-gram crops first, then overlays Grad-CAM / OpenCV lesion heatmaps paired exclusively with Trichoderma & Pseudomonas protocols.',
    bodyKn:
      'ಬೇರೆ ಬೆಳೆ ಚಿತ್ರಗಳನ್ನು ತಿರಸ್ಕರಿಸಿ, ಕಡಲೆ ಎಲೆ ರೋಗಕ್ಕೆ ಹೀಟ್‌ಮ್ಯಾಪ್ ಮತ್ತು 100% ಸಾವಯವ ಟ್ರೈಕೋಡರ್ಮಾ / ಸುಡೋಮೊನಾಸ್ ಪರಿಹಾರ ನೀಡುತ್ತದೆ.',
    metaEn: 'Live Camera · Upload · Reference Bench',
    metaKn: 'ಲೈವ್ ಕ್ಯಾಮೆರಾ · ಅಪ್‌ಲೋಡ್ · ಮಾದರಿ ಪರೀಕ್ಷೆ',
  },
  {
    variant: 'ochre',
    badgeEn: 'RMS MSP BENCHMARKS',
    badgeKn: 'ಕನಿಷ್ಠ ಬೆಂಬಲ ಬೆಲೆ',
    titleEn: '5-APMC Ledger & Net Harvest Math',
    titleKn: '5 ಎಪಿಎಂಸಿ ದರಪಟ್ಟಿ ಮತ್ತು ನಿವ್ವಳ ಆದಾಯ',
    bodyEn:
      'Compares Gadag, Rona, Laxmeshwar, Mundaragi, and Nargund daily modal arrivals directly against RMS 2026–27 & 2027–28 MSP and ₹3,751/qtl cost baselines.',
    bodyKn:
      'ಗದಗ, ರೋಣ, ಲಕ್ಷ್ಮೇಶ್ವರ, ಮುಂಡರಗಿ ಮತ್ತು ನರಗುಂದ ಎಪಿಎಂಸಿ ದರಗಳನ್ನು RMS MSP ಹಾಗೂ ₹3,751/ಕ್ವಿಂ ಉತ್ಪಾದನಾ ವೆಚ್ಚದೊಂದಿಗೆ ಹೋಲಿಸುತ್ತದೆ.',
    metaEn: 'OWID Charts · Net In-Hand ₹ Calculator',
    metaKn: 'ದರ ನಕ್ಷೆಗಳು · ನಿವ್ವಳ ₹ ಆದಾಯ ಲೆಕ್ಕಾಚಾರ',
  },
];

export function PublicDashboard() {
  const { lang, setLang } = useApp();
  const { isAuthenticated, accountProfile, signInWithGoogle } = useAuth();

  const isKn = lang === 'kn';
  const scrollProgressRef = useRef(0);

  const [activeNav, setActiveNav] = useState('overview');
  const [activeStageIdx, setActiveStageIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const [webglOk, setWebglOk] = useState(true);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [googleNotice, setGoogleNotice] = useState('');

  const handleWebGLUnavailable = useCallback(() => {
    setWebglOk(false);
  }, []);

  // Track normalized scroll progress without triggering continuous React renders
  useEffect(() => {
    let prevNav = 'overview';
    let prevStage = 0;

    const updateScrollState = () => {
      const maxScroll = Math.max(
        1,
        document.documentElement.scrollHeight - window.innerHeight
      );
      const p = Math.min(1, Math.max(0, window.scrollY / maxScroll));
      scrollProgressRef.current = p;

      const nextNav =
        p < 0.24
          ? 'overview'
          : p < 0.56
          ? 'workflow'
          : p < 0.84
          ? 'capabilities'
          : 'start';

      const nextStage = Math.min(5, Math.max(0, Math.round(p * 5)));

      if (nextNav !== prevNav) {
        prevNav = nextNav;
        setActiveNav(nextNav);
      }
      if (nextStage !== prevStage) {
        prevStage = nextStage;
        setActiveStageIdx(nextStage);
      }
    };

    updateScrollState();
    window.addEventListener('scroll', updateScrollState, { passive: true });
    window.addEventListener('resize', updateScrollState);
    return () => {
      window.removeEventListener('scroll', updateScrollState);
      window.removeEventListener('resize', updateScrollState);
    };
  }, []);

  function jumpToSection(sectionId) {
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  function jumpToStage(stageIndex) {
    const maxScroll = Math.max(
      0,
      document.documentElement.scrollHeight - window.innerHeight
    );
    window.scrollTo({
      top: (stageIndex / 5) * maxScroll,
      behavior: 'smooth',
    });
  }

  async function handleGoogleContinue() {
    setGoogleNotice('');
    setGoogleBusy(true);
    try {
      const { error } = await signInWithGoogle('/app/overview');
      if (error) {
        setGoogleNotice(error.message || 'Could not initialize Google sign-in.');
        setGoogleBusy(false);
      }
    } catch (err) {
      setGoogleNotice(err?.message || 'Could not initialize Google sign-in.');
      setGoogleBusy(false);
    }
  }

  const workbenchHref =
    isAuthenticated && accountProfile?.onboarding_completed === false
      ? '/auth/callback'
      : '/app/overview';

  const activeTelemetry = STAGE_TELEMETRY[activeStageIdx] || STAGE_TELEMETRY[0];

  return (
    <div className="pub-dashboard" data-lang={lang}>
      {/* Fixed 3D WebGL Background Stage (Strictly mounted only on /) */}
      {webglOk ? (
        <Suspense fallback={null}>
          <ScrollCropBackground
            scrollProgressRef={scrollProgressRef}
            paused={paused}
            onWebGLUnavailable={handleWebGLUnavailable}
          />
        </Suspense>
      ) : (
        <div
          aria-hidden="true"
          style={{
            position: 'fixed',
            right: '4vw',
            bottom: '10vh',
            zIndex: 1,
            opacity: 0.25,
            pointerEvents: 'none',
          }}
        >
          <LifecycleStageIllustration stageIndex={activeStageIdx} size={200} />
        </div>
      )}

      {/* Atmospheric Edge Readability Veil */}
      <div className="pub-veil" aria-hidden="true" />

      {/* Fixed Header (64px height, z-index: 40) */}
      <header className="pub-header">
        <div className="pub-header-inner">
          <a
            href="#overview"
            className="pub-brand"
            onClick={(e) => {
              e.preventDefault();
              jumpToSection('overview');
            }}
          >
            <svg
              width="28"
              height="28"
              viewBox="0 0 28 28"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
            >
              <rect width="28" height="28" rx="6" fill="#ECF5EF" />
              <path
                d="M5 20.5C8.5 19.2 19.5 19.2 23 20.5"
                stroke="#174D32"
                strokeWidth="1.75"
                strokeLinecap="round"
              />
              <path
                d="M14 20V10.5M14 13.5C14 10.5 10.8 8.5 8.5 9.2C8.8 11.8 11 13.8 14 13.5ZM14 11.5C14 8.5 17.2 6.8 19.5 7.5C19.1 10.2 16.9 11.9 14 11.5Z"
                stroke="#174D32"
                strokeWidth="1.65"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <div>
              <div className="pub-brand-title">
                {isKn ? 'ಕಡಲೆ ಕೇಂದ್ರ' : 'KadaleKendra'}
              </div>
              <div className="pub-brand-sub">GADAG · CICER ARIETINUM</div>
            </div>
          </a>

          <nav className="pub-nav" aria-label="Public dashboard sections">
            {NAV_LINKS.map((item) => (
              <a
                key={item.id}
                href={item.href}
                className={`pub-nav-link ${activeNav === item.id ? 'is-active' : ''}`}
                onClick={(e) => {
                  e.preventDefault();
                  jumpToSection(item.id);
                }}
              >
                {isKn ? item.kn : item.en}
              </a>
            ))}
          </nav>

          <div className="pub-header-actions">
            <div className="pub-lang-toggle" role="group" aria-label="Language toggle">
              <button
                type="button"
                className={`pub-lang-btn ${lang === 'en' ? 'is-active' : ''}`}
                aria-pressed={lang === 'en'}
                onClick={() => setLang('en')}
              >
                EN
              </button>
              <button
                type="button"
                className={`pub-lang-btn ${lang === 'kn' ? 'is-active' : ''}`}
                aria-pressed={lang === 'kn'}
                onClick={() => setLang('kn')}
              >
                ಕನ್ನಡ
              </button>
            </div>

            {isAuthenticated ? (
              <Link to={workbenchHref} className="pub-btn-forest">
                {isKn ? 'ಕಾರ್ಯಕ್ಷೇತ್ರ ತೆರೆಯಿರಿ ->' : 'Open Workbench ->'}
              </Link>
            ) : (
              <>
                <Link to="/signin" className="pub-btn-hairline">
                  {isKn ? 'ಸೈನ್ ಇನ್' : 'Sign in'}
                </Link>
                <Link to="/signup" className="pub-btn-forest">
                  {isKn ? 'ನೋಂದಣಿ' : 'Register'}
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Right-Edge Vertical 6-Dot Progress Rail (> 1040px) */}
      <nav className="pub-dot-rail" aria-label="3D crop lifecycle stages">
        {STAGE_TELEMETRY.map((st, idx) => (
          <button
            key={st.en}
            type="button"
            className={`pub-dot-btn ${activeStageIdx === idx ? 'is-active' : ''}`}
            aria-label={isKn ? st.kn : st.en}
            title={isKn ? st.kn : st.en}
            onClick={() => jumpToStage(idx)}
          />
        ))}
      </nav>

      {/* Bottom-Right Fixed Telemetry Chip & Pause 3D Control */}
      <div className="pub-telemetry-dock">
        <div className="pub-telemetry-chip" aria-live="polite">
          <span className="pub-static-dot" aria-hidden="true" />
          <span>{isKn ? activeTelemetry.kn : activeTelemetry.en}</span>
        </div>

        {webglOk && (
          <button
            type="button"
            className="pub-pause-btn"
            aria-pressed={paused}
            onClick={() => setPaused((prev) => !prev)}
          >
            {paused
              ? isKn
                ? '3D ಮುಂದುವರಿಸಿ'
                : 'Resume 3D'
              : isKn
              ? '3D ನಿಲ್ಲಿಸಿ'
              : 'Pause 3D'}
          </button>
        )}
      </div>

      {/* 4 Full-Height Editorial Scroll Sections */}
      <main className="pub-main">
        {/* SECTION 1: #overview */}
        <section id="overview" className="pub-section" aria-labelledby="pub-hero-heading">
          <header className="pub-heading-wrap">
            <span className="pub-eyebrow">
              {isKn
                ? 'ಗದಗ ಜಿಲ್ಲೆ · ಉತ್ತರ ಒಣ ವಲಯ (Zone 3)'
                : 'GADAG DISTRICT · NORTHERN DRY ZONE (ZONE 3)'}
            </span>
            <h1 id="pub-hero-heading" className="pub-display-title">
              {isKn
                ? 'ಗದಗ ಕಡಲೆ ಬೆಳೆಗೆ ವೈಜ್ಞಾನಿಕ ಸಲಹೆ ಮತ್ತು ಎಪಿಎಂಸಿ ಮಾರುಕಟ್ಟೆ ಸ್ಪಷ್ಟತೆ.'
                : 'Clinical agronomy and mandi clarity for Gadag Bengal gram.'}
            </h1>
            <p className="pub-lead">
              {isKn
                ? 'ಕಪ್ಪು ಹತ್ತಿ ಮತ್ತು ಕೆಂಪು ಮಣ್ಣಿನ ತೇವಾಂಶ ಸಲಹೆ, ಸಾವಯವ ರೋಗ ತಪಾಸಣೆ ಹಾಗೂ 5 ಎಪಿಎಂಸಿ ದರಗಳನ್ನು ಒಂದೇ ಕಾರ್ಯಕ್ಷೇತ್ರದಲ್ಲಿ ಪರಿಶೀಲಿಸಿ.'
                : 'Residual-moisture Rabi advisories, visual leaf-scan pathology with organic protocols, and RMS MSP spreads locked strictly to Gadag District.'}
            </p>
          </header>

          <div className="vellum pub-dock-panel">
            <div className="pub-kpi-grid">
              <div className="pub-kpi-cell">
                <div className="pub-kpi-kicker">
                  {isKn ? 'ಪ್ರಾದೇಶಿಕ ವ್ಯಾಪ್ತಿ' : 'DISTRICT SCOPE'}
                </div>
                <div className="pub-kpi-num">
                  {isKn ? '7 ತಾಲೂಕುಗಳು' : '7 Gadag Taluks'}
                </div>
                <div className="pub-kpi-sub">
                  {isKn
                    ? 'ಗದಗ, ರೋಣ, ನರಗುಂದ, ಶಿರಹಟ್ಟಿ, ಮುಂಡರಗಿ, ಗಜೇಂದ್ರಗಡ, ಲಕ್ಷ್ಮೇಶ್ವರ'
                    : 'Gadag, Rona, Nargund, Shirahatti, Mundaragi, Gajendragad, Lakshmeshwar'}
                </div>
              </div>

              <div className="pub-kpi-cell">
                <div className="pub-kpi-kicker">
                  {isKn ? 'ಕಡಲೆ ತಳಿಗಳು' : 'APPROVED CULTIVARS'}
                </div>
                <div className="pub-kpi-num">
                  {isKn ? '5 ರಬಿ ತಳಿಗಳು' : '5 Gram Varieties'}
                </div>
                <div className="pub-kpi-sub">
                  JG-11, Super Annigeri-1, JAKI-9218, JG-14, Kabuli Kripa
                </div>
              </div>

              <div className="pub-kpi-cell">
                <div className="pub-kpi-kicker">
                  {isKn ? 'RMS 2027-28 ಬೆಂಬಲ ಬೆಲೆ' : 'RMS 2027-28 MSP'}
                </div>
                <div className="pub-kpi-num">₹5,958 / qtl</div>
                <div className="pub-kpi-sub">
                  {isKn
                    ? 'RMS 2026-27: ₹5,875 · ಉತ್ಪಾದನಾ ವೆಚ್ಚ ₹3,751/ಕ್ವಿಂ'
                    : 'RMS 2026-27: ₹5,875 · Cost anchor ₹3,751/qtl'}
                </div>
              </div>

              <div className="pub-kpi-cell">
                <div className="pub-kpi-kicker">
                  {isKn ? 'ಕ್ಷಾರೀಯ ಮಣ್ಣಿನ ಮಿತಿ' : 'ALKALINITY TRIGGER'}
                </div>
                <div className="pub-kpi-num pub-kpi-num--alert">pH &gt; 7.8</div>
                <div className="pub-kpi-sub">
                  {isKn
                    ? 'ಕಪ್ಪು ಮಣ್ಣಿನ ಕಬ್ಬಿಣ-ಸತು ಕೊರತೆಗೆ ಸ್ವಯಂಚಾಲಿತ ಎಚ್ಚರಿಕೆ'
                    : 'Automatic calcareous iron-chlorosis warning on Vertisols'}
                </div>
              </div>
            </div>

            <div className="pub-dock-footer">
              <div className="pub-mono" style={{ fontSize: '12px', color: 'var(--ink-secondary)' }}>
                {isKn
                  ? 'ಕೆಳಗೆ ಸ್ಕ್ರಾಲ್ ಮಾಡಿ: ಬೀಜ ಬಿತ್ತನೆಯಿಂದ ಕಟಾವು ಮತ್ತು ಪರ್ಯಾಯ ಹೊದಿಕೆಯವರೆಗೆ 105 ದಿನಗಳ ಬೆಳೆ ಹಂತಗಳನ್ನು ನೋಡಿ.'
                  : 'Scroll to follow 105 days of Cicer arietinum development across Gadag furrows.'}
              </div>
              <div className="pub-dock-actions">
                <Link
                  to={isAuthenticated ? workbenchHref : '/signup'}
                  className="pub-btn-forest"
                >
                  {isAuthenticated
                    ? isKn
                      ? 'ಕಾರ್ಯಕ್ಷೇತ್ರ ತೆರೆಯಿರಿ ->'
                      : 'Open Workbench ->'
                    : isKn
                    ? 'ತಾಕು ಸಲಹೆ ಪ್ರಾರಂಭಿಸಿ ->'
                    : 'Start Plot Assessment ->'}
                </Link>
                <a
                  href="#workflow"
                  className="pub-btn-hairline"
                  onClick={(e) => {
                    e.preventDefault();
                    jumpToSection('workflow');
                  }}
                >
                  {isKn ? 'ರಬಿ ಹಂತಗಳು' : 'Rabi Workflow'}
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 2: #workflow */}
        <section id="workflow" className="pub-section" aria-labelledby="pub-workflow-heading">
          <header className="pub-heading-wrap">
            <span className="pub-eyebrow">
              {isKn
                ? '105-ದಿನಗಳ ರಬಿ ಚಕ್ರ · ತೇವಾಂಶ ಆಧಾರಿತ'
                : '105-DAY RABI LIFECYCLE · RESIDUAL MOISTURE'}
            </span>
            <h2 id="pub-workflow-heading" className="pub-section-title">
              {isKn
                ? 'ಕಪ್ಪು ಮಣ್ಣಿನ ಬೀಜಪಾತಿಯಿಂದ ಜೋಳದ ಪರ್ಯಾಯ ಬೆಳೆಯವರೆಗೆ ಪ್ರತಿ ಹಂತದ ನಿಗಾ.'
                : 'Tracked from black-cotton seedbed through root nodulation to rotation mulch.'}
            </h2>
            <p className="pub-lead">
              {isKn
                ? 'ಪ್ರತಿ ತಾಕಿನ pH, ತೇವಾಂಶ ಸೂಚ್ಯಂಕ ಮತ್ತು ಹಿಂದಿನ ಮುಂಗಾರು ಬೆಳೆಗೆ ಅನುಗುಣವಾಗಿ ಹಂತ-ಹಂತದ ನಿರ್ಧಾರ.'
                : 'Plot timelines adapt dynamically to Gadag taluk moisture budgets, soil calcareous depth, and protective irrigation schedules.'}
            </p>
          </header>

          <div className="vellum pub-dock-panel">
            <div className="pub-workflow-grid">
              {RABI_PHASES.map((phase) => (
                <article key={phase.das} className="pub-stage-col">
                  <span className="pub-stage-das">{phase.das}</span>
                  <h3 className="pub-stage-name">
                    {isKn ? phase.knTitle : phase.enTitle}
                  </h3>
                  <p className="pub-stage-desc">
                    {isKn ? phase.knDesc : phase.enDesc}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* SECTION 3: #capabilities */}
        <section id="capabilities" className="pub-section" aria-labelledby="pub-cap-heading">
          <header className="pub-heading-wrap">
            <span className="pub-eyebrow">
              {isKn
                ? 'ಕೆವಿಕೆ ಹುಲಕೋಟಿ ಮತ್ತು ಕೃಷಿ ವಿವಿ ಧಾರವಾಡ ಆಧಾರಿತ'
                : 'KVK HULKOTI & UAS DHARWAD EVIDENCE'}
            </span>
            <h2 id="pub-cap-heading" className="pub-section-title">
              {isKn
                ? 'ವಿವರಣಾತ್ಮಕ ಎಲೆ ತಪಾಸಣೆ, ಸಾವಯವ ಚಿಕಿತ್ಸೆ ಮತ್ತು ಎಪಿಎಂಸಿ ಲೆಕ್ಕಾಚಾರ.'
                : 'Explainable leaf screening, 100% organic remedies, and APMC realization.'}
            </h2>
            <p className="pub-lead">
              {isKn
                ? 'ಪ್ರತಿ ಶಿಫಾರಸು ಏಕೆ ನೀಡಲಾಗಿದೆ, ಯಾವಾಗ ಮಾಡಬೇಕು ಮತ್ತು ಅಪಾಯದ ಮಿತಿಗಳೇನು ಎಂಬುದನ್ನು ಸ್ಪಷ್ಟವಾಗಿ ವಿವರಿಸುತ್ತದೆ.'
                : 'Every advisory explains what to do, when to act, confidence bounds, risk caveats, and an escalation toggle to KVK Hulkoti agronomists.'}
            </p>
          </header>

          <div className="pub-cap-grid">
            {CAPABILITIES.map((cap) => (
              <article
                key={cap.badgeEn}
                className={`vellum pub-cap-card ${
                  cap.variant === 'terracotta'
                    ? 'pub-cap-card--terracotta'
                    : cap.variant === 'ochre'
                    ? 'pub-cap-card--ochre'
                    : ''
                }`}
              >
                <span
                  className={`pub-cap-badge ${
                    cap.variant === 'terracotta'
                      ? 'pub-cap-badge--terracotta'
                      : cap.variant === 'ochre'
                      ? 'pub-cap-badge--ochre'
                      : ''
                  }`}
                >
                  {isKn ? cap.badgeKn : cap.badgeEn}
                </span>
                <h3 className="pub-cap-title">
                  {isKn ? cap.titleKn : cap.titleEn}
                </h3>
                <p className="pub-cap-body">{isKn ? cap.bodyKn : cap.bodyEn}</p>
                <div className="pub-cap-meta">
                  {isKn ? cap.metaKn : cap.metaEn}
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* SECTION 4: #start */}
        <section
          id="start"
          className="pub-section pub-section--final"
          aria-labelledby="pub-start-heading"
        >
          <header className="pub-heading-wrap">
            <span className="pub-eyebrow">
              {isKn
                ? 'ರೈತರ ಪ್ರವೇಶ · ಕನ್ನಡ ಮತ್ತು ಇಂಗ್ಲಿಷ್'
                : 'FARMER WORKBENCH ACCESS · EN / ಕನ್ನಡ'}
            </span>
            <h2 id="pub-start-heading" className="pub-section-title">
              {isKn
                ? 'ನಿಮ್ಮ ಗದಗ ಕಡಲೆ ತಾಕನ್ನು ನೋಂದಾಯಿಸಿ ರಬಿ ಆದಾಯವನ್ನು ದಾಖಲಿಸಿ.'
                : 'Enter the operational workbench for your Gadag Bengal gram plot.'}
            </h2>
          </header>

          <div className="vellum pub-dock-panel">
            <div className="pub-start-layout">
              <div>
                <h3 className="pub-start-title">
                  {isAuthenticated
                    ? isKn
                      ? 'ನಿಮ್ಮ ಕಾರ್ಯಕ್ಷೇತ್ರ ಸಿದ್ಧವಾಗಿದೆ'
                      : 'Your Gadag farmer workspace is active'
                    : isKn
                    ? 'ಉಚಿತ ರೈತ ಖಾತೆಯೊಂದಿಗೆ ಮುಂದುವರಿಯಿರಿ'
                    : 'Sign in or register for full field & mandi tools'}
                </h3>
                <p className="pub-start-desc">
                  {isKn
                    ? 'ಒಳಗಿನ ಕಾರ್ಯಕ್ಷೇತ್ರದಲ್ಲಿ ವೇಗದ 2D ಕೋಷ್ಟಕಗಳು, ಕಡಿಮೆ ನೆಟ್‌ವರ್ಕ್ (Low-Bandwidth) ಮೋಡ್, SVG ದರ ನಕ್ಷೆಗಳು ಮತ್ತು CSV ಕ್ಷೇತ್ರ ದಾಖಲೆ ರಫ್ತು ಲಭ್ಯವಿವೆ.'
                    : 'Inside the authenticated workbench: zero WebGL overhead, Low-Bandwidth HTML tables, live Leaflet/Open-Meteo telemetry, and downloadable CSV field logs.'}
                </p>
                <ul className="pub-start-list">
                  <li>{isKn ? '• ಕಡಿಮೆ ಡೇಟಾ 2D ಮೋಡ್' : '• Low-Bandwidth 2D Mode'}</li>
                  <li>{isKn ? '• CSV ಕ್ಷೇತ್ರ ದಾಖಲೆ' : '• CSV Field Export'}</li>
                  <li>{isKn ? '• KVK ಹುಲಕೋಟಿ ವಿಮರ್ಶೆ' : '• KVK Review Hook'}</li>
                </ul>
              </div>

              <div className="pub-start-cta-col">
                {isAuthenticated ? (
                  <>
                    <Link to={workbenchHref} className="pub-btn-forest">
                      {isKn ? 'ಕಾರ್ಯಕ್ಷೇತ್ರ ತೆರೆಯಿರಿ ->' : 'Open Workbench ->'}
                    </Link>
                    <Link to="/app/logs" className="pub-btn-hairline">
                      {isKn ? 'ಕ್ಷೇತ್ರ ಪ್ರತಿಕ್ರಿಯೆ ದಾಖಲೆ' : 'Field Feedback Log'}
                    </Link>
                  </>
                ) : (
                  <>
                    <Link to="/signup" className="pub-btn-forest">
                      {isKn ? 'ರೈತ ಖಾತೆ ನೋಂದಾಯಿಸಿ ->' : 'Register Farmer Account ->'}
                    </Link>
                    <Link to="/signin" className="pub-btn-hairline">
                      {isKn ? 'ಈಗಾಗಲೇ ಖಾತೆ ಇದೆಯೇ? ಸೈನ್ ಇನ್' : 'Sign in with Email'}
                    </Link>
                    <button
                      type="button"
                      className="pub-btn-google"
                      disabled={googleBusy}
                      onClick={handleGoogleContinue}
                    >
                      <svg width="16" height="16" viewBox="0 0 18 18" aria-hidden="true">
                        <path
                          fill="#4285F4"
                          d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844a4.14 4.14 0 0 1-1.796 2.716v2.259h2.908c1.702-1.567 2.684-3.875 2.684-6.615Z"
                        />
                        <path
                          fill="#34A853"
                          d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18Z"
                        />
                        <path
                          fill="#FBBC05"
                          d="M3.964 10.71A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.042l3.007-2.332Z"
                        />
                        <path
                          fill="#EA4335"
                          d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58Z"
                        />
                      </svg>
                      <span>
                        {googleBusy
                          ? isKn
                            ? 'ಗೂಗಲ್‌ಗೆ ಸಂಪರ್ಕಿಸಲಾಗುತ್ತಿದೆ...'
                            : 'Connecting to Google...'
                          : isKn
                          ? 'ಗೂಗಲ್ ಮೂಲಕ ಮುಂದುವರಿಯಿರಿ'
                          : 'Continue with Google'}
                      </span>
                    </button>
                    {googleNotice && (
                      <div className="pub-oauth-note" role="status">
                        {googleNotice}
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>

            <footer className="pub-colophon">
              <span>
                KADALEKENDRA · RFIN GADAG · CICER ARIETINUM (ಕಡಲೆ) · ZONE 3 KARNATAKA
              </span>
              <span>
                RMS 2026-27 MSP ₹5,875 · RMS 2027-28 MSP ₹5,958 · 5 GADAG APMCs
              </span>
            </footer>
          </div>
        </section>
      </main>
    </div>
  );
}

export default PublicDashboard;
