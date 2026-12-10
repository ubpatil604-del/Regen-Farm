import { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AlertBanner } from './components/AlertBanner';
import { MobileNav } from './components/MobileNav';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { AppProvider, useApp } from './context/AppContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AuthCallback } from './views/Auth/AuthCallback';
import { SignIn } from './views/Auth/SignIn';
import { SignUp } from './views/Auth/SignUp';
import { DiseaseScreening } from './views/DiseaseScreening';
import { DistrictOverview } from './views/DistrictOverview';
import { FieldLog } from './views/FieldLog';
import { MarketLedger } from './views/MarketLedger';
import { PlotAdvisory } from './views/PlotAdvisory';

function AuthGateHeader() {
  const { lang, setLang, lowBandwidth, setLowBandwidth, t } = useApp();

  return (
    <header className="workbench-topbar auth-public-topbar">
      <div className="topbar-left">
        <div>
          <div className="sidebar-brand-code">{t('app.code')}</div>
          <div style={{ fontSize: '13.5px', fontWeight: 600, color: 'var(--ink-primary)' }}>
            {t('app.title')}
          </div>
        </div>
      </div>

      <div className="topbar-controls">
        <div className="segmented-control" role="group" aria-label="Language / ಭಾಷೆ">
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
          <span id="auth-low-bw-label" className="bandwidth-label">
            {t('topbar.lowBandwidth')}
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={lowBandwidth}
            aria-labelledby="auth-low-bw-label"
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

function MandatoryAuthRouter() {
  const { isAuthenticated, authLoading, accountProfile } = useAuth();
  const { t } = useApp();
  const location = useLocation();

  if (authLoading) {
    return (
      <div className="auth-gate-shell">
        <AuthGateHeader />
        <main className="auth-page-wrap">
          <section className="auth-card" aria-live="polite">
            <div className="auth-card-body" style={{ padding: '24px 20px' }}>
              <p className="dossier-text" style={{ fontWeight: 600 }}>
                {t('auth.sessionChecking')}
              </p>
              <p className="field-hint" style={{ marginTop: 6 }}>
                {t('auth.mandatoryNote')}
              </p>
            </div>
          </section>
        </main>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="auth-gate-shell">
        <AuthGateHeader />
        <main className="workbench-content">
          <Routes>
            <Route path="/signin" element={<SignIn />} />
            <Route path="/signup" element={<SignUp />} />
            <Route path="/auth/callback" element={<AuthCallback />} />
            <Route
              path="*"
              element={
                <Navigate
                  to="/signin"
                  state={{ from: `${location.pathname}${location.search}` }}
                  replace
                />
              }
            />
          </Routes>
        </main>
      </div>
    );
  }

  // Ensure first-time Google OAuth users select their Gadag Taluk before entering workbench
  if (
    accountProfile &&
    accountProfile.onboarding_completed === false &&
    location.pathname !== '/auth/callback'
  ) {
    return <Navigate to="/auth/callback" replace />;
  }

  return <WorkbenchShell />;
}

function WorkbenchShell() {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [apiAlertDismissed, setApiAlertDismissed] = useState(false);
  const location = useLocation();

  const {
    lang,
    selectedTalukRecord,
    isCalcareousRisk,
    apiError,
    refreshOverview,
    t,
  } = useApp();

  useEffect(() => {
    setDrawerOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (apiError) {
      setApiAlertDismissed(false);
    }
  }, [apiError]);

  const activeTalukLabel =
    lang === 'kn' ? selectedTalukRecord.name_kn : selectedTalukRecord.name_en;

  // DistrictOverview and PlotAdvisory render tailored contextual calcareous banners directly.
  const showGlobalCalcareousBanner =
    isCalcareousRisk &&
    location.pathname !== '/' &&
    location.pathname !== '/advisory' &&
    location.pathname !== '/auth/callback';

  return (
    <div className="workbench-shell">
      <Sidebar isOpen={drawerOpen} onClose={() => setDrawerOpen(false)} />

      <div className="workbench-main">
        <TopBar drawerOpen={drawerOpen} onOpenMenu={() => setDrawerOpen(true)} />

        <main className="workbench-content">
          {showGlobalCalcareousBanner && (
            <AlertBanner
              severity="alert"
              title={t('alerts.calcareousTitle', {
                ph: Number(selectedTalukRecord.default_ph).toFixed(1),
              })}
              message={t('alerts.calcareousBody', {
                taluk: activeTalukLabel,
              })}
            />
          )}

          {apiError && !apiAlertDismissed && (
            <AlertBanner
              severity="warn"
              title={t('alerts.apiTitle')}
              message={t('alerts.apiBody', {
                baseUrl: apiError.baseUrl,
                detail: apiError.detail,
              })}
              actionLabel={t('alerts.retry')}
              onAction={refreshOverview}
              dismissLabel={t('alerts.dismiss')}
              onDismiss={() => setApiAlertDismissed(true)}
            />
          )}

          <Routes>
            <Route path="/" element={<DistrictOverview />} />
            <Route path="/advisory" element={<PlotAdvisory />} />
            <Route path="/disease" element={<DiseaseScreening />} />
            <Route path="/market" element={<MarketLedger />} />
            <Route path="/logs" element={<FieldLog />} />
            <Route path="/signin" element={<Navigate to="/" replace />} />
            <Route path="/signup" element={<Navigate to="/" replace />} />
            <Route path="/auth/callback" element={<AuthCallback />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </div>

      <MobileNav />
    </div>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <AppProvider>
        <AuthProvider>
          <MandatoryAuthRouter />
        </AuthProvider>
      </AppProvider>
    </BrowserRouter>
  );
}

export default App;
