import test from 'node:test';
import assert from 'node:assert/strict';
import { content, worlds } from './setup.js';
const { indexData, data } = await import('../src/app/data.js');
indexData(content);
const { layout, realDistance, helio, drawRadius, poleVector } = await import('../src/worlds/orbits.js');
const day = new Date('2026-12-22T12:00:00Z'),
  AU = 149597870.7;

test('planets are at their true distances from the Sun', () => {
  const expected = {
    mercury: [0.3, 0.47],
    venus: [0.717, 0.73],
    earth: [0.982, 1.018],
    mars: [1.38, 1.67],
    jupiter: [4.94, 5.46],
    saturn: [9.0, 10.13],
    uranus: [18.2, 20.2],
    neptune: [29.7, 30.4],
    pluto: [29.6, 49.4]
  };
  for (const [id, [a, b]] of Object.entries(expected)) {
    const d = realDistance('sun', id, day) / AU;
    assert.ok(d >= a && d <= b, `${id}: ${d.toFixed(3)} AU`);
  }
});

test('Earth is closest to the Sun in early January', () => {
  const r = (iso) => {
    const p = helio('earth', new Date(iso));
    return Math.hypot(...(Array.isArray(p) ? p : [p.x, p.y, p.z]));
  };
  assert.ok(r('2026-01-04T00:00:00Z') < r('2026-04-04T00:00:00Z'));
  assert.ok(r('2026-04-04T00:00:00Z') < r('2026-07-06T00:00:00Z'));
});

test('drawn sizes keep the true order', () => {
  const by = (f) => worlds.map((w) => w.id).sort((a, b) => f(b) - f(a));
  assert.deepEqual(
    by((id) => drawRadius(id)),
    by((id) => data.worlds[id].facts.radius)
  );
  assert.ok(Math.abs(drawRadius('earth') - 1) < 1e-3);
});

test('worlds never overlap in the compressed solar system', () => {
  const sys = layout(day),
    list = Object.entries(sys);
  for (let i = 0; i < list.length; i++)
    for (let j = i + 1; j < list.length; j++) {
      const [a, A] = list[i],
        [b, B] = list[j];
      assert.ok(A.pos.distanceTo(B.pos) > A.radius + B.radius, `${a} and ${b}`);
    }
});

test('axial tilts look right: Uranus lies on its side, Jupiter stands upright', () => {
  // The ecliptic pole is +Y in the layout.
  const tilt = (id) => (Math.acos(Math.min(1, Math.abs(poleVector(id).normalize().y))) * 180) / Math.PI;
  assert.ok(tilt('uranus') > 78, tilt('uranus'));
  assert.ok(tilt('jupiter') < 6, tilt('jupiter'));
  assert.ok(Math.abs(tilt('earth') - 23.4) < 1, tilt('earth'));
});
