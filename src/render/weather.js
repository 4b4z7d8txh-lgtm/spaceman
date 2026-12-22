// Things that move by themselves at a landing site: dust devils, geysers, blowing sand, falling snow.
// A site lists them under `fx`; each entry names a maker below.
import { rand } from './smoke.js';

const MAKERS = {
  /** Whirling columns of dust wandering across a plain. */
  devils(s, { count = 2, range = [260, 620], height = 70 }) {
    const list = Array.from({ length: count }, (_, i) => ({ a: i * 2.6 + 0.8, r: range[0] + (range[1] - range[0]) * ((i * 0.618) % 1), size: 0.6 + ((i * 0.37) % 1) * 0.8, acc: 0 }));
    return { update(dt, t) { for (const d of list) { d.a += dt * 0.010; const x = Math.sin(d.a) * d.r + Math.sin(t * 0.13 + d.r) * 30, z = -Math.cos(d.a) * d.r, y = s.terrain.height(x, z); d.acc += dt * 5 * s.tier.smoke; while (d.acc > 1) { d.acc--; const q = Math.random(), H = height * d.size; s.smoke.emit({ x: x + rand(-1, 1), y: y + 1 + q * q * H * 0.4, z: z + rand(-1, 1), vx: Math.sin(t * 0.13 + d.r) * 1.2, vy: rand(5, 9), vz: 0, s0: rand(1.5, 3) * d.size, s1: rand(8, 15) * d.size, life: rand(5, 8), alpha: 0.13, drag: 0.10, rise: 0, turb: 3.0, tone: s.dustTone.map((c) => c * 1.35), spin: 3.2, wind: 0.5, fadeIn: 0.9 }); } } } };
  }
};

export function makeEffects(scene) {
  const list = (scene.site.fx || []).map((o) => MAKERS[o.kind]?.(scene, o)).filter(Boolean);
  return { list, update(dt, t) { for (const e of list) e.update(dt, t); }, dispose() { for (const e of list) e.dispose?.(); } };
}
