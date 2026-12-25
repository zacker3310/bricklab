// The catalog sheet of a phone: search, pages, and the pieces used last and starred. In both phone projects.
import { expect } from './support/studio.js';
import { test, palette, commands } from './support/panels.js';
import { smallControls, turnTo, viewWhen } from './support/phone.js';
import { pagesFrom, partsShown } from './support/catalog.js';

const openSheet = async (studio) => {
  await studio.tap('sheet:toggle');
  return viewWhen(studio, (d) => d.sheet && d.zones.some((z) => z.id === 'sheet:panel'), 'the catalog to open');
};

test('Search pieces finds a piece, the sheet goes, and the aimed ghost becomes that piece', async ({
  studio,
  page,
}) => {
  await studio.open();
  await studio.tapWorld(1, 0, 1);
  await studio.until((d) => d.aim, 'a ghost');
  await openSheet(studio);
  await studio.tap('pieces');
  const box = palette(page).getByRole('combobox', { name: 'Search pieces' });
  await expect(box).toBeFocused();
  await page.keyboard.type('side by side 1x4');
  await expect(commands(page)).toHaveText(['Link 1 × 4, side by side']);
  await commands(page).first().tap();
  await expect(palette(page)).toHaveCount(0);
  const d = await viewWhen(studio, (now) => !now.sheet, 'the sheet to go');
  expect(d.pieces).toBe(0);
  // The sheet opens where that piece is.
  expect(partsShown(await openSheet(studio))).toContain('l14s');
  await studio.tap('sheet:handle');
  await studio.until((now) => !now.sheet, 'the sheet to go again');
  await studio.tap('aim:place');
  const placed = await studio.until((now) => now.pieces === 1, 'the ghost to be placed');
  expect(placed.project.bricks[0].part).toBe('l14s');
});

test('on the smallest phone the search shows what it found above the soft keyboard', async ({ studio, page }) => {
  await studio.open();
  await turnTo(studio, [320, 568]);
  await openSheet(studio);
  await studio.tap('pieces');
  await page.keyboard.type('dome');
  const { height } = studio.viewport(),
    // A soft keyboard covers a little under half of an upright screen, and three fifths of one on its side.
    free = height > 400 ? height * 0.55 : height * 0.4,
    row = await commands(page).first().boundingBox();
  expect(row.y + row.height).toBeLessThanOrEqual(free);
  expect(await smallControls(studio, 'dialog.bl-palette input, dialog.bl-palette li')).toEqual([]);
});

test('pieces that do not fit are on pages, and the sheet opens on that of the piece in hand', async ({ studio }) => {
  await studio.open();
  await turnTo(studio, [320, 568]);
  await openSheet(studio);
  await studio.tap('category:Plates');
  await studio.until((d) => partsShown(d).includes('p11'), 'the first page of the Plates');
  const pages = (await pagesFrom(studio, (id) => studio.tap(id))).flat();
  expect(pages.filter((id) => id.startsWith('part:')).length).toBe(11);
  expect(pages.filter((id) => id.startsWith('color:')).length % 12).toBe(0);
  while (!partsShown(await studio.diag()).includes('p66')) await studio.tap('catalog:back');
  await studio.tap('part:p66');
  await viewWhen(studio, (d) => !d.sheet, 'the sheet to go');
  expect(partsShown(await openSheet(studio))).toContain('p66');
});
