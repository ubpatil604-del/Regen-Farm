import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AlertBanner } from '../../components/AlertBanner';
import { GoogleAuthButton } from '../../components/GoogleAuthButton';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';

export function SignIn() {
  const { t } = useApp();
  const { signInWithEmail, signInWithGoogle, isSupabaseAuthConfigured } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const redirectTarget =
    (location.state && typeof location.state.from === 'string' && location.state.from) ||
    '/advisory';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  async function handleEmailSignIn(event) {
    event.preventDefault();
    setErrorMsg('');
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
  }

  async function handleGoogleClick() {
    setErrorMsg('');
    setGoogleLoading(true);
    try {
      const { error } = await signInWithGoogle(redirectTarget);
      if (error) {
        setErrorMsg(error.message || t('auth.googleInitFailed'));
        setGoogleLoading(false);
      }
    } catch (err) {
      setErrorMsg(err?.message || t('auth.googleInitFailed'));
      setGoogleLoading(false);
    }
  }

  return (
    <div className="auth-page-wrap">
      <section className="auth-card" aria-labelledby="signin-heading">
        <div className="auth-card-header">
          <div className="sidebar-brand-code">{t('app.code')}</div>
          <h2 id="signin-heading" className="view-title" style={{ marginTop: 4 }}>
            {t('auth.signInTitle')}
          </h2>
          <p className="view-meta-line" style={{ marginTop: 4 }}>
            {t('auth.signInSubtitle')}
          </p>
        </div>

        <div className="auth-card-body">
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

          <GoogleAuthButton
            loading={googleLoading}
            disabled={submitting || !isSupabaseAuthConfigured}
            onClick={handleGoogleClick}
          />

          <div className="auth-divider" role="separator">
            <span>{t('auth.orContinueWithEmail')}</span>
          </div>

          <form className="auth-form" onSubmit={handleEmailSignIn} noValidate>
            <div className="form-field">
              <label htmlFor="signin-email" className="form-label">
                <span>{t('auth.emailLabel')}</span>
              </label>
              <input
                id="signin-email"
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
              <label htmlFor="signin-password" className="form-label">
                <span>{t('auth.passwordLabel')}</span>
              </label>
              <input
                id="signin-password"
                type="password"
                autoComplete="current-password"
                className="form-input"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>

            <button
              type="submit"
              className="primary-btn"
              style={{ width: '100%' }}
              disabled={submitting || googleLoading || !isSupabaseAuthConfigured}
            >
              {submitting ? t('auth.signingInBtn') : t('auth.signInBtn')}
            </button>
          </form>

          <div className="auth-footer-links">
            <span>
              {t('auth.noAccountPrompt')}{' '}
              <Link to="/signup" className="auth-inline-link">
                {t('auth.goToSignUp')}
              </Link>
            </span>
            <Link to="/" className="auth-inline-link">
              {t('auth.continueGuest')}
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
