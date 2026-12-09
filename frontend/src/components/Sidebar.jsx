import { NavLink } from 'react-router-dom';
import {
  ClipboardList,
  LayoutGrid,
  Microscope,
  Sprout,
  TrendingUp,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';

const NAV_ITEMS = [
  { to: '/', labelKey: 'nav.overview', Icon: LayoutGrid, end: true },
  { to: '/advisory', labelKey: 'nav.advisory', Icon: Sprout, end: false },
  { to: '/disease', labelKey: 'nav.disease', Icon: Microscope, end: false },
  { to: '/market', labelKey: 'nav.market', Icon: TrendingUp, end: false },
  { to: '/logs', labelKey: 'nav.logs', Icon: ClipboardList, end: false },
];

export function Sidebar({ isOpen, onClose }) {
  const { t } = useApp();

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
        <div>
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
          <div className="sidebar-scope-label">{t('app.scopeFooterTitle')}</div>
          <div className="sidebar-scope-sub">{t('app.scopeFooterSub')}</div>
        </footer>
      </aside>
    </>
  );
}
