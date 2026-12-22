// Mission Control's detailed log.
import { h } from './dom.js';
import { panel } from './shell.js';
import { save } from '../app/store.js';

const stamp = (t) =>
  `${String(Math.floor(t / 3600)).padStart(3, '0')}:${String(Math.floor(t / 60) % 60).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;

export function showLog(app) {
  let entry;
  const rows = [...save.log].reverse().map((l) => h('li', null, h('time.num', stamp(l.t)), h('b', l.who), h('p', l.text)));
  const body = h(
    'div.scroll',
    { tabindex: '0' },
    rows.length ? h('ol.log', rows) : h('p.note', 'The log is empty. It fills as you fly, land and make discoveries.')
  );
  entry = app.ui.open(panel('Mission Control log', body, { cls: 'mid', onclose: () => entry.close() }), {
    label: 'Mission Control log'
  });
}
