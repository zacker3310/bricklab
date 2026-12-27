// A library that is slow but works, and one that a second tab holds up, on a device that may have no room besides. No build
// is lost, and nobody is told of a loss that is none.
import { test, expect, says, written, placeBrick } from './support/files.js';

const FULL = 'Device storage is full. Export your project to keep it.',
  IN_LIBRARY = 'Saved in your library';
// Every write to the library takes this long, and is then done. With `full` this device has no room for a build.
const slow = (page, { full = false } = {}) =>
  page.addInitScript((full) => {
    const { setItem } = Storage.prototype;
    Storage.prototype.setItem = function (key, value) {
      if (full && /project|kept|library/.test(key)) throw new DOMException('full', 'QuotaExceededError');
      return setItem.call(this, key, value);
    };
    window.hold = 0;
    window.writes = 0;
    IDBTransaction.prototype.commit = function () {};
    const { transaction } = IDBDatabase.prototype;
    IDBDatabase.prototype.transaction = function (stores, mode, ...rest) {
      const real = transaction.call(this, stores, mode, ...rest);
      if (mode !== 'readwrite') return real;
      window.writes++;
      const until = performance.now() + window.hold,
        store = real.objectStore([].concat(stores)[0]),
        stay = () => {
          if (performance.now() < until) store.count().addEventListener('success', stay);
        };
      stay();
      return real;
    };
  }, full);
const hold = (page, ms) => page.evaluate((ms) => (window.hold = ms), ms);
const current = (page) =>
  page.evaluate(
    () =>
      new Promise((resolve) => {
        indexedDB.open('bricklab').onsuccess = ({ target: { result: db } }) => {
          db.transaction('meta').objectStore('meta').get('current').onsuccess = (e) =>
            resolve(e.target.result?.project);
        };
      }),
  );
const lose = (page) =>
  page.evaluate(() => {
    window.beforeLoss = true;
    document.querySelector('#world').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext();
  });
const isNew = (page) => expect.poll(() => page.evaluate(() => !window.beforeLoss), { timeout: 20_000 }).toBe(true);

for (const [ms, told] of [
  [2500, false],
  [6500, true],
])
  test(`a full device with a library that takes ${ms} ms for a save ${told ? 'warns, and takes it back' : 'raises no alarm'}`, async ({
    studio,
    page,
  }) => {
    studio.allowErrors(/./);
    await slow(page, { full: true });
    await studio.open();
    await hold(page, ms);
    await placeBrick(studio, 0, 0);
    if (told) await says(studio, FULL);
    await expect.poll(() => written(studio), { timeout: 15_000 }).toContain(IN_LIBRARY);
    if (!told) expect(await written(studio)).not.toContain(FULL);
    expect((await studio.diag()).library.saves).toBeGreaterThan(0);
    // Which build is on the plate is a write of its own.
    await expect.poll(() => current(page), { timeout: 15_000 }).toBeTruthy();
    await page.reload();
    await studio.ready();
    expect((await studio.diag()).pieces).toBe(1);
  });

for (const full of [false, true])
  test(`a screen that goes during a save to the library loses nothing${full ? ', also on a full device' : ''}`, async ({
    studio,
    page,
  }) => {
    studio.allowErrors(/./);
    await slow(page, { full });
    await studio.open();
    await placeBrick(studio, 0, 0);
    await expect.poll(async () => (await studio.diag()).library.saves).toBeGreaterThan(0);
    await hold(page, 3000);
    const before = await page.evaluate(() => window.writes);
    await placeBrick(studio, 6, 0);
    const { project } = await studio.diag();
    await expect.poll(() => page.evaluate(() => window.writes)).toBeGreaterThan(before);
    await lose(page);
    await isNew(page);
    await studio.ready();
    expect((await studio.diag()).project).toEqual(project);
    await says(studio, /as it was/);
  });

// The second tab is a real one, with the database open and no ear for whoever wants it changed.
for (const how of ['an older version of the database', 'a write that does not end'])
  test(`a second tab that holds up the library with ${how} costs no build`, async ({ studio, page, context }) => {
    studio.allowErrors(/./);
    const other = await context.newPage();
    // A page of the same address with nothing of the studio in it.
    await other.goto('./builds/blank.jpg');
    if (how.startsWith('an older'))
      await other.evaluate(
        () =>
          new Promise((resolve, reject) => {
            // The database goes while this tab has it open: whoever opens it next has to wait.
            const request = indexedDB.open('bricklab', 1);
            request.onupgradeneeded = () => request.result.createObjectStore('projects', { keyPath: 'id' });
            request.onerror = reject;
            request.onsuccess = () => {
              window.held = request.result;
              indexedDB.deleteDatabase('bricklab');
              setTimeout(resolve, 200);
            };
          }),
      );
    await studio.open();
    if (how.startsWith('a write'))
      await other.evaluate(
        () =>
          new Promise((resolve) => {
            const request = indexedDB.open('bricklab');
            request.onsuccess = () => {
              const tx = request.result.transaction(['projects'], 'readwrite'),
                stay = () => (tx.objectStore('projects').count().onsuccess = stay);
              window.held = request.result;
              stay();
              resolve();
            };
          }),
      );
    await placeBrick(studio, 0, 0);
    await studio.autosaved();
    expect((await studio.diag()).library.state).toBe(how.startsWith('an older') ? 'unavailable' : 'ready');
    const { project } = await studio.diag();
    await page.reload();
    await studio.ready();
    expect((await studio.diag()).project.bricks).toEqual(project.bricks);
    // Once the other tab has gone the library has it too.
    await other.close();
    await page.reload();
    await studio.ready();
    await expect.poll(async () => (await studio.diag()).library, { timeout: 15_000 }).toMatchObject({ state: 'ready' });
    expect((await studio.diag()).project.bricks).toEqual(project.bricks);
    expect(await written(studio)).not.toContain(FULL);
  });
