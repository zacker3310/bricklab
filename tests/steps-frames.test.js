// What is framed at a step: every piece that it adds, those that are picked in the editor, and a sub-build as one thing
// where it joins.
import test from 'node:test';
import assert from 'node:assert/strict';
import { COLORS } from '../dist/src/model.js';
import { resolveSteps } from '../dist/src/step-plan.js';
import { frames } from '../dist/src/view.js';

const piece = (id, part, x, y, z, more) => ({ id, part, x, y, z, r: 0, color: COLORS[0][1], ...more });
const STAIR = [
  piece('base-left', 'b22', -2, 0, -1),
  piece('base-right', 'b22', 0, 0, -1),
  piece('middle', 'b22', -2, 3, -1),
  piece('cap', 'p22', -2, 6, -1),
];
const box = (x, y, h) => ({ x, x2: x + 2, y, y2: y + h, z: -1, z2: 1 }),
  LIST = resolveSteps(STAIR, null),
  ASIDE = resolveSteps(STAIR, {
    steps: [
      { ids: ['base-left', 'base-right'] },
      { ids: ['middle'], sub: 'a' },
      { ids: ['cap'], sub: 'a' },
      { attach: 'a', name: 'Post' },
    ],
  });

test('each piece that a step adds has a frame round its own box', () => {
  assert.deepEqual(frames(LIST, 0, STAIR), [{ kind: 'step', boxes: [box(-2, 0, 3), box(0, 0, 3)] }]);
  assert.deepEqual(frames(LIST, 1, STAIR), [{ kind: 'step', boxes: [box(-2, 3, 3)] }]);
});

test('a piece of a sub-build is framed on the plate, and where it joins one frame goes round all of it', () => {
  assert.deepEqual(frames(ASIDE, 1, STAIR), [{ kind: 'step', boxes: [box(-2, 0, 3)] }]);
  assert.deepEqual(frames(ASIDE, 2, STAIR), [{ kind: 'step', boxes: [box(-2, 3, 1)] }]);
  assert.deepEqual(frames(ASIDE, 3, STAIR), [{ kind: 'join', boxes: [box(-2, 3, 4)] }]);
});

test('picked pieces have frames of their own kind, and only where the step shows them', () => {
  assert.deepEqual(frames(LIST, 1, STAIR, { pick: ['base-right', 'middle', 'cap'] }), [
    { kind: 'pick', boxes: [box(0, 0, 3), box(-2, 3, 3)] },
  ]);
  assert.deepEqual(frames(LIST, 0, STAIR, { pick: ['base-right'] }), [
    { kind: 'step', boxes: [box(-2, 0, 3)] },
    { kind: 'pick', boxes: [box(0, 0, 3)] },
  ]);
});

test('what is out of sight has no frame, and a cut piece has one round what is left of it', () => {
  assert.deepEqual(frames(LIST, 0, STAIR, { unseen: new Set(['base-left']) }), [
    { kind: 'step', boxes: [box(0, 0, 3)] },
  ]);
  assert.deepEqual(frames(LIST, 0, STAIR, { unseen: new Set(['base-left', 'base-right']) }), []);
  const section = { axis: 'x', at: 1, flip: false };
  assert.deepEqual(frames(LIST, 0, STAIR, { section })[0].boxes[1], { ...box(0, 0, 3), x2: 1 });
  // A sub-build stands whole on the plate, wherever the plane is.
  assert.deepEqual(frames(ASIDE, 1, STAIR, { section: { axis: 'y', at: 1, flip: false } }), [
    { kind: 'step', boxes: [box(-2, 0, 3)] },
  ]);
  assert.deepEqual(frames(ASIDE, 3, STAIR, { unseen: new Set(['cap']) }), [{ kind: 'join', boxes: [box(-2, 3, 3)] }]);
});

test('a frame goes by half studs, and nothing given is written to', () => {
  const bricks = [piece('a', 'b22', 0, 0, 0, { dx: 10 })],
    before = JSON.stringify(bricks);
  const [{ boxes }] = frames(resolveSteps(bricks, null), 0, bricks);
  assert.equal(boxes[0].x, 0.5);
  assert.equal(JSON.stringify(bricks), before);
  assert.deepEqual(frames([], 0, bricks), []);
});
