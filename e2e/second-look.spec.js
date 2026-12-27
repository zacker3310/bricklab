// What a second look found, on the desktop: a roof that lies flush with the walls by Tab, the true colours of the paint ring,
// names for the buttons that have only a picture, and what Undo Steps says of a build that has just been opened.
import { test, expect, COLOR } from './support/studio.js';
import { build, piece } from './support/move.js';
import { openWheel, pickSlot } from './support/wheel.js';
import { decodePng } from './support/files.js';

// Walls 16 by 6 studs, a brick high.
const HOUSE = build([
  piece('n1', 'b18', -8, 0, -3, COLOR.coral),
  piece('n2', 'b18', 0, 0, -3, COLOR.coral),
  piece('s1', 'b18', -8, 0, 2, COLOR.coral),
  piece('s2', 'b18', 0, 0, 2, COLOR.coral),
  { ...piece('w', 'b14', -8, 0, -2, COLOR.coral), r: 1 },
  { ...piece('e', 'b14', 7, 0, -2, COLOR.coral), r: 1 },
]);

test('Tab lays a wide plate flush on the walls at the first press, and a click without it places what it did', async ({
  studio,
}) => {
  await studio.open({ project: HOUSE });
  await studio.click('category:Plates');
  await studio.click('part:p66');
  // Once each way: where the plain click goes, and after one Tab.
  for (const tab of [false, true]) {
    await studio.hoverWorld(12, 0, 12);
    await studio.hoverWorld(-2.5, 3, 2.5);
    if (tab) {
      await studio.press('Tab');
      expect((await studio.diag()).snapWhy).toMatch(/^2 of \d: Locks \d+ studs onto/);
    }
    const { x, y } = await studio.screen(-2.5, 3, 2.5);
    await studio.page.mouse.click(x, y);
    const d = await studio.until((now) => now.pieces === 7, 'the plate to be placed'),
      { x: left, y: up, z } = d.project.bricks.at(-1);
    expect(up).toBe(3);
    if (tab) expect([left, z]).toEqual([-5, -3]);
    else expect(z, 'over the edge, as ever').toBe(0);
    await studio.press('ControlOrMeta+z');
    await studio.until((now) => now.pieces === 6, 'the plate to go');
  }
});

test('the colours of the paint ring are as bright as each other, with no shadow of the wheel on them', async ({
  studio,
  page,
}) => {
  await studio.open({ project: build([piece('a', 'b24', -2, 0, -1, COLOR.coral)]) });
  await studio.click('tool:select');
  await openWheel(studio, 'a');
  await pickSlot(studio, 'paint');
  const { zones } = await studio.until((d) => d.wheel?.ring, 'the ring');
  await studio.page.mouse.move(700, 100);
  await studio.settled();
  const shot = decodePng(await page.screenshot({ scale: 'css' })),
    linear = (v) => ((v / 255 + 0.055) / 1.055) ** 2.4,
    seen = [];
  for (const { id, x, y, w, h } of zones.filter((z) => /^wheelcolor:#/.test(z.id))) {
    const hex = id.slice(11),
      most = [0, 1, 2]
        .map((i) => parseInt(hex.slice(1 + 2 * i, 3 + 2 * i), 16))
        .reduce((best, v, i) => (v > best.v ? { v, i } : best), { v: -1 });
    // On the disc round the stud, on the side that the light comes from and across it, where the stud throws nothing.
    for (const turn of [180, 225, 270]) {
      const a = (turn * Math.PI) / 180,
        r = (w / 2 - 1) * 0.76,
        at = shot.at(Math.round(x + w / 2 + r * Math.cos(a)), Math.round(y + h / 2 + r * Math.sin(a)));
      seen.push({ hex, turn, part: linear(at[most.i]) / linear(most.v) });
    }
  }
  expect(seen.length).toBe(33);
  // Ink is left out: a level of it is a large part.
  const bright = seen.filter(({ hex }) => hex !== COLOR.ink),
    parts = bright.map((s) => s.part);
  expect(Math.min(...parts), JSON.stringify(bright)).toBeGreaterThan(0.85 * Math.max(...parts));
});

test('the mouse on a button with only a picture reads its name over the tools, and the hint comes back after', async ({
  studio,
  page,
}) => {
  await studio.open();
  const on = async (id) => {
      const { cx, cy } = await studio.zone(id);
      await page.mouse.move(cx, cy);
      await studio.frames();
      return (await studio.diag()).hint;
    },
    mac = process.platform === 'darwin';
  expect(await on('home')).toBe('Reset View (F)');
  expect(await on('grid')).toBe('Toggle Grid');
  expect(await on('edit:history')).toBe('Undo Steps (K)');
  expect(await on('undo')).toBe(mac ? 'Undo (⌘Z)' : 'Undo (Ctrl+Z)');
  expect(await on('star')).toBe('Star Brick 2 × 4');
  await studio.hoverWorld(3, 0, 3);
  await studio.until((d) => /On the plate/.test(d.hint), 'the hint of the build');
  // Off the page the mouse is on nothing.
  await on('home');
  await studio.hoverWorld(3, 0, 3);
  expect(await on('tool:select')).not.toMatch(/Reset/);
});

test('the grid button says that the grid is on, and no longer once it is off', async ({ studio, page }) => {
  await studio.open();
  await studio.press('Shift+Tab');
  for (let i = 0; i < 90 && (await studio.diag()).focus !== 'grid'; i++) await studio.press('Tab');
  await expect(page.locator('#a11y')).toHaveText('Toggle Grid, on');
  await studio.press('Enter');
  await studio.until((d) => !d.grid, 'the grid to go');
  await studio.until((d) => d.toast === null, 'the message to go');
  await studio.press('Tab');
  await studio.press('Shift+Tab');
  await expect(page.locator('#a11y')).toHaveText('Toggle Grid');
});

test('Undo Steps tells a build without steps of its own from having nothing to undo', async ({ studio }) => {
  await studio.open();
  await studio.press('k');
  await studio.until((d) => d.toast === 'Nothing to undo yet', 'to be told that there is nothing');
  await studio.click('projects');
  await studio.click('lib:tab:new');
  await studio.click('starter:tower');
  const d = await studio.until((now) => now.pieces > 50 && !now.modal, 'the starter');
  expect(d.history.undo, 'Undo is lit').toBeGreaterThan(0);
  await studio.press('k');
  await studio.until((now) => /^No steps in this build yet/.test(now.toast ?? ''), 'to be told what is true');
});
