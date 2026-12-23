// Fetches every file of the game before the title appears, so that nothing has to be fetched while playing.
import FILES from 'virtual:files'; // { path: bytes }, made by tools/offline.js
import { keepFile, hasFile, url } from './assets.js';

const LANES = 6,
  PATIENCE = 20000, // ms without a single byte before a request is given up
  TRIES = 3;

/** Read one file, reporting bytes as they arrive. A connection that falls silent is cut off. */
async function read(path, onBytes) {
  const stop = new AbortController();
  let timer = 0;
  const alive = () => {
    clearTimeout(timer);
    timer = setTimeout(() => stop.abort(), PATIENCE);
  };
  alive();
  try {
    const res = await fetch(url(path), { signal: stop.signal });
    if (!res.ok) throw new Error(`${res.status} ${path}`);
    const type = res.headers.get('content-type') || '';
    if (!res.body?.getReader) return await res.blob();
    const reader = res.body.getReader(),
      parts = [];
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      alive();
      parts.push(value);
      onBytes(value.length);
    }
    return new Blob(parts, { type });
  } finally {
    clearTimeout(timer);
  }
}

/** Resolves when every file is here. A second call after a failure asks only for what is still missing. */
export async function preload(onProgress) {
  const total = Object.values(FILES).reduce((a, b) => a + b, 0),
    queue = Object.keys(FILES).filter((p) => !hasFile(p));
  let have = total - queue.reduce((n, p) => n + FILES[p], 0),
    failed = null;
  const report = () => onProgress(Math.min(have, total), total);
  report();
  const lane = async () => {
    while (queue.length && !failed) {
      const path = queue.shift();
      for (let tries = 1; ; tries++) {
        let got = 0;
        try {
          const blob = await read(path, (n) => {
            got += n;
            have += n;
            report();
          });
          keepFile(path, blob);
          have += FILES[path] - got;
          report();
          break;
        } catch (err) {
          have -= got;
          if (tries >= TRIES || failed) {
            failed ||= err;
            return;
          }
          await new Promise((r) => setTimeout(r, 700 * tries));
        }
      }
    }
  };
  await Promise.all(Array.from({ length: LANES }, lane));
  if (failed) throw failed;
}
