import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, statSync } from 'node:fs';
import { root, content, worlds, cards, reading } from './setup.js';
const { SITES } = await import('../src/worlds/sites.js');
const { SKIES } = await import('../src/worlds/skies.js');

const CATEGORIES = ['Geology', 'Atmosphere', 'Moons', 'History and Missions', 'Size and Distance', 'Life and Habitability'];
const PLANETS = ['sun', 'mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'];
const MOONS = {
  earth: ['moon'],
  mars: ['phobos', 'deimos'],
  jupiter: ['io', 'europa', 'ganymede', 'callisto'],
  saturn: ['titan', 'enceladus'],
  uranus: ['titania', 'miranda'],
  neptune: ['triton'],
  pluto: ['charon']
};

test('every world in the brief is present, with the right parent', () => {
  assert.deepEqual([...content.order].sort(), [...PLANETS, ...Object.values(MOONS).flat()].sort());
  for (const [p, list] of Object.entries(MOONS)) for (const m of list) assert.equal(content.worlds[m].parent, p, m);
});

test('there are at least six cards to find on each planet and three on each moon', () => {
  for (const w of worlds) {
    const found = w.cards.filter((c) => !c.quiz);
    assert.ok(found.length >= (w.parent ? 3 : w.id === 'sun' ? 5 : 6), `${w.id}: ${found.length}`);
  }
});

test('cards are complete and unique', () => {
  const ids = new Set();
  for (const c of cards) {
    assert.ok(!ids.has(c.id), `duplicate ${c.id}`);
    ids.add(c.id);
    assert.ok(c.title && c.explorer && c.scientist && c.hint, c.id);
    assert.ok(CATEGORIES.includes(c.category), `${c.id}: ${c.category}`);
    assert.ok(['common', 'rare', 'legendary'].includes(c.rarity), c.id);
    assert.ok(Array.isArray(c.wow) && c.wow.length === 2 && c.wow.every((x) => x.length), `${c.id}: wow number`);
    assert.ok(c.source?.length > 6, `${c.id}: source note`);
    assert.ok(c.alt?.length > 10, `${c.id}: picture description`);
    assert.notEqual(c.explorer, c.scientist, c.id);
    assert.ok(!/TODO|lorem|placeholder/i.test(JSON.stringify(c)), c.id);
  }
});

test('every category is used', () => {
  for (const k of CATEGORIES)
    assert.ok(
      cards.some((c) => c.category === k),
      k
    );
});

test('every theory carries a clear note at both reading levels', () => {
  const doubt =
    /\b(may|might|nobody|not sure|not (?:a )?(?:proof|signs?|fact|closed|proven|known|certain|fully|settled|been|a mission)|guess|idea|ideas|clue|disagree|argue|argued|still|worked out|depends?|only|suspected|estimates?|debated|models?|open|prediction|uncertain|explanation|inferred|has not|no spacecraft|no proof|theory|scientists think|rough|rests|need|agree|accepted|evidence|support(?:ed)?|never)\b/i;
  const theories = cards.filter((c) => c.theory);
  assert.ok(theories.length >= 40);
  for (const c of theories) {
    for (const level of ['explorer', 'scientist']) {
      assert.ok(c.theory[level]?.length > 12, `${c.id} ${level}`);
      assert.match(c.theory[level], doubt, `${c.id} ${level}`);
    }
    assert.ok(reading(c.theory.explorer).grade < 8, `${c.id}: ${c.theory.explorer}`);
  }
});

test('Explorer text suits readers aged seven to nine', () => {
  const all = cards.map((c) => ({ id: c.id, ...reading(c.explorer) }));
  const mean = all.reduce((n, r) => n + r.grade, 0) / all.length;
  assert.ok(mean < 4, `mean grade ${mean.toFixed(2)}`);
  for (const r of all) {
    assert.ok(r.grade < 8, `${r.id}: grade ${r.grade.toFixed(1)}`);
    assert.ok(r.longest <= 21, `${r.id}: ${r.longest} words in one sentence`);
    assert.ok(r.words <= 55, `${r.id}: ${r.words} words`);
  }
});

test('Scientist text carries figures or precise terms', () => {
  const plain = cards.filter((c) => !/\d/.test(c.scientist));
  assert.ok(plain.length <= 20, `${plain.length} without figures: ${plain.map((c) => c.id)}`);
});

test('text uses proper typography', () => {
  for (const c of cards)
    for (const k of ['title', 'explorer', 'scientist', 'hint', 'alt', 'source'])
      assert.ok(!/["']|--|\u2014/.test(c[k] || ''), `${c.id} ${k}`);
});

test('discovery points sit in places that exist', () => {
  for (const c of cards) {
    if (c.quiz) {
      assert.ok(!c.find, c.id);
      continue;
    }
    const f = c.find,
      w = content.worlds[c.world];
    assert.ok(f, c.id);
    if (f.in === 'orbit') assert.ok(f.ring || (Math.abs(f.at[0]) <= 90 && Math.abs(f.at[1]) <= 180), c.id);
    else if (f.in === 'surface') {
      assert.ok(
        w.sites.some((s) => s.id === f.site),
        `${c.id}: ${f.site}`
      );
      assert.equal(SITES[f.site].world, c.world, c.id);
      assert.ok(Math.hypot(...f.at) < 1000, `${c.id} is too far to walk`);
    } else if (f.in === 'clouds') assert.ok(SKIES[c.world], c.id);
    else assert.fail(`${c.id}: ${f.in}`);
  }
});

test('every world can be explored', () => {
  for (const w of worlds) {
    if (w.id === 'sun') {
      assert.equal(w.mode, 'view');
      continue;
    }
    assert.ok(w.sites.length >= 1, w.id);
    if (w.mode === 'fly') {
      assert.ok(w.why && w.inside.length >= 3, `${w.id} explains why there is no landing`);
      assert.ok(SKIES[w.id], w.id);
    } else for (const s of w.sites) assert.ok(SITES[s.id], `${w.id}: ${s.id}`);
  }
});

test('both quiz levels exist for every world, each with a bonus card', () => {
  for (const w of worlds)
    for (const tier of ['explorer', 'scientist']) {
      const list = w.quiz?.[tier];
      assert.ok(list?.length >= 3, `${w.id} ${tier}`);
      assert.equal(w.cards.filter((c) => c.quiz === tier).length, 1, `${w.id} ${tier} bonus card`);
      for (const q of list) {
        assert.ok(q.q.endsWith('?'), q.q);
        assert.ok(q.why, q.q);
        assert.ok(q.a.length >= 3 && new Set(q.a).size === q.a.length, q.q);
      }
    }
});

test('quiz questions for Explorers are easy to read', () => {
  for (const w of worlds) for (const q of w.quiz.explorer) assert.ok(reading(q.q).longest <= 16, q.q);
});

test('every card has its picture', () => {
  for (const c of cards) {
    const f = new URL(`public/cards/${c.id}.webp`, root);
    assert.ok(existsSync(f), `missing ${c.id}`);
    assert.ok(statSync(f).size > 1500 && statSync(f).size < 160000, `${c.id}: ${statSync(f).size} bytes`);
  }
});
