// Small phrases built from numbers.
import { data } from '../app/data.js';
import { clock, fmt, formatNumber } from '../app/units.js';
import { defaultLevel, pick } from '../app/level.js';
import { realDistance } from '../worlds/orbits.js';

export const coords = (lat, lon) =>
  `${Math.abs(lat).toFixed(1)}° ${lat >= 0 ? 'N' : 'S'}, ${Math.abs(lon).toFixed(1)}° ${lon >= 0 ? 'E' : 'W'}`;

/** Light travel time over a distance in km. */
export function signalDelay(km) {
  const s = km / 299792.458;
  return s < 1 ? 'Under 1 s' : s < 60 ? `${s.toFixed(1)} s` : s < 5400 ? `${Math.round(s / 60)} min` : clock(s);
}

/** What Navigation says on the way from one world to another. loose: the ship was flying free, near world a. */
export function trip(a, b, km, loose = false) {
  const A = data.worlds[a],
    B = data.worlds[b],
    same = (A.parent || a) === (B.parent || b);
  if (a === b)
    return {
      explorer: `Back to ${B.id === 'moon' || B.id === 'sun' ? 'the ' : ''}${B.name}.`,
      scientist: `Returning to orbit. Range to ${B.name}: ${fmt.km(km)}.`
    };
  if (same)
    return {
      explorer: `${the(B)} is ${fmt.km(km)} from here. That is a short hop in space.`,
      scientist: loose
        ? `Autopilot on. Range to ${B.name}: ${fmt.km(km)}.`
        : `Transfer between ${A.name} and ${B.name}: orbital separation ${fmt.km(km)}.`
    };
  return (data.worlds[B.parent] || B).trip || null;
}
export const the = (w) => (w.id === 'moon' || w.id === 'sun' ? `The ${w.name}` : w.name);

const hours = (h) => {
  const a = Math.abs(h);
  return a < 48 ? `${formatNumber(a, 1)} hours` : `${formatNumber(a / 24, a / 24 < 20 ? 1 : 0)} Earth days`;
};

/** Headline figures for a world, worded for the current reading level. */
export function factRows(w) {
  const f = w.facts,
    sci = defaultLevel() === 'scientist',
    out = [],
    g = f.gravity / 9.81,
    t = f.temp;
  if (w.id !== 'earth' && w.id !== 'sun') out.push(['Radio delay to Earth', signalDelay(realDistance(w.id, 'earth'))]);
  out.push([
    'Width',
    `${fmt.km(f.radius * 2)}${w.id === 'earth' ? '' : `, ${formatNumber(f.radius / 6371, f.radius < 637 ? 3 : 1)} × Earth`}`
  ]);
  if (w.id !== 'sun')
    out.push(['Gravity', sci ? fmt.accel(f.gravity) : g < 0.01 ? 'Almost none' : `${formatNumber(g * 100, 0)}% of Earth’s`]);
  out.push([
    'Temperature',
    t.min != null && t.max != null
      ? `${fmt.temp(t.min)} to ${fmt.temp(t.max)}`
      : t.max != null
        ? `${fmt.temp(t.mean)}, lava ${fmt.temp(t.max)}`
        : fmt.temp(t.mean ?? t.min)
  ]);
  out.push(['Air', pick(f.air)]);
  if (f.day) out.push([w.parent || w.id === 'sun' ? 'Turns once in' : 'Day, sunrise to sunrise', hours(f.solarDay || f.day)]);
  if (f.year)
    out.push([
      'Year',
      f.year < 700
        ? `${formatNumber(f.year, 0)} Earth days`
        : `${formatNumber(f.year / 365.25, f.year < 8000 ? 1 : 0)} Earth years`
    ]);
  if (f.period) out.push([`Goes round ${data.worlds[w.parent].name} in`, hours(f.period * 24)]);
  if (f.moons) out.push(['Known moons', String(f.moons)]);
  return out;
}
