// Helpers for the tests of My builds and of the assistant's tools for it: builds of earlier visits, everything the library
// and the device hold, a device with no more room, and My builds under a mouse and under a finger.
import { expect } from './files.js';

export const CORAL = '#ef6454';
// A build of so many 2 x 4 bricks in a row, the last one in mid-air where `floating` is set.
export const build = (name, pieces, { floating = false } = {}) => ({
  format: 'bricklab',
  version: 1,
  name,
  bricks: Array.from({ length: pieces }, (_, i) => ({
    id: `p${i}`,
    part: 'b24',
    x: (i % 7) * 4 - 14,
    y: floating && i === pieces - 1 ? 9 : 0,
    z: Math.floor(i / 7) * 2 - 14,
    r: 0,
    color: CORAL,
  })),
});

// Leaves builds in the library as visits before this one did, the last one made and changed last, a day apart, and on the
// plate at the end. The studio is not open yet: this works in another tab, with the studio's own library.
export async function earlierBuilds(page, docs) {
  const tab = await page.context().newPage();
  await tab.goto('./src/model.js');
  const ids = await tab.evaluate(async (docs) => {
    const { Library } = await import('./library.js'),
      { openStore } = await import('./library-idb.js');
    let day = docs.length + 1;
    const library = new Library(await openStore(), { now: () => Date.now() - day * 86_400_000 }),
      ids = [];
    for (const doc of docs) {
      day--;
      ids.push((await library.create({ doc })).id);
    }
    await library.open(ids.at(-1));
    return ids;
  }, docs);
  await tab.close();
  return ids;
}

// Everything the library holds, record by record, and the build this device has at hand.
export const everything = (page) =>
  page.evaluate(async () => {
    const done = (request) =>
      new Promise((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    const db = await done(indexedDB.open('bricklab')),
      held = {};
    for (const name of ['projects', 'trash', 'meta', 'versions'])
      held[name] = await done(db.transaction(name).objectStore(name).getAll());
    db.close();
    held.device = { ...localStorage };
    return held;
  });
export const recordOf = (held, id) => [
  held.projects.find((project) => project.id === id),
  held.meta.find((record) => record.id === `project:${id}`),
];
export const namesIn = (held) => held.projects.map(({ name }) => name).sort();
export const trashedIn = (held) => held.trash.map(({ project }) => project.name).sort();

// From here on the browser has no room for anything new, until the second one is called. What only takes away goes through.
export const fillDisk = (page) =>
  page.evaluate(() => {
    const { put, add } = IDBObjectStore.prototype,
      full = () => {
        throw new DOMException('The disk is full.', 'QuotaExceededError');
      };
    Object.assign(IDBObjectStore.prototype, { put: full, add: full });
    window.e2eMakeRoom = () => Object.assign(IDBObjectStore.prototype, { put, add });
  });
export const makeRoom = (page) => page.evaluate(() => window.e2eMakeRoom());

// Presses a control as the person at this device does: with a finger where there is a touch screen, else with the mouse.
export async function press(studio, id) {
  const touch = await studio.page.evaluate(() => matchMedia('(pointer: coarse)').matches);
  return touch ? studio.tap(id) : studio.click(id);
}
export async function openShelf(studio, tab = 'builds') {
  if (await studio.hasZone('menu:toggle')) {
    await press(studio, 'menu:toggle');
    await press(studio, 'menu:projects');
  } else await press(studio, 'projects');
  await studio.until((d) => d.modal === 'projects', 'My builds to open');
  if (tab !== 'builds') await press(studio, `lib:tab:${tab}`);
  else await studio.until((d) => d.library.state !== 'opening', 'the library to have been asked');
}
export const zone = async (studio, id) => (await studio.diag()).zones.find((z) => z.id === id);
// What the cards on screen are for, in their order: the ids after lib:open: or lib:restore:.
export const cards = async (studio) =>
  (await studio.diag()).zones.filter(({ id }) => /^lib:(open|restore):/.test(id)).map(({ id }) => id.split(':')[2]);
export const until = (check, what) => expect.poll(check, { message: what });
