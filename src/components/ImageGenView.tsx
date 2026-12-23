import { useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  Image as ImageIcon,
  Info,
  Loader2,
  Trash2,
} from 'lucide-react';
import type { GeneratedImageItem } from '../types/jarvis';
import {
  DAILY_CREDIT_LIMIT,
  type DailyCreditsState,
  formatTimeUntilReset,
  getRemainingCredits,
} from '../utils/dailyCredits';
import { formatRelativeTime, validateMediaPrompt } from '../utils/jarvisEngine';

interface ImageGenViewProps {
  credits: DailyCreditsState;
  gallery: GeneratedImageItem[];
  onGenerated: (item: GeneratedImageItem, nextCredits: DailyCreditsState) => void;
  onDeleteImage: (id: string) => void;
}

const ASPECT_RATIOS: Array<{
  value: '1:1' | '16:9' | '9:16' | '4:3';
  label: string;
  w: number;
  h: number;
}> = [
  { value: '1:1', label: '1:1', w: 1024, h: 1024 },
  { value: '16:9', label: '16:9', w: 1280, h: 720 },
  { value: '9:16', label: '9:16', w: 720, h: 1280 },
  { value: '4:3', label: '4:3', w: 1024, h: 768 },
];

const STYLES = [
  'Concept Art',
  'Vector Art',
  'Anime',
  'Cyberpunk',
  'Watercolor',
  'Blueprint',
  'Minimal Poster',
  'Retro Vintage',
  'Isometric 3D',
];

const STARTER_PROMPTS = [
  'Glowing circular blue arc reactor floating over a dark navy city skyline',
  'भविष्य के मुंबई शहर का रात में शांत दृश्य',
  'Minimal mountain sunrise with crisp geometric layered horizons',
];

function svgToDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function ImageGenView({
  credits,
  gallery,
  onGenerated,
  onDeleteImage,
}: ImageGenViewProps) {
  const [prompt, setPrompt] = useState('');
  const [aspectRatio, setAspectRatio] = useState<'1:1' | '16:9' | '9:16' | '4:3'>('16:9');
  const [style, setStyle] = useState('Concept Art');
  const [customStyle, setCustomStyle] = useState('');
  const [activeId, setActiveId] = useState<string | null>(gallery[0]?.id ?? null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const remaining = getRemainingCredits(credits);
  const activeItem =
    gallery.find((item) => item.id === activeId) ?? gallery[0] ?? null;

  const handleGenerate = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isGenerating) return;

    const validation = validateMediaPrompt(prompt);
    if (!validation.valid) {
      setError(validation.error ?? 'Please enter a valid prompt.');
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
      const response = await fetch('/api/media/image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: prompt.trim(),
          aspectRatio,
          style: effectiveStyle,
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        artwork?: Omit<GeneratedImageItem, 'id' | 'prompt' | 'createdAt'>;
        credits?: DailyCreditsState;
        error?: string;
      };

      if (!response.ok || !data.artwork?.svg) {
        setError(data.error || 'Unable to generate image right now. Please try again.');
        return;
      }

      const item: GeneratedImageItem = {
        id: `img_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        prompt: prompt.trim(),
        title: data.artwork.title,
        caption: data.artwork.caption,
        aspectRatio: data.artwork.aspectRatio,
        style: data.artwork.style,
        palette: data.artwork.palette,
        svg: data.artwork.svg,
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
      setError('Network error while generating image. Please try again.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDownloadSvg = (item: GeneratedImageItem) => {
    const blob = new Blob([item.svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${item.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'jarvis-art'}.svg`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadPng = (item: GeneratedImageItem) => {
    const dims =
      ASPECT_RATIOS.find((r) => r.value === item.aspectRatio) ?? ASPECT_RATIOS[1];
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = dims.w;
      canvas.height = dims.h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, dims.w, dims.h);
      canvas.toBlob((blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = `${item.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'jarvis-art'}.png`;
        anchor.click();
        URL.revokeObjectURL(url);
      }, 'image/png');
    };
    img.src = svgToDataUrl(item.svg);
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
              Image Generation
            </h1>
            <p className="mt-1 text-sm text-[#98b2d1]">
              Free vector SVG & PNG illustrations · 1 shared credit per image or video.
            </p>
          </div>
          <div className="min-w-[200px] sm:text-right">
            <p
              className="text-xs font-medium text-sky-300 font-mono tabular-nums"
              data-testid="image-credits-label"
            >
              {remaining} / {DAILY_CREDIT_LIMIT} credits left
            </p>
            <p className="text-[11px] text-[#98b2d1] mt-0.5">
              Shared with Videos · {formatTimeUntilReset()}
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
            Creates downloadable layered <strong className="text-[#eef6ff]">vector artwork (SVG/PNG)</strong> using the free Gemini text model. Both Images and Videos share <strong className="text-[#eef6ff]">50 daily credits (1 credit each)</strong> and reset tomorrow at 12:00 AM. Actual free Gemini API rate/quota limits also apply; photorealistic models require a paid API key.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
          {/* Prompt form */}
          <form
            onSubmit={handleGenerate}
            className="lg:col-span-5 space-y-5 rounded-2xl border border-sky-400/15 bg-[#0a1428] p-5"
            noValidate
          >
            <div>
              <label
                htmlFor="image-prompt-input"
                className="block text-sm font-medium text-[#eef6ff]"
              >
                Image prompt
              </label>
              <textarea
                id="image-prompt-input"
                rows={4}
                value={prompt}
                onChange={(e) => {
                  setPrompt(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="Describe the artwork in English, Hinglish, or हिन्दी…"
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

            <div>
              <p className="text-xs font-medium text-[#98b2d1] mb-2">Aspect ratio</p>
              <div className="grid grid-cols-4 gap-2">
                {ASPECT_RATIOS.map((ratio) => (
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

            <div>
              <p className="text-xs font-medium text-[#98b2d1] mb-2">Style</p>
              <div className="grid grid-cols-2 gap-2">
                {STYLES.map((item, idx) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => {
                      setStyle(item);
                      setCustomStyle('');
                    }}
                    className={`min-h-[42px] rounded-xl border px-3 py-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      STYLES.length % 2 === 1 && idx === STYLES.length - 1 ? 'col-span-2' : ''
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
              <label htmlFor="image-custom-style" className="sr-only">
                Custom image style
              </label>
              <input
                id="image-custom-style"
                type="text"
                maxLength={64}
                value={customStyle}
                onChange={(e) => setCustomStyle(e.target.value)}
                placeholder="Or type any custom style (e.g., Pixel art, Madhubani, Noir)…"
                className="mt-2.5 min-h-[42px] w-full rounded-xl border border-sky-400/20 bg-[#060d1c] px-3.5 py-2 text-xs text-[#eef6ff] placeholder:text-[#6f89ab] focus:border-sky-400/60 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={isGenerating || remaining <= 0}
              className="min-h-[48px] w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#00b8ff] px-5 py-3 text-sm font-semibold text-[#040812] hover:bg-[#38bdf8] disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Generating artwork…
                </>
              ) : remaining <= 0 ? (
                'Daily credits used · Resets tomorrow'
              ) : (
                'Generate image (1 credit)'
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

          {/* Rendered output & saved gallery */}
          <div className="lg:col-span-7 space-y-5">
            <div className="rounded-2xl border border-sky-400/15 bg-[#0a1428] p-5">
              <div className="flex items-center justify-between gap-3 mb-4">
                <h2 className="font-display text-sm font-semibold text-[#eef6ff] truncate">
                  {activeItem ? activeItem.title : 'Output canvas'}
                </h2>
                <span className="text-xs text-[#98b2d1] font-mono tabular-nums shrink-0 max-w-[55%] truncate text-right">
                  {activeItem
                    ? `${activeItem.aspectRatio} · ${activeItem.style}`
                    : `${aspectRatio} · ${customStyle.trim() || style}`}
                </span>
              </div>

              {isGenerating ? (
                <div className="flex min-h-[280px] flex-col items-center justify-center rounded-xl border border-sky-400/25 bg-[#060d1c] hud-grid p-8 text-center">
                  <Loader2 className="w-8 h-8 text-sky-400 animate-spin" />
                  <p className="mt-3 text-sm text-sky-100">
                    Crafting vector artwork with Gemini…
                  </p>
                </div>
              ) : activeItem ? (
                <div className="space-y-4">
                  <div className="flex items-center justify-center rounded-xl border border-sky-400/20 bg-[#040812] p-3">
                    <img
                      src={svgToDataUrl(activeItem.svg)}
                      alt={activeItem.title}
                      referrerPolicy="no-referrer"
                      className={`max-h-[380px] w-auto rounded-lg object-contain ${
                        activeItem.aspectRatio === '9:16' ? 'max-w-[240px]' : 'w-full'
                      }`}
                    />
                  </div>
                  <p className="text-xs leading-relaxed text-[#98b2d1]">
                    {activeItem.caption}
                  </p>
                  <div className="flex flex-wrap gap-2.5">
                    <button
                      type="button"
                      onClick={() => handleDownloadPng(activeItem)}
                      className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-[#00b8ff] px-4 py-2 text-xs font-semibold text-[#040812] hover:bg-[#38bdf8] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download PNG
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadSvg(activeItem)}
                      className="min-h-[42px] inline-flex items-center gap-2 rounded-xl border border-sky-400/25 bg-[#060d1c] px-4 py-2 text-xs font-medium text-[#eef6ff] hover:border-sky-400/50 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5 text-sky-300" />
                      Download SVG
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex min-h-[280px] flex-col items-center justify-center rounded-xl border border-dashed border-sky-400/30 bg-[#060d1c] hud-grid p-8 text-center">
                  <ImageIcon className="w-9 h-9 text-sky-400/75" />
                  <p className="mt-3 font-display text-sm font-semibold text-[#eef6ff]">
                    Ready to create
                  </p>
                  <p className="mt-1 max-w-sm text-xs leading-relaxed text-[#98b2d1]">
                    Describe your idea in English, Hinglish, or हिन्दी and tap
                    Generate image to create a downloadable vector illustration.
                  </p>
                </div>
              )}
            </div>

            {/* Gallery */}
            <section className="rounded-2xl border border-sky-400/15 bg-[#0a1428] p-5">
              <div className="flex items-center justify-between mb-3">
                <h2 className="font-display text-sm font-semibold text-[#eef6ff]">
                  Your gallery
                </h2>
                <span className="text-xs text-[#98b2d1] font-mono tabular-nums">
                  {gallery.length} saved
                </span>
              </div>

              {gallery.length === 0 ? (
                <p className="py-5 text-center text-sm text-[#98b2d1]">
                  Generated images will be saved here automatically.
                </p>
              ) : (
                <ul className="divide-y divide-sky-400/10" data-testid="image-gallery-list">
                  {gallery.map((item) => (
                    <li
                      key={item.id}
                      className="py-3 first:pt-1 last:pb-1 flex items-center gap-3"
                    >
                      <button
                        type="button"
                        onClick={() => setActiveId(item.id)}
                        className="flex flex-1 min-w-0 items-center gap-3 text-left cursor-pointer"
                      >
                        <img
                          src={svgToDataUrl(item.svg)}
                          alt={item.title}
                          referrerPolicy="no-referrer"
                          className="w-16 h-12 rounded-lg border border-sky-400/20 bg-[#040812] object-cover shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[#eef6ff] truncate">
                            {item.title}
                          </p>
                          <p className="text-xs text-[#98b2d1] truncate">
                            {item.aspectRatio} · {item.style} ·{' '}
                            {formatRelativeTime(item.createdAt)}
                          </p>
                        </div>
                      </button>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleCopy(item.id, item.prompt)}
                          aria-label="Copy prompt"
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
                          onClick={() => onDeleteImage(item.id)}
                          aria-label={`Delete image ${item.title}`}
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
