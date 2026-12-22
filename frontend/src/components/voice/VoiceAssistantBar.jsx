import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { MessageSquare, Mic, MicOff } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useVoice } from '../../context/VoiceContext';
import '../../styles/voice.css';
import '../../styles/chat.css';

const EXAMPLE_COMMANDS = [
  {
    en: 'Gadag APMC rate',
    kn: 'ಗದಗ ಎಪಿಎಂಸಿ ದರ',
  },
  {
    en: "Read today's advisory",
    kn: 'ಇಂದಿನ ಸಲಹೆ ಓದಿ',
  },
  {
    en: 'Open leaf camera',
    kn: 'ಎಲೆ ಕ್ಯಾಮೆರಾ ತೆರೆಯಿರಿ',
  },
];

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

  const [tapMode, setTapMode] = useState(false);
  const pointerDownAtRef = useRef(0);

  const isKn = lang === 'kn';
  const activeTalukLabel = isKn
    ? selectedTalukRecord.name_kn
    : selectedTalukRecord.name_en;

  function handlePointerDown() {
    if (tapMode || isProcessing) return;
    pointerDownAtRef.current = Date.now();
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

  return (
    <section
      className="voice-dock"
      aria-label={t('voice.dockLabel')}
    >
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

            {pendingAction.isUnknown && (
              <div className="voice-chips-row">
                {EXAMPLE_COMMANDS.map((chip) => {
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

      <div className="voice-dock-main">
        <div className="voice-controls-group">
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

          <Link to="/app/assistant" className="voice-ask-help-link">
            <MessageSquare size={15} strokeWidth={1.9} aria-hidden="true" />
            <span>{t('chat.askDoubtBtn')}</span>
          </Link>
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
      </div>
    </section>
  );
}
