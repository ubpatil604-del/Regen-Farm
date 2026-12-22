import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  fetchOverview,
  fetchWeather,
  getApiBaseUrl,
  translateTexts,
} from '../api/client';
import { FALLBACK_GADAG_TALUKS } from '../data/gadagTaluks';
import { translate } from '../i18n';

const STORAGE_LANG_KEY = 'rfin_gadag_lang';
const STORAGE_BANDWIDTH_KEY = 'rfin_gadag_low_bandwidth';

function detectInitialLang() {
  try {
    const params = new URLSearchParams(window.location.search);
    const paramLang = params.get('lang');
    if (paramLang === 'kn' || paramLang === 'en') {
      return paramLang;
    }
  } catch {
    // Ignore URL parsing errors
  }

  try {
    const saved = window.localStorage.getItem(STORAGE_LANG_KEY);
    if (saved === 'kn' || saved === 'en') {
      return saved;
    }
  } catch {
    // Ignore storage access errors
  }

  try {
    const locales =
      Array.isArray(navigator.languages) && navigator.languages.length > 0
        ? navigator.languages
        : [navigator.language];
    if (locales.some((loc) => String(loc || '').toLowerCase().startsWith('kn'))) {
      return 'kn';
    }
  } catch {
    // Ignore navigator errors
  }

  return 'en';
}

function readStoredBandwidth() {
  try {
    return window.localStorage.getItem(STORAGE_BANDWIDTH_KEY) === 'true';
  } catch {
    return false;
  }
}

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const [activeTaluk, setActiveTaluk] = useState('Gadag');
  const [lang, setLangState] = useState(detectInitialLang);
  const [lowBandwidth, setLowBandwidth] = useState(readStoredBandwidth);
  const [taluksList, setTaluksList] = useState(FALLBACK_GADAG_TALUKS);
  const taluksListRef = useRef(FALLBACK_GADAG_TALUKS);
  useEffect(() => {
    taluksListRef.current = taluksList;
  }, [taluksList]);
  const [overviewData, setOverviewData] = useState(null);
  const [overviewLang, setOverviewLang] = useState('en');
  const [isLoadingOverview, setIsLoadingOverview] = useState(true);
  const [weatherData, setWeatherData] = useState(null);
  const [weatherLang, setWeatherLang] = useState('en');
  const [isLoadingWeather, setIsLoadingWeather] = useState(false);
  const [apiError, setApiError] = useState(null);
  const [apiConnected, setApiConnected] = useState(false);

  const setLang = useCallback((nextLang) => {
    const clean = nextLang === 'kn' ? 'kn' : 'en';
    setLangState(clean);
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('lang', clean);
      window.history.replaceState({}, '', url.toString());
    } catch {
      // Ignore history API issues
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      window.localStorage.setItem(STORAGE_LANG_KEY, lang);
    } catch {
      // Ignore storage access errors in restricted browsers
    }
  }, [lang]);

  useEffect(() => {
    document.documentElement.setAttribute(
      'data-low-bandwidth',
      lowBandwidth ? 'true' : 'false'
    );
    try {
      window.localStorage.setItem(STORAGE_BANDWIDTH_KEY, String(lowBandwidth));
    } catch {
      // Ignore storage access errors in restricted browsers
    }
  }, [lowBandwidth]);

  const loadOverview = useCallback(async (talukName, targetLang, signal) => {
    setIsLoadingOverview(true);
    try {
      const data = await fetchOverview(talukName || 'Gadag', {
        lang: targetLang || 'en',
        signal,
        timeoutMs: targetLang === 'kn' ? 20000 : 12000,
      });
      if (data && Array.isArray(data.taluks) && data.taluks.length > 0) {
        setTaluksList(data.taluks);
      }
      setOverviewData(data);
      setOverviewLang(targetLang || 'en');
      if (data && data.weather) {
        setWeatherData(data.weather);
        setWeatherLang(targetLang || 'en');
      }
      setApiError(null);
      setApiConnected(true);
    } catch (err) {
      if (err && err.name === 'AbortError') {
        return;
      }
      setApiConnected(false);
      setApiError({
        detail: err?.message || 'Connection failed',
        baseUrl: getApiBaseUrl(),
      });
    } finally {
      setIsLoadingOverview(false);
    }
  }, []);

  const refreshWeather = useCallback(
    async (talukName) => {
      setIsLoadingWeather(true);
      try {
        const w = await fetchWeather(talukName || activeTaluk, {
          lang,
          timeoutMs: 10000,
        });
        setWeatherData(w);
        setWeatherLang(lang);
        return w;
      } catch {
        return null;
      } finally {
        setIsLoadingWeather(false);
      }
    },
    [activeTaluk, lang]
  );

  const translateDynamicTexts = useCallback(
    async (texts, targetLang = lang, options = {}) => {
      if (targetLang !== 'kn' || !Array.isArray(texts) || texts.length === 0) {
        return texts;
      }
      try {
        const res = await translateTexts(texts, targetLang, options);
        if (res && Array.isArray(res.translations) && res.translations.length === texts.length) {
          return res.translations;
        }
      } catch {
        // Fallback cleanly to original texts when offline
      }
      return texts;
    },
    [lang]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadOverview(activeTaluk, lang, controller.signal);
    return () => controller.abort();
  }, [activeTaluk, lang, loadOverview]);

  const selectTaluk = useCallback((talukNameOrId) => {
    const needle = String(talukNameOrId || '').trim().toLowerCase();
    const matched = taluksListRef.current.find(
      (item) =>
        item.name_en.toLowerCase() === needle || item.id.toLowerCase() === needle
    );
    setActiveTaluk(matched ? matched.name_en : talukNameOrId);
  }, []);

  const selectedTalukRecord = useMemo(() => {
    const needle = activeTaluk.trim().toLowerCase();
    return (
      taluksList.find(
        (item) =>
          item.name_en.toLowerCase() === needle || item.id.toLowerCase() === needle
      ) || taluksList[0]
    );
  }, [activeTaluk, taluksList]);

  const isCalcareousRisk = Boolean(
    selectedTalukRecord && Number(selectedTalukRecord.default_ph) > 7.8
  );

  const t = useCallback(
    (key, vars) => translate(lang, key, vars),
    [lang]
  );

  const value = useMemo(
    () => ({
      activeTaluk,
      setActiveTaluk: selectTaluk,
      lang,
      setLang,
      lowBandwidth,
      setLowBandwidth,
      taluksList,
      selectedTalukRecord,
      overviewData,
      overviewLang,
      isLoadingOverview,
      weatherData,
      weatherLang,
      isLoadingWeather,
      apiError,
      apiConnected,
      isCalcareousRisk,
      selectTaluk,
      refreshOverview: () => loadOverview(activeTaluk, lang),
      refreshWeather,
      translateDynamicTexts,
      t,
    }),
    [
      activeTaluk,
      selectTaluk,
      lang,
      setLang,
      lowBandwidth,
      taluksList,
      selectedTalukRecord,
      overviewData,
      overviewLang,
      isLoadingOverview,
      weatherData,
      weatherLang,
      isLoadingWeather,
      apiError,
      apiConnected,
      isCalcareousRisk,
      loadOverview,
      refreshWeather,
      translateDynamicTexts,
      t,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used inside <AppProvider>');
  }
  return ctx;
}

export function useTranslation() {
  const { lang, setLang, t } = useApp();
  return { lang, setLang, t };
}
