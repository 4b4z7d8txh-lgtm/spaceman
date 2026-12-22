import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { root, content } from './setup.js';
const { LOOKS } = await import('../src/worlds/looks.js'),
  { SITES } = await import('../src/worlds/sites.js'),
  pub = fileURLToPath(new URL('public/', root)),
  src = fileURLToPath(new URL('src/', root));
const walk = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(path.join(dir, e.name)) : path.join(dir, e.name)
  );

test('every planet map exists', () => {
  for (const id of content.order) {
    const look = LOOKS[id];
    assert.ok(look, id);
    for (const f of [...Object.values(look.maps || {}), look.alt?.map].filter(Boolean))
      assert.ok(existsSync(path.join(pub, 'textures', f)), `${id}: ${f}`);
  }
});

test('files named in the source exist', () => {
  for (const file of walk(src).filter((f) => /\.(js|css)$/.test(f))) {
    const text = readFileSync(file, 'utf8');
    for (const [, f] of text.matchAll(
      /['"`(]\/?((?:textures|terrain|fonts|data)\/[\w./-]+\.(?:webp|jpg|png|bin|json|woff2|gltf|glb))['"`)]/g
    ))
      assert.ok(existsSync(path.join(pub, f)), `${path.basename(file)} asks for ${f}`);
    for (const [, f] of text.matchAll(/from '(\.[^']+)'/g))
      assert.ok(existsSync(path.resolve(path.dirname(file), f)), `${path.basename(file)} imports ${f}`);
  }
});

test('landing sites that use real terrain have their height maps', () => {
  const dems = JSON.parse(readFileSync(path.join(pub, 'terrain/dems.json'), 'utf8'));
  for (const [id, s] of Object.entries(SITES))
    if (s.dem) {
      const tiles = Object.values(dems[s.dem] || {}).filter((t) => t.file);
      assert.ok(tiles.length, id);
      for (const t of tiles) assert.ok(existsSync(path.join(pub, t.file)), t.file);
    }
});

test('the download stays reasonable', () => {
  const files = walk(pub),
    size = files.reduce((n, f) => n + statSync(f).size, 0) / 1e6;
  assert.ok(size < 64, `${size.toFixed(1)} MB`);
  for (const f of files) assert.ok(statSync(f).size < 6e6, `${path.basename(f)} is ${(statSync(f).size / 1e6).toFixed(1)} MB`);
});

test('nothing is loaded from other servers', () => {
  for (const file of walk(src)) {
    const text = readFileSync(file, 'utf8').replace(/\/\/.*$/gm, '');
    for (const [, u] of text.matchAll(/(?:fetch|import|src|load\w*)\s*\(?\s*['"`](https?:[^'"`]+)/g))
      assert.fail(`${path.basename(file)} loads ${u}`);
  }
});
