import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, MapPin, Menu, User } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';

export function TopBar({ drawerOpen = false, onOpenMenu }) {
  const {
    activeTaluk,
    setActiveTaluk,
    lang,
    setLang,
    taluksList,
    selectedTalukRecord,
    isCalcareousRisk,
    weatherData,
    t,
  } = useApp();
  const { user, accountProfile } = useAuth();
  const [notifOpen, setNotifOpen] = useState(false);

  const isKn = lang === 'kn';
  const rawName =
    accountProfile?.full_name ||
    user?.user_metadata?.full_name ||
    user?.user_metadata?.name ||
    (user?.email ? user.email.split('@')[0] : '') ||
    (isKn ? 'ರೈತ ಬಂಧು' : 'Farmer');
  const firstName = rawName.trim().split(/\s+/)[0];

  const activeAlerts = [];
  if (isCalcareousRisk) {
    activeAlerts.push({
      id: 'ph',
      title: isKn
        ? `${selectedTalukRecord.name_kn} ಮಣ್ಣು pH ${Number(selectedTalukRecord.default_ph).toFixed(1)} > 7.8`
        : `Calcareous Soil Alert (pH ${Number(selectedTalukRecord.default_ph).toFixed(1)})`,
      body: isKn
        ? 'ಬೇಸಲ್ ZnSO4 (10 ಕೆಜಿ/ಎಕರೆ) ಮತ್ತು FeSO4 ಸಿಂಪಡಣೆ ಶಿಫಾರಸು ಮಾಡಲಾಗಿದೆ.'
        : 'Apply basal ZnSO4 (10 kg/acre) & foliar FeSO4 at 25-30 DAS.',
    });
  }
  if (Array.isArray(weatherData?.signals)) {
    weatherData.signals
      .filter((s) => s.severity === 'alert' || s.severity === 'caution')
      .slice(0, 2)
      .forEach((s, idx) => {
        activeAlerts.push({
          id: `w-${idx}`,
          title: s.title || (isKn ? 'ಹವಾಮಾನ ಎಚ್ಚರಿಕೆ' : 'Weather Advisory'),
          body: s.message || '',
        });
      });
  }

  return (
    <header className="workbench-topbar">
      <div className="topbar-greeting-block">
        <button
          type="button"
          className="topbar-menu-btn"
          aria-expanded={drawerOpen}
          onClick={onOpenMenu}
          aria-label={t('topbar.openMenu')}
        >
          <Menu size={20} strokeWidth={2} aria-hidden="true" />
        </button>

        <div style={{ minWidth: 0 }}>
          <h1 className="topbar-greeting-title">
            {isKn ? `ನಮಸ್ಕಾರ, ${firstName}` : `Namaskara, ${firstName}`}
          </h1>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 2 }}>
            <MapPin size={13} color="#176B45" aria-hidden="true" />
            <select
              id="taluk-selector"
              aria-label={t('topbar.talukLabel')}
              value={activeTaluk}
              onChange={(e) => setActiveTaluk(e.target.value)}
              style={{
                border: 'none',
                background: 'transparent',
                color: '#176B45',
                fontWeight: 700,
                fontSize: 13,
                padding: 0,
                cursor: 'pointer',
              }}
            >
              {taluksList.map((taluk) => {
                const label = isKn ? taluk.name_kn || t(`taluks.${taluk.id}`) : taluk.name_en;
                return (
                  <option key={taluk.id} value={taluk.name_en}>
                    {label} {isKn ? 'ತಾಲೂಕು' : 'Taluk'}
                  </option>
                );
              })}
            </select>
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 8, position: 'relative' }}>
        <button
          type="button"
          className="topbar-lang-pill"
          onClick={() => setLang(isKn ? 'en' : 'kn')}
          aria-label={isKn ? 'Switch to English' : 'ಕನ್ನಡಕ್ಕೆ ಬದಲಾಯಿಸಿ'}
        >
          <span>{isKn ? 'EN' : 'ಕನ್ನಡ'}</span>
        </button>

        <button
          type="button"
          className="topbar-icon-btn"
          onClick={() => setNotifOpen((prev) => !prev)}
          aria-label={isKn ? 'ಎಚ್ಚರಿಕೆಗಳು' : 'Farming alerts'}
          aria-expanded={notifOpen}
        >
          <Bell size={19} strokeWidth={2} aria-hidden="true" />
          {activeAlerts.length > 0 && <span className="topbar-alert-dot" aria-hidden="true" />}
        </button>

        <Link
          to="/app/profile"
          className="topbar-icon-btn"
          aria-label={isKn ? 'ಪ್ರೊಫೈಲ್' : 'Profile & Settings'}
        >
          <User size={19} strokeWidth={2} aria-hidden="true" />
        </Link>

        {notifOpen && (
          <div
            role="region"
            aria-label={isKn ? 'ಕೃಷಿ ಎಚ್ಚರಿಕೆಗಳು' : 'Active Farming Alerts'}
            style={{
              position: 'absolute',
              top: '52px',
              right: 0,
              width: 'min(320px, 88vw)',
              backgroundColor: '#FFFFFF',
              border: '1px solid var(--border-hairline)',
              borderRadius: 16,
              boxShadow: '0 10px 28px rgba(29, 48, 38, 0.14)',
              padding: 14,
              zIndex: 55,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <strong style={{ fontSize: 14 }}>
                {isKn ? 'ಪ್ರಮುಖ ಎಚ್ಚರಿಕೆಗಳು' : 'Active Farm Alerts'}
              </strong>
              <button
                type="button"
                onClick={() => setNotifOpen(false)}
                style={{
                  border: 'none',
                  background: 'transparent',
                  color: 'var(--primary-green)',
                  fontWeight: 700,
                  cursor: 'pointer',
                  fontSize: 12.5,
                }}
              >
                {isKn ? 'ಮುಚ್ಚಿ' : 'Close'}
              </button>
            </div>
            {activeAlerts.length === 0 ? (
              <p style={{ margin: 0, fontSize: 13, color: 'var(--ink-secondary)' }}>
                {isKn ? 'ಯಾವುದೇ ತುರ್ತು ಎಚ್ಚರಿಕೆ ಇಲ್ಲ.' : 'No urgent alerts for this taluk right now.'}
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {activeAlerts.map((a) => (
                  <div
                    key={a.id}
                    style={{
                      backgroundColor: 'var(--warm-cream)',
                      borderLeft: '4px solid var(--harvest-yellow)',
                      borderRadius: 8,
                      padding: '8px 10px',
                      fontSize: 12.5,
                    }}
                  >
                    <div style={{ fontWeight: 700, color: 'var(--ink-primary)' }}>{a.title}</div>
                    {a.body && <div style={{ color: 'var(--ink-secondary)', marginTop: 2 }}>{a.body}</div>}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </header>
  );
}
