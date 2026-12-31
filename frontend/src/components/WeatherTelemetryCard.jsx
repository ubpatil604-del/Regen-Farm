import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  CloudDrizzle,
  CloudRain,
  CloudSun,
  Droplets,
  RefreshCw,
  Sun,
  Wind,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { LoadingSkeleton } from './LoadingSkeleton';

function getProviderLabel(provider, t) {
  if (provider === 'openweathermap') return t('weather.providerOpenWeather');
  if (provider === 'open-meteo') return t('weather.providerOpenMeteo');
  return t('weather.providerUnavailable');
}

function formatObservedShort(rawIso) {
  if (!rawIso) return '';
  const text = String(rawIso);
  if (text.includes('T')) {
    return `${text.split('T')[1].slice(0, 5)} IST`;
  }
  return text;
}

function formatDayShort(iso, index, isKn) {
  if (index === 0) return isKn ? 'ಇಂದು' : 'Today';
  if (!iso) return '';
  const parts = String(iso).split('-');
  if (parts.length !== 3) return iso;
  const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric' });
}

function WeatherGlyph({ condition = '', size = 24 }) {
  const c = String(condition || '').toLowerCase();
  if (/thunder|heavy rain|shower|rain/.test(c)) return <CloudRain size={size} aria-hidden="true" />;
  if (/drizzle/.test(c)) return <CloudDrizzle size={size} aria-hidden="true" />;
  if (/overcast|broken|fog|cloud/.test(c)) {
    return /partly|broken|few|scatter/.test(c) ? (
      <CloudSun size={size} aria-hidden="true" />
    ) : (
      <Cloud size={size} aria-hidden="true" />
    );
  }
  return <Sun size={size} aria-hidden="true" />;
}

/** Compact inline-SVG temperature trend chart for the 5-day outlook */
function TempTrendChart({ forecast, isKn }) {
  if (!Array.isArray(forecast) || forecast.length < 2) return null;

  const W = 400;
  const H = 140;
  const P = { top: 24, right: 26, bottom: 26, left: 26 };
  const PW = W - P.left - P.right;
  const PH = H - P.top - P.bottom;

  const maxVals = forecast.map((d) => Number(d.temp_max_c));
  const minVals = forecast.map((d) => Number(d.temp_min_c));
  const lo = Math.floor(Math.min(...minVals) - 2);
  const hi = Math.ceil(Math.max(...maxVals) + 2);
  const span = Math.max(4, hi - lo);

  const xFor = (i) => P.left + (i / (forecast.length - 1)) * PW;
  const yFor = (v) => P.top + PH - ((v - lo) / span) * PH;

  const maxPath = maxVals
    .map((v, i) => `${i === 0 ? 'M' : 'L'} ${xFor(i).toFixed(1)} ${yFor(v).toFixed(1)}`)
    .join(' ');
  const minPath = minVals
    .map((v, i) => `${i === 0 ? 'M' : 'L'} ${xFor(i).toFixed(1)} ${yFor(v).toFixed(1)}`)
    .join(' ');

  return (
    <div className="wx-chart-wrap">
      <div className="wx-chart-head">
        <span>{isKn ? '5-ದಿನದ ತಾಪಮಾನ ಗ್ರಾಫ್' : '5-Day Temperature Curve'}</span>
        <div className="wx-chart-legend">
          <span>
            <i style={{ background: '#D97706' }} /> {isKn ? 'ಗರಿಷ್ಠ' : 'High'}
          </span>
          <span>
            <i style={{ background: '#176B45' }} /> {isKn ? 'ಕನಿಷ್ಠ' : 'Low'}
          </span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="wx-chart-svg"
        role="img"
        aria-label={isKn ? '5 ದಿನದ ಕನಿಷ್ಠ ಮತ್ತು ಗರಿಷ್ಠ ತಾಪಮಾನ' : '5-day high and low temperature'}
      >
        <path d={maxPath} fill="none" stroke="#D97706" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d={minPath} fill="none" stroke="#176B45" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="4 3" />

        {forecast.map((d, i) => {
          const cx = xFor(i);
          const cyMax = yFor(Number(d.temp_max_c));
          const cyMin = yFor(Number(d.temp_min_c));
          return (
            <g key={d.date}>
              <circle cx={cx} cy={cyMax} r="4.5" fill="#D97706" stroke="#FFFFFF" strokeWidth="1.5" />
              <text x={cx} y={cyMax - 9} textAnchor="middle" fontSize="10.5" fontWeight="800" fill="#B45309">
                {Math.round(Number(d.temp_max_c))}°
              </text>

              <circle cx={cx} cy={cyMin} r="4" fill="#176B45" stroke="#FFFFFF" strokeWidth="1.5" />
              <text x={cx} y={cyMin + 14} textAnchor="middle" fontSize="10" fontWeight="700" fill="#176B45">
                {Math.round(Number(d.temp_min_c))}°
              </text>

              <text x={cx} y={H - 5} textAnchor="middle" fontSize="10" fontWeight="600" fill="#52645A">
                {formatDayShort(d.date, i, isKn)}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function WeatherTelemetryCard({
  weather,
  talukLabel,
  isLoading = false,
  compact = false,
  onRefresh = null,
}) {
  const { lang, t } = useApp();
  const isKn = lang === 'kn';

  const forecast = Array.isArray(weather?.forecast_5d) ? weather.forecast_5d : [];
  const signals = Array.isArray(weather?.signals) ? weather.signals : [];
  const hasForecast = !compact && forecast.length > 0;
  const humidityHigh =
    weather?.humidity_pct !== null &&
    weather?.humidity_pct !== undefined &&
    Number(weather.humidity_pct) >= 75;
  const heatHigh =
    weather?.temp_c !== null &&
    weather?.temp_c !== undefined &&
    Number(weather.temp_c) >= 34;

  // Global min/max bounds for proportional 5-day temperature range bars
  const globalMin = hasForecast
    ? Math.min(...forecast.map((d) => Number(d.temp_min_c)))
    : 15;
  const globalMax = hasForecast
    ? Math.max(...forecast.map((d) => Number(d.temp_max_c)))
    : 35;
  const globalSpan = Math.max(4, globalMax - globalMin);

  if (isLoading && !weather) {
    return (
      <section className="wx-card">
        <LoadingSkeleton rows={compact ? 3 : 5} label={t('weather.loading')} />
      </section>
    );
  }

  if (!weather) {
    return (
      <section className="wx-card">
        <div className="wx-empty">{t('weather.empty')}</div>
      </section>
    );
  }

  return (
    <div className="wx-stack">
      {/* Forest-Green Illustrated Weather Hero */}
      <section className="wx-hero" aria-label={`${talukLabel} current weather`}>
        <div className="wx-hero-top">
          <div className="wx-hero-loc">
            <span className="wx-live-pill">
              <span className="wx-live-dot" aria-hidden="true" />
              {getProviderLabel(weather.provider, t)}
              {weather.observed_at ? ` · ${formatObservedShort(weather.observed_at)}` : ''}
            </span>
            <h2 className="wx-hero-place">{talukLabel}</h2>
          </div>

          {onRefresh && (
            <button
              type="button"
              className="wx-refresh-btn"
              onClick={onRefresh}
              disabled={isLoading}
            >
              <RefreshCw size={14} aria-hidden="true" />
              <span>{isKn ? 'ನವೀಕರಿಸಿ' : 'Refresh'}</span>
            </button>
          )}
        </div>

        <div className="wx-hero-temp-row">
          <div className="wx-hero-glyph">
            <WeatherGlyph condition={weather.condition} size={46} />
          </div>
          <div>
            <div className={`wx-hero-temp mono-num ${heatHigh ? 'is-hot' : ''}`}>
              {weather.temp_c !== null && weather.temp_c !== undefined
                ? `${Number(weather.temp_c).toFixed(1)}°C`
                : '—'}
            </div>
            <div className="wx-hero-cond">{weather.condition}</div>
          </div>
        </div>

        <div className="wx-stat-pills">
          <div className={`wx-stat-pill ${humidityHigh ? 'is-warn' : ''}`}>
            <Droplets size={16} aria-hidden="true" />
            <div>
              <span>{isKn ? 'ತೇವಾಂಶ' : 'Humidity'}</span>
              <strong className="mono-num">
                {weather.humidity_pct != null ? `${weather.humidity_pct}%` : '—'}
              </strong>
            </div>
          </div>

          <div className="wx-stat-pill">
            <Wind size={16} aria-hidden="true" />
            <div>
              <span>{isKn ? 'ಗಾಳಿ ವೇಗ' : 'Wind'}</span>
              <strong className="mono-num">
                {weather.wind_kmh != null ? `${Number(weather.wind_kmh).toFixed(1)} km/h` : '—'}
              </strong>
            </div>
          </div>

          <div className="wx-stat-pill">
            <CloudRain size={16} aria-hidden="true" />
            <div>
              <span>{isKn ? '5 ದಿನದ ಮಳೆ' : '5d Rain'}</span>
              <strong className="mono-num">
                {weather.rain_next_5d_mm != null
                  ? `${Number(weather.rain_next_5d_mm).toFixed(1)} mm`
                  : '—'}
              </strong>
            </div>
          </div>
        </div>
      </section>

      {weather.fallback_note && (
        <div className="wx-fallback-note">{weather.fallback_note}</div>
      )}

      {/* Visual Crop Weather Alert Cards */}
      {signals.length > 0 && (
        <div className="wx-signals-stack">
          {signals.map((sig) => {
            const isAlert = sig.severity === 'alert';
            const isCaution = sig.severity === 'caution';
            return (
              <div
                key={`${sig.code}-${sig.title}`}
                className={`wx-signal-card is-${sig.severity}`}
              >
                <span className="wx-signal-icon">
                  {isAlert || isCaution ? (
                    <AlertTriangle size={18} aria-hidden="true" />
                  ) : (
                    <CheckCircle2 size={18} aria-hidden="true" />
                  )}
                </span>
                <div className="wx-signal-copy">
                  <div className="wx-signal-head">
                    <strong>{sig.title}</strong>
                    <span className={`wx-sev-chip is-${sig.severity}`}>
                      {isAlert
                        ? isKn ? 'ಎಚ್ಚರಿಕೆ' : 'Alert'
                        : isCaution
                        ? isKn ? 'ಗಮನ' : 'Caution'
                        : isKn ? 'ಸಾಮಾನ್ಯ' : 'Good'}
                    </span>
                  </div>
                  <p>{sig.detail}</p>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Visual 5-Day Forecast Tiles (Replaces spreadsheet table!) */}
      {hasForecast && (
        <section className="wx-card" aria-label={t('weather.forecastTitle')}>
          <h3 className="wx-section-title">
            {isKn ? '5-ದಿನದ ಹವಾಮಾನ ಮುನ್ಸೂಚನೆ' : '5-Day Outlook'}
          </h3>

          <div className="wx-forecast-list">
            {forecast.map((day, idx) => {
              const tMin = Number(day.temp_min_c);
              const tMax = Number(day.temp_max_c);
              const leftPct = Math.max(0, ((tMin - globalMin) / globalSpan) * 100);
              const widthPct = Math.max(12, ((tMax - tMin) / globalSpan) * 100);
              const rainMm = Number(day.precip_mm || 0);
              const rainProb = day.precip_prob_pct;

              return (
                <div key={day.date} className={`wx-day-row ${idx === 0 ? 'is-today' : ''}`}>
                  <div className="wx-day-name">
                    <strong>{formatDayShort(day.date, idx, isKn)}</strong>
                    <span>{day.condition}</span>
                  </div>

                  <div className="wx-day-icon">
                    <WeatherGlyph condition={day.condition} size={22} />
                  </div>

                  <div className="wx-range-wrap" aria-label={`Low ${tMin}°C, High ${tMax}°C`}>
                    <span className="mono-num wx-t-low">{Math.round(tMin)}°</span>
                    <div className="wx-range-track">
                      <div
                        className="wx-range-fill"
                        style={{
                          left: `${leftPct}%`,
                          width: `${Math.min(100 - leftPct, widthPct)}%`,
                        }}
                      />
                    </div>
                    <span className="mono-num wx-t-high">{Math.round(tMax)}°</span>
                  </div>

                  <div className={`wx-rain-pill mono-num ${rainMm > 0 || (rainProb && rainProb >= 30) ? 'has-rain' : ''}`}>
                    <Droplets size={11} aria-hidden="true" />
                    <span>
                      {rainProb != null ? `${rainProb}%` : `${rainMm.toFixed(1)}mm`}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          <TempTrendChart forecast={forecast} isKn={isKn} />
        </section>
      )}
    </div>
  );
}
