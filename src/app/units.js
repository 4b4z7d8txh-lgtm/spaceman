// Unit-aware text. Content is written in metric with tokens such as [[21.9 km]] or [[464 C]].
import { settings } from './settings.js';

const TABLE = {
  km: { f: 0.621371, to: 'mi' },
  m: { f: 3.28084, to: 'ft' },
  cm: { f: 0.393701, to: 'in' },
  mm: { f: 0.0393701, to: 'in' },
  'km/h': { f: 0.621371, to: 'mph' },
  'km/s': { f: 0.621371, to: 'mi/s' },
  'm/s': { f: 3.28084, to: 'ft/s' },
  'm/s2': { f: 3.28084, to: 'ft/s2' },
  kg: { f: 2.20462, to: 'lb' },
  t: { f: 1.10231, to: 'ton' },
  km2: { f: 0.386102, to: 'mi2' },
  km3: { f: 0.239913, to: 'mi3' },
  bar: { f: 14.5038, to: 'psi' },
  C: { temp: true, to: 'F' }
};

const SHORT = {
  km: 'km',
  m: 'm',
  cm: 'cm',
  mm: 'mm',
  'km/h': 'km/h',
  'km/s': 'km/s',
  'm/s': 'm/s',
  'm/s2': 'm/s²',
  kg: 'kg',
  t: 't',
  km2: 'km²',
  km3: 'km³',
  bar: 'bar',
  C: '°C',
  F: '°F',
  mi: 'mi',
  ft: 'ft',
  in: 'in',
  mph: 'mph',
  'mi/s': 'mi/s',
  'ft/s': 'ft/s',
  'ft/s2': 'ft/s²',
  lb: 'lb',
  ton: 'tons',
  mi2: 'sq mi',
  mi3: 'cu mi',
  psi: 'psi'
};

const WORDS = {
  km: ['kilometre', 'kilometres'],
  m: ['metre', 'metres'],
  cm: ['centimetre', 'centimetres'],
  mm: ['millimetre', 'millimetres'],
  'km/h': ['kilometre an hour', 'kilometres an hour'],
  'km/s': ['kilometre a second', 'kilometres a second'],
  'm/s': ['metre a second', 'metres a second'],
  'm/s2': ['metre per second squared', 'metres per second squared'],
  kg: ['kilogram', 'kilograms'],
  t: ['tonne', 'tonnes'],
  km2: ['square kilometre', 'square kilometres'],
  km3: ['cubic kilometre', 'cubic kilometres'],
  bar: ['bar', 'bars'],
  C: ['degree Celsius', 'degrees Celsius'],
  F: ['degree Fahrenheit', 'degrees Fahrenheit'],
  mi: ['mile', 'miles'],
  ft: ['foot', 'feet'],
  in: ['inch', 'inches'],
  mph: ['mile an hour', 'miles an hour'],
  'mi/s': ['mile a second', 'miles a second'],
  'ft/s': ['foot a second', 'feet a second'],
  'ft/s2': ['foot per second squared', 'feet per second squared'],
  lb: ['pound', 'pounds'],
  ton: ['ton', 'tons'],
  mi2: ['square mile', 'square miles'],
  mi3: ['cubic mile', 'cubic miles'],
  psi: ['pound per square inch', 'pounds per square inch']
};

export const imperial = () => settings.units === 'imperial';

function sigFigs(s) {
  const digits = s.replace(/[^\d.]/g, '').replace(/^0*\.?0*/, '');
  const clean = s.includes('.') ? digits.replace('.', '') : digits.replace(/0+$/, '');
  return Math.min(5, Math.max(2, clean.length));
}

export function formatNumber(n, maxDecimals = 2) {
  const s = n.toLocaleString('en-GB', { maximumFractionDigits: maxDecimals });
  return s === '-0' ? '0' : s.replace('-', '−');
}
/** Rounded to a number of figures, and never written as 1.67e+3. */
export const figures = (n, sig = 3) =>
  n ? formatNumber(roundSig(n, sig), Math.max(0, sig - 1 - Math.floor(Math.log10(Math.abs(n))))) : '0';

function roundSig(n, sig) {
  if (!n) return 0;
  const p = Math.pow(10, sig - Math.ceil(Math.log10(Math.abs(n))));
  return Math.round(n * p) / p;
}

/** Convert a metric quantity written as text. Returns { num, unit } in the active system. */
export function convert(numText, unit) {
  const value = parseFloat(numText.replace(/,/g, '').replace(/−/g, '-'));
  const rule = TABLE[unit];
  if (!imperial() || !rule) return { num: numText.replace(/-/g, '−'), unit, value };
  let v;
  if (rule.temp) v = Math.round(value * 1.8 + 32);
  else v = roundSig(value * rule.f, sigFigs(numText));
  return { num: formatNumber(v, Math.abs(v) < 1 ? 3 : 2).replace(/-/g, '−'), unit: rule.to, value: v };
}

/** [[149.6 million km]]: the scale word stays, unless the converted number drops below one. */
function scaled(numText, scale, unit, mode) {
  const rule = TABLE[unit],
    short = mode === 'speech' || mode === 'long' ? WORDS : null,
    name = (u) => (short && WORDS[u] ? WORDS[u][1] : SHORT[u] || u);
  if (!imperial() || !rule) return `${numText.replace(/-/g, '−')}\u00a0${scale}\u00a0${name(unit)}`;
  if (rule.temp)
    return `${formatNumber(roundSig(parseFloat(numText) * 1.8, sigFigs(numText)))}\u00a0${scale}\u00a0${name(rule.to)}`;
  let v = roundSig(parseFloat(numText.replace(/,/g, '')) * rule.f, sigFigs(numText));
  const size = { thousand: 1e3, million: 1e6, billion: 1e9 }[scale],
    down = { million: 'thousand', billion: 'million' }[scale];
  if (v < 1 && down) {
    v *= 1000;
    return down === 'thousand'
      ? `${formatNumber((v * size) / 1000)}\u00a0${name(rule.to)}`
      : `${formatNumber(v)}\u00a0${down}\u00a0${name(rule.to)}`;
  }
  return `${formatNumber(v)}\u00a0${scale}\u00a0${name(rule.to)}`;
}

/** mode: 'short' (km), 'long' (kilometres) or 'speech'. */
export function quantity(numText, unit, mode = 'short') {
  const big = /^(thousand|million|billion)\s+(\S+)$/.exec(unit);
  if (big) return scaled(numText, big[1], big[2], mode);
  const q = convert(numText, unit);
  const isTemp = q.unit === 'C' || q.unit === 'F';
  if (mode === 'speech') {
    const w = WORDS[q.unit];
    return `${q.num.replace(/−/g, 'minus ').replace(/,/g, '')} ${w ? w[Math.abs(q.value) === 1 ? 0 : 1] : q.unit}`;
  }
  if (mode === 'long' && !isTemp && WORDS[q.unit]) return `${q.num}\u00a0${WORDS[q.unit][Math.abs(q.value) === 1 ? 0 : 1]}`;
  return `${q.num}\u00a0${SHORT[q.unit] || q.unit}`;
}

const TOKEN = /\[\[\s*([-−]?[\d.,]+)\s*([^\]]+?)\s*\]\]/g;

export function render(text, mode = 'short') {
  return text.replace(TOKEN, (_, n, u) => quantity(n, u, mode));
}

/** Very small numbers: 3 × 10⁻⁷. */
const tiny = (v) => {
  const [m, e] = v.toExponential(0).split('e-');
  return `${m} × 10⁻${[...e].map((d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[d]).join('')}`;
};

/** Seconds as minutes or hours, rounded before splitting so that nothing ever reads 60. */
export function clock(s) {
  const whole = Math.round(s);
  if (whole < 3600) return `${Math.floor(whole / 60)} min ${String(whole % 60).padStart(2, '0')} s`;
  const m = Math.round(s / 60);
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`;
}

/** Live read-outs: value in SI, formatted for the active system. */
export const fmt = {
  length(m) {
    if (imperial()) {
      const ft = m * 3.28084;
      return Math.abs(ft) < 5280 ? `${formatNumber(ft, Math.abs(ft) < 10 ? 1 : 0)} ft` : `${formatNumber(ft / 5280, 1)} mi`;
    }
    return Math.abs(m) < 1000
      ? `${formatNumber(m, Math.abs(m) < 10 ? 1 : 0)} m`
      : `${formatNumber(m / 1000, Math.abs(m) < 1e5 ? 1 : 0)} km`;
  },
  km(km) {
    const v = imperial() ? km * 0.621371 : km,
      big = v >= 1e9 ? [1e9, 'billion'] : v >= 1e6 ? [1e6, 'million'] : null;
    if (big) {
      const n = v / big[0];
      return `${formatNumber(n, n < 10 ? 2 : n < 100 ? 1 : 0)} ${big[1]} ${imperial() ? 'miles' : 'km'}`;
    }
    return `${formatNumber(v, v < 100 ? 1 : 0)} ${imperial() ? 'mi' : 'km'}`;
  },
  speed(ms) {
    if (imperial()) return Math.abs(ms) < 90 ? `${formatNumber(ms * 3.28084, 1)} ft/s` : `${formatNumber(ms * 2.23694, 0)} mph`;
    return Math.abs(ms) < 1000 ? `${formatNumber(ms, 1)} m/s` : `${formatNumber(ms / 1000, 2)} km/s`;
  },
  /** Climbing and falling: always metres or feet per second. */
  rate(ms) {
    return imperial() ? `${formatNumber(ms * 3.28084, ms < 3 ? 1 : 0)} ft/s` : `${formatNumber(ms, ms < 10 ? 1 : 0)} m/s`;
  },
  temp(c) {
    return imperial() ? `${formatNumber(c * 1.8 + 32, 0).replace('-', '−')} °F` : `${formatNumber(c, 0).replace('-', '−')} °C`;
  },
  accel(g) {
    return imperial() ? `${formatNumber(g * 3.28084, 2)} ft/s²` : `${formatNumber(g, g < 0.1 ? 4 : 2)} m/s²`;
  },
  force(n) {
    return imperial() ? `${figures(n * 0.224809)} lb` : `${figures(n)} N`;
  },
  /** Gases in kilograms per cubic metre, rock in grams per cubic centimetre. */
  density(d) {
    if (imperial()) return `${figures(d * 0.062428)} lb/ft³`;
    return d >= 500 ? `${figures(d / 1000, 4)} g/cm³` : `${figures(d)} kg/m³`;
  },
  /** Change of temperature with depth, from kelvins per kilometre. */
  lapse(k) {
    return imperial() ? `${figures(k * 1.8 * 1.609344, 2)} °F per mi` : `${figures(k, 2)} °C per km`;
  },
  pressure(pa) {
    if (pa <= 0) return 'Vacuum';
    if (imperial()) {
      const psi = pa / 6894.76;
      return `${psi > 0.1 ? formatNumber(psi, 1) : psi > 0.001 ? formatNumber(psi, 4) : tiny(psi)} psi`;
    }
    if (pa >= 1e5) return `${formatNumber(pa / 1e5, 1)} bar`;
    return `${pa >= 1 ? formatNumber(pa, 0) : pa >= 0.095 ? formatNumber(pa, 1) : tiny(pa)} Pa`;
  },
  duration(s) {
    s = Math.max(0, s);
    return s < 59.5 ? `${formatNumber(s, s < 10 ? 1 : 0)} s` : clock(s);
  }
};
