// Which build is on the plate. `model.build` is an object that belongs to whoever opened the build. The model carries
// it through edits, undo and redo and never looks into it, and when another build comes onto the plate everyone who
// listens is handed the one that was left, which serialize() writes out as a document.
//
// The last test runs random sessions over four builds against a diary the test keeps for itself. They are seeded, so
// a failure names its seed and its step and can be run again:
//   OPEN_SEED=7 node --test tests/open.test.js
// OPEN_SESSIONS and OPEN_STEPS ask for a longer run than the default.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as lib from '../dist/src/model.js';
import { raised } from './identical/raised.js';
import { REFUSED, VALID, dataOf, textOf } from './fixtures/index.js';

const { COLORS, LIMIT, Model, starter, validateProject } = lib,
  // 0.12.0 with today's piece limit in it: raised.js says what that changes.
  { model: earlier } = await raised('oracle', ['params.js', 'model.js']),
  { Model: Earlier } = earlier;
const HEX = COLORS.map((c) => c[1]);
const at = (part, x, y, z, more = {}) => ({ part, x, y, z, r: 0, color: HEX[0], ...more });
const document = (name, bricks, more = {}) => ({ format: 'bricklab', version: 1, name, bricks, ...more });

// A document with something in every list a document has, and fields this version does not know.
const EVERYTHING = {
  format: 'bricklab',
  version: 2,
  name: 'Everything',
  bricks: [
    { id: 'a', ...at('b22', 0, 0, 0), assembly: 'pair' },
    { id: 'b', ...at('b22', 0, 3, 0), assembly: 'pair', decal: { text: 'x' } },
    { id: 'c', ...at('b11', 6, 0, 0) },
    { id: 'row/1/0', ...at('b11', 6, 0, 2), feature: 'row' },
  ],
  assemblies: [{ id: 'pair', name: 'Pair' }],
  parameters: [{ name: 'n', expr: '2' }],
  features: [{ id: 'row', name: 'Row', sources: ['c'], count: 'n', x: '0', y: '0', z: '2' }],
  note: { kept: [1, 2] },
  tag: 'mine',
};
const SMALL = document('Small', [{ id: 's', ...at('b24', 0, 0, 0) }]);
// As many small plates as asked for, side by side in layers.
const full = (name, color, count = LIMIT) =>
  document(
    name,
    Array.from({ length: count }, (_, i) => ({
      id: name + i,
      ...at('p11', (i % 32) - 16, Math.floor(i / 1024), (Math.floor(i / 32) % 32) - 16, { color }),
    })),
  );

// How a value reads, key order and hidden values included.
const text = (value) =>
  JSON.stringify(value, (k, v) => (v === undefined ? '<undefined>' : Object.is(v, -0) ? '<-0>' : v));
// What the plate holds at one moment.
const moment = (m) => ({ build: m.build, gravity: m.gravity, file: text(m.serialize()) });
function reads(m, was, what) {
  assert.equal(m.build, was.build, `${what}: which build is on the plate`);
  assert.equal(m.gravity, was.gravity, `${what}: gravity`);
  assert.equal(text(m.serialize()), was.file, `${what}: the document`);
}
// What a document reads like once it is open, or the error that refuses it, worked out without replace().
function opened(data, gravity) {
  try {
    const clean = validateProject(data, { gravity });
    return { file: text(Object.assign(new Model(), clean).serialize()) };
  } catch (error) {
    return { error };
  }
}

// Writes down every call a listener gets, with what it reads at that moment: the build it is handed and the plate.
function listen(m) {
  const calls = [],
    stop = m.onChange((...args) =>
      calls.push({ args, left: args[0] && text(m.serialize(args[0])), plate: moment(m), serialize: m.serialize }),
    );
  return { stop, take: () => calls.splice(0) };
}
// One change was heard, once, with the plate as it is now. `was` is the moment before it if another build was left, and
// nothing otherwise. Gives back what the listener was handed.
function heard(ear, m, was, what) {
  const calls = ear.take();
  assert.equal(calls.length, 1, `${what}: how often the listener was called`);
  const [{ args, left, plate }] = calls;
  reads(m, plate, `${what}: what the listener found on the plate`);
  assert.equal(args.length, 1, `${what}: how many arguments`);
  if (!was) return assert.equal(args[0], undefined, `${what}: no build was left`);
  assert.ok(args[0], `${what}: the build that was left`);
  assert.equal(args[0].build, was.build, `${what}: whose build was left`);
  assert.equal(args[0].gravity, was.gravity, `${what}: the gravity it was left with`);
  assert.equal(left, was.file, `${what}: what was left`);
  return args[0];
}
const silent = (ear, what) => assert.deepEqual(ear.take(), [], `${what}: nobody is called`);

// Everything an action that is refused has to leave alone, down to the very objects.
function held(m) {
  const { bricks, assemblies, parameters, features, extra } = m;
  return {
    ...moment(m),
    objects: [bricks, extra, ...bricks, ...assemblies, ...parameters, ...features],
    steps: [m.past, m.future].map((list) => [...list]),
    rest: [m.revision, m.supportPasses, m.undoLabel, m.redoLabel, m.fallen, ...m.lastAdded],
  };
}
function untouched(m, before, what) {
  const now = held(m);
  reads(m, before, what);
  assert.deepEqual(now.rest, before.rest, `${what}: revision, support walks, labels`);
  const same = (a, b) => a.length === b.length && a.every((o, i) => o === b[i]);
  assert.ok(same(now.objects, before.objects), `${what}: the document holds the very objects it held`);
  assert.ok(same(now.steps[0], before.steps[0]), `${what}: the steps to undo`);
  assert.ok(same(now.steps[1], before.steps[1]), `${what}: the steps to redo`);
}

// The clock decides whether two edits are one undo step, so a test that counts steps owns it.
let clock = 0;
function withClock(fn) {
  Object.defineProperty(performance, 'now', { value: () => clock, configurable: true, writable: true });
  try {
    return fn();
  } finally {
    delete performance.now;
  }
}

// A build that throws whatever is done to it: read, written to, listed, frozen, asked for its prototype.
const untouchable = () =>
  new Proxy(
    {},
    new Proxy(
      {},
      {
        get: (_, trap) => () => {
          throw Error(`somebody used "${trap}" on a build`);
        },
      },
    ),
  );

// One of everything that can happen to a build short of another one coming onto the plate, in this order, on
// EVERYTHING: what it is, how it is done, and whether it is a change.
const last = (m) => m.bricks.at(-1).id;
const nudge = (x) => (m) => m.batch({ update: [{ id: 'c', patch: { x } }] }, 'Nudge', 'nudge');
const fails = (m) =>
  assert.throws(
    () =>
      m.transaction(() => {
        Object.assign(m, { build: {}, name: 'gone', gravity: !m.gravity, extra: {}, parameters: [] });
        m.bricks.length = 0;
        m.assemblies.length = 0;
        throw Error('boom');
      }),
    /boom/,
  );
const HAPPENINGS = [
  ['a piece added', (m) => m.add(at('b22', 8, 0, 8)), true],
  ['a piece refused', (m) => m.add(at('b22', 15, 0, 15)), false],
  ['pieces added', (m) => m.addMany([at('b22', -8, 0, 8), at('b22', -8, 3, 8)]), true],
  ['a piece painted', (m) => m.update(last(m), { color: HEX[3] }), true],
  ['a piece painted as it is', (m) => m.update(last(m), { color: HEX[3] }), false],
  ['a piece that is not there', (m) => m.update('nope', { x: 1 }), false],
  ['a copy moved without its source', (m) => m.update('row/1/0', { x: 9 }), false],
  ['a batch', (m) => m.batch({ add: [at('p22', 8, 3, 8)], update: [{ id: 'a', patch: { color: HEX[1] } }] }), true],
  ['a batch refused', (m) => m.batch({ add: [at('b11', 0, 0, 0)] }), false],
  ['a nudge', nudge(5), true],
  ['a second nudge, in the same step', nudge(4), true],
  ['a dry run', (m) => m.check({ remove: ['b'] }), false],
  ['a dry run refused', (m) => m.check({ add: [at('b11', 0, 0, 0)] }), false],
  ['a group', (m) => m.group(m.bricks.slice(-2).map((b) => b.id)), true],
  ['a group taken apart', (m) => m.ungroup(m.assemblies.at(-1).id), true],
  ['parameters', (m) => m.setParameters([{ name: 'n', expr: '3' }]), true],
  ['parameters that do not work out', (m) => m.setParameters([{ name: 'n', expr: '1 / 0' }]), false],
  ['a pattern', (m) => m.addPattern({ sources: ['a'], count: '2', x: '-4', y: '0', z: '0' }), true],
  ['a pattern edited', (m) => m.editPattern('row', { z: '3' }), true],
  ['a pattern taken apart', (m) => m.dissolvePattern('row'), true],
  ['gravity on', (m) => m.setGravity(true), true],
  ['gravity on when it is on', (m) => m.setGravity(true), false],
  ['a piece with nothing to hold it', (m) => m.add(at('b11', -12, 9, -12)), false],
  ['gravity off', (m) => m.setGravity(false), true],
  ['a new name', (m) => m.transaction(() => (m.name = 'Renamed'), 'Rename'), true],
  ['an edit that does nothing', (m) => m.transaction(() => {}), false],
  ['an edit that fails half-way', fails, false],
  ['a field this version does not know', (m) => m.transaction(() => (m.extra = { ...m.extra, tag: 'other' })), true],
  ['the document that is there', (m) => m.replace(m.serialize()), false],
  ['a document that is refused', (m) => assert.throws(() => m.replace({ ...SMALL, version: 3 })), false],
  ['another document of the same build', (m) => m.replace({ ...m.serialize(), name: 'Opened' }), true],
  ['a piece deleted', (m) => m.remove('b'), true],
  ['one step back', (m) => m.undo(), true],
  ['another step back', (m) => m.undo(), true],
  ['one step forward', (m) => m.redo(), true],
];
// Runs them all and calls `after` when each is over.
function everything(m, after = () => {}) {
  for (const [what, how, change] of HAPPENINGS) {
    const before = moment(m);
    clock += 100;
    how(m);
    const now = moment(m);
    assert.equal(now.file !== before.file || now.gravity !== before.gravity, change, `${what} is a change`);
    after(what, change);
  }
}

test('a new model has a build of its own: an empty object that no other model shares', () => {
  const models = [new Model(), new Model({ gravity: true }), new Model()];
  for (const m of models) {
    assert.deepEqual(m.build, {});
    assert.ok(Object.isExtensible(m.build), 'whoever opens the build may do with the object as they like');
  }
  assert.equal(new Set(models.map((m) => m.build)).size, 3);
});

test('the same object is the build on the plate through every edit, refusal, failure, undo and redo', () => {
  withClock(() => {
    const m = new Model(),
      own = m.build,
      mine = { mine: true };
    everything(Object.assign(m, validateProject(EVERYTHING)), (what) => assert.equal(m.build, own, what));
    m.replace(EVERYTHING, { build: mine });
    const opening = m.past.length;
    everything(m, (what) => assert.equal(m.build, mine, what));
    assert.equal(m.past.length - opening, 16, 'the steps made on the build that was opened');
    // All the way back and all the way forward: it is that build on this side of the opening, and the model's own on the
    // other side.
    for (const step of ['undo', 'redo'])
      while (m[step]()) assert.equal(m.build, m.past.length < opening ? own : mine, `${step} to step ${m.past.length}`);
    assert.deepEqual([m.past.length > opening, m.future.length], [true, 0]);
  });
});

test('the model never looks into a build, writes to it, copies it or freezes it', () => {
  withClock(() => {
    const m = new Model(),
      sealed = untouchable(),
      open = { id: 'p1', saved: { texts: ['one'] } },
      ear = listen(m);
    assert.equal(m.replace(EVERYTHING, { build: sealed }), true);
    everything(m, (what) => assert.equal(m.build, sealed, what));
    assert.equal(m.replace(SMALL, { build: open }), true);
    assert.equal(ear.take().at(-1).args[0].build, sealed);
    assert.equal(m.undo(), true);
    assert.equal(m.build, sealed);
    assert.equal(ear.take().at(-1).args[0].build, open);
    assert.equal(m.redo(), true);
    assert.equal(m.build, open);
    // The object is as its owner left it, and still the owner's to write to.
    assert.deepEqual(open, { id: 'p1', saved: { texts: ['one'] } });
    assert.ok(![open, open.saved, open.saved.texts].some(Object.isFrozen));
  });
});

test('a file says nothing of which build it is, and a field of a file called build is only a field', () => {
  const m = new Model(),
    mine = { number: 1 };
  m.replace(SMALL, { build: mine });
  assert.deepEqual(Object.keys(m.serialize()), ['format', 'version', 'name', 'bricks']);
  assert.deepEqual(Object.keys(m.serialize(m.snapshot())), ['format', 'version', 'name', 'bricks']);
  for (const field of [{ number: 7 }, null, 'text', 0, [1, 2]]) {
    const data = { ...SMALL, build: field, gravity: 'heavy', past: [], extra: { build: 1 } };
    const before = moment(m);
    assert.equal(m.replace(data), true);
    assert.equal(m.build, mine, 'the file does not say whose build it is');
    assert.equal(text(m.serialize()), text(data));
    assert.equal(m.undo(), true);
    reads(m, before, 'undone');
    assert.equal(m.redo(), true);
    assert.equal(text(m.serialize()), text(data));
    // There and back again, as a build of its own.
    const back = {};
    assert.equal(m.replace(JSON.parse(JSON.stringify(m.serialize())), { build: back }), true);
    assert.equal(m.build, back);
    assert.equal(text(m.serialize()), text(data));
    // The next file has no such field, and none stays behind.
    assert.equal(m.replace(SMALL, { build: mine }), true);
    assert.equal(m.build, mine);
    assert.equal('build' in m.serialize(), false);
    // The way the studio puts the saved build in place when it starts.
    const started = new Model(),
      own = started.build;
    Object.assign(started, validateProject(data));
    assert.equal(started.build, own);
    assert.equal(text(started.serialize()), text(data));
  }
});

for (const gravity of [false, true])
  test(`every file opens as the build it is given, in one step with the label it is given, gravity ${gravity ? 'on' : 'off'}`, () => {
    for (const { file } of VALID) {
      const m = new Model({ gravity }),
        mine = m.build,
        theirs = {},
        ear = listen(m);
      m.add(at('b24', -16, 0, -16));
      m.add(at('b24', -16, 3, -16));
      m.add(at('b24', -16, 6, -16));
      m.undo();
      ear.take();
      const before = moment(m),
        walks = m.supportPasses,
        revision = m.revision;
      assert.equal(m.replace(dataOf(file), { label: `Open ${file}`, build: theirs }), true, file);
      const after = moment(m);
      assert.equal(after.build, theirs, file);
      assert.equal(after.file, opened(dataOf(file), gravity).file, file);
      if (!gravity) assert.equal(after.file, text(dataOf(file)), file);
      assert.deepEqual([m.past.length, m.future.length, m.revision], [3, 0, revision + 1], file);
      assert.deepEqual([m.undoLabel, m.redoLabel], [`Open ${file}`, null], file);
      assert.equal(m.supportPasses, walks + (gravity ? 1 : 0), `${file}: support walks`);
      const left = heard(ear, m, before, file);
      assert.equal(left.build, mine);
      assert.equal(m.undo(), true);
      reads(m, before, `${file} undone`);
      heard(ear, m, after, `${file} undone`);
      assert.deepEqual([m.past.length, m.future.length, m.redoLabel], [2, 1, `Open ${file}`], file);
      assert.equal(m.redo(), true);
      reads(m, after, `${file} opened again`);
      heard(ear, m, before, `${file} opened again`);
      assert.deepEqual([m.past.length, m.future.length, m.undoLabel], [3, 0, `Open ${file}`], file);
    }
  });

test('replace with one argument does what it did in 0.12.0, and leaves the build the one it was', () => {
  const told = (m) => [
    text(m.serialize()),
    [m.gravity, m.undoLabel, m.redoLabel, m.past.length, m.future.length, m.revision, m.fallen, m.dissolved],
    m.lastAdded,
  ];
  for (const gravity of [false, true])
    for (const { file: first } of VALID)
      for (const { file: second } of VALID) {
        const pair = [new Earlier({ gravity }), new Model({ gravity })],
          own = pair[1].build,
          what = `${second} after ${first}, gravity ${gravity}`;
        for (const step of [
          (m) => void (m.lastAdded = ['placed last']),
          (m) => void m.replace(dataOf(first)),
          (m) => void m.replace(dataOf(second)),
          (m) => m.undo(),
          (m) => m.undo(),
          (m) => m.redo(),
          (m) => m.redo(),
        ]) {
          assert.equal(step(pair[1]), step(pair[0]), what);
          assert.deepEqual(told(pair[1]), told(pair[0]), what);
          assert.equal(pair[1].build, own, what);
        }
        if (first !== second) assert.equal(pair[1].undoLabel, 'Open project', what);
      }
});

test('names that a file leaves out or makes too long, and an edit without a label, read as they did in 0.12.0', () => {
  const pair = [new Earlier(), new Model()];
  for (const length of [undefined, 59, 60, 61]) {
    const name = length && 'n'.repeat(length),
      { bricks, assemblies, features, ...rest } = EVERYTHING,
      data = {
        ...rest,
        name,
        bricks,
        assemblies: assemblies.map((o) => ({ ...o, name })),
        features: features.map((o) => ({ ...o, name })),
      };
    for (const m of pair) m.replace(data);
    assert.equal(text(pair[1].serialize()), text(pair[0].serialize()), `names of ${length}`);
    for (const m of pair) m.transaction(() => (m.name = 'Edited'));
    assert.equal(pair[1].undoLabel, pair[0].undoLabel);
  }
  assert.equal(pair[1].undoLabel, 'Edit');
});

test('replace says whether anything changed: not for the document that is there, but for the same one as another build', () => {
  // A caller may have put a value in a field that a file holds as text. It is the same document all the same.
  const when = new Date(0),
    dated = document('Dated', [{ ...SMALL.bricks[0], when }], { when, none: NaN });
  for (const gravity of [false, true])
    for (const data of [EVERYTHING, SMALL, dated, ...VALID.map(({ file }) => dataOf(file)), starter('blank')]) {
      const m = new Model({ gravity }),
        mine = {},
        ear = listen(m);
      m.replace(data, { build: mine });
      // An edit that every one of them takes, so that there is something to redo.
      m.transaction(() => (m.name = 'Edited'));
      m.undo();
      ear.take();
      const before = moment(m),
        steps = [m.past.length, m.future.length, m.revision, m.redoLabel];
      // As it was opened, as it would be saved, under another label, and as the build it is.
      for (const [doc, options] of [
        [data],
        [m.serialize()],
        [JSON.parse(JSON.stringify(m.serialize())), {}],
        [data, undefined],
        [data, { label: 'Another label' }],
        [data, { build: mine }],
        [data, { label: undefined, build: undefined }],
      ]) {
        assert.equal(m.replace(doc, options), false, data.name);
        reads(m, before, data.name);
        assert.deepEqual([m.past.length, m.future.length, m.revision, m.redoLabel], steps, data.name);
        silent(ear, data.name);
      }
      const copy = {};
      assert.equal(m.replace(data, { label: 'Copy', build: copy }), true, data.name);
      reads(m, { ...before, build: copy }, `a copy of ${data.name}`);
      assert.deepEqual([m.past.length, m.future.length, m.undoLabel], [steps[0] + 1, 0, 'Copy'], data.name);
      heard(ear, m, before, `a copy of ${data.name}`);
      assert.equal(m.replace(data, { label: 'Copy', build: copy }), false, data.name);
      assert.equal(m.undo(), true);
      reads(m, before, `the copy of ${data.name} undone`);
      heard(ear, m, { ...before, build: copy }, `the copy of ${data.name} undone`);
    }
});

// A document that is refused, and why. Nothing of it may reach the plate, nor the build it came as.
function refuses(data, gravity, what, why) {
  const m = new Model({ gravity }),
    ear = listen(m);
  m.replace(EVERYTHING, { build: {}, label: 'Mine' });
  m.addMany([at('b22', -8, 0, -8), at('b22', -8, 3, -8)]);
  m.update('a', { color: HEX[4] });
  m.undo();
  ear.take();
  const before = held(m),
    want = opened(data, gravity).error;
  assert.ok(want, `${what} is refused`);
  if (why) assert.equal(want.message, why, what);
  assert.throws(() => earlier.validateProject(data, { gravity }), { name: want.name, message: want.message }, what);
  for (const options of [[], [{ label: 'Theirs' }], [{ label: 'Theirs', build: {} }], [{ build: untouchable() }]]) {
    assert.throws(
      () => m.replace(data, ...options),
      (err) => err.constructor === want.constructor && err.message === want.message,
      `${what}: ${want.message}`,
    );
    untouched(m, before, what);
    silent(ear, what);
  }
  // What was there to do again still is.
  assert.equal(m.redo(), true, what);
  assert.equal(m.piece('a').color, HEX[4], what);
}

for (const { file, what, why } of REFUSED)
  test(`${file}: ${what} is refused with its reason and changes nothing, nor which build is on the plate`, () => {
    // The file that is not JSON never becomes a document. Its text is no document either.
    const data = why === null ? textOf(file) : dataOf(file);
    for (const gravity of [false, true]) refuses(data, gravity, file, why);
  });

test('whatever validateProject throws, as 0.12.0 did, replace throws, and nothing has changed', () => {
  const piece = SMALL.bricks[0],
    trap = (key) =>
      Object.defineProperty({ ...SMALL }, key, {
        enumerable: true,
        get() {
          throw RangeError(`${key} cannot be read`);
        },
      });
  for (const [what, data] of Object.entries({
    nothing: undefined,
    null: null,
    'a number': 7,
    'an empty text': '',
    'an empty list': [],
    'an empty object': {},
    'a snapshot of a build': new Model().snapshot(),
    'no list of pieces': { ...SMALL, bricks: undefined },
    'one piece over the limit': full('Over', HEX[0], LIMIT + 1),
    'a piece that is null': { ...SMALL, bricks: [null] },
    'an unknown part': { ...SMALL, bricks: [{ ...piece, part: 'zzz' }] },
    'a sound piece and then a broken one': { ...SMALL, bricks: [piece, { ...piece, id: 't', y: 1.5 }] },
    'a group that is missing': { ...SMALL, bricks: [{ ...piece, assembly: 'ghost' }] },
    'groups that hold each other': {
      ...SMALL,
      assemblies: [
        { id: 'p', parent: 'q' },
        { id: 'q', parent: 'p' },
      ],
    },
    'parameters that are no list': { ...SMALL, parameters: {} },
    'a pattern without numbers': { ...SMALL, features: [{ id: 'f', sources: ['s'] }] },
    'pieces that cannot be read': trap('bricks'),
    'patterns that cannot be read': trap('features'),
    'an unknown field that cannot be read': trap('later'),
  }))
    for (const gravity of [false, true]) refuses(data, gravity, what);
  // Options that are none are refused before anything is looked at.
  const m = new Model(),
    before = held(m);
  assert.throws(() => m.replace(SMALL, null), TypeError);
  untouched(m, before, 'null for options');
});

test('a document that is refused does not come between two nudges that are one step', () => {
  withClock(() => {
    const m = new Model();
    m.replace(EVERYTHING);
    for (const [x, steps] of [
      [5, 2],
      [4, 2],
      [3, 2],
    ]) {
      clock += 500;
      assert.equal(nudge(x)(m), null);
      assert.equal(m.past.length, steps);
      assert.throws(() => m.replace({ ...SMALL, version: 9 }, { build: {} }));
      assert.equal(m.replace(m.serialize()), false);
    }
    // One that opens does.
    m.replace({ ...m.serialize(), name: 'Opened' }, { build: {} });
    clock += 100;
    assert.equal(nudge(2)(m), null);
    assert.deepEqual([m.past.length, m.undoLabel], [4, 'Nudge']);
  });
});

test('who listens is handed the build that was left when one was, and nothing on any other change', () => {
  withClock(() => {
    const m = new Model(),
      ears = [listen(m), listen(m)];
    m.replace(EVERYTHING);
    for (const ear of ears) heard(ear, m, null, 'a document for the build that is there');
    everything(m, (what, change) => {
      for (const ear of ears)
        if (change) heard(ear, m, null, what);
        else silent(ear, what);
    });
    // A caller that tells everyone by hand, as some tests do.
    m.emit();
    for (const ear of ears) heard(ear, m, null, 'told by hand');
    const before = moment(m);
    m.replace(SMALL, { build: {} });
    const [one, other] = ears.map((ear) => heard(ear, m, before, 'another build'));
    assert.deepEqual([one.name, one.gravity, one.bricks.length], [other.name, other.gravity, other.bricks.length]);
    // One that has stopped listening hears nothing.
    ears[0].stop();
    m.undo();
    silent(ears[0], 'after it stopped');
    assert.equal(ears[1].take().length, 1);
  });
});

test('three builds opened in a row are walked back through one by one, and forward again', () => {
  for (const gravity of [false, true]) {
    const m = new Model({ gravity }),
      ear = listen(m),
      // Each has something the next one lacks: parameters and patterns, then groups, then an unknown field.
      files = ['pattern-v2.bricklab', 'assemblies-v2.bricklab', 'unknown-field-v1.bricklab'],
      moments = [moment(m)],
      handed = [];
    for (const file of files) {
      const was = moments.at(-1);
      assert.equal(m.replace(dataOf(file), { build: { file }, label: file }), true);
      moments.push(moment(m));
      assert.equal(moments.at(-1).file, text(dataOf(file)));
      handed.push([heard(ear, m, was, file), was]);
    }
    assert.equal(new Set(moments.map((was) => was.build)).size, 4);
    for (const round of [1, 2]) {
      for (let i = 3; i > 0; i--) {
        assert.equal(m.undoLabel, files[i - 1]);
        assert.equal(m.undo(), true);
        reads(m, moments[i - 1], `round ${round}, back to ${i - 1}`);
        handed.push([heard(ear, m, moments[i], `round ${round}, back from ${i}`), moments[i]]);
      }
      assert.deepEqual([m.past.length, m.future.length, m.undo()], [0, 3, false]);
      silent(ear, 'nothing left to undo');
      for (let i = 1; i <= 3; i++) {
        assert.equal(m.redoLabel, files[i - 1]);
        assert.equal(m.redo(), true);
        reads(m, moments[i], `round ${round}, forward to ${i}`);
        handed.push([heard(ear, m, moments[i - 1], `round ${round}, forward from ${i - 1}`), moments[i - 1]]);
      }
      assert.deepEqual([m.past.length, m.future.length, m.redo()], [3, 0, false]);
      silent(ear, 'nothing left to redo');
    }
    for (const [left, was] of handed) assert.equal(text(m.serialize(left)), was.file);
  }
});

// A step on whatever is open: the first piece painted the next colour.
function paint(m, times) {
  for (let i = 0; i < times; i++) {
    const b = m.bricks.find((o) => !o.feature);
    assert.equal(m.update(b.id, { color: HEX[(HEX.indexOf(b.color) + 1) % HEX.length] }), null);
  }
}

test('when the opening is the oldest of the 80 steps kept, the last Undo brings the build before it back', () => {
  const m = new Model(),
    ear = listen(m);
  m.replace(EVERYTHING, { build: {} });
  paint(m, 5);
  const before = moment(m);
  m.replace(dataOf('plain-v1.bricklab'), { build: {}, label: 'Open plain' });
  const after = moment(m);
  paint(m, 79);
  const end = moment(m);
  assert.deepEqual([m.past.length, m.past[0].label], [80, 'Open plain']);
  ear.take();
  for (let i = 0; i < 79; i++) {
    assert.equal(m.undo(), true);
    heard(ear, m, null, `edit ${79 - i} undone`);
  }
  reads(m, after, 'every edit undone');
  assert.equal(m.undoLabel, 'Open plain');
  assert.equal(m.undo(), true);
  heard(ear, m, after, 'the opening undone');
  reads(m, before, 'the opening undone');
  assert.deepEqual([m.undo(), m.past.length, m.future.length], [false, 0, 80]);
  reads(m, before, 'nothing left to undo');
  assert.equal(m.redo(), true);
  heard(ear, m, before, 'opened again');
  for (let i = 0; i < 79; i++) assert.equal(m.redo(), true);
  reads(m, end, 'everything done again');
});

test('when the opening is the one that falls off the 80 steps kept, no Undo leaves the build', () => {
  const m = new Model(),
    ear = listen(m),
    mine = {},
    theirs = {};
  m.replace(EVERYTHING, { build: mine });
  paint(m, 5);
  m.replace(dataOf('plain-v1.bricklab'), { build: theirs, label: 'Open plain' });
  const after = moment(m);
  // The first five steps and the first opening go first. The 80th edit pushes this opening out as well.
  paint(m, 79);
  assert.equal(m.past.filter(({ state }) => state.build === mine).length, 1);
  paint(m, 1);
  assert.equal(m.past.length, 80);
  assert.ok(m.past.every(({ state, label }) => state.build === theirs && label !== 'Open plain'));
  ear.take();
  for (let i = 0; i < 80; i++) {
    assert.equal(m.undo(), true);
    heard(ear, m, null, `edit ${80 - i} undone`);
  }
  assert.deepEqual([m.undo(), m.past.length, m.future.length], [false, 0, 80]);
  reads(m, after, 'as it was opened');
  silent(ear, 'nothing left to undo');
});

test('a build that was left reads as it did whatever is edited afterwards', () => {
  withClock(() => {
    const m = new Model(),
      ear = listen(m),
      kept = [];
    const check = (what) => {
      for (const [left, was] of kept) {
        assert.equal(text(m.serialize(left)), was.file, `${what}: what was left`);
        assert.deepEqual([left.build === was.build, left.gravity], [true, was.gravity], what);
      }
    };
    const leave = (how, what) => {
      const was = moment(m);
      assert.equal(how(), true);
      kept.push([heard(ear, m, was, what), was]);
      check(what);
    };
    // A piece, a group, a parameter and a pattern that a caller put in the lists itself and can still write to, as well
    // as the lists inside them, a piece that only the list inside can be written to, and a field of the document that is
    // the caller's too.
    const own = () => ({ list: [1, { deep: 'x' }] }),
      loose = { id: 'loose', ...at('b11', -10, 0, -10), assembly: 'own', own: own() },
      firm = Object.freeze({ id: 'firm', ...at('b11', -12, 0, -10), own: own() }),
      group = { id: 'own', name: 'Own', own: own() },
      parameter = { name: 'k', expr: '1', own: own() },
      pattern = { id: 'mine', name: 'Mine', sources: ['loose'], count: '1', x: '1', y: '0', z: '0', own: own() },
      field = own();
    m.replace(EVERYTHING, { build: {} });
    m.bricks.push(loose, firm);
    m.assemblies.push(group);
    m.parameters.push(parameter);
    m.features.push(pattern);
    m.extra.field = field;
    ear.take();
    leave(() => m.replace(dataOf('assemblies-v2.bricklab'), { build: {} }), 'opened another');
    loose.x = 9;
    group.name = 'Renamed';
    parameter.expr = '5';
    pattern.sources.push('nope');
    for (const { list } of [field, ...[loose, firm, group, parameter, pattern].map((o) => o.own)]) {
      list.push(2);
      list[1].deep = 'y';
    }
    check('the caller wrote to its own');
    // Undo puts the plate back from the very snapshot that was handed over, and every edit works on what it put back.
    leave(() => m.undo(), 'undone');
    everything(m);
    ear.take();
    check('every kind of edit');
    m.replace(EVERYTHING);
    ear.take();
    leave(() => m.replace(dataOf('unknown-field-v1.bricklab'), { build: {} }), 'opened a third');
    leave(() => m.undo(), 'undone again');
    // A function given to transaction() may change the lists of the model where they are, and so may a caller.
    assert.equal(
      m.transaction(() => {
        m.assemblies.push({ id: 'new', name: 'New' });
        m.bricks[2] = { ...m.bricks[2], assembly: 'new' };
        m.bricks.push({ id: 'pushed', ...at('b11', 12, 0, 12) });
        m.parameters[0] = { name: 'n', expr: '9' };
        m.parameters.push({ name: 'late', expr: '1' });
        m.features[0] = { ...m.features[0], name: 'Renamed' };
        m.features.push({ id: 'more', name: 'More', sources: ['a'], count: '1', x: '1', y: '0', z: '0' });
      }),
      true,
    );
    check('an edit that writes to the lists');
    m.undo();
    for (const list of [m.bricks, m.assemblies, m.parameters, m.features]) list.length = 0;
    check('the lists emptied from outside');
  });
});

test("what serialize() writes is the caller's own, for a build that was left as for the one on the plate", () => {
  const m = new Model(),
    ear = listen(m),
    write = (doc) => {
      Object.assign(doc, { name: 'Mine', version: 9, tag: 'mine', later: 1 });
      doc.bricks[0].x = 9;
      doc.assemblies[0].name = 'Mine';
      doc.parameters[0].expr = '9';
      Object.assign(doc.features[0], { count: '9' }).sources.push('mine');
      for (const list of [doc.bricks, doc.assemblies, doc.parameters, doc.features]) list.push({ id: 'mine' });
    };
  m.replace(EVERYTHING, { build: {} });
  ear.take();
  const was = moment(m);
  write(m.serialize());
  reads(m, was, 'what was written of the plate is changed');
  m.replace(SMALL, { build: {} });
  const left = heard(ear, m, was, 'opened another');
  write(m.serialize(left));
  assert.equal(text(m.serialize(left)), was.file);
  m.undo();
  reads(m, was, 'undone');
});

test('the version of a file says what is in it, for a build that was left as for the one on the plate', () => {
  const [, , c] = EVERYTHING.bricks,
    { assemblies, parameters, features } = EVERYTHING,
    pattern = [{ ...features[0], count: '1' }];
  for (const [what, version, data] of [
    ['pieces', 1, document('Pieces', [c])],
    ['a field this version does not know', 1, document('Field', [c], { tag: 'mine' })],
    ['a group', 2, document('Group', [{ ...c, assembly: 'pair' }], { assemblies })],
    ['a parameter', 2, document('Parameter', [c], { parameters })],
    ['a pattern', 2, document('Pattern', [c], { features: pattern })],
    ['a pattern and a parameter', 2, document('Both', [c], { parameters, features: pattern })],
    ['everything', 2, EVERYTHING],
  ]) {
    const m = new Model(),
      ear = listen(m);
    m.replace(data, { build: {} });
    ear.take();
    const was = moment(m);
    assert.equal(m.serialize().version, version, what);
    m.replace(SMALL, { build: {} });
    assert.equal(m.serialize(heard(ear, m, was, what)).version, version, `${what}, once it was left`);
  }
});

// Whatever happened before, the fields themselves can be written to, as they could in 0.12.0. There the write also went
// into every step kept for undo, and an edit that did nothing else was no step.
test('a field this version does not know can be written to as before, and in an edit that is a step', () => {
  const signed = { ...EVERYTHING, author: 'x' };
  for (const [what, prepare] of Object.entries({
    'a new model': () => {},
    'a file that has some': (m) => m.replace(signed),
    'a file that has none': (m) => m.replace(SMALL),
    'a build put in place as the studio does when it starts': (m) => Object.assign(m, validateProject(signed)),
    'an edit undone': (m) => [m.replace(signed), m.add(at('b11', -9, 0, -9)), m.undo()],
    'an edit undone and done again': (m) => [m.replace(signed), m.add(at('b11', -9, 0, -9)), m.undo(), m.redo()],
    'an opening undone': (m) => [m.replace(signed, { build: {} }), m.replace(SMALL, { build: {} }), m.undo()],
    'an edit that failed': (m) => [m.replace(signed), fails(m)],
    'a file that was refused': (m) => [m.replace(signed), assert.throws(() => m.replace({ ...SMALL, version: 3 }))],
  })) {
    const [m, old] = [new Model(), new Earlier()].map((o) => (prepare(o), (o.extra.author = 'y'), o));
    assert.equal(m.serialize().author, 'y', what);
    assert.deepEqual(Object.keys(m.extra), Object.keys(old.extra), what);
    const ear = listen(m),
      was = moment(m),
      steps = m.past.length;
    assert.throws(
      () =>
        m.transaction(() => {
          m.extra.author = 'never';
          throw Error('boom');
        }),
      /boom/,
    );
    reads(m, was, `${what}, and an edit that wrote one and failed`);
    silent(ear, what);
    assert.equal(
      m.transaction(() => (m.extra.author = 'z'), 'Sign'),
      true,
      what,
    );
    heard(ear, m, null, what);
    assert.deepEqual([m.past.length, m.undoLabel, m.serialize().author], [steps + 1, 'Sign', 'z'], what);
    assert.equal(
      m.transaction(() => delete m.extra.author, 'Unsign'),
      true,
      what,
    );
    assert.equal('author' in m.serialize(), false, what);
    m.undo();
    m.undo();
    reads(m, was, `${what}, both undone`);
    m.redo();
    assert.equal(m.serialize().author, 'z', what);
  }
  // Nothing at all in place of the object that holds them is no fields, there and back.
  for (const nothing of [undefined, null]) {
    const m = new Model();
    m.replace(signed);
    const was = moment(m);
    assert.equal(
      m.transaction(() => (m.extra = nothing)),
      true,
    );
    const bare = moment(m);
    assert.equal('author' in m.serialize(), false);
    assert.equal(m.add(at('b11', -9, 0, -9)), null);
    m.undo();
    reads(m, bare, 'without fields');
    m.undo();
    reads(m, was, 'with them again');
  }
  // A write from outside any edit reaches no step that is kept, and no build that was left.
  const m = new Model(),
    ear = listen(m);
  m.replace(signed, { build: {} });
  m.add(at('b11', -9, 0, -9));
  ear.take();
  const mine = moment(m);
  m.replace(SMALL, { build: {} });
  const left = heard(ear, m, mine, 'opened another');
  m.undo();
  m.extra.author = 'y';
  assert.equal(text(m.serialize(left)), mine.file);
  m.undo();
  assert.equal(m.serialize().author, 'x', 'the step before the write');
  m.redo();
  assert.equal(m.serialize().author, 'y', 'the plate as it was when that was undone');
});

// EVERYTHING with such a field in every kind of thing a document holds, and something inside each. `notes` finds them in
// a document, in the model and in a snapshot.
const inner = () => ({ kept: [1, { deep: ['x'] }] });
const noted = () => {
  const data = structuredClone(EVERYTHING);
  for (const o of [data, data.bricks[0], data.assemblies[0], data.parameters[0], data.features[0]]) o.note = inner();
  return data;
};
const notes = (o) => [(o.extra ?? o).note, ...[o.bricks, o.assemblies, o.parameters, o.features].map(([e]) => e.note)];
const WRITES = {
  'a value added': (note) => note.kept.push(2),
  'a value replaced further in': (note) => (note.kept[1].deep[0] = 'y'),
  'a field added': (note) => (note.more = 1),
  'a field taken out': (note) => delete note.kept,
};

test('nobody can write into what a file holds inside a field this version does not know', () => {
  for (const gravity of [false, true]) {
    const m = new Model({ gravity }),
      data = noted();
    let tried = 0;
    const closed = (o, how = (write) => write()) => {
      for (const note of notes(o))
        for (const [what, write] of Object.entries(WRITES)) {
          assert.throws(() => how(() => write(note)), TypeError, what);
          tried++;
        }
    };
    m.replace(data, { build: {} });
    m.add(at('b11', -9, 0, -9));
    m.undo();
    const before = held(m);
    // What was opened stays the caller's: it can be written to, and the document does not follow.
    for (const note of notes(data)) for (const write of Object.values(WRITES)) write(note);
    untouched(m, before, 'the data that was opened is written to');
    // An edit that tries is refused and changes nothing, and neither does a write from outside, a build that is put in
    // place as the studio does when it starts, or one that serialize() wrote.
    closed(m, (write) => m.transaction(write));
    reads(m, before, 'edits that tried');
    assert.deepEqual(held(m).rest, before.rest);
    for (const o of [m, m.serialize(), validateProject(noted(), { gravity })]) closed(o);
    reads(m, before, 'writes from outside');
    // Nor can a listener, with the build it is handed or with what serialize() writes of it.
    m.onChange((left) => left && [left, m.serialize(left)].forEach((o) => closed(o)));
    const ear = listen(m);
    m.replace(noted(), { build: {}, label: 'Theirs' });
    const left = heard(ear, m, before, 'opened another');
    m.undo();
    reads(m, before, 'undone');
    closed(m, (write) => m.transaction(write));
    assert.equal(text(m.serialize(left)), before.file);
    assert.equal(tried, 5 * 4 * 9);
  }
});

// Only what a caller put in the lists and fields itself can be written to where it is.
test('an edit that writes into what a caller put there itself is a step like any other', () => {
  const m = new Model(),
    ear = listen(m),
    note = inner(),
    tint = inner(),
    put = () =>
      m.transaction(() => {
        m.extra.note = note;
        m.bricks[0] = { ...m.bricks[0], tint };
      });
  m.replace(SMALL);
  assert.equal(put(), true);
  ear.take();
  for (const own of [note, tint])
    for (const [what, write] of Object.entries(WRITES)) {
      const before = moment(m),
        steps = m.past.length;
      assert.equal(
        m.transaction(() => write(own), 'Write'),
        true,
        what,
      );
      heard(ear, m, null, what);
      const after = moment(m);
      assert.notEqual(after.file, before.file, what);
      assert.deepEqual([m.past.length, m.undoLabel], [steps + 1, 'Write'], what);
      m.undo();
      reads(m, before, `${what}, undone`);
      m.redo();
      reads(m, after, `${what}, done again`);
      ear.take();
      // After a Redo the plate holds the model's own copies. The caller puts its two there again, which changes nothing.
      assert.equal(put(), false, what);
      silent(ear, what);
      reads(m, after, `${what}, the same put there again`);
    }
});

test('what a caller gives to update() and add() stays its own, and the document has a copy', () => {
  for (const data of [SMALL, EVERYTHING]) {
    const m = new Model(),
      tint = inner(),
      id = data.bricks[0].id;
    m.replace(data);
    assert.equal(m.update(id, { tint }), null);
    assert.equal(m.add({ ...at('b11', -9, 0, -9), tint }), null);
    const steps = m.past.length;
    assert.equal(m.update(id, { tint }), null);
    assert.equal(m.past.length, steps, 'the same given again is no step');
    const before = held(m);
    for (const write of Object.values(WRITES)) write(tint);
    untouched(m, before, 'the caller wrote to its own');
    for (const b of [m.bricks[0], m.bricks.at(-1)]) {
      assert.deepEqual(b.tint, inner());
      for (const write of Object.values(WRITES)) assert.throws(() => m.transaction(() => write(b.tint)), TypeError);
    }
    reads(m, before, 'edits that wrote to what the document has');
    // So does the list of pieces a pattern is made of.
    const sources = [id];
    assert.equal(m.addPattern({ sources, count: '1', x: '1', y: '0', z: '0' }), null);
    const { id: pattern } = m.features.at(-1);
    for (const change of [{}, { name: 'Changed' }, { sources }]) {
      assert.equal(m.editPattern(pattern, change), null);
      const after = held(m);
      sources.push('mine');
      assert.throws(() => m.transaction(() => m.features.at(-1).sources.push('mine')), TypeError);
      reads(m, after, 'the sources written to');
      sources.pop();
    }
  }
});

test('an edit that changes which build is on the plate says so as an opening does', () => {
  withClock(() => {
    const m = new Model(),
      ear = listen(m),
      [first, second, third] = [{}, {}, {}];
    m.replace(EVERYTHING, { build: first });
    ear.take();
    const one = moment(m);
    // Gravity goes on in the same edit, and the build that was left is told of as it was, with gravity off.
    assert.equal(
      m.transaction(() => Object.assign(m, { build: second, name: 'Fork', gravity: true }), 'Fork'),
      true,
    );
    const two = moment(m);
    assert.deepEqual([m.build === second, m.undoLabel, m.past.length], [true, 'Fork', 2]);
    assert.deepEqual([one.gravity, two.gravity], [false, true]);
    heard(ear, m, one, 'an edit and another build');
    // Another build is a change when it is the only one.
    assert.equal(
      m.transaction(() => (m.build = third), 'Adopt'),
      true,
    );
    reads(m, { ...two, build: third }, 'nothing but another build');
    assert.deepEqual([m.undoLabel, m.past.length], ['Adopt', 3]);
    heard(ear, m, two, 'nothing but another build');
    m.undo();
    reads(m, two, 'undone');
    heard(ear, m, { ...two, build: third }, 'undone');
    m.undo();
    reads(m, one, 'undone twice');
    heard(ear, m, two, 'undone twice');
    // One that fails leaves the build that was there, and nobody hears of it.
    const before = held(m);
    fails(m);
    assert.equal(m.build, first);
    assert.deepEqual([m.past.length, m.future.length, m.revision], [before.steps[0].length, 2, before.rest[0]]);
    silent(ear, 'an edit that fails');
    // Two edits that share a step each say what they left, and Undo goes back to before both.
    for (const build of [second, third]) {
      const was = moment(m);
      clock += 100;
      m.transaction(() => (m.build = build), 'Swap', 'swap');
      heard(ear, m, was, 'one of two in a step');
    }
    assert.deepEqual([m.past.length, m.future.length], [2, 0]);
    m.undo();
    reads(m, one, 'both undone');
    heard(ear, m, { ...one, build: third }, 'both undone');
  });
});

test('a listener that edits does not change what the next one is told', () => {
  const m = new Model(),
    [first, second, third] = [{}, {}, {}];
  let answer = null;
  m.onChange((left) => {
    const edit = left && answer;
    answer = null;
    edit?.();
  });
  const ear = listen(m);
  m.replace(EVERYTHING, { build: first });
  m.replace(EVERYTHING, { build: first });
  const one = moment(m);
  ear.take();
  // It renames what has just been opened. The edit is heard while the opening is still being told.
  answer = () => m.transaction(() => (m.name = 'Named on arrival'), 'Rename');
  m.replace(SMALL, { build: second });
  let calls = ear.take();
  assert.deepEqual(
    calls.map((c) => c.args.length),
    [1, 1],
  );
  assert.equal(calls[0].args[0], undefined);
  assert.deepEqual([calls[1].args[0].build === first, calls[1].left === one.file], [true, true]);
  assert.deepEqual([m.name, m.undoLabel, m.past.length], ['Named on arrival', 'Rename', 3]);
  // It opens a third build in place of the second.
  m.undo();
  const two = moment(m);
  m.undo();
  ear.take();
  answer = () => m.replace(dataOf('plain-v1.bricklab'), { build: third });
  m.redo();
  calls = ear.take();
  assert.deepEqual(
    calls.map((c) => [c.args[0].build, c.left]),
    [
      [second, two.file],
      [first, one.file],
    ],
  );
  assert.equal(m.build, third);
  // It takes the opening back, so the build that was left is on the plate again when the next one hears of it.
  const three = moment(m);
  answer = () => m.undo();
  m.replace(SMALL, { build: second });
  calls = ear.take();
  assert.deepEqual(
    calls.map((c) => [c.args[0]?.build, c.left]),
    [
      [second, text(SMALL)],
      [third, three.file],
    ],
  );
  reads(m, three, 'taken back at once');
});

test('who stops listening while the others are told is not told, and who starts then is, as in 0.12.0', () => {
  const logs = [Earlier, Model].map((M) => {
    const m = new M(),
      log = [];
    const first = m.onChange(() => {
      log.push('first');
      first();
      second();
      m.onChange(() => log.push('late'));
    });
    const second = m.onChange(() => log.push('second'));
    m.onChange(() => log.push('third'));
    m.replace(SMALL, { build: {} });
    log.push('undone');
    m.undo();
    return log;
  });
  assert.deepEqual(logs[1], ['first', 'third', 'late', 'undone', 'third', 'late']);
  assert.deepEqual(logs[0], logs[1]);
});

test('a listener that throws leaves the opening whole: one step, and Undo takes it back', () => {
  const m = new Model(),
    theirs = {};
  m.replace(EVERYTHING, { build: {} });
  const before = moment(m),
    stop = m.onChange(() => {
      throw Error('a listener gave up');
    });
  assert.throws(() => m.replace(SMALL, { build: theirs, label: 'Open small' }), /gave up/);
  reads(m, { build: theirs, gravity: false, file: text(SMALL) }, 'opened');
  assert.deepEqual([m.past.length, m.undoLabel, m.revision], [2, 'Open small', 2]);
  assert.throws(() => m.undo(), /gave up/);
  reads(m, before, 'undone');
  stop();
  assert.equal(m.redo(), true);
  reads(m, { build: theirs, gravity: false, file: text(SMALL) }, 'opened again');
});

test('a listener cannot spoil the build that was left, neither for the next one nor for Undo', () => {
  const m = new Model();
  let tried = 0;
  m.onChange((left) => {
    if (!left) return;
    for (const spoil of [
      () => (left.name = 'Mine now'),
      () => (left.build = {}),
      () => delete left.extra,
      () => left.bricks.pop(),
      () => (left.bricks[0].x = 9),
      () => left.assemblies.push({ id: 'z', name: 'Z' }),
      () => (left.parameters.length = 0),
      () => left.features.push({}),
      () => (left.extra.tag = 'spoilt'),
      // The second time it is SMALL that was left, which has nothing inside such a field.
      ...(left.name === 'Small'
        ? []
        : [() => left.extra.note.kept.push('spoilt'), () => (left.bricks[1].decal.text = 'spoilt')]),
    ]) {
      assert.throws(spoil, TypeError);
      tried++;
    }
  });
  const ear = listen(m);
  m.replace(EVERYTHING);
  ear.take();
  const before = moment(m);
  m.replace(SMALL, { build: {} });
  const after = moment(m);
  heard(ear, m, before, 'opened');
  assert.equal(m.undo(), true);
  heard(ear, m, after, 'undone');
  reads(m, before, 'undone');
  assert.equal(tried, 20);
  // The build that is back on the plate is there to be edited all the same.
  assert.equal(m.add(at('b11', -9, 0, -9)), null);
  assert.equal(m.group(['c', last(m)]), null);
  assert.equal(m.setParameters([{ name: 'n', expr: '1' }]), null);
});

test('a document that differs only in fields this version does not know is one step like any other', () => {
  const base = document('Same pieces', EVERYTHING.bricks.slice(2, 3), { note: { kept: [1, 2] }, tag: 'one', on: true });
  const { tag, ...untagged } = base;
  for (const gravity of [false, true])
    for (const [what, data] of Object.entries({
      'a field more': { ...base, later: null },
      'a field less': untagged,
      'another text': { ...base, tag: 'two' },
      'a text for a number': { ...base, tag: 1 },
      'another value further in': { ...base, note: { kept: [1, 3] } },
      'the same fields in another order': { ...untagged, tag, note: base.note },
      'no such fields at all': document(base.name, base.bricks),
      'a field called build': { ...base, build: 1 },
      // A field of this name in a file is a field like any other.
      'a field called __proto__': JSON.parse(JSON.stringify(base).replace('"tag"', '"__proto__":{"x":1},"tag"')),
    })) {
      const m = new Model({ gravity }),
        ear = listen(m),
        own = m.build;
      m.replace(base);
      m.add(at('b11', -9, 0, -9));
      m.undo();
      ear.take();
      const before = moment(m);
      assert.equal(m.replace(data, { label: 'Fields' }), true, what);
      const after = moment(m);
      assert.equal(after.file, text(data), what);
      assert.notEqual(after.file, before.file, what);
      assert.deepEqual([m.past.length, m.future.length, m.undoLabel, m.build], [2, 0, 'Fields', own], what);
      heard(ear, m, null, what);
      assert.equal(m.replace(data), false, `${what}, a second time`);
      silent(ear, what);
      assert.equal(m.undo(), true);
      reads(m, before, `${what}, undone`);
      heard(ear, m, null, `${what}, undone`);
      assert.equal(m.redo(), true);
      reads(m, after, `${what}, done again`);
      heard(ear, m, null, `${what}, done again`);
    }
  // The very same values in another order, of the document and then of its piece.
  const turned = (o) => Object.fromEntries(Object.entries(o).reverse()),
    m = new Model();
  m.replace(base);
  const { format, version, name, bricks, ...fields } = m.serialize(),
    other = { format, version, name, bricks, ...turned(fields) };
  for (const data of [other, { ...other, bricks: bricks.map(turned) }]) {
    assert.equal(m.replace(data), true);
    assert.equal(text(m.serialize()), text(data));
    assert.equal(m.replace(data), false);
  }
});

// JSON.stringify gives up on a list nested this deep, though JSON.parse reads one, so a file can hold it. The two others
// can only come from a caller. Each comes with a look at what the document holds, which cannot be written out as text.
test('an opening is one whole step, whatever is in fields that cannot be compared as text', () => {
  const loop = {};
  loop.loop = loop;
  const depth = (list) => {
    let n = 0;
    for (; Array.isArray(list) && Object.isFrozen(list); n++) [list] = list;
    return n;
  };
  for (const [what, [odd, arrived]] of Object.entries({
    'nested 100,000 deep': [JSON.parse('['.repeat(1e5) + ']'.repeat(1e5)), (v) => depth(v) === 1e5],
    'a BigInt': [1n, (v) => v === 1n],
    'an object that holds itself': [loop, (v) => v !== loop && v.loop === v],
  }))
    for (const [where, data] of Object.entries({
      'in the document': { ...SMALL, odd },
      'in a piece': { ...SMALL, bricks: [{ odd, ...SMALL.bricks[0], x: 4 }] },
    }))
      for (const options of [undefined, { build: {} }]) {
        const m = new Model(),
          ear = listen(m);
        m.replace(SMALL);
        ear.take();
        const before = moment(m);
        // Reading it out as text is beyond the test as well, so it looks at the objects.
        ear.stop();
        let calls = 0;
        m.onChange(() => calls++);
        assert.equal(m.replace(data, options), true, `${what} ${where}`);
        assert.ok(arrived(where === 'in a piece' ? m.bricks[0].odd : m.extra.odd), `${what} ${where}`);
        assert.deepEqual(
          [m.past.length, m.undoLabel, m.revision, calls],
          [2, 'Open project', 2, 1],
          `${what} ${where}`,
        );
        assert.equal(m.build, options?.build ?? before.build);
        assert.equal(m.undo(), true);
        reads(m, before, `${what} ${where}, undone`);
        assert.equal(m.redo(), true);
        // Later edits are told from no edit all the same.
        assert.equal(m.update('s', { color: HEX[5] }), null, `${what} ${where}: an edit after it`);
        assert.equal(calls, 4);
        assert.equal(m.update('s', { color: HEX[5] }), null, `${what} ${where}: the same edit again`);
        assert.equal(
          m.transaction(() => {}),
          false,
        );
        assert.deepEqual([calls, m.past.length], [4, 3], `${what} ${where}: nothing was changed`);
        // The document on the plate opened once more is the document that is there.
        assert.equal(m.replace(m.serialize()), false, `${what} ${where}: the document that is there`);
      }
});

test('an opening interrupted at any read of its document is refused whole', () => {
  // Reading the document, however deep, throws once: at the read `left` counts down to.
  let left = Infinity;
  const spend = () => {
    if (left-- === 0) throw Error('interrupted');
  };
  const brittle = (value) =>
    typeof value !== 'object' || value === null
      ? value
      : new Proxy(value, {
          get(o, key) {
            spend();
            return brittle(Reflect.get(o, key));
          },
          ownKeys(o) {
            spend();
            return Reflect.ownKeys(o);
          },
        });
  // The document is read to the end before anything changes, whether it is the one that is there or another.
  for (const first of [EVERYTHING, { ...EVERYTHING, note: { kept: [3] } }])
    for (const options of [undefined, { build: {} }]) {
      let refused = 0;
      for (let n = 0; ; n++) {
        const m = new Model();
        m.replace(first, { build: {} });
        const before = held(m),
          what = `interrupted at read ${n}`;
        let calls = 0,
          answer;
        m.onChange(() => calls++);
        left = n;
        try {
          answer = m.replace(brittle(EVERYTHING), options);
        } catch (err) {
          answer = err.message;
        }
        const interrupted = left < 0;
        left = Infinity;
        if (!interrupted) {
          assert.equal(answer, first !== EVERYTHING || Boolean(options), 'read to the end');
          assert.equal(text(m.serialize()), text(EVERYTHING));
          break;
        }
        assert.equal(answer, 'interrupted', what);
        untouched(m, before, what);
        assert.equal(calls, 0, what);
        refused++;
      }
      assert.ok(refused > 100, `refused ${refused} times`);
    }
});

test('an edit does not look into the fields this version does not know, however much is in them', () => {
  withClock(() => {
    // Somebody who looks at this value, or writes it out as text, asks for its toJSON.
    let looks = 0;
    const spy = Object.defineProperty({}, 'toJSON', { enumerable: true, get: () => (looks++, () => 'written') }),
      note = { list: [1, { spy }] },
      data = structuredClone(EVERYTHING);
    // Not in the copy the pattern makes: when the pattern is taken apart its copies have a field fewer than before, and
    // two pieces with other fields than each other are compared as text, whatever is in them.
    for (const o of [data, ...data.bricks.slice(0, 3), data.assemblies[0], data.parameters[0], data.features[0]])
      o.note = note;
    for (const back of [false, true]) {
      const m = new Model();
      m.replace(data);
      // Once as the file put them there, and once as Undo brought them back.
      if (back) {
        m.replace({ ...data, tag: 'other' });
        m.undo();
      }
      // Two pieces that have one from an edit.
      m.update('b', { mine: { spy } });
      m.add({ ...at('b11', -9, 0, -9), mine: { spy } });
      const firsts = () => [m.bricks, m.assemblies, m.parameters, m.features].map(([o]) => o),
        were = firsts(),
        steps = m.past.length;
      looks = 0;
      for (const [what, how] of HAPPENINGS) {
        // This one is an opening, which has to read them, and so has every one after it.
        if (what === 'the document that is there') break;
        clock += 100;
        how(m);
      }
      // An edit that changes the first piece alone, one that writes to the fields, and one that lets the model go.
      m.update('a', { color: HEX[7] });
      m.transaction(() => (m.extra.tag = 'mine'));
      m.transaction(() => (m.build = {}));
      const { length } = m.past;
      for (let i = 0; i < length - steps; i++) m.undo();
      assert.ok(
        firsts().every((o, i) => o === were[i]),
        'the very piece, group, parameter and pattern the file put there',
      );
      for (let i = 0; i < length - steps; i++) m.redo();
      assert.equal(looks, 0);
      // The steps share what is in such a field, however many there are.
      for (const { state } of m.past.slice(steps)) assert.equal(state.extra.note, m.extra.note);
      assert.equal(m.extra.note.list[1].spy, spy);
    }
  });
});

// Reads of one piece that an edit leaves alone, and of the height of its part, which is asked for whenever somebody looks
// at where a piece stands or what holds it. The numbers were counted on af194e8, gravity off and on, and are the most
// there may be: whoever reads less is welcome.
test('an edit, an Undo and a Redo look at the pieces they leave alone no more often than before', () => {
  const tally = { reads: 0, heights: 0 },
    // Says how often a field of it is read. Nobody can write to it, so the model takes it as it is.
    counted = (o) => {
      const fields = Object.entries(o).map(([key, value]) => [
        key,
        { enumerable: true, get: () => (tally.reads++, value) },
      ]);
      return Object.freeze(Object.defineProperties({}, Object.fromEntries(fields)));
    },
    took = (fn) => {
      const { reads, heights } = tally;
      fn();
      return [tally.reads - reads, tally.heights - heights];
    },
    dome = lib.part('d22'),
    { h } = dome;
  Object.defineProperty(dome, 'h', { configurable: true, enumerable: true, get: () => (tally.heights++, h) });
  try {
    for (const gravity of [false, true]) {
      const m = new Model({ gravity }),
        most = (what, off, on, fn) => {
          const { revision } = m,
            [reads, heights] = took(fn),
            limit = (gravity && on) || off;
          assert.ok(
            reads <= limit[0] && heights <= limit[1],
            `${what}, gravity ${gravity}: ${reads} reads and ${heights} heights, at most ${limit}`,
          );
          return m.revision - revision;
        };
      m.replace(document('Counted', [...EVERYTHING.bricks.slice(2, 3), { id: 'e', ...at('b11', 9, 0, 0) }]));
      m.setParameters([{ name: 'n', expr: '2' }]);
      m.addMany([at('b22', 0, 0, 0), at('b22', 0, 3, 0)]);
      m.bricks.push(counted({ id: 'dome', ...at('d22', 0, 0, 9) }));
      // The model looks once at a piece it has not seen, and with gravity on it finds out that the build is held.
      m.transaction(() => (m.name = 'Seen'));
      const pair = m.bricks.slice(2, 4).map((b) => b.id),
        none = [0, 0];
      for (const [what, off, on, fn] of [
        ['a new name', none, none, () => m.transaction(() => (m.name = 'Renamed'))],
        ['another field', none, none, () => m.transaction(() => (m.extra = { tag: 'mine' }))],
        ['another build', none, none, () => m.transaction(() => (m.build = {}))],
        ['paint', [10, 1], null, () => m.update('c', { color: HEX[1] })],
        ['a move', [9, 1], [26, 3], () => m.update('c', { x: 7 })],
        ['a piece added', [9, 1], null, () => m.add(at('b11', -9, 0, -9))],
        ['a batch', [11, 1], null, () => m.batch({ update: [{ id: 'c', patch: { color: HEX[3] } }] })],
        ['a group', [2, 0], null, () => m.group(pair)],
        ['a group taken apart', none, none, () => m.ungroup(m.assemblies[0].id)],
        ['parameters', [12, 1], null, () => m.setParameters([{ name: 'n', expr: '3' }])],
        ['a delete', [2, 0], [19, 2], () => m.remove('e')],
        ['a pattern', [13, 1], null, () => m.addPattern({ sources: ['c'], count: '2', x: '0', y: '0', z: '3' })],
        ['a pattern taken apart', none, none, () => m.dissolvePattern(m.features[0].id)],
      ])
        assert.equal(most(what, off, on, fn), 1, `${what} is an edit`);
      most('nothing', none, none, () => m.transaction(() => {}));
      most('an edit that fails', none, none, () => fails(m));
      for (const step of ['undo', 'redo'])
        most(step, none, none, () => {
          for (let i = 0; i < 13; i++) assert.equal(m[step](), true);
        });
      // Leaving a build and coming back to it looks at no piece of either.
      m.replace(SMALL, { build: {} });
      for (const step of ['undo', 'redo']) most(`an opening, ${step}`, none, none, () => m[step]());
      // An opening looks at its document as often as validateProject does when it is asked alone: it is read once, and
      // the support of the build is walked once.
      const data = document('Opened', [
          counted({ id: 'd', ...at('d22', 0, 0, 0) }),
          { id: 'q', ...at('b11', 6, 0, 0) },
        ]),
        alone = took(() => validateProject(data, { gravity }));
      assert.ok(alone[0] > 0 && alone[1] > 0);
      for (const options of [undefined, { build: {} }, { build: {} }])
        assert.deepEqual(
          took(() => m.replace(data, options)),
          alone,
          `opened, gravity ${gravity}`,
        );
    }
  } finally {
    Object.defineProperty(dome, 'h', { value: h, configurable: true, enumerable: true, writable: true });
  }
});

test('only a build that was left is frozen: a step inside a build costs no time that grows with it', () => {
  withClock(() => {
    const m = new Model(),
      frozen = (state) =>
        [state, state.bricks, state.assemblies, state.parameters, state.features].filter(Object.isFrozen).length;
    m.replace(EVERYTHING);
    everything(m);
    const inside = [...m.past, ...m.future];
    assert.ok(inside.length > 15);
    assert.deepEqual([...new Set(inside.map(({ state }) => frozen(state)))], [0]);
    // Whoever listens is handed what the step holds, so that is frozen.
    m.replace(SMALL, { build: {} });
    assert.deepEqual(m.past.map(({ state }) => frozen(state)).filter(Boolean), [5]);
    m.undo();
    assert.equal(frozen(m.future[0].state), 5);
    assert.equal(frozen(m), 0);
  });
});

test('a file opens exactly when its version is one of FILE_VERSIONS', () => {
  assert.deepEqual(lib.FILE_VERSIONS, [1, 2]);
  const { version, ...none } = SMALL,
    values = [...Array(10).keys(), -1, 1.5, '1', '2', null, NaN, Infinity, true, [1], undefined];
  assert.equal(version, 1);
  for (const data of [none, ...values.map((value) => ({ ...SMALL, version: value }))]) {
    const m = new Model(),
      what = 'version' in data ? `version ${String(data.version)}` : 'no version',
      before = held(m);
    if (lib.FILE_VERSIONS.includes(data.version)) {
      assert.equal(validateProject(data).name, 'Small', what);
      assert.equal(m.replace(data, { build: {} }), true, what);
    } else {
      assert.throws(() => validateProject(data), { message: 'This is not a supported Bricklab project' }, what);
      assert.throws(
        () => m.replace(data, { build: {} }),
        { message: 'This is not a supported Bricklab project' },
        what,
      );
      untouched(m, before, what);
    }
  }
  // It is this list that decides, and not a second one that says the same today.
  lib.FILE_VERSIONS.push(3);
  try {
    assert.equal(validateProject({ ...SMALL, version: 3 }).name, 'Small');
  } finally {
    lib.FILE_VERSIONS.pop();
  }
  assert.throws(() => validateProject({ ...SMALL, version: 3 }));
});

test('opening a build and the edits after it walk the support of the build no more often than before', () => {
  const edits = [
    ['a piece on the plate', (m) => m.add(at('b22', 8, 0, 8))],
    ['a piece on that', (m) => m.add(at('b22', 8, 3, 8))],
    ['paint', (m) => m.update('b', { color: HEX[2] })],
    ['a move', (m) => m.update('c', { x: 5 })],
    ['a nudge', nudge(4)],
    ['a group', (m) => m.group(['c', last(m)])],
    ['parameters', (m) => m.setParameters([{ name: 'n', expr: '3' }])],
    ['a new name', (m) => m.transaction(() => (m.name = 'Renamed'))],
    ['a delete', (m) => m.remove('b')],
    ['a pattern', (m) => m.addPattern({ sources: ['a'], count: '2', x: '-4', y: '0', z: '0' })],
  ];
  // How many walks there have been after the opening, after each edit and after a dry run, as counted on af194e8, the
  // last commit before the model knew which build it has. With gravity on there were [1, 1, 1, 1, 2, 3, 3, 3, 3, 4, 4, 5]
  // then. Since cad-31 only the opening walks the build, and an edit asks the few pieces it can have to do with.
  const counts = [
    [false, [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]],
    [true, [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]],
  ];
  for (const [gravity, want] of counts)
    for (const options of [[], [{ build: {}, label: 'Open' }]]) {
      const m = new Model({ gravity });
      m.replace(EVERYTHING, ...options);
      const walks = [m.supportPasses];
      for (const [what, how] of edits) {
        const { revision } = m;
        how(m);
        assert.equal(m.revision, revision + 1, `${what} is an edit`);
        walks.push(m.supportPasses);
      }
      assert.equal(m.check({ update: [{ id: 'c', patch: { x: 3 } }] }), null);
      assert.deepEqual([...walks, m.supportPasses], want);
    }
});

test('a piece hung in the air from outside falls with the next edit, after an opening, an Undo and a Redo', () => {
  const kite = (y) => Object.freeze({ id: 'kite', ...at('b11', -9, y, -9) }),
    rename = (m) => m.transaction(() => (m.name += '.'), 'Rename'),
    pair = [new Earlier({ gravity: true }), new Model({ gravity: true })],
    told = (m) => [text(m.serialize()), m.fallen, m.revision, m.past.length, m.future.length];
  for (const [what, how, y, fallen] of [
    ['opened', (m) => void m.replace(SMALL, { build: {} }), undefined, 0],
    ['hung in the air', (m) => void m.bricks.push(kite(9)), 9, 0],
    ['an edit', rename, 0, 1],
    ['undone', (m) => m.undo(), 9, 0],
    ['another edit', rename, 0, 1],
    ['undone again', (m) => m.undo(), 9, 0],
    ['done again', (m) => m.redo(), 0, 0],
    ['undone once more', (m) => m.undo(), 9, 0],
    ['put on the plate from outside', (m) => void (m.bricks[1] = kite(0)), 0, 0],
    // Lifted in an edit, it falls back to where it was. Nothing has changed then, and what was undone can still be redone.
    ['lifted', (m) => m.transaction(() => (m.bricks[1] = kite(12))), 0, 1],
    ['the first edit done again', (m) => m.redo(), 0, 0],
    ['opened another', (m) => void m.replace(EVERYTHING, { build: {} }), undefined, 0],
    ['hung in the air there', (m) => void m.bricks.push(kite(9)), 9, 0],
    ['an edit there', rename, 0, 1],
  ]) {
    const [was, now] = pair.map(how);
    assert.equal(now, was, what);
    assert.deepEqual(told(pair[1]), told(pair[0]), what);
    assert.deepEqual([pair[1].bricks.find((b) => b.id === 'kite')?.y, pair[1].fallen], [y, fallen], what);
  }
});

test('two full builds take turns on the plate, and each is handed over whole', () => {
  const m = new Model({ gravity: true }),
    ear = listen(m),
    docs = [full('First', HEX[1]), full('Second', HEX[2])],
    moments = docs.map((data) => {
      const was = moment(m);
      assert.equal(m.replace(data, { build: {} }), true);
      heard(ear, m, was, data.name);
      assert.equal(text(m.serialize()), text(data));
      return moment(m);
    });
  assert.equal(m.update('Second7', { color: HEX[3] }), null);
  heard(ear, m, null, 'an edit');
  const edited = moment(m);
  m.undo();
  heard(ear, m, null, 'the edit undone');
  m.undo();
  heard(ear, m, moments[1], 'back to the first');
  reads(m, moments[0], 'back to the first');
  m.redo();
  heard(ear, m, moments[0], 'forward to the second');
  reads(m, moments[1], 'forward to the second');
  m.redo();
  reads(m, edited, 'and its edit');
});

const SESSIONS = Number(process.env.OPEN_SESSIONS || 210),
  STEPS = Number(process.env.OPEN_STEPS || 40),
  ONLY = process.env.OPEN_SEED === undefined ? null : Number(process.env.OPEN_SEED);

function random(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (n) => Math.floor(next() * n);
  return { next, int, pick: (list) => list[int(list.length)], chance: (p) => next() < p };
}

// The diary of a session. An entry of `past` or `future` is a step: its label, and the moment the plate goes to when the
// step is taken back or done again. It is kept from what was asked for and what was on the plate before and after. The
// model's own history is asked for one thing only: what it calls a step for which the caller chose no label.
function diary(gravity) {
  const m = new Model({ gravity }),
    now = moment(m);
  return {
    m,
    now,
    past: [],
    future: [],
    revision: 0,
    // The key of the last change and when it was made: an edit with the same key within 1.2 s joins its step.
    key: null,
    at: 0,
    ears: [listen(m), listen(m)],
    handed: [],
    // What each build last read like, which is how a library would open it again, and what it read like earlier.
    texts: new Map([[now.build, [now.file]]]),
    tally: {},
  };
}
const bump = (s, what) => (s.tally[what] = (s.tally[what] || 0) + 1);

// Does one thing and holds the model to the contract. `told` is what is known about it beforehand:
//   refused  nothing may change
//   file     what the document has to read like afterwards
//   build    the build that has to be on the plate if anything changes; the one before unless it is said
//   label    the label of its step, if the caller chose it
//   key      what it may share a step under
//   step     'undo' or 'redo'
//   wait     how long after the one before it is done, in ms
function act(s, what, how, told = {}) {
  const { m } = s,
    was = s.now;
  clock += told.wait ?? 40;
  const returned = how(),
    now = moment(m);
  let changed = now.build !== was.build || now.gravity !== was.gravity || now.file !== was.file;
  if (told.refused || typeof returned === 'string') assert.ok(!changed, `${what}: nothing may change`);
  if (told.file) assert.equal(now.file, told.file, `${what}: the document that was opened`);
  let outcome = changed ? 'a step' : typeof returned === 'string' ? 'refused' : 'nothing';
  if (told.step) {
    const [from, to] = told.step === 'undo' ? [s.past, s.future] : [s.future, s.past];
    // A step of two edits that cancel out leads to a document that reads the same, and it is a change all the same.
    changed = from.length > 0;
    if (changed) {
      const { label, moment: there } = from.pop();
      to.push({ label, moment: was });
      s.now = there;
      s.key = null;
      reads(m, there, what);
    }
    assert.equal(returned, changed, `${what}: whether there was a step`);
  } else if (changed) {
    assert.equal(now.build, told.build ?? was.build, `${what}: which build is on the plate`);
    if (told.key && told.key === s.key && clock - s.at < 1200 && s.past.length) outcome = 'in the step before';
    else {
      s.past.push({ label: told.label ?? m.undoLabel, moment: was });
      if (s.past.length > 80) {
        s.past.shift();
        bump(s, 'the oldest step is dropped');
      }
    }
    s.future = [];
    s.key = told.key ?? null;
    s.at = clock;
    s.now = now;
  }
  if (typeof returned === 'boolean') assert.equal(returned, changed, `${what}: whether anything changed`);
  if (changed) s.revision++;
  const left = changed && s.now.build !== was.build ? was : null;
  bump(s, `${what}: ${outcome}`);
  if (left) bump(s, `a build left by ${told.step ?? 'an edit or an opening'}`);

  assert.deepEqual([m.past.length, m.future.length], [s.past.length, s.future.length], `${what}: steps kept`);
  const label = (list) => (list.length ? list.at(-1).label : null);
  assert.deepEqual([m.undoLabel, m.redoLabel], [label(s.past), label(s.future)], `${what}: labels`);
  assert.ok(s.past.every((step) => typeof step.label === 'string'));
  assert.equal(m.revision, s.revision, `${what}: revision`);
  for (const ear of s.ears) {
    if (!changed) silent(ear, what);
    else if (left) s.handed.push([heard(ear, m, left, what), left]);
    else heard(ear, m, null, what);
  }
  const known = s.texts.get(s.now.build) ?? [];
  if (known.at(-1) !== s.now.file) s.texts.set(s.now.build, [...known.slice(-4), s.now.file]);
}
// Opens a document, or finds it refused for the reason validateProject gives.
function open(s, what, data, ...options) {
  const { m } = s,
    { file, error } = opened(structuredClone(data), m.gravity),
    [{ build, label = 'Open project' } = {}] = options;
  if (error)
    act(
      s,
      `${what}, refused`,
      () => assert.throws(() => m.replace(data, ...options), { name: error.name, message: error.message }),
      { refused: true },
    );
  else act(s, what, () => m.replace(data, ...options), { file, build, label });
}
// Every step the model keeps, in both directions, against the diary: label, build, gravity and document.
function compareHistory(s) {
  for (const kind of ['past', 'future']) {
    const kept = s.m[kind].map(({ label, state }) => [label, state.gravity, text(s.m.serialize(state))]);
    assert.deepEqual(
      kept,
      s[kind].map((step) => [step.label, step.moment.gravity, step.moment.file]),
      `what is kept in ${kind}`,
    );
    s.m[kind].forEach(({ state }, i) =>
      assert.equal(state.build, s[kind][i].moment.build, `whose step ${kind} ${i} is`),
    );
  }
}

// The documents of the four builds a session goes between: groups, parameters and patterns, unknown fields with one
// called `build` among them, and pieces in mid-air.
const FOUR = [
  dataOf('assemblies-v2.bricklab'),
  dataOf('pattern-v2.bricklab'),
  { ...dataOf('unknown-field-v1.bricklab'), build: { number: 7 } },
  dataOf('floating-v1.bricklab'),
];
const BAD = REFUSED.filter(({ why }) => why !== null).map(({ file }) => dataOf(file));

// Does one random thing: the table says how often each kind comes up.
function something(s, r, four, switching) {
  const { m } = s,
    { int, pick, chance } = r,
    any = () => (m.bricks.length ? pick(m.bricks) : { id: 'nope', x: 0, y: 0, z: 0, r: 0 }),
    spot = () => {
      const t = chance(0.6) ? any() : null;
      return t ? { x: t.x + int(3) - 1, y: t.y + 3, z: t.z + int(3) - 1 } : { x: int(24) - 12, y: 0, z: int(24) - 12 };
    },
    fresh = () => ({ ...at(pick(['b11', 'b22', 'b24', 'p22', 't12', 's22', 'n11a']), 0, 0, 0), ...spot(), r: int(4) }),
    change = (b) =>
      pick([{ color: pick(HEX) }, { x: b.x + pick([-1, 1]) }, { r: (b.r + 1) % 4 }, { y: b.y + pick([-3, 3]) }]),
    ops = () => ({
      add: chance(0.6) ? [fresh()] : [],
      update: chance(0.6) ? [any()].map((b) => ({ id: b.id, patch: change(b) })) : [],
      remove: chance(0.3) ? [any().id] : [],
    }),
    feature = () => (m.features.length ? pick(m.features).id : 'nope'),
    // Any of the four, as it was last seen, or as it was first saved.
    known = () => {
      const { build, data } = pick(four),
        texts = s.texts.get(build);
      return { build, data: texts ? JSON.parse(texts.at(-1)) : data, seen: Boolean(texts) };
    };
  const table = [
    // Openings: one of the four, a new build, the document on the plate as a new build, an earlier state of the build
    // that is on the plate, a document with nothing said about it, and one that is refused.
    [
      14,
      () => {
        const { build, data, seen } = known();
        const what =
          build === m.build ? 'the build on the plate opened' : seen ? 'a build seen before' : 'one of the four';
        open(s, what, data, { build, label: `Open ${data.name}` });
      },
    ],
    [3, () => open(s, 'a new build', pick([...FOUR, starter('blank'), SMALL]), { build: untouchable() })],
    [2, () => open(s, 'a copy as a new build', m.serialize(), { build: untouchable(), label: 'Duplicate' })],
    [
      4,
      () => {
        const said = pick([{}, { build: m.build }]);
        open(s, 'an earlier state', JSON.parse(pick(s.texts.get(m.build))), { ...said, label: 'Restore version' });
      },
    ],
    [2, () => open(s, 'a document alone', pick(FOUR))],
    [3, () => open(s, 'a bad document', pick(BAD), ...pick([[], [{ build: untouchable(), label: 'Never' }]]))],
    // Undo and redo, a few at a time.
    ...['undo', 'redo'].map((step) => [
      11,
      () => {
        for (let n = 1 + int(5); n > 0; n--) act(s, step, () => m[step](), { step });
      },
    ]),
    // Edits.
    [9, () => act(s, 'add', () => m.add(fresh()))],
    [2, () => act(s, 'add off the plate', () => m.add(at('b24', 15, 0, 0)), { refused: true })],
    [3, () => act(s, 'add several', () => m.addMany([fresh(), fresh()]))],
    [
      8,
      () => {
        const b = any();
        act(s, 'update', () => m.update(b.id, change(b)));
      },
    ],
    [3, () => act(s, 'remove', () => m.remove(any().id))],
    [4, () => act(s, 'batch', () => m.batch(ops(), 'Several'), { label: 'Several' })],
    [2, () => act(s, 'check', () => m.check(ops()), { refused: true })],
    [
      9,
      () => {
        const { id, x } = m.bricks.find((o) => !o.feature) ?? any(),
          key = pick(['nudge', 'nudge', 'nudge', 'drag']),
          by = pick([-1, 1]);
        for (let i = 1, n = 1 + int(3); i <= n; i++) {
          const update = [{ id, patch: { x: x + by * i } }],
            wait = pick([90, 1100, 1300]);
          act(s, 'nudge', () => m.batch({ update }, 'Nudge', key), { label: 'Nudge', key, wait });
        }
      },
    ],
    [2, () => act(s, 'group', () => m.group([any().id, any().id, any().id], 'Group'))],
    [1, () => act(s, 'ungroup', () => m.ungroup(m.assemblies.length ? pick(m.assemblies).id : 'nope'))],
    [2, () => act(s, 'parameters', () => m.setParameters([{ name: 'n', expr: String(2 + int(3)) }]))],
    [2, () => act(s, 'pattern', () => m.addPattern({ sources: [any().id], count: '2', x: '0', y: '0', z: '5' }))],
    [3, () => act(s, 'edit a pattern', () => m.editPattern(feature(), { z: String(3 + int(4)) }))],
    [2, () => act(s, 'dissolve', () => m.dissolvePattern(feature()))],
    [
      switching ? 4 : 0,
      () => act(s, 'gravity', () => m.setGravity(!m.gravity), { label: m.gravity ? 'Gravity off' : 'Gravity on' }),
    ],
    [
      3,
      () => {
        const name = pick(['Tower', 'Bridge', m.name]);
        act(s, 'rename', () => m.transaction(() => (m.name = name), 'Rename', 'name'), {
          label: 'Rename',
          key: 'name',
        });
      },
    ],
    [
      2,
      () => {
        const later = int(3);
        // One of the three is written where it is, the others come with another object to hold the fields.
        const write = () => (later === 1 ? (m.extra.later = later) : (m.extra = { ...m.extra, later }));
        act(s, 'unknown field', () => m.transaction(write, 'Field'), { label: 'Field' });
      },
    ],
    // What a function given to transaction() may do as well: write to the model's own lists where they are, fail half-way
    // with everything changed, or say that the plate shows another build.
    [
      4,
      () => {
        const id = `group ${int(1e9)}`;
        const write = () => {
          if (m.bricks.length) {
            m.assemblies.push({ id, name: 'In place' });
            m.bricks[0] = { ...m.bricks[0], assembly: id };
          }
          m.parameters.push({ name: `p${m.parameters.length}`, expr: '1' });
          if (m.features.length) m.features[0] = { ...m.features[0], name: id };
        };
        act(s, 'lists written to', () => m.transaction(write, 'In place'), { label: 'In place' });
      },
    ],
    [3, () => act(s, 'an edit that fails', () => fails(m), { refused: true })],
    [
      2,
      () => {
        const { build } = pick(four),
          key = pick([null, 'name']);
        act(s, 'adopt', () => m.transaction(() => (m.build = build), 'Adopt', key), { build, label: 'Adopt', key });
      },
    ],
    // One stops listening and another starts.
    [
      1,
      () => {
        s.ears.shift().stop();
        s.ears.push(listen(m));
      },
    ],
  ];
  let roll = r.next() * table.reduce((n, [weight]) => n + weight, 0);
  for (const [weight, run] of table) if ((roll -= weight) < 0) return run();
}

function session(seed) {
  const r = random(seed),
    s = diary(seed % 3 === 1),
    four = FOUR.map((data) => ({ build: untouchable(), data })),
    // Every tenth session is long enough to fill the 80 steps and push the oldest out.
    count = seed % 10 === 0 ? STEPS * 6 : STEPS;
  clock = 1000;
  let i = 0;
  try {
    for (; i < count; i++) {
      something(s, r, four, seed % 3 === 2);
      if (i % 20 === 19) compareHistory(s);
    }
    // All the way back, all the way forward, and every build that was left on the way is still what it was.
    compareHistory(s);
    for (const step of ['undo', 'redo'])
      while (s[step === 'undo' ? 'past' : 'future'].length) act(s, step, () => s.m[step](), { step });
    act(s, 'redo', () => s.m.redo(), { step: 'redo' });
    for (const [left, was] of s.handed) {
      assert.equal(left.build, was.build);
      assert.equal(text(s.m.serialize(left)), was.file, 'a build that was left, at the end of the session');
    }
  } catch (err) {
    err.message = `seed ${seed}, step ${i} (OPEN_SEED=${seed} runs this session alone): ${err.message}`;
    throw err;
  }
  return s.tally;
}

// What the default run has to have done at least 20 times, and what at least once: every way each kind of opening and
// edit can end. A run that no longer does it would find nothing and pass. `refused` is an edit the model gave a reason
// against, `nothing` one that left everything as it was.
const each = (outcome, kinds) => kinds.map((what) => `${what}: ${outcome}`);
const OFTEN = [
  ...each('a step', ['one of the four', 'a build seen before', 'a new build', 'a copy as a new build']),
  ...each('a step', ['an earlier state', 'a document alone', 'add', 'add several', 'update', 'remove', 'batch']),
  ...each('a step', ['nudge', 'group', 'ungroup', 'parameters', 'pattern', 'edit a pattern', 'dissolve', 'gravity']),
  ...each('a step', ['rename', 'unknown field', 'lists written to', 'adopt', 'undo', 'redo']),
  ...each('refused', ['add', 'add off the plate', 'add several', 'update', 'batch', 'nudge', 'check', 'group']),
  ...each('refused', ['ungroup', 'parameters', 'pattern', 'edit a pattern', 'dissolve']),
  ...each('nothing', ['the build on the plate opened', 'an earlier state', 'a bad document, refused', 'remove']),
  ...each('nothing', ['batch', 'check', 'rename', 'adopt', 'an edit that fails', 'undo', 'redo']),
  ...['nudge: in the step before', 'the oldest step is dropped', 'a build left by an edit or an opening'],
  ...['a build left by undo', 'a build left by redo'],
];
const ONCE = [
  ...each('nothing', ['a document alone', 'update', 'parameters', 'edit a pattern', 'unknown field']),
  ...each('in the step before', ['rename', 'adopt']),
];

test('random sessions over four builds go as the diary of the test says', () => {
  withClock(() => {
    if (ONLY !== null) return void session(ONLY);
    const all = {};
    for (let seed = 1; seed <= SESSIONS; seed++)
      for (const [what, n] of Object.entries(session(seed))) all[what] = (all[what] || 0) + n;
    if (SESSIONS < 200 || STEPS < 40) return;
    for (const [least, list] of [
      [20, OFTEN],
      [1, ONCE],
    ])
      for (const what of list)
        assert.ok(all[what] >= least, `${what}: ${all[what] || 0} times in ${SESSIONS} sessions, not ${least}`);
  });
});
