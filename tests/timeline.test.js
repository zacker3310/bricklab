// The steps the history bar shows: which of them belong to the build on the plate, what kind each is, and which marks
// are in sight.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Model, COLORS, starter } from '../dist/src/model.js';
import { barLayout, kindOf, marksInSight, timeline } from '../dist/src/timeline.js';
const color = COLORS[0][1],
  at = (x, z = 0) => ({ part: 'b22', x, y: 0, z, r: 0, color });

test('the steps are listed from the oldest, with those that were undone behind them', () => {
  const m = new Model();
  assert.deepEqual(timeline(m), { at: 0, n: 0, labels: [] });
  m.add(at(0));
  m.update(m.bricks[0].id, { color: COLORS[1][1] });
  m.update(m.bricks[0].id, { x: 4 });
  const labels = ['Place Brick 2 × 2', 'Paint Brick 2 × 2', 'Move Brick 2 × 2'];
  assert.deepEqual(timeline(m), { at: 3, n: 3, labels });
  m.undo();
  m.undo();
  assert.deepEqual(timeline(m), { at: 1, n: 3, labels });
  m.go(-1);
  assert.deepEqual(timeline(m), { at: 0, n: 3, labels });
  m.add(at(8));
  assert.deepEqual(timeline(m), { at: 1, n: 1, labels: ['Place Brick 2 × 2'] });
});
test('the steps of the build before this one are not among them, on either side', () => {
  const m = new Model();
  m.add(at(0));
  m.add(at(4));
  m.replace(starter('tower'), { label: 'Open project', build: {} });
  assert.deepEqual(timeline(m), { at: 0, n: 0, labels: [] });
  m.update(m.bricks[0].id, { color: COLORS[2][1] });
  assert.equal(timeline(m).n, 1);
  // Back over the opening: the steps of the other build again, and none of this one.
  m.go(-2);
  const { at: here, n } = timeline(m);
  assert.deepEqual([here, n], [2, 2]);
  assert.equal(m.future.length, 2);
  // A document put in place of this build's own, as restoring a version does, is a step like any other.
  m.replace(starter('tower'), { label: 'Restore version' });
  assert.deepEqual(timeline(m).labels.at(-1), 'Restore version');
  assert.equal(timeline(m).n, 3);
});
test('eighty steps are kept, and walking to any of them is one change', () => {
  const m = new Model();
  for (let i = 0; i < 90; i++) m.add(at((i % 15) * 2 - 15, Math.floor(i / 15) * 2 - 10));
  const all = timeline(m);
  assert.deepEqual([all.at, all.n], [80, 80]);
  let heard = 0;
  m.onChange(() => heard++);
  m.go(25 - all.at);
  assert.equal(heard, 1);
  assert.deepEqual([timeline(m).at, timeline(m).n, m.bricks.length], [25, 80, 35]);
});
test('every label the studio gives a step has the kind of what was done, and another has none', () => {
  for (const [kind, ...labels] of [
    ['build', 'Place Brick 2 × 4', 'Place 3 pieces', 'Replace 12 pieces', 'Add Pattern 1'],
    ['copy', 'Copy 2 pieces', 'Array of 3', 'Mirror copy of 2 pieces'],
    ['move', 'Move Brick 2 × 4', 'Move 3 pieces', 'Raise Plate 1 × 1', 'Lower Plate 1 × 1'],
    ['rotate', 'Rotate Brick 2 × 4', 'Turn 3 pieces', 'Mirror 2 pieces'],
    ['paint', 'Paint Brick 2 × 4', 'Paint 12 pieces', 'Change the finish of Tile 1 × 1'],
    ['delete', 'Delete Brick 2 × 4', 'Delete 3 pieces'],
    ['lock', 'Lock 3 pieces'],
    ['unlock', 'Unlock Brick 2 × 4'],
    ['group', 'Group 2', 'Ungroup Tower', 'Rename to Car', 'Move 2 pieces to Car', 'Move 2 pieces out of groups'],
    [null, 'Assistant edit', 'Gravity on', 'Restore version', 'Moving house', 'Edit steps', '', 'toString'],
  ])
    for (const label of labels) assert.equal(kindOf(label), kind, label);
});
test('an edit of the building steps is a plain dot, because it moves and places nothing', () => {
  for (const label of [
    'Move 1 piece earlier',
    'Move 3 pieces later',
    'Move 2 pieces to step 12',
    'Move step 3 earlier',
    'Join steps 2 and 3',
    'New step 4',
    'Replace steps',
    'Automatic steps',
    'Rename sub-build',
    'Note on step 2',
    'Keep view for step 2',
  ])
    assert.equal(kindOf(label), null, label);
});
test('a change of the build plate has a mark of its own', () => {
  const m = new Model();
  for (const plate of [48, 0, 32]) m.setPlate(plate);
  assert.deepEqual(timeline(m).labels.map(kindOf), ['grid', 'grid', 'grid']);
});

const SCREENS = [
  // width, height, mode, and where the dock or the rail leaves room
  [1440, 900, 'desktop'],
  [760, 520, 'desktop'],
  [390, 844, 'portrait'],
  [320, 568, 'portrait'],
  [820, 1180, 'portrait'],
  [844, 390, 'landscape'],
  [568, 320, 'landscape'],
];
test('the marks are a fingertip wide on every touch screen, whole, side by side and inside the bar', () => {
  for (const [w, h, mode] of SCREENS)
    for (const n of [1, 5, 80]) {
      const bar = barLayout(
          { w, h, mode, safe: { l: 0, r: 0, t: 0, b: 0 }, dockY: mode === 'portrait' ? h - 84 : h },
          n,
        ),
        { box, track, pitch, fits } = bar,
        name = `${w} x ${h}, ${n} steps`;
      assert.ok(pitch >= (mode === 'desktop' ? 34 : 44), `${name}: ${pitch} wide`);
      assert.ok(track.h >= 44, name);
      assert.ok(Number.isInteger(fits) && fits >= Math.min(5, n + 1) && fits <= n + 1, `${name}: ${fits} fit`);
      assert.ok(fits * pitch <= track.w + 0.01, name);
      assert.ok(track.x >= box.x && track.x + track.w <= box.x + box.w && box.x >= 0 && box.x + box.w <= w, name);
      assert.ok(track.y >= box.y && track.y + track.h <= box.y + box.h && box.y + box.h <= h, name);
      for (const b of [bar.back, bar.forward, bar.done].filter(Boolean)) {
        assert.ok(b.w >= 44 && b.h >= 44, name);
        assert.ok(b.x >= box.x && b.x + b.w <= box.x + box.w, name);
        assert.ok(b.x + b.w <= track.x || b.x >= track.x + track.w || b.y + b.h <= track.y, `${name}: off the track`);
      }
    }
});
test('the marks in sight are whole ones, and the step the build is at is brought among them', () => {
  // 81 marks for 80 steps, 8 of them in sight.
  assert.equal(marksInSight({ n: 80, fits: 8, first: 0, at: 80 }), 73);
  assert.equal(marksInSight({ n: 80, fits: 8, first: 73, at: 75 }), 73, 'in sight already');
  assert.equal(marksInSight({ n: 80, fits: 8, first: 73, at: 40 }), 36);
  assert.equal(marksInSight({ n: 80, fits: 8, first: 73, at: 0 }), 0);
  assert.equal(marksInSight({ n: 80, fits: 8, first: 30.4 }), 30, 'scrolled by hand it may be out of sight');
  assert.equal(marksInSight({ n: 80, fits: 8, first: 900 }), 73);
  assert.equal(marksInSight({ n: 80, fits: 8, first: -3 }), 0);
  assert.equal(marksInSight({ n: 3, fits: 8, first: 2, at: 3 }), 0);
});
