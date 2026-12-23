import { useEffect, useState } from 'react';
import {
  Mic,
  MicOff,
  PhoneOff,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  CoreMotion,
  CoreState,
  LanguageMode,
} from '../types/jarvis';
import {
  formatCallDuration,
  JARVIS_VOICE_PROFILE,
} from '../utils/voiceProfiles';
import { JarvisCore } from './JarvisCore';

export type CallPhase = 'listening' | 'thinking' | 'speaking' | 'muted' | 'paused';

interface VoiceCallOverlayProps {
  open: boolean;
  phase: CallPhase;
  coreMotion: CoreMotion;
  languageMode: LanguageMode;
  speakerMuted: boolean;
  isSpeechSupported: boolean;
  interimTranscript: string;
  lastUserLine: string;
  lastAssistantLine: string;
  error: string | null;
  onToggleMute: () => void;
  onToggleSpeaker: () => void;
  onTapCore: () => void;
  onEndCall: () => void;
}

const PHASE_COPY: Record<CallPhase, { title: string; hint: string }> = {
  listening: {
    title: 'Listening…',
    hint: 'Bolte rahiye — rukte hi JARVIS jawab dega',
  },
  thinking: {
    title: 'Thinking…',
    hint: 'JARVIS is composing a response',
  },
  speaking: {
    title: 'Speaking…',
    hint: 'Tap the core to interrupt and speak',
  },
  muted: {
    title: 'Mic muted',
    hint: 'Unmute to continue talking',
  },
  paused: {
    title: 'Ready to listen',
    hint: 'Tap the core to speak',
  },
};

export function VoiceCallOverlay({
  open,
  phase,
  coreMotion,
  languageMode,
  speakerMuted,
  isSpeechSupported,
  interimTranscript,
  lastUserLine,
  lastAssistantLine,
  error,
  onToggleMute,
  onToggleSpeaker,
  onTapCore,
  onEndCall,
}: VoiceCallOverlayProps) {
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    if (!open) {
      setElapsedSec(0);
      return;
    }
    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - startedAt) / 1000));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [open]);

  if (!open) return null;

  const phaseCopy = PHASE_COPY[phase];
  const coreState: CoreState =
    phase === 'listening'
      ? 'listening'
      : phase === 'thinking'
        ? 'thinking'
        : phase === 'speaking'
          ? 'speaking'
          : 'idle';

  const langLabel =
    languageMode === 'hi'
      ? 'हिन्दी'
      : languageMode === 'en'
        ? 'English'
        : 'Auto · HI/EN';

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col justify-between bg-[#040812]/98 backdrop-blur-xl px-5 pt-safe pb-safe overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Live voice call with JARVIS"
      data-testid="voice-call-overlay"
    >
      {/* Top call bar */}
      <div className="mx-auto flex w-full max-w-lg items-center justify-between pt-5 pb-3 border-b border-sky-400/15">
        <div className="min-w-0">
          <p className="font-display text-lg font-semibold text-[#eef6ff] tracking-[0.08em] truncate">
            {JARVIS_VOICE_PROFILE.name}
          </p>
          <p className="text-xs text-[#98b2d1] truncate">
            {JARVIS_VOICE_PROFILE.styleTag} · {langLabel}
          </p>
        </div>
        <span
          className="font-mono tabular-nums text-sm font-medium text-sky-300 shrink-0 pl-3"
          data-testid="call-timer"
        >
          {formatCallDuration(elapsedSec)}
        </span>
      </div>

      {/* Center glowing AI core & live captions */}
      <div className="mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center py-6 text-center">
        <JarvisCore
          state={coreState}
          size="lg"
          motion={coreMotion}
          onClick={onTapCore}
          ariaLabel={
            phase === 'speaking'
              ? 'Interrupt JARVIS and start speaking'
              : 'Tap to speak with JARVIS'
          }
        />

        <h2
          className="mt-6 font-display text-2xl font-semibold tracking-wide text-[#eef6ff]"
          data-testid="call-phase-title"
        >
          {phaseCopy.title}
        </h2>
        <p className="mt-1.5 text-sm text-[#98b2d1]">{phaseCopy.hint}</p>

        {/* Live subtle waveform bars when listening or speaking */}
        {(phase === 'listening' || phase === 'speaking') && (
          <div
            className="mt-4 flex items-center justify-center gap-1.5 h-6"
            aria-hidden="true"
          >
            {[0, 1, 2, 3, 4].map((bar) => (
              <span
                key={bar}
                className={`w-1 rounded-full bg-sky-400 ${
                  phase === 'speaking' ? 'animate-pulse' : 'animate-bounce'
                }`}
                style={{
                  height: bar === 2 ? '22px' : bar === 1 || bar === 3 ? '15px' : '9px',
                  animationDelay: `${bar * 110}ms`,
                  animationDuration: phase === 'speaking' ? '850ms' : '1100ms',
                }}
              />
            ))}
          </div>
        )}

        {/* Live call transcript */}
        <div className="mt-6 w-full space-y-2.5">
          {(interimTranscript || lastUserLine) && (
            <div className="rounded-2xl border border-sky-400/20 bg-[#0a1428]/90 px-4 py-3 text-left">
              <p className="text-[11px] font-medium uppercase tracking-wider text-sky-300/80">
                You
              </p>
              <p className="mt-0.5 text-sm leading-relaxed text-[#eef6ff]">
                {interimTranscript || lastUserLine}
              </p>
            </div>
          )}

          {lastAssistantLine && (
            <div className="rounded-2xl border border-sky-400/15 bg-[#060d1c]/95 px-4 py-3 text-left">
              <p className="text-[11px] font-medium uppercase tracking-wider text-[#98b2d1]">
                JARVIS
              </p>
              <p className="mt-0.5 text-sm leading-relaxed text-[#dce9f8] line-clamp-4">
                {lastAssistantLine}
              </p>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-amber-400/35 bg-amber-500/12 px-3.5 py-2.5 text-xs text-amber-200 text-left"
            >
              {error}
            </div>
          )}

          {!isSpeechSupported && (
            <div className="rounded-xl border border-sky-400/25 bg-sky-500/10 px-3.5 py-2.5 text-xs text-sky-200 text-left">
              Live mic recognition works best in Chrome (Android/desktop). Voice replies can still play aloud.
            </div>
          )}
        </div>
      </div>

      {/* Bottom phone call controls */}
      <div className="mx-auto w-full max-w-lg pb-6 pt-3 space-y-5">
        <div className="flex items-center justify-center gap-6">
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={phase === 'muted' ? 'Unmute microphone' : 'Mute microphone'}
            aria-pressed={phase === 'muted'}
            className={`h-14 w-14 flex items-center justify-center rounded-full border transition-colors cursor-pointer ${
              phase === 'muted'
                ? 'border-amber-300/60 bg-amber-500/20 text-amber-200'
                : 'border-sky-400/30 bg-[#0a1428] text-[#eef6ff] hover:border-sky-400/60'
            }`}
          >
            {phase === 'muted' ? (
              <MicOff className="w-6 h-6" />
            ) : (
              <Mic className="w-6 h-6" />
            )}
          </button>

          <button
            type="button"
            onClick={onEndCall}
            aria-label="End voice call"
            data-testid="end-call-button"
            className="h-16 w-16 flex items-center justify-center rounded-full bg-rose-600 text-white shadow-lg shadow-rose-900/50 hover:bg-rose-500 transition-colors cursor-pointer"
          >
            <PhoneOff className="w-7 h-7" />
          </button>

          <button
            type="button"
            onClick={onToggleSpeaker}
            aria-label={speakerMuted ? 'Unmute JARVIS speaker' : 'Mute JARVIS speaker'}
            aria-pressed={speakerMuted}
            className={`h-14 w-14 flex items-center justify-center rounded-full border transition-colors cursor-pointer ${
              speakerMuted
                ? 'border-amber-300/60 bg-amber-500/20 text-amber-200'
                : 'border-sky-400/30 bg-[#0a1428] text-[#eef6ff] hover:border-sky-400/60'
            }`}
          >
            {speakerMuted ? (
              <VolumeX className="w-6 h-6" />
            ) : (
              <Volume2 className="w-6 h-6" />
            )}
          </button>
        </div>

        <p className="text-[11px] text-[#6f89ab] text-center leading-relaxed">
          Inspired by the calm British JARVIS tone using free browser speech voices (exact movie actor voice cloning is not available).
        </p>
      </div>
    </div>
  );
}
