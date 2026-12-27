// Which groups the copies of some pieces are in, with no renderer in it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { HINGE_VERSION, Model } from '../dist/src/model.js';
import { arrayed } from '../dist/src/cad.js';
import { bothSides, leading } from '../dist/src/symmetry.js';
import { copyGroups, copyInto, nextName, wholeGroups } from '../dist/src/copies.js';

const at = (id, x, assembly) => ({
  id,
  part: 'b22',
  x,
  y: 0,
  z: 0,
  r: 0,
  color: '#ef6454',
  ...(assembly && { assembly }),
});
// A plane with a wing in it, which has a flap in it, and a loose piece.
const doc = () => ({
  bricks: [at('body', -8, 'plane'), at('wing', -6, 'wing'), at('flap', -4, 'flap'), at('loose', 0)],
  assemblies: [
    { id: 'plane', name: 'Plane' },
    { id: 'wing', name: 'Wing', parent: 'plane', mark: 'kept' },
    { id: 'flap', name: 'Flap', parent: 'wing' },
  ],
});
const made = (d, ids, copy = 0) =>
  ids.map((id) => ({ id: `${id}/${copy}`, group: d.bricks.find((b) => b.id === id).assembly, copy }));
// The names from the group of a piece up to the top.
const way = (groups, id) => {
  const by = new Map(groups.map((g) => [g.id, g])),
    out = [];
  for (let g = by.get(id); g; g = by.get(g.parent)) out.push(g.name);
  return out;
};

test('a group is whole when every piece in it is there, however deep', () => {
  const d = doc();
  assert.deepEqual([...wholeGroups(d, ['body', 'wing', 'flap'])].sort(), ['flap', 'plane', 'wing']);
  assert.deepEqual([...wholeGroups(d, ['wing', 'flap', 'loose'])].sort(), ['flap', 'wing']);
  assert.deepEqual([...wholeGroups(d, ['body', 'wing'])], []);
  // One with nothing in it is no group to copy.
  assert.deepEqual([...wholeGroups({ ...d, assemblies: [...d.assemblies, { id: 'e', name: 'E' }] }, ['loose'])], []);
});

test('the copy of a group has the groups in it, with names of their own and what else a file says of them', () => {
  const d = doc(),
    ids = ['body', 'wing', 'flap', 'loose'],
    { assemblies, place } = copyGroups(d, wholeGroups(d, ids), made(d, ids));
  assert.deepEqual(way(assemblies, place.get('flap/0')), ['Flap 2', 'Wing 2', 'Plane 2']);
  assert.equal(place.has('loose/0'), false);
  assert.equal(assemblies.find((g) => g.name === 'Wing 2').mark, 'kept');
  assert.equal(new Set([...d.assemblies, ...assemblies].map((g) => g.id)).size, 6);
});

test('a group that is copied while a hinge is open is a group again, and one that cannot be is refused in words', () => {
  const color = '#ef6454',
    piece = (id, part, x, y, z, assembly) => ({ id, part, x, y, z, r: 0, color, ...(assembly && { assembly }) }),
    model = new Model({ gravity: true });
  model.replace({
    format: 'bricklab',
    version: HINGE_VERSION,
    name: 'Gate',
    bricks: [
      piece('base', 'b11', 0, 0, 0),
      piece('post', 'hp11', 0, 3, 0),
      piece('arm', 'ha14', 1, 3, 0, 'leaf'),
      piece('top', 'b11', 3, 6, 0, 'leaf'),
      piece('low', 'b11', 9, 0, 9, 'hut'),
      piece('roof', 'b11', 9, 3, 9, 'hut'),
    ],
    assemblies: [
      { id: 'leaf', name: 'Leaf' },
      { id: 'hut', name: 'Hut' },
    ],
    joints: [{ a: 'post', b: 'arm', angle: 900 }],
  });
  const copy = (ids, step) => {
    const list = ids.map((id) => model.piece(id)),
      add = arrayed(list, 2, step);
    return copyInto(model, { add }, 'Copy', { list, asked: add.length });
  };
  assert.equal(copy(['low', 'roof'], { x: 2 }), null);
  const [low, roof] = model.lastAdded.map((id) => model.piece(id));
  assert.equal(model.assemblies.find((a) => a.id === low.assembly)?.name, 'Hut 2');
  assert.equal(roof.assembly, low.assembly);
  assert.equal(model.joints[0].angle, 900);
  // The turned side with its post and base: the copy is a closed hinge.
  assert.equal(copy(['base', 'post', 'arm', 'top'], { z: 5 }), null);
  assert.equal(model.joints.length, 1);
  const arm = model.piece(model.lastAdded[2]);
  assert.equal(model.assemblies.find((a) => a.id === arm.assembly)?.name, 'Leaf 2');
  const before = [JSON.stringify(model.serialize()), model.past.length];
  assert.equal(copy(['low', 'roof'], { x: -8, z: -11 }), 'A turned hinge is in the way.');
  assert.deepEqual([JSON.stringify(model.serialize()), model.past.length], before);
});

test('a part of a group is copied loose, but for the whole groups in it', () => {
  const d = doc(),
    ids = ['body', 'flap'],
    { assemblies, place } = copyGroups(d, wholeGroups(d, ids), made(d, ids));
  assert.deepEqual(way(assemblies, place.get('flap/0')), ['Flap 2']);
  assert.equal(place.has('body/0'), false);
});

test('a name counts on from the one it has, past those that are taken, within 60 letters', () => {
  assert.equal(nextName('Wing', new Set(['Wing'])), 'Wing 2');
  assert.equal(nextName('Wing 2', new Set(['Wing', 'Wing 2', 'Wing 3'])), 'Wing 4');
  assert.equal(nextName('Group 1', new Set(['Group 1'])), 'Group 2');
  assert.equal(nextName('747', new Set(['747'])), '747 2');
  const long = nextName('w'.repeat(60), new Set());
  assert.equal([...long].length, 60);
  assert.ok(long.endsWith(' 2'));
});

for (const gravity of [false, true])
  test(`copies and their groups are one step of undo, gravity ${gravity ? 'on' : 'off'}`, () => {
    const model = new Model({ gravity });
    model.replace({ format: 'bricklab', version: 2, name: 'Copies', ...doc() });
    const steps = model.past.length,
      before = JSON.stringify(model.serialize()),
      list = model.bricks.filter((b) => b.assembly);
    let told = 0;
    model.onChange(() => told++);
    const copy = (add) => copyInto(model, { add }, 'Copy', { list, asked: add.length });
    assert.equal(copy(arrayed(list, 3, { y: 3 })), null);
    assert.deepEqual([told, model.past.length, model.undoLabel, model.fallen], [1, steps + 1, 'Copy', 0]);
    assert.equal(model.lastAdded.length, 6);
    assert.deepEqual(
      model.assemblies.map((g) => g.name),
      ['Plane', 'Wing', 'Flap', 'Plane 2', 'Wing 2', 'Flap 2', 'Plane 3', 'Wing 3', 'Flap 3'],
    );
    // What was made can be read again, and is all held where gravity is on.
    const after = JSON.stringify(model.serialize()),
      again = new Model({ gravity });
    again.replace(JSON.parse(after));
    assert.equal(JSON.stringify(again.serialize()), after);
    model.undo();
    assert.equal(JSON.stringify(model.serialize()), before);
    model.redo();
    assert.equal(JSON.stringify(model.serialize()), after);
    // One that is refused changes nothing.
    const { revision } = model;
    assert.equal(copy(arrayed(list, 2, {})), 'Space is occupied');
    assert.equal(model.revision, revision);
  });

// Six studs each side of the plane x = 0: a pair in one group with a loose end on the left, and a cart on the right.
const sides = () => ({
  bricks: [
    at('l', -4, 'both'),
    at('r', 2, 'both'),
    at('end', -8, 'both'),
    at('cart', 6, 'cart'),
    at('load', 10, 'cart'),
  ],
  assemblies: [
    { id: 'both', name: 'Both' },
    { id: 'cart', name: 'Cart' },
  ],
});
// Copies three plates up on both sides of the plane, as live symmetry does, and says who is in which group.
function mirroredCopy(ids) {
  const model = new Model({ gravity: false }),
    sym = { axis: 'x', at: 0 };
  model.replace({ format: 'bricklab', version: 2, name: 'Sides', ...sides() });
  const all = ids.map((id) => model.piece(id)),
    list = leading(model.bricks, all, sym),
    add = arrayed(list, 2, { y: 3 }),
    { ops } = bothSides(model.bricks, { add }, sym);
  assert.equal(copyInto(model, ops, 'Copy', { list, all, sym, asked: add.length }), null);
  return Object.fromEntries(
    model.assemblies.map((g) => [
      g.name,
      model.bricks
        .filter((b) => b.assembly === g.id)
        .map((b) => b.x)
        .sort((a, b) => a - b),
    ]),
  );
}
test('a group over the plane of symmetry is one group in the copy, its odd piece and the image of that included', () => {
  assert.deepEqual(mirroredCopy(['l', 'r', 'end']), {
    Both: [-8, -4, 2],
    Cart: [6, 10],
    'Both 2': [-8, -4, 2, 6],
  });
});
test('a group beside the plane of symmetry has a copy on each side', () => {
  assert.deepEqual(mirroredCopy(['cart', 'load']), {
    Both: [-8, -4, 2],
    Cart: [6, 10],
    'Cart 2': [6, 10],
    'Cart 3': [-12, -8],
  });
});
