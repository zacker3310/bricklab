// What a review of the document's optional fields found: steps that followed the wrong copies, leftovers that could not be
// cleared, and an update that says nothing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { COLORS, Model } from '../dist/src/model.js';
import { editSteps, resolveSteps } from '../dist/src/step-plan.js';
import { isEmpty } from '../dist/src/keep.js';

const color = COLORS[0][1];
const row = (...pieces) => {
  const model = new Model({ gravity: false });
  model.replace({
    format: 'bricklab',
    version: 1,
    name: 'Row',
    bricks: pieces.map((more, i) => ({ id: `p${i}`, part: 'b22', x: i * 6 - 6, y: 0, z: 0, r: 0, color, ...more })),
  });
  return model;
};
const shown = (model) =>
  resolveSteps(model.bricks, model.instructions).map(({ ids, note, at }) => [
    ids.map((id) => model.piece(id).part),
    note ?? null,
    at ? model.piece(at).part : null,
  ]);

test('stored steps stay with their copies when the first source of a pattern goes', () => {
  const model = row({ part: 'b24' }, { part: 'b22' }, { part: 'b11' });
  model.addPattern({ sources: ['p0', 'p1', 'p2'], count: 3, x: 0, y: 3, z: 0 });
  const f = model.features[0].id,
    step = (k, note) => ({ ids: [`${f}/1/${k}`, `${f}/2/${k}`], note, at: `${f}/2/${k}` });
  model.setInstructions({ steps: [{ ids: ['p0', 'p1', 'p2'] }, step(0, 'long'), step(1, 'square'), step(2, 'small')] });
  const before = JSON.stringify(model.serialize());
  assert.equal(model.batch({ remove: ['p0'] }), null);
  assert.deepEqual(shown(model), [
    [['b22', 'b11'], null, null],
    [['b22', 'b22'], 'square', 'b22'],
    [['b11', 'b11'], 'small', 'b11'],
  ]);
  model.undo();
  assert.equal(JSON.stringify(model.serialize()), before);
});

test('the source in the middle goes the same way, and a longer pattern changes no stored step', () => {
  const model = row({ part: 'b24' }, { part: 'b22' }, { part: 'b11' });
  model.addPattern({ sources: ['p0', 'p1', 'p2'], count: 2, x: 0, y: 3, z: 0 });
  const f = model.features[0].id;
  model.setInstructions({
    steps: [{ ids: ['p0', 'p1', 'p2'] }, ...[0, 1, 2].map((k) => ({ ids: [`${f}/1/${k}`], note: `n${k}` }))],
  });
  const stored = model.instructions;
  assert.equal(model.editPattern(f, { count: '3' }), null);
  assert.equal(model.instructions, stored);
  model.remove('p1');
  assert.deepEqual(
    shown(model)
      .slice(1, 3)
      .map(([ids, note]) => [ids[0], note]),
    [
      ['b24', 'n0'],
      ['b11', 'n2'],
    ],
  );
});

test('steps of which every piece is gone can be reset, and an emptied build with nothing else is empty', () => {
  const model = row({}, {});
  model.setInstructions({ steps: [{ ids: ['p0'], note: 'first' }] });
  model.remove('p0');
  const list = resolveSteps(model.bricks, model.instructions);
  assert.equal(editSteps(list, model.bricks, { op: 'reset', stored: true }).instructions, null);
  assert.equal(editSteps(list, model.bricks, { op: 'reset' }).error, 'The steps are already automatic');
  model.remove('p1');
  assert.ok(isEmpty(model.serialize()));
  assert.ok(!isEmpty({ ...model.serialize(), instructions: { steps: [{ later: true }] } }), 'a later studio’s steps');
  assert.ok(!isEmpty({ ...model.serialize(), cameras: [{ id: 'c' }] }));
});

test('an update without a patch changes nothing and is no error', () => {
  const model = row({ locked: true }, {}),
    ops = { update: [{ id: 'p0' }, { id: 'p1' }] },
    before = JSON.stringify(model.serialize());
  assert.equal(model.check(ops), null);
  assert.equal(model.batch(ops), null);
  assert.equal(JSON.stringify(model.serialize()), before);
});
