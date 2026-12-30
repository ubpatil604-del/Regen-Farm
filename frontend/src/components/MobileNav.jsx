import { useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { Camera, FileText, Home, LayoutGrid, QrCode, Sprout, TrendingUp, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { CameraLeafIllustration } from './illustrations/AgriIllustrations';
import { MoreSheet } from './MoreSheet';

export function MobileNav() {
  const { lang } = useApp();
  const [moreOpen, setMoreOpen] = useState(false);
  const [scanMenuOpen, setScanMenuOpen] = useState(false);
  const location = useLocation();

  const isKn = lang === 'kn';
  const moreActive = [
    '/app/logs',
    '/app/assistant',
    '/app/weather',
    '/app/lifecycle',
    '/app/profile',
    '/app/help-desk',
    '/app/soil-test',
  ].some((p) => location.pathname.startsWith(p));

  return (
    <>
      <nav
        className="kk-bottom-nav"
        aria-label={isKn ? 'ಮುಖ್ಯ ನ್ಯಾವಿಗೇಷನ್' : 'Primary mobile navigation'}
      >
        <NavLink
          to="/app/overview"
          end
          className={({ isActive }) => `kk-nav-item ${isActive ? 'is-active' : ''}`}
        >
          <span className="kk-nav-icon-pill">
            <Home size={20} strokeWidth={2} aria-hidden="true" />
          </span>
          <span>{isKn ? 'ಮುಖಪುಟ' : 'Home'}</span>
        </NavLink>

        <NavLink
          to="/app/advisory"
          className={({ isActive }) => `kk-nav-item ${isActive ? 'is-active' : ''}`}
        >
          <span className="kk-nav-icon-pill">
            <Sprout size={20} strokeWidth={2} aria-hidden="true" />
          </span>
          <span>{isKn ? 'ನನ್ನ ಹೊಲ' : 'My Farm'}</span>
        </NavLink>

        <button
          type="button"
          className={`kk-nav-scan-wrap ${location.pathname.startsWith('/app/disease') ? 'is-active' : ''}`}
          style={{ border: 'none', background: 'transparent', cursor: 'pointer' }}
          onClick={() => setScanMenuOpen(true)}
          aria-label={isKn ? 'ಸ್ಕ್ಯಾನ್ ಆಯ್ಕೆಗಳು' : 'Scan options'}
        >
          <span className="kk-nav-scan-fab">
            <CameraLeafIllustration size={28} />
          </span>
          <span>{isKn ? 'ಸ್ಕ್ಯಾನ್' : 'Scan'}</span>
        </button>

        <NavLink
          to="/app/market"
          className={({ isActive }) => `kk-nav-item ${isActive ? 'is-active' : ''}`}
        >
          <span className="kk-nav-icon-pill">
            <TrendingUp size={20} strokeWidth={2} aria-hidden="true" />
          </span>
          <span>{isKn ? 'ಮಾರುಕಟ್ಟೆ' : 'Market'}</span>
        </NavLink>

        <button
          type="button"
          className={`kk-nav-item ${moreActive || moreOpen ? 'is-active' : ''}`}
          onClick={() => setMoreOpen(true)}
          aria-expanded={moreOpen}
          aria-haspopup="dialog"
        >
          <span className="kk-nav-icon-pill">
            <LayoutGrid size={20} strokeWidth={2} aria-hidden="true" />
          </span>
          <span>{isKn ? 'ಇನ್ನಷ್ಟು' : 'More'}</span>
        </button>
      </nav>

      {scanMenuOpen && (
        <div
          className="kk-sheet-backdrop"
          onClick={() => setScanMenuOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label={isKn ? 'ಸ್ಕ್ಯಾನ್ ಆಯ್ಕೆಗಳು' : 'Quick Scan Actions'}
        >
          <div className="kk-more-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="kk-sheet-handle" aria-hidden="true" />
            <div className="kk-sheet-header">
              <h2 className="kk-sheet-title">{isKn ? 'ನೀವು ಏನು ಸ್ಕ್ಯಾನ್ ಮಾಡಲು ಬಯಸುವಿರಿ?' : 'What would you like to scan?'}</h2>
              <button type="button" className="kk-sheet-close" onClick={() => setScanMenuOpen(false)} aria-label="Close">
                <X size={20} />
              </button>
            </div>
            <div style={{ display: 'grid', gap: 10 }}>
              <Link
                to="/app/disease"
                className="btn-primary"
                onClick={() => setScanMenuOpen(false)}
                style={{ justifyContent: 'flex-start' }}
              >
                <Camera size={19} />
                <span>{isKn ? 'ಬೆಳೆ ರೋಗ ಸ್ಕ್ಯಾನ್ (ಕ್ಯಾಮೆರಾ)' : 'Scan Crop (Live Camera)'}</span>
              </Link>
              <Link
                to="/app/soil-test"
                className="btn-secondary"
                onClick={() => setScanMenuOpen(false)}
                style={{ justifyContent: 'flex-start' }}
              >
                <QrCode size={19} />
                <span>{isKn ? 'ಮಣ್ಣು ಆರೋಗ್ಯ ಕಾರ್ಡ್ (SHC / QR)' : 'Scan Soil Health Card'}</span>
              </Link>
              <Link
                to="/app/disease?mode=upload"
                className="btn-secondary"
                onClick={() => setScanMenuOpen(false)}
                style={{ justifyContent: 'flex-start' }}
              >
                <FileText size={19} />
                <span>{isKn ? 'ಗ್ಯಾಲರಿಯಿಂದ ಫೋಟೋ ಅಪ್‌ಲೋಡ್' : 'Upload Photo from Gallery'}</span>
              </Link>
            </div>
          </div>
        </div>
      )}

      <MoreSheet isOpen={moreOpen} onClose={() => setMoreOpen(false)} />
    </>
  );
}
