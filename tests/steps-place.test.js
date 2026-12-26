// Where the Steps view stays when its list becomes another, and what Earlier and Later mean for what is picked.
import test from 'node:test';
import assert from 'node:assert/strict';
import { besideOrder, editSteps, placeOf, resolveSteps, shift } from '../dist/src/step-plan.js';

// One brick for each letter, side by side on the plate, so that any order can be built.
const row = (letters) =>
  [...letters].map((id, i) => ({ id, part: 'b11', x: i - 10, y: 0, z: 0, r: 0, color: '#f4c747' }));
// 'ab c' is a step with a and b and a step with c. A step in brackets is of the sub-build w, and '+' is its join.
const steps = (text) =>
  text
    .split(' ')
    .map((s) =>
      s === '+' ? { attach: 'w' } : s[0] === '(' ? { ids: [...s.slice(1, -1)], sub: 'w' } : { ids: [...s] },
    );
const read = (text) => {
  const bricks = row([...text.matchAll(/[a-z]/g)].map(([id]) => id).sort());
  return { bricks, list: resolveSteps(bricks, { steps: steps(text) }) };
};
const said = (list) => list.map((s) => (s.attach ? '+' : s.sub ? `(${s.ids.join('')})` : s.ids.join(''))).join(' ');

test('the view stays with the step that has most of its pieces, and the nearest of two that have as many', () => {
  const step = read('a bcd e').list[1];
  for (const [text, place] of [
    ['bcd a e', 0],
    ['a e bcd', 2],
    ['a b cd e', 2],
    ['ab c d e', 1],
    ['abcde', 0],
  ])
    assert.equal(placeOf(read(text).list, step, 1), place, text);
});
test('where nothing is left of the step it holds to the end of the list', () => {
  const { list } = read('a b c d');
  assert.equal(placeOf(read('a b').list, list[3], 3), 1);
  assert.equal(placeOf(read('a b').list, list[2], 2), 1);
  assert.equal(placeOf(read('a b d').list, list[2], 2), 2);
});
test('a join is found again as a join, and never taken for a step of its sub-build', () => {
  const { list } = read('a (b) (c) + d');
  assert.equal(placeOf(read('a d (b) (c) +').list, list[3], 3), 4);
  assert.equal(placeOf(read('(b) (c) + a d').list, list[1], 1), 0);
});

// What Earlier (-1) or Later (1) makes of an order, or why it does nothing.
function pressed(text, picked, i, way) {
  const { bricks, list } = read(text),
    op = shift(list, [...picked], i, way);
  if (op.error) return op.error;
  const done = editSteps(list, bricks, op);
  return done.error ?? said(resolveSteps(bricks, done.instructions));
}
test('with nothing picked Earlier and Later move the step', () => {
  assert.equal(pressed('a b c', '', 1, -1), 'b a c');
  assert.equal(pressed('a b c', '', 1, 1), 'a c b');
  assert.match(pressed('a b c', '', 0, -1), /first/);
  assert.match(pressed('a b c', '', 2, 1), /last/);
});
test('picked pieces go to the step before or after, wherever the view is', () => {
  assert.equal(pressed('a bc d', 'c', 1, -1), 'ac b d');
  assert.equal(pressed('a bc d', 'c', 0, 1), 'a b dc');
  assert.equal(pressed('a bc de f', 'be', 3, 1), 'a c d fbe');
  assert.match(pressed('ab c', 'a', 0, -1), /no earlier step/);
  assert.match(pressed('a bc', 'c', 1, 1), /no later step/);
});
test('all pieces of a step are the step, so Earlier and Later take each other back', () => {
  assert.equal(pressed('a b c', 'b', 1, -1), 'b a c');
  assert.equal(pressed('b a c', 'b', 0, 1), 'a b c');
});
test('picked pieces pass a join and the steps of another sub-build, and stay what they are part of', () => {
  assert.equal(pressed('a (b) + cd', 'd', 3, -1), 'ad (b) + c');
  assert.equal(pressed('ae (b) + cd', 'e', 0, 1), 'a (b) + cde');
  assert.equal(pressed('a (bf) c (d) +', 'f', 1, 1), 'a (b) c (df) +');
  assert.match(pressed('a (bf) + c', 'f', 1, 1), /no later step/);
  assert.match(pressed('af (be) + c', 'ae', 0, 1), /different/);
});
test('a step of a sub-build does not pass its join, and the join does not pass its steps', () => {
  assert.match(pressed('a (b) + c', '', 1, 1), /finished before/);
  assert.match(pressed('a (b) + c', '', 2, -1), /finished before/);
  assert.equal(pressed('a (b) + c', '', 2, 1), 'a (b) c +');
});
test('nothing it is given is changed, and pieces that are gone are not counted', () => {
  const { list } = read('a bc d'),
    before = JSON.stringify(list);
  assert.deepEqual(shift(list, ['c', 'gone'], 1, -1), { op: 'move', ids: ['c'], to: 0 });
  assert.deepEqual(shift(list, ['gone'], 1, -1), { op: 'order', step: 1, to: 0 });
  assert.equal(JSON.stringify(list), before);
});

test('a reset is told apart by what goes with the order', () => {
  const view = { position: [10, 10, 10], target: [0, 0, 0] },
    none = { notes: 0, views: 0, sub_builds: 0, other: 0 };
  assert.deepEqual(besideOrder(null), none);
  assert.deepEqual(besideOrder({ steps: steps('c ab') }), none);
  assert.deepEqual(
    besideOrder({
      steps: [
        { ids: ['a'], sub: 'w', note: 'One', at: 'a' },
        { ids: ['b'], sub: 'w', camera: view },
        { turn: 'over' },
        { attach: 'w', name: 'Wing', note: 'Two' },
        { ids: ['c'], sub: 'v', note: '', camera: 'top', glue: true },
      ],
      paper: 'A5',
    }),
    { notes: 2, views: 1, sub_builds: 2, other: 3 },
  );
});
