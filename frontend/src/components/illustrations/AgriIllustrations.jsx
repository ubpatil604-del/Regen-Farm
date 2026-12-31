/**
 * Original handcrafted agricultural SVG illustrations for KadaleKendra.
 * Consistent palette:
 * - Primary Green: #176B45
 * - Leaf Green: #438A52
 * - Soft Mint: #EAF5E9
 * - Warm Cream: #FFF8E7
 * - Harvest Yellow: #F2B84B
 * - Soil Earth: #8C5E3C
 * - Ink: #1D3026
 */

export function CameraLeafIllustration({ size = 28, className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      {/* Viewfinder corners */}
      <path
        d="M5 12V8.5C5 6.843 6.343 5.5 8 5.5H11.5M24.5 5.5H28C29.657 5.5 31 6.843 31 8.5V12M31 24V27.5C31 29.157 29.657 30.5 28 30.5H24.5M11.5 30.5H8C6.343 30.5 5 29.157 5 27.5V24"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      {/* Bengal gram leaf inside viewfinder */}
      <path
        d="M12.5 23.5C12.5 16.5 17.5 11.5 24 11.5C24 18 19.5 23.5 12.5 23.5Z"
        fill="#F2B84B"
        fillOpacity="0.28"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="M11 25L21 15"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function BengalGramPodIllustration({ size = 48, className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <circle cx="32" cy="32" r="28" fill="#EAF5E9" />
      {/* Stem */}
      <path
        d="M22 50C25 40 30 28 42 16"
        stroke="#176B45"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      {/* Pinnate leaflets */}
      <ellipse cx="26" cy="24" rx="5" ry="2.6" transform="rotate(-32 26 24)" fill="#438A52" />
      <ellipse cx="32" cy="18" rx="4.5" ry="2.4" transform="rotate(-20 32 18)" fill="#438A52" />
      <ellipse cx="39" cy="26" rx="5" ry="2.6" transform="rotate(28 39 26)" fill="#438A52" />
      {/* Plump Bengal gram pods */}
      <path
        d="M28 33C24 33 21 36.5 22 40.5C23 44.5 27.5 46 31 43.5C34 41.3 33.5 34.5 28 33Z"
        fill="#F2B84B"
        stroke="#176B45"
        strokeWidth="2"
      />
      <path
        d="M40 32C36.5 33 34.5 36.5 36 40C37.5 43.5 42 44.5 44.5 41.5C47 38.5 44.5 31 40 32Z"
        fill="#FFF8E7"
        stroke="#176B45"
        strokeWidth="2"
      />
      <circle cx="27" cy="39" r="1.4" fill="#176B45" />
      <circle cx="40.5" cy="38" r="1.3" fill="#176B45" />
    </svg>
  );
}

export function CropDiseaseIllustration({ size = 48, className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <circle cx="32" cy="32" r="28" fill="#EAF5E9" />
      {/* Leaf */}
      <path
        d="M18 44C18 29 27 19 42 18C42 33 33 44 18 44Z"
        fill="#438A52"
        stroke="#176B45"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path d="M16 46L34 28" stroke="#FFF8E7" strokeWidth="1.8" strokeLinecap="round" />
      {/* Magnifier */}
      <circle cx="37" cy="34" r="9.5" fill="#FFF8E7" stroke="#1D3026" strokeWidth="2.2" />
      <circle cx="37" cy="34" r="3" fill="#F2B84B" />
      <path d="M44 41L50 47" stroke="#1D3026" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}

export function WeatherSunCloudIllustration({ size = 48, className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <circle cx="32" cy="32" r="28" fill="#FFF8E7" />
      {/* Sun */}
      <circle cx="24" cy="24" r="7.5" fill="#F2B84B" stroke="#1D3026" strokeWidth="1.8" />
      <path
        d="M24 12V14.5M24 33.5V36M12 24H14.5M33.5 24H36M15.5 15.5L17.5 17.5M30.5 30.5L32.5 32.5M32.5 15.5L30.5 17.5"
        stroke="#1D3026"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      {/* Cloud */}
      <path
        d="M25 40H44C47.314 40 50 37.314 50 34C50 30.88 47.62 28.31 44.57 28.03C43.55 24.54 40.32 22 36.5 22C31.806 22 28 25.806 28 30.5C28 30.72 28.01 30.94 28.03 31.15C25.75 31.81 24 33.91 24 36.4C24 38.39 24.45 40 25 40Z"
        fill="#FFFFFF"
        stroke="#176B45"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      {/* Rain drops */}
      <path
        d="M29 45L27.5 49M36 45L34.5 49M43 45L41.5 49"
        stroke="#176B45"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function MandiMarketIllustration({ size = 48, className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <circle cx="32" cy="32" r="28" fill="#EAF5E9" />
      {/* Grain sack */}
      <path
        d="M21 25C21 22 25 20 32 20C39 20 43 22 43 25L45 43C45.3 46.5 42.5 49 39 49H25C21.5 49 18.7 46.5 19 43L21 25Z"
        fill="#FFF8E7"
        stroke="#176B45"
        strokeWidth="2"
      />
      <path d="M25 20L23 15H41L39 20" stroke="#176B45" strokeWidth="2" strokeLinejoin="round" />
      {/* Rupee badge */}
      <circle cx="32" cy="35" r="7.5" fill="#F2B84B" stroke="#1D3026" strokeWidth="1.8" />
      <path
        d="M29.5 32H34.5M29.5 34.5H34.5M30 32C31.8 32 33 33 33 34.5C33 36 31.8 37 30 37L34 40"
        stroke="#1D3026"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function SoilRootsIllustration({ size = 48, className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <circle cx="32" cy="32" r="28" fill="#FFF8E7" />
      {/* Soil mound */}
      <path
        d="M14 36C18 31 24 29 32 29C40 29 46 31 50 36V44C50 46.209 48.209 48 46 48H18C15.791 48 14 46.209 14 44V36Z"
        fill="#8C5E3C"
        fillOpacity="0.24"
        stroke="#1D3026"
        strokeWidth="2"
      />
      {/* Stem & leaves */}
      <path d="M32 29V15" stroke="#176B45" strokeWidth="2.2" strokeLinecap="round" />
      <path
        d="M32 21C27 21 23 18 23 14C28 14 32 17 32 21Z"
        fill="#438A52"
        stroke="#176B45"
        strokeWidth="1.6"
      />
      <path
        d="M32 19C37 19 41 16 41 12C36 12 32 15 32 19Z"
        fill="#438A52"
        stroke="#176B45"
        strokeWidth="1.6"
      />
      {/* Roots & nodules */}
      <path
        d="M32 30V44M32 35L25 41M32 38L39 43"
        stroke="#176B45"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <circle cx="25" cy="41" r="2" fill="#F2B84B" stroke="#1D3026" strokeWidth="1.2" />
      <circle cx="39" cy="43" r="2" fill="#F2B84B" stroke="#1D3026" strokeWidth="1.2" />
    </svg>
  );
}

export function HarvestProfitIllustration({ size = 48, className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <circle cx="32" cy="32" r="28" fill="#EAF5E9" />
      {/* Calculator / Ledger */}
      <rect
        x="18"
        y="16"
        width="28"
        height="32"
        rx="5"
        fill="#FFFFFF"
        stroke="#176B45"
        strokeWidth="2"
      />
      <rect x="22" y="20" width="20" height="7" rx="2" fill="#EAF5E9" stroke="#176B45" strokeWidth="1.4" />
      {/* Trend line */}
      <path
        d="M23 41L29 35L34 38L41 31"
        stroke="#176B45"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="41" cy="31" r="2.5" fill="#F2B84B" stroke="#1D3026" strokeWidth="1.4" />
    </svg>
  );
}

export function FarmingToolsIllustration({ size = 48, className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <circle cx="32" cy="32" r="28" fill="#EAF5E9" />
      {/* Sprout + seed treatment bowl */}
      <path
        d="M17 34H47C47 42.284 40.284 48 32 48C23.716 48 17 42.284 17 34Z"
        fill="#F2B84B"
        fillOpacity="0.45"
        stroke="#176B45"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path d="M32 34V18" stroke="#176B45" strokeWidth="2.2" strokeLinecap="round" />
      <path
        d="M32 25C25 25 21 21 21 16C27 16 32 20 32 25Z"
        fill="#438A52"
        stroke="#176B45"
        strokeWidth="1.8"
      />
      <path
        d="M32 22C39 22 43 18 43 13C37 13 32 17 32 22Z"
        fill="#438A52"
        stroke="#176B45"
        strokeWidth="1.8"
      />
    </svg>
  );
}

export function FieldRecordIllustration({ size = 48, className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <circle cx="32" cy="32" r="28" fill="#FFF8E7" />
      <rect
        x="19"
        y="15"
        width="26"
        height="34"
        rx="4"
        fill="#FFFFFF"
        stroke="#176B45"
        strokeWidth="2"
      />
      <path
        d="M25 24H39M25 31H39M25 38H34"
        stroke="#176B45"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <circle cx="41" cy="41" r="6" fill="#438A52" stroke="#FFFFFF" strokeWidth="1.8" />
      <path
        d="M38.5 41L40.2 42.8L43.8 39.2"
        stroke="#FFFFFF"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function AssistantVoiceIllustration({ size = 48, className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <circle cx="32" cy="32" r="28" fill="#EAF5E9" />
      {/* Speech bubble */}
      <path
        d="M17 24C17 19.582 20.582 16 25 16H39C43.418 16 47 19.582 47 24V34C47 38.418 43.418 42 39 42H29L21 48V42C18.791 41.2 17 38.8 17 36V24Z"
        fill="#FFFFFF"
        stroke="#176B45"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      {/* Voice sound waves */}
      <path
        d="M25 29V29.5M30 25V33M35 27V31M40 28V30"
        stroke="#176B45"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <circle cx="43" cy="19" r="4" fill="#F2B84B" stroke="#1D3026" strokeWidth="1.5" />
    </svg>
  );
}

export function FarmerFieldIllustration({ size = 96, className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 96"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      {/* Horizon & hills */}
      <path
        d="M6 68C28 54 52 56 76 62C94 66 106 60 114 58V84H6V68Z"
        fill="#EAF5E9"
      />
      <path
        d="M6 74C32 66 64 66 114 74V88H6V74Z"
        fill="#438A52"
        fillOpacity="0.28"
      />
      {/* Sun */}
      <circle cx="92" cy="24" r="11" fill="#F2B84B" />
      {/* Farmer silhouette */}
      <circle cx="38" cy="36" r="6" fill="#1D3026" />
      <path
        d="M29 33C31 28 45 28 47 33H29Z"
        fill="#FFF8E7"
        stroke="#1D3026"
        strokeWidth="1.6"
      />
      <path
        d="M32 43C32 41 35 40 38 40C41 40 44 41 44 43L46 60H30L32 43Z"
        fill="#176B45"
      />
      {/* Bengal gram rows */}
      <path
        d="M58 64C62 56 66 56 70 64M74 66C78 56 82 56 86 66M90 64C94 56 98 56 102 64"
        stroke="#176B45"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function LifecycleStageIllustration({ stageIndex = 0, size = 120, className = '' }) {
  const stage = Math.max(0, Math.min(5, Number(stageIndex) || 0));
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <rect x="6" y="6" width="108" height="108" rx="20" fill="#FFF8E7" stroke="#DCE5DC" strokeWidth="2" />
      {/* Soil base */}
      <path d="M14 84H106V98C106 102 102 106 98 106H22C18 106 14 102 14 98V84Z" fill="#8C5E3C" fillOpacity="0.22" />
      <path d="M14 84H106" stroke="#8C5E3C" strokeWidth="2" strokeLinecap="round" />

      {stage === 0 && (
        <>
          {/* 0 DAS: Seed in furrow */}
          <ellipse cx="60" cy="89" rx="9" ry="7" fill="#F2B84B" stroke="#1D3026" strokeWidth="2" />
          <path d="M60 82C60 76 64 72 68 70" stroke="#438A52" strokeWidth="2.4" strokeLinecap="round" />
        </>
      )}

      {stage === 1 && (
        <>
          {/* 12 DAS: Emergence */}
          <path d="M60 84V56" stroke="#176B45" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M60 62C52 60 48 54 49 48C56 49 60 55 60 62Z" fill="#438A52" stroke="#176B45" strokeWidth="1.8" />
          <path d="M60 58C68 56 72 50 71 44C64 45 60 51 60 58Z" fill="#438A52" stroke="#176B45" strokeWidth="1.8" />
          <path d="M60 84V96M60 90L53 96" stroke="#8C5E3C" strokeWidth="1.8" strokeLinecap="round" />
        </>
      )}

      {stage === 2 && (
        <>
          {/* 35 DAS: Vegetative & Root Nodules */}
          <path d="M60 84V40M60 64L46 50M60 56L74 44" stroke="#176B45" strokeWidth="2.6" strokeLinecap="round" />
          <circle cx="44" cy="48" r="5" fill="#438A52" />
          <circle cx="76" cy="42" r="5" fill="#438A52" />
          <circle cx="60" cy="36" r="6" fill="#438A52" />
          <path d="M60 84V100M60 92L50 99M60 94L70 100" stroke="#176B45" strokeWidth="2" strokeLinecap="round" />
          <circle cx="50" cy="99" r="2.5" fill="#F2B84B" />
          <circle cx="70" cy="100" r="2.5" fill="#F2B84B" />
        </>
      )}

      {stage === 3 && (
        <>
          {/* 58 DAS: Blossom */}
          <path d="M60 84V34M60 60L44 46M60 54L76 42" stroke="#176B45" strokeWidth="2.6" strokeLinecap="round" />
          <circle cx="44" cy="44" r="5.5" fill="#438A52" />
          <circle cx="76" cy="40" r="5.5" fill="#438A52" />
          <circle cx="60" cy="31" r="6" fill="#F2B84B" stroke="#1D3026" strokeWidth="1.6" />
          <circle cx="48" cy="37" r="4" fill="#FFF8E7" stroke="#176B45" strokeWidth="1.6" />
          <circle cx="72" cy="34" r="4" fill="#FFF8E7" stroke="#176B45" strokeWidth="1.6" />
        </>
      )}

      {stage === 4 && (
        <>
          {/* 88 DAS: Golden Pods */}
          <path d="M60 84V34M60 60L44 48M60 54L76 44" stroke="#176B45" strokeWidth="2.6" strokeLinecap="round" />
          <ellipse cx="45" cy="54" rx="6" ry="4.5" fill="#F2B84B" stroke="#176B45" strokeWidth="1.8" />
          <ellipse cx="74" cy="50" rx="6" ry="4.5" fill="#F2B84B" stroke="#176B45" strokeWidth="1.8" />
          <ellipse cx="58" cy="40" rx="6.5" ry="4.5" fill="#F2B84B" stroke="#176B45" strokeWidth="1.8" />
        </>
      )}

      {stage === 5 && (
        <>
          {/* 105 DAS: Harvest & Mulch */}
          <path d="M26 84C34 78 44 78 52 84M62 84C70 78 82 78 92 84" stroke="#438A52" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="48" cy="64" r="10" fill="#F2B84B" stroke="#176B45" strokeWidth="2" />
          <circle cx="70" cy="68" r="8" fill="#FFF8E7" stroke="#176B45" strokeWidth="2" />
          <path d="M44 64H52M48 60V68" stroke="#176B45" strokeWidth="1.8" strokeLinecap="round" />
        </>
      )}
    </svg>
  );
}


export function HelpDeskIllustration({ size = 48, className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <circle cx="32" cy="32" r="28" fill="#EAF5E9" />
      {/* Farmer (left) */}
      <circle cx="21" cy="27" r="5" fill="#1D3026" />
      <path d="M13 24C15 19 27 19 29 24H13Z" fill="#FFF8E7" stroke="#1D3026" strokeWidth="1.6" />
      <path d="M15 44C15 37 18 34 21 34C24 34 27 37 27 44H15Z" fill="#176B45" />
      {/* Agricultural Scientist (right) */}
      <circle cx="43" cy="27" r="5" fill="#1D3026" />
      <path d="M37 44C37 37 40 34 43 34C46 34 49 37 49 44H37Z" fill="#FFFFFF" stroke="#176B45" strokeWidth="1.8" />
      {/* Shared communication bubble + leaf */}
      <rect x="25" y="13" width="14" height="10" rx="4" fill="#F2B84B" stroke="#1D3026" strokeWidth="1.5" />
      <path d="M29 18H35" stroke="#1D3026" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function DroneSprayIllustration({ size = 48, className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <circle cx="32" cy="32" r="28" fill="#EAF5E9" />
      {/* Crop rows */}
      <path d="M10 50Q22 44 32 48Q44 52 54 46" stroke="#438A52" strokeWidth="3" strokeLinecap="round" />
      <path d="M14 55Q26 50 38 53Q46 55 52 52" stroke="#176B45" strokeWidth="2.5" strokeLinecap="round" />
      {/* Spray mist cones */}
      <path d="M22 30L14 45H26L22 30Z" fill="#63B3ED" fillOpacity="0.28" />
      <path d="M42 30L38 45H50L42 30Z" fill="#63B3ED" fillOpacity="0.28" />
      {/* Drone arms & rotors */}
      <line x1="16" y1="22" x2="48" y2="22" stroke="#1D3026" strokeWidth="3" strokeLinecap="round" />
      <rect x="10" y="16" width="12" height="3" rx="1.5" fill="#176B45" />
      <rect x="42" y="16" width="12" height="3" rx="1.5" fill="#176B45" />
      <line x1="16" y1="19" x2="16" y2="22" stroke="#1D3026" strokeWidth="2" />
      <line x1="48" y1="19" x2="48" y2="22" stroke="#1D3026" strokeWidth="2" />
      {/* Drone body + spray tank */}
      <rect x="24" y="19" width="16" height="8" rx="4" fill="#176B45" />
      <rect x="27" y="27" width="10" height="6" rx="2" fill="#F2B84B" />
      <circle cx="32" cy="23" r="1.8" fill="#FFF8E7" />
      {/* Nozzles */}
      <circle cx="22" cy="28" r="1.5" fill="#1D3026" />
      <circle cx="42" cy="28" r="1.5" fill="#1D3026" />
    </svg>
  );
}
