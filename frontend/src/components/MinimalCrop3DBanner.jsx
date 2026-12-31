import { lazy, Suspense, useEffect, useState } from 'react';
import { Eye, EyeOff, Pause, Play } from 'lucide-react';
import { LifecycleStageIllustration } from './illustrations/AgriIllustrations';
import { useApp } from '../context/AppContext';
import { NINE_GROWTH_STAGES } from '../utils/cropJourneyData';

const FuturisticCrop3DStage = lazy(() => import('./FuturisticCrop3DStage'));

function detectWebGL() {
  try {
    const c = document.createElement('canvas');
    return Boolean(window.WebGLRenderingContext && (c.getContext('webgl') || c.getContext('experimental-webgl')));
  } catch {
    return false;
  }
}

export function MinimalCrop3DBanner({ height = 340 }) {
  const { lang } = useApp();
  const isKn = lang === 'kn';
  const [stageIdx, setStageIdx] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [xraySoil, setXraySoil] = useState(false);
  const [webglOk, setWebglOk] = useState(() => detectWebGL());

  useEffect(() => {
    if (!playing) return undefined;
    const timer = setInterval(() => {
      setStageIdx((prev) => (prev + 1) % NINE_GROWTH_STAGES.length);
    }, 3200);
    return () => clearInterval(timer);
  }, [playing]);

  const stage = NINE_GROWTH_STAGES[stageIdx] || NINE_GROWTH_STAGES[0];

  return (
    <section
      aria-label={isKn ? '3D ಕಡಲೆ ಬೆಳೆ ಮಾದರಿ' : '3D Bengal Gram Growth Model'}
      style={{
        position: 'relative',
        borderRadius: 22,
        overflow: 'hidden',
        background: 'radial-gradient(circle at 50% 25%, #11402D 0%, #071F15 62%, #04120C 100%)',
        border: '1px solid rgba(110, 231, 183, 0.25)',
        boxShadow: '0 14px 32px rgba(4, 18, 12, 0.22)',
        height,
      }}
    >
      {/* Minimal Stage Pill Only */}
      <div
        style={{
          position: 'absolute',
          top: 12,
          left: 14,
          zIndex: 4,
          display: 'inline-flex',
          alignItems: 'center',
          gap: 8,
          padding: '5px 12px',
          borderRadius: 999,
          backgroundColor: 'rgba(4, 18, 12, 0.65)',
          border: '1px solid rgba(110, 231, 183, 0.35)',
          color: '#FFFFFF',
          fontSize: 12.5,
          fontWeight: 700,
          backdropFilter: 'blur(6px)',
          pointerEvents: 'none',
        }}
      >
        <span className="mono-num" style={{ color: '#6EE7B7' }}>
          0{stage.id}/09
        </span>
        <span>{isKn ? stage.knTitle : stage.enTitle}</span>
      </div>

      {/* Minimal Floating Toggles */}
      <div
        style={{
          position: 'absolute',
          bottom: 12,
          right: 12,
          zIndex: 4,
          display: 'flex',
          gap: 6,
        }}
      >
        <button
          type="button"
          aria-label={xraySoil ? 'Show Soil' : 'X-Ray Roots'}
          onClick={() => setXraySoil((x) => !x)}
          style={{
            minWidth: 36,
            height: 36,
            padding: '0 10px',
            borderRadius: 999,
            border: '1px solid rgba(244, 114, 182, 0.45)',
            backgroundColor: xraySoil ? 'rgba(244, 114, 182, 0.32)' : 'rgba(4, 18, 12, 0.68)',
            color: '#FBCFE8',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 4,
            fontSize: 12,
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          {xraySoil ? <EyeOff size={14} /> : <Eye size={14} />}
          <span>{isKn ? 'ಬೇರು' : 'Roots'}</span>
        </button>
        <button
          type="button"
          aria-label={playing ? 'Pause' : 'Play'}
          onClick={() => setPlaying((p) => !p)}
          style={{
            width: 36,
            height: 36,
            borderRadius: '50%',
            border: '1px solid rgba(242, 184, 75, 0.6)',
            backgroundColor: playing ? 'rgba(242, 184, 75, 0.25)' : '#F2B84B',
            color: playing ? '#FFE49E' : '#1D3026',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
          }}
        >
          {playing ? <Pause size={14} /> : <Play size={14} />}
        </button>
      </div>

      {/* Tiny 9-Segment Progress Dots */}
      <div
        style={{
          position: 'absolute',
          bottom: 18,
          left: 14,
          zIndex: 4,
          display: 'flex',
          gap: 5,
          pointerEvents: 'none',
        }}
        aria-hidden="true"
      >
        {NINE_GROWTH_STAGES.map((st, idx) => (
          <span
            key={st.id}
            style={{
              width: idx === stageIdx ? 18 : 6,
              height: 6,
              borderRadius: 999,
              backgroundColor: idx === stageIdx ? '#F2B84B' : idx < stageIdx ? '#6EE7B7' : 'rgba(255,255,255,0.28)',
              transition: 'all 300ms ease',
            }}
          />
        ))}
      </div>

      <div style={{ width: '100%', height: '100%' }}>
        {webglOk ? (
          <Suspense
            fallback={
              <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#A7F3D0' }}>
                3D...
              </div>
            }
          >
            <FuturisticCrop3DStage
              stageIndex={stageIdx}
              autoRotate
              xraySoil={xraySoil}
              zoomFactor={1.0}
              resetNonce={0}
              onWebGLFailed={() => setWebglOk(false)}
            />
          </Suspense>
        ) : (
          <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <LifecycleStageIllustration stageIndex={stageIdx} size={160} />
          </div>
        )}
      </div>
    </section>
  );
}
