import { lazy, Suspense, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Camera,
  CloudSun,
  Eye,
  EyeOff,
  Pause,
  Play,
  PhoneCall,
  RotateCcw,
  Sparkles,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { LifecycleStageIllustration } from '../components/illustrations/AgriIllustrations';
import { ReadAloudButton } from '../components/voice/ReadAloudButton';
import { useApp } from '../context/AppContext';
import {
  computeDaysAfterSowing,
  estimateStageIndexFromDas,
  loadSavedCropProfile,
  NINE_GROWTH_STAGES,
  saveCropProfile,
  VARIETY_MATURITY_DAYS,
} from '../utils/cropJourneyData';

const FuturisticCrop3DStage = lazy(() => import('../components/FuturisticCrop3DStage'));

const STAGE_BIOMETRICS = [
  { heightCm: '0 cm', rootCm: '8–10 cm seed depth' },
  { heightCm: '3–6 cm', rootCm: '12–18 cm taproot' },
  { heightCm: '10–15 cm', rootCm: '22–30 cm taproot' },
  { heightCm: '25–35 cm', rootCm: '40–55 cm + nodules' },
  { heightCm: '35–45 cm', rootCm: '55–70 cm active' },
  { heightCm: '40–52 cm', rootCm: '65–80 cm deep' },
  { heightCm: '42–55 cm', rootCm: '70–85 cm deep' },
  { heightCm: '42–55 cm', rootCm: 'Mature root bed' },
  { heightCm: 'Mulch cover', rootCm: 'Soil carbon + nodules' },
];

function detectWebGL() {
  try {
    const c = document.createElement('canvas');
    return Boolean(window.WebGLRenderingContext && (c.getContext('webgl') || c.getContext('experimental-webgl')));
  } catch {
    return false;
  }
}

export function CropLifecycleView() {
  const { lang, selectedTalukRecord } = useApp();
  const isKn = lang === 'kn';

  const [cropProfile, setCropProfile] = useState(() => loadSavedCropProfile());
  const [showDateEditor, setShowDateEditor] = useState(false);
  const [sowingInput, setSowingInput] = useState(cropProfile?.sowingDate || '');
  const [varietyInput, setVarietyInput] = useState(cropProfile?.variety || 'JG-11');

  const computedDas = computeDaysAfterSowing(cropProfile?.sowingDate);

  const [stageIdx, setStageIdx] = useState(0);
  const [webglOk, setWebglOk] = useState(() => detectWebGL());
  const [autoRotate, setAutoRotate] = useState(true);
  const [xraySoil, setXraySoil] = useState(false);
  const [playingTimelapse, setPlayingTimelapse] = useState(true);
  const [zoom, setZoom] = useState(1.0);
  const [resetNonce, setResetNonce] = useState(0);

  // Automatically cycle smoothly stage by stage (1 -> 9 -> 1)
  useEffect(() => {
    if (!playingTimelapse) return undefined;
    const timer = setInterval(() => {
      setStageIdx((prev) => (prev + 1) % NINE_GROWTH_STAGES.length);
    }, 3200);
    return () => clearInterval(timer);
  }, [playingTimelapse]);

  const stage = NINE_GROWTH_STAGES[stageIdx] || NINE_GROWTH_STAGES[0];
  const bio = STAGE_BIOMETRICS[stageIdx] || STAGE_BIOMETRICS[0];
  const maturity = VARIETY_MATURITY_DAYS[cropProfile?.variety || 'JG-11']?.default || 98;
  const progressPct = Math.round(((stageIdx + 1) / NINE_GROWTH_STAGES.length) * 100);

  function handleSaveDate(e) {
    e.preventDefault();
    const nextProfile = {
      ...(cropProfile || {}),
      talukId: selectedTalukRecord.id,
      variety: varietyInput,
      sowingDate: sowingInput,
    };
    saveCropProfile(nextProfile);
    setCropProfile(nextProfile);
    const das = computeDaysAfterSowing(sowingInput);
    if (das !== null && das >= 0) {
      setStageIdx(estimateStageIndexFromDas(das));
    }
    setShowDateEditor(false);
  }

  const speakEn = `Stage ${stage.id} of 9: ${stage.enTitle}, ${stage.windowLabel}. ${stage.insidePlant} Today's action: ${stage.doToday}`;
  const speakKn = `ಹಂತ ${stage.id} / 9: ${stage.knTitle}, ${stage.windowLabel}. ${stage.insidePlantKn} ಇಂದಿನ ಕ್ರಮ: ${stage.doTodayKn}`;

  return (
    <div className="view-stack">
      {/* Futuristic Interactive 3D Viewport */}
      <section
        aria-label={isKn ? '3D ಕಡಲೆ ಬೆಳೆ ವೀಕ್ಷಕ' : 'Interactive 3D Bengal Gram Digital Twin'}
        style={{
          position: 'relative',
          borderRadius: 24,
          overflow: 'hidden',
          background: 'radial-gradient(circle at 50% 25%, #11402D 0%, #071F15 62%, #04120C 100%)',
          border: '1px solid rgba(110, 231, 183, 0.25)',
          boxShadow: '0 20px 44px rgba(4, 18, 12, 0.35)',
          minHeight: 440,
        }}
      >
        {/* Top HUD Bar */}
        <div
          style={{
            position: 'absolute',
            top: 14,
            left: 16,
            right: 16,
            zIndex: 4,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            gap: 10,
            flexWrap: 'wrap',
            pointerEvents: 'none',
          }}
        >
          <div style={{ pointerEvents: 'auto' }}>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '4px 10px',
                borderRadius: 999,
                backgroundColor: 'rgba(52, 211, 153, 0.16)',
                border: '1px solid rgba(110, 231, 183, 0.35)',
                color: '#6EE7B7',
                fontSize: 11,
                fontWeight: 800,
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
              }}
            >
              <Sparkles size={12} />
              <span>
                {isKn
                  ? `3D ಬೆಳೆ ಡಿಜಿಟಲ್ ಮಾದರಿ · ಹಂತ 0${stage.id}/09`
                  : `3D Crop Digital Twin · Stage 0${stage.id}/09`}
              </span>
            </div>
            <h2
              style={{
                margin: '8px 0 2px',
                color: '#FFFFFF',
                fontSize: 'clamp(19px, 2.5vw, 25px)',
                fontWeight: 800,
                textShadow: '0 2px 12px rgba(0,0,0,0.45)',
              }}
            >
              {isKn ? stage.knTitle : stage.enTitle}
            </h2>
            <div style={{ color: '#A7F3D0', fontSize: 12.5, fontWeight: 600 }}>
              {stage.windowLabel} · {cropProfile?.variety || 'JG-11'} · {maturity}d maturity
              {computedDas !== null && computedDas >= 0 ? ` · Today: ${computedDas} DAS` : ''}
            </div>
          </div>

          {/* Live Biometrics Pills */}
          <div
            style={{
              display: 'flex',
              gap: 8,
              flexWrap: 'wrap',
              pointerEvents: 'auto',
            }}
          >
            <div
              style={{
                backgroundColor: 'rgba(4, 18, 12, 0.62)',
                border: '1px solid rgba(110, 231, 183, 0.25)',
                borderRadius: 12,
                padding: '6px 12px',
                color: '#FFFFFF',
                backdropFilter: 'blur(8px)',
              }}
            >
              <div style={{ fontSize: 10, color: '#6EE7B7', fontWeight: 700 }}>
                {isKn ? 'ಗಿಡದ ಎತ್ತರ' : 'CANOPY'}
              </div>
              <div className="mono-num" style={{ fontSize: 13, fontWeight: 800 }}>
                {bio.heightCm}
              </div>
            </div>
            <div
              style={{
                backgroundColor: 'rgba(4, 18, 12, 0.62)',
                border: '1px solid rgba(244, 114, 182, 0.3)',
                borderRadius: 12,
                padding: '6px 12px',
                color: '#FFFFFF',
                backdropFilter: 'blur(8px)',
              }}
            >
              <div style={{ fontSize: 10, color: '#F9A8D4', fontWeight: 700 }}>
                {isKn ? 'ಬೇರಿನ ಆಳ' : 'ROOT ZONE'}
              </div>
              <div className="mono-num" style={{ fontSize: 13, fontWeight: 800 }}>
                {bio.rootCm}
              </div>
            </div>
          </div>
        </div>

        {/* 3D Canvas or Automatic SVG Fallback */}
        <div style={{ width: '100%', height: 440, position: 'relative', zIndex: 1 }}>
          {webglOk ? (
            <Suspense
              fallback={
                <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#A7F3D0' }}>
                  {isKn ? '3D ಮಾದರಿ ಲೋಡ್ ಆಗುತ್ತಿದೆ...' : 'Loading 3D Bengal Gram Model...'}
                </div>
              }
            >
              <FuturisticCrop3DStage
                stageIndex={stageIdx}
                autoRotate={autoRotate}
                xraySoil={xraySoil}
                zoomFactor={zoom}
                resetNonce={resetNonce}
                onWebGLFailed={() => setWebglOk(false)}
              />
            </Suspense>
          ) : (
            <div style={{ height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
              <LifecycleStageIllustration stageIndex={stageIdx} size={180} />
              <span style={{ color: '#A7F3D0', fontSize: 12.5 }}>
                {isKn ? '2D ಸುರಕ್ಷಿತ ಮೋಡ್ ಸಕ್ರಿಯವಾಗಿದೆ' : '2D Illustrated Fallback Active'}
              </span>
            </div>
          )}
        </div>

        {/* Bottom Floating 3D Controls Bar */}
        <div
          style={{
            position: 'absolute',
            bottom: 14,
            left: 16,
            right: 16,
            zIndex: 4,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 8,
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => setPlayingTimelapse((p) => !p)}
              style={{
                minHeight: 38,
                padding: '6px 14px',
                borderRadius: 999,
                border: '1px solid #F2B84B',
                backgroundColor: playingTimelapse ? '#F2B84B' : 'rgba(242, 184, 75, 0.18)',
                color: playingTimelapse ? '#1D3026' : '#FFE49E',
                fontWeight: 700,
                fontSize: 12.5,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                cursor: 'pointer',
              }}
            >
              {playingTimelapse ? <Pause size={14} /> : <Play size={14} />}
              <span>{playingTimelapse ? (isKn ? 'ನಿಲ್ಲಿಸಿ' : 'Pause Growth') : (isKn ? 'ಬೆಳವಣಿಗೆ ನೋಡಿ' : 'Play Growth')}</span>
            </button>

            <button
              type="button"
              onClick={() => setXraySoil((x) => !x)}
              style={{
                minHeight: 38,
                padding: '6px 12px',
                borderRadius: 999,
                border: '1px solid rgba(244, 114, 182, 0.45)',
                backgroundColor: xraySoil ? 'rgba(244, 114, 182, 0.28)' : 'rgba(4, 18, 12, 0.65)',
                color: '#FBCFE8',
                fontWeight: 700,
                fontSize: 12.5,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                cursor: 'pointer',
              }}
            >
              {xraySoil ? <EyeOff size={14} /> : <Eye size={14} />}
              <span>{xraySoil ? (isKn ? 'ಮಣ್ಣು ತೋರಿಸಿ' : 'Show Soil') : (isKn ? 'ಬೇರು ಎಕ್ಸ್-ರೇ' : 'X-Ray Roots')}</span>
            </button>

            <button
              type="button"
              onClick={() => setAutoRotate((r) => !r)}
              style={{
                minHeight: 38,
                padding: '6px 12px',
                borderRadius: 999,
                border: '1px solid rgba(110, 231, 183, 0.3)',
                backgroundColor: autoRotate ? 'rgba(52, 211, 153, 0.22)' : 'rgba(4, 18, 12, 0.65)',
                color: '#A7F3D0',
                fontWeight: 700,
                fontSize: 12.5,
                cursor: 'pointer',
              }}
            >
              {autoRotate ? (isKn ? 'ತಿರುಗುವಿಕೆ: ಆನ್' : 'Orbit: On') : (isKn ? 'ತಿರುಗುವಿಕೆ: ಆಫ್' : 'Orbit: Off')}
            </button>
          </div>

          <div style={{ display: 'flex', gap: 6 }}>
            <button
              type="button"
              aria-label="Zoom out"
              onClick={() => setZoom((z) => Math.max(0.7, +(z - 0.15).toFixed(2)))}
              style={{
                width: 38,
                height: 38,
                borderRadius: '50%',
                border: '1px solid rgba(110, 231, 183, 0.3)',
                backgroundColor: 'rgba(4, 18, 12, 0.72)',
                color: '#FFFFFF',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              <ZoomOut size={16} />
            </button>
            <button
              type="button"
              aria-label="Zoom in"
              onClick={() => setZoom((z) => Math.min(1.55, +(z + 0.15).toFixed(2)))}
              style={{
                width: 38,
                height: 38,
                borderRadius: '50%',
                border: '1px solid rgba(110, 231, 183, 0.3)',
                backgroundColor: 'rgba(4, 18, 12, 0.72)',
                color: '#FFFFFF',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              <ZoomIn size={16} />
            </button>
            <button
              type="button"
              aria-label="Reset camera"
              onClick={() => {
                setZoom(1.0);
                setResetNonce((n) => n + 1);
              }}
              style={{
                width: 38,
                height: 38,
                borderRadius: '50%',
                border: '1px solid rgba(110, 231, 183, 0.3)',
                backgroundColor: 'rgba(4, 18, 12, 0.72)',
                color: '#FFFFFF',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              <RotateCcw size={15} />
            </button>
          </div>
        </div>
      </section>

      {/* Clean Auto-Advancing Stage Progress Bar (No Manual Scrollbar) */}
      <section className="kk-step-card" style={{ gap: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div>
            <strong style={{ fontSize: 15, color: 'var(--ink-primary)' }}>
              {isKn
                ? `ಹಂತ ${stage.id}/9: ${stage.knTitle}`
                : `Stage ${stage.id} of 9: ${stage.enTitle}`}
            </strong>
            <div style={{ fontSize: 12.5, color: 'var(--ink-secondary)', marginTop: 2 }}>
              {playingTimelapse
                ? isKn
                  ? 'ಪ್ರತಿ ಹಂತವೂ ತಾನಾಗಿಯೇ ಬದಲಾಗುತ್ತಿದೆ'
                  : 'Automatically progressing stage by stage'
                : isKn
                ? 'ವಿರಾಮಗೊಳಿಸಲಾಗಿದೆ — ಮತ್ತೆ ಪ್ರಾರಂಭಿಸಲು ಪ್ಲೇ ಒತ್ತಿ'
                : 'Paused — tap Play Growth to resume'}
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span className="kk-summary-chip mono-num">{progressPct}%</span>
            <ReadAloudButton speakKey={`lc_stage_${stage.id}`} textEn={speakEn} textKn={speakKn} />
            <button
              type="button"
              className="btn-secondary"
              style={{ minHeight: 36, padding: '4px 12px', fontSize: 12.5 }}
              onClick={() => setShowDateEditor((s) => !s)}
            >
              {isKn ? 'ಬಿತ್ತನೆ ದಿನಾಂಕ' : 'Set Sowing Date'}
            </button>
          </div>
        </div>

        {showDateEditor && (
          <form onSubmit={handleSaveDate} className="kk-ph-panel" style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'end', gap: 10 }}>
            <div className="form-field" style={{ flex: '1 1 160px' }}>
              <label htmlFor="lc-sow-date" className="form-label">
                <span>{isKn ? 'ಬಿತ್ತನೆ ದಿನಾಂಕ' : 'Sowing Date'}</span>
              </label>
              <input
                id="lc-sow-date"
                type="date"
                className="form-input mono-num"
                value={sowingInput}
                onChange={(e) => setSowingInput(e.target.value)}
              />
            </div>
            <div className="form-field" style={{ flex: '1 1 160px' }}>
              <label htmlFor="lc-variety" className="form-label">
                <span>{isKn ? 'ತಳಿ' : 'Variety'}</span>
              </label>
              <select
                id="lc-variety"
                className="form-select"
                value={varietyInput}
                onChange={(e) => setVarietyInput(e.target.value)}
              >
                {Object.keys(VARIETY_MATURITY_DAYS).map((v) => (
                  <option key={v} value={v}>{v}</option>
                ))}
              </select>
            </div>
            <button type="submit" className="btn-primary" style={{ minHeight: 46 }}>
              {isKn ? 'ಉಳಿಸಿ' : 'Save & Jump to Stage'}
            </button>
          </form>
        )}

        {/* Segmented 9-Stage Visual Progress Track (Zero Horizontal Scroll) */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(9, minmax(0, 1fr))',
            gap: 6,
            alignItems: 'center',
          }}
          aria-label="Automatic growth stage progress"
        >
          {NINE_GROWTH_STAGES.map((st, idx) => {
            const isCurrent = idx === stageIdx;
            const isDone = idx < stageIdx;
            return (
              <div
                key={st.id}
                title={`${st.id}. ${isKn ? st.knTitle : st.enTitle}`}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <div
                  style={{
                    width: '100%',
                    height: isCurrent ? 10 : 7,
                    borderRadius: 999,
                    backgroundColor: isCurrent
                      ? '#176B45'
                      : isDone
                      ? '#438A52'
                      : '#EAE2CC',
                    transition: 'all 350ms ease',
                  }}
                />
                <span
                  className="mono-num"
                  style={{
                    fontSize: 11,
                    fontWeight: isCurrent ? 800 : 600,
                    color: isCurrent ? '#176B45' : 'var(--ink-secondary)',
                  }}
                >
                  {st.id}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Warm-Cream Farmer Stage Guide Deck */}
      <section className="kk-step-card">
        <div className="kk-form-grid-2">
          <article className="kk-ph-panel" style={{ gap: 6 }}>
            <strong style={{ color: '#176B45', fontSize: 13.5 }}>
              {isKn ? 'ಗಿಡದ ಒಳಗೆ ಏನಾಗುತ್ತಿದೆ?' : 'Inside the Plant'}
            </strong>
            <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.5 }}>
              {isKn ? stage.insidePlantKn : stage.insidePlant}
            </p>
          </article>

          <article className="kk-ph-panel" style={{ gap: 6, backgroundColor: '#EAF5E9', borderColor: '#CBE3CA' }}>
            <strong style={{ color: '#176B45', fontSize: 13.5 }}>
              {isKn ? 'ಇಂದು ರೈತರು ಏನು ಮಾಡಬೇಕು?' : 'What To Do Today'}
            </strong>
            <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.5 }}>
              {isKn ? stage.doTodayKn : stage.doToday}
            </p>
          </article>

          <article className="kk-ph-panel" style={{ gap: 6 }}>
            <strong style={{ color: '#176B45', fontSize: 13.5 }}>
              {isKn ? 'ನೀರು ಮತ್ತು ಪೋಷಣೆ' : 'Water & Nutrition'}
            </strong>
            <p style={{ margin: 0, fontSize: 13, lineHeight: 1.45 }}>
              <strong>{isKn ? 'ನೀರು:' : 'Water:'}</strong> {stage.waterNeed}
            </p>
            <p style={{ margin: 0, fontSize: 13, lineHeight: 1.45 }}>
              <strong>{isKn ? 'ಪೋಷಣೆ:' : 'Nutrients:'}</strong> {stage.nutrientNeed}
            </p>
          </article>

          <article className="kk-ph-panel" style={{ gap: 6, backgroundColor: '#FFF5F5', borderColor: '#F5C2C2' }}>
            <strong style={{ color: '#9E2A2B', fontSize: 13.5 }}>
              {isKn ? 'ಕೀಟ/ರೋಗ ಎಚ್ಚರಿಕೆ' : 'Risks & Precautions'}
            </strong>
            <p style={{ margin: 0, fontSize: 13, lineHeight: 1.45 }}>{stage.risks}</p>
            <p style={{ margin: 0, fontSize: 12.5, color: 'var(--ink-secondary)' }}>
              {stage.precautions}
            </p>
          </article>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <Link to="/app/disease" className="btn-secondary" style={{ minHeight: 42, fontSize: 13 }}>
            <Camera size={16} />
            <span>{isKn ? 'ಬೆಳೆ ರೋಗ ಸ್ಕ್ಯಾನ್' : 'Scan Crop Photo'}</span>
          </Link>
          <Link to="/app/weather" className="btn-secondary" style={{ minHeight: 42, fontSize: 13 }}>
            <CloudSun size={16} />
            <span>{isKn ? 'ಹವಾಮಾನ' : 'Check Weather'}</span>
          </Link>
          <Link to="/app/help-desk" className="btn-primary" style={{ minHeight: 42, fontSize: 13 }}>
            <PhoneCall size={16} />
            <span>{isKn ? 'ಕೆವಿಕೆ ತಜ್ಞರ ಸಹಾಯ' : 'Ask KVK Expert'}</span>
          </Link>
        </div>
      </section>
    </div>
  );
}
