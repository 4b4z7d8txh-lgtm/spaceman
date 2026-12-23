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

const boot = document.getElementById('boot');

function fail(title, text) {
  boot.replaceChildren(
    Object.assign(document.createElement('h1'), { textContent: title }),
    Object.assign(document.createElement('p'), { textContent: text })
  );
  boot.classList.add('failed');
}

function start() {
  applySettings();
  const probe = document.createElement('canvas').getContext('webgl2');
  if (!probe) {
    fail(
      'This browser cannot draw the game',
      'Spaceman needs WebGL 2. Try the latest version of Chrome, Edge, Firefox or Safari, or switch on hardware acceleration in the browser settings.'
    );
    return;
  }
  const bright = probe.getExtension('EXT_color_buffer_float') || probe.getExtension('EXT_color_buffer_half_float');
  probe.getExtension('WEBGL_lose_context')?.loseContext();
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
    .start()
    .then(() => {
      boot.classList.add('off');
      setTimeout(() => boot.remove(), 700);
      keepOffline();
    })
    .catch((err) => {
      console.error(err);
      fail('The game data did not load', 'Check your connection, then reload the page.');
    });
}

start();
