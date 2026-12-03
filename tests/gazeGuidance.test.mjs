import test from 'node:test';
import assert from 'node:assert/strict';
import { createGazeGuidance } from '../src/app/lib/gazeGuidance.mjs';

const bounds = { left: 100, right: 500, top: 200, bottom: 600 };
const inside = { x: 300, y: 400 };
const away = { x: 600, y: 400 };

function acquire(guidance, start = 0) {
  assert.deepEqual(guidance.update(inside, bounds, start), { status: 'waiting', canSelect: false });
  assert.deepEqual(guidance.update(inside, bounds, start + 250), { status: 'ready', canSelect: true });
}

test('initial waiting has a 2500ms grace but a fresh inside frame can acquire after 250ms', () => {
  const guidance = createGazeGuidance();
  assert.deepEqual(guidance.tick(0), { status: 'waiting', canSelect: false });
  assert.deepEqual(guidance.tick(2499), { status: 'waiting', canSelect: false });
  assert.deepEqual(guidance.tick(2500), { status: 'missing', canSelect: false });
  guidance.reset();
  assert.deepEqual(guidance.update(inside, bounds, 100), { status: 'waiting', canSelect: false });
  assert.deepEqual(guidance.tick(350), { status: 'waiting', canSelect: false });
  assert.deepEqual(guidance.update(inside, bounds, 350), { status: 'ready', canSelect: true });
});

test('all four 24px tolerance edges are inclusive and use raw pre-clamp points', () => {
  for (const point of [{ x: 76, y: 400 }, { x: 524, y: 400 }, { x: 300, y: 176 }, { x: 300, y: 624 }]) {
    const guidance = createGazeGuidance();
    guidance.update(point, bounds, 0);
    assert.equal(guidance.update(point, bounds, 250).canSelect, true);
  }
  for (const point of [{ x: 75.99, y: 400 }, { x: 524.01, y: 400 }, { x: 300, y: 175.99 }, { x: 300, y: 624.01 }]) {
    const guidance = createGazeGuidance();
    acquire(guidance);
    assert.deepEqual(guidance.update(point, bounds, 300), { status: 'ready', canSelect: false });
  }
});

test('outside disables selection immediately, delays away guidance and requires stable reacquisition', () => {
  const guidance = createGazeGuidance();
  acquire(guidance);
  assert.deepEqual(guidance.update(away, bounds, 300), { status: 'ready', canSelect: false });
  assert.deepEqual(guidance.update(away, bounds, 1799), { status: 'ready', canSelect: false });
  assert.deepEqual(guidance.update(away, bounds, 1800), { status: 'away', canSelect: false });
  assert.deepEqual(guidance.update(inside, bounds, 1900), { status: 'away', canSelect: false });
  assert.deepEqual(guidance.update(inside, bounds, 2149), { status: 'away', canSelect: false });
  assert.deepEqual(guidance.update(inside, bounds, 2150), { status: 'ready', canSelect: true });
});

test('brief excursions keep the visual status steady but break the acquisition timer', () => {
  const guidance = createGazeGuidance();
  acquire(guidance);
  assert.deepEqual(guidance.update(away, bounds, 300), { status: 'ready', canSelect: false });
  assert.deepEqual(guidance.update(inside, bounds, 350), { status: 'ready', canSelect: false });
  assert.deepEqual(guidance.update(null, bounds, 400), { status: 'ready', canSelect: false });
  assert.deepEqual(guidance.update(inside, bounds, 450), { status: 'ready', canSelect: false });
  assert.equal(guidance.update(inside, bounds, 699).canSelect, false);
  assert.deepEqual(guidance.update(inside, bounds, 700), { status: 'ready', canSelect: true });
});

test('missing face frames and a 1500ms frame stall both disable selection and show missing', () => {
  const guidance = createGazeGuidance();
  acquire(guidance);
  assert.deepEqual(guidance.update(null, bounds, 300), { status: 'ready', canSelect: false });
  assert.deepEqual(guidance.update(null, bounds, 1800), { status: 'missing', canSelect: false });
  guidance.reset();
  acquire(guidance);
  assert.deepEqual(guidance.tick(1749), { status: 'ready', canSelect: true });
  assert.deepEqual(guidance.tick(1750), { status: 'missing', canSelect: false });
  assert.deepEqual(guidance.update(inside, bounds, 1800), { status: 'missing', canSelect: false });
  assert.deepEqual(guidance.update(inside, bounds, 2050), { status: 'ready', canSelect: true });
});

test('failed initial samples share startup grace and alternating failures do not reset guidance delay', () => {
  const guidance = createGazeGuidance();
  assert.deepEqual(guidance.update(away, bounds, 0), { status: 'waiting', canSelect: false });
  assert.deepEqual(guidance.update(null, bounds, 1600), { status: 'waiting', canSelect: false });
  assert.deepEqual(guidance.update(away, bounds, 2500), { status: 'away', canSelect: false });
  guidance.reset();
  acquire(guidance);
  guidance.update(away, bounds, 300);
  guidance.update(null, bounds, 1000);
  assert.deepEqual(guidance.update(null, bounds, 1800), { status: 'missing', canSelect: false });
});

test('invalid coordinates or degenerate bounds are missing, not clamped into selectable space', () => {
  for (const [point, candidateBounds] of [
    [{ x: NaN, y: 400 }, bounds], [{ x: 300, y: Infinity }, bounds],
    [inside, null], [inside, { ...bounds, left: 500 }],
    [inside, { ...bounds, bottom: 100 }], [inside, { ...bounds, top: NaN }],
  ]) {
    const guidance = createGazeGuidance();
    acquire(guidance);
    assert.deepEqual(guidance.update(point, candidateBounds, 300), { status: 'ready', canSelect: false });
    assert.deepEqual(guidance.update(point, candidateBounds, 1800), { status: 'missing', canSelect: false });
  }
});

test('reset clears acquisition and the startup clock without inventing readiness on a timer', () => {
  const guidance = createGazeGuidance();
  acquire(guidance, 10000);
  assert.deepEqual(guidance.reset(), { status: 'waiting', canSelect: false });
  assert.deepEqual(guidance.tick(20000), { status: 'waiting', canSelect: false });
  assert.deepEqual(guidance.tick(22499), { status: 'waiting', canSelect: false });
  assert.deepEqual(guidance.tick(22500), { status: 'missing', canSelect: false });
  guidance.update(inside, bounds, 23000);
  assert.deepEqual(guidance.tick(23250), { status: 'missing', canSelect: false });
  assert.deepEqual(guidance.update(inside, bounds, 23250), { status: 'ready', canSelect: true });
});

test('a resumed frame still requires reacquisition if the timer was also paused', () => {
  const guidance = createGazeGuidance();
  acquire(guidance);
  assert.deepEqual(guidance.update(inside, bounds, 1750), { status: 'missing', canSelect: false });
  assert.deepEqual(guidance.update(inside, bounds, 1999), { status: 'missing', canSelect: false });
  assert.deepEqual(guidance.update(inside, bounds, 2000), { status: 'ready', canSelect: true });
});
