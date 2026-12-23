import { GoogleGenAI } from '@google/genai';
import {
  buildConversationSteps,
  buildSystemInstruction,
  classifyGeminiError,
  GEMINI_MODEL,
  type ValidatedChatRequest,
} from './chatHelpers.ts';

let cachedClient: GoogleGenAI | null = null;
let cachedKey: string | undefined;

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('MISSING_API_KEY');
  }
  if (!cachedClient || cachedKey !== apiKey) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    cachedKey = apiKey;
  }
  return cachedClient;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function generateJarvisReply(req: ValidatedChatRequest): Promise<{
  reply: string;
  model: string;
  sources: import('./chatHelpers.ts').SourceCitation[];
}> {
  const { extractSourceCitations } = await import('./chatHelpers.ts');
  const ai = getGeminiClient();
  const input = buildConversationSteps(req.history, req.message);
  const systemInstruction = buildSystemInstruction(
    req.languageMode,
    req.deepMode,
    req.callMode
  );

  let lastError: unknown;
  const maxAttempts = 2;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const interaction = await ai.interactions.create({
        model: GEMINI_MODEL,
        input,
        system_instruction: systemInstruction,
        ...(req.useWebSearch ? { tools: [{ type: 'google_search' as const }] } : {}),
        generation_config: {
          thinking_level: req.callMode ? 'low' : req.deepMode ? 'high' : 'medium',
        },
        store: false,
      });

      const reply = interaction.output_text?.trim();
      if (!reply) {
        throw new Error('Gemini returned an empty text response.');
      }

      const sources = req.useWebSearch
        ? extractSourceCitations(interaction.steps)
        : [];

      return {
        reply,
        model: GEMINI_MODEL,
        sources,
      };
    } catch (err) {
      lastError = err;
      const classified = classifyGeminiError(err);
      const shouldRetry =
        attempt < maxAttempts &&
        classified.code !== 'QUOTA_EXHAUSTED' &&
        classified.code !== 'AUTH_ERROR' &&
        classified.code !== 'MODEL_NOT_FOUND' &&
        classified.retryable;

      if (shouldRetry) {
        await delay(550 * attempt);
        continue;
      }
      break;
    }
  }

  throw lastError;
}

export async function generateVectorArtwork(params: {
  prompt: string;
  aspectRatio: import('./mediaHelpers.ts').ImageAspectRatio;
  style: string;
}): Promise<import('./mediaHelpers.ts').GeneratedSvgArtwork> {
  const { RATIO_DIMENSIONS, sanitizeHexColor, sanitizeSvg } = await import(
    './mediaHelpers.ts'
  );
  const ai = getGeminiClient();
  const { width, height } = RATIO_DIMENSIONS[params.aspectRatio];

  const prompt = [
    `Create a polished, high-craft layered vector SVG illustration for: "${params.prompt}".`,
    `Style: ${params.style}.`,
    `Canvas dimensions: viewBox="0 0 ${width} ${height}".`,
    'Design rules:',
    '- If the style mentions "Vector", emphasize crisp geometric shapes, clean flat/layered color blocks, bold silhouettes, and sharp modern edges.',
    '- Use rich linearGradient / radialGradient backgrounds, layered silhouettes, geometric depth, atmospheric lighting, subtle glow/highlights, and crisp composition.',
    '- Include at least 12–25 meaningful SVG shapes (paths, circles, polygons, rects, lines) so the scene looks detailed and intentional.',
    '- Keep pure inline SVG only: no <script>, no <foreignObject>, no <image>, no external URLs, no event handlers, no <style> tags.',
    '- Use clean color harmony that looks great on a dark futuristic app interface.',
    '- Match the language of title and caption to the prompt (Devanagari Hindi, Hinglish, or English).',
  ].join('\n');

  const interaction = await ai.interactions.create({
    model: GEMINI_MODEL,
    input: prompt,
    system_instruction:
      'You are an expert vector illustrator who crafts clean, detailed, self-contained SVG artwork returned strictly in JSON.',
    generation_config: {
      thinking_level: 'medium',
    },
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          title: { type: 'string', description: 'Short artwork title.' },
          caption: { type: 'string', description: 'One-sentence description.' },
          palette: {
            type: 'array',
            items: { type: 'string' },
            description: 'Three 6-digit hex colors: background, primary, accent.',
          },
          svg: {
            type: 'string',
            description: 'Complete self-contained <svg>...</svg> markup.',
          },
        },
        required: ['title', 'caption', 'palette', 'svg'],
      },
    },
    store: false,
  });

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    throw new Error('Gemini returned an empty artwork response.');
  }

  const parsed = JSON.parse(rawText) as Record<string, unknown>;
  const safeSvg = sanitizeSvg(String(parsed.svg ?? ''), params.aspectRatio);
  if (!safeSvg) {
    throw new Error('Could not sanitize the generated SVG artwork.');
  }

  const rawPalette = Array.isArray(parsed.palette) ? parsed.palette : [];
  const palette: [string, string, string] = [
    sanitizeHexColor(rawPalette[0], '#060d1c'),
    sanitizeHexColor(rawPalette[1], '#00b8ff'),
    sanitizeHexColor(rawPalette[2], '#38bdf8'),
  ];

  return {
    title:
      typeof parsed.title === 'string' && parsed.title.trim()
        ? parsed.title.trim().slice(0, 80)
        : 'Vector Artwork',
    caption:
      typeof parsed.caption === 'string' && parsed.caption.trim()
        ? parsed.caption.trim().slice(0, 180)
        : params.prompt,
    aspectRatio: params.aspectRatio,
    style: params.style,
    palette,
    svg: safeSvg,
  };
}

export async function generateVideoStoryboard(params: {
  prompt: string;
  aspectRatio: import('./mediaHelpers.ts').VideoAspectRatio;
  durationSec: number;
  style: string;
  motionStyle: string;
}): Promise<import('./mediaHelpers.ts').GeneratedStoryboard> {
  const { getRecommendedSceneRange, normalizeStoryboardPayload } = await import(
    './mediaHelpers.ts'
  );
  const ai = getGeminiClient();
  const sceneRange = getRecommendedSceneRange(params.durationSec);

  const prompt = [
    `Create a captivating multi-scene animated motion-graphics video storyboard for: "${params.prompt}".`,
    `Visual style: ${params.style}.`,
    `Target duration: ${params.durationSec} seconds, aspect ratio: ${params.aspectRatio}, camera mood: ${params.motionStyle}.`,
    'Design rules:',
    `- Return ${sceneRange.min} to ${sceneRange.max} distinct, cohesive scenes that build a complete story arc fitting the requested duration.`,
    '- Tailor color palette, tone, headings, and captions strongly to the requested visual style (e.g., Vector Art, Anime, Cinematic, Watercolor, Retro Synthwave, Documentary, Minimal Editorial, etc.).',
    '- Keep each heading short (2–5 words) and each caption concise (4–12 words) so it reads beautifully in motion.',
    '- Choose visualMotif per scene from ONLY: orbit, horizon, grid, waves, stars, pulse (vary motifs across consecutive scenes).',
    '- Choose a harmonious 6-digit hex palette (bg, primary, secondary, text) with strong readable contrast between bg and text.',
    '- Match the language of title, summary, headings, and captions to the prompt (Devanagari Hindi, Hinglish, or English).',
  ].join('\n');

  const interaction = await ai.interactions.create({
    model: GEMINI_MODEL,
    input: prompt,
    system_instruction:
      'You are a versatile motion graphics director who adapts storyboards to any visual style and duration up to 60 seconds, returned strictly in JSON.',
    generation_config: {
      thinking_level: params.durationSec >= 30 ? 'medium' : 'low',
    },
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          summary: { type: 'string' },
          palette: {
            type: 'object',
            properties: {
              bg: { type: 'string' },
              primary: { type: 'string' },
              secondary: { type: 'string' },
              text: { type: 'string' },
            },
            required: ['bg', 'primary', 'secondary', 'text'],
          },
          scenes: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                heading: { type: 'string' },
                caption: { type: 'string' },
                visualMotif: {
                  type: 'string',
                  enum: ['orbit', 'horizon', 'grid', 'waves', 'stars', 'pulse'],
                },
              },
              required: ['heading', 'caption', 'visualMotif'],
            },
          },
        },
        required: ['title', 'summary', 'palette', 'scenes'],
      },
    },
    store: false,
  });

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    throw new Error('Gemini returned an empty storyboard response.');
  }

  const parsed: unknown = JSON.parse(rawText);
  return normalizeStoryboardPayload(
    parsed,
    params.aspectRatio,
    params.durationSec,
    params.motionStyle,
    params.style
  );
}
