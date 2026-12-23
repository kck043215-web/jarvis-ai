import { useCallback, useEffect, useRef, useState } from 'react';
import type { MessageLanguage, VoiceProfileId } from '../types/jarvis';
import {
  getEffectiveSpeechParams,
  sanitizeTextForSpeech,
  selectVoiceForProfile,
} from '../utils/voiceProfiles';

interface BrowserSpeechRecognitionAlternative {
  transcript: string;
  confidence: number;
}

interface BrowserSpeechRecognitionResult {
  isFinal: boolean;
  length: number;
  [index: number]: BrowserSpeechRecognitionAlternative;
}

interface BrowserSpeechRecognitionEvent {
  resultIndex: number;
  results: ArrayLike<BrowserSpeechRecognitionResult>;
}

interface BrowserSpeechRecognitionErrorEvent {
  error: string;
}

interface BrowserSpeechRecognition {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((event: BrowserSpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructor = new () => BrowserSpeechRecognition;

declare global {
  interface Window {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  }
}

export interface SpeechStartOptions {
  onEnd?: (info: { gotFinal: boolean; errorCode: string | null }) => void;
  silentNoSpeech?: boolean;
}

export function useSpeechRecognition(locale: 'hi-IN' | 'en-IN' | 'en-US') {
  const [isListening, setIsListening] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [error, setError] = useState<string | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const activeRunIdRef = useRef(0);

  const isSupported =
    typeof window !== 'undefined' &&
    Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);

  const stop = useCallback(() => {
    activeRunIdRef.current += 1;
    try {
      recognitionRef.current?.abort();
    } catch {
      // Ignore abort errors if already ended
    }
    recognitionRef.current = null;
    setIsListening(false);
    setInterimTranscript('');
  }, []);

  const start = useCallback(
    (onFinalTranscript: (transcript: string) => void, options?: SpeechStartOptions) => {
      setError(null);
      setInterimTranscript('');

      if (!isSupported) {
        setError(
          'Voice input is not supported in this browser. Try Chrome on Android or desktop.'
        );
        options?.onEnd?.({ gotFinal: false, errorCode: 'unsupported' });
        return;
      }

      const runId = activeRunIdRef.current + 1;
      activeRunIdRef.current = runId;

      try {
        recognitionRef.current?.abort();
      } catch {
        // Ignore abort errors
      }

      const SpeechCtor =
        window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SpeechCtor) return;

      const recognition = new SpeechCtor();
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.lang = locale;

      let gotFinal = false;
      let errorCode: string | null = null;

      recognition.onresult = (event) => {
        if (activeRunIdRef.current !== runId) return;
        let finalText = '';
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const result = event.results[i];
          const text = result[0]?.transcript ?? '';
          if (result.isFinal) {
            finalText += text;
          } else {
            interim += text;
          }
        }
        if (interim) {
          setInterimTranscript(interim.trim());
        }
        if (finalText.trim()) {
          gotFinal = true;
          setInterimTranscript('');
          onFinalTranscript(finalText.trim());
        }
      };

      recognition.onerror = (event) => {
        if (activeRunIdRef.current !== runId) return;
        errorCode = event.error;
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setError('Microphone permission was denied. Allow mic access in browser settings.');
        } else if (event.error === 'no-speech') {
          if (!options?.silentNoSpeech) {
            setError('No speech detected. Tap the microphone and try again.');
          }
        } else if (event.error !== 'aborted') {
          setError(`Voice input stopped (${event.error}).`);
        }
        setIsListening(false);
        setInterimTranscript('');
      };

      recognition.onend = () => {
        if (activeRunIdRef.current !== runId) return;
        recognitionRef.current = null;
        setIsListening(false);
        setInterimTranscript('');
        options?.onEnd?.({ gotFinal, errorCode });
      };

      recognitionRef.current = recognition;
      try {
        recognition.start();
        setIsListening(true);
      } catch {
        if (activeRunIdRef.current !== runId) return;
        setError('Unable to start microphone right now. Please try again.');
        setIsListening(false);
        options?.onEnd?.({ gotFinal: false, errorCode: 'start_failed' });
      }
    },
    [isSupported, locale]
  );

  useEffect(() => {
    return () => {
      activeRunIdRef.current += 1;
      try {
        recognitionRef.current?.abort();
      } catch {
        // Cleanup on unmount
      }
    };
  }, []);

  const clearError = useCallback(() => setError(null), []);

  return {
    isSupported,
    isListening,
    interimTranscript,
    error,
    start,
    stop,
    clearError,
  };
}

export interface SpeakOptions {
  overrideProfile?: VoiceProfileId;
  onComplete?: () => void;
  forceSpeak?: boolean;
}

export function useSpeechSynthesis(
  rate: number,
  pitch: number,
  voiceProfile: VoiceProfileId
) {
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [ttsError, setTtsError] = useState<string | null>(null);
  const speakSeqRef = useRef(0);

  const isSupported =
    typeof window !== 'undefined' && 'speechSynthesis' in window;

  useEffect(() => {
    if (!isSupported) return;
    const loadVoices = () => {
      setVoices(window.speechSynthesis.getVoices());
    };
    loadVoices();
    window.speechSynthesis.addEventListener('voiceschanged', loadVoices);
    return () => {
      window.speechSynthesis.removeEventListener('voiceschanged', loadVoices);
      window.speechSynthesis.cancel();
    };
  }, [isSupported]);

  const stop = useCallback(() => {
    speakSeqRef.current += 1;
    if (!isSupported) return;
    window.speechSynthesis.cancel();
    setSpeakingId(null);
  }, [isSupported]);

  const speak = useCallback(
    (id: string, text: string, language: MessageLanguage, options?: SpeakOptions) => {
      setTtsError(null);
      if (!isSupported) {
        setTtsError('Voice playback is not supported in this browser.');
        options?.onComplete?.();
        return;
      }

      if (!options?.forceSpeak && speakingId === id) {
        stop();
        return;
      }

      const cleaned = sanitizeTextForSpeech(text);
      if (!cleaned) {
        options?.onComplete?.();
        return;
      }

      const seq = speakSeqRef.current + 1;
      speakSeqRef.current = seq;
      window.speechSynthesis.cancel();

      const profileId = options?.overrideProfile ?? voiceProfile;
      const tuned = getEffectiveSpeechParams(profileId, rate, pitch);

      const utterance = new SpeechSynthesisUtterance(cleaned);
      utterance.rate = tuned.rate;
      utterance.pitch = tuned.pitch;
      utterance.lang = language === 'hi' ? 'hi-IN' : 'en-IN';

      const preferredVoice = selectVoiceForProfile(voices, profileId, language);
      if (preferredVoice) {
        utterance.voice = preferredVoice;
        if (preferredVoice.lang) {
          utterance.lang = preferredVoice.lang;
        }
      }

      utterance.onstart = () => {
        if (speakSeqRef.current === seq) {
          setSpeakingId(id);
        }
      };
      utterance.onend = () => {
        if (speakSeqRef.current !== seq) return;
        setSpeakingId(null);
        options?.onComplete?.();
      };
      utterance.onerror = () => {
        if (speakSeqRef.current !== seq) return;
        setSpeakingId(null);
        options?.onComplete?.();
      };

      setSpeakingId(id);
      window.speechSynthesis.speak(utterance);
    },
    [isSupported, pitch, rate, speakingId, stop, voiceProfile, voices]
  );

  return {
    isSupported,
    isSpeaking: speakingId !== null,
    speakingId,
    ttsError,
    voicesCount: voices.length,
    speak,
    stop,
  };
}
