import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { LifecycleStageIllustration } from '../components/illustrations/AgriIllustrations';
import { ReadAloudButton } from '../components/voice/ReadAloudButton';
import { useApp } from '../context/AppContext';
import {
  computeDaysAfterSowing,
  CROP_TASKS_STORAGE_KEY,
  estimateStageIndexFromDas,
  loadSavedCropProfile,
  NINE_GROWTH_STAGES,
  saveCropProfile,
  VARIETY_MATURITY_DAYS,
} from '../utils/cropJourneyData';

const ScrollCropBackground = lazy(() => import('../components/public/ScrollCropBackground'));

function detectWebGL() {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext('webgl') || canvas.getContext('experimental-webgl'))
    );
  } catch {
    return false;
  }
}

export function CropLifecycleView() {
  const { lang, lowBandwidth, selectedTalukRecord, taluksList } = useApp();
  const isKn = lang === 'kn';

  const [cropProfile, setCropProfile] = useState(() => loadSavedCropProfile());
  const [showOnboarding, setShowOnboarding] = useState(() => !loadSavedCropProfile()?.sowingDate);
  const [onboardForm, setOnboardForm] = useState({
    talukId: cropProfile?.talukId || selectedTalukRecord.id || 'gadag',
    variety: cropProfile?.variety || 'JG-11',
    sowingDate: cropProfile?.sowingDate || '',
    acreage: cropProfile?.acreage || '2.0',
    irrigationType: cropProfile?.irrigationType || 'rainfed',
    soilType: cropProfile?.soilType || 'Yere Bhumi (Black Cotton)',
  });

  const das = computeDaysAfterSowing(cropProfile?.sowingDate);
  const estimatedIdx = estimateStageIndexFromDas(das, cropProfile?.variety || 'JG-11');
  const confirmedIdx =
    cropProfile?.confirmedStageIdx !== undefined && cropProfile?.confirmedStageIdx !== null
      ? Number(cropProfile.confirmedStageIdx)
      : null;
  const currentStageIdx = confirmedIdx !== null ? confirmedIdx : estimatedIdx;

  const [viewStageIdx, setViewStageIdx] = useState(currentStageIdx);
  const [webglSupported, setWebglSupported] = useState(false);
  const [viewMode, setViewMode] = useState('3d'); // '3d' | '2d'
  const [showRoots, setShowRoots] = useState(true);
  const [paused, setPaused] = useState(false);
  const [zoomScale, setZoomScale] = useState(1.0);
  const [orbitYaw, setOrbitYaw] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [completedTasks, setCompletedTasks] = useState(() => {
    try {
      const raw = window.localStorage.getItem(CROP_TASKS_STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });
  const [observationDraft, setObservationDraft] = useState('');
  const [savedNotice, setSavedNotice] = useState('');

  const scrollProgressRef = useRef(viewStageIdx / (NINE_GROWTH_STAGES.length - 1));
  const stageContainerRef = useRef(null);

  useEffect(() => {
    setWebglSupported(detectWebGL());
  }, []);

  useEffect(() => {
    scrollProgressRef.current = viewStageIdx / (NINE_GROWTH_STAGES.length - 1);
  }, [viewStageIdx]);

  function handleSaveOnboarding(e) {
    e.preventDefault();
    const updated = {
      ...onboardForm,
      confirmedStageIdx: null,
    };
    saveCropProfile(updated);
    setCropProfile(updated);
    setShowOnboarding(false);
    const nextIdx = estimateStageIndexFromDas(
      computeDaysAfterSowing(updated.sowingDate),
      updated.variety
    );
    setViewStageIdx(nextIdx);
  }

  function handleConfirmStage() {
    if (!cropProfile) return;
    const updated = { ...cropProfile, confirmedStageIdx: viewStageIdx };
    saveCropProfile(updated);
    setCropProfile(updated);
    setSavedNotice(
      isKn
        ? `ಹಂತ ${viewStageIdx + 1} ಅನ್ನು ನಿಮ್ಮ ಪ್ರಸ್ತುತ ಬೆಳೆ ಹಂತವಾಗಿ ದೃಢೀಕರಿಸಲಾಗಿದೆ.`
        : `Confirmed Stage ${viewStageIdx + 1} as your actual observed crop stage.`
    );
  }

  function handleToggleTask(stageId) {
    const next = { ...completedTasks, [stageId]: !completedTasks[stageId] };
    setCompletedTasks(next);
    try {
      window.localStorage.setItem(CROP_TASKS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  }

  const stage = NINE_GROWTH_STAGES[viewStageIdx];
  const varietyMeta = VARIETY_MATURITY_DAYS[cropProfile?.variety || 'JG-11'] || VARIETY_MATURITY_DAYS['JG-11'];
  const progressPct =
    das === null
      ? Math.round(((viewStageIdx + 1) / NINE_GROWTH_STAGES.length) * 100)
      : Math.max(0, Math.min(100, Math.round((das / varietyMeta.default) * 100)));

  const use3D = webglSupported && !lowBandwidth && viewMode === '3d';
  const talukName =
    taluksList.find((t) => t.id === (cropProfile?.talukId || selectedTalukRecord.id))?.[
      isKn ? 'name_kn' : 'name_en'
    ] || selectedTalukRecord.name_en;

  return (
    <div className="kk-home-stack">
      {/* Header Bar */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
        <Link to="/app/overview" className="btn-secondary" style={{ minHeight: 42, padding: '6px 12px', fontSize: 13 }}>
          <ArrowLeft size={16} aria-hidden="true" />
          <span>{isKn ? 'ಮುಖಪುಟ' : 'Back to Home'}</span>
        </Link>
        <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: 'var(--forest-green)' }}>
          {isKn ? 'ನನ್ನ ಬೆಳೆ ಬೆಳವಣಿಗೆ (9 ಹಂತಗಳು)' : 'My Crop Journey (9 Stages)'}
        </h2>
        <button
          type="button"
          className="btn-secondary"
          style={{ minHeight: 40, padding: '6px 12px', fontSize: 12.5 }}
          onClick={() => setShowOnboarding((p) => !p)}
        >
          <Calendar size={15} />
          <span>{cropProfile?.sowingDate ? (isKn ? 'ಬಿತ್ತನೆ ದಿನಾಂಕ ಬದಲಿಸಿ' : 'Edit Plot / Sowing') : (isKn ? 'ಬಿತ್ತನೆ ದಿನಾಂಕ ನಮೂದಿಸಿ' : 'Set Sowing Date')}</span>
        </button>
      </div>

      {/* Missing Sowing Date Onboarding (Never shows an empty page) */}
      {showOnboarding && (
        <section className="section-card">
          <div className="section-card-header" style={{ backgroundColor: 'var(--warm-cream)' }}>
            <h3 className="section-card-title">
              {isKn ? 'ನಿಮ್ಮ ಕಡಲೆ ಬಿತ್ತನೆ ವಿವರಗಳನ್ನು ನಮೂದಿಸಿ' : 'Set Up Your Bengal Gram Plot Journey'}
            </h3>
            <div className="section-card-sub">
              {isKn ? 'ಬಿತ್ತನೆ ದಿನಾಂಕದಿಂದ ನಿಖರವಾದ ಬೆಳೆ ಹಂತವನ್ನು ಲೆಕ್ಕಹಾಕಲಾಗುತ್ತದೆ.' : 'Used to calculate crop age (Asia/Kolkata date) and today’s farming actions.'}
            </div>
          </div>
          <form onSubmit={handleSaveOnboarding} className="section-card-body" style={{ padding: 16, display: 'grid', gap: 12 }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10 }}>
              <div>
                <label className="form-label">{isKn ? 'ತಳಿ' : 'Bengal Gram Variety'}</label>
                <select className="form-select" style={{ width: '100%' }} value={onboardForm.variety} onChange={(e) => setOnboardForm((p) => ({ ...p, variety: e.target.value }))}>
                  {Object.keys(VARIETY_MATURITY_DAYS).map((v) => (
                    <option key={v} value={v}>{v} ({VARIETY_MATURITY_DAYS[v].min}-{VARIETY_MATURITY_DAYS[v].max} days)</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="form-label">{isKn ? 'ಬಿತ್ತನೆ ದಿನಾಂಕ' : 'Sowing Date'}</label>
                <input type="date" className="form-input" style={{ width: '100%' }} value={onboardForm.sowingDate} onChange={(e) => setOnboardForm((p) => ({ ...p, sowingDate: e.target.value }))} required />
              </div>
              <div>
                <label className="form-label">{isKn ? 'ವಿಸ್ತೀರ್ಣ (ಎಕರೆ)' : 'Farm Area (Acres)'}</label>
                <input type="number" step="0.5" min="0.5" className="form-input" style={{ width: '100%' }} value={onboardForm.acreage} onChange={(e) => setOnboardForm((p) => ({ ...p, acreage: e.target.value }))} />
              </div>
              <div>
                <label className="form-label">{isKn ? 'ನೀರಾವರಿ' : 'Irrigation Type'}</label>
                <select className="form-select" style={{ width: '100%' }} value={onboardForm.irrigationType} onChange={(e) => setOnboardForm((p) => ({ ...p, irrigationType: e.target.value }))}>
                  <option value="rainfed">Rainfed</option>
                  <option value="residual_moisture">Residual Moisture</option>
                  <option value="irrigated">Irrigated</option>
                </select>
              </div>
              <div>
                <label className="form-label">{isKn ? 'ಮಣ್ಣಿನ ವಿಧ' : 'Soil Type'}</label>
                <select className="form-select" style={{ width: '100%' }} value={onboardForm.soilType} onChange={(e) => setOnboardForm((p) => ({ ...p, soilType: e.target.value }))}>
                  <option value="Yere Bhumi (Black Cotton)">Yere Bhumi (Black Cotton)</option>
                  <option value="Masari (Red Upland)">Masari (Red Upland)</option>
                  <option value="Mixed Black & Red">Mixed Black & Red</option>
                </select>
              </div>
            </div>
            <button type="submit" className="btn-primary" style={{ width: 'fit-content' }}>
              {isKn ? 'ಬೆಳೆ ಪ್ರಯಾಣ ಉಳಿಸಿ' : 'Save Crop Journey'}
            </button>
          </form>
        </section>
      )}

      {/* Top Summary Strip */}
      <section className="section-card">
        <div className="section-card-body" style={{ padding: 16, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12 }}>
          <div>
            <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', fontWeight: 600 }}>{isKn ? 'ತಾಲೂಕು ಮತ್ತು ತಳಿ' : 'Plot & Variety'}</div>
            <div style={{ fontWeight: 700, fontSize: 14.5 }}>{talukName} · {cropProfile?.variety || 'JG-11'}</div>
          </div>
          <div>
            <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', fontWeight: 600 }}>{isKn ? 'ಬೆಳೆ ವಯಸ್ಸು' : 'Crop Age'}</div>
            <div className="mono-num" style={{ fontWeight: 700, fontSize: 14.5 }}>
              {das === null ? 'Not Set' : das < 0 ? `Starts in ${Math.abs(das)}d` : `${das} DAS`}
            </div>
          </div>
          <div>
            <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', fontWeight: 600 }}>{isKn ? 'ಅಂದಾಜು / ದೃಢೀಕೃತ ಹಂತ' : 'Current Stage'}</div>
            <div style={{ fontWeight: 700, fontSize: 14, color: 'var(--primary-green)' }}>
              {NINE_GROWTH_STAGES[currentStageIdx]?.windowLabel} ({confirmedIdx !== null ? 'Confirmed' : 'Estimated'})
            </div>
          </div>
          <div>
            <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', fontWeight: 600 }}>{isKn ? 'ಪಕ್ವತೆ ಅವಧಿ' : 'Maturity Window'}</div>
            <div className="mono-num" style={{ fontWeight: 700, fontSize: 14 }}>
              {varietyMeta.min}–{varietyMeta.max} days ({progressPct}%)
            </div>
          </div>
        </div>
      </section>

      {/* 9-Stage Interactive Timeline */}
      <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 4 }} role="tablist" aria-label="9 Crop Growth Stages">
        {NINE_GROWTH_STAGES.map((st, idx) => {
          const isCurrent = idx === currentStageIdx;
          const isViewing = idx === viewStageIdx;
          const isDone = idx < currentStageIdx;
          return (
            <button
              key={st.id}
              type="button"
              role="tab"
              aria-selected={isViewing}
              onClick={() => setViewStageIdx(idx)}
              style={{
                minHeight: 44,
                padding: '6px 12px',
                borderRadius: 12,
                border: isViewing ? '2px solid var(--forest-green)' : '1px solid var(--border-hairline)',
                backgroundColor: isViewing ? 'var(--soft-mint)' : isDone ? '#F0F5F0' : '#FFFFFF',
                color: 'var(--ink-primary)',
                fontWeight: isViewing || isCurrent ? 700 : 500,
                fontSize: 12,
                whiteSpace: 'nowrap',
                cursor: 'pointer',
              }}
            >
              {st.id}. {isKn ? st.knTitle : st.enTitle}
            </button>
          );
        })}
      </div>

      {/* Desktop Split (45% Visualization | 55% Stage Guidance), Mobile Stacked */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 16, alignItems: 'start' }}>
        {/* Visualization Card (Strict inline container — never fixed fullscreen overlay) */}
        <section
          ref={stageContainerRef}
          className="section-card"
          style={isFullscreen ? { position: 'fixed', inset: 12, zIndex: 70, margin: 0 } : undefined}
        >
          <div className="section-card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <span style={{ fontWeight: 700, fontSize: 13.5 }}>
              {stage.windowLabel} · {isKn ? stage.knTitle : stage.enTitle}
            </span>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn-secondary"
                style={{ minHeight: 34, padding: '4px 10px', fontSize: 12 }}
                onClick={() => setViewMode((m) => (m === '3d' ? '2d' : '3d'))}
              >
                {use3D ? '2D View' : '3D View'}
              </button>
              <button
                type="button"
                className="btn-secondary"
                style={{ minHeight: 34, padding: '4px 10px', fontSize: 12 }}
                onClick={() => setShowRoots((r) => !r)}
              >
                {showRoots ? <EyeOff size={14} /> : <Eye size={14} />}
                <span>{showRoots ? 'Hide Roots' : 'Show Roots'}</span>
              </button>
            </div>
          </div>

          <div
            style={{
              position: 'relative',
              height: isFullscreen ? 'calc(100vh - 150px)' : 320,
              backgroundColor: '#F4EFE4',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              overflow: 'hidden',
            }}
          >
            {use3D ? (
              <Suspense fallback={<LifecycleStageIllustration stageIndex={Math.min(5, Math.floor(viewStageIdx / 1.6))} size={180} />}>
                <ScrollCropBackground
                  inline
                  scrollProgressRef={scrollProgressRef}
                  paused={paused}
                  showRoots={showRoots}
                  zoomScale={zoomScale}
                  orbitYaw={orbitYaw}
                  onWebGLUnavailable={() => setWebglSupported(false)}
                />
              </Suspense>
            ) : (
              <div style={{ textAlign: 'center', padding: 20 }}>
                <LifecycleStageIllustration stageIndex={Math.min(5, Math.floor(viewStageIdx / 1.6))} size={190} />
                <div style={{ fontSize: 12, color: 'var(--ink-secondary)', marginTop: 8 }}>
                  {isKn ? '2D ಸರಳ ಚಿತ್ರ ಪ್ರದರ್ಶನ' : '2D Illustrated Crop Stage'}
                </div>
              </div>
            )}
          </div>

          {/* Interactive Camera & Playback Controls */}
          <div style={{ padding: 10, borderTop: '1px solid var(--border-hairline)', display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', gap: 6 }}>
              <button type="button" className="btn-secondary" style={{ minHeight: 36, padding: '4px 8px' }} onClick={() => setOrbitYaw((y) => y - 0.35)} aria-label="Rotate Left">
                <RotateCcw size={15} />
              </button>
              <button type="button" className="btn-secondary" style={{ minHeight: 36, padding: '4px 8px' }} onClick={() => setOrbitYaw((y) => y + 0.35)} aria-label="Rotate Right">
                <RotateCw size={15} />
              </button>
              <button type="button" className="btn-secondary" style={{ minHeight: 36, padding: '4px 8px' }} onClick={() => setZoomScale((z) => Math.min(1.6, z + 0.15))} aria-label="Zoom In">
                <ZoomIn size={15} />
              </button>
              <button type="button" className="btn-secondary" style={{ minHeight: 36, padding: '4px 8px' }} onClick={() => setZoomScale((z) => Math.max(0.7, z - 0.15))} aria-label="Zoom Out">
                <ZoomOut size={15} />
              </button>
              <button
                type="button"
                className="btn-secondary"
                style={{ minHeight: 36, padding: '4px 10px', fontSize: 12 }}
                onClick={() => {
                  setZoomScale(1.0);
                  setOrbitYaw(0);
                }}
              >
                Reset
              </button>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button type="button" className="btn-secondary" style={{ minHeight: 36, padding: '4px 10px', fontSize: 12 }} onClick={() => setPaused((p) => !p)}>
                {paused ? <Play size={14} /> : <Pause size={14} />}
                <span>{paused ? 'Resume' : 'Pause'}</span>
              </button>
              <button type="button" className="btn-secondary" style={{ minHeight: 36, padding: '4px 8px' }} onClick={() => setIsFullscreen((f) => !f)} aria-label="Fullscreen">
                {isFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
              </button>
            </div>
          </div>
        </section>

        {/* Stage Agronomic Guidance (Always visible even if WebGL or API fails) */}
        <section className="section-card">
          <div className="section-card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <div>
              <h3 className="section-card-title">{isKn ? stage.knTitle : stage.enTitle}</h3>
              <div className="section-card-sub">Stage {stage.id} of 9 · {stage.windowLabel}</div>
            </div>
            <ReadAloudButton
              speakKey={`stage_${stage.id}`}
              textEn={`${stage.enTitle}. ${stage.doToday}`}
              textKn={`${stage.knTitle}. ${stage.doTodayKn}`}
            />
          </div>

          <div className="section-card-body" style={{ padding: 16, display: 'grid', gap: 10 }}>
            <div style={{ backgroundColor: 'var(--soft-mint)', padding: 12, borderRadius: 12 }}>
              <strong style={{ fontSize: 13 }}>{isKn ? '1. ಸಸ್ಯದ ಒಳಗೆ ಏನಾಗುತ್ತಿದೆ?' : '1. What is happening inside the plant?'}</strong>
              <p style={{ margin: '4px 0 0', fontSize: 13.5 }}>{isKn ? stage.insidePlantKn : stage.insidePlant}</p>
            </div>

            <div style={{ backgroundColor: 'var(--warm-cream)', padding: 12, borderRadius: 12 }}>
              <strong style={{ fontSize: 13 }}>{isKn ? '2. ಇಂದು ರೈತರು ಏನು ಮಾಡಬೇಕು?' : '2. What should the farmer do today?'}</strong>
              <p style={{ margin: '4px 0 0', fontSize: 13.5 }}>{isKn ? stage.doTodayKn : stage.doToday}</p>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 8, fontSize: 13 }}>
              <div style={{ border: '1px solid var(--border-hairline)', borderRadius: 10, padding: 10 }}>
                <strong>3. Water & Moisture:</strong> {stage.waterNeed}
              </div>
              <div style={{ border: '1px solid var(--border-hairline)', borderRadius: 10, padding: 10 }}>
                <strong>4. Nutrients:</strong> {stage.nutrientNeed}
              </div>
              <div style={{ border: '1px solid var(--border-hairline)', borderRadius: 10, padding: 10 }}>
                <strong>5. Pest & Disease Risks:</strong> {stage.risks}
              </div>
              <div style={{ border: '1px solid var(--border-hairline)', borderRadius: 10, padding: 10 }}>
                <strong>6. Precautions:</strong> {stage.precautions}
              </div>
              <div style={{ border: '1px solid var(--border-hairline)', borderRadius: 10, padding: 10 }}>
                <strong>7. Avoid:</strong> {stage.avoid}
              </div>
              <div style={{ border: '1px solid var(--border-hairline)', borderRadius: 10, padding: 10 }}>
                <strong>8. Next Stage:</strong> {stage.nextStage}
              </div>
            </div>

            {/* Working Actions */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
              <button type="button" className={completedTasks[stage.id] ? 'btn-primary' : 'btn-secondary'} onClick={() => handleToggleTask(stage.id)}>
                <CheckCircle2 size={16} />
                <span>{completedTasks[stage.id] ? 'Activity Completed' : 'Mark Activity Complete'}</span>
              </button>
              <button type="button" className="btn-secondary" onClick={handleConfirmStage}>
                {isKn ? 'ಈ ಹಂತವನ್ನು ದೃಢೀಕರಿಸಿ' : 'Confirm Current Stage'}
              </button>
              <Link to="/app/disease" className="btn-secondary">Scan for Disease</Link>
              <Link to="/app/soil-test" className="btn-secondary">Check Soil Nutrition</Link>
              <Link to="/app/weather" className="btn-secondary">Check Weather</Link>
              <Link to="/app/help-desk" className="btn-secondary">Ask KVK Expert</Link>
            </div>

            {savedNotice && <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--primary-green)' }}>{savedNotice}</div>}

            {/* Stage Navigation Footer */}
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginTop: 6, flexWrap: 'wrap' }}>
              <button type="button" className="btn-secondary" disabled={viewStageIdx === 0} onClick={() => setViewStageIdx((i) => Math.max(0, i - 1))}>
                <ChevronLeft size={16} /> Previous
              </button>
              {viewStageIdx !== currentStageIdx && (
                <button type="button" className="btn-secondary" onClick={() => setViewStageIdx(currentStageIdx)}>
                  Return to Current Stage
                </button>
              )}
              <button type="button" className="btn-primary" disabled={viewStageIdx === NINE_GROWTH_STAGES.length - 1} onClick={() => setViewStageIdx((i) => Math.min(NINE_GROWTH_STAGES.length - 1, i + 1))}>
                Next Stage <ChevronRight size={16} />
              </button>
            </div>

            {/* Quick Observation Note */}
            <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
              <input
                className="form-input"
                style={{ flex: 1, minHeight: 42 }}
                placeholder={isKn ? 'ಹೊಲದ ಗಮನಿಸಿದ ವಿಷಯ ಬರೆಯಿರಿ...' : 'Add field observation for this stage...'}
                value={observationDraft}
                onChange={(e) => setObservationDraft(e.target.value)}
              />
              <Link
                to={`/app/logs`}
                className="btn-secondary"
                style={{ minHeight: 42 }}
              >
                Save to Records
              </Link>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
