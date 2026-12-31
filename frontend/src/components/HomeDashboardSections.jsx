import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  AssistantVoiceIllustration,
  BengalGramPodIllustration,
  CropDiseaseIllustration,
  DroneSprayIllustration,
  FarmerFieldIllustration,
  FarmingToolsIllustration,
  FieldRecordIllustration,
  HarvestProfitIllustration,
  HelpDeskIllustration,
  MandiMarketIllustration,
  SoilRootsIllustration,
  WeatherSunCloudIllustration,
} from './illustrations/AgriIllustrations';

function formatTodayDate(lang) {
  try {
    return new Date().toLocaleDateString(lang === 'kn' ? 'kn-IN' : 'en-IN', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    });
  } catch {
    return '';
  }
}

export function HomeWeatherPanel({ weather, talukLabel, phNum, isCalcareousRisk }) {
  const { lang } = useApp();
  const isKn = lang === 'kn';

  const tempVal =
    weather?.temp_c !== null && weather?.temp_c !== undefined
      ? `${Math.round(Number(weather.temp_c))}°C`
      : '—';
  const humidityVal =
    weather?.humidity_pct !== null && weather?.humidity_pct !== undefined
      ? `${Math.round(Number(weather.humidity_pct))}%`
      : '—';
  const windVal =
    weather?.wind_kph !== null && weather?.wind_kph !== undefined
      ? `${Math.round(Number(weather.wind_kph))} km/h`
      : '—';
  const rainVal =
    weather?.rain_prob_pct !== null && weather?.rain_prob_pct !== undefined
      ? `${Math.round(Number(weather.rain_prob_pct))}%`
      : weather?.precip_mm !== null && weather?.precip_mm !== undefined
      ? `${Number(weather.precip_mm).toFixed(1)} mm`
      : '—';

  const topSignal = Array.isArray(weather?.signals)
    ? weather.signals.find((s) => s.severity === 'alert' || s.severity === 'caution') ||
      weather.signals[0]
    : null;

  return (
    <section
      className="kk-weather-panel"
      aria-label={isKn ? 'ತಾಲೂಕು ಹವಾಮಾನ ಫಲಕ' : 'Taluk Weather Panel'}
    >
      <div className="kk-weather-top">
        <div>
          <h2 className="kk-weather-loc">{talukLabel}</h2>
          <div className="kk-weather-date">{formatTodayDate(lang)}</div>
        </div>

        <div className="kk-weather-metrics">
          <span className="kk-weather-metric">
            {isKn ? 'ಮಳೆ:' : 'Rain:'} <strong>{rainVal}</strong>
          </span>
          <span className="kk-weather-metric">
            {isKn ? 'ತೇವಾಂಶ:' : 'Humidity:'} <strong>{humidityVal}</strong>
          </span>
          <span className="kk-weather-metric">
            {isKn ? 'ಗಾಳಿ:' : 'Wind:'} <strong>{windVal}</strong>
          </span>
        </div>

        <div className="kk-weather-temp-box">
          <span className="kk-weather-temp">{tempVal}</span>
          <WeatherSunCloudIllustration size={40} />
        </div>
      </div>

      {(topSignal || isCalcareousRisk) && (
        <div
          className={`kk-weather-alert-strip ${
            topSignal?.severity === 'alert' || isCalcareousRisk ? 'is-alert' : ''
          }`}
        >
          <span>
            {topSignal
              ? topSignal.title || topSignal.message
              : isKn
              ? `ಮಣ್ಣು pH ${phNum.toFixed(1)} (>7.8) — ಕಬ್ಬಿಣ-ಸತು ಪೋಷಣೆ ಗಮನಿಸಿ`
              : `Soil pH ${phNum.toFixed(1)} (>7.8) — Check Zn/Fe foliar protocol`}
          </span>
          <Link
            to="/app/weather"
            style={{
              fontWeight: 700,
              color: 'var(--primary-green)',
              textDecoration: 'none',
              whiteSpace: 'nowrap',
            }}
          >
            {isKn ? 'ವಿವರ' : 'Forecast'} →
          </Link>
        </div>
      )}
    </section>
  );
}

export function HomeAgriBanner({ talukLabel, isCalcareousRisk, modalPrice }) {
  const { lang } = useApp();
  const isKn = lang === 'kn';
  const [slideIdx, setSlideIdx] = useState(0);
  const touchStartX = useRef(null);

  const slides = [
    {
      id: 'advisory',
      eyebrow: isKn ? `ರಬಿ ಕಡಲೆ · ${talukLabel}` : `Rabi Bengal Gram · ${talukLabel}`,
      title: isCalcareousRisk
        ? isKn
          ? 'ಸುಣ್ಣದ ಮಣ್ಣು (pH > 7.8) ರಕ್ಷಣೆ ಸಲಹೆ'
          : 'Calcareous Soil Care for Your Plot'
        : isKn
        ? 'ನಿಮ್ಮ ತಾಕಿಗೆ ಸೂಕ್ತ ಕಡಲೆ ಸಲಹೆ ಪಡೆಯಿರಿ'
        : 'Personalized Bengal Gram Plot Advisory',
      desc: isCalcareousRisk
        ? isKn
          ? 'ಎಲೆ ಹಳದಿ ಆಗುವುದನ್ನು ತಡೆಯಲು 25-30 ದಿನದಲ್ಲಿ FeSO4 + ZnSO4 ಸಿಂಪಡಣೆ ವೇಳಾಪಟ್ಟಿ ನೋಡಿ.'
          : 'Prevent iron chlorosis with KVK Hulkoti ZnSO4 + FeSO4 schedule at 25–30 DAS.'
        : isKn
        ? 'ಮಣ್ಣಿನ ತೇವಾಂಶ, ತಳಿ ಮತ್ತು ಬೀಜೋಪಚಾರದ ಸಂಪೂರ್ಣ 4-ಹಂತದ ಮಾರ್ಗದರ್ಶಿ.'
        : 'Get 4-stage Rabi crop calendar, Trichoderma biopriming & moisture guidance.',
      cta: isKn ? 'ಸಲಹೆ ನೋಡಿ' : 'Get Plot Advice',
      to: '/app/advisory',
      Art: FarmerFieldIllustration,
    },
    {
      id: 'scan',
      eyebrow: isKn ? 'ಎಲೆ ರೋಗ ಪತ್ತೆ' : 'AI Leaf Screening',
      title: isKn
        ? 'ಕಡಲೆ ಎಲೆಯ ಫೋಟೋ ತೆಗೆದು ರೋಗ ಪರೀಕ್ಷಿಸಿ'
        : 'Scan Bengal Gram Leaf in Seconds',
      desc: isKn
        ? 'ಫ್ಯುಸೇರಿಯಂ ಸೊರಗು, ಅಸ್ಕೋಕೈಟಾ ಚುಕ್ಕೆ ಮತ್ತು ಬೇರು ಕೊಳೆ ರೋಗವನ್ನು ತಕ್ಷಣ ಗುರುತಿಸಿ.'
        : 'Detect Fusarium wilt, Ascochyta blight & Dry root rot with visual heatmap explanation.',
      cta: isKn ? 'ಈಗ ಸ್ಕ್ಯಾನ್ ಮಾಡಿ' : 'Scan Leaf Now',
      to: '/app/disease',
      Art: BengalGramPodIllustration,
    },
    {
      id: 'market',
      eyebrow: isKn ? 'ಗದಗ ಎಪಿಎಂಸಿ ಮಂಡಿ' : 'Gadag APMC & MSP',
      title:
        modalPrice !== null && modalPrice !== undefined
          ? isKn
            ? `ಇಂದಿನ ಮಂಡಿ ದರ ₹${Number(modalPrice).toLocaleString('en-IN')}/ಕ್ವಿಂಟಲ್`
            : `Today's Mandi Rate: ₹${Number(modalPrice).toLocaleString('en-IN')}/qtl`
          : isKn
          ? 'ಎಪಿಎಂಸಿ ದರ ಮತ್ತು ಲಾಭ ಲೆಕ್ಕಾಚಾರ'
          : 'Compare APMC Prices & Net Profit',
      desc: isKn
        ? 'RMS 2027-28 ಎಂಎಸ್‌ಪಿ ₹5,958 ಜೊತೆ ಸಾಗಾಣಿಕೆ ವೆಚ್ಚ ಕಳೆದು ನಿವ್ವಳ ಲಾಭ ಲೆಕ್ಕ ಹಾಕಿ.'
        : 'Benchmark against ₹5,958/qtl RMS MSP and calculate haulage-adjusted net profit.',
      cta: isKn ? 'ಮಂಡಿ ದರ ನೋಡಿ' : 'Check Mandi',
      to: '/app/market',
      Art: MandiMarketIllustration,
    },
  ];

  const active = slides[slideIdx];
  const ArtComponent = active.Art;

  function handleTouchStart(e) {
    touchStartX.current = e.touches?.[0]?.clientX ?? null;
  }

  function handleTouchEnd(e) {
    if (touchStartX.current === null) return;
    const endX = e.changedTouches?.[0]?.clientX ?? touchStartX.current;
    const diff = touchStartX.current - endX;
    if (diff > 40) {
      setSlideIdx((i) => (i + 1) % slides.length);
    } else if (diff < -40) {
      setSlideIdx((i) => (i - 1 + slides.length) % slides.length);
    }
    touchStartX.current = null;
  }

  return (
    <section
      className="kk-banner-card"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      aria-label={isKn ? 'ಕೃಷಿ ಶಿಫಾರಸುಗಳು' : 'Featured Farming Recommendations'}
    >
      <div>
        <span className="kk-banner-eyebrow">{active.eyebrow}</span>
        <h2 className="kk-banner-title">{active.title}</h2>
        <p className="kk-banner-desc">{active.desc}</p>

        <div className="kk-banner-actions">
          <Link to={active.to} className="kk-banner-cta">
            <span>{active.cta}</span>
            <ArrowRight size={16} aria-hidden="true" />
          </Link>

          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <button
              type="button"
              className="kk-banner-dot-btn"
              onClick={() => setSlideIdx((i) => (i - 1 + slides.length) % slides.length)}
              aria-label={isKn ? 'ಹಿಂದಿನ ಬ್ಯಾನರ್' : 'Previous banner'}
              style={{ color: '#FFFFFF' }}
            >
              <ChevronLeft size={18} aria-hidden="true" />
            </button>
            <div className="kk-banner-dots">
              {slides.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  className={`kk-banner-dot-btn ${idx === slideIdx ? 'is-active' : ''}`}
                  onClick={() => setSlideIdx(idx)}
                  aria-label={`Slide ${idx + 1}`}
                  aria-pressed={idx === slideIdx}
                >
                  <span className="kk-banner-dot" />
                </button>
              ))}
            </div>
            <button
              type="button"
              className="kk-banner-dot-btn"
              onClick={() => setSlideIdx((i) => (i + 1) % slides.length)}
              aria-label={isKn ? 'ಮುಂದಿನ ಬ್ಯಾನರ್' : 'Next banner'}
              style={{ color: '#FFFFFF' }}
            >
              <ChevronRight size={18} aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      <div className="kk-banner-art">
        <ArtComponent size={92} />
      </div>
    </section>
  );
}

export function HomeQuickAccessGrid() {
  const { lang } = useApp();
  const isKn = lang === 'kn';

  const tiles = [
    {
      to: '/app/advisory',
      label: isKn ? 'ಬೆಳೆ ಸಲಹೆ' : 'Crop Advisory',
      Illustration: FarmingToolsIllustration,
    },
    {
      to: '/app/disease',
      label: isKn ? 'ರೋಗ ಪತ್ತೆ' : 'Disease Scan',
      Illustration: CropDiseaseIllustration,
    },
    {
      to: '/app/weather',
      label: isKn ? 'ಹವಾಮಾನ' : 'Weather Forecast',
      Illustration: WeatherSunCloudIllustration,
    },
    {
      to: '/app/market',
      label: isKn ? 'ಮಂಡಿ ದರ' : 'Mandi Prices',
      Illustration: MandiMarketIllustration,
    },
    {
      to: '/app/soil-test',
      label: isKn ? 'ಮಣ್ಣು ಪರೀಕ್ಷೆ' : 'Soil Health & Test',
      Illustration: SoilRootsIllustration,
    },
    {
      to: '/app/market#calculator',
      label: isKn ? 'ಲಾಭ ಲೆಕ್ಕಾಚಾರ' : 'Profit Calculator',
      Illustration: HarvestProfitIllustration,
    },
    {
      to: '/app/lifecycle',
      label: isKn ? 'ಬೆಳೆ ಹಂತಗಳು' : 'Crop Lifecycle',
      Illustration: BengalGramPodIllustration,
    },
    {
      to: '/app/logs',
      label: isKn ? 'ಹೊಲದ ದಾಖಲೆ' : 'Field Records',
      Illustration: FieldRecordIllustration,
    },
    {
      to: '/app/help-desk',
      label: isKn ? 'ರೈತ ಸಹಾಯ ಕೇಂದ್ರ' : 'Help Desk',
      Illustration: HelpDeskIllustration,
    },
    {
      to: '/app/drone-booking',
      label: isKn ? 'ಡ್ರೋನ್ ಬುಕಿಂಗ್' : 'Drone Booking Slot',
      Illustration: DroneSprayIllustration,
    },
    {
      to: '/app/assistant',
      label: isKn ? 'AI ಸಹಾಯಕ' : 'Ask AI Assistant',
      Illustration: AssistantVoiceIllustration,
    },
  ];

  return (
    <section aria-label={isKn ? 'ತ್ವರಿತ ಸೇವೆಗಳು' : 'Quick Access Services'}>
      <div className="kk-section-heading-row">
        <h2 className="kk-section-heading">
          {isKn ? 'ನಿಮ್ಮ ಕೃಷಿ ಸೇವೆಗಳು' : 'Quick Farm Services'}
        </h2>
      </div>
      <div className="kk-quick-grid">
        {tiles.map(({ to, label, Illustration }) => (
          <Link key={to} to={to} className="kk-quick-tile">
            <Illustration size={52} />
            <span className="kk-quick-tile-label">{label}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}
