// Read-aloud through the browser's own speech engine. Voices stored on the device are always preferred.
import { settings } from '../app/settings.js';
import { Emitter } from '../app/events.js';

/** Sentences of a text. A full stop inside a number, such as 5.4, does not end one. */
export const sentences = (text) => text.match(/\S[\s\S]*?(?:[.!?]+["'’”)\]]*(?=\s|$)|$)/g) || [text];

class Speech extends Emitter {
  constructor() {
    super();
    this.synth = typeof speechSynthesis !== 'undefined' ? speechSynthesis : null;
    this.id = null;
    this.voice = null;
    if (this.synth) {
      const choose = () => {
        this.voice = this._best();
      };
      choose();
      this.synth.addEventListener?.('voiceschanged', choose);
    }
  }

  get available() {
    return !!this.synth && typeof SpeechSynthesisUtterance !== 'undefined';
  }

  _best() {
    const all = this.synth.getVoices().filter((v) => /^en/i.test(v.lang));
    const score = (v) =>
      (/natural|neural|premium|enhanced|siri/i.test(v.name) ? 4 : 0) +
      (/google|samantha|daniel|serena|karen|moira|sonia|libby|ryan|aria/i.test(v.name) ? 2 : 0) +
      (/^en-GB/i.test(v.lang) ? 1.5 : /^en-(US|AU|IE)/i.test(v.lang) ? 1 : 0) +
      (v.localService ? 5 : 0);
    return all.sort((a, b) => score(b) - score(a))[0] || null;
  }

  /**
   * iPhones and iPads stay silent until a first line has been started by a tap. Captions come without one, so when they
   * are to be read aloud, a silent line goes ahead with the first tap.
   */
  unlock() {
    if (this.unlocked || !settings.autoRead || !this.available) return;
    this.unlocked = true;
    if (this.id) return;
    const u = new SpeechSynthesisUtterance(' ');
    u.volume = 0;
    this.synth.speak(u);
  }

  /** `soft` lines never interrupt something the reader asked for. */
  speak(text, { id = text, soft = false } = {}) {
    if (!this.available || (settings.muted && soft)) return;
    if (soft && this.id && this.id !== 'caption') return;
    this.stop();
    // Long passages are split into sentences: some engines cut off after about 15 seconds.
    const parts = sentences(text);
    this.id = id;
    const run = ++this.run || (this.run = 1);
    this.emit('start', id);
    const next = () => {
      if (run !== this.run) return;
      const part = parts.shift();
      if (!part) {
        this.id = null;
        this.emit('end', id);
        return;
      }
      const u = new SpeechSynthesisUtterance(part);
      if (this.voice) {
        u.voice = this.voice;
        u.lang = this.voice.lang;
      } else u.lang = 'en-GB';
      u.rate = settings.voiceRate;
      u.volume = settings.volVoice;
      u.onend = next;
      u.onerror = () => {
        if (run === this.run) {
          this.id = null;
          this.emit('end', id);
        }
      };
      this.current = u; // held on to, or Chrome may drop the line and never report its end
      this.synth.speak(u);
    };
    next();
  }

  stop() {
    if (!this.synth) return;
    this.run = (this.run || 0) + 1;
    const id = this.id;
    this.id = null;
    this.synth.cancel();
    if (id) this.emit('end', id);
  }

  toggle(text, id) {
    if (this.id === id) this.stop();
    else this.speak(text, { id });
  }
}

export const speech = new Speech();
addEventListener('pagehide', () => speech.stop());
document.addEventListener('visibilitychange', () => {
  if (document.hidden) speech.stop();
});
for (const e of ['touchend', 'click', 'keydown']) addEventListener(e, () => speech.unlock(), { passive: true });
