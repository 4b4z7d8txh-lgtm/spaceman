// Things that move by themselves at a landing site: dust devils, geysers, blowing sand, falling snow, seas.
// A site lists them under `fx`; each entry names a maker below.
import { rand } from './smoke.js';
import { Columns, Fountain, Fall } from './columns.js';
import { Liquid } from './liquid.js';

const D = Math.PI / 180;
/** Put something in the scene and keep it moving. */
const keep = (s, o) => { s.near.add(o.object); return { update: (dt, t) => o.update(t), dispose: () => o.dispose(), object: o.object }; };

const MAKERS = {
  /** Whirling columns of dust wandering across a plain. */
  devils(s, { count = 2, range = [260, 620], height = 70 }) {
    const list = Array.from({ length: count }, (_, i) => ({ a: i * 2.6 + 0.8, r: range[0] + (range[1] - range[0]) * ((i * 0.618) % 1), size: 0.6 + ((i * 0.37) % 1) * 0.8, acc: 0 }));
    return { list, update(dt, t) { for (const d of list) { d.a += dt * 0.010; const x = Math.sin(d.a) * d.r + Math.sin(t * 0.13 + d.r) * 30, z = -Math.cos(d.a) * d.r, y = s.terrain.height(x, z); d.x = x; d.z = z; d.acc += dt * 5 * s.tier.smoke; while (d.acc > 1) { d.acc--; const q = Math.random(), H = height * d.size; s.smoke.emit({ x: x + rand(-1, 1), y: y + 1 + q * q * H * 0.4, z: z + rand(-1, 1), vx: Math.sin(t * 0.13 + d.r) * 1.2, vy: rand(5, 9), vz: 0, s0: rand(1.5, 3) * d.size, s1: rand(8, 15) * d.size, life: rand(5, 8), alpha: 0.13, drag: 0.10, rise: 0, turb: 3.0, tone: s.dustTone.map((c) => c * 1.35), spin: 3.2, wind: 0.5, fadeIn: 0.9 }); } } } };
  },

  /** A sea or a lake that fills everything below site.sea. */
  liquid(s, look) { return keep(s, new Liquid(s.terrain, s.day, s.site.sea, look)); },

  /** Jets of ice along a crack that runs east to west. from, to: metres east. band: where to look for the crack, metres south. */
  jets(s, { from, to, count = 12, band, tall = [900, 2600], tone = [0.93, 0.97, 1.0] }) {
    const list = []; for (let i = 0; i < count; i++) {
      const x = from + (to - from) * (i + 0.5 + Math.sin(i * 7.3) * 0.35) / count; let z = band[0], low = 1e9; for (let q = band[0]; q <= band[1]; q += 6) { const y = s.terrain.height(x, q); if (y < low) { low = y; z = q; } }
      const H = tall[0] + (tall[1] - tall[0]) * ((i * 0.618) % 1), lx = Math.sin(i * 2.3) * 0.13, lz = Math.cos(i * 3.1) * 0.10, k = 0.55 + 0.45 * ((i * 0.382) % 1), path = []; for (let j = 0; j <= 22; j++) { const f = (j / 22) ** 1.7; path.push([x + lx * H * f, low - 6 + H * f, z + lz * H * f, 2.2 + H * 0.105 * f ** 0.85, k * 1.5 * (1 - f) ** 1.5 * Math.min(1, 0.35 + 6 * f) / (1 + f * 5)]); } list.push({ path, seed: i });
    }
    // A thin curtain of ice between the jets joins them into one glowing wall.
    const veil = []; for (let i = 0; i < 7; i++) { const x = from + (to - from) * (i + 0.5) / 7, z = (band[0] + band[1]) / 2, y = s.terrain.height(x, z) - 60, path = []; for (let j = 0; j <= 10; j++) { const f = j / 10; path.push([x, y + 900 * f, z, 150 + 120 * f, 0.10 * (1 - f) ** 1.6 * Math.min(1, f * 5)]); } veil.push({ path, seed: 40 + i }); }
    const a = new Columns(list, s.day, s.app.director.pipeline.depth, { tone, speed: 1.5, grain: 0.75, core: 2.6, scale: 0.55 }), b = new Columns(veil, s.day, s.app.director.pipeline.depth, { tone, speed: 0.25, grain: 0.5, core: 0.6, scale: 1.4, order: 16 }); s.near.add(a.object, b.object); s.vents = list.map((l) => l.path[0]);
    return { update(dt, t) { a.update(t); b.update(t); }, dispose() { a.dispose(); b.dispose(); } };
  },

  /** Dark plumes that climb straight up, then lie down in a high wind. vents: [east, north, size]. */
  plumes(s, { vents, top = 8000, drift = [0.83, 0.56], tone = [0.20, 0.155, 0.135] }) {
    const list = vents.map(([e, n, k], i) => { const x = e, z = -n, y = s.terrain.height(x, z), H = top * (0.86 + 0.2 * ((i * 0.618) % 1)), path = []; for (let j = 0; j <= 30; j++) { const f = (j / 30) ** 1.6; path.push([x + Math.sin(i * 2 + f * 3) * 30 * f, y - 2 + H * f, z, 16 * k + 330 * k * f ** 1.2, 0.95 * (1 - 0.55 * f) * Math.min(1, 0.3 + 5 * f)]); }
      for (let j = 1; j <= 16; j++) { const f = j / 16, l = 34000 * f * f + 900 * f; path.push([x + drift[0] * l, y + H * (1 + 0.05 * Math.sin(f * 1.57)), z - drift[1] * l, 346 * k + 1700 * f, 0.43 * (1 - f) ** 1.2]); } return { path, seed: i }; });
    return keep(s, new Columns(list, s.day, s.app.director.pipeline.depth, { tone, speed: 0.35, grain: 0.85, core: 1.2, scale: 1.1 }));
  },

  /** A volcanic umbrella on the horizon. */
  fountain(s, look) { return keep(s, new Fountain(s.day, s.app.director.pipeline.depth, look)); },

  /** Snow, rain or haze droplets. */
  fall(s, look) { return keep(s, new Fall(s.day, { ...look, count: Math.round((look.count || 1200) * s.tier.smoke) })); },

  /** Wisps of sand, snow or mist that hug the ground and move with the wind. */
  drift(s, { from = 230, speed = 6, rate = 5, size = [1.2, 5], alpha = 0.07, high = 0.35, reach = 46, life = [2.5, 4.5], tone = null, below = 1e9 }) {
    let acc = 0; const wx = -Math.sin(from * D), wz = Math.cos(from * D), c = tone || s.dustTone;
    return { update(dt, t) {
      acc += dt * rate * s.tier.smoke * (0.55 + 0.45 * Math.sin(t * 0.37) * Math.sin(t * 0.21 + 1)); const eye = s.cam.position; if (acc < 1) return; acc = Math.min(acc - 1, 3); const a = rand(0, 6.283), r = Math.sqrt(Math.random()) * reach, x = eye.x + Math.cos(a) * r - wx * speed * 1.2, z = eye.z + Math.sin(a) * r - wz * speed * 1.2, y = s.terrain.height(x, z); if (y > below) return;
      s.smoke.emit({ x, y: y + high * rand(0.4, 1.2) + size[0] * 0.3, z, vx: wx * speed * rand(0.8, 1.2), vy: 0.05, vz: wz * speed * rand(0.8, 1.2), s0: size[0] * rand(0.7, 1.3), s1: size[1] * rand(0.7, 1.3), life: rand(...life), alpha, drag: 0.02, rise: 0, turb: 0.35, tone: c, wind: 0, fadeIn: 0.7 });
    } };
  }
};

export function makeEffects(scene) {
  const list = (scene.site.fx || []).map((o) => MAKERS[o.kind]?.(scene, o)).filter(Boolean);
  return { list, update(dt, t) { for (const e of list) e.update(dt, t); }, dispose() { for (const e of list) e.dispose?.(); } };
}
