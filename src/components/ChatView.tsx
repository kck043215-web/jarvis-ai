import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  Copy,
  ExternalLink,
  Globe,
  Loader2,
  Mic,
  MicOff,
  Phone,
  RotateCw,
  Send,
  Square,
  Volume2,
  Zap,
} from 'lucide-react';
import type {
  ApiHealthStatus,
  ChatApiError,
  ChatMessage,
  CoreMotion,
  CoreState,
  LanguageMode,
  MessageLanguage,
  NavTab,
} from '../types/jarvis';
import { formatClockTime } from '../utils/jarvisEngine';
import { JarvisCore } from './JarvisCore';

interface ChatViewProps {
  messages: ChatMessage[];
  languageMode: LanguageMode;
  coreState: CoreState;
  coreMotion: CoreMotion;
  isGenerating: boolean;
  chatError: ChatApiError | null;
  apiHealth: ApiHealthStatus;
  useWebSearch: boolean;
  deepMode: boolean;
  onToggleWebSearch: () => void;
  onToggleDeepMode: () => void;
  isListening: boolean;
  interimTranscript: string;
  speechError: string | null;
  ttsError: string | null;
  speakingId: string | null;
  isSpeechSupported: boolean;
  onSendMessage: (text: string) => void;
  onRetryLast: () => void;
  onDismissChatError: () => void;
  onStopGenerating: () => void;
  onToggleMic: () => void;
  onClearSpeechError: () => void;
  onStartCall: () => void;
  onSpeakMessage: (id: string, text: string, lang: MessageLanguage) => void;
  onLanguageChange: (mode: LanguageMode) => void;
  onNavigateTab: (tab: NavTab) => void;
}

const QUICK_PROMPTS: Array<{ label: string; text: string; lang: MessageLanguage }> = [
  {
    label: 'What can you do?',
    text: 'Hello JARVIS, what can you do?',
    lang: 'en',
  },
  {
    label: 'हिंदी में बात करें',
    text: 'नमस्ते जार्विस, आप क्या कर सकते हैं?',
    lang: 'hi',
  },
  {
    label: 'What time is it?',
    text: 'What time is it right now?',
    lang: 'en',
  },
  {
    label: 'Image feature',
    text: 'Can you generate an image for me?',
    lang: 'en',
  },
];

const CORE_STATE_COPY: Record<CoreState, { title: string; subtitle: string }> = {
  idle: {
    title: 'Ready',
    subtitle: 'Hindi, Hinglish & English',
  },
  listening: {
    title: 'Listening',
    subtitle: 'Speak clearly into your microphone',
  },
  thinking: {
    title: 'Thinking',
    subtitle: 'Generating response with Gemini',
  },
  speaking: {
    title: 'Speaking',
    subtitle: 'Playing browser voice output',
  },
};

export function ChatView({
  messages,
  languageMode,
  coreState,
  coreMotion,
  isGenerating,
  chatError,
  apiHealth,
  useWebSearch,
  deepMode,
  onToggleWebSearch,
  onToggleDeepMode,
  isListening,
  interimTranscript,
  speechError,
  ttsError,
  speakingId,
  isSpeechSupported,
  onSendMessage,
  onRetryLast,
  onDismissChatError,
  onStopGenerating,
  onToggleMic,
  onClearSpeechError,
  onStartCall,
  onSpeakMessage,
  onLanguageChange,
  onNavigateTab,
}: ChatViewProps) {
  const [draft, setDraft] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, coreState]);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (isGenerating) return;
    const cleaned = draft.trim();
    if (!cleaned) return;
    onSendMessage(cleaned);
    setDraft('');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      handleSubmit(event);
    }
  };

  const handleTextareaChange = (event: React.ChangeEvent<HTMLTextAreaElement>) => {
    setDraft(event.target.value);
    const el = event.target;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1600);
    } catch {
      // Clipboard may be restricted in non-HTTPS contexts
    }
  };

  const stateCopy = CORE_STATE_COPY[coreState];
  const hasMessages = messages.length > 0;

  return (
    <div className="flex flex-1 min-h-0 flex-col lg:flex-row">
      {/* Main conversation stage */}
      <div className="flex flex-1 min-h-0 flex-col">
        {/* Pinned compact mobile AI core strip when chat has messages */}
        {hasMessages && (
          <div className="lg:hidden shrink-0 flex items-center justify-between gap-3 border-b border-sky-400/15 bg-[#060d1c]/80 px-4 py-2">
            <div className="flex items-center gap-3 min-w-0">
              <JarvisCore
                state={coreState}
                size="xs"
                motion={coreMotion}
                onClick={onToggleMic}
                ariaLabel={`JARVIS core (${stateCopy.title}). Tap to toggle voice input.`}
              />
              <div className="min-w-0">
                <p className="font-display text-sm font-semibold text-[#eef6ff] truncate">
                  {stateCopy.title}
                </p>
                <p className="text-xs text-[#98b2d1] truncate">
                  {stateCopy.subtitle}
                </p>
              </div>
            </div>
            <div
              className="flex items-center gap-1 rounded-lg border border-sky-400/15 bg-[#0a1428] p-0.5 shrink-0"
              role="group"
              aria-label="Reply language"
            >
              {(
                [
                  { value: 'auto', label: 'Auto' },
                  { value: 'en', label: 'EN' },
                  { value: 'hi', label: 'हि' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onLanguageChange(opt.value)}
                  className={`min-h-[34px] min-w-[36px] px-2 rounded-md text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    languageMode === opt.value
                      ? 'bg-[#00b8ff]/20 text-sky-200'
                      : 'text-[#98b2d1] hover:text-[#eef6ff]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Scrollable chat feed */}
        <div className="flex-1 overflow-y-auto px-4 pt-4 pb-6 lg:px-8 lg:pt-6">
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
            {/* Welcome hero with circular AI core on empty thread */}
            {!hasMessages ? (
              <div className="flex flex-col items-center justify-center py-6 sm:py-10 text-center">
                <div className="lg:hidden mb-5">
                  <JarvisCore
                    state={coreState}
                    size="md"
                    motion={coreMotion}
                    onClick={onToggleMic}
                  />
                </div>
                <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#eef6ff] text-balance">
                  How can I help you today?
                </h1>
                <p className="mt-2 max-w-md text-sm sm:text-base leading-relaxed text-[#98b2d1]">
                  Powered by Gemini AI. Speak or type naturally in English,
                  Hinglish, or हिन्दी—JARVIS remembers context across this chat.
                </p>

                {/* Quick bilingual language switcher */}
                <div
                  className="mt-5 inline-flex items-center gap-1 rounded-xl border border-sky-400/20 bg-[#0a1428] p-1 lg:hidden"
                  role="group"
                  aria-label="Assistant language"
                >
                  {(
                    [
                      { value: 'auto', label: 'Auto' },
                      { value: 'en', label: 'English' },
                      { value: 'hi', label: 'हिन्दी' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => onLanguageChange(opt.value)}
                      className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        languageMode === opt.value
                          ? 'bg-[#00b8ff]/20 text-sky-200'
                          : 'text-[#98b2d1] hover:text-[#eef6ff]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {/* Quick starter prompts */}
                <div className="mt-7 grid w-full max-w-xl grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {QUICK_PROMPTS.map((item) => (
                    <button
                      key={item.text}
                      type="button"
                      onClick={() => onSendMessage(item.text)}
                      className="min-h-[48px] flex items-center justify-between gap-3 rounded-xl border border-sky-400/15 bg-[#0a1428]/90 px-4 py-3 text-left text-sm text-[#eef6ff] hover:border-sky-400/40 hover:bg-[#10203d] transition-colors cursor-pointer"
                    >
                      <span className="truncate">{item.label}</span>
                      <ArrowRight className="w-4 h-4 shrink-0 text-sky-400/80" />
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <>
                {/* Desktop thread header (single New chat lives in left rail) */}
                <div className="hidden lg:flex items-center justify-between border-b border-sky-400/15 pb-3">
                  <div>
                    <h1 className="font-display text-lg font-semibold text-[#eef6ff]">
                      Conversation
                    </h1>
                    <p className="text-xs text-[#98b2d1]">
                      Gemini AI · Hindi, Hinglish & English with conversation memory
                    </p>
                  </div>
                </div>

                {/* Message stream */}
                {messages.map((msg) => {
                  const isUser = msg.role === 'user';
                  const isSpeakingThis = speakingId === msg.id;
                  return (
                    <article
                      key={msg.id}
                      className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                      data-testid={isUser ? 'message-user' : 'message-assistant'}
                    >
                      <div
                        className={`max-w-[88%] sm:max-w-[78%] rounded-2xl px-4 py-3 text-[15px] leading-relaxed ${
                          isUser
                            ? 'bg-[#00b8ff]/16 border border-sky-400/35 text-[#eef6ff]'
                            : 'bg-[#0a1428] border border-sky-400/15 text-[#eef6ff]'
                        }`}
                      >
                        <p className="whitespace-pre-wrap break-words" lang={msg.language}>
                          {msg.content}
                        </p>

                        {!isUser && msg.sources && msg.sources.length > 0 && (
                          <div
                            className="mt-3 pt-2.5 border-t border-sky-400/15 space-y-1.5"
                            data-testid="message-sources"
                          >
                            <p className="text-[11px] font-medium text-[#98b2d1]">
                              Web sources
                            </p>
                            <ul className="space-y-1">
                              {msg.sources.map((src) => {
                                let label = src.title;
                                if (!label) {
                                  try {
                                    label = new URL(src.url).hostname.replace(/^www\./, '');
                                  } catch {
                                    label = src.url;
                                  }
                                }
                                return (
                                  <li key={src.url}>
                                    <a
                                      href={src.url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex max-w-full items-center gap-1.5 text-xs text-sky-300 hover:text-sky-200 underline underline-offset-2"
                                    >
                                      <span className="truncate">{label}</span>
                                      <ExternalLink className="w-3 h-3 shrink-0" />
                                    </a>
                                  </li>
                                );
                              })}
                            </ul>
                          </div>
                        )}

                        {!isUser && msg.suggestedTab && (
                          <button
                            type="button"
                            onClick={() => onNavigateTab(msg.suggestedTab!)}
                            className="mt-3 min-h-[40px] inline-flex items-center gap-2 rounded-xl border border-sky-400/35 bg-sky-400/12 px-3.5 py-2 text-xs font-medium text-sky-200 hover:bg-sky-400/22 transition-colors cursor-pointer whitespace-nowrap"
                          >
                            {msg.suggestedTab === 'images'
                              ? 'Open Images studio'
                              : msg.suggestedTab === 'videos'
                                ? 'Open Videos studio'
                                : 'Open Settings'}
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      {/* Quiet unboxed metadata + actions */}
                      <div
                        className={`mt-1.5 flex items-center gap-2 px-1 text-xs text-[#98b2d1] ${
                          isUser ? 'flex-row-reverse' : 'flex-row'
                        }`}
                      >
                        <span className="font-mono tabular-nums text-[11px]">
                          {formatClockTime(msg.timestamp)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{msg.language === 'hi' ? 'हिन्दी' : 'English'}</span>
                        {!isUser && msg.isPreview && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-sky-300/80">Sample</span>
                          </>
                        )}
                        {!isUser && !msg.isPreview && msg.model && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-sky-300/85">Gemini</span>
                          </>
                        )}
                        {!isUser && (
                          <div className="flex items-center gap-1 ml-1">
                            <button
                              type="button"
                              onClick={() =>
                                onSpeakMessage(msg.id, msg.content, msg.language)
                              }
                              aria-label={
                                isSpeakingThis
                                  ? 'Stop speaking message'
                                  : 'Speak message aloud'
                              }
                              className={`min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg transition-colors cursor-pointer ${
                                isSpeakingThis
                                  ? 'bg-sky-400/20 text-sky-200'
                                  : 'text-[#98b2d1] hover:text-sky-200 hover:bg-white/5'
                              }`}
                            >
                              {isSpeakingThis ? (
                                <Square className="w-3.5 h-3.5 fill-current" />
                              ) : (
                                <Volume2 className="w-4 h-4" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCopy(msg.id, msg.content)}
                              aria-label="Copy message"
                              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#98b2d1] hover:text-sky-200 hover:bg-white/5 transition-colors cursor-pointer"
                            >
                              {copiedId === msg.id ? (
                                <Check className="w-3.5 h-3.5 text-sky-300" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}

                {isGenerating && (
                  <div
                    className="flex items-start"
                    role="status"
                    aria-live="polite"
                    data-testid="chat-loading"
                  >
                    <div className="inline-flex items-center gap-3 rounded-2xl border border-sky-400/25 bg-[#0a1428] px-4 py-3 text-sm text-sky-100">
                      <Loader2 className="w-4 h-4 text-sky-400 animate-spin shrink-0" />
                      <span>JARVIS is thinking…</span>
                      <button
                        type="button"
                        onClick={onStopGenerating}
                        className="ml-1 text-xs text-[#98b2d1] hover:text-[#eef6ff] underline cursor-pointer"
                      >
                        Stop
                      </button>
                    </div>
                  </div>
                )}

                {chatError && (
                  <div
                    role="alert"
                    data-testid="chat-error"
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-rose-400/35 bg-rose-500/10 px-4 py-3 text-sm text-rose-100"
                  >
                    <div className="flex items-start gap-2.5">
                      <AlertCircle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
                      <span>{chatError.message}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {chatError.retryable && chatError.retryText && (
                        <button
                          type="button"
                          onClick={onRetryLast}
                          className="min-h-[36px] inline-flex items-center gap-1.5 rounded-xl border border-rose-300/40 bg-rose-500/20 px-3 py-1.5 text-xs font-medium text-rose-50 hover:bg-rose-500/30 transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <RotateCw className="w-3.5 h-3.5" />
                          Retry
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={onDismissChatError}
                        className="min-h-[36px] px-2 text-xs text-rose-200/80 hover:text-white cursor-pointer whitespace-nowrap"
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
            <div ref={bottomRef} />
          </div>
        </div>

        {/* Live transcript & error feedback above composer */}
        {(interimTranscript || speechError || ttsError) && (
          <div className="px-4 pb-2 lg:px-8">
            <div className="mx-auto max-w-3xl space-y-2">
              {interimTranscript && (
                <div className="rounded-xl border border-sky-400/30 bg-sky-400/10 px-3.5 py-2 text-xs text-sky-200">
                  Heard: “{interimTranscript}”
                </div>
              )}
              {(speechError || ttsError) && (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-400/30 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-200">
                  <span>{speechError || ttsError}</span>
                  {speechError && (
                    <button
                      type="button"
                      onClick={onClearSpeechError}
                      className="text-amber-100 underline cursor-pointer shrink-0"
                    >
                      Dismiss
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Composer bar */}
        <div className="border-t border-sky-400/15 bg-[#060d1c]/95 backdrop-blur-md px-3 pt-2 pb-3 lg:px-8 lg:pt-2.5 lg:pb-4">
          <div className="mx-auto mb-2 flex w-full max-w-3xl items-center justify-between gap-2">
            <div className="flex items-center gap-2 overflow-x-auto">
              <button
                type="button"
                onClick={onToggleWebSearch}
                aria-pressed={useWebSearch}
                className={`min-h-[32px] inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  useWebSearch
                    ? 'border-sky-400/50 bg-[#00b8ff]/16 text-sky-200'
                    : 'border-sky-400/15 bg-transparent text-[#98b2d1] hover:text-[#eef6ff]'
                }`}
              >
                <Globe className="w-3.5 h-3.5 shrink-0" />
                Web search
              </button>
              <button
                type="button"
                onClick={onToggleDeepMode}
                aria-pressed={deepMode}
                className={`min-h-[32px] inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  deepMode
                    ? 'border-sky-400/50 bg-[#00b8ff]/16 text-sky-200'
                    : 'border-sky-400/15 bg-transparent text-[#98b2d1] hover:text-[#eef6ff]'
                }`}
              >
                <Zap className="w-3.5 h-3.5 shrink-0" />
                Deep answer
              </button>
            </div>
            <button
              type="button"
              onClick={onStartCall}
              data-testid="start-call-button"
              className="min-h-[32px] inline-flex items-center gap-1.5 rounded-lg border border-sky-400/45 bg-[#00b8ff]/14 px-2.5 py-1 text-xs font-semibold text-sky-200 hover:bg-[#00b8ff]/24 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Phone className="w-3.5 h-3.5 shrink-0" />
              Call AI
            </button>
          </div>
          <form
            onSubmit={handleSubmit}
            className="mx-auto flex w-full max-w-3xl items-end gap-2.5"
          >
            <button
              type="button"
              onClick={onToggleMic}
              aria-label={
                isListening
                  ? 'Stop voice input'
                  : isSpeechSupported
                    ? 'Start voice input'
                    : 'Voice input unavailable in this browser'
              }
              aria-pressed={isListening}
              className={`min-h-[48px] min-w-[48px] flex items-center justify-center rounded-2xl border transition-colors cursor-pointer shrink-0 ${
                isListening
                  ? 'border-sky-300 bg-[#00b8ff] text-[#040812] arc-glow-strong'
                  : 'border-sky-400/25 bg-[#0a1428] text-sky-300 hover:border-sky-400/50 hover:bg-[#10203d]'
              }`}
            >
              {isListening ? (
                <MicOff className="w-5 h-5" />
              ) : (
                <Mic className="w-5 h-5" />
              )}
            </button>

            <div className="flex-1 min-w-0 rounded-2xl border border-sky-400/20 bg-[#0a1428] focus-within:border-sky-400/55 transition-colors">
              <label htmlFor="jarvis-chat-input" className="sr-only">
                Message JARVIS in English or Hindi
              </label>
              <textarea
                ref={textareaRef}
                id="jarvis-chat-input"
                rows={1}
                value={draft}
                onChange={handleTextareaChange}
                onKeyDown={handleKeyDown}
                placeholder={
                  languageMode === 'hi'
                    ? 'JARVIS को लिखें…'
                    : 'Message JARVIS…'
                }
                className="block w-full min-h-[48px] resize-none bg-transparent px-4 py-3 text-[15px] leading-6 text-[#eef6ff] placeholder:text-[#6f89ab] focus:outline-none max-h-32"
              />
            </div>

            {isGenerating ? (
              <button
                type="button"
                onClick={onStopGenerating}
                aria-label="Stop generating response"
                className="min-h-[48px] min-w-[48px] flex items-center justify-center rounded-2xl border border-sky-300/60 bg-sky-500/20 text-sky-200 hover:bg-sky-500/30 transition-colors cursor-pointer shrink-0"
              >
                <Square className="w-4 h-4 fill-current" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={!draft.trim()}
                aria-label="Send message"
                className="min-h-[48px] min-w-[48px] flex items-center justify-center rounded-2xl border border-sky-300/60 bg-[#00b8ff] text-[#040812] hover:bg-[#38bdf8] disabled:border-sky-400/20 disabled:bg-[#0a1428] disabled:text-[#6f89ab] disabled:cursor-not-allowed transition-colors cursor-pointer shrink-0"
              >
                <Send className="w-5 h-5" />
              </button>
            )}
          </form>
        </div>
      </div>

      {/* Desktop AI Core Chamber side panel */}
      <aside className="hidden lg:flex w-[320px] xl:w-[360px] shrink-0 flex-col justify-between border-l border-sky-400/15 bg-[#060d1c]/70 p-6">
        <div className="flex flex-col items-center text-center pt-6">
          <JarvisCore
            state={coreState}
            size="lg"
            motion={coreMotion}
            onClick={onToggleMic}
            ariaLabel={
              isListening
                ? 'Stop listening to microphone'
                : 'Tap AI core to start voice input'
            }
          />
          <h2 className="mt-6 font-display text-xl font-semibold tracking-wide text-[#eef6ff]">
            {stateCopy.title}
          </h2>
          <p className="mt-1.5 text-sm text-[#98b2d1]">{stateCopy.subtitle}</p>
          <p className="mt-4 text-xs text-[#6f89ab]">
            Tap the core or microphone button to speak
          </p>
          <button
            type="button"
            onClick={onStartCall}
            className="mt-4 min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[#00b8ff] px-5 py-2.5 text-sm font-semibold text-[#040812] hover:bg-[#38bdf8] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Phone className="w-4 h-4" />
            Voice call
          </button>
        </div>

        <div className="space-y-5 border-t border-sky-400/15 pt-5">
          <div>
            <p className="text-xs font-medium text-[#98b2d1] mb-2.5">
              Reply language
            </p>
            <div
              className="grid grid-cols-3 gap-1 rounded-xl border border-sky-400/15 bg-[#0a1428] p-1"
              role="group"
              aria-label="Reply language"
            >
              {(
                [
                  { value: 'auto', label: 'Auto' },
                  { value: 'en', label: 'English' },
                  { value: 'hi', label: 'हिन्दी' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onLanguageChange(opt.value)}
                  className={`min-h-[38px] rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    languageMode === opt.value
                      ? 'bg-[#00b8ff]/20 text-sky-200'
                      : 'text-[#98b2d1] hover:text-[#eef6ff]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2 text-xs text-[#98b2d1]">
            <div className="flex items-center justify-between border-b border-sky-400/10 pb-2">
              <span>Voice input</span>
              <span className="text-[#eef6ff]">
                {isSpeechSupported ? 'Browser ready' : 'Unavailable'}
              </span>
            </div>
            <div className="flex items-center justify-between border-b border-sky-400/10 pb-2">
              <span>Gemini chat API</span>
              <span className="text-sky-300">
                {!apiHealth.checked
                  ? 'Checking…'
                  : apiHealth.geminiConfigured
                    ? 'Connected'
                    : 'Key needed'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span>Free daily credits</span>
              <span className="text-sky-300">50 shared/day</span>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}
