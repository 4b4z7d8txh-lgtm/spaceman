// The automatic picture quality, driven by simulated graphics chips.
import './setup.js';
import test from 'node:test';
import assert from 'node:assert/strict';
const { Quality, detectTier, isSoftware, mostSamples } = await import('../src/app/quality.js'),
  { settings } = await import('../src/app/settings.js');

settings.quality = 'auto';
const chip = (name, samples = [8, 4, 2]) => ({
  getExtension: () => null,
  getParameter: () => name,
  getInternalformatParameter: (target, format) => (format === 'bright' ? samples : [8, 4, 2]),
  RENDERER: 1,
  RGBA16F: 'bright',
  DEPTH_COMPONENT24: 'depth'
});

/** Runs the control loop. cost(quality) gives milliseconds of work per frame; screens refresh every `refresh` ms. */
function play(q, cost, seconds, { refresh = 1000 / 60, noise = 0 } = {}) {
  let t = 0,
    changes = 0,
    late = 0,
    seed = 1;
  while (t < seconds) {
    seed = (seed * 16807) % 2147483647;
    const ms = Math.max(refresh, cost(q) * (1 + noise * (seed / 2147483647 - 0.5)));
    if (q.sample(ms / 1000)) {
      changes++;
      if (t > seconds / 2) late++;
    }
    t += ms / 1000;
  }
  return { changes, late, ms: Math.max(refresh, cost(q)) };
}
const work = { low: 0.55, medium: 0.8, high: 1, ultra: 1.7 };
/** A chip limited by pixels: fixed time plus time for each pixel. */
const pixels = (fixed, per) => (q) => fixed + per * q.pixelRatio ** 2 * work[q.tier.name];

test('chips are recognised', () => {
  assert.equal(detectTier('ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11)', false), 'high');
  assert.equal(detectTier('ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11)', false), 'medium');
  assert.equal(detectTier('Apple GPU', true), 'medium');
  assert.equal(detectTier('Mali-G57', true), 'low');
  assert.equal(detectTier('Google SwiftShader', false), 'low');
  assert.equal(isSoftware('llvmpipe (LLVM 15.0.7, 256 bits)'), true);
  assert.equal(isSoftware('Apple M2'), false);
});

test('a fast chip keeps full sharpness', () => {
  for (const refresh of [1000 / 60, 1000 / 144]) {
    const q = new Quality(chip('Apple M2'), false),
      r = play(q, pixels(2, 6), 60, { refresh });
    assert.equal(r.changes, 0);
    assert.equal(q.scale, 1);
  }
});

test('a mid-range chip settles at 60 frames a second and stays there', () => {
  globalThis.devicePixelRatio = 1.5;
  const q = new Quality(chip('Intel(R) Iris(R) Xe Graphics'), false),
    r = play(q, pixels(3, 18), 120, { noise: 0.1 });
  assert.equal(q.auto, 'medium');
  assert.ok(r.ms < 18, `${r.ms.toFixed(1)} ms`);
  assert.ok(q.scale > 0.75, `scale ${q.scale.toFixed(2)}`);
  assert.ok(r.late <= 8, `${r.late} changes in the last minute`);
});

test('a weak chip moves to a lighter preset', () => {
  const q = new Quality(chip('Intel(R) UHD Graphics 620'), false),
    before = pixels(9, 34)(q),
    r = play(q, pixels(9, 34), 60);
  assert.equal(q.auto, 'low');
  assert.ok(r.ms < 18, `${before.toFixed(0)} ms becomes ${r.ms.toFixed(1)} ms`);
});

test('time that does not depend on pixels does not blur the picture for good', () => {
  for (const ms of [20, 23, 33.4]) {
    // 50 Hz screens, a busy processor, and browsers that save power by drawing 30 frames a second
    const q = new Quality(chip('NVIDIA GeForce RTX 3060'), false),
      r = play(q, () => ms, 600);
    assert.equal(q.auto, 'high');
    assert.ok(r.changes <= 20, `${r.changes} changes in ten minutes`);
    play(q, () => ms, 5);
    assert.equal(q.scale, 1);
  }
});

test('sharpness comes back after a slow spell', () => {
  const q = new Quality(chip('Apple M2'), false);
  play(q, pixels(4, 20), 12);
  assert.ok(q.scale < 0.9);
  play(q, pixels(4, 4), 90);
  assert.equal(q.scale, 1);
});

test('one long gap changes nothing, but a very slow machine gets help', () => {
  const q = new Quality(chip('Apple M2'), false);
  play(q, () => 10, 5);
  assert.equal(q.sample(9), '');
  play(q, () => 10, 5);
  assert.equal(q.scale, 1);
  const s = new Quality(chip('Google SwiftShader'), false);
  assert.equal(s.software, true);
  play(s, pixels(120, 1000), 60);
  assert.equal(s.scale, s.tier.min);
});

test('a preset chosen by hand is left alone', () => {
  settings.quality = 'high';
  const q = new Quality(chip('Mali-G57'), true);
  assert.equal(play(q, () => 60, 30).changes, 0);
  assert.equal(q.tier.name, 'high');
  settings.quality = 'auto';
});

test('samples per pixel follow what the chip allows in bright pictures', () => {
  assert.equal(mostSamples(chip('any')), 8);
  assert.equal(mostSamples(chip('any', [16, 8])), 8, 'depth allows no more');
  assert.equal(mostSamples(chip('any', [4])), 4);
  assert.equal(mostSamples(chip('any', [])), 0);
  assert.equal(mostSamples(chip('any', null)), 0, 'the format is unknown to this chip');
});
