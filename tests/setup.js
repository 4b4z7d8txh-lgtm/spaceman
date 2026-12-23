// A few browser globals, so the game's own modules can run in Node.
import { readFileSync } from 'node:fs';

const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
  clear: () => store.clear()
};
globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
globalThis.addEventListener = () => {};
globalThis.document = {
  hidden: false,
  baseURI: 'http://localhost/',
  addEventListener() {},
  documentElement: { style: { setProperty() {} }, dataset: {} }
};
Object.defineProperty(globalThis, 'navigator', { value: { language: 'en-GB' }, configurable: true });

export const root = new URL('../', import.meta.url);
export const content = JSON.parse(readFileSync(new URL('public/data/planets.json', root), 'utf8'));
export const worlds = content.order.map((id) => ({ id, ...content.worlds[id] }));
export const cards = worlds.flatMap((w) => w.cards.map((c) => ({ ...c, world: w.id })));

const syllables = (word) => {
  let w = word.toLowerCase().replace(/[^a-z]/g, '');
  if (w.length <= 3) return 1;
  w = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').replace(/^y/, '');
  return Math.max(1, (w.match(/[aeiouy]{1,2}/g) || []).length);
};
/** Flesch-Kincaid grade level (add about five for age) and the length of the longest sentence. Numbers count as one short word. */
export function reading(text) {
  const t = text.replace(/\[\[[^\]]+\]\]/g, 'ten metres').replace(/\d[\d,.]*\d|\d/g, 'ten');
  const sentences = t.split(/[.!?]+(?:\s|$)/).filter((s) => s.trim()),
    words = t.split(/\s+/).filter((w) => /[a-z]/i.test(w));
  return {
    grade:
      (0.39 * words.length) / sentences.length + (11.8 * words.reduce((n, w) => n + syllables(w), 0)) / words.length - 15.59,
    longest: Math.max(...sentences.map((s) => s.trim().split(/\s+/).length)),
    words: words.length
  };
}
