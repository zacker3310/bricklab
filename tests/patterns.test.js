// Circular and mirror patterns: what they make, how they follow their source, what they refuse, and their files.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COLORS,
  COPY_LOCKED,
  FILE_VERSIONS,
  LIMIT,
  LIMIT_REACHED,
  LOCKED,
  Model,
  OFF_STUDS,
  PARTS,
  STUD_CLASH,
  bounds,
  lockedIds,
  validateProject,
  versionFor,
  part,
} from '../dist/src/model.js';
import { mirrored, moved, rotated, tree } from '../dist/src/cad.js';
import { changeDesign, inUse, patternCopies, patternWords, problems } from '../dist/src/params.js';
import { diagnose } from '../dist/src/check.js';
import { partsList } from '../dist/src/bom.js';
import { arrange } from '../dist/src/outline.js';
import { decodeShare, encodeShare } from '../dist/src/share.js';
import { isNewer } from '../dist/src/shelf.js';
import { kindOf } from '../dist/src/timeline.js';

// The colours that leave the version of a file to its patterns.
const HEX = COLORS.slice(0, 12).map((c) => c[1]);
const at = (id, part, x, y, z, r = 0, more = {}) => ({ id, part, x, y, z, r, color: HEX[0], ...more });
const file = (bricks, more = {}) => ({ format: 'bricklab', version: 1, name: 'T', bricks, ...more });
const open = (bricks, { gravity = false, ...more } = {}) => {
  const m = new Model({ gravity });
  m.replace(file(bricks, more));
  m.past.length = 0;
  return m;
};
const text = (m) => JSON.stringify(m.serialize());
const around = (sources, count, cx, cz, more = {}) => ({ kind: 'circular', sources, count, cx, cz, ...more });
const across = (sources, axis, at, more = {}) => ({ kind: 'mirror', sources, axis, at, ...more });
const copies = (m) => m.bricks.filter((b) => b.feature);
const spot = (b) => [b.part, b.x, b.y, b.z, b.r, b.dx ?? 0, b.dz ?? 0];
// Refused, with exactly this reason, and nothing of the document or its history is another.
const refuses = (m, act, why) => {
  const before = text(m),
    steps = [m.past.length, m.future.length, m.revision];
  const said = act();
  if (why instanceof RegExp) assert.match(String(said), why);
  else assert.equal(said, why);
  assert.equal(text(m), before);
  assert.deepEqual([m.past.length, m.future.length, m.revision], steps);
};
// The box of a piece in half studs after `i` quarter turns about a point, and in a mirror, worked out from its corners.
const box = (b) => {
  const { X, Z, X2, Z2, y, y2 } = bounds(b);
  return [X, X2, Z, Z2, y, y2];
};
const boxOfPoints = (list, y, y2) => {
  const xs = list.map((p) => p[0]),
    zs = list.map((p) => p[1]);
  return [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs), y, y2];
};
const turnedBox = (b, i, px, pz) => {
  let [X, X2, Z, Z2, y, y2] = box(b),
    pts = [
      [X, Z],
      [X2, Z2],
    ];
  for (let n = 0; n < i; n++) pts = pts.map(([x, z]) => [2 * px + z - 2 * pz, 2 * pz - x + 2 * px]);
  return boxOfPoints(pts, y, y2);
};
const mirrorBox = (b, axis, plane) => {
  const [X, X2, Z, Z2, y, y2] = box(b);
  return axis === 'x' ? [4 * plane - X2, 4 * plane - X, Z, Z2, y, y2] : [X, X2, 4 * plane - Z2, 4 * plane - Z, y, y2];
};
const makes = (f, sources, values = {}) => patternCopies({ id: 'f', ...f }, sources, values);
const seeded = (seed) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 2 ** 32;
};

// ---- What they make

test('a circular pattern turns every part about any centre exactly as the scene would, 2 or 4 around', () => {
  for (const p of PARTS)
    for (const r of [0, 1, 2, 3])
      for (const [px, pz] of [
        [0, 0],
        [3, -2],
        [2.5, -7.5],
      ])
        for (const count of [2, 4]) {
          const b = at('a', p.id, 5, 3, 1, r, { finish: 'metallic' }),
            out = makes(around(['a'], `${count}`, `${px}`, `${pz}`), [b]);
          assert.equal(out.error, null);
          assert.equal(out.copies.length, count - 1);
          out.copies.forEach((c, i) => {
            const turns = (i + 1) * (4 / count);
            assert.equal(c.id, `f/${i + 1}/0`);
            assert.deepEqual(box(c), turnedBox(b, turns, px, pz), `${p.id} ${r} ${px} ${pz} ${turns}`);
            assert.deepEqual([c.part, c.r, c.finish, c.feature], [p.id, (r + turns) % 4, 'metallic', 'f']);
          });
        }
});
test('a mirror pattern puts every part where a mirror would, as the part that looks like its image', () => {
  for (const p of PARTS)
    for (const r of [0, 1, 2, 3])
      for (const axis of ['x', 'z'])
        for (const plane of [0, -4, 2.5]) {
          const b = at('a', p.id, 5, 3, 7, r),
            { copies: made, error } = makes(across(['a'], axis, `${plane}`), [b]);
          assert.equal(error, null);
          assert.deepEqual(
            made.map((c) => c.id),
            ['f/1/0'],
          );
          assert.deepEqual(box(made[0]), mirrorBox(b, axis, plane));
          // Mirrored again it is the piece itself, or one that looks just like it.
          const [{ patch }] = mirrored([b], axis, { plane });
          assert.deepEqual([made[0].r, made[0].part], [patch.r, patch.part ?? p.id]);
        }
  const [wing] = makes(across(['a'], 'x', '0'), [at('a', 'wr23', 2, 0, 0)]).copies;
  assert.equal(wing.part, 'wl23', 'a right wing has a left one for its image');
});
test('with several sources the copies are named by the turn and the place of their source', () => {
  const list = [at('a', 'b11', 2, 0, 0), at('b', 'b11', 4, 0, 0)];
  assert.deepEqual(
    makes(around(['a', 'b'], '4', '0', '0'), list).copies.map((c) => c.id),
    ['f/1/0', 'f/1/1', 'f/2/0', 'f/2/1', 'f/3/0', 'f/3/1'],
  );
});
test('a count, a centre and a plane may be expressions, and what they come to has to be on the studs', () => {
  const a = at('a', 'b22', 4, 0, 4),
    says = (f, values) => makes(f, [a], values).error;
  assert.equal(says(around(['a'], 'n', 'gap/2', '-gap/2'), { n: 4, gap: 1 }), null);
  assert.equal(says(around(['a'], 'n', '0', '0'), { n: 3 }), 'A circular pattern is 2 or 4 around; n comes to 3');
  assert.equal(says(around(['a'], '1', '0', '0')), 'A circular pattern is 2 or 4 around; 1 comes to 1');
  assert.equal(says(around(['a'], '2.5', '0', '0')), 'Count (2.5) has to come to a whole number; it comes to 2.5');
  assert.equal(
    says(around(['a'], '2', '0.25', '0')),
    'Centre X (0.25) has to come to a whole or a half stud; it comes to 0.25',
  );
  assert.equal(
    says(around(['a'], '2', '0', 'gap'), { gap: 0.3 }),
    'Centre Z (gap) has to come to a whole or a half stud; it comes to 0.3',
  );
  assert.equal(says(across(['a'], 'x', '1/3')).startsWith('Plane (1/3) has to come to a whole or a half stud'), true);
  assert.equal(says(across(['a'], 'y', '0')), 'A mirror goes across X or Z');
  assert.equal(says(across(['a'], 'x', 'ghost')), 'ghost is not defined');
  assert.equal(says({ kind: 'spiral', count: '2', x: '1', y: '0', z: '0' }), 'Invalid pattern');
});
test('a centre that would put copies of a piece on the studs between them is refused; halfway round it is fine', () => {
  const m = open([at('a', 'b22', 4, 0, 4)]);
  refuses(
    m,
    () => m.addPattern(around(['a'], 4, 0.5, 0)),
    'The centre has to be a stud corner or the middle of a stud, or copies would stand between the studs',
  );
  assert.equal(m.addPattern(around(['a'], 2, 0.5, 0)), null);
  assert.deepEqual(copies(m).map(spot), [['b22', -5, 0, -6, 2, 0, 0]]);
});
test('a copy that would land on its source is not made, and a pattern of only those is refused', () => {
  const m = open([at('mid', 'b22', -1, 0, -1), at('arm', 'b11', 3, 0, 0)]);
  refuses(m, () => m.addPattern(around(['mid'], 4, 0, 0)), 'Every copy would land on its source. Move the centre.');
  refuses(m, () => m.addPattern(across(['mid'], 'x', 0)), 'Every copy would land on its source. Move the plane.');
  assert.equal(m.addPattern(around(['mid', 'arm'], 4, 0, 0)), null);
  assert.equal(copies(m).length, 3, 'the middle stands for itself and the arm goes round');
  // A slope across the plane is not its own image, so it is in its way.
  const s = open([at('s', 's22', -1, 0, 0, 1), at('t', 's22', -1, 0, 8, 0)]);
  refuses(s, () => s.addPattern(across(['s'], 'x', 0)), 'Space is occupied');
  assert.equal(s.addPattern(across(['s', 't'], 'z', 4)), null);
});

// ---- In the document

test('adding one is one step called after it, and undo and redo bring both sides back to the byte', () => {
  for (const f of [around(['a'], 4, 0, 0), across(['a'], 'z', -3)]) {
    const m = open([at('a', 'b24', 2, 0, 5)]),
      before = text(m);
    assert.equal(m.addPattern(f), null);
    assert.deepEqual([m.undoLabel, m.past.length, m.features[0].name], ['Add Pattern 1', 1, 'Pattern 1']);
    assert.equal(kindOf(m.undoLabel), 'build');
    const after = text(m);
    m.undo();
    assert.equal(text(m), before);
    m.redo();
    assert.equal(text(m), after);
  }
});
test('the copies follow their source through every edit, each in one step', () => {
  for (const [f, ways] of [
    [around(['a'], 4, 0, 0), 4],
    [across(['a'], 'x', 0), 2],
  ]) {
    const m = open([at('a', 's23', 5, 0, 3), at('low', 'b11', -14, 0, -14)]);
    assert.equal(m.addPattern(f), null);
    const right = () => {
      const a = m.piece('a');
      assert.equal(copies(m).length, ways - 1);
      copies(m).forEach((c, i) => {
        assert.deepEqual(box(c), ways === 4 ? turnedBox(a, i + 1, 0, 0) : mirrorBox(a, 'x', 0));
        assert.deepEqual([c.color, c.finish], [a.color, a.finish]);
      });
    };
    for (const act of [
      () => m.batch({ update: moved([m.piece('a')], { x: 1, y: 3, z: 2 }) }),
      () => m.batch({ update: rotated([m.piece('a')]) }),
      () => m.batch({ update: mirrored([m.piece('a')], 'x') }),
      () => m.update('a', { color: HEX[3] }),
      () => m.update('a', { finish: 'transparent' }),
      () => m.update('a', { finish: 'solid' }),
      () => m.update('a', { part: 'wr23' }),
      () => m.batch({ update: moved([m.piece('a')], { X: 1, Z: 1 }) }),
      () => m.batch({ update: moved([m.piece('a')], { X: -1, Z: -1 }) }),
    ]) {
      const before = text(m),
        steps = m.past.length;
      assert.equal(act(), null);
      assert.equal(m.past.length, steps + 1);
      right();
      const after = text(m);
      m.undo();
      assert.equal(text(m), before);
      m.redo();
      assert.equal(text(m), after);
    }
    if (ways === 2) assert.equal(copies(m)[0].part, 'wl23');
    const n = m.past.length;
    m.remove('a');
    assert.deepEqual([m.past.length - n, m.bricks.length, m.features.length], [1, 1, 0]);
  }
});
test('a source moved onto the centre has no copy while it is there, and gets it back when it goes on', () => {
  const m = open([at('a', 'b22', 3, 0, -1)]);
  m.addPattern(around(['a'], 2, 0, 0));
  const id = copies(m)[0].id;
  assert.equal(m.update('a', { x: -1 }), null);
  assert.deepEqual([copies(m).length, m.features.length], [0, 1]);
  // It stands in the way of nothing else, in Design neither.
  assert.equal(changeDesign(m, { parameters: [{ name: 'gap', expr: '2' }] }, 'Add gap', 'gap'), null);
  assert.equal(m.update('a', { x: 4 }), null);
  assert.deepEqual(
    copies(m).map((c) => c.id),
    [id],
  );
});
test('a move that no copy can follow is refused, and never leaves a copy behind', () => {
  // About a centre between the studs in one way, only pieces that stand off alike keep to their own grid.
  const m = open([at('a', 'b22', 4, 0, 4, 0, { dx: 10 })], { version: 5, plate: 0 });
  assert.equal(m.addPattern(around(['a'], 4, 0.5, 0)), null);
  assert.deepEqual(new Set(copies(m).map((c) => `${c.dx},${c.dz}`)), new Set(['10,undefined']));
  refuses(m, () => m.batch({ update: moved(m.bricks.slice(0, 1), { X: 1 }) }), /^The centre has to be/);
});
test('a pattern that a file brings broken keeps its copies and stands in the way of no other edit', () => {
  const m = open(
    [at('a', 'b11', 4, 0, 4), at('f/1/0', 'b11', 9, 0, 9, 0, { feature: 'f' }), at('b', 'b11', -9, 0, 0)],
    {
      version: 6,
      features: [{ id: 'f', name: 'F', ...around(['a'], 'ghost', '0', '0') }],
    },
  );
  assert.equal(m.update('b', { x: -8 }), null);
  assert.equal(m.update('a', { x: 5 }), null);
  assert.deepEqual(spot(m.piece('f/1/0')), ['b11', 9, 0, 9, 0, 0, 0]);
  assert.equal(problems(m).features.get('f'), 'ghost is not defined');
  assert.deepEqual(
    diagnose(m.bricks, m)
      .filter((f) => f.code === 'pattern')
      .map((f) => f.why),
    ['ghost is not defined'],
  );
  // The centre between the studs too: broken in the file, it blocks nothing.
  const n = open([at('a', 'b11', 4, 0, 4)], {
    version: 6,
    features: [{ id: 'f', name: 'F', ...around(['a'], '4', '0.5', '0') }],
  });
  assert.equal(n.update('a', { x: 5 }), null);
  assert.equal(changeDesign(n, { features: [{ ...n.features[0], cx: '0' }] }, 'Edit F', 'f'), null);
  assert.equal(copies(n).length, 3);
});
test('copies take no edit of their own, and a copy is no source', () => {
  const m = open([at('a', 'b11', 4, 0, 4)]);
  m.addPattern(across(['a'], 'x', 0));
  const [c] = copies(m);
  refuses(m, () => m.update(c.id, { x: 0 }), COPY_LOCKED);
  refuses(m, () => m.batch({ remove: [c.id] }), COPY_LOCKED);
  refuses(m, () => m.addPattern(around([c.id], 2, 0, 0)), COPY_LOCKED);
  refuses(m, () => m.addPattern(around(['nobody'], 2, 0, 0)), 'Choose a brick first');
  // Everything selected and moved: the source goes and the copy follows it the mirrored way.
  assert.equal(m.batch({ update: moved(m.bricks, { x: 1 }) }), null);
  assert.deepEqual(
    m.bricks.map((b) => b.x),
    [5, -6],
  );
});
test('what would collide, leave the plate or press on a stud is refused whole', () => {
  const m = open([at('a', 'b22', 12, 0, 2), at('wall', 'b22', -14, 0, 2)]);
  refuses(m, () => m.addPattern(across(['a'], 'x', 0)), 'Space is occupied');
  refuses(m, () => m.addPattern(across(['a'], 'x', -3)), 'Outside the build plate');
  assert.equal(m.addPattern(across(['a'], 'z', 0)), null);
  refuses(m, () => m.update('a', { z: 15 }), 'Outside the build plate');
  refuses(m, () => m.editPattern(m.features[0].id, { at: '-9' }), 'Outside the build plate');
  refuses(
    m,
    () => m.editPattern(m.features[0].id, { at: '3' }),
    'Every copy would land on its source. Move the plane.',
  );
});
test('editing one regenerates it in one step; its kind stays', () => {
  const m = open([at('a', 'b11', 4, 0, 4)]);
  m.addPattern(around(['a'], 2, 0, 0));
  const { id } = m.features[0];
  assert.equal(m.editPattern(id, { count: '4', cx: '1' }), null);
  assert.deepEqual([m.undoLabel, copies(m).length, m.past.length], ['Edit Pattern 1', 3, 2]);
  refuses(m, () => m.editPattern(id, { count: '3' }), 'A circular pattern is 2 or 4 around; 3 comes to 3');
  refuses(m, () => m.editPattern(id, { kind: 'mirror', axis: 'x', at: '0' }), 'A pattern keeps its kind');
});
test('dissolving leaves the same pieces, plain, in one step, and the file is of the version it was before', () => {
  for (const f of [around(['a'], 4, 0, 0), across(['a'], 'x', 0)]) {
    const m = open([at('a', 'b11', 4, 0, 4)]);
    m.addPattern(f);
    const spots = m.bricks.map(spot),
      { length } = m.past;
    assert.equal(m.dissolvePattern(m.features[0].id), null);
    assert.deepEqual([m.bricks.map(spot), copies(m).length, m.features.length], [spots, 0, 0]);
    assert.deepEqual([m.past.length, m.serialize().version], [length + 1, 1]);
    assert.equal(m.update(m.bricks[1].id, { y: 3 }), null);
  }
});
test('several patterns dissolve as one step', () => {
  const m = open([at('a', 'b11', 4, 0, 4), at('b', 'b11', 6, 0, 4)]);
  m.addPattern(across(['a'], 'x', 0));
  m.addPattern(across(['b'], 'x', 0));
  const steps = m.past.length;
  assert.equal(m.dissolvePattern(m.features.map((f) => f.id)), null);
  assert.deepEqual([m.past.length, m.features.length, m.undoLabel], [steps + 1, 0, 'Dissolve 2 patterns']);
  refuses(m, () => m.dissolvePattern(['gone']), 'That pattern is gone');
});
test('the piece limit counts the copies, and a copy that comes back cannot pass it', () => {
  const crowd = [];
  for (let i = 0; crowd.length < LIMIT - 1; i++)
    crowd.push(at('c' + i, 'p11', (i % 30) - 15, 1 + Math.floor(i / 840), -15 + (Math.floor(i / 30) % 28)));
  // On the ground level below the crowd stand only the source and its copies.
  const m = open([at('a', 'p11', -1, 0, 0), ...crowd]);
  assert.equal(m.bricks.length, LIMIT);
  refuses(m, () => m.addPattern(around(['a'], 2, 0, 0)), LIMIT_REACHED);
  refuses(m, () => m.addPattern(across(['a'], 'x', 0)), LIMIT_REACHED);
  // On its centre a piece has no copy. To step aside in a full build would make one piece too many.
  const f = { id: 'f', name: 'F', ...around(['a'], '2', '-0.5', '0.5') },
    line = { id: 'g', name: 'G', sources: ['c0'], count: '2', x: '0', y: '9', z: '0' },
    full = open(
      [at('a', 'p11', -1, 0, 0), ...crowd.slice(0, -1), at('g/1/0', 'p11', -15, 10, -15, 0, { feature: 'g' })],
      {
        version: 6,
        features: [f, line],
      },
    );
  refuses(full, () => full.update('a', { x: 3 }), LIMIT_REACHED);
});

// ---- Half studs, plates, locks, finishes, steps, gravity

test('about a centre between studs, or half a stud along with its pieces, a source half a stud off keeps to its stud', () => {
  // A jumper with a brick on its stud, both in the pattern: every copy stands on a copy of the jumper.
  const jumper = PARTS.find((p) => p.jumper || /jumper/i.test(p.name + (p.full ?? '')));
  assert.ok(jumper, 'the catalog has a jumper');
  const off = jumper.w > jumper.d ? { dx: 10 } : { dz: 10 };
  for (const [cx, cz] of [
    [0, 0],
    [0.5, 0.5],
    [-2.5, 1.5],
  ])
    for (const count of [2, 4]) {
      const m = open([at('j', jumper.id, 5, 0, 3), at('b', 'b11', 5, 1, 3, 0, off)], { version: 5 });
      assert.equal(m.addPattern(around(['j', 'b'], count, cx, cz)), null);
      assert.deepEqual(
        diagnose(m.bricks, m).filter((f) => f.severity === 'error'),
        [],
      );
      m.bricks
        .filter((b) => b.part === 'b11' && b.feature)
        .forEach((c, i) => assert.deepEqual(box(c), turnedBox(m.piece('b'), (i + 1) * (4 / count), cx, cz)));
      // Zero is no offset, and no copy says so.
      assert.equal(/"d[xz]":0/.test(text(m)), false);
    }
});
test('on a plate no copy may stand between the studs, and on a table it may', () => {
  const a = at('a', 'b11', 4, 0, 4, 0, { dx: 10 }),
    m = open([a], { version: 5, plate: 0 });
  assert.equal(m.addPattern(around(['a'], 4, 0, 0)), null);
  assert.deepEqual(
    copies(m).map((c) => [c.dx, c.dz]),
    [
      [undefined, 10],
      [10, undefined],
      [undefined, 10],
    ],
  );
  refuses(m, () => m.setPlate(32), '4 pieces would stand between the studs of a plate: Brick 1 × 1');
  // Lifted off the ground they have the room on a plate too. Set down again they do not.
  const up = open([at('foot', 'b11', -9, 0, 0), { ...a, y: 3 }], { version: 5 });
  assert.equal(up.addPattern(around(['a'], 4, 0, 0)), null);
  refuses(up, () => up.update('a', { y: 0 }), OFF_STUDS);
});
test('a mirror axis at a half maps studs to studs, and a source half a stud off to its true image', () => {
  const m = open([at('a', 'b24', 3, 0, 2), at('h', 'b11', 3, 3, 8, 0, { dx: 10, dz: 10 })], { version: 5 });
  assert.equal(m.addPattern(across(['a', 'h'], 'x', 0.5)), null);
  copies(m).forEach((c, i) => assert.deepEqual(box(c), mirrorBox(m.bricks[i], 'x', 0.5)));
  assert.deepEqual([copies(m)[0].dx, copies(m)[1].dx, copies(m)[1].dz], [undefined, 10, 10]);
});
test('a change of plate is asked of the copies too', () => {
  const m = open([at('a', 'b22', 5, 0, 5)]);
  assert.equal(m.addPattern(across(['a'], 'x', -2)), null);
  refuses(m, () => m.setPlate(16), '1 piece would be off a 16 × 16 plate: Brick 2 × 2');
  assert.deepEqual(
    m.misfits(16),
    copies(m).map((c) => c.id),
  );
  assert.equal(m.setPlate(48), null);
  assert.equal(m.update('a', { x: 10, z: 20 }), null);
  assert.equal(m.serialize().version, 6);
  assert.equal(m.serialize().plate, 48);
});
test('a locked source holds its copies too, takes no edit, and its pattern can still be made, changed and dissolved', () => {
  const m = open([at('a', 'b11', 4, 0, 4, 0, { locked: true })]);
  assert.equal(m.addPattern(around(['a'], 4, 0, 0)), null);
  assert.equal(
    copies(m).some((c) => 'locked' in c),
    false,
  );
  assert.deepEqual([...lockedIds(m)].sort(), m.bricks.map((b) => b.id).sort());
  refuses(m, () => m.batch({ update: moved(m.bricks, { x: 1 }) }), LOCKED);
  refuses(m, () => m.batch({ remove: m.bricks.map((b) => b.id) }), LOCKED);
  assert.equal(m.editPattern(m.features[0].id, { count: '2' }), null);
  m.dissolvePattern(m.features[0].id);
  assert.deepEqual([...lockedIds(m)], ['a']);
});
test('stored steps go on naming the copies, also when a source goes or stands on the centre for a while', () => {
  const m = open([at('a', 'b22', 3, 0, -1), at('b', 'b11', 6, 0, 0), at('c', 'b11', 8, 0, 0)]);
  m.addPattern(around(['a', 'b', 'c'], 2, 0, 0));
  const { id } = m.features[0],
    copy = (k) => `${id}/1/${k}`;
  assert.equal(
    m.setInstructions({ steps: [{ ids: ['a', 'b', 'c'] }, { ids: [copy(2)] }, { ids: [copy(0), copy(1)] }] }),
    null,
  );
  // The first source goes to the centre and back: its copy has its place in the steps again.
  assert.equal(m.update('a', { x: -1 }), null);
  assert.equal(m.update('a', { x: 3 }), null);
  assert.deepEqual(m.instructions.steps[2].ids, [copy(0), copy(1)]);
  // With b gone, c is the second source, and the step that had c's copy still has it.
  m.remove('b');
  assert.deepEqual(m.instructions.steps[1].ids, [copy(1)]);
  assert.equal(m.piece(copy(1)).x, -9);
  assert.deepEqual(m.instructions.steps[2].ids, [copy(0)]);
});
test('with gravity on a copy that nothing holds is refused, and a fall that parts them dissolves the pattern', () => {
  const m = open([at('foot', 'b22', 4, 0, 0), at('a', 'b22', 4, 3, 0)], { gravity: true });
  refuses(m, () => m.addPattern(across(['a'], 'x', 0)), /^Nothing is holding this up/);
  assert.equal(m.addPattern(across(['foot', 'a'], 'x', 0)), null);
  const f = open([at('foot', 'b22', 4, 0, 0), at('post', 'b22', -6, 0, 0), at('a', 'b22', 4, 3, 0)], { gravity: true });
  assert.equal(f.addPattern(around(['a'], 2, 0, 1)), null);
  const before = text(f);
  f.remove('post');
  assert.deepEqual([f.features.length, copies(f).length, f.dissolved, f.fallen], [0, 0, 1, 1]);
  f.undo();
  assert.equal(text(f), before);
  // Source and copy fall as far as each other: still a pattern.
  const both = open([at('foot', 'b22', 4, 0, 0), at('post', 'b22', -6, 0, 0), at('a', 'b22', 4, 3, 0)], {
    gravity: true,
  });
  both.addPattern(across(['a'], 'x', 0));
  assert.equal(both.batch({ remove: ['foot', 'post'] }), null);
  assert.deepEqual([both.features.length, both.bricks.map((b) => b.y)], [1, [0, 0]]);
});

// ---- Files

test('a file is of version 6 exactly while it has a circular or a mirror pattern', () => {
  const m = open([at('a', 'b11', 4, 0, 4)]);
  assert.equal(m.addPattern({ sources: ['a'], count: 2, x: 2, y: 0, z: 0 }), null);
  assert.deepEqual([m.serialize().version, 'plate' in m.serialize()], [2, false]);
  assert.equal(m.addPattern(across(['a'], 'x', 0)), null);
  assert.deepEqual([m.serialize().version, m.serialize().plate], [6, 32]);
  m.dissolvePattern(m.features[1].id);
  assert.equal(m.serialize().version, 2);
  for (const plate of [32, 0])
    for (const held of [false, true])
      for (const more of [{}, { dx: 10 }])
        for (const part of ['b11', 'cb22']) {
          const list = [at('a', part, 0, 0, 0, 0, more)],
            was = more.dx ? 5 : plate !== 32 ? 4 : part === 'cb22' ? 3 : held ? 2 : 1;
          assert.equal(versionFor(list, held, plate), was);
          assert.equal(versionFor(list, held, plate, [{ count: '2' }]), was);
          assert.equal(versionFor(list, held, plate, [{ kind: 'mirror' }]), 6);
        }
  assert.deepEqual(FILE_VERSIONS, [1, 2, 3, 4, 5, 6, 7, 8, 9]);
});
test('a file of version 6 comes back to the byte, with every other field beside the patterns', () => {
  const m = open(
    [at('a', 'wr23', 4, 0, 4, 1, { finish: 'metallic', locked: true }), at('h', 'b11', 8, 0, 9, 0, { dz: 10 })],
    {
      version: 5,
      plate: 0,
      parameters: [{ name: 'gap', expr: '2' }],
      cameras: [{ id: 'v', name: 'V', position: [9, 9, 9], target: [0, 0, 0] }],
      instructions: { steps: [{ ids: ['a'] }] },
      later: { deep: [1, 2] },
    },
  );
  assert.equal(m.addPattern(around(['a', 'h'], 4, 'gap/2', '1', { name: 'Turret' })), null);
  assert.equal(m.addPattern(across(['h'], 'z', 'gap*6')), null);
  const out = JSON.parse(text(m));
  assert.deepEqual(out.features[0], {
    id: out.features[0].id,
    name: 'Turret',
    kind: 'circular',
    sources: ['a', 'h'],
    count: '4',
    cx: 'gap/2',
    cz: '1',
  });
  const back = new Model();
  back.replace(out);
  assert.equal(text(back), JSON.stringify(out));
  // And it is still linked.
  assert.equal(back.setParameters([{ name: 'gap', expr: '4' }]), null);
  assert.equal(copies(back).length, 7);
});
test('a file of version 6 with a pattern that cannot be read is refused, and names no more than the studio knows', () => {
  const a = at('a', 'b11', 4, 0, 4),
    refused = (f, version = 6) =>
      assert.throws(
        () => validateProject(file([a], { version, features: [{ id: 'f', name: 'F', sources: ['a'], ...f }] })),
        /^Error: Invalid pattern$/,
        JSON.stringify(f),
      );
  const line = { count: '2', x: '1', y: '0', z: '0' };
  for (const kind of ['spiral', 'linear', '', null, 1, {}, ['mirror'], 'constructor', '__proto__'])
    refused({ ...line, kind });
  refused({ kind: 'circular', count: 4, cx: '0', cz: '0' });
  refused({ kind: 'circular', count: '4', cx: '0' });
  refused({ kind: 'circular', ...line });
  refused({ kind: 'mirror', axis: 'y', at: '0' });
  refused({ kind: 'mirror', axis: 'x', at: 0 });
  refused({ kind: 'mirror', axis: 'x' });
  // Below 6 a pattern with nothing but a circle's fields never was one.
  refused({ kind: 'circular', count: '4', cx: '0', cz: '0' }, 2);
});
test('below version 6 `kind` is a field of somebody else’s: the pattern is linear, works, and is written as it was', () => {
  for (const version of [2, 3, 4, 5])
    for (const kind of ['mirror', 'circular', 'linear', 'foo', '', null, 7, { kept: 1 }, ['x']]) {
      const data = file([at('a', 'b11', 4, 0, 4), { ...at('f/1/0', 'b11', 6, 0, 4), feature: 'f' }], {
        version,
        ...(version === 3 && { bricks: [at('a', 'cb22', 4, 0, 4), { ...at('f/1/0', 'cb22', 6, 0, 4), feature: 'f' }] }),
        ...(version === 5 && {
          bricks: [at('a', 'b11', 4, 1, 4, 0, { dx: 10 }), { ...at('f/1/0', 'b11', 6, 1, 4), feature: 'f', dx: 10 }],
        }),
        features: [
          {
            id: 'f',
            kind,
            name: 'F',
            sources: ['a'],
            count: '2',
            x: '2',
            y: '0',
            z: '0',
            axis: 'x',
            at: '0',
            cx: '0',
            cz: '0',
          },
        ],
        ...(version >= 4 && { plate: version === 4 ? 48 : 32 }),
      });
      const m = new Model();
      m.replace(data);
      assert.equal(text(m), JSON.stringify(data), `${version} ${JSON.stringify(kind)}`);
      assert.equal(m.update('a', { z: 7 }), null);
      assert.deepEqual([copies(m)[0].x, copies(m)[0].z, m.serialize().version], [6, 7, version]);
      assert.equal(m.serialize().features[0].count, '2');
      assert.deepEqual(m.serialize().features[0].kind, kind);
      // A worker gets a copy that shares no object with this one, and finds nothing wrong.
      assert.equal(problems(structuredClone({ ...m.serialize(), features: m.features })).features.size, 0);
      // Beside a mirror the file is one of version 6, where that word would mean something, so it is left out.
      assert.equal(m.addPattern(across(['a'], 'z', 0)), null);
      const out = m.serialize();
      assert.deepEqual([out.version, 'kind' in out.features[0], out.features[1].kind], [6, false, 'mirror']);
      const back = new Model();
      back.replace(JSON.parse(JSON.stringify(out)));
      assert.equal(text(back), JSON.stringify(out));
      m.undo();
      assert.deepEqual(m.serialize().features[0].kind, kind);
    }
});
test('a studio that knows versions up to 5 calls such a build newer and refuses it, and a link of it as well', async () => {
  const m = open([at('a', 'b11', 4, 0, 4)]);
  m.addPattern(around(['a'], 4, 0, 0));
  const doc = m.serialize();
  assert.equal(isNewer(doc), false);
  const link = await encodeShare(doc);
  assert.deepEqual(await decodeShare(link), doc);
  FILE_VERSIONS.splice(5);
  try {
    assert.equal(isNewer(doc), true);
    assert.equal(isNewer(await decodeShare(link)), true);
    assert.throws(() => validateProject(doc), /not a supported/);
  } finally {
    FILE_VERSIONS.push(6, 7, 8, 9);
  }
  assert.equal(isNewer({ ...doc, version: 10 }), true);
});

// ---- Everything that reads patterns

test('a parameter is in use when a centre, a count or a plane names it', () => {
  const features = [around([], 'n', 'a+1', '0'), across([], 'x', 'b')];
  for (const [name, used] of [
    ['n', true],
    ['a', true],
    ['b', true],
    ['x', false],
    ['undefined', false],
    ['axis', false],
  ])
    assert.equal(inUse(name, { parameters: [], features }), used, name);
  // In a linear pattern the same words are nobody's.
  assert.equal(inUse('b', { parameters: [], features: [{ count: '1', x: '0', y: '0', z: '0', at: 'b' }] }), false);
});
test('a change of a parameter turns, moves and refuses them like any other pattern', () => {
  const m = open([at('a', 'b11', 6, 0, 4)], { version: 2, parameters: [{ name: 'c', expr: '0' }] });
  assert.equal(m.addPattern(around(['a'], 4, 'c', 'c')), null);
  assert.equal(m.setParameters([{ name: 'c', expr: '0.5' }]), null);
  assert.equal(copies(m).length, 3);
  refuses(
    m,
    () => m.setParameters([{ name: 'c', expr: '0.2' }]),
    /^Centre X \(c\) has to come to a whole or a half stud/,
  );
  refuses(m, () => m.setParameters([]), 'c is not defined');
  // Onto the source: that is no change of the pattern itself, so it goes through and makes nothing.
  assert.equal(m.batch({ parameters: [{ name: 'c', expr: '6.5' }], update: [{ id: 'a', patch: { z: 6 } }] }), null);
  assert.equal(copies(m).length, 0);
});
test('Design tells of each kind in a few words', () => {
  assert.equal(patternWords({ count: '3', x: 'gap', y: '0', z: '0' }), '3 × (gap, 0, 0)');
  assert.equal(patternWords(around([], '4', '0', 'gap')), '4 around (0, gap)');
  assert.equal(patternWords(across([], 'z', '2.5')), 'mirror Z at 2.5');
});
test('Design takes a new pattern and refuses one that makes nothing, also beside something broken', () => {
  for (const parameters of [[], [{ name: 'wrong', expr: '2 +' }]]) {
    const m = open([at('a', 'b22', -1, 0, -1)], { version: 2, parameters }),
      put = (spec) => {
        const { feature } = m.draftPattern(spec);
        return changeDesign(m, { features: [...m.features, feature] }, `Add ${feature.name}`, feature.id);
      };
    refuses(m, () => put(around(['a'], '4', '0', '0')), 'Every copy would land on its source. Move the centre.');
    assert.equal(put(around(['a'], '4', '1', '1')), null);
    assert.deepEqual([copies(m).length, m.past.length], [3, 1]);
  }
});
test('the tree, the parts list and renaming know them', () => {
  const m = open([at('a', 'wr23', 4, 0, 4)]);
  m.addPattern(across(['a'], 'x', 0));
  const row = tree(m).find((r) => r.kind === 'pattern');
  assert.deepEqual([row.name, row.ids], ['Pattern 1', m.bricks.map((b) => b.id)]);
  assert.equal(partsList(m.bricks).total, 2);
  assert.equal(arrange(m, { rename: [{ id: row.id, name: 'Wings' }] }, 'Rename'), undefined ?? null);
  assert.deepEqual([m.features[0].name, m.features[0].kind], ['Wings', 'mirror']);
});
test('random edits of a build with all three kinds: copies stay true, files come back, and undo goes all the way', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const rnd = seeded(seed),
      pick = (list) => list[Math.floor(rnd() * list.length)],
      int = (a, b) => a + Math.floor(rnd() * (b - a + 1)),
      m = new Model({ gravity: seed % 3 === 0 }),
      states = [];
    m.setPlate(pick([32, 48, 0]));
    m.past.length = 0;
    let refused = 0;
    const act = () => {
      const own = m.bricks.filter((b) => !b.feature),
        some = own.filter(() => rnd() < 0.3).slice(0, 4),
        ids = some.map((b) => b.id),
        kind = int(0, 9);
      if (kind < 3 || !own.length)
        return m.add({
          part: pick(PARTS).id,
          x: int(-9, 9),
          y: int(0, 6),
          z: int(-9, 9),
          r: int(0, 3),
          color: pick(HEX),
          ...(rnd() < 0.3 && { dx: 10 }),
        });
      if (kind === 3) return m.batch({ update: moved(some, { X: int(-3, 3), Z: int(-3, 3), y: int(-1, 1) }) });
      if (kind === 4) return m.batch({ update: rotated(some.length ? some : own) });
      if (kind === 5)
        return ids.length ? m.addPattern(around(ids, pick([2, 4]), int(-4, 4) / 2, int(-4, 4) / 2)) : null;
      if (kind === 6) return ids.length ? m.addPattern(across(ids, pick(['x', 'z']), int(-6, 6) / 2)) : null;
      if (kind === 7)
        return ids.length ? m.addPattern({ sources: ids, count: 2, x: int(-5, 5), y: 0, z: int(-5, 5) }) : null;
      if (kind === 8) return m.batch({ remove: ids.slice(0, 1) });
      return m.features.length
        ? rnd() < 0.5
          ? m.dissolvePattern(m.features[0].id)
          : m.editPattern(m.features.at(-1).id, { count: pick(['2', '4']) })
        : null;
    };
    for (let i = 0; i < 120; i++) {
      const before = text(m),
        steps = m.past.length,
        said = act();
      if (said) {
        refused++;
        assert.equal(text(m), before, String(said));
      }
      assert.ok(m.past.length - steps <= 1);
      if (m.past.length > steps) states.push(before);
      const made = new Map(copies(m).map((b) => [b.id, b]));
      let n = 0;
      for (const f of m.features)
        for (const c of patternCopies(
          f,
          f.sources.map((id) => m.piece(id)),
          {},
        ).copies) {
          n++;
          assert.deepEqual(spot(made.get(c.id)), spot(c));
        }
      assert.equal(n, made.size, 'no copy without a place in its pattern');
      const doc = m.serialize(),
        back = new Model({ gravity: m.gravity });
      back.replace(JSON.parse(JSON.stringify(doc)));
      assert.equal(text(back), JSON.stringify(doc));
      assert.equal(
        doc.version === 6,
        m.features.some((f) => f.kind) && !m.bricks.some((b) => part(b.part).since === 7),
      );
    }
    assert.ok(refused > 5 && states.length > 10, `${refused} refused, ${states.length} done`);
    while (states.length && m.past.length) {
      m.undo();
      assert.equal(text(m), states.pop());
    }
  }
});
test('a stud with no room under an image is told as such', () => {
  const m = open([at('a', 'b11', 4, 3, 4, 0, { dx: 10 }), at('t', 'b22', -6, 0, 4)], { version: 5 });
  refuses(m, () => m.addPattern(across(['a'], 'x', 0)), STUD_CLASH);
});

test('a pattern that a file brings with more copies than a build may hold stands in the way of no other edit', () => {
  const sources = Array.from({ length: 1100 }, (_, i) => ({
      ...{
        id: `s${i}`,
        part: 'b11',
        x: 1 + (i % 11),
        y: 3 * Math.floor(i / 110),
        z: 1 + (Math.floor(i / 11) % 10),
        r: 0,
      },
      color: COLORS[0][1],
    })),
    lone = { id: 'lone', part: 'b11', x: 14, y: 0, z: 14, r: 0, color: COLORS[1][1] },
    m = new Model({ gravity: false });
  m.replace({
    ...{ format: 'bricklab', version: 6, name: 'Crowd', bricks: [...sources, lone], plate: 32 },
    features: [
      { id: 'f', name: 'F', kind: 'circular', sources: sources.map((b) => b.id), count: '4', cx: '0', cz: '0' },
    ],
  });
  assert.equal(m.update('lone', { x: 13 }), null);
  assert.equal(m.update('lone', { color: COLORS[2][1] }), null);
  assert.equal(m.update('s0', { color: COLORS[2][1] }), null);
  assert.equal(m.setPlate(48), null);
  m.remove('lone');
  assert.equal(m.piece('lone'), undefined);
  assert.equal(m.bricks.length, 1100);
  assert.equal(m.editPattern('f', { cx: '1' }), LIMIT_REACHED);
});
test('a change in Design can be judged without making it, beside something broken as well', () => {
  const m = new Model({ gravity: false }),
    piece = (id, x) => ({ id, part: 'b22', x, y: 0, z: 5, r: 0, color: COLORS[0][1] });
  m.replace({
    ...{ format: 'bricklab', version: 6, name: 'Broken', bricks: [piece('a', 2), piece('b', 6)], plate: 32 },
    features: [{ id: 'bad', name: 'Bad', kind: 'circular', sources: ['a'], count: '3', cx: '0', cz: '0' }],
  });
  const before = JSON.stringify(m.serialize()),
    steps = m.past.length,
    judged = (spec, dry) => {
      const { feature } = m.draftPattern({ sources: ['b'], ...spec });
      return changeDesign(m, { features: [...m.features, feature] }, 'Add', [feature.id], dry);
    };
  let heard = 0;
  m.onChange(() => heard++);
  for (const [spec, why] of [
    [{ count: 2, x: 0, y: 0, z: 5 }, null],
    [{ count: 2, x: 0, y: 0, z: 0 }, 'Space is occupied'],
    [{ kind: 'circular', count: 4, cx: 7, cz: 6 }, 'Every copy would land on its source. Move the centre.'],
    [{ kind: 'mirror', axis: 'x', at: 'ghost' }, 'ghost is not defined'],
  ]) {
    assert.equal(judged(spec, true), why);
    assert.deepEqual([JSON.stringify(m.serialize()), m.past.length, heard], [before, steps, 0]);
    if (why) assert.equal(judged(spec, false), why);
  }
  assert.equal(judged({ count: 2, x: 0, y: 0, z: 5 }, false), null);
  assert.deepEqual([m.bricks.length, m.past.length, heard], [3, steps + 1, 1]);
});

test('the least edges: a sum that is a hair off, a dry run in a sound build, a pattern that is gone, too many copies', () => {
  const source = { id: 'a', part: 'b11', x: 0, y: 0, z: 0, r: 0, color: COLORS[0][1] },
    mirror = { id: 'f', kind: 'mirror', sources: ['a'], axis: 'x', at: '(0.1 + 0.7) * 10' },
    m = new Model({ gravity: false });
  assert.deepEqual(
    patternCopies(mirror, [source], new Map()).copies.map((b) => b.x),
    [15],
  );
  m.replace({ format: 'bricklab', version: 1, name: 'One', bricks: [source] });
  const { feature } = m.draftPattern({ kind: 'mirror', sources: ['a'], axis: 'x', at: 0 }),
    next = { features: [feature] };
  assert.equal(changeDesign(m, next, 'Add', feature.id, true), null);
  assert.deepEqual([m.features.length, m.bricks.length], [0, 1]);
  assert.equal(changeDesign(m, next, 'Add', feature.id), null);
  assert.equal(m.dissolvePattern([feature.id, 'gone']), 'That pattern is gone');
  assert.equal(m.features.length, 1);
  const { copies, error } = patternCopies(
    { id: 'c', kind: 'circular', sources: [], count: '4', cx: '0', cz: '0' },
    Array.from({ length: LIMIT / 3 + 1 }, () => source),
    new Map(),
  );
  assert.deepEqual([copies, error], [[], 'That pattern goes past the 4,000-piece limit']);
});
test('a thousand broken patterns from a file do not slow down an edit beside them', () => {
  const sources = Array.from({ length: 1500 }, (_, i) =>
      at(`s${i}`, 'b11', (i % 25) - 12, 3 * Math.floor(i / 625), (Math.floor(i / 25) % 25) - 12),
    ),
    m = open([...sources, at('lone', 'b11', 14, 0, 14)], {
      version: 6,
      features: Array.from({ length: 1000 }, (_, i) => ({ id: `f${i}`, name: 'F', ...around(['s0'], '3', '0', '0') })),
    });
  let best = Infinity;
  for (let i = 0; i < 4 && best > 40; i++) {
    const start = performance.now();
    assert.equal(m.update('lone', { x: 13 - (i % 2) }), null);
    best = Math.min(best, performance.now() - start);
  }
  // It was seconds, and is a few milliseconds.
  assert.ok(best < 200, `${best} ms`);
});
test('a build that is left for another is still written with its patterns, as version 6', () => {
  const m = open([at('a', 'b11', 4, 0, 4)], { version: 6 });
  assert.equal(m.addPattern({ name: 'F', ...around(['a'], '4', '0', '0') }), null);
  const mine = m.serialize();
  let left;
  m.onChange((was) => (left ??= m.serialize(was)));
  m.replace({ format: 'bricklab', version: 1, name: 'Other', bricks: [] }, { build: {} });
  assert.deepEqual(left, mine);
  assert.equal(left.version, 6);
  validateProject(left);
});
