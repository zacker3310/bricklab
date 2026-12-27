// A view that is kept for a step: how it is stored, let go and refused, and how it is shown on a screen that is narrower
// than the one it was kept on.
import test from 'node:test';
import assert from 'node:assert/strict';
import { COLORS, UNIT } from '../dist/src/model.js';
import { FOV, keptView } from '../dist/src/space.js';
import { editSteps, planOf, resolveSteps } from '../dist/src/step-plan.js';

const piece = (id, x) => ({ id, part: 'b22', x, y: 0, z: 0, r: 0, color: COLORS[0][1] });
const ROW = [piece('a', 0), piece('b', 3), piece('c', 6)],
  AB = { ids: ['a', 'b'] },
  C = { ids: ['c'] },
  VIEW = { position: [30.123456, 26, 34], target: [0, 2.2, 0] };
const row = (...steps) => resolveSteps(ROW, { steps });
function view(list, op) {
  const before = JSON.stringify([list, op]),
    done = editSteps(list, ROW, { op: 'view', step: 0, ...op });
  assert.equal(JSON.stringify([list, op]), before);
  if (!done.error) assert.deepEqual(planOf(resolveSteps(ROW, done.instructions)), done.instructions);
  return done;
}

test('a view is kept to four places, replaced, and let go', () => {
  const kept = { position: [30.1235, 26, 34], target: [0, 2.2, 0] },
    one = view(row(AB, C), { camera: { ...VIEW, projection: 'perspective' } });
  assert.deepEqual(one, {
    instructions: { steps: [{ ...AB, camera: kept }, C] },
    i: 0,
    label: 'Keep view for step 1',
  });
  const list = resolveSteps(ROW, one.instructions),
    flat = view(list, { camera: { ...VIEW, projection: 'orthographic' } });
  assert.deepEqual(flat.instructions.steps[0].camera, { ...kept, projection: 'orthographic' });
  // From flat back to not.
  assert.deepEqual(view(resolveSteps(ROW, flat.instructions), { camera: VIEW }).instructions.steps[0].camera, kept);
  const none = view(list, { camera: null });
  assert.deepEqual([none.instructions.steps, none.label], [[AB, C], 'Free view of step 1']);
});

test('what is no view is refused, and so is letting go of none', () => {
  const words = { error: 'A view needs a position and a target' };
  for (const camera of [
    { position: [1, 2, 3] },
    { position: [1, 2, 3], target: [1, 2, 3] },
    { position: [1, 2, NaN], target: [0, 0, 0] },
    { position: [1, 2, 3000], target: [0, 0, 0] },
    'front',
    undefined,
  ])
    assert.deepEqual(view(row(AB, C), { camera }), words);
  assert.deepEqual(view(row(AB, C), { camera: null }), { error: 'This step has no view of its own' });
  assert.deepEqual(view(row(AB, C), { step: 4, camera: VIEW }), { error: 'There is no step 5' });
});

test('what else a view holds stays, and one that this studio cannot read is not written over', () => {
  const list = row({ ...AB, camera: { ...VIEW, lens: 35, projection: 'fisheye' } }, C),
    { camera } = view(list, { camera: { position: [1, 2, 3], target: [0, 0, 0] } }).instructions.steps[0];
  assert.deepEqual(camera, { position: [1, 2, 3], target: [0, 0, 0], lens: 35 });
  for (const strange of ['front', { from: 'above' }, { position: [1, 2, 9999], target: [0, 0, 0] }])
    for (const given of [VIEW, null])
      assert.deepEqual(view(row({ ...AB, camera: strange }, C), { camera: given }), {
        error: 'This step has a view that this studio cannot read',
      });
});

test('a view goes with its step, stays with the first of two that are joined, and goes when its step is emptied', () => {
  const list = row({ ...AB, camera: VIEW }, C),
    op = (o, l = list) => editSteps(l, ROW, o).instructions.steps;
  assert.equal(op({ op: 'order', step: 0, to: 1 })[1].camera.target[1], 2.2);
  assert.ok(op({ op: 'join', step: 1 })[0].camera);
  assert.equal(op({ op: 'join', step: 1 }).length, 1);
  assert.equal(
    op({ op: 'move', ids: ['a', 'b'], to: 1 }).some((s) => s.camera),
    false,
  );
});

// How far out a point is on a screen, from the middle: 1 is its edge.
function out({ position, target }, [x, y, z], shape, flat) {
  const sub = (a, b) => a.map((v, i) => v - b[i]),
    dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0),
    long = Math.hypot(...sub(target, position)),
    look = sub(target, position).map((v) => v / long),
    flatLong = Math.hypot(look[0], look[2]),
    across = [-look[2] / flatLong, 0, look[0] / flatLong],
    from = sub([x, y * UNIT, z], position),
    deep = (flat ? long : dot(from, look)) * Math.tan((FOV * Math.PI) / 360);
  return Math.abs(dot(from, across)) / (deep * shape);
}
test('on a narrow screen the camera steps back until what is new is on it, and no further', () => {
  const box = { x: 12, x2: 14, y: 0, y2: 3, z: -1, z2: 1 },
    ends = [box.x, box.x2].flatMap((x) => [box.y, box.y2].flatMap((y) => [box.z, box.z2].map((z) => [x, y, z])));
  for (const flat of [false, true]) {
    const from = { position: [0, 26, 44], target: [0, 2.2, 0] },
      // On the screen it was kept on it is exact.
      wide = keptView(from, [box], { shape: 1440 / 900, flat });
    assert.deepEqual(wide, from);
    assert.deepEqual(keptView(from, [box], { shape: 4 / 3, flat }), from);
    const narrow = keptView(from, [box], { shape: 390 / 844, flat }),
      most = Math.max(...ends.map((p) => out(narrow, p, 390 / 844, flat)));
    assert.ok(most <= 1 && most > 0.85, `${most}`);
    assert.deepEqual(narrow.target, from.target);
    // Along the line of sight, so it is seen from the same side.
    const turned = narrow.position.map((v, i) => v / narrow.position[2] - from.position[i] / from.position[2]);
    assert.ok(narrow.position[2] > from.position[2] && Math.abs(turned[0]) < 1e-9);
    // What the picture never showed does not count, and with nothing new it stays.
    assert.deepEqual(keptView(from, [{ ...box, x: 60, x2: 62 }], { shape: 390 / 844, flat }), from);
    assert.deepEqual(keptView(from, [], { shape: 390 / 844, flat }), from);
  }
});
