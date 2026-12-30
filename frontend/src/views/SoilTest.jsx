import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  FileText,
  MapPin,
  Printer,
  QrCode,
  ShieldAlert,
  Upload,
  UserCheck,
} from 'lucide-react';
import {
  analyzeSoilProfile,
  fetchSoilExpertConsults,
  fetchSoilLabs,
  fetchSoilReports,
  parseSoilReportOcr,
  submitSoilExpertConsult,
} from '../api/client';
import {
  AssistantVoiceIllustration,
  FarmingToolsIllustration,
  FieldRecordIllustration,
  HarvestProfitIllustration,
  SoilRootsIllustration,
} from '../components/illustrations/AgriIllustrations';
import { ReadAloudButton } from '../components/voice/ReadAloudButton';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';

const INITIAL_MEASUREMENTS = {
  nitrogen_kg_ha: '',
  phosphorus_kg_ha: '',
  potassium_kg_ha: '',
  sulphur_ppm: '',
  zinc_ppm: '',
  iron_ppm: '',
  copper_ppm: '',
  manganese_ppm: '',
  boron_ppm: '',
  ph: '',
  ec_ds_m: '',
  organic_carbon_pct: '',
  cec_cmol_kg: '',
  esp_pct: '',
  sar: '',
  base_saturation_pct: '',
  caco3_pct: '',
  exchangeable_ca_bs_pct: '',
  exchangeable_mg_bs_pct: '',
  ec_method: 'soil_water_1_2_5',
  phosphorus_form: 'elemental_P',
  potassium_form: 'elemental_K',
  local_soil_class: 'Yere Bhumi',
  effective_depth_cm: '',
  waterlogging_hours: '',
  poor_drainage: false,
  soil_compaction: false,
};

function toNumOrNull(val) {
  if (val === '' || val === null || val === undefined) return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

export function SoilTest() {
  const { lang, selectedTalukRecord, taluksList } = useApp();
  const { user, accountProfile } = useAuth();
  const isKn = lang === 'kn';

  // 6 screens: 'home' | 'verify' | 'dashboard' | 'nutrition' | 'expert' | 'progress'
  const [screen, setScreen] = useState('home');
  const [showAdvancedInputs, setShowAdvancedInputs] = useState(false);
  const [showAdvancedResults, setShowAdvancedResults] = useState(false);

  const [farmerName, setFarmerName] = useState(
    accountProfile?.full_name || user?.user_metadata?.full_name || 'Farmer'
  );
  const [talukId, setTalukId] = useState(selectedTalukRecord.id || 'gadag');
  const [acreage, setAcreage] = useState('2.0');
  const [areaUnit, setAreaUnit] = useState('acres'); // 'acres' | 'hectares' | 'guntas'
  const [irrigationRegime, setIrrigationRegime] = useState('rainfed');
  const [variety, setVariety] = useState('JG-11');
  const [previousCrop, setPreviousCrop] = useState('Kharif Sorghum');
  const [fymRecent, setFymRecent] = useState(false);
  const [shcNumber, setShcNumber] = useState('');
  const [measurements, setMeasurements] = useState(INITIAL_MEASUREMENTS);

  const [ocrText, setOcrText] = useState('');
  const [ocrNotice, setOcrNotice] = useState('');
  const [uploadedPreviewName, setUploadedPreviewName] = useState('');

  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState('');
  const [analysis, setAnalysis] = useState(null);

  const [labs, setLabs] = useState([]);
  const [showLabsModal, setShowLabsModal] = useState(false);
  const [reportsHistory, setReportsHistory] = useState([]);
  const [consultHistory, setConsultHistory] = useState([]);

  const [consultQuestion, setConsultQuestion] = useState('');
  const [selectedExpertIdx, setSelectedExpertIdx] = useState(0);
  const [farmerApprovedShare, setFarmerApprovedShare] = useState(false);
  const [consultSubmitting, setConsultSubmitting] = useState(false);
  const [consultStatusMsg, setConsultStatusMsg] = useState('');

  useEffect(() => {
    setTalukId(selectedTalukRecord.id || 'gadag');
  }, [selectedTalukRecord.id]);

  useEffect(() => {
    fetchSoilLabs().then((res) => setLabs(res?.labs || [])).catch(() => {});
    fetchSoilReports().then((res) => setReportsHistory(res?.reports || [])).catch(() => {});
    fetchSoilExpertConsults().then((res) => setConsultHistory(res?.consultations || [])).catch(() => {});
  }, []);

  async function handleOcrParse() {
    if (!ocrText.trim()) return;
    setOcrNotice('');
    try {
      const res = await parseSoilReportOcr({ raw_text: ocrText });
      const ext = res?.extracted || {};
      setMeasurements((prev) => {
        const next = { ...prev };
        Object.entries(ext).forEach(([k, v]) => {
          if (v !== null && v !== undefined) {
            next[k] = String(v);
          }
        });
        return next;
      });
      setOcrNotice(
        isKn
          ? `${res.extracted_count || 0} ಮೌಲ್ಯಗಳನ್ನು ಗುರುತಿಸಲಾಗಿದೆ. ಉಳಿದವು "ಪರೀಕ್ಷಿಸಿಲ್ಲ" ಎಂದು ಗುರುತಿಸಲಾಗಿದೆ.`
          : `Extracted ${res.extracted_count || 0} values. Missing fields remain "Not Tested" — please verify below.`
      );
      setScreen('verify');
    } catch (err) {
      setOcrNotice(err?.message || 'Could not parse report text.');
    }
  }

  async function handleAnalyze(e) {
    if (e) e.preventDefault();
    setAnalyzeError('');

    const ocVal = toNumOrNull(measurements.organic_carbon_pct);
    if (ocVal !== null && (ocVal < 0 || ocVal > 25)) {
      setAnalyzeError(
        isKn
          ? 'ಸಾವಯವ ಇಂಗಾಲ (OC %) 0 ರಿಂದ 25% ಒಳಗೆ ಇರಬೇಕು (ಸಾಮಾನ್ಯ ಮೌಲ್ಯ: 0.2% – 1.5%).'
          : 'Organic Carbon (%) must be between 0 and 25% (typical soil reports are 0.2% – 1.5%).'
      );
      return;
    }
    const phVal = toNumOrNull(measurements.ph);
    if (phVal !== null && (phVal < 2.5 || phVal > 11.5)) {
      setAnalyzeError(
        isKn
          ? 'ಮಣ್ಣಿನ pH 2.5 ರಿಂದ 11.5 ಒಳಗೆ ಇರಬೇಕು.'
          : 'Soil pH must be between 2.5 and 11.5.'
      );
      return;
    }

    setAnalyzing(true);
    try {
      const rawArea = Number(acreage) || 2.0;
      const convertedAcres =
        areaUnit === 'hectares'
          ? Number((rawArea * 2.47105).toFixed(2))
          : areaUnit === 'guntas'
          ? Number((rawArea / 40.0).toFixed(2))
          : rawArea;

      const payload = {
        farmer_name: farmerName.trim() || 'Farmer',
        taluk_id: talukId,
        acreage: Math.max(0.1, convertedAcres),
        irrigation_regime: irrigationRegime,
        variety,
        previous_crop: previousCrop,
        fym_applied_recently: fymRecent,
        lang,
        shc_card_number: shcNumber.trim() || null,
        measurements: {
          nitrogen_kg_ha: toNumOrNull(measurements.nitrogen_kg_ha),
          phosphorus_kg_ha: toNumOrNull(measurements.phosphorus_kg_ha),
          potassium_kg_ha: toNumOrNull(measurements.potassium_kg_ha),
          sulphur_ppm: toNumOrNull(measurements.sulphur_ppm),
          zinc_ppm: toNumOrNull(measurements.zinc_ppm),
          iron_ppm: toNumOrNull(measurements.iron_ppm),
          copper_ppm: toNumOrNull(measurements.copper_ppm),
          manganese_ppm: toNumOrNull(measurements.manganese_ppm),
          boron_ppm: toNumOrNull(measurements.boron_ppm),
          ph: toNumOrNull(measurements.ph),
          ec_ds_m: toNumOrNull(measurements.ec_ds_m),
          organic_carbon_pct: toNumOrNull(measurements.organic_carbon_pct),
          cec_cmol_kg: toNumOrNull(measurements.cec_cmol_kg),
          esp_pct: toNumOrNull(measurements.esp_pct),
          sar: toNumOrNull(measurements.sar),
          base_saturation_pct: toNumOrNull(measurements.base_saturation_pct),
          caco3_pct: toNumOrNull(measurements.caco3_pct),
          exchangeable_ca_bs_pct: toNumOrNull(measurements.exchangeable_ca_bs_pct),
          exchangeable_mg_bs_pct: toNumOrNull(measurements.exchangeable_mg_bs_pct),
          ec_method: measurements.ec_method,
          phosphorus_form: measurements.phosphorus_form,
          potassium_form: measurements.potassium_form,
          local_soil_class: measurements.local_soil_class,
          effective_depth_cm: toNumOrNull(measurements.effective_depth_cm),
          waterlogging_hours: toNumOrNull(measurements.waterlogging_hours),
          poor_drainage: Boolean(measurements.poor_drainage),
          soil_compaction: Boolean(measurements.soil_compaction),
        },
      };
      const res = await analyzeSoilProfile(payload);
      setAnalysis(res);
      setScreen('dashboard');
      fetchSoilReports().then((r) => setReportsHistory(r?.reports || [])).catch(() => {});
    } catch (err) {
      setAnalyzeError(err?.message || 'Soil analysis failed.');
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleExpertSubmit(e) {
    e.preventDefault();
    if (!analysis || !farmerApprovedShare) return;
    const expert = analysis.matched_experts?.[selectedExpertIdx] || analysis.matched_experts?.[0];
    if (!expert) return;

    setConsultSubmitting(true);
    setConsultStatusMsg('');
    try {
      await submitSoilExpertConsult({
        farmer_name: farmerName.trim() || 'Farmer',
        taluk_id: talukId,
        specialist_role: expert.specialist_role,
        institution_name: expert.institution_name,
        farmer_question:
          consultQuestion.trim() ||
          (isKn
            ? 'ನನ್ನ ಕಡಲೆ ಹೊಲದ ಮಣ್ಣಿನ ಪರೀಕ್ಷಾ ವರದಿ ಪರಿಶೀಲಿಸಿ ಸಲಹೆ ನೀಡಿ.'
            : 'Please review my Bengal gram soil test report and advise.'),
        consultation_summary: analysis.consultation_summary,
        farmer_approved_share: true,
        report_id: analysis.report_id || null,
      });
      setConsultStatusMsg(
        isKn
          ? 'ತಜ್ಞರ ಸಮಾಲೋಚನೆ ವಿನಂತಿ ಯಶಸ್ವಿಯಾಗಿ ಸಲ್ಲಿಸಲಾಗಿದೆ.'
          : 'Consultation request submitted with your approved soil summary.'
      );
      setConsultQuestion('');
      fetchSoilExpertConsults().then((r) => setConsultHistory(r?.consultations || [])).catch(() => {});
    } catch (err) {
      setConsultStatusMsg(err?.message || 'Could not submit consultation.');
    } finally {
      setConsultSubmitting(false);
    }
  }

  const navTabs = [
    { id: 'home', en: 'SoilTest Home', kn: 'ಮುಖಪುಟ' },
    { id: 'verify', en: 'Enter / Verify', kn: 'ಮಾಹಿತಿ ನಮೂದು' },
    { id: 'dashboard', en: 'Soil Dashboard', kn: 'ಮಣ್ಣಿನ ವರದಿ', disabled: !analysis },
    { id: 'nutrition', en: 'Nutrition Plan', kn: 'ಪೋಷಣಾ ಯೋಜನೆ', disabled: !analysis },
    { id: 'expert', en: 'Expert Connect', kn: 'ತಜ್ಞರ ಸಂಪರ್ಕ', disabled: !analysis },
    { id: 'progress', en: 'Soil Progress', kn: 'ಪ್ರಗತಿ' },
  ];

  return (
    <div className="kk-home-stack">
      {/* Top 6-Screen Navigation Pills */}
      <div
        style={{
          display: 'flex',
          gap: 8,
          overflowX: 'auto',
          paddingBottom: 4,
        }}
        role="tablist"
        aria-label={isKn ? 'ಮಣ್ಣು ಪರೀಕ್ಷಾ ಹಂತಗಳು' : 'SoilTest Screens'}
      >
        {navTabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={screen === tab.id}
            disabled={tab.disabled}
            onClick={() => setScreen(tab.id)}
            className={screen === tab.id ? 'btn-primary' : 'btn-secondary'}
            style={{
              minHeight: 42,
              padding: '6px 14px',
              fontSize: 13,
              whiteSpace: 'nowrap',
              opacity: tab.disabled ? 0.45 : 1,
            }}
          >
            {isKn ? tab.kn : tab.en}
          </button>
        ))}
      </div>

      {/* =====================================================================
          SCREEN 1 — SoilTest Home
         ===================================================================== */}
      {screen === 'home' && (
        <>
          <section className="kk-banner-card">
            <div>
              <span className="kk-banner-eyebrow">
                {isKn ? 'ಗದಗ ಕಡಲೆ ಮಣ್ಣು ಬುದ್ಧಿಮತ್ತೆ' : '3-Level Soil Intelligence · Gadag'}
              </span>
              <h2 className="kk-banner-title">
                {isKn
                  ? 'ನಿಮ್ಮ ಹೊಲದ ಮಣ್ಣನ್ನು ಅರಿಯಿರಿ, ಸರಿಯಾದ ಗೊಬ್ಬರ ನೀಡಿ'
                  : 'Understand Your Soil & Optimize Bengal Gram Nutrition'}
              </h2>
              <p className="kk-banner-desc">
                {isKn
                  ? 'ಸರ್ಕಾರಿ ಮಣ್ಣು ಆರೋಗ್ಯ ಕಾರ್ಡ್ (SHC) ಮೌಲ್ಯಗಳನ್ನು ನಮೂದಿಸಿ ಅಥವಾ 17 ಪ್ಯಾರಾಮೀಟರ್‌ಗಳ ವೈಜ್ಞಾನಿಕ ವಿಶ್ಲೇಷಣೆ ಪಡೆಯಿರಿ.'
                  : 'Verify your Soil Health Card values, check Bengal gram suitability, calculate exact fertilizer & cost, and connect with KVK Hulkoti experts.'}
              </p>
              <button type="button" className="kk-banner-cta" onClick={() => setScreen('verify')}>
                <span>{isKn ? 'ಮಣ್ಣು ಪರೀಕ್ಷೆ ಪ್ರಾರಂಭಿಸಿ' : 'Start Soil Analysis'}</span>
                <ChevronRight size={16} aria-hidden="true" />
              </button>
            </div>
            <div className="kk-banner-art">
              <SoilRootsIllustration size={88} />
            </div>
          </section>

          <div className="kk-quick-grid">
            <a
              href="https://soilhealth.dac.gov.in/home"
              target="_blank"
              rel="noreferrer"
              className="kk-quick-tile"
            >
              <FileText size={38} color="#176B45" />
              <span className="kk-quick-tile-label">
                {isKn ? 'ಸರ್ಕಾರಿ SHC ಪೋರ್ಟಲ್' : 'Govt Soil Health Card'}
              </span>
            </a>

            <button
              type="button"
              className="kk-quick-tile"
              onClick={() => setScreen('verify')}
            >
              <QrCode size={38} color="#176B45" />
              <span className="kk-quick-tile-label">
                {isKn ? 'QR / OCR ಸ್ಕ್ಯಾನ್' : 'Scan QR / Paste OCR'}
              </span>
            </button>

            <button
              type="button"
              className="kk-quick-tile"
              onClick={() => setScreen('verify')}
            >
              <Upload size={38} color="#176B45" />
              <span className="kk-quick-tile-label">
                {isKn ? 'ವರದಿ ಅಪ್‌ಲೋಡ್' : 'Upload Soil Report'}
              </span>
            </button>

            <button
              type="button"
              className="kk-quick-tile"
              onClick={() => setScreen('verify')}
            >
              <FarmingToolsIllustration size={46} />
              <span className="kk-quick-tile-label">
                {isKn ? 'ಕೈಯಾರೆ ನಮೂದು' : 'Manual Entry (17 Params)'}
              </span>
            </button>

            <button
              type="button"
              className="kk-quick-tile"
              onClick={() => {
                setMeasurements((p) => ({ ...p, local_soil_class: 'Yere Bhumi' }));
                setScreen('verify');
              }}
            >
              <SoilRootsIllustration size={46} />
              <span className="kk-quick-tile-label">
                {isKn ? 'ಮಣ್ಣು ಗುರುತಿಸಿ (ಎರೆ/ಮಸರಿ)' : 'Identify Soil (Yere/Masari)'}
              </span>
            </button>

            <button
              type="button"
              className="kk-quick-tile"
              onClick={() => (analysis ? setScreen('nutrition') : setScreen('verify'))}
            >
              <HarvestProfitIllustration size={46} />
              <span className="kk-quick-tile-label">
                {isKn ? 'ಪೋಷಣಾ ಸಲಹೆಗಾರ' : 'Nutrition Advisor'}
              </span>
            </button>

            <button
              type="button"
              className="kk-quick-tile"
              onClick={() => setShowLabsModal((p) => !p)}
            >
              <MapPin size={38} color="#176B45" />
              <span className="kk-quick-tile-label">
                {isKn ? 'ಹತ್ತಿರದ ಪ್ರಯೋಗಾಲಯ' : 'Nearby Laboratories'}
              </span>
            </button>

            <button
              type="button"
              className="kk-quick-tile"
              onClick={() => (analysis ? setScreen('expert') : setScreen('verify'))}
            >
              <AssistantVoiceIllustration size={46} />
              <span className="kk-quick-tile-label">
                {isKn ? 'ತಜ್ಞರ ಸಂಪರ್ಕ' : 'Expert Connect'}
              </span>
            </button>

            <button
              type="button"
              className="kk-quick-tile"
              onClick={() => setScreen('progress')}
            >
              <FieldRecordIllustration size={46} />
              <span className="kk-quick-tile-label">
                {isKn ? 'ಹಿಂದಿನ ವರದಿಗಳು' : 'Previous Reports'}
              </span>
            </button>
          </div>

          {showLabsModal && (
            <section className="section-card">
              <div className="section-card-header">
                <h3 className="section-card-title">
                  {isKn ? 'ಗದಗ ಜಿಲ್ಲೆಯ ಅಧಿಕೃತ ಮಣ್ಣು ಪ್ರಯೋಗಾಲಯಗಳು' : 'Verified Gadag Soil Testing Laboratories'}
                </h3>
              </div>
              <div className="section-card-body" style={{ padding: 16, display: 'grid', gap: 10 }}>
                {labs.map((lab) => (
                  <div
                    key={lab.id}
                    style={{
                      border: '1px solid var(--border-hairline)',
                      borderRadius: 12,
                      padding: 12,
                      backgroundColor: 'var(--bg-canvas)',
                    }}
                  >
                    <div style={{ fontWeight: 700, fontSize: 14 }}>{lab.name}</div>
                    <div style={{ fontSize: 12.5, color: 'var(--ink-secondary)', marginTop: 2 }}>
                      {lab.type} · {lab.taluk}
                    </div>
                    <a
                      href={lab.portal}
                      target="_blank"
                      rel="noreferrer"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        marginTop: 6,
                        fontSize: 12.5,
                        fontWeight: 700,
                        color: 'var(--primary-green)',
                      }}
                    >
                      <span>{isKn ? 'ಪೋರ್ಟಲ್ ನೋಡಿ' : 'Official Portal'}</span>
                      <ExternalLink size={13} />
                    </a>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}

      {/* =====================================================================
          SCREEN 2 — Soil Report Verification (17 Parameters)
         ===================================================================== */}
      {screen === 'verify' && (
        <form onSubmit={handleAnalyze} className="kk-home-stack">
          <section className="section-card">
            <div className="section-card-header">
              <h2 className="section-card-title">
                {isKn ? 'ಹಂತ 1: ವರದಿ ಸ್ಕ್ಯಾನ್ / ಪಠ್ಯ ಪರಿಶೀಲನೆ (ಐಚ್ಛಿಕ)' : 'Step 1: Upload / Paste SHC Report Text (Optional)'}
              </h2>
              <div className="section-card-sub">
                {isKn
                  ? 'ಪರೀಕ್ಷಿಸದ ಮೌಲ್ಯಗಳನ್ನು ಖಾಲಿ ಬಿಡಿ — ಅವುಗಳನ್ನು "Not Tested" ಎಂದು ತೋರಿಸಲಾಗುತ್ತದೆ.'
                  : 'Leave unavailable lab values blank — missing fields remain "Not Tested" and are never guessed.'}
              </div>
            </div>
            <div className="section-card-body" style={{ padding: 16, display: 'grid', gap: 10 }}>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                <label className="btn-secondary" style={{ cursor: 'pointer' }}>
                  <Upload size={16} />
                  <span>{isKn ? 'ವರದಿ ಫೈಲ್ ಆಯ್ಕೆ' : 'Attach Report Image/PDF'}</span>
                  <input
                    type="file"
                    accept="image/*,.pdf,.txt"
                    style={{ display: 'none' }}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) setUploadedPreviewName(f.name);
                    }}
                  />
                </label>
                {uploadedPreviewName && (
                  <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--primary-green)' }}>
                    {uploadedPreviewName}
                  </span>
                )}
              </div>

              <textarea
                className="form-textarea"
                rows={3}
                value={ocrText}
                onChange={(e) => setOcrText(e.target.value)}
                placeholder={
                  isKn
                    ? 'SHC ಪಠ್ಯ ಅಥವಾ QR ಡೇಟಾ ಇಲ್ಲಿ ಅಂಟಿಸಿ (ಉದಾ: pH: 8.1, EC: 0.7, OC: 0.42, N: 210, P: 12, K: 310, Zn: 0.45)'
                    : 'Paste SHC text or QR payload (e.g. pH: 8.1, EC: 0.7, OC: 0.42, N: 210, P: 12, K: 310, Zn: 0.45)'
                }
                style={{ width: '100%', padding: 10 }}
              />
              <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                <button type="button" className="btn-secondary" onClick={handleOcrParse}>
                  {isKn ? 'ಮೌಲ್ಯಗಳನ್ನು ತುಂಬಿ' : 'Extract Values to Form'}
                </button>
                {ocrNotice && <span style={{ fontSize: 13, color: 'var(--primary-green)' }}>{ocrNotice}</span>}
              </div>
            </div>
          </section>

          <section className="section-card">
            <div className="section-card-header">
              <h2 className="section-card-title">
                {isKn ? 'ಹಂತ 2: ಹೊಲ ಮತ್ತು ಮಣ್ಣಿನ ವಿವರಗಳು' : 'Step 2: Plot Context & Standard 12 SHC Parameters'}
              </h2>
            </div>
            <div className="section-card-body" style={{ padding: 16, display: 'grid', gap: 14 }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 12 }}>
                <div>
                  <label className="form-label" htmlFor="st-farmer">{isKn ? 'ರೈತರ ಹೆಸರು' : 'Farmer Name'}</label>
                  <input id="st-farmer" className="form-input" style={{ width: '100%' }} value={farmerName} onChange={(e) => setFarmerName(e.target.value)} />
                </div>
                <div>
                  <label className="form-label" htmlFor="st-taluk">{isKn ? 'ತಾಲೂಕು' : 'Gadag Taluk'}</label>
                  <select id="st-taluk" className="form-select" style={{ width: '100%' }} value={talukId} onChange={(e) => setTalukId(e.target.value)}>
                    {taluksList.map((tk) => (
                      <option key={tk.id} value={tk.id}>{isKn ? tk.name_kn : tk.name_en}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="form-label" htmlFor="st-soil-class">{isKn ? 'ಸ್ಥಳೀಯ ಮಣ್ಣಿನ ವಿಧ' : 'Local Soil Type'}</label>
                  <select
                    id="st-soil-class"
                    className="form-select"
                    style={{ width: '100%' }}
                    value={measurements.local_soil_class}
                    onChange={(e) => setMeasurements((p) => ({ ...p, local_soil_class: e.target.value }))}
                  >
                    <option value="Yere Bhumi">Yere Bhumi (Black Cotton / Vertisol)</option>
                    <option value="Masari">Masari (Red Upland / Alfisol)</option>
                    <option value="Mixed">Mixed Black & Red</option>
                    <option value="Unknown">Unknown</option>
                  </select>
                </div>
                <div>
                  <label className="form-label" htmlFor="st-regime">{isKn ? 'ನೀರಾವರಿ ಪದ್ಧತಿ' : 'Cultivation Regime'}</label>
                  <select id="st-regime" className="form-select" style={{ width: '100%' }} value={irrigationRegime} onChange={(e) => setIrrigationRegime(e.target.value)}>
                    <option value="rainfed">{isKn ? 'ಮಳೆಯಾಶ್ರಿತ (Rainfed)' : 'Rainfed Bengal Gram'}</option>
                    <option value="residual_moisture">{isKn ? 'ಉಳಿಕೆ ತೇವಾಂಶ' : 'Residual Moisture'}</option>
                    <option value="irrigated">{isKn ? 'ನೀರಾವರಿ (Irrigated)' : 'Irrigated Bengal Gram'}</option>
                  </select>
                </div>
                <div>
                  <label className="form-label" htmlFor="st-acres">{isKn ? 'ವಿಸ್ತೀರ್ಣ' : 'Farm Area'}</label>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input id="st-acres" type="number" step="0.25" min="0.25" className="form-input mono-num" style={{ flex: 1 }} value={acreage} onChange={(e) => setAcreage(e.target.value)} />
                    <select aria-label="Area Unit" className="form-select" style={{ width: 110 }} value={areaUnit} onChange={(e) => setAreaUnit(e.target.value)}>
                      <option value="acres">Acres</option>
                      <option value="hectares">Hectares</option>
                      <option value="guntas">Guntas</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="form-label" htmlFor="st-variety">{isKn ? 'ತಳಿ' : 'Bengal Gram Variety'}</label>
                  <select id="st-variety" className="form-select" style={{ width: '100%' }} value={variety} onChange={(e) => setVariety(e.target.value)}>
                    <option value="JG-11">JG-11 (Wilt-Resistant)</option>
                    <option value="JAKI-9218">JAKI-9218 (Wilt-Resistant)</option>
                    <option value="Super Annigeri-1">Super Annigeri-1</option>
                    <option value="JG-14">JG-14</option>
                    <option value="Kabuli Kripa">Kabuli Kripa</option>
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
                {[
                  ['ph', 'Soil pH', 'e.g. 7.8'],
                  ['ec_ds_m', 'EC (dS/m)', 'e.g. 0.65'],
                  ['organic_carbon_pct', 'Organic Carbon (%)', 'e.g. 0.45'],
                  ['nitrogen_kg_ha', 'Available N (kg/ha)', 'e.g. 240'],
                  ['phosphorus_kg_ha', 'Available P (kg/ha)', 'e.g. 14'],
                  ['potassium_kg_ha', 'Available K (kg/ha)', 'e.g. 290'],
                  ['sulphur_ppm', 'Sulphur S (ppm)', 'e.g. 9'],
                  ['zinc_ppm', 'Zinc Zn (ppm)', 'e.g. 0.45'],
                  ['iron_ppm', 'Iron Fe (ppm)', 'e.g. 3.8'],
                  ['boron_ppm', 'Boron B (ppm)', 'e.g. 0.4'],
                  ['manganese_ppm', 'Manganese Mn (ppm)', 'Not Tested'],
                  ['copper_ppm', 'Copper Cu (ppm)', 'Not Tested'],
                ].map(([field, label, pholder]) => (
                  <div key={field}>
                    <label className="form-label" htmlFor={`m-${field}`} style={{ fontSize: 12.5 }}>{label}</label>
                    <input
                      id={`m-${field}`}
                      type="number"
                      step="any"
                      className="form-input mono-num"
                      style={{ width: '100%' }}
                      placeholder={pholder}
                      value={measurements[field]}
                      onChange={(e) => setMeasurements((p) => ({ ...p, [field]: e.target.value }))}
                    />
                  </div>
                ))}
              </div>

              <button
                type="button"
                className="btn-secondary"
                onClick={() => setShowAdvancedInputs((p) => !p)}
                style={{ justifyContent: 'space-between' }}
              >
                <span>
                  {isKn ? 'ಹೆಚ್ಚುವರಿ 5 ಪ್ರಯೋಗಾಲಯ ಪ್ಯಾರಾಮೀಟರ್‌ಗಳು (CEC, ESP, SAR, BS, CaCO3)' : 'Optional Advanced Parameters (CEC, ESP, SAR, BS, CaCO3, Depth)'}
                </span>
                {showAdvancedInputs ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
              </button>

              {showAdvancedInputs && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 10, padding: 12, backgroundColor: 'var(--bg-subtle)', borderRadius: 12 }}>
                  {[
                    ['cec_cmol_kg', 'CEC (cmol(+)/kg)'],
                    ['esp_pct', 'ESP (%)'],
                    ['sar', 'SAR'],
                    ['base_saturation_pct', 'Base Saturation (%)'],
                    ['caco3_pct', 'Free CaCO3 (%)'],
                    ['exchangeable_ca_bs_pct', 'Exch. Ca (% BS)'],
                    ['exchangeable_mg_bs_pct', 'Exch. Mg (% BS)'],
                    ['effective_depth_cm', 'Soil Depth (cm)'],
                    ['waterlogging_hours', 'Waterlogging (hrs)'],
                  ].map(([field, label]) => (
                    <div key={field}>
                      <label className="form-label" htmlFor={`m-${field}`} style={{ fontSize: 12 }}>{label}</label>
                      <input
                        id={`m-${field}`}
                        type="number"
                        step="any"
                        className="form-input mono-num"
                        style={{ width: '100%' }}
                        placeholder="Not Tested"
                        value={measurements[field]}
                        onChange={(e) => setMeasurements((p) => ({ ...p, [field]: e.target.value }))}
                      />
                    </div>
                  ))}
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600 }}>
                    <input
                      type="checkbox"
                      checked={measurements.poor_drainage}
                      onChange={(e) => setMeasurements((p) => ({ ...p, poor_drainage: e.target.checked }))}
                    />
                    <span>{isKn ? 'ನೀರು ನಿಲ್ಲುವ ಸಮಸ್ಯೆ' : 'Poor Drainage'}</span>
                  </label>
                </div>
              )}

              {analyzeError && (
                <div style={{ color: 'var(--alert-red)', fontWeight: 600, fontSize: 13.5 }}>{analyzeError}</div>
              )}

              <button type="submit" className="btn-primary" disabled={analyzing}>
                <CheckCircle2 size={18} />
                <span>
                  {analyzing
                    ? isKn ? 'ವಿಶ್ಲೇಷಿಸಲಾಗುತ್ತಿದೆ...' : 'Analyzing Soil...'
                    : isKn ? 'ಖಚಿತಪಡಿಸಿ ಮತ್ತು ವಿಶ್ಲೇಷಿಸಿ' : 'Confirm & Analyze Soil'}
                </span>
              </button>
            </div>
          </section>
        </form>
      )}

      {/* =====================================================================
          SCREEN 3 — Soil Health Dashboard (3-Level Analysis + 8-Q Report)
         ===================================================================== */}
      {screen === 'dashboard' && analysis && (
        <div className="kk-home-stack">
          <div
            style={{
              backgroundColor: 'var(--warm-cream)',
              border: '1px solid #EAD9AF',
              borderRadius: 12,
              padding: '10px 14px',
              fontSize: 12.5,
              fontWeight: 600,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 8,
            }}
          >
            <span>{analysis.disclaimer}</span>
            <div style={{ display: 'flex', gap: 8 }}>
              <ReadAloudButton
                speakKey="soil_report_8q"
                textEn={`${analysis.farmer_report.what_is_problem_en} ${analysis.farmer_report.what_to_do_en}`}
                textKn={`${analysis.farmer_report.what_is_problem_kn} ${analysis.farmer_report.what_to_do_kn}`}
              />
              <button
                type="button"
                className="btn-secondary"
                style={{ minHeight: 38, padding: '4px 10px', fontSize: 12.5 }}
                onClick={() => window.print()}
              >
                <Printer size={14} />
                <span>{isKn ? 'PDF ಮುದ್ರಿಸಿ' : 'Print / Save PDF'}</span>
              </button>
              <Link
                to={`/app/help-desk?source=soiltest&summary=${encodeURIComponent(analysis.consultation_summary)}`}
                className="btn-primary"
                style={{ minHeight: 38, padding: '4px 12px', fontSize: 12.5 }}
              >
                <span>{isKn ? 'KVK ಮಣ್ಣು ತಜ್ಞರನ್ನು ಕೇಳಿ' : 'Ask KVK Soil Expert'}</span>
              </Link>
            </div>
          </div>

          {/* Suitability & Soil Cross-Section Card */}
          <section className="section-card">
            <div className="section-card-body" style={{ padding: 16, display: 'grid', gridTemplateColumns: 'auto 1fr', gap: 16, alignItems: 'center' }}>
              <SoilRootsIllustration size={76} />
              <div>
                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--primary-green)', textTransform: 'uppercase' }}>
                  {isKn ? 'ಹಂತ 2: ಕಡಲೆ ಬೆಳೆ ಯೋಗ್ಯತೆ' : 'Level 2: Bengal Gram Suitability'}
                </div>
                <h2 style={{ margin: '4px 0', fontSize: 21, fontWeight: 700 }}>
                  {analysis.level2_suitability.classification}
                </h2>
                <ul style={{ margin: '6px 0 0', paddingLeft: 18, fontSize: 13.5, color: 'var(--ink-secondary)' }}>
                  {analysis.level2_suitability.reasons.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              </div>
            </div>
          </section>

          {/* Problem-Soil Alerts */}
          {analysis.problem_soils.length > 0 && (
            <section className="section-card">
              <div className="section-card-header">
                <h3 className="section-card-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <ShieldAlert size={18} color="#B91C1C" />
                  <span>{isKn ? 'ಮಣ್ಣಿನ ಸಮಸ್ಯೆಗಳ ಪತ್ತೆ' : 'Problem-Soil Diagnostics'}</span>
                </h3>
              </div>
              <div className="section-card-body" style={{ padding: 16, display: 'grid', gap: 10 }}>
                {analysis.problem_soils.map((p) => (
                  <div
                    key={p.id}
                    style={{
                      borderLeft: `4px solid ${p.severity === 'alert' ? '#B91C1C' : '#F2B84B'}`,
                      backgroundColor: p.severity === 'alert' ? '#FEF2F2' : '#FFF8E7',
                      padding: 12,
                      borderRadius: 10,
                    }}
                  >
                    <div style={{ fontWeight: 700, fontSize: 14.5 }}>{p.name}</div>
                    <div style={{ fontSize: 13, marginTop: 4 }}>{p.meaning}</div>
                    <div style={{ fontSize: 12.5, color: 'var(--ink-secondary)', marginTop: 4 }}>
                      <strong>{isKn ? 'ಬೆಳೆ ಮೇಲಿನ ಪರಿಣಾಮ:' : 'Crop Impact:'}</strong> {p.impact_on_bengal_gram}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* 8-Question Bilingual Report */}
          <section className="section-card">
            <div className="section-card-header">
              <h3 className="section-card-title">
                {isKn ? 'ನಿಮ್ಮ ಹೊಲದ 8 ಪ್ರಶ್ನೆಗಳ ವರದಿ (ಕನ್ನಡ / English)' : 'Personalized 8-Question Farmer Report'}
              </h3>
            </div>
            <div className="section-card-body" style={{ padding: 16, display: 'grid', gap: 10 }}>
              {[
                ['1. What is the problem? / ಸಮಸ್ಯೆ ಏನು?', analysis.farmer_report.what_is_problem_en, analysis.farmer_report.what_is_problem_kn],
                ['2. Why is it happening? / ಏಕೆ ಆಗುತ್ತಿದೆ?', analysis.farmer_report.why_happening_en, analysis.farmer_report.why_happening_kn],
                ['3. How will it affect my crop? / ಬೆಳೆಗೆ ಏನು ಪರಿಣಾಮ?', analysis.farmer_report.crop_impact_en, analysis.farmer_report.crop_impact_kn],
                ['4. What should I do? / ನಾನು ಏನು ಮಾಡಬೇಕು?', analysis.farmer_report.what_to_do_en, analysis.farmer_report.what_to_do_kn],
                ['5. How much should I apply? / ಎಷ್ಟು ಹಾಕಬೇಕು?', analysis.farmer_report.how_much_en, analysis.farmer_report.how_much_kn],
                ['6. When should I apply it? / ಯಾವಾಗ ಹಾಕಬೇಕು?', analysis.farmer_report.when_to_apply_en, analysis.farmer_report.when_to_apply_kn],
                ['7. What will it cost? / ವೆಚ್ಚ ಎಷ್ಟು?', analysis.farmer_report.estimated_cost_en, analysis.farmer_report.estimated_cost_kn],
                ['8. Should I consult an expert? / ತಜ್ಞರನ್ನು ಕೇಳಬೇಕೇ?', analysis.farmer_report.expert_advice_en, analysis.farmer_report.expert_advice_kn],
              ].map(([q, enText, knText]) => (
                <div key={q} style={{ border: '1px solid var(--border-hairline)', borderRadius: 12, padding: 12 }}>
                  <div style={{ fontWeight: 700, fontSize: 13.5, color: 'var(--primary-green)' }}>{q}</div>
                  <div style={{ fontSize: 13.5, marginTop: 4 }}>{isKn ? knText : enText}</div>
                </div>
              ))}
            </div>
          </section>

          {/* Expandable 17-Parameter Details & Level 3 Gadag Regional Disclaimer */}
          <section className="section-card">
            <div className="section-card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h3 className="section-card-title">
                  {isKn ? `ಪೋಷಕಾಂಶ ವಿವರ (${analysis.tested_parameter_count}/17 ಪರೀಕ್ಷಿತ)` : `Nutrient Details (${analysis.tested_parameter_count}/17 Tested)`}
                </h3>
                <div className="section-card-sub">{analysis.level3_gadag_context.disclaimer}</div>
              </div>
              <button type="button" className="btn-secondary" onClick={() => setShowAdvancedResults((p) => !p)}>
                {showAdvancedResults ? (isKn ? 'ಮರೆಮಾಡಿ' : 'Hide') : (isKn ? 'ವಿವರ ನೋಡಿ' : 'Expand All')}
              </button>
            </div>

            {showAdvancedResults && (
              <div className="section-card-body" style={{ padding: 16, display: 'grid', gap: 10 }}>
                {analysis.nutrients.map((n) => (
                  <div key={n.key} style={{ border: '1px solid var(--border-hairline)', borderRadius: 10, padding: 10, display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                    <div>
                      <strong>{n.parameter_name}</strong>
                      <div style={{ fontSize: 12, color: 'var(--ink-secondary)' }}>
                        Ref: {n.reference_range} · {n.scientific_reference}
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div className="mono-num" style={{ fontWeight: 700 }}>{n.measured_display}</div>
                      <span style={{ fontSize: 12, fontWeight: 700, color: n.status === 'Deficient' ? '#B91C1C' : '#176B45' }}>
                        {n.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* =====================================================================
          SCREEN 4 — Nutrition Plan
         ===================================================================== */}
      {screen === 'nutrition' && analysis && (
        <div className="kk-home-stack">
          <section className="section-card">
            <div className="section-card-header">
              <h2 className="section-card-title">
                {isKn ? 'ಕಡಲೆ ಪೋಷಣಾ ಮತ್ತು ವೆಚ್ಚ ಯೋಜನೆ' : 'Bengal Gram Nutrition & Fertilizer Calculator'}
              </h2>
              <div className="section-card-sub">
                {analysis.nutrition_plan.regime_label} · {analysis.nutrition_plan.rule_source}
              </div>
            </div>
            <div className="section-card-body" style={{ padding: 16, display: 'grid', gap: 14 }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
                <div style={{ backgroundColor: 'var(--soft-mint)', padding: 12, borderRadius: 12 }}>
                  <div style={{ fontSize: 12, fontWeight: 600 }}>SSP / Acre</div>
                  <div className="mono-num" style={{ fontSize: 20, fontWeight: 700 }}>
                    {analysis.nutrition_plan.products_per_acre.ssp_kg} kg
                  </div>
                </div>
                <div style={{ backgroundColor: 'var(--soft-mint)', padding: 12, borderRadius: 12 }}>
                  <div style={{ fontSize: 12, fontWeight: 600 }}>Urea / Acre</div>
                  <div className="mono-num" style={{ fontSize: 20, fontWeight: 700 }}>
                    {analysis.nutrition_plan.products_per_acre.urea_kg} kg
                  </div>
                </div>
                <div style={{ backgroundColor: 'var(--warm-cream)', padding: 12, borderRadius: 12 }}>
                  <div style={{ fontSize: 12, fontWeight: 600 }}>ZnSO4 / Acre</div>
                  <div className="mono-num" style={{ fontSize: 20, fontWeight: 700 }}>
                    {analysis.nutrition_plan.products_per_acre.znso4_kg} kg
                  </div>
                </div>
                <div style={{ backgroundColor: 'var(--warm-cream)', padding: 12, borderRadius: 12 }}>
                  <div style={{ fontSize: 12, fontWeight: 600 }}>
                    {isKn ? `ಒಟ್ಟು ವೆಚ್ಚ (${analysis.acreage} ಎಕರೆ)` : `Total Est. Cost (${analysis.acreage} ac)`}
                  </div>
                  <div className="mono-num" style={{ fontSize: 20, fontWeight: 700, color: 'var(--primary-green)' }}>
                    ₹{Number(analysis.nutrition_plan.estimated_total_cost_inr).toLocaleString('en-IN')}
                  </div>
                </div>
              </div>

              <div>
                <h3 style={{ margin: '0 0 8px', fontSize: 15 }}>
                  {isKn ? 'ಗೊಬ್ಬರ ಹಾಕುವ ವೇಳಾಪಟ್ಟಿ' : 'Application Schedule'}
                </h3>
                <div style={{ display: 'grid', gap: 8 }}>
                  {analysis.nutrition_plan.application_schedule.map((step, i) => (
                    <div key={i} style={{ border: '1px solid var(--border-hairline)', borderRadius: 10, padding: 10 }}>
                      <div style={{ fontWeight: 700, fontSize: 13, color: 'var(--primary-green)' }}>{step.timing}</div>
                      <div style={{ fontSize: 13.5, marginTop: 2 }}>{step.action}</div>
                    </div>
                  ))}
                </div>
              </div>

              <Link
                to={`/app/help-desk?source=soiltest&summary=${encodeURIComponent(analysis.consultation_summary)}`}
                className="btn-secondary"
                style={{ width: 'fit-content' }}
              >
                <span>{isKn ? 'ತಜ್ಞರೊಂದಿಗೆ ಶಿಫಾರಸು ಪರಿಶೀಲಿಸಿ' : 'Verify Recommendation with Expert'}</span>
              </Link>
            </div>
          </section>
        </div>
      )}

      {/* =====================================================================
          SCREEN 5 — Expert Consultation
         ===================================================================== */}
      {screen === 'expert' && analysis && (
        <div className="kk-home-stack">
          <section className="section-card">
            <div className="section-card-header">
              <h2 className="section-card-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <UserCheck size={19} color="#176B45" />
                <span>{isKn ? 'ಪರಿಶೀಲಿತ ಕೃಷಿ ತಜ್ಞರ ಸಂಪರ್ಕ' : 'Verified Agricultural Expert Connect'}</span>
              </h2>
            </div>
            <form onSubmit={handleExpertSubmit} className="section-card-body" style={{ padding: 16, display: 'grid', gap: 14 }}>
              <div style={{ display: 'grid', gap: 10 }}>
                {analysis.matched_experts.map((exp, idx) => (
                  <label
                    key={exp.specialist_role}
                    style={{
                      border: selectedExpertIdx === idx ? '2px solid var(--primary-green)' : '1px solid var(--border-hairline)',
                      backgroundColor: selectedExpertIdx === idx ? 'var(--soft-mint)' : '#FFFFFF',
                      borderRadius: 12,
                      padding: 12,
                      cursor: 'pointer',
                      display: 'block',
                    }}
                  >
                    <input
                      type="radio"
                      name="expert_select"
                      checked={selectedExpertIdx === idx}
                      onChange={() => setSelectedExpertIdx(idx)}
                      style={{ marginRight: 8 }}
                    />
                    <strong>{exp.specialist_role}</strong> — {exp.institution_name}
                    <div style={{ fontSize: 12.5, color: 'var(--ink-secondary)', marginTop: 4 }}>{exp.reason}</div>
                  </label>
                ))}
              </div>

              <div style={{ backgroundColor: 'var(--bg-subtle)', padding: 12, borderRadius: 10, fontSize: 12.5 }}>
                <strong>{isKn ? 'ಹಂಚಿಕೊಳ್ಳುವ ಮಣ್ಣಿನ ಸಾರಾಂಶ:' : 'Soil Summary to Share:'}</strong>
                <div style={{ marginTop: 4 }}>{analysis.consultation_summary}</div>
              </div>

              <textarea
                className="form-textarea"
                rows={3}
                value={consultQuestion}
                onChange={(e) => setConsultQuestion(e.target.value)}
                placeholder={isKn ? 'ತಜ್ಞರಿಗೆ ನಿಮ್ಮ ಪ್ರಶ್ನೆಯನ್ನು ಬರೆಯಿರಿ...' : 'Write your question for the specialist...'}
                style={{ width: '100%', padding: 10 }}
              />

              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13.5, fontWeight: 600 }}>
                <input
                  type="checkbox"
                  checked={farmerApprovedShare}
                  onChange={(e) => setFarmerApprovedShare(e.target.checked)}
                />
                <span>
                  {isKn
                    ? 'ನನ್ನ ಮಣ್ಣಿನ ವರದಿ ಸಾರಾಂಶವನ್ನು ತಜ್ಞರೊಂದಿಗೆ ಹಂಚಿಕೊಳ್ಳಲು ನಾನು ಒಪ್ಪುತ್ತೇನೆ.'
                    : 'I approve sharing this confirmed soil summary with the selected institution.'}
                </span>
              </label>

              {consultStatusMsg && (
                <div style={{ fontWeight: 700, color: 'var(--primary-green)', fontSize: 13.5 }}>{consultStatusMsg}</div>
              )}

              <button type="submit" className="btn-primary" disabled={!farmerApprovedShare || consultSubmitting}>
                {consultSubmitting ? 'Submitting...' : isKn ? 'ಸಮಾಲೋಚನೆ ವಿನಂತಿ ಕಳುಹಿಸಿ' : 'Submit Consultation Request'}
              </button>
            </form>
          </section>
        </div>
      )}

      {/* =====================================================================
          SCREEN 6 — Soil Progress
         ===================================================================== */}
      {screen === 'progress' && (
        <section className="section-card">
          <div className="section-card-header">
            <h2 className="section-card-title">
              {isKn ? 'ಹಿಂದಿನ ಮಣ್ಣು ಪರೀಕ್ಷಾ ವರದಿಗಳು ಮತ್ತು ಪ್ರಗತಿ' : 'Previous Lab Reports & Soil Progress'}
            </h2>
          </div>
          <div className="section-card-body" style={{ padding: 16, display: 'grid', gap: 10 }}>
            {reportsHistory.length === 0 ? (
              <p style={{ margin: 0, color: 'var(--ink-secondary)' }}>
                {isKn
                  ? 'ಇನ್ನೂ ಯಾವುದೇ ಮಣ್ಣಿನ ವರದಿ ವಿಶ್ಲೇಷಿಸಿಲ್ಲ. ಪ್ರಾರಂಭಿಸಲು "ಮಾಹಿತಿ ನಮೂದು" ತೆರೆಯಿರಿ.'
                  : 'No soil reports analyzed in this session yet. Run a soil analysis to track pH, OC, and nutrient trends.'}
              </p>
            ) : (
              reportsHistory.map((r) => (
                <div key={r.id} style={{ border: '1px solid var(--border-hairline)', borderRadius: 12, padding: 12, display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                  <div>
                    <strong>{r.farmer_name} · {r.taluk_id.toUpperCase()}</strong>
                    <div style={{ fontSize: 12.5, color: 'var(--ink-secondary)' }}>
                      {r.variety} ({r.irrigation_regime}) · {r.tested_parameter_count}/17 params
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontWeight: 700, color: 'var(--primary-green)' }}>{r.suitability}</div>
                    <div className="mono-num" style={{ fontSize: 12.5 }}>
                      pH: {r.ph ?? 'Not Tested'} · OC: {r.organic_carbon_pct ?? 'Not Tested'}%
                    </div>
                  </div>
                </div>
              ))
            )}
            {consultHistory.length > 0 && (
              <div style={{ marginTop: 8 }}>
                <h3 style={{ fontSize: 14, margin: '0 0 6px' }}>
                  {isKn ? 'ತಜ್ಞರ ಸಮಾಲೋಚನೆ ಇತಿಹಾಸ' : 'Expert Consultation History'}
                </h3>
                {consultHistory.map((c) => (
                  <div key={c.id} style={{ border: '1px solid var(--border-hairline)', borderRadius: 10, padding: 10, marginTop: 6, fontSize: 13 }}>
                    <strong>{c.specialist_role}</strong> ({c.institution_name}) — <span>{c.status}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
