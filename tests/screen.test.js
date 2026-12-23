// Keeping the screen on while nobody touches it.
import './setup.js';
import test from 'node:test';
import assert from 'node:assert/strict';
const { stayAwake } = await import('../src/app/screen.js');

test('the screen stays on for five minutes after the last touch, and comes back with the player', async () => {
  const on = {},
    real = { add: globalThis.addEventListener, every: globalThis.setInterval, now: performance.now };
  let clock = 0,
    tick,
    held = 0,
    asked = 0,
    refuse = false,
    letGo;
  globalThis.addEventListener = (e, f) => (on[e] = f);
  document.addEventListener = (e, f) => (on[e] = f);
  globalThis.setInterval = (f) => (tick = f);
  performance.now = () => clock;
  navigator.wakeLock = {
    request: async () => {
      asked++;
      if (refuse) throw new Error('not now');
      held++;
      const lock = { addEventListener: (e, f) => (letGo = () => (held--, f())), release: async () => letGo() };
      return lock;
    }
  };
  const settle = () => new Promise((r) => setImmediate(r)),
    input = { lastActive: 0 },
    at = async (minutes, what = tick) => {
      clock = minutes * 60e3;
      what();
      await settle();
    };
  try {
    stayAwake(input);
    await at(0, on.pointerup);
    await at(0.1, on.pointerup);
    assert.deepEqual([held, asked], [1, 1], 'one lock is enough');
    await at(4.9);
    assert.equal(held, 1, 'still on during a launch');
    await at(5.2);
    assert.equal(held, 0, 'the device may sleep after that');
    await at(6, on.keydown);
    assert.equal(held, 1);
    // The browser takes the lock back when another page is shown.
    document.hidden = true;
    letGo();
    await at(6.1, on.visibilitychange);
    assert.equal(held, 0);
    document.hidden = false;
    await at(6.2, on.visibilitychange);
    assert.equal(held, 1);
    // A gamepad or a held key counts too.
    input.lastActive = 11 * 60e3;
    await at(12);
    assert.equal(held, 1);
    letGo();
    refuse = true;
    await at(12.5, on.pointerup);
    assert.equal(held, 0, 'a refusal changes nothing');
    refuse = false;
    await at(12.6, on.pointerup);
    assert.equal(held, 1, 'and the next tap asks again');
    letGo();
    refuse = true;
    asked = 0;
    for (let i = 0; i < 4; i++) await at(13 + i / 10);
    assert.equal(asked, 4, 'only refused taps count');
    for (let i = 0; i < 9; i++) await at(14 + i / 10, on.pointerup);
    assert.equal(asked, 7, 'after three refusals it leaves the device alone');
  } finally {
    globalThis.addEventListener = real.add;
    globalThis.setInterval = real.every;
    performance.now = real.now;
    document.addEventListener = () => {};
    delete navigator.wakeLock;
  }
});
