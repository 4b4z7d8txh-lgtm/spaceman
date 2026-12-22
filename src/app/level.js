// Two reading levels, one rule for choosing between them.
//
// Auto starts at Explorer and learns only from what the reader does here: opening the Scientist side of cards and
// passing Scientist quizzes moves it up, going back to Explorer moves it down. Nothing about the player is asked for.
import { settings } from './settings.js';
import { save, persist } from './store.js';
import { bus } from './events.js';

export const LEVELS = ['explorer', 'scientist'];

export function defaultLevel() {
  if (settings.level !== 'auto') return settings.level;
  return save.auto >= 3 ? 'scientist' : 'explorer';
}

/** The level to show for one card: the reader's own last choice for it, otherwise the default. */
export function cardLevel(cardId) {
  return save.cardLevel[cardId] || defaultLevel();
}

export function chooseCardLevel(cardId, level) {
  save.cardLevel[cardId] = level;
  nudge(level === 'scientist' ? 1 : -1);
  persist();
}

export function nudge(amount) {
  const before = defaultLevel();
  save.auto = Math.max(-2, Math.min(6, save.auto + amount));
  persist();
  if (defaultLevel() !== before) bus.emit('level', defaultLevel());
}

/** Pick the right side of a { explorer, scientist } pair. */
export function pick(pair, level = defaultLevel()) {
  if (pair == null) return '';
  if (typeof pair === 'string') return pair;
  return pair[level] ?? pair.explorer ?? '';
}
