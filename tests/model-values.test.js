// A piece is a value. Once it is in the build its object never changes: an edit puts a new object in its place, and
// what the edit did not touch stays the very object it was, in the build and in the steps kept for undo. The same goes
// for groups, parameters and patterns.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Model, COLORS, validateProject } from '../dist/src/model.js';

const HEX = COLORS.map((c) => c[1]);
const at = (part, x, y, z, more = {}) => ({ part, x, y, z, r: 0, color: HEX[0], ...more });
// How an object reads, key order and hidden values included.
const text = (value) =>
  JSON.stringify(value, (k, v) => (v === undefined ? '<undefined>' : Object.is(v, -0) ? '<-0>' : v));
const ids = (list) => list.map((b) => b.id).sort();

// What the document holds before an edit, to compare with afterwards.
function watch(m) {
  const lists = { bricks: [...m.bricks], assemblies: [...m.assemblies], parameters: [...m.parameters] };
  lists.features = [...m.features];
  return { lists, texts: Object.values(lists).map((list) => list.map(text)) };
}
// Every object the document held still reads as it did, and every piece that reads as it did is the object it was.
// Gives back the pieces that are new objects, which is what the edit touched. Opening a project brings in a new object
// for every piece, and undo and redo can step across that, so for those (`swapped`) only the first half is asked.
function touched(m, before, what, swapped = false) {
  Object.values(before.lists).forEach((list, k) =>
    list.forEach((o, i) => assert.equal(text(o), before.texts[k][i], `${what}: an object in the document was changed`)),
  );
  if (swapped) return m.bricks;
  const was = new Map(before.lists.bricks.map((b) => [b.id, b])),
    held = new Set(before.lists.bricks);
  for (const b of m.bricks) {
    const old = was.get(b.id);
    if (old && text(old) === text(b)) assert.equal(b, old, `${what}: a piece that did not change is a new object`);
  }
  return m.bricks.filter((b) => !held.has(b));
}
function edit(m, what, fn, expected) {
  const before = watch(m),
    result = fn();
  assert.ok(result === null || result === undefined || result === true, `${what}: ${result}`);
  const fresh = touched(m, before, what);
  if (expected) assert.deepEqual(ids(fresh), ids(expected()), `${what}: which pieces are new objects`);
  return fresh;
}

test('every kind of edit puts a new object in place of what it changes and leaves the rest as they were', () => {
  const m = new Model(),
    piece = (id) => m.bricks.find((o) => o.id === id);
  const [a] = edit(m, 'add', () => m.add(at('b22', 0, 0, 0)));
  assert.equal(m.bricks[0], a);
  const stack = edit(
    m,
    'addMany',
    () => m.addMany([at('b22', 4, 0, 0), at('b22', 4, 3, 0), at('b11', -4, 0, 0), at('b11', -4, 9, 0)]),
    () => m.bricks.slice(1),
  );
  const [b, c, d, floating] = stack;
  for (const [what, patch] of [
    ['move', { x: 1 }],
    ['turn', { r: 1 }],
    ['raise', { y: 3 }],
    ['lower', { y: 0 }],
    ['paint', { color: HEX[3] }],
  ]) {
    const old = m.bricks[0],
      was = text(old);
    edit(
      m,
      what,
      () => m.update(old.id, patch),
      () => [m.bricks[0]],
    );
    assert.notEqual(m.bricks[0], old, `${what}: the piece is a new object`);
    assert.equal(text(old), was, `${what}: the old object reads as it did`);
  }
  edit(
    m,
    'a patch that sets what is already there',
    () => m.update(a.id, { x: m.bricks[0].x, color: m.bricks[0].color }),
    () => [],
  );
  edit(
    m,
    'batch',
    () =>
      m.batch({
        add: [at('p22', 8, 0, 0)],
        update: [{ id: c.id, patch: { color: HEX[2] } }],
        remove: [d.id],
      }),
    () => [piece(c.id), m.bricks.at(-1)],
  );
  edit(
    m,
    'remove',
    () => m.remove(m.bricks.at(-1).id),
    () => [],
  );
  edit(
    m,
    'group',
    () => m.group([b.id, c.id], 'Stack'),
    () => [piece(b.id), piece(c.id)],
  );
  const stackGroup = m.assemblies[0];
  edit(
    m,
    'group around a group',
    () => m.group([b.id, a.id], 'Both'),
    () => [piece(a.id)],
  );
  assert.notEqual(m.assemblies[0], stackGroup, 'a group that gains a parent is a new object');
  assert.equal(stackGroup.parent, undefined, 'and the old one reads as it did');
  edit(
    m,
    'ungroup',
    () => m.ungroup(m.assemblies[1].id),
    () => [piece(a.id)],
  );
  assert.equal(m.assemblies[0].parent, undefined);
  edit(
    m,
    'gravity',
    () => m.setGravity(true),
    () => [piece(floating.id)],
  );
  assert.equal(m.fallen, 1);
  assert.equal(floating.y, 9, 'the piece that fell is a new object, and the old one is still up there');
  assert.equal(piece(floating.id).y, 0);
  edit(m, 'gravity off', () => m.setGravity(false));
  edit(
    m,
    'parameters',
    () => m.setParameters([{ name: 'n', expr: '2' }]),
    () => [],
  );
  edit(
    m,
    'pattern',
    () => m.addPattern({ sources: [a.id], count: 'n', x: '0', y: '0', z: '4' }),
    () => m.bricks.filter((o) => o.feature),
  );
  const first = m.bricks.find((o) => o.feature);
  edit(
    m,
    'a parameter that makes the pattern longer',
    () => m.setParameters([{ name: 'n', expr: '3' }]),
    () => m.bricks.filter((o) => o.feature && o !== first),
  );
  assert.equal(m.bricks.filter((o) => o.feature).length, 2);
  edit(
    m,
    'an edit elsewhere while a pattern is in the build',
    () => m.update(b.id, { color: HEX[5] }),
    () => [piece(b.id)],
  );
  edit(
    m,
    'moving the source of a pattern',
    () => m.update(a.id, { x: piece(a.id).x - 1 }),
    () => [piece(a.id), ...m.bricks.filter((o) => o.feature)],
  );
  edit(
    m,
    'editing the pattern',
    () => m.editPattern(m.features[0].id, { z: '5' }),
    () => m.bricks.filter((o) => o.feature),
  );
  const copies = m.bricks.filter((o) => o.feature);
  edit(
    m,
    'dissolving the pattern',
    () => m.dissolvePattern(m.features[0].id),
    () => copies.map((o) => piece(o.id)),
  );
  assert.ok(
    copies.every((o) => o.feature),
    'the old copies still say they belong to the pattern',
  );

  // Undo puts back the very objects that were there, and redo the very objects the edit made.
  const after = [...m.bricks];
  assert.equal(m.undo(), true);
  const back = m.bricks.filter((o) => o.feature);
  assert.ok(back.length === copies.length && back.every((o, i) => o === copies[i]));
  assert.ok(m.bricks.every((o) => o.feature || after.includes(o)));
  assert.equal(m.redo(), true);
  assert.ok(m.bricks.length === after.length && m.bricks.every((o, i) => o === after[i]));

  // Opening a project replaces every piece, and what was there is left alone.
  const before = watch(m);
  m.replace(m.serialize());
  touched(m, before, 'replace', true);
  assert.ok(m.bricks.every((o, i) => o !== after[i] && text(o) === text(after[i])));
});

test('nothing can write to a piece, a group, a parameter or a pattern that is in the document', () => {
  const m = new Model();
  m.addMany([at('b22', 0, 0, 0), at('b22', 4, 0, 0)]);
  m.group(
    m.bricks.map((b) => b.id),
    'Pair',
  );
  m.setParameters([{ name: 'n', expr: '2' }]);
  m.addPattern({ sources: [m.bricks[0].id], count: 'n', x: '0', y: '3', z: '0' });
  const data = m.serialize(),
    loaded = validateProject(data);
  for (const doc of [m, loaded]) {
    assert.throws(() => (doc.bricks[0].x = 9), TypeError);
    assert.throws(() => delete doc.bricks[0].assembly, TypeError);
    assert.throws(() => (doc.assemblies[0].name = 'x'), TypeError);
    assert.throws(() => (doc.parameters[0].expr = '9'), TypeError);
    assert.throws(() => (doc.features[0].count = '9'), TypeError);
    assert.throws(() => doc.features[0].sources.push('x'), TypeError);
  }
  // What serialize() hands out is a copy for the caller to do with as they like.
  data.bricks[0].x = 9;
  data.features[0].sources.push('x');
  assert.equal(m.bricks[0].x, 0);
});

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
function deepFreeze(m) {
  for (const doc of [m, ...m.past.map((p) => p.state), ...m.future.map((p) => p.state)]) {
    for (const list of [doc.bricks, doc.assemblies, doc.parameters, doc.features]) list.forEach(Object.freeze);
    doc.features.forEach((f) => Object.freeze(f.sources));
  }
}
const PARTS = ['b11', 'b12', 'b22', 'b24', 'p11', 'p22', 't22', 's22', 'r11', 'n11a', 'h11a'];
// MODEL_VALUES_STEPS makes the random sessions longer for a soak run.
const SESSION = Number(process.env.MODEL_VALUES_STEPS) || 250;

// One random edit. Returns true when it may have brought in whole new objects: a project opened, or a step undone or
// redone.
function anything(m, r) {
  const { int, pick, chance } = r,
    plain = m.bricks.filter((b) => !b.feature),
    some = () => (m.bricks.length ? pick(m.bricks) : { id: 'nope', x: 0, y: 0, z: 0, r: 0, color: HEX[0] }),
    spot = () => {
      const t = m.bricks.length && chance(0.7) ? pick(m.bricks) : null;
      return t
        ? { x: t.x + int(3) - 1, y: t.y + (chance(0.8) ? 3 : 0), z: t.z + int(3) - 1 }
        : { x: int(9) - 4, y: chance(0.8) ? 0 : int(6), z: int(9) - 4 };
    },
    fresh = () => at(pick(PARTS), 0, 0, 0, { ...spot(), r: int(4), color: pick(HEX) }),
    change = (b) =>
      pick([
        { x: b.x + pick([-1, 1]) },
        { z: b.z + pick([-2, 2]) },
        { r: (b.r + 1) % 4 },
        { y: b.y + pick([-3, -1, 1, 3]) },
        { color: pick(HEX) },
        { color: b.color },
        { part: pick(PARTS) },
      ]);
  const roll = int(100);
  if (roll < 22) m.add(fresh());
  else if (roll < 28) m.addMany([fresh(), fresh()]);
  else if (roll < 46) {
    const b = some();
    m.update(b.id, change(b));
  } else if (roll < 52) m.remove(some().id);
  else if (roll < 60) {
    const b = some();
    m.batch({ add: chance(0.5) ? [fresh()] : [], update: [{ id: b.id, patch: change(b) }], remove: [some().id] });
  } else if (roll < 65) m.group([some().id, some().id, some().id], 'Group');
  else if (roll < 68) m.ungroup(m.assemblies.length ? pick(m.assemblies).id : 'nope');
  else if (roll < 71) m.setGravity(!m.gravity);
  else if (roll < 75) m.setParameters(pick([[{ name: 'n', expr: '2' }], [{ name: 'n', expr: '3' }], []]));
  else if (roll < 80)
    m.addPattern({
      sources: plain.length ? [pick(plain).id] : ['nope'],
      count: pick(['2', '3', 'n']),
      x: pick(['0', '2']),
      y: pick(['0', '3']),
      z: pick(['0', '2']),
    });
  else if (roll < 84 && m.features.length) m.editPattern(pick(m.features).id, { count: pick(['2', '3', 'n']) });
  else if (roll < 86 && m.features.length) m.dissolvePattern(pick(m.features).id);
  else if (roll < 92) return m.undo();
  else if (roll < 96) return m.redo();
  else if (roll < 98) {
    const data = m.serialize();
    if (data.bricks.length && chance(0.5)) data.bricks[0].color = pick(HEX);
    // A fall can leave a side stud pressed against a piece, and a build like that is refused when it is opened again.
    try {
      m.replace(data);
    } catch {
      return false;
    }
    return true;
  } else
    assert.throws(() =>
      m.transaction(() => {
        m.bricks = m.bricks.slice(1);
        m.assemblies = [];
        m.name = 'gone';
        throw Error('boom');
      }),
    );
  return false;
}

// What a model holds, without the ids it made up, so two models driven the same way can be compared.
const shape = (m) => ({
  pieces: m.bricks.map(({ id, assembly, feature, ...rest }) => [rest, assembly !== undefined, feature !== undefined]),
  groups: m.assemblies.map((a) => [a.name, a.parent !== undefined]),
  parameters: m.parameters,
  patterns: m.features.map(({ id, sources, ...rest }) => [rest, sources.length]),
  steps: [m.past.length, m.future.length, m.undoLabel, m.redoLabel],
  rest: [m.name, m.gravity, m.fallen, m.revision],
});

test('with the whole document frozen after every step, every edit does what it does when nothing is frozen', () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const frozen = new Model({ gravity: seed % 2 === 0 }),
      plain = new Model({ gravity: seed % 2 === 0 }),
      r = random(seed),
      twin = random(seed);
    for (let i = 0; i < SESSION; i++) {
      deepFreeze(frozen);
      const before = watch(frozen),
        what = `seed ${seed}, step ${i}`;
      let swapped;
      try {
        swapped = anything(frozen, r);
      } catch (err) {
        assert.fail(`${what}: ${err.stack}`);
      }
      anything(plain, twin);
      touched(frozen, before, what, swapped);
      assert.deepEqual(shape(frozen), shape(plain), what);
    }
  }
});

test('a function that throws half-way leaves the very objects that were there', () => {
  const m = new Model();
  m.addMany([at('b22', 0, 0, 0), at('b22', 4, 0, 0), at('b22', 8, 0, 0)]);
  m.group([m.bricks[0].id, m.bricks[1].id]);
  const before = watch(m),
    past = m.past.length,
    revision = m.revision;
  assert.throws(
    () =>
      m.transaction(() => {
        m.bricks = [m.bricks[2], { ...m.bricks[0], x: 12 }];
        m.assemblies = [];
        m.name = 'half';
        throw Error('boom');
      }),
    /boom/,
  );
  assert.deepEqual(touched(m, before, 'rollback'), []);
  assert.ok(m.bricks.length === 3 && m.bricks.every((b, i) => b === before.lists.bricks[i]));
  assert.ok(m.assemblies.every((a, i) => a === before.lists.assemblies[i]));
  assert.deepEqual([m.name, m.past.length, m.revision], ['Untitled build', past, revision]);
  // A write in place cannot be undone by putting a list back, so it must not be possible.
  assert.throws(() => m.transaction(() => (m.bricks[0].x = 9)), TypeError);
  assert.equal(m.bricks[0].x, 0);
});

// Older tests put plain objects straight into the model's lists, and 0.12.0 let a caller go on writing to them: every
// step it kept held a copy. The steps now share what is in the lists, so what a caller can still write to is copied for
// them, and only that.
test('the steps kept for undo hold nothing a caller can still write to', () => {
  const m = new Model(),
    mine = { ...at('b11', 0, 0, 0), id: 'mine', assembly: 'g' },
    group = { id: 'g', name: 'Mine' },
    parameter = { name: 'k', expr: '2' },
    pattern = { id: 'row', name: 'Row', sources: ['mine'], count: '1', x: '2', y: '0', z: '0' },
    // A pattern nobody can write to, with a list of sources that somebody still can.
    sealed = Object.freeze({ ...pattern, id: 'col', sources: ['mine'] });
  m.bricks.push(mine);
  m.assemblies.push(group);
  m.parameters.push(parameter);
  m.features.push(pattern, sealed);
  assert.equal(m.add(at('b11', 4, 0, 0)), null);
  // Another piece of the caller's, put in after the model has had its first look at the list.
  const late = { ...at('b11', 8, 0, 0), id: 'late' };
  m.bricks.push(late);
  assert.equal(m.add(at('b11', 12, 0, 0)), null);
  const step = m.past.at(-1).state,
    copies = [step.bricks[0], step.assemblies[0], step.parameters[0], step.features[0]];
  // The caller's objects stay in the document and stay the caller's. The step holds frozen copies of them.
  assert.deepEqual([m.bricks[0], m.assemblies[0], m.parameters[0], m.features[0]], [mine, group, parameter, pattern]);
  [mine, group, parameter, pattern].forEach((original, i) => {
    assert.ok(!Object.isFrozen(original), 'the caller can still write to its own object');
    assert.notEqual(copies[i], original);
    assert.ok(Object.isFrozen(copies[i]));
    assert.equal(text(copies[i]), text(original));
  });
  assert.ok(Object.isFrozen(step.features[0].sources) && step.features[0].sources !== pattern.sources);
  assert.ok(Object.isFrozen(step.features[1].sources) && step.features[1].sources !== sealed.sources);
  assert.ok(step.bricks[2] !== late && Object.isFrozen(step.bricks[2]));
  // The pieces the model made are shared, as every piece it makes is.
  assert.equal(step.bricks[1], m.bricks[1]);
  assert.equal(m.snapshot().bricks[3], m.bricks[3]);
  mine.x = 2;
  late.x = 9;
  group.name = 'Renamed';
  parameter.expr = '3';
  pattern.count = '4';
  pattern.sources.push('nope');
  sealed.sources.push('nope');
  assert.equal(m.undo(), true);
  assert.deepEqual([m.bricks[0].x, m.bricks[2].x, m.assemblies[0].name, m.parameters[0].expr], [0, 8, 'Mine', '2']);
  assert.deepEqual([m.features[0].count, m.features[0].sources, m.features[1].sources], ['1', ['mine'], ['mine']]);
  assert.equal(m.redo(), true);
  assert.deepEqual([m.bricks[0].x, m.bricks[2].x, m.assemblies[0].name, m.parameters[0].expr], [2, 9, 'Renamed', '3']);
  assert.deepEqual([m.features[0].count, m.features[0].sources], ['4', ['mine', 'nope']]);
  assert.deepEqual(m.features[1].sources, ['mine', 'nope']);

  // An edit that fails half-way goes back to what the caller's piece was, though the piece was written to in place.
  const other = { ...at('b11', -4, 0, 0), id: 'other' };
  m.bricks.push(other);
  assert.throws(
    () =>
      m.transaction(() => {
        other.x = -9;
        throw Error('boom');
      }),
    /boom/,
  );
  assert.equal(m.piece('other').x, -4);
  // And a write in place that goes through is an edit, with a step that goes back to what the piece was.
  const third = { ...at('b11', -8, 0, 4), id: 'third' },
    steps = m.past.length;
  m.bricks.push(third);
  assert.equal(
    m.transaction(() => (third.x = -10), 'Shift'),
    true,
  );
  assert.deepEqual([m.past.length, m.undoLabel, m.piece('third').x], [steps + 1, 'Shift', -10]);
  assert.equal(m.undo(), true);
  assert.equal(m.piece('third').x, -8);
});

const reachable = (m) => {
  const all = new Set(m.bricks);
  for (const { state } of [...m.past, ...m.future]) for (const b of state.bricks) all.add(b);
  return all.size;
};
const full = () => ({
  format: 'bricklab',
  version: 1,
  name: 'Full',
  bricks: Array.from({ length: 2000 }, (_, i) => ({
    id: 'p' + i,
    part: 'p11',
    x: (i % 32) - 16,
    y: Math.floor(i / 1024),
    z: (Math.floor(i / 32) % 32) - 16,
    r: 0,
    color: HEX[i % HEX.length],
  })),
});

test('the steps kept for undo share every piece an edit did not touch', () => {
  const m = new Model();
  for (let i = 0; i < 30; i++) m.add(at('b11', i - 15, 0, 0));
  const before = [...m.bricks],
    target = before[7];
  m.update(target.id, { color: HEX[4] });
  const kept = m.past.at(-1).state.bricks;
  assert.notEqual(kept, m.bricks, 'the kept step has its own list');
  assert.ok(kept.every((b, i) => b === before[i]));
  assert.equal(m.bricks.filter((b, i) => b !== kept[i]).length, 1);
  assert.equal(reachable(m), 31);
  const copy = m.snapshot();
  assert.notEqual(copy.bricks, m.bricks);
  assert.ok(copy.bricks.every((b, i) => b === m.bricks[i]));
});

for (const gravity of [false, true])
  test(`80 single-piece edits on 2,000 pieces keep 2,080 piece objects, gravity ${gravity ? 'on' : 'off'}`, () => {
    const m = new Model({ gravity });
    m.replace(full());
    assert.equal(m.bricks.length, 2000);
    for (let i = 0; i < 80; i++) {
      const b = m.bricks[(i * 37) % 2000];
      assert.equal(m.update(b.id, { color: HEX[(HEX.indexOf(b.color) + 1) % HEX.length] }), null);
    }
    assert.equal(m.past.length, 80);
    assert.equal(reachable(m), 2080);
    for (let i = 0; i < 30; i++) m.undo();
    assert.equal(m.future.length, 30);
    assert.equal(reachable(m), 2080);
    // The 81st step pushes the oldest out, and the piece only that step still held goes with it.
    for (let i = 0; i < 30; i++) m.redo();
    const b = m.bricks[1999];
    assert.equal(m.update(b.id, { color: HEX[(HEX.indexOf(b.color) + 1) % HEX.length] }), null);
    assert.equal(m.past.length, 80);
    assert.equal(reachable(m), 2080);
  });

for (const gravity of [false, true])
  test(`an edit asks only the pieces it changed whether they can be written to, gravity ${gravity ? 'on' : 'off'}`, () => {
    const m = new Model({ gravity });
    m.replace(full());
    const last = m.bricks[1999],
      paint = (i) => {
        const b = m.bricks[(i * 37) % 1999];
        assert.equal(m.update(b.id, { color: HEX[(HEX.indexOf(b.color) + 1) % HEX.length] }), null);
      };
    // One piece goes, to leave room for one. The first edit after a project is opened looks at every piece once.
    m.remove(last.id);
    paint(0);
    const real = Object.isFrozen;
    let asked = 0;
    Object.isFrozen = (o) => (asked++, real(o));
    try {
      for (let i = 1; i <= 40; i++) paint(i);
      assert.equal(m.add(at('p11', last.x, last.y, last.z)), null);
      for (let i = 0; i < 10; i++) m.undo();
      for (let i = 0; i < 10; i++) m.redo();
      paint(41);
      assert.ok(asked < 200, `62 edits and steps on 2,000 pieces asked ${asked} times`);
      // Taking the first piece out moves every other piece up a place, so the step after it looks at each of them
      // once (and with gravity on, so does the settling). Undo and redo know what they put back.
      asked = 0;
      m.remove(m.bricks[0].id);
      m.undo();
      m.redo();
      paint(42);
      assert.ok(asked < (gravity ? 5000 : 3000), `a removal, its undo and redo and an edit asked ${asked} times`);
    } finally {
      Object.isFrozen = real;
    }
  });

// The clock decides whether two edits are one undo step, so the test owns it.
test('nudges that become one undo step share every piece but the one nudged', () => {
  let now = 1000;
  Object.defineProperty(performance, 'now', { value: () => now, configurable: true, writable: true });
  try {
    const m = new Model();
    m.addMany(Array.from({ length: 20 }, (_, i) => at('b11', i - 10, 0, 0)));
    const before = [...m.bricks],
      id = before[3].id,
      nudge = (z) => m.batch({ update: [{ id, patch: { z } }] }, 'Move 1 piece', 'nudge');
    for (let z = 1; z <= 6; z++) {
      now += 100;
      assert.equal(nudge(z), null);
    }
    assert.equal(m.past.length, 2, 'six nudges are one step');
    assert.ok(m.past[1].state.bricks.every((b, i) => b === before[i]));
    assert.ok(m.bricks.every((b, i) => (i === 3) !== (b === before[i])));
    // The five objects the piece went through on the way are kept by nothing.
    assert.equal(reachable(m), 21);
    now += 5000;
    assert.equal(nudge(7), null);
    assert.equal(m.past.length, 3, 'a nudge that comes too late is a step of its own');
    assert.equal(reachable(m), 22);
    m.undo();
    assert.equal(m.piece(id).z, 6);
    m.undo();
    assert.ok(
      m.bricks.every((b, i) => b === before[i]),
      'undo puts back the very pieces from before the first nudge',
    );
    m.redo();
    assert.equal(m.piece(id).z, 6);
  } finally {
    delete performance.now;
  }
});

test('a project that is refused leaves the very objects, the steps and what was known as they were', () => {
  for (const gravity of [false, true]) {
    const m = new Model({ gravity });
    m.addMany([at('b22', 0, 0, 0), at('b22', 0, 3, 0)]);
    m.update(m.bricks[0].id, { color: HEX[2] });
    m.undo();
    const list = m.bricks,
      before = watch(m),
      passes = m.supportPasses,
      steps = [m.past.length, m.future.length, m.revision, m.redoLabel],
      good = m.serialize();
    for (const bad of [
      null,
      {},
      { ...good, version: 99 },
      { ...good, bricks: [good.bricks[0], good.bricks[0]] },
      { ...good, bricks: [{ ...good.bricks[0], x: 99 }] },
      { ...good, bricks: [good.bricks[0], { ...good.bricks[1], y: 1 }] },
      { ...good, version: 2, assemblies: [{ id: 'a', parent: 'ghost' }] },
    ])
      assert.throws(() => m.replace(structuredClone(bad)), Error);
    assert.equal(m.bricks, list, 'the list itself is the one that was there');
    assert.deepEqual(touched(m, before, 'a refused project'), []);
    assert.deepEqual([m.past.length, m.future.length, m.revision, m.redoLabel], steps);
    assert.equal(m.supportPasses, passes, 'a project that is refused is not counted as settled');
    assert.equal(m.piece(good.bricks[1].id), m.bricks[1]);
    if (gravity) {
      assert.equal(m.add(at('b11', 0, 6, 0)), null);
      assert.equal(m.supportPasses, passes, 'the build is still known to be held');
    }
  }
});

test('piece(id) gives the piece the list holds, through every kind of change', () => {
  const m = new Model();
  const agrees = (what) => {
    for (const b of m.bricks) assert.equal(m.piece(b.id), b, what);
    assert.equal(m.piece('nope'), undefined, what);
    assert.equal(m.piece(undefined), undefined, what);
  };
  agrees('empty');
  m.add(at('b22', 0, 0, 0));
  agrees('add');
  m.addMany([at('b22', 4, 0, 0), at('b22', 8, 0, 0), at('b11', -4, 6, 0)]);
  agrees('addMany');
  const [a, b, c] = m.bricks.map((o) => o.id);
  m.update(a, { x: 1 });
  agrees('update');
  assert.equal(m.piece(a).x, 1);
  m.remove(b);
  agrees('remove');
  assert.equal(m.piece(b), undefined);
  m.batch({ add: [at('p22', -8, 0, 0)], update: [{ id: c, patch: { color: HEX[1] } }], remove: [a] });
  agrees('batch');
  m.group([c, m.bricks.at(-1).id]);
  agrees('group');
  m.setGravity(true);
  agrees('gravity');
  m.undo();
  agrees('undo');
  m.undo();
  m.undo();
  agrees('more undo');
  m.redo();
  agrees('redo');
  m.addPattern({ sources: [c], count: '3', x: '0', y: '0', z: '3' });
  agrees('pattern');
  m.editPattern(m.features[0].id, { count: '2' });
  agrees('shorter pattern');
  m.replace(m.serialize());
  agrees('replace');
  assert.throws(() =>
    m.transaction(() => {
      m.bricks = [];
      throw Error('boom');
    }),
  );
  agrees('rollback');
  // What older tests and the studio's boot do without asking the model.
  m.bricks.push({ ...at('b11', 12, 0, 12), id: 'pushed' });
  agrees('a piece pushed straight into the list');
  m.bricks = m.bricks.slice(1);
  agrees('a list put in place directly');
  Object.assign(m, validateProject(full()));
  agrees('a project loaded at boot');
  assert.equal(m.piece('p1999'), m.bricks[1999]);
});

// The natural way for a function given to transaction() to change a piece: look it up, then put another in its place.
test('a piece looked up and then replaced inside one edit is the one the next edit works on', () => {
  const lookups = {
    'piece()': (m, id) => m.piece(id),
    'members()': (m, id) => m.members(id),
    'check()': (m, id) => m.check({ update: [{ id, patch: { r: 2 } }] }),
  };
  for (const gravity of [false, true])
    for (const [what, look] of Object.entries(lookups)) {
      const m = new Model({ gravity });
      for (const x of [0, 2, 4]) m.add(at('b22', x, 0, 0));
      const id = m.bricks[1].id,
        swap = (patch) => {
          look(m, id);
          m.bricks[1] = { ...m.bricks[1], ...patch };
          assert.equal(m.piece(id), m.bricks[1], `${what}: looked up again inside the edit`);
        };
      m.transaction(() => swap({ color: HEX[1] }));
      assert.equal(m.piece(id), m.bricks[1], what);
      assert.equal(m.update(id, { r: 1 }), null);
      assert.deepEqual([m.bricks[1].color, m.bricks[1].r], [HEX[1], 1], what);
      assert.deepEqual(Object.keys(m.bricks), ['0', '1', '2'], what);
      // The next edit may also be made before the first one is over.
      m.transaction(() => {
        swap({ color: HEX[2] });
        assert.equal(m.update(id, { r: 3 }), null);
        swap({ z: 4 });
      });
      assert.equal(m.piece(id), m.bricks[1], `${what}: an edit inside an edit`);
      assert.deepEqual([m.bricks[1].color, m.bricks[1].r, m.bricks[1].z], [HEX[2], 3, 4], what);
      assert.deepEqual(Object.keys(m.bricks), ['0', '1', '2'], what);
      // And after one that failed, looking pieces up goes back to costing no walk.
      assert.throws(() =>
        m.transaction(() => {
          swap({ z: 8 });
          throw Error('boom');
        }),
      );
      assert.equal(m.piece(id), m.bricks[1], `${what}: rollback`);
      assert.equal(m.bricks[1].z, 4);
      assert.equal(m.byId(), m.byId(), `${what}: the index is kept between edits`);
    }
});

test('piece(id) does not walk the list, and add, update and remove keep its index right', () => {
  const m = new Model();
  for (let i = 0; i < 40; i++) m.add(at('b11', i - 16, 0, 0));
  // A piece whose id counts how often it is read: any walk of the list reads it.
  let reads = 0;
  const spy = Object.defineProperty(at('b11', 0, 0, 5), 'id', { enumerable: true, get: () => (reads++, 'spy') });
  m.bricks.push(spy);
  const first = m.bricks[0].id,
    quiet = (what) => {
      const n = reads;
      for (let i = 0; i < 60; i++) {
        assert.equal(m.piece(m.bricks[i % 30].id), m.bricks[i % 30]);
        assert.equal(m.piece('nope'), undefined);
      }
      assert.equal(reads, n, `${what}: looking pieces up read the list`);
    };
  assert.equal(m.piece(first), m.bricks[0]);
  quiet('after the first lookup');
  assert.equal(m.add(at('b11', 0, 0, 8)), null);
  quiet('after add');
  assert.equal(m.update(first, { z: 3 }), null);
  quiet('after update');
  assert.equal(m.piece(first).z, 3);
  m.remove(m.bricks[5].id);
  quiet('after remove');
  assert.equal(m.update(first, { color: HEX[2] }), null);
  quiet('after a second update');
});

// The snap solver asks space() whether the piece it aims at is held, and asks by the object.
test('space() holds the pieces of the document as it stands, also when an edit moves no revision', () => {
  for (const gravity of [false, true]) {
    const m = new Model({ gravity });
    m.addMany([at('b22', 0, 0, 0), at('b22', 0, 3, 0), at('b22', 4, 0, 0)]);
    const current = (what) => {
      const space = m.space(null),
        indexed = new Set([...space.index.values()].flat());
      assert.deepEqual([indexed.size, space.holding.size], [m.bricks.length, m.bricks.length], what);
      for (const b of m.bricks) assert.ok(indexed.has(b) && space.holding.has(b), what);
    };
    current('at first');
    // The project that is open, opened again: new objects, and nothing a file would show has changed.
    const revision = m.revision,
      before = m.bricks[0];
    m.replace(m.serialize());
    assert.equal(m.revision, revision);
    assert.notEqual(m.bricks[0], before);
    current('after opening the same project');
    // An edit that asks half-way and then fails.
    assert.throws(() =>
      m.transaction(() => {
        m.bricks = m.bricks.map((b) => ({ ...b, z: b.z + 4 }));
        assert.equal(m.space(null).holding.size, 3);
        throw Error('boom');
      }),
    );
    assert.equal(m.revision, revision);
    current('after an edit that failed');
  }
});

test('finding out whether anything changed does not serialise the build', () => {
  const m = new Model();
  for (let i = 0; i < 60; i++) m.add(at('b11', (i % 30) - 15, 0, Math.floor(i / 30) * 2));
  // Two entries that differ in some odd way may still be turned into text to compare them. A list of the build is not.
  const real = JSON.stringify,
    lists = [];
  JSON.stringify = (value, ...rest) => {
    if (Array.isArray(value) && value.length > 1) lists.push(value.length);
    return real(value, ...rest);
  };
  try {
    const b = m.bricks[3];
    assert.equal(m.update(b.id, { x: b.x, z: 5 }), null);
    assert.equal(m.update(b.id, { z: 5 }), null);
    m.remove(m.bricks[9].id);
    assert.equal(m.batch({ update: [{ id: m.bricks[1].id, patch: { color: HEX[1] } }] }), null);
    m.undo();
    m.redo();
  } finally {
    JSON.stringify = real;
  }
  assert.deepEqual(lists, []);
  assert.equal(m.past.length, 63);
});

test('an edit that changes nothing a file would show records no step, as before', () => {
  const m = new Model();
  m.addMany([at('b22', 0, 0, 0), at('b22', 4, 0, 0)]);
  const a = m.bricks[0].id,
    steps = () => [m.past.length, m.future.length, m.revision];
  m.update(a, { color: HEX[1] });
  m.undo();
  const before = steps();
  for (const patch of [{ x: 0 }, { x: -0 }, { color: HEX[0], r: 0 }, {}, { note: undefined }]) {
    assert.equal(m.update(a, patch), null);
    assert.equal(m.batch({ update: [{ id: a, patch }] }), null);
    assert.deepEqual(steps(), before, JSON.stringify(patch));
  }
  assert.equal(m.redoLabel, 'Paint Brick 2 × 2', 'redo is still there');
  // The same pieces in another order are a change, because the file would say so.
  assert.equal(
    m.transaction(() => (m.bricks = [...m.bricks].reverse()), 'Reorder'),
    true,
  );
  assert.deepEqual(steps(), [before[0] + 1, 0, before[2] + 1]);
  assert.equal(m.update(a, { note: 'kept' }), null);
  assert.equal(m.undoLabel, 'Edit Brick 2 × 2');
});
