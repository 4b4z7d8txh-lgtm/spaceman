// Entry point: builds the shared app object and hands over to the game.
import './styles/base.css';
import './styles/screens.css';
import './styles/hud.css';
import './styles/cards.css';
import './styles/contrast.css';
import { Input } from './app/input.js';
import { Director } from './app/director.js';
import { Game } from './app/game.js';
import { Shell } from './ui/shell.js';
import { AudioEngine } from './audio/engine.js';
import { applySettings } from './app/settings.js';
import { stayAwake } from './app/screen.js';
import { speech } from './audio/speech.js';
import { start as keepOffline } from './app/offline.js';
import { preload } from './app/preload.js';

const boot = document.getElementById('boot');

function fail(title, text) {
  boot.replaceChildren(
    Object.assign(document.createElement('h1'), { textContent: title }),
    Object.assign(document.createElement('p'), { textContent: text })
  );
  boot.classList.add('failed');
}

/** Fetch the whole game, with a line that shows how far it is. If the connection breaks, the player can go on from there. */
async function fetchAll() {
  const mb = (n) => Math.round(n / 1e6),
    fill = document.createElement('i'),
    bar = document.createElement('div'),
    note = document.createElement('p');
  bar.className = 'bar';
  bar.setAttribute('role', 'progressbar');
  bar.setAttribute('aria-label', 'Loading');
  bar.append(fill);
  const show = () => boot.replaceChildren('Loading Spaceman', bar, note);
  show();
  for (const face of document.fonts || []) face.load().catch(() => {});
  for (;;)
    try {
      return await preload((have, total) => {
        fill.style.transform = `scaleX(${have / total})`;
        bar.setAttribute('aria-valuenow', String(Math.floor((have / total) * 100)));
        note.textContent = `${mb(have)} of ${mb(total)} MB. After this, nothing more has to load.`;
      });
    } catch (err) {
      console.error(err);
      fail('The game did not load completely', 'Check your connection. What has arrived is kept.');
      const again = Object.assign(document.createElement('button'), { type: 'button', className: 'btn', textContent: 'Try again' });
      boot.append(again);
      await new Promise((r) => again.addEventListener('click', r, { once: true }));
      boot.classList.remove('failed');
      show();
    }
}

/**
 * Asking for the graphics can hang when the device has only just switched them off. So say what is happening first. The hint
 * fades in by itself, even while the page hangs.
 */
async function graphics() {
  const hint = Object.assign(document.createElement('p'), {
    className: 'hint',
    textContent: 'If nothing happens, close the browser or the app completely and open the game again. Your cards are saved.'
  });
  boot.replaceChildren('Starting the graphics', hint);
  // Wait for that to be on the screen, but not in a hidden tab, where no frame ever comes.
  await Promise.race([
    new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
    new Promise((r) => setTimeout(r, 500))
  ]);
  // The renderer gets this same context later, so no second one is needed for the check.
  return document.getElementById('view').getContext('webgl2', {
    alpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: 'high-performance'
  });
}

async function start() {
  applySettings();
  await fetchAll();
  const probe = await graphics();
  if (!probe) {
    fail(
      'This browser cannot draw the game',
      'Spaceman needs WebGL 2. Try the latest version of Chrome, Edge, Firefox or Safari, or switch on hardware acceleration in the browser settings.'
    );
    return;
  }
  const bright = probe.getExtension('EXT_color_buffer_float') || probe.getExtension('EXT_color_buffer_half_float');
  if (!bright) {
    fail(
      'This device cannot draw the game',
      'Its graphics chip cannot draw pictures with a wide range of brightness, which Spaceman needs. Try a newer phone, tablet or computer.'
    );
    return;
  }
  const app = { canvas: document.getElementById('view') };
  app.input = new Input(app.canvas);
  stayAwake(app.input);
  app.ui = new Shell(document.getElementById('ui'));
  app.ui.input = app.input;
  app.audio = new AudioEngine();
  speech.on('start', () => app.audio.duck(true));
  speech.on('end', () => app.audio.duck(false));
  app.director = new Director(app);
  app.game = new Game(app);
  app.onLoadError = (err, retry) => app.game.loadFailed(err, retry);
  app.onGraphicsLost = () => app.game.graphicsLost(true);
  app.onGraphicsBack = () => app.game.graphicsLost(false);
  if (import.meta.env.DEV) window.__app = app;
  app.game
    .start(() => {
      boot.classList.add('off');
      setTimeout(() => boot.remove(), 700);
    })
    .then(keepOffline)
    .catch((err) => {
      console.error(err);
      fail('The game could not start', 'Reload the page to try again.');
    });
}

start();
