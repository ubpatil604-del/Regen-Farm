import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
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
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <Link
          to="/app/overview"
          className="btn-secondary"
          style={{ minHeight: 42, padding: '6px 12px', fontSize: 13 }}
        >
          <ArrowLeft size={16} aria-hidden="true" />
          <span>{isKn ? 'ಮುಖಪುಟ' : 'Back to Home'}</span>
        </Link>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <WeatherSunCloudIllustration size={36} />
          <span style={{ fontWeight: 700, fontSize: 15 }}>
            {isKn ? `${talukLabel} ಹವಾಮಾನ` : `${talukLabel} Weather`}
          </span>
        </div>
      </div>

      <WeatherTelemetryCard
        weather={activeWeather}
        talukLabel={talukLabel}
        isLoading={isLoadingWeather}
        onRefresh={() => refreshWeather(selectedTalukRecord.name_en)}
      />

      <section className="section-card">
        <div className="section-card-header">
          <h3 className="section-card-title">
            {isKn ? 'ಕಡಲೆ ಬೆಳೆ ಹವಾಮಾನ ಮಾರ್ಗದರ್ಶಿ' : 'Bengal Gram Weather Advisory Rules'}
          </h3>
        </div>
        <div className="section-card-body" style={{ display: 'grid', gap: 10 }}>
          <div style={{ backgroundColor: 'var(--warm-cream)', padding: 12, borderRadius: 12 }}>
            <strong style={{ fontSize: 13.5 }}>
              {isKn ? 'ತೇವಾಂಶ 75% ಕ್ಕಿಂತ ಹೆಚ್ಚಾದರೆ:' : 'When Humidity > 75%:'}
            </strong>
            <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--ink-secondary)' }}>
              {isKn
                ? 'ಅಸ್ಕೋಕೈಟಾ ಬ್ಲೈಟ್ (ಚುಕ್ಕೆ ರೋಗ) ಅಪಾಯ ಹೆಚ್ಚು. ಎಲೆಗಳನ್ನು ಸ್ಕ್ಯಾನ್ ಮಾಡಿ ಮತ್ತು ಪ್ರವಾಹ ನೀರಾವರಿ ತಪ್ಪಿಸಿ.'
                : 'Higher Ascochyta blight risk. Inspect canopy leaves with the Crop Scanner and avoid flood irrigation.'}
            </p>
          </div>
          <div style={{ backgroundColor: 'var(--soft-mint)', padding: 12, borderRadius: 12 }}>
            <strong style={{ fontSize: 13.5 }}>
              {isKn ? 'ಉಷ್ಣಾಂಶ 34°C ದಾಟಿದರೆ:' : 'When Temperature > 34°C:'}
            </strong>
            <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--ink-secondary)' }}>
              {isKn
                ? 'ಹೂವು ಮತ್ತು ಕಾಯಿ ಕಟ್ಟುವ ಹಂತದಲ್ಲಿ ತೇವಾಂಶ ಕಾಪಾಡಲು ಮಲ್ಚಿಂಗ್ ಮತ್ತು ಬೆಳಗಿನ ಲಘು ನೀರಾವರಿ ನೀಡಿ.'
                : 'Protect flowering and pod-filling stages with residue mulching and light morning irrigation.'}
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
