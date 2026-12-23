// The screen itself: filling it, where the browser offers that (iPhones do not), and keeping it on.
const shown = (mode) => matchMedia(`(display-mode: ${mode})`).matches;
export const filled = () => !!document.fullscreenElement;
export const canFill = () => !!document.fullscreenEnabled && (filled() || !shown('fullscreen'));
/** The other way to lose the browser bars: a page opened from the Home Screen has none. */
export const canPin = () => !document.fullscreenEnabled && window.top === window && shown('browser');

/** Only works from a click, a tap or a key. A refusal changes nothing. */
export async function toggleFill() {
  try {
    if (filled()) {
      await document.exitFullscreen();
      return;
    }
    await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    // Where the browser agrees, Escape still opens the pause menu, and holding it down leaves full screen.
    await navigator.keyboard?.lock?.(['Escape']);
  } catch {
    /* not allowed here */
  }
}

/** Keeps a button in step with the screen. Returns a function that stops it. */
export function onFill(show) {
  show(filled());
  const change = () => show(filled());
  document.addEventListener('fullscreenchange', change);
  return () => document.removeEventListener('fullscreenchange', change);
}

const WATCH = 5 * 60e3; // how long the screen stays on after the last touch, key or stick movement

/** Phones darken after half a minute without a touch. A launch takes longer than that, and there is nothing to press. */
export function stayAwake(input) {
  if (!navigator.wakeLock) return;
  let lock = null,
    asking = false,
    refused = 0,
    last = performance.now();
  const check = async (tapped) => {
    if (document.hidden || performance.now() - Math.max(last, input.lastActive) > WATCH) {
      lock?.release().catch(() => {});
      return;
    }
    if (lock || asking || refused > 2) return;
    asking = true;
    try {
      lock = await navigator.wakeLock.request('screen');
      refused = 0;
      lock.addEventListener('release', () => {
        lock = null; // also happens when the player looks at another page
      });
    } catch {
      if (tapped) refused++; // not allowed here, or the battery is low
    }
    asking = false;
  };
  // Apple devices only agree during a tap or a key.
  for (const e of ['pointerup', 'keydown'])
    addEventListener(
      e,
      () => {
        last = performance.now();
        check(true);
      },
      { capture: true, passive: true }
    );
  document.addEventListener('visibilitychange', () => check());
  setInterval(() => check(), 15e3);
}
