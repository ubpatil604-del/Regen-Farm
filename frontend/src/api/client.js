const DEFAULT_TIMEOUT_MS = 12000;

export function getApiBaseUrl() {
  const configured = import.meta.env.VITE_API_BASE_URL;
  return (configured && String(configured).trim().replace(/\/+$/, '')) || 'http://127.0.0.1:8000';
}

export class ApiError extends Error {
  constructor(message, { status = 0, detail = null, url = '' } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.detail = detail;
    this.url = url;
  }
}

export async function apiRequest(path, options = {}) {
  const {
    method = 'GET',
    body,
    headers = {},
    timeoutMs = DEFAULT_TIMEOUT_MS,
    signal: externalSignal,
    token = null,
  } = options;

  const baseUrl = getApiBaseUrl();
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = `${baseUrl}${normalizedPath}`;

  const controller = new AbortController();
  let timedOut = false;
  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  const requestHeaders = { ...headers };
  if (token) {
    requestHeaders.Authorization = `Bearer ${token}`;
  }
  let requestBody = body;

  if (body && !(body instanceof FormData) && typeof body !== 'string') {
    requestHeaders['Content-Type'] = requestHeaders['Content-Type'] || 'application/json';
    requestBody = JSON.stringify(body);
  }

  try {
    const response = await fetch(url, {
      method,
      headers: requestHeaders,
      body: requestBody,
      signal: controller.signal,
    });

    const contentType = response.headers.get('content-type') || '';
    let payload = null;
    if (contentType.includes('application/json')) {
      payload = await response.json().catch(() => null);
    } else {
      payload = await response.text().catch(() => null);
    }

    if (!response.ok) {
      const rawDetail =
        (payload && typeof payload === 'object' && (payload.detail || payload.message)) ||
        (typeof payload === 'string' && payload) ||
        `HTTP ${response.status}`;

      let formattedDetail = rawDetail;
      if (Array.isArray(rawDetail)) {
        formattedDetail = rawDetail
          .map((item) => {
            if (typeof item === 'string') return item;
            if (item && typeof item === 'object') {
              const loc = Array.isArray(item.loc)
                ? item.loc.filter((part) => part !== 'body' && part !== 'measurements').join('.')
                : '';
              const msg = item.msg || item.message || JSON.stringify(item);
              return loc ? `${loc}: ${msg}` : msg;
            }
            return String(item);
          })
          .join(' | ');
      } else if (rawDetail && typeof rawDetail === 'object') {
        formattedDetail = rawDetail.message || rawDetail.msg || JSON.stringify(rawDetail);
      }

      throw new ApiError(String(formattedDetail), {
        status: response.status,
        detail: formattedDetail,
        url,
      });
    }

    return payload;
  } catch (err) {
    if (err instanceof ApiError) {
      throw err;
    }
    if (err && err.name === 'AbortError') {
      // Preserve caller-triggered cancellations (route/taluk switches) instead of flashing timeout banners
      if (!timedOut && externalSignal?.aborted) {
        throw err;
      }
      throw new ApiError(`Request timed out after ${timeoutMs} ms`, {
        status: 408,
        detail: 'Timeout',
        url,
      });
    }
    throw new ApiError(err?.message || 'Network request failed', {
      status: 0,
      detail: err?.message || 'Network error',
      url,
    });
  } finally {
    clearTimeout(timeoutId);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

export function apiGet(path, options = {}) {
  return apiRequest(path, { ...options, method: 'GET' });
}

export function apiPost(path, body, options = {}) {
  return apiRequest(path, { ...options, method: 'POST', body });
}

export function apiPatch(path, body, options = {}) {
  return apiRequest(path, { ...options, method: 'PATCH', body });
}

export function fetchOverview(taluk = 'Gadag', options = {}) {
  const { lang = 'en', ...rest } = options;
  const query = new URLSearchParams({ taluk, lang }).toString();
  return apiGet(`/api/overview?${query}`, rest);
}

export function fetchWeather(taluk = 'Gadag', options = {}) {
  const { lang = 'en', ...rest } = options;
  const query = new URLSearchParams({ taluk, lang }).toString();
  return apiGet(`/api/weather?${query}`, rest);
}

export function translateTexts(texts, targetLang = 'kn', options = {}) {
  return apiPost('/api/translate', { texts, target_lang: targetLang }, options);
}

export function fetchHealth(options = {}) {
  return apiGet('/api/health', options);
}

export function fetchAccountMe(token, options = {}) {
  return apiGet('/api/account/me', { ...options, token });
}

export function updateAccountMe(payload, token, options = {}) {
  return apiPatch('/api/account/me', payload, { ...options, token });
}

export function generateAdvisory(payload, options = {}) {
  const { lang = 'en', ...rest } = options;
  const query = new URLSearchParams({ lang }).toString();
  return apiPost(`/api/advisory/generate?${query}`, payload, rest);
}

export function toggleAdvisoryKvkReview(advisoryId, kvkReviewRequested, options = {}) {
  return apiPatch(
    `/api/advisory/${encodeURIComponent(advisoryId)}/kvk-review`,
    { kvk_review_requested: Boolean(kvkReviewRequested) },
    options
  );
}

export function analyzeDiseaseScan(file, talukId, options = {}) {
  const { lang = 'en', captureSource = 'upload', ...rest } = options;
  const formData = new FormData();
  formData.append('file', file);
  formData.append('taluk_id', talukId);
  formData.append('capture_source', captureSource);
  const query = new URLSearchParams({ lang }).toString();
  return apiPost(`/api/disease/analyze?${query}`, formData, {
    timeoutMs: 60000,
    ...rest,
  });
}

export function fetchDiseaseScans({ limit = 20, talukId = '' } = {}, options = {}) {
  const params = new URLSearchParams({ limit: String(limit) });
  if (talukId) {
    params.set('taluk_id', talukId);
  }
  return apiGet(`/api/disease/scans?${params.toString()}`, options);
}

export function fetchMarketPrices(
  { apmc = 'all', mspYear = '2026-27', variety = 'JG-11', taluk = 'gadag' } = {},
  options = {}
) {
  const params = new URLSearchParams({ msp_year: mspYear, taluk });
  if (apmc && apmc !== 'all') {
    params.set('apmc', apmc);
  }
  if (variety) {
    params.set('variety', variety);
  }
  return apiGet(`/api/market/prices?${params.toString()}`, options);
}

export function computeMarketRealization(payload, options = {}) {
  const { lang = 'en', ...rest } = options;
  const query = new URLSearchParams({ lang }).toString();
  return apiPost(`/api/market/realization?${query}`, payload, rest);
}

export function fetchFieldLogs(
  { talukId = '', variety = '', advisoryFollowed = null } = {},
  options = {}
) {
  const params = new URLSearchParams();
  if (talukId) params.set('taluk_id', talukId);
  if (variety) params.set('variety', variety);
  if (advisoryFollowed !== null && advisoryFollowed !== undefined) {
    params.set('advisory_followed', String(advisoryFollowed));
  }
  const qs = params.toString();
  return apiGet(`/api/field-logs${qs ? `?${qs}` : ''}`, options);
}

export function createFieldLog(payload, options = {}) {
  return apiPost('/api/field-logs', payload, options);
}

export function getFieldLogsExportUrl({ talukId = '', variety = '' } = {}) {
  const params = new URLSearchParams();
  if (talukId) params.set('taluk_id', talukId);
  if (variety) params.set('variety', variety);
  const qs = params.toString();
  return `${getApiBaseUrl()}/api/field-logs/export.csv${qs ? `?${qs}` : ''}`;
}

export async function downloadFieldLogsCsv(filters = {}) {
  const url = getFieldLogsExportUrl(filters);
  const response = await fetch(url);
  if (!response.ok) {
    throw new ApiError(`CSV export failed (HTTP ${response.status})`, {
      status: response.status,
      url,
    });
  }
  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = 'gadag_bengalgram_field_logs.csv';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(objectUrl);
}

export function postVoiceCommand(
  { transcript = '', audioBlob = null, lang = 'kn', activeTaluk = 'gadag' },
  token,
  options = {}
) {
  if (audioBlob) {
    const formData = new FormData();
    formData.append('file', audioBlob, 'voice_input.webm');
    formData.append('lang', lang);
    formData.append('active_taluk', activeTaluk);
    if (transcript) {
      formData.append('transcript', transcript);
    }
    return apiPost('/api/voice/command', formData, {
      token,
      timeoutMs: 25000,
      ...options,
    });
  }
  return apiPost(
    '/api/voice/command',
    {
      transcript,
      lang,
      active_taluk: activeTaluk,
    },
    { token, timeoutMs: 15000, ...options }
  );
}

export function postVoiceSpeak({ text, lang = 'kn', slow = false }, token, options = {}) {
  return apiPost(
    '/api/voice/speak',
    { text, lang, slow },
    { token, timeoutMs: 15000, ...options }
  );
}

export function postVoiceConfirm(payload, token, options = {}) {
  return apiPost('/api/voice/confirm', payload, {
    token,
    timeoutMs: 15000,
    ...options,
  });
}

export function postChatMessage(payload, token, options = {}) {
  return apiPost('/api/chat/message', payload, {
    token,
    timeoutMs: 20000,
    ...options,
  });
}

export function fetchChatConversations(token, options = {}) {
  return apiGet('/api/chat/conversations', {
    token,
    timeoutMs: 12000,
    ...options,
  });
}

export function fetchChatHistory(conversationId, token, options = {}) {
  return apiGet(`/api/chat/conversations/${encodeURIComponent(conversationId)}`, {
    token,
    timeoutMs: 12000,
    ...options,
  });
}

export function postChatEscalate(payload, token, options = {}) {
  return apiPost('/api/chat/escalate', payload, {
    token,
    timeoutMs: 15000,
    ...options,
  });
}

export function postChatReset(payload, token, options = {}) {
  return apiPost('/api/chat/reset', payload, {
    token,
    timeoutMs: 12000,
    ...options,
  });
}


export function fetchSoilKnowledgeBase(options = {}) {
  return apiGet('/api/soil/knowledge-base', options);
}

export function fetchLiveRegenAssessment({ taluk = 'gadag', lang = 'en' } = {}, options = {}) {
  const qs = `taluk=${encodeURIComponent(taluk)}&lang=${encodeURIComponent(lang)}`;
  return apiGet(`/api/overview/regenerative-assessment?${qs}`, { timeoutMs: 25000, ...options });
}

export function analyzeSoilProfile(payload, options = {}) {
  return apiPost('/api/soil/analyze', payload, { timeoutMs: 15000, ...options });
}

export function parseSoilReportOcr(payload, options = {}) {
  return apiPost('/api/soil/ocr-parse', payload, { timeoutMs: 10000, ...options });
}

export function fetchSoilReports(options = {}) {
  return apiGet('/api/soil/reports', options);
}

export function fetchSoilLabs(options = {}) {
  return apiGet('/api/soil/labs', options);
}

export function submitSoilExpertConsult(payload, options = {}) {
  return apiPost('/api/soil/expert-consult', payload, { timeoutMs: 12000, ...options });
}

export function fetchSoilExpertConsults(options = {}) {
  return apiGet('/api/soil/expert-consult', options);
}


export function fetchHelpDeskHome(talukId = 'gadag', options = {}) {
  return apiGet(`/api/helpdesk/home?taluk_id=${encodeURIComponent(talukId)}`, options);
}

export function createHelpDeskQuery(payload, options = {}) {
  return apiPost('/api/helpdesk/queries', payload, { timeoutMs: 12000, ...options });
}

export function fetchHelpDeskQueries(status = '', options = {}) {
  const qs = status ? `?status=${encodeURIComponent(status)}` : '';
  return apiGet(`/api/helpdesk/queries${qs}`, options);
}

export function postHelpDeskFollowUp(queryId, payload, options = {}) {
  return apiPost(`/api/helpdesk/queries/${encodeURIComponent(queryId)}/followup`, payload, options);
}

export function fetchRegionalAlerts(talukId = '', options = {}) {
  const qs = talukId ? `?taluk_id=${encodeURIComponent(talukId)}` : '';
  return apiGet(`/api/helpdesk/alerts${qs}`, options);
}

export function publishRegionalAlert(payload, options = {}) {
  return apiPost('/api/helpdesk/alerts', payload, options);
}

export function subscribeRegionalAlerts(payload, options = {}) {
  return apiPost('/api/helpdesk/alerts/subscribe', payload, options);
}

export function submitPestReport(payload, options = {}) {
  return apiPost('/api/helpdesk/pest-reports', payload, options);
}

export function fetchPestReports(talukId = '', options = {}) {
  const qs = talukId ? `?taluk_id=${encodeURIComponent(talukId)}` : '';
  return apiGet(`/api/helpdesk/pest-reports${qs}`, options);
}

export function adminAssignHelpDeskQuery(queryId, payload, options = {}) {
  return apiPatch(`/api/helpdesk/admin/queries/${encodeURIComponent(queryId)}/assign`, payload, options);
}

export function adminReviewPestReport(reportId, payload, options = {}) {
  return apiPatch(`/api/helpdesk/admin/pest-reports/${reportId}/review`, payload, options);
}
