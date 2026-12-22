// Progress, saved on this device only. If storage is unavailable the game still runs in memory.
import { bus } from './events.js';

const KEY = 'spaceman.save.v1';

const fresh = () => ({
  version: 1,
  firstRunDone: false,
  launched: false,
  tutorial: {},
  cards: {},        // cardId -> { at }
  cardLevel: {},    // cardId -> 'explorer' | 'scientist', the reader's last choice for that card
  visited: {},      // worldId -> { orbit, surface, landings }
  quiz: {},         // worldId -> { explorer: best, scientist: best }
  auto: 0,          // reading-level score used by Auto mode
  met: 0,           // mission elapsed time in seconds
  log: [],
  last: null        // last world visited
});

let memory = null;

function read() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...fresh(), ...JSON.parse(raw) };
  } catch { /* private mode or blocked storage */ }
  return fresh();
}

export const save = read();

let timer = 0;
export function persist(now = false) {
  clearTimeout(timer);
  const write = () => {
    memory = JSON.stringify(save);
    try { localStorage.setItem(KEY, memory); } catch { /* keep the in-memory copy */ }
  };
  if (now) write(); else timer = setTimeout(write, 250);
}

export function hasCard(id) { return !!save.cards[id]; }

export function collectCard(id) {
  if (save.cards[id]) return false;
  save.cards[id] = { at: Date.now() };
  persist();
  bus.emit('card', id);
  return true;
}

export function markVisited(world, kind) {
  const v = save.visited[world] || (save.visited[world] = { orbit: 0, surface: 0 });
  const first = !v[kind];
  v[kind] = (v[kind] || 0) + 1;
  save.last = world;
  persist();
  bus.emit('visited', { world, kind, first });
  return first;
}

export function recordQuiz(world, tier, score, total) {
  const q = save.quiz[world] || (save.quiz[world] = {});
  const best = q[tier]?.score ?? -1;
  if (score > best) q[tier] = { score, total };
  persist();
  bus.emit('quiz', { world, tier, score, total });
}

export function resetProgress() {
  const keep = { firstRunDone: save.firstRunDone };
  for (const k of Object.keys(save)) delete save[k];
  Object.assign(save, fresh(), keep);
  persist(true);
  bus.emit('reset');
}

addEventListener('pagehide', () => persist(true));
document.addEventListener('visibilitychange', () => { if (document.hidden) persist(true); });
