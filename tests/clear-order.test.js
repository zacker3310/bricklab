// The order in which see-through pieces are drawn, held against rays: along every ray that goes through two pieces, the one
// it comes to first has to be drawn after the other. The rays know nothing of how the order is made.
import test from 'node:test';
import assert from 'node:assert/strict';
import { farToNear } from '../dist/src/clear-order.js';

// Numbers that come by chance and are the same every time.
const chance = (seed) => () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
  return (seed >>> 0) / 2 ** 32;
};
// `n` pieces of many sizes dropped on each other over `side` studs, so that none runs into another.
function heap(n, side, seed) {
  const r = chance(seed),
    high = new Map(),
    out = [];
  while (out.length < n) {
    const w = 1 + Math.floor(r() * 6),
      d = 1 + Math.floor(r() * 3),
      h = r() < 0.5 ? 0.4 : 1.2,
      [sx, sz] = r() < 0.5 ? [w, d] : [d, w],
      x = Math.floor(r() * (side - sx + 1)),
      z = Math.floor(r() * (side - sz + 1)),
      cells = [];
    for (let i = x; i < x + sx; i++) for (let k = z; k < z + sz; k++) cells.push(`${i},${k}`);
    // Some of them hang in the air, so that there are gaps to see through.
    const y = Math.max(...cells.map((c) => high.get(c) ?? 0)) + (r() < 0.2 ? 0.8 : 0);
    for (const c of cells) high.set(c, y + h);
    out.push([x - side / 2, y, z - side / 2, x + sx - side / 2, y + h, z + sz - side / 2]);
  }
  return out;
}
// Where a ray comes into a box and where it leaves it, or null.
function through(box, from, way) {
  let a = 0,
    b = Infinity;
  for (let k = 0; k < 3; k++) {
    if (Math.abs(way[k]) < 1e-12) {
      if (from[k] <= box[k] || from[k] >= box[k + 3]) return null;
      continue;
    }
    const t = [(box[k] - from[k]) / way[k], (box[k + 3] - from[k]) / way[k]].sort((p, q) => p - q);
    a = Math.max(a, t[0]);
    b = Math.min(b, t[1]);
  }
  return b - a > 1e-6 ? [a, b] : null;
}
// The pairs [behind, before] that some ray goes through, for rays to points inside the boxes.
function pairs(boxes, eye, flat, r, each = 6) {
  const seen = new Set();
  for (const box of boxes)
    for (let i = 0; i < each; i++) {
      const at = [0, 1, 2].map((k) => box[k] + r() * (box[k + 3] - box[k])),
        way = flat ? eye : at.map((v, k) => v - eye[k]),
        from = flat ? at.map((v, k) => v - 1000 * eye[k]) : eye,
        met = boxes.map((b, n) => [n, through(b, from, way)]).filter(([, hit]) => hit);
      for (const [a, one] of met) for (const [b, two] of met) if (one[0] >= two[1] - 1e-6) seen.add(a * 1e5 + b);
    }
  return [...seen].map((v) => [Math.floor(v / 1e5), v % 1e5]);
}
// Every such pair, also those that no ray was sent through: two boxes overlap as they are seen unless some plane through
// the eye has one on either side, and then there is one through two of their corners.
function everyPair(boxes, eye, flat) {
  const corners = boxes.map((b) =>
      Array.from({ length: 8 }, (_, n) => [0, 1, 2].map((k) => b[k + (n & (1 << k) ? 3 : 0)])),
    ),
    from = flat ? corners : corners.map((all) => all.map((c) => c.map((v, k) => v - eye[k]))),
    dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2],
    cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]],
    list = [];
  const apart = (a, b) => {
    const all = [...from[a], ...from[b]];
    for (const one of all)
      for (const two of all) {
        const way = flat
            ? cross(
                eye,
                two.map((v, k) => v - one[k]),
              )
            : cross(one, two),
          at = flat ? dot(way, one) : 0,
          on = (set, side) => set.every((c) => side * (dot(way, c) - at) < 1e-7);
        if (Math.hypot(...way) > 1e-9 && on(from[a], 1) && on(from[b], -1)) return true;
      }
    return false;
  };
  for (let a = 0; a < boxes.length; a++)
    for (let b = 0; b < boxes.length; b++) {
      // Whether they stand on either side of an axis with b on the eye's.
      const nearer = [0, 1, 2].some((k) => {
        const [low, high] = flat ? [eye[k] < 0 ? -1e9 : 1e9, eye[k] > 0 ? 1e9 : -1e9].map((v) => -v) : [eye[k], eye[k]];
        return (
          (boxes[b][k + 3] <= boxes[a][k] && low <= boxes[a][k]) ||
          (boxes[b][k] >= boxes[a][k + 3] && high >= boxes[a][k + 3])
        );
      });
      if (a !== b && nearer && !apart(a, b)) list.push([a, b]);
    }
  return list;
}
// Which pieces stand before one another in a ring: a number each, the same for those of one ring.
function rings(n, list) {
  const reach = Array.from({ length: n }, () => []);
  for (const [a, b] of list) reach[a].push(b);
  const from = reach.map((_, a) => {
    const got = new Set(),
      open = [a];
    while (open.length) for (const b of reach[open.pop()]) if (!got.has(b)) got.add(b) && open.push(b);
    return got;
  });
  return (a, b) => from[a].has(b) && from[b].has(a);
}
const flatten = (boxes) => Float64Array.from(boxes.flat());
function wrong(boxes, eye, flat, r) {
  const order = farToNear(flatten(boxes), eye, flat),
    at = new Map([...order].map((n, i) => [n, i]));
  assert.deepEqual(
    [...order].sort((a, b) => a - b),
    boxes.map((_, i) => i),
    'every piece once',
  );
  const list = pairs(boxes, eye, flat, r),
    bad = list.filter(([behind, before]) => at.get(behind) > at.get(before)),
    ringed = bad.length ? rings(boxes.length, everyPair(boxes, eye, flat)) : null;
  return { pairs: list.length, bad: bad.filter(([a, b]) => !ringed(a, b)), cut: bad.length };
}
const unit = (v) => v.map((c) => c / Math.hypot(...v));

test('along any ray a piece is drawn after those behind it, from every side, near and far', () => {
  const r = chance(59);
  let seen = 0,
    cut = 0;
  for (let round = 0; round < 60; round++) {
    const boxes = heap(20 + Math.floor(r() * 100), 6 + Math.floor(r() * 14), round),
      a = r() * 2 * Math.PI,
      away = 2 + r() * 60,
      eye = [away * Math.cos(a), r() * 40, away * Math.sin(a)],
      found = wrong(boxes, eye, false, r);
    assert.deepEqual(found.bad, [], `round ${round}, seen from ${eye}`);
    seen += found.pairs;
    cut += found.cut;
  }
  assert.ok(seen > 8_000, `${seen} pairs`);
  // Rings are rare.
  assert.ok(cut < seen / 200, `${cut} of ${seen} pairs are cut`);
});

test('the same for a flat view, along an axis and straight down too', () => {
  const r = chance(60),
    ways = [[0, -1, 0], [1, 0, 0], [0, 0, -1], [-1, 0, 0], [0, 0, 1], [1, -1, 0], [0, -1, 1], [1e-17, -1, 1e-17]]; // prettier-ignore
  let seen = 0,
    cut = 0;
  for (let round = 0; round < 60; round++) {
    const way = ways[round] ?? [r() * 2 - 1, -r(), r() * 2 - 1],
      found = wrong(heap(20 + Math.floor(r() * 100), 6 + Math.floor(r() * 14), 100 + round), unit(way), true, r);
    assert.deepEqual(found.bad, [], `round ${round}, seen along ${way}`);
    seen += found.pairs;
    cut += found.cut;
  }
  assert.ok(seen > 8_000, `${seen} pairs`);
  // Rings are rare.
  assert.ok(cut < seen / 200, `${cut} of ${seen} pairs are cut`);
});

test('straight down, level with a face, and from inside a piece or over it', () => {
  const r = chance(61),
    boxes = heap(120, 12, 7);
  for (const eye of [
    [0, 60, 0],
    [0.5, 30, 0.5],
    [40, 1.2, 0],
    [40, 0, 3],
    ...boxes.slice(0, 40).map((b) => [0, 1, 2].map((k) => (b[k] + b[k + 3]) / 2)),
    ...boxes.slice(0, 10).map((b) => [b[0], b[4], b[2]]),
  ])
    assert.deepEqual(wrong(boxes, eye, false, r).bad, [], `seen from ${eye}`);
});

test('a small piece behind the near end of a long plate is drawn first, though its middle is nearer', () => {
  const plate = [-8, 0, 0, 0, 0.4, 1],
    small = [-1, 0, -1, 0, 0.4, 0],
    eye = [3, 2, 6],
    off = (b) => Math.hypot(...eye.map((v, k) => v - (b[k] + b[k + 3]) / 2));
  assert.ok(off(small) < off(plate));
  assert.deepEqual([...farToNear(flatten([plate, small]), eye)], [1, 0]);
  assert.deepEqual([...farToNear(flatten([small, plate]), eye)], [0, 1]);
});

test('what order the pieces are given in makes no difference to pieces that stand before each other', () => {
  const r = chance(62),
    boxes = heap(150, 10, 3),
    eye = [22, 14, 17],
    list = pairs(boxes, eye, false, r),
    ringed = rings(boxes.length, everyPair(boxes, eye, false));
  for (let round = 0; round < 20; round++) {
    const mixed = boxes.map((_, i) => i).sort(() => r() - 0.5),
      order = [...farToNear(flatten(mixed.map((i) => boxes[i])), eye)].map((i) => mixed[i]);
    for (const [a, b] of list) assert.ok(order.indexOf(a) < order.indexOf(b) || ringed(a, b));
  }
});

test('three pieces in a ring, pieces in one place and none at all are all given back, each once', () => {
  // Each lies on the next one's end.
  const ring = [
    [0, 0, 0, 1, 3, 1],
    [0, 2, 1, 3, 3, 2],
    [1, 0, 0, 2, 1, 3],
  ];
  for (const boxes of [[], ring, [ring[0], ring[0], ring[0]], [[0, 0, 0, 9, 9, 9], ...ring]])
    for (const flat of [false, true])
      assert.deepEqual([...farToNear(flatten(boxes), [0.6, -0.5, 0.6], flat)].sort(), [...boxes.keys()]);
});

test('of two pieces that run into each other the one whose middle is further off is drawn first', () => {
  const arch = [0, 0, 0, 4, 1.2, 1],
    under = [1, 0, 0, 3, 0.8, 1];
  assert.deepEqual([...farToNear(flatten([arch, under]), [2, 20, 0.5])], [1, 0]);
  assert.deepEqual([...farToNear(flatten([under, arch]), [2, -20, 0.5])], [1, 0]);
});
