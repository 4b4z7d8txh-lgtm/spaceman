// Settings, Offline: install the game as an app and download all of it.
import { h } from './dom.js';
import { state, onChange, install, byHand, count, download, cancel, remove, update } from '../app/offline.js';

const mb = (bytes) => `${Math.round(bytes / 1e6)} MB`;
const HOW = {
  apple: 'Open the Share menu of your browser and choose Add to Home Screen.',
  mac: 'In Safari, open the File menu and choose Add to Dock.',
  other: 'Open the menu of your browser and look for Install or Add to Home Screen. Not every browser offers it.'
};

/** Returns the parts of the page, and a function that ends their updates. */
export function offlinePage(app) {
  const button = (label, onclick, cls = '') => h(`button.btn${cls}`, { type: 'button', onclick }, label);
  const hand = byHand();

  const fresh = h(
    'div.field.stack',
    null,
    h('h3', 'New version'),
    h('p.note', 'A new version of the game is ready. Your progress is kept.'),
    button('Restart with the new version', update)
  );

  const appNote = h('p.note'),
    add = button('Install Spaceman', () => install(), '.primary');
  const appPart = h('div.field.stack', null, h('h3', 'Install as an app'), appNote, add);

  const note = h('p.note', { role: 'status' }),
    figure = h('p.note'),
    fill = h('i'),
    bar = h('div.meter', { role: 'progressbar', 'aria-label': 'Download', 'aria-valuemin': '0', 'aria-valuemax': '100' }, fill);
  const get = button('Download the whole game', async () => {
    if (await download()) app.ui.toast('The whole game is on this device.');
  });
  const stop = button('Stop the download', cancel),
    drop = button('Remove the download', remove);
  const filePart = h(
    'div.field.stack',
    null,
    h('h3', 'Play without a connection'),
    note,
    bar,
    figure,
    h('div.row', null, get, stop, drop)
  );

  const text = (el, s) => {
    if (el.textContent !== s) el.textContent = s; // a screen reader speaks only what is new
  };
  const show = () => {
    const { phase, bytes, saved, problem } = state,
      held = document.activeElement,
      loading = phase === 'loading',
      partial = phase === 'partial';
    fresh.hidden = !state.update;
    text(
      appNote,
      state.installed
        ? 'Spaceman is installed on this device.'
        : `The game gets its own icon and opens without the browser bars. ${state.prompt ? '' : HOW[hand]}`.trim()
    );
    add.hidden = state.installed || !state.prompt;
    text(
      note,
      phase === 'starting'
        ? 'Saving the start of the game on this device.'
        : phase === 'failed'
          ? 'This browser could not save the game. Check your connection, then reload the page. Private windows often do not allow it.'
          : loading
            ? 'Downloading. You can go on playing.'
            : phase === 'complete'
              ? 'The whole game is on this device. It works without a connection.'
              : problem === 'space'
                ? 'There is not enough free space on this device for the whole game.'
                : problem
                  ? 'The download stopped. Check your connection and try again. What has arrived is kept.'
                  : `The launch and Earth's orbit work without a connection, and so do places you have visited. Download the rest to go anywhere.${
                      hand === 'apple' && !state.installed
                        ? ' Add the game to the Home Screen first and download it there, because the app keeps its own files.'
                        : ''
                    }`
    );
    const part = bytes ? saved / bytes : 0;
    bar.hidden = figure.hidden = !(loading || partial);
    bar.setAttribute('aria-valuenow', String(Math.floor(part * 100)));
    fill.style.transform = `scaleX(${part})`;
    text(figure, `${mb(saved)} of ${mb(bytes)} on this device`);
    get.hidden = !partial;
    stop.hidden = !loading;
    drop.hidden = !(phase === 'complete' || (partial && state.extra));
    // The button in use may just have gone. Keep the keyboard in the same place.
    if (held?.hidden && filePart.contains(held)) [get, stop, drop].find((b) => !b.hidden)?.focus();
  };
  show();
  const off = onChange(show);
  count().catch(() => {});
  return { parts: [fresh, appPart, filePart], off };
}
