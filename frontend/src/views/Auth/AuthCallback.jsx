import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertBanner } from '../../components/AlertBanner';
import { useApp } from '../../context/AppContext';
import {
  clearSavedPostAuthRedirect,
  getSavedPostAuthRedirect,
  useAuth,
} from '../../context/AuthContext';
import { supabase } from '../../lib/supabase';

function readOAuthErrorDescription() {
  const searchParams = new URLSearchParams(window.location.search);
  const hashStr = window.location.hash.startsWith('#')
    ? window.location.hash.slice(1)
    : window.location.hash;
  const hashParams = new URLSearchParams(hashStr);
  return (
    searchParams.get('error_description') ||
    hashParams.get('error_description') ||
    searchParams.get('error') ||
    hashParams.get('error') ||
    ''
  );
}

export function AuthCallback() {
  const { lang, taluksList, selectedTalukRecord, t } = useApp();
  const { refreshAccountProfile, updateProfile } = useAuth();
  const navigate = useNavigate();

  const [status, setStatus] = useState('verifying'); // 'verifying' | 'needs_onboarding' | 'error'
  const [errorMsg, setErrorMsg] = useState('');
  const [activeToken, setActiveToken] = useState('');

  const [talukId, setTalukId] = useState(selectedTalukRecord.id || 'gadag');
  const [preferredLang, setPreferredLang] = useState(lang || 'en');
  const [phone, setPhone] = useState('');
  const [savingOnboarding, setSavingOnboarding] = useState(false);

  useEffect(() => {
    let active = true;

    async function completeCallback() {
      const oauthErr = readOAuthErrorDescription();
      if (oauthErr) {
        if (active) {
          setErrorMsg(decodeURIComponent(oauthErr.replace(/\+/g, ' ')));
          setStatus('error');
        }
        return;
      }

      if (!supabase) {
        if (active) {
          setErrorMsg(t('auth.notConfiguredBody'));
          setStatus('error');
        }
        return;
      }

      try {
        let sessionData = (await supabase.auth.getSession()).data?.session || null;
        const code = new URLSearchParams(window.location.search).get('code');

        if (!sessionData && code) {
          const { data: exchanged, error: exchangeErr } =
            await supabase.auth.exchangeCodeForSession(code);
          if (exchangeErr) {
            // Re-check getSession in case detectSessionInUrl already completed in parallel
            sessionData = (await supabase.auth.getSession()).data?.session || null;
            if (!sessionData) {
              if (active) {
                setErrorMsg(exchangeErr.message || t('auth.callbackExchangeFailed'));
                setStatus('error');
              }
              return;
            }
          } else {
            sessionData = exchanged?.session || null;
          }
        }

        if (!sessionData?.access_token) {
          if (active) {
            setErrorMsg(t('auth.callbackNoSession'));
            setStatus('error');
          }
          return;
        }

        if (active) {
          setActiveToken(sessionData.access_token);
        }

        const profile = await refreshAccountProfile(sessionData.access_token);
        if (!active) return;

        if (!profile || profile.onboarding_completed === false) {
          if (profile?.preferred_lang === 'en' || profile?.preferred_lang === 'kn') {
            setPreferredLang(profile.preferred_lang);
          }
          if (profile?.default_taluk_id) {
            setTalukId(profile.default_taluk_id);
          }
          if (profile?.phone) {
            setPhone(profile.phone);
          }
          setStatus('needs_onboarding');
          return;
        }

        const target = getSavedPostAuthRedirect('/app/overview');
        clearSavedPostAuthRedirect();
        navigate(target, { replace: true });
      } catch (err) {
        if (active) {
          setErrorMsg(err?.message || t('auth.callbackExchangeFailed'));
          setStatus('error');
        }
      }
    }

    completeCallback();
    return () => {
      active = false;
    };
  }, [navigate, refreshAccountProfile]);

  async function handleSaveOnboarding(event) {
    event.preventDefault();
    setErrorMsg('');
    setSavingOnboarding(true);
    try {
      await updateProfile(
        {
          default_taluk_id: talukId,
          preferred_lang: preferredLang,
          phone: phone.trim() || null,
        },
        activeToken || null
      );
      const target = getSavedPostAuthRedirect('/app/overview');
      clearSavedPostAuthRedirect();
      navigate(target, { replace: true });
    } catch (err) {
      setErrorMsg(err?.message || t('auth.onboardingSaveFailed'));
    } finally {
      setSavingOnboarding(false);
    }
  }

  if (status === 'error') {
    return (
      <div className="auth-page-wrap">
        <section className="auth-card" aria-labelledby="callback-error-heading">
          <div className="auth-card-header">
            <h2 id="callback-error-heading" className="view-title">
              {t('auth.callbackErrorTitle')}
            </h2>
          </div>
          <div className="auth-card-body">
            <AlertBanner
              severity="alert"
              title={t('auth.errorTitle')}
              message={errorMsg}
            />
            <div style={{ marginTop: 8 }}>
              <Link to="/signin" className="secondary-btn" style={{ width: '100%', justifyContent: 'center' }}>
                {t('auth.backToSignIn')}
              </Link>
            </div>
          </div>
        </section>
      </div>
    );
  }

  if (status === 'needs_onboarding') {
    return (
      <div className="auth-page-wrap">
        <section className="auth-card" aria-labelledby="onboarding-heading">
          <div className="auth-card-header">
            <div className="sidebar-brand-code">{t('app.code')}</div>
            <h2 id="onboarding-heading" className="view-title" style={{ marginTop: 4 }}>
              {t('auth.onboardingTitle')}
            </h2>
            <p className="view-meta-line" style={{ marginTop: 4 }}>
              {t('auth.onboardingSubtitle')}
            </p>
          </div>

          <div className="auth-card-body">
            {errorMsg && (
              <AlertBanner
                severity="alert"
                title={t('auth.errorTitle')}
                message={errorMsg}
              />
            )}

            <form className="auth-form" onSubmit={handleSaveOnboarding} noValidate>
              <div className="form-field">
                <label htmlFor="onboard-taluk" className="form-label">
                  <span>{t('auth.defaultTalukLabel')}</span>
                </label>
                <select
                  id="onboard-taluk"
                  className="form-select"
                  value={talukId}
                  onChange={(e) => setTalukId(e.target.value)}
                >
                  {taluksList.map((tk) => (
                    <option key={tk.id} value={tk.id}>
                      {lang === 'kn' ? tk.name_kn : tk.name_en}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-field">
                <span className="form-label">{t('auth.preferredLangLabel')}</span>
                <div className="segmented-control" role="group" aria-label={t('auth.preferredLangLabel')}>
                  <button
                    type="button"
                    className={`segmented-btn ${preferredLang === 'en' ? 'is-active' : ''}`}
                    onClick={() => setPreferredLang('en')}
                  >
                    English
                  </button>
                  <button
                    type="button"
                    className={`segmented-btn ${preferredLang === 'kn' ? 'is-active' : ''}`}
                    onClick={() => setPreferredLang('kn')}
                  >
                    ಕನ್ನಡ
                  </button>
                </div>
              </div>

              <div className="form-field">
                <label htmlFor="onboard-phone" className="form-label">
                  <span>{t('auth.phoneOptionalLabel')}</span>
                </label>
                <input
                  id="onboard-phone"
                  type="tel"
                  autoComplete="tel"
                  className="form-input mono-num"
                  placeholder="+91 9XXXXXXXXX"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </div>

              <button
                type="submit"
                className="primary-btn"
                style={{ width: '100%' }}
                disabled={savingOnboarding}
              >
                {savingOnboarding ? t('auth.savingOnboardingBtn') : t('auth.saveOnboardingBtn')}
              </button>
            </form>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="auth-page-wrap">
      <section className="auth-card" aria-live="polite">
        <div className="auth-card-body" style={{ padding: '24px 20px' }}>
          <p className="dossier-text" style={{ fontWeight: 600 }}>
            {t('auth.signingInStatus')}
          </p>
          <p className="field-hint" style={{ marginTop: 6 }}>
            {t('auth.callbackWaitNote')}
          </p>
        </div>
      </section>
    </div>
  );
}
