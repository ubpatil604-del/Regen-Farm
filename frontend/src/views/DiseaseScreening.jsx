import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Camera, RefreshCw, Upload } from 'lucide-react';
import { analyzeDiseaseScan, fetchDiseaseScans } from '../api/client';
import { AlertBanner } from '../components/AlertBanner';
import { CropPhotoCoach } from '../components/CropPhotoCoach';
import { DiseaseVisualReport } from '../components/DiseaseVisualReport';
import { CropDiseaseIllustration } from '../components/illustrations/AgriIllustrations';
import { LiveCameraCapture } from '../components/LiveCameraCapture';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { ReadAloudButton } from '../components/voice/ReadAloudButton';
import { useApp } from '../context/AppContext';
import { useVoice } from '../context/VoiceContext';
import { formatDiseaseClass, formatPlantPart } from '../i18n/domainLabels';
import { translateLeafScanResultToKn } from '../i18n/dynamicTranslate';
import {
  createNonBengalGramSampleFile,
  createReferenceLeafFile,
  REFERENCE_LEAF_SAMPLES,
} from '../utils/referenceLeafSamples';

const MAX_BYTES = 15 * 1024 * 1024;
const TRANSPORT_COMPACT_THRESHOLD_BYTES = 3.5 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png']);

/**
 * Resize large 3.5-15 MB smartphone photos safely on-device before upload
 * so serverless proxies with ~4.5 MB request caps accept high-res images reliably.
 */
async function prepareUploadPayload(file) {
  if (!file || file.size <= TRANSPORT_COMPACT_THRESHOLD_BYTES) {
    return file;
  }

  try {
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('read_failed'));
      reader.readAsDataURL(file);
    });

    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('decode_failed'));
      el.src = String(dataUrl);
    });

    const maxSide = 1920;
    const scale = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
    const targetW = Math.max(1, Math.round((img.width || maxSide) * scale));
    const targetH = Math.max(1, Math.round((img.height || maxSide) * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const blob = await new Promise((resolve) =>
      canvas.toBlob((res) => resolve(res), 'image/jpeg', 0.9)
    );
    if (!blob || blob.size >= file.size) return file;

    const baseName = (file.name || 'leaf-scan').replace(/\.[^.]+$/, '');
    return new File([blob], `${baseName}.jpg`, { type: 'image/jpeg' });
  } catch {
    return file;
  }
}

const CONDITION_MATRIX_KEYS = [
  { condition: 'Healthy', keyPrefix: 'healthy' },
  { condition: 'Fusarium Wilt', keyPrefix: 'fusarium' },
  { condition: 'Ascochyta Blight', keyPrefix: 'ascochyta' },
  { condition: 'Dry Root Rot', keyPrefix: 'dryRoot' },
  { condition: 'Gram Pod Borer', keyPrefix: 'podBorer' },
  { condition: 'Phosphorus Deficiency', keyPrefix: 'phosphorus' },
];

const KN_DISEASE_SPEECH_LABELS = {
  Healthy: 'ಆರೋಗ್ಯಕರ',
  'Fusarium Wilt': 'ಫ್ಯುಸೇರಿಯಂ ಸೊರಗು ರೋಗ',
  'Ascochyta Blight': 'ಅಸ್ಕೋಕೈಟಾ ಬ್ಲೈಟ್ (ಚುಕ್ಕೆ ರೋಗ)',
  'Dry Root Rot': 'ಒಣ ಬೇರು ಕೊಳೆ ರೋಗ',
  'Gram Pod Borer': 'ಕಡಲೆ ಕಾಯಿ ಕೊರಕ ಹುಳು',
  'Phosphorus Deficiency': 'ರಂಜಕ ಪೋಷಕಾಂಶದ ಕೊರತೆ',
  'Not Bengal Gram': 'ಕಡಲೆ ಬೆಳೆಯಲ್ಲ',
};

function extractFilename(url) {
  if (!url) return 'specimen.png';
  const clean = String(url).split('?')[0];
  const parts = clean.split('/');
  return parts[parts.length - 1] || 'specimen.png';
}

function formatScanTimestamp(raw) {
  if (!raw) return '—';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return String(raw);
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function DiseaseScreening() {
  const {
    lang,
    lowBandwidth,
    taluksList,
    selectedTalukRecord,
    setActiveTaluk,
    translateDynamicTexts,
    t,
  } = useApp();

  const fileInputRef = useRef(null);
  const [inputMode, setInputMode] = useState('upload');
  const [activeTab, setActiveTab] = useState('scan'); // 'scan' | 'history' | 'guide'
  const [captureSource, setCaptureSource] = useState('upload');
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [activeSampleId, setActiveSampleId] = useState('');
  const [isDragOver, setIsDragOver] = useState(false);

  const [validationError, setValidationError] = useState('');
  const [uploadError, setUploadError] = useState('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [scanByLang, setScanByLang] = useState({});
  const [checkedSteps, setCheckedSteps] = useState({});
  const [showHeatmap, setShowHeatmap] = useState(true);
  const [heatmapOpacity, setHeatmapOpacity] = useState(75);
  const [showPhotoGuideModal, setShowPhotoGuideModal] = useState(false);

  const scanResult = scanByLang[lang] || scanByLang.en || null;
  const { cameraAutoTriggerNonce } = useVoice();

  useEffect(() => {
    if (cameraAutoTriggerNonce > 0) {
      setInputMode('camera');
    }
  }, [cameraAutoTriggerNonce]);

  useEffect(() => {
    let active = true;
    if (lang === 'kn' && scanByLang.en && !scanByLang.kn) {
      translateLeafScanResultToKn(scanByLang.en, translateDynamicTexts).then(
        (translated) => {
          if (active && translated) {
            setScanByLang((prev) => ({ ...prev, kn: translated }));
          }
        }
      );
    }
    return () => {
      active = false;
    };
  }, [lang, scanByLang.en, scanByLang.kn, translateDynamicTexts]);

  const [historyScans, setHistoryScans] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState('');

  // Revoke object URL on preview replacement / unmount
  useEffect(() => {
    return () => {
      if (previewUrl && previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const loadHistory = useCallback(async (signal) => {
    setHistoryLoading(true);
    setHistoryError('');
    try {
      const rows = await fetchDiseaseScans({ limit: 15 }, { signal, timeoutMs: 8000 });
      setHistoryScans(Array.isArray(rows) ? rows : []);
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      setHistoryError(err?.message || 'Could not load recent leaf scans.');
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadHistory(controller.signal);
    return () => controller.abort();
  }, [loadHistory]);

  function validateAndStageFile(file, sampleId = '', source = 'upload') {
    setValidationError('');
    setUploadError('');

    if (!file) return false;

    const mime = (file.type || '').toLowerCase();
    const extOk = /\.(jpe?g|png)$/i.test(file.name || '');
    if (!ALLOWED_MIME_TYPES.has(mime) && !extOk) {
      setValidationError(t('disease.invalidType'));
      return false;
    }

    if (file.size > MAX_BYTES) {
      const sizeMb = (file.size / (1024 * 1024)).toFixed(2);
      setValidationError(t('disease.fileTooLarge', { sizeMb }));
      return false;
    }

    const nextPreview = URL.createObjectURL(file);
    setSelectedFile(file);
    setPreviewUrl(nextPreview);
    setActiveSampleId(sampleId);
    setCaptureSource(source);
    return true;
  }

  async function runUploadAnalysis(fileToUpload, sourceOverride = captureSource) {
    if (!fileToUpload) return;
    setUploadError('');
    setIsAnalyzing(true);
    try {
      const uploadPayload = await prepareUploadPayload(fileToUpload);
      const result = await analyzeDiseaseScan(uploadPayload, selectedTalukRecord.id, {
        lang,
        captureSource: sourceOverride,
      });
      setScanByLang({ [lang]: result });
      setCheckedSteps({});
      setShowHeatmap(true);
      if (result?.persisted !== false) {
        await loadHistory();
      }
    } catch (err) {
      setUploadError(err?.message || 'Failed to analyze leaf image.');
    } finally {
      setIsAnalyzing(false);
    }
  }

  function handleFileInputChange(event) {
    const file = event.target.files?.[0];
    if (file) {
      validateAndStageFile(file, '', 'upload');
    }
    event.target.value = '';
  }

  function handleDrop(event) {
    event.preventDefault();
    setIsDragOver(false);
    const file = event.dataTransfer?.files?.[0];
    if (file) {
      validateAndStageFile(file, '', 'upload');
    }
  }

  async function handleCameraCaptureFile(file, autoAnalyze) {
    if (validateAndStageFile(file, '', 'camera')) {
      if (autoAnalyze) {
        await runUploadAnalysis(file, 'camera');
      }
    }
  }

  async function handleRunReferenceSample(sampleId) {
    setValidationError('');
    setUploadError('');
    try {
      const { file } = await createReferenceLeafFile(sampleId);
      if (validateAndStageFile(file, sampleId, 'sample')) {
        await runUploadAnalysis(file, 'sample');
      }
    } catch (err) {
      setUploadError(err?.message || 'Failed to prepare reference sample.');
    }
  }

  async function handleRunNonBengalGramSample() {
    setValidationError('');
    setUploadError('');
    try {
      const { file } = await createNonBengalGramSampleFile();
      if (validateAndStageFile(file, 'non_bengalgram', 'sample')) {
        await runUploadAnalysis(file, 'sample');
      }
    } catch (err) {
      setUploadError(err?.message || 'Failed to prepare non-Bengal-gram test sample.');
    }
  }

  function toggleChecklistStep(idx) {
    setCheckedSteps((prev) => ({
      ...prev,
      [idx]: !prev[idx],
    }));
  }

  const talukNameById = (id) => {
    const found = taluksList.find((item) => item.id === id);
    if (!found) return id;
    return lang === 'kn' ? found.name_kn : found.name_en;
  };

  const formatSourceLabel = (src) => {
    if (src === 'camera') return t('disease.sourceCamera');
    if (src === 'sample') return t('disease.sourceSample');
    return t('disease.sourceUpload');
  };

  return (
    <div className="view-stack">
      <section className="kk-banner-card">
        <div>
          <span className="kk-banner-eyebrow">
            {lang === 'kn'
              ? `ಕಡಲೆ ರೋಗ ತಪಾಸಣೆ · ${talukNameById(selectedTalukRecord.id)}`
              : `Crop Disease Scanner · ${talukNameById(selectedTalukRecord.id)}`}
          </span>
          <h2 className="kk-banner-title">{t('disease.title')}</h2>
          <p className="kk-banner-desc">{t('disease.subtitle')}</p>
        </div>
        <div className="kk-banner-art">
          <CropDiseaseIllustration size={86} />
        </div>
      </section>

      {/* Clean 3-Tab Pill Bar (SoilTest Style) */}
      <div
        className="kk-wizard-tabs"
        role="tablist"
        aria-label={lang === 'kn' ? 'ರೋಗ ತಪಾಸಣೆ ವಿಭಾಗಗಳು' : 'Disease Scanner Sections'}
      >
        {[
          { id: 'scan', en: 'Scan Crop', kn: 'ಬೆಳೆ ಸ್ಕ್ಯಾನ್' },
          { id: 'history', en: `Previous Scans (${historyScans.length})`, kn: `ಹಿಂದಿನ ತಪಾಸಣೆಗಳು (${historyScans.length})` },
          { id: 'guide', en: 'Disease Guide', kn: 'ರೋಗಗಳ ಕೈಪಿಡಿ' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={activeTab === tab.id ? 'btn-primary' : 'btn-secondary'}
            style={{ minHeight: 42, padding: '6px 14px', fontSize: 13, whiteSpace: 'nowrap' }}
          >
            {lang === 'kn' ? tab.kn : tab.en}
          </button>
        ))}
      </div>

      {activeTab === 'scan' && (
      <div className={scanResult || isAnalyzing || uploadError ? 'disease-layout' : 'kk-home-stack'}>
        {/* Upload / Camera Card */}
        <aside className={scanResult || isAnalyzing || uploadError ? 'advisory-rail advisory-rail--sticky' : 'kk-step-card'} aria-labelledby="upload-panel-heading">
          <div className="section-card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <div>
              <h3 id="upload-panel-heading" className="section-card-title">
                {t('disease.uploadPanelTitle')}
              </h3>
              <span className="mono-num" style={{ fontSize: '11px', color: 'var(--ink-muted)' }}>
                JPG / PNG ≤ 15 MB
              </span>
            </div>
            <button
              type="button"
              className="btn-secondary"
              style={{ minHeight: 36, padding: '4px 12px', fontSize: 12.5 }}
              onClick={() => setShowPhotoGuideModal(true)}
            >
              {lang === 'kn' ? 'ಫೋಟೋ ಸಲಹೆ' : 'Photo Tips'}
            </button>
          </div>

          <div className="advisory-form">
            <div className="form-field">
              <label htmlFor="disease-taluk-select" className="form-label">
                <span>{t('disease.talukScope')}</span>
              </label>
              <select
                id="disease-taluk-select"
                className="form-select"
                value={selectedTalukRecord.id}
                onChange={(e) => setActiveTaluk(e.target.value)}
              >
                {taluksList.map((taluk) => (
                  <option key={taluk.id} value={taluk.id}>
                    {lang === 'kn' ? taluk.name_kn : taluk.name_en}
                  </option>
                ))}
              </select>
            </div>

            <div className="intake-mode-tabs" role="tablist" aria-label={t('disease.uploadPanelTitle')}>
              <button
                type="button"
                role="tab"
                aria-selected={inputMode === 'upload'}
                className={`intake-tab-btn ${inputMode === 'upload' ? 'is-active' : ''}`}
                onClick={() => setInputMode('upload')}
              >
                <Upload size={14} aria-hidden="true" />
                <span>{t('disease.modeUpload')}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={inputMode === 'camera'}
                className={`intake-tab-btn ${inputMode === 'camera' ? 'is-active' : ''}`}
                onClick={() => setInputMode('camera')}
              >
                <Camera size={14} aria-hidden="true" />
                <span>{t('disease.modeCamera')}</span>
              </button>
            </div>

            {inputMode === 'camera' ? (
              <LiveCameraCapture
                disabled={isAnalyzing}
                lowBandwidth={lowBandwidth}
                onCaptureFile={handleCameraCaptureFile}
                t={t}
              />
            ) : (
              <div
                role="button"
                tabIndex={0}
                aria-label={t('disease.dropTitle')}
                className={`dropzone-box ${isDragOver ? 'is-dragover' : ''}`}
                onClick={() => fileInputRef.current?.click()}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragOver(true);
                }}
                onDragLeave={() => setIsDragOver(false)}
                onDrop={handleDrop}
              >
                <Upload size={20} strokeWidth={1.75} aria-hidden="true" />
                <span className="dropzone-title">{t('disease.dropTitle')}</span>
                <span className="dropzone-sub">{t('disease.dropSub')}</span>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png"
                  onChange={handleFileInputChange}
                  style={{ display: 'none' }}
                />
              </div>
            )}

            <div className="scope-rule-note">{t('disease.scopeRule')}</div>

            {validationError && (
              <span className="field-error" role="alert">
                {validationError}
              </span>
            )}

            {selectedFile && previewUrl && (
              <div className="preview-frame">
                <img
                  src={previewUrl}
                  alt={selectedFile.name}
                  className="preview-thumb"
                />
                <div className="preview-meta">
                  <strong style={{ wordBreak: 'break-all' }}>
                    {selectedFile.name}
                  </strong>
                  <span className="mono-num" style={{ color: 'var(--ink-muted)' }}>
                    {(selectedFile.size / 1024).toFixed(1)} KB · {selectedFile.type || 'image'}
                  </span>
                </div>
              </div>
            )}

            <button
              type="button"
              className="primary-btn"
              disabled={!selectedFile || isAnalyzing}
              onClick={() => runUploadAnalysis(selectedFile)}
            >
              {isAnalyzing ? t('disease.analyzingBtn') : t('disease.analyzeBtn')}
            </button>

            {isAnalyzing && (
              <div
                style={{
                  fontSize: '12.5px',
                  color: 'var(--primary-green)',
                  borderLeft: '3px solid var(--primary-green)',
                  paddingLeft: '10px',
                }}
              >
                {t('disease.progressHint')}
              </div>
            )}
          </div>
        </aside>

        {/* Right Panel: Scan Output (only shown when analyzing, errored, or result ready) */}
        {(scanResult || isAnalyzing || uploadError) && (
        <div className="advisory-workspace">
          {uploadError && (
            <AlertBanner
              severity="alert"
              title={t('alerts.diseaseUploadErrorTitle')}
              message={uploadError}
              actionLabel={selectedFile ? t('alerts.retry') : undefined}
              onAction={selectedFile ? () => runUploadAnalysis(selectedFile) : undefined}
              dismissLabel={t('alerts.dismiss')}
              onDismiss={() => setUploadError('')}
            />
          )}

          {isAnalyzing ? (
            <section className="section-card">
              <div className="section-card-header">
                <h3 className="section-card-title">{t('disease.analyzingBtn')}</h3>
              </div>
              <LoadingSkeleton rows={5} label="Analyzing leaf image" />
            </section>
          ) : !scanResult ? (
            <section className="section-card">
              <div className="section-card-header">
                <h3 className="section-card-title">{t('disease.outputTitle')}</h3>
              </div>
              <div className="section-card-body">
                <p style={{ margin: '0 0 8px', fontWeight: 600 }}>
                  {t('disease.emptyTitle')}
                </p>
                <p style={{ margin: 0, fontSize: '13px', color: 'var(--ink-secondary)' }}>
                  {t('disease.emptyBody')}
                </p>
              </div>
            </section>
          ) : scanResult.is_bengal_gram === false ? (
            <div className="kk-home-stack">
              <AlertBanner
                severity="alert"
                title={t('disease.rejectedTitle')}
                message={t('disease.rejectedBody', {
                  subject: scanResult.detected_subject || (lang === 'kn' ? 'ಕಡಲೆಯಲ್ಲದ ಚಿತ್ರ' : 'Not a Bengal gram photo'),
                  reason:
                    lang === 'kn'
                      ? 'ದಯವಿಟ್ಟು ಹಗಲಿನ ಬೆಳಕಿನಲ್ಲಿ ಕಡಲೆ ಎಲೆ, ಕಾಯಿ ಅಥವಾ ಬೇರಿನ ಸ್ಪಷ್ಟ ಫೋಟೋ ತೆಗೆದು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.'
                      : 'Please take a clear daylight photo showing Bengal gram leaves, pods, or roots.',
                })}
              />

              {/* Compact Uploaded Photo Preview & Simple Safety Note */}
              <section className="section-card" aria-labelledby="diagnostic-output-heading">
                <div className="section-card-header">
                  <div>
                    <h3 id="diagnostic-output-heading" className="section-card-title">
                      {t('disease.outputTitle')}
                    </h3>
                    <div className="section-card-sub">
                      {t('disease.notPersistedLabel')} · {talukNameById(scanResult.taluk_id)}
                    </div>
                  </div>
                  <span className="status-tag status-tag--attention">
                    {t('disease.rejectedBadge')}
                  </span>
                </div>

                <div className="diagnostic-top-grid">
                  <div className="diagnostic-image-box">
                    {lowBandwidth ? (
                      <div style={{ fontSize: '12px', color: 'var(--ink-secondary)' }}>
                        <p style={{ margin: '0 0 6px' }}>
                          {t('disease.lowBandwidthHiddenImg')}
                        </p>
                        <div className="mono-num" style={{ wordBreak: 'break-all' }}>
                          {extractFilename(selectedFile?.name)}
                        </div>
                      </div>
                    ) : (
                      <img
                        src={previewUrl}
                        alt={`Rejected upload — ${scanResult.detected_subject || 'Not Bengal gram'}`}
                        className="diagnostic-image"
                      />
                    )}
                  </div>

                  <div className="diagnostic-summary">
                    <div className="dossier-box dossier-box--rejected">
                      <span className="dossier-label">{t('disease.subjectLabel')}</span>
                      <p className="dossier-text" style={{ fontWeight: 700, marginBottom: 4 }}>
                        {scanResult.detected_subject}
                      </p>
                      <p className="dossier-text" style={{ color: 'var(--ink-secondary)', margin: 0 }}>
                        {lang === 'kn'
                          ? 'ಈ ಚಿತ್ರವನ್ನು ನಿಮ್ಮ ಇತಿಹಾಸದಲ್ಲಿ ಉಳಿಸಲಾಗಿಲ್ಲ. ದಯವಿಟ್ಟು ಕಡಲೆ ಬೆಳೆಗೆ ಸಂಬಂಧಿಸಿದ ಚಿಕಿತ್ಸೆಯನ್ನು ಬೇರೆ ಬೆಳೆಗಳಿಗೆ ಬಳಸಬೇಡಿ.'
                          : 'This photo was not saved to your history. Do not apply Bengal gram advice to other crops or objects.'}
                      </p>
                    </div>
                  </div>
                </div>
              </section>

              {/* Agentic Photo Coach with Voiceover Review + Real Exemplar Photos */}
              <CropPhotoCoach
                mode="rejected"
                detectedSubject={scanResult.detected_subject}
                lowBandwidth={lowBandwidth}
                speakKey={`photo_coach_rej_${scanResult.taluk_id}`}
                onRetakeCamera={() => {
                  setInputMode('camera');
                  setValidationError('');
                  setUploadError('');
                  const headingEl = document.getElementById('upload-panel-heading');
                  if (headingEl) headingEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
                onUploadPhoto={() => {
                  setInputMode('upload');
                  window.setTimeout(() => {
                    fileInputRef.current?.click();
                  }, 80);
                }}
              />
            </div>
          ) : (
            <DiseaseVisualReport
              scanResult={scanResult}
              previewUrl={previewUrl}
              lowBandwidth={lowBandwidth}
              lang={lang}
              talukName={talukNameById(scanResult.taluk_id)}
              showHeatmap={showHeatmap}
              setShowHeatmap={setShowHeatmap}
              heatmapOpacity={heatmapOpacity}
              setHeatmapOpacity={setHeatmapOpacity}
              checkedSteps={checkedSteps}
              toggleChecklistStep={toggleChecklistStep}
              t={t}
            />
          )}
        </div>
        )}
      </div>
      )}

      {/* Clean Tab 2: Bengal Gram Disease Guide (2-column warm cream cards, no table overflow) */}
      {activeTab === 'guide' && (
      <section className="kk-step-card" aria-labelledby="matrix-heading">
        <div>
          <h3 id="matrix-heading" className="kk-step-title">
            {t('disease.matrixTitle')}
          </h3>
          <p className="kk-step-sub">{t('disease.matrixSub')}</p>
        </div>

        <div className="kk-form-grid-2">
          {CONDITION_MATRIX_KEYS.map((row) => {
            const isMatched = scanResult && scanResult.predicted_class === row.condition;
            return (
              <article
                key={row.condition}
                className="kk-ph-panel"
                style={{
                  borderColor: isMatched ? 'var(--primary-green)' : '#EDE0BD',
                  backgroundColor: isMatched ? 'var(--soft-mint)' : 'var(--warm-cream)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <strong style={{ fontSize: 15, color: 'var(--ink-primary)' }}>
                    {formatDiseaseClass(row.condition, t)}
                  </strong>
                  <span className="kk-summary-chip mono-num">
                    {t(`matrix.${row.keyPrefix}Das`)}
                  </span>
                </div>
                <p style={{ margin: 0, fontSize: 13, color: 'var(--ink-primary)', lineHeight: 1.45 }}>
                  {t(`matrix.${row.keyPrefix}Symptoms`)}
                </p>
                <div style={{ fontSize: 12.5, color: 'var(--ink-secondary)', lineHeight: 1.4 }}>
                  <strong>{t('disease.colTrigger')}:</strong> {t(`matrix.${row.keyPrefix}Trigger`)}
                </div>
                <div style={{ fontSize: 12.5, color: 'var(--primary-green)', lineHeight: 1.4 }}>
                  <strong>{t('disease.colPrevention')}:</strong> {t(`matrix.${row.keyPrefix}Prevention`)}
                </div>
              </article>
            );
          })}
        </div>
      </section>
      )}

      {/* Clean Tab 3: Previous Scans */}
      {activeTab === 'history' && (
      <section className="section-card" aria-labelledby="scan-history-heading">
        <div className="section-card-header">
          <div>
            <h3 id="scan-history-heading" className="section-card-title">
              {t('disease.historyTitle')}
            </h3>
            <div className="section-card-sub">{t('disease.historySub')}</div>
          </div>
          <button
            type="button"
            className="secondary-btn"
            disabled={historyLoading}
            onClick={() => loadHistory()}
          >
            <RefreshCw size={13} aria-hidden="true" />
            <span>{t('disease.refreshBtn')}</span>
          </button>
        </div>

        {historyError ? (
          <div style={{ padding: '12px 16px' }}>
            <AlertBanner
              severity="warn"
              title={t('alerts.diseaseHistoryErrorTitle')}
              message={historyError}
              actionLabel={t('alerts.retry')}
              onAction={() => loadHistory()}
              dismissLabel={t('alerts.dismiss')}
              onDismiss={() => setHistoryError('')}
            />
          </div>
        ) : historyLoading && historyScans.length === 0 ? (
          <LoadingSkeleton rows={4} label="Loading recent leaf scans" />
        ) : historyScans.length === 0 ? (
          <div className="section-card-body" style={{ fontSize: '13px', color: 'var(--ink-secondary)' }}>
            {t('disease.historyEmpty')}
          </div>
        ) : (
          <>
            <div className="table-scroll-hint" aria-hidden="true">
              {t('overview.scrollTableHint')}
            </div>
            <div className="table-scroll">
              <table className="data-table data-table--sticky-col">
              <thead>
                <tr>
                  <th>{t('disease.colTime')}</th>
                  <th>{t('disease.colSource')}</th>
                  <th>{t('disease.colImage')}</th>
                  <th>{t('overview.colTaluk')}</th>
                  <th>{t('disease.colPrediction')}</th>
                  <th>{t('disease.confidence')}</th>
                  <th>{t('disease.colBreakdown')}</th>
                </tr>
              </thead>
              <tbody>
                {historyScans.map((scan) => (
                  <tr key={scan.id}>
                    <td className="mono-num" style={{ whiteSpace: 'nowrap' }}>
                      {formatScanTimestamp(scan.created_at)}
                    </td>
                    <td className="mono-num" style={{ fontSize: '11.5px', whiteSpace: 'nowrap' }}>
                      {formatSourceLabel(scan.capture_source)}
                    </td>
                    <td>
                      {lowBandwidth ? (
                        <span className="mono-num" style={{ fontSize: '12px' }}>
                          {extractFilename(scan.image_url)}
                        </span>
                      ) : (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <a href={scan.image_url} target="_blank" rel="noreferrer">
                            <img
                              src={scan.image_url}
                              alt={scan.predicted_class}
                              className="scan-thumb-sm"
                              loading="lazy"
                            />
                          </a>
                          {scan.heatmap_url && (
                            <a
                              href={scan.heatmap_url}
                              target="_blank"
                              rel="noreferrer"
                              className="mono-num"
                              style={{ fontSize: '11px', color: 'var(--series-blue)' }}
                            >
                              XAI
                            </a>
                          )}
                        </div>
                      )}
                    </td>
                    <td>{talukNameById(scan.taluk_id)}</td>
                    <td>
                      <span
                        className={`status-tag ${
                          scan.predicted_class === 'Healthy'
                            ? 'status-tag--optimal'
                            : 'status-tag--attention'
                        }`}
                      >
                        {formatDiseaseClass(scan.predicted_class, t)}
                      </span>
                    </td>
                    <td className="mono-num">
                      {(Number(scan.confidence) * 100).toFixed(1)}%
                    </td>
                    <td className="mono-num">
                      {Number(scan.green_pct).toFixed(1)}% /{' '}
                      {Number(scan.chlorosis_pct).toFixed(1)}% /{' '}
                      {Number(scan.necrosis_pct).toFixed(1)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          </>
        )}
      </section>
      )}

      {/* Optional On-Demand Photo Tips Modal */}
      {showPhotoGuideModal && (
        <div
          className="kk-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={lang === 'kn' ? 'ಕಡಲೆ ಫೋಟೋ ಸಲಹೆ' : 'Bengal Gram Photo Tips'}
          onClick={() => setShowPhotoGuideModal(false)}
        >
          <div
            className="kk-modal-card"
            style={{ maxWidth: 680, padding: 0, background: 'transparent', border: 'none', boxShadow: 'none' }}
            onClick={(e) => e.stopPropagation()}
          >
            <CropPhotoCoach
              mode="guide"
              lowBandwidth={lowBandwidth}
              speakKey="photo_coach_modal_guide"
              onClose={() => setShowPhotoGuideModal(false)}
              onRetakeCamera={() => {
                setShowPhotoGuideModal(false);
                setActiveTab('scan');
                setInputMode('camera');
              }}
              onUploadPhoto={() => {
                setShowPhotoGuideModal(false);
                setActiveTab('scan');
                setInputMode('upload');
                window.setTimeout(() => {
                  fileInputRef.current?.click();
                }, 80);
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
