// Keys, and a mouse that the browser refuses to hand over.
import test from 'node:test';
import assert from 'node:assert/strict';
import './setup.js';

const heard = {};
globalThis.addEventListener = (type, fn) => {
  heard[type] = fn;
};
globalThis.window = globalThis;
const { Input } = await import('../src/app/input.js');

const surface = () => {
  const names = new Set();
  return {
    addEventListener() {},
    setPointerCapture() {},
    requestPointerLock: () => Promise.reject(new Error('not allowed here')),
    classList: { toggle: (n, on) => names[on ? 'add' : 'delete'](n), has: (n) => names.has(n) }
  };
};
const key = (type, code, more = {}) =>
  heard[type]({ code, key: code, target: null, preventDefault() {}, ctrlKey: false, metaKey: false, altKey: false, ...more });

test('a key is let go even while Control, Alt or Command is held', () => {
  for (const held of ['ctrlKey', 'altKey', 'metaKey']) {
    const input = new Input(surface());
    key('keydown', 'KeyW');
    input.poll();
    assert.equal(input.move.y, 1);
    key('keyup', 'KeyW', { [held]: true });
    input.poll();
    assert.equal(input.move.y, 0, held);
  }
});

test('letting go of Command clears keys whose release a Mac never reports', () => {
  const input = new Input(surface());
  key('keydown', 'KeyD');
  key('keyup', 'MetaLeft', { key: 'Meta' });
  input.poll();
  assert.equal(input.move.x, 0);
});

test('browser shortcuts do nothing in the game', () => {
  const input = new Input(surface()),
    seen = [];
  input.on('press', (a) => seen.push(a));
  key('keydown', 'KeyF', { ctrlKey: true });
  key('keydown', 'KeyM');
  assert.deepEqual(seen, ['map']);
});

test('letters that sit elsewhere on a French keyboard work as printed', () => {
  const input = new Input(surface()),
    seen = [];
  input.on('press', (a) => seen.push(a));
  key('keydown', 'Semicolon', { key: 'm' });
  key('keydown', 'KeyZ', { key: 'w' });
  assert.deepEqual(seen, ['map', 'fwd']);
  input.poll();
  assert.equal(input.move.y, 1);
  key('keyup', 'KeyZ', { key: 'W' });
  input.poll();
  assert.equal(input.move.y, 0);
});

test('a click that the browser refuses switches to dragging at once', async () => {
  const input = new Input(surface());
  input.wantLock = true;
  input._down({ pointerId: 1, pointerType: 'mouse', clientX: 10, clientY: 10 });
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(input.lockFailed, true);
  assert.equal(input.surface.classList.has('grab'), true);
  input._move({ pointerId: 1, pointerType: 'mouse', clientX: 60, clientY: 10 });
  input.poll();
  assert.ok(input.look.x > 0.05);
});
