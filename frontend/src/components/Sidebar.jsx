import { useEffect, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import {
  ClipboardList,
  LayoutGrid,
  LogIn,
  LogOut,
  MessageSquare,
  Microscope,
  Sprout,
  TrendingUp,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';

const NAV_ITEMS = [
  { to: '/app/overview', labelKey: 'nav.overview', Icon: LayoutGrid, end: true },
  { to: '/app/advisory', labelKey: 'nav.advisory', Icon: Sprout, end: false },
  { to: '/app/disease', labelKey: 'nav.disease', Icon: Microscope, end: false },
  { to: '/app/market', labelKey: 'nav.market', Icon: TrendingUp, end: false },
  { to: '/app/logs', labelKey: 'nav.logs', Icon: ClipboardList, end: false },
  { to: '/app/assistant', labelKey: 'nav.assistant', Icon: MessageSquare, end: false },
];

export function Sidebar({ isOpen, onClose }) {
  const { lang, lowBandwidth, taluksList, selectedTalukRecord, isCalcareousRisk, t } = useApp();
  const { isAuthenticated, user, accountProfile, signOut } = useAuth();
  const [avatarFailed, setAvatarFailed] = useState(false);

  const displayName =
    accountProfile?.full_name ||
    user?.user_metadata?.full_name ||
    user?.user_metadata?.name ||
    (user?.email ? user.email.split('@')[0] : '') ||
    t('auth.farmerDefaultName');

  const avatarUrl =
    !lowBandwidth && !avatarFailed
      ? accountProfile?.avatar_url || user?.user_metadata?.avatar_url || user?.user_metadata?.picture || ''
      : '';

  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('') || 'GF';

  useEffect(() => {
    setAvatarFailed(false);
  }, [accountProfile?.avatar_url, user?.id]);

  const defaultTalukObj = taluksList.find((tk) => tk.id === accountProfile?.default_taluk_id);
  const accountTalukLabel = defaultTalukObj
    ? lang === 'kn'
      ? defaultTalukObj.name_kn
      : defaultTalukObj.name_en
    : '';

  useEffect(() => {
    if (!isOpen) return undefined;
    function handleKeyDown(e) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const activeTalukLabel =
    lang === 'kn' ? selectedTalukRecord.name_kn : selectedTalukRecord.name_en;
  const activePh = Number(selectedTalukRecord.default_ph).toFixed(1);

  return (
    <>
      <div
        className={`sidebar-backdrop ${isOpen ? 'is-open' : ''}`}
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        className={`workbench-sidebar ${isOpen ? 'is-open' : ''}`}
        aria-label="Primary workbench navigation"
      >
        <div className="sidebar-top-wrap">
          <div className="sidebar-header">
            <div>
              <div className="sidebar-brand-code">{t('app.code')}</div>
              <h1 className="sidebar-brand-title">{t('app.title')}</h1>
            </div>
            <button
              type="button"
              className="sidebar-close-btn"
              onClick={onClose}
              aria-label={t('topbar.closeMenu')}
            >
              <X size={16} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>

          <nav className="sidebar-nav">
            <div className="sidebar-nav-section">{t('app.scopeHeader')}</div>
            <ul className="sidebar-nav-list">
              {NAV_ITEMS.map(({ to, labelKey, Icon, end }) => (
                <li key={to}>
                  <NavLink
                    to={to}
                    end={end}
                    onClick={onClose}
                    className={({ isActive }) =>
                      `sidebar-nav-link ${isActive ? 'is-active' : ''}`
                    }
                  >
                    <Icon size={16} strokeWidth={1.75} aria-hidden="true" />
                    <span>{t(labelKey)}</span>
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
        </div>

        <footer className="sidebar-footer">
          <div className="sidebar-account-box">
            {isAuthenticated ? (
              <>
                <div className="sidebar-account-row">
                  {avatarUrl ? (
                    <img
                      src={avatarUrl}
                      alt={displayName}
                      className="sidebar-avatar-img"
                      referrerPolicy="no-referrer"
                      onError={() => setAvatarFailed(true)}
                    />
                  ) : (
                    <span className="sidebar-avatar-initials mono-num" aria-hidden="true">
                      {initials}
                    </span>
                  )}
                  <div className="sidebar-account-meta">
                    <span className="sidebar-account-name">{displayName}</span>
                    <span className="sidebar-account-sub">
                      {accountProfile?.onboarding_completed === false ? (
                        <Link to="/auth/callback" onClick={onClose} className="auth-inline-link">
                          {t('auth.completeTalukSetup')}
                        </Link>
                      ) : (
                        accountTalukLabel || user?.email || ''
                      )}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  className="sidebar-auth-btn"
                  onClick={() => signOut()}
                >
                  <LogOut size={13} aria-hidden="true" />
                  <span>{t('auth.signOutBtn')}</span>
                </button>
              </>
            ) : (
              <div className="sidebar-guest-box">
                <div className="sidebar-account-sub">{t('auth.guestSessionLabel')}</div>
                <div className="sidebar-guest-actions">
                  <Link
                    to="/signin"
                    onClick={onClose}
                    className="sidebar-auth-link"
                  >
                    <LogIn size={13} aria-hidden="true" />
                    <span>{t('auth.signInBtn')}</span>
                  </Link>
                  <Link
                    to="/signup"
                    onClick={onClose}
                    className="sidebar-auth-link"
                  >
                    <span>{t('auth.signUpShort')}</span>
                  </Link>
                </div>
              </div>
            )}
          </div>

          <div className="sidebar-active-context">
            <span className="sidebar-context-taluk">{activeTalukLabel}</span>
            <span
              className={`status-tag mono-num ${isCalcareousRisk ? 'status-tag--attention' : 'status-tag--optimal'
                }`}
            >
              pH {activePh}
            </span>
          </div>
          <div className="sidebar-scope-label">{t('app.scopeFooterTitle')}</div>
          <div className="sidebar-scope-sub">{t('app.scopeFooterSub')}</div>
        </footer>
      </aside>
    </>
  );
}
