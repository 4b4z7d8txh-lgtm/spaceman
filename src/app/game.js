// Game flow: which screen is up, what the player has found, and the menus every scene shares.
import { loadJSON } from './assets.js';
import { bus } from './events.js';
import { save, persist, hasCard, collectCard, markVisited } from './store.js';
import { settings, setSetting } from './settings.js';
import { render } from './units.js';
import { pick } from './level.js';
import { data, indexData, collected } from './data.js';
import { showTitle } from '../ui/title.js';
import { showMap } from '../ui/map.js';
import { showAlbum } from '../ui/album.js';
import { showQuiz } from '../ui/quiz.js';
import { showLog } from '../ui/log.js';
import { showSettings } from '../ui/settings.js';
import { showPause } from '../ui/pause.js';
import { showCard } from '../ui/card.js';
import { showFinale } from '../ui/finale.js';
import { showHelp, showCredits, showScale, showProblem } from '../ui/help.js';

const MENUS = {
  map: showMap,
  album: showAlbum,
  quiz: showQuiz,
  log: showLog,
  settings: showSettings,
  pause: showPause,
  card: showCard,
  finale: showFinale,
  help: showHelp,
  credits: showCredits,
  scale: showScale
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
    bus.on('dialog', () => this._guard());
    app.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  async start(onTitle) {
    indexData(await loadJSON('data/planets.json'));
    const title = showTitle(this.app, this);
    onTitle?.(); // it says itself how the launch pad is coming along
    await title;
  }

  get titleUp() {
    return this._titleUp;
  }
  set titleUp(on) {
    this._titleUp = on;
    this._guard();
  }

  /**
   * On Android a drag from the edge of the screen is the Back gesture, which happens by accident while looking around.
   * The first one only pauses the game. One more leaves the page.
   */
  _guard() {
    const { ui, director } = this.app;
    if (this.titleUp) {
      this._back?.destroy();
      this._back = null;
    } else if (!ui.stack.length)
      this._back ||= ui.onBack(async () => {
        this._back = null;
        if (ui.stack.length) return;
        if (!director.switching) await this.openPause({ leaving: true });
        this._guard();
      });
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
    if (!quiet) this._menu('card', card, { fresh });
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
    if (collected() === data.total) this._finale();
  }

  /** The album is full. Say so once the last card has been read. */
  _finale() {
    this.log(`All ${data.total} cards found. Outstanding work.`);
    const show = () => {
      if (this.app.ui.stack.length) setTimeout(show, 900);
      else this._menu('finale');
    };
    setTimeout(show, 900);
  }

  found(world) {
    const all = data.byWorld[world] || [];
    return { got: all.filter((c) => hasCard(c.id)).length, all: all.length };
  }

  // --- menus ----------------------------------------------------------------------------------

  _action(a) {
    const { ui, director } = this.app;
    if (a === 'pause') {
      if (ui.back()) return;
      if (director.scene && !director.switching && !this.titleUp) this.openPause();
      return;
    }
    if (a === 'mute') {
      this.toggleMute();
      return;
    }
    if (this.titleUp || director.switching) return;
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
  openSettings(page) {
    return this._menu('settings', page);
  }
  openPause(opts) {
    return this._menu('pause', opts);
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

  /** A menu that stops the game is open. */
  get held() {
    return this.app.ui.blocking;
  }

  _menu(name, ...args) {
    if (name !== 'card') this.app.audio.play('open'); // cards bring their own sound
    MENUS[name](this.app, ...args);
  }

  async toTitle() {
    this.app.ui.closeAll();
    await showTitle(this.app, this);
  }

  /** The device can switch its graphics off, for example to save power. It usually comes back by itself. */
  graphicsLost(lost) {
    if (!lost) {
      this._darkNote?.close();
      this._darkNote = null;
      return;
    }
    this._darkNote = showProblem(
      this.app,
      'The picture has stopped',
      'Your device switched the graphics off. If the picture does not come back by itself, reload the page. After trouble among the clouds they are drawn in a simpler way. Your cards are saved.',
      () => location.reload(),
      { label: 'Reload the page', title: false }
    );
  }

  loadFailed(err, retry) {
    showProblem(
      this.app,
      'That place did not open',
      'Your device could not get it ready. Try again. If that does not help, close other apps or tabs, or choose a lower picture quality in the settings. Your cards are saved.',
      retry
    );
  }
}
