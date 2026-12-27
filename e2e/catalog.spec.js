// The catalog on the desktop: tabs, pages and colours for any number of groups, the search, and the pieces used
// last and starred.
import { expect, COLOR, Studio } from './support/studio.js';
import {
  test,
  palette,
  commands,
  highlighted,
  inline,
  textSeen,
  textShown,
  fillForm,
  applyForm,
} from './support/panels.js';
import { pick, place, tab } from './support/build.js';
import { build, piece } from './support/phone.js';
import { call, listenForTools } from './support/tools.js';
import { focusedOn, growCatalog, keepShelf, kept, pagesFrom, partsShown, spoken } from './support/catalog.js';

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
    expect(pages.flat().filter((id) => id.startsWith('part:')).length).toBe(12);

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

  test('on a last page with fewer pieces the focus is still on the button, and Back leads back', async ({
    studio,
    page,
  }) => {
    await page.setViewportSize({ width: 1000, height: 560 });
    await studio.open();
    await studio.click('category:Bricks');
    await studio.pointerAway();
    await tab(studio, 'catalog:more');
    while (!(await studio.zone('catalog:more')).disabled) await studio.press('Enter');
    expect(partsShown(await studio.diag()).length, 'a page that is not full').toBeLessThan(3);
    expect(await focusedOn(page)).toBe('catalog:more');
    await studio.press('Shift+Tab');
    expect(await focusedOn(page)).toBe('catalog:back');
    await studio.press('Enter');
    await studio.until((d) => partsShown(d).length === 3, 'the page before');
    expect(await focusedOn(page)).toBe('catalog:back');
  });

  for (const height of [900, 640, 560])
    test(`twelve groups and 38 colours are all within reach in a window ${height} px high`, async ({
      studio,
      page,
    }) => {
      const groups = ['Arches', 'Panels'];
      await growCatalog(page, { groups, colours: 14 });
      await page.setViewportSize({ width: 1000, height });
      await studio.open();
      await studio.click('category:Panels');
      await studio.until((d) => partsShown(d).includes('panels0'), 'the last of the tabs');
      const seen = new Set((await pagesFrom(studio, (id) => studio.click(id))).flat());
      expect([...seen].filter((id) => id.startsWith('part:')).length).toBe(12);
      // As many colours as have a place, and behind the last place every one there is, on a page or two.
      expect([...seen].filter((id) => id.startsWith('color:')).length).toBe(5);
      await studio.click('colours');
      const all = new Set();
      for (;;) {
        const d = await studio.diag(),
          panel = d.zones.findIndex((zone) => zone.id === 'colours:panel');
        d.zones.slice(panel).forEach((zone) => zone.id.startsWith('color:') && all.add(zone.id));
        const next = d.zones.find((zone) => zone.id === 'colours:next');
        if (!next || next.disabled) break;
        await studio.click('colours:next');
      }
      expect(all.size).toBe(38);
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
  const box = (page) => palette(page).getByRole('combobox', { name: 'Search Pieces' });

  test('/ opens the search, and Enter puts the piece in hand and opens its tab', async ({ studio, page }) => {
    await studio.open();
    await studio.press('/');
    await expect(box(page)).toBeFocused();
    await expect(box(page), 'the key itself is not typed').toHaveValue('');
    await expect(commands(page), 'every piece is there to begin with').toHaveCount(85);
    await page.keyboard.type('4x2 roof');
    await expect(commands(page)).toHaveText(['Slope 2 × 4']);
    await page.keyboard.press('Enter');
    await expect(palette(page)).toHaveCount(0);
    await studio.until((d) => partsShown(d).includes('s24'), 'the tab of the piece');
    expect(await spoken(page, 'category:Slopes')).toBe('Slopes, 9 shapes');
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
    await expect(palette(page).getByRole('status')).toHaveText(
      'No piece matches that. Try a size like "2x4" or a word like "roof".',
    );
    await page.keyboard.press('Enter');
    await expect(palette(page)).toBeVisible();
    await page.keyboard.press('ControlOrMeta+A');
    await page.keyboard.type('dome');
    await expect(palette(page).getByRole('status')).toHaveText('');
    await expect(commands(page)).toHaveText(['Round 2 × 2 Dome']);
    await page.keyboard.press('Escape');

    await studio.press('ControlOrMeta+K');
    await page.keyboard.type('zebra');
    await expect(palette(page).getByRole('status')).toHaveText('No command matches that');
  });

  test('the command does the same', async ({ studio, page }) => {
    await studio.open();
    await studio.press('ControlOrMeta+K');
    await page.keyboard.type('search pieces');
    await expect(commands(page)).toHaveText(['Search Pieces…']);
    await page.keyboard.press('Enter');
    await expect(box(page)).toBeFocused();
    await page.keyboard.type('cone');
    await commands(page).first().click();
    expect(await place(studio, 0, 0, 0)).toMatchObject({ part: 'c11' });
  });

  test('a key that is held down opens the search and does nothing in it', async ({ studio, page }) => {
    await studio.open();
    for (let i = 0; i < 3; i++) await page.keyboard.down('/');
    await page.keyboard.up('/');
    await expect(box(page)).toHaveValue('');
    await page.keyboard.type('6/');
    await expect(box(page), 'the same key pressed again is typed').toHaveValue('6/');
    await page.keyboard.press('Escape');
    // Enter on the command, held, must not go on to pick the first piece.
    await studio.press('ControlOrMeta+K');
    await page.keyboard.type('search pieces');
    for (let i = 0; i < 3; i++) await page.keyboard.down('Enter');
    await page.keyboard.up('Enter');
    await expect(box(page)).toBeFocused();
  });

  test('a held Enter picks one piece and does not open the search again', async ({ studio, page }) => {
    await studio.open();
    await studio.pointerAway();
    await tab(studio, 'pieces');
    await page.keyboard.press('Enter');
    await page.keyboard.type('plate 2x4');
    for (let i = 0; i < 4; i++) await page.keyboard.down('Enter');
    await page.keyboard.up('Enter');
    await studio.until((d) => partsShown(d).includes('p24'), 'the tab of the piece');
    await expect(palette(page)).toHaveCount(0);
  });

  test('a piece that is found is on the page that opens, whichever page was open', async ({ studio, page }) => {
    await page.setViewportSize({ width: 1000, height: 560 });
    await studio.open();
    await studio.click('category:Bricks');
    await studio.press('/');
    await page.keyboard.type('brick 2x6');
    await page.keyboard.press('Enter');
    await studio.until((d) => partsShown(d).includes('b26'), 'the last page of the Bricks');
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

test.describe('recent and starred', () => {
  const HELP = { recent: 'Pieces you place show up here', starred: 'Tap the star to keep a piece here' };
  const shelf = async (studio) => (await studio.diag()).shelf;

  test('pieces that were placed are under Recent, newest first, also after a reload', async ({ studio, page }) => {
    await studio.open();
    await studio.click('category:Recent');
    await expect.poll(async () => (await textShown(studio)).join(' ')).toContain(HELP.recent);
    await pick(studio, 'Plates', 'p11');
    await place(studio, 0, 0, 0);
    // Only picked, and never placed.
    await studio.click('part:p12');
    await pick(studio, 'Tiles', 't14');
    await place(studio, 6, 0, 6);
    await pick(studio, 'Slopes', 's24');
    await place(studio, -6, 0, -6);
    await studio.press('ControlOrMeta+Z');
    expect((await shelf(studio)).recent, 'undo does not make a piece unused').toEqual(['s24', 't14', 'p11']);
    await studio.click('category:Recent');
    await studio.until((d) => partsShown(d).join() === 's24,t14,p11', 'the three pieces under Recent');
    expect(await spoken(page, 'category:Recent')).toBe('Recent, 3 shapes');

    await studio.reload();
    expect(partsShown(await studio.diag()), 'a visit begins with the Bricks').toContain('b11');
    await studio.click('category:Recent');
    await studio.until((d) => partsShown(d).join() === 's24,t14,p11', 'the three pieces after a reload');
  });

  test('the tiles under Recent stay where they are while pieces from there are placed', async ({ studio, page }) => {
    await keepShelf(page, { version: 1, recent: ['p11', 't14', 's24'] });
    await studio.open();
    await studio.click('category:Recent');
    await studio.click('part:s24');
    await place(studio, 0, 0, 0);
    expect(partsShown(await studio.diag())).toEqual(['p11', 't14', 's24']);
    expect((await shelf(studio)).recent).toEqual(['s24', 'p11', 't14']);
    await studio.click('category:Recent');
    await studio.until((d) => partsShown(d).join() === 's24,p11,t14', 'the new order once the tab is opened again');
  });

  test('a piece placed while the empty Recent tab is open turns up on it', async ({ studio }) => {
    await studio.open();
    await studio.click('category:Recent');
    await place(studio, 0, 0, 0);
    await studio.until((d) => partsShown(d).join() === 'b24', 'the piece under Recent');
  });

  test('arrays, copies and an assistant do not count as placing, and a painted colour counts as used', async ({
    studio,
    page,
  }) => {
    await listenForTools(page);
    await studio.open({ project: build('One', [piece('one', 'p66', -3, 0, -3, COLOR.coral)]) });
    await studio.press('v');
    await studio.clickWorld(0, 0.4, 0);
    await studio.clickSlot('copy');
    await studio.clickWorld(10, 0, 10);
    await studio.until((d) => d.pieces === 2, 'the copy');
    await studio.press('Escape');
    const placed = { part: 'b11', x: -14, y: 0, z: -14, r: 0, color: COLOR.ocean };
    expect(await call(studio, 'add_build_bricks', { bricks: [placed] })).toEqual({ pieces: 3 });
    await studio.press('w');
    await studio.clickWorld(10, 0.4, 10);
    await studio.click('xf:array');
    await fillForm(page, { count: '2', x: '0', y: '3' });
    await applyForm(page);
    await studio.until((d) => d.pieces === 4, 'the array');
    expect(await shelf(studio)).toEqual({ starred: [], recent: [], recentColours: [] });
    await studio.press('v');
    await studio.clickWorld(0, 0.4, 0);
    await studio.clickSlot('paint');
    await studio.click(`wheelcolor:${COLOR.ocean}`);
    await expect.poll(() => shelf(studio)).toEqual({ starred: [], recent: [], recentColours: [COLOR.ocean] });
    await studio.press('b');
    await place(studio, -12, 0, 12);
    expect(await shelf(studio)).toEqual({ starred: [], recent: ['b24'], recentColours: [COLOR.ocean] });
    expect(await kept(page)).toMatchObject({ version: 1, recent: ['b24'], recentColours: [COLOR.ocean] });
    expect(JSON.stringify((await studio.diag()).project), 'none of it is in the build').not.toContain('recent');
  });

  test('a star keeps the piece in hand under Starred, on later visits too, until it is taken off', async ({
    studio,
    page,
  }) => {
    await studio.open();
    await studio.click('category:Starred');
    await expect.poll(async () => (await textShown(studio)).join(' ')).toContain(HELP.starred);
    // With the tab open the piece is on it at once.
    await studio.click('star');
    await studio.until((d) => partsShown(d).join() === 'b24', 'the starred piece');
    expect(await spoken(page, 'star')).toBe('Unstar Brick 2 × 4. It is starred');
    await pick(studio, 'Round', 'd22');
    expect(await spoken(page, 'star')).toBe('Star Round 2 × 2 Dome');
    await studio.press('ControlOrMeta+K');
    await page.keyboard.type('star this');
    await expect(commands(page)).toHaveText(['Star This Piece']);
    await page.keyboard.press('Enter');
    await studio.reload();
    await studio.click('category:Starred');
    await studio.until((d) => partsShown(d).join() === 'b24,d22', 'both after a reload');

    await studio.click('part:b24');
    await studio.press('ControlOrMeta+K');
    await page.keyboard.type('star this');
    await expect(commands(page)).toHaveText(['Unstar This Piece']);
    await page.keyboard.press('Enter');
    expect((await shelf(studio)).starred).toEqual(['d22']);
    // Taken off by mistake it can be starred again, since its tile stays until the tab is opened anew.
    expect(partsShown(await studio.diag())).toEqual(['b24', 'd22']);
    await studio.click('category:Starred');
    await studio.until((d) => partsShown(d).join() === 'd22', 'the one that is left');
    expect((await studio.diag()).history, 'none of this is an edit').toEqual({ undo: 0, redo: 0 });
  });

  test('the message says what became of the star, a held Enter sets it once, and the focus stays on it', async ({
    studio,
    page,
  }) => {
    await studio.open();
    await studio.click('category:Starred');
    await studio.pointerAway();
    await tab(studio, 'star');
    for (let i = 0; i < 4; i++) await page.keyboard.down('Enter');
    await page.keyboard.up('Enter');
    await expect.poll(async () => (await textShown(studio)).join(' ')).toContain('Brick 2 × 4 is starred');
    expect((await shelf(studio)).starred).toEqual(['b24']);
    // Its tile has come before the star in the list of controls.
    expect(await focusedOn(page)).toBe('star');
    await studio.press('Enter');
    await expect.poll(async () => (await textShown(studio)).join(' ')).toContain('Brick 2 × 4 is no longer starred');
    expect((await shelf(studio)).starred).toEqual([]);
  });

  test('over Steps the commands for Recent and Starred do nothing', async ({ studio, page }) => {
    await keepShelf(page, { version: 1, recent: ['t11'], starred: ['c11'] });
    await studio.open({ project: build('One', [piece('one', 'p66', -3, 0, -3, COLOR.coral)]) });
    await studio.click('steps:open');
    await studio.until((d) => d.steps, 'Steps');
    const category = () => page.evaluate(async () => (await import('./src/studio/stage.js')).state.category);
    for (const words of ['recent pieces', 'starred pieces']) {
      await studio.press('ControlOrMeta+K');
      await page.keyboard.type(words);
      await page.keyboard.press('Enter');
      await expect(palette(page)).toHaveCount(0);
      expect(await category(), words).toBe('Bricks');
    }
    expect((await studio.diag()).steps).toBeTruthy();
  });

  test('a thirteenth star is refused and changes nothing', async ({ studio, page }) => {
    const twelve = ['b11', 'b12', 'b13', 'b14', 'b16', 'b18', 'b22', 'b23', 'p11', 'p12', 'p13', 'p14'];
    await keepShelf(page, { version: 1, starred: twelve });
    await studio.open();
    await studio.click('star');
    await expect.poll(() => textSeen(studio)).toContain('Twelve starred pieces at most');
    expect((await shelf(studio)).starred).toEqual(twelve);
    expect(await spoken(page, 'star')).toBe('Star Brick 2 × 4');
    // One comes off, and there is room.
    await studio.click('part:b11');
    await studio.click('star');
    await studio.click('part:b24');
    await studio.click('star');
    await expect.poll(async () => (await shelf(studio)).starred).toEqual([...twelve.slice(1), 'b24']);
  });

  test('the commands open the catalog on Recent and on Starred, from the groups panel as well', async ({
    studio,
    page,
  }) => {
    await keepShelf(page, { version: 1, recent: ['t11'], starred: ['c11'] });
    await studio.open();
    for (const [words, id] of [
      ['recent pieces', 't11'],
      ['starred pieces', 'c11'],
    ]) {
      await studio.press('g');
      await studio.until((d) => d.sheet === 'tree', 'the groups panel');
      await studio.press('ControlOrMeta+K');
      await page.keyboard.type(words);
      await page.keyboard.press('Enter');
      await studio.until((d) => partsShown(d).join() === id, `${words} to open`);
    }
  });

  test('a shelf of a newer studio comes back whole, and what is unknown here is not shown', async ({
    studio,
    page,
  }) => {
    const newer = {
      version: 2,
      starred: ['zz9', 'b11'],
      recent: ['zz8', 'p11'],
      recentColours: ['#123456'],
      more: [1],
    };
    await keepShelf(page, newer);
    await studio.open();
    await studio.click('category:Starred');
    await studio.until((d) => partsShown(d).join() === 'b11', 'only the piece that is known');
    await pick(studio, 'Tiles', 't11');
    await place(studio, 0, 0, 0);
    await studio.click('star');
    expect(await kept(page)).toMatchObject({
      version: 2,
      starred: ['zz9', 'b11', 't11'],
      recent: ['t11', 'zz8', 'p11'],
      recentColours: [COLOR.sunflower, '#123456'],
      more: [1],
    });
  });

  for (const [what, spoil] of [
    ['is no shelf', () => localStorage.setItem('bricklab.catalog.v1', '{"starred":7,')],
    [
      'takes nothing',
      () => {
        Storage.prototype.setItem = () => {
          throw new DOMException('full', 'QuotaExceededError');
        };
      },
    ],
    [
      'is forbidden',
      () => {
        Object.defineProperty(window, 'localStorage', {
          get() {
            throw new DOMException('no', 'SecurityError');
          },
        });
      },
    ],
  ])
    test(`where the device's storage ${what} the shelf works for the visit`, async ({ studio, page }) => {
      await page.addInitScript(spoil);
      await studio.open();
      await place(studio, 0, 0, 0);
      await studio.click('star');
      await studio.click('category:Recent');
      await studio.until((d) => partsShown(d).join() === 'b24', 'the piece under Recent');
      await studio.click('category:Starred');
      await studio.until((d) => partsShown(d).join() === 'b24', 'the piece under Starred');
    });

  test('a star set in another tab of the studio shows here, and placing here leaves it', async ({ studio, page }) => {
    await studio.open();
    const other = new Studio(await page.context().newPage());
    await other.open();
    await other.click('star');
    await page.bringToFront();
    await expect.poll(() => spoken(page, 'star')).toBe('Unstar Brick 2 × 4. It is starred');
    await place(studio, 0, 0, 0);
    expect(await kept(page)).toMatchObject({ starred: ['b24'], recent: ['b24'] });
    expect(other.unexpectedProblems()).toEqual([]);
  });
});
