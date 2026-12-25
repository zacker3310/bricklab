// Replacing the part or the colour of a selection: which patches it makes, and what the model does with them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Model, PARTS, COLORS, COPY_LOCKED, bounds, dims } from '../dist/src/model.js';
import { replacedPart, recoloured } from '../dist/src/cad.js';
const C = COLORS.map((c) => c[1]),
  at = (part, x, y, z, r = 0, color = C[0], id = part + x + y + z) => ({ id, part, x, y, z, r, color });
const open = (bricks, more = {}) => {
  const m = new Model();
  m.replace({ format: 'bricklab', version: 2, name: 'T', bricks, ...more });
  m.past.length = 0;
  return m;
};
const patchesOf = (list) => Object.fromEntries(list.map((u) => [u.id, u.patch]));
test('replacing a part patches only the pieces that change', () => {
  const list = [at('b24', 0, 0, 0), at('p24', 4, 0, 0), at('p24', 8, 0, 0, 1)];
  assert.deepEqual(replacedPart(list, 'p24'), [{ id: 'b24000', patch: { part: 'p24' } }]);
  assert.deepEqual(replacedPart(list.slice(1), 'p24'), []);
  assert.deepEqual(replacedPart([], 'p24'), []);
});
test('painting patches only the pieces that change', () => {
  const list = [at('b24', 0, 0, 0, 0, C[1]), at('b24', 4, 0, 0, 0, C[2])];
  assert.deepEqual(recoloured(list, C[2]), [{ id: 'b24000', patch: { color: C[2] } }]);
  assert.deepEqual(recoloured(list.slice(1), C[2]), []);
});
test('a part that fits the old footprint only when turned is turned, and stands exactly there', () => {
  // A 1 x 2 brick is two wide; a 1 x 2 slope is two deep.
  assert.deepEqual(replacedPart([at('b12', 3, 0, 5, 0, C[0], 'a')], 's12'), [
    { id: 'a', patch: { part: 's12', r: 1 } },
  ]);
  assert.deepEqual(replacedPart([at('b12', 3, 0, 5, 3, C[0], 'a')], 's12'), [
    { id: 'a', patch: { part: 's12', r: 0 } },
  ]);
  for (const from of PARTS)
    for (const to of PARTS)
      for (let r = 0; r < 4; r++) {
        const b = at(from.id, 1, 0, 2, r),
          [u] = replacedPart([b], to.id);
        if (from === to) {
          assert.equal(u, undefined);
          continue;
        }
        const next = { ...b, ...u.patch },
          was = dims(b),
          now = dims(next),
          fits = (d) => d.w === was.w && d.d === was.d,
          same = [from.w, from.d].sort().join() === [to.w, to.d].sort().join();
        assert.equal(fits(now), same, `${from.id} to ${to.id} at ${r}`);
        assert.equal('r' in u.patch, same && !fits(dims({ ...b, part: to.id })), 'turned only when it has to be');
        assert.deepEqual([next.x, next.y, next.z], [1, 0, 2], 'the corner stays');
      }
});
test('a part of another size keeps the corner', () => {
  const b = at('b12', 3, 0, 5, 1, C[0], 'a'),
    [u] = replacedPart([b], 'b24');
  assert.deepEqual(u, { id: 'a', patch: { part: 'b24' } });
  const box = bounds({ ...b, ...u.patch });
  assert.deepEqual([box.x, box.z, box.x2, box.z2], [3, 5, 5, 9]);
});
test('a replacement is one undo step', () => {
  const m = open([at('b24', 0, 0, 0), at('b24', 4, 0, 0), at('t22', 0, 3, 0)]),
    before = JSON.stringify(m.bricks);
  assert.equal(m.batch({ update: replacedPart(m.bricks.slice(0, 2), 's24') }, 'Replace 2 pieces'), null);
  assert.deepEqual(
    m.bricks.map((b) => b.part),
    ['s24', 's24', 't22'],
  );
  assert.equal(m.past.length, 1);
  m.undo();
  assert.equal(JSON.stringify(m.bricks), before);
});
test('something in the way refuses the whole replacement', () => {
  const m = open([
      at('b12', 0, 0, 0, 0, C[0], 'a'),
      at('b12', 0, 0, 5, 0, C[0], 'free'),
      at('b12', 2, 0, 0, 0, C[0], 'wall'),
    ]),
    before = JSON.stringify(m.serialize());
  assert.equal(m.batch({ update: replacedPart(m.bricks.slice(0, 2), 'b14') }), 'Space is occupied');
  assert.equal(JSON.stringify(m.serialize()), before);
  assert.equal(m.past.length, 0);
});
test('a shorter part under a stack leaves it floating, or with gravity on lets it fall in the same step', () => {
  for (const gravity of [false, true]) {
    const m = open([at('b22', 0, 0, 0, 0, C[0], 'low'), at('b22', 0, 3, 0, 0, C[0], 'high')]);
    m.gravity = gravity;
    assert.equal(m.batch({ update: replacedPart([m.bricks[0]], 'p22') }), null);
    assert.equal(m.bricks.find((b) => b.id === 'high').y, gravity ? 1 : 3);
    m.undo();
    assert.equal(m.bricks.find((b) => b.id === 'high').y, 3);
    assert.equal(m.bricks.find((b) => b.id === 'low').part, 'b22');
  }
});
test('a lone pattern copy is refused, and with its source the copies follow the source', () => {
  const m = open([at('b22', 0, 0, 0, 0, C[0], 's')]);
  assert.equal(m.addPattern({ sources: ['s'], count: 3, x: 2, y: 0, z: 0 }), null);
  const copies = m.bricks.filter((b) => b.feature);
  assert.equal(m.batch({ update: replacedPart(copies, 'r22') }), COPY_LOCKED);
  assert.equal(m.batch({ update: recoloured(copies, C[3]) }), COPY_LOCKED);
  assert.equal(m.batch({ update: replacedPart(m.bricks, 'r22') }), null);
  assert.equal(m.batch({ update: recoloured(m.bricks, C[3]) }), null);
  assert.ok(m.bricks.length === 3 && m.bricks.every((b) => b.part === 'r22' && b.color === C[3]));
});
test('replacing writes to nothing it is given, and a piece keeps the fields this version does not know', () => {
  const list = [Object.freeze({ ...at('b12', 0, 0, 0, 0, C[0], 'a'), mystery: 7 })];
  Object.freeze(list);
  assert.deepEqual(patchesOf(replacedPart(list, 's12')), { a: { part: 's12', r: 1 } });
  assert.deepEqual(patchesOf(recoloured(list, C[4])), { a: { color: C[4] } });
  const m = open(list.map((b) => ({ ...b })));
  m.batch({ update: replacedPart(m.bricks, 's12') });
  assert.equal(m.bricks[0].mystery, 7);
});
