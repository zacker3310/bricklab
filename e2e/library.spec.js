// My builds as a library: what a person can do with the builds, with a mouse, with a finger on a phone held either way,
// and with the keyboard, and that no build is lost over it. What goes where is held to in tests/shelf.test.js, and every
// step of saving in tests/keep.test.js. The contract is .buildloop/spec/cad-18c.md, and the numbers are those of its list.
import { Studio, COLOR } from './support/studio.js';
import { test, expect, says, download, placeBrick } from './support/files.js';
import { refuseLibrary, holdLibrary } from './support/library.js';
import { listenForTools, call } from './support/tools.js';
import { form, fillForm, applyForm, palette } from './support/panels.js';
import { offScreen, smallTargets } from './support/phone.js';
import { build, earlierBuilds, everything, recordOf, namesIn, trashedIn } from './support/shelf.js';
import { fillDisk, makeRoom, press, openShelf, zone, cards, until } from './support/shelf.js';

const phone = { hasTouch: true, isMobile: true };
const DEVICES = [
  { name: 'desktop', use: { viewport: { width: 1440, height: 900 } } },
  { name: 'phone upright', use: { ...phone, viewport: { width: 390, height: 844 } } },
  { name: 'phone on its side', use: { ...phone, viewport: { width: 844, height: 390 } } },
];
const HOUSE = build('House', 2),
  CASTLE = build('Castle', 4);

// Castle in the library and House on the plate, where it was the last build of an earlier visit.
async function twoBuilds(studio, page, options) {
  const [castle, house] = await earlierBuilds(page, [CASTLE, HOUSE]);
  await studio.open(options);
  await studio.until((d) => d.library.state === 'ready' && d.library.project === house, 'House to open');
  return { castle, house };
}
const onPlate = (studio, name) =>
  studio.until((d) => d.modal === null && d.project.name === name, `${name} to be on the plate`);
const saved = async (studio) => {
  await studio.autosaved();
  await until(() => studio.page.evaluate(() => JSON.parse(localStorage.getItem('bricklab.library.v1'))?.owed)).toBe(
    false,
  );
};
// Time for an autosave that there should be none of.
const time = (studio) => studio.page.waitForTimeout(800);
// One more piece, through a command, which is there on every device and in every state of the plate.
async function edit(studio) {
  const { pieces } = await studio.diag();
  if (await studio.hasZone('menu:toggle')) {
    await studio.tapWorld(1, 0, 9);
    await studio.until((d) => d.aim?.ok, 'the tap to aim a brick');
    await studio.tap('aim:place');
  } else await placeBrick(studio, 0, 8);
  return studio.until((d) => d.pieces === pieces + 1, 'the piece to be placed');
}
const fits = async (studio) => {
  const { zones } = await studio.diag();
  expect(offScreen(zones, studio.viewport())).toEqual([]);
  expect(smallTargets(zones.filter(({ id }) => id !== 'palette'))).toEqual([]);
};

for (const { name, use } of DEVICES)
  test.describe(name, () => {
    test.use(use);

    test('1: My builds opens on Builds, has the one on the plate first, and pages; New and Trash are beside it', async ({
      studio,
      page,
    }) => {
      const docs = Array.from({ length: 40 }, (_, i) => build(`Build ${i + 1}`, 1 + (i % 9)));
      const ids = await earlierBuilds(page, docs);
      await studio.open();
      await openShelf(studio);
      await studio.zone(`lib:open:${ids[38]}`);
      const [plate, ...others] = await cards(studio);
      expect(plate).toBe('plate');
      expect(others).toEqual(ids.slice(0, -1).reverse().slice(0, others.length));
      for (const words of ['Build 40', 'Build 39']) await says(studio, words);
      await says(studio, /^(4 pieces · )?on the plate$/);
      await says(studio, /^(3 pieces · )?2 days ago$/);
      await fits(studio);
      // Every build is on one of the pages, once.
      const seen = [plate, ...others];
      while (!(await zone(studio, 'lib:page:next')).disabled) {
        await press(studio, 'lib:page:next');
        seen.push(...(await cards(studio)));
      }
      expect(seen).toEqual(['plate', ...ids.slice(0, -1).reverse()]);

      await press(studio, 'lib:tab:new');
      const starts = (await studio.diag()).zones.map((z) => z.id);
      expect(starts).toEqual(
        expect.arrayContaining(['marquee:concorde', 'starter:blank', 'starter:studio', 'starter:tower', 'import']),
      );
      await fits(studio);
      await press(studio, 'lib:tab:trash');
      await says(studio, 'The trash is empty.');
      await fits(studio);
    });

    test('2: opening a build keeps the last edit of the one before, and Undo goes back to it and further', async ({
      studio,
      page,
    }) => {
      const { castle, house } = await twoBuilds(studio, page);
      const edited = (await edit(studio)).project;
      // The autosave may not have come round to it.
      await openShelf(studio);
      await press(studio, `lib:open:${castle}`);
      const opened = await onPlate(studio, 'Castle');
      expect(opened.project).toEqual(CASTLE);
      expect(opened.undoLabel).toBe('Open build');
      expect(recordOf(await everything(page), house)[1].doc).toEqual(edited);
      await press(studio, 'undo');
      expect((await onPlate(studio, 'House')).project).toEqual(edited);
      await press(studio, 'undo');
      await studio.until((d) => d.pieces === 2, 'the edit to be undone');
      await press(studio, 'redo');
      await press(studio, 'redo');
      expect((await onPlate(studio, 'Castle')).project).toEqual(CASTLE);
      await saved(studio);
      expect(namesIn(await everything(page))).toEqual(['Castle', 'House']);
      expect(recordOf(await everything(page), house)[1].doc).toEqual(edited);
    });

    test('3: looking is not changing: opened, closed and opened again, a build is the same in every field', async ({
      studio,
      page,
    }) => {
      const [floating] = await earlierBuilds(page, [build('Floating', 3, { floating: true }), HOUSE]);
      await studio.open({ settings: { gravity: true } });
      const before = recordOf(await everything(page), floating);
      await openShelf(studio);
      await press(studio, `lib:open:${floating}`);
      const { project } = await onPlate(studio, 'Floating');
      expect(project.bricks[2].y, 'gravity took it down on the plate').toBeLessThan(9);
      await time(studio);
      await studio.reload();
      await onPlate(studio, 'Floating');
      await openShelf(studio);
      await press(studio, 'lib:open:plate');
      await time(studio);
      expect(recordOf(await everything(page), floating)).toEqual(before);
    });

    test('4: a build is renamed, copied and deleted, and what is deleted comes back', async ({ studio, page }) => {
      const { castle, house } = await twoBuilds(studio, page);
      const { history } = await studio.diag();
      await openShelf(studio);
      await press(studio, `lib:more:${castle}`);
      await fits(studio);
      await press(studio, `lib:rename:${castle}`);
      await fillForm(page, { name: '   ' });
      await applyForm(page);
      await expect(form(page).locator('p.bl-error')).toHaveText('Give the build a name');
      await fillForm(page, { name: '  Fort   Knox ' });
      await applyForm(page);
      await until(async () => namesIn(await everything(page))).toEqual(['Fort Knox', 'House']);
      expect((await studio.diag()).history, 'renaming another build is no step').toEqual(history);

      await press(studio, `lib:duplicate:${castle}`);
      await until(async () => namesIn(await everything(page))).toEqual(['Fort Knox', 'Fort Knox copy', 'House']);
      expect((await studio.diag()).project).toEqual(HOUSE);

      await studio.zone(`lib:more:${castle}`);
      const before = recordOf(await everything(page), castle);
      await press(studio, `lib:more:${castle}`);
      await press(studio, `lib:delete:${castle}`);
      await until(async () => trashedIn(await everything(page))).toEqual(['Fort Knox']);
      const tabs = (await studio.diag()).zones.filter((z) => z.id.startsWith('lib:tab:'));
      const undo = await zone(studio, 'lib:undelete');
      expect(undo.y, 'Undo is at the foot, not over the tabs').toBeGreaterThan(Math.max(...tabs.map((z) => z.y + z.h)));
      await fits(studio);
      await press(studio, 'lib:undelete');
      await until(async () => trashedIn(await everything(page))).toEqual([]);
      expect(recordOf(await everything(page), castle)).toEqual(before);

      // Once more, and this time it comes back from the trash.
      await press(studio, `lib:more:${castle}`);
      await press(studio, `lib:delete:${castle}`);
      await studio.zone('lib:undelete');
      await press(studio, 'lib:tab:trash');
      await press(studio, `lib:restore:${castle}`);
      await until(async () => namesIn(await everything(page))).toEqual(['Fort Knox', 'Fort Knox copy', 'House']);
      expect((await studio.diag()).library.project).toBe(house);
    });

    test('4: the build on the plate: its name is one step, and deleting it leaves an empty plate that is no build', async ({
      studio,
      page,
    }) => {
      const { house } = await twoBuilds(studio, page);
      const { history } = await studio.diag();
      await openShelf(studio);
      await press(studio, 'lib:more:plate');
      await press(studio, 'lib:rename:plate');
      await fillForm(page, { name: 'Townhouse' });
      await applyForm(page);
      const renamed = await studio.until((d) => d.project.name === 'Townhouse', 'the new name');
      expect([renamed.history.undo, renamed.undoLabel]).toEqual([history.undo + 1, 'Rename build']);
      await press(studio, 'lib:delete:plate');
      const empty = await studio.until((d) => d.pieces === 0, 'the empty plate');
      expect(empty.library.project).toBeNull();
      expect(namesIn(await everything(page))).toEqual(['Castle']);
      await studio.reload();
      await studio.until((d) => d.library.state === 'ready', 'the library');
      expect((await studio.diag()).pieces).toBe(0);
      expect(namesIn(await everything(page)), 'an empty plate is not stored').toEqual(['Castle']);
      const built = await edit(studio);
      await saved(studio);
      const held = await everything(page);
      expect(namesIn(held)).toEqual(['Castle', built.project.name]);
      expect(trashedIn(held)).toEqual(['Townhouse']);
      expect(held.trash[0].project.id).toBe(house);
    });

    test('4: Undo after deleting the build on the plate puts it back there, as the build it was', async ({
      studio,
      page,
    }) => {
      const { house } = await twoBuilds(studio, page);
      const before = recordOf(await everything(page), house);
      await openShelf(studio);
      await press(studio, 'lib:more:plate');
      await press(studio, 'lib:delete:plate');
      await press(studio, 'lib:undelete');
      const back = await studio.until((d) => d.pieces === 2 && d.library.project === house, 'House to be back');
      expect(back.project).toEqual(HOUSE);
      await until(async () => trashedIn(await everything(page))).toEqual([]);
      expect(recordOf(await everything(page), house)).toEqual(before);
    });

    test('4: the trash asks before it is emptied, and then forgets what it held', async ({ studio, page }) => {
      const { castle } = await twoBuilds(studio, page);
      await openShelf(studio);
      await press(studio, `lib:more:${castle}`);
      await press(studio, `lib:delete:${castle}`);
      await studio.zone('lib:undelete');
      await press(studio, 'lib:tab:trash');
      await press(studio, 'lib:empty');
      await fits(studio);
      await press(studio, 'lib:back');
      expect(trashedIn(await everything(page))).toEqual(['Castle']);
      await press(studio, 'lib:empty');
      await press(studio, 'lib:empty:yes');
      await until(async () => trashedIn(await everything(page))).toEqual([]);
      expect(namesIn(await everything(page))).toEqual(['House']);
    });

    test('6: on a full device nothing is overwritten, the plate stays, and the file is the way out', async ({
      studio,
      page,
    }) => {
      const { castle, house } = await twoBuilds(studio, page);
      await fillDisk(page);
      const { project, history } = await studio.diag();
      const before = await everything(page);
      await openShelf(studio, 'new');
      await press(studio, 'starter:tower');
      await studio.zone('lib:trash');
      await fits(studio);
      expect((await studio.diag()).project).toEqual(project);
      expect((await studio.diag()).history).toEqual(history);
      expect(await everything(page)).toEqual(before);
      await press(studio, 'close');

      // An edit the library has no room for: the build does not go before somebody has it.
      const edited = (await edit(studio)).project;
      await openShelf(studio);
      await press(studio, `lib:open:${castle}`);
      await studio.zone('lib:file');
      const file = await download(studio, () => press(studio, 'lib:file'));
      expect(JSON.parse(file.bytes)).toEqual(edited);
      expect((await studio.diag()).project).toEqual(edited);
      await makeRoom(page);
      await press(studio, 'lib:back');
      await press(studio, `lib:open:${castle}`);
      await onPlate(studio, 'Castle');
      expect(recordOf(await everything(page), house)[1].doc).toEqual(edited);
    });

    test('6: a browser that allows no library says so, and what is on the plate can be named and taken along', async ({
      studio,
      page,
    }) => {
      await refuseLibrary(page);
      await studio.open({ project: HOUSE });
      await studio.until((d) => d.library.state === 'unavailable', 'the library to be refused');
      await openShelf(studio);
      await says(studio, /This browser cannot keep a library here/);
      expect(await cards(studio)).toEqual(['plate']);
      await press(studio, 'lib:more:plate');
      expect((await studio.diag()).zones.map((z) => z.id).filter((id) => id.startsWith('lib:'))).toEqual([
        'lib:back',
        'lib:rename:plate',
        'lib:share:plate',
        'lib:file:plate',
      ]);
      const file = await download(studio, () => press(studio, 'lib:file:plate'));
      expect([file.name, JSON.parse(file.bytes)]).toEqual(['house.bricklab', HOUSE]);
      await press(studio, 'lib:back');
      await press(studio, 'lib:tab:new');
      await press(studio, 'starter:studio');
      await onPlate(studio, 'Sunshine Studio');
      await press(studio, 'undo');
      expect((await onPlate(studio, 'House')).project).toEqual(HOUSE);
    });
  });

// Another tab of the same browser, in front or behind.
async function secondTab(page) {
  const studio = new Studio(await page.context().newPage());
  await studio.open();
  return studio;
}
// Somebody comes back to a tab. A headless browser takes every page for the one in front, so it is told.
const comeBack = async (studio) => {
  await studio.page.bringToFront();
  await studio.page.evaluate(() => window.dispatchEvent(new Event('focus')));
};

test('5: a tab that is come back to shows what another tab built, as a step that Undo takes back', async ({
  studio,
  page,
}) => {
  await twoBuilds(studio, page);
  const other = await secondTab(page);
  await placeBrick(other, 0, 8);
  await saved(other);
  const { project } = await other.diag();
  await comeBack(studio);
  const shown = await studio.until((d) => d.pieces === 3, 'the newer build');
  expect(shown.project).toEqual(project);
  await says(studio, 'Updated from another tab.');
  await placeBrick(studio, 8, 8);
  await saved(studio);
  expect(namesIn(await everything(page)), 'both go on with one build').toEqual(['Castle', 'House']);
  await studio.click('undo');
  await studio.click('undo');
  await studio.until((d) => d.pieces === 2, 'the build as this tab had it');
  await other.page.close();
});

test('5: a tab with work of its own keeps it, and the other tab’s copy is kept as a version', async ({
  studio,
  page,
}) => {
  await twoBuilds(studio, page);
  const other = await secondTab(page);
  await placeBrick(other, 0, 8);
  await saved(other);
  const theirs = (await other.diag()).project;
  await studio.page.bringToFront();
  // The library is held up, so this edit is on this device only when the tab is looked at again.
  const release = await holdLibrary(page.context());
  await placeBrick(studio, 8, 8);
  const mine = (await studio.diag()).project;
  await comeBack(studio);
  await release();
  await until(async () => (await everything(page)).versions.map(({ reason }) => reason)).toContain('elsewhere');
  const held = await everything(page);
  expect(namesIn(held)).toEqual(['Castle', 'House']);
  await says(studio, 'This build was also changed in another tab. That copy is in Versions.');
  const docs = held.meta.filter((record) => record.doc).map((record) => JSON.stringify(record.doc.bricks));
  expect(docs).toContain(JSON.stringify(theirs.bricks));
  expect(docs).toContain(JSON.stringify(mine.bricks));
  await other.page.close();
});

test('5: a build deleted in another tab stays on the plate, and is saved again once it is built on', async ({
  studio,
  page,
}) => {
  await twoBuilds(studio, page);
  const other = await secondTab(page);
  await openShelf(other);
  await other.click('lib:more:plate');
  await other.click('lib:delete:plate');
  await other.zone('lib:undelete');
  await comeBack(studio);
  await studio.until((d) => d.library.project === null, 'the studio to notice');
  expect((await studio.diag()).project).toEqual(HOUSE);
  await placeBrick(studio, 8, 8);
  await saved(studio);
  const held = await everything(page);
  expect([namesIn(held), trashedIn(held)]).toEqual([['Castle', 'House'], ['House']]);
  await other.page.close();
});

// The library as another tab has it, at another time of day.
const elsewhere = async (page, work, arg) => {
  const tab = await page.context().newPage();
  await tab.goto('./src/model.js');
  await tab.evaluate(work, arg);
  await tab.close();
};
const deleteAt = async ([id, ago]) => {
  const { Library } = await import('./library.js'),
    { openStore } = await import('./library-idb.js');
  await new Library(await openStore(), { now: () => Date.now() - ago }).remove(id);
};
const DAY = 86_400_000;

test('4: the trash keeps a build for thirty days, and no longer', async ({ studio, page }) => {
  // In the order it would have happened: the library's clock never goes back.
  await elsewhere(
    page,
    async ([docs, day]) => {
      const { Library } = await import('./library.js'),
        { openStore } = await import('./library-idb.js');
      let ago = 40 * day;
      const library = new Library(await openStore(), { now: () => Date.now() - ago }),
        [old, young] = [await library.create({ doc: docs[0] }), await library.create({ doc: docs[1] })];
      ago = 30 * day + 60_000;
      await library.remove(old.id);
      ago = 30 * day - 600_000;
      await library.remove(young.id);
    },
    [[build('Old', 1), build('Young', 1)], DAY],
  );
  await studio.open();
  await until(async () => trashedIn(await everything(page))).toEqual(['Young']);
  await time(studio);
  expect(trashedIn(await everything(page))).toEqual(['Young']);
});

test('4: emptying the trash leaves what another tab deleted after the question was asked', async ({ studio, page }) => {
  const [boat, castle] = await earlierBuilds(page, [build('Boat', 3), CASTLE, HOUSE]);
  await elsewhere(page, deleteAt, [boat, 5000]);
  await studio.open();
  await openShelf(studio, 'trash');
  await press(studio, 'lib:empty');
  await studio.zone('lib:empty:yes');
  await elsewhere(page, deleteAt, [castle, 0]);
  await press(studio, 'lib:empty:yes');
  await until(async () => trashedIn(await everything(page))).toEqual(['Castle']);
});

test('4: a name typed for an empty plate is not given to a build that has come there since', async ({
  studio,
  page,
}) => {
  await listenForTools(page);
  const [castle] = await earlierBuilds(page, [CASTLE, HOUSE]);
  await studio.open();
  await until(async () => (await studio.diag()).library.state).toBe('ready');
  await openShelf(studio, 'new');
  await press(studio, 'starter:blank');
  await studio.until((d) => d.pieces === 0 && d.modal === null, 'the empty plate');
  await studio.press('ControlOrMeta+k');
  await expect(palette(page)).toBeVisible();
  await page.keyboard.type('rename build');
  await page.keyboard.press('Enter');
  await expect(form(page)).toBeVisible();
  await call(studio, 'edit_brick_library', { action: 'open', id: castle });
  await fillForm(page, { name: 'My new thing' });
  await applyForm(page);
  await says(studio, /The build on the plate has changed/);
  expect((await studio.diag()).project.name).toBe('Castle');
  expect(namesIn(await everything(page))).toEqual(['Castle', 'House']);
});

test('8: every command of My builds is in the palette and works on the build on the plate', async ({
  studio,
  page,
}) => {
  await twoBuilds(studio, page);
  const command = async (name) => {
    await studio.press('ControlOrMeta+k');
    await expect(palette(page)).toBeVisible();
    await page.keyboard.type(name);
    await page.keyboard.press('Enter');
  };
  await command('Rename Build');
  await fillForm(page, { name: 'Townhouse' });
  await applyForm(page);
  await studio.until((d) => d.project.name === 'Townhouse', 'the new name');
  await command('Duplicate Build');
  await until(async () => namesIn(await everything(page))).toEqual(['Castle', 'Townhouse', 'Townhouse copy']);
  expect((await studio.diag()).modal).toBeNull();
  await command('Delete Build');
  await studio.until((d) => d.pieces === 0, 'the empty plate');
  await says(studio, 'Deleted Townhouse');
  await studio.press('ControlOrMeta+z');
  await studio.until((d) => d.pieces === 2, 'Undo to bring it back');
  await command('New Build');
  await studio.until((d) => d.pieces === 0, 'a new plate');
  await until(async () => namesIn(await everything(page))).toEqual(['Castle', 'Townhouse', 'Townhouse copy']);
  await command('Open the Trash');
  await studio.until((d) => d.modal === 'projects', 'My builds to open');
  await says(studio, 'The trash is empty.');
  await studio.click('close');
  await command('My Builds');
  await studio.until((d) => d.modal === 'projects', 'My builds to open');
});

test('8: Ctrl+K right after a command opens the palette again, before the browser has said that it closed', async ({
  studio,
  page,
}) => {
  await studio.open();
  await studio.press('ControlOrMeta+k');
  await expect(palette(page)).toBeVisible();
  // Both keys in one go, so that nothing the browser does by itself comes in between.
  await page.evaluate(() => {
    const press = (on, key, more) =>
      on.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...more }));
    const input = document.querySelector('dialog.bl-palette input');
    input.value = 'my builds';
    input.dispatchEvent(new Event('input'));
    press(input, 'Enter');
    press(document.body, 'k', { ctrlKey: true });
  });
  await studio.frames(3);
  await expect(palette(page)).toHaveCount(1);
  await page.keyboard.type('new build');
  await expect(palette(page).locator('input')).toHaveValue('new build');
});

test('8: with the keyboard alone: to a card, open it, to its page and back, and Esc goes one step at a time', async ({
  studio,
  page,
}) => {
  const { castle } = await twoBuilds(studio, page);
  const focusOn = async (id) => {
    for (let i = 0; i < 40; i++) {
      if ((await studio.diag()).focus === id) return;
      await studio.press('Tab');
    }
    throw new Error(`Tab never comes to ${id}`);
  };
  await focusOn('projects');
  await studio.press('Enter');
  await studio.zone(`lib:more:${castle}`);
  await focusOn(`lib:more:${castle}`);
  await studio.press('Enter');
  await studio.zone(`lib:open:${castle}`);
  await studio.press('Escape');
  expect((await studio.diag()).modal, 'Esc on the page of a build goes back to the builds').toBe('projects');
  await studio.zone(`lib:more:${castle}`);
  await studio.press('Escape');
  expect((await studio.diag()).modal).toBeNull();
  await focusOn('projects');
  await studio.press('Enter');
  await studio.zone(`lib:open:${castle}`);
  await focusOn(`lib:open:${castle}`);
  await studio.press('Enter');
  await onPlate(studio, 'Castle');
});

// --- Attacks: hands that are too fast, a library that is too slow, and names nobody thought of ---

test('two cards pressed one straight after the other: the last one opens, once, and no build changes', async ({
  studio,
  page,
}) => {
  const [boat, castle, house] = await earlierBuilds(page, [build('Boat', 3), CASTLE, HOUSE]);
  await studio.open();
  const before = await everything(page);
  await openShelf(studio);
  await studio.zone(`lib:open:${boat}`);
  const release = await holdLibrary(page.context());
  // All in one breath: where a frame takes a second, clicks that wait for one keep the library longer than the studio
  // waits for it, and it says so instead of opening anything.
  await studio.clickInTurn(`lib:open:${castle}`, `lib:open:${castle}`, `lib:open:${boat}`);
  await release();
  const { history } = await onPlate(studio, 'Boat');
  expect(history.undo).toBe(1);
  await saved(studio);
  const after = await everything(page);
  for (const id of [boat, castle, house]) expect(recordOf(after, id)).toEqual(recordOf(before, id));
  expect(after.projects).toHaveLength(3);
});

test('My builds closed while a build is on its way: the plate stays as it is, also once the library answers', async ({
  studio,
  page,
}) => {
  const { castle } = await twoBuilds(studio, page);
  await openShelf(studio);
  await studio.zone(`lib:open:${castle}`);
  const release = await holdLibrary(page.context());
  await studio.click(`lib:open:${castle}`);
  await says(studio, 'Opening Castle...');
  await studio.press('Escape');
  const { project, history } = await studio.diag();
  await release();
  // Something that is asked for later has been answered, so the first has been too.
  await openShelf(studio);
  await studio.click('lib:more:plate');
  await studio.click('lib:duplicate:plate');
  await until(async () => namesIn(await everything(page))).toEqual(['Castle', 'House', 'House copy']);
  expect([(await studio.diag()).project, (await studio.diag()).history]).toEqual([project, history]);
});

test('the page closed in the middle of a switch: both builds are there on the next visit, with the last edit', async ({
  studio,
  page,
}) => {
  const { castle, house } = await twoBuilds(studio, page);
  await openShelf(studio);
  await studio.zone(`lib:open:${castle}`);
  await studio.press('Escape');
  const release = await holdLibrary(page.context());
  await placeBrick(studio, 0, 8);
  const { project } = await studio.diag();
  await openShelf(studio);
  await studio.click(`lib:open:${castle}`);
  await studio.page.goto('about:blank');
  await release();
  await studio.open();
  await studio.until((d) => d.library.state === 'ready', 'the library');
  expect((await studio.diag()).project).toEqual(project);
  await until(async () => recordOf(await everything(page), house)[1].doc.bricks.length).toBe(3);
  const held = await everything(page);
  expect(namesIn(held)).toEqual(['Castle', 'House']);
  expect(recordOf(held, castle)[1].doc).toEqual(CASTLE);
});

test('a library that does not answer: after five seconds the studio says so, and nothing has changed', async ({
  studio,
  page,
}) => {
  const { castle } = await twoBuilds(studio, page);
  await openShelf(studio);
  await studio.zone(`lib:open:${castle}`);
  const { project } = await studio.diag();
  const release = await holdLibrary(page.context());
  await studio.click(`lib:open:${castle}`);
  await studio.zone('lib:back', { timeout: 20_000 });
  await says(studio, 'Your library is not answering. Try again in a moment.');
  expect((await studio.diag()).project).toEqual(project);
  await release();
  await studio.click('lib:back');
  await studio.click(`lib:open:${castle}`);
  await onPlate(studio, 'Castle');
});

test('Undo across three builds goes back through each, and none of them has anything of another', async ({
  studio,
  page,
}) => {
  const ids = await earlierBuilds(page, [build('Boat', 3), CASTLE, HOUSE]);
  await studio.open();
  await placeBrick(studio, 0, 8);
  for (const [id, name] of [
    [ids[1], 'Castle'],
    [ids[0], 'Boat'],
  ]) {
    await openShelf(studio);
    await studio.click(`lib:open:${id}`);
    await onPlate(studio, name);
    await placeBrick(studio, 0, 8);
  }
  const seen = [];
  for (let i = 0; i < 5; i++) {
    const { project, pieces } = await studio.diag();
    seen.push([project.name, pieces]);
    await studio.click('undo');
  }
  expect(seen).toEqual([
    ['Boat', 4],
    ['Boat', 3],
    ['Castle', 5],
    ['Castle', 4],
    ['House', 3],
  ]);
  await saved(studio);
  await until(async () => (await everything(page)).projects.map(({ name, pieces }) => [name, pieces]).sort()).toEqual([
    ['Boat', 3],
    ['Castle', 4],
    ['House', 2],
  ]);
});

test('names: 200 characters, from right to left, and signs that turn the text round', async ({ studio, page }) => {
  await twoBuilds(studio, page);
  await openShelf(studio);
  await studio.click('lib:more:plate');
  const rename = async (typed) => {
    await studio.click('lib:rename:plate');
    await form(page)
      .locator('input')
      .evaluate((input) => input.select());
    await page.keyboard.insertText(typed);
    await applyForm(page);
    await expect(form(page)).toHaveCount(0);
    return (await studio.diag()).project.name;
  };
  expect(await rename('n'.repeat(200))).toBe('n'.repeat(60));
  expect(await rename('בית קטן 12')).toBe('בית קטן 12');
  await studio.click('lib:back');
  await says(studio, '\u2068בית קטן 12\u2069');
  await studio.click('lib:more:plate');
  expect(await rename('abc\u202edef')).toBe('abc\u202edef');
  await studio.click('lib:back');
  await says(studio, 'abcdef');
});

test('two hundred builds: each is there, and the last page opens', async ({ studio, page }) => {
  const ids = await earlierBuilds(
    page,
    Array.from({ length: 200 }, (_, i) => build(`Build ${i + 1}`, 1)),
  );
  await studio.open();
  await openShelf(studio);
  let pages = 1;
  await studio.zone('lib:page:next');
  while (!(await zone(studio, 'lib:page:next')).disabled) {
    await studio.click('lib:page:next');
    pages++;
  }
  const shown = await cards(studio);
  expect(shown.at(-1)).toBe(ids[0]);
  expect(pages).toBeGreaterThan(10);
  await studio.click(`lib:open:${ids[0]}`);
  await onPlate(studio, 'Build 1');
});

test('a build that a newer studio saved is kept, and can be downloaded as it is', async ({ studio, page }) => {
  const [castle] = await earlierBuilds(page, [CASTLE, HOUSE]);
  // A later version of the studio, or another program, has written it.
  await page.goto('./');
  await page.evaluate(async (id) => {
    const { openStore } = await import('./src/library-idb.js');
    const store = await openStore(),
      record = await store.get('meta', `project:${id}`);
    record.doc = { ...record.doc, version: 10, later: 'more' };
    await store.batch([{ put: 'meta', value: record }]);
  }, castle);
  await studio.open();
  const before = await everything(page);
  await openShelf(studio);
  await studio.click(`lib:open:${castle}`);
  const file = await download(studio, () => studio.click(`lib:file:${castle}`));
  expect(JSON.parse(file.bytes)).toEqual({ ...CASTLE, version: 10, later: 'more' });
  expect((await studio.diag()).project).toEqual(HOUSE);
  expect(recordOf(await everything(page), castle)).toEqual(recordOf(before, castle));
});

test('what was hidden in one build is not hidden in the next', async ({ studio, page }) => {
  const { castle } = await twoBuilds(studio, page);
  await studio.press('w');
  await studio.clickWorld(-12, 3, -13);
  await studio.until((d) => d.sel.length === 1, 'a piece to be selected');
  await studio.press('ControlOrMeta+k');
  await page.keyboard.type('Hide Selection');
  await page.keyboard.press('Enter');
  await studio.until((d) => d.visOff === 1, 'the piece to be hidden');
  await openShelf(studio);
  await studio.click(`lib:open:${castle}`);
  await onPlate(studio, 'Castle');
  expect((await studio.diag()).visOff).toBe(0);
});

test('a new build is there at once in My builds, under its name and with its pieces', async ({ studio, page }) => {
  await twoBuilds(studio, page);
  await openShelf(studio, 'new');
  await studio.click('starter:tower');
  await onPlate(studio, 'Colour Tower');
  expect(namesIn(await everything(page))).toEqual(['Castle', 'Colour Tower', 'House']);
  await studio.click(`color:${COLOR.coral}`);
  await openShelf(studio);
  await studio.zone('lib:open:plate');
  await says(studio, '109 pieces');
});
