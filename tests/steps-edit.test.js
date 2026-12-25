// What an edit does to the steps: pieces moved to another step, steps made, joined, moved, replaced and reset. Each
// refusal has its own words, and whatever is asked every piece is still in exactly one step.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PARTS, bounds, columns, heldSet, starter } from '../dist/src/model.js';
import { buildSteps } from '../dist/src/steps.js';
import { editSteps, planOf, resolveSteps, shownAt, unheld } from '../dist/src/step-plan.js';

// How much longer than usual the random run is.
const RUNS = Number(process.env.STEPS_RUNS) || 1;
const CORAL = '#ef6454',
  SUNFLOWER = '#f4c747',
  LEAF = '#65a45b',
  VIEW = { position: [30, 26, 34], target: [0, 2.2, 0] };
const piece = (id, part, x, y, z, color = CORAL, r = 0) => ({ id, part, x, y, z, r, color });
// Two bricks side by side, one on the left of them and a plate on that. In automatic order it is three steps.
const STAIR = [
  piece('base-left', 'b22', -2, 0, -1),
  piece('base-right', 'b22', 0, 0, -1),
  piece('middle', 'b22', -2, 3, -1, SUNFLOWER),
  piece('cap', 'p22', -2, 6, -1, LEAF),
];
// Six bricks on top of each other, a at the bottom and f at the top, so in automatic order every step is one letter.
const TOWER = [...'abcdef'].map((id, i) => piece(id, 'b11', 0, 3 * i, 0));
// Frozen all the way down, so that writing to it throws.
function frozen(value) {
  if (value && typeof value === 'object') Object.values(Object.freeze(value)).forEach(frozen);
  return value;
}

// Steps in short: 'a b' is a step of two pieces, 's: a b' one of the sub-build s, and '+s' is where that joins the
// build.
const record = (short) => {
  if (typeof short !== 'string') return short;
  if (short[0] === '+') return { attach: short.slice(1) };
  const [ids, sub] = short.split(': ').reverse();
  return { ids: ids.split(' '), ...(sub && { sub }) };
};
const brief = (list) => list.map((s) => (s.attach ? `+${s.attach}` : `${s.sub ? `${s.sub}: ` : ''}${s.ids.join(' ')}`));
// The records are of other kinds where they are no text and have no ids and no attach.
const made = (...steps) => resolveSteps(TOWER, { steps: steps.map(record) });

// What is true of every list: each piece is in one step, each sub-build joins once and after its last step, each
// pointer is at a piece of its own step.
function sound(list, bricks, where) {
  const sorted = (ids) => [...ids].sort();
  assert.deepEqual(
    sorted(list.flatMap((s) => (s.attach ? [] : s.ids))),
    sorted(bricks.map((b) => b.id)),
    `${where}: every piece in one step`,
  );
  list.forEach((s, i) => {
    assert.ok(s.ids.length, `${where}: step ${i + 1} is empty`);
    if (s.at) assert.ok(s.note && s.ids.includes(s.at), `${where}: the pointer of step ${i + 1}`);
    if (s.sub) assert.equal(list.filter((o) => o.attach === s.sub).length, 1, `${where}: ${s.sub} joins once`);
    if (!s.attach) return;
    const mine = list.slice(0, i).filter((o) => o.sub === s.attach);
    assert.deepEqual(
      s.ids,
      mine.flatMap((o) => o.ids),
      `${where}: ${s.attach} joins whole`,
    );
  });
}
// Runs an edit on frozen data and checks what is true of every edit: it is refused with a text and nothing else, or
// what it stores is what is shown, and the step it says to show is there.
function edit(list, op, bricks = TOWER, where = JSON.stringify(op)) {
  const r = editSteps(frozen(list), frozen(bricks), frozen(op));
  if (r.error !== undefined) {
    assert.deepEqual(Object.keys(r), ['error'], where);
    assert.match(r.error, /^[A-Z].*[^ ]$/, where);
    return r;
  }
  assert.deepEqual(Object.keys(r), ['instructions', 'i', 'label'], where);
  const next = resolveSteps(bricks, r.instructions);
  sound(next, bricks, where);
  assert.deepEqual(r.instructions, op.op === 'reset' ? null : planOf(next), `${where}: stored as it is shown`);
  assert.ok(Number.isInteger(r.i) && r.i >= 0 && r.i < Math.max(1, next.length), `${where}: shows step ${r.i}`);
  return { ...r, list: next };
}
// An edit that is done: the steps after it, the one to show and the label of its undo step.
function does(list, op, after, i, label, bricks = TOWER) {
  const r = edit(list, op, bricks);
  assert.equal(r.error, undefined);
  assert.deepEqual(brief(r.list), after);
  assert.deepEqual([r.i, r.label], [i, label]);
  return r.list;
}
const refused = (list, op, bricks) => edit(list, op, bricks).error;

test('the first edit stores the whole order as it was shown', () => {
  const list = resolveSteps(STAIR);
  assert.deepEqual(brief(list), ['base-left base-right', 'middle', 'cap']);
  const r = edit(list, { op: 'move', ids: ['base-right'], to: 1 }, STAIR);
  assert.deepEqual(r.instructions, {
    steps: [{ ids: ['base-left'] }, { ids: ['middle', 'base-right'] }, { ids: ['cap'] }],
  });
  assert.deepEqual([r.i, r.label], [1, 'Move 1 piece later']);
  // Nothing of it is the automatic order's any more, so what that becomes in a later version changes nothing here.
  assert.ok(r.list.every((s) => !s.auto));
});

test('pieces move to another step, after its own and in the order the steps had them', () => {
  const list = made('a b', 'c d', 'e', 'f');
  for (const ids of [
    ['d', 'a'],
    ['a', 'd'],
  ])
    does(list, { op: 'move', ids, to: 2 }, ['b', 'c', 'e a d', 'f'], 2, 'Move 2 pieces later');
  // A step that is left empty goes, and the step to show is counted without it.
  does(list, { op: 'move', ids: ['e'], to: 0 }, ['a b e', 'c d', 'f'], 0, 'Move 1 piece earlier');
  does(list, { op: 'move', ids: ['a', 'b'], to: 2 }, ['c d', 'e a b', 'f'], 1, 'Move 2 pieces later');
  // From both sides it is neither earlier nor later.
  does(list, { op: 'move', ids: ['f', 'a'], to: 1 }, ['b', 'c d a f', 'e'], 1, 'Move 2 pieces to step 2');
  does(list, { op: 'move', ids: ['f', 'a', 'b'], to: 1 }, ['c d a b f', 'e'], 0, 'Move 3 pieces to step 1');
  // A piece named twice moves once, one that is there already stays, and what names no piece is passed over.
  const ids = ['e', 'e', 'c', 'gone', 7, null, ['f'], 'constructor'];
  does(list, { op: 'move', ids, to: 1 }, ['a b', 'c d e', 'f'], 1, 'Move 1 piece earlier');
});

test('pieces moved into a sub-build are built with it, and pieces moved out of one are not', () => {
  const list = made('a', 's: b', 's: c', '+s', 'd', 'e f');
  does(list, { op: 'move', ids: ['a'], to: 1 }, ['s: b a', 's: c', '+s', 'd', 'e f'], 0, 'Move 1 piece later');
  does(list, { op: 'move', ids: ['e'], to: 2 }, ['a', 's: b', 's: c e', '+s', 'd', 'f'], 2, 'Move 1 piece earlier');
  does(list, { op: 'move', ids: ['b'], to: 4 }, ['a', 's: c', '+s', 'd b', 'e f'], 3, 'Move 1 piece later');
  // With its last piece gone, a sub-build has nothing to join.
  does(list, { op: 'move', ids: ['b', 'c'], to: 4 }, ['a', 'd b c', 'e f'], 1, 'Move 2 pieces later');
  assert.equal(
    refused(list, { op: 'move', ids: ['a'], to: 3 }),
    'A sub-build joins the build in that step. Pick another step.',
  );
});

test('a note stays with its step, loses its pointer when the piece has left, and goes when the step does', () => {
  const said = { note: 'Mind the gap', at: 'a', camera: VIEW, later: { n: 1 } },
    list = made({ ids: ['a', 'b'], ...said }, 'c', 'd e f'),
    { at, ...rest } = said;
  assert.deepEqual(edit(list, { op: 'move', ids: ['b'], to: 1 }).instructions.steps[0], { ids: ['a'], ...said });
  assert.deepEqual(edit(list, { op: 'move', ids: ['a'], to: 1 }).instructions.steps[0], { ids: ['b'], ...rest });
  assert.deepEqual(edit(list, { op: 'move', ids: ['a', 'b'], to: 1 }).instructions.steps, [
    { ids: ['c', 'a', 'b'] },
    { ids: ['d', 'e', 'f'] },
  ]);
  // Where a sub-build joins, the pointer is at one of its pieces.
  const wing = made('s: a b', { attach: 's', name: 'Wing', note: 'Click it on', at }, 'c', 'd e f');
  assert.deepEqual(edit(wing, { op: 'move', ids: ['b'], to: 2 }).list[1].at, 'a');
  assert.deepEqual(edit(wing, { op: 'move', ids: ['a'], to: 2 }).instructions.steps[1], {
    attach: 's',
    name: 'Wing',
    note: 'Click it on',
  });
});

test('picked pieces go into a step of their own, before the step at that place or after the last', () => {
  const list = made('a b c', 'd', 'e f');
  does(list, { op: 'split', ids: ['c'], before: 1 }, ['a b', 'c', 'd', 'e f'], 1, 'New step 2');
  does(list, { op: 'split', ids: ['d', 'a'], before: 0 }, ['a d', 'b c', 'e f'], 0, 'New step 1');
  does(list, { op: 'split', ids: ['e', 'a'], before: 3 }, ['b c', 'd', 'f', 'a e'], 3, 'New step 4');
  // Steps left empty before it go, so its number is the one it has afterwards.
  does(list, { op: 'split', ids: ['d', 'e'], before: 2 }, ['a b c', 'd e', 'f'], 1, 'New step 2');
  assert.equal(refused(list, { op: 'split', ids: ['gone'], before: 1 }), 'Pick pieces first');
  assert.deepEqual(edit(list, { op: 'split', ids: ['b'], before: 0 }).instructions.steps[0], { ids: ['b'] });
});

test('a new step belongs to a sub-build when all its pieces did and it comes before that one joins', () => {
  const list = made('s: a b', 's: c', '+s', 'd', 'e f'),
    split = (ids, before) => brief(edit(list, { op: 'split', ids, before }).list);
  assert.deepEqual(split(['b'], 0), ['s: b', 's: a', 's: c', '+s', 'd', 'e f']);
  assert.deepEqual(split(['b'], 1), ['s: a', 's: b', 's: c', '+s', 'd', 'e f']);
  assert.deepEqual(split(['b', 'c'], 2), ['s: a', 's: b c', '+s', 'd', 'e f']);
  assert.deepEqual(split(['b'], 3), ['s: a', 's: c', '+s', 'b', 'd', 'e f']);
  assert.deepEqual(split(['b'], 5), ['s: a', 's: c', '+s', 'd', 'e f', 'b']);
  // One piece from elsewhere among them, and it is a step of the build.
  assert.deepEqual(split(['b', 'd'], 1), ['s: a', 'b d', 's: c', '+s', 'e f']);
  assert.deepEqual(split(['d'], 1), ['s: a b', 'd', 's: c', '+s', 'e f']);
  // All its pieces: before the join it is the sub-build still, after the join there is none.
  assert.deepEqual(split(['a', 'b', 'c'], 2), ['s: a b c', '+s', 'd', 'e f']);
  assert.deepEqual(split(['a', 'b', 'c'], 3), ['a b c', 'd', 'e f']);
  // Pieces of two sub-builds are neither's.
  const two = made('s: a b', 't: c d', '+s', '+t', 'e f');
  assert.deepEqual(brief(edit(two, { op: 'split', ids: ['b', 'c'], before: 1 }).list), [
    's: a',
    'b c',
    't: d',
    '+s',
    '+t',
    'e f',
  ]);
});

test('a step that is put in a new place whole takes along what it says', () => {
  const said = { note: 'Mind the gap', at: 'c', camera: VIEW, later: 1 },
    turn = { text: 'Turn it over' },
    list = made('a b', turn, { ids: ['c', 'd'], ...said }, 'e f'),
    r = edit(list, { op: 'split', ids: ['d', 'c'], before: 3 });
  assert.deepEqual(r.instructions.steps, [
    { ids: ['a', 'b'] },
    turn,
    { ids: ['e', 'f'] },
    { ids: ['c', 'd'], ...said },
  ]);
  assert.deepEqual([r.i, r.label], [2, 'New step 3']);
  // Not when a piece of it stays behind or one of another step comes along: then it is another step.
  assert.deepEqual(edit(list, { op: 'split', ids: ['c'], before: 3 }).instructions.steps, [
    { ids: ['a', 'b'] },
    turn,
    { ids: ['d'], note: said.note, camera: VIEW, later: 1 },
    { ids: ['e', 'f'] },
    { ids: ['c'] },
  ]);
  assert.deepEqual(edit(list, { op: 'split', ids: ['b', 'c', 'd'], before: 3 }).instructions.steps, [
    { ids: ['a'] },
    turn,
    { ids: ['e', 'f'] },
    { ids: ['b', 'c', 'd'] },
  ]);
  // Past the join of its sub-build it is a step of the build, and what it says stays.
  const wing = made('s: a', { ids: ['b'], sub: 's', note: 'Here' }, '+s', 'c d e f');
  assert.deepEqual(edit(wing, { op: 'split', ids: ['b'], before: 4 }).instructions.steps.at(-1), {
    ids: ['b'],
    note: 'Here',
  });
});

test('a step joins the one before it, whose note, pointer and view win', () => {
  const list = made('a', 'b c', 'd', 's: e', 's: f', '+s');
  does(list, { op: 'join', step: 1 }, ['a b c', 'd', 's: e', 's: f', '+s'], 0, 'Join steps 1 and 2');
  does(list, { op: 'join', step: 2 }, ['a', 'b c d', 's: e', 's: f', '+s'], 1, 'Join steps 2 and 3');
  does(list, { op: 'join', step: 4 }, ['a', 'b c', 'd', 's: e f', '+s'], 3, 'Join steps 4 and 5');

  const join = (one, other) =>
    edit(made({ ids: ['a'], ...one }, { text: 'Then' }, { ids: ['b'], ...other }, 'c d e f'), { op: 'join', step: 1 })
      .instructions.steps;
  const view = { position: [1, 2, 3], target: [0, 0, 0] };
  assert.deepEqual(
    join({ note: 'One', at: 'a', camera: VIEW, x: 1 }, { note: 'Two', at: 'b', camera: view, x: 2, z: 3 }),
    [
      { ids: ['a', 'b'], note: 'One', at: 'a', camera: VIEW, x: 1, z: 3 },
      { text: 'Then' },
      { ids: ['c', 'd', 'e', 'f'] },
    ],
  );
  // What the earlier one does not say is said by the later one.
  assert.deepEqual(join({}, { note: 'Two', at: 'b', camera: view })[0], {
    ids: ['a', 'b'],
    note: 'Two',
    at: 'b',
    camera: view,
  });
  // An empty value says nothing either.
  assert.deepEqual(join({ note: '', camera: null, x: null }, { note: 'Two', at: 'b', camera: view, x: 2 })[0], {
    ids: ['a', 'b'],
    note: 'Two',
    at: 'b',
    camera: view,
    x: 2,
  });
  // A note keeps to its own pointer. This one had none, and does not get the other's.
  assert.deepEqual(join({ note: 'One' }, { note: 'Two', at: 'b' })[0], { ids: ['a', 'b'], note: 'One' });
  assert.deepEqual(join({ note: 'One', at: 5 }, { note: 'Two', at: 'b' })[0], { ids: ['a', 'b'], note: 'One', at: 5 });
});

test('what cannot be read of a step does not win over what the step that joins it says', () => {
  const join = (one, other) =>
      edit(made({ ids: ['a'], ...one }, { ids: ['b'], ...other }, 'c d e f'), { op: 'join', step: 1 }).instructions
        .steps[0],
    far = { position: [5000, 0, 0], target: [0, 0, 0] },
    ids = ['a', 'b'];
  for (const note of [5, { rich: 1 }, [], true]) {
    assert.deepEqual(join({ note }, { note: 'Two', at: 'b' }), { ids, note: 'Two', at: 'b' });
    // Its pointer goes with it, because it pointed from another note.
    assert.deepEqual(join({ note, at: 'a' }, { note: 'Two' }), { ids, note: 'Two' });
    // With nothing better to be heard it stays, as it does in every other edit.
    assert.deepEqual(join({ note, at: 'a' }, {}), { ids, note, at: 'a' });
    assert.deepEqual(join({ note }, { note: 7 }), { ids, note });
  }
  assert.deepEqual(join({ at: 5 }, { note: 'Two', at: 'b' }), { ids, note: 'Two', at: 'b' });
  assert.deepEqual(join({ camera: far }, { camera: VIEW }), { ids, camera: VIEW });
  assert.deepEqual(join({ camera: far, note: 'One' }, { camera: VIEW, note: 'Two' }), {
    ids,
    camera: VIEW,
    note: 'One',
  });
  assert.deepEqual(join({ camera: far }, { note: 'Two' }), { ids, camera: far, note: 'Two' });
  assert.deepEqual(join({ camera: far }, { camera: 'above' }), { ids, camera: far });
  // A key that is called like something every object has is not one of these.
  assert.deepEqual(join({ constructor: 1 }, { constructor: 2, note: 'Two' }), { ids, constructor: 1, note: 'Two' });
});

test('a whole step is not put where it already is', () => {
  const already = 'That is where the step is already',
    list = made('a b', 'c', 's: d', '+s', 'e f'),
    split = (from, ids, before, bricks) => refused(from, { op: 'split', ids, before }, bricks);
  for (const [ids, step] of [
    [['b', 'a'], 0],
    [['c'], 1],
    [['d'], 2],
    [['e', 'f', 'gone'], 4],
  ])
    for (const before of [step, step + 1]) assert.equal(split(list, ids, before), already, `${ids} before ${before}`);
  // Automatic steps are not stored for it either.
  assert.equal(split(resolveSteps(TOWER), ['a'], 0), already);
  // Part of a step, or two steps together, do make a new one there.
  does(list, { op: 'split', ids: ['a'], before: 0 }, ['a', 'b', 'c', 's: d', '+s', 'e f'], 0, 'New step 1');
  does(list, { op: 'split', ids: ['a', 'b', 'c'], before: 0 }, ['a b c', 's: d', '+s', 'e f'], 0, 'New step 1');
  does(list, { op: 'split', ids: ['c'], before: 0 }, ['c', 'a b', 's: d', '+s', 'e f'], 0, 'New step 1');
  // With nothing between but steps whose pieces are gone it has not moved either.
  const now = TOWER.filter((b) => b.id !== 'b' && b.id !== 'c'),
    old = made('a', 'b', 'c', 'd', 'e f');
  assert.equal(split(old, ['a'], 3, now), already);
  assert.equal(split(old, ['d'], 1, now), already);
  assert.equal(refused(old, { op: 'order', step: 0, to: 2 }, now), already);
  assert.equal(refused(old, { op: 'order', step: 3, to: 1 }, now), already);
  does(old, { op: 'order', step: 3, to: 0 }, ['d', 'a', 'e f'], 0, 'Move step 4 earlier', now);
  does(old, { op: 'split', ids: ['a'], before: 4 }, ['d', 'a', 'e f'], 1, 'New step 2', now);
});

test('a step moves to another place, and a sub-build still joins after its last step', () => {
  const list = made('a', 'b', 'c', 'd', 'e', 'f');
  does(list, { op: 'order', step: 4, to: 1 }, ['a', 'e', 'b', 'c', 'd', 'f'], 1, 'Move step 5 earlier');
  does(list, { op: 'order', step: 0, to: 5 }, ['b', 'c', 'd', 'e', 'f', 'a'], 5, 'Move step 1 later');
  does(list, { op: 'order', step: 2, to: 3 }, ['a', 'b', 'd', 'c', 'e', 'f'], 3, 'Move step 3 later');

  const wing = made('a', 's: b', 's: c', 'd', '+s', 'e f'),
    early = 'A sub-build has to be finished before it joins the build';
  does(wing, { op: 'order', step: 4, to: 3 }, ['a', 's: b', 's: c', '+s', 'd', 'e f'], 3, 'Move step 5 earlier');
  does(wing, { op: 'order', step: 4, to: 5 }, ['a', 's: b', 's: c', 'd', 'e f', '+s'], 5, 'Move step 5 later');
  does(wing, { op: 'order', step: 2, to: 0 }, ['s: c', 'a', 's: b', 'd', '+s', 'e f'], 0, 'Move step 3 earlier');
  does(wing, { op: 'order', step: 1, to: 3 }, ['a', 's: c', 'd', 's: b', '+s', 'e f'], 3, 'Move step 2 later');
  assert.equal(refused(wing, { op: 'order', step: 4, to: 2 }), early);
  assert.equal(refused(wing, { op: 'order', step: 4, to: 0 }), early);
  assert.equal(refused(wing, { op: 'order', step: 1, to: 4 }), early);
  assert.equal(refused(wing, { op: 'order', step: 2, to: 5 }), early);
  // Another sub-build's join, or a plain step, is no hindrance.
  const two = made('s: a', 't: b', '+s', 't: c', '+t', 'd e f');
  does(two, { op: 'order', step: 1, to: 2 }, ['s: a', '+s', 't: b', 't: c', '+t', 'd e f'], 2, 'Move step 2 later');
  does(two, { op: 'order', step: 5, to: 0 }, ['d e f', 's: a', 't: b', '+s', 't: c', '+t'], 0, 'Move step 6 earlier');
});

test('a reset goes back to the automatic order', () => {
  const list = made('f', 's: a b', '+s', 'c', 'd', 'e');
  does(list, { op: 'reset' }, ['a', 'b', 'c', 'd', 'e', 'f'], 0, 'Automatic steps');
  assert.equal(refused(resolveSteps(TOWER), { op: 'reset' }), 'The steps are already automatic');
  assert.equal(refused([], { op: 'reset' }, []), 'The steps are already automatic');
  // One stored step is enough to have something to go back from.
  does(made('a'), { op: 'reset' }, ['a', 'b', 'c', 'd', 'e', 'f'], 0, 'Automatic steps');
});

test('a whole list of steps is stored as it is shown, tidied and held to the limits', () => {
  const replace = (steps) => edit(resolveSteps(TOWER), { op: 'replace', steps }),
    long = 'x'.repeat(200),
    r = replace([
      { ids: ['c', 'gone', 'b', 'c'], note: long, at: 'b', camera: { position: [1.23456, 2, 3], target: [0, 0, 0] } },
      { turn: 'over' },
      { ids: ['a'], sub: 's', at: 'a', camera: { position: [5000, 0, 0], target: [0, 0, 0] }, later: long },
      { attach: 's', name: long },
      { attach: 't', name: 'Tail' },
    ]);
  assert.deepEqual(r.instructions.steps, [
    { ids: ['c', 'b'], note: 'x'.repeat(140), at: 'b', camera: { position: [1.2346, 2, 3], target: [0, 0, 0] } },
    { turn: 'over' },
    { ids: ['a'], sub: 's', later: long },
    { attach: 's', name: 'x'.repeat(60) },
    { ids: ['d'] },
    { ids: ['e'] },
    { ids: ['f'] },
  ]);
  assert.deepEqual([r.i, r.label], [0, 'Replace steps']);
  // What names no piece leaves the automatic order, stored.
  const auto = { steps: [...'abcdef'].map((id) => ({ ids: [id] })) };
  for (const none of [[], [{ ids: ['gone'] }, { attach: 's' }]])
    assert.deepEqual(replace(none).instructions, auto, JSON.stringify(none));
  // Records of other kinds stay, also when no other record names a piece.
  assert.deepEqual(replace([{ turn: 'over' }, 'x', { ids: [] }]).instructions.steps, [
    { turn: 'over' },
    'x',
    ...auto.steps,
  ]);
});

test('what is no list of steps replaces nothing, and in a build without pieces nothing does', () => {
  const list = made('b', 'a');
  // The last two are what a file may not hold as its steps either: there is no step and no join in them.
  for (const junk of [undefined, null, 5, 'abc', {}, { 0: 1 }, { steps: [{ ids: ['a'] }] }, [null, 7], [{ turn: 1 }]])
    for (const bricks of [TOWER, []])
      assert.equal(refused(list, { op: 'replace', steps: junk }, bricks), 'That is not a list of steps');
  // The records of other kinds in it would have no step to stand by, and be lost.
  for (const steps of [[], [{ ids: ['a'] }], [{ turn: 'over' }, { ids: ['a'] }]])
    assert.equal(refused([], { op: 'replace', steps }, []), 'There is no such step');
});

test('every refusal has its own words, and the first reason counts', () => {
  const list = made('a b', 's: c', '+s', 'd', 'e f');
  for (const [op, words] of [
    [{ op: 'move', ids: ['a'], to: 5 }, 'There is no step 6'],
    [{ op: 'move', ids: ['a'], to: -1 }, 'There is no step 0'],
    [{ op: 'move', ids: ['a'], to: 1.5 }, 'There is no step 2.5'],
    [{ op: 'move', ids: ['a'] }, 'There is no such step'],
    [{ op: 'move', ids: ['a'], to: '1' }, 'There is no such step'],
    [{ op: 'move', ids: [], to: 2 }, 'A sub-build joins the build in that step. Pick another step.'],
    [{ op: 'move', ids: [], to: 0 }, 'Pick pieces that are not in that step already'],
    [{ op: 'move', ids: ['a', 'b'], to: 0 }, 'Pick pieces that are not in that step already'],
    [{ op: 'move', ids: 'a', to: 1 }, 'Pick pieces that are not in that step already'],
    [{ op: 'split', before: 9 }, 'Pick pieces first'],
    [{ op: 'split', ids: [], before: 1 }, 'Pick pieces first'],
    [{ op: 'split', ids: ['a'], before: 6 }, 'There is no step 7'],
    [{ op: 'split', ids: ['a'], before: -1 }, 'There is no step 0'],
    [{ op: 'split', ids: ['a'], before: NaN }, 'There is no such step'],
    [{ op: 'join', step: 9 }, 'There is no step 10'],
    [{ op: 'join', step: 0 }, 'There is no step before this one to join'],
    [{ op: 'join', step: 1 }, 'These two steps do not build the same thing'],
    [{ op: 'join', step: 2 }, 'A sub-build joins the build in this step. It cannot be joined to another.'],
    [{ op: 'join', step: 3 }, 'These two steps do not build the same thing'],
    [{ op: 'order', step: 7, to: 0 }, 'There is no step 8'],
    [{ op: 'order', step: 0, to: 5 }, 'There is no step 6'],
    [{ op: 'order', step: null, to: 0 }, 'There is no such step'],
    [{ op: 'order', step: 3, to: 3 }, 'That is where the step is already'],
    [{ op: 'order', step: 2, to: 2 }, 'That is where the step is already'],
    [{ op: 'order', step: 1, to: 2 }, 'A sub-build has to be finished before it joins the build'],
    [{ op: 'paint' }, 'There is no such step edit'],
  ])
    assert.equal(refused(list, op), words, JSON.stringify(op));
  assert.equal(
    refused(made('+s', 's: a', 'b'), { op: 'join', step: 1 }),
    'A sub-build joins the build in this step. It cannot be joined to another.',
  );
});

test('an edit that makes no sense is refused or tidied, whatever is in it', () => {
  const list = made('a b', { turn: 'over' }, 's: c', { attach: 's', note: 'On', at: 'c' }, 'd', 'e f'),
    junk = [
      undefined,
      null,
      true,
      false,
      0,
      1,
      2,
      -1,
      0.5,
      1e9,
      NaN,
      Infinity,
      '',
      '1',
      'a',
      [],
      ['a'],
      [['a']],
      [1],
      {},
    ];
  junk.push(
    { length: 2 },
    [null, { ids: ['a'] }],
    [{ attach: 'x' }],
    [{ ids: [['a']], sub: {} }],
    'length',
    'constructor',
  );
  for (const op of [...junk, { op: junk[0] }, ...junk.map((op) => ({ op, ids: ['a'], to: 1, step: 1 }))])
    assert.equal(refused(list, op), 'There is no such step edit', JSON.stringify(op));
  let done = 0;
  for (const op of ['move', 'split', 'join', 'order', 'replace'])
    for (const one of junk)
      for (const other of junk) {
        const r = edit(list, { op, ids: one, to: other, before: other, step: one, steps: one });
        if (!r.error) done++;
      }
  assert.ok(done > 60, `${done} of them did something`);
});

test('an edit leaves everything it is not about as it was', () => {
  const long = 'Mind the gap. '.repeat(40),
    steps = [
      { text: 'Wash your hands' },
      { ids: ['a'], note: long, at: 'a', later: [1, { n: 2 }] },
      { turn: 'over' },
      { ids: ['b'], sub: long, note: { text: 'Here' }, at: 'b', camera: { position: [5000, 0, 0], target: [0, 0, 0] } },
      { attach: long, name: long, sub: 'outer', camera: { ...VIEW, lens: 50 } },
      { ids: ['c'] },
      { ids: ['d', 'e'] },
      { ids: ['f'], sub: 3 },
      { text: 'Done' },
    ],
    list = made(...steps),
    change = (op, ...now) => assert.deepEqual(edit(list, op).instructions.steps, now, JSON.stringify(op));
  const [wash, a, turn, b, join, c, de, f, done] = steps;
  change({ op: 'move', ids: ['c'], to: 4 }, wash, a, turn, b, join, { ids: ['d', 'e', 'c'] }, f, done);
  change({ op: 'split', ids: ['e'], before: 4 }, wash, a, turn, b, join, c, { ids: ['e'] }, { ids: ['d'] }, f, done);
  change({ op: 'join', step: 4 }, wash, a, turn, b, join, { ids: ['c', 'd', 'e'] }, f, done);
  change({ op: 'order', step: 3, to: 4 }, wash, a, turn, b, join, de, c, f, done);
  change({ op: 'order', step: 5, to: 0 }, wash, f, a, turn, b, join, c, de, done);
  change({ op: 'split', ids: ['f'], before: 0 }, wash, f, a, turn, b, join, c, de, done);
  change({ op: 'move', ids: ['a'], to: 3 }, wash, turn, b, join, { ids: ['c', 'a'] }, de, f, done);
  // A sub-build that is called what one without a name is shown as keeps its name.
  const named = made('s: a', { attach: 's', name: 'Sub-build' }, 't: b', '+t', 'c', 'd e f');
  assert.deepEqual([named[1].name, named[3].name], ['Sub-build', 'Sub-build']);
  assert.deepEqual(
    edit(named, { op: 'order', step: 4, to: 5 }).instructions.steps,
    ['s: a', { attach: 's', name: 'Sub-build' }, 't: b', '+t', 'd e f', 'c'].map(record),
  );
});

test('records of other kinds keep their places, and the steps move round them', () => {
  // One of them in every gap, written as a number.
  const list = made(1, 'a', 2, 'b', 3, 'c', 4, 'd e f', 5),
    now = (op) => edit(list, op).instructions.steps.map((rec) => rec.ids?.join('') ?? rec);
  assert.deepEqual(now({ op: 'order', step: 1, to: 0 }), [1, 'b', 'a', 2, 3, 'c', 4, 'def', 5]);
  assert.deepEqual(now({ op: 'order', step: 3, to: 0 }), [1, 'def', 'a', 2, 'b', 3, 'c', 4, 5]);
  assert.deepEqual(now({ op: 'order', step: 1, to: 2 }), [1, 'a', 2, 3, 'c', 'b', 4, 'def', 5]);
  assert.deepEqual(now({ op: 'order', step: 0, to: 3 }), [1, 2, 'b', 3, 'c', 4, 'def', 'a', 5]);
  // A new step passes no more of them than it has to on its way from where its pieces were.
  assert.deepEqual(now({ op: 'split', ids: ['e'], before: 0 }), [1, 'e', 'a', 2, 'b', 3, 'c', 4, 'df', 5]);
  assert.deepEqual(now({ op: 'split', ids: ['d'], before: 3 }), [1, 'a', 2, 'b', 3, 'c', 4, 'd', 'ef', 5]);
  assert.deepEqual(now({ op: 'split', ids: ['f'], before: 4 }), [1, 'a', 2, 'b', 3, 'c', 4, 'de', 'f', 5]);
  assert.deepEqual(now({ op: 'split', ids: ['a'], before: 2 }), [1, 2, 'b', 'a', 3, 'c', 4, 'def', 5]);
  assert.deepEqual(now({ op: 'split', ids: ['a', 'd'], before: 2 }), [1, 2, 'b', 3, 'ad', 'c', 4, 'ef', 5]);
  assert.deepEqual(now({ op: 'move', ids: ['b'], to: 2 }), [1, 'a', 2, 3, 'cb', 4, 'def', 5]);
  assert.deepEqual(now({ op: 'join', step: 2 }), [1, 'a', 2, 'bc', 3, 4, 'def', 5]);
});

test('a list made before the build changed is laid over the build as it is', () => {
  const list = made('a b', 'c', { ids: ['d'], note: 'Here', at: 'd' }, 'e f'),
    // c and d are gone since, and g is new.
    now = [...TOWER.filter((b) => b.id !== 'c' && b.id !== 'd'), piece('g', 'b11', 4, 0, 0)];
  does(list, { op: 'move', ids: ['b', 'c'], to: 3 }, ['a', 'e f b', 'g'], 1, 'Move 1 piece later', now);
  does(list, { op: 'split', ids: ['b', 'd'], before: 1 }, ['a', 'b', 'e f', 'g'], 1, 'New step 2', now);
  does(list, { op: 'order', step: 3, to: 0 }, ['e f', 'a b', 'g'], 0, 'Move step 4 earlier', now);
  assert.equal(refused(list, { op: 'move', ids: ['c'], to: 0 }, now), 'Pick pieces that are not in that step already');
  assert.equal(refused(list, { op: 'split', ids: ['c', 'd', 'g'], before: 0 }, now), 'Pick pieces first');
  // A step with no piece left is not there to be moved, joined or added to. A place next to it is still a place.
  for (const op of [
    { op: 'order', step: 1, to: 0 },
    { op: 'order', step: 1, to: 1 },
    { op: 'join', step: 1 },
    { op: 'join', step: 2 },
    { op: 'join', step: 3 },
    { op: 'move', ids: ['a'], to: 1 },
  ])
    assert.equal(refused(list, op, now), 'There is no such step', JSON.stringify(op));
  does(list, { op: 'order', step: 0, to: 3 }, ['e f', 'a b', 'g'], 1, 'Move step 1 later', now);
  does(list, { op: 'split', ids: ['e'], before: 2 }, ['a b', 'e', 'f', 'g'], 1, 'New step 2', now);
  // Nor is a sub-build with no piece left there to join the build in another place.
  const wing = made('a', 's: c', '+s', 'b d e f');
  for (const op of [
    { op: 'order', step: 2, to: 3 },
    { op: 'join', step: 2 },
    { op: 'move', ids: ['a'], to: 2 },
  ])
    assert.equal(refused(wing, op, now), 'There is no such step', JSON.stringify(op));
  // The same with every piece of the list gone, and in a build without pieces.
  for (const bricks of [[piece('x', 'b11', 0, 0, 0)], []])
    for (const emptied of [list, made('a', { turn: 'over' }, 'b')])
      for (const op of [
        { op: 'order', step: 1, to: 0 },
        { op: 'join', step: 1 },
      ])
        assert.equal(refused(emptied, op, bricks), 'There is no such step', JSON.stringify(op));
});

test('pieces that joined the build later are stored where they are shown by the next edit', () => {
  const list = made('c', 'a'),
    after = edit(list, { op: 'order', step: 1, to: 0 }).list;
  assert.deepEqual(
    list.map((s) => s.auto),
    [false, false, true, true, true, true],
  );
  assert.deepEqual(brief(after), ['a', 'c', 'b', 'd', 'e', 'f']);
  assert.ok(after.every((s) => !s.auto));
  // They can be moved and joined like any other step.
  does(list, { op: 'join', step: 3 }, ['c', 'a', 'b d', 'e', 'f'], 2, 'Join steps 3 and 4');
});

test('an edit does not change the list it is made on, so the same list can be used for another', () => {
  const objects = (value, found = new Set()) => {
      if (value === null || typeof value !== 'object') return found;
      found.add(value);
      for (const v of Object.values(value)) objects(v, found);
      return found;
    },
    apart = (one, other) => {
      const mine = objects(one);
      for (const object of objects(other)) assert.ok(!mine.has(object), JSON.stringify(object));
    };
  const list = made(
      { ids: ['a', 'b'], note: 'Here', at: 'a', camera: VIEW, later: [{ n: 1 }] },
      ['x'],
      's: c',
      '+s',
      'd',
      'e f',
    ),
    before = structuredClone(list),
    steps = [{ ids: ['f', 'a'], camera: { ...VIEW, lens: { mm: [50] } }, later: [[]] }, { turn: [] }],
    ops = [
      { op: 'move', ids: ['b'], to: 3 },
      { op: 'split', ids: ['a', 'b'], before: 2 },
      { op: 'join', step: 4 },
      { op: 'order', step: 0, to: 4 },
      { op: 'replace', steps },
    ];
  const first = ops.map((op) => editSteps(frozen(list), TOWER, frozen(op)));
  assert.deepEqual(list, before);
  for (const r of first) assert.notDeepEqual(r.instructions?.steps ?? [], [], 'and each of them did something');
  ops.forEach((op, i) => {
    const again = editSteps(list, TOWER, op);
    assert.deepEqual(again, first[i], op.op);
    apart(list, again);
    apart(op, again);
    for (const other of first) apart(other, again);
  });
});

test('an edit undone by its opposite gives the first list back', () => {
  const steps = [
      { ids: ['a', 'b'], note: 'Here', at: 'a', camera: VIEW, later: 1 },
      { ids: ['c'], sub: 's' },
      { ids: ['d'], sub: 's', note: 'There' },
      { attach: 's', name: 'Wing' },
      { ids: ['e', 'f'] },
    ],
    back = (list, ...ops) => {
      let r = { list };
      for (const op of ops) {
        r = edit(r.list, op);
        assert.equal(r.error, undefined, JSON.stringify(op));
      }
      return r;
    };
  for (const between of [false, true]) {
    // With records of other kinds among them the steps come back as well, and the records in their order. A step may
    // come back on the other side of one that stood next to it.
    const all = between ? [{ turn: 'over' }, ...steps.flatMap((rec, i) => [rec, i])] : steps,
      list = made(...all),
      same = (...ops) => {
        const { list: now, instructions } = back(list, ...ops);
        if (!between) assert.deepEqual([now, instructions], [list, { steps }], JSON.stringify(ops));
        const seen = (l) => l.map((s) => ({ ...s, ahead: 0, behind: 0 })),
          others = (records) => records.filter((rec) => !rec.ids && !rec.attach);
        assert.deepEqual(seen(now), seen(list), JSON.stringify(ops));
        assert.deepEqual(others(instructions.steps), others(all), JSON.stringify(ops));
      };
    // A step moved there and back, wherever it may go.
    let there = 0;
    for (let step = 0; step < list.length; step++)
      for (let to = 0; to < list.length; to++) {
        const op = { op: 'order', step, to };
        if (edit(list, op).error) continue;
        same(op, { op: 'order', step: to, to: step });
        there++;
      }
    // Five steps have twenty such moves, and seven of them would have the sub-build join before it is finished.
    assert.equal(there, 13);
    // The last pieces of a step split off, and joined to it again.
    same({ op: 'split', ids: ['b'], before: 1 }, { op: 'join', step: 1 });
    same({ op: 'split', ids: ['f'], before: 5 }, { op: 'join', step: 5 });
    // The last pieces of a step moved to another one, and back.
    same({ op: 'move', ids: ['f'], to: 0 }, { op: 'move', ids: ['f'], to: 4 });
    same({ op: 'move', ids: ['f'], to: 1 }, { op: 'move', ids: ['f'], to: 4 });
  }
  // A step that says nothing joined to the one before, and split off again.
  const plain = made('a b', 'c d', 'e', 'f');
  assert.deepEqual(back(plain, { op: 'join', step: 1 }, { op: 'split', ids: ['c', 'd'], before: 1 }).list, plain);
  // A pointer that lost its piece is the one thing no edit gives back. Undo does.
  const pointed = made({ ids: ['a', 'b'], note: 'Here', at: 'b' }, 'c d e f'),
    apart = back(pointed, { op: 'split', ids: ['b'], before: 1 }, { op: 'join', step: 1 });
  assert.deepEqual(apart.instructions.steps[0], { ids: ['a', 'b'], note: 'Here' });
});

// Mulberry32, as in tests/steps-oracle.test.js: the same numbers from a seed on every machine.
function dice(seed) {
  let a = seed | 0;
  const rnd = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (below) => Math.floor(rnd() * below);
  return { int, pick: (list) => list[int(list.length)], chance: (p) => rnd() < p };
}
function shuffled(rng, list) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
// Pieces dropped one after another onto whatever is beneath them, on a few studs, so that they stack.
const CATALOG = PARTS.map((p) => p.id);
function dropped(rng, n, tag) {
  const top = new Map(),
    half = 2 + rng.int(4);
  return Array.from({ length: n }, (_, i) => {
    let part, r, s;
    do {
      part = rng.pick(CATALOG);
      r = rng.int(4);
      s = bounds({ part, r, x: 0, y: 0, z: 0 });
    } while (s.w > 2 * half || s.d > 2 * half);
    const x = rng.int(2 * half - s.w + 1) - half,
      z = rng.int(2 * half - s.d + 1) - half,
      cells = [];
    for (let cx = x; cx < x + s.w; cx++) for (let cz = z; cz < z + s.d; cz++) cells.push(`${cx},${cz}`);
    const y = Math.max(...cells.map((k) => top.get(k) || 0));
    for (const k of cells) top.set(k, y + s.h);
    return piece(`${tag}${i}`, part, x, y, z, rng.pick([CORAL, SUNFLOWER, LEAF]), r);
  });
}
// An order someone may have stored: the pieces in any order, some left out, sub-builds that join anywhere or never,
// notes, and records of other kinds. Every step says which it is under `tag`.
function plan(rng, bricks) {
  const ids = shuffled(
      rng,
      bricks.map((b) => b.id),
    ),
    steps = [];
  let tag = 0;
  while (ids.length && !rng.chance(0.05)) {
    const own = ids.splice(0, 1 + rng.int(4));
    steps.push({
      ids: own,
      ...(rng.chance(0.4) && { sub: rng.pick(['s', 't']) }),
      ...(rng.chance(0.3) && { note: `Note ${tag}`, at: rng.pick(own) }),
      ...(rng.chance(0.1) && { camera: VIEW }),
      tag: tag++,
    });
  }
  for (const attach of ['s', 't', 's'])
    if (rng.chance(0.6)) steps.splice(rng.int(steps.length + 1), 0, { attach, name: `Join ${attach}`, tag: tag++ });
  for (let n = rng.int(3); n > 0; n--)
    steps.splice(rng.int(steps.length + 1), 0, rng.pick(['x', null, { turn: 'over' }]));
  return { steps };
}

// The design's table of the edits once more, written to be read: steps are plain records, `ids` an empty list on a
// join. It gives the records after the edit, or the words it is refused with.
function table(steps, { op, ids, to, step, before }) {
  const next = steps.map((s) => ({ ...s, ids: [...s.ids] })),
    picked = next.flatMap((s) => s.ids).filter((id) => ids?.includes(id)),
    there = (i) => i >= 0 && i < next.length,
    place = (key) => next.findIndex((s) => s.attach === key),
    // A step whose pieces have all gone from the build since. Two places with only such steps between them are one.
    gone = (s) => !(s.attach ? next.filter((o) => o.sub === s.attach) : [s]).some((o) => o.ids.length),
    left = next.map((s) => !gone(s)),
    same = (i, place) =>
      !left.some((there, k) => there && k !== i && k >= Math.min(i, place) && k < Math.max(i, place)),
    lift = () => next.forEach((s) => (s.ids = s.ids.filter((id) => !picked.includes(id))));
  if (op === 'move') {
    if (!there(to)) return `There is no step ${to + 1}`;
    if (gone(next[to])) return 'There is no such step';
    if (next[to].attach) return 'A sub-build joins the build in that step. Pick another step.';
    const moving = picked.filter((id) => !next[to].ids.includes(id));
    if (!moving.length) return 'Pick pieces that are not in that step already';
    for (const s of next) if (s !== next[to]) s.ids = s.ids.filter((id) => !moving.includes(id));
    next[to].ids.push(...moving);
  } else if (op === 'split') {
    if (!picked.length) return 'Pick pieces first';
    if (!there(before) && before !== next.length) return `There is no step ${before + 1}`;
    const from = next.filter((s) => s.ids.some((id) => picked.includes(id))),
      sub = from.every((s) => s.sub && s.sub === from[0].sub && before <= place(s.sub)) ? from[0].sub : null,
      whole = from.length === 1 && from[0].ids.length === picked.length ? { ...from[0] } : {};
    if (whole.ids && same(next.indexOf(from[0]), before)) return 'That is where the step is already';
    lift();
    next.splice(before, 0, { attach: null, ...whole, ids: picked, sub });
  } else if (op === 'join') {
    if (!there(step)) return `There is no step ${step + 1}`;
    const [a, b] = [next[step - 1], next[step]];
    if (gone(b)) return 'There is no such step';
    if (b.attach) return 'A sub-build joins the build in this step. It cannot be joined to another.';
    if (!a) return 'There is no step before this one to join';
    if (gone(a)) return 'There is no such step';
    if (a.attach || a.sub !== b.sub) return 'These two steps do not build the same thing';
    a.ids.push(...b.ids.splice(0));
    if (!a.note) [a.note, a.at] = [b.note, b.at];
    a.camera ??= b.camera;
    a.tag ??= b.tag;
  } else {
    if (!there(step)) return `There is no step ${step + 1}`;
    if (!there(to)) return `There is no step ${to + 1}`;
    if (gone(next[step])) return 'There is no such step';
    if (same(step, to < step ? to : to + 1)) return 'That is where the step is already';
    next.splice(to, 0, ...next.splice(step, 1));
    for (const [i, s] of next.entries())
      if (s.sub && place(s.sub) < i) return 'A sub-build has to be finished before it joins the build';
  }
  return next.filter((s) => (s.attach ? next.some((o) => o.sub === s.attach && o.ids.length) : s.ids.length));
}
// A list as the table has it. A pointer whose piece has gone elsewhere is none.
const plainly = (list) =>
  list.map(({ ids, sub, attach, note, at, camera, tag, extra }) => ({
    ids: attach ? [] : ids,
    sub: sub ?? null,
    attach: attach ?? null,
    note: note ?? null,
    at: at && (attach ? list.some((s) => s.sub === attach && s.ids.includes(at)) : ids.includes(at)) ? at : null,
    camera: camera ?? null,
    tag: tag ?? extra?.tag ?? null,
  }));

// What is left of stored steps without some of their pieces, in order: a step as the pieces it has left, if any, and
// every record of another kind. Joins are left out, because they go with their sub-builds.
const around = (steps, gone) =>
  steps.flatMap((rec) => {
    if (!Array.isArray(rec?.ids)) return rec?.attach ? [] : [rec];
    const left = rec.ids.filter((id) => !gone.has(id));
    return left.length ? [left] : [];
  });

test('twenty thousand edits on builds that change under them do what the table says and never lose a piece', (t) => {
  const seen = {},
    count = (what) => (seen[what] = (seen[what] || 0) + 1);
  for (let seed = 1; seed <= 2500 * RUNS; seed++) {
    const rng = dice(seed);
    let bricks = dropped(rng, rng.int(24), 'p'),
      list = resolveSteps(bricks, rng.chance(0.8) ? plan(rng, bricks) : null);
    sound(list, bricks, `seed ${seed}`);
    for (let n = 0; n < 8; n++) {
      const where = `seed ${seed}, edit ${n + 1}`;
      // Now and then the build changes and the list does not know yet. Some pieces go, or all of them.
      if (rng.chance(0.2)) {
        const stay = rng.chance(0.1) ? 0 : 0.8;
        bricks = [...bricks.filter(() => rng.chance(stay)), ...dropped(rng, rng.int(3), `n${n}.`)];
        count('changed builds');
      }
      const live = new Set(bricks.map((b) => b.id)),
        known = list.map((s) => ({ ...s, ids: s.ids.filter((id) => live.has(id)) })),
        fresh = bricks.filter((b) => !list.some((s) => s.ids.includes(b.id))).length,
        // Mostly a step that is there, and one to three pieces, or all of one step.
        i = () => (rng.chance(0.1) ? rng.int(list.length + 3) - 1 : rng.int(list.length || 1)),
        some = Array.from({ length: rng.chance(0.05) ? 0 : 1 + rng.int(3) }, () => rng.pick(bricks)?.id),
        ids = list.length && rng.chance(0.2) ? rng.pick(list).ids : some,
        op = { op: rng.pick(['move', 'split', 'join', 'join', 'order']) };
      Object.assign(op, { ids: [...ids, 'gone'], to: i(), step: i(), before: i() });
      const wanted = table(plainly(known), op);
      if (wanted === 'There is no such step') count('no piece left');
      const r = edit(list, op, bricks, where);
      if (typeof wanted === 'string') {
        assert.equal(r.error, wanted, where);
        count(`${op.op} refused`);
        continue;
      }
      assert.equal(r.error, undefined, where);
      assert.deepEqual(plainly(r.list).slice(0, wanted.length), plainly(wanted), where);
      for (const { extra } of r.list) assert.ok(!extra || Object.keys(extra).join() === 'tag', `${where}: a stray key`);
      const rest = r.list.slice(wanted.length).flatMap((s) => s.ids).length;
      assert.equal(rest, fresh, `${where}: pieces nobody has placed come last`);
      // Without the pieces it was about, and those that came or went before it, the order is what it was.
      const about = op.op === 'move' || op.op === 'split' ? op.ids : list[op.step].attach ? [] : list[op.step].ids,
        placed = new Set(list.flatMap((s) => s.ids)),
        gone = new Set([...about, ...[...live, ...placed].filter((id) => !live.has(id) || !placed.has(id))]);
      assert.deepEqual(around(r.instructions.steps, gone), around(planOf(list).steps, gone), `${where}: the rest`);
      count(op.op);
      list = r.list;
    }
  }
  t.diagnostic(
    Object.entries(seen)
      .map(([what, n]) => `${what}: ${n}`)
      .join('; '),
  );
  for (const what of ['move', 'split', 'join', 'order', 'move refused', 'join refused', 'order refused'])
    assert.ok(seen[what] >= 1000 * RUNS, `${what}: ${seen[what]}`);
  assert.ok(seen['no piece left'] >= 20 * RUNS, `no piece left: ${seen['no piece left']}`);
});

test('the starter keeps every piece through an edit at each of its steps', () => {
  const { bricks } = starter('studio'),
    list = resolveSteps(bricks);
  assert.equal(list.length, buildSteps(bricks).length);
  for (let step = 1; step < list.length; step++) {
    const { ids } = list[step];
    edit(list, { op: 'move', ids: ids.slice(0, 1), to: step - 1 }, bricks);
    edit(list, { op: 'split', ids: ids.slice(-1), before: step }, bricks);
    edit(list, { op: 'join', step }, bricks);
    edit(list, { op: 'order', step, to: 0 }, bricks);
  }
});

// What unheld says of step i, found by trying it: what is drawn there is taken as a build of its own, a sub-build set
// down on the plate, and a piece counts when nothing holds it there and something does in the finished build.
function tried(list, bricks, i) {
  const held = (pieces) => new Set([...heldSet(pieces, columns(pieces))].map((b) => b.id)),
    finished = held(bricks),
    s = list[i],
    mine = new Set(list.filter((o) => s.sub && o.sub === s.sub).flatMap((o) => o.ids)),
    floor = s.sub ? Math.min(...bricks.filter((b) => mine.has(b.id)).map((b) => b.y)) : 0,
    on = shownAt(list, i),
    now = held(bricks.filter((b) => on.has(b.id)).map((b) => ({ ...b, y: b.y - floor })));
  return s.ids.filter((id) => finished.has(id) && !now.has(id));
}
const names = (found) => found.map((step) => step.map(({ id }) => id));

test('a piece that comes before what holds it is named, with the step that puts it right', () => {
  const list = resolveSteps(STAIR);
  assert.deepEqual(unheld(list, STAIR), [[], [], []]);
  // The cap goes first. It is held once the brick it sits on is there, in the last step.
  const early = edit(list, { op: 'order', step: 2, to: 0 }, STAIR).list;
  assert.deepEqual(brief(early), ['cap', 'base-left base-right', 'middle']);
  assert.deepEqual(unheld(frozen(early), frozen(STAIR)), [[{ id: 'cap', to: 2 }], [], []]);
  does(
    early,
    { op: 'move', ids: ['cap'], to: 2 },
    ['base-left base-right', 'middle cap'],
    1,
    'Move 1 piece later',
    STAIR,
  );
  // A piece in the same step as what holds it is held.
  const steps = [{ ids: ['base-left'] }, { ids: ['cap', 'middle'] }, { ids: ['base-right'] }];
  assert.deepEqual(unheld(resolveSteps(STAIR, { steps }), STAIR), [[], [], []]);
});

test('a sub-build is held by the plate it is built on, and by the build where it joins', () => {
  const at = (...steps) => unheld(resolveSteps(STAIR, { steps: steps.map(record) }), STAIR);
  // Built on its own, middle rests on the plate and the cap on middle.
  assert.deepEqual(at('base-left base-right', 's: middle', 's: cap', '+s'), [[], [], [], []]);
  assert.deepEqual(at('base-left base-right', 's: cap', 's: middle', '+s'), [[], [{ id: 'cap', to: 2 }], [], []]);
  // Joined before the bricks it rests on, all of it hangs in the air until they come: the join belongs after them.
  assert.deepEqual(at('s: middle cap', '+s', 'base-left', 'base-right'), [
    [],
    [
      { id: 'middle', to: 2 },
      { id: 'cap', to: 2 },
    ],
    [],
    [],
  ]);
  // The brick and the cap have nothing between them, so the cap belongs in the step of the build that holds it, which
  // may be an earlier one, a later one or, where there is none left, one of its own at the end.
  assert.deepEqual(at('middle', 's: base-left cap', '+s', 'base-right'), [
    [{ id: 'middle', to: 3 }],
    [{ id: 'cap', to: 3 }],
    [],
    [],
  ]);
  assert.deepEqual(at('base-left', 'middle', 's: base-right cap', '+s'), [[], [], [{ id: 'cap', to: 1 }], []]);
  assert.deepEqual(at('middle', 's: base-left base-right cap', '+s'), [
    [{ id: 'middle', to: 3 }],
    [{ id: 'cap', to: 3 }],
    [],
  ]);
  // Of two bricks that hold a piece it is the first that counts.
  const bridge = [piece('left', 'b11', 0, 0, 0), piece('right', 'b11', 1, 0, 0), piece('far', 'b11', 6, 0, 6)],
    over = [...bridge, piece('over', 'b12', 0, 3, 0)];
  for (const [one, other] of [
    ['left', 'right'],
    ['right', 'left'],
  ]) {
    const steps = [one, 's: far over', '+s', other].map(record);
    assert.deepEqual(unheld(resolveSteps(over, { steps }), over), [[], [{ id: 'over', to: 0 }], [], []]);
  }
  // With a tile under its other end that floats in the air itself, only the brick counts.
  const loose = over.map((b) => (b.id === 'right' ? piece('right', 't11', 1, 2, 0) : b)),
    steps = ['s: far over', '+s', 'right', 'left'].map(record);
  assert.deepEqual(unheld(resolveSteps(loose, { steps }), loose), [
    [{ id: 'over', to: 3 }],
    [{ id: 'over', to: 3 }],
    [],
    [],
  ]);
});

test('a piece that nothing holds in the finished build is nobody’s mistake', () => {
  const bricks = [...STAIR, piece('cloud', 'b22', 6, 9, 6), piece('bird', 'p11', 6, 12, 6)],
    list = resolveSteps(bricks, { steps: [{ ids: ['bird'] }, { ids: ['cap'] }, { ids: ['cloud'] }] });
  assert.deepEqual(names(unheld(list, bricks)), [[], ['cap'], [], [], []]);
  // The automatic order puts nothing before what holds it.
  for (const build of [bricks, starter('studio').bricks, starter('tower').bricks])
    assert.deepEqual(unheld(resolveSteps(build), build).flat(), []);
  assert.deepEqual(unheld([], []), []);
  // A list from before the pieces were deleted.
  assert.deepEqual(unheld(list, STAIR), [[], [{ id: 'cap', to: 4 }], [], [], []]);
});

test('what is named is what hangs in the air when each step is tried, and going where it says puts it right', (t) => {
  const seen = { pieces: 0, joins: 0, earlier: 0, later: 0, last: 0, own: 0 };
  for (let seed = 1; seed <= 1200 * RUNS; seed++) {
    const rng = dice(seed),
      // With some pieces taken out from under them, others hang from the ones above or float.
      gone = rng.pick([0, 0.1, 0.3]),
      apart = dropped(rng, 1 + rng.int(18), 'p').filter(() => !rng.chance(gone)),
      // A file may hold pieces in the same place.
      twice = rng.pick([0, 0, 0.3]),
      bricks = apart.map((b) => (rng.chance(twice) ? { ...rng.pick(apart), id: b.id } : b)),
      list = resolveSteps(bricks, plan(rng, bricks)),
      found = unheld(list, bricks);
    assert.deepEqual(
      names(found),
      list.map((_, i) => tried(list, bricks, i)),
      `seed ${seed}`,
    );
    assert.deepEqual(unheld(resolveSteps(bricks), bricks).flat(), [], `seed ${seed}: the automatic order`);
    found.forEach((step, i) => {
      const { attach, sub } = list[i];
      for (const { id, to } of step) {
        const where = `seed ${seed}, ${id} of step ${i + 1} to ${to + 1}`,
          // Puts the piece at a place, or the join it comes with, and says whether something holds it then.
          right = (place) => {
            const op = attach
                ? { op: 'order', step: i, to: place }
                : place < list.length
                  ? { op: 'move', ids: [id], to: place }
                  : { op: 'split', ids: [id], before: place },
              { list: next, error } = edit(list, op, bricks, where);
            if (error) return error;
            const now = next.findIndex((s) => (attach ? s.attach === attach : s.ids.includes(id)));
            return !tried(next, bricks, now).includes(id);
          };
        assert.equal(right(to), true, where);
        // No place before that one does it with the piece built as part of the same thing.
        const own = list[to]?.sub ?? null;
        if (rng.chance(0.3))
          for (let k = 0; k < to; k++)
            if (k !== i && (attach || (list[k].sub === own && !list[k].attach)))
              assert.notEqual(right(k), true, `${where}, but already at ${k + 1}`);
        seen[attach ? 'joins' : 'pieces']++;
        seen[to === list.length ? 'last' : to < i ? 'earlier' : 'later']++;
        if (sub && own === sub) seen.own++;
      }
    });
  }
  t.diagnostic(
    Object.entries(seen)
      .map(([what, n]) => `${what}: ${n}`)
      .join('; '),
  );
  for (const [what, n] of Object.entries(seen)) assert.ok(n >= (what === 'own' ? 25 : 50) * RUNS, `${what}: ${n}`);
});

// How the work on stored steps grows with the build, counted and not timed, in the way of tests/steps-growth.test.js:
// each time a field of a piece is read, by anything, and the length of a list each time one of the array methods that
// can go through it is called on it. A loop over a list and a spread are such calls too, through its iterator. What is
// not seen is a loop that counts places and never looks at a piece.
const QUICK = ['constructor', 'push', 'pop', 'at'],
  METHODS = Reflect.ownKeys(Array.prototype).filter(
    (k) => !QUICK.includes(k) && typeof Array.prototype[k] === 'function',
  );
function effort(bricks, work) {
  let count = 0;
  const get = (b, field) => {
      count++;
      return b[field];
    },
    watched = bricks.map((b) => new Proxy(b, { get })),
    kept = METHODS.map((k) => Object.getOwnPropertyDescriptor(Array.prototype, k));
  METHODS.forEach((k, i) => {
    const method = kept[i].value;
    Object.defineProperty(Array.prototype, k, {
      ...kept[i],
      value(...args) {
        count += this.length;
        return Reflect.apply(method, this, args);
      },
    });
  });
  try {
    work(watched);
  } finally {
    for (let i = 0; i < METHODS.length; i++) Object.defineProperty(Array.prototype, METHODS[i], kept[i]);
  }
  return count;
}
// Stacks of four bricks, a stud apart, stored from the ground up in steps of five pieces.
const stacks = (n) =>
  Array.from({ length: n }, (_, i) => {
    const stack = i % (n / 4);
    return piece(`p${i}`, 'b22', 3 * Math.floor(stack / 8) - 16, 3 * Math.floor(i / (n / 4)), 3 * (stack % 8) - 16);
  });
const inFives = (bricks) => ({
  steps: Array.from({ length: bricks.length / 5 }, (_, i) => ({
    ids: bricks.slice(5 * i, 5 * i + 5).map((b) => b.id),
  })),
});
const SIZES = [1000, 2000, 4000];
const counts = (what) => SIZES.map((n) => what(stacks(n)));
function doubles(t, name, found) {
  t.diagnostic(`${name}, for each piece: ${found.map((c, i) => (c / SIZES[i]).toFixed(1)).join(', ')}`);
  for (let i = 1; i < found.length; i++)
    assert.ok(found[i] < 2.3 * found[i - 1], `${name}: ${found[i - 1]} at ${SIZES[i - 1]} became ${found[i]}`);
}

test('doubling a build with stored steps does not much more than double the work of anything done with them', (t) => {
  const stored = (work) =>
    counts((bricks) => {
      const plan = inFives(bricks),
        list = resolveSteps(bricks, plan);
      assert.equal(list.length, bricks.length / 5);
      return effort(bricks, (watched) => work(watched, list, plan));
    });
  doubles(
    t,
    'resolve',
    stored((bricks, list, plan) => resolveSteps(bricks, plan)),
  );
  doubles(
    t,
    'show',
    stored((bricks, list) => shownAt(list, list.length - 1)),
  );
  doubles(
    t,
    'plan',
    stored((bricks, list) => planOf(list)),
  );
  doubles(
    t,
    'what hangs in the air',
    stored((bricks, list) => unheld(list, bricks)),
  );
  const half = (list) => list.slice(0, list.length / 2).flatMap((s) => s.ids);
  for (const [name, op] of [
    ['move', (list) => ({ op: 'move', ids: half(list), to: list.length - 1 })],
    ['split', (list) => ({ op: 'split', ids: half(list), before: list.length })],
    ['join', (list) => ({ op: 'join', step: list.length - 1 })],
    ['order', (list) => ({ op: 'order', step: list.length - 1, to: 0 })],
    ['replace', (list) => ({ op: 'replace', steps: planOf(list).steps })],
  ])
    doubles(
      t,
      name,
      stored((bricks, list) => {
        const { error } = editSteps(list, bricks, op(list));
        assert.equal(error, undefined);
      }),
    );
  // With half of the pieces in no step the automatic order has to be worked out for them.
  doubles(
    t,
    'resolve with half of it stored',
    counts((bricks) => {
      const plan = { steps: inFives(bricks).steps.slice(0, bricks.length / 10) };
      return effort(bricks, (watched) => resolveSteps(watched, plan));
    }),
  );
});

test('a piece that sits on one that is held costs a quick look, and not a search for all that could hold it', (t) => {
  const [n] = SIZES,
    bricks = stacks(n),
    list = resolveSteps(bricks, inFives(bricks)),
    quick = effort(bricks, (watched) => unheld(list, watched)),
    // The same steps in the other order: nearly every piece comes before what it sits on and has to be searched for.
    back = resolveSteps(bricks, { steps: inFives(bricks).steps.reverse() }),
    slow = effort(bricks, (watched) => unheld(back, watched));
  t.diagnostic(`for each piece: ${(quick / n).toFixed(1)} from the ground up, ${(slow / n).toFixed(1)} from the top`);
  assert.ok(quick < slow / 2, `${quick} and ${slow}`);
});

test('pieces that wait for many others in one spot are listed once for each, however many wait', (t) => {
  // Half of the pieces are on the ground in one place, half of them on those in one place, and the upper ones come
  // first. Each of those waits for each of the lower ones, so what there is to list grows four times for each doubling.
  const sizes = [50, 100, 200],
    found = sizes.map((half) => {
      const bricks = Array.from({ length: 2 * half }, (_, i) => piece(`p${i}`, 'b11', 0, i < half ? 3 : 0, 0)),
        list = resolveSteps(bricks, inFives(bricks));
      return effort(bricks, (watched) => unheld(list, watched));
    });
  t.diagnostic(`by pieces: ${sizes.map((half, i) => `${2 * half}: ${found[i]}`).join(', ')}`);
  for (let i = 1; i < found.length; i++) assert.ok(found[i] < 5 * found[i - 1], `${found[i - 1]} became ${found[i]}`);
});
