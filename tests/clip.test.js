// Pieces that were copied, and where Paste puts them down, with no renderer in it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { LIMIT, Model } from '../dist/src/model.js';
import { NO_ROOM, clipOf, pasteAt, pasteInto } from '../dist/src/clip.js';

const at = (id, x, y = 0, z = 0, more = {}) => ({ id, part: 'b22', x, y, z, r: 0, color: '#ef6454', ...more });
const built = (bricks, { assemblies = [], plate = 32, gravity = false } = {}) => {
  const model = new Model({ gravity });
  model.restore({ ...model.snapshot(), bricks: bricks.map(Object.freeze), assemblies, plate });
  return model;
};
const paste = (model, clip) => {
  const { add, error } = pasteAt(model, clip, (ops) => model.check(ops));
  return error ?? pasteInto(model, clip, { add }, 'Paste');
};
const spots = (model) => model.lastAdded.map((id) => model.piece(id)).map((b) => [b.x, b.y, b.z]);

test('a copy goes to the nearest place that is free, and into the old one when that is', () => {
  const model = built([at('a', 0), at('b', 2)]),
    clip = clipOf(model, [model.piece('a')]);
  assert.equal(paste(model, clip), null);
  assert.deepEqual(spots(model), [[-2, 0, 0]]);
  model.batch({ remove: ['a'] });
  assert.equal(paste(model, clip), null);
  assert.deepEqual(spots(model), [[0, 0, 0]]);
});
test('pasting is one step of undo, and the pieces keep their places to each other, colour and finish, but no lock', () => {
  const model = built([at('a', 0, 0, 0, { finish: 'metallic', locked: true }), at('b', 0, 3)]),
    clip = clipOf(model, [...model.bricks]);
  assert.equal(paste(model, clip), null);
  const [a, b] = model.lastAdded.map((id) => model.piece(id));
  assert.deepEqual([b.x - a.x, b.y - a.y, b.z - a.z], [0, 3, 0]);
  assert.equal(a.finish, 'metallic');
  assert.equal('locked' in a, false);
  model.undo();
  assert.equal(model.bricks.length, 2);
});
test('pieces go into another build, with the groups that were whole and their names', () => {
  const from = built([at('a', 0, 0, 0, { assembly: 'w' }), at('b', 2, 0, 0, { assembly: 'w' }), at('c', 6)], {
      assemblies: [{ id: 'w', name: 'Wing' }],
    }),
    clip = clipOf(from, [...from.bricks]);
  // The build they came from may change afterwards.
  from.batch({ remove: ['a', 'b', 'c'] });
  const other = built([]);
  assert.equal(paste(other, clip), null);
  assert.deepEqual(
    other.assemblies.map((g) => g.name),
    ['Wing'],
  );
  assert.equal(other.bricks.filter((b) => b.assembly === other.assemblies[0].id).length, 2);
  assert.equal(paste(other, clip), null);
  assert.deepEqual(
    other.assemblies.map((g) => g.name),
    ['Wing', 'Wing 2'],
  );
});
test('pieces from the edge of a large plate come onto a small one, and what is larger than it stays out', () => {
  const large = built([at('a', 30, 0, 30), at('b', -32, 0, 30)], { plate: 64 }),
    small = built([], { plate: 16 });
  assert.equal(paste(small, clipOf(large, [large.piece('a')])), null);
  assert.deepEqual(spots(small), [[6, 0, 6]]);
  const before = small.serialize();
  assert.equal(paste(small, clipOf(large, [...large.bricks])), NO_ROOM);
  assert.deepEqual(small.serialize(), before);
});
test('with gravity on a piece from up high comes down to the plate, and on a full plate it goes on top', () => {
  const model = built([at('a', 0), at('b', 0, 3)], { gravity: true });
  assert.equal(paste(model, clipOf(model, [model.piece('b')])), null);
  assert.equal(spots(model)[0][1], 0);
  const full = [];
  for (let x = -8; x < 8; x += 2) for (let z = -8; z < 8; z += 2) full.push(at(`${x},${z}`, x, 0, z));
  const packed = built(full, { plate: 16, gravity: true });
  assert.equal(paste(packed, clipOf(packed, [packed.piece('0,0')])), null);
  assert.deepEqual(spots(packed), [[0, 3, 0]]);
});
test('a full build says so', () => {
  const model = built(
    Array.from({ length: LIMIT }, (_, i) =>
      at(`${i}`, 2 * (i % 32) - 32, 3 * Math.floor(i / 1024), 2 * (Math.floor(i / 32) % 32) - 32),
    ),
    { plate: 64 },
  );
  assert.match(paste(model, clipOf(model, [model.bricks[0]])), /limit is reached/);
});
