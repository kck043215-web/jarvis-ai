import { useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Info,
  Loader2,
  Trash2,
  Video,
} from 'lucide-react';
import type { GeneratedVideoItem } from '../types/jarvis';
import {
  DAILY_CREDIT_LIMIT,
  type DailyCreditsState,
  formatTimeUntilReset,
  getRemainingCredits,
} from '../utils/dailyCredits';
import { formatRelativeTime, validateMediaPrompt } from '../utils/jarvisEngine';
import { StoryboardPlayer } from './StoryboardPlayer';

interface VideoGenViewProps {
  credits: DailyCreditsState;
  gallery: GeneratedVideoItem[];
  onGenerated: (item: GeneratedVideoItem, nextCredits: DailyCreditsState) => void;
  onDeleteVideo: (id: string) => void;
}

const DURATIONS = ['6s', '15s', '30s', '60s'];
const RATIOS: Array<{ value: '16:9' | '9:16'; label: string }> = [
  { value: '16:9', label: '16:9' },
  { value: '9:16', label: '9:16' },
];
const VIDEO_STYLES = [
  'Sci-Fi HUD',
  'Vector Art',
  'Cinematic',
  'Anime',
  'Neon Synthwave',
  'Documentary',
  'Watercolor',
  'Minimal Editorial',
  'Retro Pixel',
];
const MOTIONS = ['Slow orbit', 'Steady dolly', 'Locked frame', 'Subtle pan'];

const STARTER_PROMPTS = [
  'JARVIS glowing energy core waking up inside a futuristic dark navy command center',
  'बारिश के बाद नीले रोशनी से चमकती आधुनिक सड़क का शांत वीडियो दृश्य',
  'Deep space journey past electric blue nebulae and orbiting satellites',
];

export function VideoGenView({
  credits,
  gallery,
  onGenerated,
  onDeleteVideo,
}: VideoGenViewProps) {
  const [prompt, setPrompt] = useState('');
  const [duration, setDuration] = useState('15s');
  const [aspectRatio, setAspectRatio] = useState<'16:9' | '9:16'>('16:9');
  const [style, setStyle] = useState('Sci-Fi HUD');
  const [customStyle, setCustomStyle] = useState('');
  const [motion, setMotion] = useState('Slow orbit');
  const [activeId, setActiveId] = useState<string | null>(gallery[0]?.id ?? null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const remaining = getRemainingCredits(credits);
  const activeVideo =
    gallery.find((item) => item.id === activeId) ?? gallery[0] ?? null;

  const handleGenerate = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isGenerating) return;

    const validation = validateMediaPrompt(prompt);
    if (!validation.valid) {
      setError(validation.error ?? 'Please enter a valid video prompt.');
      return;
    }

    if (remaining <= 0) {
      setError(
        'Aaj ke saare 50 shared free credits khatam ho gaye hain. Credits kal 12:00 AM par dobara reset ho jayenge.'
      );
      return;
    }

    setError(null);
    setIsGenerating(true);

    const effectiveStyle = customStyle.trim() || style;

    try {
      const response = await fetch('/api/media/video', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: prompt.trim(),
          duration,
          aspectRatio,
          style: effectiveStyle,
          motion,
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        storyboard?: Omit<GeneratedVideoItem, 'id' | 'prompt' | 'createdAt'>;
        credits?: DailyCreditsState;
        error?: string;
      };

      if (!response.ok || !data.storyboard) {
        setError(data.error || 'Unable to generate video right now. Please try again.');
        return;
      }

      const item: GeneratedVideoItem = {
        id: `vid_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        prompt: prompt.trim(),
        title: data.storyboard.title,
        summary: data.storyboard.summary,
        aspectRatio: data.storyboard.aspectRatio,
        durationSec: data.storyboard.durationSec,
        style: data.storyboard.style || effectiveStyle,
        motionStyle: data.storyboard.motionStyle,
        palette: data.storyboard.palette,
        scenes: data.storyboard.scenes,
        createdAt: Date.now(),
      };

      const nextCredits: DailyCreditsState = data.credits
        ? {
            date: data.credits.date,
            used: data.credits.used,
          }
        : {
            ...credits,
            used: Math.min(DAILY_CREDIT_LIMIT, credits.used + 1),
          };

      onGenerated(item, nextCredits);
      setActiveId(item.id);
      setPrompt('');
    } catch {
      setError('Network error while generating video. Please try again.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1600);
    } catch {
      // Ignore clipboard failures
    }
  };

  const usedPercent = Math.round(((DAILY_CREDIT_LIMIT - remaining) / DAILY_CREDIT_LIMIT) * 100);

  return (
    <div className="flex-1 overflow-y-auto px-4 py-5 lg:px-8 lg:py-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-sky-400/15 pb-4">
          <div>
            <h1 className="font-display text-2xl font-semibold text-[#eef6ff]">
              Video Generation
            </h1>
            <p className="mt-1 text-sm text-[#98b2d1]">
              Free animated storyboard videos (.webm) · 1 shared credit per image or video.
            </p>
          </div>
          <div className="min-w-[200px] sm:text-right">
            <p
              className="text-xs font-medium text-sky-300 font-mono tabular-nums"
              data-testid="video-credits-label"
            >
              {remaining} / {DAILY_CREDIT_LIMIT} credits left
            </p>
            <p className="text-[11px] text-[#98b2d1] mt-0.5">
              Shared with Images · {formatTimeUntilReset()}
            </p>
            <div className="mt-2 h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full bg-[#00b8ff] transition-all duration-300"
                style={{ width: `${100 - usedPercent}%` }}
              />
            </div>
          </div>
        </header>

        <div className="flex items-start gap-3 rounded-2xl border border-sky-400/20 bg-sky-400/6 p-3.5 text-xs leading-relaxed text-[#98b2d1]">
          <Info className="w-4 h-4 text-sky-300 shrink-0 mt-0.5" />
          <p>
            Generates <strong className="text-[#eef6ff]">multi-scene motion-graphics videos (.webm)</strong> up to <strong className="text-[#eef6ff]">60 seconds (1 min)</strong> in any custom style. Both Images and Videos share <strong className="text-[#eef6ff]">50 daily credits (1 credit each)</strong> and reset at 12:00 AM. Photorealistic video models require a paid API key.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
          {/* Prompt builder form */}
          <form
            onSubmit={handleGenerate}
            className="lg:col-span-5 space-y-5 rounded-2xl border border-sky-400/15 bg-[#0a1428] p-5"
            noValidate
          >
            <div>
              <label
                htmlFor="video-prompt-input"
                className="block text-sm font-medium text-[#eef6ff]"
              >
                Video idea
              </label>
              <textarea
                id="video-prompt-input"
                rows={4}
                value={prompt}
                onChange={(e) => {
                  setPrompt(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="Describe your video story in English, Hinglish, or हिन्दी…"
                className="mt-2 block w-full resize-y rounded-xl border border-sky-400/20 bg-[#060d1c] px-4 py-3 text-sm text-[#eef6ff] placeholder:text-[#6f89ab] focus:border-sky-400/60 focus:outline-none"
              />
              {error && (
                <div
                  role="alert"
                  className="mt-2 flex items-start gap-2 rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}
            </div>

            <div className="space-y-4">
              <div>
                <p className="text-xs font-medium text-[#98b2d1] mb-2">
                  Duration (up to 1 min)
                </p>
                <div className="grid grid-cols-4 gap-2">
                  {DURATIONS.map((item) => (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setDuration(item)}
                      className={`min-h-[44px] rounded-xl border text-xs font-mono tabular-nums font-medium transition-colors cursor-pointer ${
                        duration === item
                          ? 'border-sky-400/60 bg-sky-400/15 text-sky-100'
                          : 'border-sky-400/15 bg-[#060d1c] text-[#98b2d1] hover:text-[#eef6ff]'
                      }`}
                    >
                      {item === '60s' ? '1 min' : item}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-xs font-medium text-[#98b2d1] mb-2">Visual style</p>
                <div className="grid grid-cols-2 gap-2">
                  {VIDEO_STYLES.map((item, idx) => (
                    <button
                      key={item}
                      type="button"
                      onClick={() => {
                        setStyle(item);
                        setCustomStyle('');
                      }}
                      className={`min-h-[42px] rounded-xl border px-3 py-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        VIDEO_STYLES.length % 2 === 1 && idx === VIDEO_STYLES.length - 1 ? 'col-span-2' : ''
                      } ${
                        !customStyle.trim() && style === item
                          ? 'border-sky-400/60 bg-sky-400/15 text-sky-100'
                          : 'border-sky-400/15 bg-[#060d1c] text-[#98b2d1] hover:text-[#eef6ff]'
                      }`}
                    >
                      {item}
                    </button>
                  ))}
                </div>
                <label htmlFor="video-custom-style" className="sr-only">
                  Custom video style
                </label>
                <input
                  id="video-custom-style"
                  type="text"
                  maxLength={64}
                  value={customStyle}
                  onChange={(e) => setCustomStyle(e.target.value)}
                  placeholder="Or type any custom style (e.g., Horror noir, Origami, Comic)…"
                  className="mt-2.5 min-h-[42px] w-full rounded-xl border border-sky-400/20 bg-[#060d1c] px-3.5 py-2 text-xs text-[#eef6ff] placeholder:text-[#6f89ab] focus:border-sky-400/60 focus:outline-none"
                />
              </div>

              <div>
                <p className="text-xs font-medium text-[#98b2d1] mb-2">Frame ratio</p>
                <div className="grid grid-cols-2 gap-2">
                  {RATIOS.map((ratio) => (
                    <button
                      key={ratio.value}
                      type="button"
                      onClick={() => setAspectRatio(ratio.value)}
                      className={`min-h-[44px] rounded-xl border px-2 text-xs font-medium font-mono transition-colors cursor-pointer whitespace-nowrap ${
                        aspectRatio === ratio.value
                          ? 'border-sky-400/60 bg-sky-400/15 text-sky-100'
                          : 'border-sky-400/15 bg-[#060d1c] text-[#98b2d1] hover:text-[#eef6ff]'
                      }`}
                    >
                      {ratio.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <p className="text-xs font-medium text-[#98b2d1] mb-2">Camera mood</p>
              <div className="grid grid-cols-2 gap-2">
                {MOTIONS.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setMotion(item)}
                    className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      motion === item
                        ? 'border-sky-400/60 bg-sky-400/15 text-sky-100'
                        : 'border-sky-400/15 bg-[#060d1c] text-[#98b2d1] hover:text-[#eef6ff]'
                    }`}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={isGenerating || remaining <= 0}
              className="min-h-[48px] w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#00b8ff] px-5 py-3 text-sm font-semibold text-[#040812] hover:bg-[#38bdf8] disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Building storyboard…
                </>
              ) : remaining <= 0 ? (
                'Daily credits used · Resets tomorrow'
              ) : (
                'Generate video (1 credit)'
              )}
            </button>

            <div className="pt-2 border-t border-sky-400/10">
              <p className="text-xs text-[#98b2d1] mb-2">Sample prompts</p>
              <div className="space-y-2">
                {STARTER_PROMPTS.map((starter) => (
                  <button
                    key={starter}
                    type="button"
                    onClick={() => {
                      setPrompt(starter);
                      setError(null);
                    }}
                    className="w-full min-h-[44px] rounded-xl border border-sky-400/10 bg-[#060d1c]/70 px-3.5 py-2.5 text-left text-xs text-[#98b2d1] hover:border-sky-400/30 hover:text-[#eef6ff] transition-colors cursor-pointer"
                  >
                    {starter}
                  </button>
                ))}
              </div>
            </div>
          </form>

          {/* Live animated storyboard player & saved videos */}
          <div className="lg:col-span-7 space-y-5">
            <div className="rounded-2xl border border-sky-400/15 bg-[#0a1428] p-5">
              <div className="flex items-center justify-between gap-3 mb-4">
                <h2 className="font-display text-sm font-semibold text-[#eef6ff] truncate">
                  {activeVideo ? activeVideo.title : 'Preview player'}
                </h2>
                <span className="text-xs text-[#98b2d1] font-mono tabular-nums shrink-0 max-w-[55%] truncate text-right">
                  {activeVideo
                    ? `${activeVideo.aspectRatio} · ${activeVideo.durationSec}s${activeVideo.style ? ` · ${activeVideo.style}` : ''}`
                    : `${aspectRatio} · ${duration === '60s' ? '1 min' : duration} · ${customStyle.trim() || style}`}
                </span>
              </div>

              {isGenerating ? (
                <div className="flex min-h-[280px] flex-col items-center justify-center rounded-xl border border-sky-400/25 bg-[#060d1c] hud-grid p-8 text-center">
                  <Loader2 className="w-8 h-8 text-sky-400 animate-spin" />
                  <p className="mt-3 text-sm text-sky-100">
                    Directing multi-scene video with Gemini…
                  </p>
                </div>
              ) : activeVideo ? (
                <div className="space-y-4">
                  <StoryboardPlayer video={activeVideo} />
                  <p className="text-xs text-[#98b2d1] leading-relaxed">
                    {activeVideo.summary}
                  </p>
                </div>
              ) : (
                <div className="flex min-h-[280px] flex-col items-center justify-center rounded-xl border border-dashed border-sky-400/30 bg-[#060d1c] hud-grid p-8 text-center">
                  <Video className="w-9 h-9 text-sky-400/75" />
                  <p className="mt-3 font-display text-sm font-semibold text-[#eef6ff]">
                    Ready to direct
                  </p>
                  <p className="mt-1 max-w-sm text-xs leading-relaxed text-[#98b2d1]">
                    Enter a scene idea and tap Generate video to create a playable
                    animated clip you can export as .webm.
                  </p>
                </div>
              )}
            </div>

            {/* Saved videos list */}
            <section className="rounded-2xl border border-sky-400/15 bg-[#0a1428] p-5">
              <div className="flex items-center justify-between mb-3">
                <h2 className="font-display text-sm font-semibold text-[#eef6ff]">
                  Your videos
                </h2>
                <span className="text-xs text-[#98b2d1] font-mono tabular-nums">
                  {gallery.length} saved
                </span>
              </div>

              {gallery.length === 0 ? (
                <p className="py-5 text-center text-sm text-[#98b2d1]">
                  Generated storyboard videos will be saved here automatically.
                </p>
              ) : (
                <ul className="divide-y divide-sky-400/10" data-testid="video-gallery-list">
                  {gallery.map((item) => (
                    <li
                      key={item.id}
                      className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-3"
                    >
                      <button
                        type="button"
                        onClick={() => setActiveId(item.id)}
                        className="flex-1 min-w-0 text-left cursor-pointer"
                      >
                        <p className="text-sm font-medium text-[#eef6ff] truncate">
                          {item.title}
                        </p>
                        <p className="mt-0.5 text-xs text-[#98b2d1] truncate">
                          {item.durationSec}s · {item.aspectRatio}
                          {item.style ? ` · ${item.style}` : ''} · {item.scenes.length} scenes ·{' '}
                          {formatRelativeTime(item.createdAt)}
                        </p>
                      </button>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleCopy(item.id, item.prompt)}
                          aria-label="Copy video prompt"
                          className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-[#98b2d1] hover:text-sky-200 hover:bg-white/5 cursor-pointer"
                        >
                          {copiedId === item.id ? (
                            <Check className="w-4 h-4 text-sky-300" />
                          ) : (
                            <Copy className="w-4 h-4" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteVideo(item.id)}
                          aria-label={`Delete video ${item.title}`}
                          className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-[#98b2d1] hover:text-rose-300 hover:bg-rose-500/10 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
