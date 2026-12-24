// Progress, saved on this device only. If storage is unavailable the game still runs in memory.
import { bus } from './events.js';

// The keys keep the game's first name, Spaceman: a new key would lose what players have saved.
const KEY = 'spaceman.save.v1';

const fresh = () => ({
  version: 1,
  firstRunDone: false,
  launched: false,
  tutorial: {},
  cards: {}, // cardId -> { at }
  cardLevel: {}, // cardId -> 'explorer' | 'scientist', the reader's last choice for that card
  visited: {}, // worldId -> { orbit, surface, landings }
  quiz: {}, // worldId -> { explorer: best, scientist: best }
  auto: 0, // reading-level score used by Auto mode
  met: 0, // mission elapsed time in seconds
  log: [],
  last: null // last world visited
});

const kind = (v) => (Array.isArray(v) ? 'list' : v === null ? 'nothing' : typeof v);
const entry = (v) => kind(v) === 'object';

/** Damaged or hand-edited entries are left out, so a bad file never stops the game. */
function read() {
  const out = fresh();
  try {
    const old = JSON.parse(localStorage.getItem(KEY) || '{}');
    for (const k of Object.keys(out)) if (kind(old[k]) === (k === 'last' ? 'string' : kind(out[k]))) out[k] = old[k];
    for (const k of ['cards', 'visited', 'quiz'])
      out[k] = Object.fromEntries(Object.entries(out[k]).filter(([, v]) => entry(v)));
    out.log = out.log.filter((l) => entry(l) && l.t >= 0 && typeof l.text === 'string');
  } catch {
    /* private mode, blocked storage or unreadable data */
  }
  return out;
}

export const save = read();

let timer = 0;
export function persist(now = false) {
  clearTimeout(timer);
  const write = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify(save));
    } catch {
      /* keep the in-memory copy */
    }
  };
  if (now) write();
  else timer = setTimeout(write, 250);
}

export function hasCard(id) {
  return !!save.cards[id];
}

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
document.addEventListener('visibilitychange', () => {
  if (document.hidden) persist(true);
});
