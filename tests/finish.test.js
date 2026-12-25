// A piece may be transparent or metallic. Everything that copies, counts or compares pieces knows it, a build in which none
// is reads as it always has, and a file that says something else under "finish" keeps it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { COLORS, FOREIGN_FINISH, LOCKED, Model, finishOf, validateProject } from '../dist/src/model.js';
import {
  arrayed,
  circled,
  fresh,
  mirrored,
  moved,
  replacedPart,
  recoloured,
  rotated,
  symmetric,
} from '../dist/src/cad.js';
import { partsCsv, partsList } from '../dist/src/bom.js';
import { buildSteps, tally } from '../dist/src/steps.js';

const RED = COLORS[0][1],
  NAME = COLORS[0][0],
  BLUE = COLORS[1][1];
const piece = (id, x, more = {}) => ({ id, part: 'b22', x, y: 0, z: 0, r: 0, color: RED, ...more });
const file = (bricks, more = {}) => ({ format: 'bricklab', version: 1, name: 'Finish', bricks, ...more });
const open = (doc, options) => {
  const m = new Model(options);
  m.replace(structuredClone(doc));
  return m;
};
const text = (m) => JSON.stringify(m.serialize());
function refused(m, edit, why) {
  const before = [text(m), m.revision, m.past.length, m.future.length];
  assert.equal(edit(), why);
  assert.deepEqual([text(m), m.revision, m.past.length, m.future.length], before);
}

test('a finish is set and taken off by one undo step, solid is no field, and the version stays', () => {
  const m = open(file([piece('a', 0), piece('b', 4)])),
    before = text(m);
  for (const finish of ['transparent', 'metallic']) {
    assert.equal(m.update('a', { finish }), null);
    assert.equal(m.undoLabel, 'Change the finish of Brick 2 × 2');
    assert.deepEqual(m.serialize(), file([piece('a', 0, { finish }), piece('b', 4)]));
    assert.equal(finishOf(m.piece('a')), finish);
  }
  assert.equal(m.past.length, 3);
  assert.equal(m.update('a', { finish: 'metallic' }), null);
  assert.equal(m.past.length, 3);
  assert.equal(m.update('a', { finish: 'solid' }), null);
  assert.equal(text(m), before);
  const at = m.piece('a');
  for (const finish of ['solid', undefined]) assert.equal(m.update('a', { finish }), null);
  assert.equal(m.piece('a'), at);
  assert.equal(m.past.length, 4);
  m.undo();
  assert.equal(m.piece('a').finish, 'metallic');
  m.redo();
  assert.equal(text(m), before);
});

test('an edit stores no finish that is none, and a locked piece keeps the one it has', () => {
  const m = open(file([piece('a', 0), piece('b', 4, { locked: true, finish: 'metallic' })]));
  for (const finish of ['chrome', null, 1, true, 'Transparent', '', ['metallic']]) {
    refused(m, () => m.update('a', { finish }), 'Invalid brick');
    refused(m, () => m.check({ update: [{ id: 'a', patch: { finish } }] }), 'Invalid brick');
    refused(m, () => m.batch({ add: [piece('n', 9, { finish })] }), 'Invalid brick');
    refused(m, () => m.add(piece('n', 9, { finish })), 'Invalid brick');
  }
  refused(m, () => m.update('b', { finish: 'solid' }), LOCKED);
  assert.equal(m.add(piece('n', 9, { finish: 'solid' })), null);
  assert.equal(m.addMany([piece('n', 12, { finish: 'solid' }), piece('n', 12, { z: 4, finish: 'transparent' })]), null);
  assert.deepEqual(
    m.bricks.map((b) => b.finish),
    [undefined, 'metallic', undefined, undefined, 'transparent'],
  );
  assert.equal(m.bricks.filter((b) => 'finish' in b).length, 2);
});

test('what a file says under "finish" that is no finish is carried, reads as solid and is not written over', () => {
  for (const finish of ['chrome', 7, null, { name: 'chrome' }]) {
    const doc = file([piece('a', 0, { finish }), piece('b', 4)]),
      m = open(doc);
    assert.equal(text(m), JSON.stringify(doc));
    assert.equal(finishOf(m.piece('a')), undefined);
    for (const value of ['metallic', 'solid']) refused(m, () => m.update('a', { finish: value }), FOREIGN_FINISH);
    assert.equal(m.update('a', { x: 1, color: BLUE }), null);
    assert.equal(m.batch({ update: [{ id: 'a', patch: { r: 1 } }] }), null);
    assert.deepEqual(m.serialize().bricks[0], piece('a', 1, { finish, color: BLUE, r: 1 }));
    // Its copies are what it is drawn as, and it is counted so.
    assert.ok(!('finish' in fresh(m.piece('a'))));
    m.update('a', { color: RED });
    assert.deepEqual(partsList(m.bricks), partsList([piece('a', 0), piece('b', 4)]));
    assert.deepEqual(tally(m.bricks), [{ part: 'b22', color: RED, qty: 2 }]);
  }
  // "solid" in a file says what no field says. It stays as it is there, and the finish can be changed.
  const doc = file([piece('a', 0, { finish: 'solid' })]),
    m = open(doc);
  assert.equal(m.update('a', { finish: 'solid' }), null);
  assert.equal(text(m), JSON.stringify(doc));
  assert.equal(m.update('a', { finish: 'metallic' }), null);
  assert.equal(m.piece('a').finish, 'metallic');
});

test('a finish goes along with everything that moves or copies a piece', () => {
  const m = open(file([piece('a', 2, { finish: 'transparent' }), piece('b', 6, { part: 's12', finish: 'metallic' })])),
    finishes = () => m.bricks.map((b) => b.finish),
    both = ['transparent', 'metallic'];
  for (const [what, list] of Object.entries({
    moved: moved(m.bricks, { x: 1 }),
    rotated: rotated(m.bricks),
    mirrored: mirrored(m.bricks, 'x'),
    replaced: replacedPart(m.bricks, 'p22'),
    recoloured: recoloured(m.bricks, BLUE),
  })) {
    assert.equal(m.batch({ update: list }, what), null, what);
    assert.deepEqual(finishes(), both, what);
    m.undo();
  }
  for (const [what, add] of Object.entries({
    arrayed: arrayed(m.bricks, 3, { z: 4 }),
    circled: circled(m.bricks, 4, { x: 0, z: 0 }),
  })) {
    assert.equal(m.addMany(add), null, what);
    assert.deepEqual(new Set(finishes().slice(2)), new Set(both), what);
    assert.equal(m.bricks.filter((b) => b.finish === 'metallic').length, m.bricks.length / 2);
    m.undo();
  }
  // The other half of an edit with symmetry on, for a new piece and for one that is there.
  const sym = { axis: 'x', at: 0 },
    add = { add: [piece('n', 10, { finish: 'metallic' })] };
  assert.equal(m.batch(symmetric(m.bricks, add, sym).ops), null);
  assert.deepEqual(finishes().slice(2), ['metallic', 'metallic']);
  const { ops } = symmetric(m.bricks, { update: [{ id: m.lastAdded[0], patch: { finish: 'solid' } }] }, sym);
  assert.equal(ops.update.length, 2);
  assert.equal(m.batch(ops), null);
  assert.deepEqual(finishes(), both.concat(undefined, undefined));
  // Groups, a fall, and a file.
  assert.equal(m.group(['a', 'b']), null);
  assert.equal(m.ungroup(m.assemblies[0].id), null);
  assert.equal(m.update('a', { y: 9 }), null);
  m.setGravity(true);
  assert.equal(m.piece('a').y, 0);
  assert.deepEqual(finishes().slice(0, 2), both);
  assert.deepEqual(validateProject(m.serialize()).bricks, m.bricks);
});

test('the copies of a pattern take the finish of their source, and lose it with the source', () => {
  const m = open(file([piece('a', 0)]));
  m.addPattern({ sources: ['a'], count: 3, x: 3, y: 0, z: 0 });
  const plain = text(m),
    finishes = () => m.bricks.map((b) => b.finish);
  assert.equal(m.update('a', { finish: 'transparent' }), null);
  assert.deepEqual(finishes(), Array(3).fill('transparent'));
  assert.equal(m.editPattern(m.features[0].id, { count: '4' }), null);
  assert.deepEqual(finishes(), Array(4).fill('transparent'));
  assert.equal(m.update('a', { finish: 'metallic' }), null);
  assert.deepEqual(finishes(), Array(4).fill('metallic'));
  assert.equal(m.update('a', { finish: 'solid' }), null);
  assert.deepEqual(finishes(), Array(4).fill(undefined));
  assert.equal(m.editPattern(m.features[0].id, { count: '3' }), null);
  assert.equal(text(m), plain);
  // Copies that did not change stay the objects they are.
  m.update('a', { finish: 'metallic' });
  const copies = m.bricks.slice(1);
  m.add(piece('n', 0, { z: 8 }));
  assert.ok(copies.every((b, i) => b === m.bricks[i + 1]));
  m.dissolvePattern(m.features[0].id);
  assert.deepEqual(finishes(), ['metallic', 'metallic', 'metallic', undefined]);
});

test('a finish nobody knows on a copy outlasts edits of the pattern, and one on its source is not handed on', () => {
  const row = { id: 'f', name: 'Row', sources: ['a'], count: '3', x: '3', y: '0', z: '0' },
    copy = (i, more) => piece(`f/${i}/0`, 3 * i, { feature: 'f', ...more }),
    doc = file([piece('a', 0), copy(1, { finish: 'chrome' }), copy(2)], { version: 2, features: [row] }),
    m = open(doc);
  assert.equal(text(m), JSON.stringify(doc));
  m.add(piece('n', 0, { z: 8 }));
  assert.equal(m.update('a', { finish: 'metallic' }), null);
  assert.deepEqual(
    m.bricks.slice(0, 3).map((b) => b.finish),
    ['metallic', 'chrome', 'metallic'],
  );
  m.update('a', { finish: 'solid' });
  assert.deepEqual(
    m.bricks.slice(0, 3).map((b) => b.finish),
    [undefined, 'chrome', undefined],
  );
  const odd = open(file([piece('a', 0, { finish: 'chrome' })]));
  odd.addPattern({ sources: ['a'], count: 2, x: 3, y: 0, z: 0 });
  assert.deepEqual(
    odd.bricks.map((b) => b.finish),
    ['chrome', undefined],
  );
});

test('the parts list counts a clear piece apart from a solid one, and says so only where there is one', () => {
  const solid = [piece('a', 0), piece('b', 3), piece('c', 6, { color: BLUE })],
    list = partsList([...solid, piece('d', 9, { finish: 'transparent' }), piece('e', 12, { finish: 'metallic' })]);
  assert.deepEqual(
    list.rows.map((r) => [r.colour, r.hex, r.finish, r.qty]),
    [
      [NAME, RED, undefined, 2],
      ...[
        [COLORS[1][0], BLUE, undefined, 1],
        [NAME + ', metallic', RED, 'metallic', 1],
        [NAME + ', transparent', RED, 'transparent', 1],
      ].sort((a, b) => a[1].localeCompare(b[1])),
    ],
  );
  assert.deepEqual([list.total, list.unique], [5, 1]);
  assert.deepEqual(
    list.colours.map((c) => [c.colour, c.finish, c.qty]).sort(),
    list.rows.map((c) => [c.colour, c.finish, c.qty]).sort(),
  );
  assert.ok(partsList(solid).rows.every((r) => !('finish' in r)));
  assert.ok(partsList(solid).colours.every((r) => !('finish' in r)));
  // The same list whatever order the pieces come in.
  const mixed = ['transparent', undefined, 'metallic'].map((finish, i) => piece(`${i}`, 3 * i, { finish }));
  assert.deepEqual(partsList(mixed), partsList([...mixed].reverse()));
  assert.equal(
    partsCsv([piece('a', 0, { finish: 'transparent' })]),
    `part,name,colour,hex,quantity\r\nb22,Brick 2 × 2,"${NAME}, transparent",${RED},1\r\n`,
  );
});

test('the steps put pieces of one finish together and count them apart', () => {
  const look = ['transparent', undefined, 'metallic', undefined, 'transparent', undefined, 'metallic', undefined],
    bricks = look.map((finish, i) => piece(`p${i}`, 2 * i - 8, finish && { finish })),
    steps = buildSteps(bricks, { perStep: 4 });
  assert.deepEqual(
    steps.map((s) => s.parts),
    [
      [{ part: 'b22', color: RED, qty: 4 }],
      [
        { part: 'b22', color: RED, finish: 'metallic', qty: 2 },
        { part: 'b22', color: RED, finish: 'transparent', qty: 2 },
      ],
    ],
  );
  for (const s of steps) assert.deepEqual(tally(s.ids.map((id) => bricks.find((b) => b.id === id))), s.parts);
  const bare = buildSteps(bricks.map(({ finish, ...b }) => b));
  assert.ok(bare.every((s) => s.parts.every((p) => !('finish' in p))));
  // One a file has under the name that is no finish makes no difference to the steps.
  assert.deepEqual(buildSteps(bricks.map((b) => ({ ...b, finish: 'chrome' }))), bare);
});
