// The game as an app: installing it, and keeping its files on the device. The files are served by src/sw.js.
import { Emitter } from './events.js';
import { url } from './assets.js';

const events = new Emitter();
const mode = (m) => matchMedia(`(display-mode: ${m})`).matches;

/** What the player sees under Settings, Offline. */
export const state = {
  phase: 'starting', // starting, failed, partial, loading, complete
  bytes: 0, // size of the whole game
  saved: 0, // bytes of it on this device
  extra: false, // more is saved than the start of the game
  problem: '', // why the last download stopped: connection, space
  update: false, // a newer version waits for a restart
  prompt: null, // the browser's own install window, where it has one
  installed: navigator.standalone === true || mode('standalone') || (mode('fullscreen') && !document.fullscreenElement)
};
export const onChange = (fn) => events.on('change', fn);
const set = (now) => {
  Object.assign(state, now);
  events.emit('change');
};

/** Only a built game on a secure address can be kept, and not one inside another page. */
export const available = !!import.meta.env?.PROD && !!navigator.serviceWorker && !!window.caches && window.top === window;

// Browsers offer to install once, early. Hold on to the offer until the player asks for it.
if (available) {
  addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    set({ prompt: e });
  });
  addEventListener('appinstalled', () => set({ installed: true, prompt: null }));
}

export async function install() {
  const { prompt } = state;
  set({ prompt: null }); // it works only once; the browser sends a new one if the player says no
  await prompt?.prompt();
}

/** How to install by hand: apple (Share menu), mac (File menu of Safari) or other (browser menu). */
export function byHand({ userAgent: ua, maxTouchPoints: touch } = navigator) {
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touch > 1)) return 'apple';
  return /Macintosh/.test(ua) && /Safari/.test(ua) && !/Chrom|Firefox|Edg/.test(ua) ? 'mac' : 'other';
}

let registration = null,
  list = null; // { store, files: [{ url, bytes, first }] } of the version that is running

/** Called once the title is up, so that saving files does not slow the first picture down. */
export async function start() {
  if (!available) return;
  try {
    registration = await navigator.serviceWorker.register(url('sw.js'), { updateViaCache: 'none' });
    const watch = (worker) =>
      worker?.addEventListener('statechange', () => {
        if (worker.state === 'installed' && registration.active) set({ update: true });
        // The very first version could not be saved, for example because the connection broke.
        if (worker.state === 'redundant' && !registration.active) set({ phase: 'failed' });
      });
    if (registration.waiting && registration.active) set({ update: true });
    watch(registration.installing);
    registration.addEventListener('updatefound', () => watch(registration.installing));
    const { active } = await navigator.serviceWorker.ready;
    list = await new Promise((done) => {
      const { port1, port2 } = new MessageChannel();
      port1.onmessage = (e) => done(e.data);
      active.postMessage('files', [port2]);
    });
    await count();
  } catch (err) {
    console.warn('The game cannot be kept on this device', err);
    set({ phase: 'failed' });
  }
}

const sum = (files) => files.reduce((n, f) => n + f.bytes, 0);

async function missing(store) {
  const saved = new Set((await store.keys()).map((r) => r.url));
  return list.files.filter((f) => !saved.has(f.url));
}

/** Look at what is really there: worlds are also saved when the player visits them. */
export async function count() {
  if (!list || state.phase === 'loading') return;
  const rest = await missing(await caches.open(list.store)),
    gone = new Set(rest);
  if (state.phase === 'loading') return;
  set({
    phase: rest.length ? 'partial' : 'complete',
    bytes: sum(list.files),
    saved: sum(list.files) - sum(rest),
    extra: list.files.some((f) => !f.first && !gone.has(f))
  });
}

let stopper = null;

/** Fetch every file that is not here yet. It goes on while the player plays, and picks up where it stopped. */
export async function download() {
  if (!list || state.phase === 'loading') return false;
  set({ phase: 'loading', problem: '' });
  const stop = (stopper = new AbortController());
  let problem = '';
  try {
    navigator.storage?.persist?.().catch(() => {}); // ask the browser not to clear it when space runs low
    const store = await caches.open(list.store),
      queue = await missing(store);
    set({ bytes: sum(list.files), saved: sum(list.files) - sum(queue) });
    const { quota, usage } = (await navigator.storage?.estimate?.().catch(() => null)) || {};
    if (quota && quota - usage < sum(queue)) throw new DOMException('No room', 'QuotaExceededError');
    const lane = async () => {
      while (queue.length && !stop.signal.aborted) {
        const f = queue.shift(),
          res = await fetch(f.url, { signal: stop.signal });
        if (!res.ok) throw new Error(`${res.status} ${f.url}`);
        await store.put(f.url, res);
        set({ saved: state.saved + f.bytes });
      }
    };
    await Promise.all([lane(), lane(), lane(), lane()]);
  } catch (err) {
    if (!stop.signal.aborted) {
      console.warn(err);
      problem = err?.name === 'QuotaExceededError' ? 'space' : 'connection';
      stop.abort(); // the other lanes
    }
  }
  set({ phase: 'partial', problem });
  await count().catch(() => {});
  return state.phase === 'complete';
}

export const cancel = () => stopper?.abort();

/** Free the space again. The start of the game stays, and so does the player's progress, which is kept elsewhere. */
export async function remove() {
  const store = await caches.open(list.store);
  await Promise.all(list.files.filter((f) => !f.first).map((f) => store.delete(f.url)));
  await count();
}

/** Switch to the version that is waiting, and load the page again with it. */
export function update() {
  navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
  if (registration?.waiting) registration.waiting.postMessage('update');
  else location.reload(); // another window has switched already
}
