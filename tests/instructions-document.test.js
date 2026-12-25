// The builder's own order of the steps as part of the document. What a file has is written back as it is, dead ids and
// all. Only an edit of the steps tidies them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { COLORS, Model, validateProject } from '../dist/src/model.js';
import { FOREIGN_STEPS } from '../dist/src/instructions.js';
import { editSteps, resolveSteps } from '../dist/src/step-plan.js';

const piece = (id, x, more = {}) => ({ id, part: 'b22', x, y: 0, z: 0, r: 0, color: COLORS[0][1], ...more });
const file = (more = {}) => ({
  format: 'bricklab',
  version: 1,
  name: 'Steps',
  bricks: [piece('a', 0), piece('b', 3), piece('c', 6)],
  ...more,
});
const open = (doc) => {
  const m = new Model();
  m.replace(structuredClone(doc));
  return m;
};
const text = (m) => JSON.stringify(m.serialize());
const ORDER = { steps: [{ ids: ['c'] }, { ids: ['a', 'b'], note: 'Both', at: 'a' }] };
function refused(m, next, why) {
  const before = [text(m), m.revision, m.past.length, m.future.length];
  assert.equal(m.setInstructions(next), why);
  assert.deepEqual([text(m), m.revision, m.past.length, m.future.length], before);
}

test('an order of the steps is stored, changed and taken off by one undo step each, at version 1', () => {
  const m = open(file()),
    before = text(m);
  assert.equal(m.instructions, null);
  assert.equal(m.setInstructions(ORDER, 'New step 1'), null);
  assert.equal(m.undoLabel, 'New step 1');
  assert.deepEqual(m.serialize(), file({ instructions: ORDER }));
  assert.equal(m.setInstructions(structuredClone(ORDER)), null);
  assert.equal(m.past.length, 2);
  const { instructions, label } = editSteps(resolveSteps(m.bricks, m.instructions), m.bricks, { op: 'join', step: 1 });
  assert.equal(m.setInstructions(instructions, label), null);
  assert.deepEqual(m.instructions, { steps: [{ note: 'Both', at: 'a', ids: ['c', 'a', 'b'] }] });
  assert.equal(m.past.length, 3);
  assert.equal(m.setInstructions(null, 'Automatic steps'), null);
  assert.equal(text(m), before);
  assert.equal(m.instructions, null);
  m.undo();
  assert.equal(m.instructions.steps.length, 1);
  m.go(-2);
  assert.equal(text(m), before);
  m.go(3);
  assert.equal(text(m), before);
  assert.equal(m.setInstructions(null), null);
  assert.equal(m.past.length, 4);
  assert.equal(m.undoLabel, 'Automatic steps');
});

test('two edits of the steps under one key are one undo step', () => {
  const m = open(file());
  m.setInstructions(ORDER, 'Move 1 piece', 'move');
  m.setInstructions({ steps: [{ ids: ['b'] }] }, 'Move 1 piece', 'move');
  assert.equal(m.past.length, 2);
  m.undo();
  assert.equal(m.instructions, null);
});

test('opening a file and saving it cuts nothing out of its steps, whatever they name', () => {
  for (const instructions of [
    ORDER,
    { steps: [] },
    // A piece that is not there, one named twice, an empty step, a join of nothing, a pointer without a note.
    { steps: [{ ids: ['gone', 'a', 'a'] }, { ids: ['a'] }, { ids: [] }, { attach: 'wing' }, { ids: ['b'], at: 'b' }] },
    // Past the limits, of another kind and with keys nobody knows.
    { steps: [{ ids: ['a'], note: 'n'.repeat(500), sub: 7, camera: 'top' }, { pause: 3 }], style: { page: 'A4' } },
  ]) {
    const doc = file({ instructions, zeta: 1 }),
      m = open(doc);
    assert.equal(text(m), JSON.stringify(doc));
    // An edit of the pieces cuts nothing either, and undoing it gives the file.
    m.update('c', { x: 7 });
    m.remove('b');
    assert.deepEqual(m.serialize().instructions, instructions);
    m.go(-2);
    assert.equal(text(m), JSON.stringify(doc));
    assert.deepEqual(open(m.serialize()).serialize(), doc);
  }
  assert.ok(!('instructions' in validateProject(file())));
});

test('a piece that is deleted and brought back is in its step again', () => {
  const m = open(file({ instructions: ORDER }));
  m.remove('a');
  assert.deepEqual(
    resolveSteps(m.bricks, m.instructions).map((s) => s.ids),
    [['c'], ['b']],
  );
  m.undo();
  assert.deepEqual(
    resolveSteps(m.bricks, m.instructions).map((s) => s.ids),
    [['c'], ['a', 'b']],
  );
});

test('an edit stores the steps tidied, and keeps what else the file says beside them', () => {
  const other = { style: { page: 'A4' } },
    m = open(file({ instructions: { ...other, ...ORDER } }));
  assert.equal(
    m.setInstructions({ steps: [{ ids: ['gone', 'b', 'b'], mine: 1 }, { ids: ['b'] }, { pause: 1 }] }),
    null,
  );
  assert.deepEqual(m.instructions, { ...other, steps: [{ ids: ['b'], mine: 1 }, { pause: 1 }] });
  assert.equal(m.setInstructions(null, 'Automatic steps'), null);
  assert.deepEqual(m.serialize().instructions, { ...other, steps: [] });
  assert.equal(m.setInstructions({ steps: [{ ids: ['gone'] }] }), null);
  assert.deepEqual(m.serialize().instructions, { ...other, steps: [] });
  const bare = open(file());
  for (const none of [{ steps: [] }, { steps: [{ ids: ['gone'] }] }, null, undefined])
    assert.equal(bare.setInstructions(none), null);
  assert.equal(bare.past.length, 1);
  assert.ok(!('instructions' in bare.serialize()));
});

test('what a file says under "instructions" that is no list of steps is kept whole, and so is the file from its edits', () => {
  for (const instructions of [null, 'by hand', [], { pages: [1] }, { steps: 'none' }, { steps: [{ pause: 3 }] }]) {
    const doc = file({ instructions }),
      m = open(doc);
    assert.equal(m.instructions, null);
    assert.equal(text(m), JSON.stringify(doc));
    refused(m, ORDER, FOREIGN_STEPS);
    refused(m, null, FOREIGN_STEPS);
    m.update('a', { z: 3 });
    assert.deepEqual(m.serialize().instructions, instructions);
  }
  const m = open(file({ instructions: ORDER }));
  for (const next of ['steps', 7, [], { steps: 1 }, { steps: [{ pause: 1 }] }])
    refused(m, next, 'That is not a list of steps');
});

test('the steps are the document’s own: nothing a caller holds can change them', () => {
  const given = structuredClone(ORDER),
    m = open(file());
  m.setInstructions(given);
  given.steps[0].ids.push('a');
  given.steps.pop();
  assert.deepEqual(m.instructions, ORDER);
  assert.throws(() => m.instructions.steps[0].ids.push('a'), TypeError);
  const doc = file({ instructions: structuredClone(ORDER) });
  m.replace(doc);
  doc.instructions.steps.pop();
  assert.deepEqual(m.serialize().instructions, ORDER);
  // What is written out is the caller's, as every other list is.
  const out = m.serialize();
  out.instructions.steps[0].ids.push('b');
  out.instructions.steps.pop();
  assert.deepEqual(m.serialize().instructions, ORDER);
});

test('no order goes from one build to the next, and undoing an opening brings it back', () => {
  const docs = [
    file(),
    file({ instructions: ORDER }),
    file({ instructions: 'by hand' }),
    file({ instructions: { steps: [] } }),
  ];
  for (const one of docs)
    for (const other of docs) {
      if (one === other) continue;
      const m = open(one);
      m.replace(structuredClone(other));
      assert.equal(text(m), JSON.stringify(other));
      m.undo();
      assert.equal(text(m), JSON.stringify(one));
      m.redo();
      assert.equal(text(m), JSON.stringify(other));
    }
});
