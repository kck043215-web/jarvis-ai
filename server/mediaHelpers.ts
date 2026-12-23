export type ImageAspectRatio = '1:1' | '16:9' | '9:16' | '4:3';
export type VideoAspectRatio = '16:9' | '9:16';
export type VisualMotif = 'orbit' | 'horizon' | 'grid' | 'waves' | 'stars' | 'pulse';

export interface GeneratedSvgArtwork {
  title: string;
  caption: string;
  aspectRatio: ImageAspectRatio;
  style: string;
  palette: [string, string, string];
  svg: string;
}

export interface StoryboardScene {
  heading: string;
  caption: string;
  visualMotif: VisualMotif;
  durationSec: number;
}

export interface GeneratedStoryboard {
  title: string;
  summary: string;
  aspectRatio: VideoAspectRatio;
  durationSec: number;
  style: string;
  motionStyle: string;
  palette: {
    bg: string;
    primary: string;
    secondary: string;
    text: string;
  };
  scenes: StoryboardScene[];
}

export const ALLOWED_VIDEO_DURATIONS = [6, 15, 30, 60] as const;

export const RATIO_DIMENSIONS: Record<ImageAspectRatio, { width: number; height: number }> = {
  '1:1': { width: 640, height: 640 },
  '16:9': { width: 960, height: 540 },
  '9:16': { width: 540, height: 960 },
  '4:3': { width: 800, height: 600 },
};

const VALID_MOTIFS: VisualMotif[] = [
  'orbit',
  'horizon',
  'grid',
  'waves',
  'stars',
  'pulse',
];

export function sanitizeHexColor(value: unknown, fallback: string): string {
  if (typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value.trim())) {
    return value.trim();
  }
  return fallback;
}

export function sanitizeSvg(rawSvg: string, aspectRatio: ImageAspectRatio): string | null {
  if (typeof rawSvg !== 'string') return null;
  const trimmed = rawSvg.trim();
  if (!trimmed.toLowerCase().includes('<svg')) return null;

  const { width, height } = RATIO_DIMENSIONS[aspectRatio];

  // Extract first <svg ...>...</svg> block if wrapped in prose
  const match = trimmed.match(/<svg[\s\S]*?<\/svg>/i);
  if (!match) return null;

  let svg = match[0];

  // Remove dangerous elements completely
  svg = svg
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, '')
    .replace(/<object[\s\S]*?<\/object>/gi, '')
    .replace(/<embed[^>]*\/?>/gi, '')
    .replace(/<image[^>]*\/?>/gi, '')
    .replace(/<image[\s\S]*?<\/image>/gi, '')
    .replace(/<link[^>]*\/?>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '');

  // Remove inline event handlers (onload, onclick, etc.)
  svg = svg.replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');

  // Remove external href / xlink:href (allow internal #fragment refs for gradients/clips)
  svg = svg.replace(
    /\s+(?:xlink:)?href\s*=\s*(?:"(?!#)[^"]*"|'(?!#)[^']*'|[^#\s>][^\s>]*)/gi,
    ''
  );

  // Strip javascript: or external url(...) references inside style/attributes
  svg = svg.replace(/javascript\s*:/gi, '');
  svg = svg.replace(/url\(\s*['"]?(?!#)[^)]+\)/gi, 'none');

  // Ensure xmlns and normalized viewBox/dimensions on root <svg> tag
  svg = svg.replace(/<svg\b([^>]*)>/i, (_full, attrs: string) => {
    const cleanedAttrs = attrs
      .replace(/\s+(?:width|height|viewBox)\s*=\s*(?:"[^"]*"|'[^']*')/gi, '')
      .replace(/\s+xmlns\s*=\s*(?:"[^"]*"|'[^']*')/gi, '');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}"${cleanedAttrs}>`;
  });

  if (svg.length > 60_000) {
    return null;
  }

  return svg;
}

export function normalizeMediaImageRequest(body: unknown):
  | {
      ok: true;
      value: { prompt: string; aspectRatio: ImageAspectRatio; style: string };
    }
  | { ok: false; error: string } {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Request body must be a JSON object.' };
  }
  const obj = body as Record<string, unknown>;
  const prompt = typeof obj.prompt === 'string' ? obj.prompt.trim() : '';
  if (prompt.length < 4) {
    return { ok: false, error: 'Please describe the artwork in at least 4 characters.' };
  }
  if (prompt.length > 500) {
    return { ok: false, error: 'Prompt must be 500 characters or fewer.' };
  }
  const rawRatio = obj.aspectRatio;
  const aspectRatio: ImageAspectRatio =
    rawRatio === '1:1' ||
    rawRatio === '16:9' ||
    rawRatio === '9:16' ||
    rawRatio === '4:3'
      ? rawRatio
      : '16:9';
  const style =
    typeof obj.style === 'string' && obj.style.trim()
      ? obj.style.trim().slice(0, 64)
      : 'Concept Art';
  return { ok: true, value: { prompt, aspectRatio, style } };
}

export function normalizeMediaVideoRequest(body: unknown):
  | {
      ok: true;
      value: {
        prompt: string;
        aspectRatio: VideoAspectRatio;
        durationSec: number;
        style: string;
        motionStyle: string;
      };
    }
  | { ok: false; error: string } {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Request body must be a JSON object.' };
  }
  const obj = body as Record<string, unknown>;
  const prompt = typeof obj.prompt === 'string' ? obj.prompt.trim() : '';
  if (prompt.length < 4) {
    return { ok: false, error: 'Please describe the video idea in at least 4 characters.' };
  }
  if (prompt.length > 500) {
    return { ok: false, error: 'Prompt must be 500 characters or fewer.' };
  }
  const aspectRatio: VideoAspectRatio = obj.aspectRatio === '9:16' ? '9:16' : '16:9';
  const rawDur =
    typeof obj.duration === 'string'
      ? parseInt(obj.duration, 10)
      : Number(obj.duration);
  const clampedDur = Number.isFinite(rawDur)
    ? Math.min(60, Math.max(4, Math.round(rawDur)))
    : 6;
  const durationSec = ALLOWED_VIDEO_DURATIONS.includes(
    clampedDur as (typeof ALLOWED_VIDEO_DURATIONS)[number]
  )
    ? clampedDur
    : clampedDur >= 45
      ? 60
      : clampedDur >= 22
        ? 30
        : clampedDur >= 10
          ? 15
          : 6;
  const style =
    typeof obj.style === 'string' && obj.style.trim()
      ? obj.style.trim().slice(0, 64)
      : 'Sci-Fi HUD';
  const motionStyle =
    typeof obj.motion === 'string' && obj.motion.trim()
      ? obj.motion.trim().slice(0, 48)
      : 'Slow orbit';

  return { ok: true, value: { prompt, aspectRatio, durationSec, style, motionStyle } };
}

export function getRecommendedSceneRange(durationSec: number): { min: number; max: number } {
  if (durationSec >= 55) return { min: 8, max: 12 };
  if (durationSec >= 25) return { min: 6, max: 8 };
  if (durationSec >= 12) return { min: 4, max: 6 };
  return { min: 3, max: 4 };
}

export function normalizeStoryboardPayload(
  raw: unknown,
  aspectRatio: VideoAspectRatio,
  targetDurationSec: number,
  motionStyle: string,
  style = 'Sci-Fi HUD'
): GeneratedStoryboard {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const rawPalette = (obj.palette && typeof obj.palette === 'object'
    ? obj.palette
    : {}) as Record<string, unknown>;

  const title =
    typeof obj.title === 'string' && obj.title.trim()
      ? obj.title.trim().slice(0, 80)
      : 'Motion Storyboard';
  const summary =
    typeof obj.summary === 'string' && obj.summary.trim()
      ? obj.summary.trim().slice(0, 180)
      : 'Generated kinetic storyboard video.';

  const palette = {
    bg: sanitizeHexColor(rawPalette.bg, '#060d1c'),
    primary: sanitizeHexColor(rawPalette.primary, '#00b8ff'),
    secondary: sanitizeHexColor(rawPalette.secondary, '#38bdf8'),
    text: sanitizeHexColor(rawPalette.text, '#eef6ff'),
  };

  const rawScenes = Array.isArray(obj.scenes) ? obj.scenes : [];
  const parsedScenes: StoryboardScene[] = rawScenes
    .slice(0, 12)
    .map((item, idx) => {
      const s = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
      const motif = VALID_MOTIFS.includes(s.visualMotif as VisualMotif)
        ? (s.visualMotif as VisualMotif)
        : VALID_MOTIFS[idx % VALID_MOTIFS.length];
      return {
        heading:
          typeof s.heading === 'string' && s.heading.trim()
            ? s.heading.trim().slice(0, 64)
            : `Scene ${idx + 1}`,
        caption:
          typeof s.caption === 'string' && s.caption.trim()
            ? s.caption.trim().slice(0, 140)
            : '',
        visualMotif: motif,
        durationSec: 2,
      };
    })
    .filter((s) => s.heading.length > 0);

  const scenes: StoryboardScene[] =
    parsedScenes.length >= 2
      ? parsedScenes
      : [
          {
            heading: title,
            caption: summary,
            visualMotif: 'orbit',
            durationSec: targetDurationSec / 2,
          },
          {
            heading: 'Closing Frame',
            caption: motionStyle,
            visualMotif: 'pulse',
            durationSec: targetDurationSec / 2,
          },
        ];

  const perScene = Number((targetDurationSec / scenes.length).toFixed(2));
  const balanced = scenes.map((scene) => ({
    ...scene,
    durationSec: perScene,
  }));

  return {
    title,
    summary,
    aspectRatio,
    durationSec: targetDurationSec,
    style: style.trim().slice(0, 64) || 'Sci-Fi HUD',
    motionStyle,
    palette,
    scenes: balanced,
  };
}
