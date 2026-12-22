import { useState } from 'react';
import { Phone } from 'lucide-react';
import { postChatEscalate } from '../../api/client';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';

export function ExpertHelpCard({
  conversationId,
  topic,
  summaryText,
  helplines = [],
  onEscalated,
}) {
  const { lang, selectedTalukRecord, t } = useApp();
  const { session } = useAuth();
  const [phone, setPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [confirmStep, setConfirmStep] = useState(false);
  const [savedMessage, setSavedMessage] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [extraHelplines, setExtraHelplines] = useState(helplines);

  const isKn = lang === 'kn';

  async function handleConfirmSend() {
    if (!session?.access_token) return;
    setSubmitting(true);
    setErrorMsg('');
    try {
      const res = await postChatEscalate(
        {
          conversation_id: conversationId || null,
          taluk_id: selectedTalukRecord.id,
          topic: topic || 'general_doubt',
          summary: summaryText || 'Farmer requested KVK Hulkoti guidance.',
          farmer_phone: phone.trim() || null,
        },
        session.access_token
      );
      setSavedMessage(isKn ? res.message_kn : res.message_en);
      if (Array.isArray(res.helplines) && res.helplines.length > 0) {
        setExtraHelplines(res.helplines);
      }
      setConfirmStep(false);
      onEscalated?.(res);
    } catch (err) {
      setErrorMsg(err?.message || t('chat.escalateFailed'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="expert-help-card" aria-label={t('chat.expertTitle')}>
      <h3 className="expert-help-title">{t('chat.expertTitle')}</h3>
      <p className="expert-help-body">{t('chat.expertBody')}</p>

      {extraHelplines.length > 0 && (
        <div className="expert-helpline-list">
          {extraHelplines.map((line) => (
            <div key={line.phone} className="expert-helpline-row">
              <div>
                <div style={{ fontSize: '13px', fontWeight: 600, color: '#111827' }}>
                  {isKn ? line.label_kn : line.label_en}
                </div>
                <div style={{ fontSize: '12px', color: '#4B5563' }}>
                  {isKn ? line.note_kn : line.note_en}
                </div>
              </div>
              <a
                className="expert-helpline-link mono-num"
                href={`tel:${line.phone.replace(/[^\d+]/g, '')}`}
              >
                <Phone size={14} strokeWidth={1.9} style={{ marginRight: 6 }} aria-hidden="true" />
                {line.phone}
              </a>
            </div>
          ))}
        </div>
      )}

      {savedMessage ? (
        <div className="expert-saved-box" role="status" aria-live="polite">
          {savedMessage}
        </div>
      ) : confirmStep ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ fontSize: '13px', color: '#111827', fontWeight: 600 }}>
            {t('chat.confirmEscalatePrompt')}
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="expert-submit-btn"
              disabled={submitting}
              onClick={handleConfirmSend}
            >
              {submitting ? t('chat.sendingBtn') : t('voice.confirmYes')}
            </button>
            <button
              type="button"
              className="chat-control-btn"
              disabled={submitting}
              onClick={() => setConfirmStep(false)}
            >
              {t('chat.cancelBtn')}
            </button>
          </div>
        </div>
      ) : (
        <div className="expert-form-row">
          <input
            type="tel"
            className="expert-phone-input"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder={t('chat.phonePlaceholder')}
            aria-label={t('chat.phoneLabel')}
          />
          <button
            type="button"
            className="expert-submit-btn"
            onClick={() => setConfirmStep(true)}
          >
            {t('chat.requestOfficerBtn')}
          </button>
        </div>
      )}

      {errorMsg && (
        <div style={{ fontSize: '12.5px', color: '#B91C1C' }} role="alert">
          {errorMsg}
        </div>
      )}
    </section>
  );
}
