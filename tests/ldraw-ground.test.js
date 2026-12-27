// The ground an LDraw file of another program gets: the smallest one that holds the whole build, and what is said of a file
// that brings steps of its own.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Model, bounds } from '../dist/src/model.js';
import { exportLdraw, importLdraw } from '../dist/src/ldraw.js';
import { readLdraw, stepNote } from '../dist/src/exchange.js';

// A line that places a 2 by 4 brick, 4 studs along x, its middle `x` and `z` studs from the origin and `up` bricks high.
const brick = (x, z, up = 0, turned = false) =>
  `1 4 ${x * 20} ${-24 * up} ${z * 20} ${turned ? '0 0 1 0 1 0 -1 0 0' : '1 0 0 0 1 0 0 0 1'} 3001.dat`;
const one = (x, z) => `1 4 ${x * 20 + 10} 0 ${z * 20 + 10} 1 0 0 0 1 0 0 0 1 3005.dat`;
const file = (...lines) => ['0 A Wall of Another Program', ...lines].join('\n');
// A row of single bricks over `n` studs from `from`, along x or z.
const row = (n, { from = 0, along = 'x' } = {}) =>
  file(
    ...[...new Set(Array.from({ length: Math.ceil(n / 4) + 1 }, (_, i) => Math.min(i * 4, n - 1)))].map((at) =>
      along === 'x' ? one(from + at, 0) : one(0, from + at),
    ),
  );
const span = (bricks, a) => [
  Math.min(...bricks.map((b) => bounds(b)[a])),
  Math.max(...bricks.map((b) => bounds(b)[a + '2'])),
];

test('a file wider than 32 studs gets the smallest ground that holds all of it, whichever way it lies', () => {
  for (const along of ['x', 'z'])
    for (const [n, plate] of [
      [31, undefined],
      [32, undefined],
      [33, 48],
      [47, 48],
      [48, 48],
      [49, 64],
      [63, 64],
      [64, 64],
      [65, 0],
      [127, 0],
      [128, 0],
    ])
      for (const from of [0, -Math.floor(n / 2), 1000, -777]) {
        const { doc, report } = importLdraw(row(n, { from, along }));
        assert.deepEqual([doc.plate, report.refused], [plate, []], `${n} along ${along} from ${from}`);
        const [lo, hi] = span(doc.bricks, along);
        assert.equal(hi - lo, n);
        assert.ok(Math.abs(lo + hi) <= 1, `in the middle: ${lo} to ${hi}`);
        assert.ok(new Model().replace(doc), 'it opens');
      }
});
test('the sixty studs of the finding come in whole', () => {
  const { doc, report } = importLdraw(file(...Array.from({ length: 15 }, (_, x) => brick(x * 4 - 28, 0))));
  assert.deepEqual([doc.plate, report.placed, report.refused], [64, 15, []]);
});
test('a file that fits 32 opens as it did: where it stands if it is inside, and in the middle if not', () => {
  const at = (doc) => doc.bricks.map((b) => [b.x, b.y, b.z]);
  const inside = importLdraw(file(brick(-14, -15), brick(14, 15))).doc;
  assert.equal('plate' in inside, false);
  assert.deepEqual(at(inside), [
    [-16, 0, 14],
    [12, 0, -16],
  ]);
  const beside = importLdraw(file(brick(100, 7), brick(110, 7))).doc;
  assert.equal('plate' in beside, false);
  assert.deepEqual(at(beside), [
    [-7, 0, -1],
    [3, 0, -1],
  ]);
});
test('a file that no ground holds keeps the most that one can, on the smallest ground for that, and says what it left', () => {
  const house = Array.from({ length: 12 }, (_, i) => brick((i % 4) * 4, Math.floor(i / 4) * 2)),
    stray = importLdraw(file(...house, brick(900, 0)));
  assert.equal(stray.report.placed, 12);
  assert.equal('plate' in stray.doc, false, 'one piece far off does not take the plate away');
  assert.deepEqual(
    stray.report.refused.map((r) => [r.reason, r.count]),
    [['Outside the build plate', 1]],
  );
  const wall = importLdraw(row(200));
  assert.equal(wall.doc.plate, 0);
  assert.deepEqual(
    wall.report.refused.map((r) => r.reason),
    ['Outside the build space'],
  );
  assert.ok(wall.report.placed >= 32, `${wall.report.placed}`);
});
test('a wide file never places fewer pieces than on the plate of 32 studs that every build begins with', () => {
  // The part of each that is kept on the table is one piece half a stud off, and then a plate that is enough for it refuses it.
  for (const pieces of [
    [
      '1 4 4080 -8 60 -1 0 0 0 1 0 0 0 -1 14769.dat',
      '1 4 3030 -24 700 -1 0 0 0 1 0 0 0 -1 3941.dat',
      '1 4 380 -24 0 1 0 0 0 1 0 0 0 1 3307.dat',
    ],
    [
      '1 4 4750 -8 0 0 0 1 0 1 0 -1 0 0 2420.dat',
      '1 4 5660 -8 20 0 0 -1 0 1 0 1 0 0 2420.dat',
      '1 4 2000 -16 640 0 0 -1 0 1 0 1 0 0 32000.dat',
    ],
    [
      '1 4 60 -24 160 1 0 0 0 1 0 0 0 1 47905.dat',
      '1 4 3090 -24 60 0 0 1 0 1 0 -1 0 0 3623.dat',
      '1 4 4030 -24 0 1 0 0 0 1 0 0 0 1 87079.dat',
    ],
  ]) {
    const { doc, report } = importLdraw(file(...pieces));
    assert.equal(report.placed, 1, JSON.stringify(report));
    assert.ok(new Model().replace(doc), 'it opens');
    assert.equal('plate' in doc, false);
    const told = report.refused.reduce((n, r) => n + r.count, 0);
    assert.equal(report.placed + told, pieces.length, 'each piece is accounted for once');
  }
});
test("a build of the studio's own keeps its plate, large or small, however little of it is used", () => {
  for (const plate of [16, 48, 64, 0]) {
    const m = new Model();
    assert.equal(m.batch({ plate }), null);
    m.add({ part: 'b24', x: 0, y: 0, z: 0, r: 0, color: '#f4c747' });
    assert.equal(importLdraw(exportLdraw(m.serialize()).text).doc.plate, plate);
  }
  // A line that says 32 is followed as well, with what does not fit told.
  const said = importLdraw(file('0 !BRICKLAB PLATE 32', brick(-28, 0), brick(28, 0)));
  assert.equal('plate' in said.doc, false);
  assert.equal(said.report.refused[0].reason, 'Outside the build plate');
});
test('the steps of a file are counted where they part its pieces, and the report says that they are not followed', () => {
  const steps = (...lines) => readLdraw(file(...lines), 'a.ldr').report.steps,
    a = brick(0, 0),
    b = brick(8, 0);
  assert.equal(steps(a, b), undefined);
  assert.equal(steps(a, b, '0 STEP'), undefined, 'one step is no order');
  assert.equal(steps('0 STEP', a, b), undefined);
  assert.equal(steps(a, '0 STEP', b), 2);
  assert.equal(steps(a, '0 step', '0 STEP', b, '0 STEP'), 2);
  assert.equal(steps(a, '0 ROTSTEP 0 45 0 REL', b), 2);
  assert.equal(steps(a, '0 STEPPING STONES', b), undefined);
  // In a model of several blocks only those that are used count.
  const mpd = ['0 FILE a.ldr', '1 4 0 0 0 1 0 0 0 1 0 0 0 1 b.ldr', '0 NOFILE'];
  assert.equal(readLdraw([...mpd, '0 FILE b.ldr', a, '0 STEP', b].join('\n'), 'a.mpd').report.steps, 2);
  assert.equal(readLdraw([a, b, '0 FILE c.ldr', a, '0 STEP', b].join('\n'), 'a.mpd').report.steps, undefined);
  assert.equal(stepNote({ steps: 3 }), "The file's own steps were not kept. The steps here are worked out afresh.");
  assert.equal(stepNote({}), null);
});
