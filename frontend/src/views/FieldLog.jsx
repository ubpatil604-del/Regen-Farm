import { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, Mic } from 'lucide-react';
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

  const [form, setForm] = useState({
    taluk_id: selectedTalukRecord.id,
    variety: 'JG-11',
    followed_choice: 'yes', // 'yes' | 'partially' | 'no'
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
      const notesIdx = row.notes ? toTranslate.length : null;
      if (row.notes) toTranslate.push(String(row.notes));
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
    const yields = logs
      .map((r) => r.yield_qtl_per_acre)
      .filter((v) => v !== null && v !== undefined && Number.isFinite(Number(v)))
      .map(Number);
    const avgYield =
      yields.length > 0
        ? (yields.reduce((s, v) => s + v, 0) / yields.length).toFixed(2)
        : '—';

    const followedCount = logs.filter((r) => Boolean(r.advisory_followed)).length;
    const adoptionPct =
      total > 0 ? `${Math.round((followedCount / total) * 100)}%` : '—';

    return { total, avgYield, adoptionPct };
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
    return lang === 'kn' ? found.name_kn : found.name_en;
  };

  return (
    <div className="view-stack">
      <section className="kk-banner-card">
        <div>
          <span className="kk-banner-eyebrow">
            {`${talukNameById(selectedTalukRecord.id)} · ${summary.total} ${t('commonUnits.rowsSuffix')}`}
          </span>
          <h2 className="kk-banner-title">{t('logs.title')}</h2>
          <p className="kk-banner-desc">{t('logs.subtitle')}</p>
        </div>
        <div className="kk-banner-art">
          <FieldRecordIllustration size={86} />
        </div>
      </section>

      {/* Summary Averages Strip */}
      <section className="logs-summary-strip" aria-label="Field Logs Summary">
        <div className="realization-cell">
          <div className="receipt-label">{t('logs.kpiTotal')}</div>
          <div className="receipt-val mono-num">{summary.total}</div>
        </div>
        <div className="realization-cell">
          <div className="receipt-label">{t('logs.kpiAvgYield')}</div>
          <div className="receipt-val mono-num">
            {summary.avgYield} {summary.avgYield !== '—' ? t('commonUnits.qtlPerAcre') : ''}
          </div>
        </div>
        <div className="realization-cell">
          <div className="receipt-label">{t('logs.kpiAdoption')}</div>
          <div
            className="receipt-val mono-num"
            style={{ color: 'var(--accent-green)' }}
          >
            {summary.adoptionPct}
          </div>
        </div>
      </section>

      <div className="logs-layout">
        {/* Left Form: Outcome Submission (sticky on desktop) */}
        <aside className="advisory-rail advisory-rail--sticky" aria-labelledby="log-form-heading">
          <div className="section-card-header">
            <h3 id="log-form-heading" className="section-card-title">
              {t('logs.formTitle')}
            </h3>
          </div>

          <div style={{ padding: '12px 16px 0' }}>
            <button
              type="button"
              className="dictate-note-btn"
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
                      },
                    });
                  },
                })
              }
            >
              <Mic size={16} strokeWidth={2} aria-hidden="true" />
              <span>{t('voice.dictateFieldNoteBtn')}</span>
            </button>
            <div className="field-hint" style={{ marginTop: 4 }}>
              {t('voice.dictateHint')}
            </div>
          </div>

          <form className="advisory-form" onSubmit={handleSubmit} noValidate>
            <div className="form-field">
              <label htmlFor="log-taluk" className="form-label">
                <span>{t('logs.taluk')}</span>
              </label>
              <select
                id="log-taluk"
                className="form-select"
                value={form.taluk_id}
                onChange={(e) => {
                  setTalukTouched(true);
                  setForm((prev) => ({ ...prev, taluk_id: e.target.value }));
                }}
              >
                {taluksList.map((taluk) => (
                  <option key={taluk.id} value={taluk.id}>
                    {lang === 'kn' ? taluk.name_kn : taluk.name_en}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-field">
              <label htmlFor="log-variety" className="form-label">
                <span>{t('logs.variety')}</span>
              </label>
              <select
                id="log-variety"
                className="form-select"
                value={form.variety}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, variety: e.target.value }))
                }
              >
                {VARIETIES.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-field">
              <span className="form-label">{t('logs.followed')}</span>
              <div
                className="segmented-control"
                role="group"
                aria-label={t('logs.followed')}
                style={{ width: '100%' }}
              >
                {[
                  ['yes', t('logs.followedYes')],
                  ['partially', t('logs.followedPartially')],
                  ['no', t('logs.followedNo')],
                ].map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    style={{ flex: 1 }}
                    className={`segmented-btn ${
                      form.followed_choice === val ? 'is-active' : ''
                    }`}
                    aria-pressed={form.followed_choice === val}
                    onClick={() =>
                      setForm((prev) => ({ ...prev, followed_choice: val }))
                    }
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="form-field">
              <label htmlFor="log-outcome" className="form-label">
                <span>{t('logs.outcome')}</span>
              </label>
              <input
                id="log-outcome"
                type="text"
                className={`form-input ${
                  formErrors.observed_outcome ? 'form-input--error' : ''
                }`}
                placeholder={t('logs.outcomePlaceholder')}
                value={form.observed_outcome}
                onChange={(e) => {
                  setForm((prev) => ({ ...prev, observed_outcome: e.target.value }));
                  setFormErrors((prev) => ({
                    ...prev,
                    observed_outcome: undefined,
                  }));
                }}
              />
              {formErrors.observed_outcome && (
                <span className="field-error">{formErrors.observed_outcome}</span>
              )}
            </div>

            <div className="form-field">
              <label htmlFor="log-yield" className="form-label">
                <span>{t('logs.yield')}</span>
              </label>
              <input
                id="log-yield"
                type="number"
                step="0.05"
                min="0"
                max="25"
                placeholder="e.g. 6.40"
                className={`form-input mono-num ${
                  formErrors.yield_qtl_per_acre ? 'form-input--error' : ''
                }`}
                value={form.yield_qtl_per_acre}
                onChange={(e) => {
                  setForm((prev) => ({
                    ...prev,
                    yield_qtl_per_acre: e.target.value,
                  }));
                  setFormErrors((prev) => ({
                    ...prev,
                    yield_qtl_per_acre: undefined,
                  }));
                }}
              />
              {formErrors.yield_qtl_per_acre && (
                <span className="field-error">
                  {formErrors.yield_qtl_per_acre}
                </span>
              )}
            </div>

            <div className="form-field">
              <label htmlFor="log-notes" className="form-label">
                <span>{t('logs.notes')}</span>
              </label>
              <textarea
                id="log-notes"
                className="form-textarea"
                placeholder={t('logs.notesPlaceholder')}
                value={form.notes}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, notes: e.target.value }))
                }
              />
            </div>

            {submitError && (
              <span className="field-error" role="alert">
                {submitError}
              </span>
            )}

            <button
              type="submit"
              className="primary-btn"
              disabled={isSubmitting}
            >
              {isSubmitting ? t('logs.submittingBtn') : t('logs.submitBtn')}
            </button>
          </form>
        </aside>

        {/* Right Ledger Table + CSV Export */}
        <section className="section-card" aria-labelledby="logs-ledger-heading">
          <div className="section-card-header">
            <div>
              <h3 id="logs-ledger-heading" className="section-card-title">
                {t('logs.ledgerTitle')}
              </h3>
              <div className="section-card-sub">
                {logsLoading
                  ? t('commonUnits.loadingRows')
                  : `${logs.length} ${t('commonUnits.rowsSuffix')}`}
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <select
                aria-label={t('logs.filterTaluk')}
                className="topbar-select"
                value={filterTaluk}
                onChange={(e) => setFilterTaluk(e.target.value)}
              >
                <option value="">{t('logs.allTaluks')}</option>
                {taluksList.map((taluk) => (
                  <option key={taluk.id} value={taluk.id}>
                    {lang === 'kn' ? taluk.name_kn : taluk.name_en}
                  </option>
                ))}
              </select>

              <button
                type="button"
                className="secondary-btn"
                disabled={isExporting}
                onClick={handleExportCsv}
              >
                <Download size={13} aria-hidden="true" />
                <span>
                  {isExporting ? t('logs.exportingCsv') : t('logs.exportCsv')}
                </span>
              </button>
            </div>
          </div>

          {logsError && (
            <div style={{ padding: '12px 16px' }}>
              <AlertBanner
                severity="warn"
                title={t('alerts.logsErrorTitle')}
                message={logsError}
                actionLabel={t('alerts.retry')}
                onAction={() => loadLogs(filterTaluk)}
                dismissLabel={t('alerts.dismiss')}
                onDismiss={() => setLogsError('')}
              />
            </div>
          )}

          {logsLoading && logs.length === 0 ? (
            <LoadingSkeleton rows={4} label="Loading field logs" />
          ) : logs.length === 0 ? (
            <div
              className="section-card-body"
              style={{ fontSize: '13px', color: 'var(--ink-secondary)' }}
            >
              {t('logs.emptyLogs')}
            </div>
          ) : (
            <>
              <div className="table-scroll-hint" aria-hidden="true">
                {t('overview.scrollTableHint')}
              </div>
              <div className="table-scroll">
                <table className="data-table data-table--sticky-col">
                <thead>
                  <tr>
                    <th>{t('logs.colDate')}</th>
                    <th>{t('overview.colTaluk')}</th>
                    <th>{t('market.colVariety')}</th>
                    <th>{t('logs.followed')}</th>
                    <th>{t('logs.colOutcome')}</th>
                    <th>{t('logs.colYield')}</th>
                    <th>{t('logs.colNotes')}</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((row) => {
                    const adherence = getAdherenceDisplay(row);
                    const tagClass =
                      adherence === 'yes'
                        ? 'status-tag--optimal'
                        : adherence === 'partially'
                        ? 'status-tag--moderate'
                        : 'status-tag--attention';
                    const tagText =
                      adherence === 'yes'
                        ? t('logs.followedYes')
                        : adherence === 'partially'
                        ? t('logs.followedPartially')
                        : t('logs.followedNo');

                    const localizedOutcome =
                      lang === 'kn' && knLogTexts[row.id]?.outcome
                        ? knLogTexts[row.id].outcome
                        : row.observed_outcome;
                    const localizedNotes =
                      lang === 'kn' && knLogTexts[row.id]?.notes
                        ? knLogTexts[row.id].notes
                        : row.notes;

                    return (
                      <tr key={row.id}>
                        <td className="mono-num" style={{ whiteSpace: 'nowrap' }}>
                          {formatLogDate(row.created_at)}
                        </td>
                        <td>{talukNameById(row.taluk_id)}</td>
                        <td style={{ whiteSpace: 'nowrap' }}>{row.variety}</td>
                        <td>
                          <span className={`status-tag ${tagClass}`}>{tagText}</span>
                        </td>
                        <td>
                          <span>{localizedOutcome}</span>
                          {row.input_mode === 'voice' && (
                            <span className="voice-mode-badge">{t('voice.voiceBadge')}</span>
                          )}
                        </td>
                        <td className="mono-num">
                          {row.yield_qtl_per_acre !== null &&
                          row.yield_qtl_per_acre !== undefined
                            ? Number(row.yield_qtl_per_acre).toFixed(2)
                            : '—'}
                        </td>
                        <td style={{ fontSize: '12px', color: 'var(--ink-secondary)' }}>
                          {localizedNotes || '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
