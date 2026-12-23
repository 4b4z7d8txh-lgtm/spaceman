// Builds a landing site off the main thread. Each tile is shaped in its own worker; one of them then bakes the light.
import { Field, bicubic } from '../worlds/terrain/field.js';
import { bake, bakeMicro, mipmaps } from '../worlds/terrain/bake.js';
import { microTile } from '../worlds/terrain/micro.js';
import { RECIPES } from '../worlds/terrain/recipes.js';

const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/** Mission elevation data at a point: the finest tile that covers it, blended at the tile edges. */
function mission(dem) {
  const tiles = (dem || []).map((d) => ({ ...d, half: (d.n * d.cell) / 2 })),
    last = tiles[tiles.length - 1];
  return (x, z) => {
    let y = 0,
      left = 1;
    const r = Math.max(Math.abs(x), Math.abs(z));
    for (const d of tiles) {
      const w = d === last ? 1 : ease((d.half - r) / (d.half * 0.12));
      if (w > 0) {
        y += left * w * bicubic(d.h, d.n, d.cell, x, z);
        left *= 1 - w;
      }
      if (left <= 0) break;
    }
    return y;
  };
}

const work = {
  shape({ recipe, level, tiles, seed, dem }) {
    const f = new Field(tiles[level].n, tiles[level].cell, level, tiles);
    RECIPES[recipe].build(f, { seed, ground: mission(dem) });
    return [
      { level, h: f.h, rock: f.rock, tone: f.tone, third: f.third },
      [f.h.buffer, f.rock.buffer, f.tone.buffer, f.third.buffer]
    ];
  },
  light({ recipe, tiles, fields, sun, seed }) {
    const R = RECIPES[recipe],
      m = microTile(R.micro || 'regolith', seed + 50),
      micro = bakeMicro(m.h, m.n, m.cell, sun);
    micro.mips = mipmaps(micro.N, micro.n);
    delete micro.N;
    const out = [],
      move = [micro.h.buffer, ...micro.mips.map((x) => x.data.buffer)];
    let outer = null;
    for (let l = tiles.length - 1; l >= 0; l--) {
      // widest first: shadows fall inwards
      const f = { ...fields[l], n: tiles[l].n, cell: tiles[l].cell },
        b = bake(f, sun, outer, R.bake);
      outer = b;
      const mips = mipmaps(b.N, f.n);
      out[l] = { n: f.n, cell: f.cell, h: f.h, M: b.M, mips };
      move.push(f.h.buffer, b.M.buffer, ...mips.map((x) => x.data.buffer));
      postMessage({ step: 1 });
    }
    return [{ tiles: out, micro }, move];
  }
};

self.onmessage = ({ data }) => {
  try {
    const [out, move] = work[data.job](data);
    postMessage({ done: out }, move);
  } catch (err) {
    postMessage({ error: String(err?.stack || err) });
  }
};
