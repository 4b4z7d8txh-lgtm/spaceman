// The service worker: starting, playing and updating without a connection.
import './setup.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { root } from './setup.js';
import { listFiles, pageFiles, writeWorker } from '../tools/offline.js';

const source = readFileSync(new URL('src/sw.js', root), 'utf8'),
  HOME = 'https://host.test/games/spaceman/';

/** A stand-in for the browser's file store, shared by the versions of the worker. */
function makeStore() {
  const map = new Map();
  return {
    map,
    keys: async () => [...map.keys()].map((url) => ({ url })),
    match: async (u) => map.get(u)?.clone(),
    put: async (u, res) => void map.set(u, res),
    delete: async (r) => map.delete(r.url ?? r)
  };
}

function worker(files, store, fetch) {
  const on = {},
    self = {
      registration: { scope: HOME },
      clients: { claim: async () => {} },
      addEventListener: (type, fn) => (on[type] = fn)
    };
  vm.runInNewContext(writeWorker(source, files), { self, caches: { open: async () => store }, fetch, URL, Response });
  const life = (type) => {
    let job;
    on[type]({ waitUntil: (p) => (job = p) });
    return job;
  };
  return {
    install: () => life('install'),
    activate: () => life('activate'),
    async get(url, method = 'GET') {
      let reply = null;
      const jobs = [];
      on.fetch({
        request: { url, method, headers: new Headers() },
        respondWith: (p) => (reply = p),
        waitUntil: (p) => jobs.push(p)
      });
      const res = await reply;
      await Promise.all(jobs);
      return res && res.text();
    }
  };
}

const V1 = {
    'index.html': ['a1', 1, 1],
    'app.js': ['b1', 1, 1],
    'textures/mars.webp': ['c1', 1, 0],
    'textures/io.webp': ['d1', 1, 0]
  },
  online = async (u) => new Response(`net ${u.slice(HOME.length)}`),
  gone = async () => {
    throw new TypeError('offline');
  };

test('the game starts without a connection after one visit, with the places that were seen', async () => {
  const store = makeStore();
  let net = online;
  const w = worker(V1, store, (u) => net(u));
  await w.install();
  assert.deepEqual([...store.map.keys()].sort(), [`${HOME}?v=a1`, `${HOME}app.js?v=b1`]);
  assert.equal(await w.get(`${HOME}textures/mars.webp`), 'net textures/mars.webp?v=c1');
  net = gone;
  for (const page of ['', 'index.html', '?from=home']) assert.equal(await w.get(HOME + page), 'net ?v=a1', page);
  assert.equal(await w.get(`${HOME}app.js`), 'net app.js?v=b1');
  assert.equal(await w.get(`${HOME}textures/mars.webp`), 'net textures/mars.webp?v=c1');
  await assert.rejects(w.get(`${HOME}textures/io.webp`), 'a place that was never seen');
});

test('the worker leaves everything else to the browser', async () => {
  const w = worker(V1, makeStore(), online);
  for (const u of ['https://host.test/other/', `${HOME}unknown.txt`, `${HOME}app.js?v=b1`, 'https://else.test/app.js'])
    assert.equal(await w.get(u), null, u);
  assert.equal(await w.get(`${HOME}app.js`, 'POST'), null);
});

test('a page missing on the server is never saved', async () => {
  const store = makeStore(),
    w = worker(V1, store, async () => new Response('no', { status: 404 }));
  await assert.rejects(w.install());
  await assert.rejects(w.get(`${HOME}textures/io.webp`));
  assert.equal(store.map.size, 0);
});

test('an update fetches only what changed, and keeps downloaded worlds complete', async () => {
  const store = makeStore(),
    first = worker(V1, store, online);
  await first.install();
  await first.get(`${HOME}textures/mars.webp`);
  const asked = [],
    V2 = { ...V1, 'index.html': ['a2', 1, 1], 'textures/mars.webp': ['c2', 1, 0], 'textures/io.webp': ['d2', 1, 0] };
  const next = worker(V2, store, (u) => (asked.push(u.slice(HOME.length)), online(u)));
  await next.install();
  assert.deepEqual(asked.sort(), ['?v=a2', 'textures/mars.webp?v=c2'], 'Io was never on this device');
  assert.equal(await first.get(HOME), 'net ?v=a1', 'the open game keeps its own version');
  await next.activate();
  assert.deepEqual([...store.map.keys()].map((u) => u.slice(HOME.length)).sort(), [
    '?v=a2',
    'app.js?v=b1',
    'textures/mars.webp?v=c2'
  ]);
});

test('the page and the worker share out all files between them', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'spaceman-'));
  try {
    for (const f of [
      'sw.js',
      'index.html',
      '.hidden',
      'assets/a.js',
      'assets/a.js.map',
      'screenshots/a.webp',
      'textures/mars.webp',
      'textures/earth_n.jpg'
    ]) {
      mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
      writeFileSync(path.join(dir, f), f);
    }
    const files = listFiles(dir);
    assert.deepEqual(
      Object.entries(files).map(([f, [, , first]]) => [f, first]),
      [
        ['assets/a.js', 1],
        ['index.html', 1],
        ['textures/earth_n.jpg', 0],
        ['textures/mars.webp', 0]
      ]
    );
  } finally {
    rmSync(dir, { recursive: true });
  }
  const pub = new URL('public', root).pathname,
    all = listFiles(pub),
    page = pageFiles(pub);
  for (const [f, [, bytes, first]] of Object.entries(all)) assert.equal(page[f], first ? undefined : bytes, f);
  for (const f of ['data/planets.json', 'textures/jupiter.webp', 'terrain/dems.json', 'models/astronaut.txt', 'worlds/jupiter.webp'])
    assert.ok(page[f], `${f} is there before the title appears`);
});

test('the advice for installing by hand fits the device', async () => {
  globalThis.window = globalThis;
  const { byHand } = await import('../src/app/offline.js');
  const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)';
  assert.equal(byHand({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X)', maxTouchPoints: 5 }), 'apple');
  assert.equal(
    byHand({ userAgent: `${mac} Version/19.0 Safari/605.1.15`, maxTouchPoints: 5 }),
    'apple',
    'an iPad says it is a Mac'
  );
  assert.equal(byHand({ userAgent: `${mac} Version/19.0 Safari/605.1.15`, maxTouchPoints: 0 }), 'mac');
  assert.equal(byHand({ userAgent: `${mac} Chrome/159.0 Safari/537.36`, maxTouchPoints: 0 }), 'other');
  assert.equal(byHand({ userAgent: 'Mozilla/5.0 (Android 16; Mobile) Firefox/162.0', maxTouchPoints: 5 }), 'other');
});
