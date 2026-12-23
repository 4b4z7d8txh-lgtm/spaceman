import test from 'node:test';
import assert from 'node:assert/strict';
import { content } from './setup.js';
const { settings } = await import('../src/app/settings.js'),
  { figures, render, fmt } = await import('../src/app/units.js');
const plain = (s) => s.replace(/\u00a0/g, ' '),
  as = (units, text, mode) => {
    settings.units = units;
    return plain(render(text, mode));
  };

test('metric text is left as written', () => {
  assert.equal(as('metric', 'It is [[21.9 km]] high.'), 'It is 21.9 km high.');
  assert.equal(as('metric', '[[-170 C]]'), '−170 °C');
  assert.equal(as('metric', '[[2 km]]', 'long'), '2 kilometres');
  assert.equal(as('metric', '[[1 km]]', 'long'), '1 kilometre');
});

test('imperial text is converted and rounded to match the original precision', () => {
  assert.equal(as('imperial', '[[21.9 km]]'), '13.6 mi');
  assert.equal(as('imperial', '[[464 C]]'), '867 °F');
  assert.equal(as('imperial', '[[100 km/h]]'), '62 mph');
  assert.equal(as('imperial', '[[900 m]]'), '3,000 ft');
});

test('large numbers keep their scale word', () => {
  assert.equal(as('imperial', '[[149.6 million km]]'), '92.96 million mi');
  assert.equal(as('imperial', '[[1 million km]]'), '620,000 mi');
  assert.equal(as('imperial', '[[15 million C]]', 'long'), '27 million degrees Fahrenheit');
  assert.equal(as('metric', '[[25.9 billion km]]', 'speech'), '25.9 billion kilometres');
});

test('speech spells everything out', () => {
  assert.equal(as('metric', '[[-179 C]]', 'speech'), 'minus 179 degrees Celsius');
  assert.equal(as('metric', '[[9.8 m/s2]]', 'speech'), '9.8 metres per second squared');
});

test('every unit token in the content is understood', () => {
  const text = JSON.stringify(content),
    tokens = [...text.matchAll(/\[\[[^\]]*\]\]/g)].map((m) => m[0]);
  assert.ok(tokens.length > 300);
  for (const units of ['metric', 'imperial'])
    for (const t of tokens) {
      const out = as(units, t);
      assert.ok(!out.includes('[['), t);
      assert.ok(!/NaN|undefined/.test(out), `${t} gives ${out}`);
    }
  settings.units = 'imperial';
  for (const t of tokens) assert.notEqual(as('imperial', t), as('metric', t), `${t} is not converted`);
});

test('live read-outs switch units', () => {
  settings.units = 'metric';
  assert.equal(fmt.length(1500), '1.5 km');
  assert.equal(fmt.temp(-63), '−63 °C');
  assert.equal(fmt.pressure(0), 'Vacuum');
  assert.equal(fmt.pressure(9.2e6), '92 bar');
  settings.units = 'imperial';
  assert.equal(fmt.temp(0), '32 °F');
  assert.match(fmt.length(1609.344 * 2), /^2 mi$/);
  settings.units = 'metric';
});

test('weights, densities and warming read as plain numbers in both systems', () => {
  settings.units = 'metric';
  assert.equal(fmt.force(170 * 9.81), '1,670 N');
  assert.equal(fmt.force(170 * 0.0057), '0.969 N');
  assert.equal(fmt.density(5513), '5.513 g/cm³');
  assert.equal(fmt.density(0.1634), '0.163 kg/m³');
  assert.equal(fmt.lapse(2), '2 °C per km');
  assert.equal(figures(40000), '40,000');
  assert.equal(figures(0.0581), '0.0581');
  settings.units = 'imperial';
  assert.equal(fmt.force(170 * 9.81), '375 lb');
  assert.equal(fmt.density(1000), '62.4 lb/ft³');
  assert.equal(fmt.lapse(2), '5.8 °F per mi');
  settings.units = 'metric';
  assert.equal(fmt.length(-1.24), '−1.2 m');
  assert.equal(fmt.length(-0.01), '0 m');
});

test('durations never read 60 minutes or 60 seconds', () => {
  assert.equal(fmt.duration(7199), '2 h 00 min');
  assert.equal(fmt.duration(3599.7), '1 h 00 min');
  assert.equal(fmt.duration(119.6), '2 min 00 s');
  assert.equal(fmt.duration(59.7), '1 min 00 s');
  for (let s = 1; s < 20000; s += 7.3) assert.doesNotMatch(fmt.duration(s), /\b60 (s|min)\b/);
});

test('very thin air is written with a power of ten', () => {
  settings.units = 'metric';
  assert.equal(fmt.pressure(3e-10), '3 × 10⁻¹⁰ Pa');
  assert.equal(fmt.pressure(636), '636 Pa');
  settings.units = 'imperial';
  assert.equal(fmt.pressure(636), '0.0922 psi');
  assert.match(fmt.pressure(1e-9), /^1 × 10⁻¹³ psi$/);
  settings.units = 'metric';
});
