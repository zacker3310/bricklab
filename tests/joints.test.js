// One hinge in the document: a post, an arm, and what an edit may do while it is open. Each test is a line of the rules in
// .buildloop/design/slice-9.md, section 2.4, as the attack and the rulings changed them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as model from '../dist/src/model.js';
import { HINGES, boxesAt, boxesOf, mate } from '../dist/src/joints.js';
import { blocked, carries, frameOf, heldOpen } from '../dist/src/hinge.js';
import { meets } from '../dist/src/pose.js';
import { diagnose } from '../dist/src/check.js';
import { answer, createChecker } from '../dist/src/checker.js';
import { graph } from '../dist/src/connect.js';
import { buildSteps } from '../dist/src/steps.js';
import { solve } from '../dist/src/snap.js';
import { arrange } from '../dist/src/outline.js';
import { changeDesign } from '../dist/src/params.js';
import { mirrored, moved, rotated } from '../dist/src/cad.js';

const { Model, HINGE, HINGE_VERSION, LOCKED, PARTS, FILE_VERSIONS, part, unheld, validateProject } = model,
  COLOR = '#f4c747',
  at = (id, part, x, y, z, r = 0, more = {}) => ({ id, part, x, y, z, r, color: COLOR, ...more }),
  doc = (bricks, more = {}) => ({
    format: 'bricklab',
    version: HINGE_VERSION,
    name: 'Gate',
    bricks,
    plate: 32,
    ...more,
  }),
  // A post on a brick, and its arm, both one brick up, so that nothing of the arm is down on the plate.
  POST = at('post', 'hp11', 0, 3, 0),
  ARM = at('arm', 'ha14', 1, 3, 0),
  BASE = at('base', 'b11', 0, 0, 0),
  GATE = [BASE, POST, ARM],
  open = (bricks = GATE, { gravity = false, angle = 0, ...more } = {}) => {
    const m = new Model({ gravity });
    m.replace(doc(bricks, more));
    if (angle) assert.equal(turn(m, angle), null);
    return m;
  },
  turn = (m, angle, a = 'post', b = 'arm') => m.setJoint({ a, b, angle }),
  file = (m) => JSON.stringify(m.serialize());
// A refused edit answers `why` and leaves the file, the history and the revision alone.
function refused(m, edit, why) {
  const before = [file(m), m.past.length, m.future.length, m.revision, m.undoLabel];
  assert.equal(edit(m), why);
  assert.deepEqual([file(m), m.past.length, m.future.length, m.revision, m.undoLabel], before);
}

test('the two parts are known to the model, and no list or tab speaks of them, and the file version that came with them is 9', () => {
  assert.deepEqual([part('hp11').full, part('ha14').full], ['Hinge 1 × 1, post', 'Hinge 1 × 4, arm']);
  assert.ok(!PARTS.some((p) => p.id === 'hp11' || p.id === 'ha14'));
  assert.equal(HINGE_VERSION, 9);
  assert.equal(FILE_VERSIONS.at(-1), HINGE_VERSION);
  assert.equal(open().serialize().version, HINGE_VERSION);
  assert.equal(new Model().serialize().version, 1);
});
test('an angle is stored as one record, and 0 leaves none', () => {
  const m = open(),
    closed = file(m);
  assert.equal(turn(m, 450), null);
  assert.deepEqual(m.serialize().joints, [{ a: 'post', b: 'arm', angle: 450 }]);
  assert.deepEqual(m.serialize().bricks, GATE, 'every piece keeps its closed place');
  assert.equal(m.undoLabel, 'Turn hinge to 45°');
  assert.equal(turn(m, 455), null);
  assert.equal(m.undoLabel, 'Turn hinge to 45.5°');
  assert.equal(turn(m, 0), null);
  assert.equal(m.undoLabel, 'Close hinge');
  assert.equal(file(m), closed);
  const depth = m.past.length;
  assert.equal(turn(m, 0), null);
  assert.equal(m.past.length, depth, 'closing a closed hinge is no edit');
});
test('undo and redo of a turn and of a close give the same bytes', () => {
  const m = open(),
    seen = [file(m)];
  for (const angle of [300, 900, 0, 1800]) {
    turn(m, angle);
    seen.push(file(m));
  }
  for (const want of [...seen].reverse().slice(1)) assert.ok(m.undo() && file(m) === want);
  for (const want of seen.slice(1)) assert.ok(m.redo() && file(m) === want);
});
test('turns under one key soon after each other are one undo step', () => {
  const m = open(),
    depth = m.past.length;
  for (const angle of [150, 300, 450])
    assert.equal(m.setJoint({ a: 'post', b: 'arm', angle }, undefined, 'hinge'), null);
  assert.equal(m.past.length, depth + 1);
  m.undo();
  assert.equal(m.joints.length, 0);
});
test('an angle that is no angle, past the limits, or of two pieces that are no hinge is refused', () => {
  const m = open([...GATE, at('other', 'b11', 9, 0, 9)]);
  for (const angle of [45.5, NaN, '450', undefined, Infinity]) refused(m, () => turn(m, angle), HINGE.angle);
  for (const angle of [-1, 1801, 3600]) refused(m, () => turn(m, angle), 'This hinge turns from 0 to 180 degrees');
  refused(m, () => turn(m, 100, 'post', 'other'), HINGE.none);
  refused(m, () => turn(m, 0, 'post', 'other'), HINGE.none);
  refused(m, () => turn(m, 100, 'arm', 'arm'), HINGE.none);
  refused(m, () => turn(m, 100, 'gone', 'arm'), HINGE.none);
  assert.equal(turn(m, 1800), null);
});
test('the other side can be the one that turns, and which one it is changes only through 0', () => {
  const m = open([POST, ARM]);
  assert.equal(
    turn(open(), -450, 'arm', 'post'),
    `Blocked by Brick 1 × 1. ${HINGE.grouped}`,
    'the post stands on a stud',
  );
  assert.equal(turn(m, -450, 'arm', 'post'), null);
  refused(m, () => turn(m, 450), HINGE.other);
  refused(m, () => turn(m, 0), HINGE.other);
  assert.equal(turn(m, 0, 'arm', 'post'), null);
  assert.equal(turn(m, 450), null);
});
test('one hinge is open at a time', () => {
  const two = [...GATE, at('base2', 'b11', 0, 0, 9), at('post2', 'hp11', 0, 3, 9), at('arm2', 'ha14', 1, 3, 9)],
    m = open(two, { angle: 450 });
  refused(m, () => turn(m, 450, 'post2', 'arm2'), HINGE.one);
  const list = [m.joints[0], { a: 'post2', b: 'arm2', angle: 450 }];
  refused(m, () => m.batch({ joints: list }), HINGE.one);
  assert.throws(() => validateProject({ ...m.serialize(), joints: list }), /Invalid joint/);
});

// For every turn of a post and every turn of an arm about its line: what the model accepts is what is clear of the post.
test('at every turn of the post an arm mates and has the range in which it is clear of it, by whole degrees', () => {
  const POINT = { hp11: [20, 0], ha14: [0, 0] },
    corner = (id, r) => {
      const { w, d } = part(id),
        [x, z] = POINT[id];
      return [
        [x, z],
        [z, 20 * w - x],
        [20 * w - x, 20 * d - z],
        [20 * d - z, x],
      ][r].map((v) => v / 20);
    },
    ranges = {};
  for (let r = 0; r < 4; r++)
    for (let turned = 0; turned < 4; turned++) {
      const [px, pz] = corner('hp11', r),
        [ax, az] = corner('ha14', turned),
        post = at('post', 'hp11', 0, 3, 0, r),
        arm = at('arm', 'ha14', px - ax, 3, pz - az, turned),
        box = (b) => {
          const a = model.bounds(b);
          return { x: a.X * 10, z: a.Z * 10, x2: a.X2 * 10, z2: a.Z2 * 10 };
        },
        clear = (a) => !meets(box(arm), box(post), px * 20, pz * 20, a);
      if (!clear(0)) continue;
      const m = open([at('base', 'b11', 0, 0, 0), post, arm]),
        accepted = [];
      for (let a = -1800; a <= 1800; a += 10) if (!a || turn(m, a) === null) accepted.push(a);
      // The arm clears its post all the way round between the two walls it can lie against.
      let [lo, hi] = [0, 0];
      while (lo > -1800 && clear(lo - 10)) lo -= 10;
      while (hi < 1800 && clear(hi + 10)) hi += 10;
      const key = (turned - r + 4) % 4;
      assert.deepEqual([accepted[0], accepted.at(-1), accepted.length], [lo, hi, (hi - lo) / 10 + 1], `${r} ${turned}`);
      ranges[key] ??= [lo, hi];
      assert.deepEqual(ranges[key], [lo, hi]);
    }
  assert.deepEqual(ranges, { 0: [0, 1800], 1: [-900, 900], 2: [-1800, 0] });
});
test('the arm is free of its post, stud and all, at every tenth of a degree from 0 to 180', () => {
  const m = open();
  for (let a = 1; a <= 1800; a++) assert.equal(m.check({ joints: [{ a: 'post', b: 'arm', angle: a }] }), null, `${a}`);
});
test('what stands in the swing is named, and it is free at exactly the other angles', () => {
  const m = open([...GATE, at('brick', 'b11', 3, 3, -3)]),
    free = [];
  for (let a = 1; a <= 1800; a++) if (m.check({ joints: [{ a: 'post', b: 'arm', angle: a }] }) === null) free.push(a);
  const ends = free.filter((a, i) => free[i - 1] !== a - 1 || free[i + 1] !== a + 1);
  assert.deepEqual(ends, [1, 337, 724, 1800], 'design G5: 0 to 33.7 and 72.4 to 180');
  refused(m, () => turn(m, 450), 'Blocked by Brick 1 × 1.');
  assert.equal(turn(m, 900), null, 'poses are checked, not the way there');
});
test('a stud under the arm and a stud of the arm under a piece are in the way, and a smooth top is not', () => {
  const low = (id, y) => open([at('base', 'b11', 0, 0, 0), POST, ARM, at('f', id, 1, y, -4)]);
  assert.equal(turn(low('b11', 0), 900), 'Blocked by Brick 1 × 1.');
  assert.equal(turn(low('t11', 2), 900), null);
  assert.equal(turn(low('b11', 6), 900), 'Blocked by Brick 1 × 1.');
  assert.equal(turn(low('b11', 7), 900), null);
});
test('side studs reach out of a turned wall and out of a standing one', () => {
  // End on at 90 degrees the arm fills x 1 to 2, z -4 to 0. Beside it a brick has room, and one with studs that side has not.
  const beside = (id, r) => open([...GATE, at('side', id, 2, 3, -2, r)]);
  assert.equal(turn(beside('b11', 0), 900), null);
  assert.match(turn(beside('n11o', 0), 900), /^Blocked by Side studs/);
  assert.equal(turn(beside('n11o', 1), 900), null, 'its studs point along the arm');
  // Of the turning side too: a brick with side studs on the arm turns past a wall that a plain one just clears.
  const passing = (id) =>
    open(
      [
        ...GATE.slice(0, 2),
        { ...ARM, assembly: 'leaf' },
        at('n', id, 3, 6, 0, 0, { assembly: 'leaf' }),
        at('wall', 'b11', 2, 6, -3),
      ],
      {
        assemblies: [{ id: 'leaf', name: 'Leaf' }],
      },
    );
  assert.equal(turn(passing('b11'), 900), null);
  assert.equal(turn(passing('n11o'), 900), null, 'its studs point along the arm');
  assert.equal(turn(passing('n11a'), 900), 'Blocked by Brick 1 × 1.');
});
test('down on the plate only quarter turns are free, and on the bare table all of them', () => {
  const down = [at('post', 'hp11', 0, 0, 0), at('arm', 'ha14', 1, 0, 0)],
    m = open(down);
  refused(m, () => turn(m, 450), HINGE.studs);
  assert.equal(turn(m, 900), null);
  assert.equal(turn(m, 1800), null);
  refused(m, () => turn(m, 1799), HINGE.studs);
  const table = open(down, { plate: 0, angle: 450 });
  refused(table, () => table.setPlate(32), HINGE.studs);
  assert.equal(turn(table, 900), null);
  assert.equal(table.setPlate(32), null);
});
test('the turning side stays over the plate', () => {
  const m = open(GATE.map((b) => ({ ...b, z: b.z - 15 })));
  refused(m, () => turn(m, 900), 'The turning side would go over the edge of the plate');
  assert.equal(turn(m, 100), null);
  const edge = open(GATE.map((b) => ({ ...b, z: b.z - 12 })));
  assert.equal(turn(edge, 900), null, 'up to the very edge');
  refused(
    edge,
    () => edge.setPlate(16),
    '3 pieces would be off a 16 × 16 plate: Brick 1 × 1, Hinge 1 × 1, post, Hinge 1 × 4, arm',
  );
});

// A side of more than one piece: the arm with a brick on its far end, as one group.
const SIDE = [
    BASE,
    POST,
    { ...ARM, assembly: 'leaf' },
    at('top', 'b11', 4, 6, 0, 0, { assembly: 'leaf' }),
    at('loose', 'b11', 9, 0, 9),
    at('loose2', 'b11', 11, 0, 9),
  ],
  LEAF = { assemblies: [{ id: 'leaf', name: 'Leaf' }] },
  leaf = (angle = 450, more = {}) => open(SIDE, { ...LEAF, angle, ...more });
test('a piece that grips the arm and is not in its group does not turn with it, and the refusal says why', () => {
  const on = at('on', 'b11', 3, 6, 0),
    under = at('under', 'b11', 3, 0, 0);
  for (const other of [on, under])
    refused(open([...GATE, other]), (m) => turn(m, 150), `Blocked by Brick 1 × 1. ${HINGE.grouped}`);
  // One that only stands in the way has nothing to do with groups.
  refused(open([...GATE, at('stop', 'b11', 3, 3, -1)]), (m) => turn(m, 450), 'Blocked by Brick 1 × 1.');
  const group = { assemblies: [{ id: 'leaf', name: 'Leaf' }] },
    m = open([BASE, POST, { ...ARM, assembly: 'leaf' }, { ...on, assembly: 'leaf' }], group);
  assert.equal(turn(m, 150), null);
  assert.deepEqual([...m.turned].sort(), ['arm', 'on']);
});
test('whether something stands on the turning side that does not turn with it', () => {
  const on = at('on', 'b11', 3, 6, 0),
    m = open([...GATE, on, at('under', 'b11', 2, 0, 0)]);
  assert.equal(carries(m, 'arm'), true);
  assert.equal(m.group(['arm', 'on']), null);
  assert.equal(carries(m, 'arm'), false, 'what it stands on itself is no matter');
  assert.equal(carries(open(), 'arm'), false);
});
test('the whole top-level group of the arm turns with it', () => {
  const m = open([...SIDE, at('high', 'b11', 1, 6, -4)], LEAF);
  assert.equal(turn(m, 890), 'Blocked by Brick 1 × 1.', 'the brick on the arm meets it, and the arm alone would not');
  assert.equal(open([...GATE, at('high', 'b11', 1, 7, -4)], { angle: 890 }).joints.length, 1);
});
test('both sides move, turn and are painted together, and the angle stays', () => {
  const m = leaf(),
    ids = ['base', 'post', 'arm', 'top'],
    some = () => m.bricks.filter((b) => ids.includes(b.id));
  assert.equal(m.batch({ update: moved(some(), { x: -3, z: 2 }) }), null);
  assert.equal(
    m.batch({
      update: moved(
        some().filter((b) => b.id !== 'base'),
        { y: 3 },
      ),
    }),
    null,
  );
  for (let i = 0; i < 4; i++) assert.equal(m.batch({ update: rotated(some(), { x: 0, z: 0 }) }), null, `turn ${i}`);
  assert.equal(m.update('arm', { color: '#ef6454' }), null);
  assert.equal(m.joints[0].angle, 450);
});
test('half a stud off, the line stands half a stud off too, and the hinge turns', () => {
  const half = (b) => ({ ...b, dx: 10, dz: 10 }),
    m = open([at('j', 'j22', 0, 0, 0), half({ ...POST, y: 1 }), half({ ...ARM, y: 1 })]);
  assert.equal(turn(m, 450), null);
  assert.equal(
    m.batch({
      update: moved(
        m.bricks.filter((b) => b.id !== 'j'),
        { X: 1, Z: 1, y: 2 },
      ),
    }),
    null,
  );
  refused(m, () => m.batch({ update: moved([m.piece('arm')], { X: 1 }) }), HINGE.apart);
  assert.equal(open([POST, { ...ARM, dx: 10 }]).setJoint({ a: 'post', b: 'arm', angle: 450 }), HINGE.none);
});
test('one side does not move, turn or go alone', () => {
  const m = leaf();
  refused(m, () => m.update('post', { x: -1 }), HINGE.apart);
  refused(
    m,
    () =>
      m.batch({
        update: moved(
          m.bricks.filter((b) => b.assembly),
          { z: 1 },
        ),
      }),
    HINGE.apart,
  );
  refused(m, () => m.batch({ update: moved([m.piece('arm')], { z: 1 }) }), HINGE.apart);
  refused(m, () => m.batch({ update: mirrored([POST, ARM], 'x') }), HINGE.apart);
  refused(m, () => m.remove('post'), HINGE.apart);
  refused(m, () => m.batch({ remove: ['post'] }), HINGE.apart);
  // An arm swung a quarter round the same line still mates, and its closed place would be another.
  refused(m, () => m.batch({ update: [{ id: 'arm', patch: { x: 1, z: -4, r: 1 } }] }), HINGE.apart);
  refused(m, () => m.update('arm', { part: 'b14' }), HINGE.apart);
});
test('part of the turning side can be deleted, or all of it, and undo brings the angle back', () => {
  const m = leaf(),
    before = file(m);
  refused(m, () => m.remove('arm'), HINGE.apart);
  m.remove('top');
  assert.equal(m.joints.length, 1);
  m.remove('arm');
  assert.equal(m.joints.length, 0);
  assert.ok(!('joints' in m.serialize()));
  m.undo();
  m.undo();
  assert.equal(file(m), before);
  assert.equal(m.batch({ remove: ['arm', 'top'] }), null);
  assert.equal(m.joints.length, 0);
});
test('no piece changes sides: not by grouping, ungrouping or the panel of groups', () => {
  const m = leaf();
  refused(m, () => m.group(['top', 'loose']), HINGE.apart);
  refused(m, () => m.ungroup('leaf'), HINGE.apart);
  refused(m, () => m.group(['post', 'arm']), HINGE.both);
  refused(m, () => arrange(m, { regroup: [{ pieces: ['top'], groups: [], to: null }] }, 'Move out'), HINGE.apart);
  refused(m, () => m.batch({ update: [{ id: 'loose', patch: { assembly: 'leaf' } }] }), HINGE.apart);
  assert.equal(m.group(['loose', 'loose2']), null, 'a group elsewhere is no matter');
  const closed = open([BASE, { ...POST, assembly: 'leaf' }, { ...ARM, assembly: 'leaf' }], LEAF);
  refused(closed, () => turn(closed, 450), HINGE.together);
});
test('what the panel of groups would be refused is known before it is tried, and trying changes nothing', () => {
  const m = leaf(),
    out = { regroup: [{ pieces: ['top'], groups: [], to: null }] },
    name = { rename: [{ id: 'leaf', name: 'Door' }] },
    before = [file(m), m.bricks.map((b) => b), m.past.length, m.revision, m.joints, m.closed];
  assert.equal(arrange(m, out, 'Move out', true), HINGE.apart);
  assert.equal(arrange(m, name, 'Rename', true), null);
  assert.equal(arrange(m, { rename: [{ id: 'gone', name: 'X' }] }, 'Rename', true), 'That group is gone');
  assert.deepEqual([file(m), m.bricks.map((b) => b), m.past.length, m.revision, m.joints, m.closed], before);
  // The next edit is judged as it would have been.
  refused(m, () => arrange(m, out, 'Move out'), HINGE.apart);
  assert.equal(arrange(m, name, 'Rename'), null);
  assert.equal(m.assemblies[0].name, 'Door');
  turn(m, 0);
  assert.equal(arrange(m, out, 'Move out', true), null, 'with the hinge closed it may go');
  assert.equal(m.piece('top').assembly, 'leaf');
});
test('a group inside the turning side comes and goes', () => {
  const m = leaf();
  assert.equal(m.group(['arm', 'top']), 'These pieces are already one group');
  const nested = open(
    SIDE.map((b) => (b.id === 'top' ? { ...b, assembly: 'inner' } : b)),
    { assemblies: [...LEAF.assemblies, { id: 'inner', name: 'Inner', parent: 'leaf' }], angle: 450 },
  );
  assert.equal(nested.ungroup('inner'), null);
  assert.equal(nested.joints.length, 1);
});
test('copies of an open hinge are closed ones', () => {
  const m = open(GATE, { angle: 450 });
  assert.equal(m.addPattern({ sources: ['base', 'post', 'arm'], count: '2', x: '0', y: '0', z: '6' }), null);
  assert.equal(m.joints.length, 1);
  assert.equal(m.dissolvePattern(m.features[0].id), null);
  assert.equal(m.joints.length, 1);
});
test('a pattern that would come up in the swing is refused, linear, circular or mirrored, and nothing of it stays', () => {
  const m = open([...GATE, at('brick', 'b11', 4, 3, -9)], { angle: 450 }),
    add = (f) => () => m.addPattern({ sources: ['brick'], ...f });
  refused(m, add({ count: '2', x: '0', y: '0', z: '6' }), HINGE.way);
  refused(m, add({ kind: 'mirror', axis: 'z', at: '-5.5' }), HINGE.way);
  refused(m, add({ kind: 'circular', count: '2', cx: '4', cz: '-5.5' }), HINGE.way);
  assert.equal(m.addPattern({ sources: ['brick'], count: '2', x: '0', y: '0', z: 'n' }), 'n is not defined');
  assert.equal(m.setParameters([{ name: 'n', expr: '-3' }]), null);
  assert.equal(m.addPattern({ sources: ['brick'], count: '2', x: '0', y: '0', z: 'n' }), null);
  refused(m, () => m.setParameters([{ name: 'n', expr: '6' }]), HINGE.way);
  refused(m, () => changeDesign(m, { parameters: [{ name: 'n', expr: '6' }] }, 'n', 'n'), HINGE.way);
});
test('nothing is put in the swing, and nothing in the closed place, each with its own reason', () => {
  const m = open(GATE, { angle: 900 }),
    put = (x, y, z, part = 'b11') => ({ part, x, y, z, r: 0, color: COLOR });
  for (const by of [(b) => m.add(b), (b) => m.addMany([b]), (b) => m.check({ add: [b] }), (b) => m.valid(b)]) {
    refused(m, () => by(put(1, 3, -3)), HINGE.way);
    refused(m, () => by(put(3, 3, 0)), HINGE.closes);
    refused(m, () => by(put(0, 3, 0)), 'Space is occupied');
  }
  assert.equal(m.add(put(3, 3, -3)), null, 'beside the arm there is room');
  const id = m.lastAdded[0];
  refused(m, () => m.update(id, { x: 1 }), HINGE.way);
  refused(m, () => m.valid({ ...m.piece(id), x: 1 }, id), HINGE.way);
});
test('a turned piece with a stone in its shoe: a lock on the turning side holds the hinge as it is', () => {
  const m = leaf();
  assert.equal(m.update('top', { locked: true }), null);
  refused(m, () => turn(m, 600), LOCKED);
  refused(m, () => turn(m, 0), LOCKED);
  assert.equal(m.update('top', { locked: false }), null);
  assert.equal(m.update('post', { locked: true }), null);
  assert.equal(turn(m, 600), null, 'the side that stands may be locked');
});
test('two hinges on two lines hold a side still, and two on one line turn it together', () => {
  const side = { assembly: 'leaf' },
    lower = [BASE, POST, { ...ARM, ...side }],
    upper = [at('mid', 'b13', -2, 6, 0), at('post2', 'hp11', 0, 9, 0), at('arm2', 'ha14', 1, 9, 0, 0, side)];
  const line = open([...lower, ...upper], { ...LEAF });
  assert.equal(turn(line, 450), null);
  const apart = [...lower, at('post2', 'hp11', 3, 6, 5), at('arm2', 'ha14', 4, 6, 5, 0, side)];
  assert.equal(turn(open(apart, LEAF), 450), HINGE.another);
});

test('a closed hinge holds as a side stud does: the arm stays up, comes after its post, and Check has nothing to say', () => {
  const m = open(GATE, { gravity: true });
  assert.deepEqual(m.serialize().bricks, GATE);
  assert.deepEqual(diagnose(m.bricks, m), []);
  const order = buildSteps(m.bricks).flatMap((s) => s.ids);
  assert.ok(order.indexOf('post') < order.indexOf('arm'));
  assert.deepEqual(graph(m.bricks).get('arm'), [
    { id: 'post', type: 'hinge', count: 1, at: [[1, 4.5, 0]], dir: 'side' },
  ]);
  const around = open([BASE, POST, at('arm', 'ha14', 1, 3, -4, 1)], { gravity: true });
  assert.equal(around.piece('arm').y, 3, 'also where the two only touch at the corner');
  const alone = open([at('arm', 'ha14', 1, 3, 0)], { gravity: true });
  assert.equal(alone.piece('arm').y, 0);
});
test('an open hinge holds its side up, and what stood on it from below comes down', () => {
  // A tile on the arm, and on the tile a loose brick that nothing grips. It comes down through where the arm was, and may
  // not come to rest there, which is what a pile below would make it do.
  const tiled = [BASE, POST, { ...ARM, assembly: 'leaf' }, at('tile', 't14', 1, 6, 0, 0, { assembly: 'leaf' })],
    rider = at('rider', 'b11', 3, 7, 0),
    m = open([...tiled, rider], { ...LEAF, gravity: true });
  assert.equal(turn(m, 1800), null);
  assert.deepEqual([m.piece('rider').y, m.piece('arm').y, m.fallen], [0, 3, 1]);
  m.undo();
  assert.deepEqual([m.piece('rider').y, m.joints.length], [7, 0]);
  const pile = open([...tiled, rider, at('pile', 'b11', 3, 0, 0)], { ...LEAF, gravity: true });
  refused(pile, () => turn(pile, 1800), HINGE.falls);
  const clear = open([...GATE, at('rider', 't11', 9, 9, 9)], { gravity: false, angle: 900 });
  assert.equal(clear.setGravity(true), undefined);
  assert.equal(clear.piece('rider').y, 0);
  assert.equal(clear.piece('arm').y, 3);
  assert.equal(clear.fallen, 1);
});
test('a fall into the swing, or that takes the standing side along, is refused; one beside it is not', () => {
  const m = open([...GATE, at('leg2', 'b11', 12, 0, 9), at('up2', 't11', 12, 3, 9)], {
    gravity: true,
    angle: 900,
  });
  refused(m, () => m.remove('base'), HINGE.loose);
  m.remove('leg2');
  assert.equal(m.piece('up2').y, 0);
  assert.equal(m.fallen, 1);
  // A bridge over the arm on a leg of its own, away from the swing. Without the leg it would come down on the arm.
  const bridge = open(
    [
      ...GATE,
      at('leg', 'b11', 1, 0, -5),
      at('leg1', 'b11', 1, 3, -5),
      at('leg2', 'b11', 1, 6, -5),
      at('span', 't14', 1, 9, -5, 1),
    ],
    { gravity: true, angle: 900 },
  );
  refused(bridge, () => bridge.batch({ remove: ['leg2'] }), HINGE.falls);
  assert.equal(bridge.check({ remove: ['leg2'] }), HINGE.falls, 'a dry run agrees');
});
test('a turning side does not hold what stands apart in its group, and does not turn while that would drop', () => {
  const bricks = [
      BASE,
      POST,
      { ...ARM, assembly: 'leaf' },
      at('pile', 'b11', 9, 0, 9),
      at('far', 'b11', 9, 3, 9, 0, { assembly: 'leaf' }),
    ],
    m = open(bricks, { ...LEAF, gravity: true });
  refused(m, () => turn(m, 450), HINGE.hangs);
});
test('gravity is not turned on while the hinge hangs in the air, with a reason of its own', () => {
  const m = open([POST, ARM], { angle: 450 });
  refused(m, () => m.setGravity(true), HINGE.gravity);
  assert.equal(m.gravity, false);
  assert.equal(turn(m, 0), null);
  assert.equal(m.setGravity(true), undefined);
  assert.equal(m.piece('arm').y, 0);
});
test('a piece put down with gravity on has to be held, and a turned arm holds nothing outside its side', () => {
  const m = open(GATE, { gravity: true, angle: 900 }),
    on = { part: 'b11', x: 3, y: 6, z: 0, r: 0, color: COLOR };
  refused(m, () => m.add(on), unheld(32));
  refused(m, () => m.valid(on), unheld(32));
  assert.equal(m.add({ ...on, x: 0 }), null, 'on the post it stands');
});

test('a post that a turned arm would hinge on as well is refused, however it is put down', () => {
  // A second arm in the leaf, with a line of its own that a new post can come to stand on.
  const far = at('far', 'ha14', 5, 3, 9, 0, { assembly: 'leaf' }),
    m = open([...SIDE.slice(0, 4), far], { ...LEAF, angle: 900 }),
    post = { part: 'hp11', x: 4, y: 3, z: 9, r: 0, color: COLOR };
  for (const by of [(b) => m.add(b), (b) => m.addMany([b]), (b) => m.valid(b), (b) => m.check({ add: [b] })])
    refused(m, () => by(post), HINGE.another);
});
test('a piece put down beside an open hinge is written as it is beside a closed one', () => {
  const piece = { part: 'b11', r: 1, color: COLOR, x: 9, y: 0, z: 9 },
    [shut, wide] = [open(), open(GATE, { angle: 900 })];
  for (const m of [shut, wide]) assert.equal(m.add(piece), null);
  assert.deepEqual(Object.keys(wide.bricks.at(-1)), Object.keys(shut.bricks.at(-1)));
});

test('the solver offers no place in the swing or on a turned piece', () => {
  const m = open(GATE, { angle: 900 }),
    ask = (more) => solve(m, { part: 'b11', r: 0, color: COLOR, ...more });
  const onArm = ask({ target: m.piece('arm'), point: { x: 1.5, y: 2.4, z: -2.5 } });
  assert.deepEqual([onArm.ok, onArm.why], [false, HINGE.build]);
  for (let x = -1; x < 6; x += 0.5)
    for (let z = -5; z < 2; z += 0.5) {
      const { ok, spot } = ask({ point: { x, y: 0, z } });
      if (ok) assert.equal(m.valid({ part: 'b11', color: COLOR, ...spot }), null);
    }
  const closed = open();
  const near = solve(closed, {
    part: 'ha14',
    r: 0,
    color: COLOR,
    target: closed.piece('base'),
    point: { x: 3, y: 0, z: 0.5 },
  });
  assert.ok(near.why);
});
test('Check and the graph speak of the build as it stands turned', () => {
  const m = open(GATE, { angle: 900, gravity: true });
  assert.deepEqual(diagnose(m.bricks, m), []);
  // A tile that lay on the arm, with gravity off, is left hanging, and closing the hinge puts the arm under it again.
  const rider = open([...GATE, at('rider', 'b11', 3, 6, 0)]);
  assert.equal(diagnose(rider.bricks, rider).length, 0);
  assert.equal(turn(rider, 1), `Blocked by Brick 1 × 1. ${HINGE.grouped}`, 'it sits on the studs of the arm');
  assert.equal(turn(rider, 1800), null);
  assert.deepEqual(
    diagnose(rider.bricks, rider)
      .map((f) => [f.code, f.ids])
      .slice(0, 1),
    [['floating', ['rider']]],
  );
  assert.equal(turn(rider, 0), null);
  assert.equal(diagnose(rider.bricks, rider).length, 0);
});
test('the check in the background is sent the hinge with the build, and nothing more for a build without one', () => {
  const sent = [],
    ask = (m) => {
      const c = createChecker({
        spawn: () => ({ postMessage: (d) => sent.push(d), terminate() {} }),
        check: () => [],
        deliver() {},
      });
      c.request(m, 1);
      return sent.at(-1);
    },
    m = open([...GATE, at('rider', 'b11', 3, 6, 0)], { angle: 1800 }),
    findings = (d) => answer(structuredClone(d), (doc) => diagnose(doc.bricks, doc)).findings;
  assert.deepEqual(findings(ask(m)), diagnose(m.bricks, m));
  assert.equal(findings(ask(m))[0].code, 'floating');
  assert.deepEqual(Object.keys(ask(open())), ['job', 'bricks', 'parameters', 'features', 'plate']);
});
test('the hinge of a selection: one whole side of it, open or closed', () => {
  const m = open(SIDE, LEAF);
  assert.deepEqual(m.hingeOf(['arm', 'top']), { a: 'post', b: 'arm', angle: 0, lo: 0, hi: 1800 });
  assert.deepEqual(m.hingeOf(['post']), { a: 'arm', b: 'post', angle: 0, lo: -1800, hi: 0 });
  assert.equal(m.hingeOf(['arm']), null, 'half a side is no side');
  assert.equal(m.hingeOf(['base']), null);
  assert.equal(m.hingeOf([]), null);
  turn(m, 450);
  for (const ids of [['arm', 'top'], ['post']])
    assert.deepEqual(m.hingeOf(ids), { a: 'post', b: 'arm', angle: 450, lo: 0, hi: 1800 });
});

test('of two arms on one post the one that is open is the hinge of the post, wherever it is in the list', () => {
  const second = at('second', 'ha14', -3, 3, -1, 2);
  for (const bricks of [
    [BASE, POST, ARM, second],
    [BASE, POST, second, ARM],
    [second, ARM, POST, BASE],
  ])
    for (const [id, angle] of [
      ['arm', 450],
      ['second', -450],
    ]) {
      const m = open(bricks),
        { lo, hi } = m.hingeOf([id]);
      assert.equal(turn(m, angle, 'post', id), null);
      assert.deepEqual(m.hingeOf(['post']), { a: 'post', b: id, angle, lo, hi });
      assert.equal(
        m.hingeOf([id === 'arm' ? 'second' : 'arm']).angle,
        0,
        'the other arm has a hinge of its own, closed',
      );
    }
});

test('a turned build opens as it was saved, with gravity off and on', () => {
  for (const gravity of [false, true]) {
    const m = leaf(450, { gravity }),
      saved = m.serialize();
    for (const other of [false, true]) {
      const back = new Model({ gravity: other });
      back.replace(JSON.parse(JSON.stringify(saved)));
      assert.equal(JSON.stringify(back.serialize()), JSON.stringify(saved));
      assert.equal(back.closed, 0);
    }
  }
});
test('opening never refuses for gravity: a hinge that is not held is closed, the build settles, and it is said', () => {
  const air = open([POST, ARM], { angle: 450 }).serialize(),
    // Held, with a loose brick over the arm.
    over = open([...GATE, at('rain', 'b11', 1, 12, -3)], { angle: 900 }).serialize();
  for (const data of [air, over]) {
    const m = new Model({ gravity: true });
    m.replace(structuredClone(data));
    assert.equal(m.joints.length, 0);
    assert.equal(m.closed, 1);
    const twin = new Model({ gravity: true }),
      { joints, ...closed } = structuredClone(data);
    assert.ok(joints);
    twin.replace(closed);
    assert.equal(file(m), file(twin));
    assert.equal(twin.closed, 0);
    const off = new Model();
    off.replace(structuredClone(data));
    assert.equal(file(off), JSON.stringify(data));
  }
});
test('a record that cannot be is refused, and the build on the plate stays', () => {
  const m = open(GATE, { angle: 450 }),
    good = m.serialize(),
    rec = good.joints[0];
  for (const joints of [
    [{ ...rec, angle: 0 }],
    [{ ...rec, angle: 45.5 }],
    [{ ...rec, angle: '450' }],
    [{ ...rec, angle: 1801 }],
    [{ ...rec, a: 'gone' }],
    [{ ...rec, b: 'base' }],
    [rec, rec],
    [null],
    'open',
    {},
  ])
    refused(m, () => assert.throws(() => m.replace({ ...good, joints }), /^Error: Invalid joint$/), undefined);
  const blocked = { ...good, bricks: [...good.bricks, at('brick', 'b11', 3, 3, -2)] };
  refused(m, () => assert.throws(() => m.replace(blocked), /^Error: Invalid joint$/), undefined);
});
test('below its version a field called joints is somebody else’s: carried, and no hinge turns beside it', () => {
  const foreign = [{ mine: true }];
  for (const version of [1, 2, 3, 4, 5, 6, 7, 8]) {
    const m = new Model(),
      data = { format: 'bricklab', version, name: 'Old', bricks: [at('b', 'b11', 9, 0, 9)], joints: foreign };
    m.replace(structuredClone(data));
    assert.deepEqual(m.serialize().joints, foreign);
    assert.equal(m.joints.length, 0);
    assert.equal(m.batch({ add: GATE.map(({ id, ...b }) => b) }), null);
    const [, post, arm] = m.lastAdded;
    refused(m, () => turn(m, 450, post, arm), HINGE.foreign);
    // At its own version the word means a hinge, so what came from elsewhere is left out of the file, and the file opens.
    const saved = m.serialize();
    assert.equal(saved.version, HINGE_VERSION);
    assert.ok(!('joints' in saved));
    validateProject(JSON.parse(JSON.stringify(saved)));
  }
});
test('the build that is left carries its hinge, and an edit that throws leaves the hinge as it was', () => {
  const m = open(GATE, { angle: 450 }),
    before = file(m);
  let left = null;
  m.onChange((was) => (left = was));
  assert.throws(() =>
    m.transaction(() => {
      m.bricks = m.bricks.slice(1);
      throw Error('boom');
    }),
  );
  assert.equal(file(m), before);
  m.replace({ format: 'bricklab', version: 1, name: 'New', bricks: [] }, { build: {} });
  assert.equal(JSON.stringify(m.serialize(left)), before);
  assert.equal(m.joints.length, 0);
  m.undo();
  assert.equal(file(m), before);
});
test('a dry run and the edit agree, and what a caller does in a transaction of its own is judged too', () => {
  const m = open([...GATE, at('b', 'b11', 6, 3, -3)], { angle: 900 });
  for (const patch of [{ x: 1 }, { x: 3 }, { x: 5 }, { x: 5, z: 0 }, { z: 0, x: 2 }]) {
    const said = m.check({ update: [{ id: 'b', patch }] });
    if (said) refused(m, () => m.batch({ update: [{ id: 'b', patch }] }), said);
    else assert.equal(m.batch({ update: [{ id: 'b', patch }] }), null);
  }
  const before = file(m);
  assert.throws(() => m.transaction(() => (m.bricks = m.bricks.filter((b) => b.id !== 'post'))), {
    message: HINGE.apart,
  });
  assert.equal(file(m), before);
});
test('no floating point is asked for where an open hinge is judged', () => {
  for (const name of ['joints', 'hinge', 'check', 'connect']) {
    const text = readFileSync(new URL(`../dist/src/${name}.js`, import.meta.url), 'utf8');
    assert.ok(!/Math\.(sin|cos|tan|sqrt|hypot|PI|atan2)|radians/.test(text), name);
  }
});

// ---- Shapes that are no box, turned

test('the boxes a turned piece is made of are its plastic, half cell by half cell, for every part and quarter turn', () => {
  for (const { id } of [...PARTS, ...HINGES])
    for (let r = 0; r < 4; r++) {
      const s = model.shapeOf({ part: id, r }),
        body = boxesOf(s).filter((o) => !o.stud);
      for (let Z = 0; Z < 2 * s.d; Z++)
        for (let X = 0; X < 2 * s.w; X++)
          for (let y = 0; y < s.h; y++) {
            const [x, z, h] = [10 * X, 10 * Z, 8 * y],
              times = body.filter(
                (o) => o.x < x + 10 && x < o.x2 && o.z < z + 10 && z < o.z2 && o.y < h + 8 && h < o.y2,
              );
            assert.equal(times.length, (s.vol[Z * 2 * s.w + X] >> y) & 1, `${id} ${r}: ${X}, ${Z}, ${y}`);
            for (const o of times)
              assert.ok(o.x <= x && o.x2 >= x + 10 && o.z <= z && o.z2 >= z + 10 && o.y <= h && o.y2 >= h + 8);
          }
      assert.equal(
        boxesOf(s).length - body.length,
        s.studs.length + s.rails.length + s.sideStuds.reduce((n, f) => n + (f[0] === 'x' ? s.d : s.w), 0),
      );
      if (s.full) assert.equal(body.length, 1, 'a box stays one');
    }
});
test('a turned arm goes through a door frame, a window and an arch, and is stopped by what is in them', () => {
  const at90 = (...more) => turn(open([...GATE, ...more]), 900);
  assert.equal(at90(at('door', 'df46', 0, 0, -3)), null);
  assert.equal(at90(at('door', 'df46', 1, 0, -3)), 'Blocked by Door frame 1 × 4 × 6.', 'the post of the frame');
  assert.equal(at90(at('door', 'df46', 0, 3, -3)), 'Blocked by Door frame 1 × 4 × 6.', 'its sill');
  assert.equal(at90(at('door', 'df46', 0, 2, -3)), 'Blocked by Door frame 1 × 4 × 6.', 'and the rail on that');
  assert.equal(at90(at('door', 'df46', 0, 1, -3)), null);
  assert.equal(at90(at('window', 'wf43', 0, 0, -3)), null);
  assert.equal(at90(at('window', 'wf43', 0, 0, -3), at('pane', 'wp43', 0, 1, -3)), 'Blocked by Window pane 1 × 4 × 3.');
  // Under the crown of the arch there is room for the arm and its studs, and half a stud to the side only for the arm.
  assert.equal(at90(at('arch', 'a162', -2, 3, -3, 0, { dx: 10 })), null);
  assert.equal(at90(at('arch', 'a162', -1, 3, -3)), 'Blocked by Arch 1 × 6 × 2.');
  assert.equal(at90(at('brick', 'b16', -2, 3, -3, 0, { dx: 10 })), 'Blocked by Brick 1 × 6.');
});
test('a door frame lets the arm through a span of angles, and an arm lies free of an arch it goes over', () => {
  const m = open([...GATE, at('door', 'df46', 0, 0, -3)]),
    free = [];
  for (let a = 600; a <= 1200; a++) if (!m.check({ joints: [{ a: 'post', b: 'arm', angle: a }] })) free.push(a);
  assert.ok(free.includes(900) && free.length > 50 && free.length < 600);
  assert.equal(free.at(-1) - free[0] + 1, free.length, 'one span');
  assert.equal(
    turn(open([...GATE, at('arch', 'a14', 1, 0, -4, 1)]), 900),
    'Blocked by Arch 1 × 4.',
    'its studs reach the arm',
  );
  const high = GATE.map((b) => (b.y ? { ...b, y: 4 } : b));
  assert.equal(turn(open([...high, at('arch', 'a14', 1, 0, -4, 1)]), 900), null);
});
test('an arch, a frame and a bracket on the turning side turn as what they are', () => {
  const side = { assembly: 'leaf' },
    turning = (piece, ...more) =>
      turn(open([BASE, POST, { ...ARM, ...side }, { ...piece, ...side }, ...more], LEAF), 900);
  // The arch comes round to stand from z -8 to -4, over a brick in the middle of its opening.
  const arch = at('arch', 'a142', 5, 3, 0);
  assert.equal(turning(arch, at('under', 'b11', 1, 3, -7, 0, { dz: 10 })), null);
  assert.equal(turning(arch, at('under', 'b11', 1, 3, -7)), 'Blocked by Brick 1 × 1.');
  assert.equal(turning(at('door', 'df46', 5, 3, 0), at('under', 'b11', 1, 5, -7)), null);
  assert.equal(turning(at('door', 'df46', 5, 3, 0), at('under', 'b11', 1, 3, -7)), 'Blocked by Brick 1 × 1.');
});
test('beside a bracket there is room for a turned arm where the bracket has none of its plastic', () => {
  const s = model.shapeOf({ part: 'ku12', r: 0 }),
    // The arm at 90 degrees fills x 1 to 2. The bracket stands across its end, wall away from it or towards it.
    end = (y, r) => turn(open([...GATE, at('bracket', 'ku12', 1, y, -5, r)]), 900),
    solid = (y, r) => {
      const t = model.shapeOf({ part: 'ku12', r });
      // Its half cells in the last stud of the arm, plates 3 to 7 of the world with the studs of the arm.
      return [0, 1].some((X) => [2, 3].some((Z) => (t.vol[Z * 2 * t.w + X] << y) & 0b111000));
    };
  assert.ok(!s.full);
  let free = 0;
  for (let r = 0; r < 4; r++)
    for (let y = 0; y < 8; y++) {
      const said = end(y, r);
      if (solid(y, r)) assert.equal(said, 'Blocked by Bracket 1 × 2, up.', `${y} ${r}`);
      else if (said === null) free++;
    }
  assert.ok(free > 4);
});
test('no fall is let through a frame that has been turned into the way', () => {
  // The fall is asked of the whole way down, so what would stop inside an opening is not let in from above.
  const m = open(
    [
      BASE,
      POST,
      { ...ARM, assembly: 'leaf' },
      at('door', 'df46', 5, 3, 0, 0, { assembly: 'leaf' }),
      at('s', 'b11', 1, 22, -7),
    ],
    { ...LEAF, angle: 900 },
  );
  refused(m, () => m.setGravity(true), HINGE.gravity);
});

test('a piece of the turning side that is down on the plate has to come down on its studs again', () => {
  // The line stands half a stud off one way only, so a quarter turn takes a piece on whole studs off them.
  const at90 = (off) =>
    open(
      [
        at('j', 'j22', 0, 0, 0),
        { ...POST, y: 1, ...off },
        { ...ARM, y: 1, ...off, assembly: 'leaf' },
        at('foot', 'b11', 8, 0, 0, 0, { assembly: 'leaf' }),
      ],
      LEAF,
    );
  refused(at90({ dx: 10 }), (m) => turn(m, 900), HINGE.studs);
  assert.equal(turn(at90({ dx: 10 }), 1800), null);
  assert.equal(turn(at90({ dx: 10, dz: 10 }), 900), null);
});
test('what falls is asked about on all of its way down, and not only where it lands', () => {
  const up = (b) => (b.y ? { ...b, y: 9 } : b),
    m = open(
      [
        BASE,
        at('b2', 'b11', 0, 3, 0),
        at('b3', 'b11', 0, 6, 0),
        ...GATE.slice(1).map(up),
        at('rain', 'b11', 1, 14, -3),
      ],
      {
        angle: 900,
      },
    );
  refused(m, () => m.setGravity(true), HINGE.gravity);
  assert.equal(m.update('rain', { x: 3 }), null);
  assert.equal(m.setGravity(true), undefined);
  assert.equal(m.piece('rain').y, 0);
});
test('two arms on one line, two posts, or a post on another course make no hinge', () => {
  const m = open([
    POST,
    ARM,
    at('arm2', 'ha14', -3, 3, -1, 2),
    at('post2', 'hp11', 1, 3, -1, 2),
    at('low', 'hp11', 0, 0, 0),
  ]);
  refused(m, () => m.setJoint({ a: 'arm2', b: 'arm', angle: 450 }), HINGE.none);
  refused(m, () => m.setJoint({ a: 'post2', b: 'post', angle: 450 }), HINGE.none);
  refused(m, () => m.setJoint({ a: 'low', b: 'arm', angle: 450 }), HINGE.none);
});
test('limits that go round past a whole turn are read as the angles they are', () => {
  const line = { kind: 'hinge', px: 0, pz: 0, y: 0 },
    range = (r) => {
      const found = mate({ ...line, gender: 'f', r: 0 }, { ...line, gender: 'm', r, lo: -900, hi: 900 });
      return found && [found.lo, found.hi];
    };
  assert.deepEqual([0, 1, 2, 3].map(range), [[-900, 900], [-1800, 0], null, [0, 1800]]);
});
test('a piece that lands on its own side is told so, and not of the place the hinge needs', () => {
  const m = leaf();
  refused(m, () => m.update('top', { y: 3 }), 'Space is occupied');
});
test('a piece that is put into the turning group is asked about where it would be turned to', () => {
  const m = open([...SIDE, at('wall', 'b11', 1, 6, -4)], { ...LEAF, angle: 1800 }),
    into = (x) => ({ part: 'b11', x, y: 6, z: 0, r: 0, color: COLOR, assembly: 'leaf' });
  assert.equal(m.valid(into(2)), null);
  const wide = open([...SIDE, at('wall', 'b11', 1, 7, -2)], { ...LEAF, angle: 900 });
  refused(wide, () => wide.valid(into(2)), HINGE.way);
  refused(wide, () => wide.add(into(2)), HINGE.way);
});
test('Check finds a tower that only the closed arm joined to the rest', () => {
  const m = open([...GATE, at('tower', 'b11', 4, 0, 0)]),
    codes = () => diagnose(m.bricks, m).map((f) => f.code);
  assert.deepEqual(codes(), []);
  assert.equal(turn(m, 1800), null);
  assert.deepEqual(codes(), ['separate']);
});
test('a post that would fall to where a turned arm hinges on it as well is not let fall', () => {
  const side = { assembly: 'leaf' },
    m = open(
      [
        ...[BASE, POST, { ...ARM, ...side }, at('arm2', 'ha14', 3, 6, 0, 2, side)],
        ...[
          at('p0', 'b11', 7, 0, 0),
          at('p1', 'b11', 7, 3, 0),
          at('mid', 'b11', 7, 6, 0),
          at('post2', 'hp11', 7, 9, 0, 2),
        ],
      ],
      { ...LEAF, gravity: true, angle: 900 },
    );
  refused(m, () => m.batch({ remove: ['mid'] }), HINGE.falls);
  assert.equal(m.batch({ remove: ['mid', 'post2'] }), null);
});

// ---- What the review of gate 1 found

// A dense side: plates of 4 x 4 in bond on the arm, `side` studs square, and all the rest far off.
function dense(all, turned, side) {
  const out = [BASE, POST, { ...ARM, assembly: 'leaf' }];
  for (let y = 6, n = 0; n < turned; y++)
    for (let x = 1 + (y % 2) * 2; x + 4 <= side + 3 && n < turned; x += 4)
      for (let z = 2 - side + (y % 2) * 2; z + 4 <= 4 && n < turned; z += 4, n++)
        out.push(at(`t${n}`, 'p44', x, y, z, 0, { assembly: 'leaf' }));
  for (let y = 0; out.length < all; y++)
    for (let x = -62; x + 4 <= -10 && out.length < all; x += 4)
      for (let z = -60; z < 60 && out.length < all; z += 4) out.push(at(`s${out.length}`, 'p44', x, y, z));
  return out;
}
test('a turn asks for collision once for each cell a piece fills, however high and dense the turning side is', () => {
  for (const [all, turned, side] of [
    [2000, 1800, 20],
    [4000, 3600, 28],
  ]) {
    const m = open(dense(all, turned, side), { ...LEAF, plate: 0, gravity: true }),
      asked = (edit) => {
        const before = m.poseAsked;
        assert.equal(edit() ?? null, null);
        return m.poseAsked - before;
      };
    // Each is 4 x 4 studs, and is found once for each of those.
    const spent = asked(() => turn(m, 300));
    assert.ok(spent > 0 && spent <= 16 * all, `${spent} for ${all}`);
    assert.ok(asked(() => m.update(`s${all - 1}`, { x: -6, y: 0 })) <= 16 * all);
    // What moves nothing and joins nothing asks nothing, and walks nothing.
    const walks = m.supportPasses;
    assert.ok(asked(() => turn(m, 450)) > 0, 'another angle is asked about, and what is held is held at any');
    assert.equal(
      asked(() => turn(m, 450)),
      0,
    );
    assert.equal(
      asked(() => m.update('base', { color: '#ef6454' })),
      0,
    );
    assert.equal(
      asked(() => m.batch({ update: m.bricks.map((b) => ({ id: b.id, patch: { color: '#2895a6' } })) })),
      0,
    );
    assert.equal(
      asked(() => void m.transaction(() => (m.name = 'Other'), 'Rename')),
      0,
    );
    assert.equal(
      asked(() => m.update(`s${all - 2}`, { locked: true })),
      0,
    );
    assert.equal(m.supportPasses, walks);
    assert.equal(
      asked(() => m.remove(`s${all - 1}`)),
      0,
      'what goes joins nothing either',
    );
    assert.equal(m.joints[0].angle, 450);
    assert.equal(m.supportPasses, walks + 1);
    // What an open hinge holds, a closed one holds.
    assert.equal(
      asked(() => turn(m, 0)),
      0,
    );
    assert.equal(m.supportPasses, walks + 1);
    assert.equal(m.fallen, 0);
  }
});
test('the walk of an open build finds held what a walk without its index by height finds', () => {
  const bricks = dense(400, 300, 12).concat(at('air', 'b22', 40, 9, 40), at('air2', 'n11a', 40, 12, 40));
  assert.deepEqual(
    [...heldOpen(bricks, { side: new Set(), links: [] })].map((b) => b.id).sort(),
    [...model.heldSet(bricks, model.columns(bricks))].map((b) => b.id).sort(),
  );
});
test('when the whole turning side goes, what only it held comes down', () => {
  const m = open([POST, { ...ARM, assembly: 'leaf' }, at('leg', 'b11', 4, 0, 0, 0, { assembly: 'leaf' })], {
    ...LEAF,
    plate: 0,
    gravity: true,
    angle: 450,
  });
  assert.equal(m.batch({ remove: ['arm', 'leg'] }), null);
  assert.deepEqual([m.piece('post').y, m.fallen, m.joints.length], [0, 1, 0]);
  m.undo();
  assert.equal(m.batch({ remove: ['arm', 'leg'], update: [{ id: 'post', patch: { x: 5 } }] }), unheld(0));
});
test('a copy of a pattern does not turn, and none turns on one', () => {
  const m = open([at('loose', 'b11', -9, 0, -9), at('post', 'hp11', -9, 3, 0), at('arm', 'ha14', -8, 3, 0)]);
  assert.equal(m.addPattern({ sources: ['loose', 'post', 'arm'], count: '2', x: '9', y: '0', z: '0' }), null);
  const [post, arm] = ['hp11', 'ha14'].map((id) => m.bricks.find((b) => b.feature && b.part === id).id);
  refused(m, () => turn(m, 450, post, arm), HINGE.copy);
  refused(m, () => m.check({ joints: [{ a: post, b: arm, angle: 450 }] }), HINGE.copy);
  refused(m, () => turn(m, -450, arm, post), HINGE.copy);
  assert.equal(m.hingeOf([arm]), null);
  // A file that says so is not opened either.
  const file = { ...m.serialize(), joints: [{ a: post, b: arm, angle: 450 }] };
  assert.throws(() => validateProject(file), /^Error: Invalid joint$/);
  assert.equal(m.dissolvePattern(m.features[0].id), null);
  assert.equal(turn(m, 450, post, arm), null);
});
test('an arm of its own on a post that is a copy does not turn, nor one whose side has a copy in it', () => {
  const m = open([at('p', 'hp11', -9, 3, 0), at('arm', 'ha14', 1, 3, 0)]);
  assert.equal(m.addPattern({ sources: ['p'], count: '2', x: '9', y: '0', z: '0' }), null);
  refused(m, () => turn(m, 450, m.bricks.at(-1).id, 'arm'), HINGE.copy);
  const file = open([POST, { ...ARM, assembly: 'leaf' }, at('b', 'b11', 9, 0, 9)], LEAF).serialize();
  file.features = [{ id: 'f', name: 'P', sources: ['b'], count: '2', x: '3', y: '0', z: '0' }];
  file.bricks.push(at('f/1/0', 'b11', 12, 0, 9, 0, { feature: 'f', assembly: 'leaf' }));
  const n = new Model();
  n.replace(file);
  refused(n, () => turn(n, 450), HINGE.copy);
});
test('a hinge is not closed by giving its arm another id', () => {
  const m = open(GATE, { angle: 450 });
  refused(m, () => m.batch({ update: [{ id: 'arm', patch: { id: 'other' } }] }), HINGE.apart);
  refused(m, () => m.batch({ update: [{ id: 'post', patch: { id: 'other' } }] }), HINGE.apart);
});
test('a second pair is not mirrored apart while the first is open, and the reason is the one it has closed', () => {
  const second = [at('p2', 'hp11', 0, 0, 9), at('a2', 'ha14', 1, 0, 9)],
    all = [...GATE, ...second, at('wall', 'b11', -9, 0, 9)];
  for (const angle of [0, 900]) {
    const m = open(all, { angle });
    assert.equal(m.joints.length, angle ? 1 : 0);
    const flip = mirrored(second, 'x');
    refused(m, () => m.batch({ update: flip }), HINGE.mirror);
    refused(m, () => m.check({ update: flip }), HINGE.mirror);
    // Said before a place that is taken, open and closed alike.
    const onto = flip.map(({ id, patch }) => ({ id, patch: { ...patch, x: patch.x - 9 } }));
    refused(m, () => m.batch({ update: onto }), HINGE.mirror);
  }
});
test('a closed hinge whose mirror image is none is not mirrored, and the reason is given', () => {
  for (const gravity of [false, true]) {
    const m = open(GATE, { gravity });
    refused(m, () => m.batch({ update: mirrored(m.bricks, 'x') }), HINGE.mirror);
    refused(m, () => m.check({ update: mirrored(m.bricks, 'x') }), HINGE.mirror);
    refused(
      m,
      () => m.addPattern({ kind: 'mirror', axis: 'x', at: '-3', sources: ['base', 'post', 'arm'] }),
      HINGE.mirror,
    );
    assert.equal(m.batch({ update: rotated(m.bricks) }), null);
    assert.ok(m.hingeOf(['arm']));
  }
  // The arm alone is moved away, as it always could be, and one across the line it can be mirrored on stays a hinge.
  const m = open([POST, ARM]);
  assert.equal(m.batch({ update: moved([ARM], { x: 3 }) }), null);
  const n = open([POST, ARM]);
  assert.equal(n.batch({ update: mirrored(n.bricks, 'z') }), null);
  assert.ok(n.hingeOf(['arm']));
});
test('the piece in the way is named by where it stands and not by its place in the list', () => {
  const over = GATE.map((b) => ({ ...b, y: b.y && 6 })).concat(at('b2', 'b11', 0, 3, 0)),
    // Each of them is in the way by itself, and they are listed as they are to be named.
    walls = [
      at('w1', 'b11', 3, 5, -2),
      at('w2', 'p11', 2, 8, -2),
      at('w3', 't11', 2, 8, -1),
      at('w4', 'j22', 3, 8, -2),
    ];
  for (let k = 0; k < walls.length; k++) {
    const name = `Blocked by ${model.fullName(part(walls[k].part))}.`,
      left = walls.slice(k);
    assert.equal(turn(open([...over, walls[k]]), 450), name);
    for (const list of [left, [...left].reverse(), [...left.slice(1), left[0]]])
      for (const all of [
        [...over, ...list],
        [...list, ...over],
      ])
        assert.equal(turn(open(all), 450), name);
  }
  // And of the turning side whichever piece meets it, first in the list or last.
  const side = [{ ...ARM, assembly: 'leaf' }, at('t', 'b11', 4, 6, 0, 0, { assembly: 'leaf' })],
    two = [at('low', 'p11', 2, 4, -2), at('high', 't11', 3, 7, -3)];
  for (const list of [side, [...side].reverse()])
    assert.equal(turn(open([BASE, POST, ...list, ...two], LEAF), 450), 'Blocked by Plate 1 × 1.');
  // A place that is taken is taken, whether or not the hinge needs it as well.
  const put = { part: 'b12', x: 4, y: 3, z: 0, r: 0, color: COLOR };
  for (const list of [
    [...GATE, at('w', 'b11', 5, 3, 0)],
    [at('w', 'b11', 5, 3, 0), ...GATE],
  ])
    refused(open(list, { angle: 900 }), (m) => m.valid(put), 'Space is occupied');
});
test('what a record of a hinge holds beside its own fields is carried', () => {
  const data = { ...open(GATE, { angle: 450 }).serialize() };
  data.joints = [{ note: { by: ['them'] }, a: 'post', b: 'arm', angle: 450, spring: 3 }];
  const m = new Model();
  m.replace(structuredClone(data));
  assert.equal(file(m), JSON.stringify(data));
  data.joints[0].note.by.push('later');
  assert.deepEqual(m.serialize().joints[0].note, { by: ['them'] }, 'a copy of its own');
  data.joints[0].note.by.pop();
  assert.equal(turn(m, 600), null);
  assert.deepEqual(m.serialize().joints, [{ ...data.joints[0], angle: 600 }]);
  assert.equal(JSON.stringify(m.serialize().joints), JSON.stringify([{ ...data.joints[0], angle: 600 }]));
  m.undo();
  assert.equal(file(m), JSON.stringify(data));
});
test('a list of joints that is none is refused with a reason and throws nothing', () => {
  const m = open(GATE, { angle: 450 }),
    shut = open();
  for (const joints of [null, [null], {}, 'x', 7, [[]], ['x'], new Array(1), [undefined]])
    for (const by of [m, shut]) {
      refused(by, () => by.batch({ joints }), HINGE.bad);
      refused(by, () => by.check({ joints }), HINGE.bad);
    }
  refused(shut, () => shut.batch({ joints: [{}] }), HINGE.none);
  refused(shut, () => turn(shut, 450n), HINGE.angle);
});
test('how many hinges an opening closed is said of that step only', () => {
  const air = open([POST, ARM], { angle: 450 }).serialize(),
    opened = () => {
      const m = new Model({ gravity: true });
      m.replace(structuredClone(air));
      assert.equal(m.closed, 1);
      return m;
    };
  const undone = opened();
  undone.undo();
  assert.equal(undone.closed, 0);
  const edited = opened();
  assert.equal(edited.update('post', { x: 99 }) === null, false);
  assert.equal(edited.closed, 1, 'a refused edit is no step');
  assert.throws(() =>
    edited.transaction(() => {
      throw Error('no');
    }),
  );
  assert.equal(edited.closed, 1);
  assert.equal(edited.update('post', { color: '#ef6454' }), null);
  assert.equal(edited.closed, 0);
});

test('a hinge holds both ways: an arm on a leg of its own holds a post in the air', () => {
  const m = open([POST, { ...ARM, assembly: 'leaf' }, at('leg', 'b11', 4, 0, 0, 0, { assembly: 'leaf' })], {
    ...LEAF,
    plate: 0,
    gravity: true,
  });
  assert.equal(turn(m, 450), null);
  assert.deepEqual([m.piece('post').y, m.fallen], [3, 0]);
  assert.deepEqual(
    diagnose(m.bricks, m).filter((f) => f.code === 'floating'),
    [],
  );
});
test('what may be put down beside a turned arm is what the file may be opened with', () => {
  // Side studs reach out of the cells their brick stands in, on either side of the question.
  const arms = [GATE, [BASE, POST, { ...ARM, assembly: 'leaf' }, at('n', 'n11a', 4, 6, 0, 0, { assembly: 'leaf' })]];
  let [yes, no] = [0, 0];
  for (const bricks of arms)
    for (const angle of [200, 450, 900, 1370]) {
      const m = open(bricks, { ...LEAF, assemblies: bricks === GATE ? [] : LEAF.assemblies, angle }),
        data = m.serialize();
      for (const y of [3, 6])
        for (let x = -5; x < 7; x++)
          for (let z = -7; z < 4; z++)
            for (const dx of [0, 10]) {
              const b = { part: 'n11a', x, y, z, r: 0, color: COLOR, ...(dx && { dx }) };
              if (m.fits(b)) continue;
              const why = m.valid(b);
              let opens = true;
              try {
                validateProject({ ...data, bricks: [...data.bricks, { ...b, id: 'new' }] });
              } catch {
                opens = false;
              }
              assert.equal(why, opens ? null : HINGE.way, `${angle}: ${x}, ${y}, ${z}, ${dx}`);
              if (opens) yes++;
              else no++;
            }
    }
  assert.ok(yes > 500 && no > 50);
});
test('no piece is overlooked for standing in cells the turned one does not come to', () => {
  // Side stud to side stud there are 8 twentieths between two walls. Asked again of every box of both, without the cells.
  const arm = [BASE, POST, { ...ARM, assembly: 'leaf' }, at('n', 'n11a', 4, 6, 0, 0, { assembly: 'leaf' })],
    boxes = (b) => boxesAt(model.bounds(b)),
    turned = arm.slice(2).flatMap(boxes);
  let near = 0;
  for (let angle = 25; angle < 1800; angle += 35)
    for (let x = -5; x < 7; x++)
      for (let z = -6; z < 3; z++)
        for (const off of [{}, { dx: 10 }, { dz: 10 }]) {
          const wall = at('wall', 'n11a', x, 6, z, 0, off),
            m = new Model();
          try {
            m.replace(doc([...arm, wall], LEAF));
          } catch {
            continue;
          }
          const meet = turned.some((p) =>
              boxes(wall).some((q) => p.y < q.y2 && q.y < p.y2 && meets(p, q, 20, 0, angle)),
            ),
            why = turn(m, angle);
          // Beside the arm it grips it by its side studs, and that is said too.
          assert.equal(
            why?.replace(` ${HINGE.grouped}`, '') ?? null,
            meet ? `Blocked by ${model.fullName(part('n11a'))}.` : null,
            `${angle}: ${x}, ${z}`,
          );
          near += meet;
        }
  assert.ok(near > 100);
});
test('opening the closed version of the same build closes the hinge, and undo opens it', () => {
  const m = open(),
    shut = m.serialize();
  assert.equal(turn(m, 450), null);
  const wide = file(m);
  m.replace(structuredClone(shut));
  assert.equal(m.joints.length, 0);
  assert.equal(file(m), JSON.stringify(shut));
  m.undo();
  assert.equal(file(m), wide);
});
test('a piece of the turning side that is asked about in another place is still one of its group', () => {
  const m = leaf(),
    place = (x, z = 0) => ({ part: 'b11', x, y: 6, z, r: 0, color: COLOR });
  assert.equal(m.valid(place(2), 'top'), null);
  assert.equal(m.update('top', place(2)), null);
  const wall = open([...SIDE, at('wall', 'b11', 1, 7, -2)], { ...LEAF, angle: 900 });
  refused(wall, () => wall.valid(place(2), 'top'), HINGE.way);
  refused(wall, () => wall.update('top', { x: 2 }), HINGE.way);
});
test('a stud is a block of 12 by 12 and a plate, and a side stud one of 10 by 10 that reaches out 4', () => {
  const studs = (part, r = 0) => boxesOf(model.shapeOf({ part, r })).filter((o) => o.stud);
  assert.deepEqual(studs('b11'), [{ x: 4, z: 4, x2: 16, z2: 16, y: 24, y2: 32, stud: true }]);
  assert.deepEqual(
    studs('n11o')
      .slice(1)
      .map(({ x, x2, z, z2, y, y2 }) => [x, x2, z, z2, y, y2]),
    [
      [-4, 0, 5, 15, 7, 17],
      [20, 24, 5, 15, 7, 17],
    ],
  );
});
test('a pattern whose copies fall when the hinge opens dissolves, and what is left opens again', () => {
  // The source comes down to the ground, and its copy on a tile that lies there.
  const up = [at('b2', 'b11', 0, 3, 0), ...GATE.slice(1).map((b) => ({ ...b, y: 6 }))],
    on = [at('p1', 'p11', 4, 9, 0), at('src', 'b11', 4, 10, 0), at('p2', 'p11', 2, 9, 0), at('low', 't11', 2, 0, 0)],
    m = open([BASE, ...up, ...on], { gravity: true, plate: 0 });
  assert.equal(m.addPattern({ sources: ['src'], count: '2', x: '-2', y: '0', z: '0' }), null);
  const before = file(m);
  assert.equal(turn(m, 1800), null);
  assert.deepEqual([m.dissolved, m.features.length, m.bricks.some((b) => b.feature)], [1, 0, false]);
  const back = new Model({ gravity: true });
  back.replace(JSON.parse(file(m)));
  assert.equal(file(back), file(m));
  m.undo();
  assert.equal(file(m), before);
});
test('the solver does not lean on what is turned away', () => {
  const bricks = [...GATE, at('t0', 'b11', 5, 0, 0), at('t1', 'b11', 5, 3, 0)],
    ask = (m) => solve(m, { part: 'b12', r: 0, color: COLOR, target: m.piece('t1'), point: { x: 5, y: 2.4, z: 0.5 } }),
    shut = ask(open(bricks)),
    wide = ask(open(bricks, { angle: 900 }));
  assert.deepEqual(shut.spot, wide.spot);
  assert.deepEqual([shut.spot.x, shut.spot.y, shut.ok, wide.ok], [4, 6, true, true]);
  assert.deepEqual([shut.why, wide.why], ['Locks 2 studs onto 2 pieces', 'Locks 1 stud onto Brick 1 × 1']);
});
test('an edit that brings groups of its own is judged by those', () => {
  // As one group with the brick on it the arm is stopped, and alone it is not.
  const m = open([...SIDE, at('high', 'b11', 1, 6, -4)], LEAF),
    joints = [{ a: 'post', b: 'arm', angle: 890 }];
  refused(m, () => m.batch({ joints: [{ a: 'post', b: 'arm', angle: 890 }] }), 'Blocked by Brick 1 × 1.');
  assert.equal(m.check({ joints, assemblies: [] }), 'Blocked by Brick 1 × 1.', 'the arm has studs');
  const n = open([...SIDE, at('high', 'b11', 1, 7, -4)], LEAF);
  refused(n, () => n.batch({ joints }), 'Blocked by Brick 1 × 1.');
  assert.equal(n.batch({ joints, assemblies: [] }), null);
  assert.deepEqual([...n.turned], ['arm']);
  const wide = leaf();
  refused(wide, () => wide.batch({ assemblies: [] }), HINGE.apart);
});
test('side studs may stand out over the edge of the plate, as they may on a closed build', () => {
  const m = open(
    [BASE, POST, { ...ARM, assembly: 'leaf' }, at('n', 'n11a', 4, 6, 0, 0, { assembly: 'leaf' })].map((b) => ({
      ...b,
      z: b.z - 12,
    })),
    { ...LEAF },
  );
  assert.equal(turn(m, 900), null);
  assert.equal(m.batch({ update: moved(m.bricks, { z: -1 }) }), 'The turning side would go over the edge of the plate');
});
test('the corner that a part has not got may be over the edge', () => {
  // A brick with a corner cut off goes where a whole one of its size would be past the edge of the plate.
  const at45 = (part, r, z) =>
      turn(
        open(
          [BASE, POST, { ...ARM, assembly: 'leaf' }, at('c', part, 4, 6, 0, r, { assembly: 'leaf' })].map((b) => ({
            ...b,
            z: b.z + z,
          })),
          LEAF,
        ),
        450,
      ),
    found = [0, 1, 2, 3].flatMap((r) =>
      Array.from({ length: 6 }, (_, i) => -9 - i).filter(
        (z) => at45('cb22', r, z) === null && at45('b22', r, z) !== null,
      ),
    );
  assert.ok(found.length > 0);
});
test('a second pair on the same line has its own say about how far the side turns', () => {
  const side = { assembly: 'leaf' },
    // Above, the arm stands a quarter round from its post, which gives it a quarter each way.
    upper = [at('mid', 'b11', 0, 6, 0), at('post2', 'hp11', 0, 9, -1, 3), at('arm2', 'ha14', 1, 9, 0, 0, side)],
    m = open([BASE, POST, { ...ARM, ...side }, ...upper], LEAF);
  const { lo, hi } = m.hingeOf(['post2']);
  assert.ok(hi - lo === 1800 && lo !== 0 && hi !== 0, `${lo} to ${hi}`);
  refused(m, () => turn(m, 1350), HINGE.another);
  assert.equal(turn(m, 450), null);
});
test('a piece that a caller puts into the list itself is seen by the next question', () => {
  const m = open([...SIDE.slice(0, 4), at('stay', 'b11', 9, 0, 9)], { ...LEAF, angle: 900 });
  assert.equal(m.turned.size, 2);
  const list = m.bricks;
  m.transaction(() => m.bricks.push(at('new', 'b11', 2, 6, 0, 0, { assembly: 'leaf' })), 'By hand');
  assert.equal(m.bricks, list, 'the very list');
  assert.deepEqual([...m.turned], ['arm', 'top', 'new']);
});
test('a pattern in a turned file whose copies fall as it opens dissolves', () => {
  const m = open([...GATE, at('src', 'b11', 9, 3, 9), at('low', 't11', 11, 0, 9)], { angle: 900 });
  assert.equal(m.addPattern({ sources: ['src'], count: '2', x: '2', y: '0', z: '0' }), null);
  const back = new Model({ gravity: true });
  back.replace(m.serialize());
  assert.deepEqual([back.closed, back.joints.length, back.features.length], [0, 1, 0]);
  assert.ok(!back.bricks.some((b) => b.feature));
  assert.deepEqual([back.piece('src').y, back.bricks.at(-1).y], [0, 1]);
});
test('an edit that patches and deletes the same half of a hinge deletes it, as it does with any piece', () => {
  for (const id of ['post', 'arm']) {
    const m = open([POST, ARM, at('b', 'b11', 9, 0, 9)]);
    assert.equal(m.batch({ update: moved(m.bricks, { x: 1 }), remove: [id] }), null);
    assert.equal(m.bricks.length, 2);
  }
});
test('two halves that are moved apart in one edit go apart, as they always could', () => {
  const m = open([POST, ARM]);
  const update = [...moved([POST], { z: 3 }), ...moved([ARM], { x: 3 })];
  assert.equal(m.batch({ update }), null);
  assert.deepEqual([m.piece('post').z, m.piece('arm').x], [3, 4]);
});
test('a pair that is moved whole while another piece of the edit is deleted is not taken for a mirrored one', () => {
  const m = open([at('p2', 'hp11', 0, 0, 9), POST, ARM]);
  assert.equal(m.batch({ update: moved(m.bricks, { x: 1 }), remove: ['p2'] }), null);
  assert.ok(m.hingeOf(['arm']));
  // And one that is mirrored is found out beside a deletion too.
  const n = open([at('p2', 'hp11', 0, 0, 9), ...GATE]);
  refused(
    n,
    () => n.batch({ update: mirrored(GATE, 'x').concat(moved([n.piece('p2')], { x: 1 })), remove: ['p2'] }),
    HINGE.mirror,
  );
});
test('no more pieces are looked at than are near, counted from outside in both walks', () => {
  for (const [all, turned, side] of [
    [2000, 1800, 20],
    [4000, 3600, 28],
  ]) {
    let looks = 0;
    // Every look at a piece asks what part it is. A plate has 16 cells, and near its height ten plates or so are over each.
    const bricks = dense(all, turned, side).map(({ part: id, ...b }) => ({
        ...b,
        get part() {
          looks++;
          return id;
        },
      })),
      frame = { ...frameOf(bricks, LEAF.assemblies, { a: 'post', b: 'arm', angle: 300 }) };
    looks = 0;
    assert.equal(heldOpen(bricks, frame).size, all);
    assert.ok(looks > all && looks <= 200 * all, `held: ${looks} for ${all}`);
    // Every piece that is read out of a column, however it is read.
    let read = 0;
    const index = model.columns(bricks),
      counted = new Map(
        [...index].map(([k, list]) => [
          k,
          new Proxy(list, {
            get: (o, key) => (typeof key === 'string' && /^\d+$/.test(key) && read++, Reflect.get(o, key)),
          }),
        ]),
      );
    assert.equal(blocked(frame, counted, 0), null);
    assert.ok(read > 0 && read <= 16 * all, `in the way: ${read} for ${all}`);
  }
});
test('an entry without a patch changes nothing, and hides no mirrored pair', () => {
  const second = [at('p2', 'hp11', 0, 0, 9), at('a2', 'ha14', 1, 0, 9)];
  for (const angle of [0, 450])
    for (const none of [{ id: 'post' }, { id: 'post', patch: null }, { id: 'base' }]) {
      const m = open([...GATE, ...second], { angle }),
        flip = [none, ...mirrored(second, 'x')];
      refused(m, () => m.batch({ update: flip }), HINGE.mirror);
      refused(m, () => m.check({ update: flip }), HINGE.mirror);
      assert.equal(m.batch({ update: [none, ...moved(second, { x: 3 })] }), null);
      assert.deepEqual([m.piece('post').x, m.piece('p2').x, m.piece('a2').x], [0, 3, 4]);
    }
});
test('a half that is no sound piece after the edit is an invalid brick, whatever else the edit patches', () => {
  const second = [at('p2', 'hp11', 0, 0, 9), at('a2', 'ha14', 1, 0, 9)],
    bad = [
      { r: 9 },
      { r: -1 },
      { r: 0.5 },
      { r: undefined },
      { r: '1' },
      { part: 'nope' },
      { part: undefined },
      { x: NaN },
    ];
  for (const angle of [0, 450])
    for (const patch of bad) {
      const m = open([...GATE, ...second], { angle }),
        update = [{ id: 'p2', patch }, ...[POST, second[1]].map(({ id }) => ({ id, patch: { color: '#ef6454' } }))];
      refused(m, () => m.batch({ update }), 'Invalid brick');
      refused(m, () => m.check({ update }), 'Invalid brick');
    }
});
test('while a hinge is open no piece is given another id, or none', () => {
  for (const gravity of [false, true])
    for (const id of ['arm', 'post', 'base', 'far'])
      for (const next of [null, undefined, '', 0, 'other', 'arm', 'far']) {
        if (next === id) continue;
        const m = open([...GATE, at('far', 'b11', 9, 0, 9)], { gravity, angle: 450 }),
          update = [{ id, patch: { id: next } }];
        refused(m, () => m.batch({ update }), HINGE.apart);
        refused(m, () => m.update(id, { id: next }), HINGE.apart);
      }
  // Its own id is none that is new, and one that is opened in the same edit is open too.
  const m = open([...GATE, at('far', 'b11', 9, 0, 9)]);
  const joints = [{ a: 'post', b: 'arm', angle: 450 }];
  refused(m, () => m.batch({ joints, update: [{ id: 'far', patch: { id: null } }] }), HINGE.apart);
  assert.equal(m.batch({ joints, update: [{ id: 'far', patch: { id: 'far', x: 8 } }] }), null);
  assert.equal(m.update('far', { id: 'far', x: 7 }), null);
  assert.equal(m.joints.length, 1);
});
test('a hinge with all that came later beside it writes the number of the hinge, open and closed, and opens again', () => {
  const [frame, sheet] = [part('wf43'), part('wp43')].map((p) => p?.id);
  assert.ok(frame && sheet);
  const more = {
    colour: [at('c', 'b11', -9, 0, 9, 0, { color: '#c31826' })],
    finish: [at('f', 'b11', -9, 0, 6, 0, { finish: 'metallic' })],
    half: [at('h', 'b11', -9, 0, 3, 0, { dx: 10 })],
    window: [at('w', frame, 6, 0, 9), at('s', sheet, 6, 1, 9)],
  };
  more.all = Object.values(more).flat();
  // On the hinge itself as well, both sides of it.
  const painted = [
    BASE,
    { ...POST, color: '#22407c', finish: 'metallic' },
    { ...ARM, color: '#bcc7ce', finish: 'transparent' },
  ];
  for (const [name, list] of Object.entries(more))
    for (const hinge of [GATE, painted, painted.map((b) => ({ ...b, dx: 10 }))])
      for (const gravity of [false, true])
        for (const angle of [0, 450]) {
          const m = open([...hinge, ...list], { gravity, angle }),
            saved = m.serialize(),
            back = new Model({ gravity });
          assert.equal(saved.version, HINGE_VERSION, name);
          back.replace(JSON.parse(JSON.stringify(saved)));
          assert.equal(file(back), JSON.stringify(saved), name);
          assert.deepEqual([back.joints.length, back.closed], [angle ? 1 : 0, 0], name);
        }
  // Without the two hinge parts the number is the one it was.
  assert.equal(open([BASE, ...more.all]).serialize().version, 8);
  assert.equal(open([BASE, ...more.window]).serialize().version, 7);
});

test('a run of presses on a hinge is one step that is called by its last angle, and other runs keep their first name', () => {
  const m = open(),
    press = (angle) => m.setJoint({ a: 'post', b: 'arm', angle }, null, 'hinge:post:arm'),
    before = m.past.length;
  for (const angle of [150, 300, 450]) assert.equal(press(angle), null);
  assert.deepEqual([m.past.length - before, m.undoLabel], [1, 'Turn hinge to 45°']);
  assert.equal(press(0), null);
  assert.deepEqual([m.past.length - before, m.undoLabel], [1, 'Close hinge']);
  m.undo();
  assert.equal(m.joints.length, 0);
  assert.equal(m.redoLabel ?? 'Close hinge', 'Close hinge');
  const other = new Model();
  other.transaction(() => (other.name = 'a'), 'First', 'run');
  other.transaction(() => (other.name = 'b'), 'Second', 'run');
  assert.equal(other.undoLabel, 'First');
});
