import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeMediaImageRequest,
  normalizeMediaVideoRequest,
  normalizeStoryboardPayload,
  sanitizeHexColor,
  sanitizeSvg,
} from './mediaHelpers';

test('sanitizeSvg strips script tags, event handlers, and external URLs while keeping safe vector shapes', () => {
  const dirty = `
    Here is your SVG:
    <svg viewBox="0 0 100 100" onload="alert(1)">
      <script>evil()</script>
      <foreignObject><div>xss</div></foreignObject>
      <image href="https://evil.example/a.png" />
      <defs>
        <linearGradient id="g1"><stop offset="0%" stop-color="#00b8ff"/></linearGradient>
      </defs>
      <rect width="100" height="100" fill="url(#g1)" onclick="steal()" />
      <a href="https://evil.example"><circle cx="50" cy="50" r="20" fill="#fff"/></a>
    </svg>
  `;
  const clean = sanitizeSvg(dirty, '16:9');
  assert.ok(clean);
  assert.doesNotMatch(clean, /<script/i);
  assert.doesNotMatch(clean, /foreignObject/i);
  assert.doesNotMatch(clean, /onload/i);
  assert.doesNotMatch(clean, /onclick/i);
  assert.doesNotMatch(clean, /evil\.example/i);
  assert.match(clean, /viewBox="0 0 960 540"/);
  assert.match(clean, /url\(#g1\)/);
});

test('sanitizeHexColor validates 6-digit hex codes and falls back safely', () => {
  assert.equal(sanitizeHexColor('#00b8ff', '#000000'), '#00b8ff');
  assert.equal(sanitizeHexColor('red', '#060d1c'), '#060d1c');
  assert.equal(sanitizeHexColor('#xyz123', '#060d1c'), '#060d1c');
});

test('normalizeMediaImageRequest and normalizeMediaVideoRequest validate prompts and bounds', () => {
  assert.equal(normalizeMediaImageRequest({ prompt: 'ab' }).ok, false);
  const okImg = normalizeMediaImageRequest({
    prompt: 'Futuristic Mumbai skyline',
    aspectRatio: '1:1',
    style: 'Blueprint',
  });
  assert.equal(okImg.ok, true);

  assert.equal(normalizeMediaVideoRequest({ prompt: '' }).ok, false);
  const okVid = normalizeMediaVideoRequest({
    prompt: 'Neon ocean waves at night',
    duration: '60s',
    aspectRatio: '9:16',
    style: 'Anime Synthwave',
    motion: 'Steady dolly',
  });
  assert.equal(okVid.ok, true);
  if (okVid.ok) {
    assert.equal(okVid.value.durationSec, 60);
    assert.equal(okVid.value.aspectRatio, '9:16');
    assert.equal(okVid.value.style, 'Anime Synthwave');
  }

  const cappedVid = normalizeMediaVideoRequest({
    prompt: 'Very long movie request',
    duration: '180s',
  });
  assert.equal(cappedVid.ok, true);
  if (cappedVid.ok) {
    assert.equal(cappedVid.value.durationSec, 60);
  }
});

test('normalizeStoryboardPayload balances scene durations up to 60s and 12 scenes', () => {
  const tenScenes = Array.from({ length: 10 }, (_, idx) => ({
    heading: `Chapter ${idx + 1}`,
    caption: 'Storyboard beat',
    visualMotif: idx === 2 ? 'unknown_motif' : 'orbit',
  }));
  const storyboard = normalizeStoryboardPayload(
    {
      title: 'One Minute Journey',
      summary: 'A full 60-second motion sequence.',
      palette: { bg: '#040812', primary: '#00b8ff', secondary: 'invalid', text: '#ffffff' },
      scenes: tenScenes,
    },
    '16:9',
    60,
    'Slow orbit',
    'Watercolor Noir'
  );

  assert.equal(storyboard.scenes.length, 10);
  assert.equal(storyboard.scenes[0].durationSec, 6);
  assert.equal(storyboard.style, 'Watercolor Noir');
  assert.equal(storyboard.palette.secondary, '#38bdf8');
  assert.equal(storyboard.scenes[2].visualMotif, 'grid');
});
