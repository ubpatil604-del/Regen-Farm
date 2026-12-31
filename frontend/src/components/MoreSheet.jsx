import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Mic, User, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useVoice } from '../context/VoiceContext';
import {
  AssistantVoiceIllustration,
  BengalGramPodIllustration,
  DroneSprayIllustration,
  FarmingToolsIllustration,
  FieldRecordIllustration,
  HarvestProfitIllustration,
  HelpDeskIllustration,
  SoilRootsIllustration,
  WeatherSunCloudIllustration,
} from './illustrations/AgriIllustrations';

export function MoreSheet({ isOpen, onClose }) {
  const { lang, setLang, lowBandwidth, setLowBandwidth } = useApp();
  const { startListening, openHelpSheet } = useVoice();
  const isKn = lang === 'kn';

  useEffect(() => {
    if (!isOpen) return undefined;
    function onKeyDown(e) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const utilities = [
    {
      to: '/app/weather',
      label: isKn ? 'ಹವಾಮಾನ ಮುನ್ಸೂಚನೆ' : 'Weather Forecast',
      Illustration: WeatherSunCloudIllustration,
    },
    {
      to: '/app/market#calculator',
      label: isKn ? 'ಲಾಭ ಲೆಕ್ಕಾಚಾರ' : 'Profit Calculator',
      Illustration: HarvestProfitIllustration,
    },
    {
      to: '/app/drone-booking',
      label: isKn ? 'ಡ್ರೋನ್ ಬುಕಿಂಗ್' : 'Drone Booking',
      Illustration: DroneSprayIllustration,
    },
    {
      to: '/app/soil-test',
      label: isKn ? 'ಮಣ್ಣು ಪರೀಕ್ಷೆ' : 'SoilTest & Nutrition',
      Illustration: FarmingToolsIllustration,
    },
    {
      to: '/app/regenerative',
      label: isKn ? 'ಮಣ್ಣು ಪುನರುಜ್ಜೀವನ' : 'Regen Score',
      Illustration: SoilRootsIllustration,
    },
    {
      to: '/app/logs',
      label: isKn ? 'ಹೊಲದ ದಾಖಲೆಗಳು' : 'Field Records',
      Illustration: FieldRecordIllustration,
    },
    {
      to: '/app/lifecycle',
      label: isKn ? 'ಬೆಳೆ ಹಂತಗಳು' : 'Crop Lifecycle',
      Illustration: BengalGramPodIllustration,
    },
    {
      to: '/app/help-desk',
      label: isKn ? 'ರೈತ ಸಹಾಯ ಕೇಂದ್ರ' : 'Help Desk',
      Illustration: HelpDeskIllustration,
    },
    {
      to: '/app/assistant',
      label: isKn ? 'AI ಕೃಷಿ ಸಹಾಯಕ' : 'AI Assistant',
      Illustration: AssistantVoiceIllustration,
    },
  ];

  return (
    <div
      className="kk-sheet-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={isKn ? 'ಹೆಚ್ಚಿನ ಸೇವೆಗಳು' : 'More Tools & Settings'}
    >
      <div className="kk-more-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="kk-sheet-handle" aria-hidden="true" />

        <div className="kk-sheet-header">
          <h2 className="kk-sheet-title">
            {isKn ? 'ಹೆಚ್ಚಿನ ಸೇವೆಗಳು ಮತ್ತು ಸೆಟ್ಟಿಂಗ್ಸ್' : 'More Tools & Settings'}
          </h2>
          <button
            type="button"
            className="kk-sheet-close"
            onClick={onClose}
            aria-label={isKn ? 'ಮುಚ್ಚಿ' : 'Close'}
          >
            <X size={20} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>

        <div className="kk-sheet-grid">
          {utilities.map(({ to, label, Illustration }) => (
            <Link
              key={to}
              to={to}
              className="kk-sheet-tile"
              onClick={onClose}
            >
              <Illustration size={44} />
              <span>{label}</span>
            </Link>
          ))}
        </div>

        <div className="kk-sheet-controls">
          <div className="kk-sheet-control-row">
            <span className="kk-sheet-control-label">
              {isKn ? 'ಭಾಷೆ / Language' : 'Language / ಭಾಷೆ'}
            </span>
            <div className="segmented-control" role="group" aria-label="Language">
              <button
                type="button"
                className={`segmented-btn ${lang === 'en' ? 'is-active' : ''}`}
                onClick={() => setLang('en')}
              >
                English
              </button>
              <button
                type="button"
                className={`segmented-btn ${lang === 'kn' ? 'is-active' : ''}`}
                onClick={() => setLang('kn')}
              >
                ಕನ್ನಡ
              </button>
            </div>
          </div>

          <div className="kk-sheet-control-row">
            <span className="kk-sheet-control-label">
              {isKn ? 'ಧ್ವನಿ ಸಹಾಯಕ' : 'Voice Accessibility'}
            </span>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="btn-secondary"
                style={{ minHeight: 40, padding: '6px 12px', fontSize: 13 }}
                onClick={() => {
                  onClose();
                  if (typeof startListening === 'function') startListening();
                }}
              >
                <Mic size={15} aria-hidden="true" />
                <span>{isKn ? 'ಮಾತನಾಡಿ' : 'Speak'}</span>
              </button>
              <button
                type="button"
                className="btn-secondary"
                style={{ minHeight: 40, padding: '6px 12px', fontSize: 13 }}
                onClick={() => {
                  onClose();
                  if (typeof openHelpSheet === 'function') openHelpSheet();
                }}
              >
                <span>{isKn ? 'ಸಹಾಯ' : 'Guide'}</span>
              </button>
            </div>
          </div>

          <div className="kk-sheet-control-row">
            <span id="sheet-low-bw-label" className="kk-sheet-control-label">
              {isKn ? 'ಕಡಿಮೆ ಡೇಟಾ ಮೋಡ್' : 'Low-Bandwidth Mode'}
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={lowBandwidth}
              aria-labelledby="sheet-low-bw-label"
              className="switch-btn"
              onClick={() => setLowBandwidth((prev) => !prev)}
            >
              <span className="switch-thumb" aria-hidden="true" />
            </button>
          </div>

          <Link
            to="/app/profile"
            className="kk-sheet-control-row"
            onClick={onClose}
            style={{ textDecoration: 'none' }}
          >
            <span className="kk-sheet-control-label" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <User size={18} aria-hidden="true" />
              <span>{isKn ? 'ರೈತ ಪ್ರೊಫೈಲ್ ಮತ್ತು ಖಾತೆ' : 'Profile & Account Settings'}</span>
            </span>
            <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--primary-green)' }}>
              {isKn ? 'ತೆರೆಯಿರಿ' : 'Open'}
            </span>
          </Link>
        </div>
      </div>
    </div>
  );
}
