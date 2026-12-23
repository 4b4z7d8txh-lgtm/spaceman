// Writes dist/sw.js after a build: the service worker of src/sw.js with the list of every file in the game.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

// Not part of the game itself: the worker, and the pictures for the browser's install window.
const SKIP = /^(sw\.js|screenshots\/|.*\.map$|(.*\/)?\.)/;
// Saved on the first visit: everything except the worlds, but with the launch and the orbit of Earth, where the Moon is in
// the sky.
const LATER = /^(textures|terrain|models|cards)\//;
const FIRST = /^textures\/(stars|milkyway|smoke|earth|moon)[^/]*$/;

/** { path: [fingerprint, bytes, 1 if it is saved on the first visit] } */
export function listFiles(dir) {
  const names = readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => path.relative(dir, path.join(e.parentPath, e.name)).split(path.sep).join('/'))
    .filter((f) => !SKIP.test(f))
    .sort();
  return Object.fromEntries(
    names.map((f) => {
      const bytes = readFileSync(path.join(dir, f)),
        hash = createHash('sha256').update(bytes).digest('hex').slice(0, 12);
      return [f, [hash, bytes.length, !LATER.test(f) || FIRST.test(f) ? 1 : 0]];
    })
  );
}

export const writeWorker = (source, files) => source.replace('self.__FILES__', () => JSON.stringify(files));

/** Vite plugin. */
export function offline() {
  let out;
  return {
    name: 'spaceman-offline',
    apply: 'build',
    configResolved: (c) => {
      out = path.resolve(c.root, c.build.outDir);
    },
    closeBundle: () => {
      const source = readFileSync(new URL('../src/sw.js', import.meta.url), 'utf8');
      writeFileSync(path.join(out, 'sw.js'), writeWorker(source, listFiles(out)));
    }
  };
}
