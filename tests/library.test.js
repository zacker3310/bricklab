// The project library's logic, against a store that lives in memory. The same logic runs against real IndexedDB in
// e2e/library-store.spec.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Library, LibraryError, memoryStore } from '../dist/src/library.js';
import { Model, starter, validateProject } from '../dist/src/model.js';

const STORES = ['projects', 'versions', 'trash', 'meta'];
const EARLIER = ' (from an earlier version)';

// A small build. Only its name and its number of pieces matter to the library.
const build = (name = 'House', pieces = 2, extra = {}) => ({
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
const picture = (text = 'pixels') => new Blob([text], { type: 'image/png' });

// A library whose clock and ids the test controls. The clock moves 10 forward each time it is read; a test can set
// `clock.time` or `clock.step` to make it jump or stand still.
function fresh({ store = memoryStore(), at = 1000, step = 10, prefix = 'id' } = {}) {
  const clock = { time: at, step },
    ids = { n: 0 };
  const library = new Library(store, { now: () => (clock.time += clock.step), id: () => `${prefix}-${++ids.n}` });
  return { library, store, clock, ids };
}
// Everything a store holds, in a form that compares: sorted by key, pictures as their text.
async function dump(store) {
  const out = {};
  for (const name of STORES) {
    const rows = await store.all(name);
    for (const row of rows) for (const holder of [row, row.project]) await showPicture(holder);
    out[name] = rows.sort((a, b) => (a.id < b.id ? -1 : 1));
  }
  return out;
}
async function showPicture(holder) {
  if (holder?.thumb instanceof Blob) holder.thumb = { type: holder.thumb.type, text: await holder.thumb.text() };
  return holder;
}
const gone = { name: 'LibraryError', code: 'gone' };
// Every project, in the library or in the trash, and every version has its doc in the store, and no doc is left over
// from one that is gone.
async function assertWhole(store, when = '') {
  const ids = async (name) => (await store.all(name)).map((row) => row.id);
  const owners = [
    ...[...new Set([...(await ids('projects')), ...(await ids('trash'))])].map((id) => `project:${id}`),
    ...(await ids('versions')).map((id) => `doc:${id}`),
  ];
  const docs = (await store.all('meta')).filter((row) => 'doc' in row).map((row) => row.id);
  assert.deepEqual(docs.sort(), owners.sort(), `a doc for each record and no other ${when}`);
}
// Wraps a store and counts the builds that pass through it, wherever in a record they are.
function counting(inner) {
  const docs = { read: 0, written: 0 };
  const within = (value) => {
    if (value === null || typeof value !== 'object' || value instanceof Blob) return 0;
    if (Array.isArray(value.bricks)) return 1;
    return Object.values(value).reduce((sum, part) => sum + within(part), 0);
  };
  const store = {
    get: async (name, key) => {
      const row = await inner.get(name, key);
      docs.read += within(row);
      return row;
    },
    all: async (name) => {
      const rows = await inner.all(name);
      docs.read += within(rows);
      return rows;
    },
    batch: (ops) => {
      docs.written += within(ops);
      return inner.batch(ops);
    },
  };
  // What a call moved: [builds read, builds written].
  const moved = async (call) => {
    docs.read = docs.written = 0;
    await call();
    return [docs.read, docs.written];
  };
  return { store, moved };
}
// Hands over all of a kind sorted by id, as IndexedDB does. Real ids are random, so there that is no order in time.
const byId = (inner) => ({
  ...inner,
  all: async (name) => (await inner.all(name)).sort((a, b) => (a.id < b.id ? -1 : 1)),
});
// How long a few calls may take on a machine that is busy with other work. It is not a measure of speed: the same
// work has taken thirty times as long there as on a quiet one. It is a net under work that grows with the square of
// what it is given, which on four million characters would still be at it.
const NEVER_THIS_LONG = 60_000;
const names = (list) => list.map((p) => p.name);

// --- Docs ---

test('a doc comes back exactly as it was given, fields the library knows nothing about included', async () => {
  const { library } = fresh();
  const doc = {
    ...starter('tower'),
    version: 2,
    assemblies: [{ id: 'g', name: 'Group' }],
    parameters: [{ name: 'gap', expr: '2', unit: 'studs' }],
    fromTheFuture: { nested: [1, 2, { deep: null }], flag: false },
  };
  const before = structuredClone(doc);
  const made = await library.create({ doc });
  assert.deepEqual((await library.open(made.id)).doc, before);
  assert.deepEqual(doc, before, 'the caller keeps its own doc untouched');
  const next = { ...before, name: 'Second', bricks: before.bricks.slice(0, 3), another: 'field' };
  await library.save(made.id, next);
  assert.deepEqual((await library.open(made.id)).doc, next);
});
test('changing a doc after handing it over, or the one handed back, never changes the stored one', async () => {
  const { library } = fresh();
  const doc = build('Mine', 2);
  const { id } = await library.create({ doc });
  doc.bricks.push({ id: 'late' });
  doc.name = 'Changed behind its back';
  const first = await library.open(id);
  assert.equal(first.doc.bricks.length, 2);
  assert.equal(first.doc.name, 'Mine');
  first.doc.bricks.length = 0;
  first.name = 'Scribbled on';
  const second = await library.open(id);
  assert.equal(second.doc.bricks.length, 2);
  assert.equal(second.name, 'Mine');
});
test('the library reads nothing inside a doc but its name and its number of pieces, and passes it on', async () => {
  // A store that keeps the very objects it is given, so a doc that watches itself can go through the library.
  const kept = Object.fromEntries(STORES.map((name) => [name, new Map()]));
  const store = {
    get: async (name, key) => kept[name].get(key),
    all: async (name) => [...kept[name].values()],
    batch: async (ops) => {
      for (const op of ops) 'put' in op ? kept[op.put].set(op.value.id, op.value) : kept[op.delete].delete(op.key);
    },
  };
  const reads = new Set();
  const watch = (target, label) =>
    new Proxy(target, {
      get: (t, key, self) => (reads.add(label + String(key)), Reflect.get(t, key, self)),
      ownKeys: (t) => (reads.add(label + '(keys)'), Reflect.ownKeys(t)),
      has: (t, key) => (reads.add(label + '(has)'), Reflect.has(t, key)),
      set: () => assert.fail('the library wrote into a doc'),
      defineProperty: () => assert.fail('the library wrote into a doc'),
      deleteProperty: () => assert.fail('the library wrote into a doc'),
    });
  const doc = watch({ name: 'Watched', secret: { a: 1 }, bricks: watch([{}, {}, {}], 'bricks.') }, '');
  const { library } = fresh({ store });
  const made = await library.create({ doc });
  assert.equal(made.pieces, 3);
  await library.save(made.id, doc);
  await library.rename(made.id, 'Renamed');
  await library.snapshot(made.id, { label: 'Kept' });
  const copy = await library.duplicate(made.id);
  await library.setThumb(made.id, null);
  await library.list();
  await library.versions(made.id);
  await library.remove(made.id);
  await library.trashed();
  await library.restore(made.id);
  assert.equal((await library.read(made.id)).doc, doc);
  assert.equal((await library.open(made.id)).doc, doc, 'the same object comes back');
  assert.equal((await library.open(copy.id)).doc, doc);
  assert.deepEqual([...reads].sort(), ['bricks', 'bricks.length', 'name']);
});
test('a doc the studio would refuse is stored all the same, because checking a doc is the studio’s job', async () => {
  const { library } = fresh();
  const odd = { format: 'something else', version: 99, bricks: 'not a list', name: 42 };
  const made = await library.create({ doc: odd });
  assert.equal(made.name, 'Untitled build');
  assert.equal(made.pieces, 0);
  assert.deepEqual((await library.open(made.id)).doc, odd);
});
test('a save or a new project without a doc is refused, and the build already saved stays', async () => {
  const { library, store } = fresh();
  const { id } = await library.create({ doc: build('Precious', 4) });
  const before = await dump(store);
  for (const missing of [undefined, null, 'a string', 7])
    await assert.rejects(library.save(id, missing), TypeError, `save(${String(missing)})`);
  await assert.rejects(library.create({ name: 'No doc' }), TypeError);
  await assert.rejects(library.create(), TypeError);
  assert.deepEqual(await dump(store), before);
});

// --- Names ---

test('names are trimmed and the whitespace inside them is collapsed', async () => {
  const { library } = fresh();
  const made = await library.create({ name: '  My \t\n  first   house  ', doc: build('ignored') });
  assert.equal(made.name, 'My first house');
  assert.equal((await library.rename(made.id, '\u00a0Castle\u3000 keep \r\n')).name, 'Castle keep');
  assert.equal((await library.save(made.id, build('  Saved    name '))).name, 'Saved name');
  assert.equal((await library.create({ doc: build(' From \u2003 the   doc ') })).name, 'From the doc');
  assert.equal((await library.rename(made.id, 'Bell\u0007 and\u0000null')).name, 'Bell and null');
});
test('a name is cut to the 60 characters the studio allows, and an emoji at the cut is never split in two', async () => {
  const { library } = fresh();
  const long = await library.create({ name: 'x'.repeat(500), doc: build() });
  assert.equal(long.name, 'x'.repeat(60));
  const houses = await library.rename(long.id, '🏠'.repeat(500));
  // An emoji counts as two, which is how the studio counts it.
  assert.equal(houses.name, '🏠'.repeat(30));
  const odd = await library.rename(long.id, 'x' + '🏠'.repeat(500));
  assert.equal(odd.name, 'x' + '🏠'.repeat(29));
  assert.ok(odd.name.isWellFormed());
  // The 60th character is a space, so the cut name is trimmed again.
  assert.equal((await library.rename(long.id, 'y'.repeat(59) + ' and more')).name, 'y'.repeat(59));
  // The studio cuts the name of a build it opens, and has nothing left to cut from any of these.
  for (const { name } of [long, houses, odd])
    assert.equal(validateProject({ ...starter('blank'), name }, { gravity: false }).name, name);
  // Half an emoji left behind by a cut somewhere else is dropped, not stored.
  assert.equal((await library.save(long.id, build('Sliced 🏠'.slice(0, 8)))).name, 'Sliced');
});
test('an empty name is refused with a message a person can read, and nothing changes', async () => {
  const { library, store } = fresh();
  const { id } = await library.create({ doc: build('Keeps its name') });
  const before = await dump(store);
  for (const blank of ['', '   ', '\t\n', '\u00a0\u2003\u3000', '\u0000\u0007']) {
    for (const attempt of [() => library.rename(id, blank), () => library.create({ name: blank, doc: build() })]) {
      await assert.rejects(attempt, (err) => {
        assert.ok(err instanceof LibraryError);
        assert.equal(err.code, 'name');
        assert.match(err.message, /^A project needs a name/);
        return true;
      });
    }
  }
  for (const notText of [undefined, null, 7, {}, ['a']])
    await assert.rejects(library.rename(id, notText), { name: 'LibraryError', code: 'name' });
  assert.deepEqual(await dump(store), before);
});
test('a build with a blank name is still kept: a new project is Untitled build, a save keeps the name', async () => {
  const { library } = fresh();
  assert.equal((await library.create({ doc: build('   ') })).name, 'Untitled build');
  assert.equal((await library.create({ doc: { bricks: [] } })).name, 'Untitled build');
  const named = await library.create({ doc: build('Tower') });
  for (const blank of ['', '  ', undefined, null, 12]) {
    // Spread over the helper's own name: build(undefined) would fall back to the helper's default, "House".
    const saved = await library.save(named.id, { ...build('Any', 5), name: blank });
    assert.equal(saved.name, 'Tower');
    assert.equal(saved.pieces, 5);
  }
});
test('two projects may share a name', async () => {
  const { library } = fresh();
  const a = await library.create({ doc: build('Twin') }),
    b = await library.create({ doc: build('Twin') });
  assert.notEqual(a.id, b.id);
  assert.deepEqual(names(await library.list()), ['Twin', 'Twin']);
  assert.equal((await library.rename(b.id, 'Twin')).name, 'Twin');
});
test('a duplicate is called "Name copy", then "Name copy 2", "Name copy 3"', async () => {
  const { library } = fresh();
  const house = await library.create({ doc: build('House') });
  assert.equal((await library.duplicate(house.id)).name, 'House copy');
  assert.equal((await library.duplicate(house.id)).name, 'House copy 2');
  assert.equal((await library.duplicate(house.id)).name, 'House copy 3');
  // A name freed by a rename is free again.
  const second = (await library.list()).find((p) => p.name === 'House copy 2');
  await library.rename(second.id, 'Barn');
  assert.equal((await library.duplicate(house.id)).name, 'House copy 2');
});
test('duplicating a duplicate carries the numbering on instead of stacking "copy copy"', async () => {
  const { library } = fresh();
  const house = await library.create({ doc: build('House') });
  const copy = await library.duplicate(house.id);
  assert.equal((await library.duplicate(copy.id)).name, 'House copy 2');
  const third = await library.duplicate((await library.list()).find((p) => p.name === 'House copy 2').id);
  assert.equal(third.name, 'House copy 3');
  // A project that is simply called "copy" has nothing in front to number.
  const plain = await library.create({ name: 'copy', doc: build() });
  assert.equal((await library.duplicate(plain.id)).name, 'copy copy');
});
test('a copy of a project with a 60-character name still fits in 60 characters and still ends in "copy"', async () => {
  const { library } = fresh();
  const long = await library.create({ name: 'n'.repeat(60), doc: build() });
  const first = await library.duplicate(long.id),
    second = await library.duplicate(long.id),
    third = await library.duplicate(first.id);
  assert.equal(first.name, 'n'.repeat(55) + ' copy');
  assert.equal(second.name, 'n'.repeat(53) + ' copy 2');
  assert.equal(third.name, 'n'.repeat(53) + ' copy 3');
  for (const p of [first, second, third]) assert.ok(p.name.length <= 60);
});

// --- Listing, opening, saving ---

test('list gives summaries, newest change first, and never the docs', async () => {
  const { library } = fresh();
  const a = await library.create({ doc: build('A', 1) }),
    b = await library.create({ doc: build('B', 2) }),
    c = await library.create({ doc: build('C', 3) });
  assert.deepEqual(names(await library.list()), ['C', 'B', 'A']);
  await library.save(a.id, build('A', 9));
  const list = await library.list();
  assert.deepEqual(names(list), ['A', 'C', 'B']);
  for (const p of list)
    assert.deepEqual(Object.keys(p).sort(), ['created', 'id', 'modified', 'name', 'pieces', 'thumb']);
  assert.deepEqual(
    list.map((p) => [p.id, p.pieces, p.thumb]),
    [
      [a.id, 9, null],
      [c.id, 3, null],
      [b.id, 2, null],
    ],
  );
});
test('open gives the project with its doc and makes it the current project', async () => {
  const { library } = fresh();
  assert.equal(await library.current(), null);
  const a = await library.create({ doc: build('A', 3) }),
    b = await library.create({ doc: build('B', 1) });
  assert.equal(await library.current(), null, 'making a project does not open it');
  const opened = await library.open(a.id);
  assert.deepEqual(opened, { ...a, doc: build('A', 3) });
  assert.equal(await library.current(), a.id);
  await library.open(b.id);
  assert.equal(await library.current(), b.id);
  await library.duplicate(b.id);
  await library.save(a.id, build('A', 4));
  assert.equal(await library.current(), b.id, 'only opening changes the current project');
});
test('on a device with no room every project still opens, though which one is current cannot be written', async () => {
  const inner = memoryStore();
  const { library } = fresh({ store: inner });
  const a = await library.create({ doc: build('A', 2) }),
    b = await library.create({ doc: build('B', 3) });
  await library.open(a.id);
  const before = await dump(inner);
  const full = fresh({
    store: {
      get: (name, key) => inner.get(name, key),
      all: (name) => inner.all(name),
      batch: async () => {
        throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
      },
    },
  }).library;
  assert.deepEqual((await full.open(b.id)).doc, build('B', 3));
  assert.deepEqual((await full.read(b.id)).doc, build('B', 3));
  assert.equal((await full.open(b.id)).name, 'B');
  assert.equal(await full.current(), a.id, 'the note of which project is current is as it was');
  assert.deepEqual(await dump(inner), before);
  await assert.rejects(full.open('nope'), gone);
});
test('a name the library gave lasts when the studio opens the project under it and saves', async () => {
  // A doc is handed back as it was saved, so it still says the old name. The studio takes the project's name when it
  // opens one, as here, and its next save then says the same name as the library.
  const { library } = fresh();
  const castle = (await library.adoptLegacy(oldKey('Castle', 0))).project,
    marked = (await library.adoptLegacy(oldKey('Castle', 1))).project,
    copy = await library.duplicate(castle.id),
    long = await library.create({ name: 'W'.repeat(200), doc: build('Castle', 0) }),
    emoji = await library.create({ name: 'x' + '🏰'.repeat(200), doc: build('Castle', 0) });
  await library.rename(castle.id, 'Keep');
  const before = Object.fromEntries((await library.list()).map((p) => [p.id, p.name]));
  assert.deepEqual(before, {
    [castle.id]: 'Keep',
    [marked.id]: 'Castle' + EARLIER,
    [copy.id]: 'Castle copy',
    [long.id]: 'W'.repeat(60),
    [emoji.id]: 'x' + '🏰'.repeat(29),
  });
  for (let round = 0; round < 2; round++)
    for (const id of Object.keys(before)) {
      const { name, doc } = await library.open(id);
      const studio = Object.assign(new Model(), validateProject({ ...doc, name }));
      await library.save(id, studio.serialize());
    }
  assert.deepEqual(Object.fromEntries((await library.list()).map((p) => [p.id, p.name])), before);
});
test('a new project is named after its doc unless a name is given, and starts with no picture', async () => {
  const { library } = fresh({ at: 5000, step: 0 });
  assert.deepEqual(await library.create({ doc: build('From the doc', 6) }), {
    id: 'id-1',
    name: 'From the doc',
    created: 5000,
    modified: 5000,
    pieces: 6,
    thumb: null,
  });
  assert.equal((await library.create({ name: 'Given', doc: build('From the doc') })).name, 'Given');
  assert.equal((await library.create({ name: undefined, doc: build('Fallback') })).name, 'Fallback');
  assert.equal((await library.create({ name: null, doc: build('No name either') })).name, 'No name either');
});
test('save stores the doc, the piece count, the name from the doc and the time, and leaves the rest', async () => {
  const { library, clock } = fresh();
  const made = await library.create({ doc: build('Before', 2) });
  await library.setThumb(made.id, picture());
  clock.time = 9000;
  const saved = await library.save(made.id, build('After', 7));
  assert.equal(saved.id, made.id);
  assert.equal(saved.name, 'After');
  assert.equal(saved.pieces, 7);
  assert.equal(saved.created, made.created);
  assert.equal(saved.modified, 9010);
  assert.equal(await saved.thumb.text(), 'pixels');
  assert.deepEqual((await library.open(made.id)).doc, build('After', 7));
});
test('rename changes the name, counts as a change, and leaves the doc alone', async () => {
  const { library } = fresh();
  const a = await library.create({ doc: build('A') }),
    b = await library.create({ doc: build('B') });
  const renamed = await library.rename(a.id, 'Alpha');
  assert.equal(renamed.name, 'Alpha');
  assert.ok(renamed.modified > b.modified);
  assert.deepEqual(names(await library.list()), ['Alpha', 'B']);
  const opened = await library.open(a.id);
  assert.equal(opened.name, 'Alpha');
  assert.deepEqual(opened.doc, build('A'), 'the doc still carries the name it was saved with');
});
test('saving to a project that is gone rejects with "gone" and creates nothing', async () => {
  const { library, store } = fresh();
  const kept = await library.create({ doc: build('Kept') });
  const before = await dump(store);
  await assert.rejects(library.save('never-existed', build('Ghost')), gone);
  assert.deepEqual(await dump(store), before);
  await library.remove(kept.id);
  const trashed = await dump(store);
  await assert.rejects(library.save(kept.id, build('Written after the delete')), gone);
  assert.deepEqual(await dump(store), trashed);
  assert.deepEqual(await library.list(), []);
});
test('a project deleted in another tab makes this tab’s save reject with "gone"', async () => {
  const store = memoryStore();
  const here = fresh({ store, prefix: 'here' }).library,
    there = fresh({ store, prefix: 'there' }).library;
  const { id } = await here.create({ doc: build('Shared') });
  assert.deepEqual(names(await there.list()), ['Shared']);
  await there.remove(id);
  await assert.rejects(here.save(id, build('Still editing')), gone);
  assert.deepEqual(await here.list(), []);
  await there.restore(id);
  assert.equal((await here.save(id, build('Welcome back'))).name, 'Welcome back');
});
test('every call that names a project or a version that is not there rejects with "gone"', async () => {
  // IndexedDB throws when it is asked for something that cannot be a key, and that would reach the caller as a
  // failure of the storage. This store throws for the same, and for the empty text, which is a key but never an id.
  const inner = memoryStore();
  const store = {
    get: async (name, key) => {
      if (typeof key !== 'string' || key === '')
        throw new DOMException('The parameter is not a valid key.', 'DataError');
      return inner.get(name, key);
    },
    all: (name) => inner.all(name),
    batch: (ops) => inner.batch(ops),
  };
  const { library } = fresh({ store });
  await library.create({ doc: build() });
  const before = await dump(store);
  for (const id of ['nope', '', '__proto__', 'constructor', undefined, null, 7, {}]) {
    const calls = {
      open: () => library.open(id),
      read: () => library.read(id),
      save: () => library.save(id, build()),
      rename: () => library.rename(id, 'Name'),
      duplicate: () => library.duplicate(id),
      remove: () => library.remove(id),
      restore: () => library.restore(id),
      forget: () => library.forget(id),
      snapshot: () => library.snapshot(id),
      versions: () => library.versions(id),
      version: () => library.version(id),
      setThumb: () => library.setThumb(id, picture()),
    };
    for (const [name, call] of Object.entries(calls)) {
      await assert.rejects(call, (err) => {
        assert.ok(err instanceof LibraryError, `${name}(${String(id)}) rejects with a LibraryError`);
        assert.equal(err.code, 'gone', name);
        assert.match(err.message, /no longer here/);
        return true;
      });
    }
  }
  assert.deepEqual(await dump(store), before);
});

// --- Reading without opening ---

test('only a call that hands over, takes in or copies a build touches a doc, and then only that one', async () => {
  const { store, moved } = counting(memoryStore());
  const { library } = fresh({ store });
  // A library with something in every corner of it, so that reading too much has something to read.
  const ids = [];
  for (const name of ['A', 'B', 'C', 'D']) {
    const { id } = await library.create({ doc: build(name, 3) });
    ids.push(id);
    for (let i = 0; i < 22; i++) await library.snapshot(id, i % 5 ? { reason: 'auto' } : { label: `Keep ${i}` });
  }
  const [a, b, c, d] = ids;
  await library.setThumb(a, picture());
  await library.remove(d);
  await library.open(b);
  const expected = async (what, call, docs) => assert.deepEqual(await moved(call), docs, what);
  await expected('list', () => library.list(), [0, 0]);
  await expected('trashed', () => library.trashed(), [0, 0]);
  await expected('versions', () => library.versions(a), [0, 0]);
  await expected('current', () => library.current(), [0, 0]);
  await expected('rename', () => library.rename(a, 'Alpha'), [0, 0]);
  await expected('setThumb', () => library.setThumb(a, picture('new')), [0, 0]);
  await expected('remove', () => library.remove(a), [0, 0]);
  await expected('remove again', () => library.remove(a), [0, 0]);
  await expected('restore', () => library.restore(a), [0, 0]);
  await expected('restore again', () => library.restore(a), [0, 0]);
  await expected('remove the current one', () => library.remove(b), [0, 0]);
  await expected('restore the current one', () => library.restore(b), [0, 0]);
  await expected('read', () => library.read(a), [1, 0]);
  await expected('open', () => library.open(a), [1, 0]);
  await expected('save', () => library.save(a, build('A', 4)), [0, 1]);
  await expected('create', () => library.create({ doc: build('E') }), [0, 1]);
  await expected('duplicate', () => library.duplicate(a), [1, 1]);
  await expected('snapshot', () => library.snapshot(a), [1, 1]);
  await expected('snapshot with a label', () => library.snapshot(c, { label: 'Kept' }), [1, 1]);
  await expected('forget', () => library.forget(b), [0, 0]);
  await library.remove(c);
  await expected('forget from the trash', () => library.forget(c), [0, 0]);
  await expected('emptyTrash', () => library.emptyTrash({ olderThan: Infinity }), [0, 0]);
  await assertWhole(store);
});
test('read gives the project with its doc, without making it current and without writing', async () => {
  const store = recording(memoryStore());
  const { library } = fresh({ store });
  const a = await library.create({ doc: build('A', 3, { extra: { deep: [1] } }) }),
    b = await library.create({ doc: build('B', 1) });
  await library.setThumb(a.id, picture('a'));
  const written = store.batches.length;
  assert.deepEqual((await library.read(a.id)).doc, build('A', 3, { extra: { deep: [1] } }));
  assert.equal(await library.current(), null);
  await library.open(b.id);
  const opened = store.batches.length;
  assert.equal(opened, written + 1);
  const read = await library.read(a.id);
  assert.deepEqual(Object.keys(read), ['id', 'name', 'created', 'modified', 'pieces', 'thumb', 'doc']);
  assert.equal(await read.thumb.text(), 'a');
  assert.equal(await library.current(), b.id);
  assert.equal(store.batches.length, opened, 'nothing was written');
  assert.deepEqual(await showPicture(read), await showPicture(await library.open(a.id)), 'what open gives');
});
test('read answers "gone" for a build in the trash, and gives it again once it is restored', async () => {
  const { library } = fresh();
  const a = await library.create({ doc: build('A', 3) });
  await library.remove(a.id);
  await assert.rejects(library.read(a.id), gone);
  await library.restore(a.id);
  assert.deepEqual((await library.read(a.id)).doc, build('A', 3));
});
test('trashed lists what is in the trash, newest deletion first, without the docs', async () => {
  const { library, clock } = fresh();
  assert.deepEqual(await library.trashed(), []);
  const made = [];
  for (const [name, pieces] of [
    ['A', 1],
    ['B', 2],
    ['C', 3],
    ['D', 4],
  ])
    made.push(await library.create({ doc: build(name, pieces) }));
  const [a, b, c] = made;
  await library.setThumb(a.id, picture('a'));
  clock.time = 5000;
  await library.remove(b.id);
  // The clock goes back, and the order is still the order they were deleted in.
  clock.time = 100;
  await library.remove(a.id);
  await library.remove(c.id);
  const trashed = await library.trashed();
  assert.equal(await trashed[1].thumb.text(), 'a');
  assert.deepEqual(await Promise.all(trashed.map(showPicture)), [
    { id: c.id, name: 'C', pieces: 3, deleted: 5012, thumb: null },
    { id: a.id, name: 'A', pieces: 1, deleted: 5011, thumb: { type: 'image/png', text: 'a' } },
    { id: b.id, name: 'B', pieces: 2, deleted: 5010, thumb: null },
  ]);
  await library.restore(a.id);
  assert.deepEqual(names(await library.trashed()), ['C', 'B']);
  await library.emptyTrash({ olderThan: Infinity });
  assert.deepEqual(await library.trashed(), []);
});
test('the trash and the versions are in the order of time, whatever order the store gives them in', async () => {
  const drawn = ['c', 'a', 'd', 'b'];
  const given = [...drawn, ...drawn];
  const library = new Library(byId(memoryStore()), {
    now: (
      (time) => () =>
        ++time
    )(0),
    id: () => given.shift(),
  });
  for (const id of drawn) await library.create({ doc: build(`Project ${id}`) });
  for (const id of drawn) assert.equal((await library.snapshot('a')).id, id);
  assert.deepEqual(
    (await library.versions('a')).map((v) => v.id),
    ['b', 'd', 'a', 'c'],
  );
  for (const id of drawn) await library.remove(id);
  assert.deepEqual(
    (await library.trashed()).map((p) => p.id),
    ['b', 'd', 'a', 'c'],
  );
});
test('a build that is in the library again is not listed in the trash as well', async () => {
  // Where calls take no turns, a save in one tab can land just after a delete in another (see restore).
  const { library, store } = fresh();
  const p = await library.create({ doc: build('Twice') });
  const live = await store.get('projects', p.id);
  await library.remove(p.id);
  await store.batch([{ put: 'projects', value: live }]);
  assert.deepEqual(await library.trashed(), []);
  await assert.rejects(library.forget(p.id, { onlyTrashed: true }), gone, 'nor thrown away as a thing in the trash');
  assert.equal(await library.emptyTrash({ olderThan: Infinity }), 1);
  assert.deepEqual((await library.read(p.id)).doc, build('Twice'), 'and forgetting the trash leaves its doc alone');
});
test('a project whose doc is gone is gone for every call that needs the doc, and nothing is written', async () => {
  // Where calls take no turns, a rename in one tab can land just after another has forgotten the project for good: its
  // summary is back and its doc is not.
  const { library, store } = fresh();
  const p = await library.create({ doc: build('Half') });
  const live = await store.get('projects', p.id);
  await library.remove(p.id);
  await library.emptyTrash({ olderThan: Infinity });
  await store.batch([{ put: 'projects', value: live }]);
  const before = await dump(store);
  for (const call of ['open', 'read', 'duplicate', 'snapshot']) await assert.rejects(library[call](p.id), gone, call);
  assert.deepEqual(await dump(store), before);
  // The tab that still has the build open makes it whole again.
  await library.save(p.id, build('Half', 5));
  assert.equal((await library.read(p.id)).doc.bricks.length, 5);
  await assertWhole(store);
});
test('a project and a version with one id between them keep their docs apart', async () => {
  const store = memoryStore();
  let next = 'same';
  const library = new Library(store, { now: () => 1000, id: () => next });
  await library.create({ doc: build('A', 1) });
  await library.snapshot('same');
  await library.save('same', build('A', 2));
  assert.equal((await library.version('same')).doc.bricks.length, 1);
  assert.equal((await library.read('same')).doc.bricks.length, 2);
  // Nor does an id that is the name of another record in the same store write over that record.
  next = 'clock';
  await library.create({ doc: build('B', 3) });
  assert.equal((await library.read('clock')).doc.bricks.length, 3);
  assert.equal(typeof (await store.get('meta', 'clock')).time, 'number');
  await assertWhole(store);
});
test('wherever a tab dies, the next one finds every project whole', async () => {
  const steps = [
    (l) => l.create({ doc: build('A', 2) }),
    (l) => l.open('id-1'),
    (l) => l.save('id-1', build('A', 3)),
    (l) => l.snapshot('id-1', { reason: 'opened' }),
    ...Array.from({ length: 21 }, () => (l) => l.snapshot('id-1')),
    (l) => l.duplicate('id-1'),
    (l) => l.setThumb('id-1', picture()),
    (l) => l.rename('id-1', 'Alpha'),
    (l) => l.remove('id-1'),
    (l) => l.restore('id-1'),
    (l) => l.adoptLegacy(oldKey('Legacy', 4)),
    (l) => l.remove('id-1'),
    (l) => l.emptyTrash({ olderThan: Infinity }),
    async (l) => l.forget((await l.list())[0].id),
  ];
  let died = 0;
  // The tab dies after so many calls to the store, reads and writes alike: nothing it asks for after that is done.
  for (let after = 0; ; after++) {
    const inner = memoryStore();
    let left = after,
      dead = false;
    const orDie = (ask) => {
      dead ||= left-- <= 0;
      return dead ? Promise.reject(new Error('the tab is gone')) : ask();
    };
    const { library } = fresh({
      store: {
        get: (name, key) => orDie(() => inner.get(name, key)),
        all: (name) => orDie(() => inner.all(name)),
        batch: (ops) => orDie(() => inner.batch(ops)),
      },
    });
    for (const step of steps) await step(library).catch(() => {});
    await assertWhole(inner, `after ${after} calls`);
    const next = fresh({ store: inner, prefix: 'next' }).library;
    for (const p of await next.list()) assert.equal((await next.read(p.id)).doc.bricks.length, p.pieces);
    for (const t of await next.trashed()) {
      assert.equal((await next.restore(t.id)).pieces, t.pieces);
      assert.equal((await next.read(t.id)).doc.bricks.length, t.pieces);
    }
    if (!dead) break;
    died++;
  }
  assert.ok(died > 100, `it died in ${died} places`);
});

// --- Duplicates ---

test('a duplicate has the doc and picture of the original, none of its versions, and a life of its own', async () => {
  const { library } = fresh();
  const original = await library.create({ doc: build('Ship', 5, { extra: 'kept' }) });
  await library.setThumb(original.id, picture('ship picture'));
  await library.snapshot(original.id, { label: 'Launch' });
  const copy = await library.duplicate(original.id);
  assert.notEqual(copy.id, original.id);
  assert.equal(copy.pieces, 5);
  assert.equal(await copy.thumb.text(), 'ship picture');
  assert.equal(copy.thumb.type, 'image/png');
  assert.deepEqual((await library.open(copy.id)).doc, build('Ship', 5, { extra: 'kept' }));
  assert.deepEqual(await library.versions(copy.id), []);
  assert.deepEqual(names(await library.list()), ['Ship copy', 'Ship'], 'the copy is the newest change');
  await library.save(copy.id, build('Ship copy', 1));
  await library.remove(original.id);
  assert.equal((await library.open(copy.id)).doc.bricks.length, 1);
});

// --- The trash ---

test('remove takes the project out of the list, with its versions, and nothing else', async () => {
  const { library } = fresh();
  const doomed = await library.create({ doc: build('Doomed') }),
    safe = await library.create({ doc: build('Safe') });
  const version = await library.snapshot(doomed.id, { label: 'Last words' }),
    other = await library.snapshot(safe.id);
  assert.equal(await library.remove(doomed.id), undefined);
  assert.deepEqual(names(await library.list()), ['Safe']);
  await assert.rejects(library.open(doomed.id), gone);
  await assert.rejects(library.versions(doomed.id), gone);
  await assert.rejects(library.version(version.id), gone);
  assert.equal((await library.version(other.id)).id, other.id);
});
test('remove then restore puts back exactly what was there: list, open, versions and current', async () => {
  const { library } = fresh();
  const a = await library.create({ doc: build('A', 3) }),
    b = await library.create({ doc: build('B', 1) });
  await library.setThumb(a.id, picture('a'));
  await library.snapshot(a.id, { label: 'One' });
  await library.save(a.id, build('A', 4));
  await library.snapshot(a.id);
  await library.open(a.id);
  const see = async () => ({
    list: await Promise.all((await library.list()).map((p) => showPicture({ ...p }))),
    open: await showPicture(await library.open(a.id)),
    versions: await library.versions(a.id),
    docs: await Promise.all((await library.versions(a.id)).map((v) => library.version(v.id))),
    other: await library.versions(b.id),
    current: await library.current(),
  });
  const before = await see();
  await library.remove(a.id);
  const restored = await library.restore(a.id);
  assert.equal(restored.id, a.id);
  assert.equal(await library.current(), a.id, 'checked before anything is opened again');
  assert.deepEqual(await see(), before);
});
test('removing the current project leaves no current project, and removing another one leaves it alone', async () => {
  const { library } = fresh();
  const a = await library.create({ doc: build('A') }),
    b = await library.create({ doc: build('B') });
  await library.open(a.id);
  await library.remove(b.id);
  assert.equal(await library.current(), a.id);
  await library.remove(a.id);
  assert.equal(await library.current(), null);
  await library.restore(b.id);
  assert.equal(await library.current(), null, 'B was not the current project when it was removed');
});
test('restore does not take the current project back from one opened since', async () => {
  const { library } = fresh();
  const a = await library.create({ doc: build('A') }),
    b = await library.create({ doc: build('B') });
  await library.open(a.id);
  await library.remove(a.id);
  await library.open(b.id);
  await library.restore(a.id);
  assert.equal(await library.current(), b.id);
});
test('restoring twice changes nothing the second time', async () => {
  const { library, store } = fresh();
  const a = await library.create({ doc: build('A') });
  await library.remove(a.id);
  const first = await library.restore(a.id);
  const after = await dump(store);
  assert.deepEqual(await library.restore(a.id), first);
  assert.deepEqual(await dump(store), after);
});
test('removing twice keeps the first removal, time included', async () => {
  const { library, store } = fresh();
  const a = await library.create({ doc: build('A') });
  await library.remove(a.id);
  const after = await dump(store);
  assert.equal(await library.remove(a.id), undefined);
  assert.deepEqual(await dump(store), after);
});
test('emptyTrash forgets what was deleted before the given time, versions included, and keeps the rest', async () => {
  const { library, store, clock } = fresh();
  const old = await library.create({ doc: build('Old') }),
    recent = await library.create({ doc: build('Recent') }),
    live = await library.create({ doc: build('Live') });
  const oldVersion = await library.snapshot(old.id, { label: 'Old version' }),
    recentVersion = await library.snapshot(recent.id, { label: 'Recent version' }),
    liveVersion = await library.snapshot(live.id);
  clock.time = 2000;
  await library.remove(old.id);
  clock.time = 3000;
  await library.remove(recent.id);
  assert.equal(await library.emptyTrash({ olderThan: 2010 }), 0, 'deleted at 2010, which is not before 2010');
  assert.equal(await library.emptyTrash({ olderThan: 2011 }), 1);
  await assert.rejects(library.restore(old.id), gone);
  await assert.rejects(library.version(oldVersion.id), gone);
  assert.equal((await library.restore(recent.id)).name, 'Recent');
  assert.equal((await library.version(recentVersion.id)).label, 'Recent version');
  assert.equal((await library.version(liveVersion.id)).project, live.id);
  const left = await dump(store);
  assert.deepEqual(left.trash, []);
  assert.deepEqual(left.versions.map((v) => v.id).sort(), [recentVersion.id, liveVersion.id].sort());
  // Infinity empties the trash whatever the clock said.
  await library.remove(recent.id);
  await library.remove(live.id);
  assert.equal(await library.emptyTrash({ olderThan: Infinity }), 2);
  const empty = await dump(store);
  assert.deepEqual([empty.projects, empty.versions, empty.trash], [[], [], []]);
});
test('emptyTrash without a time is refused and forgets nothing', async () => {
  const { library, store } = fresh();
  const a = await library.create({ doc: build('A') });
  await library.remove(a.id);
  const before = await dump(store);
  for (const bad of [
    undefined,
    {},
    { olderThan: undefined },
    { olderThan: NaN },
    { olderThan: '2020' },
    { olderThan: null },
  ])
    await assert.rejects(library.emptyTrash(bad), TypeError);
  assert.deepEqual(await dump(store), before);
  assert.equal((await library.restore(a.id)).name, 'A');
});
test('forget takes a build away for good, from the library or the trash, with its versions and nothing else', async () => {
  for (const from of ['library', 'trash']) {
    const { library, store } = fresh();
    const kept = await library.create({ doc: build('Kept', 1) }),
      binned = await library.create({ doc: build('Binned', 2) });
    await library.snapshot(kept.id, { label: 'Kept version' });
    await library.snapshot(binned.id);
    await library.remove(binned.id);
    await library.open(kept.id);
    const before = await dump(store);
    const doomed = await library.create({ doc: build('Doomed', 3) });
    for (const options of [{ label: 'Labelled' }, { reason: 'opened' }, {}]) await library.snapshot(doomed.id, options);
    if (from === 'trash') await library.remove(doomed.id);
    assert.equal(await library.forget(doomed.id), undefined);
    const after = await dump(store);
    // All that is left of it is the time of the last change, which must never run backwards.
    const timeless = (held) => ({ ...held, meta: held.meta.filter((row) => row.id !== 'clock') });
    assert.deepEqual(timeless(after), timeless(before), from);
    assert.equal(await library.current(), kept.id);
    for (const call of ['open', 'read', 'restore', 'remove', 'versions', 'forget'])
      await assert.rejects(library[call](doomed.id), gone, call);
    assert.deepEqual(await dump(store), after, 'a refused call changes nothing');
  }
});
test('forget told to keep to the trash never costs a build that another tab has restored', async () => {
  const { library, store } = fresh();
  const { id } = await library.create({ doc: build('Back again') });
  await library.snapshot(id);
  await library.remove(id);
  // One tab lists the trash, another restores the build, and the first throws away what it listed.
  const [listed] = await library.trashed();
  const there = fresh({ store, prefix: 'there', at: 5000 }).library;
  await there.restore(id);
  const before = await dump(store);
  await assert.rejects(library.forget(listed.id, { onlyTrashed: true }), (err) => {
    assert.ok(err instanceof LibraryError);
    assert.equal(err.code, 'gone');
    assert.match(err.message, /no longer in the trash/);
    return true;
  });
  assert.deepEqual(await dump(store), before);
  // At one moment, whichever comes first: the build is whole, or it is gone and the restore says so.
  for (const restoreFirst of [true, false]) {
    if (await library.read(id).catch(() => null)) await library.remove(id);
    const calls = [() => there.restore(id), () => library.forget(id, { onlyTrashed: true })];
    const [first, second] = await Promise.allSettled((restoreFirst ? calls : calls.reverse()).map((call) => call()));
    assert.equal(first.status, 'fulfilled');
    assert.equal(second.reason?.code, 'gone');
    assert.equal((await library.list()).length, restoreFirst ? 1 : 0);
    await assertWhole(store);
  }
  await assert.rejects(library.forget('ghost', { onlyTrashed: true }), gone);
});
test('forgetting the current build leaves no current build', async () => {
  const { library, store } = fresh();
  const { id } = await library.create({ doc: build('Open') });
  await library.open(id);
  await library.forget(id);
  assert.equal(await library.current(), null);
  assert.deepEqual(
    (await store.all('meta')).map((row) => row.id),
    ['clock'],
  );
});
test('forget leaves nothing of a build that is in the library and in the trash at once', async () => {
  const { library, store } = fresh();
  const { id } = await library.create({ doc: build('Twice') });
  const live = await store.get('projects', id);
  await library.remove(id);
  await store.batch([{ put: 'projects', value: live }]);
  await library.forget(id);
  await assert.rejects(library.restore(id), gone);
  await assertWhole(store);
});
test('on a device that refuses every write, forget and emptyTrash still go through, because they only delete', async () => {
  const inner = memoryStore();
  let full = false;
  const { library } = fresh({
    store: {
      get: (name, key) => inner.get(name, key),
      all: (name) => inner.all(name),
      batch: async (ops) => {
        if (full && ops.some((op) => 'put' in op)) throw new DOMException('No room.', 'QuotaExceededError');
        return inner.batch(ops);
      },
    },
  });
  const made = [];
  for (const name of ['A', 'B', 'C', 'D']) made.push((await library.create({ doc: build(name) })).id);
  const [a, b, c, d] = made;
  for (const id of made) await library.snapshot(id);
  await library.open(a);
  await library.remove(b);
  await library.remove(c);
  full = true;
  await assert.rejects(library.remove(a), { code: 'storage' });
  await library.forget(a);
  await library.forget(b);
  assert.equal(await library.emptyTrash({ olderThan: Infinity }), 1);
  assert.deepEqual(names(await library.list()), ['D']);
  assert.equal((await library.versions(d)).length, 1);
  await assertWhole(inner);
});

// --- Versions ---

test('a snapshot keeps the saved doc as a version, whatever is saved afterwards', async () => {
  const { library, clock } = fresh();
  const p = await library.create({ doc: build('Castle', 3) });
  clock.time = 7000;
  const first = await library.snapshot(p.id, { label: '  Before   the towers ', reason: 'manual' });
  assert.deepEqual(first, { id: first.id, time: 7010, label: 'Before the towers', reason: 'manual', pieces: 3 });
  await library.save(p.id, build('Castle', 8));
  const second = await library.snapshot(p.id, { reason: 'auto' });
  assert.deepEqual(second, { id: second.id, time: second.time, label: null, reason: 'auto', pieces: 8 });
  const third = await library.snapshot(p.id);
  assert.equal(third.reason, null);
  assert.deepEqual(await library.versions(p.id), [third, second, first], 'newest first, and no docs');
  assert.deepEqual(await library.version(first.id), { ...first, project: p.id, doc: build('Castle', 3) });
  assert.deepEqual((await library.version(second.id)).doc, build('Castle', 8));
  const saved = (await library.list())[0];
  assert.equal(saved.modified, 7020, 'a snapshot is not a change to the project');
});
test('the reason for a version is kept as text, whatever it was given as', async () => {
  const { library } = fresh();
  const { id } = await library.create({ doc: build() });
  assert.equal((await library.snapshot(id, { reason: 7 })).reason, '7');
  assert.equal((await library.versions(id))[0].reason, '7');
});
test('labelled versions are kept, and of the unlabelled ones only the newest 20', async () => {
  const { library } = fresh();
  const p = await library.create({ doc: build('Busy') });
  const taken = [];
  for (let i = 0; i < 30; i++) {
    await library.save(p.id, build('Busy', i));
    taken.push(await library.snapshot(p.id, i % 10 === 0 ? { label: `Keep ${i}` } : {}));
  }
  const unlabelled = taken.filter((v) => v.label === null),
    labelled = taken.filter((v) => v.label !== null);
  assert.equal(unlabelled.length, 27);
  const kept = await library.versions(p.id);
  assert.deepEqual(
    kept.map((v) => v.id),
    [...labelled, ...unlabelled.slice(-20)].sort((a, b) => b.time - a.time).map((v) => v.id),
  );
  for (const v of unlabelled.slice(0, 7)) await assert.rejects(library.version(v.id), gone);
  for (const v of labelled) assert.equal((await library.version(v.id)).doc.bricks.length, v.pieces);
});
test('the newest version from when the build was opened outlasts any number of unlabelled ones', async () => {
  const { library, store } = fresh();
  const p = await library.create({ doc: build('Busy', 1) }),
    other = await library.create({ doc: build('Other', 7) });
  const elsewhere = await library.snapshot(other.id, { reason: 'opened' });
  const first = await library.snapshot(p.id, { reason: 'opened' });
  assert.equal(first.label, null);
  const taken = [];
  for (let i = 2; i < 47; i++) {
    await library.save(p.id, build('Busy', i));
    taken.push(await library.snapshot(p.id, { reason: 'auto' }));
  }
  const kept = async () => (await library.versions(p.id)).map((v) => v.id);
  const newestTwenty = taken.slice(-20).reverse();
  assert.deepEqual(
    await kept(),
    [...newestTwenty, first].map((v) => v.id),
    'twenty, and the one from the start',
  );
  assert.deepEqual((await library.version(first.id)).doc, build('Busy', 1));
  // The next session's takes the place apart, and the first is one of the unlabelled ones: the oldest, so it goes.
  const second = await library.snapshot(p.id, { reason: 'opened' });
  assert.deepEqual(
    await kept(),
    [second, ...newestTwenty].map((v) => v.id),
  );
  await assert.rejects(library.version(first.id), gone);
  // One that is not the oldest is kept for as long as an unlabelled one is.
  const third = await library.snapshot(p.id, { reason: 'opened' });
  assert.deepEqual(
    await kept(),
    [third, second, ...newestTwenty.slice(0, 19)].map((v) => v.id),
  );
  // Labelled, it is kept as every labelled one is, and does not take the place of the unlabelled one.
  const named = await library.snapshot(p.id, { label: 'Named', reason: 'opened' });
  for (let i = 0; i < 20; i++) await library.snapshot(p.id);
  const left = await kept();
  assert.equal(left.length, 22);
  assert.deepEqual(left.slice(-2), [named.id, third.id]);
  // It is counted for each project on its own.
  assert.deepEqual(await library.versions(other.id), [elsewhere]);
  await assertWhole(store);
});
test('the versions kept are the newest, and the opened one too, whatever order the store gives them in', async () => {
  // Ids that count down, so that the oldest version is the last one the store gives.
  let left = 900,
    time = 0;
  const library = new Library(byId(memoryStore()), { now: () => ++time, id: () => `id-${left--}` });
  const p = await library.create({ doc: build('Busy') }),
    taken = [];
  for (let i = 0; i < 50; i++)
    taken.push(await library.snapshot(p.id, { reason: i === 3 || i === 9 ? 'opened' : 'auto' }));
  assert.deepEqual(await library.versions(p.id), [...taken.slice(-20).reverse(), taken[9]]);
});
test('only the reason "opened" itself keeps a version besides the twenty', async () => {
  for (const reason of ['opened again', 'open', 'Opened', 'reopened', ' opened']) {
    const { library } = fresh();
    const p = await library.create({ doc: build('Busy') });
    const opened = await library.snapshot(p.id, { reason: 'opened' });
    await library.snapshot(p.id, { reason });
    for (let i = 0; i < 20; i++) await library.snapshot(p.id);
    const kept = await library.versions(p.id);
    assert.equal(kept.length, 21, reason);
    assert.deepEqual(kept.at(-1), opened, reason);
  }
});
test('the limit on unlabelled versions is counted for each project on its own', async () => {
  const { library } = fresh();
  const a = await library.create({ doc: build('A') }),
    b = await library.create({ doc: build('B') });
  for (let i = 0; i < 22; i++) {
    await library.snapshot(a.id);
    if (i < 15) await library.snapshot(b.id);
  }
  assert.equal((await library.versions(a.id)).length, 20);
  assert.equal((await library.versions(b.id)).length, 15);
});
test('taking one more version reads no build but the project’s own, and listing them reads none', async () => {
  // A library grows: 20 unlabelled versions of every project, and every labelled one. Reading all of their docs to
  // list a few of them, or to see which to drop, would make every snapshot slower than the last.
  const inner = memoryStore(),
    read = { docs: 0 };
  const counted = (rows) => {
    for (const row of rows) if (row?.doc !== undefined || row?.project?.doc !== undefined) read.docs++;
    return rows;
  };
  const store = {
    get: async (name, key) => counted([await inner.get(name, key)])[0],
    all: async (name) => counted(await inner.all(name)),
    batch: (ops) => inner.batch(ops),
  };
  const { library } = fresh({ store });
  const projects = [];
  for (const name of ['A', 'B', 'C']) {
    const p = await library.create({ doc: build(name, 3) });
    projects.push(p.id);
    for (let i = 0; i < 25; i++) await library.snapshot(p.id, i % 5 ? {} : { label: `Keep ${i}` });
  }
  const docsReadBy = async (call) => {
    read.docs = 0;
    await call();
    return read.docs;
  };
  const [a] = projects;
  assert.equal(await docsReadBy(() => library.versions(a)), 0);
  assert.equal(await docsReadBy(() => library.snapshot(a)), 1, 'an unlabelled version, which drops an older one');
  assert.equal(await docsReadBy(() => library.snapshot(a, { label: 'Kept' })), 1);
  assert.equal((await library.versions(a)).length, 20 + 5 + 1);
  // Asking for one version reads that version. That its project is still there is seen without the project's doc.
  const [newest] = await library.versions(a);
  assert.equal(await docsReadBy(() => library.version(newest.id)), 1);
  assert.deepEqual((await library.version(newest.id)).doc, build('A', 3));
});
test('a version that is dropped or forgotten takes its doc with it, and one that is kept keeps its own', async () => {
  const { library, store } = fresh();
  const p = await library.create({ doc: build('Busy') });
  // Every doc the store holds, wherever it holds it, as the number of pieces in it.
  const docsHeld = async () => {
    const held = [];
    for (const name of STORES) for (const row of await store.all(name)) if (row.doc) held.push(row.doc.bricks.length);
    return held.sort((x, y) => x - y);
  };
  for (let i = 1; i <= 30; i++) {
    await library.save(p.id, build('Busy', i));
    await library.snapshot(p.id);
  }
  // The project as last saved, and the newest 20 versions.
  assert.deepEqual(await docsHeld(), [...Array.from({ length: 20 }, (_, i) => 11 + i), 30]);
  for (const v of await library.versions(p.id)) assert.equal((await library.version(v.id)).doc.bricks.length, v.pieces);
  await library.remove(p.id);
  assert.equal(await library.emptyTrash({ olderThan: Infinity }), 1);
  assert.deepEqual(await docsHeld(), []);
  assert.deepEqual(await dump(store), { projects: [], versions: [], trash: [], meta: [{ id: 'clock', time: 1620 }] });
});
test('a blank label is refused, and no label means an unlabelled version', async () => {
  const { library, store } = fresh();
  const p = await library.create({ doc: build() });
  const before = await dump(store);
  for (const blank of ['', '   ', 7, {}])
    await assert.rejects(library.snapshot(p.id, { label: blank }), (err) => {
      assert.equal(err.code, 'name');
      assert.match(err.message, /label/);
      return true;
    });
  assert.deepEqual(await dump(store), before);
  assert.equal((await library.snapshot(p.id, { label: null })).label, null);
  assert.equal((await library.snapshot(p.id, { label: undefined })).label, null);
  assert.equal((await library.snapshot(p.id, { label: 'x'.repeat(200) })).label, 'x'.repeat(60));
});

// --- Pictures ---

test('a picture set on a project comes back from list with the same bytes, and is not a change', async () => {
  const { library } = fresh();
  const a = await library.create({ doc: build('A') }),
    b = await library.create({ doc: build('B') });
  const bytes = Uint8Array.from({ length: 300 }, (_, i) => (i * 7) % 256);
  const set = await library.setThumb(a.id, new Blob([bytes], { type: 'image/webp' }));
  assert.equal(set.modified, a.modified);
  const list = await library.list();
  assert.deepEqual(names(list), ['B', 'A'], 'the order did not change');
  assert.ok(list[1].thumb instanceof Blob);
  assert.equal(list[1].thumb.type, 'image/webp');
  assert.deepEqual(new Uint8Array(await list[1].thumb.arrayBuffer()), bytes);
  assert.equal(list[0].thumb, null);
  assert.equal((await library.setThumb(a.id, null)).thumb, null);
  assert.equal(b.thumb, null);
});
test('a picture that is not a Blob is refused, and the picture already there stays', async () => {
  const { library, store } = fresh();
  const a = await library.create({ doc: build('A') });
  await library.setThumb(a.id, picture('kept'));
  const before = await dump(store);
  for (const notPicture of ['data:image/png;base64,AAAA', 7, {}, new Uint8Array(4), undefined])
    await assert.rejects(library.setThumb(a.id, notPicture), TypeError);
  assert.deepEqual(await dump(store), before);
});

// --- Time and ids ---

test('time comes only from the clock it was given and ids only from the id maker', async () => {
  const realNow = Date.now,
    realUuid = crypto.randomUUID;
  let outside = 0;
  Date.now = () => (outside++, realNow());
  crypto.randomUUID = () => (outside++, realUuid.call(crypto));
  try {
    const { library } = fresh({ at: 40, step: 2, prefix: 'made' });
    const a = await library.create({ doc: build('A') });
    const v = await library.snapshot(a.id);
    const copy = await library.duplicate(a.id);
    await library.save(a.id, build('A2'));
    await library.rename(copy.id, 'Other');
    await library.remove(copy.id);
    await library.restore(copy.id);
    await library.adoptLegacy(JSON.stringify(build('Old key')));
    assert.deepEqual([a.id, v.id, copy.id], ['made-1', 'made-2', 'made-3']);
    assert.deepEqual([a.created, v.time, copy.created], [42, 44, 46]);
    assert.deepEqual(
      (await library.list()).map((p) => [p.id, p.created, p.modified]),
      [
        ['made-4', 54, 54],
        ['made-3', 46, 50],
        ['made-1', 42, 48],
      ],
    );
    assert.equal(outside, 0, 'the real clock and the real id maker were never used');
  } finally {
    Date.now = realNow;
    crypto.randomUUID = realUuid;
  }
});
test('a library made without a clock or an id maker uses the real ones', async () => {
  const library = new Library(memoryStore());
  const before = Date.now();
  const made = await library.create({ doc: build() });
  assert.match(made.id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.ok(made.created >= before && made.created <= Date.now());
});
test('a clock that goes backwards does not reorder the list', async () => {
  const { library, clock } = fresh({ at: 100000 });
  const a = await library.create({ doc: build('A') }),
    b = await library.create({ doc: build('B') }),
    c = await library.create({ doc: build('C') });
  clock.time = 500;
  const savedA = await library.save(a.id, build('A'));
  clock.time = 20;
  const savedB = await library.save(b.id, build('B'));
  assert.deepEqual(names(await library.list()), ['B', 'A', 'C']);
  assert.ok(savedA.modified > c.modified && savedB.modified > savedA.modified);
  // Once the clock is ahead again its own readings are used.
  clock.time = 900000;
  assert.equal((await library.save(c.id, build('C'))).modified, 900010);
});
test('a clock that goes backwards does not make a snapshot drop the wrong versions', async () => {
  const { library, clock } = fresh({ at: 1000000 });
  const p = await library.create({ doc: build('P') });
  const taken = [];
  for (let i = 0; i < 26; i++) {
    clock.time -= 5000;
    taken.push(await library.snapshot(p.id));
  }
  const kept = await library.versions(p.id);
  assert.deepEqual(
    kept.map((v) => v.id),
    taken
      .slice(-20)
      .reverse()
      .map((v) => v.id),
  );
});
test('a clock that goes backwards does not make the trash forget a fresh deletion', async () => {
  const { library, clock } = fresh({ at: 1000000 });
  const p = await library.create({ doc: build('P') });
  const weekAgo = clock.time - 7 * 24 * 3600 * 1000;
  clock.time -= 365 * 24 * 3600 * 1000;
  await library.remove(p.id);
  assert.equal(await library.emptyTrash({ olderThan: weekAgo }), 0);
  assert.equal((await library.restore(p.id)).name, 'P');
});
test('a clock that stands still, or tells nonsense, still gives every change its own later time', async () => {
  const { library, clock } = fresh({ at: 777, step: 0 });
  const a = await library.create({ doc: build('A') }),
    b = await library.create({ doc: build('B') }),
    c = await library.create({ doc: build('C') });
  assert.deepEqual([a.created, b.created, c.created], [777, 778, 779]);
  assert.deepEqual(names(await library.list()), ['C', 'B', 'A']);
  clock.time = NaN;
  assert.equal((await library.save(a.id, build('A'))).modified, 780);
  clock.time = Infinity;
  assert.equal((await library.save(b.id, build('B'))).modified, 781);
  // A number no date can hold is nonsense too. Taken at its word, nothing added to it would ever be later.
  clock.time = 1e300;
  assert.equal((await library.save(c.id, build('C'))).modified, 782);
  clock.time = -1e300;
  assert.equal((await library.save(a.id, build('A'))).modified, 783);
  clock.time = 8.64e15;
  assert.equal((await library.save(b.id, build('B'))).modified, 8.64e15, 'the last moment a date can hold is a time');
  assert.equal((await library.save(c.id, build('C'))).modified, 8.64e15 + 1);
  assert.deepEqual(names(await library.list()), ['C', 'B', 'A']);
  const mute = new Library(memoryStore(), { now: () => undefined, id: () => 'only' });
  assert.equal(Number.isFinite((await mute.create({ doc: build() })).created), true);
});
test('an id maker that repeats itself never overwrites a project or a version', async () => {
  let n = 0;
  const sequence = ['a', 'a', 'a', 'b', 'v', 'v', 'w'];
  const library = new Library(memoryStore(), { now: () => ++n, id: () => sequence.shift() ?? 'stuck' });
  const first = await library.create({ doc: build('First') }),
    second = await library.create({ doc: build('Second') });
  assert.deepEqual([first.id, second.id], ['a', 'b']);
  assert.deepEqual([(await library.snapshot('a')).id, (await library.snapshot('a')).id], ['v', 'w']);
  // An id maker that is stuck is reported, and nothing is written over.
  await library.create({ doc: build('Takes the last free id') });
  await assert.rejects(library.create({ doc: build('No id left') }), { name: 'LibraryError', code: 'storage' });
  assert.deepEqual(names(await library.list()), ['Takes the last free id', 'Second', 'First']);
  // A removed project keeps its id too.
  const reuse = new Library(memoryStore(), { now: () => ++n, id: () => 'same' });
  const only = await reuse.create({ doc: build('Only') });
  await reuse.remove(only.id);
  await assert.rejects(reuse.create({ doc: build('Would shadow the trash') }), { code: 'storage' });
});
test('an id maker that gives something that is no id is asked again, and never believed', async () => {
  // A number would do as a key in IndexedDB, and the project stored under it could never be opened again.
  const given = [7, undefined, '', { toString: () => 'object' }, 'good'];
  let n = 0;
  const { library, store } = fresh();
  const patient = new Library(store, { now: () => ++n, id: () => given.shift() });
  assert.equal((await patient.create({ doc: build('Patient') })).id, 'good');
  const before = await dump(store);
  for (const call of [() => patient.create({ doc: build('No id at all') }), () => patient.snapshot('good')])
    await assert.rejects(call, (err) => {
      assert.ok(err instanceof LibraryError);
      assert.equal(err.code, 'storage');
      assert.match(err.message, /new id could not be made/);
      return true;
    });
  assert.deepEqual(await dump(store), before);
  assert.deepEqual(names(await library.list()), ['Patient']);
});

// --- Batches and failures ---

// Wraps a store and records every batch it is asked for.
function recording(store) {
  const batches = [];
  return {
    batches,
    get: (name, key) => store.get(name, key),
    all: (name) => store.all(name),
    batch: (ops) => (batches.push(ops), store.batch(ops)),
  };
}
test('every change is written in one batch, however many records it touches', async () => {
  const store = recording(memoryStore());
  const { library } = fresh({ store });
  const batchesOf = async (call) => {
    const from = store.batches.length;
    const result = await call();
    return { result, made: store.batches.slice(from) };
  };
  const shape = (ops) => ops.map((op) => ('put' in op ? `put ${op.put}` : `delete ${op.delete}`)).sort();
  const one = async (name, call, expected) => {
    const { result, made } = await batchesOf(call);
    assert.equal(made.length, expected === null ? 0 : 1, `${name} made ${made.length} batches`);
    if (expected) assert.deepEqual(shape(made[0]), expected.sort(), name);
    return result;
  };
  // A project is two records, its summary and its doc, and the clock makes three.
  const project = ['put projects', 'put meta', 'put meta'];
  const a = await one('create', () => library.create({ doc: build('A') }), project);
  await one('open', () => library.open(a.id), ['put meta']);
  await one('open again', () => library.open(a.id), null);
  await one('save', () => library.save(a.id, build('A', 3)), project);
  await one('rename', () => library.rename(a.id, 'Alpha'), ['put projects', 'put meta']);
  await one('setThumb', () => library.setThumb(a.id, picture()), ['put projects']);
  await one('duplicate', () => library.duplicate(a.id), project);
  // A version is two records, its entry in the list and its doc, and the clock makes three.
  const version = ['put versions', 'put meta', 'put meta'];
  for (let i = 0; i < 20; i++) await one('snapshot', () => library.snapshot(a.id), version);
  await one('snapshot past the limit', () => library.snapshot(a.id), [...version, 'delete versions', 'delete meta']);
  await one('remove', () => library.remove(a.id), ['put trash', 'delete projects', 'delete meta', 'put meta']);
  await one('restore', () => library.restore(a.id), ['put projects', 'delete trash', 'put meta']);
  await one('remove', () => library.remove(a.id), ['put trash', 'delete projects', 'delete meta', 'put meta']);
  await one('emptyTrash', () => library.emptyTrash({ olderThan: Infinity }), [
    'delete trash',
    ...Array(20).fill('delete versions'),
    ...Array(20).fill('delete meta'),
    'delete meta',
  ]);
  const doomed = await library.create({ doc: build('Doomed') });
  await library.snapshot(doomed.id);
  await library.open(doomed.id);
  await one('forget', () => library.forget(doomed.id), [
    ...['delete projects', 'delete trash', 'delete meta', 'delete meta'],
    ...['delete versions', 'delete meta'],
  ]);
  await one('emptyTrash with nothing to forget', () => library.emptyTrash({ olderThan: Infinity }), null);
  const text = JSON.stringify(build('Legacy'));
  await one('adoptLegacy', () => library.adoptLegacy(text), [...project, 'put meta', 'put meta']);
  await one('adoptLegacy again', () => library.adoptLegacy(text), null);
  await one('noteLegacy', () => library.noteLegacy('mirrored text'), ['put meta']);
  await one('noteLegacy again', () => library.noteLegacy('mirrored text'), null);
  const b = await one('create', () => library.create({ doc: build('B') }), project);
  const kept = await one('snapshot', () => library.snapshot(b.id), version);
  await one('list', () => library.list(), null);
  await one('read', () => library.read(b.id), null);
  await one('trashed', () => library.trashed(), null);
  await one('current', () => library.current(), null);
  await one('versions', () => library.versions(b.id), null);
  await one('version', () => library.version(kept.id), null);
});
test('a batch that fails, wherever it fails, leaves the library as it was and rejects with the cause', async () => {
  const boom = new Error('the disk is full');
  // The steps a library goes through in a long session. Each makes at most one batch.
  const legacy = JSON.stringify(build('From the old key', 3)),
    edited = JSON.stringify(build('From the old key', 4));
  const steps = [
    (l) => l.create({ doc: build('A', 2) }),
    // The one call that settles all the same: see the test on a device with no room.
    async (l) => {
      await l.open('id-1');
      if ((await l.current()) !== 'id-1') throw new LibraryError('storage', 'open could not be saved', { cause: boom });
    },
    (l) => l.save('id-1', build('A', 3)),
    (l) => l.snapshot('id-1', { label: 'Kept' }),
    (l) => l.rename('id-1', 'Alpha'),
    (l) => l.setThumb('id-1', picture()),
    (l) => l.duplicate('id-1'),
    ...Array.from({ length: 22 }, () => (l) => l.snapshot('id-1')),
    (l) => l.remove('id-1'),
    (l) => l.restore('id-1'),
    (l) => l.remove('id-3'),
    (l) => l.emptyTrash({ olderThan: Infinity }),
    (l) => l.adoptLegacy(legacy),
    (l) => l.noteLegacy('what the studio mirrored'),
    (l) => l.adoptLegacy(edited),
    (l) => l.remove('id-1'),
    (l) => l.emptyTrash({ olderThan: Infinity }),
    async (l) => l.forget((await l.list())[0].id),
  ];
  // The run with nothing failing: what the store holds after each step.
  const reference = [];
  {
    const { library, store } = fresh();
    for (const step of steps) {
      await step(library);
      reference.push(await dump(store));
    }
  }
  const total = await (async () => {
    const store = recording(memoryStore());
    const { library } = fresh({ store });
    for (const step of steps) await step(library);
    return store.batches.length;
  })();
  assert.ok(total >= steps.length - 2, 'nearly every step writes');
  for (let failAt = 1; failAt <= total; failAt++) {
    const inner = memoryStore();
    let calls = 0,
      failed = 0;
    const store = {
      get: (name, key) => inner.get(name, key),
      all: (name) => inner.all(name),
      batch: async (ops) => {
        if (++calls === failAt) throw boom;
        return inner.batch(ops);
      },
    };
    const { library, clock, ids } = fresh({ store });
    for (let i = 0; i < steps.length; i++) {
      const before = await dump(inner),
        rewind = { time: clock.time, n: ids.n };
      try {
        await steps[i](library);
      } catch (err) {
        failed++;
        assert.ok(err instanceof LibraryError, `step ${i}: ${err}`);
        assert.equal(err.code, 'storage');
        assert.equal(err.cause, boom);
        assert.match(err.message, /could not be saved/);
        assert.deepEqual(await dump(inner), before, `step ${i} left something behind when batch ${failAt} failed`);
        // The same step again, with the clock and the ids where they were, now goes through.
        clock.time = rewind.time;
        ids.n = rewind.n;
        await steps[i](library);
      }
      assert.deepEqual(await dump(inner), reference[i], `after step ${i} with batch ${failAt} failing`);
    }
    assert.equal(failed, 1, `batch ${failAt} failed exactly once`);
  }
});
test('a store that cannot be read rejects with "storage" carrying the cause', async () => {
  const inner = memoryStore();
  const { library } = fresh({ store: inner });
  const a = await library.create({ doc: build('A') });
  const boom = new Error('the database went away');
  const broken = {
    get: async () => {
      throw boom;
    },
    all: () => Promise.reject(boom),
    batch: (ops) => inner.batch(ops),
  };
  const blind = fresh({ store: broken }).library;
  const calls = [
    () => blind.list(),
    () => blind.open(a.id),
    () => blind.read(a.id),
    () => blind.trashed(),
    () => blind.current(),
    () => blind.create({ doc: build() }),
    () => blind.save(a.id, build()),
    () => blind.rename(a.id, 'B'),
    () => blind.duplicate(a.id),
    () => blind.remove(a.id),
    () => blind.restore(a.id),
    () => blind.emptyTrash({ olderThan: 5 }),
    () => blind.forget(a.id),
    () => blind.snapshot(a.id),
    () => blind.versions(a.id),
    () => blind.version('v'),
    () => blind.setThumb(a.id, null),
    () => blind.adoptLegacy(JSON.stringify(build())),
    () => blind.noteLegacy('text'),
  ];
  for (const call of calls)
    await assert.rejects(call, (err) => {
      assert.ok(err instanceof LibraryError);
      assert.equal(err.code, 'storage');
      assert.equal(err.cause, boom);
      assert.match(err.message, /could not be read/);
      return true;
    });
  assert.deepEqual(names(await library.list()), ['A']);
});
test('a doc that cannot be read is a storage failure, and not a project that is gone', async () => {
  const inner = memoryStore();
  const p = await fresh({ store: inner }).library.create({ doc: build('Still here') });
  const before = await dump(inner);
  const boom = new Error('the database went away');
  const store = {
    ...inner,
    get: (name, key) => (key.startsWith('project:') ? Promise.reject(boom) : inner.get(name, key)),
  };
  const { library } = fresh({ store, prefix: 'other' });
  for (const call of ['open', 'read', 'duplicate', 'snapshot'])
    await assert.rejects(library[call](p.id), { name: 'LibraryError', code: 'storage', cause: boom }, call);
  assert.deepEqual(await dump(inner), before);
});
test('a doc that cannot be stored is refused as a storage failure and the saved build stays', async () => {
  const { library, store } = fresh();
  const a = await library.create({ doc: build('A', 2) });
  const before = await dump(store);
  const bad = { ...build('B', 9), callback: () => {} };
  for (const call of [() => library.save(a.id, bad), () => library.create({ doc: bad })])
    await assert.rejects(call, (err) => {
      assert.equal(err.code, 'storage');
      assert.equal(err.cause.name, 'DataCloneError');
      return true;
    });
  assert.deepEqual(await dump(store), before);
});

// --- The memory store ---

test('the memory store answers like a database: copies in, copies out, nothing for a missing key', async () => {
  const store = memoryStore();
  const row = { id: 'k', list: [1, 2], when: new Date(5), picture: picture('p') };
  await store.batch([{ put: 'projects', value: row }]);
  row.list.push(3);
  const got = await store.get('projects', 'k');
  assert.deepEqual(got.list, [1, 2]);
  assert.deepEqual(got.when, new Date(5));
  assert.equal(await got.picture.text(), 'p');
  got.list.push(4);
  assert.deepEqual((await store.get('projects', 'k')).list, [1, 2]);
  assert.deepEqual((await store.all('projects'))[0].list, [1, 2]);
  (await store.all('projects'))[0].list.push(5);
  assert.deepEqual((await store.all('projects'))[0].list, [1, 2]);
  assert.equal(await store.get('projects', 'missing'), undefined);
  assert.deepEqual(await store.all('trash'), []);
  await store.batch([
    { delete: 'projects', key: 'k' },
    { delete: 'projects', key: 'never there' },
  ]);
  assert.deepEqual(await store.all('projects'), []);
  await store.batch([]);
});
test('a memory store batch happens completely or not at all', async () => {
  const store = memoryStore();
  await store.batch([{ put: 'projects', value: { id: 'kept', n: 1 } }]);
  const attempts = [
    [
      { put: 'projects', value: { id: 'new', n: 2 } },
      { delete: 'projects', key: 'kept' },
      { put: 'versions', value: { id: 'v', cannotBeCopied: () => {} } },
      { put: 'meta', value: { id: 'after' } },
    ],
    [
      { put: 'projects', value: { id: 'new' } },
      { put: 'no such store', value: { id: 'x' } },
    ],
    [
      { delete: 'projects', key: 'kept' },
      { delete: 'no such store', key: 'x' },
    ],
    [
      { put: 'projects', value: { id: 'new' } },
      { put: 'projects', value: { noId: true } },
    ],
    [
      { put: 'projects', value: { id: 'new' } },
      { put: 'projects', value: null },
    ],
    [{ put: 'projects', value: { id: 'new' } }, { neither: 'put nor delete' }],
  ];
  for (const ops of attempts) {
    await assert.rejects(store.batch(ops));
    assert.deepEqual(await store.all('projects'), [{ id: 'kept', n: 1 }]);
    assert.deepEqual(await store.all('versions'), []);
    assert.deepEqual(await store.all('meta'), []);
  }
  await assert.rejects(store.get('no such store', 'k'));
  await assert.rejects(store.all('no such store'));
});
test('two memory stores share nothing', async () => {
  const a = memoryStore(),
    b = memoryStore();
  await a.batch([{ put: 'projects', value: { id: 'only in a' } }]);
  assert.deepEqual(await b.all('projects'), []);
});

// --- Calls that overlap ---

// A store that answers after a short, uneven wait, the way a real database does.
function slow(store) {
  let n = 0;
  const later = (work) => new Promise((resolve) => setTimeout(resolve, (n++ * 7) % 4)).then(work);
  return {
    get: (name, key) => later(() => store.get(name, key)),
    all: (name) => later(() => store.all(name)),
    batch: (ops) => later(() => store.batch(ops)),
  };
}
test('calls made without waiting for each other happen in the order they were made', async () => {
  const inner = memoryStore();
  const { library } = fresh({ store: slow(inner) });
  const made = library.create({ doc: build('v0') });
  const early = library.list();
  const { id } = await made;
  assert.deepEqual(names(await early), ['v0'], 'a list asked for after a create sees it');
  const saves = Array.from({ length: 12 }, (_, i) => library.save(id, build(`v${i + 1}`, i)));
  const removed = library.remove(id);
  const late = assert.rejects(library.save(id, build('written after the delete')), gone);
  const listed = library.list();
  await Promise.all([...saves, removed, late]);
  assert.deepEqual(await listed, []);
  const state = await dump(inner);
  assert.deepEqual(state.projects, []);
  assert.equal(state.trash.length, 1);
  assert.equal(state.trash[0].project.name, 'v12', 'the last save before the delete is the one in the trash');
  assert.deepEqual((await library.restore(id)).name, 'v12');
});
test('a call that fails does not hold up or spoil the calls after it', async () => {
  const { library } = fresh({ store: slow(memoryStore()) });
  const results = await Promise.allSettled([
    library.create({ doc: build('One') }),
    library.rename('missing', 'Name'),
    library.create({ name: '  ', doc: build() }),
    library.create({ doc: build('Two') }),
    library.list(),
  ]);
  assert.deepEqual(
    results.map((r) => r.status),
    ['fulfilled', 'rejected', 'rejected', 'fulfilled', 'fulfilled'],
  );
  assert.deepEqual(names(results[4].value), ['Two', 'One']);
});

// --- What another tab can leave behind ---

test('restoring a project that was saved again after it was deleted keeps the newer copy', async () => {
  // A save in one tab can land just after a delete in another: the store has no way to refuse it. The project is then
  // both in the library and in the trash, and the copy in the library is the newer one.
  const { library, store } = fresh();
  const p = await library.create({ doc: build('Before the delete', 1) });
  await library.open(p.id);
  const live = await store.get('projects', p.id);
  await library.remove(p.id);
  await store.batch([{ put: 'projects', value: { ...live, name: 'After the delete', modified: 99999 } }]);
  const restored = await library.restore(p.id);
  assert.equal(restored.name, 'After the delete');
  assert.deepEqual(names(await library.list()), ['After the delete']);
  assert.deepEqual((await dump(store)).trash, []);
  assert.equal(await library.current(), p.id);
});
test('emptying the trash never deletes the versions of a project that is in the library again', async () => {
  const { library, store } = fresh();
  const p = await library.create({ doc: build('Twice') });
  const version = await library.snapshot(p.id, { label: 'Keep me' });
  const live = await store.get('projects', p.id);
  await library.remove(p.id);
  await store.batch([{ put: 'projects', value: live }]);
  assert.equal(await library.emptyTrash({ olderThan: Infinity }), 1);
  assert.deepEqual(await library.versions(p.id), [version]);
  assert.deepEqual((await library.version(version.id)).doc, build('Twice'));
});
test('current answers null when the project it remembers is no longer in the library', async () => {
  const { library, store } = fresh();
  const p = await library.create({ doc: build() });
  await library.open(p.id);
  await store.batch([{ delete: 'projects', key: p.id }]);
  assert.equal(await library.current(), null);
});
test('projects two tabs changed at one moment are listed in one order, whichever the store gives first', async () => {
  // Two tabs can both read the clock before either writes it, and stamp two changes with one time.
  const listed = [];
  for (const made of [
    ['a', 'b', 'c'],
    ['c', 'a', 'b'],
  ]) {
    const store = memoryStore();
    let next;
    const library = new Library(store, { now: () => 1000, id: () => next });
    for (const id of made) {
      next = id;
      await library.create({ doc: build(`Project ${id}`) });
    }
    const rows = await store.all('projects');
    await store.batch(rows.map((row) => ({ put: 'projects', value: { ...row, modified: 5000 } })));
    assert.deepEqual(
      (await store.all('projects')).map((row) => row.id),
      made,
      'this store gives them in the order they were made',
    );
    listed.push((await library.list()).map((p) => p.id));
  }
  assert.deepEqual(listed[0], listed[1]);
});
test('a version another tab pushes out while it is being read is gone, not a version without its doc', async () => {
  // Reading a version takes more than one read, and another tab's snapshots can land between them.
  const inner = memoryStore();
  const p = await fresh({ store: inner }).library.create({ doc: build('Busy', 2) });
  const here = fresh({ store: inner, at: 2000, prefix: 'here' }).library,
    there = fresh({ store: inner, at: 3000, prefix: 'there' }).library;
  const version = await here.snapshot(p.id);
  let between = false;
  const store = {
    get: async (name, key) => {
      const row = await inner.get(name, key);
      if (name === 'versions' && key === version.id && !between) {
        between = true;
        for (let i = 0; i < 20; i++) await there.snapshot(p.id);
      }
      return row;
    },
    all: (name) => inner.all(name),
    batch: (ops) => inner.batch(ops),
  };
  await assert.rejects(fresh({ store }).library.version(version.id), gone);
  assert.equal(between, true);
  assert.equal((await here.versions(p.id)).length, 20);
});

// Two tabs on one database, each with a library of its own, over a store that lets one caller in at a time across both
// of them, as the IndexedDB one does. `turns` counts how often a caller had to be let in.
function twoTabs() {
  const inner = memoryStore(),
    seen = { turns: 0, inside: 0, most: 0 };
  let last = Promise.resolve();
  const store = {
    ...slow(inner),
    exclusive: (work) => {
      const result = last.then(async () => {
        seen.turns++;
        seen.most = Math.max(seen.most, ++seen.inside);
        try {
          return await work();
        } finally {
          seen.inside--;
        }
      });
      last = result.catch(() => {});
      return result;
    },
  };
  return {
    seen,
    inner,
    here: fresh({ store, prefix: 'here' }).library,
    there: fresh({ store, prefix: 'there' }).library,
  };
}
test('a save in one tab is never written over by what another tab does to the same project', async () => {
  const others = {
    rename: (l, id) => l.rename(id, 'Renamed'),
    setThumb: (l, id) => l.setThumb(id, picture()),
    remove: (l, id) => l.remove(id),
  };
  for (const [what, other] of Object.entries(others))
    for (const saveFirst of [true, false]) {
      const { here, there, seen } = twoTabs();
      const { id } = await here.create({ doc: build('Shared', 1) });
      const both = saveFirst
        ? [here.save(id, build('Shared', 9)), other(there, id)]
        : [other(there, id), here.save(id, build('Shared', 9))];
      const settled = await Promise.allSettled(both);
      const saved = settled[saveFirst ? 0 : 1];
      if (what === 'remove') await there.restore(id);
      const kept = (await there.open(id)).pieces;
      if (what === 'remove' && !saveFirst) {
        assert.equal(saved.reason?.code, 'gone', 'a save after the delete is refused');
        assert.equal(kept, 1);
      } else {
        assert.equal(saved.status, 'fulfilled', what);
        assert.equal(kept, 9, `the save survives ${what}, asked for ${saveFirst ? 'after' : 'before'} it`);
      }
      assert.equal(seen.most, 1);
    }
});
test('two tabs cannot leave half of a project behind, or bring back one that was forgotten', async () => {
  const forget = async (l, id) => {
    await l.remove(id);
    await l.emptyTrash({ olderThan: Infinity });
  };
  // A save or a snapshot against a delete for good: refused or forgotten with the project, and nothing left over.
  const others = [
    (l, id) => l.save(id, build('Shared', 9)),
    (l, id) => l.snapshot(id, { label: 'Mine' }),
    (l, id) => l.rename(id, 'Mine'),
  ];
  const atOnce = (l, id) => l.forget(id);
  for (const [other, end] of others.flatMap((call) => [
    [call, forget],
    [call, atOnce],
  ])) {
    const { here, there, inner } = twoTabs();
    const { id } = await here.create({ doc: build('Shared', 1) });
    await Promise.allSettled([end(there, id), other(here, id)]);
    const state = await dump(inner);
    assert.deepEqual([state.projects, state.versions, state.trash], [[], [], []]);
    assert.deepEqual(
      state.meta.map((row) => row.id),
      ['clock'],
    );
  }
  // Emptying the trash against a restore: the project is back with its versions, or it is gone.
  const { here, there } = twoTabs();
  const { id } = await here.create({ doc: build('Shared', 1) });
  await here.snapshot(id, { label: 'Kept' });
  await here.remove(id);
  const [, restored] = await Promise.allSettled([there.emptyTrash({ olderThan: Infinity }), here.restore(id)]);
  assert.equal(restored.reason?.code, 'gone');
  assert.deepEqual(await here.list(), []);
});
test('no two calls made at one moment on one store leave a build in pieces', async () => {
  // Two libraries straight on a memory store, and every pair of calls about one project, from the library and from the
  // trash. Whatever each of them answers, what is left has to be whole.
  const calls = {
    open: (l) => l.open('id-1'),
    save: (l) => l.save('id-1', build('Saved', 9)),
    rename: (l) => l.rename('id-1', 'Renamed'),
    setThumb: (l) => l.setThumb('id-1', picture()),
    duplicate: (l) => l.duplicate('id-1'),
    snapshot: (l) => l.snapshot('id-1', { reason: 'opened' }),
    remove: (l) => l.remove('id-1'),
    restore: (l) => l.restore('id-1'),
    forget: (l) => l.forget('id-1'),
    'forget, only from the trash': (l) => l.forget('id-1', { onlyTrashed: true }),
    emptyTrash: (l) => l.emptyTrash({ olderThan: Infinity }),
  };
  for (const from of ['library', 'trash'])
    for (const [one, first] of Object.entries(calls))
      for (const [two, second] of Object.entries(calls)) {
        const store = memoryStore(),
          what = `${one} and ${two}, from the ${from}`;
        const { library: here } = fresh({ store });
        const there = fresh({ store, prefix: 'there', at: 5000 }).library;
        await here.create({ doc: build('Shared', 1) });
        await here.snapshot('id-1', { label: 'Kept' });
        if (from === 'trash') await here.remove('id-1');
        await Promise.allSettled([first(here), second(there)]);
        await assertWhole(store, what);
        const [live, trash] = [await store.all('projects'), await store.all('trash')];
        const summaries = [...live, ...trash.map((entry) => entry.project)];
        const ids = summaries.map((p) => p.id);
        assert.equal(new Set(ids).size, ids.length, `${what}: in one place only`);
        for (const v of await store.all('versions'))
          assert.ok(ids.includes(v.project), `${what}: a version of nothing`);
        for (const p of summaries)
          assert.equal((await store.get('meta', `project:${p.id}`)).doc.bricks.length, p.pieces, what);
      }
});
test('two tabs that start at the same moment adopt the old build once', async () => {
  const { here, there } = twoTabs();
  const text = oldKey('Tower', 5);
  const statuses = (await Promise.all([here.adoptLegacy(text), there.adoptLegacy(text)])).map((r) => r.status);
  assert.deepEqual(statuses.sort(), ['adopted', 'seen']);
  assert.deepEqual(names(await here.list()), ['Tower']);
});
test('two tabs that mirror at the same moment leave the newest note on the text that is in the key', async () => {
  const { here, there } = twoTabs();
  let key;
  const texts = Array.from({ length: 10 }, (_, i) => oldKey('Mirrored', i));
  await Promise.all(texts.map((text, i) => (i % 3 ? here : there).noteLegacy(text, () => (key = text))));
  assert.deepEqual(await here.adoptLegacy(key), { status: 'seen' });
});
test('every call takes its turn among the tabs, and one that is not given a turn says so', async () => {
  const { here, seen } = twoTabs();
  const { id } = await here.create({ doc: build('A') });
  const version = await here.snapshot(id);
  const from = seen.turns;
  await here.list();
  await here.current();
  await here.versions(id);
  await here.version(version.id);
  await here.open(id);
  await here.read(id);
  await here.trashed();
  assert.equal(seen.turns - from, 7);
  const cause = new DOMException('The document is not fully active.', 'InvalidStateError');
  const shut = fresh({ store: { ...memoryStore(), exclusive: () => Promise.reject(cause) } }).library;
  await assert.rejects(shut.list(), (err) => {
    assert.ok(err instanceof LibraryError);
    assert.equal(err.code, 'storage');
    assert.equal(err.cause, cause);
    return true;
  });
});

// --- The build people already have ---

const oldKey = (name, pieces = 3, extra = {}) => JSON.stringify(build(name, pieces, extra));

test('the first legacy text becomes a project named after its doc, and the current project', async () => {
  const { library } = fresh();
  const text = oldKey('My first build', 4, { keptField: [1, 2] });
  const result = await library.adoptLegacy(text);
  assert.equal(result.status, 'adopted');
  assert.equal(result.migration, true);
  assert.deepEqual(result.project, (await library.list())[0]);
  assert.equal(result.project.name, 'My first build');
  assert.equal(result.project.pieces, 4);
  assert.equal(await library.current(), result.project.id);
  assert.deepEqual((await library.open(result.project.id)).doc, JSON.parse(text));
});
test('the same legacy text a second time changes nothing', async () => {
  const { library, store } = fresh();
  const text = oldKey('Once');
  await library.adoptLegacy(text);
  const before = await dump(store);
  assert.deepEqual(await library.adoptLegacy(text), { status: 'seen' });
  assert.deepEqual(await library.adoptLegacy(text), { status: 'seen' });
  assert.deepEqual(await dump(store), before);
  // Asked twice at once, it is still adopted once.
  const twice = fresh().library;
  const [one, two] = await Promise.all([twice.adoptLegacy(text), twice.adoptLegacy(text)]);
  assert.deepEqual([one.status, two.status], ['adopted', 'seen']);
  assert.equal((await twice.list()).length, 1);
});
test('two texts are never taken for one another, however little is between them', async () => {
  // Telling a text the library has seen from one it has not is all that keeps an older version's edit from being
  // passed over. Each of these is as long as the first and differs from it in a way a careless comparison would miss.
  const first = oldKey('Castle AB');
  const others = {
    'one character': oldKey('Castle AC'),
    'the same characters in another order': oldKey('Castle BA'),
    // The first letter is U+0141 where the first text has U+0041.
    'a character that differs only in its high byte': oldKey('Castle \u0141B'),
    'a piece in another place': first.replace('"x":0', '"x":1'),
  };
  // UTF-8 has one spelling for every half of a surrogate pair, so a hash taken over it would call these two the same.
  const halves = fresh().library;
  await halves.noteLegacy(oldKey('Castle').replace('Castle', 'Cast\ud83c'));
  assert.equal((await halves.adoptLegacy(oldKey('Castle').replace('Castle', 'Cast\ud83d'))).status, 'adopted');
  // Two long builds of one length that differ only in the last piece.
  const long = oldKey('Long', 3000),
    end = long.lastIndexOf('"r":0'),
    turned = long.slice(0, end) + '"r":1' + long.slice(end + 5);
  assert.equal(turned.length, long.length);
  assert.ok(end > 200_000);
  const whole = fresh().library;
  await whole.noteLegacy(long);
  assert.equal((await whole.adoptLegacy(turned)).status, 'adopted');
  const { library } = fresh();
  assert.equal((await library.adoptLegacy(first)).status, 'adopted');
  for (const [what, text] of Object.entries(others)) {
    assert.equal(text.length, first.length, what);
    assert.notEqual(text, first, what);
    assert.equal((await library.adoptLegacy(text)).status, 'adopted', what);
    assert.deepEqual(await library.adoptLegacy(text), { status: 'seen' }, what);
  }
  assert.equal((await library.list()).length, 5);
  // The same holds for a text the studio said it wrote itself.
  const noted = fresh().library;
  await noted.noteLegacy(first);
  assert.deepEqual(await noted.adoptLegacy(first), { status: 'seen' });
  for (const [what, text] of Object.entries(others)) {
    await noted.noteLegacy(first);
    assert.equal((await noted.adoptLegacy(text)).status, 'adopted', what);
  }
});
test('no legacy text changes nothing', async () => {
  const { library, store } = fresh();
  assert.deepEqual(await library.adoptLegacy(null), { status: 'none' });
  assert.deepEqual(await library.adoptLegacy(undefined), { status: 'none' });
  assert.deepEqual(await library.adoptLegacy(), { status: 'none' });
  assert.deepEqual(await dump(store), { projects: [], versions: [], trash: [], meta: [] });
});
test('legacy text that does not parse changes nothing and is reported, not thrown', async () => {
  const { library, store } = fresh();
  for (const nonsense of [
    '',
    '   ',
    '{',
    'not json at all',
    '{"format":"bricklab","bricks":[',
    'undefined',
    '\u0000',
  ]) {
    const result = await library.adoptLegacy(nonsense);
    assert.equal(result.status, 'unreadable', JSON.stringify(nonsense));
    assert.match(result.problem, /could not be read/);
  }
  assert.equal((await library.adoptLegacy(42)).status, 'unreadable');
  assert.equal((await library.adoptLegacy({ format: 'bricklab', bricks: [] })).status, 'unreadable');
  assert.deepEqual(await dump(store), { projects: [], versions: [], trash: [], meta: [] });
  // Nonsense is not remembered either: it is reported again the next time.
  assert.equal((await library.adoptLegacy('{')).status, 'unreadable');
});
test('legacy text that parses but is not a build changes nothing and is reported', async () => {
  const { library, store } = fresh();
  const notBuilds = [
    'null',
    '7',
    '"bricklab"',
    '[]',
    '[{"format":"bricklab","bricks":[]}]',
    '{}',
    '{"format":"bricklab"}',
    '{"format":"bricklab","bricks":{}}',
    '{"format":"bricklab","bricks":"none"}',
    '{"format":"lego","bricks":[]}',
    '{"bricks":[]}',
  ];
  for (const text of notBuilds) {
    const result = await library.adoptLegacy(text);
    assert.equal(result.status, 'unreadable', text);
    assert.match(result.problem, /not a Bricklab build/);
  }
  assert.deepEqual(await dump(store), { projects: [], versions: [], trash: [], meta: [] });
});
test('text an older version changed becomes a new project marked as such, and neither copy is lost', async () => {
  const { library } = fresh();
  const migrated = (await library.adoptLegacy(oldKey('Castle', 3))).project;
  await library.save(migrated.id, build('Castle', 10));
  const edited = oldKey('Castle', 5);
  const result = await library.adoptLegacy(edited);
  assert.equal(result.status, 'adopted');
  assert.equal(result.migration, false);
  assert.equal(result.project.name, 'Castle' + EARLIER);
  assert.notEqual(result.project.id, migrated.id);
  assert.equal(await library.current(), result.project.id);
  assert.deepEqual(
    (await library.list()).map((p) => [p.name, p.pieces]),
    [
      ['Castle' + EARLIER, 5],
      ['Castle', 10],
    ],
  );
  assert.deepEqual((await library.open(result.project.id)).doc, JSON.parse(edited));
  assert.equal((await library.open(migrated.id)).doc.bricks.length, 10);
  assert.deepEqual(await library.adoptLegacy(edited), { status: 'seen' });
  // The older version going back to the text the library adopted first is an edit too: that text is not what the key
  // held last.
  assert.equal((await library.adoptLegacy(oldKey('Castle', 3))).status, 'adopted');
});
test('an older version that goes back to a build the studio mirrored before has edited it, and it is kept', async () => {
  // The usual way there: after a revert, the piece placed last is deleted. The key then holds, to the letter, what the
  // new version mirrored one piece earlier.
  const { library } = fresh();
  const studio = new Model();
  const place = () =>
    assert.equal(studio.add({ part: 'b24', x: 0, y: studio.bricks.length * 3, z: 0, r: 0, color: '#f4c747' }), null);
  const text = () => JSON.stringify(studio.serialize());
  studio.name = 'Castle';
  place();
  place();
  const { project } = await library.adoptLegacy(text());
  for (let i = 0; i < 3; i++) {
    place();
    await library.save(project.id, studio.serialize());
    await library.noteLegacy(text());
  }
  assert.deepEqual(await library.adoptLegacy(text()), { status: 'seen' });
  // The older version: the key is all it knows.
  const old = Object.assign(new Model(), validateProject(JSON.parse(text())));
  old.remove(old.bricks.at(-1).id);
  const found = JSON.stringify(old.serialize());
  const result = await library.adoptLegacy(found);
  assert.equal(result.status, 'adopted');
  assert.equal(result.migration, false);
  assert.deepEqual((await library.open(result.project.id)).doc, JSON.parse(found));
  assert.deepEqual(
    (await library.list()).map((p) => [p.name, p.pieces]),
    [
      ['Castle' + EARLIER, 4],
      ['Castle', 5],
    ],
  );
  assert.deepEqual(await library.adoptLegacy(found), { status: 'seen' });
});
test('a text noted again counts as the newest, however many were noted since the first time', async () => {
  const { library } = fresh();
  for (let i = 0; i < 40; i++) await library.noteLegacy(oldKey('Mine', i));
  await library.noteLegacy(oldKey('Mine', 0));
  assert.deepEqual(await library.adoptLegacy(oldKey('Mine', 0)), { status: 'seen' });
});
test('noteLegacy writes the key itself when it is told how, after the note and before the next call', async () => {
  const { library, store } = fresh({ store: slow(memoryStore()) });
  let key = null;
  const noted = async () => (await store.get('meta', 'legacy'))?.hash;
  const writes = [];
  const mirror = (text) => library.noteLegacy(text, () => ((key = text), writes.push(text)));
  await Promise.all([mirror(oldKey('A', 1)), mirror(oldKey('A', 2)), mirror(oldKey('A', 3))]);
  assert.deepEqual(writes, [oldKey('A', 1), oldKey('A', 2), oldKey('A', 3)]);
  assert.deepEqual(await library.adoptLegacy(key), { status: 'seen' });
  // The note is there by the time the key is written.
  let atWrite;
  const before = await noted();
  await library.noteLegacy(oldKey('A', 4), () => (atWrite = noted()));
  assert.notEqual(await atWrite, before);
  assert.equal(await atWrite, await noted());
  // A text that is noted already is written all the same: another tab may have put something else in the key.
  let again = 0;
  await library.noteLegacy(oldKey('A', 4), () => again++);
  assert.equal(again, 1);
  await assert.rejects(library.noteLegacy(oldKey('A', 5), 'not a function'), TypeError);
});
test('a key that could not be written still holds the studio’s own text, and is not taken for an edit', async () => {
  // The old storage can be full where IndexedDB is not. The build goes on being saved and the key stays as it was.
  const { library, store } = fresh();
  const mine = await library.create({ doc: build('Mine', 0) });
  await library.open(mine.id);
  const quota = new DOMException('The quota has been exceeded.', 'QuotaExceededError');
  const refuse = () => {
    throw quota;
  };
  // With nothing noted before, a failed write leaves nothing noted.
  await assert.rejects(library.noteLegacy(oldKey('Mine', 9), refuse), (err) => err === quota);
  assert.equal(await store.get('meta', 'legacy'), undefined);
  let key;
  await library.noteLegacy(oldKey('Mine', 0), () => (key = oldKey('Mine', 0)));
  for (let i = 1; i <= 40; i++) {
    await library.save(mine.id, build('Mine', i));
    await assert.rejects(library.noteLegacy(oldKey('Mine', i), refuse), (err) => err === quota);
  }
  assert.deepEqual(await library.adoptLegacy(key), { status: 'seen' });
  assert.equal(await library.current(), mine.id);
  assert.deepEqual(
    (await library.list()).map((p) => [p.name, p.pieces]),
    [['Mine', 40]],
  );
});
test('when neither the key nor the note can be written, the caller hears about the key', async () => {
  const inner = memoryStore();
  let left = Infinity;
  const { library } = fresh({
    store: {
      get: (name, key) => inner.get(name, key),
      all: (name) => inner.all(name),
      batch: async (ops) => {
        if (left-- <= 0) throw new Error('the database is full too');
        return inner.batch(ops);
      },
    },
  });
  await library.noteLegacy(oldKey('Mine', 1));
  left = 1;
  const quota = new DOMException('The quota has been exceeded.', 'QuotaExceededError');
  const refused = library.noteLegacy(oldKey('Mine', 2), () => {
    throw quota;
  });
  await assert.rejects(refused, (err) => err === quota);
  // And a key is not written when the note could not be.
  let written = false;
  await assert.rejects(
    library.noteLegacy(oldKey('Mine', 3), () => (written = true)),
    { name: 'LibraryError', code: 'storage' },
  );
  assert.equal(written, false);
});
test('text the studio wrote to the old key itself is never taken for an edit by an older version', async () => {
  const { library, store } = fresh();
  const migrated = (await library.adoptLegacy(oldKey('Castle', 3))).project;
  const mirrored = oldKey('Castle', 4);
  assert.equal(await library.noteLegacy(mirrored), undefined);
  const before = await dump(store);
  assert.deepEqual(await library.adoptLegacy(mirrored), { status: 'seen' });
  assert.deepEqual(await dump(store), before);
  assert.equal(await library.current(), migrated.id);
  await library.noteLegacy(null);
  await library.noteLegacy(undefined);
  assert.deepEqual(await dump(store), before);
  await assert.rejects(library.noteLegacy(42), TypeError);
});
test('a library that only ever mirrored to the old key still marks what an older version wrote there', async () => {
  const { library } = fresh();
  const own = await library.create({ doc: build('Started here') });
  await library.open(own.id);
  await library.noteLegacy(oldKey('Started here', 2));
  const result = await library.adoptLegacy(oldKey('Started here', 6));
  assert.equal(result.migration, false);
  assert.equal(result.project.name, 'Started here' + EARLIER);
});
test('the mark of an earlier version fits in 60 characters and is not added twice', async () => {
  const { library } = fresh();
  await library.noteLegacy('anything');
  const long = (await library.adoptLegacy(oldKey('L'.repeat(60)))).project;
  assert.equal(long.name, 'L'.repeat(34) + EARLIER);
  assert.equal(long.name.length, 60);
  const again = (await library.adoptLegacy(oldKey('Castle' + EARLIER))).project;
  assert.equal(again.name, 'Castle' + EARLIER);
  const blank = (await library.adoptLegacy(oldKey('   '))).project;
  assert.equal(blank.name, 'Untitled build' + EARLIER);
});
test('a legacy build with a blank name, or one the studio would refuse, is still adopted', async () => {
  const first = fresh().library;
  assert.equal((await first.adoptLegacy(oldKey(' \t '))).project.name, 'Untitled build');
  const second = fresh().library;
  const odd = '{"format":"bricklab","version":99,"bricks":[{"part":"no such part"}],"name":7}';
  const result = await second.adoptLegacy(odd);
  assert.equal(result.status, 'adopted');
  assert.equal(result.project.name, 'Untitled build');
  assert.equal(result.project.pieces, 1);
  assert.deepEqual((await second.open(result.project.id)).doc, JSON.parse(odd));
});
test('only the text the key should hold is known, so the record of it never grows', async () => {
  const { library, store } = fresh();
  const original = oldKey('Original');
  await library.adoptLegacy(original);
  const record = async () => (await store.all('meta')).find((row) => row.id === 'legacy');
  const size = JSON.stringify(await record()).length;
  for (let i = 0; i < 100; i++) await library.noteLegacy(oldKey('Original', i % 7));
  assert.equal(JSON.stringify(await record()).length, size);
  assert.deepEqual(await library.adoptLegacy(oldKey('Original', 99 % 7)), { status: 'seen' });
  // The studio has written over that text many times. If the key holds it now, somebody else put it there.
  assert.equal((await library.adoptLegacy(original)).status, 'adopted');
});
test('if adopting fails halfway nothing is remembered, so the next start adopts it', async () => {
  const inner = memoryStore();
  let fail = true;
  const store = {
    get: (name, key) => inner.get(name, key),
    all: (name) => inner.all(name),
    batch: async (ops) => {
      if (fail) throw new Error('quota');
      return inner.batch(ops);
    },
  };
  const { library } = fresh({ store });
  const text = oldKey('Survivor');
  await assert.rejects(library.adoptLegacy(text), { name: 'LibraryError', code: 'storage' });
  assert.deepEqual(await dump(inner), { projects: [], versions: [], trash: [], meta: [] });
  fail = false;
  const result = await library.adoptLegacy(text);
  assert.equal(result.status, 'adopted');
  assert.equal(result.migration, true);
});
test('a 4 MB legacy text is adopted if it is a build and reported if it is nonsense, without taking long', async () => {
  const { library } = fresh();
  const start = performance.now();
  const nonsense = await library.adoptLegacy('x'.repeat(4_000_000));
  assert.equal(nonsense.status, 'unreadable');
  assert.ok(nonsense.problem.length < 300, 'the report does not quote the text back');
  const huge = oldKey('Huge', 3, { padding: 'p'.repeat(4_000_000) });
  const adopted = await library.adoptLegacy(huge);
  assert.equal(adopted.status, 'adopted');
  assert.equal(adopted.project.name, 'Huge');
  assert.deepEqual(await library.adoptLegacy(huge), { status: 'seen' });
  assert.equal((await library.open(adopted.project.id)).doc.padding.length, 4_000_000);
  const ms = performance.now() - start;
  console.log('4 MB legacy texts: nonsense reported, build adopted, seen again and opened in', Math.round(ms), 'ms');
  assert.ok(ms < NEVER_THIS_LONG);
});

// --- Size ---

test('a build of 10,000 pieces is saved, versioned, copied, listed and opened without taking long', async () => {
  const { library } = fresh();
  const big = build('Big', 10_000);
  const start = performance.now();
  const made = await library.create({ doc: big });
  for (let i = 0; i < 5; i++) await library.save(made.id, big);
  await library.snapshot(made.id);
  await library.duplicate(made.id);
  const list = await library.list();
  const opened = await library.open(made.id);
  const ms = Math.round(performance.now() - start);
  assert.deepEqual(
    list.map((p) => p.pieces),
    [10_000, 10_000],
  );
  assert.equal(opened.doc.bricks.length, 10_000);
  assert.deepEqual(opened.doc.bricks[9_999], big.bricks[9_999]);
  console.log('10,000 pieces (%d KB as JSON): 10 library calls in %d ms', JSON.stringify(big).length >> 10, ms);
  assert.ok(ms < NEVER_THIS_LONG);
});

// --- A long random session against a simple model ---

// What the library should hold, written as plainly as possible: maps and arrays, no stores, no batches.
class Expected {
  projects = new Map();
  trash = new Map();
  versions = [];
  current = null;
  last = -Infinity;
  newest = null;
  tick(now) {
    this.last = now > this.last ? now : this.last + 1;
    return this.last;
  }
  summary(id) {
    const { name, created, modified, pieces, thumb } = this.projects.get(id);
    return { id, name, created, modified, pieces, thumb };
  }
  live(id) {
    if (!this.projects.has(id)) throw 'gone';
    return this.projects.get(id);
  }
  list() {
    return [...this.projects.keys()].map((id) => this.summary(id)).sort((a, b) => b.modified - a.modified);
  }
  create(id, now, { name, doc }) {
    const called = name == null ? (clean(doc.name) ?? 'Untitled build') : clean(name);
    if (called === null) throw 'name';
    const time = this.tick(now);
    this.projects.set(id, { name: called, created: time, modified: time, pieces: doc.bricks.length, thumb: null, doc });
    return this.summary(id);
  }
  open(id) {
    const p = this.live(id);
    this.current = id;
    return { ...this.summary(id), doc: p.doc };
  }
  save(id, now, doc) {
    const p = this.live(id);
    Object.assign(p, { name: clean(doc.name) ?? p.name, pieces: doc.bricks.length, modified: this.tick(now), doc });
    return this.summary(id);
  }
  rename(id, now, name) {
    if (clean(name) === null) throw 'name';
    const p = this.live(id);
    Object.assign(p, { name: clean(name), modified: this.tick(now) });
    return this.summary(id);
  }
  duplicate(id, now, copyId) {
    const p = this.live(id);
    const used = new Set([...this.projects.values()].map((o) => o.name));
    const base = p.name.match(/^(.+) copy( \d+)?$/)?.[1] ?? p.name;
    let n = 1,
      name;
    do {
      const ending = n === 1 ? ' copy' : ` copy ${n}`;
      name =
        [...base]
          .slice(0, 60 - ending.length)
          .join('')
          .trimEnd() + ending;
      n++;
    } while (used.has(name));
    const time = this.tick(now);
    this.projects.set(copyId, { ...p, name, created: time, modified: time });
    return this.summary(copyId);
  }
  remove(id, now) {
    if (this.trash.has(id) && !this.projects.has(id)) return undefined;
    const p = this.live(id);
    this.trash.set(id, { project: p, deleted: this.tick(now), wasCurrent: this.current === id });
    this.projects.delete(id);
    if (this.current === id) this.current = null;
    return undefined;
  }
  restore(id) {
    const entry = this.trash.get(id);
    if (!entry) return this.live(id) && this.summary(id);
    this.trash.delete(id);
    this.projects.set(id, entry.project);
    if (entry.wasCurrent && this.current === null) this.current = id;
    return this.summary(id);
  }
  trashed() {
    return [...this.trash]
      .map(([id, { project, deleted }]) => ({
        id,
        name: project.name,
        pieces: project.pieces,
        deleted,
        thumb: project.thumb,
      }))
      .sort((a, b) => b.deleted - a.deleted);
  }
  read(id) {
    const p = this.live(id);
    return { ...this.summary(id), doc: p.doc };
  }
  emptyTrash(olderThan) {
    const forgotten = [...this.trash].filter(([, entry]) => entry.deleted < olderThan).map(([id]) => id);
    for (const id of forgotten) this.trash.delete(id);
    this.versions = this.versions.filter((v) => !forgotten.includes(v.project));
    return forgotten.length;
  }
  forget(id) {
    if (!this.projects.has(id) && !this.trash.has(id)) throw 'gone';
    this.projects.delete(id);
    this.trash.delete(id);
    this.versions = this.versions.filter((v) => v.project !== id);
    if (this.current === id) this.current = null;
    return undefined;
  }
  snapshot(id, now, versionId, { label, reason }) {
    if (label !== null && clean(label) === null) throw 'name';
    const p = this.live(id);
    const version = {
      id: versionId,
      project: id,
      time: this.tick(now),
      label: label === null ? null : clean(label),
      reason: reason ?? null,
      pieces: p.pieces,
      doc: p.doc,
    };
    this.versions.push(version);
    const unlabelled = this.versions.filter((v) => v.project === id && v.label === null),
      start = unlabelled.filter((v) => v.reason === 'opened').at(-1),
      loose = unlabelled.filter((v) => v !== start);
    const dropped = loose.slice(0, Math.max(0, loose.length - 20));
    this.versions = this.versions.filter((v) => !dropped.includes(v));
    return brief(version);
  }
  versionsOf(id) {
    this.live(id);
    return this.versions
      .filter((v) => v.project === id)
      .reverse()
      .map(brief);
  }
  version(versionId) {
    const v = this.versions.find((o) => o.id === versionId);
    if (!v || !this.projects.has(v.project)) throw 'gone';
    return { ...brief(v), project: v.project, doc: v.doc };
  }
  setThumb(id, thumb) {
    this.live(id).thumb = thumb;
    return this.summary(id);
  }
  adoptLegacy(raw, now, id) {
    if (raw === null) return { status: 'none' };
    if (this.newest === raw) return { status: 'seen' };
    let doc;
    try {
      doc = JSON.parse(raw);
    } catch {
      return { status: 'unreadable' };
    }
    if (doc?.format !== 'bricklab' || !Array.isArray(doc.bricks)) return { status: 'unreadable' };
    const migration = this.newest === null,
      base = clean(doc.name) ?? 'Untitled build',
      name =
        migration || base.endsWith(EARLIER)
          ? base
          : [...base]
              .slice(0, 60 - EARLIER.length)
              .join('')
              .trimEnd() + EARLIER,
      time = this.tick(now);
    this.projects.set(id, { name, created: time, modified: time, pieces: doc.bricks.length, thumb: null, doc });
    this.current = id;
    this.newest = raw;
    return { status: 'adopted', migration, project: this.summary(id) };
  }
  noteLegacy(raw) {
    this.newest = raw;
    return undefined;
  }
}
const brief = ({ id, time, label, reason, pieces }) => ({ id, time, label, reason, pieces });
// How often the random session makes each call.
const WEIGHTS = {
  create: 2,
  save: 3,
  rename: 1,
  duplicate: 1,
  remove: 1,
  restore: 1,
  emptyTrash: 1,
  forget: 1,
  snapshot: 3,
  version: 1,
  setThumb: 1,
  open: 2,
  read: 1,
  adoptLegacy: 1,
  noteLegacy: 1,
};
const OPS = Object.keys(WEIGHTS),
  OPS_BY_WEIGHT = OPS.flatMap((op) => Array(WEIGHTS[op]).fill(op));
// The names the random session uses, each with what it should be stored as (null: refused as empty).
const NAMES = new Map([
  ['House', 'House'],
  ['  Two   words ', 'Two words'],
  ['Tab\tand\nnewline', 'Tab and newline'],
  ['', null],
  ['   \u00a0 ', null],
  ['🏠 home 🏡', '🏠 home 🏡'],
  ['L'.repeat(120), 'L'.repeat(60)],
  ['L'.repeat(56) + ' copy', 'L'.repeat(56) + ' cop'],
  ['House copy', 'House copy'],
  ['House copy 2', 'House copy 2'],
  ['Barn', 'Barn'],
  [`Barn${EARLIER}`, `Barn${EARLIER}`],
]);
const clean = (name) => (typeof name === 'string' ? (NAMES.has(name) ? NAMES.get(name) : name) : null);
function rng(seed) {
  let s = seed >>> 0 || 1;
  return (n) => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return s % n;
  };
}
async function comparable(value) {
  if (Array.isArray(value)) return Promise.all(value.map(comparable));
  if (value && typeof value === 'object' && 'thumb' in value) return showPicture({ ...value });
  if (value?.project) return { ...value, project: await comparable(value.project) };
  return value;
}
for (const seed of [1, 2, 3, 4, 5, 6])
  test(`400 random operations leave the library holding what a simple model holds (seed ${seed})`, async () => {
    const rnd = rng(seed * 7919),
      pick = (list) => list[rnd(list.length)];
    let time = 1_000_000,
      made = 0,
      lastId = null;
    // Half of the sessions run on a store that gives records in the order of their ids, as IndexedDB does.
    const store = seed % 2 ? memoryStore() : byId(memoryStore());
    const library = new Library(store, { now: () => time, id: () => (lastId = `r${++made}`) });
    const model = new Expected();
    const nameList = [...NAMES.keys()];
    const randomDoc = () => build(pick(nameList), rnd(6), rnd(3) ? {} : { extra: { n: rnd(100) } });
    const legacyTexts = [
      ...Array.from({ length: 6 }, (_, i) => JSON.stringify(build(pick(nameList), i))),
      '{ not json',
      '{"format":"other","bricks":[]}',
      null,
    ];
    const someId = (...pools) => {
      const known = pools.flatMap((pool) => [...pool]);
      return rnd(12) === 0 || !known.length ? pick(['ghost', 'r0', '']) : pick(known);
    };
    const liveIds = () => model.projects.keys(),
      trashIds = () => model.trash.keys(),
      versionIds = () => model.versions.map((v) => v.id);
    const counts = {};
    let ahead = 0,
      behind = 0;
    for (let step = 0; step < 400; step++) {
      // The clock mostly moves on, sometimes stands still and sometimes jumps back.
      const mood = rnd(10);
      time += mood === 0 ? -rnd(5000) : mood === 1 ? 0 : rnd(2000);
      const now = time;
      if (now > model.last) ahead++;
      else behind++;
      const op = pick(OPS_BY_WEIGHT);
      let real, expected;
      if (op === 'create') {
        const args = { doc: randomDoc(), ...(rnd(2) ? { name: pick(nameList) } : {}) };
        real = () => library.create(args);
        expected = () => model.create(lastId, now, args);
      } else if (op === 'save') {
        const id = someId(liveIds(), trashIds()),
          doc = randomDoc();
        real = () => library.save(id, doc);
        expected = () => model.save(id, now, doc);
      } else if (op === 'rename') {
        const id = someId(liveIds()),
          name = pick(nameList);
        real = () => library.rename(id, name);
        expected = () => model.rename(id, now, name);
      } else if (op === 'duplicate') {
        const id = someId(liveIds());
        real = () => library.duplicate(id);
        expected = () => model.duplicate(id, now, lastId);
      } else if (op === 'remove') {
        const id = someId(liveIds(), liveIds(), trashIds());
        real = () => library.remove(id);
        expected = () => model.remove(id, now);
      } else if (op === 'restore') {
        const id = someId(trashIds(), trashIds(), liveIds());
        real = () => library.restore(id);
        expected = () => model.restore(id);
      } else if (op === 'emptyTrash') {
        const olderThan = rnd(4) === 0 ? Infinity : model.last - rnd(4000);
        real = () => library.emptyTrash({ olderThan });
        expected = () => model.emptyTrash(olderThan);
      } else if (op === 'forget') {
        const id = someId(liveIds(), trashIds());
        real = () => library.forget(id);
        expected = () => model.forget(id);
      } else if (op === 'snapshot') {
        const id = someId(liveIds(), liveIds(), trashIds()),
          options = {
            label: rnd(5) === 0 ? pick(nameList) : null,
            reason: pick(['auto', 'manual', 'opened', undefined]),
          };
        real = () => library.snapshot(id, options);
        expected = () => model.snapshot(id, now, lastId, options);
      } else if (op === 'version') {
        const id = someId(versionIds());
        real = () => library.version(id);
        expected = () => model.version(id);
      } else if (op === 'setThumb') {
        const id = someId(liveIds()),
          text = rnd(4) === 0 ? null : `picture ${step}`;
        real = () => library.setThumb(id, text === null ? null : picture(text));
        expected = () => model.setThumb(id, text === null ? null : { type: 'image/png', text });
      } else if (op === 'open') {
        const id = someId(liveIds(), liveIds(), trashIds());
        real = () => library.open(id);
        expected = () => model.open(id);
      } else if (op === 'read') {
        const id = someId(liveIds(), liveIds(), trashIds());
        real = () => library.read(id);
        expected = () => model.read(id);
      } else if (op === 'adoptLegacy') {
        const raw = pick(legacyTexts);
        real = async () => {
          const result = await library.adoptLegacy(raw);
          return result.status === 'unreadable' ? { status: 'unreadable' } : result;
        };
        expected = () => model.adoptLegacy(raw, now, lastId);
      } else {
        const raw = pick(legacyTexts.slice(0, 7));
        real = () => library.noteLegacy(raw);
        expected = () => model.noteLegacy(raw);
      }
      // The library goes first, so the model can be told which id it drew.
      let got, want;
      try {
        got = { value: await comparable(await real()) };
      } catch (err) {
        assert.ok(err instanceof LibraryError, `step ${step} ${op}: ${err?.stack}`);
        got = { refused: err.code };
      }
      try {
        want = { value: expected() };
      } catch (code) {
        assert.equal(typeof code, 'string', `the model broke at step ${step} ${op}: ${code?.stack}`);
        want = { refused: code };
      }
      assert.deepEqual(got, want, `step ${step}: ${op}`);
      const kind = got.refused ? `${op} refused (${got.refused})` : op;
      counts[kind] = (counts[kind] ?? 0) + 1;
      // After every step the library answers as the model does, and the store holds no record the model cannot explain.
      assert.deepEqual(await comparable(await library.list()), model.list(), `list after step ${step} (${op})`);
      assert.equal(await library.current(), model.current, `current after step ${step} (${op})`);
      for (const id of model.projects.keys())
        assert.deepEqual(await library.versions(id), model.versionsOf(id), `versions of ${id} after step ${step}`);
      assert.equal((await store.all('projects')).length, model.projects.size, `projects stored after step ${step}`);
      assert.equal((await store.all('trash')).length, model.trash.size, `trash stored after step ${step}`);
      assert.equal((await store.all('versions')).length, model.versions.length, `versions stored after step ${step}`);
      // The docs are records of their own: one for every project, trashed project and version, and none left over.
      await assertWhole(store, `after step ${step} (${op})`);
      assert.deepEqual(
        await comparable(await library.trashed()),
        model.trashed(),
        `trashed after step ${step} (${op})`,
      );
    }
    // Every doc, at the end: each project and each version still holds exactly what was last put in it.
    for (const [id, p] of model.projects) assert.deepEqual((await library.open(id)).doc, p.doc);
    for (const v of model.versions) {
      if (model.projects.has(v.project)) assert.deepEqual((await library.version(v.id)).doc, v.doc);
      else await assert.rejects(library.version(v.id), gone);
    }
    for (const [id, entry] of model.trash) {
      await assert.rejects(library.open(id), gone);
      assert.deepEqual((await library.restore(id)).name, entry.project.name);
      assert.deepEqual((await library.open(id)).doc, entry.project.doc);
    }
    // Back from the trash, versions included: by now every version the model holds belongs to a project in the list.
    for (const v of model.versions) assert.deepEqual((await library.version(v.id)).doc, v.doc);
    // The session is only worth something if it reached every kind of call, and the refusals too.
    for (const op of OPS) assert.ok(counts[op] > 0, `${op} never went through in this session`);
    const refusals = Object.keys(counts).filter((kind) => kind.includes('refused'));
    assert.ok(refusals.length >= 8, `only ${refusals} were refused`);
    assert.ok(ahead > 50 && behind > 50, `the clock was ahead ${ahead} times and behind ${behind} times`);
  });
