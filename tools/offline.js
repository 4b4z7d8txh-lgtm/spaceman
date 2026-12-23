// Writes dist/sw.js after a build: the service worker of src/sw.js with the list of every file in the game.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

// Not part of the game itself: the worker, and the pictures for the browser's install window.
const SKIP = /^(sw\.js|screenshots\/|.*\.map$|(.*\/)?\.)/;
// The page fetches these before the title appears (src/app/preload.js) and hands them to the store itself. Everything else,
// the program and its fonts, is saved by the worker.
const PAGE = /^(textures|terrain|models|cards|worlds|data)\/|^licences\.txt$/;

/** { path: [fingerprint, bytes, 1 if the worker saves it, 0 if the page does] } */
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
      return [f, [hash, bytes.length, PAGE.test(f) ? 0 : 1]];
    })
  );
}

export const writeWorker = (source, files) => source.replace('self.__FILES__', () => JSON.stringify(files));

/** { path: bytes } of everything the page fetches at the start. */
export const pageFiles = (dir) =>
  Object.fromEntries(
    Object.entries(listFiles(dir))
      .filter(([, f]) => !f[2])
      .map(([p, f]) => [p, f[1]])
  );

/** Vite plugin: gives the page its list as the module virtual:files. */
export function files() {
  let dir;
  return {
    name: 'spaceman-files',
    configResolved: (c) => {
      dir = c.publicDir;
    },
    resolveId: (id) => (id === 'virtual:files' ? '\0virtual:files' : null),
    load: (id) => (id === '\0virtual:files' ? `export default ${JSON.stringify(pageFiles(dir))}` : null)
  };
}

/** Vite plugin: writes the worker after a build. */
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
