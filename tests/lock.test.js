// A locked piece refuses every edit but the one that unlocks it, and a file that says something else under "locked" keeps it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { COLORS, COPY_LOCKED, FOREIGN_LOCK, LOCKED, Model, lockedIds, validateProject } from '../dist/src/model.js';
import { arrayed, circled, symmetric, tree } from '../dist/src/cad.js';

const RED = COLORS[0][1],
  BLUE = COLORS[1][1];
const piece = (id, x, more = {}) => ({ id, part: 'b22', x, y: 0, z: 0, r: 0, color: RED, ...more });
const file = (bricks, more = {}) => ({ format: 'bricklab', version: 1, name: 'Lock', bricks, ...more });
const open = (doc, options) => {
  const m = new Model(options);
  m.replace(structuredClone(doc));
  return m;
};
const text = (m) => JSON.stringify(m.serialize());
// Runs an edit that has to be refused with `why`, and checks that nothing at all has changed.
function refused(m, edit, why) {
  const before = text(m),
    { revision } = m,
    [past, future] = [m.past.length, m.future.length];
  assert.equal(edit(m), why);
  assert.equal(text(m), before);
  assert.deepEqual([m.revision, m.past.length, m.future.length], [revision, past, future]);
}
const TWO = file([piece('a', 0, { locked: true }), piece('b', 4)]);

test('every edit of a locked piece is refused, whichever way it is asked for, and changes nothing', () => {
  assert.equal(LOCKED, 'This piece is locked. Unlock it first.');
  const m = open(TWO);
  for (const patch of [
    { x: 1 },
    { y: 3 },
    { z: 1 },
    { r: 1 },
    { color: BLUE },
    { part: 'p22' },
    { assembly: 'g' },
    { note: 'mine' },
    // Where it is already, or nothing new beside unlocking: it still names more than the lock.
    { x: 0 },
    { locked: false, color: BLUE },
    { locked: true, x: 1 },
  ]) {
    refused(m, () => m.update('a', patch), LOCKED);
    refused(m, () => m.batch({ update: [{ id: 'a', patch }] }), LOCKED);
    refused(m, () => m.check({ update: [{ id: 'a', patch }] }), LOCKED);
  }
  refused(m, () => m.remove('a'), LOCKED);
  refused(m, () => m.batch({ remove: ['a'] }), LOCKED);
  refused(m, () => m.check({ remove: ['a'] }), LOCKED);
  // One locked piece among others holds the whole edit back.
  refused(m, () => m.batch({ update: ['b', 'a'].map((id) => ({ id, patch: { y: 3 } })) }), LOCKED);
  refused(m, () => m.batch({ remove: ['b', 'a'] }), LOCKED);
  refused(m, () => m.batch({ add: [piece('n', 9)], update: [{ id: 'a', patch: { color: BLUE } }] }), LOCKED);
  // The others go on as they were.
  assert.equal(m.update('b', { x: 5 }), null);
  assert.equal(m.remove('b'), undefined);
  assert.equal(m.bricks.length, 1);
});

test('locking and unlocking are one undo step each, and no lock is no field', () => {
  const m = open(file([piece('a', 0), piece('b', 4)])),
    before = text(m);
  assert.equal(m.update('a', { locked: true }), null);
  assert.equal(m.undoLabel, 'Lock Brick 2 × 2');
  assert.equal(m.past.length, 2);
  assert.deepEqual(m.serialize().bricks, [piece('a', 0, { locked: true }), piece('b', 4)]);
  assert.equal(m.serialize().version, 1);
  // Locked already: nothing to undo.
  const at = m.piece('a');
  assert.equal(m.update('a', { locked: true }), null);
  assert.equal(m.past.length, 2);
  assert.equal(m.piece('a'), at);
  assert.equal(m.update('a', { locked: false }), null);
  assert.equal(m.undoLabel, 'Unlock Brick 2 × 2');
  assert.equal(m.past.length, 3);
  assert.equal(text(m), before);
  // Not locked: unlocking is no edit, and the piece stays the object it is.
  const loose = m.piece('a');
  assert.equal(m.update('a', { locked: false }), null);
  assert.equal(m.update('a', { locked: undefined }), null);
  assert.equal(m.piece('a'), loose);
  assert.equal(m.past.length, 3);
  // Several at once, which carry the label they are given.
  const lock = (locked) => ({ update: ['a', 'b'].map((id) => ({ id, patch: { locked } })) });
  assert.equal(m.batch(lock(true), 'Lock 2 pieces'), null);
  assert.equal(m.undoLabel, 'Lock 2 pieces');
  assert.deepEqual([...lockedIds(m)], ['a', 'b']);
  assert.equal(m.batch(lock(false), 'Unlock 2 pieces'), null);
  assert.equal(m.past.length, 5);
  assert.equal(text(m), before);
  m.undo();
  assert.deepEqual([...lockedIds(m)], ['a', 'b']);
  m.redo();
  assert.equal(text(m), before);
  // A piece may be painted and locked in one edit.
  assert.equal(m.update('a', { color: BLUE, locked: true }), null);
  assert.deepEqual([m.piece('a').color, m.piece('a').locked], [BLUE, true]);
});

test('a lock is true or it is none: an edit stores nothing else', () => {
  const m = open(file([piece('a', 0)]));
  for (const locked of ['yes', 1, 0, null, {}, 'true']) {
    refused(m, () => m.update('a', { locked }), 'Invalid brick');
    refused(m, () => m.check({ update: [{ id: 'a', patch: { locked } }] }), 'Invalid brick');
    refused(m, () => m.add(piece('n', 9, { locked })), 'Invalid brick');
    refused(m, () => m.addMany([piece('n', 9, { locked })]), 'Invalid brick');
  }
});

test('what a file says under "locked" that is no lock is carried, locks nothing and is not written over', () => {
  for (const locked of ['north', 1, null, { by: 'someone' }, [true]]) {
    const doc = file([piece('a', 0, { locked }), piece('b', 4)]),
      m = open(doc);
    assert.equal(text(m), JSON.stringify(doc));
    assert.deepEqual([...lockedIds(m)], []);
    assert.equal(m.update('a', { x: 1 }), null);
    assert.equal(m.batch({ update: [{ id: 'a', patch: { color: BLUE } }] }), null);
    assert.deepEqual(m.serialize().bricks[0], piece('a', 1, { locked, color: BLUE }));
    for (const value of [true, false]) {
      refused(m, () => m.update('a', { locked: value }), FOREIGN_LOCK);
      refused(m, () => m.batch({ update: ['a', 'b'].map((id) => ({ id, patch: { locked: value } })) }), FOREIGN_LOCK);
    }
    assert.equal(m.remove('a'), undefined);
    assert.equal(m.bricks.length, 1);
  }
  // "locked": false is a piece that is not locked. It stays as the file has it until the piece is locked.
  const doc = file([piece('a', 0, { locked: false })]),
    m = open(doc);
  assert.equal(text(m), JSON.stringify(doc));
  assert.equal(m.update('a', { x: 1 }), null);
  assert.equal(m.piece('a').locked, false);
  assert.equal(m.update('a', { locked: true }), null);
  assert.deepEqual([...lockedIds(m)], ['a']);
  assert.equal(m.update('a', { locked: false }), null);
  assert.ok(!('locked' in m.piece('a')));
});

test('a fall takes a locked piece along, and what is not an edit of the piece is allowed', () => {
  const m = open(file([piece('a', 0, { y: 9, locked: true }), piece('b', 4)]));
  m.setGravity(true);
  assert.deepEqual([m.piece('a').y, m.piece('a').locked, m.fallen], [0, true, 1]);
  m.undo();
  assert.equal(m.piece('a').y, 9);
  assert.equal(m.group(['a', 'b']), null);
  assert.equal(m.piece('a').locked, true);
  assert.equal(m.ungroup(m.assemblies[0].id), null);
  assert.deepEqual(m.serialize().bricks[0], piece('a', 0, { y: 9, locked: true }));
  // Removing what a locked piece stands on lets it fall.
  const stack = open(file([piece('low', 0), piece('high', 0, { y: 3, locked: true })]), { gravity: true });
  assert.equal(stack.remove('low'), undefined);
  assert.deepEqual([stack.piece('high').y, stack.piece('high').locked], [0, true]);
  // Opening a file is no edit of its pieces either, nor is undoing past it.
  stack.replace(file([]));
  assert.equal(stack.bricks.length, 0);
  stack.undo();
  assert.equal(stack.piece('high').locked, true);
});

test('copies of a locked piece are not locked, and one that a batch is handed keeps what it brings', () => {
  const m = open(TWO),
    one = [m.piece('a')];
  for (const list of [arrayed(one, 2, { z: 4 }), circled(one, 2, { x: 0, z: 8 })]) {
    assert.ok(list.every((b) => !('locked' in b)));
    assert.equal(m.addMany(list), null);
    m.undo();
  }
  // The other half of a mirrored edit is a piece made from another. It keeps its lock and every unknown field.
  const tag = { by: ['someone'] },
    { ops } = symmetric(m.bricks, { add: [piece('new', 6, { z: 6, locked: true, note: tag })] }, { axis: 'x', at: 0 });
  assert.equal(ops.add.length, 2);
  assert.equal(m.batch(ops), null);
  const made = m.lastAdded.map((id) => m.piece(id));
  assert.deepEqual(
    made.map(({ id, ...b }) => b),
    [6, -8].map((x) => ({ part: 'b22', x, y: 0, z: 6, r: 0, color: RED, locked: true, note: { by: ['someone'] } })),
  );
  // What they hold is the document's own from then on.
  tag.by.push('else');
  assert.deepEqual(made[0].note, { by: ['someone'] });
  assert.throws(() => made[0].note.by.push('x'), TypeError);
  assert.deepEqual(validateProject(m.serialize()).bricks, m.bricks);
});

test('a piece that is added never brings the id, group or pattern of another, and its lock is written only when on', () => {
  const m = open(TWO);
  assert.equal(m.addMany([piece('a', 9, { feature: 'f', assembly: 'g', locked: false, kind: undefined })]), null);
  const [id] = m.lastAdded;
  assert.notEqual(id, 'a');
  assert.deepEqual(m.serialize().bricks.at(-1), { part: 'b22', x: 9, y: 0, z: 0, r: 0, color: RED, id });
  assert.equal(m.add({ part: 'b22', x: 12, y: 0, z: 0, r: 0, color: RED, locked: false }), null);
  assert.ok(!('locked' in m.bricks.at(-1)));
  assert.equal(m.add({ part: 'b22', x: 12, y: 0, z: 4, r: 0, color: RED, locked: true }), null);
  assert.equal(m.bricks.at(-1).locked, true);
  validateProject(m.serialize());
});

test('the copies of a pattern follow the lock of their source, and it stands still while they are made again', () => {
  const m = open(file([piece('a', 0), piece('b', 0, { z: 6 })]));
  assert.equal(m.addPattern({ sources: ['a', 'b'], count: 3, x: 3, y: 0, z: 0 }), null);
  const [f] = m.features,
    copies = (k) => [1, 2].map((i) => `${f.id}/${i}/${k}`);
  assert.deepEqual([...lockedIds(m)], []);
  assert.equal(m.update('a', { locked: true }), null);
  assert.deepEqual([...lockedIds(m)], ['a', ...copies(0)]);
  // The lock is the source's. No copy has a field of its own that could outlast it.
  assert.ok(m.bricks.every((b) => 'locked' in b === (b.id === 'a')));
  refused(m, () => m.update('a', { color: BLUE }), LOCKED);
  refused(m, () => m.remove('a'), LOCKED);
  refused(m, () => m.update(copies(0)[0], { locked: false }), COPY_LOCKED);
  // Everything selected and locked: the copies come along with their sources.
  assert.equal(m.batch({ update: m.bricks.map((b) => ({ id: b.id, patch: { locked: true } })) }), null);
  assert.equal(lockedIds(m).size, 6);
  refused(m, () => m.batch({ update: m.bricks.map((b) => ({ id: b.id, patch: { z: b.z + 1 } })) }), LOCKED);
  assert.equal(m.editPattern(f.id, { x: '4' }), null);
  assert.deepEqual([m.piece('a').x, m.piece(copies(0)[1]).x], [0, 8]);
  assert.equal(lockedIds(m).size, 6);
  // Pieces of their own again, they are not locked, and the sources still are.
  assert.equal(m.dissolvePattern(f.id), null);
  assert.deepEqual([...lockedIds(m)], ['a', 'b']);
});

test('the rows of the panel can be given who is locked, copies included', () => {
  const m = open(TWO);
  m.addPattern({ sources: ['a'], count: 2, x: 0, y: 0, z: 4 });
  const rows = tree(m, { locked: lockedIds(m) });
  assert.deepEqual(
    rows.map((r) => [r.kind, r.locked]),
    [
      ['pattern', 'all'],
      ['loose', 'some'],
    ],
  );
});
