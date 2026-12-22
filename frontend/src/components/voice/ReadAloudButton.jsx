import { Pause, Play, Square, Volume2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useVoice } from '../../context/VoiceContext';
import '../../styles/voice.css';

export function ReadAloudButton({
  speakKey,
  textEn = '',
  textKn = '',
  steps = null,
  onStepChange = null,
  labelEn = '',
  labelKn = '',
  prominent = false,
}) {
  const { lang, t } = useApp();
  const {
    slowMode,
    setSlowMode,
    speakingState,
    activeSpeakKey,
    speak,
    speakSteps,
    pauseSpeech,
    resumeSpeech,
    stopSpeech,
  } = useVoice();

  const isThisPlaying = activeSpeakKey === speakKey && speakingState !== 'idle';
  const isPaused = activeSpeakKey === speakKey && speakingState === 'paused';

  function handleListenClick() {
    if (isThisPlaying) {
      stopSpeech();
      return;
    }
    if (Array.isArray(steps) && steps.length > 0) {
      speakSteps({ key: speakKey, steps, onStepChange, slow: slowMode });
    } else {
      speak({ key: speakKey, textEn, textKn, slow: slowMode });
    }
  }

  const idleLabel =
    lang === 'kn'
      ? labelKn || t('voice.listenBtn')
      : labelEn || t('voice.listenBtn');

  return (
    <div className="read-aloud-group">
      <button
        type="button"
        className={`read-aloud-btn ${prominent ? 'read-aloud-btn--prominent' : ''} ${
          isThisPlaying ? 'is-active' : ''
        }`}
        aria-pressed={isThisPlaying}
        onClick={handleListenClick}
      >
        {isThisPlaying ? (
          <Square size={14} strokeWidth={2} aria-hidden="true" />
        ) : (
          <Volume2 size={15} strokeWidth={1.9} aria-hidden="true" />
        )}
        <span>{isThisPlaying ? t('voice.stopBtn') : idleLabel}</span>
      </button>

      {isThisPlaying && (
        <button
          type="button"
          className="read-aloud-btn"
          aria-label={isPaused ? t('voice.resumeBtn') : t('voice.pauseBtn')}
          onClick={isPaused ? resumeSpeech : pauseSpeech}
        >
          {isPaused ? (
            <Play size={14} strokeWidth={2} aria-hidden="true" />
          ) : (
            <Pause size={14} strokeWidth={2} aria-hidden="true" />
          )}
          <span>{isPaused ? t('voice.resumeBtn') : t('voice.pauseBtn')}</span>
        </button>
      )}

      <button
        type="button"
        className={`read-aloud-slow-btn ${slowMode ? 'is-active' : ''}`}
        aria-pressed={slowMode}
        onClick={() => setSlowMode((prev) => !prev)}
      >
        {t('voice.slowToggle')}
      </button>
    </div>
  );
}
