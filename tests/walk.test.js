// A piece that is moved over the build with the arrow keys: what it comes down on, and where the next one goes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { COLORS, HALF, HINGE_VERSION, Model, PARTS, bounds, overlap } from '../dist/src/model.js';
import { askedAt, comesDown, cornerOf, inside, landing, nextTo } from '../dist/src/walk.js';

const color = COLORS[0][1],
  at = (part, x, y, z, r = 0, more = {}) => ({ part, x, y, z, r, color, ...more }),
  built = (...bricks) => {
    const m = new Model();
    for (const b of bricks) assert.equal(m.add(b) ?? null, null);
    return m;
  },
  RIGHT = { X: 1, Z: 0 },
  WAYS = [RIGHT, { X: 0, Z: 1 }, { X: 0, Z: -1 }, { X: -1, Z: 0 }],
  over = (x, z) => ({ X: 2 * x, Z: 2 * z });

test('it comes down on the ground, on a brick and on what stands on that', () => {
  const m = built(at('b24', 0, 0, 0), at('p22', 0, 3, 0));
  assert.deepEqual(comesDown(m, at('b22'), over(8, 8)), { y: 0, target: null });
  assert.equal(comesDown(m, at('b22'), over(2, 0)).y, 3);
  const { y, target } = comesDown(m, at('b22'), over(1, 0));
  assert.deepEqual([y, target.part], [4, 'p22']);
});
test('in random builds it stops where one plate lower would overlap something, and nothing is in its way there', () => {
  let seed = 7;
  const any = (n) => (seed = (seed * 48271) % 2147483647) % n,
    parts = PARTS.filter((p) => !p.sideStuds && p.h <= 9).map((p) => p.id);
  let above = 0;
  for (let run = 0; run < 60; run++) {
    const m = new Model();
    for (let i = 0; i < 25; i++) m.add(at(parts[any(parts.length)], any(10) - 5, any(4) * 3, any(10) - 5, any(4)));
    for (let i = 0; i < 20; i++) {
      const piece = at(parts[any(parts.length)], 0, 0, 0, any(4)),
        corner = { X: any(24) - 12, Z: any(24) - 12 },
        { y } = comesDown(m, piece, corner),
        box = (y) => {
          const { at: spot } = askedAt(m, piece, corner);
          return bounds({ ...piece, ...spot, y });
        },
        hits = (y) => m.bricks.some((o) => overlap(box(y), bounds(o)));
      for (let up = y; up < y + 12; up++) assert.equal(hits(up), false);
      if (y) {
        above++;
        assert.equal(hits(y - 1), true);
      }
    }
  }
  assert.ok(above > 300);
});
test('an arch comes down over what fits under it', () => {
  const arch = PARTS.find((p) => p.full === 'Arch 1 × 4 × 2'),
    { runs, w, d } = bounds(at(arch.id, 0, 0, 0)).s,
    open = runs.findIndex((r) => r.length && r[0][0] >= 1),
    x = Math.floor((open % (2 * w)) / 2);
  assert.ok(open >= 0 && d >= 1);
  const m = built(at('p11', x, 0, 0));
  assert.equal(comesDown(m, at(arch.id), over(0, 0)).y, 0);
});
test('what is hidden, cut away or in hand does not stop it', () => {
  const m = built(at('b24', 0, 0, 0), at('b24', 0, 3, 0)),
    [low, high] = m.bricks;
  assert.equal(comesDown(m, at('b22'), over(0, 0), { unseen: new Set([high.id]) }).target.id, low.id);
  assert.equal(comesDown(m, at('b22'), over(0, 0), { ignore: high.id }).y, 3);
});
test('a leaf that is turned away on its hinge does not stop it where it was', () => {
  const m = new Model(),
    bricks = [at('b11', 0, 0, 0), at('hp11', 0, 3, 0), at('ha14', 1, 3, 0)].map((b, i) => ({ ...b, id: 'pqr'[i] }));
  m.replace({ format: 'bricklab', version: HINGE_VERSION, name: 'Gate', bricks, plate: 32 });
  assert.ok(comesDown(m, at('b11'), over(3, 0)).y > 0);
  assert.equal(m.setJoint({ a: 'q', b: 'r', angle: 900 }), null);
  assert.equal(comesDown(m, at('b11'), over(3, 0)).y, 0);
});
test('half a stud is a place on the bare table, and the solver is told of half steps', () => {
  const m = new Model(),
    corner = { X: 3, Z: 0 };
  m.replace({ format: 'bricklab', version: 4, name: 'Table', bricks: [], plate: 0 });
  assert.deepEqual(cornerOf({ part: 'b22', ...landing(m, at('b22'), corner).spot }), corner);
  assert.equal(landing(m, at('b22'), corner, { half: true }).asked.half, true);
  assert.equal(landing(m, at('b22'), corner).asked.half, false);
});
test('the solver judges the spot, and the plates it is lifted are kept from stud to stud', () => {
  const m = built(at('b24', 0, 0, 0)),
    on = landing(m, at('b22'), over(1, 0));
  assert.deepEqual(on.spot, { x: 1, y: 3, z: 0, r: 0 });
  assert.match(on.why, /^Locks 4 studs onto Brick 2 × 4$/);
  assert.deepEqual(landing(m, at('b22'), over(1, 0), { lift: 2 }).spot.y, 5);
  assert.deepEqual(landing(m, at('b22'), over(8, 0), { lift: 2 }).spot.y, 2);
  assert.equal(landing(m, at('b22'), over(1, 0), { lift: -1 }).ok, false);
  assert.equal(landing(m, at('b22'), over(8, 0), { lift: -4 }).spot.y, 0);
});
test('a pane goes into the frame that it is moved over', () => {
  const frame = PARTS.find((p) => p.full === 'Window frame 1 × 4 × 3'),
    pane = PARTS.find((p) => p.full === 'Window pane 1 × 4 × 3'),
    m = built(at(frame.id, 0, 0, 0)),
    found = landing(m, at(pane.id), over(0, 0));
  assert.equal(found.ok, true);
  assert.equal(found.spot.y, 1);
});
test('it stays over the ground that is laid out, turned or not', () => {
  const m = new Model();
  assert.deepEqual(inside(m, at('b24'), { X: 999, Z: -999 }), { X: 2 * (16 - 4), Z: -32 });
  assert.deepEqual(inside(m, at('b24', 0, 0, 0, 1), { X: 999, Z: 999 }), { X: 2 * (16 - 2), Z: 2 * (16 - 4) });
  assert.deepEqual(cornerOf(at('b24', 3, 0, -2, 0, { dx: HALF })), { X: 7, Z: -4 });
});

test('the next one goes beside the last, the way the row went', () => {
  const m = built(at('b24', 0, 0, 0)),
    next = nextTo(m, m.bricks[0], WAYS);
  assert.deepEqual([next.X, next.Z, next.way], [8, 0, RIGHT]);
  const down = nextTo(m, m.bricks[0], WAYS.toReversed());
  assert.deepEqual([down.X, down.Z], [-8, 0]);
});
test('a next one of another size goes right beside the last, on either side', () => {
  const m = built(at('b24', 0, 0, 0)),
    beside = (part, ways) => nextTo(m, m.bricks[0], ways, {}, undefined, at(part));
  assert.deepEqual(beside('b11', WAYS), { X: 8, Z: 0, way: RIGHT });
  assert.deepEqual(beside('b11', [WAYS[3]]), { X: -2, Z: 0, way: WAYS[3] });
  assert.deepEqual(beside('b22', [WAYS[2]]), { X: 0, Z: -4, way: WAYS[2] });
});
test('a row turns at the edge of the plate and at what is in its way', () => {
  const edge = built(at('b24', 12, 0, 0)),
    wall = built(at('b24', 0, 0, 0), at('b24', 4, 0, 0));
  assert.deepEqual(nextTo(edge, edge.bricks[0], WAYS), { X: 24, Z: 4, way: WAYS[1] });
  assert.deepEqual(nextTo(wall, wall.bricks[0], WAYS), { X: 0, Z: 4, way: WAYS[1] });
});
test('on a wall a row stays on the wall, and at its end it comes down', () => {
  const m = built(at('b24', 0, 0, 0), at('b24', 4, 0, 0), at('b24', 0, 3, 0));
  assert.deepEqual(nextTo(m, m.bricks[2], WAYS), { X: 8, Z: 0, way: RIGHT });
  m.add(at('b24', 4, 3, 0));
  const end = nextTo(m, m.bricks[3], WAYS);
  assert.deepEqual([end.X, end.Z], [16, 0]);
});
test('with no room beside it the next one stays where the last one is, and `free` has the last word', () => {
  const m = built(at('b24', 0, 0, 0));
  assert.deepEqual(
    nextTo(m, m.bricks[0], WAYS, {}, () => false),
    { X: 0, Z: 0, way: RIGHT },
  );
  m.add(at('b24', 8, 0, 8));
  assert.deepEqual(
    nextTo(m, m.bricks[1], WAYS, {}, () => false),
    { X: 16, Z: 16, way: RIGHT },
  );
  assert.deepEqual(nextTo(m, m.bricks[0], WAYS, {}, ({ x }) => x === 0).Z, 4);
});
