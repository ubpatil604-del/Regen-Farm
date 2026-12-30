import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Bell,
  Bug,
  CheckCircle2,
  ClipboardList,
  Compass,
  Download,
  ExternalLink,
  Mail,
  MapPin,
  MessageSquare,
  Mic,
  Phone,
  ShieldCheck,
  Sprout,
  Upload,
} from 'lucide-react';
import {
  adminReviewPestReport,
  createHelpDeskQuery,
  fetchHelpDeskHome,
  fetchHelpDeskQueries,
  fetchPestReports,
  fetchRegionalAlerts,
  postHelpDeskFollowUp,
  publishRegionalAlert,
  submitPestReport,
  subscribeRegionalAlerts,
} from '../api/client';
import {
  AssistantVoiceIllustration,
  BengalGramPodIllustration,
  CropDiseaseIllustration,
  FarmingToolsIllustration,
  HelpDeskIllustration,
  SoilRootsIllustration,
} from '../components/illustrations/AgriIllustrations';
import { ReadAloudButton } from '../components/voice/ReadAloudButton';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { useVoice } from '../context/VoiceContext';

function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

const CATEGORY_ICONS = {
  soil: SoilRootsIllustration,
  seeds: BengalGramPodIllustration,
  pest_disease: CropDiseaseIllustration,
  organic: Sprout,
  regenerative: FarmingToolsIllustration,
  other_advisories: AssistantVoiceIllustration,
};

export function HelpDesk() {
  const { lang, selectedTalukRecord, taluksList } = useApp();
  const { user, accountProfile } = useAuth();
  const { startListening } = useVoice();
  const [searchParams] = useSearchParams();
  const isKn = lang === 'kn';

  // Views: 'home' | 'ask' | 'alerts' | 'report_pest' | 'queries' | 'expert_admin'
  const [tab, setTab] = useState('home');
  const [homeData, setHomeData] = useState(null);
  const [distanceKm, setDistanceKm] = useState(null);
  const [locationNotice, setLocationNotice] = useState('');

  // 5-step Query Wizard
  const [wizardStep, setWizardStep] = useState(1);
  const [categoryId, setCategoryId] = useState('soil');
  const [subtopic, setSubtopic] = useState('Soil testing');
  const [farmerName, setFarmerName] = useState(
    accountProfile?.full_name || user?.user_metadata?.full_name || ''
  );
  const [village, setVillage] = useState('');
  const [talukId, setTalukId] = useState(selectedTalukRecord.id || 'gadag');
  const [cropVariety, setCropVariety] = useState('JG-11');
  const [cropAgeDays, setCropAgeDays] = useState('');
  const [landAreaAcres, setLandAreaAcres] = useState('2.0');
  const [irrigationType, setIrrigationType] = useState('rainfed');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [attachedSummary, setAttachedSummary] = useState('');
  const [attachmentNames, setAttachmentNames] = useState([]);
  const [farmerApprovedShare, setFarmerApprovedShare] = useState(false);
  const [submittingQuery, setSubmittingQuery] = useState(false);
  const [queryNotice, setQueryNotice] = useState('');
  const [createdQuery, setCreatedQuery] = useState(null);

  // Alerts & Subscriptions
  const [alertTaluk, setAlertTaluk] = useState(selectedTalukRecord.id || 'gadag');
  const [alertsData, setAlertsData] = useState({ alerts: [], availability_message_en: '', availability_message_kn: '' });
  const [subStatus, setSubStatus] = useState('');

  // Community Pest Report
  const [pestForm, setPestForm] = useState({
    taluk_id: selectedTalukRecord.id || 'gadag',
    village_general: '',
    crop_stage: 'Flowering (45-60 DAS)',
    symptoms: '',
    first_observed_date: new Date().toISOString().slice(0, 10),
    affected_area_acres: '1.0',
    preliminary_ai_screening: '',
    description: '',
    photo_attached: false,
    reporter_approved_privacy: false,
  });
  const [pestStatusMsg, setPestStatusMsg] = useState('');

  // My Queries
  const [queries, setQueries] = useState([]);
  const [followUpDrafts, setFollowUpDrafts] = useState({});

  // Expert / Admin Portal
  const [pestReports, setPestReports] = useState([]);
  const [newAlert, setNewAlert] = useState({
    pest_or_disease: '',
    risk_level: 'ORANGE',
    symptoms: '',
    recommended_action: '',
    expert_contact: 'KVK Hulkoti (+91 9480552339)',
    official_source: 'KVK Hulkoti / UAS Dharwad Bulletin',
    publication_date: new Date().toISOString().slice(0, 10),
    expiry_date: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
  });
  const [adminMsg, setAdminMsg] = useState('');

  useEffect(() => {
    setTalukId(selectedTalukRecord.id || 'gadag');
    setAlertTaluk(selectedTalukRecord.id || 'gadag');
    fetchHelpDeskHome(selectedTalukRecord.id || 'gadag').then(setHomeData).catch(() => {});
  }, [selectedTalukRecord.id]);

  // Handle cross-module launch (?source=soiltest or ?source=disease)
  useEffect(() => {
    const src = searchParams.get('source');
    const summary = searchParams.get('summary');
    if (src === 'soiltest') {
      setCategoryId('soil');
      setSubtopic('Soil Health Card interpretation');
      setSubject('SoilTest Review & Nutrition Verification (KVK Hulkoti)');
      if (summary) setAttachedSummary(summary);
      setTab('ask');
      setWizardStep(3);
    } else if (src === 'disease') {
      setCategoryId('pest_disease');
      setSubtopic('Unknown crop diseases');
      setSubject('Crop Disease Screening Follow-up (Preliminary AI Check)');
      if (summary) setAttachedSummary(summary);
      setTab('ask');
      setWizardStep(3);
    }
  }, [searchParams]);

  useEffect(() => {
    if (tab === 'alerts') {
      fetchRegionalAlerts(alertTaluk).then(setAlertsData).catch(() => {});
    } else if (tab === 'queries') {
      fetchHelpDeskQueries().then((r) => setQueries(r?.queries || [])).catch(() => {});
    } else if (tab === 'expert_admin') {
      fetchHelpDeskQueries().then((r) => setQueries(r?.queries || [])).catch(() => {});
      fetchPestReports().then((r) => setPestReports(r?.reports || [])).catch(() => {});
    }
  }, [tab, alertTaluk]);

  function handleCheckDistance() {
    const kvk = homeData?.primary_institution;
    if (!kvk || !navigator.geolocation) {
      setLocationNotice(isKn ? 'ಸ್ಥಳ ಸೇವೆ ಲಭ್ಯವಿಲ್ಲ.' : 'Browser location service is not available.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const km = haversineKm(pos.coords.latitude, pos.coords.longitude, kvk.lat, kvk.lng);
        setDistanceKm(km.toFixed(1));
        setLocationNotice('');
      },
      () => {
        setLocationNotice(isKn ? 'ಸ್ಥಳ ಅನುಮತಿ ನಿರಾಕರಿಸಲಾಗಿದೆ.' : 'Location permission declined.');
      }
    );
  }

  async function handleSubmitQuery(mode) {
    setQueryNotice('');
    if (mode === 'internal' && !farmerApprovedShare) {
      setQueryNotice(
        isKn
          ? 'ದಯವಿಟ್ಟು ಮಾಹಿತಿ ಹಂಚಿಕೊಳ್ಳಲು ಒಪ್ಪಿಗೆ ನೀಡಿ.'
          : 'Please tick the approval checkbox before submitting.'
      );
      return;
    }
    setSubmittingQuery(true);
    try {
      const res = await createHelpDeskQuery({
        category_id: categoryId,
        subtopic,
        farmer_name: farmerName.trim() || 'Farmer',
        village: village.trim() || null,
        taluk_id: talukId,
        crop_variety: cropVariety,
        crop_age_days: cropAgeDays ? Number(cropAgeDays) : null,
        land_area_acres: landAreaAcres ? Number(landAreaAcres) : null,
        irrigation_type: irrigationType,
        lang,
        subject: subject.trim() || `${subtopic} — ${talukId}`,
        description: description.trim() || 'Consultation request prepared via KadaleKendra Help Desk.',
        attached_summary: attachedSummary.trim() || null,
        attachment_names: attachmentNames,
        submission_mode: mode,
        farmer_approved_share: farmerApprovedShare,
      });
      setCreatedQuery(res);
      if (mode === 'external_email_draft') {
        const mailSubject = encodeURIComponent(`[KadaleKendra] ${res.subject} (${res.id})`);
        const mailBody = encodeURIComponent(res.consultation_summary);
        window.location.href = `mailto:kvkhulkoti@gmail.com?subject=${mailSubject}&body=${mailBody}`;
        setQueryNotice(
          isKn
            ? 'ಇಮೇಲ್ ಕರಡು ಸಿದ್ಧಪಡಿಸಲಾಗಿದೆ ("External Email Prepared"). ಇಮೇಲ್ ಕಳುಹಿಸಿದ ನಂತರವೇ ತಲುಪುತ್ತದೆ.'
            : 'Email draft prepared ("External Email Prepared"). Opening your email app does not mark it delivered.'
        );
      } else {
        setQueryNotice(
          isKn ? `ಪ್ರಶ್ನೆ ಸಲ್ಲಿಸಲಾಗಿದೆ (ID: ${res.id})` : `Query submitted successfully (ID: ${res.id})`
        );
      }
    } catch (err) {
      setQueryNotice(err?.message || 'Failed to submit query.');
    } finally {
      setSubmittingQuery(false);
    }
  }

  function handleDownloadConsultation(q) {
    const blob = new Blob([q.consultation_summary], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${q.id}_consultation.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleSubscribeAlerts() {
    let browserAllowed = false;
    if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
      const perm = await Notification.requestPermission().catch(() => 'denied');
      browserAllowed = perm === 'granted';
    } else if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      browserAllowed = true;
    }
    await subscribeRegionalAlerts({
      taluk_id: alertTaluk,
      in_app_enabled: true,
      browser_enabled: browserAllowed,
      preferred_lang: lang,
    });
    setSubStatus(
      isKn
        ? `${alertTaluk.toUpperCase()} ತಾಲೂಕಿನ ಎಚ್ಚರಿಕೆಗಳಿಗೆ ಚಂದಾದಾರರಾಗಿದ್ದೀರಿ.`
        : `Subscribed to alerts for ${alertTaluk.toUpperCase()} taluk.`
    );
  }

  async function handlePestSubmit(e) {
    e.preventDefault();
    setPestStatusMsg('');
    try {
      const res = await submitPestReport({
        ...pestForm,
        affected_area_acres: pestForm.affected_area_acres ? Number(pestForm.affected_area_acres) : null,
      });
      setPestStatusMsg(
        isKn
          ? `ವರದಿ ದಾಖಲಾಗಿದೆ (${res.id}) — ಹಂತ: ${res.verification_stage}`
          : `Report logged (${res.id}) — Stage: ${res.verification_stage}. ${res.review_trigger_note}`
      );
    } catch (err) {
      setPestStatusMsg(err?.message || 'Could not submit pest report.');
    }
  }

  async function handleFollowUp(queryId, role = 'farmer') {
    const msg = (followUpDrafts[queryId] || '').trim();
    if (!msg) return;
    await postHelpDeskFollowUp(queryId, {
      author_name: role === 'expert' ? 'KVK Reviewer' : farmerName || 'Farmer',
      author_role: role,
      message: msg,
    });
    setFollowUpDrafts((p) => ({ ...p, [queryId]: '' }));
    const r = await fetchHelpDeskQueries();
    setQueries(r?.queries || []);
  }

  async function handlePublishAlert(e) {
    e.preventDefault();
    setAdminMsg('');
    try {
      await publishRegionalAlert({
        ...newAlert,
        affected_taluks: [alertTaluk],
      });
      setAdminMsg('Verified alert published.');
      setNewAlert((p) => ({ ...p, pest_or_disease: '', symptoms: '', recommended_action: '' }));
    } catch (err) {
      setAdminMsg(err?.message || 'Failed to publish alert.');
    }
  }

  const kvk = homeData?.primary_institution;
  const categories = homeData?.categories || [];

  return (
    <div className="kk-home-stack">
      {/* Top Help Desk Navigation */}
      <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 4 }} role="tablist">
        {[
          { id: 'home', en: 'Help Desk Home', kn: 'ಸಹಾಯ ಕೇಂದ್ರ' },
          { id: 'ask', en: 'Ask an Expert', kn: 'ತಜ್ಞರನ್ನು ಕೇಳಿ' },
          { id: 'alerts', en: 'Pest & Disease Alerts', kn: 'ರೋಗ ಎಚ್ಚರಿಕೆಗಳು' },
          { id: 'report_pest', en: 'Report Pest/Disease', kn: 'ರೋಗ ವರದಿ ಮಾಡಿ' },
          { id: 'queries', en: 'My Queries', kn: 'ನನ್ನ ಪ್ರಶ್ನೆಗಳು' },
          { id: 'expert_admin', en: 'Expert / Admin Portal', kn: 'ತಜ್ಞರ ಪೋರ್ಟಲ್' },
        ].map((tItem) => (
          <button
            key={tItem.id}
            type="button"
            role="tab"
            aria-selected={tab === tItem.id}
            className={tab === tItem.id ? 'btn-primary' : 'btn-secondary'}
            style={{ minHeight: 42, padding: '6px 14px', fontSize: 13, whiteSpace: 'nowrap' }}
            onClick={() => setTab(tItem.id)}
          >
            {isKn ? tItem.kn : tItem.en}
          </button>
        ))}
      </div>

      {/* =====================================================================
          HELP DESK HOME
         ===================================================================== */}
      {tab === 'home' && (
        <>
          <section className="kk-banner-card">
            <div>
              <span className="kk-banner-eyebrow">
                {isKn ? 'ರೈತ ಸಹಾಯ ಕೇಂದ್ರ · ಗದಗ' : 'Farmer Help Desk · Gadag District'}
              </span>
              <h2 className="kk-banner-title">
                {isKn
                  ? 'ಹುಲಕೋಟಿ ಕೃಷಿ ವಿಜ್ಞಾನ ಕೇಂದ್ರ (KVK) ತಜ್ಞರ ನೇರ ಸಂಪರ್ಕ'
                  : 'Direct Support from KVK Hulkoti & Gadag Agricultural Experts'}
              </h2>
              <p className="kk-banner-desc">
                {isKn
                  ? 'ಕಡಲೆ ಬೆಳೆ ಸಮಸ್ಯೆ, ಮಣ್ಣು ಪರೀಕ್ಷೆ, ಕೀಟ-ರೋಗ ವರದಿ ಮತ್ತು ಅಧಿಕೃತ ಕೃಷಿ ಸಲಹೆಗಾಗಿ 1-2 ಟ್ಯಾಪ್‌ನಲ್ಲಿ ಸಂಪರ್ಕಿಸಿ.'
                  : 'Seek verified advice, report crop pests, check local alerts, or prepare a consultation summary in Kannada or English.'}
              </p>
              <button type="button" className="kk-banner-cta" onClick={() => setTab('ask')}>
                <span>{isKn ? 'ತಜ್ಞರನ್ನು ಕೇಳಿ' : 'Ask an Expert'}</span>
              </button>
            </div>
            <div className="kk-banner-art">
              <HelpDeskIllustration size={88} />
            </div>
          </section>

          {/* Primary Institution: KVK Hulkoti Card */}
          {kvk && (
            <section className="section-card">
              <div className="section-card-header" style={{ backgroundColor: 'var(--warm-cream)' }}>
                <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--primary-green)', textTransform: 'uppercase' }}>
                  {isKn ? 'ಪ್ರಮುಖ ಕೃಷಿ ಸಹಾಯ ಕೇಂದ್ರ' : 'Primary Assistance Centre — Gadag'}
                </div>
                <h3 className="section-card-title" style={{ marginTop: 2 }}>
                  {isKn ? kvk.name_kn : kvk.name_en}
                </h3>
                <div className="section-card-sub">{kvk.address}</div>
              </div>
              <div className="section-card-body" style={{ padding: 16, display: 'grid', gap: 12 }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                  <a href={`tel:${kvk.phone.replace(/\s+/g, '')}`} className="btn-primary">
                    <Phone size={17} />
                    <span>{isKn ? `ಕರೆ ಮಾಡಿ (${kvk.phone})` : `Call Now (${kvk.phone})`}</span>
                  </a>
                  <a href={`mailto:${kvk.email}`} className="btn-secondary">
                    <Mail size={17} />
                    <span>{isKn ? 'ಇಮೇಲ್ ಕಳುಹಿಸಿ' : `Send Email (${kvk.email})`}</span>
                  </a>
                  <a href={kvk.google_maps_url} target="_blank" rel="noreferrer" className="btn-secondary">
                    <Compass size={17} />
                    <span>{isKn ? 'ದಾರಿ ನೋಡಿ (Maps)' : 'Get Directions'}</span>
                  </a>
                  <button type="button" className="btn-secondary" onClick={handleCheckDistance}>
                    <MapPin size={17} />
                    <span>
                      {distanceKm
                        ? `${distanceKm} km away`
                        : isKn ? 'ದೂರ ಪರಿಶೀಲಿಸಿ' : 'Check Distance'}
                    </span>
                  </button>
                </div>

                {locationNotice && <div style={{ fontSize: 12.5, color: 'var(--ink-secondary)' }}>{locationNotice}</div>}

                <div style={{ fontSize: 12.5, color: 'var(--ink-secondary)' }}>
                  <strong>{isKn ? 'ಸಮಯ:' : 'Office Timings:'}</strong> {kvk.office_timings}
                  <br />
                  <strong>{isKn ? 'ಅಧಿಕೃತ ಮೂಲ:' : 'Directory Reference:'}</strong>{' '}
                  <a href={kvk.directory_url} target="_blank" rel="noreferrer" style={{ color: 'var(--primary-green)', fontWeight: 600 }}>
                    {kvk.directory_reference} <ExternalLink size={12} />
                  </a>
                </div>

                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setTab('ask')}
                  style={{ justifyContent: 'center', backgroundColor: 'var(--soft-mint)', borderColor: 'var(--leaf-green)' }}
                >
                  <ClipboardList size={17} />
                  <span>{isKn ? 'ಸಮಾಲೋಚನೆ ವಿನಂತಿ ಸಿದ್ಧಪಡಿಸಿ' : 'Prepare Consultation Request (No Login Required)'}</span>
                </button>
              </div>
            </section>
          )}

          {/* 6 Agricultural Help Categories */}
          <section>
            <div className="kk-section-heading-row">
              <h3 className="kk-section-heading">
                {isKn ? 'ಕೃಷಿ ಸಹಾಯ ವಿಭಾಗಗಳು' : 'Select Help Category'}
              </h3>
            </div>
            <div className="kk-quick-grid">
              {categories.map((cat) => {
                const IconOrArt = CATEGORY_ICONS[cat.id] || FarmingToolsIllustration;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    className="kk-quick-tile"
                    onClick={() => {
                      setCategoryId(cat.id);
                      setSubtopic(cat.subtopics[0] || cat.title_en);
                      setTab('ask');
                      setWizardStep(2);
                    }}
                  >
                    <IconOrArt size={44} color="#176B45" />
                    <span className="kk-quick-tile-label">{isKn ? cat.title_kn : cat.title_en}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Nearby Assistance Centres */}
          <section className="section-card">
            <div className="section-card-header">
              <h3 className="section-card-title">
                {isKn ? 'ಹತ್ತಿರದ ಕೃಷಿ ಸಹಾಯ ಕೇಂದ್ರಗಳು' : 'Nearby Agricultural Assistance Centres'}
              </h3>
            </div>
            <div className="section-card-body" style={{ padding: 16, display: 'grid', gap: 10 }}>
              {(homeData?.nearby_institutions || []).map((inst) => (
                <div key={inst.id} style={{ border: '1px solid var(--border-hairline)', borderRadius: 12, padding: 12 }}>
                  <div style={{ fontWeight: 700 }}>{isKn ? inst.name_kn : inst.name_en}</div>
                  <div style={{ fontSize: 12.5, color: 'var(--ink-secondary)', marginTop: 2 }}>{inst.address}</div>
                  <div style={{ display: 'flex', gap: 10, marginTop: 8, flexWrap: 'wrap' }}>
                    <a href={inst.google_maps_url} target="_blank" rel="noreferrer" style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--primary-green)' }}>
                      Maps Directions →
                    </a>
                    {inst.official_website && (
                      <a href={inst.official_website} target="_blank" rel="noreferrer" style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--primary-green)' }}>
                        Official Website →
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </>
      )}

      {/* =====================================================================
          5-STEP SMART AGRICULTURAL QUERY SUBMISSION
         ===================================================================== */}
      {tab === 'ask' && (
        <section className="section-card">
          <div className="section-card-header">
            <h2 className="section-card-title">
              {isKn ? `ತಜ್ಞರಿಗೆ ಪ್ರಶ್ನೆ ಕಳುಹಿಸಿ (ಹಂತ ${wizardStep}/5)` : `Ask an Agricultural Expert (Step ${wizardStep} of 5)`}
            </h2>
          </div>

          <div className="section-card-body" style={{ padding: 16, display: 'grid', gap: 14 }}>
            {wizardStep === 1 && (
              <>
                <label className="form-label">{isKn ? 'ಸಮಸ್ಯೆಯ ವಿಭಾಗ' : '1. Problem Category'}</label>
                <select
                  className="form-select"
                  value={categoryId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setCategoryId(nextId);
                    const found = categories.find((c) => c.id === nextId);
                    if (found?.subtopics?.[0]) setSubtopic(found.subtopics[0]);
                  }}
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{isKn ? c.title_kn : c.title_en}</option>
                  ))}
                </select>

                <label className="form-label">{isKn ? 'ನಿರ್ದಿಷ್ಟ ವಿಷಯ' : 'Specific Topic'}</label>
                <select className="form-select" value={subtopic} onChange={(e) => setSubtopic(e.target.value)}>
                  {(categories.find((c) => c.id === categoryId)?.subtopics || [subtopic]).map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>

                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  {categoryId === 'soil' && (
                    <Link to="/app/soil-test" className="btn-secondary">
                      Open SoilTest Module
                    </Link>
                  )}
                  {categoryId === 'pest_disease' && (
                    <Link to="/app/disease" className="btn-secondary">
                      Open AI Crop Disease Scan
                    </Link>
                  )}
                  <button type="button" className="btn-primary" onClick={() => setWizardStep(2)}>
                    {isKn ? 'ಮುಂದೆ: ಹೊಲದ ವಿವರ' : 'Next: Farm Details'}
                  </button>
                </div>
              </>
            )}

            {wizardStep === 2 && (
              <>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }}>
                  <div>
                    <label className="form-label">{isKn ? 'ರೈತರ ಹೆಸರು' : 'Farmer Name'}</label>
                    <input className="form-input" style={{ width: '100%' }} value={farmerName} onChange={(e) => setFarmerName(e.target.value)} />
                  </div>
                  <div>
                    <label className="form-label">{isKn ? 'ಗ್ರಾಮ' : 'Village'}</label>
                    <input className="form-input" style={{ width: '100%' }} value={village} onChange={(e) => setVillage(e.target.value)} />
                  </div>
                  <div>
                    <label className="form-label">{isKn ? 'ತಾಲೂಕು' : 'Taluk'}</label>
                    <select className="form-select" style={{ width: '100%' }} value={talukId} onChange={(e) => setTalukId(e.target.value)}>
                      {taluksList.map((tk) => (
                        <option key={tk.id} value={tk.id}>{isKn ? tk.name_kn : tk.name_en}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="form-label">{isKn ? 'ಕಡಲೆ ತಳಿ' : 'Bengal Gram Variety'}</label>
                    <select className="form-select" style={{ width: '100%' }} value={cropVariety} onChange={(e) => setCropVariety(e.target.value)}>
                      <option value="JG-11">JG-11</option>
                      <option value="JAKI-9218">JAKI-9218</option>
                      <option value="Super Annigeri-1">Super Annigeri-1</option>
                      <option value="JG-14">JG-14</option>
                      <option value="Kabuli Kripa">Kabuli Kripa</option>
                    </select>
                  </div>
                  <div>
                    <label className="form-label">{isKn ? 'ಬೆಳೆ ವಯಸ್ಸು (ದಿನಗಳು)' : 'Crop Age (DAS)'}</label>
                    <input type="number" className="form-input" style={{ width: '100%' }} value={cropAgeDays} onChange={(e) => setCropAgeDays(e.target.value)} />
                  </div>
                  <div>
                    <label className="form-label">{isKn ? 'ವಿಸ್ತೀರ್ಣ (ಎಕರೆ)' : 'Land Area (Acres)'}</label>
                    <input type="number" step="0.5" className="form-input" style={{ width: '100%' }} value={landAreaAcres} onChange={(e) => setLandAreaAcres(e.target.value)} />
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 10 }}>
                  <button type="button" className="btn-secondary" onClick={() => setWizardStep(1)}>Back</button>
                  <button type="button" className="btn-primary" onClick={() => setWizardStep(3)}>Next: Describe Problem</button>
                </div>
              </>
            )}

            {wizardStep === 3 && (
              <>
                <div>
                  <label className="form-label">{isKn ? 'ವಿಷಯ' : 'Subject'}</label>
                  <input className="form-input" style={{ width: '100%' }} value={subject} onChange={(e) => setSubject(e.target.value)} placeholder={`${subtopic} in ${talukId}`} />
                </div>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <label className="form-label">{isKn ? 'ಸಮಸ್ಯೆಯ ವಿವರ (ಕನ್ನಡ / English)' : 'Describe Problem (English or Kannada)'}</label>
                    <button type="button" className="btn-secondary" style={{ minHeight: 36, padding: '4px 10px', fontSize: 12.5 }} onClick={startListening}>
                      <Mic size={14} /> <span>Voice Input</span>
                    </button>
                  </div>
                  <textarea className="form-textarea" rows={4} style={{ width: '100%', padding: 10 }} value={description} onChange={(e) => setDescription(e.target.value)} />
                </div>
                {attachedSummary && (
                  <div style={{ backgroundColor: 'var(--soft-mint)', padding: 10, borderRadius: 10, fontSize: 12.5 }}>
                    <strong>Attached Summary:</strong> {attachedSummary}
                  </div>
                )}
                <label className="btn-secondary" style={{ cursor: 'pointer', width: 'fit-content' }}>
                  <Upload size={16} />
                  <span>{isKn ? 'ಫೋಟೋ / SHC ವರದಿ ಲಗತ್ತಿಸಿ' : 'Attach Crop Photo / SHC Report'}</span>
                  <input
                    type="file"
                    multiple
                    style={{ display: 'none' }}
                    onChange={(e) => {
                      const names = Array.from(e.target.files || []).map((f) => f.name);
                      setAttachmentNames((prev) => [...prev, ...names]);
                    }}
                  />
                </label>
                {attachmentNames.length > 0 && (
                  <div style={{ fontSize: 12.5, color: 'var(--primary-green)' }}>Attached: {attachmentNames.join(', ')}</div>
                )}
                <div style={{ display: 'flex', gap: 10 }}>
                  <button type="button" className="btn-secondary" onClick={() => setWizardStep(2)}>Back</button>
                  <button type="button" className="btn-primary" onClick={() => setWizardStep(4)}>Next: Review Query</button>
                </div>
              </>
            )}

            {wizardStep === 4 && (
              <>
                <div style={{ backgroundColor: 'var(--warm-cream)', padding: 14, borderRadius: 12, fontSize: 13.5 }}>
                  <div><strong>Category:</strong> {categoryId} — {subtopic}</div>
                  <div><strong>Farmer:</strong> {farmerName || 'Farmer'} ({talukId}) · {cropVariety}</div>
                  <div><strong>Problem:</strong> {description || '(No description entered yet)'}</div>
                  {attachedSummary && <div><strong>Attached Telemetry:</strong> {attachedSummary}</div>}
                </div>
                <div style={{ display: 'flex', gap: 10 }}>
                  <button type="button" className="btn-secondary" onClick={() => setWizardStep(3)}>Edit</button>
                  <button type="button" className="btn-primary" onClick={() => setWizardStep(5)}>Next: Contact Expert</button>
                </div>
              </>
            )}

            {wizardStep === 5 && (
              <>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600, fontSize: 13.5 }}>
                  <input
                    type="checkbox"
                    checked={farmerApprovedShare}
                    onChange={(e) => setFarmerApprovedShare(e.target.checked)}
                  />
                  <span>
                    {isKn
                      ? 'ನನ್ನ ಹೊಲದ ವಿವರಗಳನ್ನು KVK ಹುಲಕೋಟಿ / ಕೃಷಿ ತಜ್ಞರೊಂದಿಗೆ ಹಂಚಿಕೊಳ್ಳಲು ನಾನು ಒಪ್ಪುತ್ತೇನೆ.'
                      : 'I approve sharing my farm details and attached report with KVK Hulkoti / assigned specialist.'}
                  </span>
                </label>

                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn-primary"
                    disabled={submittingQuery || !farmerApprovedShare}
                    onClick={() => handleSubmitQuery('internal')}
                  >
                    <CheckCircle2 size={17} />
                    <span>{isKn ? 'ಸಹಾಯ ಕೇಂದ್ರಕ್ಕೆ ಸಲ್ಲಿಸಿ' : 'Submit to Help Desk'}</span>
                  </button>

                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={submittingQuery}
                    onClick={() => handleSubmitQuery('external_email_draft')}
                  >
                    <Mail size={17} />
                    <span>{isKn ? 'KVK ಇಮೇಲ್ ಕರಡು ಸಿದ್ಧಪಡಿಸಿ' : 'Prepare Email Draft to KVK Hulkoti'}</span>
                  </button>
                </div>

                {queryNotice && (
                  <div style={{ fontWeight: 700, color: 'var(--primary-green)', fontSize: 13.5 }}>{queryNotice}</div>
                )}

                {createdQuery && (
                  <button type="button" className="btn-secondary" onClick={() => handleDownloadConsultation(createdQuery)}>
                    <Download size={16} />
                    <span>Download Consultation Summary ({createdQuery.id})</span>
                  </button>
                )}
              </>
            )}
          </div>
        </section>
      )}

      {/* =====================================================================
          LOCAL PEST & DISEASE ALERTS
         ===================================================================== */}
      {tab === 'alerts' && (
        <section className="section-card">
          <div className="section-card-header" style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
            <div>
              <h2 className="section-card-title">{isKn ? 'ಸ್ಥಳೀಯ ಕೀಟ ಮತ್ತು ರೋಗ ಎಚ್ಚರಿಕೆಗಳು' : 'Local Pest & Disease Alerts'}</h2>
              <div className="section-card-sub">Gadag 7-Taluk Early Warning System</div>
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <select className="form-select" style={{ minHeight: 40 }} value={alertTaluk} onChange={(e) => setAlertTaluk(e.target.value)}>
                {taluksList.map((tk) => (
                  <option key={tk.id} value={tk.id}>{isKn ? tk.name_kn : tk.name_en}</option>
                ))}
              </select>
              <button type="button" className="btn-secondary" style={{ minHeight: 40 }} onClick={handleSubscribeAlerts}>
                <Bell size={15} />
                <span>{isKn ? 'ಚಂದಾದಾರರಾಗಿ' : 'Subscribe'}</span>
              </button>
            </div>
          </div>

          <div className="section-card-body" style={{ padding: 16, display: 'grid', gap: 12 }}>
            {subStatus && <div style={{ fontWeight: 700, color: 'var(--primary-green)', fontSize: 13 }}>{subStatus}</div>}

            {alertsData.alerts.length === 0 ? (
              <div style={{ backgroundColor: 'var(--soft-mint)', padding: 14, borderRadius: 12, fontSize: 13.5 }}>
                {isKn ? alertsData.availability_message_kn : alertsData.availability_message_en}
              </div>
            ) : (
              alertsData.alerts.map((al) => (
                <div
                  key={al.id}
                  style={{
                    borderLeft: `4px solid ${al.risk_level === 'RED' ? '#B91C1C' : al.risk_level === 'ORANGE' ? '#F2B84B' : '#176B45'}`,
                    backgroundColor: '#FFFFFF',
                    border: '1px solid var(--border-hairline)',
                    borderRadius: 12,
                    padding: 12,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong>{al.pest_or_disease} ({al.risk_level})</strong>
                    <ReadAloudButton
                      speakKey={`alert_${al.id}`}
                      textEn={`${al.pest_or_disease}. ${al.recommended_action}`}
                      textKn={al.advisory_kn || `${al.pest_or_disease}. ${al.recommended_action}`}
                    />
                  </div>
                  <div style={{ fontSize: 13, marginTop: 4 }}>{al.symptoms}</div>
                  <div style={{ fontSize: 13, marginTop: 4 }}><strong>Action:</strong> {al.recommended_action}</div>
                  <div style={{ fontSize: 12, color: 'var(--ink-secondary)', marginTop: 4 }}>
                    Source: {al.official_source} · Published: {al.publication_date} · Expires: {al.expiry_date}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {/* =====================================================================
          COMMUNITY PEST & DISEASE REPORTING
         ===================================================================== */}
      {tab === 'report_pest' && (
        <section className="section-card">
          <div className="section-card-header">
            <h2 className="section-card-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Bug size={19} color="#176B45" />
              <span>{isKn ? 'ಕೀಟ ಅಥವಾ ರೋಗ ವರದಿ ಮಾಡಿ' : 'Report Suspected Pest or Disease'}</span>
            </h2>
            <div className="section-card-sub">
              Workflow: Farmer Report → Preliminary AI Screening → Agricultural Expert Review → Verified Incident
            </div>
          </div>
          <form onSubmit={handlePestSubmit} className="section-card-body" style={{ padding: 16, display: 'grid', gap: 12 }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }}>
              <select className="form-select" value={pestForm.taluk_id} onChange={(e) => setPestForm((p) => ({ ...p, taluk_id: e.target.value }))}>
                {taluksList.map((tk) => (
                  <option key={tk.id} value={tk.id}>{isKn ? tk.name_kn : tk.name_en}</option>
                ))}
              </select>
              <input className="form-input" placeholder="General Village / Hobli" value={pestForm.village_general} onChange={(e) => setPestForm((p) => ({ ...p, village_general: e.target.value }))} />
              <input className="form-input" placeholder="Crop Stage" value={pestForm.crop_stage} onChange={(e) => setPestForm((p) => ({ ...p, crop_stage: e.target.value }))} />
              <input type="date" className="form-input" value={pestForm.first_observed_date} onChange={(e) => setPestForm((p) => ({ ...p, first_observed_date: e.target.value }))} />
            </div>
            <input className="form-input" placeholder="Observed symptoms (e.g., pod borer holes, yellowing)" value={pestForm.symptoms} onChange={(e) => setPestForm((p) => ({ ...p, symptoms: e.target.value }))} required />
            <textarea className="form-textarea" rows={3} style={{ padding: 10 }} placeholder="Farmer description..." value={pestForm.description} onChange={(e) => setPestForm((p) => ({ ...p, description: e.target.value }))} required />
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600 }}>
              <input type="checkbox" checked={pestForm.reporter_approved_privacy} onChange={(e) => setPestForm((p) => ({ ...p, reporter_approved_privacy: e.target.checked }))} />
              <span>I confirm this observation is accurate (my personal identity & exact farm location remain protected).</span>
            </label>
            {pestStatusMsg && <div style={{ fontWeight: 700, color: 'var(--primary-green)', fontSize: 13 }}>{pestStatusMsg}</div>}
            <button type="submit" className="btn-primary">Submit Observation for Expert Review</button>
          </form>
        </section>
      )}

      {/* =====================================================================
          MY QUERIES & FOLLOW-UP
         ===================================================================== */}
      {tab === 'queries' && (
        <section className="section-card">
          <div className="section-card-header">
            <h2 className="section-card-title">{isKn ? 'ನನ್ನ ಪ್ರಶ್ನೆಗಳು ಮತ್ತು ಹಿಂಬಾಲನೆ' : 'My Previous Queries & Follow-up'}</h2>
          </div>
          <div className="section-card-body" style={{ padding: 16, display: 'grid', gap: 12 }}>
            {queries.length === 0 ? (
              <p style={{ margin: 0, color: 'var(--ink-secondary)' }}>No queries submitted yet.</p>
            ) : (
              queries.map((q) => (
                <div key={q.id} style={{ border: '1px solid var(--border-hairline)', borderRadius: 12, padding: 12 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                    <strong>{q.id} · {q.subject}</strong>
                    <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--primary-green)' }}>{q.status}</span>
                  </div>
                  <div style={{ fontSize: 12.5, color: 'var(--ink-secondary)', marginTop: 4 }}>{q.description}</div>
                  {q.responses?.map((resp) => (
                    <div key={resp.id} style={{ backgroundColor: 'var(--soft-mint)', padding: 8, borderRadius: 8, marginTop: 8, fontSize: 12.5 }}>
                      <strong>{resp.author_name} ({resp.author_role}):</strong> {resp.message}
                    </div>
                  ))}
                  <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                    <input
                      className="form-input"
                      style={{ flex: 1, minHeight: 40 }}
                      placeholder="Add follow-up message..."
                      value={followUpDrafts[q.id] || ''}
                      onChange={(e) => setFollowUpDrafts((p) => ({ ...p, [q.id]: e.target.value }))}
                    />
                    <button type="button" className="btn-secondary" style={{ minHeight: 40 }} onClick={() => handleFollowUp(q.id, 'farmer')}>
                      <MessageSquare size={15} /> Send
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {/* =====================================================================
          EXPERT & ADMINISTRATOR DASHBOARD
         ===================================================================== */}
      {tab === 'expert_admin' && (
        <div className="kk-home-stack">
          <section className="section-card">
            <div className="section-card-header">
              <h2 className="section-card-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <ShieldCheck size={19} color="#176B45" />
                <span>Authorized Expert & Administrator Portal</span>
              </h2>
            </div>
            <div className="section-card-body" style={{ padding: 16, display: 'grid', gap: 14 }}>
              <h3 style={{ margin: 0, fontSize: 15 }}>Publish Verified Regional Alert</h3>
              <form onSubmit={handlePublishAlert} style={{ display: 'grid', gap: 10 }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }}>
                  <input className="form-input" placeholder="Pest / Disease Name" value={newAlert.pest_or_disease} onChange={(e) => setNewAlert((p) => ({ ...p, pest_or_disease: e.target.value }))} required />
                  <select className="form-select" value={newAlert.risk_level} onChange={(e) => setNewAlert((p) => ({ ...p, risk_level: e.target.value }))}>
                    <option value="RED">RED — Urgent</option>
                    <option value="ORANGE">ORANGE — Monitor</option>
                    <option value="GREEN">GREEN — Routine</option>
                  </select>
                </div>
                <input className="form-input" placeholder="Observed Symptoms" value={newAlert.symptoms} onChange={(e) => setNewAlert((p) => ({ ...p, symptoms: e.target.value }))} required />
                <input className="form-input" placeholder="Recommended Preventive Action" value={newAlert.recommended_action} onChange={(e) => setNewAlert((p) => ({ ...p, recommended_action: e.target.value }))} required />
                {adminMsg && <div style={{ fontWeight: 700, color: 'var(--primary-green)' }}>{adminMsg}</div>}
                <button type="submit" className="btn-primary">Publish Verified Alert</button>
              </form>

              {pestReports.length > 0 && (
                <div>
                  <h3 style={{ margin: '8px 0', fontSize: 15 }}>Community Pest Reports ({pestReports.length})</h3>
                  {pestReports.map((pr) => (
                    <div key={pr.id} style={{ border: '1px solid var(--border-hairline)', borderRadius: 10, padding: 10, marginTop: 6 }}>
                      <strong>{pr.id} · {pr.taluk_id.toUpperCase()}</strong> — {pr.symptoms} ({pr.verification_stage})
                      <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
                        <button
                          type="button"
                          className="btn-secondary"
                          style={{ minHeight: 36, fontSize: 12 }}
                          onClick={async () => {
                            await adminReviewPestReport(pr.id, { verification_stage: 'Verified Incident', expert_note: 'Verified by KVK Reviewer' });
                            const r = await fetchPestReports();
                            setPestReports(r?.reports || []);
                          }}
                        >
                          <AlertTriangle size={14} /> Verify Incident
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
