// Live symmetry: what an edit on one side becomes on both, judged by the real model.
import test from 'node:test';
import assert from 'node:assert/strict';
import { LIMIT, Model, PARTS, COLORS, COPY_LOCKED, bounds, part, sideFaces, turn } from '../dist/src/model.js';
import {
  partnerOf,
  symmetric,
  boxIndex,
  moved,
  rotated,
  mirrored,
  arrayed,
  pivotAt,
  replacedPart,
  recoloured,
} from '../dist/src/cad.js';
const C = COLORS.map((c) => c[1]),
  X0 = { axis: 'x', at: 0 },
  OVERLAPS = 'Its mirror image would overlap it. Centre it on the plane, or turn symmetry off.',
  IMAGE_LOCKED = 'Its mirror image is locked. Unlock it, or turn symmetry off.';
const at = (id, part, x, y, z, r = 0, more = {}) => ({ id, part, x, y, z, r, color: C[0], ...more });
const open = (bricks) => {
  const m = new Model();
  m.replace({ format: 'bricklab', version: 1, name: 'T', bricks });
  m.past.length = 0;
  return m;
};
// Freezes what it is given all the way down, so a function that writes to it throws.
const frozen = (o) => {
  if (o && typeof o === 'object') Object.values(o).forEach(frozen);
  return Object.freeze(o);
};
const run = (m, ops, sym = X0) => {
  const out = symmetric(frozen(m.bricks.map((b) => ({ ...b }))), frozen(ops), sym);
  return out.error ?? m.batch(out.ops);
};
const spot = (m, id) => {
  const b = m.bricks.find((o) => o.id === id);
  return b && [b.x, b.y, b.z, b.r];
};
// What a piece looks like, and what its reflection would, worked out here from the faces without cad.js.
const swap = (f, axis) => (f[0] === axis ? axis + (f[1] === '+' ? '-' : '+') : f);
// A part that is not a box is told by its half cells too, read off its row and laid out by where the faces go.
const DIRECTION = { 'x+': [1, 0], 'x-': [-1, 0], 'z+': [0, 1], 'z-': [0, -1] };
const cells = (b, sym) => {
  const p = part(b.part),
    box = bounds(b),
    [ux, uz] = DIRECTION[turn('x+', b.r)],
    [vx, vz] = DIRECTION[turn('z+', b.r)],
    middle = { x: (box.x + box.x2) / 2, z: (box.z + box.z2) / 2 },
    list = [];
  for (let j = 0; j < 2 * p.d; j++)
    for (let i = 0; i < 2 * p.w; i++) {
      const n = (j >> 1) * p.w + (i >> 1),
        [u, v] = [(i + 0.5) / 2 - p.w / 2, (j + 0.5) / 2 - p.d / 2],
        spot = { x: middle.x + u * ux + v * vx, z: middle.z + u * uz + v * vz };
      if (sym) spot[sym.axis] = 2 * sym.at - spot[sym.axis];
      const of = (all) => all && (all.length === p.w * p.d ? all[n] : all[j * 2 * p.w + i]);
      list.push([spot.x, spot.z, of(p.vol) ?? '', of(p.top) ?? '', of(p.bot) ?? ''].join(' '));
    }
  return list.sort();
};
const seen = (b, sym = null) => {
  const box = bounds(b),
    { studs, holes } = sideFaces(b),
    face = (f) => (sym ? swap(f, sym.axis) : f),
    span = (axis) =>
      sym?.axis === axis ? [2 * sym.at - box[axis + '2'], 2 * sym.at - box[axis]] : [box[axis], box[axis + '2']];
  return JSON.stringify([
    (sym && part(b.part).mirror) || b.part,
    b.color,
    span('x'),
    span('z'),
    b.y,
    [...studs].map(face).sort(),
    [...holes].map(face).sort(),
    part(b.part).slope ? face(turn('z+', b.r)) : '',
    part(b.part).since ? cells(b, sym) : '',
  ]);
};
const isSymmetric = (bricks, sym) => {
  const there = new Set(bricks.map((b) => seen(b)));
  return bricks.every((b) => there.has(seen(b, sym)));
};
const pair = () => open([at('R', 'b22', 4, 0, 0), at('L', 'b22', -6, 0, 0)]);

test('copy, then nudge: both halves of what was copied are selected and the build stays symmetric', () => {
  const m = pair();
  assert.equal(run(m, { add: arrayed([m.bricks[0]], 2, { z: 2 }) }), null);
  assert.equal(m.bricks.length, 4);
  assert.ok(isSymmetric(m.bricks, X0));
  const picked = m.bricks.filter((b) => m.lastAdded.includes(b.id));
  assert.equal(picked.length, 2);
  assert.equal(run(m, { update: moved(picked, { x: 1 }) }), null);
  assert.ok(isSymmetric(m.bricks, X0));
  assert.deepEqual(spot(m, picked[0].id), [5, 0, 2, 0], 'the piece that was asked for goes the way it was sent');
  assert.deepEqual(spot(m, picked[1].id), [-7, 0, 2, 0]);
});
test('the pieces asked for come first among the ids an add returns', () => {
  const m = open([]);
  const { ops, mirrored: n } = symmetric([], { add: [at('q', 'b11', 2, 0, 0), at('w', 'b11', 5, 0, 0)] }, X0);
  assert.equal(n, 2);
  assert.equal(m.batch(ops), null);
  assert.deepEqual(
    m.lastAdded.map((id) => spot(m, id)[0]),
    [2, 5, -3, -6],
  );
});
test('with both halves in the edit, the side of the piece named first leads', () => {
  for (const [first, second, x] of [
    ['R', 'L', { R: 5, L: -7 }],
    ['L', 'R', { R: 3, L: -5 }],
  ]) {
    const m = pair(),
      list = [first, second].map((id) => m.bricks.find((b) => b.id === id));
    assert.equal(run(m, { update: moved(list, { x: 1 }) }), null);
    assert.deepEqual([spot(m, 'R')[0], spot(m, 'L')[0]], [x.R, x.L]);
  }
});
test('one side leads the whole edit, whatever order the other pieces are named in', () => {
  const m = open([
      at('R1', 'b22', 4, 0, 0),
      at('L1', 'b22', -6, 0, 0),
      at('R2', 'b22', 6, 0, 0),
      at('L2', 'b22', -8, 0, 0),
    ]),
    list = ['R1', 'L2', 'R2', 'L1'].map((id) => m.bricks.find((b) => b.id === id));
  assert.equal(run(m, { update: moved(list, { x: 1 }) }), null);
  assert.deepEqual(
    ['R1', 'R2', 'L1', 'L2'].map((id) => spot(m, id)[0]),
    [5, 7, -7, -9],
  );
});
test('a piece on the plane named first has no side, so the next one decides', () => {
  const m = open([at('mid', 'b22', -1, 0, 0), at('R', 'b22', 4, 0, 0), at('L', 'b22', -6, 0, 0)]),
    list = ['mid', 'L', 'R'].map((id) => m.bricks.find((b) => b.id === id)),
    turned = list.map((b) => ({ id: b.id, patch: { z: b.z + (b.id === 'R' ? 9 : 1) } }));
  assert.equal(run(m, { update: turned }), null);
  assert.deepEqual([spot(m, 'mid')[2], spot(m, 'L')[2], spot(m, 'R')[2]], [1, 1, 1]);
});
test('a move, a turn, a paint and a delete are made on the other side too, as one undo step', () => {
  const m = open([at('R', 's23', 4, 0, 0, 1), at('L', 's23', -7, 0, 0, 3)]);
  assert.ok(isSymmetric(m.bricks, X0));
  for (const make of [
    (b) => ({ update: moved([b], { x: 2, y: 1, z: -3 }) }),
    (b) => ({ update: rotated([b]) }),
    (b) => ({ update: rotated([b], pivotAt({ x: 5, z: 1 })) }),
    (b) => ({ update: mirrored([b], 'x') }),
    (b) => ({ update: recoloured([b], C[3]) }),
    (b) => ({ update: replacedPart([b], 'b24') }),
    (b) => ({ remove: [b.id] }),
  ]) {
    const before = JSON.stringify(m.bricks),
      steps = m.past.length;
    assert.equal(symmetric(m.bricks, make(m.bricks[0]), X0).mirrored, 1);
    assert.equal(run(m, make(m.bricks[0])), null);
    assert.notEqual(JSON.stringify(m.bricks), before);
    assert.ok(isSymmetric(m.bricks, X0), JSON.stringify(m.bricks));
    assert.equal(m.past.length, steps + 1);
    m.undo();
    assert.equal(JSON.stringify(m.bricks), before);
    m.redo();
  }
  assert.equal(m.bricks.length, 0);
});
test("the partner's patch holds only the kinds of key the edit had", () => {
  // The two halves look alike and are written differently: a 2 x 2 turned by one is still itself.
  const bricks = [at('R', 'b22', 4, 0, 0, 0), at('L', 'b22', -6, 0, 0, 1)],
    patch = (p) => symmetric(bricks, { update: [{ id: 'R', patch: p }] }, X0).ops.update[1];
  assert.deepEqual(patch({ color: C[5] }), { id: 'L', patch: { color: C[5] } });
  assert.deepEqual(patch({ y: 3 }), { id: 'L', patch: { y: 3 } });
  assert.deepEqual(patch({ x: 6, y: 0, z: 2 }), { id: 'L', patch: { x: -8, y: 0, z: 2 } });
  assert.deepEqual(patch({ x: 6, r: 2 }), { id: 'L', patch: { x: -8, r: 1 } }, 'it looks right as it is turned');
  assert.deepEqual(patch({ mystery: 4 }), { id: 'L', patch: { mystery: 4 } });
  assert.deepEqual(patch({ part: 'p22' }), { id: 'L', patch: { part: 'p22', r: 1 } });
  assert.deepEqual(patch({ z: 2, color: C[5], mystery: 4 }), { id: 'L', patch: { z: 2, color: C[5], mystery: 4 } });
});
test('a turn or another part moves the corner of the partner when its footprint needs it', () => {
  const m = open([at('R', 'b24', 4, 0, 0), at('L', 'b24', -8, 0, 0)]);
  assert.equal(run(m, { update: [{ id: 'R', patch: { r: 1 } }] }), null);
  assert.deepEqual(
    [spot(m, 'R'), spot(m, 'L')],
    [
      [4, 0, 0, 1],
      [-6, 0, 0, 1],
    ],
  );
  assert.equal(run(m, { update: [{ id: 'R', patch: { part: 'b11' } }] }), null);
  assert.deepEqual(spot(m, 'L'), [-5, 0, 0, 1]);
});
test('which group, pattern or id a piece has is not carried to its partner', () => {
  const { ops } = symmetric(
    pair().bricks,
    { update: [{ id: 'R', patch: { assembly: 'g', id: 'new', feature: 'f' } }] },
    X0,
  );
  assert.deepEqual(ops.update, [{ id: 'R', patch: { assembly: 'g', id: 'new', feature: 'f' } }]);
});
test('a piece that only fills the same box is no partner: it has to look like the image', () => {
  const R = at('R', 's22', 4, 0, 0, 1),
    wrong = at('L', 's22', -6, 0, 0, 1),
    right = { ...wrong, r: 3 };
  assert.equal(partnerOf([R, wrong], R, X0), null);
  assert.equal(partnerOf([R, right], R, X0), right);
  assert.equal(partnerOf([R, { ...right, part: 'b22' }], R, X0), null);
  assert.equal(partnerOf([R, { ...right, y: 3 }], R, X0), null);
  assert.deepEqual(symmetric([R, wrong], { remove: ['R'] }, X0).ops.remove, ['R']);
});
test('a plate is no partner for a brick on the same studs, and neither is a piece whose side holes or studs face elsewhere', () => {
  const brick = at('R', 'b22', 4, 0, 0),
    plate = at('L', 'p22', -6, 0, 0);
  assert.equal(partnerOf([brick, plate], brick, X0), null);
  assert.equal(partnerOf([brick, plate], plate, X0), null);
  for (const id of ['h11o', 'n11o']) {
    const b = at('R', id, 4, 0, 0, 0),
      across = at('L', id, -5, 0, 0, 1),
      alike = { ...across, r: 2 };
    assert.equal(partnerOf([b, across], b, X0), null, id);
    assert.equal(partnerOf([b, alike], b, X0), alike, id);
  }
});
test('halves of different colours are still partners', () => {
  const bricks = [at('R', 'b22', 4, 0, 0), at('L', 'b22', -6, 0, 0, 0, { color: C[4] })];
  assert.equal(partnerOf(bricks, bricks[0], X0), bricks[1]);
  assert.deepEqual(symmetric(bricks, { remove: ['R'] }, X0).ops.remove, ['R', 'L']);
});
test('a piece on the plane has no partner, and neither does one with nothing at its image', () => {
  const mid = at('mid', 'b24', -2, 0, 0);
  assert.equal(partnerOf([mid], mid, X0), null);
  assert.equal(partnerOf([mid], at('new', 'b11', 5, 0, 0), X0), null);
  const m = open([mid, at('lone', 'b22', 6, 0, 0)]);
  assert.equal(run(m, { update: moved(m.bricks, { z: 2 }) }), null);
  assert.deepEqual(
    [spot(m, 'mid'), spot(m, 'lone')],
    [
      [-2, 0, 2, 0],
      [6, 0, 2, 0],
    ],
  );
});
test('partnerOf agrees with a plain search over random builds, with and without its index', () => {
  const rand = seeded(11);
  let found = 0;
  for (let round = 0; round < 40; round++) {
    const sym = { axis: pick(rand, ['x', 'z']), at: whole(rand, -4, 4) / 2 },
      m = randomSymmetric(rand, sym, 30),
      index = boxIndex(m.bricks);
    for (const b of m.bricks) {
      const image = seen({ ...b, color: C[0] }, sym),
        want = m.bricks.find((o) => o !== b && seen({ ...o, color: C[0] }) === image) || null;
      assert.equal(partnerOf(m.bricks, b, sym), want);
      assert.equal(partnerOf(m.bricks, b, sym, index), want);
      if (want) found++;
    }
  }
  assert.ok(found > 500, String(found));
});
test('an image that would overlap its piece is refused, whether the piece is added, moved or turned', () => {
  assert.deepEqual(symmetric([], { add: [at('a', 'b24', -1, 0, 0)] }, X0), { error: OVERLAPS });
  const m = pair();
  for (const patch of [{ x: -1 }, { x: 0, part: 'b24', y: 0 }]) {
    const ops = { update: [{ id: 'R', patch }] };
    if (patch.x === -1) assert.equal(run(m, ops), OVERLAPS, 'two pieces cannot both stand on the plane');
    else assert.equal(run(m, ops), null, 'against the plane is not over it');
  }
  const long = open([at('a', 'b14', 0, 0, 0, 1)]);
  assert.equal(run(long, { update: [{ id: 'a', patch: { r: 0, x: -1 } }] }), OVERLAPS);
  assert.deepEqual(spot(long, 'a'), [0, 0, 0, 1]);
});
test('another part or a turn that leaves a centred piece over the plane is refused', () => {
  const m = open([at('a', 'b22', -1, 0, 0), at('s', 's22', -1, 0, 6, 0)]);
  assert.equal(run(m, { update: [{ id: 'a', patch: { part: 'b24' } }] }), OVERLAPS);
  assert.equal(run(m, { update: [{ id: 's', patch: { r: 1 } }] }), OVERLAPS);
  assert.equal(run(m, { update: [{ id: 's', patch: { r: 2 } }] }), null);
});
test('a slope centred on the plane but falling across it is not its own image', () => {
  assert.equal(symmetric([], { add: [at('a', 's22', -1, 0, 0, 1)] }, X0).error, OVERLAPS);
  const along = symmetric([], { add: [at('a', 's22', -1, 0, 0, 0)] }, X0);
  assert.equal(along.ops.add.length, 1);
  assert.equal(along.mirrored, 0);
});
test('a piece that already straddles can be painted and deleted, and not moved to straddle again', () => {
  const m = open([at('a', 'b24', -1, 0, 0)]);
  assert.equal(run(m, { update: recoloured(m.bricks, C[2]) }), null);
  assert.equal(run(m, { update: moved(m.bricks, { z: 1 }) }), OVERLAPS);
  assert.equal(run(m, { update: [{ id: 'a', patch: { y: 3 } }] }), OVERLAPS);
  assert.equal(run(m, { update: moved(m.bricks, { x: 1 }) }), null);
  assert.equal(run(m, { remove: ['a'] }), null);
});
test('a piece moved off the plane goes alone', () => {
  const m = open([at('mid', 'b22', -1, 0, 0)]),
    out = symmetric(m.bricks, { update: moved(m.bricks, { x: 5 }) }, X0);
  assert.equal(out.mirrored, 0);
  assert.equal(m.batch(out.ops), null);
  assert.equal(m.bricks.length, 1);
});
test('a twin that already stands, or is in the same add, is not added again', () => {
  const m = pair();
  m.batch({ remove: ['R'] });
  assert.equal(run(m, { add: [at('', 'b22', 4, 0, 0, 2)] }), null);
  assert.equal(m.bricks.length, 2);
  const both = symmetric([], { add: [at('a', 's22', 4, 0, 0, 1), at('b', 's22', -6, 0, 0, 3)] }, X0);
  assert.equal(both.ops.add.length, 2);
  // Standing before the edit is not enough: this one is on its way out.
  const swap = symmetric(pair().bricks, { remove: ['R'], add: [at('n', 'b22', 4, 0, 0)] }, X0);
  assert.equal(swap.ops.add.length, 2);
  assert.deepEqual(swap.ops.remove, ['R', 'L']);
  const leaving = symmetric(
    pair().bricks,
    { update: moved([pair().bricks[0]], { z: 4 }), add: [at('n', 'b22', 4, 0, 0)] },
    X0,
  );
  assert.equal(leaving.ops.add.length, 2);
});
test('a twin keeps every field of its piece that symmetry does not mean to change', () => {
  const raw = { ...at('a', 'l12e', 4, 3, 1, 0), mystery: { deep: 1 }, locked: true, assembly: 'g' },
    [, twin] = symmetric([], { add: [frozen(raw)] }, X0).ops.add;
  const { id, ...rest } = raw;
  assert.deepEqual(twin, { ...rest, x: -6, r: 2 });
  const [, plain] = symmetric([], { add: [at('a', 'b22', 4, 0, 0, 0, { feature: 'f' })] }, X0).ops.add;
  assert.deepEqual(Object.keys(plain).sort(), ['color', 'part', 'r', 'x', 'y', 'z'], 'neither its id nor its pattern');
});
test('a locked partner refuses the whole edit, and only true is locked', () => {
  const bricks = (locked) => [
    at('R', 'b22', 4, 0, 0),
    at('L', 'b22', -6, 0, 0, 0, { locked }),
    at('o', 'b22', 4, 0, 6),
  ];
  const edits = [
    {
      update: [
        { id: 'o', patch: { z: 8 } },
        { id: 'R', patch: { z: 1 } },
      ],
    },
    { update: [{ id: 'R', patch: { color: C[1] } }] },
    { remove: ['o', 'R'] },
    {
      update: [
        { id: 'R', patch: { z: 1 } },
        { id: 'L', patch: { z: 1 } },
      ],
    },
  ];
  for (const ops of edits) {
    assert.deepEqual(symmetric(bricks(true), ops, X0), { error: IMAGE_LOCKED });
    for (const no of [false, 1, 'true', null, undefined]) assert.equal(symmetric(bricks(no), ops, X0).error, undefined);
  }
  // Unlocking is the one edit a locked piece takes, so it takes it from the other side as well.
  assert.deepEqual(symmetric(bricks(true), { update: [{ id: 'R', patch: { locked: false } }] }, X0).ops.update, [
    { id: 'R', patch: { locked: false } },
    { id: 'L', patch: { locked: false } },
  ]);
  assert.deepEqual(symmetric(bricks(true), { update: [{ id: 'R', patch: { locked: true } }] }, X0).ops.update, [
    { id: 'R', patch: { locked: true } },
    { id: 'L', patch: { locked: true } },
  ]);
  for (const more of [{ color: C[1] }, { z: 1 }])
    assert.deepEqual(
      symmetric(bricks(true), { update: [{ id: 'R', patch: { locked: false, ...more } }] }, X0),
      { error: IMAGE_LOCKED },
      'unlocking opens the door to nothing else in the same edit',
    );
  assert.equal(symmetric(bricks(true), { update: [{ id: 'o', patch: { z: 8 } }] }, X0).error, undefined);
});
test('a pattern copy is never a partner and never leads one', () => {
  const m = open([at('s', 'b22', 4, 0, 0)]);
  assert.equal(m.addPattern({ sources: ['s'], count: 2, x: -10, y: 0, z: 0 }), null);
  const [s, copy] = m.bricks;
  assert.equal(copy.x, -6);
  assert.equal(partnerOf(m.bricks, s, X0), null);
  assert.equal(partnerOf(m.bricks, copy, X0), null);
  assert.equal(run(m, { update: recoloured([copy], C[2]) }), COPY_LOCKED);
  // Everything selected, the copy first: the source goes where it was sent and the copy follows it.
  assert.equal(run(m, { update: moved([copy, s], { x: 1 }) }), null);
  assert.deepEqual(
    m.bricks.map((b) => b.x),
    [5, -5],
  );
});
test('a pattern copy at the place of a twin stands for it, unless the edit may take the copy away', () => {
  const build = () => {
      const m = open([at('s', 'b22', 4, 0, 0), at('o', 'b11', 9, 0, 9)]);
      m.addPattern({ sources: ['s'], count: 2, x: -10, y: 0, z: 4 });
      return m;
    },
    add = [at('', 'b22', 4, 0, 4)],
    places = (m) => m.bricks.filter((b) => b.part === 'b22').map((b) => [b.x, b.z]);
  // Nothing else happens, or only to pieces that can't be the source of the copy, or the source stays where it is.
  for (const ops of [
    { add },
    { add, remove: ['o'] },
    { add, update: [{ id: 'o', patch: { z: 10 } }] },
    { add, update: [{ id: 's', patch: { color: C[2] } }] },
  ]) {
    const m = build();
    assert.equal(run(m, ops), null, JSON.stringify(ops));
    assert.deepEqual(
      places(m).sort(),
      [
        [4, 0],
        [4, 4],
        [-6, 4],
      ].sort(),
    );
  }
  // The copy goes where its source goes, so the twin is added.
  for (const [ops, want] of [
    [
      { add, remove: ['s'] },
      [
        [4, 4],
        [-6, 4],
      ],
    ],
    [
      { add, update: [{ id: 's', patch: { z: -4 } }] },
      [
        [4, -4],
        [4, 4],
        [-6, 0],
        [-6, 4],
      ],
    ],
  ]) {
    const m = build();
    assert.equal(run(m, ops), null, JSON.stringify(ops));
    assert.deepEqual(places(m).sort(), want.sort());
  }
});
test('over random builds with a pattern, what an accepted edit adds always has its image', () => {
  let accepted = 0,
    byCopy = 0;
  for (let seed = 1; seed <= 400; seed++) {
    const rand = seeded(seed),
      m = open([]);
    for (let i = 0; i < 6; i++) m.add({ ...randomPiece(rand), part: pick(rand, ['b11', 'b12']) });
    m.addPattern({
      sources: [m.bricks[0].id, m.bricks[1].id],
      count: 3,
      x: whole(rand, -3, 3),
      y: 0,
      z: whole(rand, 1, 3),
    });
    const copies = m.bricks.filter((b) => b.feature);
    if (!copies.length) continue;
    const [asked] = mirrored([pick(rand, copies)], 'x', { plane: 0 }).map((u) => ({
        ...m.bricks.find((b) => b.id === u.id),
        ...u.patch,
      })),
      other = m.bricks[whole(rand, 0, 5)],
      ops = {
        add: [{ ...asked, feature: undefined }],
        ...pick(rand, [
          { remove: [other.id] },
          { update: moved([other], { x: whole(rand, -1, 1), z: whole(rand, -1, 1) }) },
          {},
        ]),
      };
    if (symmetric(m.bricks, ops, X0).ops?.add.length === 1) byCopy++;
    if (run(m, ops)) continue;
    accepted++;
    const there = m.bricks.map((b) => seen({ ...b, color: C[0] })),
      added = m.bricks.find((b) => b.id === m.lastAdded[0]);
    assert.ok(there.includes(seen({ ...added, color: C[0] }, X0)), 'seed ' + seed);
  }
  assert.ok(accepted > 60 && byCopy > 60, `${accepted} accepted, ${byCopy} with a copy for a twin`);
});
test('a copy named first does not decide which side leads', () => {
  const m = open([at('s', 'b11', -9, 0, 5), at('R', 'b22', 4, 0, 0), at('L', 'b22', -6, 0, 0)]);
  m.addPattern({ sources: ['s'], count: 2, x: 17, y: 0, z: 0 });
  const copy = m.bricks.find((b) => b.feature),
    by = (id) => m.bricks.find((b) => b.id === id);
  assert.equal(run(m, { update: moved([copy, by('L'), by('R'), by('s')], { x: 1 }) }), null);
  assert.deepEqual([spot(m, 'L')[0], spot(m, 'R')[0]], [-5, 3]);
});
test('when one half is deleted and the other changed, the side that leads decides for both', () => {
  const m = pair();
  const { ops } = symmetric(m.bricks, { update: [{ id: 'R', patch: { z: 4 } }], remove: ['L'] }, X0);
  assert.deepEqual(ops.remove, []);
  assert.deepEqual(ops.update[1], { id: 'L', patch: { z: 4 } });
  const lone = [at('x', 'b11', -9, 0, 9)],
    other = symmetric(
      [...m.bricks, ...lone],
      {
        update: [
          { id: 'x', patch: { z: 10 } },
          { id: 'R', patch: { z: 4 } },
        ],
        remove: ['L'],
      },
      X0,
    ).ops;
  assert.deepEqual(other.remove, ['L', 'R']);
  assert.deepEqual(other.update, [{ id: 'x', patch: { z: 10 } }]);
});
test('when the side that leads is asked for nothing, the other side does nothing either', () => {
  for (const patch of [{}, undefined, { assembly: undefined }])
    for (const other of [
      { update: [{ id: 'L', patch: { x: -9 } }] },
      { update: [{ id: 'L', patch: { color: C[3], r: 1 } }] },
      { remove: ['L'] },
    ]) {
      const m = pair(),
        ops = { ...other, update: [{ id: 'R', patch }, ...(other.update || [])] },
        out = symmetric(m.bricks, ops, X0);
      assert.equal(out.mirrored, 0);
      assert.equal(run(m, ops), null);
      assert.deepEqual(
        [spot(m, 'R'), spot(m, 'L')],
        [
          [4, 0, 0, 0],
          [-6, 0, 0, 0],
        ],
      );
      assert.ok(isSymmetric(m.bricks, X0));
    }
});
test('the side that follows keeps what it was asked about its own group, which is not mirrored', () => {
  const update = (id, more) => ({ id, patch: { assembly: 'g', ...more } });
  assert.deepEqual(symmetric(pair().bricks, { update: [update('R'), update('L')] }, X0), {
    ops: { add: [], update: [update('R'), update('L')], remove: [] },
    mirrored: 0,
  });
  assert.deepEqual(
    symmetric(pair().bricks, { update: [update('R', { z: 2 }), update('L', { z: 5 })] }, X0).ops.update,
    [update('R', { z: 2 }), update('L', { z: 2 })],
  );
});
test('a plane on a half stud, across Z, and one off the middle all work', () => {
  for (const sym of [
    { axis: 'z', at: 0 },
    { axis: 'x', at: 1.5 },
    { axis: 'z', at: -2.5 },
  ]) {
    const m = open([]);
    assert.equal(run(m, { add: [at('', 'l12e', 5, 0, 6, 1)] }, sym), null);
    assert.equal(m.bricks.length, 2);
    assert.ok(isSymmetric(m.bricks, sym));
  }
});
test('a plane at minus zero is a plane at zero', () => {
  const [, twin] = symmetric([], { add: [at('a', 'b11', -1, 0, 0)] }, { axis: 'x', at: -0 }).ops.add;
  assert.ok(Object.is(twin.x, 0));
});
test('at the piece limit a pair is refused whole', () => {
  const m = new Model();
  for (let i = 0; i < LIMIT - 1; i++)
    m.bricks.push(at('f' + i, 'p11', (i % 32) - 16, Math.floor(i / 512), (Math.floor(i / 32) % 16) - 16));
  assert.equal(run(m, { add: [at('', 'b11', 4, 0, 5)] }), 'The 4,000-piece limit is reached');
  assert.equal(m.bricks.length, LIMIT - 1);
});
test('with gravity on the pair is judged together', () => {
  const m = pair();
  m.setGravity(true);
  assert.notEqual(run(m, { add: [at('', 'b22', 4, 9, 0)] }), null);
  assert.equal(run(m, { add: [at('', 'b22', 4, 3, 0)] }), null);
  assert.equal(m.bricks.length, 4);
  m.undo();
  assert.equal(m.bricks.length, 2);
});
test('what the model refuses is still for the model to refuse', () => {
  for (const bad of [
    { part: 'nope' },
    { r: 4 },
    { r: 1e12 },
    { r: NaN },
    { x: 0.5 },
    { x: Infinity },
    { x: undefined },
    { z: 'four' },
    { color: 'red' },
  ]) {
    const m = pair(),
      before = JSON.stringify(m.bricks);
    assert.equal(run(m, { add: [{ ...at('', 'b11', 4, 0, 6), ...bad }] }), 'Invalid brick', JSON.stringify(bad));
    assert.equal(run(m, { update: [{ id: 'R', patch: bad }] }), 'Invalid brick', JSON.stringify(bad));
    assert.equal(JSON.stringify(m.bricks), before);
  }
  // Turning a slope a million million quarters would never end, so a turn that is not one of the four gets no image.
  assert.equal(symmetric([], { add: [at('', 's22', 4, 0, 6, 5)] }, X0).ops.add.length, 1);
  assert.equal(run(pair(), { update: [{ id: 'nobody', patch: { x: 1 } }] }), 'Choose a brick first');
  assert.equal(run(pair(), { remove: ['nobody'] }), null);
  assert.equal(run(pair(), { update: [{ id: 'R' }] }), null, 'a patch that is not there changes nothing');
  assert.deepEqual(symmetric([], {}, X0), { ops: { add: [], update: [], remove: [] }, mirrored: 0 });
});
test('the last patch for a piece named twice is the one that counts, as in the model', () => {
  const m = pair();
  assert.equal(
    run(m, {
      update: [
        { id: 'R', patch: { z: 9 } },
        { id: 'R', patch: { z: 2 } },
      ],
    }),
    null,
  );
  assert.deepEqual([spot(m, 'R')[2], spot(m, 'L')[2]], [2, 2]);
});
test('the rest of an edit passes through', () => {
  const features = [],
    { ops } = symmetric([], { features, add: [] }, X0);
  assert.equal(ops.features, features);
});

function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function pick(rand, list) {
  return list[Math.floor(rand() * list.length)];
}
function whole(rand, from, to) {
  return from + Math.floor(rand() * (to - from + 1));
}
const randomPiece = (rand) => ({
  part: pick(rand, PARTS).id,
  x: whole(rand, -12, 11),
  y: whole(rand, 0, 3) * 3,
  z: whole(rand, -12, 11),
  r: whole(rand, 0, 3),
  color: pick(rand, C),
});
function randomSymmetric(rand, sym, tries) {
  const m = new Model();
  for (let i = 0; i < tries; i++) {
    const add = [randomPiece(rand)];
    // Now and then a piece centred on the plane.
    if (rand() < 0.3) {
      const b = bounds(add[0]);
      add[0][sym.axis] = Math.floor(sym.at - (sym.axis === 'x' ? b.w : b.d) / 2);
    }
    run(m, { add }, sym);
  }
  m.past.length = 0;
  return m;
}
// SYMMETRY_RUNS=20 node --test tests/symmetry.test.js goes on for longer.
const RUNS = Number(process.env.SYMMETRY_RUNS || 1);
test('random edits keep a symmetric build symmetric, are undone exactly, and a refused one changes nothing', () => {
  const done = {},
    kinds = {
      move: (list, rand) => ({
        update: moved(list, { x: whole(rand, -2, 2), y: whole(rand, 0, 1) * 3, z: whole(rand, -2, 2) }),
      }),
      turn: (list) => ({ update: rotated(list) }),
      pivot: (list, rand) => ({ update: rotated(list, pivotAt({ x: rand() * 8 - 4, z: rand() * 8 - 4 })) }),
      flip: (list, rand) => ({ update: mirrored(list, pick(rand, ['x', 'z'])) }),
      paint: (list, rand) => ({ update: recoloured(list, pick(rand, C)) }),
      swap: (list, rand) => ({ update: replacedPart(list, pick(rand, PARTS).id) }),
      remove: (list) => ({ remove: list.map((b) => b.id) }),
      copy: (list, rand) => ({ add: arrayed(list, 2, { x: whole(rand, -3, 3), y: 0, z: whole(rand, -3, 3) }) }),
      // The first piece is asked for nothing and the rest for something, as when a caller names more than it changes.
      idle: (list, rand) => ({
        update: [{ id: list[0].id, patch: {} }, ...moved(list.slice(1), { x: whole(rand, -1, 1), z: 1 })],
      }),
      mixed: (list, rand) => ({
        update: moved(list.slice(1), { z: 1 }),
        remove: list.slice(0, 1).map((b) => b.id),
        add: [randomPiece(rand)],
      }),
    };
  let refused = 0,
    halves = 0;
  for (let seed = 1; seed <= 25 * RUNS; seed++) {
    const rand = seeded(seed),
      sym = { axis: pick(rand, ['x', 'z']), at: whole(rand, -4, 4) / 2 },
      m = randomSymmetric(rand, sym, 25);
    if (seed % 4 === 0) m.setGravity(true);
    m.past.length = 0;
    if (!isSymmetric(m.bricks, sym)) continue;
    for (let i = 0; i < 40 && m.bricks.length; i++) {
      const kind = pick(rand, Object.keys(kinds)),
        list = Array.from({ length: whole(rand, 1, 4) }, () => pick(rand, m.bricks)).filter(
          (b, j, all) => all.indexOf(b) === j,
        );
      if (rand() < 0.4) {
        const twin = partnerOf(m.bricks, list[0], sym);
        if (twin && !list.includes(twin)) list.push(twin);
      }
      const ops = kinds[kind](list, rand),
        on = (b) => seen({ ...b, color: C[0] }) === seen({ ...b, color: C[0] }, sym),
        before = JSON.stringify(m.bricks),
        centred = list.filter(on).map((b) => b.id),
        where = `seed ${seed} step ${i} ${kind}`,
        err = run(m, ops, sym);
      if (err) {
        refused++;
        assert.equal(JSON.stringify(m.bricks), before, where);
        continue;
      }
      const after = JSON.stringify(m.bricks);
      if (after === before) continue;
      // The design lets a piece leave the plane alone, and that is the only way a build stops being symmetric. It has left
      // when it is clear of the plane; one that still stands across it should have been refused.
      const clear = (b) => bounds(b)[sym.axis] >= sym.at || bounds(b)[sym.axis + '2'] <= sym.at,
        left = centred.some((id) => m.bricks.some((b) => b.id === id && !on(b) && clear(b)));
      if (!left) {
        assert.ok(isSymmetric(m.bricks, sym), where);
        done[kind] = (done[kind] || 0) + 1;
        if (list.some((b) => list.some((o) => o !== b && partnerOf(JSON.parse(before), b, sym)?.id === o.id))) halves++;
        // What the first piece was asked to do is what it did.
        const first = ops.update?.find((u) => !centred.includes(u.id));
        if (first && !ops.remove && !m.fallen) {
          const now = m.bricks.find((b) => b.id === first.id);
          for (const k of Object.keys(first.patch)) assert.equal(now[k], first.patch[k], where);
        }
      }
      m.undo();
      assert.equal(JSON.stringify(m.bricks), before, where + ' undone');
      if (left || !isSymmetric(JSON.parse(after), sym)) continue;
      m.redo();
      assert.equal(JSON.stringify(m.bricks), after, where + ' redone');
    }
  }
  for (const kind of Object.keys(kinds)) assert.ok(done[kind] >= 10, `${kind}: ${done[kind]}`);
  assert.ok(refused > 50 && halves > 50, `${refused} refused, ${halves} with both halves`);
});
