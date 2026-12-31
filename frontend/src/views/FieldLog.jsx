import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  Download,
  Mic,
  PlusCircle,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import {
  createFieldLog,
  downloadFieldLogsCsv,
  fetchFieldLogs,
} from '../api/client';
import { AlertBanner } from '../components/AlertBanner';
import { FieldRecordIllustration } from '../components/illustrations/AgriIllustrations';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { useApp } from '../context/AppContext';
import { useVoice } from '../context/VoiceContext';

const VARIETIES = [
  'JG-11',
  'Super Annigeri-1',
  'JAKI-9218',
  'JG-14',
  'Kabuli Kripa',
];

const PARTIAL_MARKER = '[Advisory Adherence: Partially]';

function getAdherenceDisplay(row) {
  const notes = String(row.notes || '');
  if (notes.includes(PARTIAL_MARKER)) return 'partially';
  return row.advisory_followed ? 'yes' : 'no';
}

function cleanNote(raw) {
  return String(raw || '').replace(PARTIAL_MARKER, '').trim();
}

function formatLogDate(raw) {
  if (!raw) return '—';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return String(raw);
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function FieldLog() {
  const { startListening, openDictationConfirmation, isListening } = useVoice();
  const { lang, taluksList, selectedTalukRecord, translateDynamicTexts, t } = useApp();
  const isKn = lang === 'kn';

  const [mobileTab, setMobileTab] = useState('records'); // 'records' | 'add'
  const [form, setForm] = useState({
    taluk_id: selectedTalukRecord.id,
    variety: 'JG-11',
    followed_choice: 'yes',
    observed_outcome: '',
    yield_qtl_per_acre: '',
    notes: '',
  });
  const [talukTouched, setTalukTouched] = useState(false);
  const [formErrors, setFormErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [filterTaluk, setFilterTaluk] = useState('');
  const [logs, setLogs] = useState([]);
  const [knLogTexts, setKnLogTexts] = useState({});
  const [logsLoading, setLogsLoading] = useState(false);
  const [logsError, setLogsError] = useState('');
  const [isExporting, setIsExporting] = useState(false);

  useEffect(() => {
    if (!talukTouched) {
      setForm((prev) => ({ ...prev, taluk_id: selectedTalukRecord.id }));
    }
  }, [selectedTalukRecord.id, talukTouched]);

  const loadLogs = useCallback(async (talukFilter, signal) => {
    setLogsLoading(true);
    setLogsError('');
    try {
      const rows = await fetchFieldLogs(
        { talukId: talukFilter },
        { signal, timeoutMs: 8000 }
      );
      setLogs(Array.isArray(rows) ? rows : []);
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      setLogsError(err?.message || 'Failed to load field logs.');
    } finally {
      setLogsLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadLogs(filterTaluk, controller.signal);
    return () => controller.abort();
  }, [filterTaluk, loadLogs]);

  useEffect(() => {
    let active = true;
    if (lang !== 'kn' || logs.length === 0) return;
    const pending = logs.filter((row) => !knLogTexts[row.id]);
    if (pending.length === 0) return;

    const toTranslate = [];
    const indexMap = pending.map((row) => {
      const outcomeIdx = toTranslate.length;
      toTranslate.push(String(row.observed_outcome || ''));
      const cNote = cleanNote(row.notes);
      const notesIdx = cNote ? toTranslate.length : null;
      if (cNote) toTranslate.push(cNote);
      return { id: row.id, outcomeIdx, notesIdx };
    });

    translateDynamicTexts(toTranslate, 'kn').then((translated) => {
      if (!active || !Array.isArray(translated)) return;
      setKnLogTexts((prev) => {
        const next = { ...prev };
        indexMap.forEach(({ id, outcomeIdx, notesIdx }) => {
          next[id] = {
            outcome: translated[outcomeIdx],
            notes: notesIdx !== null ? translated[notesIdx] : null,
          };
        });
        return next;
      });
    });

    return () => {
      active = false;
    };
  }, [lang, logs, knLogTexts, translateDynamicTexts]);

  const summary = useMemo(() => {
    const total = logs.length;
    const yieldRows = logs.filter(
      (r) => r.yield_qtl_per_acre !== null && r.yield_qtl_per_acre !== undefined && Number.isFinite(Number(r.yield_qtl_per_acre))
    );
    const avgYield =
      yieldRows.length > 0
        ? (
            yieldRows.reduce((s, r) => s + Number(r.yield_qtl_per_acre), 0) /
            yieldRows.length
          ).toFixed(2)
        : null;
    const maxYield =
      yieldRows.length > 0
        ? Math.max(...yieldRows.map((r) => Number(r.yield_qtl_per_acre)), 1)
        : 1;

    const followedCount = logs.filter((r) => Boolean(r.advisory_followed)).length;
    const adoptionNum = total > 0 ? Math.round((followedCount / total) * 100) : 0;

    return { total, avgYield, maxYield, adoptionNum, yieldRows };
  }, [logs]);

  function validateForm() {
    const next = {};
    if (!form.observed_outcome.trim() || form.observed_outcome.trim().length < 2) {
      next.observed_outcome = t('validation.outcomeMin');
    }
    if (form.yield_qtl_per_acre !== '') {
      const yld = Number(form.yield_qtl_per_acre);
      if (!Number.isFinite(yld) || yld < 0 || yld > 25) {
        next.yield_qtl_per_acre = t('validation.yieldLogRange');
      }
    }
    setFormErrors(next);
    return Object.keys(next).length === 0;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitError('');
    if (!validateForm()) return;

    setIsSubmitting(true);
    try {
      const rawNotes = form.notes.trim();
      const notesValue =
        form.followed_choice === 'partially'
          ? `${PARTIAL_MARKER}${rawNotes ? ` ${rawNotes}` : ''}`
          : rawNotes || null;

      const payload = {
        taluk_id: form.taluk_id,
        variety: form.variety,
        advisory_followed: form.followed_choice !== 'no',
        observed_outcome: form.observed_outcome.trim(),
        yield_qtl_per_acre:
          form.yield_qtl_per_acre === ''
            ? null
            : Number(form.yield_qtl_per_acre),
        notes: notesValue,
      };

      const created = await createFieldLog(payload);
      if (!filterTaluk || filterTaluk === created.taluk_id) {
        setLogs((prev) => [created, ...prev]);
      } else {
        setFilterTaluk('');
      }
      setForm((prev) => ({
        ...prev,
        observed_outcome: '',
        yield_qtl_per_acre: '',
        notes: '',
      }));
      setMobileTab('records');
    } catch (err) {
      setSubmitError(err?.message || 'Could not save field feedback log.');
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleExportCsv() {
    setLogsError('');
    setIsExporting(true);
    try {
      await downloadFieldLogsCsv({ talukId: filterTaluk });
    } catch (err) {
      setLogsError(err?.message || 'Failed to download CSV export.');
    } finally {
      setIsExporting(false);
    }
  }

  const talukNameById = (id) => {
    const found = taluksList.find((item) => item.id === id);
    if (!found) return id;
    return isKn ? found.name_kn : found.name_en;
  };

  return (
    <div className="view-stack">
      {/* Compact Hero */}
      <section className="kk-banner-card">
        <div>
          <span className="kk-banner-eyebrow">
            {`${talukNameById(selectedTalukRecord.id)} · ${summary.total} ${t('commonUnits.rowsSuffix')}`}
          </span>
          <h2 className="kk-banner-title">{isKn ? 'ಹೊಲದ ದಾಖಲೆಗಳು' : 'Field Records'}</h2>
          <p className="kk-banner-desc">
            {isKn
              ? 'ಬೆಳೆ ಫಲಿತಾಂಶ ಮತ್ತು ಇಳುವರಿಯನ್ನು ಸರಳವಾಗಿ ದಾಖಲಿಸಿ ಹೋಲಿಸಿ.'
              : 'Track what worked in your field & compare yields visually.'}
          </p>
        </div>
        <div className="kk-banner-art">
          <FieldRecordIllustration size={78} />
        </div>
      </section>

      {/* Instant Visual KPI Strip */}
      <section className="fl-kpi-strip" aria-label="Field Logs Summary">
        <div className="fl-kpi-card">
          <span className="fl-kpi-label">{isKn ? 'ಒಟ್ಟು ದಾಖಲೆಗಳು' : 'Total Logs'}</span>
          <strong className="fl-kpi-val mono-num">{summary.total}</strong>
        </div>

        <div className="fl-kpi-card">
          <span className="fl-kpi-label">{isKn ? 'ಸರಾಸರಿ ಇಳುವರಿ' : 'Avg Yield'}</span>
          <strong className="fl-kpi-val mono-num">
            {summary.avgYield ? `${summary.avgYield}` : '—'}
            {summary.avgYield && <small> qtl/ac</small>}
          </strong>
        </div>

        <div className="fl-kpi-card fl-kpi-card--bar">
          <div className="fl-kpi-bar-head">
            <span className="fl-kpi-label">{isKn ? 'ಸಲಹೆ ಪಾಲನೆ' : 'Followed'}</span>
            <strong className="mono-num" style={{ color: '#176B45', fontSize: 15 }}>
              {summary.total > 0 ? `${summary.adoptionNum}%` : '—'}
            </strong>
          </div>
          <div className="fl-progress-track">
            <div
              className="fl-progress-fill"
              style={{ width: `${summary.total > 0 ? summary.adoptionNum : 0}%` }}
            />
          </div>
        </div>
      </section>

      {/* Visual Yield Comparison Bar Chart (no spreadsheet needed!) */}
      {summary.yieldRows.length > 0 && (
        <section className="fl-card">
          <div className="fl-card-head">
            <strong className="fl-section-title">
              <TrendingUp size={16} color="#176B45" />
              <span>{isKn ? 'ಇಳುವರಿ ಹೋಲಿಕೆ (ಕ್ವಿಂ/ಎಕರೆ)' : 'Yield Comparison (qtl/acre)'}</span>
            </strong>
          </div>
          <div className="fl-bars-list">
            {[...summary.yieldRows]
              .sort((a, b) => Number(b.yield_qtl_per_acre) - Number(a.yield_qtl_per_acre))
              .slice(0, 5)
              .map((row) => {
                const y = Number(row.yield_qtl_per_acre);
                const pct = Math.max(8, Math.min(100, (y / summary.maxYield) * 100));
                const followed = Boolean(row.advisory_followed);
                return (
                  <div key={row.id} className="fl-bar-row">
                    <div className="fl-bar-meta">
                      <span>
                        <strong>{talukNameById(row.taluk_id)}</strong> · {row.variety}
                      </span>
                      <strong className={`mono-num ${followed ? 'mk-pos' : 'mk-neg'}`}>
                        {y.toFixed(2)} qtl/ac
                      </strong>
                    </div>
                    <div className="fl-bar-track">
                      <div
                        className={`fl-bar-fill ${followed ? 'is-yes' : 'is-no'}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
          </div>
        </section>
      )}

      {/* Mobile Tab Switcher */}
      <div className="fl-mobile-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={mobileTab === 'records'}
          className={`mk-tab ${mobileTab === 'records' ? 'is-active' : ''}`}
          onClick={() => setMobileTab('records')}
        >
          <ClipboardList size={16} />
          <span>{isKn ? `ದಾಖಲೆಗಳು (${logs.length})` : `Records (${logs.length})`}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mobileTab === 'add'}
          className={`mk-tab ${mobileTab === 'add' ? 'is-active' : ''}`}
          onClick={() => setMobileTab('add')}
        >
          <PlusCircle size={16} />
          <span>{isKn ? 'ಹೊಸ ದಾಖಲೆ' : 'Add Record'}</span>
        </button>
      </div>

      {/* Responsive 2-Column Layout on Desktop (No table overflow!) */}
      <div className="fl-main-grid">
        {/* Left: Compact Add Log Form */}
        <aside
          className={`fl-card fl-form-panel ${mobileTab === 'add' ? 'is-mobile-show' : 'is-mobile-hide'}`}
          aria-labelledby="log-form-heading"
        >
          <h3 id="log-form-heading" className="fl-section-title">
            {isKn ? 'ಹೊಸ ಹೊಲದ ಅನುಭವ ಸೇರಿಸಿ' : 'Add Field Record'}
          </h3>

          <button
            type="button"
            className="fl-dictate-btn"
            disabled={isListening}
            onClick={() =>
              startListening({
                dictationHandler: (spokenText) => {
                  setForm((prev) => ({ ...prev, observed_outcome: spokenText }));
                  setFormErrors((prev) => ({ ...prev, observed_outcome: undefined }));
                  openDictationConfirmation({
                    transcript: spokenText,
                    talukId: form.taluk_id,
                    variety: form.variety,
                    onLogSaved: (savedRow) => {
                      setLogs((prev) => [savedRow, ...prev]);
                      setForm((prev) => ({ ...prev, observed_outcome: '' }));
                      setMobileTab('records');
                    },
                  });
                },
              })
            }
          >
            <Mic size={16} aria-hidden="true" />
            <span>{isKn ? 'ಧ್ವನಿಯಲ್ಲಿ ದಾಖಲಿಸಿ' : 'Dictate Field Note'}</span>
          </button>

          <form className="fl-form" onSubmit={handleSubmit} noValidate>
            <div className="fl-row-2">
              <div className="mk-field">
                <label htmlFor="log-taluk">{t('logs.taluk')}</label>
                <select
                  id="log-taluk"
                  className="form-control"
                  value={form.taluk_id}
                  onChange={(e) => {
                    setTalukTouched(true);
                    setForm((prev) => ({ ...prev, taluk_id: e.target.value }));
                  }}
                >
                  {taluksList.map((taluk) => (
                    <option key={taluk.id} value={taluk.id}>
                      {isKn ? taluk.name_kn : taluk.name_en}
                    </option>
                  ))}
                </select>
              </div>

              <div className="mk-field">
                <label htmlFor="log-variety">{t('logs.variety')}</label>
                <select
                  id="log-variety"
                  className="form-control"
                  value={form.variety}
                  onChange={(e) => setForm((prev) => ({ ...prev, variety: e.target.value }))}
                >
                  {VARIETIES.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="mk-field">
              <label>{t('logs.followed')}</label>
              <div className="fl-seg">
                {[
                  ['yes', t('logs.followedYes')],
                  ['partially', t('logs.followedPartially')],
                  ['no', t('logs.followedNo')],
                ].map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    className={`fl-seg-btn ${form.followed_choice === val ? 'is-active' : ''}`}
                    aria-pressed={form.followed_choice === val}
                    onClick={() => setForm((prev) => ({ ...prev, followed_choice: val }))}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="mk-field">
              <label htmlFor="log-outcome">{t('logs.outcome')}</label>
              <input
                id="log-outcome"
                type="text"
                className={`form-control ${formErrors.observed_outcome ? 'form-input--error' : ''}`}
                placeholder={t('logs.outcomePlaceholder')}
                value={form.observed_outcome}
                onChange={(e) => {
                  setForm((prev) => ({ ...prev, observed_outcome: e.target.value }));
                  setFormErrors((prev) => ({ ...prev, observed_outcome: undefined }));
                }}
              />
              {formErrors.observed_outcome && (
                <span className="field-error">{formErrors.observed_outcome}</span>
              )}
            </div>

            <div className="mk-field">
              <label htmlFor="log-yield">{t('logs.yield')}</label>
              <input
                id="log-yield"
                type="number"
                step="0.05"
                min="0"
                max="25"
                placeholder="e.g. 6.40"
                className={`form-control mono-num ${formErrors.yield_qtl_per_acre ? 'form-input--error' : ''}`}
                value={form.yield_qtl_per_acre}
                onChange={(e) => {
                  setForm((prev) => ({ ...prev, yield_qtl_per_acre: e.target.value }));
                  setFormErrors((prev) => ({ ...prev, yield_qtl_per_acre: undefined }));
                }}
              />
              {formErrors.yield_qtl_per_acre && (
                <span className="field-error">{formErrors.yield_qtl_per_acre}</span>
              )}
            </div>

            <div className="mk-field">
              <label htmlFor="log-notes">{t('logs.notes')}</label>
              <textarea
                id="log-notes"
                rows={2}
                className="form-control"
                style={{ minHeight: 68, resize: 'vertical' }}
                placeholder={t('logs.notesPlaceholder')}
                value={form.notes}
                onChange={(e) => setForm((prev) => ({ ...prev, notes: e.target.value }))}
              />
            </div>

            {submitError && <span className="field-error" role="alert">{submitError}</span>}

            <button type="submit" className="btn-primary" disabled={isSubmitting}>
              {isSubmitting ? t('logs.submittingBtn') : isKn ? 'ದಾಖಲೆ ಉಳಿಸಿ' : 'Save Record'}
            </button>
          </form>
        </aside>

        {/* Right: Clean Card-Based Journal Feed (ZERO horizontal scrollbar!) */}
        <section
          className={`fl-card fl-feed-panel ${mobileTab === 'records' ? 'is-mobile-show' : 'is-mobile-hide'}`}
          aria-labelledby="logs-ledger-heading"
        >
          <div className="fl-feed-head">
            <div>
              <h3 id="logs-ledger-heading" className="fl-section-title">
                {isKn ? 'ಇತ್ತೀಚಿನ ದಾಖಲೆಗಳು' : 'Field Journal'}
              </h3>
            </div>
            <div className="fl-feed-controls">
              <select
                aria-label={t('logs.filterTaluk')}
                className="fl-filter-select"
                value={filterTaluk}
                onChange={(e) => setFilterTaluk(e.target.value)}
              >
                <option value="">{t('logs.allTaluks')}</option>
                {taluksList.map((taluk) => (
                  <option key={taluk.id} value={taluk.id}>
                    {isKn ? taluk.name_kn : taluk.name_en}
                  </option>
                ))}
              </select>

              <button
                type="button"
                className="fl-export-btn"
                disabled={isExporting}
                onClick={handleExportCsv}
              >
                <Download size={14} aria-hidden="true" />
                <span>{isExporting ? '...' : 'CSV'}</span>
              </button>
            </div>
          </div>

          {logsError && (
            <AlertBanner
              severity="warn"
              title={t('alerts.logsErrorTitle')}
              message={logsError}
              actionLabel={t('alerts.retry')}
              onAction={() => loadLogs(filterTaluk)}
              dismissLabel={t('alerts.dismiss')}
              onDismiss={() => setLogsError('')}
            />
          )}

          {logsLoading && logs.length === 0 ? (
            <LoadingSkeleton rows={4} label="Loading field logs" />
          ) : logs.length === 0 ? (
            <div className="mk-empty">{t('logs.emptyLogs')}</div>
          ) : (
            <div className="fl-journal-list">
              {logs.map((row) => {
                const adherence = getAdherenceDisplay(row);
                const isYes = adherence === 'yes';
                const isPartial = adherence === 'partially';
                const tagText = isYes
                  ? t('logs.followedYes')
                  : isPartial
                  ? t('logs.followedPartially')
                  : t('logs.followedNo');
                const localizedOutcome =
                  isKn && knLogTexts[row.id]?.outcome
                    ? knLogTexts[row.id].outcome
                    : row.observed_outcome;
                const localizedNotes =
                  isKn && knLogTexts[row.id]?.notes
                    ? knLogTexts[row.id].notes
                    : cleanNote(row.notes);
                const hasYield =
                  row.yield_qtl_per_acre !== null && row.yield_qtl_per_acre !== undefined;

                return (
                  <article key={row.id} className="fl-entry-card">
                    <div className="fl-entry-top">
                      <div className="fl-entry-chips">
                        <span className="fl-date-chip mono-num">
                          {formatLogDate(row.created_at)}
                        </span>
                        <span className="fl-meta-chip">
                          {talukNameById(row.taluk_id)} · {row.variety}
                        </span>
                        <span className={`fl-adhere-chip is-${adherence}`}>
                          {isYes ? <CheckCircle2 size={12} /> : <XCircle size={12} />}
                          {tagText}
                        </span>
                      </div>
                      {hasYield && (
                        <div className="fl-yield-pill mono-num">
                          {Number(row.yield_qtl_per_acre).toFixed(2)}
                          <span> qtl/ac</span>
                        </div>
                      )}
                    </div>

                    <p className="fl-entry-outcome">
                      {localizedOutcome}
                      {row.input_mode === 'voice' && (
                        <span className="fl-voice-pill">{t('voice.voiceBadge')}</span>
                      )}
                    </p>

                    {localizedNotes && (
                      <p className="fl-entry-note">{localizedNotes}</p>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
