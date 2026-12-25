// The project library on real IndexedDB. Its logic has its own tests in tests/library.test.js, against a store that
// lives in memory; these prove that the IndexedDB store keeps the same promises and that the browser keeps the data.
//
// The page is the studio's own, so the origin and its storage are the real ones, but the studio's script is not run in
// it: nothing here needs the renderer, and a storage test should not wait for it. The modules are imported into the
// page and driven there, which the other browser tests never do, because the thing under test is a storage module
// that has no interface yet.
import { test, expect } from './support/studio.js';

// Opens the studio's page without the studio, with the modules under test and a few helpers on `window.kit`.
async function openPage(page) {
  await page.route('**/src/main.js', (route) => route.fulfill({ contentType: 'text/javascript', body: '' }));
  await page.goto('./');
  await page.evaluate(install);
}
async function reloadPage(page) {
  await page.reload();
  await page.evaluate(install);
}
// Runs in the page.
async function install() {
  const { Library, LibraryError, memoryStore } = await import('./src/library.js');
  const { openStore } = await import('./src/library-idb.js');
  const STORES = ['projects', 'versions', 'trash', 'meta'];
  // A small build. Only its name and its number of pieces matter to the library.
  const build = (name, pieces = 2, extra = {}) => ({
    format: 'bricklab',
    version: 1,
    name,
    bricks: Array.from({ length: pieces }, (_, i) => ({
      id: `brick-${i}`,
      part: 'b24',
      x: 0,
      y: i * 3,
      z: 0,
      r: 0,
      color: '#f4c747',
    })),
    ...extra,
  });
  // A value as something that compares and can cross back to the test: a picture becomes its type and its bytes.
  const plain = async (value) => {
    if (value instanceof Blob) return { blob: value.type, bytes: [...new Uint8Array(await value.arrayBuffer())] };
    if (Array.isArray(value)) return Promise.all(value.map(plain));
    if (value === null || typeof value !== 'object') return value;
    const out = {};
    for (const [key, inner] of Object.entries(value)) out[key] = await plain(inner);
    return out;
  };
  // Everything a store holds, each kind of record sorted by id.
  const dump = async (store) => {
    const out = {};
    for (const name of STORES) out[name] = (await plain(await store.all(name))).sort((a, b) => (a.id < b.id ? -1 : 1));
    return out;
  };
  // What a call came to: its value, or how it was refused.
  const outcome = async (call) => {
    try {
      return { value: await plain(await call()) };
    } catch (err) {
      return {
        refused: err instanceof LibraryError ? err.code : `${err?.name}: ${err?.message}`,
        cause: err?.cause?.name ?? null,
      };
    }
  };
  // A library whose clock and ids are counted out, so that two of them can be told the same things.
  const library = (store, prefix = 'id', at = 1000) => {
    let time = at,
      n = 0;
    return new Library(store, { now: () => (time += 10), id: () => `${prefix}-${++n}` });
  };
  // Text that does not compress, so that a build takes the room it looks to take.
  const noise = (length) => {
    const bytes = new Uint8Array(length);
    for (let at = 0; at < length; at += 65536) crypto.getRandomValues(bytes.subarray(at, at + 65536));
    return Array.from(bytes, (byte) => String.fromCharCode(33 + (byte % 90))).join('');
  };
  // Fills what is left of the device, down to the last few bytes. It answers how the last write was refused, or null
  // where nothing was.
  const fillUp = async (store) => {
    let refused = null;
    for (let size = 150_000; size >= 1; size = Math.floor(size / 2)) {
      refused = null;
      for (let i = 0; i < 60 && !refused; i++)
        refused = await store.batch([{ put: 'meta', value: { id: `filler:${size}:${i}`, padding: noise(size) } }]).then(
          () => null,
          (err) => err.name,
        );
      if (!refused) return null;
    }
    return refused;
  };
  // Asks again for as long as the device says there is no room, for half a minute at most: the room that was given up
  // is back when the browser says so.
  const onceThereIsRoom = async (call) => {
    const end = Date.now() + 30_000;
    let last;
    do last = await outcome(call);
    while (last.cause === 'QuotaExceededError' && Date.now() < end);
    return last;
  };
  // What a store holds that has lost its other half: a project or a version without its doc, a doc or a version
  // without its owner, a project whose doc has another number of pieces than it says.
  const torn = async (store) => {
    const { projects, trash, versions, meta } = await dump(store);
    const docs = new Map(meta.filter((row) => 'doc' in row).map((row) => [row.id, row.doc.bricks.length]));
    const owners = [...projects, ...trash.map((entry) => entry.project)],
      ids = owners.map((project) => project.id),
      found = [];
    for (const { id, pieces } of owners)
      if (docs.get(`project:${id}`) !== pieces) found.push(`project ${id}: ${docs.get(`project:${id}`)} of ${pieces}`);
    for (const { id, project } of versions)
      if (!docs.has(`doc:${id}`) || !ids.includes(project)) found.push(`version ${id} of ${project}`);
    if (docs.size !== owners.length + versions.length) found.push(`${docs.size} docs`);
    return found;
  };
  Object.assign((window.kit = {}), { Library, LibraryError, memoryStore, openStore, build, plain, dump, outcome });
  Object.assign(window.kit, { library, noise, fillUp, onceThereIsRoom, torn });
}

test('a library kept in IndexedDB is the same library after a reload', async ({ studio: { page } }) => {
  await openPage(page);
  const before = await page.evaluate(async () => {
    const { openStore, build, plain, dump, library } = window.kit;
    const store = await openStore(),
      lib = library(store, 'first');
    const house = await lib.create({ doc: build('House', 3, { camera: { fov: 38, target: [0, 1.5, 0] } }) }),
      barn = await lib.create({ doc: build('Barn', 1) }),
      doomed = await lib.create({ doc: build('Doomed', 2) });
    await lib.save(house.id, build('House', 5, { camera: { fov: 38, target: [0, 1.5, 0] } }));
    await lib.snapshot(house.id, { label: 'Before the roof', reason: 'manual' });
    await lib.snapshot(house.id, { reason: 'auto' });
    await lib.rename(barn.id, 'Red barn');
    await lib.setThumb(house.id, new Blob([Uint8Array.from({ length: 256 }, (_, i) => i)], { type: 'image/webp' }));
    await lib.duplicate(house.id);
    await lib.snapshot(doomed.id, { label: 'Last words' });
    await lib.remove(doomed.id);
    await lib.open(house.id);
    await lib.adoptLegacy(JSON.stringify(build('From the old key', 4)));
    await lib.noteLegacy('what the studio mirrored');
    return { held: await dump(store), list: await plain(await lib.list()), current: await lib.current() };
  });
  expect(before.list.map((p) => p.name)).toEqual(['From the old key', 'House copy', 'Red barn', 'House']);
  expect(before.held.trash.map((entry) => entry.project.name)).toEqual(['Doomed']);
  expect(before.held.versions).toHaveLength(3);

  await reloadPage(page);
  const after = await page.evaluate(async () => {
    const { openStore, build, plain, dump, outcome, library } = window.kit;
    // A new connection, a new library, and a clock that has gone back to where the first one started.
    const store = await openStore(),
      lib = library(store, 'second');
    const seen = { held: await dump(store), list: await plain(await lib.list()), current: await lib.current() };
    const house = seen.list.find((p) => p.name === 'House'),
      doomed = seen.held.trash[0].id;
    return {
      seen,
      trashed: await plain(await lib.trashed()),
      read: await plain(await lib.read(house.id)),
      currentAfterRead: await lib.current(),
      opened: await plain(await lib.open(house.id)),
      versions: await lib.versions(house.id),
      versionDocs: await Promise.all((await lib.versions(house.id)).map(async (v) => (await lib.version(v.id)).doc)),
      restored: await outcome(() => lib.restore(doomed)),
      restoredVersions: await lib.versions(doomed),
      mirroredAgain: await lib.adoptLegacy('what the studio mirrored'),
      savedLater: await lib.save(house.id, build('House', 6)),
      // Written over by the studio since, so finding it in the key again means an older version put it there.
      adoptedAgain: await lib.adoptLegacy(JSON.stringify(build('From the old key', 4))),
      newest: Math.max(...seen.list.map((p) => p.modified), ...seen.held.trash.map((entry) => entry.deleted)),
    };
  });
  expect(after.seen).toEqual(before);
  expect(after.opened.doc).toEqual(before.held.meta.find((row) => row.id === `project:${after.opened.id}`).doc);
  expect(after.opened.doc.bricks).toHaveLength(5);
  expect(after.trashed.map((p) => [p.name, p.pieces])).toEqual([['Doomed', 2]]);
  expect(after.read).toEqual(after.opened);
  expect(after.currentAfterRead).toBe(before.current);
  expect(after.opened.doc.camera).toEqual({ fov: 38, target: [0, 1.5, 0] });
  expect(after.opened.thumb).toEqual({ blob: 'image/webp', bytes: Array.from({ length: 256 }, (_, i) => i) });
  expect(after.versions.map((v) => [v.label, v.reason, v.pieces])).toEqual([
    [null, 'auto', 5],
    ['Before the roof', 'manual', 5],
  ]);
  // Both versions were taken of the build as it was last saved, and each has kept its own copy of it.
  expect(after.versionDocs).toEqual([after.opened.doc, after.opened.doc]);
  expect(after.versionDocs[0].bricks).toHaveLength(5);
  expect(after.restored.value.name).toBe('Doomed');
  expect(after.restoredVersions.map((v) => v.label)).toEqual(['Last words']);
  expect(after.adoptedAgain).toMatchObject({ status: 'adopted', migration: false });
  expect(after.mirroredAgain).toEqual({ status: 'seen' });
  // The second library's clock reads earlier than every time already stored, and the save is still the newest change.
  expect(after.savedLater.modified).toBeGreaterThan(after.newest);
});

test('a thumbnail is stored as a Blob and comes back with the same bytes', async ({ studio: { page } }) => {
  await openPage(page);
  // Larger than any buffer a browser would pass along in one piece, and no two neighbouring bytes alike.
  const bytes = Array.from({ length: 150_000 }, (_, i) => (i * 131 + (i >> 8)) % 256);
  const stored = await page.evaluate(async (bytes) => {
    const { openStore, build, library } = window.kit;
    const store = await openStore(),
      lib = library(store);
    const { id } = await lib.create({ doc: build('Pictured') });
    const set = await lib.setThumb(id, new Blob([Uint8Array.from(bytes)], { type: 'image/png' }));
    const record = await store.get('projects', id);
    return { id, isBlob: [set.thumb instanceof Blob, record.thumb instanceof Blob], type: record.thumb.type };
  }, bytes);
  expect(stored.isBlob).toEqual([true, true]);
  expect(stored.type).toBe('image/png');

  await reloadPage(page);
  const back = await page.evaluate(async (id) => {
    const { openStore, plain, library } = window.kit;
    const lib = library(await openStore());
    const [listed] = await lib.list(),
      copy = await lib.duplicate(id);
    return {
      isBlob: [listed.thumb instanceof Blob, copy.thumb instanceof Blob],
      size: listed.thumb.size,
      listed: await plain(listed.thumb),
      copied: await plain(copy.thumb),
      cleared: (await lib.setThumb(id, null)).thumb,
    };
  }, stored.id);
  expect(back.isBlob).toEqual([true, true]);
  expect(back.size).toBe(bytes.length);
  expect(back.listed).toEqual({ blob: 'image/png', bytes });
  expect(back.copied).toEqual({ blob: 'image/png', bytes });
  expect(back.cleared).toBeNull();
});

test('300 random calls leave IndexedDB holding exactly what the memory store holds', async ({ studio: { page } }) => {
  await openPage(page);
  const session = await page.evaluate(async (steps) => {
    const { memoryStore, openStore, build, dump, outcome, library } = window.kit;
    // Seeded, so a failure can be run again.
    let seed = 20261225;
    const rnd = (n) => {
      seed ^= seed << 13;
      seed >>>= 0;
      seed ^= seed >>> 17;
      seed ^= seed << 5;
      seed >>>= 0;
      return seed % n;
    };
    const pick = (list) => list[rnd(list.length)];
    const stores = { memory: memoryStore(), browser: await openStore() },
      libraries = { memory: library(stores.memory), browser: library(stores.browser) };
    const names = ['House', '  Two   words ', '', 'L'.repeat(120), '🏠 home', 'House copy'],
      texts = [JSON.stringify(build('Old key', 2)), JSON.stringify(build('Old key', 3)), '{ not json', null],
      ops =
        'create create save save save rename duplicate remove restore emptyTrash forget trashed read snapshot snapshot snapshot'
          .concat(' versions version setThumb open open adoptLegacy noteLegacy')
          .split(' ');
    const differences = [],
      counts = {};
    for (let step = 0; step < steps; step++) {
      // Both libraries are asked the same thing, chosen from what the one in memory holds.
      const live = (await libraries.memory.list()).map((p) => p.id),
        trashed = (await stores.memory.all('trash')).map((entry) => entry.id),
        versions = (await stores.memory.all('versions')).map((v) => v.id),
        some = (...pools) => (rnd(10) === 0 || !pools.flat().length ? 'ghost' : pick(pools.flat()));
      const op = pick(ops),
        id = some(live, live, trashed),
        versionId = some(versions),
        doc = build(pick(names), rnd(5), rnd(3) ? {} : { extra: { n: rnd(100), list: [1, [2, { three: null }]] } }),
        name = pick(names),
        given = rnd(2) ? { name } : {},
        label = rnd(4) ? null : name,
        reason = pick(['auto', 'opened']),
        text = pick(texts),
        olderThan = rnd(3) ? 1000 + rnd(step * 10 + 1) : Infinity,
        picture = rnd(4) ? Uint8Array.from({ length: 1 + rnd(40) }, () => rnd(256)) : null;
      const call = {
        create: (lib) => lib.create({ doc, ...given }),
        save: (lib) => lib.save(id, doc),
        rename: (lib) => lib.rename(id, name),
        duplicate: (lib) => lib.duplicate(id),
        remove: (lib) => lib.remove(id),
        restore: (lib) => lib.restore(id),
        emptyTrash: (lib) => lib.emptyTrash({ olderThan }),
        forget: (lib) => lib.forget(id),
        trashed: (lib) => lib.trashed(),
        read: (lib) => lib.read(id),
        snapshot: (lib) => lib.snapshot(id, { label, reason }),
        versions: (lib) => lib.versions(id),
        version: (lib) => lib.version(versionId),
        setThumb: (lib) => lib.setThumb(id, picture && new Blob([picture], { type: 'image/png' })),
        open: (lib) => lib.open(id),
        adoptLegacy: (lib) => lib.adoptLegacy(text),
        noteLegacy: (lib) => lib.noteLegacy(text),
      }[op];
      const inMemory = await outcome(() => call(libraries.memory)),
        inBrowser = await outcome(() => call(libraries.browser));
      if (JSON.stringify(inMemory) !== JSON.stringify(inBrowser)) differences.push({ step, op, inMemory, inBrowser });
      const kind = inMemory.refused ? `${op} refused` : op;
      counts[kind] = (counts[kind] ?? 0) + 1;
    }
    return {
      differences: differences.slice(0, 3),
      counts,
      memory: await dump(stores.memory),
      browser: await dump(stores.browser),
    };
  }, 300);
  expect(session.differences).toEqual([]);
  expect(session.browser).toEqual(session.memory);
  // The session is only worth something if it did everything, and was refused in every way, at least once.
  for (const op of [
    ...['create', 'save', 'rename', 'duplicate', 'remove', 'restore', 'emptyTrash', 'snapshot', 'versions', 'version'],
    ...[
      'forget',
      'trashed',
      'read',
      'forget refused',
      'setThumb',
      'open',
      'adoptLegacy',
      'noteLegacy',
      'save refused',
      'rename refused',
      'create refused',
    ],
  ])
    expect(session.counts[op] ?? 0, `${op} happened`).toBeGreaterThan(0);
  expect(session.memory.projects.length).toBeGreaterThan(3);
  expect(session.memory.versions.length).toBeGreaterThan(3);
});

test('a batch that fails in the middle leaves nothing of itself behind', async ({ studio: { page } }) => {
  await openPage(page);
  const result = await page.evaluate(async () => {
    const { openStore, build, dump, outcome, library } = window.kit;
    const store = await openStore(),
      lib = library(store);
    const kept = await lib.create({ doc: build('Kept', 2) });
    await lib.open(kept.id);
    const before = await dump(store);
    const first = { put: 'projects', value: { id: 'first', n: 1 } },
      last = { put: 'meta', value: { id: 'last' } };
    const attempts = {
      'a value that cannot be copied': [first, { put: 'versions', value: { id: 'v', callback: () => {} } }, last],
      'a record without an id': [first, { delete: 'projects', key: kept.id }, { put: 'trash', value: { n: 1 } }, last],
      'a key that is not a key': [first, { delete: 'projects', key: { not: 'a key' } }, last],
      'a store that does not exist': [first, { put: 'no such store', value: { id: 'x' } }, last],
      'a step that is neither a put nor a delete': [first, { neither: true }, last],
    };
    const outcomes = {};
    for (const [what, ops] of Object.entries(attempts)) {
      outcomes[what] = await outcome(() => store.batch(ops));
      outcomes[what].unchanged = JSON.stringify(await dump(store)) === JSON.stringify(before);
    }
    // The same through the library: a doc that cannot be stored, in a batch with the clock.
    const unsaved = await outcome(() => lib.save(kept.id, { ...build('Broken', 9), callback: () => {} })),
      uncreated = await outcome(() => lib.create({ doc: { ...build('Broken', 9), callback: () => {} } }));
    const after = await dump(store);
    // And the store is not left unusable.
    const saved = await outcome(() => lib.save(kept.id, build('Kept', 3)));
    return { before, after, outcomes, unsaved, uncreated, saved };
  });
  expect(Object.keys(result.outcomes)).toHaveLength(5);
  for (const [what, outcome] of Object.entries(result.outcomes)) {
    expect(outcome.refused, what).toBeTruthy();
    expect(outcome.unchanged, `${what} left nothing behind`).toBe(true);
  }
  expect(result.outcomes['a value that cannot be copied'].refused).toContain('DataCloneError');
  expect(result.unsaved).toEqual({ refused: 'storage', cause: 'DataCloneError' });
  expect(result.uncreated).toEqual({ refused: 'storage', cause: 'DataCloneError' });
  expect(result.after).toEqual(result.before);
  expect(result.saved.value.pieces).toBe(3);
});

test('a batch is one readwrite transaction over the stores it names, and settles on its complete', async ({
  studio: { page },
}) => {
  await openPage(page);
  const seen = await page.evaluate(async () => {
    const { openStore, build, library } = window.kit;
    // Watch every transaction the store asks for: what it covers, how many requests are made in it, how many of those
    // have succeeded, and whether it has completed.
    const asked = [],
      entries = new Map(),
      realTransaction = IDBDatabase.prototype.transaction,
      realRequests = { put: IDBObjectStore.prototype.put, delete: IDBObjectStore.prototype.delete };
    IDBDatabase.prototype.transaction = function (names, mode, ...rest) {
      const transaction = realTransaction.call(this, names, mode, ...rest),
        entry = {
          names: [].concat(names).sort(),
          mode,
          requests: 0,
          committedAt: null,
          succeeded: 0,
          completed: false,
        },
        realCommit = transaction.commit;
      transaction.commit = function () {
        entry.committedAt = entry.requests;
        realCommit.call(this);
      };
      transaction.addEventListener('complete', () => (entry.completed = true));
      entries.set(transaction, entry);
      asked.push(entry);
      return transaction;
    };
    for (const [method, real] of Object.entries(realRequests))
      IDBObjectStore.prototype[method] = function (...args) {
        const request = real.apply(this, args),
          entry = entries.get(this.transaction);
        entry.requests++;
        request.addEventListener('success', () => entry.succeeded++);
        return request;
      };
    // The readwrite transactions asked for since the last look, as they stand at this moment: a batch that settled on
    // its last request would be caught here with `completed` still false.
    const sinceLast = () =>
      asked
        .splice(0)
        .filter((entry) => entry.mode === 'readwrite')
        .map((entry) => ({ ...entry }));
    const store = await openStore(),
      lib = library(store);
    const a = await lib.create({ doc: build('A') });
    const created = sinceLast();
    await lib.open(a.id);
    sinceLast();
    await lib.snapshot(a.id);
    const versioned = sinceLast();
    await lib.remove(a.id);
    const removed = sinceLast();
    const many = Array.from({ length: 200 }, (_, i) => ({ put: 'versions', value: { id: `v${i}`, n: i } }));
    await store.batch(many);
    const bulk = sinceLast();
    await store.batch([]);
    const empty = sinceLast();
    IDBDatabase.prototype.transaction = realTransaction;
    Object.assign(IDBObjectStore.prototype, realRequests);
    return { created, versioned, removed, bulk, empty, held: (await store.all('versions')).length };
  });
  // Each is committed by hand once its last request is made. A transaction left to commit by itself does so only when
  // the page has heard that request succeed, and a page that is going away never does.
  // A project is its summary and its doc, and the clock makes three.
  expect(seen.created).toEqual([
    { names: ['meta', 'projects'], mode: 'readwrite', requests: 3, committedAt: 3, succeeded: 3, completed: true },
  ]);
  // A version, its doc and the clock: two stores, and one transaction, so that neither is ever there without the other.
  expect(seen.versioned).toEqual([
    { names: ['meta', 'versions'], mode: 'readwrite', requests: 3, committedAt: 3, succeeded: 3, completed: true },
  ]);
  // To the trash, out of the library, no longer current, and the clock: four requests over three stores.
  expect(seen.removed).toEqual([
    {
      names: ['meta', 'projects', 'trash'],
      mode: 'readwrite',
      requests: 4,
      committedAt: 4,
      succeeded: 4,
      completed: true,
    },
  ]);
  expect(seen.bulk).toEqual([
    { names: ['versions'], mode: 'readwrite', requests: 200, committedAt: 200, succeeded: 200, completed: true },
  ]);
  expect(seen.empty).toEqual([]);
  // The version taken above, and the 200.
  expect(seen.held).toBe(201);
});

// Writes a record three times the room there is, with nothing of the library in the way, and says how that ended. It
// tells a browser that does not hold IndexedDB to its room, where the tests below have nothing to test, from a store
// that does not notice.
function overfill(page) {
  return page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('probe', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('records', { keyPath: 'id' });
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    return new Promise((resolve) => {
      const transaction = db.transaction('records', 'readwrite'),
        request = transaction.objectStore('records').put({ id: 'big', padding: 'p'.repeat(3_000_000) });
      let requestSucceeded = false;
      request.onsuccess = () => (requestSucceeded = true);
      transaction.oncomplete = () => resolve({ requestSucceeded, ended: 'complete' });
      transaction.onabort = () => resolve({ requestSucceeded, ended: `abort: ${transaction.error?.name}` });
    });
  });
}
test('a change the device has no room for is refused whole, though every request in it succeeded', async ({
  studio: { page },
}) => {
  await openPage(page);
  // Chromium holds a transaction to the room that is left only when it commits. The device is made small before the
  // page first uses IndexedDB: made small later, Chromium went on counting from the room it had found the first time.
  const client = await page.context().newCDPSession(page);
  await client.send('Storage.overrideQuotaForOrigin', { origin: new URL(page.url()).origin, quotaSize: 1_000_000 });
  const probe = await overfill(page);
  test.skip(probe.ended === 'complete', 'This browser did not hold IndexedDB to the room it was given.');
  // This is why a batch settles on `complete`: the request to store the record succeeds, and the record is not kept.
  expect(probe).toEqual({ requestSucceeded: true, ended: 'abort: QuotaExceededError' });

  const result = await page.evaluate(async () => {
    const { openStore, build, dump, outcome, library } = window.kit;
    const store = await openStore(),
      lib = library(store);
    const kept = await lib.create({ doc: build('Kept', 3) });
    await lib.open(kept.id);
    await lib.snapshot(kept.id, { label: 'Safe' });
    const view = async () => ({
      held: await dump(store),
      list: (await lib.list()).map((p) => [p.name, p.pieces]),
      current: await lib.current(),
    });
    const before = await view(),
      big = build('Too big', 4, { padding: 'b'.repeat(3_000_000) });
    const refused = {
      // One record that does not fit, in a batch with the clock.
      save: await outcome(() => lib.save(kept.id, big)),
      create: await outcome(() => lib.create({ doc: big })),
      // Four records in two stores: the project, which project is current, what has been adopted, and the clock.
      adopt: await outcome(() => lib.adoptLegacy(JSON.stringify(big))),
    };
    const after = await view();
    // The library carries on with what does fit.
    const saved = await outcome(() => lib.save(kept.id, build('Kept', 5)));
    await lib.remove(kept.id);
    return { id: kept.id, before, refused, after, saved, restored: (await lib.restore(kept.id)).pieces };
  });
  const noRoom = { refused: 'storage', cause: 'QuotaExceededError' };
  expect(result.refused).toEqual({ save: noRoom, create: noRoom, adopt: noRoom });
  expect(result.after).toEqual(result.before);
  expect(result.after.list).toEqual([['Kept', 3]]);
  expect(result.after.current).toBe(result.id);
  expect(result.saved.value.pieces).toBe(5);
  expect(result.restored).toBe(5);
});

test('a full device refuses even the few bytes of a move to the trash, and forgetting big builds still makes room', async ({
  studio: { page },
}) => {
  await openPage(page);
  // Made small before the page first uses IndexedDB, as above.
  const client = await page.context().newCDPSession(page);
  await client.send('Storage.overrideQuotaForOrigin', { origin: new URL(page.url()).origin, quotaSize: 2_000_000 });
  const probe = await overfill(page);
  test.skip(probe.ended === 'complete', 'This browser did not hold IndexedDB to the room it was given.');
  const result = await page.evaluate(async () => {
    const { openStore, build, plain, dump, outcome, library, noise, fillUp, onceThereIsRoom } = window.kit;
    const store = await openStore(),
      lib = library(store);
    const sized = (name, characters) => build(name, 1, { padding: noise(characters) });
    const live = await lib.create({ doc: sized('Live', 160_000) }),
      doomed = await lib.create({ doc: sized('Doomed', 300_000) }),
      trashed = await lib.create({ doc: sized('In the trash', 300_000) });
    await lib.setThumb(live.id, new Blob([noise(20_000)], { type: 'image/png' }));
    await lib.snapshot(doomed.id, { reason: 'opened' });
    await lib.open(doomed.id);
    await lib.remove(trashed.id);
    const full = await fillUp(store);
    if (!full) return { full };
    const before = JSON.stringify(await dump(store));
    // A move to the trash writes no build, only its record. There is no room for that either.
    const refused = {
      remove: await outcome(() => lib.remove(live.id)),
      rename: await outcome(() => lib.rename(live.id, 'Renamed')),
      restore: await outcome(() => lib.restore(trashed.id)),
      setThumb: await outcome(() => lib.setThumb(live.id, null)),
    };
    const unchanged = JSON.stringify(await dump(store)) === before;
    // Reading needs no room.
    const read = (await lib.read(live.id)).doc.padding.length,
      seen = [(await lib.list()).map((p) => p.name), (await lib.trashed()).map((p) => p.name)];
    // Forgetting writes nothing, so it goes through while the device is full, and it is the way out.
    const forgotten = await outcome(() => lib.forget(doomed.id)),
      emptied = await outcome(() => lib.emptyTrash({ olderThan: Infinity }));
    const moved = await onceThereIsRoom(() => lib.remove(live.id));
    const held = await dump(store);
    return {
      ...{ full, refused, unchanged, read, seen, forgotten, emptied, moved },
      trashed: (await plain(await lib.trashed())).map((p) => [p.name, p.thumb.bytes.length]),
      left: [held.projects, held.versions].map((rows) => rows.length),
      docs: held.meta.filter((row) => 'doc' in row).map((row) => row.id),
      doc: `project:${live.id}`,
    };
  });
  const noRoom = { refused: 'storage', cause: 'QuotaExceededError' };
  expect(result.full).toBe('QuotaExceededError');
  expect(result.refused).toEqual({ remove: noRoom, rename: noRoom, restore: noRoom, setThumb: noRoom });
  expect(result.unchanged).toBe(true);
  expect(result.read).toBe(160_000);
  expect(result.seen).toEqual([['Doomed', 'Live'], ['In the trash']]);
  expect(result.forgotten.refused).toBeUndefined();
  expect(result.emptied).toEqual({ value: 1 });
  expect(result.moved.refused).toBeUndefined();
  expect(result.trashed).toEqual([['Live', 20_000]]);
  expect(result.left).toEqual([0, 0]);
  expect(result.docs).toEqual([result.doc]);
});
// With a big build, a quarter of all the room. Chromium gives back the room of small ones only when it next tidies its
// files, so there one call promises nothing.
for (const call of ['forget', 'emptyTrash'])
  test(`on a full device ${call} of one big build makes the room for the next save`, async ({ studio: { page } }) => {
    await openPage(page);
    const client = await page.context().newCDPSession(page);
    await client.send('Storage.overrideQuotaForOrigin', { origin: new URL(page.url()).origin, quotaSize: 2_000_000 });
    const probe = await overfill(page);
    test.skip(probe.ended === 'complete', 'This browser did not hold IndexedDB to the room it was given.');
    const result = await page.evaluate(async (call) => {
      const { openStore, build, outcome, library, noise, fillUp, onceThereIsRoom } = window.kit;
      const store = await openStore(),
        lib = library(store);
      const kept = await lib.create({ doc: build('Kept', 1) }),
        big = await lib.create({ doc: build('Big', 1, { padding: noise(500_000) }) });
      if (call === 'emptyTrash') await lib.remove(big.id);
      const full = await fillUp(store);
      const save = () => outcome(() => lib.save(kept.id, build('Kept', 9)));
      const refused = await save();
      const made = await outcome(() =>
        call === 'forget' ? lib.forget(big.id) : lib.emptyTrash({ olderThan: Infinity }),
      );
      await onceThereIsRoom(save);
      return { full, refused, made: made.refused ?? 'done', pieces: (await lib.read(kept.id)).doc.bricks.length };
    }, call);
    expect(result).toEqual({
      full: 'QuotaExceededError',
      refused: { refused: 'storage', cause: 'QuotaExceededError' },
      made: 'done',
      pieces: 9,
    });
  });

test('a connection lets go when another asks for a newer version, and says so on its next call', async ({
  studio: { page },
}) => {
  await openPage(page);
  const result = await page.evaluate(async () => {
    const { openStore, build, outcome, library } = window.kit;
    const store = await openStore('upgraded'),
      lib = library(store);
    const { id } = await lib.create({ doc: build('Made by the older tab', 2) });
    // What a newer version of the studio would do in another tab: ask for version 2.
    const events = [];
    const upgraded = await new Promise((resolve, reject) => {
      const request = indexedDB.open('upgraded', 2);
      // Blocked means the older connection is still open, and it will stay open: there is nothing to wait for.
      request.onblocked = () => {
        events.push('blocked');
        resolve(null);
      };
      request.onupgradeneeded = (event) => {
        events.push(`upgrade from ${event.oldVersion}`);
        request.result.createObjectStore('something new');
      };
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
    });
    if (!upgraded) return { events };
    const kept = await new Promise((resolve, reject) => {
      const request = upgraded.transaction('projects').objectStore('projects').get(id);
      request.onsuccess = () => resolve(request.result.name);
      request.onerror = () => reject(request.error);
    });
    const stores = [...upgraded.objectStoreNames].sort();
    upgraded.close();
    return {
      events,
      kept,
      stores,
      // The older tab's store is closed: its calls reject, and through the library they say why.
      raw: await outcome(() => store.all('projects')),
      listed: await outcome(() => lib.list()),
      saved: await outcome(() => lib.save(id, build('Written after the upgrade', 3))),
      // The older code cannot open a database a newer version has made.
      reopened: await outcome(() => openStore('upgraded')),
    };
  });
  expect(result.events).toEqual(['upgrade from 1']);
  expect(result.kept).toBe('Made by the older tab');
  expect(result.stores).toEqual(['meta', 'projects', 'something new', 'trash', 'versions']);
  expect(result.raw.refused).toContain('InvalidStateError');
  expect(result.listed).toEqual({ refused: 'storage', cause: 'InvalidStateError' });
  expect(result.saved).toEqual({ refused: 'storage', cause: 'InvalidStateError' });
  expect(result.reopened).toEqual({ refused: 'storage', cause: 'VersionError' });
});

test('a library a newer version of the studio has upgraded says so, and is not touched', async ({
  studio: { page },
}) => {
  // What is left after the studio is rolled back. The projects are there and this version cannot open them, so the
  // user has to be told that and not handed an empty library.
  await openPage(page);
  const result = await page.evaluate(async () => {
    const { LibraryError, openStore, build, library } = window.kit;
    const open = (version) =>
      new Promise((resolve, reject) => {
        const request = indexedDB.open('newer', version);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    await library(await openStore('newer')).create({ doc: build('Still here') });
    (await open(2)).close();
    // Whether the failure is reported once, by the promise, or also bubbles up to the window as it does in Firefox.
    const real = IDBFactory.prototype.open;
    let cancelled = null;
    IDBFactory.prototype.open = function (...args) {
      const request = real.apply(this, args);
      queueMicrotask(() => request.addEventListener('error', (event) => (cancelled = event.defaultPrevented)));
      return request;
    };
    const refusal = await openStore('newer').then(
      () => null,
      (err) => ({
        isLibraryError: err instanceof LibraryError,
        code: err.code,
        message: err.message,
        cause: err.cause.name,
      }),
    );
    IDBFactory.prototype.open = real;
    const db = await open(undefined);
    const kept = await new Promise((resolve) => {
      const request = db.transaction('projects').objectStore('projects').getAll();
      request.onsuccess = () => resolve(request.result.map((p) => p.name));
    });
    return { refusal, cancelled, kept, version: db.version };
  });
  expect(result.refusal).toEqual({
    isLibraryError: true,
    code: 'storage',
    message: expect.stringMatching(/newer version of Bricklab.*Reload/),
    cause: 'VersionError',
  });
  expect(result.cancelled).toBe(true);
  expect(result.kept).toEqual(['Still here']);
  expect(result.version).toBe(2);
});

test('a read that fails inside IndexedDB is a storage error, and the next call still answers', async ({
  studio: { page },
}) => {
  await openPage(page);
  const result = await page.evaluate(async () => {
    const { openStore, build, outcome, library } = window.kit;
    const store = await openStore(),
      lib = library(store);
    const { id } = await lib.create({ doc: build('Readable') });
    // A browser cannot be made to fail a read, so one that failed is stood in for the next request.
    const failNext = (method) => {
      const real = IDBObjectStore.prototype[method];
      IDBObjectStore.prototype[method] = function () {
        IDBObjectStore.prototype[method] = real;
        const request = new EventTarget();
        request.error = new DOMException('Internal error.', 'UnknownError');
        setTimeout(() => request.onerror?.(new Event('error')));
        return request;
      };
    };
    failNext('get');
    const opened = await outcome(() => lib.open(id));
    failNext('getAll');
    const listed = await outcome(() => lib.list());
    return { opened, listed, after: (await lib.list()).map((p) => p.name), again: (await lib.open(id)).name };
  });
  const failed = { refused: 'storage', cause: 'UnknownError' };
  expect(result).toEqual({ opened: failed, listed: failed, after: ['Readable'], again: 'Readable' });
});

test('a connection the browser itself closed is opened again for the next call', async ({ studio: { page } }) => {
  await openPage(page);
  const result = await page.evaluate(async () => {
    const { openStore, build, outcome, library } = window.kit;
    // Chromium closes a connection when a write finds the disk full to the last byte, and says so with `close`. A test
    // cannot fill the disk, so both are done by hand, to the connection the store holds.
    const connections = [],
      real = IDBFactory.prototype.open;
    IDBFactory.prototype.open = function (...asked) {
      const request = real.apply(this, asked);
      request.addEventListener('success', () => connections.push(request.result));
      return request;
    };
    const lib = library(await openStore());
    const { id } = await lib.create({ doc: build('Kept', 3) });
    const drop = () => {
      connections.at(-1).close();
      connections.at(-1).dispatchEvent(new Event('close'));
    };
    drop();
    const read = await outcome(() => lib.read(id));
    // While it cannot be opened again the calls are refused, and it is tried again for each.
    drop();
    const again = IDBFactory.prototype.open;
    IDBFactory.prototype.open = () => {
      throw new DOMException('Not now.', 'UnknownError');
    };
    const refused = [await outcome(() => lib.list()), await outcome(() => lib.forget(id))].map((o) => o.refused);
    IDBFactory.prototype.open = again;
    const saved = await outcome(() => lib.save(id, build('Kept', 4)));
    return { pieces: read.value?.pieces, refused, saved: saved.value?.pieces, opened: connections.length };
  });
  expect(result).toEqual({ pieces: 3, refused: ['storage', 'storage'], saved: 4, opened: 3 });
});

test('a call under way when the browser closes the connection is refused, and the next one is answered', async ({
  studio: { page },
}) => {
  await openPage(page);
  const result = await page.evaluate(async () => {
    const { openStore, build, outcome, library } = window.kit;
    const lib = library(await openStore());
    const { id } = await lib.create({ doc: build('Kept', 3) });
    // Chromium can close a connection and tell what was under way on it nothing at all: neither how it ended nor that
    // it was abandoned. Seen with its own "Force close" in a queue of saves. Here it is done by hand to the next
    // transaction of the kind asked for, and `lost` is told the connection.
    const real = IDBDatabase.prototype.transaction;
    const silence = (mode) =>
      new Promise((lost) => {
        IDBDatabase.prototype.transaction = function (...asked) {
          const transaction = real.apply(this, asked);
          if (asked[1] !== mode) return transaction;
          IDBDatabase.prototype.transaction = real;
          const hush = (event) => event.stopImmediatePropagation();
          for (const name of ['complete', 'abort', 'error', 'success']) transaction.addEventListener(name, hush, true);
          if (mode === 'readwrite') transaction.commit = () => transaction.abort();
          setTimeout(() => lost(this));
          return transaction;
        };
      });
    const during = async (mode, call) => {
      const under = silence(mode),
        answer = outcome(call),
        connection = await under;
      connection.close();
      connection.dispatchEvent(new Event('close'));
      return Promise.race([answer, new Promise((resolve) => setTimeout(() => resolve('never answered'), 3000))]);
    };
    const saved = await during('readwrite', () => lib.save(id, build('Kept', 4)));
    if (saved === 'never answered') return { saved };
    const listed = await during('readonly', () => lib.list());
    if (listed === 'never answered') return { saved, listed };
    return { saved, listed, after: (await lib.read(id)).pieces, again: (await lib.save(id, build('Kept', 5))).pieces };
  });
  const lost = { refused: 'storage', cause: 'AbortError' };
  expect(result).toEqual({ saved: lost, listed: lost, after: 3, again: 5 });
});

// Ways a browser says no to IndexedDB, each put in place before the page's own scripts run.
const REFUSALS = {
  // Two tabs could then cross and lose a build between them, so it is no better than having no storage.
  'has no Web Locks': () => Object.defineProperty(Navigator.prototype, 'locks', { value: undefined }),
  'has no IndexedDB': () => Object.defineProperty(window, 'indexedDB', { value: undefined }),
  'throws when IndexedDB is asked for': () =>
    Object.defineProperty(window, 'indexedDB', {
      get() {
        throw new DOMException('The operation is insecure.', 'SecurityError');
      },
    }),
  'throws from indexedDB.open': () => {
    IDBFactory.prototype.open = () => {
      throw new DOMException('The operation is insecure.', 'SecurityError');
    };
  },
  // Private windows of some browsers hand back a request that then fails.
  'fails the request to open': () => {
    IDBFactory.prototype.open = () => {
      const request = new EventTarget();
      request.error = new DOMException('A mutation operation was attempted on a database.', 'InvalidStateError');
      setTimeout(() => request.onerror?.(new Event('error')));
      return request;
    };
  },
};
for (const [what, refuse] of Object.entries(REFUSALS))
  test(`a browser that ${what} gives a storage error, and the library still runs in memory`, async ({
    studio: { page },
  }) => {
    await page.addInitScript(refuse);
    await openPage(page);
    const result = await page.evaluate(async () => {
      const { LibraryError, memoryStore, openStore, build, plain, library } = window.kit;
      let refusal;
      try {
        await openStore();
      } catch (err) {
        refusal = {
          isLibraryError: err instanceof LibraryError,
          code: err.code,
          message: err.message,
          cause: !!err.cause,
        };
      }
      // What the studio does then: the same library on a store in memory, pictures included.
      const lib = library(memoryStore());
      const { id } = await lib.create({ doc: build('In memory', 3) });
      await lib.setThumb(id, new Blob([Uint8Array.of(1, 2, 3)], { type: 'image/png' }));
      return { refusal, list: await plain(await lib.list()) };
    });
    expect(result.refusal).toEqual({
      isLibraryError: true,
      code: 'storage',
      message: expect.stringMatching(/^Your projects cannot be kept in this browser's storage: /),
      cause: true,
    });
    expect(result.list).toEqual([
      expect.objectContaining({ name: 'In memory', pieces: 3, thumb: { blob: 'image/png', bytes: [1, 2, 3] } }),
    ]);
  });

test('an upgrade that fails is a storage error and leaves no half-made database', async ({ studio: { page } }) => {
  await openPage(page);
  const result = await page.evaluate(async () => {
    const { openStore, build, outcome, library } = window.kit;
    // What a browser does when it cannot finish making the database (a full disk, say): the upgrade is abandoned after
    // the store has asked for its object stores. The listener is added once the store has set its own, so it runs
    // last.
    const real = IDBFactory.prototype.open;
    const asked = [];
    IDBFactory.prototype.open = function (...args) {
      const request = real.apply(this, args);
      queueMicrotask(() =>
        request.addEventListener('upgradeneeded', () => {
          asked.push(...request.result.objectStoreNames);
          request.transaction.abort();
        }),
      );
      return request;
    };
    const failed = await outcome(() => openStore('half-made'));
    IDBFactory.prototype.open = real;
    const existing = (await indexedDB.databases()).map((db) => db.name);
    // The next start makes the whole database.
    const store = await openStore('half-made'),
      lib = library(store);
    await lib.create({ doc: build('After the failure') });
    return { asked, failed, existing, list: (await lib.list()).map((p) => p.name), trash: await store.all('trash') };
  });
  expect(result.asked).toEqual(['meta', 'projects', 'trash', 'versions']);
  expect(result.failed).toEqual({ refused: 'storage', cause: 'AbortError' });
  expect(result.existing).not.toContain('half-made');
  expect(result.list).toEqual(['After the failure']);
  expect(result.trash).toEqual([]);
});

test('an open that another tab blocks is refused, and the connection that arrives late is let go', async ({
  studio: { page },
}) => {
  await openPage(page);
  const result = await page.evaluate(async () => {
    const { openStore, outcome } = window.kit;
    // Version 1 can never really be blocked: there is no older version for another tab to hold open. The event is
    // sent by hand here, ahead of the real success, to try the handling a later version of the database will need.
    const real = IDBFactory.prototype.open;
    let late;
    IDBFactory.prototype.open = function (...args) {
      const request = real.apply(this, args);
      // In a microtask: after the store has set its own handlers, so that it hears the event and so that the listener
      // for the success runs after its own, and before the real success, which is a later task.
      late = new Promise((resolve) =>
        queueMicrotask(() => {
          request.addEventListener('success', () => resolve(request.result));
          request.dispatchEvent(new Event('blocked'));
        }),
      );
      return request;
    };
    const blocked = await outcome(() => openStore('blocked'));
    IDBFactory.prototype.open = real;
    const connection = await late;
    // A connection left open would be in the way of every later upgrade. This one must already be closed.
    let used;
    try {
      connection.transaction('projects');
      used = 'still open';
    } catch (err) {
      used = err.name;
    }
    // And nothing is in the way of opening the store again.
    const again = await outcome(async () => (await (await openStore('blocked')).all('projects')).length);
    return { blocked, used, again };
  });
  expect(result.blocked).toEqual({ refused: 'storage', cause: null });
  expect(result.used).toBe('InvalidStateError');
  expect(result.again).toEqual({ value: 0 });
});

test('something that cannot be an id finds no project, where IndexedDB itself would throw', async ({
  studio: { page },
}) => {
  await openPage(page);
  const result = await page.evaluate(async () => {
    const { openStore, build, dump, outcome, library } = window.kit;
    const store = await openStore(),
      lib = library(store);
    const { id } = await lib.create({ doc: build('Here') });
    const before = JSON.stringify(await dump(store));
    const notIds = { nothing: undefined, null: null, 'an object': {}, true: true, 'not a number': NaN, 'a number': 7 };
    const asked = {};
    for (const [what, notId] of Object.entries(notIds))
      asked[what] = {
        store: await outcome(() => store.get('projects', notId)),
        library: [
          await outcome(() => lib.open(notId)),
          await outcome(() => lib.save(notId, build('Lost'))),
          await outcome(() => lib.snapshot(notId)),
          await outcome(() => lib.version(notId)),
          await outcome(() => lib.restore(notId)),
          await outcome(() => lib.remove(notId)),
        ],
      };
    return { asked, unchanged: JSON.stringify(await dump(store)) === before, opened: (await lib.open(id)).name };
  });
  expect(Object.keys(result.asked)).toHaveLength(6);
  for (const [what, { store, library }] of Object.entries(result.asked)) {
    // A number is a key IndexedDB would take, and look under. The library takes none of them for an id.
    if (what !== 'a number') expect(store.refused, what).toContain('DataError');
    expect(library, what).toEqual(Array(6).fill({ refused: 'gone', cause: null }));
  }
  expect(result.unchanged).toBe(true);
  expect(result.opened).toBe('Here');
});

test('two tabs share one library: a project deleted in one is gone for the other', async ({ studio: { page } }) => {
  await openPage(page);
  const other = await page.context().newPage();
  await openPage(other);
  const made = await page.evaluate(async () => {
    const { openStore, build, library } = window.kit;
    window.lib = library(await openStore(), 'here');
    const project = await window.lib.create({ doc: build('Shared', 2) });
    await window.lib.open(project.id);
    return project;
  });
  const there = await other.evaluate(async (id) => {
    const { openStore, library } = window.kit;
    window.lib = library(await openStore(), 'there');
    const listed = (await window.lib.list()).map((p) => p.name),
      current = await window.lib.current();
    await window.lib.remove(id);
    return { listed, current };
  }, made.id);
  expect(there).toEqual({ listed: ['Shared'], current: made.id });
  const here = await page.evaluate(async (id) => {
    const { build, outcome } = window.kit;
    return {
      saved: await outcome(() => window.lib.save(id, build('Still editing', 9))),
      list: await window.lib.list(),
      current: await window.lib.current(),
    };
  }, made.id);
  expect(here).toEqual({ saved: { refused: 'gone', cause: null }, list: [], current: null });
  await other.evaluate((id) => window.lib.restore(id), made.id);
  const back = await page.evaluate(async (id) => {
    const { build } = window.kit;
    const saved = await window.lib.save(id, build('Welcome back', 4));
    return { name: saved.name, pieces: saved.pieces, current: await window.lib.current() };
  }, made.id);
  expect(back).toEqual({ name: 'Welcome back', pieces: 4, current: made.id });
  await other.close();
});

// Holds one tab in the middle of a call, between what it reads and what it writes, and has the other save.
for (const [what, call] of Object.entries({
  rename: (id) => window.lib.rename(id, 'Renamed there'),
  'a new picture': (id) => window.lib.setThumb(id, new Blob(['pixels'], { type: 'image/png' })),
  remove: (id) => window.lib.remove(id),
  'forgetting it': (id) => window.lib.forget(id),
}))
  test(`a save waits for ${what} in another tab, and neither writes over the other`, async ({ studio: { page } }) => {
    await openPage(page);
    const other = await page.context().newPage();
    await openPage(other);
    const id = await page.evaluate(async () => {
      const { openStore, build, library } = window.kit;
      window.lib = library(await openStore(), 'here');
      return (await window.lib.create({ doc: build('Shared', 1) })).id;
    });
    await other.evaluate(async () => {
      const { openStore, library } = window.kit;
      const store = await openStore();
      // Every read is answered once `letGo` is called, and not before.
      const held = new Promise((resolve) => (window.letGo = resolve));
      const reading = new Promise((resolve) => (window.reading = resolve));
      window.isReading = reading;
      window.lib = library(
        {
          ...store,
          get: async (...asked) => {
            const row = await store.get(...asked);
            window.reading();
            await held;
            return row;
          },
        },
        'there',
      );
    });
    // Started and left running, in the middle of its reads.
    await other.evaluate(`window.there = window.kit.outcome(() => (${call})(${JSON.stringify(id)})); window.isReading`);
    await page.evaluate((id) => {
      const { build, outcome } = window.kit;
      window.saveEnded = false;
      window.here = outcome(() => window.lib.save(id, build('Shared', 9))).finally(() => (window.saveEnded = true));
    }, id);
    // Without turns the save would be done by now or soon; with them it is seen waiting for its own.
    const standing = () =>
      page.evaluate(async () => {
        if (window.saveEnded) return 'saved';
        const { pending } = await navigator.locks.query();
        return pending.length ? 'waiting' : 'asking';
      });
    await expect.poll(standing).not.toBe('asking');
    expect(await standing()).toBe('waiting');
    await other.evaluate(() => window.letGo());
    const there = await other.evaluate(() => window.there),
      here = await page.evaluate(() => window.here);
    expect(there.refused).toBeUndefined();
    if (what === 'remove' || what === 'forgetting it') {
      expect(here).toEqual({ refused: 'gone', cause: null });
      expect(await page.evaluate(() => window.lib.list())).toEqual([]);
    } else {
      expect(here.value.pieces).toBe(9);
      const [kept] = await page.evaluate(async () => window.kit.plain(await window.lib.list()));
      expect(kept.pieces).toBe(9);
      expect(kept.thumb?.blob ?? null).toBe(what === 'rename' ? null : 'image/png');
    }
    await other.close();
  });

test('two tabs at work on the same builds leave every one whole', async ({ studio: { page } }) => {
  await openPage(page);
  const other = await page.context().newPage();
  await openPage(other);
  for (const [tab, prefix] of [
    [page, 'here'],
    [other, 'there'],
  ])
    await tab.evaluate(async (prefix) => {
      const { openStore, library } = window.kit;
      const store = (window.store = await openStore());
      // A wait between what a call reads and what it writes, or the two tabs would hardly ever meet there.
      const batch = async (ops) => {
        await new Promise((resolve) => setTimeout(resolve, 4));
        return store.batch(ops);
      };
      window.lib = library({ ...store, batch }, prefix);
    }, prefix);
  await page.evaluate(async () => {
    for (let i = 0; i < 4; i++) await window.lib.create({ doc: window.kit.build('Shared', i) });
  });
  const session = (seed) => {
    const { build, outcome } = window.kit;
    let s = seed;
    const rnd = (n) => (s = (s * 48271) % 2147483647) % n;
    const calls = [
      (id) => window.lib.save(id, build('Shared', rnd(30))),
      (id) => window.lib.rename(id, `Name ${rnd(9)}`),
      (id) => window.lib.setThumb(id, null),
      (id) => window.lib.snapshot(id, { reason: 'opened' }),
      (id) => window.lib.remove(id),
      (id) => window.lib.restore(id),
      (id) => window.lib.restore(id),
      (id) => window.lib.duplicate(id),
      () => window.lib.create({ doc: build('New', rnd(30)) }),
      (id) => (rnd(3) ? window.lib.read(id) : window.lib.forget(id)),
      () => (rnd(3) ? window.lib.list() : window.lib.emptyTrash({ olderThan: Infinity })),
    ];
    return Promise.all(
      Array.from({ length: 150 }, () => {
        const call = calls[rnd(calls.length)],
          id = `${rnd(2) ? 'here' : 'there'}-${1 + rnd(8)}`;
        return outcome(() => call(id));
      }),
    );
  };
  const outcomes = (await Promise.all([page.evaluate(session, 11), other.evaluate(session, 23)])).flat();
  const refused = new Set(outcomes.map((o) => o.refused).filter(Boolean));
  expect([...refused]).toEqual(['gone']);
  expect(outcomes.filter((o) => !o.refused).length).toBeGreaterThan(80);
  expect(await page.evaluate(() => window.kit.torn(window.store))).toEqual([]);
  await other.close();
});
test('an edit made as the page goes away is in its own project at the next start', async ({ studio: { page } }) => {
  // The studio saves on `pagehide`, and by then nothing that has to be waited for gets done: no library call, and no
  // note to go with the old key. This plays through what the spec asks of the wiring ("What the wiring must do").
  await openPage(page);
  const id = await page.evaluate(async () => {
    const { openStore, build, library } = window.kit;
    const lib = library(await openStore());
    const mine = await lib.create({ doc: build('Mine', 2) });
    await lib.open(mine.id);
    const text = JSON.stringify(build('Mine', 2));
    await lib.noteLegacy(text, () => localStorage.setItem('bricklab.project.v1', text));
    addEventListener('pagehide', () => {
      const last = JSON.stringify(build('Mine', 3));
      localStorage.setItem('bricklab.project.v1', last);
      localStorage.setItem('bricklab.project.leaving', JSON.stringify({ project: mine.id, text: last }));
    });
    return mine.id;
  });
  await reloadPage(page);
  const result = await page.evaluate(async () => {
    const { openStore, library } = window.kit;
    const lib = library(await openStore(), 'second');
    const seen = () => lib.list().then((list) => list.map((p) => [p.name, p.pieces]));
    const before = await seen(),
      key = localStorage.getItem('bricklab.project.v1'),
      leaving = JSON.parse(localStorage.getItem('bricklab.project.leaving'));
    if (leaving?.text === key) {
      await lib.save(leaving.project, JSON.parse(key));
      await lib.noteLegacy(key);
    }
    localStorage.removeItem('bricklab.project.leaving');
    return { before, status: await lib.adoptLegacy(key), after: await seen(), current: await lib.current() };
  });
  expect(result).toEqual({
    before: [['Mine', 2]],
    status: { status: 'seen' },
    after: [['Mine', 3]],
    current: id,
  });
});

test('a build of 10,000 pieces is saved, versioned, copied and read back whole', async ({ studio: { page } }) => {
  await openPage(page);
  const result = await page.evaluate(async () => {
    const { openStore, build, library } = window.kit;
    const lib = library(await openStore()),
      big = build('Big', 10_000),
      text = JSON.stringify(big);
    const start = performance.now();
    const made = await lib.create({ doc: big });
    for (let i = 0; i < 5; i++) await lib.save(made.id, big);
    const version = await lib.snapshot(made.id);
    const copy = await lib.duplicate(made.id);
    const list = await lib.list(),
      opened = await lib.open(made.id);
    const ms = Math.round(performance.now() - start);
    return {
      ms,
      characters: text.length,
      pieces: list.map((p) => p.pieces),
      same: [opened.doc, (await lib.version(version.id)).doc, (await lib.open(copy.id)).doc].map(
        (doc) => JSON.stringify(doc) === text,
      ),
    };
  });
  expect(result.pieces).toEqual([10_000, 10_000]);
  expect(result.same).toEqual([true, true, true]);
  // How long it took is written down, not judged: a test that fails on a slow machine says nothing about the store.
  test.info().annotations.push({
    type: '10,000 pieces in IndexedDB',
    description: `${result.characters} characters of JSON; 10 library calls in ${result.ms} ms`,
  });
  console.log(
    `10,000 pieces in IndexedDB: ${result.characters} characters of JSON, 10 library calls in ${result.ms} ms`,
  );
});
