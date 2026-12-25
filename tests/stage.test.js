// The numbers that the scene takes from the width of the plate (dist/src/space.js): the views, the limits of the camera,
// the fog, the sun with the box its shadows are drawn in, the ground and the grid.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { starter } from '../dist/src/model.js';
import { boxOf } from '../dist/src/cad.js';
import { framed, spaceRig } from '../dist/src/space.js';
import { LIGHTS, namedView } from '../dist/src/view.js';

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
  const concorde = JSON.parse(readFileSync(new URL('../dist/builds/concorde.bricklab', import.meta.url), 'utf8'));
  for (const { name, bricks } of [starter('blank'), starter('studio'), starter('tower'), concorde])
    for (const view of NAMES) {
      const own = namedView(view);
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
