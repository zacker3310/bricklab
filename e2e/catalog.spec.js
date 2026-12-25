// The catalog on the desktop: tabs, pages and colours for any number of groups, the search, and the pieces used
// last and starred.
import { expect, COLOR } from './support/studio.js';
import { test, palette, commands, highlighted, inline } from './support/panels.js';
import { pick, place, tab } from './support/build.js';
import { build, piece } from './support/phone.js';
import { growCatalog, pagesFrom, partsShown, spoken } from './support/catalog.js';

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

test.describe('search', () => {
  const box = (page) => palette(page).getByRole('combobox', { name: 'Search pieces' });

  test('/ opens the search, and Enter puts the piece in hand and opens its tab', async ({ studio, page }) => {
    await studio.open();
    await studio.press('/');
    await expect(box(page)).toBeFocused();
    await expect(box(page), 'the key itself is not typed').toHaveValue('');
    await expect(commands(page), 'every piece is there to begin with').toHaveCount(54);
    await page.keyboard.type('4x2 roof');
    await expect(commands(page)).toHaveText(['Slope 2 × 4']);
    await page.keyboard.press('Enter');
    await expect(palette(page)).toHaveCount(0);
    await studio.until((d) => partsShown(d).includes('s24'), 'the tab of the piece');
    expect(await spoken(page, 'category:Slopes')).toBe('Slopes, 5 shapes');
    expect(await place(studio, 0, 0, 0)).toMatchObject({ part: 's24' });
  });

  test('the arrows choose among the pieces, and Esc leaves everything as it was', async ({ studio, page }) => {
    await studio.open();
    await studio.click('pieces');
    await page.keyboard.type('plate 2');
    await page.keyboard.press('ArrowDown');
    await expect(highlighted(page)).toHaveText(['Plate 2 × 2']);
    await page.keyboard.press('Escape');
    await expect(palette(page)).toHaveCount(0);
    // The keyboard is the studio's again, with Brick 2 × 4 still in hand.
    await studio.press('r');
    expect(await place(studio, 0, 0, 0)).toMatchObject({ part: 'b24', r: 1 });
  });

  test('a search that finds nothing says so, and Enter does nothing', async ({ studio, page }) => {
    await studio.open();
    await studio.press('/');
    await page.keyboard.type('zebra');
    await expect(palette(page).getByRole('status')).toHaveText('No piece matches that');
    await page.keyboard.press('Enter');
    await expect(palette(page)).toBeVisible();
    await page.keyboard.press('ControlOrMeta+A');
    await page.keyboard.type('dome');
    await expect(palette(page).getByRole('status')).toHaveText('');
    await expect(commands(page)).toHaveText(['Round 2 × 2 dome']);
    await page.keyboard.press('Escape');

    await studio.press('ControlOrMeta+K');
    await page.keyboard.type('zebra');
    await expect(palette(page).getByRole('status')).toHaveText('No command matches that');
  });

  test('the command does the same', async ({ studio, page }) => {
    await studio.open();
    await studio.press('ControlOrMeta+K');
    await page.keyboard.type('search pieces');
    await expect(commands(page)).toHaveText(['Search pieces…']);
    await page.keyboard.press('Enter');
    await expect(box(page)).toBeFocused();
    await page.keyboard.type('cone');
    await commands(page).first().click();
    expect(await place(studio, 0, 0, 0)).toMatchObject({ part: 'c11' });
  });

  test('while a piece is carried the search puts it back and takes the one that was found', async ({
    studio,
    page,
  }) => {
    await studio.open({ project: build('One', [piece('one', 'p66', -3, 0, -3, COLOR.coral)]) });
    await studio.press('v');
    await studio.clickWorld(0, 0.4, 0);
    await studio.clickSlot('move');
    await studio.press('/');
    await page.keyboard.type('brick 1x1');
    await page.keyboard.press('Enter');
    const d = await studio.until((now) => now.tool === 'build', 'the Build tool');
    expect(d.project.bricks).toHaveLength(1);
    expect(d.project.bricks[0]).toMatchObject({ x: -3, y: 0, z: -3 });
    expect(await place(studio, -10, 0, 10)).toMatchObject({ part: 'b11' });
  });

  test('/ is only a character in a field, and does nothing over a dialog, an open wheel, Steps or the turntable', async ({
    studio,
    page,
  }) => {
    const project = build('One', [piece('one', 'p66', -3, 0, -3, COLOR.coral)], {
      parameters: [{ name: 'gap', expr: '2' }],
    });
    await studio.open({ project });
    const nothing = async (where) => {
      await studio.press('/');
      await expect(palette(page), where).toHaveCount(0);
    };
    await studio.click('design');
    await nothing('Design');
    await studio.click('param:edit:0');
    await inline(page).fill('');
    await page.keyboard.type('6/2');
    await expect(inline(page)).toHaveValue('6/2');
    await page.keyboard.press('Enter');
    expect((await studio.diag()).project.parameters).toEqual([{ name: 'gap', expr: '6/2' }]);
    await studio.press('Escape');

    await studio.press('v');
    await studio.clickWorld(0, 0.4, 0);
    await studio.until((d) => d.wheel, 'the wheel');
    await nothing('the wheel');
    expect((await studio.diag()).wheel, 'the wheel stays open').toBeTruthy();
    await studio.press('Escape');

    await studio.click('steps:open');
    await studio.until((d) => d.steps, 'Steps');
    await nothing('Steps');
    await studio.press('ControlOrMeta+K');
    await page.keyboard.type('search pieces');
    await page.keyboard.press('Enter');
    await expect(palette(page), 'the command does nothing over Steps').toHaveCount(0);
    expect((await studio.diag()).steps).toBeTruthy();
    await studio.press('Escape');

    await studio.click('view');
    await studio.click('turntable');
    await nothing('the turntable');
  });

  test('with the groups panel in its place the catalog comes back when a piece is found', async ({ studio, page }) => {
    await studio.open();
    await studio.press('g');
    await studio.until((d) => !partsShown(d).length, 'the groups panel');
    await studio.press('/');
    await page.keyboard.type('tile 1x4');
    await page.keyboard.press('Enter');
    await studio.until((d) => partsShown(d).includes('t14'), 'the catalog on the Tiles');
  });

  test('every row of the palette is 44 px high, and a long name leaves the shortcut in its place', async ({
    studio,
    page,
  }) => {
    await studio.open();
    for (const width of [1440, 320]) {
      await page.setViewportSize({ width, height: 700 });
      await studio.press('ControlOrMeta+K');
      const rows = await palette(page).evaluate((dialog) =>
        [...dialog.querySelectorAll('li')].map((li) => {
          const [row, name, keys] = [li, ...li.children].map((part) => part.getBoundingClientRect());
          return {
            text: li.textContent,
            high: row.height,
            apart: keys.left - name.right,
            past: keys.right - row.right,
          };
        }),
      );
      for (const row of rows) {
        expect.soft(row.high, `${row.text} at ${width} px`).toBeGreaterThanOrEqual(44);
        expect.soft(row.apart, `${row.text} at ${width} px: the name and its keys`).toBeGreaterThanOrEqual(0);
        expect.soft(row.past, `${row.text} at ${width} px: the keys and the row`).toBeLessThanOrEqual(0);
      }
      await page.keyboard.press('Escape');
    }
  });
});
