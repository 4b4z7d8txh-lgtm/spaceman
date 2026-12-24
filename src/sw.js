// Service worker: keeps the game's files on the device, so that it starts and plays without a connection.
// tools/offline.js puts the list of files in when the game is built. The development server does not use this worker.
const FILES = self.__FILES__; // { path: [fingerprint, bytes, 1 if saved by this worker, 0 if by the page] }
const HOME = self.registration.scope;
// It keeps the game's first name, Spaceman, so an update reuses the files already on the device.
// One store per address, because several games can share a host. Fingerprints keep versions apart inside it.
const STORE = `spaceman ${HOME}`;

// A web host ignores the part after "?", but the fingerprint there gets past copies the browser kept of an older version.
const address = (path) => `${HOME}${path === 'index.html' ? '' : path}?v=${FILES[path][0]}`;

async function load(path) {
  const res = await fetch(address(path));
  if (!res.ok) throw new Error(`${res.status} ${path}`);
  // Browsers refuse to open a page from a saved answer that was redirected.
  return res.redirected ? new Response(res.body, { headers: res.headers }) : res;
}

async function each(list, job, lanes = 4) {
  const queue = [...list];
  await Promise.all(
    Array.from({ length: lanes }, async () => {
      while (queue.length) await job(queue.shift());
    })
  );
}

async function install() {
  const store = await caches.open(STORE),
    saved = new Set((await store.keys()).map((r) => r.url)),
    had = new Set([...saved].map((u) => u.slice(HOME.length).split('?')[0]));
  const missing = Object.keys(FILES).filter((p) => !saved.has(address(p)));
  const keep = async (p) => store.put(address(p), await load(p));
  await each(
    missing.filter((p) => FILES[p][2]),
    keep
  );
  // Worlds the player has already saved, and that changed since. Without them the game still works, online.
  await each(
    missing.filter((p) => !FILES[p][2] && had.has(p)),
    (p) => keep(p).catch(() => {})
  );
}

/** The old version is no longer open anywhere: drop its files. */
async function activate() {
  const store = await caches.open(STORE),
    current = new Set(Object.keys(FILES).map(address));
  for (const r of await store.keys()) if (!current.has(r.url)) await store.delete(r);
  await self.clients.claim();
}

async function answer(event, path) {
  let store = null;
  try {
    store = await caches.open(STORE);
    const hit = await store.match(address(path));
    if (hit) return hit;
  } catch {
    /* storage is blocked or damaged: use the network */
  }
  const res = await load(path);
  if (store) event.waitUntil(store.put(address(path), res.clone()).catch(() => {})); // a full disk is no reason to stop
  return res;
}

self.addEventListener('install', (e) => e.waitUntil(install()));
self.addEventListener('activate', (e) => e.waitUntil(activate()));

self.addEventListener('fetch', (e) => {
  const { method, url, headers } = e.request;
  if (method !== 'GET' || !url.startsWith(HOME) || headers.has('range')) return;
  const { pathname, searchParams } = new URL(url);
  if (searchParams.has('v')) return; // the page is saving the whole game and stores the files itself
  const path = decodeURIComponent(pathname.slice(new URL(HOME).pathname.length)) || 'index.html';
  if (Object.hasOwn(FILES, path)) e.respondWith(answer(e, path));
});

self.addEventListener('message', (e) => {
  if (e.data === 'files')
    e.ports[0].postMessage({
      store: STORE,
      files: Object.entries(FILES).map(([p, [, bytes, first]]) => ({ url: address(p), bytes, first: !!first }))
    });
  if (e.data === 'update') self.skipWaiting();
});
