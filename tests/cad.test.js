import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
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
  thin,
  lassoPick,
  pivotAt,
} from '../dist/src/cad.js';
import * as shipped from './oracle/cad.js';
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
// A small seeded generator, so a failure can be run again from the seed in its message.
const seeded = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pick = (rand, list) => list[Math.floor(rand() * list.length)];
const whole = (rand, from, to) => from + Math.floor(rand() * (to - from + 1));
// The parts the shipped cad.js knows.
const FIRST = PARTS.filter((p) => !p.since);
const randomList = (rand, n) =>
  Array.from({ length: n }, (_, i) =>
    Object.freeze(
      at(
        pick(rand, FIRST).id,
        whole(rand, -16, 15),
        whole(rand, 0, 90),
        whole(rand, -16, 15),
        whole(rand, 0, 3),
        'p' + i,
      ),
    ),
  );
test('the oracle is the shipped cad.js byte for byte, but for where it imports the model from', () => {
  const kept = readFileSync(new URL('./oracle/cad.js', import.meta.url), 'utf8'),
    there = "from '../../dist/src/model.js';";
  assert.equal(kept.split(there).length, 2, 'the import line appears once');
  assert.equal(
    createHash('sha256').update(kept.replace(there, "from './model.js';")).digest('hex'),
    '571a8c79ef9adcb958d49357f9f4b05e8dfa35bd4532b667d3e521111ae57273',
  );
});
test('without a pivot, turning, flipping and mirroring answer as the shipped cad.js does, over random lists', () => {
  for (let seed = 1; seed <= 400; seed++) {
    const rand = seeded(seed),
      list = randomList(rand, whole(rand, 0, 12)),
      plane = whole(rand, -16, 16) / 2;
    assert.deepEqual(rotated(list), shipped.rotated(list), 'seed ' + seed);
    assert.deepEqual(rotated(list, null), shipped.rotated(list), 'seed ' + seed);
    assert.deepEqual(rotated(list, undefined), shipped.rotated(list), 'seed ' + seed);
    for (const axis of ['x', 'z']) {
      assert.deepEqual(mirrored(list, axis), shipped.mirrored(list, axis), 'flip, seed ' + seed);
      assert.deepEqual(
        mirrored(list, axis, { plane }),
        shipped.mirrored(list, axis, { plane }),
        'mirror, seed ' + seed,
      );
    }
  }
});
test('a pivot is the nearest stud corner or stud middle', () => {
  assert.deepEqual(pivotAt({ x: 2.1, z: 3.9 }), { x: 2, z: 4 });
  assert.deepEqual(pivotAt({ x: 2.45, z: 3.55 }), { x: 2.5, z: 3.5 });
  assert.deepEqual(pivotAt({ x: -0.4, z: -0.6 }), { x: -0.5, z: -0.5 });
  assert.deepEqual(pivotAt({ x: 5.01, z: 1.53 }), { x: 5, z: 2 }, 'the middle of a stud edge is neither');
  // deepEqual here tells 0 from -0, which would reach a piece's position.
  assert.deepEqual(pivotAt({ x: -0.1, z: -0.1 }), { x: 0, z: 0 });
  assert.deepEqual(pivotAt({ x: 1.9, y: 7, z: 0 }), { x: 2, z: 0 }, 'height does not matter');
  const rand = seeded(5);
  for (let i = 0; i < 500; i++) {
    const p = { x: rand() * 40 - 20, z: rand() * 40 - 20 },
      got = pivotAt(p),
      far = (q) => Math.hypot(q.x - p.x, q.z - p.z);
    let best = Infinity;
    for (let x = -21; x <= 21; x++)
      for (let z = -21; z <= 21; z++) best = Math.min(best, far({ x, z }), far({ x: x + 0.5, z: z + 0.5 }));
    assert.ok(Math.abs(far(got) - best) < 1e-9, JSON.stringify(p));
    assert.equal(Number.isInteger(got.x), Number.isInteger(got.z), 'a corner or a middle, not the middle of an edge');
  }
});
test('a turn about a pivot carries the group round that point, the way the gizmo turns', () => {
  const list = [at('b14', 2, 0, 0, 0, 'a')];
  assert.deepEqual(rotated(list, { x: 0, z: 0 }), [{ id: 'a', patch: { x: 0, z: -6, r: 1 } }]);
  // About the middle of its own first stud, that stud stays where it is.
  assert.deepEqual(rotated(list, { x: 2.5, z: 0.5 }), [{ id: 'a', patch: { x: 2, z: -3, r: 1 } }]);
});
test('four turns about a pivot come home through the model, and every one is accepted and undone', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const rand = seeded(seed),
      m = new Model(),
      pivot = pivotAt({ x: rand() * 6 - 3, z: rand() * 6 - 3 });
    for (let i = 0; i < 12; i++)
      m.add({
        ...at(pick(rand, PARTS).id, whole(rand, -6, 1), whole(rand, 0, 4) * 3, whole(rand, -6, 1), whole(rand, 0, 3)),
      });
    const start = JSON.stringify(m.bricks);
    for (let i = 0; i < 4; i++) {
      const before = JSON.stringify(m.bricks);
      assert.equal(m.batch({ update: rotated(m.bricks, pivot) }), null, `seed ${seed} turn ${i}`);
      const after = JSON.stringify(m.bricks);
      assert.notEqual(after, before);
      m.undo();
      assert.equal(JSON.stringify(m.bricks), before);
      m.redo();
      assert.equal(JSON.stringify(m.bricks), after);
    }
    assert.equal(JSON.stringify(m.bricks), start, 'seed ' + seed);
  }
});
test('a turn about a pivot that leaves the plate or meets a piece is refused whole', () => {
  const m = new Model();
  m.addMany([at('b14', 10, 0, 0), at('b24', 0, 0, -14)]);
  const before = JSON.stringify(m.bricks);
  assert.equal(m.batch({ update: rotated([m.bricks[0]], { x: 0, z: 0 }) }), 'Space is occupied');
  assert.equal(m.batch({ update: rotated([m.bricks[0]], { x: -6, z: 0 }) }), 'Outside the build plate');
  assert.equal(JSON.stringify(m.bricks), before);
});
const p2 = (x, y) => ({ x, y }),
  SQUARE = [p2(0, 0), p2(100, 0), p2(100, 100), p2(0, 100)];
test('a lasso picks the points inside its loop, in the order they were given', () => {
  const points = [
    { id: 'in', x: 50, y: 50 },
    { id: 'right', x: 150, y: 50 },
    { id: 'corner', x: 2, y: 98 },
    { id: 'above', x: 50, y: -1 },
  ];
  assert.deepEqual(lassoPick(points, SQUARE), ['in', 'corner']);
  assert.deepEqual(lassoPick(points, [...SQUARE].reverse()), ['in', 'corner'], 'drawn the other way round');
  for (let i = 1; i < 4; i++)
    assert.deepEqual(lassoPick(points, [...SQUARE.slice(i), ...SQUARE.slice(0, i)]), ['in', 'corner'], 'begun at ' + i);
  assert.deepEqual(lassoPick([], SQUARE), []);
});
test('a lasso follows a hollow in its loop, and a part it goes round twice is outside', () => {
  const horseshoe = [p2(0, 0), p2(90, 0), p2(90, 90), p2(60, 90), p2(60, 30), p2(30, 30), p2(30, 90), p2(0, 90)];
  assert.deepEqual(
    lassoPick(
      [
        { id: 'left arm', x: 15, y: 80 },
        { id: 'hollow', x: 45, y: 80 },
        { id: 'right arm', x: 75, y: 80 },
        { id: 'bridge', x: 45, y: 15 },
      ],
      horseshoe,
    ),
    ['left arm', 'right arm', 'bridge'],
  );
  // A five-pointed star drawn in one stroke crosses itself round its middle.
  const star = [0, 2, 4, 1, 3].map((i) =>
    p2(100 * Math.sin((i * 2 * Math.PI) / 5), -100 * Math.cos((i * 2 * Math.PI) / 5)),
  );
  assert.deepEqual(
    lassoPick(
      [
        { id: 'middle', x: 0, y: 0 },
        { id: 'point', x: 0, y: -80 },
      ],
      star,
    ),
    ['point'],
  );
});
test('three corners are enough for a lasso', () => {
  const points = [
    { id: 'in', x: 20, y: 20 },
    { id: 'out', x: 80, y: 80 },
  ];
  assert.deepEqual(lassoPick(points, [p2(0, 0), p2(100, 0), p2(0, 100)]), ['in']);
});
test('fewer than three corners pick nothing', () => {
  const points = [
    { id: 'a', x: 0, y: 0 },
    { id: 'b', x: 5, y: 5 },
  ];
  for (const loop of [[], [p2(0, 0)], [p2(0, 0), p2(10, 10)], [p2(5, 5), p2(5, 5), p2(5, 5)]])
    assert.deepEqual(lassoPick(points, loop), []);
  // The one line of a two-cornered loop is crossed there and back, and rounding can put the two crossings either side of a
  // point that lies on it.
  const [a, b] = [p2(0.1, 0.2), p2(7.3, 9.1)],
    crossing = (from, to, y) => ((to.x - from.x) * (y - from.y)) / (to.y - from.y) + from.x;
  let split = 0;
  for (let y = 0.3; y < 9; y += 0.1) {
    const x = Math.min(crossing(a, b, y), crossing(b, a, y));
    if (x !== Math.max(crossing(a, b, y), crossing(b, a, y))) split++;
    assert.deepEqual(lassoPick([{ id: 'on', x, y }], [a, b]), []);
  }
  assert.ok(split > 0);
});
test('thinning a path keeps its ends and drops points closer than the gap to the last one kept', () => {
  const path = Array.from({ length: 101 }, (_, x) => p2(x, 0)),
    before = JSON.stringify(path);
  assert.deepEqual(
    thin(path, 30).map((p) => p.x),
    [0, 30, 60, 90, 100],
  );
  assert.deepEqual(
    thin(path.slice(0, 14)).map((p) => p.x),
    [0, 6, 12, 13],
    'six pixels unless told otherwise',
  );
  assert.equal(JSON.stringify(path), before);
  assert.deepEqual(thin([]), []);
  assert.deepEqual(thin([p2(3, 4)]), [p2(3, 4)]);
  assert.deepEqual(thin([p2(3, 4), p2(3, 4)]), [p2(3, 4)], 'a press that never moved is one point');
  assert.deepEqual(thin([p2(0, 0), p2(1, 0), p2(2, 0)]), [p2(0, 0), p2(2, 0)]);
});
test('thinning measures the gap down the screen as well as across it', () => {
  assert.deepEqual(thin([p2(0, 0), p2(0, 3), p2(0, 20), p2(0, 22)]), [p2(0, 0), p2(0, 20), p2(0, 22)]);
  assert.deepEqual(thin([p2(0, 0), p2(3, 4), p2(4, 5)], 5), [p2(0, 0), p2(3, 4), p2(4, 5)]);
  assert.deepEqual(thin([p2(0, 0), p2(4, 4)], 6), [p2(0, 0), p2(4, 4)]);
});
