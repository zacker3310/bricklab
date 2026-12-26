// The pictures of builds (dist/src/pictures.js): what makes two builds look alike, what is kept of a picture, and that a
// picture goes with its build and with no other. The browser's database behind it is in e2e/build-pictures.spec.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Pictures, lookOf, lookOfDoc } from '../dist/src/pictures.js';
import { openPictures } from '../dist/src/pictures-idb.js';
import { Model } from '../dist/src/model.js';

const FULL = new DOMException('The disk is full.', 'QuotaExceededError');
const bytes = (text) => new TextEncoder().encode(text).buffer;
const textOf = (record) => record && new TextDecoder().decode(record.jpeg);
// A database in memory. `broken` is what every call of a kind fails with, and `asked` counts the calls.
function database(rows = []) {
  const held = new Map(rows.map((row) => [row.id, row])),
    db = { held, broken: {}, asked: { open: 0 } };
  const call =
    (kind, work) =>
    async (...args) => {
      db.asked[kind] = (db.asked[kind] ?? 0) + 1;
      if (db.broken[kind]) throw db.broken[kind];
      return work(...args);
    };
  db.open = call('open', () => ({
    get: call('get', (id) => structuredClone(held.get(id))),
    keys: call('keys', () => [...held.keys()]),
    put: call('put', (row) => void held.set(row.id, structuredClone(row))),
    drop: call('drop', (ids) => ids.forEach((id) => held.delete(id))),
    clear: call('clear', () => held.clear()),
  }));
  return db;
}
const album = (db, log = []) => new Pictures({ openStore: db.open, log: (...what) => log.push(what), now: () => 5 });
const living = (...ids) => {
  const ask = async () => new Set(ids);
  return ask;
};

test('two builds look alike when the same pieces stand in the same places on the same ground, whatever else differs', () => {
  const model = new Model({ gravity: false }),
    look = () => lookOf(model);
  model.add({ part: 'b24', x: 0, y: 0, z: 0, r: 0, color: '#f4c747' });
  const first = look();
  assert.match(first, /^[0-9a-f]{16}$/);
  model.transaction(() => (model.name = 'Another name'), 'Rename build');
  assert.equal(look(), first);
  const { id } = model.bricks[0],
    seen = new Set([first]);
  for (const patch of [
    { x: 1 },
    { y: 1 },
    { z: 1 },
    { r: 1 },
    { color: '#ef6454' },
    { part: 'p24' },
    { dx: 10 },
    { dz: 10 },
  ]) {
    const model = new Model({ gravity: false });
    model.bricks = [{ id, part: 'b24', x: 0, y: 0, z: 0, r: 0, color: '#f4c747', ...patch }];
    seen.add(lookOf(model));
  }
  assert.equal(seen.size, 9);
  assert.equal(model.setPlate(48), null);
  assert.notEqual(look(), first);
  model.undo();
  assert.equal(look(), first);
});

test('a picture is kept with the look it shows, and a later one takes its place under another key', async () => {
  const db = database(),
    pictures = album(db);
  assert.equal(await pictures.look('a'), null);
  assert.equal(await pictures.put('a', 'one', async () => bytes('first')), true);
  assert.equal(await pictures.look('a'), 'one');
  const first = await pictures.get('a');
  assert.equal(textOf(first), 'first');
  await pictures.put('a', 'two', async () => bytes('second'));
  const second = await pictures.get('a');
  assert.deepEqual([second.look, textOf(second)], ['two', 'second']);
  assert.notEqual(first.key, second.key);
  // The same look, taken again, is another picture too.
  await pictures.put('a', 'two', async () => bytes('third'));
  assert.notEqual((await pictures.get('a')).key, second.key);
  assert.equal(db.held.size, 1);
});

test('pictures are stored in the order they were taken, however long each takes to be made ready', async () => {
  const db = database(),
    pictures = album(db);
  let ready;
  const slow = pictures.put('a', 'one', () => new Promise((resolve) => (ready = () => resolve(bytes('first'))))),
    fast = pictures.put('a', 'two', async () => bytes('second')),
    copied = pictures.copy('a', 'b', async () => 'two');
  await new Promise(setImmediate);
  ready();
  await Promise.all([slow, fast, copied]);
  assert.equal(textOf(await pictures.get('a')), 'second');
  assert.equal(textOf(await pictures.get('b')), 'second', 'a copy made after it has the later one');
});

test('what is no picture is treated as none', async () => {
  const rows = [
    { id: 'text', look: 'one', time: 1, jpeg: 'text' },
    { id: 'bare' },
    { id: 'nothing', look: 'one', time: 1, jpeg: new ArrayBuffer(0) },
    { id: 'lookless', time: 1, jpeg: bytes('x') },
  ];
  const pictures = album(database(rows));
  for (const { id } of rows) assert.deepEqual([await pictures.get(id), await pictures.look(id)], [null, null], id);
});

test('a picture that is too large, empty or could not be made is not kept, and the one before it stays', async () => {
  const db = database(),
    pictures = album(db);
  await pictures.put('a', 'one', async () => bytes('first'));
  assert.equal(await pictures.put('a', 'two', async () => new ArrayBuffer(200_001)), false);
  assert.equal(await pictures.put('a', 'two', async () => null), false);
  assert.equal(
    await pictures.put('a', 'two', async () => {
      throw new Error('The renderer is gone.');
    }),
    false,
  );
  assert.equal(textOf(await pictures.get('a')), 'first');
  assert.equal(await pictures.put('a', 'two', async () => bytes('second')), true, 'the next one is kept');
});

test('a copy has the picture of the build it was made of where that shows the copy, or else none', async () => {
  const pictures = album(database()),
    looks = (look) => async () => look;
  await pictures.put('a', 'one', async () => bytes('first'));
  assert.equal(await pictures.copy('a', 'b', looks('one')), true);
  const { id, look, jpeg } = await pictures.get('b');
  assert.deepEqual([id, look, textOf({ jpeg })], ['b', 'one', 'first']);
  assert.equal(await pictures.copy('none', 'c', looks('one')), false);
  // The build went on since its picture was taken.
  assert.equal(await pictures.copy('a', 'd', looks('two')), false);
  const lost = async () => {
    throw new Error('The copy cannot be read.');
  };
  assert.equal(await pictures.copy('a', 'e', lost), false);
  for (const id of ['c', 'd', 'e']) assert.equal(await pictures.get(id), null, id);
});

test('a document looks as the build does that is made of it, whatever version it was saved in', () => {
  const model = new Model({ gravity: false }),
    doc = {
      format: 'bricklab',
      version: 1,
      name: 'T',
      bricks: [{ id: 'a', part: 'b24', x: 0, y: 0, z: 0, r: 1, color: '#f4c747' }],
    };
  model.replace(doc);
  const look = lookOf(model);
  assert.equal(lookOfDoc(doc), look);
  assert.equal(lookOfDoc(model.serialize()), look);
  assert.equal(model.setPlate(48), null);
  assert.notEqual(lookOfDoc(model.serialize()), look);
  assert.equal(lookOfDoc(model.serialize()), lookOf(model));
});

test('the pictures of builds that are gone are swept, and those of the others stay', async () => {
  const db = database(),
    pictures = album(db);
  for (const id of ['a', 'b', 'c']) await pictures.put(id, 'one', async () => bytes(id));
  assert.equal(await pictures.sweep(living('a', 'c')), 1);
  assert.deepEqual([...db.held.keys()], ['a', 'c']);
  assert.equal(await pictures.sweep(living('a', 'c', 'd')), 0);
  // An empty library is an answer like any other.
  assert.equal(await pictures.sweep(living()), 2);
  assert.equal(db.held.size, 0);
});

test('no answer from the library is no empty library, so nothing is swept', async () => {
  const db = database(),
    pictures = album(db);
  await pictures.put('a', 'one', async () => bytes('a'));
  const late = async () => {
    throw new Error('The library does not answer.');
  };
  for (const ask of [late, async () => null, async () => undefined, async () => []])
    assert.equal(await pictures.sweep(ask), 0);
  // One that is still loading has not answered either.
  pictures.sweep(() => new Promise(() => {}));
  await new Promise(setImmediate);
  assert.deepEqual([...db.held.keys()], ['a']);
  let asked = 0;
  const once = async () => {
    if (asked++) throw new Error('The library does not answer.');
    return new Set();
  };
  assert.equal(await pictures.sweep(once), 0, 'and it is asked twice');
  assert.deepEqual([...db.held.keys()], ['a']);
});

test('a build that is on its way between the trash and the library, or was only just made, keeps its picture', async () => {
  const db = database(),
    pictures = album(db);
  await pictures.put('a', 'one', async () => bytes('a'));
  let asked = 0;
  // Another tab restores it between the two halves of the first answer.
  assert.equal(await pictures.sweep(async () => new Set(asked++ ? ['a'] : [])), 0);
  assert.equal(asked, 2);
  // One that is made while the library is being asked was not there when the sweep began.
  const ask = async () => {
    db.held.set('new', { id: 'new', look: 'one', time: 1, jpeg: bytes('new') });
    return new Set(['a']);
  };
  assert.equal(await pictures.sweep(ask), 0);
  assert.deepEqual([...db.held.keys()], ['a', 'new']);
});

test('without a database, with one that fails and with one that never opens nothing is thrown and nothing waits', async () => {
  const log = [],
    db = database();
  db.broken.open = new DOMException('No databases here.', 'SecurityError');
  const none = album(db, log);
  assert.deepEqual([await none.look('a'), await none.get('a')], [null, null]);
  assert.equal(await none.put('a', 'one', async () => bytes('a')), false);
  assert.equal(await none.sweep(living()), 0);
  assert.equal(await none.clear(), false);
  assert.equal(await none.copy('a', 'b', async () => 'one'), false);
  assert.equal(none.off, true);
  assert.equal(db.asked.open, 1, 'it is not asked again and again');
  assert.equal(log.length, 1);

  const failing = album(Object.assign(db, database()));
  for (const kind of ['get', 'keys', 'put', 'drop', 'clear'])
    db.broken[kind] = new DOMException('Broken.', 'UnknownError');
  assert.deepEqual([await failing.look('a'), await failing.get('a')], [null, null]);
  assert.equal(await failing.put('a', 'one', async () => bytes('a')), false);
  assert.equal(await failing.sweep(living()), 0);
  assert.equal(await failing.clear(), false);

  const silent = new Pictures({ openStore: () => new Promise(() => {}), log() {}, patience: 5 });
  assert.equal(await silent.clear(), false, 'a save that waits for room goes on');
});

test('a device that is full takes no more pictures in this visit, and says nothing of it', async () => {
  const db = database(),
    log = [],
    pictures = album(db, log);
  await pictures.put('a', 'one', async () => bytes('a'));
  db.broken.put = FULL;
  assert.equal(await pictures.put('b', 'one', async () => bytes('b')), false);
  assert.equal(pictures.off, true);
  db.broken.put = null;
  assert.equal(await pictures.put('b', 'one', async () => bytes('b')), false);
  assert.equal(textOf(await pictures.get('a')), 'a', 'those there are can still be looked at');
});

test('pictures make room once: all go, none that was on its way comes after, and there is no second time', async () => {
  const db = database(),
    pictures = album(db);
  await pictures.put('a', 'one', async () => bytes('a'));
  let ready;
  const coming = pictures.put('b', 'one', () => new Promise((resolve) => (ready = () => resolve(bytes('b')))));
  await new Promise(setImmediate);
  assert.equal(await pictures.clear(), true, 'also while another picture is being made');
  ready();
  assert.equal(await coming, false);
  assert.equal(db.held.size, 0);
  assert.equal(await pictures.clear(), false, 'nothing is left to throw away');
});

// A browser that closes a database, as Chromium does on a full disk, may never answer what was under way on it.
test('what was asked of a database that the browser closes is refused, and the next call opens it again', async (t) => {
  const opened = [];
  class Connection extends EventTarget {
    close() {}
    transaction() {
      return { objectStore: () => ({ get: () => ({}), put: () => ({}) }) };
    }
  }
  t.after(() => delete globalThis.indexedDB);
  globalThis.indexedDB = {
    open() {
      const request = { result: new Connection() };
      opened.push(request.result);
      queueMicrotask(() => request.onsuccess());
      return request;
    },
  };
  const store = await openPictures(),
    under = [store.get('a'), store.put({ id: 'a' })].map((call) =>
      call.then(
        () => 'done',
        (err) => err.name,
      ),
    );
  await new Promise(setImmediate);
  opened[0].onclose();
  opened[0].dispatchEvent(new Event('close'));
  assert.deepEqual(await Promise.all(under), ['AbortError', 'AbortError']);
  store.get('a').catch(() => {});
  await new Promise(setImmediate);
  assert.equal(opened.length, 2);
});
