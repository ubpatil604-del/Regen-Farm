import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertBanner } from '../../components/AlertBanner';
import { GoogleAuthButton } from '../../components/GoogleAuthButton';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';

export function SignUp() {
  const { lang, taluksList, selectedTalukRecord, t } = useApp();
  const { signUpWithEmail, signInWithGoogle, isSupabaseAuthConfigured } = useAuth();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [defaultTalukId, setDefaultTalukId] = useState(selectedTalukRecord.id || 'gadag');
  const [phone, setPhone] = useState('');
  const [preferredLang, setPreferredLang] = useState(lang || 'en');

  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [noticeMsg, setNoticeMsg] = useState('');

  async function handleEmailSignUp(event) {
    event.preventDefault();
    setErrorMsg('');
    setNoticeMsg('');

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
        navigate('/advisory', { replace: true });
      } else {
        setNoticeMsg(t('auth.confirmEmailNotice'));
      }
    } catch (err) {
      setErrorMsg(err?.message || t('auth.signUpFailed'));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleGoogleClick() {
    setErrorMsg('');
    setNoticeMsg('');
    setGoogleLoading(true);
    try {
      const { error } = await signInWithGoogle('/advisory');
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
      <section className="auth-card" aria-labelledby="signup-heading">
        <div className="auth-card-header">
          <div className="sidebar-brand-code">{t('app.code')}</div>
          <h2 id="signup-heading" className="view-title" style={{ marginTop: 4 }}>
            {t('auth.signUpTitle')}
          </h2>
          <p className="view-meta-line" style={{ marginTop: 4 }}>
            {t('auth.signUpSubtitle')}
          </p>
        </div>

        <div className="auth-card-body">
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

          <form className="auth-form" onSubmit={handleEmailSignUp} noValidate>
            <div className="form-field">
              <label htmlFor="signup-name" className="form-label">
                <span>{t('auth.fullNameLabel')}</span>
              </label>
              <input
                id="signup-name"
                type="text"
                autoComplete="name"
                className="form-input"
                placeholder={t('advisory.farmerPlaceholder')}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
              />
            </div>

            <div className="form-field">
              <label htmlFor="signup-email" className="form-label">
                <span>{t('auth.emailLabel')}</span>
              </label>
              <input
                id="signup-email"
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
              <label htmlFor="signup-password" className="form-label">
                <span>{t('auth.passwordLabel')}</span>
              </label>
              <input
                id="signup-password"
                type="password"
                autoComplete="new-password"
                className="form-input"
                placeholder={t('auth.passwordMinHint')}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>

            <div className="form-field">
              <label htmlFor="signup-taluk" className="form-label">
                <span>{t('auth.defaultTalukLabel')}</span>
              </label>
              <select
                id="signup-taluk"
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
              <label htmlFor="signup-phone" className="form-label">
                <span>{t('auth.phoneOptionalLabel')}</span>
              </label>
              <input
                id="signup-phone"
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
                  className={preferredLang === 'en' ? 'is-active' : ''}
                  onClick={() => setPreferredLang('en')}
                >
                  English
                </button>
                <button
                  type="button"
                  className={preferredLang === 'kn' ? 'is-active' : ''}
                  onClick={() => setPreferredLang('kn')}
                >
                  ಕನ್ನಡ
                </button>
              </div>
            </div>

            <button
              type="submit"
              className="primary-btn"
              style={{ width: '100%' }}
              disabled={submitting || googleLoading || !isSupabaseAuthConfigured}
            >
              {submitting ? t('auth.signingUpBtn') : t('auth.signUpBtn')}
            </button>
          </form>

          <div className="auth-footer-links">
            <span>
              {t('auth.haveAccountPrompt')}{' '}
              <Link to="/signin" className="auth-inline-link">
                {t('auth.goToSignIn')}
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
