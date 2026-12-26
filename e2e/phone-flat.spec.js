// The flat camera under fingers, upright and on its side: the button, one finger that turns, two that pinch and pan, a tap
// that aims, and the wheel under a held finger. flat.spec.js has the rest of it.
import { COLOR, project } from './support/studio.js';
import { expect } from './support/files.js';
import {
  test,
  piece,
  build,
  view,
  viewWhen,
  atRest,
  swipe,
  twoFingers,
  holdWorld,
  offScreen,
  smallTargets,
} from './support/phone.js';
import { controls } from './support/visual.js';

const PAIR = build('Pair', [piece('a', 'b22', -4, 0, 0, COLOR.coral), piece('b', 'b22', 4, 0, 0, COLOR.azure)]);
const away = ({ position, target }) => Math.hypot(...position.map((v, i) => v - target[i]));

async function flatten(studio, doc = PAIR) {
  await studio.open({ project: doc });
  await studio.tap('view');
  await studio.tap('ortho');
  const d = await viewWhen(studio, (now) => now.camera.projection === 'orthographic', 'the flat camera');
  await studio.tap('viewpanel:close');
  return d;
}

test('the panel has a button for it that a finger can hit, on every size of screen', async ({ studio }) => {
  await studio.open({ project: PAIR });
  await studio.tap('view');
  for (const size of [
    studio.viewport(),
    { width: 320, height: 568 },
    { width: 568, height: 320 },
    { width: 820, height: 1180 },
  ]) {
    await studio.page.setViewportSize(size);
    await studio.frames(4);
    const d = await studio.until((now) => now.zones.some((z) => z.id === 'ortho'), 'the button');
    expect(offScreen(d.zones, size)).toEqual([]);
    expect(smallTargets(controls(d.zones))).toEqual([]);
  }
  await studio.tap('ortho');
  expect((await studio.diag()).camera.projection).toBe('orthographic');
  await studio.tap('ortho');
  expect((await studio.diag()).camera.projection).toBe('perspective');
});

test('the saved views and the page of one fit every size of screen, and every control takes a finger', async ({
  studio,
}) => {
  const cameras = Array.from({ length: 11 }, (_, i) => ({
    id: `v${i}`,
    name: i ? `View ${i}` : 'A view with a name as long as any may be'.padEnd(60, ' and so on'),
    position: [30, 20, 30],
    target: [0, 0, 0],
    projection: i % 2 ? 'orthographic' : 'perspective',
  }));
  await studio.open({ project: { ...PAIR, cameras } });
  await studio.tap('view');
  await studio.tap('cams');
  for (const open of ['cam:go:v0', 'cam:rename:v0']) {
    for (const size of [
      studio.viewport(),
      { width: 320, height: 568 },
      { width: 568, height: 320 },
      { width: 820, height: 1180 },
    ]) {
      await studio.page.setViewportSize(size);
      await studio.frames(4);
      const d = await studio.until((now) => now.zones.some((z) => z.id === open), open);
      expect(offScreen(d.zones, size)).toEqual([]);
      expect(smallTargets(d.zones)).toEqual([]);
    }
    if (open === 'cam:go:v0') await studio.tap('cam:edit:v0');
  }
  await studio.tap('cam:go:v0');
  const d = await studio.until((now) => !now.modal, 'the view');
  expect(d.camera.target).toEqual([0, 0, 0]);
});

test('one finger turns, a pinch comes closer and two fingers together pan', async ({ studio }) => {
  await flatten(studio);
  const { width, height } = studio.viewport(),
    mid = { x: width / 2, y: height * 0.42 },
    at = (dx, dy) => ({ x: mid.x + dx, y: mid.y + dy });
  const start = (await atRest(studio)).camera;
  await swipe(studio, at(0, 0), at(70, 0));
  const turned = (await atRest(studio)).camera;
  expect(Math.abs(turned.position[0] - start.position[0])).toBeGreaterThan(3);
  expect(away(turned)).toBeCloseTo(away(start), 2);
  await twoFingers(studio, [at(-40, 0), at(40, 0)], [at(-80, 0), at(80, 0)]);
  const closer = (await atRest(studio)).camera;
  expect(away(closer)).toBeLessThan(away(turned) * 0.8);
  // Two fingers take the ground along: what was under them still is.
  const under = project(closer, studio.viewport(), [0, 0, 0]);
  await twoFingers(studio, [at(-40, 0), at(40, 0)], [at(-10, 0), at(70, 0)]);
  const panned = (await atRest(studio)).camera,
    now = project(panned, studio.viewport(), [0, 0, 0]);
  expect(now.x - under.x).toBeGreaterThan(20);
  expect(now.x - under.x).toBeLessThan(45);
  expect(Math.abs(now.y - under.y)).toBeLessThan(3);
  expect(panned.projection).toBe('orthographic');
});

test('a tap aims and Place places, and a held finger opens the wheel on its piece', async ({ studio }) => {
  await flatten(studio);
  await studio.tapWorld(1, 0, 7);
  await viewWhen(studio, (d) => d.aim, 'the tap to aim');
  await studio.tap('aim:place');
  const placed = await studio.until((d) => d.pieces === 3, 'the brick');
  const { x, z } = placed.project.bricks[2];
  expect(Math.abs(x + 2 - 1) + Math.abs(z + 1 - 7)).toBeLessThanOrEqual(3);
  await studio.tap('tool:select');
  await holdWorld(studio, -3, 3, 1);
  const d = await view(studio);
  expect(d.wheel?.id).toBe('a');
});
