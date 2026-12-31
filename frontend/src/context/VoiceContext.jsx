import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  postVoiceCommand,
  postVoiceConfirm,
  postVoiceSpeak,
} from '../api/client';
import { useApp } from './AppContext';
import { useAuth } from './AuthContext';

const MAX_CAPTURE_MS = 15000;
const SILENCE_AUTO_STOP_MS = 3500;

const VoiceContext = createContext(null);

function clientSanitizeSpeech(rawText, lang) {
  if (!rawText) return '';
  let out = String(rawText)
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[*_`#•]+/g, ' ')
    .replace(/[—–]/g, ', ')
    .replace(/·/g, ', ');

  const isKn = String(lang).startsWith('kn');
  out = out.replace(/₹\s*([0-9][0-9,]*)\s*\/\s*qtl/gi, (_, num) =>
    isKn ? `ಪ್ರತಿ ಕ್ವಿಂಟಲ್‌ಗೆ ${num} ರೂಪಾಯಿ` : `${num} rupees per quintal`
  );
  out = out.replace(/₹\s*([0-9][0-9,]*)/g, (_, num) =>
    isKn ? `${num} ರೂಪಾಯಿ` : `${num} rupees`
  );
  out = out.replace(/\bqtl\/acre\b/gi, isKn ? 'ಪ್ರತಿ ಎಕರೆಗೆ ಕ್ವಿಂಟಲ್' : 'quintals per acre');
  out = out.replace(/\bg\/L\b/gi, isKn ? 'ಗ್ರಾಂ ಪ್ರತಿ ಲೀಟರ್‌ಗೆ' : 'grams per litre');
  out = out.replace(/\bg\/kg\b/gi, isKn ? 'ಗ್ರಾಂ ಪ್ರತಿ ಕೆಜಿಗೆ' : 'grams per kilogram');
  out = out.replace(/\bml\/L\b/gi, isKn ? 'ಮಿಲಿಲೀಟರ್ ಪ್ರತಿ ಲೀಟರ್‌ಗೆ' : 'millilitres per litre');
  out = out.replace(/\//g, ' ');
  return out.replace(/\s+/g, ' ').trim();
}

function selectPreferredVoice(voices, targetLang) {
  const bcp = targetLang === 'kn' ? 'kn' : 'en-in';
  const exactIn = voices.find((v) =>
    v.lang?.toLowerCase().startsWith(targetLang === 'kn' ? 'kn-in' : 'en-in')
  );
  if (exactIn) return exactIn;
  const partial = voices.find((v) => v.lang?.toLowerCase().startsWith(bcp));
  if (partial) return partial;
  if (targetLang === 'en') {
    return voices.find((v) => v.lang?.toLowerCase().startsWith('en')) || null;
  }
  return null;
}

function localFallbackCommand(transcript, lang, activeTaluk) {
  const raw = String(transcript || '').trim();
  const lower = raw.toLowerCase();
  const isKn = lang === 'kn';

  if (!raw || raw.length < 2) {
    return {
      session_id: null,
      transcript,
      lang,
      intent: 'unknown',
      confidence: 0.25,
      entities: { taluk: activeTaluk },
      needs_confirmation: true,
      target_route: null,
      open_camera: false,
      spoken_reply_kn: isKn
        ? 'ಕ್ಷಮಿಸಿ, ಮಾತು ಅರ್ಥವಾಗಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಕೆಳಗಿನ ಉದಾಹರಣೆಯನ್ನು ಒತ್ತಿರಿ.'
        : 'Could not recognize that command clearly. Try an example chip below.',
      spoken_reply_en: 'Could not recognize that command clearly. Try one of the quick commands below.',
    };
  }

  if (/mandi|apmc|rate|price|msp|market|bele|ಬೆಲೆ|ಮಂಡಿ|ದರ/.test(lower)) {
    return {
      session_id: null,
      transcript,
      lang,
      intent: 'check_apmc',
      confidence: 0.88,
      entities: { taluk: activeTaluk, apmc_name: 'Gadag', target_route: '/app/market' },
      needs_confirmation: false,
      target_route: '/app/market',
      open_camera: false,
      spoken_reply_kn: 'ಎಪಿಎಂಸಿ ಕಡಲೆ ದರಪಟ್ಟಿ ಪುಟವನ್ನು ತೆರೆಯಲು ಸಿದ್ಧವಾಗಿದೆ.',
      spoken_reply_en: 'Ready to open the Gadag APMC price ledger.',
    };
  }
  if (/organic|savayava|trichoderma|pseudomonas|neem|remedy|treatment|ಸಾವಯವ|ಔಷಧಿ|ಪರಿಹಾರ/.test(lower)) {
    return {
      session_id: null,
      transcript,
      lang,
      intent: 'read_organic_remedy',
      confidence: 0.88,
      entities: { taluk: activeTaluk, target_route: '/app/disease' },
      needs_confirmation: false,
      target_route: '/app/disease',
      open_camera: false,
      spoken_reply_kn:
        'ಟ್ರೈಕೋಡರ್ಮಾ ವಿರಿಡೆ 5 ಗ್ರಾಂ ಪ್ರತಿ ಲೀಟರ್ ನೀರಿಗೆ ಬೆರೆಸಿ ಬೇರನ್ನು ನೆನೆಸಿ.',
      spoken_reply_en:
        'Drench healthy root rows with 5 grams per litre Trichoderma viride.',
    };
  }
  if (/camera|leaf|disease|wilt|blight|rust|pod borer|roga|ಕ್ಯಾಮೆರಾ|ಎಲೆ|ರೋಗ|ಬಾಡು|ಹಳದಿ/.test(lower)) {
    return {
      session_id: null,
      transcript,
      lang,
      intent: 'open_disease_camera',
      confidence: 0.88,
      entities: { taluk: activeTaluk, target_route: '/app/disease' },
      needs_confirmation: false,
      target_route: '/app/disease',
      open_camera: true,
      spoken_reply_kn: 'ಕಡಲೆ ಎಲೆ ರೋಗ ಪರೀಕ್ಷಾ ಕ್ಯಾಮೆರಾ ತೆರೆಯಲು ಹೌದು ಒತ್ತಿರಿ.',
      spoken_reply_en: 'Tap Yes to open leaf disease camera screening.',
    };
  }
  if (/weather|rain|rainfall|temperature|temp|forecast|humidity|wind|climate|ಹವಾಮಾನ|ಮಳೆ|ಬಿಸಿಲು|ತಾಪಮಾನ/.test(lower)) {
    return {
      session_id: null,
      transcript,
      lang,
      intent: 'check_weather',
      confidence: 0.9,
      entities: { taluk: activeTaluk, target_route: '/app/overview' },
      needs_confirmation: false,
      target_route: '/app/overview',
      open_camera: false,
      spoken_reply_kn: 'ತಾಲೂಕಿನ ಹವಾಮಾನ ಮತ್ತು ತೇವಾಂಶ ಅವಲೋಕನ ಪುಟವನ್ನು ತೆರೆಯಲು ಸಿದ್ಧವಾಗಿದೆ.',
      spoken_reply_en: 'Live weather and moisture overview is ready to open.',
    };
  }
  if (/log field|log note|field log|field logs|my logs|open logs|history|baredu|ದಾಖಲೆ|ಬರೆದುಕೊಳ್ಳಿ/.test(lower)) {
    return {
      session_id: null,
      transcript,
      lang,
      intent: 'log_field_note',
      confidence: 0.87,
      entities: { taluk: activeTaluk, target_route: '/app/logs' },
      needs_confirmation: false,
      target_route: '/app/logs',
      open_camera: false,
      spoken_reply_kn: 'ಕ್ಷೇತ್ರ ದಾಖಲೆಗಳ ಪುಟವನ್ನು ತೆರೆಯಲು ಸಿದ್ಧವಾಗಿದೆ.',
      spoken_reply_en: 'Ready to open Field Feedback Logs.',
    };
  }
  if (/advisory|advice|soil|ph|moisture|irrigation|sowing|gypsum|zinc|salaha|ಸಲಹೆ|ಮಣ್ಣು|ಬಿತ್ತನೆ/.test(lower)) {
    return {
      session_id: null,
      transcript,
      lang,
      intent: 'read_advisory',
      confidence: 0.86,
      entities: { taluk: activeTaluk, target_route: '/app/advisory' },
      needs_confirmation: false,
      target_route: '/app/advisory',
      open_camera: false,
      spoken_reply_kn: 'ನಿಮ್ಮ ತಾಕಿನ ಮಣ್ಣು ಮತ್ತು ಕಡಲೆ ಬೆಳೆ ಸಲಹೆ ಪುಟಕ್ಕೆ ಹೋಗಲು ಸಿದ್ಧವಾಗಿದೆ.',
      spoken_reply_en: 'Ready to inspect your Gadag plot agronomic advisory.',
    };
  }
  if (/overview|dashboard|home|summary|district|ಮುಖಪುಟ|ಅವಲೋಕನ|ಜಿಲ್ಲೆ/.test(lower)) {
    return {
      session_id: null,
      transcript,
      lang,
      intent: 'open_overview',
      confidence: 0.86,
      entities: { taluk: activeTaluk, target_route: '/app/overview' },
      needs_confirmation: false,
      target_route: '/app/overview',
      open_camera: false,
      spoken_reply_kn: 'ಜಿಲ್ಲಾ ಅವಲೋಕನ ಪುಟವನ್ನು ತೆರೆಯಲು ಸಿದ್ಧವಾಗಿದೆ.',
      spoken_reply_en: 'Ready to open District Overview.',
    };
  }

  const assistantRoute = `/app/assistant?q=${encodeURIComponent(raw)}`;
  return {
    session_id: null,
    transcript: raw,
    lang,
    intent: 'ask_assistant',
    confidence: 0.75,
    entities: { taluk: activeTaluk, target_route: assistantRoute },
    needs_confirmation: false,
    target_route: assistantRoute,
    open_camera: false,
    spoken_reply_kn: `ನಿಮ್ಮ ಪ್ರಶ್ನೆಗೆ ಕಡಲೆ ಕೇಂದ್ರ ಸಹಾಯಕವನ್ನು ತೆರೆಯಲು ಸಿದ್ಧವಾಗಿದೆ: ${raw}`,
    spoken_reply_en: `Ready to ask KadaleKendra Assistant: ${raw}`,
  };
}

export function VoiceProvider({ children }) {
  const { lang, lowBandwidth, selectedTalukRecord, setActiveTaluk } = useApp();
  const { isAuthenticated, session } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [slowMode, setSlowMode] = useState(false);
  const [speakingState, setSpeakingState] = useState('idle'); // 'idle' | 'speaking' | 'paused'
  const [activeSpeakKey, setActiveSpeakKey] = useState('');
  const [activeStepId, setActiveStepId] = useState(null);

  const [isListening, setIsListening] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [micError, setMicError] = useState('');
  const [pendingAction, setPendingAction] = useState(null);
  const [cameraAutoTriggerNonce, setCameraAutoTriggerNonce] = useState(0);

  const voicesRef = useRef([]);
  const activeAudioRef = useRef(null);
  const speakSessionRef = useRef(0);
  const stepCallbackRef = useRef(null);

  const recognitionRef = useRef(null);
  const recorderRef = useRef(null);
  const streamRef = useRef(null);
  const audioCtxRef = useRef(null);
  const meterRafRef = useRef(0);
  const maxTimerRef = useRef(0);
  const silenceTimerRef = useRef(0);
  const dictationCallbackRef = useRef(null);
  const wantListeningRef = useRef(false);

  const clearListenTimersAndStreams = useCallback(() => {
    if (maxTimerRef.current) {
      window.clearTimeout(maxTimerRef.current);
      maxTimerRef.current = 0;
    }
    if (silenceTimerRef.current) {
      window.clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = 0;
    }
    if (meterRafRef.current) {
      window.cancelAnimationFrame(meterRafRef.current);
      meterRafRef.current = 0;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setAudioLevel(0);
  }, []);

  const stopSpeech = useCallback(() => {
    speakSessionRef.current += 1;
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
    if (activeAudioRef.current) {
      activeAudioRef.current.pause();
      activeAudioRef.current = null;
    }
    setSpeakingState('idle');
    setActiveSpeakKey('');
    setActiveStepId(null);
    stepCallbackRef.current?.(null);
    stepCallbackRef.current = null;
  }, []);

  const stopListening = useCallback(() => {
    wantListeningRef.current = false;
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore already-stopped recognition
      }
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.stop();
      } catch {
        // Ignore already-stopped recorder
      }
    }
    setIsListening(false);
    clearListenTimersAndStreams();
  }, [clearListenTimersAndStreams]);

  // Cache browser SpeechSynthesis voices
  useEffect(() => {
    if (typeof window === 'undefined' || !window.speechSynthesis) return undefined;
    const loadVoices = () => {
      voicesRef.current = window.speechSynthesis.getVoices() || [];
    };
    loadVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', loadVoices);
    return () => window.speechSynthesis.removeEventListener?.('voiceschanged', loadVoices);
  }, []);

  // Automatically cancel speech & recording on route navigation or sign-out
  useEffect(() => {
    stopSpeech();
    stopListening();
  }, [location.pathname, isAuthenticated, stopSpeech, stopListening]);

  // Cleanup everything on unmount
  useEffect(() => {
    return () => {
      stopSpeech();
      stopListening();
    };
  }, [stopSpeech, stopListening]);

  const pauseSpeech = useCallback(() => {
    if (activeAudioRef.current && !activeAudioRef.current.paused) {
      activeAudioRef.current.pause();
      setSpeakingState('paused');
      return;
    }
    if (typeof window !== 'undefined' && window.speechSynthesis?.speaking) {
      window.speechSynthesis.pause();
      setSpeakingState('paused');
    }
  }, []);

  const resumeSpeech = useCallback(() => {
    if (activeAudioRef.current && activeAudioRef.current.paused) {
      activeAudioRef.current.play().catch(() => {});
      setSpeakingState('speaking');
      return;
    }
    if (typeof window !== 'undefined' && window.speechSynthesis?.paused) {
      window.speechSynthesis.resume();
      setSpeakingState('speaking');
    }
  }, []);

  const playSingleSegment = useCallback(
    async (rawText, targetLang, slowFlag, sessionToken) => {
      if (speakSessionRef.current !== sessionToken) return;
      const sanitized = clientSanitizeSpeech(rawText, targetLang);
      let spokenText = sanitized;
      let bhashiniAudioB64 = null;
      let bhashiniMime = 'audio/mp3';
      const targetRate = slowFlag ? 0.82 : 0.96;

      // In Low-Bandwidth Mode, skip backend TTS audio synthesis and use zero-data device TTS
      if (!lowBandwidth && session?.access_token && rawText) {
        try {
          const res = await postVoiceSpeak(
            { text: rawText, lang: targetLang, slow: slowFlag },
            session.access_token
          );
          if (speakSessionRef.current !== sessionToken) return;
          if (res?.text) spokenText = res.text;
          if (res?.mode === 'bhashini_audio' && res?.audio_base64) {
            bhashiniAudioB64 = res.audio_base64;
            bhashiniMime = res.mime_type || 'audio/mp3';
          }
        } catch {
          // Graceful fallback to on-device SpeechSynthesis
        }
      }

      if (speakSessionRef.current !== sessionToken || !spokenText) return;

      if (bhashiniAudioB64 && typeof Audio !== 'undefined') {
        await new Promise((resolve) => {
          const audio = new Audio(`data:${bhashiniMime};base64,${bhashiniAudioB64}`);
          audio.playbackRate = targetRate;
          activeAudioRef.current = audio;
          audio.onended = () => {
            activeAudioRef.current = null;
            resolve();
          };
          audio.onerror = () => {
            activeAudioRef.current = null;
            resolve();
          };
          audio.play().catch(() => {
            activeAudioRef.current = null;
            resolve();
          });
        });
        return;
      }

      if (typeof window === 'undefined' || !window.speechSynthesis) {
        return;
      }

      await new Promise((resolve) => {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(spokenText);
        utter.lang = targetLang === 'kn' ? 'kn-IN' : 'en-IN';
        utter.rate = targetRate;
        const matchedVoice = selectPreferredVoice(voicesRef.current, targetLang);
        if (matchedVoice) {
          utter.voice = matchedVoice;
        }
        utter.onend = () => resolve();
        utter.onerror = () => resolve();
        window.speechSynthesis.speak(utter);
      });
    },
    [lowBandwidth, session?.access_token]
  );

  const speak = useCallback(
    async ({ key = 'global', textEn = '', textKn = '', slow = slowMode } = {}) => {
      stopSpeech();
      const token = ++speakSessionRef.current;
      const targetLang = lang === 'kn' ? 'kn' : 'en';
      const chosenText = targetLang === 'kn' ? textKn || textEn : textEn || textKn;
      if (!chosenText) return;

      setActiveSpeakKey(key);
      setSpeakingState('speaking');

      await playSingleSegment(chosenText, targetLang, slow, token);

      if (speakSessionRef.current === token) {
        setSpeakingState('idle');
        setActiveSpeakKey('');
        setActiveStepId(null);
      }
    },
    [lang, slowMode, stopSpeech, playSingleSegment]
  );

  const speakSteps = useCallback(
    async ({ key = 'steps', steps = [], onStepChange = null, slow = slowMode } = {}) => {
      stopSpeech();
      if (!steps.length) return;
      const token = ++speakSessionRef.current;
      const targetLang = lang === 'kn' ? 'kn' : 'en';
      stepCallbackRef.current = onStepChange;

      setActiveSpeakKey(key);
      setSpeakingState('speaking');

      for (const step of steps) {
        if (speakSessionRef.current !== token) break;
        const text = targetLang === 'kn' ? step.textKn || step.textEn : step.textEn || step.textKn;
        if (!text) continue;
        setActiveStepId(step.id);
        onStepChange?.(step.id);
        await playSingleSegment(text, targetLang, slow, token);
      }

      if (speakSessionRef.current === token) {
        setSpeakingState('idle');
        setActiveSpeakKey('');
        setActiveStepId(null);
        onStepChange?.(null);
        stepCallbackRef.current = null;
      }
    },
    [lang, slowMode, stopSpeech, playSingleSegment]
  );

  const submitTranscriptOrAudio = useCallback(
    async ({ transcript = '', audioBlob = null }) => {
      const cleaned = (transcript || '').trim();
      if (!cleaned && !audioBlob) return;

      // Dedicated dictation handler from FieldLog overrides navigation commands
      if (dictationCallbackRef.current && cleaned) {
        const handler = dictationCallbackRef.current;
        dictationCallbackRef.current = null;
        handler(cleaned);
        return;
      }

      setIsProcessing(true);
      setMicError('');
      try {
        let resp;
        if (session?.access_token) {
          resp = await postVoiceCommand(
            {
              transcript: cleaned,
              audioBlob,
              lang,
              activeTaluk: selectedTalukRecord.id,
            },
            session.access_token
          );
        } else {
          resp = localFallbackCommand(cleaned, lang, selectedTalukRecord.id);
        }

        const pendingDictationHandler = dictationCallbackRef.current;
        if (pendingDictationHandler && resp?.transcript) {
          dictationCallbackRef.current = null;
          pendingDictationHandler(resp.transcript);
          return;
        }

        const actionObj = {
          kind: 'command',
          sessionId: resp.session_id || null,
          transcript: resp.transcript || cleaned,
          lang: resp.lang || lang,
          intent: resp.intent,
          confidence: Number(resp.confidence || 0),
          entities: resp.entities || { taluk: selectedTalukRecord.id },
          targetRoute: resp.target_route || resp.entities?.target_route || null,
          openCamera: Boolean(resp.open_camera),
          spokenReplyKn: resp.spoken_reply_kn || '',
          spokenReplyEn: resp.spoken_reply_en || '',
          isUnknown: resp.intent === 'unknown',
          saveAsFieldLog: resp.intent === 'log_field_note',
        };
        setPendingAction(actionObj);

        const spokenSummary =
          lang === 'kn' ? actionObj.spokenReplyKn : actionObj.spokenReplyEn;
        if (spokenSummary) {
          speak({
            key: 'assistant_reply',
            textEn: actionObj.spokenReplyEn,
            textKn: actionObj.spokenReplyKn,
          });
        }
      } catch (err) {
        const fallback = localFallbackCommand(cleaned, lang, selectedTalukRecord.id);
        if (cleaned) {
          setPendingAction({
            kind: 'command',
            sessionId: null,
            transcript: cleaned,
            lang,
            intent: fallback.intent,
            confidence: fallback.confidence,
            entities: fallback.entities,
            targetRoute: fallback.target_route,
            openCamera: fallback.open_camera,
            spokenReplyKn: fallback.spoken_reply_kn,
            spokenReplyEn: fallback.spoken_reply_en,
            isUnknown: fallback.intent === 'unknown',
            saveAsFieldLog: fallback.intent === 'log_field_note',
          });
        } else {
          setMicError(err?.message || 'Could not process voice audio.');
        }
      } finally {
        dictationCallbackRef.current = null;
        setIsProcessing(false);
        setInterimTranscript('');
      }
    },
    [lang, selectedTalukRecord.id, session?.access_token, speak]
  );

  const startAudioMeter = useCallback(async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      const buf = new Uint8Array(analyser.frequencyBinCount);

      const tick = () => {
        if (!streamRef.current) return;
        analyser.getByteTimeDomainData(buf);
        let sumSq = 0;
        for (let i = 0; i < buf.length; i += 1) {
          const v = (buf[i] - 128) / 128;
          sumSq += v * v;
        }
        const rms = Math.sqrt(sumSq / buf.length);
        setAudioLevel(Math.min(1, rms * 3.2));
        meterRafRef.current = window.requestAnimationFrame(tick);
      };
      meterRafRef.current = window.requestAnimationFrame(tick);
    } catch {
      // Optional visual meter; ignore if blocked while Web Speech owns mic
    }
  }, []);

  const startListening = useCallback(
    async ({ dictationHandler = null } = {}) => {
      stopSpeech();
      stopListening();
      wantListeningRef.current = true;
      setMicError('');
      setInterimTranscript('');
      dictationCallbackRef.current = dictationHandler;

      const SpeechRec =
        typeof window !== 'undefined' &&
        (window.SpeechRecognition || window.webkitSpeechRecognition);

      const resetSilenceTimer = () => {
        if (silenceTimerRef.current) window.clearTimeout(silenceTimerRef.current);
        silenceTimerRef.current = window.setTimeout(() => {
          stopListening();
        }, SILENCE_AUTO_STOP_MS);
      };

      maxTimerRef.current = window.setTimeout(() => {
        stopListening();
      }, MAX_CAPTURE_MS);

      if (SpeechRec) {
        try {
          const recognition = new SpeechRec();
          recognition.lang = lang === 'kn' ? 'kn-IN' : 'en-IN';
          recognition.continuous = false;
          recognition.interimResults = true;
          recognition.maxAlternatives = 1;
          recognitionRef.current = recognition;

          let finalTranscript = '';
          let latestInterim = '';

          recognition.onstart = () => {
            if (!wantListeningRef.current) {
              try {
                recognition.stop();
              } catch {
                // Already stopping
              }
              return;
            }
            setIsListening(true);
            resetSilenceTimer();
            // Do NOT call getUserMedia (startAudioMeter) while Web Speech API is active:
            // on Android, opening getUserMedia locks the hardware mic and causes Google Speech
            // Recognition to fail with "cannot record now as Chrome is recording".
            setAudioLevel(0.35);
          };

          recognition.onresult = (event) => {
            resetSilenceTimer();
            let interim = '';
            for (let i = event.resultIndex; i < event.results.length; i += 1) {
              const txt = event.results[i][0]?.transcript || '';
              if (event.results[i].isFinal) {
                finalTranscript += ` ${txt}`;
              } else {
                interim += ` ${txt}`;
              }
            }
            latestInterim = interim.trim();
            setInterimTranscript((finalTranscript + ' ' + latestInterim).trim());
          };

          recognition.onerror = (event) => {
            const errCode = String(event?.error || '');
            if (errCode === 'not-allowed' || errCode === 'service-not-allowed') {
              setMicError('permission_denied');
            } else if (errCode === 'no-speech') {
              setMicError('no_speech');
            } else if (errCode !== 'aborted') {
              setMicError('mic_error');
            }
          };

          recognition.onend = () => {
            setIsListening(false);
            clearListenTimersAndStreams();
            const captured = (finalTranscript || latestInterim).trim();
            if (captured) {
              submitTranscriptOrAudio({ transcript: captured });
            } else {
              dictationCallbackRef.current = null;
            }
          };

          recognition.start();
          return;
        } catch {
          // Fall through to MediaRecorder fallback
        }
      }

      // Automatic MediaRecorder fallback (audio/webm -> POST /api/voice/command)
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
        clearListenTimersAndStreams();
        setMicError('unsupported');
        dictationCallbackRef.current = null;
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        streamRef.current = stream;
        const mimeType = MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : MediaRecorder.isTypeSupported('audio/ogg')
          ? 'audio/ogg'
          : '';
        const recorder = mimeType
          ? new MediaRecorder(stream, { mimeType })
          : new MediaRecorder(stream);
        recorderRef.current = recorder;
        const chunks = [];

        recorder.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) chunks.push(e.data);
        };
        recorder.onstop = () => {
          setIsListening(false);
          clearListenTimersAndStreams();
          const blob = new Blob(chunks, { type: mimeType || 'audio/webm' });
          if (blob.size > 0) {
            submitTranscriptOrAudio({ audioBlob: blob });
          } else {
            dictationCallbackRef.current = null;
          }
        };

        setIsListening(true);
        resetSilenceTimer();
        recorder.start();
      } catch (err) {
        clearListenTimersAndStreams();
        setIsListening(false);
        dictationCallbackRef.current = null;
        const name = String(err?.name || '');
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setMicError('permission_denied');
        } else {
          setMicError('mic_error');
        }
      }
    },
    [
      clearListenTimersAndStreams,
      lang,
      startAudioMeter,
      stopListening,
      stopSpeech,
      submitTranscriptOrAudio,
    ]
  );

  const openDictationConfirmation = useCallback(
    ({ transcript, talukId, variety = 'JG-11', onLogSaved = null }) => {
      const replyKn = `ನೀವು ಹೇಳಿದ ದಾಖಲೆ: ${transcript}. ಇದನ್ನು ಕ್ಷೇತ್ರ ದಾಖಲೆಗೆ ಉಳಿಸಬೇಕೆ? ಹೌದು ಅಥವಾ ಮತ್ತೆ ಹೇಳಿ ಒತ್ತಿರಿ.`;
      const replyEn = `I heard: ${transcript}. Save this to Field Feedback Log? Tap Yes or Retry.`;
      setPendingAction({
        kind: 'dictate_log',
        sessionId: null,
        transcript,
        lang,
        intent: 'log_field_note',
        confidence: 0.95,
        entities: {
          taluk: talukId || selectedTalukRecord.id,
          variety,
          field_note: transcript,
          target_route: '/app/logs',
        },
        targetRoute: '/app/logs',
        openCamera: false,
        spokenReplyKn: replyKn,
        spokenReplyEn: replyEn,
        isUnknown: false,
        saveAsFieldLog: true,
        onLogSaved,
      });
      speak({ key: 'dictation_confirm', textEn: replyEn, textKn: replyKn });
    },
    [lang, selectedTalukRecord.id, speak]
  );

  const confirmPendingAction = useCallback(async () => {
    if (!pendingAction) return;
    const action = pendingAction;
    stopSpeech();

    const needsLogSave =
      action.saveAsFieldLog || action.intent === 'log_field_note';

    try {
      if (session?.access_token) {
        const confirmPayload = {
          session_id: action.sessionId || null,
          confirmed: true,
          save_as_field_log: needsLogSave,
          note_payload: needsLogSave
            ? {
                taluk_id: action.entities?.taluk || selectedTalukRecord.id,
                variety: action.entities?.variety || 'JG-11',
                advisory_followed: true,
                observed_outcome:
                  action.entities?.field_note || action.transcript || 'Spoken field observation',
                notes: 'Recorded via KadaleKendra Voice Input',
                spoken_transcript: action.transcript,
              }
            : null,
        };
        const res = await postVoiceConfirm(confirmPayload, session.access_token);
        if (res?.saved_field_log) {
          action.onLogSaved?.(res.saved_field_log);
        }
      }
    } catch (err) {
      setMicError(err?.message || 'Could not confirm voice action.');
    }

    if (action.entities?.taluk) {
      setActiveTaluk(action.entities.taluk);
    }

    if (action.openCamera) {
      setCameraAutoTriggerNonce((n) => n + 1);
    }

    setPendingAction(null);
    if (action.targetRoute && location.pathname !== action.targetRoute) {
      navigate(action.targetRoute);
    }
  }, [
    location.pathname,
    navigate,
    pendingAction,
    selectedTalukRecord.id,
    session?.access_token,
    setActiveTaluk,
    stopSpeech,
  ]);

  const retryPendingAction = useCallback(async () => {
    const action = pendingAction;
    stopSpeech();
    setPendingAction(null);
    if (action?.sessionId && session?.access_token) {
      try {
        await postVoiceConfirm(
          { session_id: action.sessionId, confirmed: false, save_as_field_log: false },
          session.access_token
        );
      } catch {
        // Non-blocking audit update
      }
    }
  }, [pendingAction, session?.access_token, stopSpeech]);

  const runExampleCommand = useCallback(
    (sampleText) => {
      stopSpeech();
      submitTranscriptOrAudio({ transcript: sampleText });
    },
    [stopSpeech, submitTranscriptOrAudio]
  );

  const value = useMemo(
    () => ({
      slowMode,
      setSlowMode,
      speakingState,
      activeSpeakKey,
      activeStepId,
      speak,
      speakSteps,
      pauseSpeech,
      resumeSpeech,
      stopSpeech,
      isListening,
      isProcessing,
      audioLevel,
      interimTranscript,
      micError,
      clearMicError: () => setMicError(''),
      startListening,
      stopListening,
      pendingAction,
      confirmPendingAction,
      retryPendingAction,
      clearPendingAction: () => setPendingAction(null),
      openDictationConfirmation,
      runExampleCommand,
      cameraAutoTriggerNonce,
    }),
    [
      slowMode,
      speakingState,
      activeSpeakKey,
      activeStepId,
      speak,
      speakSteps,
      pauseSpeech,
      resumeSpeech,
      stopSpeech,
      isListening,
      isProcessing,
      audioLevel,
      interimTranscript,
      micError,
      startListening,
      stopListening,
      pendingAction,
      confirmPendingAction,
      retryPendingAction,
      openDictationConfirmation,
      runExampleCommand,
      cameraAutoTriggerNonce,
    ]
  );

  return <VoiceContext.Provider value={value}>{children}</VoiceContext.Provider>;
}

export function useVoice() {
  const ctx = useContext(VoiceContext);
  if (!ctx) {
    throw new Error('useVoice must be used inside VoiceProvider');
  }
  return ctx;
}
