// Sub-builds: steps that are built aside and joined where they go. How one is made, named and put back in place, and where
// its pieces are drawn while it is built.
import test from 'node:test';
import assert from 'node:assert/strict';
import { COLORS, Model, starter } from '../dist/src/model.js';
import { editSteps, lowered, planOf, resolveSteps, shownAt, unheld } from '../dist/src/step-plan.js';

const piece = (id, part, x, y, z) => ({ id, part, x, y, z, r: 0, color: COLORS[0][1] });
const STAIR = [
  piece('base-left', 'b22', -2, 0, -1),
  piece('base-right', 'b22', 0, 0, -1),
  piece('middle', 'b22', -2, 3, -1),
  piece('cap', 'p22', -2, 6, -1),
];
const BASES = { ids: ['base-left', 'base-right'] },
  VIEW = { position: [30, 26, 34], target: [0, 2.2, 0] };
const stair = (...steps) => resolveSteps(STAIR, steps.length ? { steps } : null);
function edit(list, op, bricks = STAIR) {
  const before = JSON.stringify([list, bricks, op]),
    done = editSteps(list, bricks, op);
  assert.equal(JSON.stringify([list, bricks, op]), before, 'an edit writes to nothing it is given');
  if (!done.error) assert.deepEqual(planOf(resolveSteps(bricks, done.instructions)), done.instructions);
  return done;
}
const steps = (list, op) => {
  const done = edit(list, op);
  assert.equal(done.error, undefined);
  return done.instructions.steps;
};

test('a step is switched to a build of its own, carries on the one before, and is put back in place', () => {
  const one = edit(stair(), { op: 'sub', step: 1, on: true });
  assert.deepEqual(one, {
    instructions: {
      steps: [BASES, { ids: ['middle'], sub: 'sub-1' }, { attach: 'sub-1', name: 'Sub-build 1' }, { ids: ['cap'] }],
    },
    i: 1,
    label: 'Build step 2 on its own',
  });
  const list = resolveSteps(STAIR, one.instructions);
  assert.deepEqual(
    list.map((_, i) => [...shownAt(list, i)].sort()),
    [['base-left', 'base-right'], ['middle'], ['base-left', 'base-right', 'middle'], STAIR.map((b) => b.id).sort()],
  );
  // After the join it is the last step of what joined there.
  const two = edit(list, { op: 'sub', step: 3, on: true });
  assert.deepEqual(two.instructions.steps.slice(1), [
    { ids: ['middle'], sub: 'sub-1' },
    { ids: ['cap'], sub: 'sub-1' },
    { attach: 'sub-1', name: 'Sub-build 1' },
  ]);
  assert.equal(two.i, 2);
  const both = resolveSteps(STAIR, two.instructions);
  // One step leaves it and is done after the join. The join takes all of it back.
  const out = edit(both, { op: 'sub', step: 1, on: false });
  assert.deepEqual(
    [out.instructions.steps, out.i, out.label],
    [
      [BASES, { ids: ['cap'], sub: 'sub-1' }, { attach: 'sub-1', name: 'Sub-build 1' }, { ids: ['middle'] }],
      3,
      'Build step 2 in place',
    ],
  );
  const back = edit(both, { op: 'sub', step: 3, on: false });
  assert.deepEqual(
    [back.instructions.steps, back.i, back.label],
    [[BASES, { ids: ['middle'] }, { ids: ['cap'] }], 2, 'Build Sub-build 1 in place'],
  );
});

test('between the steps of a sub-build a step goes on with it', () => {
  const list = stair({ ids: ['middle'], sub: 'a' }, BASES, { ids: ['cap'], sub: 'a' }, { attach: 'a', name: 'Top' });
  assert.deepEqual(steps(list, { op: 'sub', step: 1, on: true })[1], { ...BASES, sub: 'a' });
});

test('the only step of a sub-build takes the join along when it is put in place', () => {
  const list = stair(BASES, { ids: ['middle'], sub: 'a' }, { attach: 'a', name: 'Top' }, { ids: ['cap'] });
  for (const step of [1, 2])
    assert.deepEqual(steps(list, { op: 'sub', step, on: false }), [BASES, { ids: ['middle'] }, { ids: ['cap'] }]);
});

test('picked pieces become a sub-build that joins where the last of them was placed', () => {
  const done = edit(stair(), { op: 'sub_build', ids: ['cap', 'middle'], name: 'Top' });
  assert.deepEqual(done, {
    instructions: {
      steps: [
        BASES,
        { ids: ['middle'], sub: 'sub-1' },
        { ids: ['cap'], sub: 'sub-1' },
        { attach: 'sub-1', name: 'Top' },
      ],
    },
    i: 1,
    label: 'Sub-build Top',
  });
  // Pieces out of the middle of steps are put in an order of their own, and what is left of those steps stays.
  assert.deepEqual(steps(stair(BASES, { ids: ['cap', 'middle'] }), { op: 'sub_build', ids: ['cap', 'base-right'] }), [
    { ids: ['base-left'] },
    { ids: ['middle'] },
    { ids: ['base-right'], sub: 'sub-1' },
    { ids: ['cap'], sub: 'sub-1' },
    { attach: 'sub-1', name: 'Sub-build 1' },
  ]);
});

test('whole steps go into a sub-build with everything they say', () => {
  const list = stair(BASES, { ids: ['middle'], note: 'Mind it', at: 'middle' }, { ids: ['cap'], camera: VIEW, x: 1 });
  assert.deepEqual(steps(list, { op: 'sub_build', ids: ['middle', 'cap'], name: 'Top' }).slice(1), [
    { ids: ['middle'], sub: 'sub-1', note: 'Mind it', at: 'middle' },
    { ids: ['cap'], sub: 'sub-1', camera: VIEW, x: 1 },
    { attach: 'sub-1', name: 'Top' },
  ]);
});

test('a sub-build of everything, and names and keys that are taken', () => {
  const all = edit(stair(), { op: 'sub_build', ids: STAIR.map((b) => b.id) });
  assert.equal(all.i, 0);
  const list = resolveSteps(STAIR, all.instructions);
  assert.deepEqual(list.at(-1).ids.toSorted(), STAIR.map((b) => b.id).sort());
  assert.deepEqual(
    unheld(list, STAIR)
      .flat()
      .map((o) => o.id),
    [],
  );
  const second = steps(stair({ ids: ['middle'], sub: 'sub-1' }, { attach: 'sub-1' }, { ids: ['cap'] }, BASES), {
    op: 'sub',
    step: 3,
    on: true,
  });
  assert.deepEqual(second.at(-1), { attach: 'sub-2', name: 'Sub-build 2' });
  const long = steps(stair(), { op: 'sub_build', ids: ['middle', 'cap'], name: ` ${'n'.repeat(80)}` });
  assert.equal(long.at(-1).name, 'n'.repeat(60));
});

test('each thing that cannot be done has its own words', () => {
  const list = stair(BASES, { ids: ['middle'], sub: 'a' }, { attach: 'a', name: 'Top' }, { ids: ['cap'] });
  for (const [op, words] of [
    [{ op: 'sub', step: 2, on: true }, 'This step already joins a sub-build to the build'],
    [{ op: 'sub', step: 1, on: true }, 'This step is already built on its own'],
    [{ op: 'sub', step: 0, on: false }, 'This step is already built in place'],
    [{ op: 'sub', step: 9, on: true }, 'There is no step 10'],
    [{ op: 'sub_build', ids: ['cap'] }, 'Pick at least two pieces to build on their own'],
    [{ op: 'sub_build', ids: ['cap', 'cap', 'gone'] }, 'Pick at least two pieces to build on their own'],
    [{ op: 'sub_build' }, 'Pick at least two pieces to build on their own'],
    [{ op: 'sub_build', ids: ['cap', 'middle'] }, 'Some of these pieces are already in a sub-build'],
    [{ op: 'name', step: 0, name: 'x' }, 'This step is not part of a sub-build'],
    [{ op: 'name', step: 7, name: 'x' }, 'There is no step 8'],
  ])
    assert.deepEqual(edit(list, op), { error: words });
});

test('a sub-build is named from its steps and from its join, and loses its name with an empty one', () => {
  const list = stair(BASES, { ids: ['middle', 'cap'], sub: 'a' });
  for (const step of [1, 2]) {
    const done = edit(list, { op: 'name', step, name: '  Roof ' });
    assert.deepEqual([done.i, done.label], [step, 'Rename sub-build']);
    assert.deepEqual(done.instructions.steps.at(-1), { attach: 'a', name: 'Roof' });
  }
  const named = stair(BASES, { ids: ['middle', 'cap'], sub: 'a' }, { attach: 'a', name: 'Roof', note: 'Here' });
  assert.deepEqual(steps(named, { op: 'name', step: 1, name: ' ' }).at(-1), { attach: 'a', note: 'Here' });
  const odd = stair(BASES, { ids: ['middle', 'cap'], sub: 'a' }, { attach: 'a', name: { de: 'Dach' } });
  assert.deepEqual(edit(odd, { op: 'name', step: 1, name: 'Roof' }), {
    error: 'This sub-build has a name that this studio cannot read',
  });
});

test('the pieces of a sub-build are drawn with the lowest of them on the plate, also when it comes later', () => {
  const list = stair(BASES, { ids: ['cap'], sub: 'a' }, { ids: ['middle'], sub: 'a' });
  for (const i of [1, 2])
    assert.deepEqual(
      [...lowered(list, i, STAIR)],
      [
        ['middle', { y: 0 }],
        ['cap', { y: 3 }],
      ],
    );
  // On the join, and on any other step, everything is where the document has it.
  for (const i of [0, 3, 4]) assert.equal(lowered(list, i, STAIR).size, 0);
});

test('through random edits with sub-builds every piece is in one step and every sub-build joins once, last', () => {
  let seed = 47;
  const random = (n) => (seed = (seed * 48271) % 2147483647) % n;
  const { bricks } = starter('studio');
  let instructions = null,
    applied = 0;
  for (let n = 0; n < 400; n++) {
    const list = resolveSteps(bricks, instructions),
      step = random(list.length),
      ids = Array.from({ length: 1 + random(9) }, () => bricks[random(bricks.length)].id),
      op = [
        { op: 'sub', step, on: !!random(2) },
        { op: 'sub_build', ids, name: `S${n}` },
        { op: 'name', step, name: `N${n}` },
        { op: 'move', ids, to: step },
        { op: 'split', ids, before: step },
        { op: 'order', step, to: random(list.length) },
        { op: 'join', step },
      ][random(7)],
      done = editSteps(list, bricks, op);
    if (done.error) continue;
    applied++;
    ({ instructions } = done);
    const next = resolveSteps(bricks, instructions);
    assert.deepEqual(planOf(next), instructions);
    assert.ok(next[done.i], `${op.op} shows a step that is there`);
    const placed = next.filter((s) => !s.attach).flatMap((s) => s.ids);
    assert.equal(new Set(placed).size, bricks.length);
    assert.equal(placed.length, bricks.length);
    for (const key of new Set(next.flatMap((s) => s.sub ?? []))) {
      assert.equal(next.filter((s) => s.attach === key).length, 1);
      assert.ok(next.findIndex((s) => s.attach === key) > next.findLastIndex((s) => s.sub === key));
    }
  }
  assert.ok(applied > 150, `${applied} edits were applied`);
});

test('deleting what a sub-build has takes it and its join away, and undo brings both back', () => {
  const model = new Model();
  model.replace({ format: 'bricklab', version: 1, name: 'Stair', bricks: STAIR });
  const { instructions } = editSteps(stair(), STAIR, { op: 'sub_build', ids: ['middle', 'cap'], name: 'Top' });
  model.setInstructions(instructions, 'Sub-build Top');
  const kept = model.serialize();
  assert.equal(kept.version, 1);
  model.batch({ remove: ['cap', 'middle'] });
  // The file keeps the ids until the steps are edited, and nothing of the sub-build is shown.
  assert.deepEqual(
    resolveSteps(model.bricks, model.instructions).map(({ ids, sub, attach }) => [ids, sub ?? attach]),
    [[BASES.ids, null]],
  );
  model.undo();
  assert.deepEqual(model.serialize(), kept);
});
