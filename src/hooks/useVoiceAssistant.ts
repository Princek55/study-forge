import { useCallback, useEffect, useRef, useState } from 'react';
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
  const { setMemojiState, setAiOrbState } = useUiPreferences();
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const finalCallbackRef = useRef(options?.onFinalTranscript);
  finalCallbackRef.current = options?.onFinalTranscript;

  const isRecognitionSupported = Boolean(getSpeechRecognitionCtor());
  const isSynthesisSupported =
    typeof window !== 'undefined' && typeof window.speechSynthesis !== 'undefined';

  const stopSpeaking = useCallback(() => {
    if (isSynthesisSupported) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
    setMemojiState('happy', null);
    setAiOrbState('idle');
  }, [isSynthesisSupported, setAiOrbState, setMemojiState]);

  const speak = useCallback(
    (text: string) => {
      if (!isSynthesisSupported || !text.trim()) return;
      try {
        window.speechSynthesis.cancel();
        // Strip markdown syntax for cleaner speech
        const clean = text
          .replace(/[#*`>_~]/g, '')
          .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 1200);
        const utter = new SpeechSynthesisUtterance(clean);
        utter.lang = options?.lang ?? 'en-US';
        utter.rate = 1.02;
        utter.pitch = 1.0;

        utter.onstart = () => {
          setIsSpeaking(true);
          setMemojiState('speaking', 'Speaking...');
          setAiOrbState('speaking');
        };
        utter.onend = () => {
          setIsSpeaking(false);
          setMemojiState('happy', null);
          setAiOrbState('idle');
        };
        utter.onerror = () => {
          setIsSpeaking(false);
          setAiOrbState('idle');
        };
        window.speechSynthesis.speak(utter);
      } catch {
        setIsSpeaking(false);
      }
    },
    [isSynthesisSupported, options?.lang, setAiOrbState, setMemojiState]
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
      setVoiceError('Speech recognition is not supported in this browser/webview.');
      return;
    }
    setVoiceError(null);
    stopSpeaking();

    try {
      const rec = new Ctor();
      rec.continuous = false;
      rec.interimResults = true;
      rec.lang = options?.lang ?? 'en-US';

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
  }, [options?.lang, setAiOrbState, setMemojiState, stopSpeaking]);

  useEffect(() => {
    return () => {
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
    startListening,
    stopListening,
    speak,
    stopSpeaking,
  };
}
