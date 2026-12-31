import { useMemo, useState } from 'react';
import {
  Calendar,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Droplets,
  MapPin,
  PhoneCall,
  Trash2,
} from 'lucide-react';
import { DroneSprayIllustration } from '../components/illustrations/AgriIllustrations';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';

const STORAGE_KEY = 'kk_drone_bookings_v1';

const PLANS = [
  {
    id: 'standard',
    ratePerAcre: 450,
    enName: 'Standard Drone Spray',
    knName: 'ಸಾಮಾನ್ಯ ಡ್ರೋನ್ ಸಿಂಪರಣೆ',
    enDesc: 'Drone + licensed pilot service. Use your own organic spray (Neem oil, NSKE 5%, Trichoderma, FeSO4/ZnSO4).',
    knDesc: 'ಡ್ರೋನ್ + ಪೈಲಟ್ ಸೇವೆ. ನಿಮ್ಮ ಸ್ವಂತ ಸಾವಯವ ಔಷಧ (ಬೇವಿನ ಎಣ್ಣೆ, NSKE 5%, ಟ್ರೈಕೋಡರ್ಮಾ) ಬಳಸಿ.',
    enBadge: '1 Acre in ~5–7 min',
    knBadge: '5–7 ನಿಮಿಷದಲ್ಲಿ 1 ಎಕರೆ',
  },
  {
    id: 'with_inputs',
    ratePerAcre: 780,
    enName: 'Drone Spray + Bio-Inputs',
    knName: 'ಡ್ರೋನ್ ಸಿಂಪರಣೆ + ಜೈವಿಕ ಪೋಷಣೆ',
    enDesc: 'Includes drone spraying plus bio-input package (micronutrient foliar / Nano DAP / organic protection).',
    knDesc: 'ಡ್ರೋನ್ ಸಿಂಪರಣೆ ಜೊತೆಗೆ ಜೈವಿಕ ಪೋಷಕಾಂಶ / ನ್ಯಾನೋ ಡಿಎಪಿ / ಸಾವಯವ ರಕ್ಷಣಾ ಪ್ಯಾಕೇಜ್ ಸೇರಿದೆ.',
    enBadge: 'Best Value Package',
    knBadge: 'ಸಂಪೂರ್ಣ ಪ್ಯಾಕೇಜ್',
  },
];

const CROP_OPTIONS = [
  { id: 'bengal_gram', en: 'Bengal Gram (Kadale)', kn: 'ಕಡಲೆ (Bengal Gram)', surchargePerAcre: 0 },
  { id: 'sorghum', en: 'Sorghum (Jowar)', kn: 'ಜೋಳ (Sorghum)', surchargePerAcre: 0 },
  { id: 'groundnut', en: 'Groundnut (Shenga)', kn: 'ಶೇಂಗಾ (Groundnut)', surchargePerAcre: 0 },
  { id: 'green_gram', en: 'Green Gram (Hesaru)', kn: 'ಹೆಸರು (Green Gram)', surchargePerAcre: 0 },
  { id: 'cotton', en: 'Cotton (Hatti)', kn: 'ಹತ್ತಿ (Cotton)', surchargePerAcre: 50 },
  { id: 'chilli', en: 'Chilli (Menasinakayi)', kn: 'ಮೆಣಸಿನಕಾಯಿ (Chilli)', surchargePerAcre: 60 },
  { id: 'onion', en: 'Onion (Eerulli)', kn: 'ಈರುಳ್ಳಿ (Onion)', surchargePerAcre: 40 },
];

const PURPOSES = [
  { id: 'organic_ipm', en: 'Organic Pest Shield (NSKE / Neem)', kn: 'ಸಾವಯವ ಕೀಟ ರಕ್ಷಣೆ (ಬೇವಿನ ಕಷಾಯ)' },
  { id: 'micronutrient', en: 'Foliar Iron / Zinc (FeSO4 + ZnSO4)', kn: 'ಕಬ್ಬಿಣ / ಸತು ಪೋಷಣೆ (FeSO4 + ZnSO4)' },
  { id: 'nano_dap', en: 'Nano DAP / Growth Boost', kn: 'ನ್ಯಾನೋ ಡಿಎಪಿ / ಬೆಳೆ ಬೆಳವಣಿಗೆ' },
  { id: 'disease_care', en: 'Preventive Disease Protection', kn: 'ರೋಗ ತಡೆಗಟ್ಟುವ ಸಿಂಪರಣೆ' },
];

const TIME_SLOTS = [
  { id: 'morning', en: 'Morning (6:00 AM – 9:00 AM)', kn: 'ಬೆಳಿಗ್ಗೆ (6:00 – 9:00)', noteEn: 'Low wind, best spray absorption', noteKn: 'ಕಡಿಮೆ ಗಾಳಿ, ಉತ್ತಮ ಹೀರುವಿಕೆ' },
  { id: 'evening', en: 'Evening (4:00 PM – 6:00 PM)', kn: 'ಸಂಜೆ (4:00 – 6:00)', noteEn: 'Cool weather, safe for bees', noteKn: 'ತಂಪಾದ ಹವಾಮಾನ, ಜೇನುನೊಣಗಳಿಗೆ ಸುರಕ್ಷಿತ' },
];

function toAcres(val, unit) {
  const n = Number(val);
  if (!Number.isFinite(n) || n <= 0) return 0;
  if (unit === 'hectares') return n * 2.471;
  if (unit === 'guntas') return n / 40.0;
  return n;
}

function loadSavedBookings() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function DroneBooking() {
  const { lang, selectedTalukRecord, taluksList } = useApp();
  const { user, accountProfile } = useAuth();
  const isKn = lang === 'kn';

  const [tab, setTab] = useState('book'); // 'book' | 'bookings'
  const [planId, setPlanId] = useState('standard');
  const [cropId, setCropId] = useState('bengal_gram');
  const [landValue, setLandValue] = useState('2.0');
  const [landUnit, setLandUnit] = useState('acres'); // 'acres' | 'guntas' | 'hectares'
  const [purposeId, setPurposeId] = useState('organic_ipm');
  const [slotDate, setSlotDate] = useState(() => {
    const d = new Date(Date.now() + 86400000 * 2);
    return d.toISOString().slice(0, 10);
  });
  const [timeSlot, setTimeSlot] = useState('morning');
  const [talukId, setTalukId] = useState(selectedTalukRecord.id || 'gadag');
  const [village, setVillage] = useState('');
  const [farmerName, setFarmerName] = useState(
    accountProfile?.full_name || user?.user_metadata?.full_name || ''
  );
  const [phone, setPhone] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [successBooking, setSuccessBooking] = useState(null);
  const [bookings, setBookings] = useState(() => loadSavedBookings());

  const activePlan = PLANS.find((p) => p.id === planId) || PLANS[0];
  const activeCrop = CROP_OPTIONS.find((c) => c.id === cropId) || CROP_OPTIONS[0];
  const acres = useMemo(() => toAcres(landValue, landUnit), [landValue, landUnit]);

  const estimate = useMemo(() => {
    const baseSpray = Math.round(acres * activePlan.ratePerAcre);
    const cropAdj = Math.round(acres * activeCrop.surchargePerAcre);
    const total = baseSpray + cropAdj;
    const waterSavedLiters = Math.round(acres * 190); // ~10L drone vs ~200L manual
    const minutesEst = Math.max(5, Math.round(acres * 6));
    return { baseSpray, cropAdj, total, waterSavedLiters, minutesEst };
  }, [acres, activePlan, activeCrop]);

  function handleSubmit(e) {
    e.preventDefault();
    setErrorMsg('');
    if (acres <= 0) {
      setErrorMsg(isKn ? 'ದಯವಿಟ್ಟು ಸರಿಯಾದ ಭೂಮಿಯ ವಿಸ್ತೀರ್ಣವನ್ನು ನಮೂದಿಸಿ.' : 'Please enter a valid land area greater than 0.');
      return;
    }
    if (!farmerName.trim()) {
      setErrorMsg(isKn ? 'ದಯವಿಟ್ಟು ರೈತರ ಹೆಸರನ್ನು ನಮೂದಿಸಿ.' : 'Please enter the farmer name.');
      return;
    }
    if (phone.trim().length < 10) {
      setErrorMsg(isKn ? 'ದಯವಿಟ್ಟು 10 ಅಂಕಿಯ ಮೊಬೈಲ್ ಸಂಖ್ಯೆಯನ್ನು ನಮೂದಿಸಿ.' : 'Please enter a valid 10-digit phone number.');
      return;
    }
    const talukObj = taluksList.find((t) => t.id === talukId) || selectedTalukRecord;
    const newRecord = {
      id: `DRN-${Date.now().toString().slice(-6)}`,
      createdAt: new Date().toISOString(),
      status: 'Request Saved (Callback Pending)',
      farmerName: farmerName.trim(),
      phone: phone.trim(),
      taluk: talukObj.name_en,
      village: village.trim() || talukObj.name_en,
      planName: activePlan.enName,
      cropName: activeCrop.en,
      landLabel: `${landValue} ${landUnit} (${acres.toFixed(2)} ac)`,
      purpose: PURPOSES.find((p) => p.id === purposeId)?.en || '',
      slotDate,
      timeSlot: TIME_SLOTS.find((s) => s.id === timeSlot)?.en || '',
      estimatedTotalInr: estimate.total,
    };
    const next = [newRecord, ...bookings];
    setBookings(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
    setSuccessBooking(newRecord);
  }

  function handleDeleteBooking(id) {
    const next = bookings.filter((b) => b.id !== id);
    setBookings(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }

  return (
    <div className="view-stack">
      {/* Top Pill Tabs */}
      <div className="kk-wizard-tabs" role="tablist" aria-label={isKn ? 'ಡ್ರೋನ್ ಬುಕಿಂಗ್' : 'Drone Booking'}>
        {[
          { id: 'book', en: 'Book Drone Slot', kn: 'ಡ್ರೋನ್ ಸ್ಲಾಟ್ ಬುಕ್' },
          { id: 'bookings', en: `My Bookings (${bookings.length})`, kn: `ನನ್ನ ಬುಕಿಂಗ್‌ಗಳು (${bookings.length})` },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => setTab(item.id)}
            className={tab === item.id ? 'btn-primary' : 'btn-secondary'}
            style={{ minHeight: 42, padding: '6px 14px', fontSize: 13, whiteSpace: 'nowrap' }}
          >
            {isKn ? item.kn : item.en}
          </button>
        ))}
      </div>

      {/* Hero Banner */}
      <section className="kk-banner-card" style={{ alignItems: 'center' }}>
        <div>
          <span className="kk-banner-eyebrow">
            {isKn ? 'ಗದಗ ಕೃಷಿ ಡ್ರೋನ್ ಸೇವೆ' : 'Precision Drone Spraying · Gadag'}
          </span>
          <h2 className="kk-banner-title">
            {isKn
              ? 'ನಿಮ್ಮ ಬೆಳೆ ಮತ್ತು ಭೂಮಿಗೆ ಡ್ರೋನ್ ಸಿಂಪರಣೆ ಸ್ಲಾಟ್ ಬುಕ್ ಮಾಡಿ'
              : 'Book a Drone Spray Slot for Your Crop & Land'}
          </h2>
          <p className="kk-banner-desc">
            {isKn
              ? '5–7 ನಿಮಿಷಗಳಲ್ಲಿ 1 ಎಕರೆ ಸಿಂಪರಣೆ, 90% ನೀರಿನ ಉಳಿತಾಯ, ರೈತರ ಆರೋಗ್ಯಕ್ಕೆ ಸುರಕ್ಷಿತ ಮತ್ತು ಪಾರದರ್ಶಕ ಬೆಲೆ ಅಂದಾಜು.'
              : 'Fast 1-acre spraying in ~5–7 minutes, saves ~190L water per acre, protects farmer health, with transparent price estimates.'}
          </p>
          <a href="#drone-form" className="kk-banner-cta" onClick={() => setTab('book')}>
            <span>{isKn ? 'ಸ್ಲಾಟ್ ಬುಕ್ ಮಾಡಿ' : 'Book Slot Now'}</span>
            <ChevronRight size={16} aria-hidden="true" />
          </a>
        </div>
        <div className="kk-banner-art">
          <DroneSprayIllustration size={92} />
        </div>
      </section>

      {tab === 'book' && (
        <div className="kk-home-stack">
          {/* Step 1: Select Service Plan (with clear transparent pricing) */}
          <section className="kk-step-card">
            <div>
              <h3 className="kk-step-title">
                {isKn ? '1. ನಿಮ್ಮ ಸೇವಾ ಯೋಜನೆ ಆಯ್ಕೆ ಮಾಡಿ' : '1. Choose Your Drone Spray Plan'}
              </h3>
              <p className="kk-step-sub">
                {isKn
                  ? 'ಸೂಚಕ ಅಂದಾಜು ದರ — ಅಂತಿಮ ದರವನ್ನು ಆಪರೇಟರ್ ಕರೆ ಮೂಲಕ ದೃಢಪಡಿಸಲಾಗುತ್ತದೆ.'
                  : 'Indicative local rate estimate — final quote confirmed by phone before spraying.'}
              </p>
            </div>
            <div className="kk-form-grid-2">
              {PLANS.map((plan) => {
                const selected = planId === plan.id;
                return (
                  <button
                    key={plan.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setPlanId(plan.id)}
                    className={`kk-choice-tile ${selected ? 'is-selected' : ''}`}
                    style={{
                      flexDirection: 'column',
                      alignItems: 'flex-start',
                      padding: 18,
                      gap: 10,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', alignItems: 'center', gap: 8 }}>
                      <span className="kk-summary-chip" style={{ fontSize: 11.5 }}>
                        {isKn ? plan.knBadge : plan.enBadge}
                      </span>
                      <span className="kk-choice-check" aria-hidden="true">
                        {selected && <Check size={14} strokeWidth={3} />}
                      </span>
                    </div>
                    <strong style={{ fontSize: 16.5, color: 'var(--ink-primary)' }}>
                      {isKn ? plan.knName : plan.enName}
                    </strong>
                    <div className="mono-num" style={{ fontSize: 22, fontWeight: 800, color: '#176B45' }}>
                      ₹{plan.ratePerAcre}
                      <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink-secondary)' }}>
                        {' '}/ {isKn ? 'ಎಕರೆ (ಅಂದಾಜು)' : 'acre (est.)'}
                      </span>
                    </div>
                    <p style={{ margin: 0, fontSize: 13, fontWeight: 500, color: 'var(--ink-secondary)', lineHeight: 1.45 }}>
                      {isKn ? plan.knDesc : plan.enDesc}
                    </p>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Step 2: Crop, Land, Date & Live Price Estimate */}
          <form id="drone-form" onSubmit={handleSubmit} className="kk-step-card">
            <div>
              <h3 className="kk-step-title">
                {isKn ? '2. ಬೆಳೆ, ಭೂಮಿ ಮತ್ತು ಸಮಯದ ವಿವರ' : '2. Enter Crop, Land Area & Preferred Slot'}
              </h3>
              <p className="kk-step-sub">
                {isKn
                  ? 'ನಿಮ್ಮ ಭೂಮಿಗೆ ತಕ್ಕ ನಿಖರ ಅಂದಾಜು ವೆಚ್ಚ ಕೆಳಗೆ ತಾನಾಗಿಯೇ ಲೆಕ್ಕಿಸಲ್ಪಡುತ್ತದೆ.'
                  : 'Your estimated price updates instantly as you change crop, area, or unit.'}
              </p>
            </div>

            <div className="kk-form-grid-2">
              <div className="form-field">
                <label htmlFor="drone-crop" className="form-label">
                  <span>{isKn ? 'ಬೆಳೆ ಆಯ್ಕೆ ಮಾಡಿ' : 'Required Crop'}</span>
                </label>
                <select
                  id="drone-crop"
                  className="form-select"
                  value={cropId}
                  onChange={(e) => setCropId(e.target.value)}
                >
                  {CROP_OPTIONS.map((c) => (
                    <option key={c.id} value={c.id}>
                      {isKn ? c.kn : c.en}
                      {c.surchargePerAcre > 0 ? ` (+₹${c.surchargePerAcre}/ac canopy)` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-field">
                <label htmlFor="drone-purpose" className="form-label">
                  <span>{isKn ? 'ಸಿಂಪರಣೆಯ ಉದ್ದೇಶ' : 'Spray Purpose'}</span>
                </label>
                <select
                  id="drone-purpose"
                  className="form-select"
                  value={purposeId}
                  onChange={(e) => setPurposeId(e.target.value)}
                >
                  {PURPOSES.map((p) => (
                    <option key={p.id} value={p.id}>
                      {isKn ? p.kn : p.en}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-field">
                <label htmlFor="drone-land" className="form-label">
                  <span>{isKn ? 'ಭೂಮಿಯ ವಿಸ್ತೀರ್ಣ' : 'Land Area Required'}</span>
                </label>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    id="drone-land"
                    type="number"
                    min="0.25"
                    max="200"
                    step="0.25"
                    className="form-input mono-num"
                    value={landValue}
                    onChange={(e) => setLandValue(e.target.value)}
                    style={{ flex: 1 }}
                  />
                  <select
                    aria-label={isKn ? 'ಘಟಕ' : 'Area unit'}
                    className="form-select"
                    value={landUnit}
                    onChange={(e) => setLandUnit(e.target.value)}
                    style={{ width: 120 }}
                  >
                    <option value="acres">{isKn ? 'ಎಕರೆ' : 'Acres'}</option>
                    <option value="guntas">{isKn ? 'ಗುಂಟೆ' : 'Guntas'}</option>
                    <option value="hectares">{isKn ? 'ಹೆಕ್ಟೇರ್' : 'Hectares'}</option>
                  </select>
                </div>
              </div>

              <div className="form-field">
                <label htmlFor="drone-date" className="form-label">
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <Calendar size={14} />
                    <span>{isKn ? 'ಇಷ್ಟಪಡುವ ದಿನಾಂಕ' : 'Preferred Date'}</span>
                  </span>
                </label>
                <input
                  id="drone-date"
                  type="date"
                  className="form-input mono-num"
                  value={slotDate}
                  onChange={(e) => setSlotDate(e.target.value)}
                />
              </div>
            </div>

            <div className="form-field">
              <span className="form-label">
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <Clock size={14} />
                  <span>{isKn ? 'ಸಮಯದ ಸ್ಲಾಟ್' : 'Preferred Time Window'}</span>
                </span>
              </span>
              <div className="kk-form-grid-2">
                {TIME_SLOTS.map((s) => {
                  const active = timeSlot === s.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setTimeSlot(s.id)}
                      className={`kk-choice-tile ${active ? 'is-selected' : ''}`}
                    >
                      <span className="kk-choice-check" aria-hidden="true">
                        {active && <Check size={14} strokeWidth={3} />}
                      </span>
                      <span className="kk-choice-tile-meta">
                        <span>{isKn ? s.kn : s.en}</span>
                        <span className="kk-choice-tile-sub">{isKn ? s.noteKn : s.noteEn}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="kk-form-grid-2">
              <div className="form-field">
                <label htmlFor="drone-name" className="form-label">
                  <span>{isKn ? 'ರೈತರ ಹೆಸರು' : 'Farmer Name'}</span>
                </label>
                <input
                  id="drone-name"
                  type="text"
                  className="form-input"
                  placeholder={isKn ? 'ನಿಮ್ಮ ಹೆಸರು' : 'e.g. Basavaraj Patil'}
                  value={farmerName}
                  onChange={(e) => setFarmerName(e.target.value)}
                />
              </div>
              <div className="form-field">
                <label htmlFor="drone-phone" className="form-label">
                  <span>{isKn ? 'ಮೊಬೈಲ್ ಸಂಖ್ಯೆ' : 'Mobile Number'}</span>
                </label>
                <input
                  id="drone-phone"
                  type="tel"
                  className="form-input mono-num"
                  placeholder="9876543210"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </div>
              <div className="form-field">
                <label htmlFor="drone-taluk" className="form-label">
                  <span>{isKn ? 'ತಾಲೂಕು' : 'Taluk'}</span>
                </label>
                <select
                  id="drone-taluk"
                  className="form-select"
                  value={talukId}
                  onChange={(e) => setTalukId(e.target.value)}
                >
                  {taluksList.map((tItem) => (
                    <option key={tItem.id} value={tItem.id}>
                      {isKn ? tItem.name_kn : tItem.name_en}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-field">
                <label htmlFor="drone-village" className="form-label">
                  <span>{isKn ? 'ಗ್ರಾಮ' : 'Village / Locality'}</span>
                </label>
                <input
                  id="drone-village"
                  type="text"
                  className="form-input"
                  placeholder={isKn ? 'ಗ್ರಾಮದ ಹೆಸರು' : 'Enter village name'}
                  value={village}
                  onChange={(e) => setVillage(e.target.value)}
                />
              </div>
            </div>

            {/* Transparent Price Breakdown Box */}
            <div className="kk-ph-panel" style={{ gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <strong style={{ fontSize: 15, color: 'var(--ink-primary)' }}>
                  {isKn ? 'ಅಂದಾಜು ವೆಚ್ಚದ ವಿವರ' : 'Transparent Price Breakdown'}
                </strong>
                <span className="kk-summary-chip mono-num">
                  <Droplets size={13} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                  {isKn ? `~${estimate.waterSavedLiters} ಲೀ ನೀರು ಉಳಿತಾಯ` : `~${estimate.waterSavedLiters} L water saved`}
                </span>
              </div>

              <div style={{ display: 'grid', gap: 6, fontSize: 13.5 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>
                    {isKn ? activePlan.knName : activePlan.enName} ({acres.toFixed(2)} ac × ₹{activePlan.ratePerAcre})
                  </span>
                  <strong className="mono-num">₹{estimate.baseSpray.toLocaleString('en-IN')}</strong>
                </div>
                {estimate.cropAdj > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>
                      {isKn ? 'ಬೆಳೆ ಸಾಂದ್ರತೆ ಹೆಚ್ಚುವರಿ ಶುಲ್ಕ' : `Dense canopy spray (${activeCrop.en})`}
                    </span>
                    <strong className="mono-num">₹{estimate.cropAdj.toLocaleString('en-IN')}</strong>
                  </div>
                )}
                <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--ink-secondary)' }}>
                  <span>{isKn ? 'ಅಂದಾಜು ಸಮಯ' : 'Estimated Spray Time'}</span>
                  <span className="mono-num">~{estimate.minutesEst} min</span>
                </div>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    borderTop: '1px solid #DFCFA2',
                    paddingTop: 8,
                    marginTop: 4,
                    fontSize: 17,
                    fontWeight: 800,
                    color: '#176B45',
                  }}
                >
                  <span>{isKn ? 'ಒಟ್ಟು ಅಂದಾಜು ವೆಚ್ಚ' : 'Estimated Total'}</span>
                  <span className="mono-num">₹{estimate.total.toLocaleString('en-IN')}</span>
                </div>
              </div>
              <p style={{ margin: 0, fontSize: 11.5, color: 'var(--ink-secondary)' }}>
                {isKn
                  ? 'ಗಮನಿಸಿ: ಇದು ಕೇವಲ ಸೂಚಕ ವೆಚ್ಚದ ಅಂದಾಜು. ಆನ್‌ಲೈನ್ ಪಾವತಿ ಇಲ್ಲಿ ತೆಗೆದುಕೊಳ್ಳುವುದಿಲ್ಲ. ಸಿಂಪರಣೆಗೆ ಮುನ್ನ ದರವನ್ನು ದೃಢಪಡಿಸಲಾಗುತ್ತದೆ.'
                  : 'Note: Indicative estimate only. No online payment is collected here; final price & operator availability are confirmed by phone.'}
              </p>
            </div>

            {errorMsg && (
              <div style={{ color: '#9E2A2B', fontWeight: 600, fontSize: 13.5 }} role="alert">
                {errorMsg}
              </div>
            )}

            {successBooking && (
              <div
                className="kk-ph-panel"
                style={{ backgroundColor: '#EAF5E9', borderColor: '#CBE3CA', gap: 6 }}
                role="status"
              >
                <strong style={{ color: '#176B45', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <CheckCircle2 size={18} />
                  <span>
                    {isKn
                      ? `ಬುಕಿಂಗ್ ವಿನಂತಿ ಉಳಿಸಲಾಗಿದೆ (${successBooking.id})`
                      : `Slot Request Saved (${successBooking.id})`}
                  </span>
                </strong>
                <span style={{ fontSize: 13, color: 'var(--ink-primary)' }}>
                  {isKn
                    ? 'ನಿಮ್ಮ ವಿನಂತಿಯನ್ನು ಈ ಸಾಧನದಲ್ಲಿ ಉಳಿಸಲಾಗಿದೆ. ಸ್ಥಳೀಯ ಡ್ರೋನ್ ಲಭ್ಯತೆಗಾಗಿ ಕೆವಿಕೆ ಹುಲಕೋಟಿಗೆ (+91 9480552339) ಕರೆ ಮಾಡಿ.'
                    : 'Your request is saved locally in My Bookings. Call KVK Hulkoti (+91 9480552339) to confirm local drone operator availability.'}
                </span>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
                  <a href="tel:+919480552339" className="btn-primary" style={{ minHeight: 40, fontSize: 13 }}>
                    <PhoneCall size={15} />
                    <span>{isKn ? 'ಕೆವಿಕೆ ಕರೆ ಮಾಡಿ' : 'Call KVK Hulkoti'}</span>
                  </a>
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ minHeight: 40, fontSize: 13 }}
                    onClick={() => setTab('bookings')}
                  >
                    {isKn ? 'ನನ್ನ ಬುಕಿಂಗ್ ನೋಡಿ' : 'View My Bookings'}
                  </button>
                </div>
              </div>
            )}

            <button type="submit" className="btn-primary" style={{ width: '100%' }}>
              <span>
                {isKn
                  ? `ಡ್ರೋನ್ ಸ್ಲಾಟ್ ವಿನಂತಿಸಿ (₹${estimate.total.toLocaleString('en-IN')} ಅಂದಾಜು)`
                  : `Save Drone Slot Request (₹${estimate.total.toLocaleString('en-IN')} est.)`}
              </span>
              <ChevronRight size={18} aria-hidden="true" />
            </button>
          </form>
        </div>
      )}

      {tab === 'bookings' && (
        <section className="kk-step-card">
          <div>
            <h3 className="kk-step-title">
              {isKn ? 'ನನ್ನ ಡ್ರೋನ್ ಬುಕಿಂಗ್ ವಿನಂತಿಗಳು' : 'My Drone Slot Requests'}
            </h3>
            <p className="kk-step-sub">
              {isKn
                ? 'ಈ ಸಾಧನದಲ್ಲಿ ಉಳಿಸಲಾದ ನಿಮ್ಮ ವಿನಂತಿಗಳು.'
                : 'Requests saved locally on this device (no live payment charged).'}
            </p>
          </div>
          {bookings.length === 0 ? (
            <div className="kk-ph-panel" style={{ alignItems: 'flex-start' }}>
              <p style={{ margin: 0, fontSize: 13.5 }}>
                {isKn
                  ? 'ಇನ್ನೂ ಯಾವುದೇ ಡ್ರೋನ್ ಸ್ಲಾಟ್ ಬುಕ್ ಮಾಡಿಲ್ಲ.'
                  : 'No drone slot requests saved yet.'}
              </p>
              <button type="button" className="btn-primary" onClick={() => setTab('book')}>
                {isKn ? 'ಮೊದಲ ಸ್ಲಾಟ್ ಬುಕ್ ಮಾಡಿ' : 'Book Your First Slot'}
              </button>
            </div>
          ) : (
            <div className="kk-form-grid-2">
              {bookings.map((b) => (
                <article key={b.id} className="kk-ph-panel" style={{ gap: 6 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong className="mono-num" style={{ color: '#176B45' }}>{b.id}</strong>
                    <button
                      type="button"
                      aria-label="Remove booking"
                      className="btn-secondary"
                      style={{ minHeight: 34, padding: '4px 8px' }}
                      onClick={() => handleDeleteBooking(b.id)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                  <strong style={{ fontSize: 15 }}>{b.cropName} · {b.landLabel}</strong>
                  <span style={{ fontSize: 12.5, color: 'var(--ink-secondary)' }}>
                    {b.planName} · {b.slotDate} ({b.timeSlot})
                  </span>
                  <span style={{ fontSize: 12.5, color: 'var(--ink-secondary)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <MapPin size={13} />
                    <span>{b.village}, {b.taluk}</span>
                  </span>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
                    <span className="mono-num" style={{ fontWeight: 800, color: '#176B45', fontSize: 16 }}>
                      ₹{Number(b.estimatedTotalInr).toLocaleString('en-IN')} est.
                    </span>
                    <span className="kk-summary-chip" style={{ fontSize: 11 }}>{b.status}</span>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
