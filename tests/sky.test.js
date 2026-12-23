// The choice of cloud drawing on devices whose graphics give up.
import './setup.js';
import test from 'node:test';
import assert from 'node:assert/strict';
const { skyLevel, skyFailed, skyBusy, checkSky, FULL, LIGHT, PLAIN } = await import('../src/app/sky.js');

test('phones get light clouds, and a failure leads to the next simpler kind', () => {
  assert.equal(skyLevel(false), FULL);
  assert.equal(skyLevel(true), LIGHT);
  skyBusy(true);
  skyBusy(false);
  checkSky(false);
  assert.equal(skyLevel(false), FULL, 'a flight that went well changes nothing');
  skyBusy(true);
  checkSky(false);
  assert.equal(skyLevel(false), LIGHT, 'the page died among the clouds');
  checkSky(false);
  assert.equal(skyLevel(false), LIGHT, 'one failure counts once');
  skyFailed(true);
  skyFailed(true);
  assert.equal(skyLevel(true), PLAIN);
});
