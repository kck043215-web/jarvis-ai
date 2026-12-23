import { useCallback, useEffect, useRef, useState } from 'react';
import { Download, Pause, Play, RotateCcw } from 'lucide-react';
import type { GeneratedVideoItem, VisualMotif } from '../types/jarvis';

interface StoryboardPlayerProps {
  video: GeneratedVideoItem;
}

function drawMotif(
  ctx: CanvasRenderingContext2D,
  motif: VisualMotif,
  w: number,
  h: number,
  progress: number,
  globalTime: number,
  primary: string,
  secondary: string
) {
  ctx.save();
  const cx = w / 2;
  const cy = h * 0.44;
  const minDim = Math.min(w, h);

  if (motif === 'orbit') {
    for (let i = 1; i <= 4; i += 1) {
      const r = minDim * (0.11 + i * 0.075);
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.strokeStyle = i % 2 === 0 ? primary : secondary;
      ctx.globalAlpha = 0.16 + i * 0.07;
      ctx.lineWidth = i === 2 ? 2.5 : 1.2;
      ctx.stroke();

      const angle = globalTime * (0.6 + i * 0.22) * (i % 2 === 0 ? 1 : -1);
      const px = cx + Math.cos(angle) * r;
      const py = cy + Math.sin(angle) * r;
      ctx.beginPath();
      ctx.arc(px, py, 4 + i * 0.8, 0, Math.PI * 2);
      ctx.fillStyle = secondary;
      ctx.globalAlpha = 0.85;
      ctx.fill();
    }
  } else if (motif === 'pulse') {
    for (let i = 0; i < 4; i += 1) {
      const wave = (progress + i * 0.25) % 1;
      const r = minDim * (0.08 + wave * 0.44);
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.strokeStyle = i % 2 === 0 ? primary : secondary;
      ctx.globalAlpha = (1 - wave) * 0.55;
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(cx, cy, minDim * 0.06, 0, Math.PI * 2);
    ctx.fillStyle = secondary;
    ctx.globalAlpha = 0.85;
    ctx.fill();
  } else if (motif === 'horizon') {
    const horizonY = h * 0.58;
    const sunGrad = ctx.createRadialGradient(cx, horizonY, 8, cx, horizonY, minDim * 0.36);
    sunGrad.addColorStop(0, primary);
    sunGrad.addColorStop(1, 'transparent');
    ctx.fillStyle = sunGrad;
    ctx.globalAlpha = 0.55;
    ctx.fillRect(0, horizonY - minDim * 0.36, w, minDim * 0.36);

    ctx.strokeStyle = secondary;
    ctx.lineWidth = 1.4;
    for (let i = 1; i <= 8; i += 1) {
      const t = (i + (globalTime * 0.9) % 1) / 9;
      const y = horizonY + Math.pow(t, 1.9) * (h - horizonY);
      ctx.globalAlpha = 0.14 + t * 0.4;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    for (let i = -6; i <= 6; i += 1) {
      ctx.globalAlpha = 0.2;
      ctx.beginPath();
      ctx.moveTo(cx + i * (w * 0.03), horizonY);
      ctx.lineTo(cx + i * (w * 0.16), h);
      ctx.stroke();
    }
  } else if (motif === 'waves') {
    for (let band = 0; band < 4; band += 1) {
      ctx.beginPath();
      const baseY = h * (0.34 + band * 0.085);
      for (let x = 0; x <= w; x += 12) {
        const y =
          baseY +
          Math.sin(x * 0.0085 + globalTime * (1.2 + band * 0.25) + band) *
            (minDim * (0.032 + band * 0.008));
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = band % 2 === 0 ? primary : secondary;
      ctx.globalAlpha = 0.24 + band * 0.12;
      ctx.lineWidth = 2.4;
      ctx.stroke();
    }
  } else if (motif === 'grid') {
    const step = Math.round(minDim * 0.09);
    const offset = (globalTime * 22) % step;
    ctx.strokeStyle = primary;
    ctx.lineWidth = 1;
    ctx.globalAlpha = 0.16;
    for (let x = offset; x < w; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = offset; y < h; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    // Sweeping highlight bar
    const sweepY = ((globalTime * 0.25) % 1) * h;
    const g = ctx.createLinearGradient(0, sweepY - 60, 0, sweepY + 20);
    g.addColorStop(0, 'transparent');
    g.addColorStop(0.7, secondary);
    g.addColorStop(1, 'transparent');
    ctx.fillStyle = g;
    ctx.globalAlpha = 0.2;
    ctx.fillRect(0, sweepY - 60, w, 80);
  } else {
    // stars
    for (let i = 0; i < 48; i += 1) {
      const seed = i * 97.31;
      const x = ((Math.sin(seed) * 0.5 + 0.5) * w + globalTime * (8 + (i % 5) * 4)) % w;
      const y = (Math.cos(seed * 1.7) * 0.5 + 0.5) * h;
      const r = 1 + (i % 3) * 1.1;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = i % 3 === 0 ? secondary : '#ffffff';
      ctx.globalAlpha = 0.25 + ((Math.sin(globalTime * 2 + i) + 1) / 2) * 0.55;
      ctx.fill();
    }
  }

  ctx.restore();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let line = words[0];

  for (let i = 1; i < words.length; i += 1) {
    const test = `${line} ${words[i]}`;
    if (ctx.measureText(test).width <= maxWidth) {
      line = test;
    } else {
      lines.push(line);
      line = words[i];
    }
  }
  lines.push(line);
  return lines;
}

export function StoryboardPlayer({ video }: StoryboardPlayerProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef<number | null>(null);
  const startRef = useRef<number>(0);
  const elapsedRef = useRef<number>(0);

  const [isPlaying, setIsPlaying] = useState(true);
  const [progress, setProgress] = useState(0);
  const [isExporting, setIsExporting] = useState(false);
  const [exportPercent, setExportPercent] = useState(0);
  const [exportNote, setExportNote] = useState<string | null>(null);

  const width = video.aspectRatio === '9:16' ? 540 : 960;
  const height = video.aspectRatio === '9:16' ? 960 : 540;
  const totalSec = Math.max(2, video.durationSec);

  const renderFrame = useCallback(
    (timeSec: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const clamped = ((timeSec % totalSec) + totalSec) % totalSec;
      const sceneCount = Math.max(1, video.scenes.length);
      const sceneLen = totalSec / sceneCount;
      const sceneIdx = Math.min(sceneCount - 1, Math.floor(clamped / sceneLen));
      const sceneLocal = (clamped - sceneIdx * sceneLen) / sceneLen;
      const scene = video.scenes[sceneIdx];

      // Background gradient
      const bgGrad = ctx.createLinearGradient(0, 0, width, height);
      bgGrad.addColorStop(0, video.palette.bg);
      bgGrad.addColorStop(1, '#040812');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      // Ambient corner glow
      const glow = ctx.createRadialGradient(
        width * 0.5,
        height * 0.42,
        10,
        width * 0.5,
        height * 0.42,
        Math.max(width, height) * 0.55
      );
      glow.addColorStop(0, `${video.palette.primary}33`);
      glow.addColorStop(1, 'transparent');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, height);

      // Scene motif animation
      drawMotif(
        ctx,
        scene.visualMotif,
        width,
        height,
        sceneLocal,
        timeSec,
        video.palette.primary,
        video.palette.secondary
      );

      // Smooth fade in/out for text
      const alpha =
        sceneLocal < 0.14
          ? sceneLocal / 0.14
          : sceneLocal > 0.86
            ? (1 - sceneLocal) / 0.14
            : 1;

      const yOffset = (1 - Math.min(1, sceneLocal / 0.18)) * 18;

      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(4, 8, 18, 0.9)';
      ctx.shadowBlur = 16;
      ctx.shadowOffsetY = 2;

      // Scene index label (properly zero-padded for 10+ scene 1-minute clips)
      ctx.font = `600 ${Math.round(Math.min(width, height) * 0.026)}px "JetBrains Mono", monospace`;
      ctx.fillStyle = video.palette.secondary;
      ctx.fillText(
        `${String(sceneIdx + 1).padStart(2, '0')} / ${String(sceneCount).padStart(2, '0')}`,
        width / 2,
        height * 0.31 + yOffset
      );

      // Heading
      ctx.font = `700 ${Math.round(Math.min(width, height) * 0.072)}px "Chakra Petch", "Plus Jakarta Sans", "Noto Sans Devanagari", sans-serif`;
      ctx.fillStyle = video.palette.text;
      const headingLines = wrapText(ctx, scene.heading, width * 0.82);
      const headingStep = Math.round(Math.min(width, height) * 0.084);
      let cursorY = height * 0.48 - ((headingLines.length - 1) * headingStep) / 2 + yOffset;
      for (const line of headingLines) {
        ctx.fillText(line, width / 2, cursorY);
        cursorY += headingStep;
      }

      // Caption
      if (scene.caption) {
        ctx.font = `500 ${Math.round(Math.min(width, height) * 0.036)}px "Plus Jakarta Sans", "Noto Sans Devanagari", sans-serif`;
        ctx.fillStyle = `${video.palette.text}dd`;
        const captionLines = wrapText(ctx, scene.caption, width * 0.78);
        const capStep = Math.round(Math.min(width, height) * 0.048);
        let capY = cursorY + 14;
        for (const line of captionLines) {
          ctx.fillText(line, width / 2, capY);
          capY += capStep;
        }
      }
      ctx.restore();

      // Subtle watermark title top-left
      ctx.save();
      ctx.font = `600 ${Math.round(Math.min(width, height) * 0.024)}px "Chakra Petch", sans-serif`;
      ctx.fillStyle = `${video.palette.text}70`;
      ctx.textAlign = 'left';
      ctx.fillText(video.title.slice(0, 36), 24, 30);
      ctx.restore();

      // Bottom progress bar
      ctx.fillStyle = `${video.palette.text}22`;
      ctx.fillRect(0, height - 5, width, 5);
      ctx.fillStyle = video.palette.primary;
      ctx.fillRect(0, height - 5, (clamped / totalSec) * width, 5);
    },
    [height, totalSec, video, width]
  );

  useEffect(() => {
    elapsedRef.current = 0;
    startRef.current = performance.now();
    setProgress(0);
    setIsPlaying(true);
    setExportNote(null);
    renderFrame(0);
  }, [renderFrame, video.id]);

  useEffect(() => {
    if (!isPlaying || isExporting) {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      return;
    }

    startRef.current = performance.now() - elapsedRef.current * 1000;
    let lastShownSec = Math.round(elapsedRef.current);
    const tick = (now: number) => {
      const elapsed = (now - startRef.current) / 1000;
      elapsedRef.current = elapsed % totalSec;
      renderFrame(elapsedRef.current);
      const nextShownSec = Math.round(elapsedRef.current);
      if (nextShownSec !== lastShownSec) {
        lastShownSec = nextShownSec;
        setProgress(elapsedRef.current / totalSec);
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);

    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [isExporting, isPlaying, renderFrame, totalSec]);

  const handleRestart = () => {
    elapsedRef.current = 0;
    startRef.current = performance.now();
    setProgress(0);
    renderFrame(0);
    setIsPlaying(true);
  };

  const handleExportWebm = async () => {
    const canvas = canvasRef.current;
    if (!canvas || typeof MediaRecorder === 'undefined' || !canvas.captureStream) {
      setExportNote('WebM export is not supported in this browser. Try Chrome or Edge.');
      return;
    }

    setExportNote(null);
    setExportPercent(0);
    setIsExporting(true);
    setIsPlaying(false);

    try {
      const fps = totalSec >= 30 ? 15 : 24;
      const stream = canvas.captureStream(fps);
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : 'video/webm';
      const recorder = new MediaRecorder(stream, { mimeType });
      const chunks: BlobPart[] = [];

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunks.push(event.data);
      };

      const finished = new Promise<Blob>((resolve) => {
        recorder.onstop = () => resolve(new Blob(chunks, { type: 'video/webm' }));
      });

      recorder.start();
      const totalFrames = Math.ceil(totalSec * fps);
      let lastPct = -1;
      for (let i = 0; i <= totalFrames; i += 1) {
        const t = (i / totalFrames) * totalSec;
        renderFrame(t);
        const pct = Math.round((i / totalFrames) * 100);
        if (pct !== lastPct && (pct % 5 === 0 || i === totalFrames)) {
          lastPct = pct;
          setExportPercent(pct);
          setProgress(i / totalFrames);
        }
        // Pace frames cleanly so MediaRecorder encodes accurate duration
        await new Promise((resolve) => setTimeout(resolve, 1000 / fps));
      }
      recorder.stop();
      const blob = await finished;

      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `${video.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'jarvis-video'}.webm`;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      setExportNote('Video exported as .webm file.');
    } catch {
      setExportNote('Unable to export video right now. Please try again.');
    } finally {
      setIsExporting(false);
      setIsPlaying(true);
    }
  };

  return (
    <div className="space-y-3">
      <div
        className={`mx-auto overflow-hidden rounded-xl border border-sky-400/25 bg-[#040812] ${
          video.aspectRatio === '9:16' ? 'max-w-[270px]' : 'w-full'
        }`}
      >
        <canvas
          ref={canvasRef}
          width={width}
          height={height}
          className="block w-full h-auto"
          data-testid="storyboard-canvas"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsPlaying((prev) => !prev)}
            disabled={isExporting}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-sky-400/25 bg-[#060d1c] px-3.5 py-2 text-xs font-medium text-[#eef6ff] hover:border-sky-400/50 disabled:opacity-40 transition-colors cursor-pointer"
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {isPlaying ? 'Pause' : 'Play'}
          </button>
          <button
            type="button"
            onClick={handleRestart}
            disabled={isExporting}
            aria-label="Restart video playback"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-sky-400/20 bg-[#060d1c] text-[#98b2d1] hover:text-[#eef6ff] disabled:opacity-40 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <span className="font-mono tabular-nums text-[11px] text-[#98b2d1]">
            {Math.round(progress * totalSec)}s / {totalSec}s
          </span>
        </div>

        <button
          type="button"
          onClick={handleExportWebm}
          disabled={isExporting}
          className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#00b8ff] px-3.5 py-2 text-xs font-semibold text-[#040812] hover:bg-[#38bdf8] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          {isExporting ? `Exporting ${exportPercent}%…` : 'Download .webm'}
        </button>
      </div>

      {exportNote && (
        <p className="text-xs text-sky-300" role="status">
          {exportNote}
        </p>
      )}
    </div>
  );
}
