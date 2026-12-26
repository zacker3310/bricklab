// The studio and its project library, as a person meets them: what opens, where an edit goes, and that no build is lost
// when the library is slow, refused or out of reach, when the device is full, with two tabs and with the studio before
// this one. The decisions themselves have their tests in tests/keep.test.js. The contract is .buildloop/spec/cad-17.md,
// and the numbers are those of its acceptance list.
import { Studio, STORAGE, shape } from './support/studio.js';
import { test, expect, says, written, download, chooseFile, placeBrick, brickAt } from './support/files.js';
import { seedSavedText, fillDeviceStorage, openMyBuilds } from './support/files.js';
import { library, named, keptTexts, refuseLibrary, hangLibrary, slowLibrary } from './support/library.js';
import { letLibraryOpen, holdLibrary, watchLines, twoStudios } from './support/library.js';
import { dataOf, textOf } from '../tests/fixtures/index.js';

const HOUSE = dataOf('plain-v1.bricklab');
const OTHER_TAB = ' (from another tab)',
  EARLIER = ' (from an earlier version)';
const NOT_OPENED = 'A saved build could not be opened here. It is kept in your library, unchanged.',
  NOT_READ = 'A saved build could not be read. Its text is kept on this device.',
  NOT_OVER = 'Not saving over a build that could not be read',
  FAILED = 'Save failed. Export your work.',
  FULL = 'Device storage is full. Export your project to keep it.';
const COMMAND = 'Download the build that could not be opened';

const mirror = (page) => page.evaluate((key) => localStorage.getItem(key), STORAGE);
// Waits until the library has the build that is on the plate.
const inLibrary = (studio) =>
  expect
    .poll(async () => {
      const { project, library: report } = await studio.diag();
      const { projects } = await library(studio.page);
      const has = JSON.stringify(projects.find(({ id }) => id === report.project)?.doc) === JSON.stringify(project);
      return `${report.state}, ${has ? 'and has it' : 'and has it not'}`;
    }, 'the library to have what is on the plate')
    .toBe('ready, and has it');
const ready = (studio) => studio.until((d) => d.library.state === 'ready', 'the library to be ready');
// Another tab of the same browser.
async function secondTab(page) {
  const studio = new Studio(await page.context().newPage());
  await studio.open();
  return studio;
}

test('1: a build of 0.12 becomes the first project, and the old key keeps its text to the letter', async ({
  studio,
  page,
}) => {
  const text = JSON.stringify(HOUSE);
  await seedSavedText(page, text);
  await studio.open();
  expect((await studio.diag()).project).toEqual(HOUSE);
  await inLibrary(studio);
  const { projects, current } = await library(page);
  expect(projects.map(({ name, doc }) => [name, JSON.stringify(doc)])).toEqual([[HOUSE.name, text]]);
  expect(current).toBe(projects[0].id);
  expect(await mirror(page)).toBe(text);
});

test('2: an edit is on this device at once and in the library soon after, and a reload finds one project', async ({
  studio,
  page,
}) => {
  await studio.open();
  expect(await library(page)).toEqual({ projects: [], current: null });
  await placeBrick(studio, 0, 0);
  await studio.autosaved();
  await says(studio, 'Saved on this device');
  await inLibrary(studio);
  await placeBrick(studio, 0, 4);
  await inLibrary(studio);
  const { project } = await studio.diag();
  await studio.reload();
  expect((await studio.diag()).project).toEqual(project);
  await ready(studio);
  await inLibrary(studio);
  expect((await library(page)).projects).toHaveLength(1);
});

test('3: a page closed in the middle of a save comes back with the edit, and the library gets it then', async ({
  studio,
  page,
  context,
}) => {
  await studio.open();
  await placeBrick(studio, 0, 0);
  await inLibrary(studio);
  const release = await holdLibrary(context);
  await placeBrick(studio, 0, 4);
  await studio.autosaved();
  const { project } = await studio.diag();
  await page.close();
  await release();
  const next = new Studio(await context.newPage());
  await next.open();
  expect((await next.diag()).project).toEqual(project);
  await inLibrary(next);
  expect((await library(next.page)).projects).toHaveLength(1);
});

test('4: where the browser refuses a database the build is saved and restored as before', async ({ studio, page }) => {
  await refuseLibrary(page);
  await studio.open();
  expect((await studio.diag()).library).toEqual({
    state: 'unavailable',
    project: null,
    saves: 0,
    failures: 0,
    kept: 0,
  });
  await placeBrick(studio, 0, 0);
  await studio.autosaved();
  await says(studio, 'Saved on this device');
  await studio.reload();
  expect((await studio.bricks()).map(shape)).toEqual([brickAt(0, 0)]);
  await says(studio, 'Welcome back. Your build is right here.');
  expect((await studio.diag()).library.state).toBe('unavailable');
});

test('5: where the database never answers, a saved build is there and an empty plate opens after two seconds', async ({
  studio,
  page,
}) => {
  await hangLibrary(page);
  await studio.open();
  expect((await studio.diag()).library.state).toBe('unavailable');
  expect((await studio.diag()).pieces).toBe(0);
  await placeBrick(studio, 0, 0);
  await studio.autosaved();
  await studio.reload();
  expect((await studio.bricks()).map(shape)).toEqual([brickAt(0, 0)]);
  await studio.until((d) => d.library.state === 'unavailable', 'the studio to do without the library');
  await placeBrick(studio, 0, 4);
  await studio.autosaved();
});

test('5b: while a slow database is still opening, the saved build is on the plate and can be built on', async ({
  studio,
  page,
}) => {
  await slowLibrary(page, { ms: 1500, until: true });
  await studio.open({ project: HOUSE });
  const early = await studio.diag();
  expect(early.library.state).toBe('opening');
  expect(early.project).toEqual(HOUSE);
  await placeBrick(studio, 6, 8);
  await studio.autosaved();
  await letLibraryOpen(page);
  await ready(studio);
  await inLibrary(studio);
  expect((await library(page)).projects).toHaveLength(1);
});

test('6: 0.12.0 opens what this studio saved, and what is built there comes back as a project of its own', async ({
  page,
}) => {
  const server = await twoStudios();
  try {
    const open = async (old) => {
      server.serveOld(old);
      const studio = new Studio(page);
      await page.goto(`${server.url}?renderer=webgl`);
      await studio.ready();
      return studio;
    };
    const studio = await open(false);
    await placeBrick(studio, 0, 0);
    await placeBrick(studio, 0, 4);
    await inLibrary(studio);
    const { project: before } = await studio.diag();

    const old = await open(true);
    expect((await old.diag()).library, 'this is 0.12.0').toBe(undefined);
    expect((await old.diag()).project).toEqual(before);
    await placeBrick(old, 0, 8);
    await old.autosaved();
    const { project: there } = await old.diag();

    const back = await open(false);
    expect((await back.diag()).project.bricks).toEqual(there.bricks);
    // The plate has the project's name. The text of 0.12 is kept as it was written, with the name it had there.
    await back.until((d) => d.project.name === before.name + EARLIER, 'the build to have the name of its project');
    const projects = await named(page);
    expect(projects.map(([name, doc]) => [name, doc.bricks])).toEqual([
      [before.name, before.bricks],
      [before.name + EARLIER, there.bricks],
    ]);
    // Going there and back once more, only to look, changes nothing.
    await open(true);
    await ready(await open(false));
    expect(await named(page)).toEqual(projects);
    expect(server.wrong).toEqual([]);
  } finally {
    await server.close();
  }
});

test('7: a build of a later version is kept in the library as it is', async ({ studio, page }) => {
  const text = textOf('refused-unknown-version.bricklab');
  await seedSavedText(page, text);
  await studio.open();
  expect((await studio.diag()).pieces).toBe(0);
  await says(studio, NOT_OPENED);
  await placeBrick(studio, 0, 0);
  await inLibrary(studio);
  const { projects } = await library(page);
  expect(projects.map(({ doc }) => doc)).toContainEqual(JSON.parse(text));
  expect(projects).toHaveLength(2);
  expect((await studio.diag()).library.kept).toBe(0);
});

test('7: a damaged text is kept as text, and the palette has a command to download it', async ({ studio, page }) => {
  const text = textOf('refused-not-json.bricklab');
  await seedSavedText(page, text);
  await studio.open();
  await says(studio, NOT_READ);
  await placeBrick(studio, 0, 0);
  await says(studio, 'Saved on this device');
  expect(await keptTexts(page)).toEqual([text]);
  expect((await studio.diag()).library.kept).toBe(1);
  await studio.press('ControlOrMeta+k');
  await page.keyboard.type('damaged');
  await expect(page.getByText(COMMAND)).toBeVisible();
  const file = await download(studio, () => page.keyboard.press('Enter'));
  expect(file.name).toBe('bricklab-kept.txt');
  expect(file.bytes.toString('utf8')).toBe(text);
});

test('7: beside a build that cannot be opened the current project of the library opens', async ({ studio, page }) => {
  await studio.open();
  await placeBrick(studio, 0, 0);
  await inLibrary(studio);
  const { project, library: report } = await studio.diag();
  for (const [file, message, projects] of [
    ['refused-not-json.bricklab', NOT_READ, 1],
    ['refused-unknown-version.bricklab', NOT_OPENED, 2],
  ]) {
    const text = textOf(file);
    await page.evaluate(([key, text]) => localStorage.setItem(key, text), [STORAGE, text]);
    await studio.reload();
    await says(studio, message);
    expect((await studio.diag()).project).toEqual(project);
    const found = await library(page);
    expect(found.projects).toHaveLength(projects);
    expect(found.current).toBe(report.project);
    expect(await mirror(page)).toBe(text);
  }
});

test('7: a damaged text that turns up while the studio is open is kept, and the palette has the command from then on', async ({
  studio,
  page,
}) => {
  const text = textOf('refused-not-json.bricklab');
  await studio.open();
  await page.evaluate(([key, text]) => localStorage.setItem(key, text), [STORAGE, text]);
  await placeBrick(studio, 0, 0);
  await says(studio, NOT_READ);
  expect(await keptTexts(page)).toEqual([text]);
  await studio.press('ControlOrMeta+k');
  await page.keyboard.type('damaged');
  await expect(page.getByText(COMMAND)).toBeVisible();
});

test('7: a damaged text too long to be copied stays, and what is built beside it is there on every visit', async ({
  studio,
  page,
}) => {
  await page.addInitScript((key) => {
    if (sessionStorage.getItem('e2e.savedText')) return;
    sessionStorage.setItem('e2e.savedText', '1');
    localStorage.setItem(key, 'junk '.repeat(800_000));
  }, STORAGE);
  await studio.open();
  await says(studio, `${NOT_OVER}. Export what you build here.`);
  for (const z of [0, 4]) {
    await placeBrick(studio, 0, z);
    await says(studio, 'Saved in your library');
    await inLibrary(studio);
    const { project } = await studio.diag();
    await studio.reload();
    expect((await studio.diag()).project).toEqual(project);
    expect((await library(page)).projects).toHaveLength(1);
    expect((await mirror(page)).length).toBe(4_000_000);
  }
});

test('an empty text in the old key is nothing saved, and nothing is said of it', async ({ studio, page }) => {
  await seedSavedText(page, '');
  await studio.open();
  await says(studio, 'Make yourself at home. Add your first brick.');
  expect((await studio.diag()).library.kept).toBe(0);
  await placeBrick(studio, 0, 0);
  await studio.autosaved();
  expect(await keptTexts(page)).toEqual([]);
});

test('two things to say at the start are said one after the other, and each is seen', async ({ studio, page }) => {
  await seedSavedText(page, textOf('refused-not-json.bricklab'));
  const other = await page.context().newPage();
  await other.goto('./src/model.js');
  await other.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const request = indexedDB.open('bricklab', 99);
        request.onsuccess = () => resolve(request.result.close());
        request.onerror = () => reject(request.error);
      }),
  );
  await other.close();
  await studio.open();
  const LATER = 'A newer version of Bricklab made the projects in this browser. They are safe. Reload to update.';
  await expect.poll(() => written(studio), { timeout: 20_000 }).toEqual(expect.arrayContaining([LATER, NOT_READ]));
});

test('7: with nothing kept the palette has no such command', async ({ studio, page }) => {
  await studio.open();
  await studio.press('ControlOrMeta+k');
  await page.keyboard.type('Download');
  await expect(page.getByText('Download project')).toBeVisible();
  await expect(page.getByText(COMMAND)).toHaveCount(0);
});

test('7: where nothing can keep a damaged text it is not written over, and the studio says so', async ({
  studio,
  page,
}) => {
  const text = textOf('refused-not-json.bricklab');
  await refuseLibrary(page);
  await seedSavedText(page, text);
  await fillDeviceStorage(page);
  await studio.open();
  await says(studio, `${NOT_OVER}. Export what you build here.`);
  await placeBrick(studio, 0, 0);
  await says(studio, NOT_OVER);
  expect(await written(studio)).not.toContain('Saved on this device');
  await studio.reload();
  expect(await mirror(page)).toBe(text);
  expect(await written(studio)).not.toContain('Saved on this device');
});

test('8: two tabs build on one project, and neither loses its build', async ({ studio, page }) => {
  await studio.open({ project: HOUSE });
  await inLibrary(studio);
  const second = await secondTab(page);
  await ready(second);
  await placeBrick(studio, 6, 8);
  await inLibrary(studio);
  await placeBrick(second, 6, 11);
  await inLibrary(second);
  await placeBrick(studio, 6, 14);
  await inLibrary(studio);
  await placeBrick(second, 6, 17);
  await inLibrary(second);
  const one = (await studio.diag()).project,
    two = (await second.diag()).project;
  expect(new Map(await named(page))).toEqual(
    new Map([
      [HOUSE.name, one],
      [HOUSE.name + OTHER_TAB, two],
    ]),
  );
  expect((await library(page)).projects, 'no third project').toHaveLength(2);
  expect(second.unexpectedProblems()).toEqual([]);
  await second.page.close();
  await studio.reload();
  expect((await studio.diag()).project).toEqual(two);
});

test('8: a tab nobody touched is closed last, and the build of the other opens', async ({ studio, page }) => {
  await studio.open({ project: HOUSE });
  await inLibrary(studio);
  const second = await secondTab(page);
  await ready(second);
  await placeBrick(second, 6, 8);
  await inLibrary(second);
  const { project } = await second.diag();
  await second.page.close();
  await studio.reload();
  expect((await studio.diag()).project).toEqual(project);
  expect((await library(page)).projects).toHaveLength(1);
});

test('8b: two tabs opened at the same moment on a build of 0.12 make one project of it', async ({ page, context }) => {
  await page.goto('./src/model.js');
  await page.evaluate(([key, text]) => localStorage.setItem(key, text), [STORAGE, JSON.stringify(HOUSE)]);
  const tabs = [new Studio(await context.newPage()), new Studio(await context.newPage())];
  await Promise.all(tabs.map((tab) => tab.open()));
  for (const tab of tabs) await inLibrary(tab);
  expect(await named(page)).toEqual([[HOUSE.name, HOUSE]]);
});

test('9: where only the library has room it has the build, the studio says so, and a reload brings it back', async ({
  studio,
  page,
}) => {
  await fillDeviceStorage(page, { holding: HOUSE });
  await studio.open();
  await placeBrick(studio, 6, 8);
  await says(studio, 'Saved in your library');
  await inLibrary(studio);
  const { project } = await studio.diag();
  expect(JSON.parse(await mirror(page))).toEqual(HOUSE);
  await studio.reload();
  expect((await studio.diag()).project).toEqual(project);
  await says(studio, 'Welcome back. Your build is right here.');
});

test('9: that this device had no room is seen, also where the library has the build before the next frame', async ({
  studio,
  page,
}) => {
  await studio.open({ project: HOUSE });
  await placeBrick(studio, 6, 8);
  await studio.click('undo');
  await studio.autosaved();
  await inLibrary(studio);
  const { saves } = (await studio.diag()).library;
  // This device is full from here on, and no frame is drawn until the library has the brick that Redo brings back.
  await page.evaluate(() => {
    for (let size = 2 ** 24, kept = 0; size >= 1; size /= 2) {
      try {
        localStorage.setItem(`e2e.ballast.${kept}`, 'x'.repeat(size));
        kept++;
      } catch {
        // This much no longer fits. Half of it may.
      }
    }
    const { requestAnimationFrame } = window,
      waiting = [];
    window.requestAnimationFrame = (draw) => waiting.push(draw);
    window.e2eDrawAgain = () => {
      window.requestAnimationFrame = requestAnimationFrame;
      for (const draw of waiting) requestAnimationFrame(draw);
    };
  });
  await page.keyboard.press('ControlOrMeta+Shift+z');
  await expect.poll(async () => (await studio.diag()).library.saves, 'the library to have the brick').toBe(saves + 1);
  await page.evaluate(() => window.e2eDrawAgain());
  await says(studio, 'Saved in your library');
  expect(await written(studio)).toContain(FAILED);
});

test('9: a starter opened on a full device is there on the next visit, and the build before it is in the library', async ({
  studio,
  page,
}) => {
  await fillDeviceStorage(page, { holding: HOUSE });
  await studio.open();
  await inLibrary(studio);
  await openMyBuilds(studio);
  await studio.click('starter:tower');
  await studio.until((d) => d.modal === null, 'the starter to open');
  await placeBrick(studio, -14, 8);
  await says(studio, 'Saved in your library');
  await inLibrary(studio);
  const { project: tower } = await studio.diag();
  for (let visit = 0; visit < 2; visit++) {
    await studio.reload();
    await inLibrary(studio);
    expect((await studio.diag()).project).toEqual(tower);
    await says(studio, 'Welcome back. Your build is right here.');
  }
  expect(new Map(await named(page))).toEqual(
    new Map([
      [HOUSE.name, HOUSE],
      [tower.name, tower],
    ]),
  );
  expect((await library(page)).projects).toHaveLength(2);
});

test('9: where the library has made good for a full device and then hangs, the studio says that nothing is saved', async ({
  studio,
  page,
  context,
}) => {
  await fillDeviceStorage(page, { holding: HOUSE });
  await studio.open();
  await placeBrick(studio, 6, 8);
  await says(studio, 'Saved in your library');
  await inLibrary(studio);
  const release = await holdLibrary(context);
  await page.bringToFront();
  const shown = await watchLines(page);
  await placeBrick(studio, 6, 11);
  await expect.poll(shown, { timeout: 20_000 }).toEqual(expect.arrayContaining([FAILED, FULL]));
  await release();
  await inLibrary(studio);
});

test('without a library the build on the plate is saved, however many were opened before it', async ({
  studio,
  page,
}) => {
  await refuseLibrary(page);
  await studio.open();
  // Two of these fill the storage of a page.
  for (const n of [1, 2, 3, 4]) {
    const buffer = Buffer.from(JSON.stringify({ ...HOUSE, name: `Big ${n}`, notes: String(n).repeat(1_900_000) }));
    await chooseFile(studio, { name: 'big.bricklab', mimeType: 'application/json', buffer });
    await studio.until((d) => d.project.name === `Big ${n}`, 'the file to open');
    await studio.autosaved();
  }
  await placeBrick(studio, 6, 8);
  await studio.autosaved();
  const { project } = await studio.diag();
  expect(await written(studio)).not.toContain(FAILED);
  await studio.reload();
  expect((await studio.diag()).project).toEqual(project);
});

test('without a library a changed setting is saved, though the builds that wait take up all the room', async ({
  studio,
  page,
}) => {
  await refuseLibrary(page);
  await studio.open();
  for (const n of [1, 2]) {
    const buffer = Buffer.from(JSON.stringify({ ...HOUSE, name: `Big ${n}`, notes: String(n).repeat(1_000_000) }));
    await chooseFile(studio, { name: 'big.bricklab', mimeType: 'application/json', buffer });
    await studio.until((d) => d.project.name === `Big ${n}`, 'the file to open');
    await studio.autosaved();
  }
  expect((await keptTexts(page)).map((text) => JSON.parse(text).name)).toEqual(['Big 1']);
  await page.evaluate(() => {
    localStorage.removeItem('bricklab.settings.v1');
    for (let size = 4_000_000; size >= 1; size = Math.floor(size / 2))
      for (;;)
        try {
          localStorage.setItem('e2e.filler', (localStorage.getItem('e2e.filler') ?? '') + 'x'.repeat(size));
        } catch {
          break;
        }
  });
  const before = await mirror(page);
  await studio.click('sound');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('bricklab.settings.v1'))).toContain('"sound":false');
  expect(await keptTexts(page)).toEqual([]);
  expect(await mirror(page)).toBe(before);
});

test('opening a starter leaves the build that was there in the library, and Undo brings it back', async ({
  studio,
  page,
}) => {
  await studio.open({ project: HOUSE });
  await placeBrick(studio, 6, 8);
  const { project: house } = await studio.diag();
  await openMyBuilds(studio);
  await studio.click('starter:tower');
  await studio.until((d) => d.modal === null, 'the starter to open');
  await inLibrary(studio);
  const { project: tower } = await studio.diag();
  expect(new Map(await named(page))).toEqual(
    new Map([
      [house.name, house],
      [tower.name, tower],
    ]),
  );
  await studio.click('undo');
  await studio.until((d) => d.project.name === house.name, 'Undo to bring the house back');
  await inLibrary(studio);
  expect((await library(page)).projects).toHaveLength(2);
});

test('opening the Concorde leaves the build that was there in the library', async ({ studio, page }) => {
  await studio.open({ project: HOUSE });
  await inLibrary(studio);
  await openMyBuilds(studio);
  await studio.click('marquee:concorde');
  await studio.until((d) => d.modal === null, 'the Concorde to open');
  await inLibrary(studio);
  const { project: concorde } = await studio.diag();
  expect(concorde.name).not.toBe(HOUSE.name);
  expect(new Map(await named(page))).toEqual(
    new Map([
      [HOUSE.name, HOUSE],
      [concorde.name, concorde],
    ]),
  );
});

test('opening a file leaves the build that was there in the library', async ({ studio, page }) => {
  await studio.open({ project: HOUSE });
  await inLibrary(studio);
  const fence = dataOf('pattern-v2.bricklab');
  const buffer = Buffer.from(JSON.stringify(fence));
  await chooseFile(studio, { name: 'fence.bricklab', mimeType: 'application/json', buffer });
  await studio.until((d) => d.project.name === fence.name, 'the file to open');
  await inLibrary(studio);
  expect(new Map(await named(page))).toEqual(
    new Map([
      [HOUSE.name, HOUSE],
      [fence.name, fence],
    ]),
  );
});

test('an edit is saved where the scene fails to follow it', async ({ studio, page }) => {
  // The scene's own listener throws on the first change. Everything that listens after it hears nothing.
  await page.route('**/src/scene.js', async (route) => {
    const body = await (await route.fetch()).text();
    const line = 'model.onChange(() => this.sync());';
    expect(body).toContain(line);
    const broken = "model.onChange(() => { throw new Error('the scene fell over'); });";
    await route.fulfill({ contentType: 'text/javascript', body: body.replace(line, broken) });
  });
  studio.allowErrors(/the scene fell over/);
  await studio.open();
  await studio.clickWorld(2, 0, 1);
  await studio.until((d) => d.pieces === 1, 'the brick to be placed');
  await studio.autosaved();
  await inLibrary(studio);
});

test('what was put aside while the library was out of reach is there on the next visit', async ({
  studio,
  page,
  context,
}) => {
  await studio.open({ project: HOUSE });
  await inLibrary(studio);
  const release = await holdLibrary(context);
  await placeBrick(studio, 6, 8);
  const { project: house } = await studio.diag();
  await openMyBuilds(studio);
  await studio.click('starter:tower');
  await studio.until((d) => d.modal === null, 'the starter to open');
  await studio.autosaved();
  const { project: tower } = await studio.diag();
  await page.close();
  await release();
  const next = new Studio(await context.newPage());
  await next.open();
  expect((await next.diag()).project).toEqual(tower);
  await inLibrary(next);
  await expect.poll(() => keptTexts(next.page)).toEqual([]);
  expect(new Map(await named(next.page))).toEqual(
    new Map([
      [house.name, house],
      [tower.name, tower],
    ]),
  );
});

test('an empty build in the old key is no project', async ({ studio, page }) => {
  await studio.open({ project: { ...HOUSE, bricks: [] } });
  await ready(studio);
  expect((await library(page)).projects).toEqual([]);
  expect(await keptTexts(page)).toEqual([]);
});

test('a studio that is slow to start has its library all the same', async ({ studio, page }) => {
  // The page is busy for three seconds as soon as the library has been asked for, as it is on a machine that has to
  // draw without a graphics card. The browser cannot tell it anything in that time.
  await page.addInitScript(() => {
    const { open } = IDBFactory.prototype;
    IDBFactory.prototype.open = function (...args) {
      const request = open.apply(this, args);
      queueMicrotask(() => {
        for (const from = performance.now(); performance.now() - from < 3000;);
      });
      return request;
    };
  });
  await studio.open({ project: HOUSE });
  await ready(studio);
  await inLibrary(studio);
});

test('a library deleted from outside while the studio is open has the build again after the next edit', async ({
  studio,
  page,
  context,
}) => {
  await studio.open({ project: HOUSE });
  await inLibrary(studio);
  const other = await context.newPage();
  await other.goto('./src/model.js');
  await other.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const request = indexedDB.deleteDatabase('bricklab');
        request.onsuccess = resolve;
        request.onerror = request.onblocked = () => reject(new Error('not deleted'));
      }),
  );
  await placeBrick(studio, 6, 8);
  await studio.autosaved();
  await inLibrary(studio);
  await says(studio, 'This build was deleted from your library. It is saved there again, as a new one.');
  const { project } = await studio.diag();
  expect(await named(page)).toEqual([[HOUSE.name, project]]);
  await studio.reload();
  expect((await studio.diag()).project).toEqual(project);
});

test('a library that takes no more saves is said once, and the copy on this device goes on', async ({
  studio,
  page,
}) => {
  await studio.open({ project: HOUSE });
  await inLibrary(studio);
  // Storing its picture saves the build first. At the moment of an edit that would be a second refusal for one brick.
  await studio.until((d) => d.pictures.stored === 1, 'the picture of the build to be stored');
  await page.evaluate(() => {
    IDBObjectStore.prototype.put = () => {
      throw new DOMException('Not now.', 'UnknownError');
    };
  });
  const places = [
    [6, 8],
    [6, 11],
    [6, 14],
  ];
  for (const [at, [x, z]] of places.entries()) {
    await placeBrick(studio, x, z);
    await studio.until(({ library: { failures } }) => failures === at + 1, 'the library to have refused the save');
  }
  await says(studio, 'Your library cannot be saved to. Only the copy on this device is being kept.');
  expect((await studio.diag()).library.state).toBe('unavailable');
  await studio.autosaved();
  const { project } = await studio.diag();
  // On the next visit the library works again, and is given what it missed.
  await studio.reload();
  expect((await studio.diag()).project).toEqual(project);
  await inLibrary(studio);
  expect((await library(page)).projects).toHaveLength(1);
});

test('a build that only the library has is there on the next visit, and the studio says welcome back', async ({
  studio,
  page,
}) => {
  await studio.open({ project: HOUSE });
  await placeBrick(studio, 6, 8);
  await inLibrary(studio);
  const { project } = await studio.diag();
  await page.evaluate((key) => localStorage.removeItem(key), STORAGE);
  await studio.reload();
  expect((await studio.diag()).project).toEqual(project);
  await says(studio, 'Welcome back. Your build is right here.');
  await says(studio, 'Restored on this device');
  expect((await studio.diag()).history).toEqual({ undo: 0, redo: 0 });
});
