import test from 'node:test';
import assert from 'node:assert/strict';
import { Model, PARTS, COLORS, bounds, sideFaces, UNIT } from '../dist/src/model.js';
import {
  STUD_MM,
  PLATE_MM,
  boxOf,
  moved,
  rotated,
  mirrored,
  arrayed,
  circled,
  measure,
  axisParam,
  pickHandle,
  parseNumber,
  mirrorTurn,
} from '../dist/src/cad.js';
const c = COLORS[0][1],
  at = (part, x, y, z, r = 0, id = part + x + y + z) => ({ id, part, x, y, z, r, color: c });
const apply = (list, patches) => list.map((b) => ({ ...b, ...patches.find((p) => p.id === b.id)?.patch }));
const footprint = (list) =>
  list
    .map((b) => {
      const a = bounds(b);
      return [a.x, a.x2, a.z, a.z2, a.y].join();
    })
    .sort();
test('nominal dimensions: 8 mm stud pitch, 3.2 mm plate, and the render scale matches', () => {
  assert.equal(STUD_MM, 8);
  assert.equal(PLATE_MM, 3.2);
  assert.ok(Math.abs(UNIT - PLATE_MM / STUD_MM) < 1e-9);
});
test('boxOf spans rotated pieces', () => {
  assert.deepEqual(boxOf([at('b24', 0, 0, 0, 1), at('b11', 5, 3, 5)]), { x: 0, z: 0, y: 0, x2: 6, z2: 6, y2: 6 });
});
test('moved offsets every piece', () => {
  assert.deepEqual(moved([at('b11', 1, 2, 3, 0, 'a')], { x: 2, y: 1, z: -1 }), [
    { id: 'a', patch: { x: 3, y: 3, z: 2 } },
  ]);
});
test('quarter turns stay on the lattice, keep relative layout rigid, and four return home', () => {
  const list = [at('b24', 0, 0, 0), at('b12', 4, 3, 1, 1), at('s23', -3, 0, 2, 3)];
  let now = list;
  for (let i = 0; i < 4; i++) {
    now = apply(now, rotated(now));
    for (const b of now) for (const k of ['x', 'y', 'z', 'r']) assert.ok(Number.isInteger(b[k]), k);
  }
  assert.deepEqual(footprint(now), footprint(list));
  assert.deepEqual(
    now.map((b) => b.r),
    list.map((b) => b.r),
  );
});
test("a group turn matches the scene's direction: local +x goes to world -z", () => {
  const list = [at('b11', 0, 0, 0, 0, 'a'), at('b11', 3, 0, 0, 0, 'b')],
    after = apply(list, rotated(list));
  const a = after.find((b) => b.id === 'a'),
    b = after.find((b) => b.id === 'b');
  assert.equal(a.x, b.x);
  assert.equal(b.z, a.z - 3);
});
test('turning keeps side features facing the same neighbour', () => {
  const list = [at('h11o', 0, 0, 0, 0, 'h'), at('n11o', 1, 0, 0, 0, 'n')],
    after = apply(list, rotated(list)),
    m = new Model();
  assert.equal(m.addMany(after), null);
});
test('every catalog part has a mirror orientation for each turn and axis', () => {
  for (const p of PARTS)
    for (let r = 0; r < 4; r++)
      for (const axis of ['x', 'z']) {
        const t = mirrorTurn(p, r, axis);
        assert.ok(t !== null, p.id + r + axis);
        if (p.w !== p.d) assert.equal(t % 2, r % 2, 'keeps its footprint');
      }
});
test('mirroring swaps side features across the plane', () => {
  const b = at('l11r', 0, 0, 0, 0, 'a'),
    [{ patch }] = mirrored([b], 'x');
  const out = { ...b, ...patch };
  assert.deepEqual([...sideFaces(out).studs], ['x+']);
  assert.deepEqual([...sideFaces(out).holes], ['x-']);
});
test('mirroring a slope flips its fall line along the mirror axis only', () => {
  const b = at('s22', 0, 0, 0, 1, 'a'),
    out = { ...b, ...mirrored([b], 'x')[0].patch };
  assert.equal(out.r, 3);
  const n = { ...b, ...mirrored([b], 'z')[0].patch };
  assert.equal(n.r, 1);
});
test('a double mirror is the identity on position and on what the piece looks like', () => {
  const list = [at('b24', 0, 0, 0, 1), at('l12e', 5, 0, 3, 0), at('s23', -4, 3, 1, 2)];
  const twice = apply(apply(list, mirrored(list, 'x')), mirrored(apply(list, mirrored(list, 'x')), 'x'));
  assert.deepEqual(footprint(twice), footprint(list));
  twice.forEach((b, i) => {
    assert.deepEqual([...sideFaces(b).studs].sort(), [...sideFaces(list[i]).studs].sort());
  });
});
test('mirroring about a plane reflects across it, and a linked pair still grips', () => {
  const list = [at('h11o', 0, 0, 0, 0, 'h'), at('n11o', 1, 0, 0, 0, 'n')],
    out = apply(list, mirrored(list, 'x', { plane: 0 }));
  const m = new Model();
  assert.equal(m.addMany(out), null);
  assert.deepEqual(
    out.map((b) => b.x).sort((a, b) => a - b),
    [-2, -1],
  );
});
test('array produces count-1 copies stepped from the originals', () => {
  const out = arrayed([at('b12', 0, 0, 0)], 3, { x: 2, y: 0, z: 0 });
  assert.deepEqual(
    out.map((b) => b.x),
    [2, 4],
  );
  assert.ok(out.every((b) => !('id' in b)));
  assert.equal(arrayed([at('b12', 0, 0, 0)], 1, { x: 2, y: 0, z: 0 }).length, 0);
});
test('circular patterns on the lattice make 2 or 4 quarter-turned copies', () => {
  const out = circled([at('b12', 2, 0, 0)], 4, { x: 0, z: 0 });
  assert.equal(out.length, 3);
  const m = new Model();
  assert.equal(m.addMany([at('b12', 2, 0, 0), ...out]), null);
  assert.throws(() => circled([at('b12', 2, 0, 0)], 3, { x: 0, z: 0 }), /2 or 4/);
});
test('measure reports gaps and centre distance in nominal units', () => {
  const r = measure(at('b11', 0, 0, 0), at('b11', 3, 0, 0));
  assert.deepEqual([r.gap.x, r.gap.y, r.gap.z], [2, 0, 0]);
  assert.equal(r.mm.gap, 16);
  assert.equal(r.mm.centre, 24);
  const up = measure(at('b11', 0, 0, 0), at('b11', 0, 6, 0));
  assert.equal(up.gap.y, 3);
  assert.ok(Math.abs(up.mm.gap - 9.6) < 1e-9);
  assert.equal(measure(at('b24', 0, 0, 0), at('b11', 1, 0, 1)).touching, true);
});
test('axisParam finds the closest point on an axis to a view ray', () => {
  const t = axisParam({ x: 5, y: 10, z: 0 }, { x: 0, y: -1, z: 0 }, { x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 });
  assert.ok(Math.abs(t - 5) < 1e-9);
  assert.equal(
    axisParam({ x: 5, y: 10, z: 0 }, { x: 1, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }),
    null,
  );
});
test('pickHandle chooses the nearest handle inside its tolerance', () => {
  const handles = [
    {
      id: 'x',
      points: [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
      ],
    },
    {
      id: 'y',
      points: [
        { x: 0, y: 0 },
        { x: 0, y: -100 },
      ],
    },
  ];
  assert.equal(pickHandle(handles, { x: 50, y: 3 }, 10), 'x');
  assert.equal(pickHandle(handles, { x: 2, y: -60 }, 10), 'y');
  assert.equal(pickHandle(handles, { x: 60, y: 60 }, 10), null);
});
test('parseNumber: absolute, relative and units, and it refuses what the lattice cannot hold', () => {
  const n = (s, cur = 4, u = 'stud') => parseNumber(s, cur, u);
  assert.equal(n('7'), 7);
  assert.equal(n('-2'), -2);
  assert.equal(n('+3'), 7);
  assert.equal(n('~-1'), 3);
  assert.equal(n('24mm'), 3);
  assert.equal(n('+8 mm'), 5);
  assert.equal(n('9.6mm', 0, 'plate'), 3);
  assert.equal(n('2 studs', 0, 'plate'), 5);
  assert.throws(() => n('1.5'), /whole/);
  assert.throws(() => n('5mm'), /whole/);
  assert.throws(() => n('abc'), /number/);
  assert.throws(() => n(''), /number/);
});
