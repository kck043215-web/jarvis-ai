import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  History,
  Image as ImageIcon,
  MessageSquare,
  Plus,
  Settings,
  Video,
} from 'lucide-react';
import { ChatView } from './components/ChatView';
import { HistoryView } from './components/HistoryView';
import { ImageGenView } from './components/ImageGenView';
import { SettingsView } from './components/SettingsView';
import { VideoGenView } from './components/VideoGenView';
import { type CallPhase, VoiceCallOverlay } from './components/VoiceCallOverlay';
import { useLocalStorage } from './hooks/useLocalStorage';
import { useSpeechRecognition, useSpeechSynthesis } from './hooks/useSpeech';
import type {
  ApiHealthStatus,
  ChatApiError,
  ChatMessage,
  ChatSession,
  CoreState,
  GeneratedImageItem,
  GeneratedVideoItem,
  JarvisSettings,
  MessageLanguage,
  NavTab,
  SourceCitation,
  VoiceProfileId,
} from './types/jarvis';
import {
  createFreshCredits,
  type DailyCreditsState,
  normalizeCredits,
} from './utils/dailyCredits';
import {
  appendMessagesToSession,
  createMessageId,
  createSession,
  DEFAULT_SETTINGS,
  detectLanguage,
  normalizeSettings,
  SEED_SESSIONS,
} from './utils/jarvisEngine';

const NAV_ITEMS: Array<{
  id: NavTab;
  label: string;
  icon: typeof MessageSquare;
}> = [
  { id: 'chat', label: 'Chat', icon: MessageSquare },
  { id: 'images', label: 'Images', icon: ImageIcon },
  { id: 'videos', label: 'Videos', icon: Video },
  { id: 'history', label: 'History', icon: History },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const MOBILE_PAGE_TITLES: Record<NavTab, string> = {
  chat: 'JARVIS',
  images: 'Images',
  videos: 'Videos',
  history: 'History',
  settings: 'Settings',
};

const MAX_CONTEXT_MESSAGES = 24;

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('chat');
  const [isThinking, setIsThinking] = useState(false);
  const [chatError, setChatError] = useState<ChatApiError | null>(null);
  const [useWebSearch, setUseWebSearch] = useState(false);
  const [deepMode, setDeepMode] = useState(false);
  const [callOpen, setCallOpen] = useState(false);
  const [callPhase, setCallPhase] = useState<CallPhase>('listening');
  const [callMuted, setCallMuted] = useState(false);
  const [callSpeakerMuted, setCallSpeakerMuted] = useState(false);
  const [callLastUserLine, setCallLastUserLine] = useState('');
  const [callLastAssistantLine, setCallLastAssistantLine] = useState('');
  const [callError, setCallError] = useState<string | null>(null);
  const [apiHealth, setApiHealth] = useState<ApiHealthStatus>({
    checked: false,
    geminiConfigured: false,
    model: 'gemini-helium',
  });
  const abortRef = useRef<AbortController | null>(null);
  const callOpenRef = useRef(false);
  const callMutedRef = useRef(false);
  const callSpeakerMutedRef = useRef(false);
  const callRestartTimerRef = useRef<number | null>(null);
  const emptyCallRestartsRef = useRef(0);
  const startCallListeningRef = useRef<() => void>(() => {});

  const [settings, setSettings] = useLocalStorage<JarvisSettings>(
    'jarvis.settings.v1',
    DEFAULT_SETTINGS,
    (raw) => normalizeSettings(raw as Partial<JarvisSettings>)
  );

  const [sessions, setSessions] = useLocalStorage<ChatSession[]>(
    'jarvis.sessions.v1',
    SEED_SESSIONS,
    (raw) => (Array.isArray(raw) && raw.length > 0 ? (raw as ChatSession[]) : SEED_SESSIONS)
  );

  const [activeSessionId, setActiveSessionId] = useLocalStorage<string>(
    'jarvis.activeSession.v1',
    SEED_SESSIONS[0].id
  );

  const [dailyCredits, setDailyCredits] = useLocalStorage<DailyCreditsState>(
    'jarvis.credits.v1',
    createFreshCredits(),
    (raw) => normalizeCredits(raw)
  );

  const [imageGallery, setImageGallery] = useLocalStorage<GeneratedImageItem[]>(
    'jarvis.generatedImages.v1',
    [],
    (raw) => (Array.isArray(raw) ? (raw as GeneratedImageItem[]) : [])
  );

  const [videoGallery, setVideoGallery] = useLocalStorage<GeneratedVideoItem[]>(
    'jarvis.generatedVideos.v1',
    [],
    (raw) => (Array.isArray(raw) ? (raw as GeneratedVideoItem[]) : [])
  );

  const speechRec = useSpeechRecognition(settings.recognitionLocale);
  const tts = useSpeechSynthesis(
    settings.speechRate,
    settings.speechPitch,
    settings.voiceProfile
  );
  const voiceProfileRef = useRef<VoiceProfileId>(settings.voiceProfile);
  useEffect(() => {
    voiceProfileRef.current = settings.voiceProfile;
  }, [settings.voiceProfile]);
  useEffect(() => {
    callOpenRef.current = callOpen;
  }, [callOpen]);
  useEffect(() => {
    callMutedRef.current = callMuted;
  }, [callMuted]);
  useEffect(() => {
    callSpeakerMutedRef.current = callSpeakerMuted;
  }, [callSpeakerMuted]);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/health')
      .then(async (res) => {
        if (!res.ok) throw new Error('Health check unavailable');
        const data = (await res.json()) as {
          geminiConfigured?: boolean;
          model?: string;
        };
        if (!cancelled) {
          setApiHealth({
            checked: true,
            geminiConfigured: Boolean(data.geminiConfigured),
            model: data.model || 'gemini-helium',
          });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setApiHealth({
            checked: true,
            geminiConfigured: false,
            model: 'gemini-helium',
          });
        }
      });

    fetch('/api/credits')
      .then(async (res) => {
        if (!res.ok) return;
        const server = normalizeCredits(await res.json());
        if (!cancelled) {
          setDailyCredits((prev) => {
            const local = normalizeCredits(prev);
            if (server.date !== local.date) {
              return server;
            }
            return {
              date: local.date,
              used: Math.max(local.used, server.used),
            };
          });
        }
      })
      .catch(() => {
        // Keep local normalized credits if server check fails
      });

    const resetTimer = window.setInterval(() => {
      setDailyCredits((prev) => {
        const normalized = normalizeCredits(prev);
        return normalized.date === prev.date && normalized.used === prev.used
          ? prev
          : normalized;
      });
    }, 60_000);

    return () => {
      cancelled = true;
      window.clearInterval(resetTimer);
      if (callRestartTimerRef.current !== null) {
        window.clearTimeout(callRestartTimerRef.current);
      }
      abortRef.current?.abort();
    };
  }, [setDailyCredits]);

  const activeSession = useMemo(() => {
    return sessions.find((s) => s.id === activeSessionId) ?? sessions[0];
  }, [sessions, activeSessionId]);

  const coreState: CoreState = speechRec.isListening
    ? 'listening'
    : tts.isSpeaking
      ? 'speaking'
      : isThinking
        ? 'thinking'
        : 'idle';

  const ensureActiveSession = useCallback((): ChatSession => {
    if (activeSession) return activeSession;
    const fresh = createSession(settings.languageMode === 'hi' ? 'hi' : 'en');
    setSessions([fresh]);
    setActiveSessionId(fresh.id);
    return fresh;
  }, [activeSession, setActiveSessionId, setSessions, settings.languageMode]);

  const handleStopGenerating = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsThinking(false);
  }, []);

  const requestGeminiReply = useCallback(
    async (
      targetSessionId: string,
      promptText: string,
      priorMessages: ChatMessage[],
      options?: { callMode?: boolean }
    ) => {
      const isCall = Boolean(options?.callMode);
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setChatError(null);
      if (isCall) {
        setCallError(null);
        setCallPhase('thinking');
      }
      setIsThinking(true);

      const historyPayload = priorMessages
        .filter((m) => m.content.trim().length > 0 && !m.isPreview)
        .slice(-MAX_CONTEXT_MESSAGES)
        .map((m) => ({
          role: m.role,
          content: m.content,
        }));

      try {
        const response = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: promptText,
            history: historyPayload,
            languageMode: settings.languageMode,
            useWebSearch: isCall ? false : useWebSearch,
            deepMode: isCall ? false : deepMode,
            callMode: isCall,
          }),
          signal: controller.signal,
        });

        const payload = (await response.json().catch(() => ({}))) as {
          reply?: string;
          model?: string;
          sources?: SourceCitation[];
          error?: string;
          code?: string;
          retryable?: boolean;
        };

        if (!response.ok) {
          const msg =
            payload.error ||
            'Unable to reach Gemini right now. Please try again in a moment.';
          setChatError({
            message: msg,
            code: payload.code,
            retryable: payload.retryable !== false,
            retryText: promptText,
          });
          if (isCall) {
            setCallError(msg);
            setCallPhase('paused');
          }
          if (payload.code === 'MISSING_API_KEY') {
            setApiHealth((prev) => ({ ...prev, checked: true, geminiConfigured: false }));
          }
          return;
        }

        const replyText = payload.reply?.trim();
        if (!replyText) {
          const msg = 'Gemini returned an empty response. Please try again.';
          setChatError({
            message: msg,
            code: 'EMPTY_RESPONSE',
            retryable: true,
            retryText: promptText,
          });
          if (isCall) {
            setCallError(msg);
            setCallPhase('paused');
          }
          return;
        }

        const replyLang: MessageLanguage =
          settings.languageMode === 'hi'
            ? 'hi'
            : settings.languageMode === 'en'
              ? 'en'
              : detectLanguage(replyText);

        const safeSources = Array.isArray(payload.sources)
          ? payload.sources.filter(
              (s): s is SourceCitation =>
                Boolean(s && typeof s.url === 'string' && /^https?:\/\//i.test(s.url))
            )
          : [];

        const assistantMessage: ChatMessage = {
          id: createMessageId('assistant'),
          role: 'assistant',
          content: replyText,
          language: replyLang,
          timestamp: Date.now(),
          model: payload.model || 'gemini-helium',
          ...(safeSources.length > 0 ? { sources: safeSources } : {}),
        };

        setSessions((prev) =>
          prev.map((session) =>
            session.id === targetSessionId
              ? appendMessagesToSession(session, [assistantMessage])
              : session
          )
        );
        setApiHealth((prev) => ({
          checked: true,
          geminiConfigured: true,
          model: payload.model || prev.model,
        }));

        if (isCall && callOpenRef.current) {
          setCallLastAssistantLine(replyText);
          if (!callSpeakerMutedRef.current) {
            setCallPhase('speaking');
            tts.speak(assistantMessage.id, assistantMessage.content, assistantMessage.language, {
              forceSpeak: true,
              overrideProfile: voiceProfileRef.current,
              onComplete: () => {
                if (!callOpenRef.current) return;
                if (callMutedRef.current) {
                  setCallPhase('muted');
                  return;
                }
                if (callRestartTimerRef.current !== null) {
                  window.clearTimeout(callRestartTimerRef.current);
                }
                callRestartTimerRef.current = window.setTimeout(() => {
                  startCallListeningRef.current();
                }, 350);
              },
            });
          } else {
            setCallPhase(callMutedRef.current ? 'muted' : 'listening');
            if (!callMutedRef.current) {
              if (callRestartTimerRef.current !== null) {
                window.clearTimeout(callRestartTimerRef.current);
              }
              callRestartTimerRef.current = window.setTimeout(() => {
                startCallListeningRef.current();
              }, 550);
            }
          }
        } else if (settings.autoSpeak) {
          tts.speak(assistantMessage.id, assistantMessage.content, assistantMessage.language);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        const msg = 'Network error while connecting to the JARVIS server. Please try again.';
        setChatError({
          message: msg,
          code: 'NETWORK_ERROR',
          retryable: true,
          retryText: promptText,
        });
        if (isCall) {
          setCallError(msg);
          setCallPhase('paused');
        }
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
          setIsThinking(false);
        }
      }
    },
    [deepMode, setSessions, settings.autoSpeak, settings.languageMode, tts, useWebSearch]
  );

  const handleSendMessage = useCallback(
    (rawText: string, options?: { callMode?: boolean }) => {
      const text = rawText.trim();
      if (!text) return;
      if (isThinking && !options?.callMode) return;

      const targetSession = ensureActiveSession();
      const targetSessionId = targetSession.id;
      const priorMessages = targetSession.messages;
      const userLang: MessageLanguage =
        settings.languageMode === 'auto'
          ? detectLanguage(text)
          : settings.languageMode;

      const userMessage: ChatMessage = {
        id: createMessageId('user'),
        role: 'user',
        content: text,
        language: userLang,
        timestamp: Date.now(),
      };

      setSessions((prev) => {
        const exists = prev.some((s) => s.id === targetSessionId);
        if (!exists) {
          return [appendMessagesToSession(targetSession, [userMessage]), ...prev];
        }
        return prev.map((session) =>
          session.id === targetSessionId
            ? appendMessagesToSession(session, [userMessage])
            : session
        );
      });

      if (options?.callMode) {
        setCallLastUserLine(text);
      }

      void requestGeminiReply(targetSessionId, text, priorMessages, options);
    },
    [ensureActiveSession, isThinking, requestGeminiReply, setSessions, settings.languageMode]
  );

  const handleRetryLast = useCallback(() => {
    if (!chatError?.retryText || isThinking) return;
    const targetSession = ensureActiveSession();
    // Exclude the trailing user message matching the retry text so it isn't duplicated
    const msgs = targetSession.messages;
    const lastIdx = msgs.length - 1;
    const prior =
      lastIdx >= 0 &&
      msgs[lastIdx].role === 'user' &&
      msgs[lastIdx].content === chatError.retryText
        ? msgs.slice(0, lastIdx)
        : msgs;
    void requestGeminiReply(targetSession.id, chatError.retryText, prior);
  }, [chatError, ensureActiveSession, isThinking, requestGeminiReply]);

  const startCallListening = useCallback(() => {
    if (!callOpenRef.current || callMutedRef.current) return;
    setCallError(null);
    if (!speechRec.isSupported) {
      setCallPhase('paused');
      return;
    }
    setCallPhase('listening');
    speechRec.start(
      (transcript) => {
        emptyCallRestartsRef.current = 0;
        if (!callOpenRef.current) return;
        handleSendMessage(transcript, { callMode: true });
      },
      {
        silentNoSpeech: true,
        onEnd: ({ gotFinal, errorCode }) => {
          if (gotFinal || !callOpenRef.current || callMutedRef.current) return;
          if (errorCode === 'no-speech' && emptyCallRestartsRef.current < 25) {
            emptyCallRestartsRef.current += 1;
            if (callRestartTimerRef.current !== null) {
              window.clearTimeout(callRestartTimerRef.current);
            }
            callRestartTimerRef.current = window.setTimeout(() => {
              startCallListeningRef.current();
            }, 250);
          } else if (errorCode === 'not-allowed' || errorCode === 'service-not-allowed') {
            setCallError('Microphone permission denied. Allow mic access and tap the core.');
            setCallPhase('paused');
          } else if (errorCode !== 'aborted') {
            setCallPhase('paused');
          }
        },
      }
    );
  }, [handleSendMessage, speechRec]);

  useEffect(() => {
    startCallListeningRef.current = startCallListening;
  }, [startCallListening]);

  const handleStartCall = useCallback(() => {
    tts.stop();
    speechRec.stop();
    emptyCallRestartsRef.current = 0;
    setCallError(null);
    setCallMuted(false);
    callMutedRef.current = false;
    setCallSpeakerMuted(false);
    callSpeakerMutedRef.current = false;
    setCallLastUserLine('');
    setCallLastAssistantLine('');
    setCallOpen(true);
    callOpenRef.current = true;
    setCallPhase(speechRec.isSupported ? 'listening' : 'paused');
    if (speechRec.isSupported) {
      window.setTimeout(() => startCallListeningRef.current(), 120);
    }
  }, [speechRec, tts]);

  const handleEndCall = useCallback(() => {
    callOpenRef.current = false;
    if (callRestartTimerRef.current !== null) {
      window.clearTimeout(callRestartTimerRef.current);
      callRestartTimerRef.current = null;
    }
    handleStopGenerating();
    speechRec.stop();
    tts.stop();
    setCallOpen(false);
    setCallError(null);
    setCallPhase('paused');
  }, [handleStopGenerating, speechRec, tts]);

  const handleToggleCallMute = useCallback(() => {
    setCallMuted((prev) => {
      const next = !prev;
      callMutedRef.current = next;
      if (next) {
        if (callRestartTimerRef.current !== null) {
          window.clearTimeout(callRestartTimerRef.current);
          callRestartTimerRef.current = null;
        }
        speechRec.stop();
        setCallPhase('muted');
      } else {
        setCallPhase('listening');
        window.setTimeout(() => startCallListeningRef.current(), 100);
      }
      return next;
    });
  }, [speechRec]);

  const handleToggleCallSpeaker = useCallback(() => {
    setCallSpeakerMuted((prev) => {
      const next = !prev;
      callSpeakerMutedRef.current = next;
      if (next && tts.isSpeaking) {
        tts.stop();
        if (!callMutedRef.current) {
          window.setTimeout(() => startCallListeningRef.current(), 200);
        }
      }
      return next;
    });
  }, [tts]);

  const handleTapCallCore = useCallback(() => {
    if (callRestartTimerRef.current !== null) {
      window.clearTimeout(callRestartTimerRef.current);
      callRestartTimerRef.current = null;
    }
    handleStopGenerating();
    tts.stop();
    setCallMuted(false);
    callMutedRef.current = false;
    emptyCallRestartsRef.current = 0;
    window.setTimeout(() => startCallListeningRef.current(), 100);
  }, [handleStopGenerating, tts]);

  const handleToggleMic = useCallback(() => {
    tts.stop();
    if (speechRec.isListening) {
      speechRec.stop();
      return;
    }
    speechRec.start((transcript) => {
      handleSendMessage(transcript);
    });
  }, [handleSendMessage, speechRec, tts]);

  const handleNewChat = useCallback(() => {
    handleStopGenerating();
    setChatError(null);
    tts.stop();
    const existingEmpty = sessions.find((s) => s.messages.length === 0);
    if (existingEmpty) {
      setActiveSessionId(existingEmpty.id);
      setActiveTab('chat');
      return;
    }
    const fresh = createSession(settings.languageMode === 'hi' ? 'hi' : 'en');
    setSessions((prev) => [fresh, ...prev]);
    setActiveSessionId(fresh.id);
    setActiveTab('chat');
  }, [handleStopGenerating, sessions, setActiveSessionId, setSessions, settings.languageMode, tts]);

  const handleSelectSession = useCallback(
    (id: string) => {
      handleStopGenerating();
      setChatError(null);
      tts.stop();
      setActiveSessionId(id);
      setActiveTab('chat');
    },
    [handleStopGenerating, setActiveSessionId, tts]
  );

  const handleDeleteSession = useCallback(
    (id: string) => {
      if (id === activeSessionId) {
        handleStopGenerating();
        setChatError(null);
      }
      setSessions((prev) => {
        const remaining = prev.filter((s) => s.id !== id);
        if (remaining.length === 0) {
          const fresh = createSession(settings.languageMode === 'hi' ? 'hi' : 'en');
          setActiveSessionId(fresh.id);
          return [fresh];
        }
        if (activeSessionId === id) {
          setActiveSessionId(remaining[0].id);
        }
        return remaining;
      });
    },
    [activeSessionId, handleStopGenerating, setActiveSessionId, setSessions, settings.languageMode]
  );

  const handleClearAllSessions = useCallback(() => {
    handleStopGenerating();
    setChatError(null);
    tts.stop();
    const fresh = createSession(settings.languageMode === 'hi' ? 'hi' : 'en');
    setSessions([fresh]);
    setActiveSessionId(fresh.id);
  }, [handleStopGenerating, setActiveSessionId, setSessions, settings.languageMode, tts]);

  const handleUpdateSettings = useCallback(
    (patch: Partial<JarvisSettings>) => {
      setSettings((prev) => normalizeSettings({ ...prev, ...patch }));
    },
    [setSettings]
  );

  const handleImageGenerated = useCallback(
    (item: GeneratedImageItem, nextCredits: DailyCreditsState) => {
      setImageGallery((prev) => [item, ...prev].slice(0, 30));
      setDailyCredits(normalizeCredits(nextCredits));
    },
    [setDailyCredits, setImageGallery]
  );

  const handleDeleteImage = useCallback(
    (id: string) => {
      setImageGallery((prev) => prev.filter((item) => item.id !== id));
    },
    [setImageGallery]
  );

  const handleVideoGenerated = useCallback(
    (item: GeneratedVideoItem, nextCredits: DailyCreditsState) => {
      setVideoGallery((prev) => [item, ...prev].slice(0, 20));
      setDailyCredits(normalizeCredits(nextCredits));
    },
    [setDailyCredits, setVideoGallery]
  );

  const handleDeleteVideo = useCallback(
    (id: string) => {
      setVideoGallery((prev) => prev.filter((item) => item.id !== id));
    },
    [setVideoGallery]
  );

  const handleExportData = useCallback(() => {
    const payload = JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        settings,
        sessions,
        credits: normalizeCredits(dailyCredits),
        generatedImages: imageGallery,
        generatedVideos: videoGallery,
      },
      null,
      2
    );
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'jarvis-assistant-data.json';
    anchor.click();
    URL.revokeObjectURL(url);
  }, [dailyCredits, imageGallery, sessions, settings, videoGallery]);

  const handleRestoreSamples = useCallback(() => {
    setSessions(SEED_SESSIONS);
    setActiveSessionId(SEED_SESSIONS[0].id);
  }, [setActiveSessionId, setSessions]);

  const handleClearAllData = useCallback(() => {
    handleStopGenerating();
    setChatError(null);
    tts.stop();
    const fresh = createSession('en');
    setSessions([fresh]);
    setActiveSessionId(fresh.id);
    setImageGallery([]);
    setVideoGallery([]);
    setSettings(DEFAULT_SETTINGS);
  }, [handleStopGenerating, setActiveSessionId, setImageGallery, setSessions, setSettings, setVideoGallery, tts]);

  return (
    <div className="flex h-[100dvh] w-full overflow-hidden bg-[#040812] text-[#eef6ff]">
      {/* Desktop navigation rail */}
      <aside className="hidden lg:flex w-60 shrink-0 flex-col border-r border-sky-400/15 bg-[#060d1c]/95">
        <div className="flex h-16 items-center px-6 border-b border-sky-400/10">
          <span className="font-display text-xl font-bold tracking-[0.14em] text-[#eef6ff] whitespace-nowrap">
            JARVIS
          </span>
        </div>

        <div className="p-4">
          <button
            type="button"
            onClick={handleNewChat}
            className="min-h-[44px] w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#00b8ff] px-4 py-2.5 text-sm font-semibold text-[#040812] hover:bg-[#38bdf8] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            New chat
          </button>
        </div>

        <nav
          className="flex-1 px-3 py-1 space-y-1"
          aria-label="Primary navigation"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`min-h-[44px] w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'bg-[#00b8ff]/16 text-sky-200 border border-sky-400/30'
                    : 'text-[#98b2d1] hover:bg-white/5 hover:text-[#eef6ff] border border-transparent'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-5 border-t border-sky-400/10 text-xs text-[#6f89ab]">
          <p className="text-[#98b2d1] font-medium">Hindi, Hinglish & English</p>
          <p className="mt-1 leading-relaxed">
            Live Gemini chat · Free daily image & video credits
          </p>
        </div>
      </aside>

      {/* Main app shell */}
      <div className="flex flex-1 min-w-0 flex-col">
        {/* Compact mobile top header (52px) */}
        <header className="lg:hidden flex h-[52px] shrink-0 items-center justify-between border-b border-sky-400/15 bg-[#060d1c]/95 backdrop-blur-md px-4">
          <span className="font-display text-lg font-bold tracking-[0.12em] text-[#eef6ff] whitespace-nowrap">
            {MOBILE_PAGE_TITLES[activeTab]}
          </span>
          <button
            type="button"
            onClick={handleNewChat}
            aria-label="Start new conversation"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-sky-300 hover:bg-white/5 transition-colors cursor-pointer"
          >
            <Plus className="w-5 h-5" />
          </button>
        </header>

        {/* Active view */}
        <main className="flex flex-1 min-h-0 flex-col overflow-hidden">
          {activeTab === 'chat' && (
            <ChatView
              messages={activeSession?.messages ?? []}
              languageMode={settings.languageMode}
              coreState={coreState}
              coreMotion={settings.coreMotion}
              isGenerating={isThinking}
              chatError={chatError}
              apiHealth={apiHealth}
              useWebSearch={useWebSearch}
              deepMode={deepMode}
              onToggleWebSearch={() => setUseWebSearch((prev) => !prev)}
              onToggleDeepMode={() => setDeepMode((prev) => !prev)}
              isListening={speechRec.isListening}
              interimTranscript={speechRec.interimTranscript}
              speechError={speechRec.error}
              ttsError={tts.ttsError}
              speakingId={tts.speakingId}
              isSpeechSupported={speechRec.isSupported}
              onSendMessage={handleSendMessage}
              onRetryLast={handleRetryLast}
              onDismissChatError={() => setChatError(null)}
              onStopGenerating={handleStopGenerating}
              onToggleMic={handleToggleMic}
              onClearSpeechError={speechRec.clearError}
              onStartCall={handleStartCall}
              onSpeakMessage={tts.speak}
              onLanguageChange={(mode) =>
                handleUpdateSettings({ languageMode: mode })
              }
              onNavigateTab={setActiveTab}
            />
          )}

          {activeTab === 'images' && (
            <ImageGenView
              credits={dailyCredits}
              gallery={imageGallery}
              onGenerated={handleImageGenerated}
              onDeleteImage={handleDeleteImage}
            />
          )}

          {activeTab === 'videos' && (
            <VideoGenView
              credits={dailyCredits}
              gallery={videoGallery}
              onGenerated={handleVideoGenerated}
              onDeleteVideo={handleDeleteVideo}
            />
          )}

          {activeTab === 'history' && (
            <HistoryView
              sessions={sessions}
              activeSessionId={activeSession?.id ?? ''}
              onSelectSession={handleSelectSession}
              onDeleteSession={handleDeleteSession}
              onClearAll={handleClearAllSessions}
              onNewChat={handleNewChat}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              settings={settings}
              apiHealth={apiHealth}
              isSpeechSupported={speechRec.isSupported}
              isTtsSupported={tts.isSupported}
              isSpeaking={tts.isSpeaking}
              onUpdateSettings={handleUpdateSettings}
              onTestVoice={(text, lang, overrideProfile) =>
                tts.speak(`settings_test_${overrideProfile ?? 'active'}`, text, lang, {
                  forceSpeak: true,
                  overrideProfile,
                })
              }
              onStopVoice={tts.stop}
              onExportData={handleExportData}
              onRestoreSamples={handleRestoreSamples}
              onClearAllData={handleClearAllData}
            />
          )}
        </main>

        {/* Mobile bottom tab bar (64px) */}
        <nav
          className="lg:hidden grid grid-cols-5 h-16 pb-safe shrink-0 border-t border-sky-400/15 bg-[#060d1c]/95 backdrop-blur-md"
          aria-label="Mobile navigation"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`min-h-[48px] flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                  isActive ? 'text-[#38bdf8]' : 'text-[#98b2d1]'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[11px] font-medium leading-none whitespace-nowrap">
                  {item.label}
                </span>
              </button>
            );
          })}
        </nav>
      </div>

      <VoiceCallOverlay
        open={callOpen}
        phase={callPhase}
        coreMotion={settings.coreMotion}
        languageMode={settings.languageMode}
        speakerMuted={callSpeakerMuted}
        isSpeechSupported={speechRec.isSupported}
        interimTranscript={speechRec.interimTranscript}
        lastUserLine={callLastUserLine}
        lastAssistantLine={callLastAssistantLine}
        error={callError}
        onToggleMute={handleToggleCallMute}
        onToggleSpeaker={handleToggleCallSpeaker}
        onTapCore={handleTapCallCore}
        onEndCall={handleEndCall}
      />
    </div>
  );
}
