import { RefreshCw } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { LoadingSkeleton } from './LoadingSkeleton';

function getProviderLabel(provider, t) {
  if (provider === 'openweathermap') return t('weather.providerOpenWeather');
  if (provider === 'open-meteo') return t('weather.providerOpenMeteo');
  return t('weather.providerUnavailable');
}

function getSeverityTagClass(severity) {
  if (severity === 'alert') return 'status-tag--attention';
  if (severity === 'caution') return 'status-tag--moderate';
  return 'status-tag--optimal';
}

function getSeverityLabel(severity, t) {
  if (severity === 'alert') return t('weather.severityAlert');
  if (severity === 'caution') return t('weather.severityCaution');
  return t('weather.severityNominal');
}

function formatObservedAt(rawIso) {
  if (!rawIso) return '';
  const text = String(rawIso);
  if (text.includes('T')) {
    const [datePart, timePart] = text.split('T');
    return `${datePart} ${timePart.slice(0, 5)} IST`;
  }
  return text;
}

export function WeatherTelemetryCard({
  weather,
  talukLabel,
  isLoading = false,
  compact = false,
  onRefresh = null,
}) {
  const { t } = useApp();

  const heading = compact
    ? `${t('weather.compactTitle')} — ${talukLabel}`
    : t('weather.title');

  const forecast = Array.isArray(weather?.forecast_5d) ? weather.forecast_5d : [];
  const signals = Array.isArray(weather?.signals) ? weather.signals : [];
  const hasForecast = !compact && forecast.length > 0;
  const humidityHigh = weather?.humidity_pct !== null && weather?.humidity_pct !== undefined && Number(weather.humidity_pct) >= 75;
  const heatHigh = weather?.temp_c !== null && weather?.temp_c !== undefined && Number(weather.temp_c) >= 34;

  return (
    <section
      className="section-card"
      aria-labelledby={compact ? 'advisory-weather-heading' : 'overview-weather-heading'}
    >
      <div className="section-card-header">
        <div>
          <h3
            id={compact ? 'advisory-weather-heading' : 'overview-weather-heading'}
            className="section-card-title"
          >
            {heading}
          </h3>
          {!compact && (
            <div className="section-card-sub">
              {t('weather.sub', { taluk: talukLabel })}
            </div>
          )}
        </div>

        <div className="weather-header-meta">
          {weather && (
            <span className="weather-provider-tag">
              {getProviderLabel(weather.provider, t)}
              {weather.observed_at ? ` · ${formatObservedAt(weather.observed_at)}` : ''}
            </span>
          )}
          {onRefresh && (
            <button
              type="button"
              className="weather-refresh-btn"
              onClick={onRefresh}
              disabled={isLoading}
            >
              <RefreshCw size={13} strokeWidth={1.9} aria-hidden="true" />
              <span>{t('weather.refreshBtn')}</span>
            </button>
          )}
        </div>
      </div>

      {isLoading && !weather ? (
        <LoadingSkeleton rows={compact ? 3 : 5} label={t('weather.loading')} />
      ) : !weather ? (
        <div className="section-card-body">
          <p className="view-meta-line" style={{ margin: 0 }}>
            {t('weather.empty')}
          </p>
        </div>
      ) : (
        <>
          <div className="weather-kpi-strip">
            <div className="kpi-cell">
              <span className="kpi-label">{t('weather.tempLabel')}</span>
              <div className="kpi-value-row">
                <span className={`kpi-value ${heatHigh ? 'kpi-value--alert' : ''}`}>
                  {weather.temp_c !== null && weather.temp_c !== undefined
                    ? `${Number(weather.temp_c).toFixed(1)}°C`
                    : '—'}
                </span>
              </div>
              <span className="kpi-detail">{weather.condition}</span>
            </div>

            <div className="kpi-cell">
              <span className="kpi-label">{t('weather.humidityLabel')}</span>
              <div className="kpi-value-row">
                <span className={`kpi-value ${humidityHigh ? 'kpi-value--alert' : ''}`}>
                  {weather.humidity_pct !== null && weather.humidity_pct !== undefined
                    ? `${weather.humidity_pct}%`
                    : '—'}
                </span>
                <span className="kpi-unit">RH</span>
              </div>
              <span className="kpi-detail">
                {talukLabel} · {Number(weather.lat).toFixed(2)}°N, {Number(weather.lng).toFixed(2)}°E
              </span>
            </div>

            <div className="kpi-cell">
              <span className="kpi-label">{t('weather.windPrecipLabel')}</span>
              <div className="kpi-value-row">
                <span className="kpi-value">
                  {weather.wind_kmh !== null && weather.wind_kmh !== undefined
                    ? `${Number(weather.wind_kmh).toFixed(1)}`
                    : '—'}
                </span>
                <span className="kpi-unit">km/h</span>
              </div>
              <span className="kpi-detail mono-num">
                {t('weather.rainNowPrefix')}:{' '}
                {weather.rain_1h_mm !== null && weather.rain_1h_mm !== undefined
                  ? `${Number(weather.rain_1h_mm).toFixed(1)} mm`
                  : '—'}
              </span>
            </div>

            <div className="kpi-cell">
              <span className="kpi-label">{t('weather.rain5dLabel')}</span>
              <div className="kpi-value-row">
                <span className="kpi-value">
                  {weather.rain_next_5d_mm !== null && weather.rain_next_5d_mm !== undefined
                    ? `${Number(weather.rain_next_5d_mm).toFixed(1)}`
                    : '—'}
                </span>
                <span className="kpi-unit">mm / 5d</span>
              </div>
              <span className="kpi-detail mono-num">
                {weather.avg_et0_mm_day !== null && weather.avg_et0_mm_day !== undefined
                  ? `${Number(weather.avg_et0_mm_day).toFixed(2)} ${t('weather.et0Unit')}`
                  : t('weather.openWeatherForecast')}
              </span>
            </div>
          </div>

          {weather.fallback_note && (
            <div className="weather-fallback-note">{weather.fallback_note}</div>
          )}

          {signals.length > 0 && (
            <div
              className={`weather-signal-list ${hasForecast ? '' : 'weather-signal-list--last'}`}
              aria-label={t('weather.signalsTitle')}
            >
              {signals.map((sig) => (
                <div
                  key={`${sig.code}-${sig.title}`}
                  className={`weather-signal-item weather-signal-item--${sig.severity}`}
                >
                  <div className="weather-signal-top">
                    <span className="weather-signal-title">{sig.title}</span>
                    <span className={`status-tag ${getSeverityTagClass(sig.severity)}`}>
                      {getSeverityLabel(sig.severity, t)}
                    </span>
                  </div>
                  <p className="weather-signal-detail">{sig.detail}</p>
                </div>
              ))}
            </div>
          )}

          {hasForecast && (
            <>
              <div className="table-scroll-hint" aria-hidden="true">
                {t('overview.scrollTableHint')}
              </div>
              <div className="table-scroll" aria-label={t('weather.forecastTitle')}>
                <table className="data-table data-table--sticky-col">
                <thead>
                  <tr>
                    <th>{t('weather.colDate')}</th>
                    <th>{t('weather.colCondition')}</th>
                    <th>{t('weather.colMinMax')}</th>
                    <th>{t('weather.colRainProb')}</th>
                    <th>{t('weather.colEt0')}</th>
                  </tr>
                </thead>
                <tbody>
                  {forecast.map((day) => (
                    <tr key={day.date}>
                      <td className="mono-num">{day.date}</td>
                      <td>{day.condition}</td>
                      <td className="mono-num">
                        {Number(day.temp_min_c).toFixed(1)}°C / {Number(day.temp_max_c).toFixed(1)}°C
                      </td>
                      <td className="mono-num">
                        {Number(day.precip_mm).toFixed(1)} mm
                        {day.precip_prob_pct !== null && day.precip_prob_pct !== undefined
                          ? ` (${day.precip_prob_pct}%)`
                          : ''}
                      </td>
                      <td className="mono-num">
                        {day.et0_mm !== null && day.et0_mm !== undefined
                          ? `${Number(day.et0_mm).toFixed(2)} mm`
                          : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}
