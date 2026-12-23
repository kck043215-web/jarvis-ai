import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appendMessagesToSession,
  createMediaRequest,
  createSession,
  detectLanguage,
  filterSessions,
  generatePreviewReply,
  getSessionLanguageLabel,
  normalizeSettings,
  validateMediaPrompt,
} from './jarvisEngine';

test('detectLanguage recognizes Devanagari Hindi, Hinglish, and English', () => {
  assert.equal(detectLanguage('नमस्ते जार्विस, कैसे हो?'), 'hi');
  assert.equal(detectLanguage('mujhe ek tasveer banana hai'), 'hi');
  assert.equal(detectLanguage('What is the time right now?'), 'en');
  assert.equal(detectLanguage('Hello JARVIS'), 'en');
});

test('generatePreviewReply respects languageMode and flags API-required topics', () => {
  const imageReplyEn = generatePreviewReply('Generate an image of a futuristic city', 'en');
  assert.equal(imageReplyEn.language, 'en');
  assert.equal(imageReplyEn.suggestedTab, 'images');
  assert.match(imageReplyEn.text, /API/i);

  const videoReplyHi = generatePreviewReply('Create a sci-fi video clip', 'hi');
  assert.equal(videoReplyHi.language, 'hi');
  assert.equal(videoReplyHi.suggestedTab, 'videos');
  assert.match(videoReplyHi.text, /API/);

  const autoHindi = generatePreviewReply('नमस्ते, आप क्या कर सकते हैं?', 'auto');
  assert.equal(autoHindi.language, 'hi');
  assert.match(autoHindi.text, /JARVIS/);
});

test('appendMessagesToSession updates title from first user message and timestamp', () => {
  const session = createSession('en');
  const updated = appendMessagesToSession(session, [
    {
      id: 'u1',
      role: 'user',
      content: 'Plan my workout routine for tomorrow morning',
      language: 'en',
      timestamp: 1700000001000,
    },
    {
      id: 'a1',
      role: 'assistant',
      content: 'Preview response',
      language: 'en',
      timestamp: 1700000002000,
      isPreview: true,
    },
  ]);

  assert.equal(updated.messages.length, 2);
  assert.equal(updated.updatedAt, 1700000002000);
  assert.match(updated.title, /Plan my workout/);
});

test('filterSessions filters by language and search query sorted newest first', () => {
  const oldEn = {
    ...createSession('en', 'Morning briefing'),
    updatedAt: 1000,
    messages: [{ id: '1', role: 'user' as const, content: 'Weather briefing', language: 'en' as const, timestamp: 1000 }],
  };
  const newHi = {
    ...createSession('hi', 'हिंदी चैट'),
    updatedAt: 5000,
    messages: [{ id: '2', role: 'user' as const, content: 'नमस्ते दोस्त', language: 'hi' as const, timestamp: 5000 }],
  };

  assert.deepEqual(
    filterSessions([oldEn, newHi], '', 'all').map((s) => s.id),
    [newHi.id, oldEn.id]
  );
  assert.deepEqual(
    filterSessions([oldEn, newHi], '', 'hi').map((s) => s.id),
    [newHi.id]
  );
  assert.deepEqual(
    filterSessions([oldEn, newHi], 'weather', 'all').map((s) => s.id),
    [oldEn.id]
  );
});

test('validateMediaPrompt enforces non-empty and length bounds', () => {
  assert.equal(validateMediaPrompt('   ').valid, false);
  assert.equal(validateMediaPrompt('cat').valid, false);
  assert.equal(validateMediaPrompt('a'.repeat(501)).valid, false);
  assert.equal(validateMediaPrompt('Futuristic Mumbai skyline at night').valid, true);
});

test('createMediaRequest marks status honestly as awaiting_api', () => {
  const item = createMediaRequest('image', 'Neon blue arc reactor blueprint', {
    aspectRatio: '16:9',
    styleOrMotion: 'Blueprint',
  });
  assert.equal(item.status, 'awaiting_api');
  assert.equal(item.kind, 'image');
  assert.equal(item.language, 'en');
});

test('normalizeSettings clamps numeric bounds and rejects invalid values', () => {
  const normalized = normalizeSettings({
    languageMode: 'hi',
    speechRate: 9.9,
    speechPitch: 0.1,
    autoSpeak: true,
    coreMotion: 'subtle',
  });
  assert.equal(normalized.languageMode, 'hi');
  assert.equal(normalized.speechRate, 1.6);
  assert.equal(normalized.speechPitch, 0.6);
  assert.equal(normalized.autoSpeak, true);
  assert.equal(normalized.coreMotion, 'subtle');
});

test('getSessionLanguageLabel detects English, Hindi, and Bilingual threads', () => {
  const mixed = appendMessagesToSession(createSession('en'), [
    { id: 'm1', role: 'user', content: 'Hello', language: 'en', timestamp: 100 },
    { id: 'm2', role: 'user', content: 'नमस्ते', language: 'hi', timestamp: 200 },
  ]);
  assert.equal(getSessionLanguageLabel(mixed), 'Bilingual');
  assert.equal(filterSessions([mixed], '', 'en').length, 1);
  assert.equal(filterSessions([mixed], '', 'hi').length, 1);
});
