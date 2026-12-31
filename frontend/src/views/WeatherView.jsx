import { Link } from 'react-router-dom';
import { ArrowLeft, Droplets, Thermometer } from 'lucide-react';
import { WeatherSunCloudIllustration } from '../components/illustrations/AgriIllustrations';
import { WeatherTelemetryCard } from '../components/WeatherTelemetryCard';
import { useApp } from '../context/AppContext';

export function WeatherView() {
  const {
    lang,
    selectedTalukRecord,
    weatherData,
    weatherLang,
    isLoadingWeather,
    refreshWeather,
    overviewData,
  } = useApp();

  const isKn = lang === 'kn';
  const talukLabel = isKn ? selectedTalukRecord.name_kn : selectedTalukRecord.name_en;
  const activeWeather =
    weatherData && weatherData.taluk_id === selectedTalukRecord.id && weatherLang === lang
      ? weatherData
      : overviewData?.weather || weatherData || null;

  return (
    <div className="kk-home-stack">
      <div className="wx-topbar">
        <Link
          to="/app/overview"
          className="btn-secondary"
          style={{ minHeight: 40, padding: '6px 12px', fontSize: 13 }}
        >
          <ArrowLeft size={15} aria-hidden="true" />
          <span>{isKn ? 'ಮುಖಪುಟ' : 'Home'}</span>
        </Link>
        <div className="wx-topbar-badge">
          <WeatherSunCloudIllustration size={32} />
          <span>{isKn ? `${talukLabel} ಹವಾಮಾನ` : `${talukLabel} Weather`}</span>
        </div>
      </div>

      <WeatherTelemetryCard
        weather={activeWeather}
        talukLabel={talukLabel}
        isLoading={isLoadingWeather}
        onRefresh={() => refreshWeather(selectedTalukRecord.name_en)}
      />

      {/* Visual Crop Trigger Rules */}
      <section className="wx-card">
        <h3 className="wx-section-title">
          {isKn ? 'ಕಡಲೆ ಬೆಳೆ ರಕ್ಷಣಾ ನಿಯಮಗಳು' : 'Crop Weather Rules'}
        </h3>
        <div className="wx-rules-grid">
          <div className="wx-rule-card is-humidity">
            <div className="wx-rule-icon">
              <Droplets size={20} aria-hidden="true" />
            </div>
            <div>
              <span className="wx-rule-trigger">{isKn ? 'ತೇವಾಂಶ > 75%' : 'Humidity > 75%'}</span>
              <p>
                {isKn
                  ? 'ಚುಕ್ಕೆ ರೋಗ ಅಪಾಯ — ಎಲೆಗಳನ್ನು ಸ್ಕ್ಯಾನ್ ಮಾಡಿ, ನೆರೆ ನೀರು ಬೇಡ.'
                  : 'Blight risk rises — scan leaves & avoid flood watering.'}
              </p>
            </div>
          </div>

          <div className="wx-rule-card is-heat">
            <div className="wx-rule-icon">
              <Thermometer size={20} aria-hidden="true" />
            </div>
            <div>
              <span className="wx-rule-trigger">{isKn ? 'ತಾಪಮಾನ > 34°C' : 'Temp > 34°C'}</span>
              <p>
                {isKn
                  ? 'ಹೂ/ಕಾಯಿ ರಕ್ಷಣೆಗೆ ಒಣ ಹುಲ್ಲು ಮುಚ್ಚಿಗೆ + ಬೆಳಗಿನ ಲಘು ನೀರು.'
                  : 'Add straw mulch & give light morning watering.'}
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
