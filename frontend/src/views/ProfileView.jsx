import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, LogOut, Mic, User } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { useVoice } from '../context/VoiceContext';

export function ProfileView() {
  const { lang, setLang, lowBandwidth, setLowBandwidth, taluksList, selectedTalukRecord, setActiveTaluk } =
    useApp();
  const { user, accountProfile, updateProfile, signOut } = useAuth();
  const { startListening } = useVoice();
  const isKn = lang === 'kn';

  const [fullName, setFullName] = useState(
    accountProfile?.full_name || user?.user_metadata?.full_name || ''
  );
  const [talukId, setTalukId] = useState(
    accountProfile?.default_taluk_id || selectedTalukRecord.id || 'gadag'
  );
  const [phone, setPhone] = useState(accountProfile?.phone || '');
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (accountProfile) {
      setFullName(accountProfile.full_name || '');
      if (accountProfile.default_taluk_id) setTalukId(accountProfile.default_taluk_id);
      setPhone(accountProfile.phone || '');
    }
  }, [accountProfile]);

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    setSavedMsg('');
    setErrorMsg('');
    try {
      const { error } = await updateProfile({
        full_name: fullName.trim() || 'Farmer',
        default_taluk_id: talukId,
        preferred_lang: lang,
        phone: phone.trim() || null,
      });
      if (error) {
        setErrorMsg(error.message || (isKn ? 'ಉಳಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ' : 'Could not save profile'));
      } else {
        setActiveTaluk(talukId);
        setSavedMsg(isKn ? 'ಪ್ರೊಫೈಲ್ ಉಳಿಸಲಾಗಿದೆ' : 'Profile saved successfully');
      }
    } catch (err) {
      setErrorMsg(err?.message || 'Error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="kk-home-stack">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <Link
          to="/app/overview"
          className="btn-secondary"
          style={{ minHeight: 42, padding: '6px 12px', fontSize: 13 }}
        >
          <ArrowLeft size={16} aria-hidden="true" />
          <span>{isKn ? 'ಮುಖಪುಟ' : 'Back to Home'}</span>
        </Link>
        <span style={{ fontWeight: 700, fontSize: 15 }}>
          {isKn ? 'ರೈತ ಪ್ರೊಫೈಲ್ ಮತ್ತು ಸೆಟ್ಟಿಂಗ್ಸ್' : 'Farmer Profile & Settings'}
        </span>
      </div>

      <section className="section-card">
        <div className="section-card-header" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span
            style={{
              width: 44,
              height: 44,
              borderRadius: '50%',
              backgroundColor: 'var(--soft-mint)',
              color: 'var(--primary-green)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <User size={22} aria-hidden="true" />
          </span>
          <div>
            <h2 className="section-card-title">{fullName || (isKn ? 'ರೈತ ಖಾತೆ' : 'Farmer Account')}</h2>
            <div className="section-card-sub">{user?.email || 'KadaleKendra'}</div>
          </div>
        </div>

        <form onSubmit={handleSave} className="section-card-body" style={{ padding: 16, display: 'grid', gap: 14 }}>
          {savedMsg && (
            <div
              style={{
                backgroundColor: 'var(--soft-mint)',
                color: 'var(--primary-green)',
                padding: '10px 12px',
                borderRadius: 10,
                fontSize: 13.5,
                fontWeight: 600,
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <CheckCircle2 size={18} aria-hidden="true" />
              <span>{savedMsg}</span>
            </div>
          )}

          {errorMsg && (
            <div
              style={{
                backgroundColor: 'var(--alert-red-bg)',
                color: 'var(--alert-red)',
                padding: '10px 12px',
                borderRadius: 10,
                fontSize: 13.5,
                fontWeight: 600,
              }}
            >
              {errorMsg}
            </div>
          )}

          <div>
            <label htmlFor="profile-name" style={{ display: 'block', fontWeight: 600, marginBottom: 6 }}>
              {isKn ? 'ರೈತರ ಹೆಸರು' : 'Farmer Name'}
            </label>
            <input
              id="profile-name"
              type="text"
              className="form-control"
              style={{ width: '100%' }}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
            />
          </div>

          <div>
            <label htmlFor="profile-taluk" style={{ display: 'block', fontWeight: 600, marginBottom: 6 }}>
              {isKn ? 'ತಾಲೂಕು ಆಯ್ಕೆ' : 'Default Gadag Taluk'}
            </label>
            <select
              id="profile-taluk"
              className="form-control"
              style={{ width: '100%' }}
              value={talukId}
              onChange={(e) => setTalukId(e.target.value)}
            >
              {taluksList.map((tk) => (
                <option key={tk.id} value={tk.id}>
                  {isKn ? tk.name_kn : tk.name_en}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="profile-phone" style={{ display: 'block', fontWeight: 600, marginBottom: 6 }}>
              {isKn ? 'ಮೊಬೈಲ್ ಸಂಖ್ಯೆ (ಐಚ್ಛಿಕ)' : 'Mobile Number (Optional)'}
            </label>
            <input
              id="profile-phone"
              type="tel"
              className="form-control"
              style={{ width: '100%' }}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91"
            />
          </div>

          <button type="submit" className="btn-primary" disabled={saving}>
            {saving ? (isKn ? 'ಉಳಿಸಲಾಗುತ್ತಿದೆ...' : 'Saving...') : isKn ? 'ಬದಲಾವಣೆ ಉಳಿಸಿ' : 'Save Profile'}
          </button>
        </form>
      </section>

      <section className="section-card">
        <div className="section-card-header">
          <h3 className="section-card-title">{isKn ? 'ಅಪ್ಲಿಕೇಶನ್ ಸೆಟ್ಟಿಂಗ್ಸ್' : 'App Preferences'}</h3>
        </div>
        <div className="section-card-body" style={{ padding: 16, display: 'grid', gap: 12 }}>
          <div className="kk-sheet-control-row">
            <span className="kk-sheet-control-label">{isKn ? 'ಭಾಷೆ / Language' : 'Language / ಭಾಷೆ'}</span>
            <div className="segmented-control">
              <button
                type="button"
                className={`segmented-btn ${lang === 'en' ? 'is-active' : ''}`}
                onClick={() => setLang('en')}
              >
                English
              </button>
              <button
                type="button"
                className={`segmented-btn ${lang === 'kn' ? 'is-active' : ''}`}
                onClick={() => setLang('kn')}
              >
                ಕನ್ನಡ
              </button>
            </div>
          </div>

          <div className="kk-sheet-control-row">
            <span id="profile-bw-label" className="kk-sheet-control-label">
              {isKn ? 'ಕಡಿಮೆ ಡೇಟಾ ಮೋಡ್' : 'Low-Bandwidth Mode'}
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={lowBandwidth}
              aria-labelledby="profile-bw-label"
              className="switch-btn"
              onClick={() => setLowBandwidth((p) => !p)}
            >
              <span className="switch-thumb" aria-hidden="true" />
            </button>
          </div>

          <div className="kk-sheet-control-row">
            <span className="kk-sheet-control-label">{isKn ? 'ಧ್ವನಿ ಸಹಾಯಕ' : 'Voice Accessibility'}</span>
            <button type="button" className="btn-secondary" onClick={startListening}>
              <Mic size={16} aria-hidden="true" />
              <span>{isKn ? 'ಮಾತನಾಡಿ' : 'Start Voice'}</span>
            </button>
          </div>

          <button
            type="button"
            className="btn-secondary"
            style={{ color: 'var(--alert-red)', borderColor: '#F3C7C7' }}
            onClick={signOut}
          >
            <LogOut size={17} aria-hidden="true" />
            <span>{isKn ? 'ಲಾಗ್ ಔಟ್' : 'Sign Out'}</span>
          </button>
        </div>
      </section>
    </div>
  );
}
