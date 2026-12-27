import test from 'node:test';
import assert from 'node:assert/strict';
import { Model, COLORS, validateProject, LIMIT } from '../dist/src/model.js';
const c = COLORS[0][1],
  at = (part, x, y, z, r = 0) => ({ part, x, y, z, r, color: c });
const doc = (m) => JSON.stringify(m.serialize());
test('a no-op edit adds no history and does not clear redo', () => {
  const m = new Model();
  m.add(at('b24', 0, 0, 0));
  const id = m.bricks[0].id;
  m.update(id, { x: 4 });
  m.undo();
  const rev = m.revision;
  assert.equal(m.update(id, { x: 0 }), null);
  assert.equal(m.past.length, 1);
  assert.equal(m.future.length, 1);
  assert.equal(m.revision, rev);
});
test('a transaction that throws restores the document and records nothing', () => {
  const m = new Model();
  m.add(at('b24', 0, 0, 0));
  const before = doc(m),
    n = m.past.length;
  assert.throws(() =>
    m.transaction(() => {
      m.bricks[0].x = 9;
      m.bricks.pop();
      throw Error('boom');
    }),
  );
  assert.equal(doc(m), before);
  assert.equal(m.past.length, n);
});
test('history entries carry labels through undo and redo', () => {
  const m = new Model();
  m.add(at('b24', 0, 0, 0));
  assert.match(m.undoLabel, /Place Brick 2 × 4/);
  const id = m.bricks[0].id;
  m.update(id, { color: COLORS[1][1] });
  assert.match(m.undoLabel, /Paint/);
  m.undo();
  assert.match(m.redoLabel, /Paint/);
  assert.match(m.undoLabel, /Place/);
  m.redo();
  assert.match(m.undoLabel, /Paint/);
});
test('batch moves a group into its own old footprint as one undo step', () => {
  const m = new Model();
  m.addMany([at('b12', 0, 0, 0), at('b12', 2, 0, 0)]);
  const ids = m.bricks.map((b) => b.id),
    n = m.past.length,
    before = doc(m);
  assert.equal(
    m.batch(
      { update: ids.map((id) => ({ id, patch: { x: m.bricks.find((b) => b.id === id).x + 1 } })) },
      'Move 2 pieces',
    ),
    null,
  );
  assert.deepEqual(
    m.bricks.map((b) => b.x),
    [1, 3],
  );
  assert.equal(m.past.length, n + 1);
  m.undo();
  assert.equal(doc(m), before);
});
test('batch is atomic: one refused piece refuses all and leaves history alone', () => {
  const m = new Model();
  m.addMany([at('b12', 0, 0, 0), at('b12', 14, 0, 0)]);
  const before = doc(m),
    n = m.past.length;
  const err = m.batch({ update: m.bricks.map((b) => ({ id: b.id, patch: { x: b.x + 1 } })) }, 'Move');
  assert.match(err, /Outside/);
  assert.equal(doc(m), before);
  assert.equal(m.past.length, n);
});
test('batch refuses collisions with pieces outside the group and between its own results', () => {
  const m = new Model();
  m.addMany([at('b12', 0, 0, 0), at('b12', 4, 0, 0)]);
  const [a, b] = m.bricks;
  assert.match(m.batch({ update: [{ id: a.id, patch: { x: 4 } }] }, 'Move'), /occupied/);
  assert.match(m.batch({ add: [at('b11', 8, 0, 0), at('b11', 8, 0, 0)] }, 'Add'), /occupied/);
  assert.equal(m.bricks.length, 2);
  assert.equal(b.x, 4);
});
test('batch can add, update and remove together, and reports what it added', () => {
  const m = new Model();
  m.addMany([at('b11', 0, 0, 0), at('b11', 2, 0, 0)]);
  const [a, b] = m.bricks;
  assert.equal(
    m.batch({ add: [at('p11', 5, 0, 5)], update: [{ id: a.id, patch: { z: 3 } }], remove: [b.id] }, 'Edit'),
    null,
  );
  assert.equal(m.bricks.length, 2);
  assert.equal(m.lastAdded.length, 1);
  assert.ok(m.bricks.some((x) => x.id === m.lastAdded[0]));
  assert.equal(m.batch({ update: [{ id: 'nope', patch: { x: 1 } }] }, 'Edit'), 'Choose a brick first');
});
test('batch respects the piece limit and with gravity on refuses unheld results', () => {
  const m = new Model();
  m.bricks = Array.from({ length: LIMIT }, (_, i) => ({
    ...at('p11', (i % 32) - 16, Math.floor(i / 1024), (Math.floor(i / 32) % 32) - 16),
    id: String(i),
  }));
  assert.match(m.batch({ add: [at('p11', 0, 50, 0)] }, 'Add'), /limit/);
  const g = new Model({ gravity: true });
  assert.match(g.batch({ add: [at('b11', 0, 6, 0)] }, 'Add'), /holding/);
  assert.equal(g.batch({ add: [at('b11', 0, 3, 0), at('b11', 0, 0, 0)] }, 'Add'), null);
});
test("batch cannot lose a group's side-stud rule", () => {
  const m = new Model();
  m.add(at('b11', 0, 0, 0));
  assert.match(m.batch({ add: [at('n11o', 1, 0, 0)] }, 'Add'), /side stud/i);
});
test('check is a dry run with the same verdict as batch', () => {
  const m = new Model();
  m.add(at('b11', 0, 0, 0));
  const id = m.bricks[0].id,
    before = doc(m),
    rev = m.revision;
  assert.equal(m.check({ update: [{ id, patch: { x: 3 } }] }), null);
  assert.match(m.check({ update: [{ id, patch: { x: 40 } }] }), /Outside/);
  assert.equal(doc(m), before);
  assert.equal(m.revision, rev);
});
test('repeated coalescing edits collapse to one undo step; other edits break the run', () => {
  const m = new Model();
  m.add(at('b11', 0, 0, 0));
  const id = m.bricks[0].id,
    n = m.past.length;
  for (let i = 1; i <= 5; i++) m.batch({ update: [{ id, patch: { x: i } }] }, 'Nudge', 'nudge');
  assert.equal(m.past.length, n + 1);
  m.undo();
  assert.equal(m.bricks[0].x, 0);
  m.redo();
  assert.equal(m.bricks[0].x, 5);
  m.update(id, { color: COLORS[1][1] });
  m.batch({ update: [{ id, patch: { x: 6 } }] }, 'Nudge', 'nudge');
  assert.equal(m.past.length, n + 3);
});
test('property: random edit sequences undo back to every earlier document and redo forward again', () => {
  let seed = 7;
  const rnd = (k) => (seed = (seed * 16807) % 2147483647) % k;
  const m = new Model(),
    seen = [doc(m)];
  for (let i = 0; i < 300; i++) {
    const before = m.revision,
      kind = rnd(4),
      some = m.bricks[rnd(m.bricks.length || 1)];
    if (kind === 0) m.add(at(['b11', 'b24', 'p22', 's22'][rnd(4)], rnd(28) - 14, rnd(10), rnd(28) - 14, rnd(4)));
    else if (kind === 1 && some) m.update(some.id, { x: some.x + rnd(3) - 1, y: Math.max(0, some.y + rnd(3) - 1) });
    else if (kind === 2 && some) m.remove(some.id);
    else if (some) m.batch({ update: m.bricks.slice(0, 3).map((b) => ({ id: b.id, patch: { z: b.z + 1 } })) }, 'Move');
    if (m.revision > before) seen.push(doc(m));
    else assert.equal(doc(m), seen.at(-1));
  }
  const steps = m.past.length;
  for (let i = 1; i <= steps; i++) {
    assert.ok(m.undo());
    assert.equal(doc(m), seen[seen.length - 1 - i]);
  }
  for (let i = steps - 1; i >= 0; i--) {
    assert.ok(m.redo());
    assert.equal(doc(m), seen[seen.length - 1 - i]);
  }
});
test('v1 projects load and save as v1; assemblies save as v2 and round-trip', () => {
  const m = new Model();
  m.addMany([at('b11', 0, 0, 0), at('b11', 2, 0, 0), at('b11', 4, 0, 0)]);
  assert.equal(m.serialize().version, 1);
  const ids = m.bricks.map((b) => b.id);
  assert.equal(m.group(ids.slice(0, 2), 'Left'), null);
  const data = m.serialize();
  assert.equal(data.version, 2);
  assert.equal(data.assemblies.length, 1);
  const n = new Model();
  n.replace(JSON.parse(JSON.stringify(data)));
  assert.equal(JSON.stringify(n.serialize()), JSON.stringify(data));
});
test('unknown fields survive a round trip and unknown versions are refused', () => {
  const raw = {
    format: 'bricklab',
    version: 1,
    name: 'Future',
    cameraPresets: [{ a: 1 }],
    bricks: [{ ...at('b11', 0, 0, 0), id: 'a', decal: 'x' }],
  };
  const m = new Model();
  m.replace(raw);
  const out = m.serialize();
  assert.deepEqual(out.cameraPresets, [{ a: 1 }]);
  assert.equal(out.bricks[0].decal, 'x');
  m.update('a', { x: 2 });
  assert.equal(m.serialize().bricks[0].decal, 'x');
  assert.throws(() => validateProject({ ...raw, version: 99 }));
});
test('files of versions 3 to 9 open, and 0, 10 and 99 are refused', () => {
  const raw = { format: 'bricklab', name: 'Three', bricks: [{ id: 'a', ...at('b11', 0, 0, 0) }] };
  for (const version of [1, 2, 3, 4, 5, 6, 7, 8, 9])
    assert.equal(validateProject({ ...raw, version }).bricks.length, 1);
  for (const version of [0, 10, 99, '3', undefined])
    assert.throws(() => validateProject({ ...raw, version }), /^Error: This is not a supported Bricklab project$/);
});
test('version 3 refuses a half stud and a finish that cannot be read, and versions 1 and 2 carry them', () => {
  const raw = (version, more) => ({
    ...{ format: 'bricklab', version, name: 'Later' },
    bricks: [{ id: 'a', ...at('b11', 0, 0, 0), ...more }],
  });
  for (const more of [{ dx: 10 }, { dz: 10 }, { dx: 0 }, { dz: 'x' }, { finish: 'glitter' }, { finish: null }]) {
    assert.throws(() => validateProject(raw(3, more)), /^Error: Invalid brick$/, JSON.stringify(more));
    for (const version of [1, 2]) {
      const m = new Model();
      m.replace(raw(version, more));
      assert.deepEqual(m.serialize().bricks, raw(version, more).bricks);
    }
  }
  assert.equal(validateProject(raw(3, { finish: 'metallic', decal: 'x' })).bricks[0].decal, 'x');
});
test('broken assembly references are refused on import', () => {
  const base = { format: 'bricklab', version: 2, name: 'x' };
  assert.throws(() =>
    validateProject({ ...base, bricks: [{ ...at('b11', 0, 0, 0), id: 'a', assembly: 'ghost' }], assemblies: [] }),
  );
  assert.throws(
    () =>
      validateProject({
        ...base,
        bricks: [],
        assemblies: [
          { id: 'p', name: 'P', parent: 'q' },
          { id: 'q', name: 'Q', parent: 'p' },
        ],
      }),
    /cycle|loop|assembly/i,
  );
  assert.throws(() =>
    validateProject({
      ...base,
      bricks: [],
      assemblies: [
        { id: 'p', name: 'P' },
        { id: 'p', name: 'Q' },
      ],
    }),
  );
});
test('groups nest, undo restores them, and emptied assemblies disappear', () => {
  const m = new Model();
  m.addMany([at('b11', 0, 0, 0), at('b11', 2, 0, 0), at('b11', 4, 0, 0)]);
  const [a, b, c2] = m.bricks.map((x) => x.id);
  m.group([a, b], 'Inner');
  const inner = m.assemblies[0].id;
  m.group([a, b, c2], 'Outer');
  const outer = m.assemblies.find((x) => x.name === 'Outer');
  assert.equal(m.assemblies.find((x) => x.id === inner).parent, outer.id);
  assert.deepEqual(m.members(a).sort(), [a, b, c2].sort());
  m.undo();
  assert.equal(m.assemblies.length, 1);
  m.redo();
  assert.equal(m.assemblies.length, 2);
  assert.equal(m.ungroup(outer.id), null);
  assert.equal(m.assemblies.length, 1);
  assert.deepEqual(m.members(c2), [c2]);
  m.batch({ remove: [a, b] }, 'Delete');
  assert.equal(m.assemblies.length, 0);
});
test('a label names what actually changed, not every field in the patch', () => {
  const m = new Model();
  m.add(at('b24', 0, 0, 0));
  const id = m.bricks[0].id;
  m.update(id, { x: 4, y: 0, z: 0, r: 0 });
  assert.match(m.undoLabel, /^Move/);
  m.update(id, { x: 4, y: 0, z: 0, r: 1 });
  assert.match(m.undoLabel, /^Rotate/);
  m.update(id, { x: 4, y: 2, z: 0, r: 1 });
  assert.match(m.undoLabel, /^Raise/);
  m.update(id, { y: 1 });
  assert.match(m.undoLabel, /^Lower/);
});
test('go() walks through history as undo and redo do, and tells the listeners once', () => {
  const make = () => {
    const m = new Model({ gravity: true });
    m.replace({ format: 'bricklab', version: 1, name: 'Walk', bricks: [{ ...at('b24', 0, 0, 0), id: 'a' }] });
    m.update('a', { x: 1 });
    m.batch({ update: [{ id: 'a', patch: { color: COLORS[1][1] } }] }, 'Paint');
    m.setGravity(false);
    m.update('a', { y: 9 });
    m.setGravity(true);
    m.transaction(() => (m.name = 'Other'), 'Rename');
    return m;
  };
  const all = (m) => [doc(m), m.gravity, m.past.map((s) => s.label), m.future.map((s) => s.label), m.fallen];
  for (const [first, then] of [
    [-3, 2],
    [-1, 1],
    [-7, 7],
    [-5, -1],
    [-40, 3],
    [-2, 40],
    [-Infinity, Infinity],
  ]) {
    const m = make(),
      slow = make(),
      told = [];
    m.onChange(() => told.push(doc(m)));
    for (const n of [first, then]) {
      const { revision } = m;
      let steps = 0;
      while (steps < Math.abs(n) && slow[n < 0 ? 'undo' : 'redo']()) steps++;
      told.length = 0;
      assert.equal(m.go(n), n < 0 ? -steps : steps, `go(${n})`);
      assert.deepEqual(all(m), all(slow));
      assert.deepEqual(told, [doc(m)]);
      assert.equal(m.revision, revision + 1);
    }
    // Every step on the way is still there, in both directions.
    while (m.undo());
    while (slow.undo());
    do assert.deepEqual(all(m), all(slow));
    while ([m.redo(), slow.redo()].some(Boolean));
  }
});
test('go() with no step to make changes nothing and tells nobody, and an edit after a walk drops what lay ahead', () => {
  const m = new Model();
  m.add(at('b24', 0, 0, 0));
  m.undo();
  let told = 0;
  m.onChange(() => told++);
  const { revision } = m;
  for (const n of [0, -0, 0.9, -0.9, NaN, undefined, -1, -5]) assert.equal(m.go(n), 0, String(n));
  assert.deepEqual([told, m.revision, m.future.length], [0, revision, 1]);
  assert.equal(m.go(1.9), 1);
  assert.equal(m.go(5), 0);
  m.transaction(() => (m.name = 'A'), 'Rename', 'name');
  m.transaction(() => (m.name = 'B'), 'Rename', 'name');
  assert.equal(m.past.length, 2);
  assert.equal(m.go(-1), -1);
  assert.equal(m.name, 'Untitled Build');
  // A walk parts two edits that would have been one step.
  m.go(1);
  m.transaction(() => (m.name = 'C'), 'Rename', 'name');
  assert.equal(m.past.length, 3);
  m.go(-3);
  assert.equal(m.future.length, 3);
  m.add(at('b11', 5, 0, 5));
  assert.equal(m.future.length, 0);
});
test('a walk past an opening hands the listeners the build that was left, as undo does', () => {
  const m = new Model(),
    file = { format: 'bricklab', version: 1, name: 'Other', bricks: [] },
    left = [];
  m.add(at('b24', 0, 0, 0));
  m.replace(file, { build: {} });
  m.add(at('b11', 0, 0, 0));
  m.onChange((before) => left.push(before && m.serialize(before)));
  const now = m.serialize();
  assert.equal(m.go(-2), -2);
  assert.equal(m.go(-1), -1);
  assert.deepEqual(left, [now, undefined]);
  assert.equal(m.go(2), 2);
  assert.equal(left[2].bricks.length, 0);
  assert.equal(left[2].name, 'Untitled Build');
});
test('after a walk nothing has just fallen, whatever the last edit let fall', () => {
  const m = new Model({ gravity: true });
  m.replace({
    format: 'bricklab',
    version: 1,
    name: 'Fall',
    bricks: [
      { ...at('b24', 0, 0, 0), id: 'low' },
      { ...at('b24', 0, 3, 0), id: 'high' },
    ],
  });
  m.remove('low');
  assert.equal(m.fallen, 1);
  assert.equal(m.go(-1), -1);
  assert.equal(m.fallen, 0);
});
