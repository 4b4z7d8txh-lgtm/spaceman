import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { unzlibSync } from 'three/addons/libs/fflate.module.js';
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
      /['"`(]\/?((?:textures|terrain|models|fonts|data)\/[\w./-]+\.(?:webp|jpg|png|txt|json|woff2|gltf|glb))['"`)]/g
    ))
      assert.ok(existsSync(path.join(pub, f)), `${path.basename(file)} asks for ${f}`);
    for (const [, f] of text.matchAll(/from '(\.[^']+)'/g))
      assert.ok(existsSync(path.resolve(path.dirname(file), f.split('?')[0])), `${path.basename(file)} imports ${f}`);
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

test('packed files open and hold what they promise', () => {
  const open = (f) => unzlibSync(new Uint8Array(Buffer.from(readFileSync(path.join(pub, f), 'latin1'), 'base64')));
  const grid = (f) => {
    const b = open(f),
      w = b[0] | (b[1] << 8),
      h = b[2] | (b[3] << 8);
    assert.equal(b.length, 4 + 2 * w * h, f);
    return [w, h];
  };
  const dems = JSON.parse(readFileSync(path.join(pub, 'terrain/dems.json'), 'utf8'));
  for (const site of Object.values(dems))
    for (const t of Object.values(site)) if (t.file) assert.deepEqual(grid(t.file), [t.n, t.n], t.file);
  grid('textures/phobos_shape.txt');
  assert.equal(open('textures/stars.txt').length % 8, 0);
  const suit = open('models/astronaut.txt'),
    n = new DataView(suit.buffer, suit.byteOffset).getUint32(0, true),
    info = JSON.parse(new TextDecoder().decode(suit.subarray(4, 4 + n)));
  assert.equal(suit.length, 4 + n + info.vertices * 32 + info.triangles * 6);
});

test('the page and its Home Screen icons are complete', () => {
  const page = readFileSync(fileURLToPath(new URL('index.html', root)), 'utf8'),
    app = JSON.parse(readFileSync(path.join(pub, 'manifest.json'), 'utf8'));
  for (const [, f] of page.matchAll(/(?:href|src)="\.\/([^"]+)"/g))
    assert.ok(existsSync(path.join(pub, f)) || existsSync(fileURLToPath(new URL(f, root))), f);
  for (const { src: f, sizes, type } of app.icons) {
    const b = readFileSync(path.join(pub, f));
    if (type === 'image/png') assert.equal(`${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`, sizes, f);
    else assert.match(b.toString('utf8'), /^<svg /, f);
  }
  for (const { src: f } of app.screenshots) assert.ok(existsSync(path.join(pub, f)), f);
  // Addresses must stay relative, so the game runs from any folder.
  for (const u of [app.start_url, app.scope, ...[...app.icons, ...app.screenshots].map((i) => i.src)])
    assert.doesNotMatch(u, /^\/|:/);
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

test('nothing is fetched while playing', () => {
  // The program is one piece, and files are read from memory. Only these may talk to the server.
  const may = ['assets.js', 'preload.js', 'offline.js', 'sw.js'];
  for (const file of walk(src).filter((f) => f.endsWith('.js'))) {
    const text = readFileSync(file, 'utf8').replace(/\/\/.*$/gm, ''),
      name = path.basename(file);
    assert.doesNotMatch(text, /\bimport\(/, `${name} loads code late`);
    assert.doesNotMatch(text, /new Worker\(/, `${name} fetches a worker`);
    if (!may.includes(name)) assert.doesNotMatch(text, /\bfetch\(/, `${name} fetches a file`);
  }
});
