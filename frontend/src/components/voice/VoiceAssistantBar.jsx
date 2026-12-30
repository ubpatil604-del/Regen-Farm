import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { MessageSquare, Mic, MicOff, Move, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useVoice } from '../../context/VoiceContext';
import '../../styles/voice.css';
import '../../styles/chat.css';

const WORKFLOW_CHIPS = [
  { en: 'Weather', kn: 'ಹವಾಮಾನ' },
  { en: 'Gadag APMC rate', kn: 'ಗದಗ ಎಪಿಎಂಸಿ ದರ' },
  { en: "Read today's advisory", kn: 'ಇಂದಿನ ಸಲಹೆ ಓದಿ' },
  { en: 'Open leaf camera', kn: 'ಎಲೆ ಕ್ಯಾಮೆರಾ ತೆರೆಯಿರಿ' },
  { en: 'Open field logs', kn: 'ಕ್ಷೇತ್ರ ದಾಖಲೆಗಳು' },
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
              <Move size={13} strokeWidth={2} aria-hidden="true" />
              <span className="voice-bubble-title">
                {activeTalukLabel} · Voice
              </span>
            </div>
            <div className="voice-bubble-header-actions">
              <Link
                to="/app/assistant"
                className="voice-ask-help-link"
                onClick={() => setIsOpen(false)}
              >
                <MessageSquare size={14} strokeWidth={1.9} aria-hidden="true" />
                <span>{t('chat.askDoubtBtn')}</span>
              </Link>
              <button
                type="button"
                className="voice-bubble-close"
                aria-label={t('alerts.dismiss')}
                onClick={() => setIsOpen(false)}
              >
                <X size={16} strokeWidth={2} aria-hidden="true" />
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

          <div className="voice-bubble-controls">
            <button
              type="button"
              className={`voice-hold-btn ${isListening ? 'is-listening' : ''}`}
              disabled={isProcessing}
              aria-pressed={isListening}
              onPointerDown={handlePointerDown}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              onClick={handleClick}
            >
              {isListening ? (
                <MicOff size={18} strokeWidth={2} aria-hidden="true" />
              ) : (
                <Mic size={18} strokeWidth={2} aria-hidden="true" />
              )}
              <span>
                {isListening
                  ? tapMode
                    ? t('voice.tapToStop')
                    : t('voice.listeningActive')
                  : isProcessing
                  ? t('voice.processing')
                  : tapMode
                  ? t('voice.tapToSpeak')
                  : t('voice.holdToSpeak')}
              </span>
            </button>

            <button
              type="button"
              className={`voice-tap-toggle ${tapMode ? 'is-active' : ''}`}
              aria-pressed={tapMode}
              onClick={() => setTapMode((prev) => !prev)}
            >
              {tapMode ? t('voice.tapModeOn') : t('voice.tapModeLabel')}
            </button>
          </div>

          <div className="voice-status-box" aria-live="polite">
            <div className="voice-status-line">
              {isListening
                ? interimTranscript || t('voice.speakPrompt', { taluk: activeTalukLabel })
                : t('voice.idleHint', { taluk: activeTalukLabel })}
            </div>
            {isListening ? (
              <div className="voice-meter-track" aria-hidden="true">
                <div
                  className="voice-meter-fill"
                  style={{ width: `${Math.max(8, Math.round(audioLevel * 100))}%` }}
                />
              </div>
            ) : (
              <div className="voice-status-muted mono-num">
                {t('voice.guardrailNote')}
              </div>
            )}
          </div>

          <div className="voice-chips-row">
            {WORKFLOW_CHIPS.map((chip) => {
              const label = isKn ? chip.kn : chip.en;
              return (
                <button
                  key={chip.en}
                  type="button"
                  className="voice-example-chip"
                  onClick={() => runExampleCommand(label)}
                >
                  {label}
                </button>
              );
            })}
          </div>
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
