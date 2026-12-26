// The rules of the section plane and of the exploded view, as plain numbers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { UNIT, bounds } from '../dist/src/model.js';
import {
  SPREAD_MAX,
  cutAway,
  defaultSection,
  explodedBox,
  keptBox,
  planeFor,
  lifted,
  sectionAt,
  sectionPlane,
  sectionRange,
  sectionSide,
  stepSection,
  stepSpread,
} from '../dist/src/view.js';

const piece = (id, x, y, z, more = {}) => ({ id, part: 'b22', x, y, z, r: 0, color: '#ef6454', ...more });
const concorde = JSON.parse(
  await readFile(new URL('../dist/builds/concorde.bricklab', import.meta.url), 'utf8'),
).bricks;
const AXES = ['x', 'y', 'z'];
const at = (axis, where, flip = false) => ({ axis, at: where, flip });

test('the range of an axis is whole studs or plates round every piece, and nothing for no pieces', () => {
  assert.equal(sectionRange([], 'x'), null);
  const list = [piece('a', -3, 0, 1), piece('b', 4, 6, 2)];
  assert.deepEqual(sectionRange(list, 'x'), { min: -3, max: 6 });
  assert.deepEqual(sectionRange(list, 'y'), { min: 0, max: 9 });
  assert.deepEqual(sectionRange(list, 'z'), { min: 1, max: 4 });
  // Half a stud further on, the piece reaches into a cell more.
  assert.deepEqual(sectionRange([piece('a', 0, 0, 0, { dx: 10 })], 'x'), { min: 0, max: 3 });
});

test('a piece is cut away, cut through or kept, and one that only touches the plane is not cut through', () => {
  const b = piece('a', 2, 3, 0);
  assert.deepEqual(
    [1, 2, 3, 4, 5].map((v) => sectionSide(b, at('x', v))),
    [-1, -1, 0, 1, 1],
  );
  assert.deepEqual(
    [1, 2, 3, 4, 5].map((v) => sectionSide(b, at('x', v, true))),
    [1, 1, 0, -1, -1],
  );
  assert.deepEqual(
    [3, 4, 6].map((v) => sectionSide(b, at('y', v))),
    [-1, 0, 1],
  );
  assert.equal(sectionSide(piece('a', 2, 0, 0, { dx: 10 }), at('x', 3)), 0);
  assert.equal(sectionSide(piece('a', 2, 0, 0, { dx: 10 }), at('x', 2)), -1);
});

test('without a section nothing is cut away, and flipping one swaps the pieces it keeps and cuts away', () => {
  assert.deepEqual(cutAway(concorde, null), []);
  for (const axis of AXES) {
    const { min, max } = sectionRange(concorde, axis);
    for (const where of [min, Math.floor((min + max) / 2), max]) {
      const side = (flip) => concorde.map((b) => sectionSide(b, at(axis, where, flip)));
      assert.deepEqual(
        side(true),
        side(false).map((v) => (v ? -v : 0)),
      );
      assert.deepEqual(
        cutAway(concorde, at(axis, where)),
        concorde.filter((b, i) => side(false)[i] === -1).map((b) => b.id),
      );
    }
    assert.equal(cutAway(concorde, at(axis, max)).length, 0);
    assert.equal(cutAway(concorde, at(axis, min)).length, concorde.length);
  }
});

test('the plane and the piece test agree on every piece of the Concorde', () => {
  for (const axis of AXES)
    for (const flip of [false, true]) {
      const { min, max } = sectionRange(concorde, axis),
        section = at(axis, Math.floor((min + max + 1) / 2), flip),
        { normal, constant } = sectionPlane(section);
      for (const b of concorde) {
        const q = bounds(b),
          far = [
            [q.X / 2, q.X2 / 2],
            [q.y * UNIT, q.y2 * UNIT],
            [q.Z / 2, q.Z2 / 2],
          ][AXES.indexOf(axis)].map((v) => normal[AXES.indexOf(axis)] * v + constant),
          side = far.every((d) => d <= 1e-9) ? -1 : far.every((d) => d >= -1e-9) ? 1 : 0;
        assert.equal(sectionSide(b, section), side);
      }
    }
});

test('a new section goes through the middle and takes away the side that the viewer is on', () => {
  const list = [piece('a', 0, 0, 0), piece('b', 6, 0, 0)];
  assert.equal(defaultSection([], { x: 0, y: 0, z: 0 }, 'x'), null);
  assert.deepEqual(defaultSection(list, { x: 50, y: 9, z: 9 }, 'x'), at('x', 4));
  assert.deepEqual(defaultSection(list, { x: -50, y: 9, z: 9 }, 'x'), at('x', 4, true));
  // Up is counted in plates, and the eye is in studs.
  assert.deepEqual(defaultSection(list, { x: 0, y: 0.7, z: 0 }, 'y'), at('y', 2, true));
  assert.deepEqual(defaultSection(list, { x: 0, y: 0.9, z: 0 }, 'y'), at('y', 2));
  // Never -0, which is another number to a test and to a screen reader.
  assert.ok(Object.is(defaultSection([piece('a', -1, 0, 0)], { x: 9, y: 0, z: 0 }, 'x').at, 0));
});

test('a step moves the plane and stops at the ends of the build, and a drag puts it on whole steps', () => {
  const list = [piece('a', 0, 0, 0), piece('b', 6, 0, 0)],
    s = at('x', 4, true);
  assert.deepEqual(stepSection(s, list, 1), at('x', 5, true));
  assert.deepEqual(stepSection(s, list, 4), at('x', 8, true));
  assert.deepEqual(stepSection(s, list, -9), at('x', 0, true));
  assert.equal(stepSection(s, [], 1), s);
  assert.deepEqual(sectionAt(s, list, 0.5), at('x', 4, true));
  assert.deepEqual(sectionAt(s, list, 0.99), at('x', 8, true));
  assert.deepEqual(sectionAt(s, list, -3), at('x', 0, true));
  // A plane that the build has shrunk away from comes back to it.
  assert.deepEqual(stepSection(at('x', 40), list, 0), at('x', 8));
});

test('a piece sees the plane where it is, however it is turned', () => {
  const quarter = Math.PI / 2;
  for (const axis of AXES)
    for (const flip of [false, true])
      for (const r of [0, 1, 2, 3]) {
        const section = at(axis, 3, flip),
          here = [1.5, 2 * UNIT, -4],
          { normal, constant } = sectionPlane(section),
          own = planeFor(section, here, r);
        for (const [x, y, z] of [
          [0, 0, 0],
          [1, 0.4, -2],
          [-0.5, 1.2, 0.25],
        ]) {
          const turned = [
              x * Math.cos(r * quarter) + z * Math.sin(r * quarter) + here[0],
              y + here[1],
              -x * Math.sin(r * quarter) + z * Math.cos(r * quarter) + here[2],
            ],
            depth = (n, c, p) => n[0] * p[0] + n[1] * p[1] + n[2] * p[2] + c;
          assert.ok(Math.abs(depth(normal, constant, turned) - depth(own.normal, own.constant, [x, y, z])) < 1e-9);
        }
      }
});

test('what is left of the box of a piece that is cut through', () => {
  const b = piece('a', 2, 3, 0);
  assert.deepEqual(keptBox(b, null), { x: 2, y: 3, z: 0, x2: 4, y2: 6, z2: 2 });
  assert.deepEqual(keptBox(b, at('x', 3)), { x: 2, y: 3, z: 0, x2: 3, y2: 6, z2: 2 });
  assert.deepEqual(keptBox(b, at('y', 4, true)), { x: 2, y: 4, z: 0, x2: 4, y2: 6, z2: 2 });
  assert.deepEqual(keptBox(b, at('x', 9)), keptBox(b, null));
});

test('the exploded view lifts every course away from the one below and never lets two pieces meet', () => {
  assert.equal(lifted(6, 0), 6);
  assert.equal(lifted(6, 0.5), 9);
  assert.equal(lifted(0, 2), 0);
  for (const spread of [0.25, 0.5, 1, 2])
    for (const a of concorde.slice(0, 60))
      for (const b of concorde) {
        const p = bounds(a),
          q = bounds(b);
        if (q.y >= p.y2) assert.ok(lifted(q.y, spread) >= lifted(p.y, spread) + (p.y2 - p.y) - 1e-9);
      }
});

test('the spread goes by quarters from none to its most', () => {
  assert.equal(stepSpread(0.5, 1), 0.75);
  assert.equal(stepSpread(0.5, -1), 0.25);
  assert.equal(stepSpread(0, -1), 0);
  assert.equal(stepSpread(SPREAD_MAX, 1), SPREAD_MAX);
});

test('the box of a build that is spread reaches up to its highest piece', () => {
  const list = [piece('a', 0, 0, 0), piece('b', 0, 3, 0)];
  assert.deepEqual(explodedBox(list, 0.5), { x: 0, y: 0, z: 0, x2: 2, y2: 7.5, z2: 2 });
  assert.deepEqual(explodedBox(list, 0), { x: 0, y: 0, z: 0, x2: 2, y2: 6, z2: 2 });
});

test('a piece whose shape is narrower than its place is cut away once nothing of the shape is left', () => {
  // One stud deep in a place two deep, on the side toward z-.
  const extents = new Map([['b22', { min: { x: -1, y: 0, z: -1 }, max: { x: 1, y: 1.2, z: 0 } }]]),
    b = piece('a', 0, 0, 0);
  assert.equal(sectionSide(b, at('z', 1)), 0);
  assert.equal(sectionSide(b, at('z', 1), extents), 1);
  assert.equal(sectionSide(b, at('z', 1, true), extents), -1);
  assert.deepEqual(cutAway([b], at('z', 1, true), extents), ['a']);
  assert.equal(sectionSide(b, at('x', 1), extents), 0);
  // Turned half round it is on the other side.
  assert.equal(sectionSide({ ...b, r: 2 }, at('z', 1), extents), -1);
});
