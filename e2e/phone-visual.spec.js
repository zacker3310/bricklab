// Pictures of the phone studio, upright and on its side, compared with baselines kept under e2e/__screenshots__ (one
// set per platform, see playwright.config.js). Each is taken only once nothing on screen is moving: see still() in
// support/visual.js.
//
// When a change to the look is intended, regenerate with --update-snapshots, once on a Mac and once in the Playwright
// container, and look at every new picture before committing it.
import { test, expect } from './support/studio.js';
import { TIGHT, VIEW, expectView, still } from './support/visual.js';

test('the home screen matches its picture', async ({ studio, page }) => {
  await studio.open();
  const d = await still(studio);
  expect(d.project).toEqual({ format: 'bricklab', version: 1, name: 'Untitled build', bricks: [] });
  expect(d.tool).toBe('build');
  expect(d.sheet).toBe(false);
  expect(d.menu).toBe(false);
  // A first visit shows the tip about tapping to aim, so it belongs in the picture.
  expect(d.zones.map((zone) => zone.id)).toContain('coach:dismiss');
  expectView(d.camera, VIEW.home);
  await expect(page).toHaveScreenshot('home.png', TIGHT);
});

test('the catalog sheet matches its picture', async ({ studio, page }) => {
  await studio.open();
  await studio.tap('sheet:toggle');
  await studio.until((d) => d.sheet, 'the catalog sheet to open');
  const d = await still(studio);
  expect(d.sheet).toBe(true);
  expect(d.menu).toBe(false);
  // The sheet opens on the Bricks tab: its ten pieces, then the twelve colours.
  const ids = d.zones.map((zone) => zone.id);
  expect(ids.filter((id) => id.startsWith('part:'))).toEqual(
    ['b11', 'b12', 'b13', 'b14', 'b16', 'b18', 'b22', 'b23', 'b24', 'b26'].map((id) => `part:${id}`),
  );
  expect(ids.filter((id) => id.startsWith('color:'))).toHaveLength(12);
  expectView(d.camera, VIEW.home);
  await expect(page).toHaveScreenshot('catalog-sheet.png', TIGHT);
});

test('the menu matches its picture', async ({ studio, page }) => {
  await studio.open();
  await studio.tap('menu:toggle');
  await studio.until((d) => d.menu, 'the menu to open');
  const d = await still(studio);
  expect(d.menu).toBe(true);
  expect(d.sheet).toBe(false);
  const entries = d.zones.map((zone) => zone.id).filter((id) => id.startsWith('menu:') && id !== 'menu:toggle');
  expect(entries).toEqual([
    'menu:close',
    'menu:projects',
    'menu:export',
    'menu:photo',
    'menu:settings',
    'menu:help',
    'menu:check',
    'menu:parts',
    'menu:steps:open',
    'menu:tool:measure',
    'menu:design',
    'menu:palette',
  ]);
  expectView(d.camera, VIEW.home);
  await expect(page).toHaveScreenshot('menu.png', TIGHT);
});
