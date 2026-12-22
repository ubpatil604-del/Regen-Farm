import { NavLink } from 'react-router-dom';
import {
  ClipboardList,
  LayoutGrid,
  MessageSquare,
  Microscope,
  Sprout,
  TrendingUp,
} from 'lucide-react';
import { useApp } from '../context/AppContext';

const MOBILE_NAV_ITEMS = [
  { to: '/app/overview', labelKey: 'navShort.overview', Icon: LayoutGrid, end: true },
  { to: '/app/advisory', labelKey: 'navShort.advisory', Icon: Sprout, end: false },
  { to: '/app/disease', labelKey: 'navShort.disease', Icon: Microscope, end: false },
  { to: '/app/market', labelKey: 'navShort.market', Icon: TrendingUp, end: false },
  { to: '/app/logs', labelKey: 'navShort.logs', Icon: ClipboardList, end: false },
  { to: '/app/assistant', labelKey: 'navShort.assistant', Icon: MessageSquare, end: false },
];

export function MobileNav() {
  const { t } = useApp();

  return (
    <nav className="mobile-bottom-nav" aria-label={t('app.scopeHeader')}>
      {MOBILE_NAV_ITEMS.map(({ to, labelKey, Icon, end }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          className={({ isActive }) =>
            `mobile-nav-link ${isActive ? 'is-active' : ''}`
          }
        >
          <Icon size={17} strokeWidth={1.85} aria-hidden="true" />
          <span className="mobile-nav-label">{t(labelKey)}</span>
        </NavLink>
      ))}
    </nav>
  );
}
