import 'leaflet/dist/leaflet.css';
import { CircleMarker, MapContainer, TileLayer, Tooltip } from 'react-leaflet';

const GADAG_CENTER = [15.4315, 75.6355];
const DEFAULT_TILE_URL =
  'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png';
const DEFAULT_ATTRIBUTION = '&copy; OpenStreetMap contributors &copy; CARTO';
const OSM_ATTRIBUTION = '&copy; OpenStreetMap contributors';

function resolveTileLayerConfig() {
  const customUrl = import.meta.env.VITE_MAP_TILE_URL?.trim() || '';
  const rawKey = import.meta.env.VITE_MAP_API_KEY?.trim() || '';
  const apiKey = /^your-/i.test(rawKey) ? '' : rawKey;

  if (!customUrl) {
    return { url: DEFAULT_TILE_URL, attribution: DEFAULT_ATTRIBUTION };
  }

  if (customUrl.includes('{apiKey}')) {
    if (!apiKey) {
      return { url: DEFAULT_TILE_URL, attribution: DEFAULT_ATTRIBUTION };
    }
    return {
      url: customUrl.replace(/\{apiKey\}/g, encodeURIComponent(apiKey)),
      attribution: OSM_ATTRIBUTION,
    };
  }

  return {
    url: customUrl,
    attribution: customUrl.includes('cartocdn.com')
      ? DEFAULT_ATTRIBUTION
      : OSM_ATTRIBUTION,
  };
}

export default function GadagLeafletCanvas({
  taluks,
  activeTalukId,
  lang,
  onSelectTaluk,
}) {
  const tileConfig = resolveTileLayerConfig();

  return (
    <div className="gadag-map-frame">
      <MapContainer
        center={GADAG_CENTER}
        zoom={9}
        minZoom={8}
        maxZoom={14}
        scrollWheelZoom={false}
      >
        <TileLayer
          url={tileConfig.url}
          attribution={tileConfig.attribution}
        />

        {taluks.map((taluk) => {
          const isActive = taluk.id === activeTalukId;
          const isRisk = Number(taluk.default_ph) > 7.8;
          const label = lang === 'kn' ? taluk.name_kn : taluk.name_en;

          const fillColor = isActive
            ? isRisk
              ? '#B91C1C'
              : '#14532D'
            : isRisk
            ? '#B91C1C'
            : '#1D4ED8';

          const strokeColor = isActive ? '#111827' : fillColor;

          return (
            <CircleMarker
              key={taluk.id}
              center={[Number(taluk.lat), Number(taluk.lng)]}
              radius={isActive ? 11 : 8}
              pathOptions={{
                color: strokeColor,
                weight: isActive ? 2.5 : 1.5,
                fillColor,
                fillOpacity: isActive ? 0.92 : 0.72,
              }}
              eventHandlers={{
                click: () => onSelectTaluk(taluk.name_en),
              }}
            >
              <Tooltip direction="top" offset={[0, -6]}>
                <span style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: '12px' }}>
                  <strong>{label}</strong> ·{' '}
                  <span style={{ fontFamily: "'IBM Plex Mono', monospace" }}>
                    pH {Number(taluk.default_ph).toFixed(1)} · MI{' '}
                    {Number(taluk.avg_moisture_index).toFixed(2)}
                  </span>
                </span>
              </Tooltip>
            </CircleMarker>
          );
        })}
      </MapContainer>
    </div>
  );
}
