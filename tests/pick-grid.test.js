// The grid that picking asks first, held against a test of every box. Boxes stand in for the pieces' geometry, and where
// a ray meets one is worked out here, face by face: as in the studio, the grid only says which pieces are worth
// testing, and in what order.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Session } from 'node:inspector';
import { InstanceTable } from '../dist/src/instances.js';
import { PickGrid } from '../dist/src/pick-grid.js';

// A small random number generator with a seed, so a failure can be replayed.
function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const between = (next, low, high) => low + next() * (high - low),
  whole = (next, low, high) => Math.floor(between(next, low, high)),
  one = (next, list) => list[whole(next, 0, list.length)];

const AXES = ['x', 'y', 'z'],
  END = { x: 'x2', y: 'y2', z: 'z2' };
const point = (x, y, z) => ({ x, y, z });
const middle = (b) => point((b.x + b.x2) / 2, (b.y + b.y2) / 2, (b.z + b.z2) / 2);
// A ray from one point through another, or in a direction. The direction has length one, as the studio's has.
const towards = (origin, to) => heading(origin, point(to.x - origin.x, to.y - origin.y, to.z - origin.z));
function heading(origin, { x, y, z }) {
  const length = Math.hypot(x, y, z) || 1;
  return { origin, direction: point(x / length, y / length, z / length) };
}

// The exact test: how far along a ray it first meets one of a box's six faces, or null when it meets none.
function meets(ray, box) {
  let first = null;
  for (const axis of AXES)
    for (const face of [axis, END[axis]]) {
      const at = (box[face] - ray.origin[axis]) / ray.direction[axis];
      if (at >= 0 && (first === null || at < first) && on(ray, box, axis, at)) first = at;
    }
  return first;
}
// Whether the point that far along a ray is within a box in the two directions other than `axis`.
function on({ origin, direction }, box, axis, at) {
  for (const a of AXES) {
    const p = origin[a] + direction[a] * at;
    if (a !== axis && !(p >= box[a] && p <= box[END[a]])) return false;
  }
  return true;
}
// The nearest box by testing every one. Of two at the same distance it is the one that comes first in the list.
function nearest(boxes, ray) {
  let best = null;
  for (const box of boxes) {
    const at = meets(ray, box);
    if (at !== null && (!best || at < best.at)) best = { id: box.id, at };
  }
  return best;
}
// The nearest box through the grid, asked the way the studio asks it: test what is offered, and stop once the best is
// nearer than where the next one begins.
function pick(grid, ray) {
  let best = null;
  for (const { piece, from } of grid.along(ray.origin, ray.direction)) {
    if (best && best.at < from) break;
    const at = meets(ray, piece);
    if (at === null || (best && (at > best.at || (at === best.at && piece.order > best.order)))) continue;
    best = { id: piece.id, at, order: piece.order };
  }
  return best && { id: best.id, at: best.at };
}
function grid(boxes) {
  const made = new PickGrid();
  for (const box of boxes) made.put(box);
  return made;
}
// Both answers for each ray, which must be the same, and how many of the rays met anything.
function agree(boxes, rays, made = grid(boxes)) {
  let met = 0;
  for (const [i, ray] of rays.entries()) {
    const wanted = nearest(boxes, ray);
    if (wanted) met++;
    assert.deepEqual(pick(made, ray), wanted, `ray ${i} of ${rays.length}: ${JSON.stringify(ray)}`);
  }
  return met;
}

const box = (order, x, y, z, w, h, d) => ({ id: `p${order}`, order, x, y, z, x2: x + w, y2: y + h, z2: z + d });
// Builds of `n` boxes, by what is hard about them.
const BUILDS = {
  // Whole studs and plates on a plate of 32 by 32, each body a little inside its cells, as the studio's pieces are.
  town: (n, next) =>
    Array.from({ length: n }, (_, i) => {
      const w = whole(next, 1, 5),
        d = whole(next, 1, 9),
        x = whole(next, -16, 17 - w),
        z = whole(next, -16, 17 - d);
      return box(i, x + 0.0225, whole(next, 0, 40) * 0.4, z + 0.0225, w - 0.045, one(next, [0.4, 1.2]), d - 0.045);
    }),
  // One pile a few studs wide, with faces exactly on the seams between columns and on each other.
  pile: (n, next) =>
    Array.from({ length: n }, (_, i) =>
      box(
        i,
        whole(next, -2, 2),
        whole(next, 0, n) * 0.4,
        whole(next, -2, 2),
        whole(next, 1, 4),
        0.4,
        whole(next, 1, 4),
      ),
    ),
  // Anywhere, to a fraction of a stud, many of them inside each other.
  heap: (n, next) =>
    Array.from({ length: n }, (_, i) =>
      box(
        i,
        between(next, -20, 20),
        between(next, -4, 12),
        between(next, -20, 20),
        between(next, 0.05, 9),
        between(next, 0.05, 3),
        between(next, 0.05, 9),
      ),
    ),
  // A few small heaps with nothing between them for thousands of studs.
  far: (n, next) => {
    const places = Array.from({ length: 4 }, () => [between(next, -9000, 9000), between(next, -9000, 9000)]);
    return Array.from({ length: n }, (_, i) => {
      const [x, z] = one(next, places);
      return box(
        i,
        x + between(next, -6, 6),
        between(next, 0, 9),
        z + between(next, -6, 6),
        between(next, 0.2, 4),
        between(next, 0.2, 2),
        between(next, 0.2, 4),
      );
    });
  },
};
const corner = (next, b) => point(one(next, [b.x, b.x2]), one(next, [b.y, b.y2]), one(next, [b.z, b.z2]));
const around = (next, p, by) =>
  point(p.x + between(next, -by, by), p.y + between(next, -by, by), p.z + between(next, -by, by));
const anywhere = (next) => point(between(next, -1, 1), between(next, -1, 1), between(next, -1, 1));
// Rays by what is hard about them. Each is made for one box of the build.
const RAYS = {
  // From where a camera would be, at something close by.
  'from a camera': (b, next) => {
    const at = around(next, middle(b), 4);
    return towards(
      point(at.x + between(next, -50, 50), at.y + between(next, 5, 50), at.z + between(next, -50, 50)),
      at,
    );
  },
  'straight down': (b, next) => heading(around(next, point(middle(b).x, 60, middle(b).z), 2), point(0, -1, 0)),
  'straight up': (b, next) => heading(around(next, point(middle(b).x, -60, middle(b).z), 2), point(0, 1, 0)),
  'along the x axis': (b, next) => {
    const way = one(next, [-1, 1]);
    return heading(point(middle(b).x - way * 80, between(next, b.y, b.y2), between(next, b.z, b.z2)), point(way, 0, 0));
  },
  'along the z axis': (b, next) => {
    const way = one(next, [-1, 1]);
    return heading(point(between(next, b.x, b.x2), between(next, b.y, b.y2), middle(b).z - way * 80), point(0, 0, way));
  },
  'lying exactly on the seam between two rows of columns': (b, next) =>
    one(next, [
      () =>
        heading(point(Math.round(middle(b).x), middle(b).y, middle(b).z - 40), point(0, between(next, -0.02, 0.02), 1)),
      () =>
        heading(point(middle(b).x - 40, middle(b).y, Math.round(middle(b).z)), point(1, between(next, -0.02, 0.02), 0)),
      () => heading(point(Math.round(b.x), 60, Math.round(b.z2)), point(0, -1, 0)),
    ])(),
  'starting inside a box': (b, next) =>
    heading(point(between(next, b.x, b.x2), between(next, b.y, b.y2), between(next, b.z, b.z2)), anywhere(next)),
  'starting far outside the build': (b, next) =>
    towards(
      point(between(next, -30000, 30000), between(next, 100, 30000), between(next, -30000, 30000)),
      around(next, middle(b), 1),
    ),
  'with nothing of x in its direction': (b, next) => {
    const at = middle(b);
    return towards(point(at.x, at.y + between(next, -30, 30), at.z + between(next, -40, 40)), at);
  },
  'with nothing of y in its direction': (b, next) => {
    const at = middle(b);
    return towards(point(at.x + between(next, -40, 40), at.y, at.z + between(next, -40, 40)), at);
  },
  'with nothing of z in its direction': (b, next) => {
    const at = middle(b);
    return towards(point(at.x + between(next, -40, 40), at.y + between(next, -30, 30), at.z), at);
  },
  // Exactly at a corner, and exactly through one of the corners where four columns meet.
  'grazing a corner': (b, next) => {
    const at = corner(next, b),
      seam = point(Math.round(at.x), at.y, Math.round(at.z));
    return towards(around(next, at, 40), one(next, [at, seam]));
  },
};
const make = (shape, n, seed) => BUILDS[shape](n, random(seed));
const cast = (boxes, kind, count, next) => Array.from({ length: count }, () => RAYS[kind](one(next, boxes), next));

// How much work something takes inside one file, counted and not timed: V8 says how often each block of it ran, as in
// tests/steps-growth.test.js. It counts only what runs in a function it first met while it was counting, so the two
// tests that count come first here, and each stops counting at its end because counting is slow.
//
// The calls of a small function go missing from the count once V8 has built it into the one that calls it, and when it
// does that depends on the machine. So two counts are taken for the same work up to this many times each other. The
// builds here are four times as large at each step, and work that grew with them would be too.
const SAME = 2;
const session = new Session();
function profiler(command, params) {
  let answer;
  // These commands are answered before post returns.
  session.post(`Profiler.${command}`, params, (error, result) => {
    if (error) throw new Error(`${command}: ${error.message}`);
    answer = result;
  });
  return answer;
}
const GRID = new URL('../dist/src/pick-grid.js', import.meta.url).href,
  TABLE = new URL('../dist/src/instances.js', import.meta.url).href;
function work(file, run) {
  profiler('takePreciseCoverage');
  run();
  const script = profiler('takePreciseCoverage').result.find((s) => s.url === file);
  let count = 0;
  for (const f of script?.functions || []) for (const range of f.ranges) count += range.count;
  return count;
}
function counting(run) {
  session.connect();
  profiler('enable');
  profiler('startPreciseCoverage', { callCount: true, detailed: true });
  try {
    run();
  } finally {
    profiler('stopPreciseCoverage');
    session.disconnect();
  }
}

test('an edit costs what it changed, and a pick what lies under it and not what the build holds', (t) =>
  counting(() => {
    // Four layers of 2 by 2 bricks, 32 studs deep and as long as the build needs to be.
    const layers = (n) =>
      Array.from({ length: n }, (_, i) =>
        box(i, 2 * (i >> 6) + 0.0225, (i % 4) * 1.2, 2 * ((i >> 2) % 16) + 0.0225, 1.955, 1.2, 1.955),
      );
    const measured = [500, 2000, 8000, 32000].map((n) => {
      const made = grid(layers(n)),
        moving = { ...box(n, 4.0225, 4.8, 4.0225, 1.955, 1.2, 3.955), id: 'moving' },
        ray = towards(point(20, 30, 40), point(6, 4, 8)),
        picking = () => work(GRID, () => assert.notEqual(pick(made, ray), null));
      made.put(moving);
      const edit = work(GRID, () => {
          made.put({ ...moving, x: 5.0225, x2: 6.9775 });
          made.remove('moving');
          made.put(moving);
        }),
        before = picking();
      // A drag of the Move tool can take a piece out towards the horizon, and it comes back when it is let go.
      made.put({ ...moving, x: 400000, x2: 400002 });
      const during = picking();
      made.put(moving);
      // The brick on top at the far end, seen from right above it and from beyond the near end, over all of the build.
      const far = made.filed.get(`p${n - 1}`).piece,
        top = { ...middle(far), y: far.y2 },
        [above, along] = [point(top.x + 0.1, 40, top.z + 0.1), point(-20, 40, 1)].map((from) =>
          work(GRID, () => assert.equal(pick(made, towards(from, top)).id, far.id)),
        );
      return { n, edit, pick: before, during, after: picking(), above, along, blocks: made.blocks.size };
    });
    t.diagnostic(measured.map((m) => `${m.n} boxes: edit ${m.edit}, pick ${m.pick}`).join('; '));
    t.diagnostic(measured.map((m) => `${m.n} boxes: from above ${m.above}, over the build ${m.along}`).join('; '));
    const [small, ...larger] = measured;
    assert.ok(small.edit > 0 && small.pick > 0, 'the count sees the grid at work');
    for (const m of larger) {
      assert.ok(m.edit < small.edit * SAME, `an edit among ${m.n}: ${small.edit} became ${m.edit}`);
      // Each build here is four times as long as the one before. The ray crosses the same few columns of all of them,
      // and of the rest it is asked a block of 64 columns at a time, which is a handful of steps for each block.
      const most = small.pick * 1.5 + m.blocks * 8;
      assert.ok(m.pick < most, `a pick among ${m.n}: ${small.pick} became ${m.pick}, and ${most} is the most`);
    }
    for (const { n, pick, during, after } of measured) {
      assert.ok(during < pick * SAME, `with a piece at the horizon a pick among ${n} went from ${pick} to ${during}`);
      assert.ok(after < pick * SAME, `once it was back a pick among ${n} went from ${pick} to ${after}`);
    }
    // Ground that a ray passes over higher than anything on it costs next to nothing, however much of it there is.
    for (const { n, above, along } of measured)
      assert.ok(along < above * SAME, `a pick over all of ${n} took ${along}, and the same from above ${above}`);
  }));

// The instance table, which tells the grid what is drawn, is asked by every step of a drag and every edit.
test('told what an edit changed, the instance table does the same work whatever it holds', (t) =>
  counting(() => {
    const parts = ['b24', 'p11', 'd22', 't12'],
      piece = (i) => ({ id: `p${i}`, batch: parts[i % 4], x: i, y: 0, z: 0, r: 0, color: 'red' });
    const measured = [500, 2000, 8000, 32000].map((n) => {
      const table = new InstanceTable({ capacity: 65536 }),
        writes = [],
        told = (gone, wanted) =>
          work(TABLE, () =>
            table.sync(
              wanted,
              (batch, slot, b) => writes.push(b.id),
              () => {},
              gone,
            ),
          );
      table.sync(
        Array.from({ length: n }, (_, i) => piece(i)),
        () => {},
      );
      const edit =
        told([], [{ ...piece(101), z: 5 }]) + // moved
        told(['p102'], []) + // deleted, and its place taken by the last of its part
        told([], [{ ...piece(103), batch: 'b24' }]) + // made another part, and the same again there
        told([], [{ ...piece(102), id: 'new' }]) + // placed
        told([], [piece(100)]) + // looked at, and found to be what it was
        told([], []);
      return { n, edit, writes };
    });
    t.diagnostic(measured.map((m) => `${m.n} pieces: ${m.edit}`).join('; '));
    for (const { n, edit, writes } of measured) {
      assert.deepEqual(writes, ['p101', `p${n - 2}`, 'p103', `p${n - 1}`, 'new'], `written among ${n}`);
      assert.ok(
        edit < measured[0].edit * SAME,
        `the same edits took ${measured[0].edit} among 500 and ${edit} among ${n}`,
      );
    }
  }));

test('the nearest box through the grid is the nearest of all the boxes, in builds of 1 to 5,000', (t) => {
  let rays = 0,
    met = 0;
  for (const shape of Object.keys(BUILDS))
    for (const [n, count] of [
      [1, 240],
      [2, 240],
      [5, 960],
      [30, 1920],
      [200, 1440],
      [1000, 480],
      [5000, 120],
    ]) {
      const next = random(n * 7 + shape.length),
        boxes = make(shape, n, n),
        kinds = Object.keys(RAYS),
        cases = kinds.flatMap((kind) => cast(boxes, kind, count / kinds.length, next));
      met += agree(boxes, cases);
      rays += cases.length;
    }
  t.diagnostic(`${rays} rays, ${met} of them met a box`);
  assert.ok(rays >= 20000, `${rays} rays`);
  assert.ok(met > rays / 2, `${met} of ${rays} rays met a box`);
});

for (const kind of Object.keys(RAYS).slice(1))
  test(`the answers are the same for a ray ${kind}`, () => {
    for (const shape of Object.keys(BUILDS)) {
      const boxes = make(shape, 300, 11);
      assert.ok(agree(boxes, cast(boxes, kind, 60, random(12))) > 0, `none of the rays met anything: ${shape}`);
    }
  });

test('a ray that points away from the build, or misses all of it, is offered nothing', () => {
  const boxes = make('town', 500, 3),
    made = grid(boxes),
    next = random(4);
  for (let i = 0; i < 300; i++) {
    const from = point(between(next, -60, 60), between(next, 20, 60), between(next, 40, 60)),
      away = heading(from, point(from.x, from.y, from.z)),
      over = towards(from, point(between(next, -16, 16), 19, between(next, -60, -40)));
    for (const ray of [away, over]) {
      assert.equal(nearest(boxes, ray), null);
      assert.deepEqual([...made.along(ray.origin, ray.direction)], []);
    }
  }
  assert.deepEqual([...new PickGrid().along(point(0, 9, 0), point(0, -1, 0))], [], 'an empty grid');
});

test('a ray that is not a number, as in a window of no size, ends at once with nothing', () => {
  const made = grid(make('town', 50, 5)),
    none = point(NaN, NaN, NaN);
  assert.deepEqual([...made.along(point(0, 9, 0), none)], []);
  assert.deepEqual([...made.along(none, point(0, -1, 0))], []);
});

test('the grid offers each box a ray comes to once, in the order it comes to them, and no box it passes by', () => {
  for (const shape of Object.keys(BUILDS)) {
    const boxes = make(shape, 400, 21),
      made = grid(boxes),
      next = random(22);
    for (const ray of Object.keys(RAYS).flatMap((kind) => cast(boxes, kind, 20, next))) {
      const offers = [...made.along(ray.origin, ray.direction)],
        ids = new Set(offers.map((o) => o.piece.id)),
        at = JSON.stringify(ray);
      assert.equal(ids.size, offers.length, `${at}: a box offered twice`);
      for (let i = 0; i < offers.length; i++) {
        const { piece, from } = offers[i],
          near = 0.01,
          grown = { ...piece };
        for (const a of AXES) {
          grown[a] -= near;
          grown[END[a]] += near;
        }
        assert.ok(!i || from >= offers[i - 1].from, `${at}: out of order`);
        assert.notEqual(meets(ray, grown), null, `${at}: ${piece.id} is nowhere near it`);
      }
      // What it says about how far away a box begins is never too far, or a caller would stop too soon.
      const from = new Map(offers.map((o) => [o.piece.id, o.from]));
      for (const b of boxes) {
        const exact = meets(ray, b);
        if (exact === null) continue;
        assert.ok(from.has(b.id), `${at}: ${b.id} was not offered`);
        assert.ok(from.get(b.id) <= exact, `${at}: ${b.id} is met at ${exact} and said to begin at ${from.get(b.id)}`);
      }
    }
  }
});

test('what is offered is what was put there, with everything on it', () => {
  const made = new PickGrid(),
    piece = { id: 'a', part: 'b24', slot: 7, x: 0, y: 0, z: 0, x2: 2, y2: 1.2, z2: 4 };
  made.put(piece);
  const [offer] = made.along(point(1, 9, 1), point(0, -1, 0));
  assert.equal(offer.piece, piece);
  // Put again at the same place with something else on it, it is offered as it is now, and once.
  const again = { ...piece, slot: 3 };
  made.put(again);
  assert.deepEqual(
    [...made.along(point(1, 9, 1), point(0, -1, 0))].map((o) => o.piece),
    [again],
  );
});

// Everything the grid has to say about a ray, in an order that does not depend on the order the pieces were put in.
const says = (made, ray) =>
  [...made.along(ray.origin, ray.direction)].map((o) => `${o.from} ${o.piece.id} ${o.piece.order}`).sort();

test('after any edits the grid says what a grid built fresh from the same boxes says', () => {
  for (const shape of Object.keys(BUILDS)) {
    const next = random(31),
      made = new PickGrid(),
      // More boxes than are ever in it at once: the ones left out are there to be put in, or put back.
      spare = make(shape, 160, 32),
      now = new Map();
    let order = 1000;
    const put = (b) => {
      now.set(b.id, b);
      made.put(b);
    };
    const drop = (b) => {
      now.delete(b.id);
      made.remove(b.id);
    };
    for (let turn = 0; turn < 600; turn++) {
      const kind = whole(next, 0, 24),
        held = [...now.values()],
        b = one(next, held);
      if (kind < 9 || !b) put(one(next, spare));
      else if (kind < 14) {
        // Moved: it takes the place of another box, the box of its own, or the same place again.
        const { x, y, z, x2, y2, z2 } = one(next, spare);
        put({ ...b, x, y, z, x2, y2, z2 });
      } else if (kind < 16) {
        const by = one(next, [0.4, 1, 0.5, -1, 30]),
          axis = one(next, AXES);
        put({ ...b, [axis]: b[axis] + by, [END[axis]]: b[END[axis]] + by });
      } else if (kind < 17) put({ ...b, order: order++ });
      else if (kind < 22) drop(b);
      else if (kind < 23) made.remove('never there');
      else if (whole(next, 0, 6) === 0) held.forEach(drop);

      const boxes = [...now.values()],
        fresh = grid(boxes);
      // Rays at a box that is there, and at a place where one was or may be.
      for (const ray of [
        ...cast(boxes.length ? boxes : spare, 'from a camera', 3, next),
        ...cast(spare, one(next, Object.keys(RAYS)), 3, next),
      ]) {
        assert.deepEqual(says(made, ray), says(fresh, ray), `${shape}, turn ${turn}: ${JSON.stringify(ray)}`);
        assert.deepEqual(
          pick(made, ray),
          nearest(
            [...boxes].sort((p, q) => p.order - q.order),
            ray,
          ),
        );
      }
    }
    // Nothing is left behind when the last piece goes.
    for (const b of [...now.values()]) drop(b);
    assert.deepEqual(made, new PickGrid());
  }
});

// What there is to draw, turn after turn, as the scene hands it to the instance table: a few pieces are moved, painted
// or made another part, some are new, and all but a few are shown, at times none at all. A piece that nothing happened
// to stays the object it was.
function* drawings(seed, spare, turns) {
  const next = random(seed),
    fresh = (b) => ({ ...b, batch: one(next, ['b24', 'p11', 'd22']), r: 0, color: 'red' });
  let all = spare.slice(0, 60).map(fresh);
  for (let turn = 0; turn < turns; turn++) {
    all = all.map((b) => {
      const { x, y, z, x2, y2, z2 } = one(next, spare);
      return next() > 0.1
        ? b
        : one(next, [
            { ...b, x, y, z, x2, y2, z2 },
            { ...b, color: 'blue' },
            { ...b, batch: 'p11' },
            { ...fresh(b), id: `new${turn}-${b.id}` },
          ]);
    });
    const shown = one(next, [0, 0.3, 0.9, 1]);
    yield all.filter(() => next() < shown);
  }
}

// In the scene it is the instance table that tells the grid what is drawn: it names each piece as it is written into a
// mesh, and each that a mesh draws no more.
test('told what the instance table writes and what it drops, the grid holds the pieces that are drawn and no others', () => {
  const next = random(51),
    // Little room, so that parts keep outgrowing it.
    table = new InstanceTable({ capacity: 2 }),
    made = new PickGrid(),
    spare = make('town', 90, 52);
  let turn = 0;
  for (const wanted of drawings(53, spare, 400)) {
    table.sync(
      wanted,
      (batch, slot, b) => made.put({ ...b, batch, slot }),
      (id) => made.remove(id),
    );
    const fresh = grid(wanted);
    assert.deepEqual([...made.filed.keys()].sort(), [...fresh.filed.keys()].sort(), `turn ${turn++}`);
    for (const { piece } of made.filed.values()) assert.equal(table.idAt(piece.batch, piece.slot), piece.id);
    for (const ray of cast(spare, 'from a camera', 6, next)) assert.deepEqual(says(made, ray), says(fresh, ray));
  }
});

// The scene knows which pieces an edit changed and tells the table no more than that. Every piece still has to end up
// in the slot it would be in if the table had been told of all of them: where a drag holds one piece in the very place
// of another, their slots say which of the two a ray meets.
test('told only what changed, the instance table does what it does when it is told every piece', () => {
  const next = random(61),
    [all, some] = [new InstanceTable({ capacity: 2 }), new InstanceTable({ capacity: 2 })],
    // Everything one call does: what it writes where, in order, what it drops, and what it reports.
    does = (table, wanted, gone) => {
      const writes = [],
        drops = [],
        changed = table.sync(
          wanted,
          (batch, slot, { id, x, y, z, r, color }) => writes.push({ batch, slot, id, x, y, z, r, color }),
          (id) => drops.push(id),
          gone,
        );
      return { writes, drops, changed };
    };
  let last = [],
    turn = 0,
    kept = 0;
  for (const wanted of drawings(62, make('town', 90, 63), 1500)) {
    const was = new Map(last.map((b) => [b.id, b])),
      now = new Set(wanted.map((b) => b.id)),
      gone = [...last.filter((b) => !now.has(b.id)).map((b) => b.id), 'never there'].sort(() => next() - 0.5),
      // The scene also names pieces that turn out not to have changed, like one that was dragged and put back.
      told = wanted.filter((b) => was.get(b.id) !== b || next() < 0.05);
    kept += wanted.length - told.length;
    assert.deepEqual(does(some, told, gone), does(all, wanted), `turn ${turn++}`);
    last = wanted;
  }
  assert.ok(kept > 20000, `the table was not told of ${kept} pieces that stayed as they were`);
});
