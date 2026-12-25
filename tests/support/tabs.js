// One browser and the tabs in it, for the tests of versions: the real Keeper on the real Library, over a store whose doors
// a test can hold shut, refuse with, or lose answers at. A small one of the kind tests/keep.test.js has for itself.
import { Library, memoryStore } from '../../dist/src/library.js';
import { Keeper } from '../../dist/src/keep.js';
import { Model } from '../../dist/src/model.js';

export const MINUTE = 60_000;
export const build = (name = 'House', pieces = 2, extra = {}) => ({
  format: 'bricklab',
  version: 1,
  name,
  bricks: Array.from({ length: pieces }, (_, i) => ({
    id: `${name}-${i}`,
    part: 'b24',
    x: (i % 7) * 4 - 14,
    y: 0,
    z: Math.floor(i / 7) * 2 - 14,
    r: 0,
    color: '#ef6454',
  })),
  ...extra,
});
export const FULL_DISK = new DOMException('The disk is full.', 'QuotaExceededError');
export const BROKEN = new DOMException('It did not work.', 'UnknownError');
export const refusedAs = (code) => (err) => {
  if (err.code !== code) throw err;
  return true;
};
// Time for whatever is under way: so many milliseconds, or with 0 one turn of the event loop.
export const turns = (n = 1) => new Promise((resolve) => (n ? setTimeout(resolve, n) : setImmediate(resolve)));

export function browser() {
  const held = new Map(),
    store = memoryStore();
  const shared = {
    store,
    time: 1_000_000,
    ids: 0,
    // Whether this device's small storage takes nothing more.
    small: false,
    storage: {
      getItem: (key) => held.get(key) ?? null,
      setItem(key, value) {
        if (shared.small && String(value).length > (held.get(key) ?? '').length)
          throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
        held.set(key, String(value));
      },
    },
  };
  shared.now = () => (shared.time += 10);
  shared.id = () => `id-${++shared.ids}`;
  shared.library = new Library(store, { now: shared.now, id: shared.id });
  return shared;
}
// Everything the store holds but its clock, in a form that compares.
export async function stored(shared) {
  const out = {};
  for (const name of ['projects', 'versions', 'trash', 'meta'])
    out[name] = (await shared.store.all(name))
      .filter(({ id }) => name !== 'meta' || id !== 'clock')
      .sort((a, b) => (a.id < b.id ? -1 : 1));
  return out;
}
// The versions of a project, newest first, each with its doc.
export async function versionsOf(shared, id) {
  const list = await shared.library.versions(id);
  return Promise.all(list.map((version) => shared.library.version(version.id)));
}

// A tab. `doors.refuse(ops)` gives the error a batch is refused with, or null; `doors.lose` is the error that takes the
// place of the next answer; `doors.shut()` holds everything until `doors.open()`; `doors.after` runs once after the next
// batch, before the studio hears of it. `close()` is the end of the tab: nothing it asks for from then on is done.
export async function tab(shared, { openStore } = {}) {
  let way = Promise.resolve(),
    release = () => {},
    end;
  const ended = new Promise((resolve) => (end = resolve)),
    waits = [],
    said = [],
    status = [],
    logged = [];
  const doors = {
    refuse: () => null,
    lose: null,
    after: null,
    batches: [],
    shut: () => (way = new Promise((resolve) => (release = resolve))),
    open: () => release(),
  };
  let closed = false;
  const never = () => new Promise(() => {});
  const read =
    (name) =>
    async (...args) => {
      await way;
      return closed ? never() : shared.store[name](...args);
    };
  const store = {
    get: read('get'),
    all: read('all'),
    async batch(ops) {
      await way;
      if (closed) return never();
      const refused = doors.refuse(ops);
      if (refused) throw refused;
      await shared.store.batch(ops);
      doors.batches.push(ops);
      const { after, lose } = doors;
      Object.assign(doors, { after: null, lose: null });
      after?.();
      if (lose) throw lose;
    },
    exclusive: (work) =>
      new Promise((resolve, reject) => {
        shared.store.exclusive(() => (closed ? null : Promise.race([work().then(resolve, reject), ended])));
      }),
  };
  const model = new Model({ gravity: false });
  const keeper = new Keeper({
    model,
    storage: shared.storage,
    openStore: openStore ?? (async () => store),
    say: (message) => said.push(message),
    status: (message) => status.push(message),
    log: (...what) => logged.push(what),
    now: shared.now,
    id: shared.id,
    wait: (ms) => new Promise((resolve) => waits.push({ ms, resolve })),
  });
  // Lets time go by for whoever waits.
  const later = (ms) => {
    for (const wait of waits.splice(0))
      if (wait.ms <= ms) wait.resolve();
      else waits.push({ ...wait, ms: wait.ms - ms });
  };
  const close = () => {
    keeper.autosave();
    closed = true;
    end();
    release();
  };
  const studio = { model, keeper, doors, said, status, logged, later, close, doc: () => model.serialize() };
  await keeper.open();
  if (!openStore) await keeper.flush();
  return studio;
}
// One more piece on the plate, in a place of its own.
let pieces = 0;
export function add(studio) {
  const at = pieces++ % 5000;
  const wrong = studio.model.add({
    part: 'b11',
    x: (at % 30) - 15,
    y: 60 + 3 * Math.floor(at / 900),
    z: (Math.floor(at / 30) % 30) - 15,
    r: 0,
    color: '#ef6454',
  });
  if (typeof wrong === 'string') throw new Error(wrong);
  return studio.doc();
}
// An edit that is saved.
export async function edit(studio) {
  const doc = add(studio);
  await studio.keeper.flush();
  return doc;
}
