// Where a build's picture is taken from (pictureView in dist/src/space.js), on every ground and for every shape of build.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PLATES, reach, starter } from '../dist/src/model.js';
import { boxOf } from '../dist/src/cad.js';
import { FOV, pictureView, spaceRig } from '../dist/src/space.js';
import { namedView } from '../dist/src/view.js';

const sub = (a, b) => a.map((v, i) => v - b[i]),
  dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0),
  cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  unit = (a) => a.map((v) => v / Math.hypot(...a)),
  corners = (b) => [b.x, b.x2].flatMap((x) => [b.y, b.y2].flatMap((y) => [b.z, b.z2].map((z) => [x, y * 0.4, z])));
// Where a point is in the picture, from -1 to 1 each way, and how deep it is.
function seen({ position, target }, point) {
  const look = unit(sub(target, position)),
    across = unit(cross(look, [0, 1, 0])),
    up = cross(across, look),
    from = sub(point, position),
    deep = dot(from, look),
    half = deep * Math.tan((FOV * Math.PI) / 360);
  return { x: dot(from, across) / (half * (4 / 3)), y: dot(from, up) / half, deep };
}
const concorde = JSON.parse(readFileSync(new URL('../dist/builds/concorde.bricklab', import.meta.url)));
const BOXES = {
  brick: { x: 0, y: 0, z: 0, x2: 2, y2: 3, z2: 4 },
  'a brick in the corner of the table': { x: 60, y: 0, z: -64, x2: 64, y2: 3, z2: -62 },
  'half a stud': { x: 0.5, y: 0, z: 0, x2: 2.5, y2: 3, z2: 4 },
  tower: { x: -1, y: 0, z: -1, x2: 1, y2: 96, z2: 1 },
  wall: { x: -16, y: 0, z: 0, x2: 16, y2: 30, z2: 1 },
  'all there is room for': { x: -64, y: 0, z: -64, x2: 64, y2: 96, z2: 64 },
  studio: boxOf(starter('studio').bricks),
  colours: boxOf(starter('tower').bricks),
  concorde: boxOf(concorde.bricks),
};

test('a picture has the whole build in it, large, before the fog, from the side the studio opens with', () => {
  const home = namedView('iso'),
    side = unit(sub(home.position, home.target));
  for (const [name, box] of Object.entries(BOXES)) {
    const view = pictureView(box, 32),
      { K, position, target } = view,
      rig = spaceRig(K * 32),
      spots = corners(box).map((p) => seen(view, p)),
      away = Math.hypot(...sub(position, target)),
      most = Math.max(...spots.flatMap(({ x, y }) => [Math.abs(x), Math.abs(y)]));
    unit(sub(position, target)).forEach((v, i) => assert.ok(Math.abs(v - side[i]) < 1e-9, `${name}: the direction`));
    assert.ok(most <= 0.9, `${name}: ${most} of the way to the edge`);
    assert.ok(most > 0.8 || away < 13.001, `${name}: it could be larger, ${most}`);
    assert.ok(away >= 13 - 1e-9, `${name}: too near, ${away}`);
    for (const { deep } of spots) {
      assert.ok(deep > rig.near && deep < rig.far, `${name}: ${deep} is drawn`);
      assert.ok((deep - rig.fog[0]) / (rig.fog[1] - rig.fog[0]) < 0.7, `${name}: lost in the fog at ${deep}`);
    }
  }
});

test('without a piece the picture is of the ground, on every plate and on the table', () => {
  for (const plate of PLATES) {
    const half = reach(plate),
      view = pictureView(null, half * 2),
      spots = corners({ x: -half, y: 0, z: -half, x2: half, y2: 0, z2: half }).map((p) => seen(view, p));
    assert.deepEqual(view.target, [0, 0, 0]);
    for (const { x, y } of spots) assert.ok(Math.abs(x) <= 0.9 && Math.abs(y) <= 0.9, `${plate}`);
  }
});
