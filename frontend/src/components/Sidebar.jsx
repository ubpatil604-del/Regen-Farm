import { useEffect, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import {
  Camera,
  ClipboardList,
  CloudSun,
  FlaskConical,
  Home,
  Leaf,
  LogIn,
  LogOut,
  MessageSquare,
  PhoneCall,
  Recycle,
  Sprout,
  TrendingUp,
  User,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';

function DroneIcon({ size = 18, strokeWidth = 1.8, ...props }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <path d="M2 7h5M17 7h5" />
      <path d="M4.5 7v3.5L9 12" />
      <path d="M19.5 7v3.5L15 12" />
      <rect x="9" y="10" width="6" height="4" rx="1.5" />
      <path d="M10 14l-1.5 4M14 14l1.5 4M7 18h10" />
    </svg>
  );
}

const NAV_GROUPS = [
  {
    groupEn: 'OVERVIEW',
    groupKn: 'ಅವಲೋಕನ',
    items: [
      { to: '/app/overview', labelEn: 'Home', labelKn: 'ಮುಖಪುಟ', Icon: Home, end: true },
    ],
  },
  {
    groupEn: 'MY FARM',
    groupKn: 'ನನ್ನ ಹೊಲ',
    items: [
      { to: '/app/advisory', labelEn: 'Farm Advisory', labelKn: 'ಹೊಲದ ಸಲಹೆ', Icon: Sprout, end: false },
      { to: '/app/lifecycle', labelEn: 'Crop Lifecycle', labelKn: 'ಬೆಳೆ ಬೆಳವಣಿಗೆ', Icon: Leaf, end: false },
      { to: '/app/soil-test', labelEn: 'SoilTest & Nutrition', labelKn: 'ಮಣ್ಣು ಪರೀಕ್ಷೆ', Icon: FlaskConical, end: false },
      { to: '/app/regenerative', labelEn: 'Regen Score', labelKn: 'ಮಣ್ಣು ಪುನರುಜ್ಜೀವನ', Icon: Recycle, end: false },
      { to: '/app/drone-booking', labelEn: 'Drone Booking', labelKn: 'ಡ್ರೋನ್ ಬುಕಿಂಗ್', Icon: DroneIcon, end: false },
      { to: '/app/disease', labelEn: 'Disease Scan', labelKn: 'ರೋಗ ಸ್ಕ್ಯಾನ್', Icon: Camera, end: false },
    ],
  },
  {
    groupEn: 'FARM INTELLIGENCE',
    groupKn: 'ಕೃಷಿ ಮಾಹಿತಿ',
    items: [
      { to: '/app/weather', labelEn: 'Weather', labelKn: 'ಹವಾಮಾನ', Icon: CloudSun, end: false },
      { to: '/app/market', labelEn: 'Mandi & Profit', labelKn: 'ಮಂಡಿ ಮತ್ತು ಲಾಭ', Icon: TrendingUp, end: false },
      { to: '/app/logs', labelEn: 'Field Records', labelKn: 'ಹೊಲದ ದಾಖಲೆಗಳು', Icon: ClipboardList, end: false },
    ],
  },
  {
    groupEn: 'SUPPORT',
    groupKn: 'ಸಹಾಯ',
    items: [
      { to: '/app/help-desk', labelEn: 'Help Desk', labelKn: 'ರೈತ ಸಹಾಯ ಕೇಂದ್ರ', Icon: PhoneCall, end: false },
      { to: '/app/assistant', labelEn: 'Kadale Sathi', labelKn: 'ಕಡಲೆ ಸಾಥಿ', Icon: MessageSquare, end: false },
    ],
  },
  {
    groupEn: 'ACCOUNT',
    groupKn: 'ಖಾತೆ',
    items: [
      { to: '/app/profile', labelEn: 'Profile & Settings', labelKn: 'ಪ್ರೊಫೈಲ್', Icon: User, end: false },
    ],
  },
];

export function Sidebar({ isOpen, onClose }) {
  const { lang, lowBandwidth, taluksList, selectedTalukRecord, t } = useApp();
  const { isAuthenticated, user, accountProfile, signOut } = useAuth();
  const [avatarFailed, setAvatarFailed] = useState(false);

  const isKn = lang === 'kn';
  const displayName =
    accountProfile?.full_name ||
    user?.user_metadata?.full_name ||
    user?.user_metadata?.name ||
    (user?.email ? user.email.split('@')[0] : '') ||
    (isKn ? 'ರೈತ' : 'Farmer');

  const avatarUrl =
    !lowBandwidth && !avatarFailed
      ? accountProfile?.avatar_url || user?.user_metadata?.avatar_url || user?.user_metadata?.picture || ''
      : '';

  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('') || 'KK';

  useEffect(() => {
    setAvatarFailed(false);
  }, [accountProfile?.avatar_url, user?.id]);

  useEffect(() => {
    if (!isOpen) return undefined;
    function handleKeyDown(e) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const activeTalukLabel = isKn ? selectedTalukRecord.name_kn : selectedTalukRecord.name_en;

  return (
    <>
      <div
        className={`sidebar-backdrop ${isOpen ? 'is-open' : ''}`}
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        className={`workbench-sidebar ${isOpen ? 'is-open' : ''}`}
        aria-label="Primary navigation"
      >
        <div className="sidebar-top-wrap" style={{ overflowY: 'auto' }}>
          <div className="sidebar-header">
            <div>
              <div className="sidebar-brand-code" style={{ color: 'var(--forest-green)' }}>
                {isKn ? 'ಕಡಲೆ ಕೇಂದ್ರ · ಗದಗ' : 'KadaleKendra · Gadag'}
              </div>
              <h1 className="sidebar-brand-title">
                {isKn ? 'ಕಡಲೆ ಕೃಷಿ ವೇದಿಕೆ' : 'Bengal Gram Platform'}
              </h1>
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

          <nav className="sidebar-nav" style={{ paddingBottom: 12 }}>
            {NAV_GROUPS.map((grp) => (
              <div key={grp.groupEn} style={{ marginTop: 10 }}>
                <div className="sidebar-nav-section" style={{ fontSize: 10.5, letterSpacing: '0.06em' }}>
                  {isKn ? grp.groupKn : grp.groupEn}
                </div>
                <ul className="sidebar-nav-list">
                  {grp.items.map(({ to, labelEn, labelKn, Icon, end }) => (
                    <li key={to}>
                      <NavLink
                        to={to}
                        end={end}
                        onClick={onClose}
                        className={({ isActive }) =>
                          `sidebar-nav-link ${isActive ? 'is-active' : ''}`
                        }
                      >
                        <Icon size={17} strokeWidth={1.85} aria-hidden="true" />
                        <span>{isKn ? labelKn : labelEn}</span>
                      </NavLink>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>

        <div className="sidebar-footer" style={{ padding: 12, borderTop: '1px solid var(--border-hairline)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={displayName}
                onError={() => setAvatarFailed(true)}
                style={{ width: 34, height: 34, borderRadius: '50%', objectFit: 'cover' }}
              />
            ) : (
              <span
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: '50%',
                  backgroundColor: 'var(--soft-mint)',
                  color: 'var(--forest-green)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: 700,
                  fontSize: 12.5,
                }}
              >
                {initials}
              </span>
            )}
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: 13, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {displayName}
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--ink-secondary)' }}>{activeTalukLabel}</div>
            </div>
          </div>

          {isAuthenticated ? (
            <button
              type="button"
              className="btn-secondary"
              style={{ width: '100%', minHeight: 40, fontSize: 12.5 }}
              onClick={signOut}
            >
              <LogOut size={15} aria-hidden="true" />
              <span>{isKn ? 'ಲಾಗ್ ಔಟ್' : 'Sign Out'}</span>
            </button>
          ) : (
            <Link
              to="/signin"
              className="btn-primary"
              style={{ width: '100%', minHeight: 40, fontSize: 12.5 }}
            >
              <LogIn size={15} aria-hidden="true" />
              <span>{isKn ? 'ಸೈನ್ ಇನ್' : 'Sign In'}</span>
            </Link>
          )}
        </div>
      </aside>
    </>
  );
}
