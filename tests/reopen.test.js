// A build that the studio has written can always be opened again, also where a piece fell until its side studs pressed on
// another. Placing a piece like that by hand is refused as it always was.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Model, SIDE_CLASH, UNHELD, validateProject } from '../dist/src/model.js';
import { diagnose } from '../dist/src/check.js';
import { random as rng } from './identical/random.js';

const at = (part, x, y, z, r = 0) => ({ part, x, y, z, r, color: '#f4c747' });
// A plain brick, and beside it one with a side stud that fell from three plates up as its support was taken away.
function fallen(gravity = true) {
  const model = new Model({ gravity });
  for (const b of [at('b11', 0, 0, 0), at('b11', 1, 0, 0), at('l11r', 1, 3, 0)]) assert.equal(model.add(b), null);
  const [wall, post, piece] = model.bricks.map((b) => b.id);
  model.remove(post);
  return { model, wall, piece };
}
const spots = (model) => model.bricks.map((b) => [b.part, b.x, b.y, b.z, b.r].join(' '));
const opens = (model) => validateProject(JSON.parse(JSON.stringify(model.serialize())), { gravity: model.gravity });

test('what a fall leaves opens again as it was saved', () => {
  const { model } = fallen();
  assert.deepEqual(spots(model), ['b11 0 0 0 0', 'l11r 1 0 0 0']);
  assert.deepEqual(opens(model).bricks, model.bricks);
});

for (const gravity of [true, false])
  test(`a pressed piece is painted, grouped and copied into its place again, gravity ${gravity ? 'on' : 'off'}`, () => {
    const { model, piece } = fallen();
    model.gravity = gravity;
    assert.equal(model.update(piece, { color: '#ef6454' }), null);
    assert.equal(model.batch({ update: [{ id: piece, patch: { color: '#f4c747' } }] }), null);
    model.undo();
    model.redo();
    assert.deepEqual(opens(model).bricks, model.bricks);
  });

test('a pressed pair moves together, and a piece that leaves is judged where it comes to stand', () => {
  const { model, wall, piece } = fallen(),
    move = (ids, dx) =>
      model.batch({ update: ids.map((id) => ({ id, patch: { x: model.bricks.find((b) => b.id === id).x + dx } })) });
  assert.equal(move([wall, piece], 4), null);
  assert.deepEqual(spots(model), ['b11 4 0 0 0', 'l11r 5 0 0 0']);
  assert.equal(move([piece], 1), null);
  assert.equal(move([piece], -1), SIDE_CLASH, 'back where it was pressed');
  assert.equal(model.update(piece, { x: 5 }), SIDE_CLASH);
  assert.equal(model.update(piece, { x: 5, r: 2 }), null, 'with its stud on the far side');
});

test('turning the piece, or changing the part, where it is pressed is judged like any other', () => {
  const { model, piece } = fallen();
  assert.equal(model.update(piece, { part: 'l11g' }), SIDE_CLASH);
  assert.equal(model.batch({ update: [{ id: piece, patch: { part: 'l11g' } }] }), SIDE_CLASH);
  assert.equal(model.update(piece, { r: 1 }), null);
});

test('placing a piece so by hand is refused as it was, and so is a pressed piece that nothing holds', () => {
  const model = new Model({ gravity: false });
  model.add(at('b11', 0, 0, 0));
  assert.equal(model.add(at('l11r', 1, 0, 0)), SIDE_CLASH);
  assert.equal(model.check({ add: [at('l11r', 1, 0, 0)] }), SIDE_CLASH);
  // Pressed in the air with gravity off, then gravity on: painting it says what it says of any piece in the air.
  const file = {
      ...model.serialize(),
      bricks: [at('b11', 0, 3, 0), at('l11r', 1, 3, 0)].map((b, i) => ({ ...b, id: 'p' + i })),
    },
    loose = new Model({ gravity: false });
  loose.replace(file);
  loose.gravity = true;
  assert.equal(loose.update('p1', { color: '#ef6454' }), UNHELD);
});

test('a file with two pieces in one space is refused also where a side stud presses on a third', () => {
  const { model } = fallen(),
    doc = model.serialize();
  doc.bricks = [...doc.bricks, { ...at('b11', 1, 0, 0), id: 'twice' }];
  assert.throws(() => validateProject(doc), /Space is occupied/);
});

test('Check names the pieces that are pressed, and says nothing of a stud in a hole', () => {
  const { model, wall, piece } = fallen(),
    found = diagnose(model.bricks).filter((f) => f.code === 'pressed');
  assert.equal(found.length, 1);
  assert.deepEqual([found[0].severity, new Set(found[0].ids)], ['error', new Set([piece])]);
  assert.equal(found[0].message, '1 piece pressed onto side studs');
  assert.ok(!found[0].ids.includes(wall));
});

test('of two pieces with side studs Check names the one whose studs press', () => {
  const pressed = (...bricks) =>
    diagnose(bricks.map((b, i) => ({ ...b, id: 'ab'[i] })))
      .filter((f) => f.code === 'pressed')
      .flatMap((f) => f.ids);
  // The studs of n11o are on two sides facing away from each other, and a quarter turn takes them off this neighbour.
  assert.deepEqual(pressed(at('n11o', 0, 0, 0), at('n11o', 1, 0, 0, 1)), ['a']);
  assert.deepEqual(pressed(at('n11o', 0, 0, 0, 1), at('n11o', 1, 0, 0)), ['b']);
  assert.deepEqual(pressed(at('n11o', 0, 0, 0), at('n11o', 1, 0, 0)), ['a', 'b']);
  assert.deepEqual(pressed(at('n11o', 0, 0, 0), at('h11o', 1, 0, 0)), []);
});

test('whatever is built and taken away with gravity on, the file opens and every piece can be painted', () => {
  let pressed = 0;
  for (let seed = 1; seed <= 300; seed++) {
    const random = rng(seed),
      model = new Model({ gravity: true });
    for (let i = 0; i < 90; i++) {
      const top = model.bricks.length ? random.pick(model.bricks) : null;
      if (i % 4 === 3 && top) model.remove(top.id);
      else
        model.add(
          at(
            random.pick(['b11', 'b12', 'l11r', 'n11o', 'h12o', '']),
            random.int(4),
            top && random.int(3) ? top.y + (top.part === '' ? 1 : 3) : 0,
            random.int(4),
            random.int(4),
          ),
        );
    }
    assert.deepEqual(opens(model).bricks, model.bricks, `seed ${seed}`);
    pressed += diagnose(model.bricks).some((f) => f.code === 'pressed');
    for (const b of model.bricks) assert.equal(model.update(b.id, { color: '#ef6454' }), null, `seed ${seed}`);
  }
  assert.ok(pressed >= 5, `${pressed} builds had a pressed piece`);
});
