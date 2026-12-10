import { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';

const SVG_W = 780;
const SVG_H = 300;
const PAD = { top: 24, right: 152, bottom: 38, left: 66 };
const PLOT_W = SVG_W - PAD.left - PAD.right;
const PLOT_H = SVG_H - PAD.top - PAD.bottom;

function formatShortDate(iso) {
  if (!iso) return '';
  const parts = String(iso).split('-');
  if (parts.length !== 3) return iso;
  const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
}

export function PriceChart({
  series,
  selectedApmc,
  mspYear,
  showMsp2627,
  showMsp2728,
}) {
  const { t } = useApp();
  const [hoverIdx, setHoverIdx] = useState(null);

  const msp2627 = 5875;
  const msp2728 = 5958;
  const activeMsp = mspYear === '2027-28' ? msp2728 : msp2627;

  // Aggregate across APMCs when "All Gadag Avg" is selected
  const points = useMemo(() => {
    if (!Array.isArray(series) || series.length === 0) return [];
    const byDate = new Map();
    for (const row of series) {
      const date = row.recorded_date;
      if (!byDate.has(date)) {
        byDate.set(date, []);
      }
      byDate.get(date).push(row);
    }

    return [...byDate.entries()]
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([date, rows]) => {
        const count = rows.length;
        const modal =
          rows.reduce((sum, r) => sum + Number(r.modal_price_qtl), 0) / count;
        const min = Math.min(...rows.map((r) => Number(r.min_price_qtl)));
        const max = Math.max(...rows.map((r) => Number(r.max_price_qtl)));
        const arrivals = rows.reduce(
          (sum, r) => sum + Number(r.arrivals_tonnes || 0),
          0
        );
        return {
          date,
          label: formatShortDate(date),
          modal: Math.round(modal),
          min: Math.round(min),
          max: Math.round(max),
          arrivals: Number(arrivals.toFixed(1)),
        };
      });
  }, [series]);

  const { yMin, yMax, ticks } = useMemo(() => {
    if (points.length === 0) {
      return { yMin: 5400, yMax: 6500, ticks: [5400, 5675, 5950, 6225, 6500] };
    }
    const vals = points.flatMap((p) => [p.min, p.max, p.modal]);
    if (showMsp2627) vals.push(msp2627);
    if (showMsp2728) vals.push(msp2728);
    const rawMin = Math.min(...vals);
    const rawMax = Math.max(...vals);
    const span = Math.max(200, rawMax - rawMin);
    const paddedMin = Math.floor((rawMin - span * 0.12) / 100) * 100;
    const paddedMax = Math.ceil((rawMax + span * 0.12) / 100) * 100;
    const step = Math.max(100, Math.round((paddedMax - paddedMin) / 4 / 50) * 50);
    const tickList = [];
    for (let v = paddedMin; v <= paddedMax + 1; v += step) {
      tickList.push(v);
    }
    return {
      yMin: paddedMin,
      yMax: Math.max(paddedMax, tickList[tickList.length - 1] || paddedMax),
      ticks: tickList,
    };
  }, [points, showMsp2627, showMsp2728]);

  if (points.length === 0) {
    return (
      <div className="owid-chart-wrap" style={{ fontSize: '13px', color: 'var(--ink-secondary)' }}>
        {t('market.chartEmpty')}
      </div>
    );
  }

  const xFor = (idx) => {
    if (points.length === 1) return PAD.left + PLOT_W / 2;
    return PAD.left + (idx / (points.length - 1)) * PLOT_W;
  };

  const yFor = (val) => {
    const ratio = (val - yMin) / Math.max(1, yMax - yMin);
    return PAD.top + PLOT_H - ratio * PLOT_H;
  };

  const linePath = points
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${xFor(i).toFixed(1)} ${yFor(pt.modal).toFixed(1)}`)
    .join(' ');

  const rangePolygon = [
    ...points.map((pt, i) => `${xFor(i).toFixed(1)},${yFor(pt.max).toFixed(1)}`),
    ...points
      .slice()
      .reverse()
      .map((pt, revI) => {
        const i = points.length - 1 - revI;
        return `${xFor(i).toFixed(1)},${yFor(pt.min).toFixed(1)}`;
      }),
  ].join(' ');

  const lastIdx = points.length - 1;
  const lastPt = points[lastIdx];
  const lastY = yFor(lastPt.modal);

  // Prevent right-edge end-of-line label collisions
  const y2627 = yFor(msp2627);
  const y2728 = yFor(msp2728);
  let label2627Y = y2627;
  let label2728Y = y2728;
  if (showMsp2627 && showMsp2728 && Math.abs(y2627 - y2728) < 14) {
    label2728Y = y2728 - 6;
    label2627Y = y2627 + 8;
  }

  const activePoint =
    hoverIdx !== null && points[hoverIdx] ? points[hoverIdx] : lastPt;
  const activeDelta = activePoint.modal - activeMsp;
  const seriesLabel =
    selectedApmc === 'all' ? t('market.allGadagAvg') : `${selectedApmc} APMC`;

  function handleMouseMove(e) {
    const svg = e.currentTarget;
    const rect = svg.getBoundingClientRect();
    if (!rect.width) return;
    const svgX = ((e.clientX - rect.left) / rect.width) * SVG_W;
    let closest = 0;
    let minDist = Infinity;
    points.forEach((_, idx) => {
      const dist = Math.abs(xFor(idx) - svgX);
      if (dist < minDist) {
        minDist = dist;
        closest = idx;
      }
    });
    setHoverIdx(closest);
  }

  return (
    <div className="owid-chart-wrap">
      <div className="table-scroll-hint" aria-hidden="true">
        {t('overview.scrollTableHint')}
      </div>
      <div className="owid-chart-scroll">
        <svg
          viewBox={`0 0 ${SVG_W} ${SVG_H}`}
          className="owid-svg"
          role="img"
          aria-label={t('market.chartTitle')}
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setHoverIdx(null)}
        >
        {/* Horizontal hairline gridlines ONLY (OWID style) */}
        {ticks.map((tick) => {
          const y = yFor(tick);
          return (
            <g key={tick}>
              <line
                x1={PAD.left}
                x2={PAD.left + PLOT_W}
                y1={y}
                y2={y}
                stroke="#E2E5EA"
                strokeWidth="1"
              />
              <text
                x={PAD.left - 8}
                y={y + 4}
                textAnchor="end"
                fill="#6B7280"
                fontSize="11"
                fontFamily="'IBM Plex Mono', monospace"
              >
                ₹{tick.toLocaleString('en-IN')}
              </text>
            </g>
          );
        })}

        {/* Subtle Min-Max intra-week spread ribbon */}
        {points.length > 1 && (
          <polygon points={rangePolygon} fill="#EFF6FF" opacity="0.75" />
        )}

        {/* Dashed RMS 2026-27 MSP Reference Line */}
        {showMsp2627 && (
          <g>
            <line
              x1={PAD.left}
              x2={PAD.left + PLOT_W}
              y1={y2627}
              y2={y2627}
              stroke="#B45309"
              strokeWidth={mspYear === '2026-27' ? '1.75' : '1.25'}
              strokeDasharray="5 4"
            />
            <text
              x={PAD.left + PLOT_W + 8}
              y={label2627Y + 4}
              fill="#B45309"
              fontSize="11"
              fontWeight={mspYear === '2026-27' ? '600' : '500'}
              fontFamily="'IBM Plex Mono', monospace"
            >
              RMS 26-27 ₹5,875
            </text>
          </g>
        )}

        {/* Dashed RMS 2027-28 MSP Reference Line */}
        {showMsp2728 && (
          <g>
            <line
              x1={PAD.left}
              x2={PAD.left + PLOT_W}
              y1={y2728}
              y2={y2728}
              stroke="#14532D"
              strokeWidth={mspYear === '2027-28' ? '1.75' : '1.25'}
              strokeDasharray="5 4"
            />
            <text
              x={PAD.left + PLOT_W + 8}
              y={label2728Y + 4}
              fill="#14532D"
              fontSize="11"
              fontWeight={mspYear === '2027-28' ? '600' : '500'}
              fontFamily="'IBM Plex Mono', monospace"
            >
              RMS 27-28 ₹5,958
            </text>
          </g>
        )}

        {/* Primary #1D4ED8 Modal Price Line */}
        <path
          d={linePath}
          fill="none"
          stroke="#1D4ED8"
          strokeWidth="2.5"
          strokeLinejoin="round"
          strokeLinecap="round"
        />

        {/* Hover vertical crosshair */}
        {hoverIdx !== null && points[hoverIdx] && (
          <line
            x1={xFor(hoverIdx)}
            x2={xFor(hoverIdx)}
            y1={PAD.top}
            y2={PAD.top + PLOT_H}
            stroke="#9CA3AF"
            strokeWidth="1"
          />
        )}

        {/* Data point circles + X-axis date ticks */}
        {points.map((pt, idx) => {
          const cx = xFor(idx);
          const cy = yFor(pt.modal);
          const isHovered = hoverIdx === idx;
          return (
            <g key={pt.date}>
              <circle
                cx={cx}
                cy={cy}
                r={isHovered ? 5.5 : 3.5}
                fill={isHovered ? '#FFFFFF' : '#1D4ED8'}
                stroke="#1D4ED8"
                strokeWidth={isHovered ? 2.5 : 1}
              />
              {/* Invisible generous tap/focus target for touchscreens and keyboard */}
              <circle
                cx={cx}
                cy={cy}
                r="14"
                fill="transparent"
                style={{ cursor: 'pointer' }}
                tabIndex={0}
                role="button"
                aria-label={`${pt.date}: ₹${pt.modal}`}
                onClick={() => setHoverIdx(idx)}
                onTouchStart={() => setHoverIdx(idx)}
                onFocus={() => setHoverIdx(idx)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setHoverIdx(idx);
                  }
                }}
              />
              <text
                x={cx}
                y={PAD.top + PLOT_H + 20}
                textAnchor="middle"
                fill="#6B7280"
                fontSize="11"
                fontFamily="'IBM Plex Mono', monospace"
              >
                {pt.label}
              </text>
            </g>
          );
        })}

        {/* Direct OWID End-of-Line Label */}
        <text
          x={PAD.left + PLOT_W + 8}
          y={lastY - 2}
          fill="#1D4ED8"
          fontSize="11"
          fontWeight="600"
          fontFamily="'IBM Plex Sans', sans-serif"
        >
          {seriesLabel}
        </text>
        <text
          x={PAD.left + PLOT_W + 8}
          y={lastY + 12}
          fill="#1D4ED8"
          fontSize="12"
          fontWeight="600"
          fontFamily="'IBM Plex Mono', monospace"
        >
          ₹{lastPt.modal.toLocaleString('en-IN')}
        </text>
        </svg>
      </div>

      {/* Crosshair Readout Strip */}
      <div className="owid-tooltip" aria-live="polite">
        <div>
          <strong className="mono-num">{activePoint.date}</strong> ·{' '}
          <span style={{ color: 'var(--ink-secondary)' }}>
            {hoverIdx === null ? t('market.hoverPrompt') : seriesLabel}
          </span>
        </div>

        <div className="owid-metric-grid">
          <span>
            {t('market.tooltipModal')}:{' '}
            <strong className="mono-num">
              ₹{activePoint.modal.toLocaleString('en-IN')}/qtl
            </strong>
          </span>
          <span>
            {t('market.tooltipMinMax')}:{' '}
            <span className="mono-num">
              ₹{activePoint.min.toLocaleString('en-IN')} – ₹
              {activePoint.max.toLocaleString('en-IN')}
            </span>
          </span>
          <span>
            {t('market.tooltipArrivals')}:{' '}
            <span className="mono-num">{activePoint.arrivals} t</span>
          </span>
          <span>
            {t('market.tooltipVsMsp')} ({mspYear}):{' '}
            <strong
              className={`mono-num ${
                activeDelta >= 0 ? 'kpi-delta--pos' : 'kpi-delta--neg'
              }`}
            >
              {activeDelta >= 0 ? '+' : ''}
              ₹{activeDelta.toLocaleString('en-IN')}
            </strong>
          </span>
        </div>
      </div>
    </div>
  );
}
