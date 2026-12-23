export const DAILY_CREDIT_LIMIT = 50;

export interface DailyCreditsState {
  date: string;
  used: number;
}

export function getTodayKey(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function createFreshCredits(now: Date = new Date()): DailyCreditsState {
  return {
    date: getTodayKey(now),
    used: 0,
  };
}

export function normalizeCredits(
  raw: unknown,
  now: Date = new Date()
): DailyCreditsState {
  const today = getTodayKey(now);
  if (!raw || typeof raw !== 'object') {
    return createFreshCredits(now);
  }
  const obj = raw as Record<string, unknown>;
  if (obj.date !== today) {
    // New calendar day — automatically reset daily credits
    return createFreshCredits(now);
  }

  let rawUsed = 0;
  if (typeof obj.used === 'number' && Number.isFinite(obj.used)) {
    rawUsed = obj.used;
  } else {
    // Migrate older split imageUsed/videoUsed records from the same day
    const legacyImage =
      typeof obj.imageUsed === 'number' && Number.isFinite(obj.imageUsed)
        ? Math.max(0, Math.floor(obj.imageUsed))
        : 0;
    const legacyVideo =
      typeof obj.videoUsed === 'number' && Number.isFinite(obj.videoUsed)
        ? Math.max(0, Math.floor(obj.videoUsed))
        : 0;
    rawUsed = legacyImage + legacyVideo;
  }

  return {
    date: today,
    used: Math.min(DAILY_CREDIT_LIMIT, Math.max(0, Math.floor(rawUsed))),
  };
}

export function getRemainingCredits(
  state: DailyCreditsState,
  now: Date = new Date()
): number {
  const normalized = normalizeCredits(state, now);
  return Math.max(0, DAILY_CREDIT_LIMIT - normalized.used);
}

export function consumeCredit(
  state: DailyCreditsState,
  now: Date = new Date()
): { ok: boolean; next: DailyCreditsState; remaining: number } {
  const normalized = normalizeCredits(state, now);

  if (normalized.used >= DAILY_CREDIT_LIMIT) {
    return {
      ok: false,
      next: normalized,
      remaining: 0,
    };
  }

  const next: DailyCreditsState = {
    date: normalized.date,
    used: normalized.used + 1,
  };

  return {
    ok: true,
    next,
    remaining: Math.max(0, DAILY_CREDIT_LIMIT - next.used),
  };
}

export function formatTimeUntilReset(now: Date = new Date()): string {
  const nextMidnight = new Date(now);
  nextMidnight.setHours(24, 0, 0, 0);
  const diffMs = Math.max(0, nextMidnight.getTime() - now.getTime());
  const totalMinutes = Math.ceil(diffMs / 60_000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours <= 0) return `Resets in ${minutes}m`;
  if (minutes === 0) return `Resets in ${hours}h`;
  return `Resets in ${hours}h ${minutes}m`;
}
