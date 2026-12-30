import { useEffect, useState } from 'react';
import { ArrowLeftRight, Eye, EyeOff, Lock } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AlertBanner } from '../../components/AlertBanner';
import { GoogleAuthButton } from '../../components/GoogleAuthButton';
import { FarmerFieldIllustration } from '../../components/illustrations/AgriIllustrations';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../lib/supabase';

export function AuthPortal({ initialMode = 'signin' }) {
  const { lang, taluksList, selectedTalukRecord, t } = useApp();
  const { signInWithEmail, signUpWithEmail, signInWithGoogle, isSupabaseAuthConfigured } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [mode, setMode] = useState(initialMode === 'signup' ? 'signup' : 'signin');

  useEffect(() => {
    setMode(initialMode === 'signup' ? 'signup' : 'signin');
  }, [initialMode]);

  const redirectTarget =
    (location.state &&
      typeof location.state.from === 'string' &&
      location.state.from !== '/' &&
      location.state.from) ||
    '/app/overview';

  // Shared credentials (kept smoothly across Sign In <-> Register swaps)
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Registration-only fields
  const [fullName, setFullName] = useState('');
  const [defaultTalukId, setDefaultTalukId] = useState(selectedTalukRecord.id || 'gadag');
  const [phone, setPhone] = useState('');
  const [preferredLang, setPreferredLang] = useState(lang || 'en');

  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [noticeMsg, setNoticeMsg] = useState('');

  async function handleForgotPassword() {
    setErrorMsg('');
    setNoticeMsg('');
    if (!email.trim()) {
      setErrorMsg(
        lang === 'kn'
          ? 'ಪಾಸ್‌ವರ್ಡ್ ಮರುಹೊಂದಿಸಲು ದಯವಿಟ್ಟು ನಿಮ್ಮ ಇಮೇಲ್ ನಮೂದಿಸಿ.'
          : 'Please enter your email address above to reset your password.'
      );
      return;
    }
    if (!supabase) {
      setErrorMsg('Authentication is not configured.');
      return;
    }
    setResetBusy(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/auth/callback`,
      });
      if (error) {
        setErrorMsg(error.message);
      } else {
        setNoticeMsg(
          lang === 'kn'
            ? 'ಪಾಸ್‌ವರ್ಡ್ ಮರುಹೊಂದಿಸುವ ಲಿಂಕ್ ಅನ್ನು ನಿಮ್ಮ ಇಮೇಲ್‌ಗೆ ಕಳುಹಿಸಲಾಗಿದೆ.'
            : 'Password reset link sent to your email inbox.'
        );
      }
    } catch (err) {
      setErrorMsg(err?.message || 'Could not send reset email.');
    } finally {
      setResetBusy(false);
    }
  }

  function handleSwapMode(nextMode) {
    if (nextMode === mode) return;
    setMode(nextMode);
    setErrorMsg('');
    setNoticeMsg('');
    setPassword('');
    navigate(nextMode === 'signup' ? '/signup' : '/signin', {
      replace: true,
      state: location.state,
    });
  }

  async function handleGoogleClick() {
    setErrorMsg('');
    setNoticeMsg('');
    setGoogleLoading(true);
    try {
      const { error } = await signInWithGoogle(redirectTarget);
      if (error) {
        if (error.code === 'google_provider_disabled') {
          setErrorMsg(t('auth.googleProviderDisabled', { ref: error.projectRef || 'scjqyxxfhwvvckkotivy' }));
        } else {
          setErrorMsg(error.message || t('auth.googleInitFailed'));
        }
        setGoogleLoading(false);
      }
    } catch (err) {
      setErrorMsg(err?.message || t('auth.googleInitFailed'));
      setGoogleLoading(false);
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setErrorMsg('');
    setNoticeMsg('');

    if (mode === 'signin') {
      if (!email.trim() || !password) {
        setErrorMsg(t('auth.missingCredentials'));
        return;
      }
      setSubmitting(true);
      try {
        const { error } = await signInWithEmail({ email, password });
        if (error) {
          setErrorMsg(error.message || t('auth.signInFailed'));
          return;
        }
        navigate(redirectTarget, { replace: true });
      } catch (err) {
        setErrorMsg(err?.message || t('auth.signInFailed'));
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Register mode
    if (!fullName.trim() || !email.trim() || password.length < 6) {
      setErrorMsg(t('auth.signUpValidation'));
      return;
    }

    setSubmitting(true);
    try {
      const { data, error } = await signUpWithEmail({
        email,
        password,
        fullName,
        defaultTalukId,
        phone,
        preferredLang,
      });
      if (error) {
        setErrorMsg(error.message || t('auth.signUpFailed'));
        return;
      }
      if (data?.session) {
        navigate(redirectTarget, { replace: true });
      } else {
        setNoticeMsg(t('auth.confirmEmailNotice'));
      }
    } catch (err) {
      setErrorMsg(err?.message || t('auth.signUpFailed'));
    } finally {
      setSubmitting(false);
    }
  }

  const isSignUp = mode === 'signup';

  return (
    <div className="auth-page-wrap">
      <section className="auth-card" aria-labelledby="auth-portal-heading">
        <div className="auth-card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <div>
            <div className="auth-card-top-row">
              <span className="sidebar-brand-code" style={{ color: 'var(--forest-green)' }}>
                {lang === 'kn' ? 'ಕಡಲೆ ಕೇಂದ್ರ · ಗದಗ' : 'KadaleKendra · Gadag'}
              </span>
              <span className="auth-mandatory-tag">
                <Lock size={11} strokeWidth={2} aria-hidden="true" />
                <span>{t('auth.mandatoryBadge')}</span>
              </span>
            </div>
            <h2 id="auth-portal-heading" className="view-title" style={{ marginTop: 6 }}>
              {isSignUp ? t('auth.signUpTitle') : t('auth.signInTitle')}
            </h2>
            <p className="view-meta-line" style={{ marginTop: 4 }}>
              {isSignUp ? t('auth.signUpSubtitle') : t('auth.signInSubtitle')}
            </p>
          </div>
          <FarmerFieldIllustration size={74} />
        </div>

        {/* Interactive Swap Switcher Tabs (Sign In <-> Register) */}
        <div className="auth-swap-bar" role="tablist" aria-label="Sign In or Register">
          <button
            type="button"
            role="tab"
            aria-selected={!isSignUp}
            className={`auth-swap-tab ${!isSignUp ? 'is-active' : ''}`}
            onClick={() => handleSwapMode('signin')}
          >
            {t('auth.tabSignIn')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={isSignUp}
            className={`auth-swap-tab ${isSignUp ? 'is-active' : ''}`}
            onClick={() => handleSwapMode('signup')}
          >
            {t('auth.tabRegister')}
          </button>
        </div>

        <div className="auth-card-body">
          <p className="auth-mandatory-note">{t('auth.mandatoryNote')}</p>

          {!isSupabaseAuthConfigured && (
            <AlertBanner
              severity="warn"
              title={t('auth.notConfiguredTitle')}
              message={t('auth.notConfiguredBody')}
            />
          )}

          {errorMsg && (
            <AlertBanner
              severity="alert"
              title={t('auth.errorTitle')}
              message={errorMsg}
              dismissLabel={t('alerts.dismiss')}
              onDismiss={() => setErrorMsg('')}
            />
          )}

          {noticeMsg && (
            <AlertBanner
              severity="info"
              title={t('auth.confirmEmailTitle')}
              message={noticeMsg}
            />
          )}

          <GoogleAuthButton
            loading={googleLoading}
            disabled={submitting || !isSupabaseAuthConfigured}
            onClick={handleGoogleClick}
          />

          <div className="auth-divider" role="separator">
            <span>{t('auth.orContinueWithEmail')}</span>
          </div>

          <form
            key={mode}
            className="auth-form auth-form--swap-enter"
            onSubmit={handleSubmit}
            noValidate
          >
            {isSignUp && (
              <div className="form-field">
                <label htmlFor="auth-fullname" className="form-label">
                  <span>{t('auth.fullNameLabel')}</span>
                </label>
                <input
                  id="auth-fullname"
                  type="text"
                  autoComplete="name"
                  className="form-input"
                  placeholder={t('advisory.farmerPlaceholder')}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                />
              </div>
            )}

            <div className="form-field">
              <label htmlFor="auth-email" className="form-label">
                <span>{t('auth.emailLabel')}</span>
              </label>
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                className="form-input"
                placeholder={t('auth.emailPlaceholder')}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div className="form-field">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label htmlFor="auth-password" className="form-label">
                  <span>{t('auth.passwordLabel')}</span>
                </label>
                {!isSignUp && (
                  <button
                    type="button"
                    onClick={handleForgotPassword}
                    disabled={resetBusy}
                    style={{
                      border: 'none',
                      background: 'transparent',
                      color: 'var(--primary-green)',
                      fontWeight: 600,
                      fontSize: 12.5,
                      cursor: 'pointer',
                    }}
                  >
                    {resetBusy
                      ? 'Sending...'
                      : lang === 'kn'
                      ? 'ಪಾಸ್‌ವರ್ಡ್ ಮರೆತಿರುವಿರಾ?'
                      : 'Forgot password?'}
                  </button>
                )}
              </div>
              <div style={{ position: 'relative' }}>
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={isSignUp ? 'new-password' : 'current-password'}
                  className="form-input"
                  style={{ width: '100%', paddingRight: 44 }}
                  placeholder={isSignUp ? t('auth.passwordMinHint') : '••••••••'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  style={{
                    position: 'absolute',
                    right: 8,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    border: 'none',
                    background: 'transparent',
                    color: 'var(--ink-secondary)',
                    cursor: 'pointer',
                    padding: 6,
                  }}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            {isSignUp && (
              <>
                <div className="form-field">
                  <label htmlFor="auth-taluk" className="form-label">
                    <span>{t('auth.defaultTalukLabel')}</span>
                  </label>
                  <select
                    id="auth-taluk"
                    className="form-select"
                    value={defaultTalukId}
                    onChange={(e) => setDefaultTalukId(e.target.value)}
                  >
                    {taluksList.map((tk) => (
                      <option key={tk.id} value={tk.id}>
                        {lang === 'kn' ? tk.name_kn : tk.name_en}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-field">
                  <label htmlFor="auth-phone" className="form-label">
                    <span>{t('auth.phoneOptionalLabel')}</span>
                  </label>
                  <input
                    id="auth-phone"
                    type="tel"
                    autoComplete="tel"
                    className="form-input mono-num"
                    placeholder="+91 9XXXXXXXXX"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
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
              </>
            )}

            <button
              type="submit"
              className="primary-btn"
              style={{ width: '100%' }}
              disabled={submitting || googleLoading || !isSupabaseAuthConfigured}
            >
              {isSignUp
                ? submitting
                  ? t('auth.signingUpBtn')
                  : t('auth.signUpBtn')
                : submitting
                  ? t('auth.signingInBtn')
                  : t('auth.signInBtn')}
            </button>
          </form>

          <div className="auth-swap-footer">
            <span>{isSignUp ? t('auth.haveAccountPrompt') : t('auth.noAccountPrompt')}</span>
            <button
              type="button"
              className="auth-swap-footer-btn"
              onClick={() => handleSwapMode(isSignUp ? 'signin' : 'signup')}
            >
              <ArrowLeftRight size={13} aria-hidden="true" />
              <span>{isSignUp ? t('auth.swapToSignIn') : t('auth.swapToRegister')}</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
