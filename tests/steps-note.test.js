// Notes on steps: a short text that points at one of the step's pieces. It is a text and nothing else, whatever is typed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { COLORS, Model } from '../dist/src/model.js';
import { STEP_LIMITS } from '../dist/src/instructions.js';
import { editSteps, planOf, resolveSteps } from '../dist/src/step-plan.js';

const piece = (id, x) => ({ id, part: 'b22', x, y: 0, z: 0, r: 0, color: COLORS[0][1] });
const ROW = [piece('a', 0), piece('b', 3), piece('c', 6)];
const row = (...steps) => resolveSteps(ROW, { steps });
const AB = { ids: ['a', 'b'] },
  C = { ids: ['c'] };
function note(list, op) {
  const done = editSteps(list, ROW, { op: 'note', ...op });
  if (!done.error) assert.deepEqual(planOf(resolveSteps(ROW, done.instructions)), done.instructions);
  return done;
}
const first = (list, op) => note(list, { step: 0, ...op }).instructions.steps[0];

test('a note is kept with the piece it points at, changed, and taken off with its pointer', () => {
  const one = note(row(AB, C), { step: 0, text: 'Mind the gap', at: 'b' });
  assert.deepEqual(one, {
    instructions: { steps: [{ ...AB, note: 'Mind the gap', at: 'b' }, C] },
    i: 0,
    label: 'Note on step 1',
  });
  const list = resolveSteps(ROW, one.instructions);
  assert.deepEqual(first(list, { text: 'Mind it', at: null }), { ...AB, note: 'Mind it' });
  const none = note(list, { step: 0, text: '  \n ', at: 'b' });
  assert.deepEqual([none.instructions.steps, none.label], [[AB, C], 'Remove note from step 1']);
});

test('what is typed becomes one line of at most 140 characters, and stays the text it is', () => {
  const plain = row(AB, C);
  assert.equal(first(plain, { text: '  two\n\tlines  ' }).note, 'two lines');
  for (const text of ['<img src=x onerror=alert(1)>', '&amp; "quoted" \\n', 'ضع القطعة هنا', '\u202e right to left'])
    assert.equal(first(plain, { text }).note, text.trim());
  assert.equal(first(plain, { text: 'x'.repeat(200) }).note, 'x'.repeat(STEP_LIMITS.note));
  // Half of a pair of surrogates is no character.
  const cut = first(plain, { text: 'x'.repeat(139) + '🧱🧱' }).note;
  assert.equal(cut, 'x'.repeat(139));
  assert.equal(encodeURIComponent(cut), cut);
});

test('a note points only at a piece that the step has, and a join can point into its sub-build', () => {
  const words = { error: 'That piece is not placed in this step' };
  assert.deepEqual(note(row(AB, C), { step: 0, text: 'x', at: 'c' }), words);
  assert.deepEqual(note(row(AB, C), { step: 0, text: 'x', at: 'gone' }), words);
  assert.deepEqual(note(row(AB, C), { step: 5, text: 'x' }), { error: 'There is no step 6' });
  const list = row({ ...C, sub: 's' }, { attach: 's' }, AB);
  assert.deepEqual(note(list, { step: 1, text: 'Here', at: 'c' }).instructions.steps[1], {
    attach: 's',
    note: 'Here',
    at: 'c',
  });
});

test('a note that this studio cannot read is not written over', () => {
  for (const strange of [{ de: 'Hier' }, 7, ['x'], true])
    assert.deepEqual(note(row({ ...AB, note: strange }, C), { step: 0, text: 'x' }), {
      error: 'This step has a note that this studio cannot read',
    });
  // An empty one says nothing, and what else the step holds stays.
  assert.deepEqual(first(row({ ...AB, note: '', x: 1 }, C), { text: 'x' }), { ...AB, note: 'x', x: 1 });
  // A pointer without a note was never one.
  assert.deepEqual(first(row({ ...AB, at: 'b' }, C), { text: 'x', at: null }), { ...AB, note: 'x' });
});

test('a note follows its step, and an edit of the pieces lets go of a pointer whose piece is gone', () => {
  const model = new Model();
  model.replace({ format: 'bricklab', version: 1, name: 'Row', bricks: ROW });
  const plan = note(row(AB, C), { step: 0, text: 'Here', at: 'b' }).instructions;
  model.setInstructions(plan, 'Note on step 1');
  assert.equal(model.serialize().version, 1);
  const moved = editSteps(resolveSteps(ROW, plan), ROW, { op: 'order', step: 0, to: 1 }).instructions;
  assert.deepEqual(moved.steps[1], { ...AB, note: 'Here', at: 'b' });
  model.batch({ remove: ['b'] });
  const [step] = resolveSteps(model.bricks, model.instructions);
  assert.deepEqual([step.ids, step.note, step.at], [['a'], 'Here', null]);
  model.undo();
  assert.deepEqual(model.serialize().instructions, plan);
});
