// The numbers that the scene takes from the width of the plate (dist/src/space.js): the views, the limits of the camera,
// the fog, the sun with the box its shadows are drawn in, the ground and the grid.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { starter } from '../dist/src/model.js';
import { boxOf } from '../dist/src/cad.js';
import { flatLens, framed, spaceRig } from '../dist/src/space.js';
import { LIGHTS, namedView } from '../dist/src/view.js';
import { dataOf } from './fixtures/index.js';

const SIDES = [16, 32, 48, 64, 80, 96, 112, 128],
  NAMES = ['iso', 'top', 'front', 'back', 'left', 'right'];
const sub = (a, b) => a.map((v, i) => v - b[i]),
  dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0),
  cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  unit = (a) => a.map((v) => v / Math.hypot(...a));
// How far up the picture a point is, from -1 at its foot to 1 at its top, for the camera of the build. Mirrors scene.js.
function height({ position, target }, point) {
  const look = unit(sub(target, position)),
    up = cross(unit(cross(look, [0, 1, 0])), look),
    from = sub(point, position);
  assert.ok(dot(from, look) > 0, 'the point is before the camera');
  return dot(from, up) / (dot(from, look) * Math.tan((19 * Math.PI) / 180));
}
const corners = (b) => [b.x, b.x2].flatMap((x) => [b.y, b.y2].flatMap((y) => [b.z, b.z2].map((z) => [x, y * 0.4, z])));

test('on 32 studs every number is the one the scene always had', () => {
  assert.deepEqual(spaceRig(32), {
    K: 1,
    nearest: 13,
    furthest: 90,
    near: 0.1,
    far: 200,
    fog: [70, 135],
    sun: { across: 24, near: 1, far: 100, bias: 0.04 },
    ground: 500,
    grid: 0.011,
  });
  assert.deepEqual(namedView('iso', spaceRig(32).K), { position: [34, 30, 42], target: [0, 2.2, 0] });
});

test('a larger plate has every view, limit and light as much further out, and a smaller one keeps those of 32', () => {
  assert.deepEqual(spaceRig(16), spaceRig(32));
  const { K, furthest, near, far, fog, sun, ground } = spaceRig(64);
  assert.deepEqual(
    [K, furthest, near, far, fog, sun.across, sun.near, sun.far, sun.bias, ground],
    [2, 180, 0.2, 400, [140, 270], 48, 2, 200, 0.08, 1000],
  );
  assert.deepEqual(namedView('iso', K), { position: [68, 60, 84], target: [0, 4.4, 0] });
  assert.equal(spaceRig(64).nearest, 13);
});

test('at every width each view is inside the limits, and the far corners are before the far plane and in the sun', () => {
  for (const side of SIDES) {
    const rig = spaceRig(side),
      ends = [-side / 2, side / 2],
      floor = ends.flatMap((x) => ends.map((z) => [x, 0, z]));
    for (const name of NAMES) {
      const { position, target } = namedView(name, rig.K),
        away = Math.hypot(...sub(position, target));
      assert.ok(away > rig.nearest && away < rig.furthest, `${side} ${name}`);
      assert.ok(away < rig.fog[0], `${side} ${name}: no fog over the middle`);
      for (const p of floor) assert.ok(Math.hypot(...sub(p, position)) < rig.far, `${side} ${name}`);
    }
    for (const { name, sunAt, shade } of Object.values(LIGHTS)) {
      const sun = sunAt.map((v) => v * rig.K),
        look = unit(sun.map((v) => -v)),
        right = unit(cross(look, [0, 1, 0])),
        up = cross(right, look);
      for (const p of floor) {
        const from = sub(p, sun);
        assert.ok(Math.abs(dot(from, right)) <= rig.sun.across, `${side} ${name}: to the side`);
        const high = dot(from, up);
        assert.ok(high <= shade[0] * rig.K && high >= shade[1] * rig.K, `${side} ${name}: up or down`);
        const deep = dot(from, look);
        assert.ok(deep > rig.sun.near && deep < rig.sun.far, `${side} ${name}: away`);
      }
    }
  }
});

const box = (bricks) => (bricks.length ? boxOf(bricks) : null);
test('the builds there are keep the views of their plate, to the last bit', () => {
  const concorde = JSON.parse(readFileSync(new URL('../dist/builds/concorde.bricklab', import.meta.url), 'utf8')),
    before = dataOf('concorde-v1.bricklab');
  for (const { name, bricks, plate = 32 } of [starter('blank'), starter('studio'), starter('tower'), before, concorde])
    for (const view of NAMES) {
      const own = namedView(view, spaceRig(plate).K);
      assert.equal(framed(own, box(bricks)), own, `${name}, ${view}`);
    }
});

test('a build too tall for a view is framed whole from the same side, on every plate', () => {
  for (const side of SIDES)
    for (const [x, z, wide] of [
      [-1, -1, 2],
      [-side / 2, -side / 2, 6],
      [side / 2 - 6, side / 2 - 6, 6],
    ]) {
      const b = { x, z, x2: x + wide, z2: z + wide, y: 0, y2: 96 };
      for (const name of NAMES) {
        const own = namedView(name, spaceRig(side).K),
          seen = framed(own, b),
          // From above, x is across the picture.
          aside = ([x, y]) => Math.abs(x) / ((own.position[1] - y) * Math.tan((19 * Math.PI) / 180)),
          tall = corners(b).some((p) => p[1] && (Math.abs(height(own, p)) > 1 || (name === 'top' && aside(p) > 1.5)));
        if (!tall) {
          assert.equal(seen, own);
          continue;
        }
        for (const p of corners(b)) assert.ok(Math.abs(height(seen, p)) <= 0.8 + 1e-9, `${side} ${name} ${p}`);
        const way = ({ position, target }) => unit(sub(position, target));
        for (const [i, v] of way(seen).entries()) assert.ok(Math.abs(v - way(own)[i]) < 1e-9, `${side} ${name}`);
      }
    }
  // From above a tower is cut off at whichever side of the picture it leans to.
  for (const side of SIDES)
    for (const [x, z] of [
      [0, side / 2 - 4],
      [0, -side / 2],
      [side / 2 - 4, 0],
      [-side / 2, 0],
    ]) {
      const own = namedView('top', spaceRig(side).K),
        b = { x, z, x2: x + 4, z2: z + 4, y: 0, y2: 96 },
        { position, target } = framed(own, b);
      for (const p of corners(b)) {
        const [dx, dy, dz] = sub(p, position);
        const half = -dy * Math.tan((19 * Math.PI) / 180);
        assert.ok(Math.abs(dz) < half && Math.abs(dx) < half * 1.5, `${side} from above at ${x}, ${z}`);
      }
      assert.ok(position[1] > target[1]);
      assert.equal(framed(own, { ...b, y2: 3 }), own, 'a low build is seen as before');
    }
  // The one that started this: 96 plates in the middle of the 32 plate are cut off in the view the studio opens with.
  assert.notEqual(framed(namedView('iso'), { x: -1, x2: 1, z: -1, z2: 1, y: 0, y2: 96 }), namedView('iso'));
});

// --- The flat camera ---

// Where a point is in the flat picture, up and to the side, both counted in half its height.
function flatSpot({ position, target }, point, high) {
  const look = unit(sub(target, position)),
    across = unit(cross(look, [0, 1, 0])),
    from = sub(point, target);
  return { x: dot(from, across) / (high / 2), y: dot(from, cross(across, look)) / (high / 2), deep: dot(from, look) };
}

test('what is looked at is as large in the flat camera as in the round one, from any distance', () => {
  for (const away of [13, 60, 90, 360]) {
    const view = { position: [0, 0, away], target: [0, 0, 0] },
      { high } = flatLens(away, 1);
    // Everything in the plane through the middle of the picture is where it was.
    for (const y of [1, -3.5]) assert.ok(Math.abs(flatSpot(view, [0, y, 0], high).y - height(view, [0, y, 0])) < 1e-12);
  }
});

test('the flat camera draws all of the ground from where it stands, and its fog begins where the other’s does', () => {
  for (const side of SIDES) {
    const rig = spaceRig(side),
      half = side / 2;
    for (const away of [rig.nearest, rig.furthest]) {
      const { back, far, fog } = flatLens(away, rig.K);
      // Any corner of the space, seen from any side, with something else at the edge of the plate in the middle.
      const reach = 2 * Math.hypot(half, half, 96 * 0.4);
      assert.ok(back > reach && far - back > reach, `${side}: ${reach} each way of ${back}`);
      assert.deepEqual(
        fog.map((v) => Math.round((v - back) * 1e6) / 1e6),
        rig.fog.map((v) => v - away),
        `${side}`,
      );
    }
  }
});

test('the flat camera frames a build too tall for its view, and leaves the view alone for one that fits', () => {
  for (const side of SIDES)
    for (const name of NAMES) {
      const own = namedView(name, spaceRig(side).K, true),
        low = { x: -2, x2: 2, z: -2, z2: 2, y: 0, y2: 3 };
      assert.equal(framed(own, low, true), own, `${side} ${name}`);
      assert.equal(framed(own, null, true), own);
      const tall = { ...low, y2: 96 },
        seen = framed(own, tall, true),
        spots = (view) => {
          const { high } = flatLens(Math.hypot(...sub(view.position, view.target)), 1);
          return corners(tall).map((p) => flatSpot(view, p, high).y);
        },
        cut = spots(own).some((y) => y > 1);
      if (!cut) assert.equal(seen, own, `${side} ${name}: it fits`);
      else for (const y of spots(seen)) assert.ok(Math.abs(y) <= 0.8 + 1e-9, `${side} ${name}: ${y}`);
      const way = ({ position, target }) => unit(sub(position, target));
      for (const [i, v] of way(seen).entries()) assert.ok(Math.abs(v - way(own)[i]) < 1e-9, `${side} ${name}`);
    }
  // From above a tower does not lean out of a flat picture, however high it is.
  const top = namedView('top', 1, true);
  assert.equal(framed(top, { x: 12, x2: 14, z: 12, z2: 14, y: 0, y2: 96 }, true), top);
  assert.notEqual(framed(namedView('front', 1, true), { x: 0, x2: 2, z: 0, z2: 2, y: 0, y2: 96 }, true).position[2], 0);
});

// --- A picture that is higher than it is wide ---

// Where a point is in the picture: 1 is its right edge or its top, for a picture `shape` times as wide as it is high.
function spotIn(view, point, shape, flat) {
  if (flat) {
    const { x, y } = flatSpot(view, point, flatLens(Math.hypot(...sub(view.position, view.target)), 1).high);
    return { x: x / shape, y };
  }
  const look = unit(sub(view.target, view.position)),
    from = sub(point, view.position),
    deep = dot(from, look);
  assert.ok(deep > 0, 'the point is before the camera');
  return {
    x: dot(from, unit(cross(look, [0, 1, 0]))) / (deep * shape * Math.tan((19 * Math.PI) / 180)),
    y: height(view, point),
  };
}
const UPRIGHT = [390 / 844, 320 / 568, 820 / 1180];
// Builds on a ground `side` studs across: long, wide and high ones, in the middle and at its edges.
const boxesOn = (side) => {
  const half = side / 2;
  return [
    { x: -1, x2: 1, z: -2, z2: 2, y: 0, y2: 3 },
    { x: half - 2, x2: half, z: half - 4, z2: half, y: 0, y2: 3 },
    { x: -half, x2: half, z: -half, z2: 1 - half, y: 0, y2: 15 },
    { x: half - 1, x2: half, z: -half, z2: half, y: 0, y2: 15 },
    { x: 2 - half, x2: half, z: -half / 2, z2: half / 2, y: 0, y2: 32 },
    { x: -1, x2: 1, z: -1, z2: 1, y: 0, y2: 96 },
    { x: -half, x2: half, z: -half, z2: half, y: 0, y2: 96 },
  ];
};
const away = ({ position, target }) => Math.hypot(...sub(position, target));

test('in an upright picture a build that is cut off is framed whole, from the same side and never from nearer', () => {
  let left = 0,
    moved = 0;
  for (const shape of UPRIGHT)
    for (const side of SIDES)
      for (const flat of [false, true])
        for (const name of NAMES)
          for (const b of boxesOn(side)) {
            const own = namedView(name, spaceRig(side).K, flat),
              seen = framed(own, b, flat, shape),
              what = `${shape} ${side} ${flat} ${name} ${JSON.stringify(b)}`,
              whole = corners(b).every((p) => {
                const from = sub(p, own.position);
                if (!flat && dot(from, unit(sub(own.target, own.position))) <= 0) return false;
                const { x, y } = spotIn(own, p, shape, flat);
                return Math.abs(x) <= 1 && Math.abs(y) <= 1;
              });
            if (whole) {
              assert.equal(seen, own, `${what}: it fits`);
              left++;
              continue;
            }
            moved++;
            for (const p of corners(b)) {
              const { x, y } = spotIn(seen, p, shape, flat);
              assert.ok(Math.abs(x) <= 0.92 + 1e-9 && Math.abs(y) <= 0.7 + 1e-9, `${what}: ${x}, ${y}`);
            }
            assert.ok(away(seen) >= away(own) - 1e-9, `${what}: nearer`);
            const way = (view) => unit(sub(view.position, view.target));
            for (const [i, v] of way(seen).entries()) assert.ok(Math.abs(v - way(own)[i]) < 1e-9, what);
          }
  assert.ok(left > 200 && moved > 200, `${left} left alone, ${moved} framed`);
});

test('a small build at the edge of a large plate is not made smaller for an upright picture, but looked at', () => {
  const own = namedView('iso', spaceRig(64).K),
    b = { x: 30, x2: 32, z: -32, z2: -28, y: 0, y2: 3 },
    seen = framed(own, b, false, 390 / 844);
  assert.notEqual(seen, own);
  assert.ok(Math.abs(away(seen) - away(own)) < 1e-9);
  assert.deepEqual([seen.target[0], seen.target[2]], [31, -30]);
});

test('a picture as wide as it is high or wider has the views it always had, whatever is built', () => {
  for (const shape of [1, 1.2, 1440 / 900, 844 / 390])
    for (const side of SIDES)
      for (const flat of [false, true])
        for (const name of NAMES)
          for (const b of [null, ...boxesOn(side)]) {
            const own = namedView(name, spaceRig(side).K, flat);
            assert.deepEqual(framed(own, b, flat, shape), framed(own, b, flat), `${shape} ${side} ${name}`);
          }
  // Nor does an upright one move for a plate with nothing on it.
  const own = namedView('iso');
  assert.equal(framed(own, null, false, 390 / 844), own);
});
