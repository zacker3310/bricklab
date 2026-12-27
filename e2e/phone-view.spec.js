// The View panel under a finger, upright and on its side.
import { readFileSync } from 'node:fs';
import { shape, COLOR } from './support/studio.js';
import { expect } from './support/files.js';
import { controls } from './support/visual.js';
import {
  test,
  piece,
  build,
  view,
  viewWhen,
  cameraAt,
  menu,
  topZone,
  offScreen,
  isLandscape,
} from './support/phone.js';
import { boxOf } from '../dist/src/cad.js';

const ids = (d) => d.zones.map((zone) => zone.id);
const zoneOf = (d, id) => d.zones.findLast((zone) => zone.id === id);
const PAIR = build('Pair', [piece('a', 'b22', -4, 0, 0, COLOR.coral), piece('b', 'b22', 4, 0, 0, COLOR.azure)]);

test('a tap on View opens the panel, its views land, and Done closes it', async ({ studio }) => {
  await studio.open({ project: PAIR });
  const before = await view(studio);
  await studio.tap('view');
  const open = await viewWhen(studio, (d) => d.view.panel, 'the View panel');
  expect(ids(open), 'the tip makes room').not.toContain('coach:dismiss');
  await studio.tap('view:front');
  await cameraAt(studio, [0, 16, 51], 'the front view');
  await studio.tap('view:left');
  await cameraAt(studio, [-51, 16, 0], 'the left view');
  await studio.tap('light:next');
  expect((await studio.diag()).view.light).toBe('daylight');
  await studio.tap('xray');
  expect((await studio.diag()).view.xray).toBe(true);
  await studio.tap('xray');
  expect((await studio.diag()).view.xray).toBe(false);
  await studio.tap('viewpanel:close');
  const closed = await view(studio);
  expect(ids(closed)).toEqual(ids(before));
  expect(closed.project).toEqual(PAIR);
});

test('the View button clears an aimed ghost, and a new one keeps its bubble off the panel', async ({ studio }) => {
  await studio.open();
  await studio.tapWorld(2, 0, 1);
  await studio.until((d) => d.aim, 'the tap to aim');
  await studio.tap('view');
  expect((await view(studio)).aim).toBeNull();
  // As far down the plate as can be tapped above the panel.
  const top = zoneOf(await studio.diag(), 'view:front').y - 6;
  let spot = null;
  // Along the middle of the screen, toward the camera.
  for (let z = 14; z > -14 && !spot; z--) {
    const { zones, ...point } = await studio.screen(z * 0.8, 0, z);
    if (point.y < top - 4 && !topZone(zones, point.x, point.y)) spot = point;
  }
  await studio.page.touchscreen.tap(spot.x, spot.y);
  const aimed = await viewWhen(studio, (d) => d.aim && ids(d).includes('aim:place'), 'the tap to aim');
  const bubble = controls(aimed.zones).filter((zone) => zone.id.startsWith('aim:'));
  for (const zone of bubble)
    for (const other of controls(aimed.zones).filter((o) => !o.id.startsWith('aim:')))
      expect(
        zone.x + zone.w <= other.x ||
          other.x + other.w <= zone.x ||
          zone.y + zone.h <= other.y ||
          other.y + other.h <= zone.y,
        `${zone.id} is clear of ${other.id}`,
      ).toBe(true);
  await studio.tap('aim:place');
  const placed = await studio.until((d) => d.pieces === 1, 'the brick to land');
  expect(shape(placed.project.bricks[0]).part).toBe('b24');
});

test('Move with the panel open puts the Move bar in its place', async ({ studio }) => {
  await studio.open({ project: PAIR });
  await studio.tap('view');
  await studio.tap('tool:transform');
  await studio.tapWorld(-3, 3, 1);
  const d = await viewWhen(studio, (now) => now.sel.length === 1, 'the piece to be selected');
  expect(d.view.panel).toBe(false);
  expect(ids(d)).toContain('xf:clear');
});

test('Show all stands clear of the View button and of everything else', async ({ studio }) => {
  await studio.open({ project: PAIR });
  await studio.tap('tool:transform');
  await studio.tapWorld(-3, 3, 1);
  await studio.until((now) => now.sel.length === 1, 'the piece to be selected');
  await menu(studio, 'palette');
  await studio.page.locator('dialog.bl-palette li[role=option]', { hasText: 'Hide Selection' }).tap();
  const d = await viewWhen(studio, (now) => now.hiddenByHand === 1, 'the piece to be hidden');
  const all = zoneOf(d, 'xf:showall');
  for (const other of controls(d.zones).filter((zone) => zone !== all))
    expect(
      all.x + all.w <= other.x || other.x + other.w <= all.x || all.y + all.h <= other.y || other.y + other.h <= all.y,
      `Show all is clear of ${other.id}`,
    ).toBe(true);
});

test('Turn puts everything away but Stop, a tap places nothing, and a tap on Stop ends it', async ({ studio }) => {
  await studio.open({ project: PAIR });
  await studio.tap('view');
  await studio.tap('turntable');
  await studio.until((d) => d.view.turntable, 'the turntable');
  for (const size of [
    studio.viewport(),
    { width: 320, height: 568 },
    { width: 568, height: 320 },
    { width: 820, height: 1180 },
  ]) {
    await studio.page.setViewportSize(size);
    const d = await studio.until(
        (now) =>
          ids(now).length === 1 &&
          Math.abs(now.zones[0].x * 2 + 168 - size.width) < 1 &&
          !offScreen(now.zones, size).length,
        'the one control, in its place',
      ),
      [zone] = d.zones;
    expect(zone.id).toBe('turntable');
    expect(zone.h).toBeGreaterThanOrEqual(44);
  }
  const { width, height } = studio.viewport();
  await studio.page.touchscreen.tap(width / 2, height / 2);
  await studio.page.touchscreen.tap(width / 2, height / 3);
  const during = await studio.diag();
  expect([during.aim, during.wheel, during.view.turntable]).toEqual([null, null, true]);
  await studio.tap('turntable');
  await studio.until((d) => !d.view.turntable, 'the turntable to stop');
  const d = await view(studio);
  expect(ids(d)).toContain('viewpanel:close');
  expect(d.project).toEqual(PAIR);
});

const CONCORDE = JSON.parse(readFileSync(new URL('../dist/builds/concorde.bricklab', import.meta.url), 'utf8'));
// Every corner of the box round the build is on the screen, under the buttons at its top and above the dock at its foot.
async function clearOfTheBars(studio, what) {
  const box = boxOf(CONCORDE.bricks),
    { width, height } = studio.viewport(),
    { zones } = await studio.settled(),
    top = Math.max(...zones.filter((z) => ['menu:toggle', 'undo', 'redo'].includes(z.id)).map((z) => z.y + z.h)),
    foot = Math.min(...zones.filter((z) => z.id.startsWith('tool:')).map((z) => z.y));
  expect(top).toBeLessThan(height / 4);
  expect(foot).toBeGreaterThan(height / 2);
  for (const x of [box.x, box.x2])
    for (const y of [box.y, box.y2])
      for (const z of [box.z, box.z2]) {
        const at = await studio.screen(x, y, z);
        expect(at.x, `${what}: ${x}, ${y}, ${z}`).toBeGreaterThan(0);
        expect(at.x, `${what}: ${x}, ${y}, ${z}`).toBeLessThan(width);
        expect(at.y, `${what}: ${x}, ${y}, ${z}`).toBeGreaterThan(top);
        expect(at.y, `${what}: ${x}, ${y}, ${z}`).toBeLessThan(foot);
      }
}

test('the Concorde opens whole on an upright phone, clear of the bars, and as ever on one on its side', async ({
  studio,
}) => {
  await studio.open();
  await menu(studio, 'projects');
  await studio.tap('lib:tab:new');
  await studio.tap('marquee:concorde');
  await studio.until((d) => d.pieces === CONCORDE.bricks.length && !d.modal, 'the Concorde to open');
  if (isLandscape(studio)) {
    await cameraAt(studio, [68, 60, 84], 'the view its plate always had');
    await studio.tap('view');
    await studio.tap('view:front');
    await cameraAt(studio, [0, 32, 102], 'the front view');
    return;
  }
  await clearOfTheBars(studio, 'opened');
  const small = { width: 320, height: 568 };
  await studio.page.setViewportSize(small);
  await studio.until((d) => !offScreen(d.zones, small).length, 'the buttons to move to their places on the small one');
  await studio.tap('home');
  await clearOfTheBars(studio, 'on a small phone');
  await studio.tap('topview');
  await clearOfTheBars(studio, 'from above');
});

test('a phone that is turned shows the whole build again, but for a camera that was moved by hand', async ({
  studio,
}) => {
  await studio.open({ project: CONCORDE });
  const size = studio.viewport(),
    turned = { width: size.height, height: size.width },
    turn = async (to) => {
      await studio.page.setViewportSize(to);
      await studio.until((d) => !offScreen(d.zones, to).length, 'the buttons to move to their places');
      await studio.settled();
      return (await studio.diag()).camera;
    };
  const near = (a, b) =>
    Math.hypot(...a.position.map((v, i) => v - b.position[i]), ...a.target.map((v, i) => v - b.target[i])) < 0.1;
  for (const view of ['home', 'topview']) {
    await studio.tap(view);
    await studio.settled();
    const before = (await studio.diag()).camera,
      after = await turn(turned);
    expect(near(before, after), view).toBe(false);
    await studio.tap(view);
    await studio.settled();
    expect(near(after, (await studio.diag()).camera), `${view}, as the button gives it there`).toBe(true);
    expect(near(await turn(size), before), `${view}, turned back`).toBe(true);
  }
  const still = (await studio.diag()).camera,
    from = { x: size.width * 0.35, y: size.height * 0.4 };
  await studio.drag(from, { x: from.x + 90, y: from.y + 20 });
  await studio.settled();
  const own = (await studio.diag()).camera;
  expect(near(own, still), 'the hand moved it').toBe(false);
  expect(near(await turn(turned), own)).toBe(true);
});
