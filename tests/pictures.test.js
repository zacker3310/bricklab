// The pictures of builds (dist/src/pictures.js): what makes two builds look alike, what is kept of a picture, and that a
// picture goes with its build and with no other. The browser's files behind it are in e2e/build-pictures.spec.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { HINGE_VERSION } from '../dist/src/joints.js';
import { Pictures, isFull, lookOf, lookOfDoc } from '../dist/src/pictures.js';
import { Model } from '../dist/src/model.js';

const FULL = new DOMException('The disk is full.', 'QuotaExceededError');
const bytes = (text) => new TextEncoder().encode(text).buffer;
const textOf = (record) => record && new TextDecoder().decode(record.jpeg);
// Files in memory. `broken` is what every call of a kind fails with, and `asked` counts the calls.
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
  // The same look, after another one, is another picture too.
  await pictures.put('a', 'one', async () => bytes('third'));
  await pictures.put('a', 'two', async () => bytes('fourth'));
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

test('a turned hinge changes the look, by its angle and by what turns with it, and a closed one leaves the look alone', () => {
  const color = '#f4c747',
    bricks = [
      { id: 'post', part: 'hp11', x: 0, y: 3, z: 0, r: 0, color },
      { id: 'arm', part: 'ha14', x: 1, y: 3, z: 0, r: 0, color },
      { id: 'top', part: 'b11', x: 3, y: 6, z: 0, r: 0, color },
    ],
    build = (more = {}, list = bricks) => {
      const model = new Model({ gravity: false });
      model.replace({ format: 'bricklab', version: HINGE_VERSION, name: 'Gate', bricks: list, ...more });
      return model;
    },
    model = build(),
    closed = lookOf(model),
    seen = new Set([closed]);
  assert.equal(closed, lookOf({ plate: model.plate, bricks }), 'as it was before there were hinges');
  for (const angle of [450, 460, 900]) {
    assert.equal(model.setJoint({ a: 'post', b: 'arm', angle }), null);
    assert.equal(lookOfDoc(model.serialize()), lookOf(model));
    seen.add(lookOf(model));
  }
  assert.equal(seen.size, 4);
  // The same angle with the brick on the arm turned too.
  const grouped = build(
    { assemblies: [{ id: 'leaf', name: 'Leaf' }], joints: [{ a: 'post', b: 'arm', angle: 900 }] },
    bricks.map((b) => (b.id === 'post' ? b : { ...b, assembly: 'leaf' })),
  );
  assert.equal(grouped.joints.length, 1);
  assert.notEqual(lookOf(grouped), lookOf(model));
  // Ids are not to be seen.
  const renamed = build(
    { joints: [{ a: 'p', b: 'a', angle: 900 }] },
    bricks.map((b, i) => ({ ...b, id: 'pat'[i] })),
  );
  assert.equal(lookOf(renamed), lookOf(model));
  assert.equal(model.setJoint({ a: 'post', b: 'arm', angle: 0 }), null);
  assert.equal(lookOf(model), closed);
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

test('without a place for pictures, and with one that fails, nothing is thrown', async () => {
  const log = [],
    db = database();
  db.broken.open = new DOMException('No databases here.', 'SecurityError');
  const none = album(db, log);
  assert.deepEqual([await none.look('a'), await none.get('a')], [null, null]);
  assert.equal(await none.put('a', 'one', async () => bytes('a')), false);
  assert.equal(await none.sweep(living()), 0);
  none.giveWay();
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
  failing.giveWay();
  await new Promise(setImmediate);
});

test('a picture that cannot be written ends the pictures of this visit, and a full device loses all of them', async () => {
  for (const [why, left] of [
    [new DOMException('Not now.', 'InvalidStateError'), ['a']],
    [FULL, []],
  ]) {
    const db = database(),
      pictures = album(db);
    await pictures.put('a', 'one', async () => bytes('a'));
    db.broken.put = why;
    assert.equal(await pictures.put('b', 'one', async () => bytes('b')), false);
    assert.equal(pictures.off, true);
    delete db.broken.put;
    assert.equal(await pictures.put('b', 'two', async () => bytes('b')), false);
    assert.deepEqual([...db.held.keys()], left, why.name);
    // A save that finds the device full later on still gets the room.
    pictures.giveWay();
    await new Promise(setImmediate);
    assert.equal(db.held.size, 0);
  }
});

test('pictures give way at once: all go, and none that was on its way stays', async () => {
  const db = database(),
    pictures = album(db);
  await pictures.put('a', 'one', async () => bytes('a'));
  let ready;
  const made = pictures.put('b', 'one', () => new Promise((resolve) => (ready = () => resolve(bytes('b')))));
  await new Promise(setImmediate);
  const gone = pictures.giveWay();
  assert.equal(pictures.off, true);
  assert.equal(await gone, true);
  assert.equal(db.held.size, 0, 'also while another picture is being made');
  ready();
  assert.equal(await made, false);
  assert.equal(db.held.size, 0);
  assert.equal(await pictures.giveWay(), false, 'there is no second time');
  assert.equal(await album(database()).giveWay(), false, 'without a picture there is no more room than before');

  // One that is being written in that moment.
  const slow = database(),
    { open } = slow;
  let written;
  slow.open = async () => {
    const store = await open();
    return {
      ...store,
      put: async (row) => {
        await new Promise((resolve) => (written = resolve));
        return store.put(row);
      },
    };
  };
  const others = album(slow),
    writing = others.put('a', 'one', async () => bytes('a'));
  while (!written) await new Promise(setImmediate);
  others.giveWay();
  await new Promise(setImmediate);
  written();
  assert.equal(await writing, false);
  assert.equal(slow.held.size, 0);
});

test('pictures that another tab wrote after they had gone go too, as often as it takes', async () => {
  const db = database(),
    [mine, other] = [album(db), album(db)];
  await mine.put('a', 'one', async () => bytes('a'));
  assert.equal(await mine.giveWay(), true);
  await other.put('b', 'one', async () => bytes('b'));
  assert.equal(await mine.giveWay(), true);
  assert.equal(db.held.size, 0);
  assert.equal(await mine.giveWay(), false, 'and no more room is promised than there is');
});

test('a picture of what the kept one shows is not written again', async () => {
  const db = database(),
    pictures = album(db);
  await pictures.put('a', 'one', async () => bytes('a'));
  assert.equal(await pictures.put('a', 'one', async () => assert.fail('It is not made either.')), true);
  assert.equal(db.asked.put, 1);
});

test('only the picture that turned out to be none is dropped, and not one that came meanwhile', async () => {
  const db = database(),
    pictures = album(db);
  await pictures.put('a', 'one', async () => bytes('no image'));
  const { key } = await pictures.get('a');
  await pictures.put('a', 'two', async () => bytes('a'));
  await pictures.drop('a', key);
  assert.equal(textOf(await pictures.get('a')), 'a');
  await pictures.drop('a', (await pictures.get('a')).key);
  assert.equal(await pictures.get('a'), null);
});

test('a full device is known by every name that a browser has for it', () => {
  // What Chromium 161 said on a volume without room: to the write that found it, and to those after it.
  const lost = new DOMException('Connection is closing because of: IO error: ... NO_SPACE', 'UnknownError'),
    shut = new Error('The database could not be opened.', { cause: FULL });
  for (const err of [FULL, lost, shut, new DOMException('The browser closed the database.', 'AbortError')])
    assert.equal(isFull(err), true, err.message);
  for (const err of [new Error('Broken.'), new DOMException('Closed.', 'InvalidStateError'), undefined])
    assert.equal(isFull(err), false);
});
