import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Camera,
  CheckCircle2,
  PhoneCall,
  Sun,
  Upload,
  X,
  XCircle,
  ZoomIn,
} from 'lucide-react';
import { AssistantVoiceIllustration } from './illustrations/AgriIllustrations';
import { ReadAloudButton } from './voice/ReadAloudButton';
import { useApp } from '../context/AppContext';

const EXEMPLAR_PHOTOS = [
  {
    id: 'leaf',
    src: '/images/exemplar-bg-leaf.jpg',
    tagEn: '15–20 cm · Daylight',
    tagKn: '15–20 ಸೆಂ.ಮೀ · ಹಗಲು ಬೆಳಕು',
    titleEn: 'Compound Leaf Close-Up',
    titleKn: 'ಕಡಲೆ ಜೋಡಿ ಎಲೆಯ ಹತ್ತಿರದ ಚಿತ್ರ',
    tipEn: 'Show 7–17 small oval notched leaflets clearly against soil or shade.',
    tipKn: '7–17 ಚಿಕ್ಕ ಅಂಡಾಕಾರದ ಗರಿ ಎಲೆಗಳು ಮಣ್ಣು ಅಥವಾ ನೆರಳಿನ ಹಿನ್ನೆಲೆಯಲ್ಲಿ ಸ್ಪಷ್ಟವಾಗಿರಲಿ.',
  },
  {
    id: 'pods',
    src: '/images/exemplar-bg-pods.jpg',
    tagEn: '20–25 cm · Side View',
    tagKn: '20–25 ಸೆಂ.ಮೀ · ಬದಿ ನೋಟ',
    titleEn: 'Pods & Branch',
    titleKn: 'ಕಾಯಿಗಳು ಮತ್ತು ಕೊಂಬೆ',
    tipEn: 'Hold camera steady beside short green puffed pods to spot borer holes.',
    tipKn: 'ಕಾಯಿ ಕೊರಕ ರಂಧ್ರ ನೋಡಲು ಹಸಿರು ಉಬ್ಬಿದ ಕಾಯಿಗಳ ಪಕ್ಕದಲ್ಲಿ ಫೋನ್ ಸ್ಥಿರವಾಗಿ ಹಿಡಿಯಿರಿ.',
  },
  {
    id: 'roots',
    src: '/images/exemplar-bg-roots.jpg',
    tagEn: 'Clean Cloth / Soil',
    tagKn: 'ಸ್ವಚ್ಛ ಬಟ್ಟೆ / ಮಣ್ಣು',
    titleEn: 'Stem Collar & Taproot',
    titleKn: 'ಕಾಂಡದ ಬುಡ ಮತ್ತು ಬೇರು',
    tipEn: 'For drying or wilt, lay the uprooted stem and root on light cloth in daylight.',
    tipKn: 'ಒಣ ಬೇರು ಕೊಳೆ ಅಥವಾ ಸೊರಗು ರೋಗಕ್ಕೆ ಬೇರನ್ನು ಬೆಳಕಿನ ಬಟ್ಟೆಯ ಮೇಲೆ ಇರಿಸಿ ಫೋಟೋ ತೆಗೆಯಿರಿ.',
  },
];

const COACH_STEPS = [
  {
    id: 'light',
    enTitle: 'Step into bright daylight',
    knTitle: 'ಹಗಲಿನ ಬೆಳಕಿನಲ್ಲಿ ಫೋಟೋ ತೆಗೆಯಿರಿ',
    enDesc: 'Avoid indoor bulbs, harsh flash, or dark shadows over the leaf.',
    knDesc: 'ಮನೆಯ ಒಳಗಿನ ಬಲ್ಬ್ ಬೆಳಕು, ಫ್ಲ್ಯಾಶ್ ಅಥವಾ ಕತ್ತಲೆ ನೆರಳು ಬೇಡ.',
    textEn:
      'Step 1: Go into bright open shade or morning daylight. Avoid indoor bulbs, harsh flash, or dark shadows covering the leaf.',
    textKn:
      'ಹಂತ 1: ಹಗಲಿನ ಬೆಳಕು ಅಥವಾ ತೆರೆದ ನೆರಳಿನಲ್ಲಿ ಫೋಟೋ ತೆಗೆಯಿರಿ. ಮನೆಯ ಒಳಗಿನ ಬಲ್ಬ್, ಫ್ಲ್ಯಾಶ್ ಅಥವಾ ಕತ್ತಲೆ ನೆರಳು ಇರದಂತೆ ನೋಡಿಕೊಳ್ಳಿ.',
  },
  {
    id: 'focus',
    enTitle: 'Hold steady, 15–20 cm close',
    knTitle: '15–20 ಸೆಂ.ಮೀ ದೂರದಿಂದ ಸ್ಥಿರವಾಗಿ ಹಿಡಿಯಿರಿ',
    enDesc: 'Tap the screen on the leaf or pod so small leaflets look crisp and sharp.',
    knDesc: 'ಚಿಕ್ಕ ಎಲೆಗಳು ಸ್ಪಷ್ಟವಾಗಿ ಕಾಣಲು ಫೋನ್ ಪರದೆಯ ಮೇಲೆ ಎಲೆಯನ್ನು ಟ್ಯಾಪ್ ಮಾಡಿ ಫೋಕಸ್ ಮಾಡಿ.',
    textEn:
      'Step 2: Hold your phone steady about one hand-span, 15 to 20 centimeters from the plant. Tap the screen to focus sharply on the leaflets.',
    textKn:
      'ಹಂತ 2: ಫೋನ್ ಅನ್ನು ಗಿಡದಿಂದ ಒಂದು ಗೇಣು, ಅಂದರೆ 15 ರಿಂದ 20 ಸೆಂಟಿಮೀಟರ್ ದೂರದಲ್ಲಿ ಸ್ಥಿರವಾಗಿ ಹಿಡಿಯಿರಿ. ಎಲೆಗಳು ಸ್ಪಷ್ಟವಾಗಿ ಕಾಣಲು ಪರದೆಯನ್ನು ಟ್ಯಾಪ್ ಮಾಡಿ.',
  },
  {
    id: 'subject',
    enTitle: 'Show only Bengal gram crop',
    knTitle: 'ಕೇವಲ ಕಡಲೆ ಬೆಳೆ ಮಾತ್ರ ಇರಲಿ',
    enDesc: 'Keep notebooks, hands, walls, screens, sky, and other crops out of frame.',
    knDesc: 'ಪುಸ್ತಕ, ಕೈ, ಗೋಡೆ, ಮೊಬೈಲ್ ಪರದೆ ಅಥವಾ ಬೇರೆ ಬೆಳೆಗಳನ್ನು ಚಿತ್ರದಿಂದ ದೂರವಿಡಿ.',
    textEn:
      'Step 3: Frame only Bengal gram compound leaves, pods, or roots. Keep notebooks, hands, floors, bright sky, and other crops like chilli or grass out of the photo.',
    textKn:
      'ಹಂತ 3: ಕೇವಲ ಕಡಲೆ ಗಿಡದ ಎಲೆ, ಕಾಯಿ ಅಥವಾ ಬೇರು ಮಾತ್ರ ಕಾಣಿಸಲಿ. ಪುಸ್ತಕ, ಕೈ, ಆಕಾಶ ಅಥವಾ ಮೆಣಸಿನಕಾಯಿ, ಹುಲ್ಲಿನಂತಹ ಬೇರೆ ಬೆಳೆಗಳು ಫೋಟೋದಲ್ಲಿ ಇರಬಾರದು.',
  },
  {
    id: 'symptom',
    enTitle: 'Center the problem area',
    knTitle: 'ಸಮಸ್ಯೆಯ ಭಾಗ ಮಧ್ಯದಲ್ಲಿರಲಿ',
    enDesc: 'Place yellow leaves, brown spots, borer holes, or dry roots right in the center.',
    knDesc: 'ಹಳದಿ ಎಲೆ, ಕಂದು ಚುಕ್ಕೆ, ಕಾಯಿ ರಂಧ್ರ ಅಥವಾ ಒಣಗಿದ ಬೇರನ್ನು ಚೌಕಟ್ಟಿನ ಮಧ್ಯದಲ್ಲಿ ಇರಿಸಿ.',
    textEn:
      'Step 4: Keep the yellow leaf, brown spots, pod holes, or dry root right in the center of the photo, then tap Analyze Crop Photo.',
    textKn:
      'ಹಂತ 4: ಹಳದಿ ಎಲೆ, ಕಂದು ಚುಕ್ಕೆ, ಕಾಯಿ ರಂಧ್ರ ಅಥವಾ ಒಣಗಿದ ಬೇರನ್ನು ಮಧ್ಯದಲ್ಲಿ ಇರಿಸಿ ನಂತರ ಚಿತ್ರ ವಿಶ್ಲೇಷಿಸಿ ಒತ್ತಿರಿ.',
  },
];

const AVOID_ITEMS = [
  {
    id: 'dark',
    en: 'Blurry or dark indoor shot',
    kn: 'ಮಸುಕಾದ ಅಥವಾ ಕತ್ತಲೆ ಚಿತ್ರ',
  },
  {
    id: 'objects',
    en: 'Paper, notebook, hand, or screen',
    kn: 'ಕಾಗದ, ಪುಸ್ತಕ, ಕೈ ಅಥವಾ ಪರದೆ',
  },
  {
    id: 'other_crop',
    en: 'Other crops (chilli, cotton, grass)',
    kn: 'ಬೇರೆ ಬೆಳೆ (ಮೆಣಸು, ಹತ್ತಿ, ಹುಲ್ಲು)',
  },
];

export function CropPhotoCoach({
  mode = 'rejected', // 'rejected' | 'guide'
  detectedSubject = '',
  lowBandwidth = false,
  onRetakeCamera,
  onUploadPhoto,
  onClose,
  speakKey = 'crop_photo_coach_guide',
}) {
  const { lang } = useApp();
  const isKn = lang === 'kn';
  const [activeStepId, setActiveStepId] = useState(null);
  const [zoomedExemplar, setZoomedExemplar] = useState(null);

  const isRejected = mode === 'rejected';

  const voiceSteps = [
    ...(isRejected
      ? [
          {
            id: 'intro',
            textEn:
              'I could not clearly recognize Bengal gram in this photo. Please do not worry. Let me guide you on how to take a clear picture of your chickpea crop.',
            textKn:
              'ಈ ಚಿತ್ರದಲ್ಲಿ ಕಡಲೆ ಬೆಳೆ ಸ್ಪಷ್ಟವಾಗಿ ಗುರುತಿಸಲಾಗಲಿಲ್ಲ. ಚಿಂತಿಸಬೇಡಿ. ಕಡಲೆ ಬೆಳೆಯ ಸ್ಪಷ್ಟ ಫೋಟೋ ಹೇಗೆ ತೆಗೆಯಬೇಕು ಎಂದು ಈಗ ನಾನು ಹೇಳುತ್ತೇನೆ.',
          },
        ]
      : []),
    ...COACH_STEPS.map((s) => ({
      id: s.id,
      textEn: s.textEn,
      textKn: s.textKn,
    })),
  ];

  return (
    <section
      className="kk-photo-coach"
      aria-label={isKn ? 'ಕಡಲೆ ಫೋಟೋ ಮಾರ್ಗದರ್ಶಿ' : 'Bengal Gram Photo Coach'}
    >
      {/* Agentic Assistant Header */}
      <div className="kk-coach-header">
        <div className="kk-coach-identity">
          <div className="kk-coach-avatar">
            <AssistantVoiceIllustration size={46} />
          </div>
          <div>
            <div className="kk-coach-badge-row">
              <span className="kk-coach-pill">
                {isKn ? 'ಕಡಲೆ ಸಾಥಿ · ಫೋಟೋ ಮಾರ್ಗದರ್ಶಿ' : 'Kadale Sathi · Photo Coach'}
              </span>
            </div>
            <h4 className="kk-coach-title">
              {isRejected
                ? isKn
                  ? 'ಸ್ಪಷ್ಟವಾದ ಕಡಲೆ ಚಿತ್ರ ತೆಗೆಯಲು ಸಹಾಯ'
                  : "Let's Capture a Clear Bengal Gram Photo"
                : isKn
                ? 'ಕಡಲೆ ಬೆಳೆ ಫೋಟೋ ತೆಗೆಯುವ ಸರಿಯಾದ ವಿಧಾನ'
                : 'How to Take a Clear Bengal Gram Photo'}
            </h4>
            <p className="kk-coach-subtitle">
              {isRejected
                ? isKn
                  ? `ಈ ಚಿತ್ರದಲ್ಲಿ ಕಡಲೆ ಗಿಡ ಸ್ಪಷ್ಟವಾಗಿ ಕಾಣಿಸಲಿಲ್ಲ${detectedSubject ? ` (${detectedSubject})` : ''}. ಕೆಳಗಿನ ಧ್ವನಿ ಮಾರ್ಗದರ್ಶಿ ಕೇಳಿ ಮತ್ತು ಮಾದರಿ ಚಿತ್ರಗಳಂತೆ ಮತ್ತೆ ತೆಗೆಯಿರಿ.`
                  : "This photo didn't clearly show Bengal gram leaves, pods, or roots. Listen to the quick voice guide and follow the real examples below."
                : isKn
                ? 'ಮೊದಲ ಬಾರಿಯೇ ನಿಖರ ಫಲಿತಾಂಶ ಪಡೆಯಲು ಈ 4 ಸರಳ ಹಂತಗಳನ್ನು ಅನುಸರಿಸಿ.'
                : 'Follow these 4 quick steps for accurate disease screening on your first shot.'}
            </p>
          </div>
        </div>
        {onClose && (
          <button
            type="button"
            className="kk-coach-close-btn"
            aria-label={isKn ? 'ಮುಚ್ಚಿ' : 'Close photo guide'}
            onClick={onClose}
          >
            <X size={18} />
          </button>
        )}
      </div>

      {/* Voiceover Review Bar */}
      <div className="kk-coach-voice-bar">
        <div className="kk-coach-voice-meta">
          <Sun size={16} color="#176B45" aria-hidden="true" />
          <span>
            {isKn
              ? 'ಧ್ವನಿಯ ಮೂಲಕ ಸರಳ ವಿವರಣೆ ಕೇಳಿ:'
              : 'Listen to step-by-step voiceover review:'}
          </span>
        </div>
        <ReadAloudButton
          speakKey={speakKey}
          steps={voiceSteps}
          onStepChange={(stepId) => setActiveStepId(stepId || null)}
          labelEn="Play Voice Guide"
          labelKn="ಧ್ವನಿ ಮಾರ್ಗದರ್ಶಿ ಕೇಳಿ"
          prominent
        />
      </div>

      {/* 4 Guided Steps (Highlight Live During Voiceover) */}
      <div className="kk-coach-steps-grid">
        {COACH_STEPS.map((step, idx) => {
          const isSpeakingNow = activeStepId === step.id;
          return (
            <div
              key={step.id}
              className={`kk-coach-step ${isSpeakingNow ? 'is-speaking' : ''}`}
            >
              <span className="kk-coach-step-num mono-num">{idx + 1}</span>
              <div>
                <strong className="kk-coach-step-title">
                  {isKn ? step.knTitle : step.enTitle}
                </strong>
                <p className="kk-coach-step-desc">
                  {isKn ? step.knDesc : step.enDesc}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Real Exemplar Photos ("Good Examples — Click Like This") */}
      <div className="kk-coach-section">
        <div className="kk-coach-section-head">
          <CheckCircle2 size={16} color="#176B45" aria-hidden="true" />
          <span>
            {isKn
              ? 'ಉತ್ತಮ ಮಾದರಿ ಚಿತ್ರಗಳು (ಈ ರೀತಿ ಫೋಟೋ ತೆಗೆಯಿರಿ)'
              : 'Good Example Photos (Click Like This)'}
          </span>
        </div>

        <div className="kk-exemplar-grid">
          {EXEMPLAR_PHOTOS.map((item) => (
            <button
              key={item.id}
              type="button"
              className="kk-exemplar-card"
              onClick={() => setZoomedExemplar(item)}
            >
              <div className="kk-exemplar-thumb-wrap">
                {lowBandwidth ? (
                  <div className="kk-exemplar-lowbw">
                    <CheckCircle2 size={24} color="#176B45" />
                    <span>{isKn ? item.titleKn : item.titleEn}</span>
                  </div>
                ) : (
                  <img
                    src={item.src}
                    alt={isKn ? item.titleKn : item.titleEn}
                    className="kk-exemplar-img"
                    loading="lazy"
                  />
                )}
                <span className="kk-exemplar-tag">
                  {isKn ? item.tagKn : item.tagEn}
                </span>
                {!lowBandwidth && (
                  <span className="kk-exemplar-zoom" aria-hidden="true">
                    <ZoomIn size={13} />
                  </span>
                )}
              </div>
              <div className="kk-exemplar-body">
                <strong className="kk-exemplar-title">
                  {isKn ? item.titleKn : item.titleEn}
                </strong>
                <span className="kk-exemplar-tip">
                  {isKn ? item.tipKn : item.tipEn}
                </span>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Quick Avoid Chips */}
      <div className="kk-avoid-row" aria-label={isKn ? 'ಇವುಗಳನ್ನು ತಪ್ಪಿಸಿ' : 'Avoid these'}>
        {AVOID_ITEMS.map((item) => (
          <span key={item.id} className="kk-avoid-chip">
            <XCircle size={14} aria-hidden="true" />
            <span>{isKn ? item.kn : item.en}</span>
          </span>
        ))}
      </div>

      {/* Quick Recovery Action Buttons */}
      <div className="kk-coach-actions">
        {onRetakeCamera && (
          <button type="button" className="btn-primary" onClick={onRetakeCamera}>
            <Camera size={17} aria-hidden="true" />
            <span>{isKn ? 'ಕ್ಯಾಮೆರಾ ತೆರೆಯಿರಿ' : 'Retake with Camera'}</span>
          </button>
        )}
        {onUploadPhoto && (
          <button type="button" className="btn-secondary" onClick={onUploadPhoto}>
            <Upload size={17} aria-hidden="true" />
            <span>{isKn ? 'ಸ್ಪಷ್ಟ ಫೋಟೋ ಆಯ್ಕೆ ಮಾಡಿ' : 'Upload Clear Photo'}</span>
          </button>
        )}
        <Link to="/app/help-desk" className="btn-secondary">
          <PhoneCall size={16} aria-hidden="true" />
          <span>{isKn ? 'ಕೆವಿಕೆ ತಜ್ಞರನ್ನು ಕೇಳಿ' : 'Ask KVK Expert'}</span>
        </Link>
      </div>

      {/* Enlarged Exemplar Preview Modal */}
      {zoomedExemplar && (
        <div
          className="kk-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={isKn ? zoomedExemplar.titleKn : zoomedExemplar.titleEn}
          onClick={() => setZoomedExemplar(null)}
        >
          <div className="kk-modal-card" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <strong style={{ fontSize: 16, color: 'var(--ink-primary)' }}>
                {isKn ? zoomedExemplar.titleKn : zoomedExemplar.titleEn}
              </strong>
              <button
                type="button"
                className="kk-coach-close-btn"
                aria-label={isKn ? 'ಮುಚ್ಚಿ' : 'Close preview'}
                onClick={() => setZoomedExemplar(null)}
              >
                <X size={18} />
              </button>
            </div>
            <img
              src={zoomedExemplar.src}
              alt={isKn ? zoomedExemplar.titleKn : zoomedExemplar.titleEn}
              style={{ width: '100%', borderRadius: 14, display: 'block', marginBottom: 10 }}
            />
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
              <span className="kk-summary-chip">
                {isKn ? zoomedExemplar.tagKn : zoomedExemplar.tagEn}
              </span>
            </div>
            <p style={{ margin: 0, fontSize: 13.5, color: 'var(--ink-secondary)', lineHeight: 1.5 }}>
              {isKn ? zoomedExemplar.tipKn : zoomedExemplar.tipEn}
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
