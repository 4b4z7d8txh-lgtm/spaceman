// How the clouds of the giant planets are drawn. An iPhone switched its graphics off among the full ones, which
// stops the whole page. So phones start with light clouds, and a device that gave up once gets the next simpler kind.
export const FULL = 0, // ray-marched
  LIGHT = 1, // a few samples per pixel
  PLAIN = 2; // haze only, nothing drawn off screen

// The keys keep the game's first name, Spaceman: a new key would lose what players have saved.
const KEY = 'spaceman.sky',
  BUSY = 'spaceman.sky.busy';
let memory = 0; // where storage is blocked
const read = (key) => {
  try {
    return Number(localStorage.getItem(key)) || 0;
  } catch {
    return 0;
  }
};
const write = (key, n) => {
  try {
    if (n) localStorage.setItem(key, String(n));
    else localStorage.removeItem(key);
  } catch {
    /* storage is blocked */
  }
};

export const skyLevel = (isTouch) => Math.min(PLAIN, Math.max(isTouch ? LIGHT : FULL, memory, read(KEY)));

/** The graphics were lost among the clouds. */
export function skyFailed(isTouch) {
  memory = Math.min(PLAIN, skyLevel(isTouch) + 1);
  write(KEY, memory);
  write(BUSY, 0);
}

/** Marks the first seconds among the clouds. If the whole page dies there, the mark is found at the next start. */
export const skyBusy = (on) => write(BUSY, on ? 1 : 0);
export function checkSky(isTouch) {
  if (read(BUSY)) skyFailed(isTouch);
}
