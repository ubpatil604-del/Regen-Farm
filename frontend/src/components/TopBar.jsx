import { Menu } from 'lucide-react';
import { useApp } from '../context/AppContext';

export function TopBar({ drawerOpen = false, onOpenMenu }) {
  const {
    activeTaluk,
    setActiveTaluk,
    lang,
    setLang,
    lowBandwidth,
    setLowBandwidth,
    taluksList,
    t,
  } = useApp();

  return (
    <header className="workbench-topbar">
      <div className="topbar-left">
        <button
          type="button"
          className="topbar-menu-btn"
          aria-expanded={drawerOpen}
          onClick={onOpenMenu}
          aria-label={t('topbar.openMenu')}
        >
          <Menu size={18} strokeWidth={1.75} aria-hidden="true" />
        </button>

        <div className="topbar-taluk-group">
          <label htmlFor="taluk-selector" className="topbar-field-label">
            {t('topbar.talukLabel')}
          </label>
          <select
            id="taluk-selector"
            className="topbar-select"
            value={activeTaluk}
            onChange={(e) => setActiveTaluk(e.target.value)}
          >
            {taluksList.map((taluk) => {
              const translatedLabel =
                lang === 'kn' ? taluk.name_kn || t(`taluks.${taluk.id}`) : taluk.name_en;
              return (
                <option key={taluk.id} value={taluk.name_en}>
                  {translatedLabel}
                </option>
              );
            })}
          </select>
        </div>
      </div>

      <div className="topbar-controls">
        <div
          className="segmented-control"
          role="group"
          aria-label="Language / ಭಾಷೆ"
          title="English / ಕನ್ನಡ"
        >
          <button
            type="button"
            className={`segmented-btn ${lang === 'en' ? 'is-active' : ''}`}
            aria-pressed={lang === 'en'}
            onClick={() => setLang('en')}
          >
            {t('topbar.langEn')}
          </button>
          <button
            type="button"
            className={`segmented-btn ${lang === 'kn' ? 'is-active' : ''}`}
            aria-pressed={lang === 'kn'}
            onClick={() => setLang('kn')}
          >
            {t('topbar.langKn')}
          </button>
        </div>

        <div className="bandwidth-control">
          <span id="low-bandwidth-label" className="bandwidth-label">
            {t('topbar.lowBandwidth')}
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={lowBandwidth}
            aria-labelledby="low-bandwidth-label"
            className="switch-btn"
            onClick={() => setLowBandwidth((prev) => !prev)}
          >
            <span className="switch-thumb" aria-hidden="true" />
          </button>
        </div>
      </div>
    </header>
  );
}
