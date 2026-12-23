// Small DOM helpers. h('button.btn', { onclick }, 'Go') builds elements without a framework.
export function h(spec, attrs = null, ...kids) {
  const [tag, ...cls] = spec.split('.');
  const el = document.createElement(tag || 'div');
  if (cls.length) el.className = cls.join(' ');
  if (attrs && (typeof attrs !== 'object' || attrs instanceof Node || Array.isArray(attrs))) {
    kids.unshift(attrs);
    attrs = null;
  }
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object') for (const [p, x] of Object.entries(v)) el.style.setProperty(p, x);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k === 'class') el.classList.add(...v.split(' ').filter(Boolean));
    else if (k in el && typeof v !== 'string' && k !== 'role') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  add(el, kids);
  return el;
}

function add(el, kids) {
  for (const k of kids.flat(Infinity)) if (k != null && k !== false) el.append(k instanceof Node ? k : String(k));
  return el;
}

export const clear = (el) => {
  el.replaceChildren();
  return el;
};

const PATHS = {
  map: '<circle cx="12" cy="12" r="2.4"/><ellipse cx="12" cy="12" rx="9.5" ry="4.2" transform="rotate(-24 12 12)"/><circle cx="19.2" cy="6.6" r="1.3"/>',
  album:
    '<rect x="3.5" y="5" width="9" height="13" rx="1.4"/><path d="M15.5 6.4l3.7 1a1.4 1.4 0 011 1.7l-2.4 8.9a1.4 1.4 0 01-1.7 1"/>',
  log: '<path d="M5 6h14M5 11h14M5 16h9"/>',
  settings: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  pause: '<path d="M9 5.5v13M15 5.5v13"/>',
  play: '<path d="M8 5.5l10 6.5-10 6.5z"/>',
  sound: '<path d="M4 10v4h3.5L12 18V6L7.5 10zM15.5 9a4.2 4.2 0 010 6M18 6.5a8 8 0 010 11"/>',
  mute: '<path d="M4 10v4h3.5L12 18V6L7.5 10zM16 10l4.5 4.5M20.5 10L16 14.5"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  back: '<path d="M14.5 5.5L8 12l6.5 6.5"/>',
  next: '<path d="M9.5 5.5L16 12l-6.5 6.5"/>',
  flip: '<path d="M4 12a8 8 0 0113.7-5.6L20 8.6M20 4v4.6h-4.6M20 12a8 8 0 01-13.7 5.6L4 15.4M4 20v-4.6h4.6"/>',
  read: '<path d="M4.5 10v4h3l4 3.4V6.6L7.5 10zM15 9.2a4 4 0 010 5.6"/><path d="M17.8 6.8h2.7M18.8 12h2.4M17.8 17.2h2.7"/>',
  stop: '<rect x="7" y="7" width="10" height="10" rx="1"/>',
  search: '<circle cx="10.8" cy="10.8" r="5.8"/><path d="M15.2 15.2L20 20"/>',
  lock: '<rect x="6" y="11" width="12" height="8.5" rx="1.4"/><path d="M8.5 11V8.3a3.5 3.5 0 017 0V11"/>',
  check: '<path d="M5 12.8l4.4 4.2L19 7.5"/>',
  hand: '<path d="M12 3.5v3M12 17.5v3M3.5 12h3M17.5 12h3"/><circle cx="12" cy="12" r="3.6"/>',
  save: '<path d="M12 4v10.500M7 10l5 4.800L17 10M4.500 16v3.500h15V16"/>',
  up: '<path d="M12 19V5.5M6 11l6-5.8L18 11"/>',
  down: '<path d="M12 5v13.5M6 13l6 5.8 6-5.8"/>',
  run: '<path d="M5 6l6 6-6 6M12.5 6l6 6-6 6"/>',
  eye: '<path d="M2.8 12S6.3 6 12 6s9.2 6 9.2 6-3.500 6-9.200 6-9.200-6-9.200-6z"/><circle cx="12" cy="12" r="2.6"/>',
  pulse:
    '<circle cx="12" cy="12" r="2"/><path d="M7.600 16.400a6.200 6.200 0 010-8.800M16.400 7.600a6.200 6.200 0 010 8.800M4.700 19.300a10.300 10.300 0 010-14.600M19.300 4.700a10.300 10.300 0 010 14.600"/>',
  gauge: '<path d="M4 17a8.500 8.500 0 1116 0"/><path d="M12 14.500l4-5"/>',
  full: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  unfull: '<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>',
  help: '<path d="M9 9.200a3 3 0 115.400 1.800c-.9 1.100-2.400 1.400-2.400 3.200"/><path d="M12 17.800v.1"/><circle cx="12" cy="12" r="9.200"/>',
  quiz: '<path d="M4 6.500l2 2 3-3.500M4 16l2 2 3-3.500M12.500 7H20M12.500 16.500H20"/>',
  home: '<path d="M4 11.500L12 5l8 6.500M6.500 10v9h11v-9"/>',
  rocket:
    '<path d="M12 3c3 2.500 4 6 4 9.500l-1.500 3h-5L8 12.500C8 9 9 5.500 12 3zM8 12l-3 4 3.500-.6M16 12l3 4-3.500-.6M12 18.500V21"/>',
  ship: '<path d="M9.500 4h5l2.500 7H7zM8 11v5h8v-5M8.500 16L5 21M15.500 16l3.500 5M12 16v3"/>',
  info: '<circle cx="12" cy="12" r="9.200"/><path d="M12 11v5.500M12 7.600v.1"/>'
};

export function icon(name) {
  const t = document.createElement('template');
  t.innerHTML = `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${PATHS[name] || ''}</svg>`;
  return t.content.firstChild;
}

export function iconButton(name, label, onclick, extra = {}) {
  return h('button.iconbtn', { type: 'button', 'aria-label': label, title: label, onclick, ...extra }, icon(name));
}

export const focusables = (root) =>
  [...root.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter(
    (e) => !e.disabled && !e.closest('[hidden], [inert]') && e.getClientRects().length
  );
