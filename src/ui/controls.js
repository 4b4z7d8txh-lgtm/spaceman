// Form controls bound to a setting.
import { h } from './dom.js';
import { settings, setSetting } from '../app/settings.js';

let n = 0;

/** Segmented choice. options: [[value, label, hint]] */
export function choice(label, key, options, note) {
  const name = `c${++n}`;
  return h(
    'fieldset.field.choice',
    null,
    h('legend', label),
    note ? h('p.note', note) : null,
    h(
      'div.seg',
      null,
      options.map(([v, text]) =>
        h(
          'label',
          null,
          h('input', {
            type: 'radio',
            name,
            value: String(v),
            checked: settings[key] === v,
            onchange: () => setSetting(key, v)
          }),
          h('span', text)
        )
      )
    )
  );
}

export function toggle(label, key, note, { get, set } = {}) {
  const id = `t${++n}`,
    on = get ? get() : settings[key];
  return h(
    'div.field.toggle',
    null,
    h('label', { for: id }, label, note ? h('small', note) : null),
    h('input', {
      id,
      type: 'checkbox',
      role: 'switch',
      checked: on,
      onchange: (e) => (set ? set(e.target.checked) : setSetting(key, e.target.checked))
    })
  );
}

export function slider(label, key, { min = 0, max = 1, step = 0.05, format = (v) => `${Math.round(v * 100)}%` } = {}) {
  const id = `s${++n}`,
    out = h('span.num', { 'aria-hidden': 'true' }, format(settings[key]));
  const fill = (v) => (((v - min) / (max - min)) * 100).toFixed(1) + '%';
  return h(
    'div.field.slider',
    null,
    h('label', { for: id }, label),
    out,
    h('input', {
      id,
      type: 'range',
      min: String(min),
      max: String(max),
      step: String(step),
      value: String(settings[key]),
      'aria-valuetext': format(settings[key]),
      style: { '--v': fill(settings[key]) },
      oninput: (e) => {
        const v = +e.target.value;
        e.target.style.setProperty('--v', fill(v));
        e.target.setAttribute('aria-valuetext', format(v));
        out.textContent = format(v);
        setSetting(key, v);
      }
    })
  );
}
