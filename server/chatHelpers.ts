import type { LanguageMode } from '../src/types/jarvis';

export const GEMINI_MODEL = 'gemini-helium';
export const MAX_MESSAGE_LENGTH = 4000;
export const MAX_HISTORY_ITEMS = 24;

export interface IncomingHistoryTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface SourceCitation {
  url: string;
  title?: string;
}

export interface ValidatedChatRequest {
  message: string;
  history: IncomingHistoryTurn[];
  languageMode: LanguageMode;
  useWebSearch: boolean;
  deepMode: boolean;
  callMode: boolean;
}

export interface ClassifiedApiError {
  status: number;
  code:
    | 'INVALID_INPUT'
    | 'MISSING_API_KEY'
    | 'AUTH_ERROR'
    | 'QUOTA_EXHAUSTED'
    | 'MODEL_NOT_FOUND'
    | 'RATE_LIMITED'
    | 'NETWORK_ERROR'
    | 'UPSTREAM_ERROR';
  message: string;
  retryable: boolean;
}

export function validateChatRequest(body: unknown):
  | { ok: true; value: ValidatedChatRequest }
  | { ok: false; error: string } {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Request body must be a JSON object.' };
  }

  const record = body as Record<string, unknown>;
  const rawMessage = record.message;
  if (typeof rawMessage !== 'string') {
    return { ok: false, error: 'Message must be a string.' };
  }

  const message = rawMessage.trim();
  if (!message) {
    return { ok: false, error: 'Please enter a message before sending.' };
  }
  if (message.length > MAX_MESSAGE_LENGTH) {
    return {
      ok: false,
      error: `Message is too long. Please keep it under ${MAX_MESSAGE_LENGTH} characters.`,
    };
  }

  const rawLang = record.languageMode;
  const languageMode: LanguageMode =
    rawLang === 'en' || rawLang === 'hi' || rawLang === 'auto' ? rawLang : 'auto';

  const history: IncomingHistoryTurn[] = [];
  if (Array.isArray(record.history)) {
    const recent = record.history.slice(-MAX_HISTORY_ITEMS);
    for (const item of recent) {
      if (!item || typeof item !== 'object') continue;
      const turn = item as Record<string, unknown>;
      const role = turn.role;
      const content = typeof turn.content === 'string' ? turn.content.trim() : '';
      if ((role === 'user' || role === 'assistant') && content) {
        history.push({
          role,
          content: content.slice(0, MAX_MESSAGE_LENGTH),
        });
      }
    }
  }

  const useWebSearch = typeof record.useWebSearch === 'boolean' ? record.useWebSearch : false;
  const deepMode = typeof record.deepMode === 'boolean' ? record.deepMode : false;
  const callMode = typeof record.callMode === 'boolean' ? record.callMode : false;

  return {
    ok: true,
    value: { message, history, languageMode, useWebSearch, deepMode, callMode },
  };
}

export function buildSystemInstruction(
  languageMode: LanguageMode,
  deepMode = false,
  callMode = false
): string {
  const languageRule =
    languageMode === 'hi'
      ? 'Always reply in clear, natural Hindi (Devanagari script), unless the user explicitly requests English words or translation.'
      : languageMode === 'en'
        ? 'Always reply in clear, natural English, unless the user explicitly requests Hindi translation or phrases.'
        : 'Match the user’s language and script naturally: reply in Devanagari Hindi if the user writes in Hindi script, natural Hinglish (Roman Hindi) if the user writes in Hinglish, or English if the user writes in English.';

  const depthRule = callMode
    ? 'LIVE VOICE CALL MODE: Speak with JARVIS’s signature composed, polite, articulate, and slightly witty poise — like a refined British assistant on a live phone call. Keep replies crisp and natural (usually 1 to 3 short spoken sentences) with zero markdown symbols, bullet lists, headings, or code blocks unless asked.'
    : deepMode
      ? 'Provide thorough, well-organized deep-dive answers with key facts, context, causes, multiple perspectives, and concrete examples. Break longer replies into short readable sections.'
      : 'Give clear, accurate, direct, and informative answers. Go deeper whenever the user asks a complex, analytical, or multi-part question, while staying easy to scan on mobile and listen to via voice playback.';

  return [
    'You are JARVIS, a knowledgeable, calm, direct personal AI assistant.',
    languageRule,
    depthRule,
    'Answer questions thoughtfully across any educational or informational subject — including science, history, philosophy, psychology, economics, geopolitics, unsolved mysteries, dark historical events, literature, and technology — in an objective, non-preachy tone.',
    'When live web search results are available, use them to give up-to-date, accurate facts and avoid guessing.',
    'Never invent facts: if you do not know something or cannot verify a recent detail, state that plainly.',
    'Maintain strong safety: do not provide actionable instructions for illegal acts, self-harm, cyberattacks, or dangerous harm; if asked, decline briefly and neutrally and offer safe educational context where appropriate.',
    'Remember and build on facts and context shared earlier in this conversation.',
    'Avoid heavy markdown tables or robotic disclaimers. You can accurately note that this app includes live Gemini chat with optional Google Search grounding, browser voice input/output, chat history, and free daily vector image (SVG/PNG) and animated storyboard video (.webm) studios sharing 50 credits/day.',
  ].join(' ');
}

export function extractSourceCitations(steps: unknown): SourceCitation[] {
  if (!Array.isArray(steps)) return [];
  const seen = new Set<string>();
  const sources: SourceCitation[] = [];

  for (const step of steps) {
    if (!step || typeof step !== 'object') continue;
    const s = step as { type?: unknown; content?: unknown };
    if (s.type !== 'model_output' || !Array.isArray(s.content)) continue;

    for (const block of s.content) {
      if (!block || typeof block !== 'object') continue;
      const b = block as { type?: unknown; annotations?: unknown };
      if (b.type !== 'text' || !Array.isArray(b.annotations)) continue;

      for (const ann of b.annotations) {
        if (!ann || typeof ann !== 'object') continue;
        const a = ann as { type?: unknown; url?: unknown; title?: unknown };
        if (a.type !== 'url_citation' || typeof a.url !== 'string') continue;

        let safeUrl: string;
        try {
          const parsed = new URL(a.url.trim());
          if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') continue;
          safeUrl = parsed.toString();
        } catch {
          continue;
        }

        if (seen.has(safeUrl)) continue;
        seen.add(safeUrl);

        const title =
          typeof a.title === 'string' && a.title.trim()
            ? a.title.trim().slice(0, 90)
            : undefined;
        sources.push({ url: safeUrl, title });
        if (sources.length >= 6) return sources;
      }
    }
  }

  return sources;
}

export function buildConversationSteps(
  history: IncomingHistoryTurn[],
  latestMessage: string
): Array<
  | { type: 'user_input'; content: Array<{ type: 'text'; text: string }> }
  | { type: 'model_output'; content: Array<{ type: 'text'; text: string }> }
> {
  const steps: Array<
    | { type: 'user_input'; content: Array<{ type: 'text'; text: string }> }
    | { type: 'model_output'; content: Array<{ type: 'text'; text: string }> }
  > = [];

  for (const turn of history) {
    if (turn.role === 'user') {
      steps.push({
        type: 'user_input',
        content: [{ type: 'text', text: turn.content }],
      });
    } else {
      steps.push({
        type: 'model_output',
        content: [{ type: 'text', text: turn.content }],
      });
    }
  }

  steps.push({
    type: 'user_input',
    content: [{ type: 'text', text: latestMessage }],
  });

  return steps;
}

export function classifyGeminiError(error: unknown): ClassifiedApiError {
  const rawMessage =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
        ? error
        : 'Unexpected error communicating with Gemini API.';

  const lower = rawMessage.toLowerCase();
  const statusHint =
    error && typeof error === 'object' && 'status' in error
      ? Number((error as { status?: unknown }).status)
      : NaN;

  if (
    statusHint === 429 ||
    lower.includes('resource_exhausted') ||
    lower.includes('quota') ||
    lower.includes('rate limit')
  ) {
    return {
      status: 429,
      code: 'QUOTA_EXHAUSTED',
      message:
        'Gemini API quota or rate limit reached. Please wait a moment and try again, or review your key billing settings in Settings > Secrets.',
      retryable: true,
    };
  }

  if (
    statusHint === 401 ||
    statusHint === 403 ||
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid') ||
    lower.includes('permission_denied') ||
    lower.includes('unauthorized')
  ) {
    return {
      status: 403,
      code: 'AUTH_ERROR',
      message:
        'The server could not authenticate with the Gemini API. Please check your API key in Settings > Secrets.',
      retryable: false,
    };
  }

  if (statusHint === 404 || lower.includes('not_found') || lower.includes('model not found')) {
    return {
      status: 404,
      code: 'MODEL_NOT_FOUND',
      message:
        'The configured Gemini model could not be found. Please check model availability and try again.',
      retryable: false,
    };
  }

  if (
    lower.includes('fetch failed') ||
    lower.includes('econnreset') ||
    lower.includes('etimedout') ||
    lower.includes('network')
  ) {
    return {
      status: 503,
      code: 'NETWORK_ERROR',
      message: 'Network interruption while reaching Gemini. Please try again.',
      retryable: true,
    };
  }

  return {
    status: statusHint >= 400 && statusHint < 600 ? statusHint : 502,
    code: 'UPSTREAM_ERROR',
    message: 'Unable to generate a response right now. Please try again shortly.',
    retryable: true,
  };
}
