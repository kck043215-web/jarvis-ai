import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatCallDuration,
  getEffectiveSpeechParams,
  JARVIS_VOICE_PROFILE,
  sanitizeTextForSpeech,
  selectVoiceForProfile,
  VOICE_PROFILES,
} from './voiceProfiles.ts';

test('VOICE_PROFILES exposes only the single JARVIS voice', () => {
  assert.equal(VOICE_PROFILES.length, 1);
  assert.equal(VOICE_PROFILES[0].id, 'jarvis');
  assert.equal(JARVIS_VOICE_PROFILE.gender, 'male');
});

test('selectVoiceForProfile prioritizes British English male voice for English and male Hindi voice for Hindi', () => {
  const mockVoices = [
    { name: 'Microsoft Zira Desktop', lang: 'en-US' },
    { name: 'Microsoft David Desktop', lang: 'en-US' },
    { name: 'Google UK English Female', lang: 'en-GB' },
    { name: 'Google UK English Male', lang: 'en-GB' },
    { name: 'Lekha Hindi Female', lang: 'hi-IN' },
    { name: 'Madhur Hindi Male', lang: 'hi-IN' },
  ];

  const jarvisEn = selectVoiceForProfile(mockVoices, 'jarvis', 'en');
  assert.equal(jarvisEn?.name, 'Google UK English Male');

  const jarvisHi = selectVoiceForProfile(mockVoices, 'jarvis', 'hi');
  assert.equal(jarvisHi?.name, 'Madhur Hindi Male');
});

test('getEffectiveSpeechParams applies deep calm JARVIS tuning and clamps bounds', () => {
  const standard = getEffectiveSpeechParams('jarvis', 1.0, 1.0);
  assert.ok(standard.pitch < 0.85);
  assert.ok(standard.rate < 1.0);

  const clampedLow = getEffectiveSpeechParams('jarvis', 0.3, 0.3);
  assert.equal(clampedLow.rate, 0.6);
  assert.equal(clampedLow.pitch, 0.6);
});

test('sanitizeTextForSpeech removes markdown syntax and URLs cleanly', () => {
  const raw = '## **Hello**\n- Check [Site](https://example.com) and `code`\nVisit https://test.dev';
  const cleaned = sanitizeTextForSpeech(raw);
  assert.equal(cleaned.includes('**'), false);
  assert.equal(cleaned.includes('##'), false);
  assert.equal(cleaned.includes('https://'), false);
  assert.ok(cleaned.includes('Hello'));
  assert.ok(cleaned.includes('Site'));
});

test('formatCallDuration formats mm:ss with zero padding', () => {
  assert.equal(formatCallDuration(0), '00:00');
  assert.equal(formatCallDuration(9), '00:09');
  assert.equal(formatCallDuration(125), '02:05');
  assert.equal(formatCallDuration(-5), '00:00');
});
