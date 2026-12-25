// Saved views in the document: a list of its own, edited like any other part of a build, and carried whole where a file
// says something under the name that this studio cannot read.
import test from 'node:test';
import assert from 'node:assert/strict';
import { COLORS, FOREIGN_VIEWS, Model, VIEW_LIMIT, camerasProblem, validateProject } from '../dist/src/model.js';

const piece = { id: 'a', part: 'b22', x: 0, y: 0, z: 0, r: 0, color: COLORS[0][1] };
const file = (more = {}) => ({ format: 'bricklab', version: 1, name: 'Views', bricks: [piece], ...more });
const view = (id, more = {}) => ({ id, name: `View ${id}`, position: [34, 30, 42], target: [0, 2.2, 0], ...more });
const open = (doc) => {
  const m = new Model();
  m.replace(structuredClone(doc));
  return m;
};
const text = (m) => JSON.stringify(m.serialize());
function refused(m, cameras, why) {
  const before = [text(m), m.revision, m.past.length, m.future.length];
  assert.equal(m.check({ cameras }), why);
  assert.equal(m.batch({ cameras }, 'Save view'), why);
  assert.deepEqual([text(m), m.revision, m.past.length, m.future.length], before);
}
const TWO = [view('one'), view('two', { projection: 'orthographic', tag: { mine: [1] } })];

test('views are saved, renamed and deleted by one undo step each, and the file stays at version 1', () => {
  const m = open(file()),
    before = text(m);
  assert.deepEqual(m.cameras, []);
  const { id, ...unnamed } = view('one');
  assert.equal(m.check({ cameras: [unnamed] }), null);
  assert.equal(text(m), before);
  assert.equal(m.batch({ cameras: [unnamed] }, 'Save view'), null);
  assert.equal(m.undoLabel, 'Save view');
  assert.equal(m.past.length, 2);
  const [saved] = m.cameras;
  assert.equal(typeof saved.id, 'string');
  assert.deepEqual(m.serialize(), file({ cameras: [{ ...unnamed, id: saved.id }] }));
  assert.equal(m.batch({ cameras: [{ ...saved, name: 'Door' }] }, 'Rename view'), null);
  assert.equal(m.past.length, 3);
  // The same list again is no edit.
  assert.equal(m.batch({ cameras: m.cameras.map((c) => ({ ...c })) }, 'Rename view'), null);
  assert.equal(m.past.length, 3);
  assert.equal(m.batch({ cameras: [] }, 'Delete view'), null);
  assert.equal(text(m), before);
  m.undo();
  assert.equal(m.cameras[0].name, 'Door');
  m.go(-2);
  assert.equal(text(m), before);
  m.go(3);
  assert.equal(text(m), before);
  // An edit of the pieces leaves the views, and both go in one step when they are asked for together.
  assert.equal(m.batch({ cameras: TWO, update: [{ id: 'a', patch: { x: 3 } }] }), null);
  m.update('a', { x: 4 });
  assert.deepEqual(m.cameras, TWO);
  m.go(-2);
  assert.deepEqual([m.cameras, m.bricks[0].x], [[], 0]);
});

test('a build with views opens and saves back as it is, unknown keys and all, and shares nothing with the caller', () => {
  const doc = file({ cameras: TWO, zeta: 1 }),
    given = structuredClone(doc),
    m = new Model();
  m.replace(given);
  assert.equal(text(m), JSON.stringify(doc));
  given.cameras[1].tag.mine.push(2);
  given.cameras.pop();
  assert.equal(text(m), JSON.stringify(doc));
  const out = m.serialize();
  out.cameras[0].name = 'Mine';
  out.cameras.pop();
  assert.equal(text(m), JSON.stringify(doc));
  const list = structuredClone(TWO);
  m.batch({ cameras: list });
  list[1].tag.mine.push(3);
  list.pop();
  assert.deepEqual(m.serialize().cameras, TWO);
  assert.throws(() => m.cameras[1].tag.mine.push(1), TypeError);
  assert.ok(!('cameras' in validateProject(file())));
  assert.deepEqual(validateProject(doc).cameras, TWO);
});

test('what is wrong with a list is said, and an edit that hands one in changes nothing', () => {
  assert.equal(VIEW_LIMIT, 24);
  const many = (n) => Array.from({ length: n }, (_, i) => view(`v${i}`)),
    m = open(file({ cameras: TWO }));
  for (const [list, why] of [
    [{ 0: view('a') }, 'Invalid saved view list'],
    [null, 'Invalid saved view list'],
    ['views', 'Invalid saved view list'],
    [many(25), 'A build keeps up to 24 saved views'],
    [[null], 'Invalid saved view'],
    [['front'], 'Invalid saved view'],
    [[[1]], 'Invalid saved view'],
    [[view('')], 'Invalid or duplicate saved view ID'],
    [[view(5)], 'Invalid or duplicate saved view ID'],
    [[view('a'), view('a')], 'Invalid or duplicate saved view ID'],
    ...['', '  ', 'n'.repeat(61), 7, undefined].map((name) => [
      [view('a', { name })],
      'A saved view needs a name of up to 60 characters',
    ]),
    ...[[1, 2], [1, 2, '3'], [1, 2, NaN], [1, 2, Infinity], [1, 2, 1000.5], [1, 2, null], 'here', undefined].flatMap(
      (at) => ['position', 'target'].map((key) => [[view('a', { [key]: at })], 'A saved view has an invalid position']),
    ),
    [[view('a', { position: [0, 2.2, 0.001] })], 'A saved view has to look at something'],
    ...['fisheye', null, 1].map((projection) => [
      [view('a', { projection })],
      'A saved view has an unknown projection',
    ]),
  ]) {
    assert.equal(camerasProblem(list), why, JSON.stringify(list)?.slice(0, 90));
    refused(m, list, why);
  }
  for (const list of [
    [],
    many(24),
    TWO,
    [view('a', { name: 'n'.repeat(60), position: [1000, -1000, 0], projection: 'perspective' })],
  ])
    assert.equal(camerasProblem(list), null);
});

test('what a file says under "cameras" that cannot be read is kept whole, and saving a view in it is refused', () => {
  for (const cameras of [
    null,
    '',
    'front',
    { front: view('a') },
    Array.from({ length: 25 }, (_, i) => view(`v${i}`)),
    [view('a'), { id: 'b' }],
    [view('a', { projection: 'fisheye' })],
    [view('a', { position: [1e200, 0, 0] })],
  ]) {
    const doc = file({ cameras }),
      m = open(doc);
    assert.deepEqual(m.cameras, []);
    assert.equal(text(m), JSON.stringify(doc));
    refused(m, TWO, FOREIGN_VIEWS);
    refused(m, [], FOREIGN_VIEWS);
    // Everything else about the build can be edited, and that stays.
    m.update('a', { x: 2 });
    assert.deepEqual(m.serialize().cameras, cameras);
    m.undo();
    assert.equal(text(m), JSON.stringify(doc));
  }
});

test('an empty list in a file is written back, and gives way to the first view that is saved', () => {
  const doc = file({ cameras: [], zeta: 1 }),
    m = open(doc);
  assert.equal(text(m), JSON.stringify(doc));
  assert.equal(m.batch({ cameras: [] }), null);
  assert.equal(m.past.length, 1);
  assert.equal(m.batch({ cameras: TWO }, 'Save view'), null);
  assert.deepEqual(m.serialize(), file({ cameras: TWO, zeta: 1 }));
  assert.equal(m.past.length, 2);
  m.undo();
  assert.equal(text(m), JSON.stringify(doc));
  m.redo();
  assert.deepEqual(m.serialize().cameras, TWO);
});

test('no view goes from one build to the next, whichever is opened after which', () => {
  const docs = [file(), file({ cameras: TWO }), file({ cameras: 'front' }), file({ cameras: [] })];
  for (const one of docs)
    for (const other of docs) {
      const m = open(one),
        first = text(m);
      m.replace(structuredClone(other));
      assert.equal(text(m), JSON.stringify(other));
      if (one === other) continue;
      m.undo();
      assert.equal(text(m), first);
      m.redo();
      assert.equal(text(m), JSON.stringify(other));
    }
});

test('a transaction that changes only the views is an edit, and one that fails puts them back', () => {
  const m = open(file({ cameras: TWO })),
    before = text(m);
  assert.throws(() =>
    m.transaction(() => {
      m.cameras.pop();
      throw Error('boom');
    }),
  );
  assert.equal(text(m), before);
  let told = 0;
  m.onChange(() => told++);
  assert.equal(
    m.transaction(() => m.cameras.reverse()),
    true,
  );
  assert.equal(told, 1);
  m.undo();
  assert.equal(text(m), before);
});

test('a build that was left and brought back has lists of its own again, which an edit can write to in place', () => {
  const m = open(file({ cameras: TWO })),
    before = text(m);
  // Whoever listens is handed the build that was left, and none of its lists can be written to.
  let left = null;
  m.onChange((was) => (left ??= was));
  m.replace(file(), { build: {} });
  assert.ok(Object.isFrozen(left.cameras));
  m.undo();
  m.transaction(() => {
    m.cameras.push(Object.freeze(view('three')));
    m.assemblies.push(Object.freeze({ id: 'g', name: 'G' }));
    m.parameters.push(Object.freeze({ name: 'n', expr: '1' }));
    m.extra.later = 1;
  });
  assert.equal(m.cameras.length, 3);
  assert.equal(left.cameras.length, 2);
  m.undo();
  assert.equal(text(m), before);
});
