// Player settings, stored separately from progress so a reset never touches accessibility choices.
import { bus } from './events.js';

// The keys keep the game's first name, Spaceman: a new key would lose what players have saved.
const KEY = 'spaceman.settings.v1';

export const DEFAULTS = {
  level: 'auto', // explorer | scientist | auto
  units: 'metric', // metric | imperial
  quality: 'auto', // auto | low | medium | high | ultra
  textSize: 1, // 0.9 | 1 | 1.2 | 1.45
  font: 'standard', // standard | dyslexia
  reduceMotion: 'system', // system | on | off
  muted: false,
  volMaster: 0.8,
  volMusic: 0.6,
  volEffects: 0.8,
  volVoice: 1,
  voiceRate: 1,
  autoRead: false,
  view: 'third', // third | first
  sensitivity: 1,
  invertY: false,
  hints: true,
  telemetry: false,
  descentAssist: true
};

const media = matchMedia('(prefers-reduced-motion: reduce)');

const CHOICES = {
  level: ['explorer', 'scientist', 'auto'],
  units: ['metric', 'imperial'],
  quality: ['auto', 'low', 'medium', 'high', 'ultra'],
  textSize: [0.9, 1, 1.2, 1.45],
  font: ['standard', 'dyslexia'],
  reduceMotion: ['system', 'on', 'off'],
  view: ['third', 'first']
};

/** Values that make no sense, from a damaged or hand-edited entry, fall back to the default. */
function read() {
  const out = { ...DEFAULTS };
  try {
    const old = JSON.parse(localStorage.getItem(KEY) || '{}');
    for (const k of Object.keys(out)) {
      const v = old[k];
      if (typeof v !== typeof out[k] || (CHOICES[k] && !CHOICES[k].includes(v))) continue;
      if (typeof v !== 'number' || (v >= 0 && v <= 4)) out[k] = v;
    }
  } catch {
    /* private mode, blocked storage or unreadable data */
  }
  return out;
}

export const settings = read();

if (!localStorageHasUnits() && /^(en-US|en-LR|my)/.test(navigator.language || '')) settings.units = 'imperial';

function localStorageHasUnits() {
  try {
    return 'units' in JSON.parse(localStorage.getItem(KEY) || '{}');
  } catch {
    return false;
  }
}

export function reducedMotion() {
  return settings.reduceMotion === 'on' || (settings.reduceMotion === 'system' && media.matches);
}

/** Everything on the glass grows with large windows, so that it can still be read from a chair. */
export let zoom = 1;

export function applySettings() {
  const root = document.documentElement;
  zoom = Math.min(1.9, Math.max(1, Math.min(innerWidth / 1700, innerHeight / 950)));
  root.style.setProperty('--zoom', zoom.toFixed(3));
  root.style.setProperty('--text-scale', settings.textSize);
  root.dataset.font = settings.font;
  root.dataset.motion = reducedMotion() ? 'reduced' : 'full';
  // Large text on a narrow phone, or on one held sideways: labels then grow less than captions, lessons and cards do.
  root.classList.toggle('tight', innerWidth < 336 * settings.textSize);
  root.classList.toggle('short', innerWidth > innerHeight && innerHeight < 300 * settings.textSize);
}
addEventListener('resize', applySettings);

export function setSetting(key, value) {
  if (settings[key] === value) return;
  settings[key] = value;
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    /* session only */
  }
  applySettings();
  bus.emit('setting', { key, value });
  bus.emit(`setting:${key}`, value);
}

media.addEventListener?.('change', () => {
  applySettings();
  bus.emit('setting:reduceMotion', settings.reduceMotion);
});
