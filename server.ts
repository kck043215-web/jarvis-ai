import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  classifyGeminiError,
  GEMINI_MODEL,
  validateChatRequest,
} from './server/chatHelpers.ts';
import {
  generateJarvisReply,
  generateVectorArtwork,
  generateVideoStoryboard,
  isGeminiConfigured,
} from './server/gemini.ts';
import {
  normalizeMediaImageRequest,
  normalizeMediaVideoRequest,
} from './server/mediaHelpers.ts';
import {
  consumeCredit,
  createFreshCredits,
  DAILY_CREDIT_LIMIT,
  type DailyCreditsState,
  getRemainingCredits,
  normalizeCredits,
} from './src/utils/dailyCredits.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

// Lightweight per-IP sliding window limiter to protect Gemini quota
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 25;
const ipBuckets = new Map<string, number[]>();

// Per-IP daily shared free credit tracker (automatically resets on new calendar day)
const ipDailyCredits = new Map<string, DailyCreditsState>();

function getIpCredits(ip: string): DailyCreditsState {
  const existing = ipDailyCredits.get(ip);
  const normalized = normalizeCredits(existing ?? createFreshCredits());
  ipDailyCredits.set(ip, normalized);
  return normalized;
}

function serializeCredits(state: DailyCreditsState) {
  return {
    date: state.date,
    used: state.used,
    limit: DAILY_CREDIT_LIMIT,
    remaining: getRemainingCredits(state),
  };
}

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const timestamps = ipBuckets.get(ip) ?? [];
  const fresh = timestamps.filter((t) => now - t < RATE_WINDOW_MS);
  if (fresh.length >= RATE_MAX_REQUESTS) {
    ipBuckets.set(ip, fresh);
    return false;
  }
  fresh.push(now);
  ipBuckets.set(ip, fresh);
  // Periodic pruning if map grows large
  if (ipBuckets.size > 500) {
    for (const [key, list] of ipBuckets.entries()) {
      const kept = list.filter((t) => now - t < RATE_WINDOW_MS);
      if (kept.length === 0) ipBuckets.delete(key);
      else ipBuckets.set(key, kept);
    }
  }
  return true;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use(express.json({ limit: '128kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      geminiConfigured: isGeminiConfigured(),
      model: GEMINI_MODEL,
    });
  });

  app.get('/api/credits', (req: Request, res: Response) => {
    const clientIp = req.ip || 'unknown';
    res.json(serializeCredits(getIpCredits(clientIp)));
  });

  app.post('/api/media/image', async (req: Request, res: Response) => {
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(clientIp)) {
      res.status(429).json({
        code: 'RATE_LIMITED',
        error: 'Too many requests in a short time. Please wait a few seconds.',
      });
      return;
    }

    const validation = normalizeMediaImageRequest(req.body);
    if (!validation.ok) {
      res.status(400).json({ code: 'INVALID_INPUT', error: validation.error });
      return;
    }

    if (!isGeminiConfigured()) {
      res.status(503).json({
        code: 'MISSING_API_KEY',
        error: 'Gemini API key is not configured yet. Please check Settings > Secrets.',
      });
      return;
    }

    const currentCredits = getIpCredits(clientIp);
    const remaining = getRemainingCredits(currentCredits);
    if (remaining <= 0) {
      res.status(429).json({
        code: 'DAILY_CREDITS_EXHAUSTED',
        error: `Daily shared free credits reached (${DAILY_CREDIT_LIMIT}/${DAILY_CREDIT_LIMIT}). Credits reset automatically tomorrow at 12:00 AM.`,
        credits: serializeCredits(currentCredits),
      });
      return;
    }

    try {
      const artwork = await generateVectorArtwork(validation.value);
      const consumed = consumeCredit(currentCredits);
      ipDailyCredits.set(clientIp, consumed.next);
      res.json({
        artwork,
        credits: serializeCredits(consumed.next),
        model: GEMINI_MODEL,
      });
    } catch (error) {
      const classified = classifyGeminiError(error);
      console.error('[api/media/image] Failed:', {
        code: classified.code,
        status: classified.status,
      });
      res.status(classified.status).json({
        code: classified.code,
        error: classified.message,
      });
    }
  });

  app.post('/api/media/video', async (req: Request, res: Response) => {
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(clientIp)) {
      res.status(429).json({
        code: 'RATE_LIMITED',
        error: 'Too many requests in a short time. Please wait a few seconds.',
      });
      return;
    }

    const validation = normalizeMediaVideoRequest(req.body);
    if (!validation.ok) {
      res.status(400).json({ code: 'INVALID_INPUT', error: validation.error });
      return;
    }

    if (!isGeminiConfigured()) {
      res.status(503).json({
        code: 'MISSING_API_KEY',
        error: 'Gemini API key is not configured yet. Please check Settings > Secrets.',
      });
      return;
    }

    const currentCredits = getIpCredits(clientIp);
    const remaining = getRemainingCredits(currentCredits);
    if (remaining <= 0) {
      res.status(429).json({
        code: 'DAILY_CREDITS_EXHAUSTED',
        error: `Daily shared free credits reached (${DAILY_CREDIT_LIMIT}/${DAILY_CREDIT_LIMIT}). Credits reset automatically tomorrow at 12:00 AM.`,
        credits: serializeCredits(currentCredits),
      });
      return;
    }

    try {
      const storyboard = await generateVideoStoryboard(validation.value);
      const consumed = consumeCredit(currentCredits);
      ipDailyCredits.set(clientIp, consumed.next);
      res.json({
        storyboard,
        credits: serializeCredits(consumed.next),
        model: GEMINI_MODEL,
      });
    } catch (error) {
      const classified = classifyGeminiError(error);
      console.error('[api/media/video] Failed:', {
        code: classified.code,
        status: classified.status,
      });
      res.status(classified.status).json({
        code: classified.code,
        error: classified.message,
      });
    }
  });

  app.post('/api/chat', async (req: Request, res: Response) => {
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(clientIp)) {
      res.status(429).json({
        code: 'RATE_LIMITED',
        error: 'Too many requests in a short time. Please wait a few seconds and try again.',
        retryable: true,
      });
      return;
    }

    const validation = validateChatRequest(req.body);
    if (!validation.ok) {
      res.status(400).json({
        code: 'INVALID_INPUT',
        error: validation.error,
        retryable: false,
      });
      return;
    }

    if (!isGeminiConfigured()) {
      res.status(503).json({
        code: 'MISSING_API_KEY',
        error:
          'Gemini API key is not configured on the server yet. Please check Settings > Secrets in AI Studio.',
        retryable: false,
      });
      return;
    }

    try {
      const result = await generateJarvisReply(validation.value);
      res.json({
        reply: result.reply,
        model: result.model,
        sources: result.sources,
      });
    } catch (error) {
      const classified = classifyGeminiError(error);
      console.error('[api/chat] Gemini request failed:', {
        code: classified.code,
        status: classified.status,
      });
      res.status(classified.status).json({
        code: classified.code,
        error: classified.message,
        retryable: classified.retryable,
      });
    }
  });

  // Catch invalid JSON payloads cleanly
  app.use((err: Error, _req: Request, res: Response, next: NextFunction) => {
    if (err && 'status' in err && Number((err as { status?: number }).status) === 400) {
      res.status(400).json({
        code: 'INVALID_INPUT',
        error: 'Malformed JSON request body.',
        retryable: false,
      });
      return;
    }
    next(err);
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API route not found.' });
        return;
      }
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `[JARVIS server] Listening on http://0.0.0.0:${PORT} (${IS_PROD ? 'production' : 'development'})`
    );
  });
}

startServer().catch((err) => {
  console.error('[JARVIS server] Failed to start:', err);
  process.exit(1);
});
