// Game flow: which screen is up, what the player has found, and the menus every scene shares.
import { loadJSON } from './assets.js';
import { bus } from './events.js';
import { save, persist, hasCard, collectCard, markVisited } from './store.js';
import { settings, setSetting } from './settings.js';
import { render } from './units.js';
import { pick } from './level.js';
import { data, indexData } from './data.js';
import { showTitle } from '../ui/title.js';

// Menus are separate files, fetched after the title screen is up.
const help = () => import('../ui/help.js');
const MENUS = {
  map: [() => import('../ui/map.js'), 'showMap'],
  album: [() => import('../ui/album.js'), 'showAlbum'],
  quiz: [() => import('../ui/quiz.js'), 'showQuiz'],
  log: [() => import('../ui/log.js'), 'showLog'],
  settings: [() => import('../ui/settings.js'), 'showSettings'],
  pause: [() => import('../ui/pause.js'), 'showPause'],
  finale: [() => import('../ui/finale.js'), 'showFinale'],
  help: [help, 'showHelp'],
  credits: [help, 'showCredits'],
  scale: [help, 'showScale']
};

export class Game {
  constructor(app) {
    this.app = app;
    this.where = null; // world the player is at
    app.input.on('press', (a) => this._action(a));
    app.input.on('lockLost', () => {
      if (!app.ui.stack.length && app.director.scene && !app.director.switching) this.openPause();
    });
    bus.on('log', ({ text, who }) => this.log(text, who));
    app.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  async start() {
    indexData(await loadJSON('data/planets.json'));
    await showTitle(this.app, this);
    this.prepare();
  }

  // --- voice of the game ----------------------------------------------------------------------

  /** Speak a caption. Accepts plain text or an { explorer, scientist } pair with unit tokens. */
  say(line, opts) {
    const t = render(pick(line));
    if (t) {
      this.app.audio.play('radio');
      this.app.ui.say(t, opts);
    }
  }

  log(text, who = 'Mission Control') {
    save.log.push({ t: Math.round(save.met), who, text });
    if (save.log.length > 240) save.log.splice(0, save.log.length - 240);
    persist();
    bus.emit('logged');
  }

  // --- travel ---------------------------------------------------------------------------------

  toOrbit(world, { from = '', ...rest } = {}) {
    const w = data.worlds[world];
    this.where = world;
    save.launched = true;
    persist();
    return this.app.director.go('space', { world, from, ...rest }, { title: w.name, note: render(pick(w.tagline)) });
  }

  /** Leave orbit for the ground, or for the cloud tops where there is no ground. */
  land(world, siteId) {
    const w = data.worlds[world],
      site = w.sites?.find((s) => s.id === siteId) || w.sites?.[0];
    if (!site) return null;
    this.where = world;
    const name = w.mode === 'fly' ? 'clouds' : 'surface';
    return this.app.director.go(name, { world, site: site.id }, { title: site.name, note: render(pick(site.note)) });
  }

  /** Set course for a world from wherever the player is. On the ground the ship lifts off first. */
  travel(world) {
    const d = this.app.director;
    if (d.switching) return false;
    this.app.ui.closeAll();
    if (d.name === 'space' && d.scene) return d.scene.travel(world);
    if (d.name === 'launch' || !this.where || this.where === world) return this.toOrbit(world);
    return this.toOrbit(this.where, { from: 'surface', to: world });
  }

  relaunch() {
    return this.app.director.go(
      'launch',
      { begin: true },
      { title: 'Launch pad', note: 'Dusk on the coast. The rocket is fuelled and ready.' }
    );
  }

  arrived(world, kind) {
    return markVisited(world, kind);
  }

  // --- cards ----------------------------------------------------------------------------------

  /** Award a card and show it. Returns true if it was new. */
  collect(id, { quiet = false } = {}) {
    const card = data.cards[id];
    if (!card) return false;
    const fresh = collectCard(id);
    if (fresh) {
      this.app.audio.play('card', { rarity: card.rarity });
      this.log(`Card collected: ${card.title}`, 'Discovery');
    }
    if (!quiet) import('../ui/card.js').then(({ showCard }) => showCard(this.app, card, { fresh }));
    else if (fresh) this.app.ui.toast(`New card: ${card.title}`);
    if (fresh) this._milestones(card.world);
    return fresh;
  }

  _milestones(world) {
    const all = data.byWorld[world],
      got = all.filter((c) => hasCard(c.id)).length;
    if (got === all.length)
      setTimeout(() => {
        this.app.ui.toast(`Every ${data.worlds[world].name} card found.`);
        this.app.audio.play('done');
      }, 900);
    if (Object.keys(save.cards).filter((id) => data.cards[id]).length === data.total) this._finale();
  }

  /** The album is full. Say so once the last card has been read. */
  _finale() {
    this.log(`All ${data.total} cards found. Outstanding work.`);
    const off = bus.on('dialog', (open) => {
      if (open) return;
      off();
      setTimeout(() => this._menu('finale'), 900);
    });
  }

  found(world) {
    const all = data.byWorld[world] || [];
    return { got: all.filter((c) => hasCard(c.id)).length, all: all.length };
  }

  // --- menus ----------------------------------------------------------------------------------

  _action(a) {
    const { ui } = this.app;
    if (a === 'pause') {
      if (ui.back()) return;
      if (this.app.director.scene && !this.titleUp) this.openPause();
      return;
    }
    if (a === 'mute') {
      this.toggleMute();
      return;
    }
    if (this.titleUp || this.app.director.switching) return;
    if (a === 'map') this.openMap();
    else if (a === 'album') this.openAlbum();
    else if (a === 'log') this.openLog();
    else if (a === 'telemetry') setSetting('telemetry', !settings.telemetry);
  }

  toggleMute() {
    setSetting('muted', !settings.muted);
    this.app.ui.toast(settings.muted ? 'Sound off' : 'Sound on', 1.6);
  }

  openMap(opts) {
    return this._menu('map', opts);
  }
  openAlbum(opts) {
    return this._menu('album', opts);
  }
  openQuiz(world) {
    return this._menu('quiz', world);
  }
  openLog() {
    return this._menu('log');
  }
  openSettings() {
    return this._menu('settings');
  }
  openPause() {
    return this._menu('pause');
  }
  openHelp() {
    return this._menu('help');
  }
  openCredits() {
    return this._menu('credits');
  }
  openScale() {
    return this._menu('scale');
  }

  async _menu(name, arg) {
    const [load, show] = MENUS[name];
    try {
      const module = await load();
      this.app.audio.play('open');
      module[show](this.app, arg);
    } catch (err) {
      console.error(err);
      this.app.ui.toast('That menu could not be opened. Check your connection.');
    }
  }

  /** Fetch every menu while the player is busy, so that they open at once and without a connection. */
  prepare() {
    const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 1500));
    idle(() => Promise.allSettled(Object.values(MENUS).map(([load]) => load())));
  }

  async toTitle() {
    this.app.ui.closeAll();
    await showTitle(this.app, this);
  }

  async loadFailed(err, retry) {
    const { showProblem } = await import('../ui/help.js');
    showProblem(
      this.app,
      'That place did not load',
      'Some files could not be fetched. Check your connection and try again.',
      retry
    );
  }
}
