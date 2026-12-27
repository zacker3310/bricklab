// How the camera is set for a step: the whole of what is built, in what the bars leave free of the screen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { UNIT } from '../dist/src/model.js';
import { FOV, clearView } from '../dist/src/space.js';

const HALF = Math.tan((FOV * Math.PI) / 360),
  sub = (a, b) => a.map((v, i) => v - b[i]),
  dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0),
  cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  unit = (a) => a.map((v) => v / Math.hypot(...a));
// Where a point is on a screen `shape` times as wide as high, from the left and from the top, as parts of it.
function onScreen({ position, target }, p, shape, flat) {
  const look = unit(sub(target, position)),
    across = unit(cross(look, [0, 1, 0])),
    up = cross(across, look),
    from = sub(p, position),
    deep = (flat ? Math.hypot(...sub(target, position)) : dot(from, look)) * HALF;
  return [(1 + dot(from, across) / (deep * shape)) / 2, (1 - dot(from, up) / deep) / 2];
}
const corners = (b) =>
  [b.x, b.x2].flatMap((x) => [b.y * UNIT, b.y2 * UNIT].flatMap((y) => [b.z, b.z2].map((z) => [x, y, z])));
const BOXES = [
    { x: -2, x2: 0, y: 0, y2: 3, z: -1, z2: 1 },
    { x: 10, x2: 16, y: 0, y2: 60, z: -16, z2: -12 },
    { x: -16, x2: 16, y: 0, y2: 1, z: 3, z2: 9 },
    { x: -48, x2: 48, y: 0, y2: 90, z: -48, z2: 48 },
  ],
  FROM = [
    { position: [34, 30, 42], target: [0, 2.2, 0] },
    { position: [0, 52, 0.01], target: [0, 2.2, 0] },
    { position: [-51, 2.2, 3], target: [0, 2.2, 0] },
  ],
  SCREENS = [
    [1440 / 900, { left: 0.18, right: 0.05, top: 0.09, foot: 0.34 }],
    [320 / 568, { left: 0, right: 0, top: 0.12, foot: 0.53 }],
    [568 / 320, { left: 0.17, right: 0.12, top: 0.03, foot: 0.5 }],
    [4 / 3, { left: 0, right: 0, top: 0, foot: 0 }],
  ];

test('the whole box is in what is free of the screen, and fills it, from the side the view was on', () => {
  for (const box of BOXES)
    for (const from of FROM)
      for (const [shape, edges] of SCREENS)
        for (const flat of [false, true]) {
          const view = clearView(from, box, { flat, shape, edges, least: 1 }),
            spots = corners(box).map((p) => onScreen(view, p, shape, flat)),
            where = JSON.stringify({ box, from: from.position, shape, flat }),
            xs = spots.map(([x]) => (x - edges.left) / (1 - edges.left - edges.right)),
            ys = spots.map(([, y]) => (y - edges.top) / (1 - edges.top - edges.foot));
          for (const v of [...xs, ...ys]) assert.ok(v > 0.04 && v < 0.96, `${where}: ${v}`);
          // It goes no further than it has to: a corner is at the end of the room there is.
          assert.ok(Math.min(...xs, ...ys, ...[...xs, ...ys].map((v) => 1 - v)) < 0.07, where);
          const way = (v) => unit(sub(v.position, v.target));
          assert.ok(Math.hypot(...sub(way(view), way(from))) < 1e-9, where);
        }
});

test('something small is not looked at from nearer than asked', () => {
  const view = clearView(FROM[0], BOXES[0], { shape: 1.6, least: 13 });
  assert.ok(Math.abs(Math.hypot(...sub(view.position, view.target)) - 13) < 1e-9);
  assert.deepEqual(view.target, [-1, 1.5 * UNIT, 0]);
});

test('where the bars leave little or nothing free, a build is still seen from a distance that shows it', () => {
  const box = BOXES[0];
  for (const edges of [
    { left: 0.1, right: 0.07, top: 0.04, foot: 0.95 },
    { left: 0.1, right: 0.07, top: 0.04, foot: 0.965 },
    { left: 0.1, right: 0.07, top: 0.3, foot: 1.2 },
    { left: 0.6, right: 0.6, top: 0, foot: 0 },
    { left: 0.5, right: 0.5, top: 0.5, foot: 0.5 },
  ])
    for (const flat of [false, true]) {
      const view = clearView(FROM[0], box, { flat, shape: 844 / 220, edges, least: 13 }),
        far = Math.hypot(...sub(view.position, view.target)),
        where = `${JSON.stringify(edges)}, ${flat}: ${far}`;
      assert.ok(far >= 13 && far < 80, where);
      for (const p of corners(box))
        for (const v of onScreen(view, p, 844 / 220, flat)) assert.ok(v > 0 && v < 1, `${where}: ${v}`);
    }
});
