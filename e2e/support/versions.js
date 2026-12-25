// Helpers for the tests of versions: versions of earlier visits, what the library holds of them, and a clock that a test
// can put on.
export const SHOTS = process.env.VERSIONS_SHOTS;

// Leaves versions of a build in the library as earlier visits would have, each { doc, label, reason, ago }, `ago` being
// minutes before now. The library's clock never goes back, so the oldest comes first, and all of them after the build
// itself (see earlierBuilds in shelf.js, which leaves a day). Answers their ids in that order.
export async function earlierVersions(page, id, versions) {
  const tab = await page.context().newPage();
  await tab.goto('./src/model.js');
  const ids = await tab.evaluate(
    async ([id, versions]) => {
      const { Library } = await import('./library.js'),
        { openStore } = await import('./library-idb.js');
      let ago;
      const library = new Library(await openStore(), { now: () => Date.now() - ago * 60_000 }),
        ids = [];
      for (const version of versions) {
        ({ ago } = version);
        const { doc, label = null, reason = 'auto' } = version;
        ids.push((await library.snapshot(id, { doc, label, reason })).id);
      }
      return ids;
    },
    [id, versions],
  );
  await tab.close();
  return ids;
}
// The versions of a build in what the library holds (see everything in shelf.js), newest first, each with its doc.
export const versionsIn = (held, id) =>
  held.versions
    .filter((version) => version.project === id)
    .sort((a, b) => b.time - a.time)
    .map((version) => ({ ...version, doc: held.meta.find((record) => record.id === `doc:${version.id}`).doc }));

// The device's clock can be put on from here on. Before the studio is opened.
export const clockToPutOn = (page) =>
  page.addInitScript(() => {
    const { now } = Date;
    window.e2eAhead = 0;
    Date.now = () => now.call(Date) + window.e2eAhead;
  });
export const putClockOn = (page, minutes) => page.evaluate((minutes) => (window.e2eAhead += minutes * 60_000), minutes);
// From here on the device has room for everything but a new version.
export const noRoomForVersions = (page) =>
  page.evaluate(() => {
    const { put } = IDBObjectStore.prototype;
    IDBObjectStore.prototype.put = function (...args) {
      if (this.name === 'versions') throw new DOMException('The disk is full.', 'QuotaExceededError');
      return put.apply(this, args);
    };
  });
