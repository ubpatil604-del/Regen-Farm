import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  CloudSun,
  HelpCircle,
  Leaf,
  Mic,
  MicOff,
  PhoneCall,
  RotateCcw,
  Send,
  Sparkles,
  Sprout,
  TrendingUp,
  Volume2,
} from 'lucide-react';
import {
  fetchChatConversations,
  fetchChatHistory,
  postChatMessage,
  postChatReset,
} from '../api/client';
import { ExpertHelpCard } from '../components/chat/ExpertHelpCard';
import { AssistantVoiceIllustration } from '../components/illustrations/AgriIllustrations';
import { ReadAloudButton } from '../components/voice/ReadAloudButton';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { useVoice } from '../context/VoiceContext';
import '../styles/chat.css';

const CACHE_KEY = 'kadalekendra_chat_offline_faq_v1';

const STARTERS = [
  {
    id: 'mandi',
    Icon: TrendingUp,
    labelKey: 'chat.starterMandi',
    msgEn: "What is today's APMC rate?",
    msgKn: 'ಇಂದಿನ ಎಪಿಎಂಸಿ ಕಡಲೆ ಬೆಲೆ ಎಷ್ಟು?',
  },
  {
    id: 'plant',
    Icon: Sprout,
    labelKey: 'chat.starterPlant',
    msgEn: 'My Bengal gram plant has a problem',
    msgKn: 'ನನ್ನ ಕಡಲೆ ಗಿಡಕ್ಕೆ ರೋಗ ಬಂದಿದೆ',
  },
  {
    id: 'weather',
    Icon: CloudSun,
    labelKey: 'chat.starterWeather',
    msgEn: "What is today's weather for my crop?",
    msgKn: 'ಇಂದಿನ ಹವಾಮಾನ ಹೇಗಿದೆ?',
  },
  {
    id: 'regen',
    Icon: Leaf,
    labelKey: 'chat.starterRegen',
    msgEn: 'What is regenerative farming for Bengal gram?',
    msgKn: 'ಕಡಲೆಗೆ ಪುನರುತ್ಪಾದಕ ಕೃಷಿ ಎಂದರೇನು?',
  },
  {
    id: 'sowing',
    Icon: BookOpen,
    labelKey: 'chat.starterSowing',
    msgEn: 'How should I sow Bengal gram and treat seeds?',
    msgKn: 'ಕಡಲೆ ಬಿತ್ತನೆ ಮತ್ತು ಬೀಜೋಪಚಾರ ಹೇಗೆ?',
  },
  {
    id: 'site',
    Icon: HelpCircle,
    labelKey: 'chat.starterSite',
    msgEn: 'How do I use KadaleKendra?',
    msgKn: 'ಕಡಲೆ ಕೇಂದ್ರ ವೆಬ್‌ಸೈಟ್ ಹೇಗೆ ಬಳಸುವುದು?',
  },
];

function getOfflineFallback(text) {
  const lower = String(text || '').toLowerCase();
  if (/mandi|rate|price|bele|ಮಂಡಿ|ಬೆಲೆ|ದರ/.test(lower)) {
    return {
      textEn:
        'Network is slow right now. Official RMS 2027-28 Bengal gram MSP is ₹5,958/qtl; retry in a moment for live Gadag mandi rates.',
      textKn:
        'ಈಗ ನೆಟ್‌ವರ್ಕ್ ನಿಧಾನವಾಗಿದೆ. ಅಧಿಕೃತ RMS 2027-28 ಕಡಲೆ ಎಂಎಸ್‌ಪಿ ₹5,958/qtl ಇದೆ; ತಾಜಾ ಮಂಡಿ ದರಕ್ಕೆ ಸ್ವಲ್ಪ ಸಮಯದ ನಂತರ ಪ್ರಯತ್ನಿಸಿ.',
      source: 'Cached RMS MSP note',
    };
  }
  if (/wilt|yellow|spot|roga|badive|ರೋಗ|ಹಳದಿ|ಬಾಡಿ|ಚುಕ್ಕೆ/.test(lower)) {
    return {
      textEn:
        'Network is slow right now. For safe first-line care, avoid flood watering and check lower stems before using Trichoderma viride (5 g/L).',
      textKn:
        'ಈಗ ನೆಟ್‌ವರ್ಕ್ ನಿಧಾನವಾಗಿದೆ. ಸುರಕ್ಷಿತ ಕ್ರಮವಾಗಿ ಪ್ರವಾಹ ನೀರಾವರಿ ತಪ್ಪಿಸಿ ಮತ್ತು ಕೆಳಗಿನ ಕಾಂಡ ಪರೀಕ್ಷಿಸಿ ಟ್ರೈಕೋಡರ್ಮಾ (5 ಗ್ರಾಂ/ಲೀ) ಬಳಸಿ.',
      source: 'Cached KVK Hulkoti tip',
    };
  }
  return {
    textEn:
      'Could not reach KadaleKendra right now. Please try again when network improves or call the free Kisan Call Centre at 1800-180-1551.',
    textKn:
      'ಈಗ ಕಡಲೆ ಕೇಂದ್ರದೊಂದಿಗೆ ಸಂಪರ್ಕ ಸಿಗಲಿಲ್ಲ. ನೆಟ್‌ವರ್ಕ್ ಬಂದ ಮೇಲೆ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ ಅಥವಾ ಉಚಿತ ಕಿಸಾನ್ ಕಾಲ್ ಸೆಂಟರ್ 1800-180-1551 ಕ್ಕೆ ಕರೆ ಮಾಡಿ.',
    source: 'Offline help note',
  };
}

const KANNADA_SCRIPT_RE = /[\u0C80-\u0CFF]/;

/**
 * Parse a dense plain-text answer into visual, fast-to-scan pieces:
 * - highlights: extracted doses/pH/prices/percentages (e.g. "pH 7.8", "10 ಕೆಜಿ", "0.5%", "₹5,958")
 * - points: crisp individual sentences shown as numbered rows
 * - phone: detected helpline number (e.g. "9480552339", "1800-180-1551") for 1-tap calling
 */
function parseVisualReply(rawText) {
  const text = String(rawText || '').replace(/\s+/g, ' ').trim();
  if (!text) return { isKannadaText: false, highlights: [], points: [], phone: null };

  const isKannadaText = KANNADA_SCRIPT_RE.test(text);

  // Detect phone numbers (10-digit Indian mobile or toll-free 1800)
  const phoneMatch = text.match(/(?:1800[-\s]?\d{3}[-\s]?\d{4}|(?:\+91[-\s]?)?[6-9]\d{9})/);
  const phone = phoneMatch ? phoneMatch[0].replace(/[\s-]/g, '') : null;
  const displayPhone = phoneMatch ? phoneMatch[0] : null;

  // Extract concise numeric metrics / doses for quick glance chips
  const patterns = [
    /(?:pH|ಪಿ\.?\s?ಎಚ್)\s*(?:>|<|≥|≤)?\s*\d+(?:\.\d+)?/gi,
    /₹\s?[\d,]+(?:\s?\/\s?(?:qtl|ac|acre|kg|ಕ್ವಿಂ))?/gi,
    /\d+(?:\.\d+)?(?:\s?[–-]\s?\d+(?:\.\d+)?)?\s?(?:ಕೆಜಿ|ಗ್ರಾಂ|ಮಿ\.ಲೀ|ಲೀ|kg\/ac|kg\/ha|kg|g\/L|ml\/L|mm|°C|t\/ac|ಟನ್)/gi,
    /\d+(?:\.\d+)?\s?%/g,
  ];
  const seen = new Set();
  const highlights = [];
  for (const re of patterns) {
    const matches = text.match(re) || [];
    for (const m of matches) {
      const clean = m.trim().replace(/\s+/g, ' ');
      const key = clean.toLowerCase();
      if (!seen.has(key) && highlights.length < 5) {
        seen.add(key);
        highlights.push(clean);
      }
    }
  }

  // Split into scannable short sentence cards (keeps abbreviations like pH/0.5 intact)
  const splitSentences = text
    .split(/(?<=[.!?।])\s+(?=[^\d])/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  return {
    isKannadaText,
    highlights,
    points: splitSentences.length >= 2 ? splitSentences : [text],
    phone,
    displayPhone,
  };
}

export function FarmerAssistant() {
  const { lang, lowBandwidth, selectedTalukRecord, t } = useApp();
  const { session } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const consumedQueryRef = useRef('');
  const {
    isListening,
    audioLevel,
    interimTranscript,
    micError,
    clearMicError,
    startListening,
    stopListening,
    speak,
    stopSpeech,
    slowMode,
    setSlowMode,
  } = useVoice();

  const [conversationId, setConversationId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [draftText, setDraftText] = useState('');
  const [sending, setSending] = useState(false);
  const [tapMode, setTapMode] = useState(false);
  const [autoRead, setAutoRead] = useState(false);
  const [offlineNote, setOfflineNote] = useState('');
  const [showExpertCard, setShowExpertCard] = useState(false);
  const [latestHelplines, setLatestHelplines] = useState([]);
  const [latestTopic, setLatestTopic] = useState('general_doubt');
  const [historyLoaded, setHistoryLoaded] = useState(false);

  const feedEndRef = useRef(null);
  const isKn = lang === 'kn';
  const activeTalukLabel = isKn
    ? selectedTalukRecord.name_kn
    : selectedTalukRecord.name_en;

  // Restore latest conversation once on mount
  useEffect(() => {
    let cancelled = false;
    async function loadRecent() {
      if (!session?.access_token) {
        setHistoryLoaded(true);
        return;
      }
      try {
        const list = await fetchChatConversations(session.access_token);
        if (cancelled) return;
        if (Array.isArray(list) && list.length > 0 && list[0].status === 'active') {
          const detail = await fetchChatHistory(list[0].id, session.access_token);
          if (cancelled) return;
          setConversationId(detail.conversation.id);
          setLatestTopic(detail.conversation.active_topic || 'general_doubt');
          const hydrated = (detail.messages || []).map((m) => ({
            id: m.id,
            role: m.role,
            inputMode: m.input_mode || 'text',
            textEn: m.content_text,
            textKn: m.content_text,
            contentText: m.content_text,
            evidenceType: m.evidence_type,
            sourceRef: m.source_ref,
            quickReplies: m.quick_replies || [],
            deepLinkRoute: null,
            deepLinkLabelEn: null,
            deepLinkLabelKn: null,
          }));
          setMessages(hydrated);
        }
      } catch {
        // Silent start when offline or first visit
      } finally {
        if (!cancelled) setHistoryLoaded(true);
      }
    }
    loadRecent();
    return () => {
      cancelled = true;
    };
  }, [session?.access_token]);

  useEffect(() => {
    feedEndRef.current?.scrollIntoView?.({ behavior: 'auto', block: 'end' });
  }, [messages.length, sending, showExpertCard]);

  const sendMessage = useCallback(
    async (rawText, inputMode = 'text') => {
      const cleaned = String(rawText || '').trim();
      if (!cleaned || sending) return;
      stopSpeech();
      setOfflineNote('');
      setDraftText('');

      const tempFarmerId = `farmer-${Date.now()}`;
      setMessages((prev) => [
        ...prev,
        {
          id: tempFarmerId,
          role: 'farmer',
          inputMode,
          contentText: cleaned,
          textEn: cleaned,
          textKn: cleaned,
        },
      ]);

      // Automatically read replies aloud when the farmer spoke their question
      const shouldSpeakReply = inputMode === 'voice' || autoRead;
      if (inputMode === 'voice') {
        setAutoRead(true);
      }

      setSending(true);
      try {
        const res = await postChatMessage(
          {
            conversation_id: conversationId,
            message: cleaned,
            input_mode: inputMode,
            lang,
            active_taluk: selectedTalukRecord.id,
            low_bandwidth: lowBandwidth,
          },
          session?.access_token
        );

        setConversationId(res.conversation_id);
        setLatestTopic(res.topic || 'general_doubt');

        const assistantMsg = {
          id: res.message_id || `assistant-${Date.now()}`,
          role: 'assistant',
          inputMode: 'text',
          contentText: res.reply_text,
          textEn: res.reply_text_en,
          textKn: res.reply_text_kn,
          evidenceType: res.evidence_type,
          sourceRef: res.source_ref,
          quickReplies: res.quick_replies || [],
          deepLinkRoute: res.deep_link_route,
          deepLinkLabelEn: res.deep_link_label_en,
          deepLinkLabelKn: res.deep_link_label_kn,
        };
        setMessages((prev) => [...prev, assistantMsg]);

        // Cache last verified answer lightly for shaky 2G/3G networks
        try {
          localStorage.setItem(
            CACHE_KEY,
            JSON.stringify({
              savedAt: new Date().toISOString().slice(0, 10),
              textEn: res.reply_text_en,
              textKn: res.reply_text_kn,
            })
          );
        } catch {
          // Ignore storage quota issues
        }

        if (res.escalation_recommended) {
          setShowExpertCard(true);
          if (Array.isArray(res.helplines)) {
            setLatestHelplines(res.helplines);
          }
        }

        if (shouldSpeakReply) {
          speak({
            key: assistantMsg.id,
            textEn: res.reply_text_en,
            textKn: res.reply_text_kn,
            slow: slowMode,
          });
        }
      } catch {
        const fallback = getOfflineFallback(cleaned);
        const offlineId = `offline-${Date.now()}`;
        setOfflineNote(t('chat.offlineFallbackNote'));
        setMessages((prev) => [
          ...prev,
          {
            id: offlineId,
            role: 'assistant',
            inputMode: 'text',
            contentText: isKn ? fallback.textKn : fallback.textEn,
            textEn: fallback.textEn,
            textKn: fallback.textKn,
            evidenceType: 'general_tip',
            sourceRef: fallback.source,
            quickReplies: [],
          },
        ]);
        if (shouldSpeakReply) {
          speak({
            key: offlineId,
            textEn: fallback.textEn,
            textKn: fallback.textKn,
            slow: slowMode,
          });
        }
      } finally {
        setSending(false);
      }
    },
    [
      autoRead,
      conversationId,
      isKn,
      lang,
      lowBandwidth,
      selectedTalukRecord.id,
      sending,
      session?.access_token,
      slowMode,
      speak,
      stopSpeech,
      t,
    ]
  );

  useEffect(() => {
    const q = searchParams.get('q')?.trim();
    if (!historyLoaded || !q || consumedQueryRef.current === q) return;
    consumedQueryRef.current = q;
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete('q');
      return next;
    }, { replace: true });
    sendMessage(q, 'voice');
  }, [historyLoaded, searchParams, sendMessage, setSearchParams]);

  const handleMicStart = useCallback(() => {
    if (sending) return;
    startListening({
      dictationHandler: (transcript) => {
        if (transcript && transcript.trim()) {
          sendMessage(transcript, 'voice');
        }
      },
    });
  }, [sendMessage, sending, startListening]);

  async function handleResetTopic() {
    stopSpeech();
    setShowExpertCard(false);
    setOfflineNote('');
    try {
      if (session?.access_token) {
        const res = await postChatReset(
          {
            conversation_id: conversationId,
            taluk_id: selectedTalukRecord.id,
            lang,
          },
          session.access_token
        );
        setConversationId(res.conversation_id);
      } else {
        setConversationId(null);
      }
    } catch {
      setConversationId(null);
    }
    setMessages([]);
    setLatestTopic('general_doubt');
  }

  function handleFormSubmit(e) {
    e.preventDefault();
    sendMessage(draftText, 'text');
  }

  function evidenceLabel(type) {
    if (type === 'live_data') return t('chat.evLiveData');
    if (type === 'verified_guide') return t('chat.evVerifiedGuide');
    if (type === 'expert_help') return t('chat.evExpertHelp');
    return t('chat.evGeneralTip');
  }

  const lastFarmerSummary =
    messages
      .filter((m) => m.role === 'farmer')
      .slice(-2)
      .map((m) => m.contentText)
      .join(' | ') || `${activeTalukLabel} Bengal gram question`;

  return (
    <div className="chat-page">
      <header className="chat-header-card">
        <div className="chat-header-identity">
          <div className="chat-header-avatar">
            <AssistantVoiceIllustration size={42} />
          </div>
          <div className="chat-header-title-wrap">
            <h2 className="chat-title">{t('chat.title')}</h2>
            <p className="chat-subtitle">
              {t('chat.subtitle', { taluk: activeTalukLabel })}
            </p>
          </div>
        </div>

        <div className="chat-header-actions">
          <button
            type="button"
            className={`chat-control-btn ${autoRead ? 'is-active' : ''}`}
            aria-pressed={autoRead}
            onClick={() => setAutoRead((prev) => !prev)}
          >
            <Volume2 size={15} strokeWidth={2} aria-hidden="true" />
            <span>{autoRead ? t('chat.autoReadOn') : t('chat.autoReadOff')}</span>
          </button>

          <button
            type="button"
            className={`chat-control-btn mono-num ${slowMode ? 'is-active' : ''}`}
            aria-pressed={slowMode}
            onClick={() => setSlowMode((prev) => !prev)}
          >
            {t('voice.slowToggle')}
          </button>

          <button
            type="button"
            className="chat-control-btn"
            onClick={handleResetTopic}
          >
            <RotateCcw size={15} strokeWidth={2} aria-hidden="true" />
            <span>{t('chat.newTopic')}</span>
          </button>
        </div>
      </header>

      {offlineNote && (
        <div className="chat-offline-note" role="status" aria-live="polite">
          {offlineNote}
        </div>
      )}

      {micError && (
        <div className="chat-offline-note" role="alert" aria-live="polite">
          {micError === 'permission_denied'
            ? t('voice.micPermissionDenied')
            : micError === 'no_speech'
            ? t('voice.micNoSpeech')
            : micError === 'unsupported'
            ? t('voice.micUnsupported')
            : t('voice.micGenericError')}{' '}
          <button
            type="button"
            className="chat-quick-btn"
            style={{ minHeight: 36, marginLeft: 8 }}
            onClick={clearMicError}
          >
            {t('alerts.dismiss')}
          </button>
        </div>
      )}

      <section className="chat-feed-panel" aria-live="polite">
        {historyLoaded && messages.length === 0 && (
          <div className="chat-starter-wrap">
            <div className="chat-starter-intro">
              <div className="chat-avatar-sm">
                <AssistantVoiceIllustration size={30} />
              </div>
              <span>{t('chat.welcome', { taluk: activeTalukLabel })}</span>
            </div>
            <div className="chat-starter-grid">
              {STARTERS.map(({ id, Icon, labelKey, msgEn, msgKn }) => (
                <button
                  key={id}
                  type="button"
                  className="chat-starter-btn"
                  onClick={() => sendMessage(isKn ? msgKn : msgEn, 'chip')}
                >
                  <span className="chat-starter-icon">
                    <Icon size={19} strokeWidth={2} aria-hidden="true" />
                  </span>
                  <span>{t(labelKey)}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((msg) => {
          const isAssistant = msg.role === 'assistant';
          const textToShow = isAssistant
            ? msg.contentText || (isKn ? msg.textKn : msg.textEn)
            : msg.contentText;
          const parsed = isAssistant ? parseVisualReply(textToShow) : null;
          const preferKnChips = isKn || Boolean(parsed?.isKannadaText);

          return (
            <div
              key={msg.id}
              className={`chat-row ${isAssistant ? 'chat-row--assistant' : 'chat-row--farmer'}`}
            >
              {isAssistant && (
                <div className="chat-avatar-sm" aria-hidden="true">
                  <AssistantVoiceIllustration size={30} />
                </div>
              )}

              <article
                className={`chat-msg ${
                  isAssistant
                    ? `chat-msg--assistant is-${msg.evidenceType || 'general_tip'}`
                    : 'chat-msg--farmer'
                }`}
              >
                <div className="chat-msg-meta">
                  <span className="chat-role-label">
                    {isAssistant
                      ? preferKnChips
                        ? 'ಕಡಲೆ ಸಾಥಿ'
                        : t('chat.assistantLabel')
                      : t('chat.farmerLabel')}
                  </span>
                  {msg.inputMode === 'voice' && (
                    <span className="voice-mode-badge">{t('voice.voiceBadge')}</span>
                  )}
                  {isAssistant && msg.evidenceType && (
                    <span
                      className={`chat-evidence-tag chat-evidence-tag--${msg.evidenceType}`}
                    >
                      {evidenceLabel(msg.evidenceType)}
                    </span>
                  )}
                  {isAssistant && msg.sourceRef && (
                    <span className="chat-source-ref">{msg.sourceRef}</span>
                  )}
                </div>

                {!isAssistant ? (
                  <p className="chat-msg-text">{textToShow}</p>
                ) : (
                  <>
                    {/* Quick-Glance Metric / Dose Pills */}
                    {parsed.highlights.length > 0 && (
                      <div
                        className="chat-highlights-strip"
                        aria-label={preferKnChips ? 'ಪ್ರಮುಖ ಅಂಕಿಅಂಶಗಳು' : 'Key numbers'}
                      >
                        {parsed.highlights.map((chip) => (
                          <span key={chip} className="chat-highlight-chip">
                            <Sparkles size={12} aria-hidden="true" />
                            <span>{chip}</span>
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Scannable Numbered Key Points */}
                    {parsed.points.length >= 2 ? (
                      <ul className="chat-points-list">
                        {parsed.points.map((pt, i) => (
                          <li key={i} className="chat-point-item">
                            <span className="chat-point-num" aria-hidden="true">
                              {i + 1}
                            </span>
                            <span>{pt}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="chat-msg-text">{textToShow}</p>
                    )}

                    <div className="chat-msg-actions">
                      <ReadAloudButton
                        speakKey={msg.id}
                        labelEn={preferKnChips ? 'ಕೇಳಿ' : t('voice.listenBtn')}
                        labelKn="ಕೇಳಿ"
                        textEn={msg.textEn || textToShow}
                        textKn={msg.textKn || textToShow}
                      />
                      {parsed.phone && (
                        <a href={`tel:${parsed.phone}`} className="chat-call-pill">
                          <PhoneCall size={13} aria-hidden="true" />
                          <span>
                            {preferKnChips ? `ಕರೆ ${parsed.displayPhone}` : `Call ${parsed.displayPhone}`}
                          </span>
                        </a>
                      )}
                      {msg.deepLinkRoute && (
                        <Link to={msg.deepLinkRoute} className="chat-deep-link">
                          <span>
                            {preferKnChips
                              ? msg.deepLinkLabelKn || msg.deepLinkLabelEn
                              : msg.deepLinkLabelEn}
                          </span>
                          <ArrowRight size={14} strokeWidth={2} aria-hidden="true" />
                        </Link>
                      )}
                    </div>

                    {Array.isArray(msg.quickReplies) && msg.quickReplies.length > 0 && (
                      <div className="chat-quick-row">
                        {msg.quickReplies.slice(0, 3).map((qr) => (
                          <button
                            key={qr.id}
                            type="button"
                            className="chat-quick-btn"
                            onClick={() =>
                              sendMessage(
                                preferKnChips ? qr.message_kn : qr.message_en,
                                'chip'
                              )
                            }
                          >
                            {preferKnChips ? qr.label_kn : qr.label_en}
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </article>
            </div>
          );
        })}

        {sending && (
          <div className="chat-row chat-row--assistant">
            <div className="chat-avatar-sm" aria-hidden="true">
              <AssistantVoiceIllustration size={30} />
            </div>
            <div className="chat-typing-bubble">
              <span className="chat-typing-dots" aria-hidden="true">
                <span />
                <span />
                <span />
              </span>
              <span>{t('chat.checkingGuide')}</span>
            </div>
          </div>
        )}

        {showExpertCard && (
          <ExpertHelpCard
            conversationId={conversationId}
            topic={latestTopic}
            summaryText={lastFarmerSummary}
            helplines={latestHelplines}
          />
        )}

        <div ref={feedEndRef} />
      </section>

      <div className="chat-kvk-bar">
        <span className="chat-kvk-text">
          {isKn
            ? 'ಹುಲಕೋಟಿ ಕೃಷಿ ವಿಜ್ಞಾನ ಕೇಂದ್ರದ ತಜ್ಞರ ಸಹಾಯ ಬೇಕೇ?'
            : 'Need KVK Hulkoti expert advice?'}
        </span>
        <div className="chat-kvk-actions">
          <a href="tel:+919480552339" className="chat-call-pill">
            <PhoneCall size={13} aria-hidden="true" />
            <span>{isKn ? 'ಕರೆ ಮಾಡಿ' : 'Call KVK'}</span>
          </a>
          <Link to="/app/help-desk" className="chat-deep-link">
            <span>{isKn ? 'ರೈತ ಸಹಾಯ ಕೇಂದ್ರ' : 'Help Desk'}</span>
          </Link>
        </div>
      </div>

      <form className="chat-composer" onSubmit={handleFormSubmit}>
        <div className="chat-composer-row">
          <button
            type="button"
            className={`chat-mic-btn ${isListening ? 'is-listening' : ''}`}
            disabled={sending}
            aria-pressed={isListening}
            aria-label={isListening ? t('voice.tapToStop') : t('voice.holdToSpeak')}
            onPointerDown={() => {
              if (!tapMode) handleMicStart();
            }}
            onPointerUp={() => {
              if (!tapMode) stopListening();
            }}
            onPointerCancel={() => {
              if (!tapMode) stopListening();
            }}
            onClick={() => {
              if (!tapMode) return;
              if (isListening) stopListening();
              else handleMicStart();
            }}
          >
            {isListening ? (
              <MicOff size={18} strokeWidth={2} aria-hidden="true" />
            ) : (
              <Mic size={18} strokeWidth={2} aria-hidden="true" />
            )}
            <span className="chat-mic-label-desktop">
              {isListening
                ? tapMode
                  ? t('voice.tapToStop')
                  : t('voice.listeningActive')
                : tapMode
                ? t('voice.tapToSpeak')
                : t('chat.speakShort')}
            </span>
          </button>

          <input
            type="text"
            className="chat-text-input"
            value={isListening && interimTranscript ? interimTranscript : draftText}
            onChange={(e) => setDraftText(e.target.value)}
            placeholder={t('chat.inputPlaceholder', { taluk: activeTalukLabel })}
            aria-label={t('chat.inputLabel')}
            disabled={sending}
          />

          <button
            type="submit"
            className="chat-send-btn"
            disabled={sending || !draftText.trim()}
            aria-label={t('chat.sendBtn')}
          >
            <Send size={16} strokeWidth={2.2} aria-hidden="true" />
            <span className="chat-send-label">{t('chat.sendBtn')}</span>
          </button>
        </div>

        {isListening && (
          <div className="voice-meter-track" aria-hidden="true">
            <div
              className="voice-meter-fill"
              style={{ width: `${Math.max(8, Math.round(audioLevel * 100))}%` }}
            />
          </div>
        )}

        <div className="chat-composer-meta">
          <span>{t('chat.composerHint')}</span>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <button
              type="button"
              className={`voice-tap-toggle ${tapMode ? 'is-active' : ''}`}
              style={{ minHeight: 34, padding: '0 8px' }}
              aria-pressed={tapMode}
              onClick={() => setTapMode((prev) => !prev)}
            >
              {tapMode ? t('voice.tapModeOn') : t('voice.tapModeLabel')}
            </button>
            <button
              type="button"
              className="read-aloud-slow-btn"
              style={{ minHeight: 34 }}
              onClick={() => setShowExpertCard((prev) => !prev)}
            >
              {t('chat.needOfficerLink')}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
