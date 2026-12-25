// Choosing the plate with a finger, upright and on its side: from the menu, on every screen a control of which has to be
// a fingertip wide.
import { COLOR } from './support/studio.js';
import { test, expect, written } from './support/files.js';
import { SCREENS, build, menu, offScreen, piece, smallTargets, tapUndo, turnTo, viewWhen } from './support/phone.js';

const SPREAD = build('Spread', [piece('a', 'b22', 0, 0, 0, COLOR.coral), piece('b', 'b22', 14, 0, 14, COLOR.azure)]);

test('a tap in the menu and one on a card change the plate, and Undo brings it back', async ({ studio }) => {
  await studio.open({ project: SPREAD });
  await menu(studio, 'plate');
  await viewWhen(studio, (d) => d.modal === 'plate', 'the plates to open');
  await studio.tap('plate:16');
  await studio.frames();
  expect((await studio.diag()).project).toEqual(SPREAD);
  await studio.tap('plate:0');
  await studio.until((d) => d.plate === 0 && !d.modal, 'the plate to go');
  expect((await written(studio)).join(' ')).toContain('Tap the table to aim a brick');
  await tapUndo(studio);
  await studio.until((d) => d.plate === 32, 'the plate to come back');
  expect((await studio.diag()).project).toEqual(SPREAD);
});

test('the menu and the plates fit every screen, with controls a finger can hit', async ({ studio }) => {
  await studio.open({ project: SPREAD });
  for (const screen of SCREENS) {
    await turnTo(studio, screen);
    await studio.tap('menu:toggle');
    const open = await viewWhen(studio, (d) => d.menu, 'the menu to open');
    const entries = open.zones.filter((z) => /^menu:(?!toggle$|close$)/.test(z.id));
    expect(entries.length).toBe(13);
    expect(smallTargets(entries), `the menu at ${screen}`).toEqual([]);
    expect(offScreen(entries, studio.viewport())).toEqual([]);
    await studio.tap('menu:plate');
    await studio.until((d) => d.modal === 'plate', 'the plates to open');
    // Refused, the dialog is at its highest.
    await studio.tap('plate:16');
    const d = await viewWhen(studio, (now) => now.zones.some((z) => z.id === 'plate:show'), 'the way to the piece');
    expect(smallTargets(d.zones), `the plates at ${screen}`).toEqual([]);
    expect(offScreen(d.zones, studio.viewport())).toEqual([]);
    await studio.tap('close');
    await studio.until((now) => !now.modal, 'the plates to close');
  }
});
