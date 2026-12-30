import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  chunkSpeechText,
  getVoicePreviewSample,
  prepareTextForSpeech,
  resolveVoiceSelection,
  type VoiceGender,
} from '@/services/voiceService';
import { useUiPreferences } from '@/stores/useUiPreferences';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
  isFinal: boolean;
  length: number;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function useVoiceAssistant(options?: {
  onFinalTranscript?: (text: string) => void;
  lang?: string;
}) {
  const {
    memojiGender,
    preferredMaleVoiceUri,
    preferredFemaleVoiceUri,
    voiceRate,
    setMemojiState,
    setAiOrbState,
  } = useUiPreferences();

  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>([]);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const cancelledRef = useRef(false);
  const finalCallbackRef = useRef(options?.onFinalTranscript);
  finalCallbackRef.current = options?.onFinalTranscript;

  const targetLang = options?.lang ?? 'en-US';
  const isRecognitionSupported = Boolean(getSpeechRecognitionCtor());
  const isSynthesisSupported =
    typeof window !== 'undefined' && typeof window.speechSynthesis !== 'undefined';

  // Load device/browser TTS voices (handles async voiceschanged on Android WebView & Chrome)
  useEffect(() => {
    if (!isSynthesisSupported) return;
    const synth = window.speechSynthesis;

    const loadVoices = () => {
      try {
        const list = synth.getVoices();
        if (list && list.length > 0) {
          setAvailableVoices([...list]);
        }
      } catch {
        // Ignore transient voice loading issues
      }
    };

    loadVoices();
    const timer = window.setTimeout(loadVoices, 350);
    synth.addEventListener?.('voiceschanged', loadVoices);

    return () => {
      window.clearTimeout(timer);
      synth.removeEventListener?.('voiceschanged', loadVoices);
    };
  }, [isSynthesisSupported]);

  const getSelectionForGender = useCallback(
    (gender: VoiceGender) => {
      const preferredUri =
        gender === 'female' ? preferredFemaleVoiceUri : preferredMaleVoiceUri;
      // Read fresh voices list in case voiceschanged fired just before speak()
      const freshVoices =
        availableVoices.length > 0
          ? availableVoices
          : isSynthesisSupported
          ? window.speechSynthesis.getVoices()
          : [];
      return resolveVoiceSelection(freshVoices, gender, preferredUri, targetLang);
    },
    [availableVoices, isSynthesisSupported, preferredFemaleVoiceUri, preferredMaleVoiceUri, targetLang]
  );

  const activeVoiceSelection = useMemo(
    () => getSelectionForGender(memojiGender),
    [getSelectionForGender, memojiGender]
  );

  const stopSpeaking = useCallback(() => {
    cancelledRef.current = true;
    if (isSynthesisSupported) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
    setMemojiState('happy', null);
    setAiOrbState('idle');
  }, [isSynthesisSupported, setAiOrbState, setMemojiState]);

  const speak = useCallback(
    (text: string, overrideGender?: VoiceGender): { ok: boolean; error?: string } => {
      if (!isSynthesisSupported) {
        const msg = 'Text-to-speech is not supported on this device.';
        setVoiceError(msg);
        return { ok: false, error: msg };
      }
      const clean = prepareTextForSpeech(text);
      if (!clean) return { ok: false };

      const gender: VoiceGender = overrideGender ?? memojiGender;
      const selection = getSelectionForGender(gender);

      // Strictly do NOT silently fall back to an unexpected/wrong-gender voice
      if (selection.status !== 'matched' || !selection.selectedVoice) {
        const msg =
          selection.message ??
          `No matching ${gender} voice is available on this device.`;
        setVoiceError(msg);
        setIsSpeaking(false);
        return { ok: false, error: msg };
      }

      setVoiceError(null);
      cancelledRef.current = false;

      try {
        const synth = window.speechSynthesis;
        synth.cancel();

        const chunks = chunkSpeechText(clean, 220);
        const chosenVoice = selection.selectedVoice;

        const speakChunk = (index: number) => {
          if (cancelledRef.current || index >= chunks.length) {
            setIsSpeaking(false);
            setMemojiState('happy', null);
            setAiOrbState('idle');
            return;
          }

          const utter = new SpeechSynthesisUtterance(chunks[index]);
          utter.voice = chosenVoice;
          utter.lang = chosenVoice.lang || targetLang;
          utter.rate = Math.max(0.8, Math.min(1.2, voiceRate || 0.98));
          utter.pitch = 1.0;

          if (index === 0) {
            utter.onstart = () => {
              setIsSpeaking(true);
              setMemojiState('speaking', 'Speaking...');
              setAiOrbState('speaking');
            };
          }

          utter.onend = () => {
            if (cancelledRef.current) return;
            speakChunk(index + 1);
          };

          utter.onerror = () => {
            setIsSpeaking(false);
            setAiOrbState('idle');
            setMemojiState('happy', null);
          };

          synth.speak(utter);
        };

        speakChunk(0);
        return { ok: true };
      } catch {
        const msg = 'Unable to play the selected voice right now.';
        setVoiceError(msg);
        setIsSpeaking(false);
        return { ok: false, error: msg };
      }
    },
    [
      getSelectionForGender,
      isSynthesisSupported,
      memojiGender,
      setAiOrbState,
      setMemojiState,
      targetLang,
      voiceRate,
    ]
  );

  const previewVoice = useCallback(
    (gender?: VoiceGender) => {
      const target = gender ?? memojiGender;
      return speak(getVoicePreviewSample(target), target);
    },
    [memojiGender, speak]
  );

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore stop errors if already ended
      }
    }
    setIsListening(false);
    setInterimTranscript('');
    setMemojiState('happy', null);
    setAiOrbState('idle');
  }, [setAiOrbState, setMemojiState]);

  const startListening = useCallback(() => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setVoiceError('Speech recognition is not supported on this device.');
      return;
    }
    setVoiceError(null);
    stopSpeaking();

    try {
      const rec = new Ctor();
      rec.continuous = false;
      rec.interimResults = true;
      rec.lang = targetLang;

      let finalCaptured = '';

      rec.onresult = (event) => {
        let interim = '';
        for (let i = 0; i < event.results.length; i += 1) {
          const res = event.results[i];
          const text = res[0]?.transcript ?? '';
          if (res.isFinal) {
            finalCaptured += `${text} `;
          } else {
            interim += text;
          }
        }
        setInterimTranscript(interim.trim() || finalCaptured.trim());
      };

      rec.onerror = (ev) => {
        setIsListening(false);
        setInterimTranscript('');
        if (ev.error !== 'no-speech' && ev.error !== 'aborted') {
          setVoiceError(`Voice input error: ${ev.error}`);
          setAiOrbState('error');
          window.setTimeout(() => setAiOrbState('idle'), 2000);
        } else {
          setAiOrbState('idle');
        }
        setMemojiState('neutral', null);
      };

      rec.onend = () => {
        setIsListening(false);
        setInterimTranscript('');
        const captured = finalCaptured.trim();
        if (captured) {
          setAiOrbState('processing');
          setMemojiState('thinking', 'Thinking...');
          finalCallbackRef.current?.(captured);
        } else {
          setAiOrbState('idle');
          setMemojiState('happy', null);
        }
      };

      recognitionRef.current = rec;
      rec.start();
      setIsListening(true);
      setMemojiState('listening', 'Listening...');
      setAiOrbState('listening');
    } catch {
      setVoiceError('Could not start microphone recognition. Check permissions.');
      setIsListening(false);
      setAiOrbState('error');
    }
  }, [setAiOrbState, setMemojiState, stopSpeaking, targetLang]);

  useEffect(() => {
    return () => {
      cancelledRef.current = true;
      try {
        recognitionRef.current?.abort();
      } catch {
        // noop
      }
      if (isSynthesisSupported) {
        window.speechSynthesis.cancel();
      }
    };
  }, [isSynthesisSupported]);

  return {
    isRecognitionSupported,
    isSynthesisSupported,
    isListening,
    isSpeaking,
    interimTranscript,
    voiceError,
    clearVoiceError: () => setVoiceError(null),
    availableVoices,
    activeVoiceSelection,
    getSelectionForGender,
    startListening,
    stopListening,
    speak,
    previewVoice,
    stopSpeaking,
  };
}
