import { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AlertBanner } from './components/AlertBanner';
import { MobileNav } from './components/MobileNav';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { AppProvider, useApp } from './context/AppContext';
import { AuthProvider } from './context/AuthContext';
import { AuthCallback } from './views/Auth/AuthCallback';
import { SignIn } from './views/Auth/SignIn';
import { SignUp } from './views/Auth/SignUp';
import { DiseaseScreening } from './views/DiseaseScreening';
import { DistrictOverview } from './views/DistrictOverview';
import { FieldLog } from './views/FieldLog';
import { MarketLedger } from './views/MarketLedger';
import { PlotAdvisory } from './views/PlotAdvisory';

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
    location.pathname !== '/advisory';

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
            <Route path="/signin" element={<SignIn />} />
            <Route path="/signup" element={<SignUp />} />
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
          <WorkbenchShell />
        </AuthProvider>
      </AppProvider>
    </BrowserRouter>
  );
}

export default App;
