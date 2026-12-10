import { lazy, Suspense } from 'react';
import { useApp } from '../context/AppContext';
import { formatApmcName, formatSoilLabel } from '../i18n/domainLabels';

const GadagLeafletCanvas = lazy(() => import('./GadagLeafletCanvas'));

export function GadagMap() {
  const {
    taluksList,
    selectedTalukRecord,
    setActiveTaluk,
    lowBandwidth,
    lang,
    t,
  } = useApp();

  return (
    <section className="section-card" aria-labelledby="gadag-map-heading">
      <div className="section-card-header">
        <div>
          <h3 id="gadag-map-heading" className="section-card-title">
            {t('overview.mapTitle')}
          </h3>
          <div className="section-card-sub">
            {lowBandwidth ? t('overview.mapLowBandwidthSub') : t('overview.mapSub')}
          </div>
        </div>

        {!lowBandwidth && (
          <div className="map-legend">
            <span className="legend-item">
              <span className="legend-swatch legend-swatch--active" aria-hidden="true" />
              {t('overview.legendSelected')}
            </span>
            <span className="legend-item">
              <span className="legend-swatch legend-swatch--risk" aria-hidden="true" />
              {t('overview.legendRisk')}
            </span>
            <span className="legend-item">
              <span className="legend-swatch legend-swatch--nominal" aria-hidden="true" />
              {t('overview.legendNominal')}
            </span>
          </div>
        )}
      </div>

      {lowBandwidth ? (
        <>
          <div className="table-scroll-hint" aria-hidden="true">
            {t('overview.scrollTableHint')}
          </div>
          <div className="table-scroll">
            <table className="data-table data-table--sticky-col">
            <thead>
              <tr>
                <th>{t('overview.colTaluk')}</th>
                <th>{t('overview.colCoords')}</th>
                <th>{t('overview.colSoil')}</th>
                <th>{t('overview.colPh')}</th>
                <th>{t('overview.colRain')}</th>
                <th>{t('overview.colMoisture')}</th>
                <th>{t('overview.colApmc')}</th>
                <th>{t('overview.colHaulage')}</th>
              </tr>
            </thead>
            <tbody>
              {taluksList.map((taluk) => {
                const isSelected = taluk.id === selectedTalukRecord.id;
                const isRisk = Number(taluk.default_ph) > 7.8;
                const label = lang === 'kn' ? taluk.name_kn : taluk.name_en;

                return (
                  <tr
                    key={taluk.id}
                    className={`is-clickable ${isSelected ? 'is-selected' : ''}`}
                    onClick={() => setActiveTaluk(taluk.name_en)}
                  >
                    <td>
                      <button
                        type="button"
                        className="table-select-btn"
                        aria-pressed={isSelected}
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveTaluk(taluk.name_en);
                        }}
                      >
                        {label}
                      </button>
                    </td>
                    <td className="mono-num">
                      {Number(taluk.lat).toFixed(4)}°N, {Number(taluk.lng).toFixed(4)}°E
                    </td>
                    <td>{formatSoilLabel(taluk.dominant_soil, t)}</td>
                    <td
                      className="mono-num"
                      style={
                        isRisk
                          ? { color: 'var(--alert-red)', fontWeight: 600 }
                          : undefined
                      }
                    >
                      {Number(taluk.default_ph).toFixed(1)}
                    </td>
                    <td className="mono-num">
                      {Number(taluk.avg_rabi_rainfall_mm).toFixed(0)}
                    </td>
                    <td className="mono-num">
                      {Number(taluk.avg_moisture_index).toFixed(2)}
                    </td>
                    <td>{formatApmcName(taluk.nearest_apmc, t)}</td>
                    <td className="mono-num">
                      {Number(taluk.haulage_km).toFixed(1)} {t('commonUnits.km')}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          </div>
        </>
      ) : (
        <>
          <Suspense
            fallback={
              <div className="gadag-map-frame" style={{ padding: '16px' }}>
                {t('overview.loadingMap')}
              </div>
            }
          >
            <GadagLeafletCanvas
              taluks={taluksList}
              activeTalukId={selectedTalukRecord.id}
              lang={lang}
              onSelectTaluk={setActiveTaluk}
            />
          </Suspense>

          <div className="taluk-quick-bar" role="group" aria-label={t('topbar.talukLabel')}>
            {taluksList.map((taluk) => {
              const isSelected = taluk.id === selectedTalukRecord.id;
              const label = lang === 'kn' ? taluk.name_kn : taluk.name_en;
              return (
                <button
                  key={taluk.id}
                  type="button"
                  className={`taluk-chip-btn ${isSelected ? 'is-active' : ''}`}
                  onClick={() => setActiveTaluk(taluk.name_en)}
                >
                  <span>{label}</span>
                  <span className="mono-num">
                    pH {Number(taluk.default_ph).toFixed(1)}
                  </span>
                </button>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}
