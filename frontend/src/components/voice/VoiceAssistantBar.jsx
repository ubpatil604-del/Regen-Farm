import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Camera,
  ClipboardList,
  CloudSun,
  MessageSquare,
  Mic,
  MicOff,
  Sprout,
  TrendingUp,
  X,
} from 'lucide-react';
import { AssistantVoiceIllustration } from '../illustrations/AgriIllustrations';
import { useApp } from '../../context/AppContext';
import { useVoice } from '../../context/VoiceContext';
import '../../styles/voice.css';
import '../../styles/chat.css';

const WORKFLOW_CHIPS = [
  { en: 'Weather', kn: 'ಹವಾಮಾನ', Icon: CloudSun },
  { en: 'Gadag APMC rate', kn: 'ಗದಗ ಎಪಿಎಂಸಿ ದರ', Icon: TrendingUp },
  { en: "Read today's advisory", kn: 'ಇಂದಿನ ಸಲಹೆ ಓದಿ', Icon: Sprout },
  { en: 'Open leaf camera', kn: 'ಎಲೆ ಕ್ಯಾಮೆರಾ ತೆರೆಯಿರಿ', Icon: Camera },
  { en: 'Open field logs', kn: 'ಕ್ಷೇತ್ರ ದಾಖಲೆಗಳು', Icon: ClipboardList },
];

const BUBBLE_SIZE = 56;
const EDGE_MARGIN = 16;

function clampPosition(x, y) {
  if (typeof window === 'undefined') return { x: 24, y: 24 };
  const maxX = Math.max(EDGE_MARGIN, window.innerWidth - BUBBLE_SIZE - EDGE_MARGIN);
  const maxY = Math.max(EDGE_MARGIN, window.innerHeight - BUBBLE_SIZE - EDGE_MARGIN);
  return {
    x: Math.min(Math.max(EDGE_MARGIN, x), maxX),
    y: Math.min(Math.max(EDGE_MARGIN, y), maxY),
  };
}

function getDefaultPosition() {
  if (typeof window === 'undefined') return { x: 24, y: 24 };
  const mobileOffset = window.innerWidth <= 640 ? 64 : 0;
  return clampPosition(
    window.innerWidth - BUBBLE_SIZE - 24,
    window.innerHeight - BUBBLE_SIZE - 24 - mobileOffset
  );
}

export function VoiceAssistantBar() {
  const { lang, selectedTalukRecord, t } = useApp();
  const {
    isListening,
    isProcessing,
    audioLevel,
    interimTranscript,
    micError,
    clearMicError,
    startListening,
    stopListening,
    pendingAction,
    confirmPendingAction,
    retryPendingAction,
    runExampleCommand,
  } = useVoice();

  const [tapMode, setTapMode] = useState(true);
  const [isOpen, setIsOpen] = useState(false);
  const [pos, setPos] = useState(getDefaultPosition);

  const rootRef = useRef(null);
  const dragRef = useRef({
    active: false,
    moved: false,
    startX: 0,
    startY: 0,
    originX: 0,
    originY: 0,
  });

  const isKn = lang === 'kn';
  const activeTalukLabel = isKn
    ? selectedTalukRecord.name_kn
    : selectedTalukRecord.name_en;

  // Keep bubble inside viewport on window resize
  useEffect(() => {
    const onResize = () => {
      setPos((prev) => clampPosition(prev.x, prev.y));
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Auto-open popover when voice state needs user attention
  useEffect(() => {
    if (isListening || isProcessing || pendingAction || micError) {
      setIsOpen(true);
    }
  }, [isListening, isProcessing, pendingAction, micError]);

  // Click anywhere outside to collapse the popover (unless actively listening/processing)
  useEffect(() => {
    if (!isOpen) return undefined;
    const handleOutside = (event) => {
      if (isListening || isProcessing) return;
      if (rootRef.current && !rootRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('pointerdown', handleOutside);
    return () => document.removeEventListener('pointerdown', handleOutside);
  }, [isOpen, isListening, isProcessing]);

  function handleBubblePointerDown(e) {
    if (e.button !== undefined && e.button !== 0) return;
    dragRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      originX: pos.x,
      originY: pos.y,
    };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  }

  function handleBubblePointerMove(e) {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (!dragRef.current.moved && Math.hypot(dx, dy) > 6) {
      dragRef.current.moved = true;
    }
    if (dragRef.current.moved) {
      setPos(clampPosition(dragRef.current.originX + dx, dragRef.current.originY + dy));
    }
  }

  function handleBubblePointerUp(e) {
    if (!dragRef.current.active) return;
    const wasMoved = dragRef.current.moved;
    dragRef.current.active = false;
    e.currentTarget.releasePointerCapture?.(e.pointerId);
    if (!wasMoved) {
      setIsOpen((prev) => !prev);
    }
  }

  function handlePointerDown() {
    if (tapMode || isProcessing) return;
    startListening();
  }

  function handlePointerUp() {
    if (tapMode) return;
    stopListening();
  }

  function handleClick() {
    if (!tapMode || isProcessing) return;
    if (isListening) {
      stopListening();
    } else {
      startListening();
    }
  }

  const micNoticeText =
    micError === 'permission_denied'
      ? t('voice.micPermissionDenied')
      : micError === 'no_speech'
      ? t('voice.micNoSpeech')
      : micError === 'unsupported'
      ? t('voice.micUnsupported')
      : micError === 'mic_error'
      ? t('voice.micGenericError')
      : micError;

  const confirmCopy = pendingAction
    ? isKn
      ? pendingAction.spokenReplyKn
      : pendingAction.spokenReplyEn
    : '';

  // Position popover intelligently so it stays inside the viewport regardless of bubble corner
  const alignRight =
    typeof window !== 'undefined' ? pos.x > window.innerWidth / 2 : true;
  const openBelow =
    typeof window !== 'undefined' ? pos.y < window.innerHeight / 2 : false;

  const popoverClass = [
    'voice-bubble-popover',
    alignRight ? 'is-align-right' : 'is-align-left',
    openBelow ? 'is-open-below' : 'is-open-above',
  ].join(' ');

  return (
    <div
      ref={rootRef}
      className="voice-bubble-root"
      style={{ left: `${pos.x}px`, top: `${pos.y}px` }}
      aria-label={t('voice.dockLabel')}
    >
      {isOpen && (
        <section
          className={popoverClass}
          role="dialog"
          aria-label={t('voice.dockLabel')}
        >
          <header className="voice-bubble-header">
            <div className="voice-bubble-title-wrap">
              <span className="voice-avatar-mini" aria-hidden="true">
                <AssistantVoiceIllustration size={32} />
              </span>
              <div>
                <div className="voice-bubble-title">
                  {activeTalukLabel} · {isKn ? 'ಧ್ವನಿ ಸಹಾಯಕ' : 'Voice'}
                </div>
                <div className="voice-bubble-sub">
                  {isKn ? 'ಕನ್ನಡ ಅಥವಾ ಇಂಗ್ಲಿಷ್‌ನಲ್ಲಿ ಮಾತನಾಡಿ' : 'Speak in Kannada or English'}
                </div>
              </div>
            </div>
            <div className="voice-bubble-header-actions">
              <Link
                to="/app/assistant"
                className="voice-ask-help-link"
                onClick={() => setIsOpen(false)}
              >
                <MessageSquare size={14} strokeWidth={2} aria-hidden="true" />
                <span>{t('chat.askDoubtBtn')}</span>
              </Link>
              <button
                type="button"
                className="voice-bubble-close"
                aria-label={t('alerts.dismiss')}
                onClick={() => setIsOpen(false)}
              >
                <X size={16} strokeWidth={2.2} aria-hidden="true" />
              </button>
            </div>
          </header>

          {micError && (
            <div className="voice-permission-alert" role="alert" aria-live="polite">
              <span>{micNoticeText}</span>
              <button
                type="button"
                className="read-aloud-slow-btn"
                onClick={clearMicError}
              >
                {t('alerts.dismiss')}
              </button>
            </div>
          )}

          {pendingAction && (
            <div
              className={`voice-confirm-strip ${pendingAction.isUnknown ? 'is-unknown' : ''}`}
              role="region"
              aria-live="polite"
            >
              <div className="voice-confirm-copy">
                <div className="voice-confirm-reply">{confirmCopy}</div>
                {pendingAction.transcript && (
                  <div className="voice-confirm-transcript mono-num">
                    &ldquo;{pendingAction.transcript}&rdquo;
                  </div>
                )}
              </div>

              <div className="voice-confirm-actions">
                {!pendingAction.isUnknown && (
                  <button
                    type="button"
                    className="voice-yes-btn"
                    onClick={confirmPendingAction}
                  >
                    {t('voice.confirmYes')}
                  </button>
                )}
                <button
                  type="button"
                  className="voice-retry-btn"
                  onClick={retryPendingAction}
                >
                  {t('voice.retryBtn')}
                </button>
              </div>
            </div>
          )}

          {/* Sleek Centered Mic Orb Stage */}
          <div className="voice-orb-stage">
            <button
              type="button"
              className={`voice-orb-btn ${isListening ? 'is-listening' : ''}`}
              disabled={isProcessing}
              aria-pressed={isListening}
              aria-label={isListening ? t('voice.tapToStop') : t('voice.tapToSpeak')}
              onPointerDown={handlePointerDown}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              onClick={handleClick}
            >
              {isListening && <span className="voice-orb-ring" aria-hidden="true" />}
              {isListening ? (
                <MicOff size={28} strokeWidth={2.2} aria-hidden="true" />
              ) : (
                <Mic size={28} strokeWidth={2.2} aria-hidden="true" />
              )}
            </button>

            <div className="voice-orb-label">
              {isListening
                ? tapMode
                  ? t('voice.tapToStop')
                  : t('voice.listeningActive')
                : isProcessing
                ? t('voice.processing')
                : tapMode
                ? t('voice.tapToSpeak')
                : t('voice.holdToSpeak')}
            </div>

            {isListening ? (
              <div className="voice-wave-bars" aria-hidden="true">
                <span style={{ height: `${Math.max(8, Math.round(audioLevel * 22))}px` }} />
                <span style={{ height: `${Math.max(12, Math.round(audioLevel * 30))}px` }} />
                <span style={{ height: `${Math.max(8, Math.round(audioLevel * 26))}px` }} />
                <span style={{ height: `${Math.max(10, Math.round(audioLevel * 32))}px` }} />
                <span style={{ height: `${Math.max(8, Math.round(audioLevel * 20))}px` }} />
              </div>
            ) : (
              <div className="voice-status-line">
                {t('voice.idleHint', { taluk: activeTalukLabel })}
              </div>
            )}

            {isListening && interimTranscript && (
              <div className="voice-interim-pill">&ldquo;{interimTranscript}&rdquo;</div>
            )}
          </div>

          <div className="voice-chips-row">
            {WORKFLOW_CHIPS.map(({ en, kn, Icon }) => {
              const label = isKn ? kn : en;
              return (
                <button
                  key={en}
                  type="button"
                  className="voice-example-chip"
                  onClick={() => runExampleCommand(label)}
                >
                  <Icon size={13} aria-hidden="true" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          <footer className="voice-popover-foot">
            <span className="voice-status-muted">
              {isKn ? 'ಗರಿಷ್ಠ 15 ಸೆಕೆಂಡ್ · 3.5 ಸೆಕೆಂಡ್ ಮೌನದಲ್ಲಿ ನಿಲ್ಲುತ್ತದೆ' : '15s max · auto-stops after silence'}
            </span>
            <button
              type="button"
              className={`voice-tap-toggle ${tapMode ? 'is-active' : ''}`}
              aria-pressed={tapMode}
              onClick={() => setTapMode((prev) => !prev)}
            >
              {tapMode ? t('voice.tapModeOn') : t('voice.tapModeLabel')}
            </button>
          </footer>
        </section>
      )}

      <button
        type="button"
        className={`voice-bubble-fab ${isListening ? 'is-listening' : ''} ${
          pendingAction ? 'has-pending' : ''
        }`}
        aria-expanded={isOpen}
        aria-label={t('voice.dockLabel')}
        title={t('voice.tapToSpeak')}
        onPointerDown={handleBubblePointerDown}
        onPointerMove={handleBubblePointerMove}
        onPointerUp={handleBubblePointerUp}
      >
        {isListening ? (
          <MicOff size={22} strokeWidth={2.1} aria-hidden="true" />
        ) : (
          <Mic size={22} strokeWidth={2.1} aria-hidden="true" />
        )}
        {pendingAction && !isOpen && (
          <span className="voice-bubble-badge" aria-hidden="true" />
        )}
      </button>
    </div>
  );
}
