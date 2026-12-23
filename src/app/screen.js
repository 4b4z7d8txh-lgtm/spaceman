// Full screen, where the browser offers it. iPhones do not.
export const canFill = () => !!document.fullscreenEnabled;
export const filled = () => !!document.fullscreenElement;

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
