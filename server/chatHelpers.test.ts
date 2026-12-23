import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildConversationSteps,
  buildSystemInstruction,
  classifyGeminiError,
  extractSourceCitations,
  MAX_HISTORY_ITEMS,
  MAX_MESSAGE_LENGTH,
  validateChatRequest,
} from './chatHelpers';

test('validateChatRequest accepts valid bilingual payloads and trims history', () => {
  const longHistory = Array.from({ length: 30 }, (_, idx) => ({
    role: idx % 2 === 0 ? 'user' : 'assistant',
    content: `Turn ${idx}`,
  }));

  const res = validateChatRequest({
    message: '  Namaste JARVIS  ',
    languageMode: 'auto',
    useWebSearch: false,
    deepMode: true,
    history: longHistory,
  });

  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.value.message, 'Namaste JARVIS');
    assert.equal(res.value.languageMode, 'auto');
    assert.equal(res.value.useWebSearch, false);
    assert.equal(res.value.deepMode, true);
    assert.equal(res.value.history.length, MAX_HISTORY_ITEMS);
  }
});

test('validateChatRequest rejects empty, non-string, or oversized messages', () => {
  assert.equal(validateChatRequest(null).ok, false);
  assert.equal(validateChatRequest({ message: '   ' }).ok, false);
  assert.equal(validateChatRequest({ message: 123 }).ok, false);
  assert.equal(
    validateChatRequest({ message: 'a'.repeat(MAX_MESSAGE_LENGTH + 1) }).ok,
    false
  );
});

test('buildSystemInstruction adapts to English, Hindi, and Auto modes', () => {
  assert.match(buildSystemInstruction('hi'), /Devanagari/);
  assert.match(buildSystemInstruction('en'), /natural English/);
  assert.match(buildSystemInstruction('auto'), /Hinglish/);
});

test('buildConversationSteps replays prior turns plus latest user message', () => {
  const steps = buildConversationSteps(
    [
      { role: 'user', content: 'My name is Kabir.' },
      { role: 'assistant', content: 'Nice to meet you, Kabir.' },
    ],
    'What is my name?'
  );

  assert.equal(steps.length, 3);
  assert.equal(steps[0].type, 'user_input');
  assert.equal(steps[1].type, 'model_output');
  assert.equal(steps[2].type, 'user_input');
  assert.equal(steps[2].content[0].text, 'What is my name?');
});

test('classifyGeminiError distinguishes quota, auth, model 404, and network failures', () => {
  const quota = classifyGeminiError(new Error('429 RESOURCE_EXHAUSTED: quota exceeded'));
  assert.equal(quota.status, 429);
  assert.equal(quota.code, 'QUOTA_EXHAUSTED');

  const auth = classifyGeminiError(new Error('400 API_KEY_INVALID'));
  assert.equal(auth.status, 403);
  assert.equal(auth.code, 'AUTH_ERROR');
  assert.equal(auth.retryable, false);

  const missing = classifyGeminiError(new Error('404 NOT_FOUND model missing'));
  assert.equal(missing.status, 404);
  assert.equal(missing.code, 'MODEL_NOT_FOUND');

  const net = classifyGeminiError(new Error('fetch failed ECONNRESET'));
  assert.equal(net.status, 503);
  assert.equal(net.code, 'NETWORK_ERROR');
  assert.equal(net.retryable, true);
});

test('extractSourceCitations keeps unique http/https links and blocks unsafe protocols', () => {
  const steps = [
    {
      type: 'model_output',
      content: [
        {
          type: 'text',
          text: 'Example text',
          annotations: [
            { type: 'url_citation', url: 'https://example.com/a', title: 'Source A' },
            { type: 'url_citation', url: 'https://example.com/a', title: 'Dup A' },
            { type: 'url_citation', url: 'javascript:alert(1)', title: 'Evil' },
            { type: 'url_citation', url: 'data:text/html,hi', title: 'Data' },
            { type: 'url_citation', url: 'http://example.org/b', title: 'Source B' },
          ],
        },
      ],
    },
  ];
  const extracted = extractSourceCitations(steps);
  assert.equal(extracted.length, 2);
  assert.equal(extracted[0].url, 'https://example.com/a');
  assert.equal(extracted[0].title, 'Source A');
  assert.equal(extracted[1].url, 'http://example.org/b');
});
