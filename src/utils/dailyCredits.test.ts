import test from 'node:test';
import assert from 'node:assert/strict';
import {
  consumeCredit,
  createFreshCredits,
  DAILY_CREDIT_LIMIT,
  formatTimeUntilReset,
  getRemainingCredits,
  normalizeCredits,
} from './dailyCredits';

test('normalizeCredits resets shared credits automatically on a new calendar day', () => {
  const day1 = new Date(2026, 11, 23, 14, 0, 0);
  const day2 = new Date(2026, 11, 24, 0, 5, 0);

  const exhausted = {
    date: '2026-12-23',
    used: DAILY_CREDIT_LIMIT,
  };

  assert.equal(getRemainingCredits(exhausted, day1), 0);

  const reset = normalizeCredits(exhausted, day2);
  assert.equal(reset.date, '2026-12-24');
  assert.equal(reset.used, 0);
  assert.equal(getRemainingCredits(reset, day2), DAILY_CREDIT_LIMIT);
});

test('normalizeCredits migrates legacy same-day split image/video usage into shared pool', () => {
  const day1 = new Date(2026, 11, 23, 14, 0, 0);
  const migrated = normalizeCredits(
    { date: '2026-12-23', imageUsed: 3, videoUsed: 2 },
    day1
  );
  assert.equal(migrated.used, 5);
  assert.equal(getRemainingCredits(migrated, day1), DAILY_CREDIT_LIMIT - 5);
});

test('consumeCredit decrements shared remaining count and blocks when limit is reached', () => {
  const now = new Date(2026, 11, 23, 12, 0, 0);
  let state = createFreshCredits(now);

  for (let i = 0; i < DAILY_CREDIT_LIMIT; i += 1) {
    const result = consumeCredit(state, now);
    assert.equal(result.ok, true);
    state = result.next;
  }

  assert.equal(getRemainingCredits(state, now), 0);
  const blocked = consumeCredit(state, now);
  assert.equal(blocked.ok, false);
  assert.equal(blocked.remaining, 0);
});

test('formatTimeUntilReset computes hours and minutes until next midnight', () => {
  const evening = new Date(2026, 11, 23, 21, 30, 0);
  assert.equal(formatTimeUntilReset(evening), 'Resets in 2h 30m');

  const late = new Date(2026, 11, 23, 23, 45, 0);
  assert.equal(formatTimeUntilReset(late), 'Resets in 15m');
});
