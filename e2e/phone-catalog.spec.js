// The catalog sheet of a phone: search, pages, and the pieces used last and starred. In both phone projects.
import { expect, COLOR } from './support/studio.js';
import { test, palette, commands, textShown } from './support/panels.js';
import { build, menu, offScreen, piece, smallControls, smallTargets, turnTo, viewWhen } from './support/phone.js';
import { keepShelf, pagesFrom, partsShown, spoken } from './support/catalog.js';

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
  expect(pages.filter((id) => id.startsWith('part:')).length).toBe(12);
  expect(new Set(pages.filter((id) => id.startsWith('color:'))).size).toBe(studio.viewport().height > 400 ? 11 : 4);
  while (!partsShown(await studio.diag()).includes('p66')) await studio.tap('catalog:back');
  await studio.tap('part:p66');
  await viewWhen(studio, (d) => !d.sheet, 'the sheet to go');
  expect(partsShown(await openSheet(studio))).toContain('p66');
});

test('the star in the header, and the pieces placed and starred', async ({ studio, page }) => {
  await studio.open();
  await openSheet(studio);
  await studio.tap('category:Recent');
  await expect.poll(async () => (await textShown(studio)).join(' ')).toContain('Pieces you place show up here');
  await studio.tap('category:Starred');
  await expect.poll(async () => (await textShown(studio)).join(' ')).toContain('Tap the star to keep a piece here');
  await studio.tap('star');
  const starred = await studio.until((d) => partsShown(d).join() === 'b24', 'the starred piece');
  expect(starred.sheet, 'the star leaves the sheet open').toBe(true);
  expect(await spoken(page, 'star')).toBe('Unstar Brick 2 × 4. It is starred');
  await studio.tap('sheet:handle');
  await studio.until((d) => !d.sheet, 'the sheet to go');

  await studio.tapWorld(1, 0, 1);
  expect((await studio.diag()).shelf.recent, 'a ghost is not a piece that was placed').toEqual([]);
  await studio.tap('aim:place');
  await studio.until((d) => d.pieces === 1, 'the piece');
  expect((await studio.diag()).shelf.recent).toEqual(['b24']);
  // The sheet opens on the tab that was open, with what has been placed since.
  await openSheet(studio);
  await studio.tap('category:Recent');
  await studio.until((d) => partsShown(d).join() === 'b24', 'the piece under Recent');
  await studio.tap('sheet:handle');
  await studio.until((d) => !d.sheet, 'the sheet to go again');

  await menu(studio, 'palette');
  await page.keyboard.type('starred pieces');
  await commands(page).first().tap();
  await viewWhen(studio, (d) => d.sheet && partsShown(d).join() === 'b24', 'the sheet on Starred');
});

test('a copy put down by touch is not a piece that was placed', async ({ studio }) => {
  await studio.open({ project: build('One', [piece('one', 'p66', -3, 0, -3, COLOR.coral)]) });
  await studio.tap('tool:select');
  await studio.tapWorld(0, 0.4, 0);
  await studio.until((d) => d.wheel?.id === 'one', 'the wheel to open');
  await studio.tapSlot('copy');
  await studio.tapWorld(6, 0, 6);
  await studio.until((d) => d.aim?.ok, 'the tap to aim');
  await studio.tap('aim:place');
  await studio.until((d) => d.pieces === 2, 'the copy');
  expect((await studio.diag()).shelf.recent).toEqual([]);
});

for (const screen of [
  [320, 568],
  [375, 667],
  [390, 844],
])
  test(`every control of the sheet is 44 px and inside the panel, ${screen.join(' by ')}`, async ({ studio, page }) => {
    await keepShelf(page, { version: 1, recent: ['l14s', 'n11o', 'b18'] });
    await studio.open();
    await turnTo(studio, screen);
    await openSheet(studio);
    for (const group of ['Plates', 'Links', 'Recent', 'Starred']) {
      await studio.tap(`category:${group}`);
      const d = await viewWhen(studio, (now) => now.sheet, 'the tab');
      const zones = d.zones.slice(d.zones.findIndex((z) => z.id === 'sheet:panel'));
      expect(smallTargets(zones), group).toEqual([]);
      expect(offScreen(zones, studio.viewport()), group).toEqual([]);
    }
  });
