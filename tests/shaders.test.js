// Shader mathematics that some graphics chips forgive and others do not.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const SRC = path.join(import.meta.dirname, '../src');
const files = fs
  .readdirSync(SRC, { recursive: true })
  .filter((f) => f.endsWith('.js'))
  .map((f) => ({ name: path.basename(f), text: fs.readFileSync(path.join(SRC, f), 'utf8') }));

/** The first argument of every call of a GLSL function. Calls such as Math.pow belong to JavaScript and are left out. */
function* bases(text, fn) {
  const call = new RegExp(`(?<![\\w.])${fn}\\(`, 'g');
  while (call.exec(text)) {
    let depth = 0,
      i = call.lastIndex;
    for (; depth || !/[,)]/.test(text[i]); i++) {
      if (text[i] === '(' || text[i] === '[') depth++;
      else if (text[i] === ')' || text[i] === ']') depth--;
    }
    yield { base: text.slice(call.lastIndex, i).trim(), line: text.slice(0, call.lastIndex).split('\n').length };
  }
}

const POSITIVE = '(?:max|clamp|abs|smoothstep|length|v?noise3?|fbm3?|pow)\\(';

/** Written so that it cannot be negative, or a name that the same file sets in such a way. */
function safe(base, text) {
  if (new RegExp(`^${POSITIVE}`).test(base) || /^1\.0 - clamp\(.*, 0\.0, 1\.0\)$/.test(base) || /^[\d.]+$/.test(base))
    return true;
  const rest = /^1\.0 - (\w+)$/.exec(base)?.[1];
  if (rest) return new RegExp(`\\b${rest} = clamp\\([^;]*, 1\\.0\\)`).test(text);
  // The phase function of haze and clouds: at least (1 - g) squared.
  if (/^1\.0 \+ (g2|g \* g) - 2\.0 \* g \* \w+$/.test(base)) return true;
  return /^\w+$/.test(base) && new RegExp(`\\b${base} = ${POSITIVE}`).test(text);
}

/** Checked by hand: brightness read from a picture, a share of a height, a ratio of two radii, sums of positive terms. */
const CHECKED = {
  'planet.js': ['cl', 'city'],
  'columns.js': ['v'],
  'plume.js': ['uR0 / R'],
  'sun.js': ['a * 1.35', 'fil', 'E'],
  'wanderers.js': ['a']
};

test('no shader takes a power of a number that may be negative', () => {
  // GLSL leaves the result open. Many chips multiply it out, Apple's answer "not a number", and bloom would then
  // spread that one pixel over the whole picture.
  let seen = 0;
  for (const { name, text } of files)
    for (const { base, line } of bases(text, 'pow')) {
      seen++;
      assert.ok(safe(base, text) || CHECKED[name]?.includes(base), `${name}:${line} takes a power of "${base}"`);
    }
  assert.ok(seen > 40, `only ${seen} powers were found`);
});

test('no shader asks for the angle of a sine or cosine beyond one', () => {
  const near = { 'daylight.js': ['min(a, 1.0)'], 'columns.js': ['x'] };
  let seen = 0;
  for (const { name, text } of files)
    for (const fn of ['asin', 'acos'])
      for (const { base, line } of bases(text, fn)) {
        seen++;
        assert.ok(/^clamp\(.*, -1\.0, 1\.0\)$/.test(base) || near[name]?.includes(base), `${name}:${line} ${fn} of "${base}"`);
      }
  assert.ok(seen > 5, `only ${seen} angles were found`);
});
