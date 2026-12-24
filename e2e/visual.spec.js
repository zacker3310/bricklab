// Pictures of the desktop studio, compared with baselines kept under e2e/__screenshots__ (one set per platform, see
// playwright.config.js). Each is taken only once nothing on screen is moving: see still() in support/visual.js.
//
// When a change to the look is intended, regenerate with --update-snapshots, once on a Mac and once in the Playwright
// container, and look at every new picture before committing it.
import { readFileSync } from 'node:fs';
import { test, expect, shape, COLOR } from './support/studio.js';
import { TIGHT, VIEW, expectView, park, still } from './support/visual.js';
import { starter } from '../dist/src/model.js';

// Builds are put in device storage before the studio loads, as an earlier visit would have left them, so that no click,
// autosave or build check is still playing out when the picture is taken.
const sunshine = starter('studio');
const concorde = JSON.parse(readFileSync(new URL('../dist/builds/concorde.bricklab', import.meta.url), 'utf8'));
const oneBrick = {
  format: 'bricklab',
  version: 1,
  name: 'One brick',
  bricks: [{ id: 'brick', part: 'b24', x: 0, y: 0, z: 0, r: 0, color: COLOR.coral }],
};

test('the empty plate at the home view matches its picture', async ({ studio, page }) => {
  await studio.open();
  const d = await still(studio);
  expect(d.project).toEqual({ format: 'bricklab', version: 1, name: 'Untitled build', bricks: [] });
  expect(d.tool).toBe('build');
  expectView(d.camera, VIEW.home);
  await expect(page).toHaveScreenshot('empty-plate.png', TIGHT);
});

test('the Sunshine studio starter at the home view matches its picture', async ({ studio, page }) => {
  await studio.open({ project: sunshine });
  const d = await still(studio);
  expect(d.project).toEqual(sunshine);
  expectView(d.camera, VIEW.home);
  await expect(page).toHaveScreenshot('sunshine-studio.png', TIGHT);
});

test('the Concorde from the top view matches its picture', async ({ studio, page }) => {
  await studio.open({ project: concorde });
  await studio.press('t');
  const d = await still(studio);
  expect(d.project).toEqual(concorde);
  expectView(d.camera, VIEW.top);
  await expect(page).toHaveScreenshot('concorde-top.png', TIGHT);
});

test('the piece wheel open on a brick matches its picture', async ({ studio, page }) => {
  await studio.open({ project: oneBrick });
  // The wheel sits on the top centre of its piece, which is where this right-click lands.
  const top = await studio.screen(2, 3, 1);
  await studio.clickWorld(2, 3, 1, { button: 'right' });
  await studio.until((d) => d.wheel, 'the wheel to open');
  const d = await still(studio);
  expect(d.wheel).toMatchObject({ id: 'brick', ring: false });
  expect(Math.abs(d.wheel.x - top.x), 'how far the wheel is from the brick, across').toBeLessThanOrEqual(1);
  expect(Math.abs(d.wheel.y - top.y), 'how far the wheel is from the brick, down').toBeLessThanOrEqual(1);
  expect(d.selected).toBe('brick');
  // The brick rests on the plate, so Lower is the one action of the eight that the wheel greys out.
  const slots = d.zones.filter((zone) => zone.id.startsWith('slot:'));
  expect(slots).toHaveLength(8);
  expect(slots.filter((zone) => zone.disabled).map((zone) => zone.id)).toEqual(['slot:lower']);
  expect(d.project.bricks.map(shape)).toEqual(oneBrick.bricks.map(shape));
  expectView(d.camera, VIEW.home);
  await expect(page).toHaveScreenshot('piece-wheel.png', TIGHT);
});

test('the My builds dialog matches its picture', async ({ studio, page }) => {
  await studio.open();
  await studio.click('projects');
  await studio.until((d) => d.modal === 'projects', 'My builds to open');
  // The click left the mouse on the My builds button, which would show lit up behind the dialog.
  await park(studio);
  const d = await still(studio);
  expect(d.modal).toBe('projects');
  expect(d.zones.map((zone) => zone.id)).toEqual([
    'close',
    'marquee:concorde',
    'starter:blank',
    'starter:studio',
    'starter:tower',
    'import',
  ]);
  expect(d.pieces).toBe(0);
  expectView(d.camera, VIEW.home);
  await expect(page).toHaveScreenshot('my-builds.png', TIGHT);
});
