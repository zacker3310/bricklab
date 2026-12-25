// The catalog on the desktop: tabs, pages and colours for any number of groups.
import { expect, COLOR } from './support/studio.js';
import { test } from './support/panels.js';
import { pick, place, tab } from './support/build.js';
import { build, piece } from './support/phone.js';
import { growCatalog, pagesFrom, partsShown } from './support/catalog.js';

test.describe('any number of groups', () => {
  test('in the lowest window with the desktop layout the pieces are on pages, and each one can be picked', async ({
    studio,
    page,
  }) => {
    await page.setViewportSize({ width: 1000, height: 560 });
    await studio.open();
    // The piece in hand, Brick 2 × 4, is the ninth of its tab, and the catalog opens where it is.
    expect(partsShown(await studio.diag())).toContain('b24');
    await studio.click('category:Plates');
    await studio.until((d) => partsShown(d).includes('p11'), 'the first page of the Plates');
    expect((await studio.zone('catalog:back')).disabled, 'there is nothing before the first page').toBe(true);
    const pages = await pagesFrom(studio, (id) => studio.click(id));
    expect(pages.length).toBeGreaterThan(1);
    expect(pages.flat().filter((id) => id.startsWith('part:')).length).toBe(11);

    await studio.click('part:p66');
    expect(await place(studio, 0, 0, 0)).toMatchObject({ part: 'p66' });
    // Another tab begins at its first page.
    await studio.click('category:Bricks');
    await studio.until((d) => partsShown(d)[0] === 'b11', 'the first page of the Bricks');
  });

  test('the pages are turned from the keyboard, and the focus stays on the button', async ({ studio, page }) => {
    await page.setViewportSize({ width: 1000, height: 560 });
    await studio.open();
    await studio.click('category:Plates');
    await studio.pointerAway();
    await tab(studio, 'catalog:more');
    const first = partsShown(await studio.diag());
    await studio.press('Enter');
    const second = partsShown(await studio.until((d) => partsShown(d).join() !== first.join(), 'the second page'));
    await studio.press('Enter');
    await studio.until((d) => partsShown(d).join() !== second.join(), 'the third page');
  });

  for (const height of [900, 640, 560])
    test(`twelve groups and 26 colours are all within reach in a window ${height} px high`, async ({
      studio,
      page,
    }) => {
      const groups = ['Wedges', 'Walls', 'Arches', 'Panels'];
      await growCatalog(page, { groups, colours: 14 });
      await page.setViewportSize({ width: 1000, height });
      await studio.open();
      await studio.click('category:Panels');
      await studio.until((d) => partsShown(d).includes('panels0'), 'the last of the tabs');
      const seen = new Set((await pagesFrom(studio, (id) => studio.click(id))).flat());
      expect([...seen].filter((id) => id.startsWith('part:')).length).toBe(12);
      expect([...seen].filter((id) => id.startsWith('color:')).length).toBe(26);

      // The last colour, on whichever page it is, colours the next piece.
      await studio.click('color:#00002d');
      await pick(studio, 'Bricks', 'b11');
      expect((await place(studio, 0, 0, 0)).color).toBe('#00002d');
    });

  test('Use on a piece turns the catalog to that piece', async ({ studio, page }) => {
    await page.setViewportSize({ width: 1000, height: 560 });
    await studio.open({ project: build('One', [piece('one', 'p66', -3, 0, -3, COLOR.coral)]) });
    await studio.press('v');
    await studio.clickWorld(0, 1, 0);
    await studio.clickSlot('use');
    await studio.until((d) => partsShown(d).includes('p66'), 'the page of the piece');
  });
});
