// Every part drawn by a mould of its own, held against the row it is made from: what the row claims, where it has studs
// and what it says of its underside have to be what is drawn. Rows that are not in the parts table yet are read from
// tests/rows-pending.js, so a drawing is checked before its part ships and goes on being checked after.
//
// Lengths are in twentieths of a stud, as in dist/src/mould.js: 20 to a stud, 8 to a plate, and a stud is a disc 12
// across and 4 high. A place on the half-stud grid is 10. x runs along a part's width, z along its depth, y is up, all
// from the corner at x- and z-. Geometry comes in studs, with the middle of the part's foot at the origin.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as T from '../dist/vendor/three.webgpu.js';
import { PARTS } from '../dist/src/model.js';
import { outline, elevation, boxes, familyBody, studs, mould } from '../dist/src/mould.js';
import { compile } from '../dist/src/shape.js';
import { ROWS } from './rows-pending.js';

// Three's add-ons ask for Three by its bare name, which plain Node cannot answer: tests/looks.test.js says how that is
// got round and why.
const vendor = (name) => new URL(`../dist/vendor/${name}.js`, import.meta.url);
async function addon(name) {
  const text = await readFile(vendor(name), 'utf8'),
    code = text.replace(/^(\} from )'three'/m, `$1'${vendor('three.webgpu').href}'`);
  return import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
}
const { mergeGeometries } = await addon('BufferGeometryUtils'),
  { RoundedBoxGeometry } = await addon('RoundedBoxGeometry'),
  kit = { ...T, mergeGeometries, RoundedBoxGeometry };

const STUD = 20,
  HALF = 10,
  PLATE = 8,
  DISC = 6,
  RISE = 4;
const FLAGS = ['corner', 'wedge', 'inv', 'arch', 'panel', 'frame', 'sheet', 'bracket', 'jumper'];
const flags = (p) => FLAGS.filter((flag) => p[flag]);
const rows = [...PARTS, ...ROWS].filter((p) => flags(p).length);
// The whole table as it is written, copied before anything is drawn from it.
const written = structuredClone([...PARTS, ...ROWS]);
const row = (id) => rows.find((p) => p.id === id);
const range = (n) => Array.from({ length: n }, (_, i) => i);
const near = (a, b, slack = 1e-6) => Math.abs(a - b) <= slack;

// ---- What a row says ------------------------------------------------------------------------------------------------

// The plates a half cell claims, as bits. A row speaks of whole cells or of half ones.
function claimed(p, u, v) {
  if (!p.vol) return 2 ** p.h - 1;
  if (p.vol.length === p.w * p.d) return p.vol[(v >> 1) * p.w + (u >> 1)];
  return p.vol[v * 2 * p.w + u];
}
const finely = (p) => !!p.vol && p.vol.length !== p.w * p.d;
const halves = (i, j) => [
  [2 * i, 2 * j],
  [2 * i + 1, 2 * j],
  [2 * i, 2 * j + 1],
  [2 * i + 1, 2 * j + 1],
];
const column = (p, i, j) => halves(i, j).reduce((bits, [u, v]) => bits | claimed(p, u, v), 0);
const lowest = (bits) => 31 - Math.clz32(bits & -bits);
const top = (p, i, j) => (column(p, i, j) ? (p.top ? p.top[j * p.w + i] : 1) : 0);
function bottom(p, i, j) {
  if (p.bot) return p.bot[j * p.w + i];
  return column(p, i, j) & 1 ? 1 : 0;
}
const cells = (p) => range(p.d).flatMap((j) => range(p.w).map((i) => [i, j]));

// ---- What is drawn --------------------------------------------------------------------------------------------------

// The drawing as solids with a flat shape: { axis, shape, from, to }, the shape in the two directions across the axis
// (x and z for y, z and y for x, x and y for z). Worked out once for each row.
const shapes = new Map();
function solids(p) {
  if (!shapes.has(p)) shapes.set(p, taken(p));
  return shapes.get(p);
}
function taken(p) {
  const plan = outline(p),
    side = elevation(p);
  if (plan) return [{ axis: 'y', shape: plan, from: 0, to: PLATE * p.h }];
  if (side) return [{ axis: side.axis, shape: side.profile, from: 0, to: STUD * (side.axis === 'x' ? p.w : p.d) }];
  return boxes(p).map(([x0, y0, z0, x1, y1, z1]) => ({
    axis: 'y',
    shape: [
      [x0, z0],
      [x1, z0],
      [x1, z1],
      [x0, z1],
    ],
    from: y0,
    to: y1,
  }));
}
// A point or a box seen from the end of a solid: [across, up the shape, along the axis].
const facing = { x: ([x, y, z]) => [z, y, x], y: ([x, y, z]) => [x, z, y], z: ([x, y, z]) => [x, y, z] };
const area = (shape) => {
  let sum = 0;
  shape.forEach(([a, b], i) => {
    const [c, d] = shape[(i + 1) % shape.length];
    sum += a * d - c * b;
  });
  return sum / 2;
};
// The part of a polygon inside a box, one side of the box at a time, in two dimensions or in three. What only touches the
// box is kept.
function clipped(shape, low, high) {
  for (const k of low.keys())
    for (const [sign, edge] of [
      [1, low[k]],
      [-1, high[k]],
    ]) {
      const depth = (q) => sign * (q[k] - edge),
        kept = [];
      shape.forEach((q, i) => {
        const next = shape[(i + 1) % shape.length],
          here = depth(q),
          there = depth(next);
        if (here >= 0) kept.push(q);
        if (here * there < 0) kept.push(q.map((c, n) => c + (here / (here - there)) * (next[n] - c)));
      });
      shape = kept;
    }
  return shape;
}
// How much plastic there is in a box, from its corner [x, y, z] nearest the origin to the opposite one. Solids that
// overlap are counted twice, which is all the same here: the question is whether there is any.
const plastic = (p, low, high) =>
  solids(p).reduce((sum, s) => {
    const [a0, b0, c0] = facing[s.axis](low),
      [a1, b1, c1] = facing[s.axis](high),
      along = Math.min(c1, s.to) - Math.max(c0, s.from);
    return sum + (along > 0 ? along * Math.abs(area(clipped(s.shape, [a0, b0], [a1, b1]))) : 0);
  }, 0);
function within(shape, a, b) {
  let odd = false;
  for (let i = 0, j = shape.length - 1; i < shape.length; j = i++) {
    const [c, d] = shape[i],
      [e, f] = shape[j];
    if (d > b !== f > b && a < c + ((e - c) * (b - d)) / (f - d)) odd = !odd;
  }
  return odd;
}
// How far a point is from the edge of a shape.
function margin(shape, a, b) {
  let least = Infinity;
  for (let i = 0, j = shape.length - 1; i < shape.length; j = i++) {
    const [c, d] = shape[i],
      [e, f] = [shape[j][0] - c, shape[j][1] - d],
      t = Math.max(0, Math.min(1, ((a - c) * e + (b - d) * f) / (e * e + f * f)));
    least = Math.min(least, Math.hypot(a - c - t * e, b - d - t * f));
  }
  return least;
}
// How deep a point is in the plastic, or below zero how far it is from any, at least.
const depth = (p, at) =>
  Math.max(
    ...solids(p).map((s) => {
      const [a, b, c] = facing[s.axis](at);
      return Math.min(margin(s.shape, a, b) * (within(s.shape, a, b) ? 1 : -1), c - s.from, s.to - c);
    }),
  );
// A stud's disc is all on plastic: its middle, and three rings of points out to its rim.
const discOn = (p, x, z, y) =>
  range(48).every((k) =>
    [0, DISC / 3, (2 * DISC) / 3, DISC - 1e-6].every(
      (r) => depth(p, [x + r * Math.cos((k * Math.PI) / 24), y, z + r * Math.sin((k * Math.PI) / 24)]) > 0,
    ),
  );

// ---- The rows themselves --------------------------------------------------------------------------------------------

test('a row with a mould of its own has the shape the parts table asks of it, and one copy only', () => {
  const known = [...PARTS, ...ROWS].map((p) => p.id);
  assert.equal(new Set(known).size, known.length, 'an id is used twice');
  assert.ok(rows.length >= 29, `${rows.length} rows with a mould of their own`);
  for (const p of rows) {
    const n = p.w * p.d,
      list = (name, sizes, highest) => {
        if (!(name in p)) return;
        assert.ok(sizes.includes(p[name].length), `${p.id}: ${name} has ${p[name].length} entries`);
        assert.ok(
          p[name].every((v) => Number.isInteger(v) && v >= 0 && v <= highest),
          `${p.id}: ${name}`,
        );
      };
    assert.equal(p.since, p.frame || p.sheet || p.bracket ? 7 : 3, p.id);
    assert.match(p.name, /^\d × \d( × \d)?, [a-z ]+$/, p.id);
    assert.ok(p.h <= 30, p.id);
    list('vol', [n, 4 * n], 2 ** p.h - 1);
    list('top', [n], 1);
    list('bot', [n], 3);
    list('rail', [n], 1);
    for (const [P, Q] of [...(p.jump || []), ...(p.tubes || [])])
      assert.ok(P > 0 && P < 2 * p.w && Q > 0 && Q < 2 * p.d, `${p.id}: a stud or a tube off the part`);
    for (const [i, j] of cells(p)) {
      if (column(p, i, j)) continue;
      assert.ok(!p.top || !p.top[j * p.w + i], `${p.id}: a stud on an empty cell`);
      assert.ok(!p.bot || !p.bot[j * p.w + i], `${p.id}: an underside to an empty cell`);
    }
  }
});

test('a row has the studs and the sockets the design gives it: over the opening of a frame, in the middle of a jumper', () => {
  // How many studs a part has, and how many sockets.
  const wanted = [
    'cb22 3 3, cp22 3 3, j12 1 2, j22 1 4, i12 2 1, i13 3 1, i22 4 2, i23 6 2, ku12 2 2, kd12 2 2',
    'wr23 3 3, wl23 3 3, wr24 4 4, wl24 4 4, wc22 3 3, wc33 6 6, wc44 10 10, a14 4 2, a16 6 2, a142 4 2, a162 6 2',
    'pn12 0 2, pn14 0 4, pn122 2 2, wf22 2 2, wf43 2 4, wp43 0 0, df46 2 4, dl46 0 0',
  ];
  for (const line of wanted.join(', ').split(', ')) {
    const p = row(line.split(' ')[0]),
      sockets = cells(p).filter(([i, j]) => bottom(p, i, j) === 1);
    assert.equal(`${p.id} ${studs(p).length} ${sockets.length}`, line);
    if (p.rail) assert.deepEqual(p.top, p.rail, p.id);
    if (p.jumper) assert.deepEqual(p.jump, [[p.w, p.d]], p.id);
  }
});

// What the design and the rulings say of each row, cell by cell, so that a number that slips when a row is moved into the
// parts table is noticed: the size as w x d x h, a 1 for each cell with a stud, what is under each cell (as in `bot`)
// and the listed tubes, in half studs. A star is a row that speaks of its plates by the half cell.
const CELLS = `
  cb22   2x2x3   1110 1110
  cp22   2x2x1   1110 1110
  j12    2x1x1   00 11 2,1
  j22    2x2x1   0000 1111
  i12    1x2x3   11 12
  i13    1x3x3   111 122
  i22    2x2x3   1111 1122
  i23    2x3x3   111111 112222
  ku12   2x2x3   0011 2211
  kd12   2x2x3   0011 2211
  wr23   3x2x1   000111 222111 4,2
  wl23   3x2x1   000111 222111 2,2
  wr24   4x2x1   00001111 22221111 6,2
  wl24   4x2x1   00001111 22221111 2,2
  wc22   2x2x1   1110 1112 2,2
  wc33   3x3x1   111110100 111112120 4,2 2,4
  wc44   4x4x1   1111111011001000 1111111211201200 6,2 4,4 2,6
  a14*   4x1x3   1111 1221
  a16    6x1x3   111111 122221
  a142*  4x1x6   1111 1221
  a162*  6x1x6   111111 122221
  pn12*  2x1x3   00 11
  pn14*  4x1x3   0000 1111
  pn122* 2x1x6   11 11
  wf22   2x1x6   11 11
  wf43*  4x1x9   0110 1111
  wp43*  4x1x7   0000 0330
  df46*  4x1x18  0110 1111
  dl46*  4x1x16  0000 0330`;
test('a row has the size, the studs, the undersides and the tubes the design gives it, cell by cell', () => {
  const said = rows.map((p) => {
    const each = (of) =>
      cells(p)
        .map(([i, j]) => of(p, i, j))
        .join('');
    return [p.id + (finely(p) ? '*' : ''), [p.w, p.d, p.h].join('x'), each(top), each(bottom), ...(p.tubes || [])];
  });
  const wanted = CELLS.trim().split('\n');
  assert.deepEqual(
    said.map((line) => line.join(' ')).sort(),
    wanted.map((line) => line.trim().replace(/ +/g, ' ')).sort(),
  );
});

// What a person reads: the group, the name in it, and the name by itself where that needs more words.
const NAMES = {
  cb22: 'Bricks: 2 × 2, corner',
  cp22: 'Plates: 2 × 2, corner',
  j12: 'Tiles: 1 × 2, jumper: Jumper plate 1 × 2',
  j22: 'Tiles: 2 × 2, jumper: Jumper plate 2 × 2',
  i12: 'Slopes: 1 × 2, inverted',
  i13: 'Slopes: 1 × 3, inverted',
  i22: 'Slopes: 2 × 2, inverted',
  i23: 'Slopes: 2 × 3, inverted',
  ku12: 'Studs: 1 × 2, bracket up: Bracket 1 × 2, up',
  kd12: 'Studs: 1 × 2, bracket down: Bracket 1 × 2, down',
  wr23: 'Wedges: 2 × 3, right',
  wl23: 'Wedges: 2 × 3, left',
  wr24: 'Wedges: 2 × 4, right',
  wl24: 'Wedges: 2 × 4, left',
  wc22: 'Wedges: 2 × 2, cut corner',
  wc33: 'Wedges: 3 × 3, cut corner',
  wc44: 'Wedges: 4 × 4, cut corner',
  a14: 'Walls: 1 × 4, arch: Arch 1 × 4',
  a16: 'Walls: 1 × 6, arch: Arch 1 × 6',
  a142: 'Walls: 1 × 4 × 2, arch: Arch 1 × 4 × 2',
  a162: 'Walls: 1 × 6 × 2, arch: Arch 1 × 6 × 2',
  pn12: 'Walls: 1 × 2 × 1, panel: Panel 1 × 2 × 1',
  pn14: 'Walls: 1 × 4 × 1, panel: Panel 1 × 4 × 1',
  pn122: 'Walls: 1 × 2 × 2, panel: Panel 1 × 2 × 2',
  wf22: 'Walls: 1 × 2 × 2, window: Window frame 1 × 2 × 2',
  wf43: 'Walls: 1 × 4 × 3, window: Window frame 1 × 4 × 3',
  wp43: 'Walls: 1 × 4 × 3, pane: Window pane 1 × 4 × 3',
  df46: 'Walls: 1 × 4 × 6, door: Door frame 1 × 4 × 6',
  dl46: 'Walls: 1 × 4 × 6, leaf: Door leaf 1 × 4 × 6',
};
test('a row has the group and the names the design gives it, and only a panel says that it has a front', () => {
  for (const p of rows) {
    assert.equal([p.group, p.name, p.full].filter((word) => word !== undefined).join(': '), NAMES[p.id], p.id);
    assert.equal(p.front, p.panel, p.id);
  }
});

test('every row with a drawing flag has one mould, and no part from before has any', () => {
  const moulds = (p) => [outline, elevation, boxes].filter((of) => of(p) !== null);
  for (const p of rows) {
    assert.equal(flags(p).length, 1, `${p.id} has ${flags(p).join(' and ') || 'no flag'}`);
    assert.equal(moulds(p).length, 1, `${p.id} is drawn by ${moulds(p).map((of) => of.name) || 'nothing'}`);
  }
  for (const p of PARTS.filter((p) => !flags(p).length)) assert.deepEqual(moulds(p), [], p.id);
});

test('the numbers of a drawing are the ones the design gives its family, in twentieths', () => {
  const drawing = (id) => outline(row(id)) || elevation(row(id))?.profile || boxes(row(id));
  // Inverted slopes along z: a root one stud deep, then up to a lip 4 or 3 high.
  const slopes = {
    2: '0,0 20,0 40,20 40,24 0,24',
    3: '0,0 20,0 60,21 60,24 0,24',
  };
  for (const id of ['i12', 'i13', 'i22', 'i23']) assert.equal(drawing(id).join(' '), slopes[id[2]], id);
  // Arches along x: the size of the block, the middle of the round, its half axes and the height it springs from.
  for (const [id, w, h, [x, y], [across, up], spring] of [
    ['a14', 80, 24, [40, -4], [20, 20], 0],
    ['a16', 120, 24, [60, -42], [58, 58], 0],
    ['a142', 80, 48, [40, 20], [20, 20], 20],
    ['a162', 120, 48, [60, 0], [40, 36], 0],
  ]) {
    const all = drawing(id),
      round = all.filter(([a, b]) => near(((a - x) / across) ** 2 + ((b - y) / up) ** 2, 1, 1e-9)),
      rest = all.filter((q) => !round.includes(q));
    assert.ok(round.length >= 25, `${id}: a round of ${round.length - 1} pieces`);
    assert.deepEqual([round[0][1], round.at(-1)[1], Math.max(...round.map((q) => q[1]))], [spring, spring, y + up], id);
    assert.equal(rest.join(' '), `0,0 ${spring ? '20,0 60,0 ' : ''}${w},0 ${w},${h} 0,${h}`, id);
  }
  // Boxes, each from its corner at x-, y- and z- to the opposite one.
  for (const [id, wanted] of Object.entries({
    // A floor one plate high and a wall 3 thick. The tall panel has a roof 4 thick for its studs to stand on.
    pn12: '0,0,0,40,8,20 0,0,0,40,24,3',
    pn14: '0,0,0,80,8,20 0,0,0,80,24,3',
    pn122: '0,0,0,40,8,20 0,0,0,40,48,3 0,44,0,40,48,20',
    // A sill and a lintel 8 high and posts of 4, or of 10 where a pane or a leaf goes in.
    wf22: '0,0,0,40,8,20 0,40,0,40,48,20 0,0,0,4,48,20 36,0,0,40,48,20',
    wf43: '0,0,0,80,8,20 0,64,0,80,72,20 0,0,0,10,72,20 70,0,0,80,72,20',
    df46: '0,0,0,80,8,20 0,136,0,80,144,20 0,0,0,10,144,20 70,0,0,80,144,20',
    // Sheets three studs wide and 4 thick, halfway through the depth.
    wp43: '10,0,8,70,56,12',
    dl46: '10,0,8,70,128,12',
    // A plate, and a wall 4 thick outside it that goes 20 up from its foot or 20 down from its top.
    ku12: '0,0,20,40,8,40 0,0,16,40,20,20',
    kd12: '0,16,20,40,24,40 0,4,16,40,24,20',
    j12: '0,0,0,40,8,20',
    j22: '0,0,0,40,8,40',
  }))
    assert.equal(drawing(id).join(' '), wanted, id);
});

// ---- Mesh against mask: the four checks -----------------------------------------------------------------------------

test('a drawing keeps to the box of its part, and what reaches a side of it does so to the last bit', () => {
  for (const p of rows)
    for (const s of solids(p)) {
      const size = facing[s.axis]([STUD * p.w, PLATE * p.h, STUD * p.d]);
      for (const at of s.shape.flatMap((q) => [s.from, s.to].map((along) => [...q, along])))
        at.forEach((c, k) =>
          assert.ok(c === 0 || c === size[k] || (c > 0.5 && c < size[k] - 0.5), `${p.id}: ${at} in ${size}`),
        );
    }
});
test('a cell or half cell claims a plate if and only if there is plastic in it', () => {
  for (const p of rows) {
    const size = finely(p) ? HALF : STUD;
    for (const v of range((p.d * STUD) / size))
      for (const u of range((p.w * STUD) / size))
        for (const k of range(p.h)) {
          const low = [u * size, k * PLATE, v * size],
            amount = plastic(
              p,
              low,
              low.map((c, i) => c + (i === 1 ? PLATE : size)),
            ),
            claims = !!((finely(p) ? claimed(p, u, v) : column(p, u, v)) & (1 << k));
          assert.equal(amount > 1e-6, claims, `${p.id}: ${amount} of plastic at ${low} (${size} wide)`);
        }
  }
});

test('where a row has a stud, all of its disc is on plastic', () => {
  for (const p of rows) {
    for (const [i, j] of cells(p)) {
      if (!top(p, i, j)) continue;
      const height = PLATE * (32 - Math.clz32(column(p, i, j)));
      assert.ok(discOn(p, STUD * (i + 0.5), STUD * (j + 0.5), height - 0.01), `${p.id}: the stud on cell ${i}, ${j}`);
    }
    for (const [P, Q] of p.jump || [])
      assert.ok(discOn(p, HALF * P, HALF * Q, PLATE * p.h - 0.01), `${p.id}: the stud at ${P}, ${Q}`);
  }
});

// The underside, by the kind the row gives it. Drawings are closed underneath, as every part of the studio is, so for a
// socket the question is whether there is a body over the whole stud to hold it, and for a hollow whether a stud can
// stand there clear of the drawing.
test('a socket or a tube has plastic over all of a stud, and in a plan the hollows are the cells the cut goes through', () => {
  for (const p of rows) {
    for (const [i, j] of cells(p)) {
      const kind = bottom(p, i, j);
      if (!kind) {
        // An empty cell has no underside, and beside the rails a sheet has nothing under it to hold on to.
        assert.ok(p.sheet || !column(p, i, j), `${p.id}: cell ${i}, ${j} says nothing of its underside`);
        continue;
      }
      if (outline(p)) {
        const amount = plastic(p, [STUD * i, 0, STUD * j], [STUD * (i + 1), 1, STUD * (j + 1)]);
        assert.equal(
          kind,
          near(amount, STUD * STUD) ? 1 : 2,
          `${p.id}: cell ${i}, ${j} has ${amount} of ${STUD * STUD}`,
        );
      }
      if (kind !== 1) continue;
      const foot = PLATE * lowest(column(p, i, j));
      for (const y of [foot + 0.01, foot + RISE - 0.01])
        assert.ok(discOn(p, STUD * (i + 0.5), STUD * (j + 0.5), y), `${p.id}: the socket of cell ${i}, ${j}`);
    }
    for (const [P, Q] of p.tubes || []) {
      assert.ok(discOn(p, HALF * P, HALF * Q, 0.01), `${p.id}: the tube at ${P}, ${Q}`);
      const around = [
        [P / 2 - 1, Q / 2 - 1],
        [P / 2, Q / 2 - 1],
        [P / 2 - 1, Q / 2],
        [P / 2, Q / 2],
      ];
      const found = P % 2 === 0 && Q % 2 === 0 && around.every(([i, j]) => bottom(p, i, j) === 1);
      assert.ok(!found, `${p.id}: the tube at ${P}, ${Q} is found without being listed`);
    }
  }
});

// How deep the drawing reaches into a stud that stands under a hollow, with its foot at the lowest plate claimed around
// it. Studs stand under the middle of a cell, and half a stud off it where a piece on the half-stud grid would have one.
// Sampled every eighth of a twentieth.
function reach({ shape }, across, up) {
  let deepest = 0;
  for (let a = -DISC; a <= DISC; a += 0.125)
    for (let b = 0; b <= RISE; b += 0.125)
      if (within(shape, across + a, up + b)) deepest = Math.max(deepest, margin(shape, across + a, up + b));
  return Math.round(deepest * 100) / 100;
}
function hollows(p) {
  const [side] = solids(p),
    along = side.axis === 'z',
    found = [];
  for (const P of range(2 * (along ? p.w : p.d)).slice(1)) {
    // The half cells on each side of the stud's middle, and the cells they are in.
    const beside = [P - 1, P],
      cell = (u) => (along ? [u >> 1, 0] : [0, u >> 1]);
    if (!beside.every((u) => bottom(p, ...cell(u)) === 2)) continue;
    const level = Math.min(...beside.map((u) => lowest(along ? claimed(p, u, 0) : claimed(p, 0, u))));
    found.push([P, level, reach(side, HALF * P, PLATE * level)]);
  }
  return found;
}
test('a stud under a hollow stands clear of an arch or a slope to within a twentieth, but for the two long slopes', () => {
  // Half studs along the part, the plate the stud stands at, and how deep the drawing is in it.
  const measured = Object.fromEntries(rows.filter((p) => p.inv || p.arch).map((p) => [p.id, hollows(p)]));
  assert.deepEqual(measured, {
    // The face of a 45 degree slope touches the near rim of the stud and no more.
    i12: [[3, 0, 0]],
    i22: [[3, 0, 0]],
    // The real part has a notch for this stud, which the profile leaves out.
    i13: [
      [3, 0, 1.68],
      [4, 0, 0],
      [5, 1, 0],
    ],
    i23: [
      [3, 0, 1.68],
      [4, 0, 0],
      [5, 1, 0],
    ],
    a14: [
      [3, 0, 0],
      [4, 1, 0],
      [5, 0, 0],
    ],
    a16: [
      [3, 0, 0.44],
      [4, 0, 0],
      [5, 1, 0],
      [6, 1, 0],
      [7, 1, 0],
      [8, 0, 0],
      [9, 0, 0.44],
    ],
    a142: [
      [3, 2, 0],
      [4, 4, 0],
      [5, 2, 0],
    ],
    a162: [
      [3, 0, 0],
      [4, 2, 0],
      [5, 3, 0],
      [6, 4, 0.44],
      [7, 3, 0],
      [8, 2, 0],
      [9, 0, 0],
    ],
  });
  for (const [id, list] of Object.entries(measured))
    for (const [P, , deep] of list) assert.ok(deep <= 1 || (['i13', 'i23'].includes(id) && P === 3), `${id} at ${P}`);
});

test('a stud under a cut cell: how far its middle is from the cut, on the plastic or off it', () => {
  const measured = {};
  for (const p of rows.filter((p) => p.wedge)) {
    const shape = outline(p);
    measured[p.id] = cells(p)
      .filter(([i, j]) => bottom(p, i, j) === 2)
      .map(([i, j]) => {
        const at = [STUD * (i + 0.5), STUD * (j + 0.5)],
          // The cut is the one edge that runs along neither axis.
          k = shape.findIndex((q, k) => q.every((c, n) => c !== shape[(k + 1) % shape.length][n])),
          far = margin([shape[k], shape[(k + 1) % shape.length]], ...at);
        return Math.round((within(shape, ...at) ? far : -far) * 100) / 100 + 0;
      });
  }
  assert.deepEqual(measured, {
    wr23: [-6.32, 0, 6.32],
    wl23: [6.32, 0, -6.32],
    wr24: [-7.28, -2.43, 2.43, 7.28],
    wl24: [7.28, 2.43, -2.43, -7.28],
    wc22: [0],
    wc33: [0, 0],
    wc44: [0, 0, 0],
  });
});

test('the wall of a bracket, the cells of which are hollow, is clear of a stud under them', () => {
  for (const p of rows.filter((p) => p.bracket))
    for (const [i, j] of cells(p).filter(([i, j]) => bottom(p, i, j) === 2)) {
      const y = PLATE * lowest(column(p, i, j)),
        centre = [STUD * (i + 0.5), STUD * (j + 0.5)],
        corner = (sign) => [centre[0] + sign * DISC, centre[1] + sign * DISC];
      assert.equal(plastic(p, [corner(-1)[0], y, corner(-1)[1]], [corner(1)[0], y + RISE, corner(1)[1]]), 0, p.id);
    }
});

// A quarter turn carries the corner of a part the way the scene turns it, about +y.
const turned = ({ w, d }, r, [x, z]) =>
  [
    [x, z],
    [z, STUD * w - x],
    [STUD * w - x, STUD * d - z],
    [STUD * d - z, x],
  ][r];
// The same outline may start at any corner and run either way round.
const loop = (points) => {
  const edges = (list) =>
    list
      .map((q, i) => `${q} ${list[(i + 1) % list.length]}`)
      .sort()
      .join('|');
  return [edges(points), edges([...points].reverse())].sort()[0];
};
test("an outline is the mirror image of its partner's at every turn, or of its own where it has no partner", () => {
  for (const p of rows.filter((p) => p.corner || p.wedge)) {
    const q = p.mirror ? row(p.mirror) : p;
    if (p.mirror) {
      assert.equal(q.mirror, p.id);
      assert.deepEqual([q.w, q.d, q.h], [p.w, p.d, p.h]);
    }
    for (const r of range(4))
      for (const axis of [0, 1]) {
        const size = r % 2 ? [p.d, p.w] : [p.w, p.d],
          image = outline(p)
            .map((corner) => turned(p, r, corner))
            .map((corner) => corner.map((c, k) => (k === axis ? STUD * size[k] - c : c))),
          fits = range(4).filter((t) => loop(outline(q).map((corner) => turned(q, t, corner))) === loop(image));
        assert.equal(fits.length, 1, `${p.id} at turn ${r}, mirrored in ${'xz'[axis]}: ${q.id} at turns ${fits}`);
      }
  }
});

test('partners say the same of their cells, seen in the mirror', () => {
  const across = (p, list, width) => list?.map((_, k) => list[k - (k % width) + width - 1 - (k % width)]);
  for (const p of rows.filter((p) => p.mirror)) {
    const q = row(p.mirror);
    assert.equal(outline(p) && outline(q) && loop(outline(p)) === loop(outline(q)), false, `${p.id} and ${q.id}`);
    for (const name of ['vol', 'top', 'bot', 'rail'])
      assert.deepEqual(q[name], across(p, p[name], p[name]?.length === 4 * p.w * p.d ? 2 * p.w : p.w), p.id);
    for (const name of ['jump', 'tubes'])
      assert.deepEqual(
        q[name],
        p[name]?.map(([P, Q]) => [2 * p.w - P, Q]),
        p.id,
      );
  }
});

// ---- The mesh -------------------------------------------------------------------------------------------------------

const read = (g, name) => {
  const { array, itemSize } = g.attributes[name];
  return range(array.length / itemSize).map((i) => Array.from(array.subarray(i * itemSize, (i + 1) * itemSize)));
};
// The triangles of a geometry, each with its corners, their normals and its shade.
function triangles(g) {
  const at = read(g, 'position'),
    normal = read(g, 'normal'),
    color = read(g, 'color');
  return range(at.length / 3).map((n) => {
    const shades = new Set(color.slice(3 * n, 3 * n + 3).flat());
    assert.equal(shades.size, 1, 'a triangle of more than one shade');
    return { at: at.slice(3 * n, 3 * n + 3), normal: normal.slice(3 * n, 3 * n + 3), shade: [...shades][0] };
  });
}
const minus = (a, b) => a.map((c, k) => c - b[k]),
  dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  unit = (a) => a.map((c) => c / Math.hypot(...a)),
  facing3 = ([a, b, c]) => cross(minus(b, a), minus(c, a));
// Which triangles run along each edge, one way and the other. Points closer than a ten-thousandth of a stud are one.
function edges(list) {
  const key = (q) => q.map((c) => Math.round(c * 1e4) + 0).join(),
    found = new Map();
  for (const triangle of list) {
    const names = triangle.at.map(key);
    names.forEach((a, k) => {
      const b = names[(k + 1) % 3],
        name = a < b ? `${a} ${b}` : `${b} ${a}`;
      if (!found.has(name)) found.set(name, [[], []]);
      found.get(name)[a < b ? 0 : 1].push({ ...triangle, k });
    });
  }
  return [...found.values()];
}
const closed = (list) => edges(list).every(([one, other]) => one.length === 1 && other.length === 1);
const span = (list) =>
  [0, 1, 2].map((k) => {
    const values = list.flatMap((t) => t.at.map((q) => q[k]));
    return [Math.min(...values), Math.max(...values)];
  });
// Every part with a mould of its own, drawn: the body, and what stands on it.
const drawn = rows.map((p) => {
  const body = triangles(withShade(familyBody(kit, p))),
    whole = triangles(mould(kit, p));
  return { p, body, whole, rest: whole.slice(body.length) };
});
function withShade(g) {
  if (!g.attributes.color)
    g.setAttribute(
      'color',
      new T.Float32BufferAttribute(
        g.attributes.position.array.map(() => 1),
        3,
      ),
    );
  return g;
}

test('no surface has a hole: every edge is shared by two triangles that run along it in opposite directions', () => {
  for (const { p, body, whole } of drawn) {
    assert.ok(closed(body), `the body of ${p.id}`);
    assert.ok(closed(whole), p.id);
  }
  // The same question asked of the parts from before finds the ones that are not closed: the skirt of the dome and the
  // walls of side holes are tubes with open ends, set against a face. Nothing new is made that way.
  const plain = PARTS.filter((p) => !flags(p).length);
  assert.deepEqual(
    plain.filter((p) => !closed(triangles(mould(kit, p)))).map((p) => p.id),
    plain.filter((p) => p.dome || p.sideHoles).map((p) => p.id),
  );
});

test('no face is inside out: every triangle faces the way its normals say, and a body has its volume inside', () => {
  for (const { p, body, whole } of drawn) {
    for (const { at, normal } of whole) {
      const out = facing3(at);
      assert.ok(Math.hypot(...out) > 1e-9, `${p.id}: a triangle with no surface`);
      for (const n of normal) {
        assert.ok(near(Math.hypot(...n), 1, 1e-5), `${p.id}: a normal that is not one long`);
        assert.ok(dot(unit(out), n) > 0.7, `${p.id}: a triangle lit from the wrong side`);
      }
    }
    assert.ok(body.reduce((sum, { at: [a, b, c] }) => sum + dot(a, cross(b, c)), 0) > 0, p.id);
  }
});

// The heights at which a line straight up at [x, z] goes through a surface, given as the triangles lines() makes ready. A
// point is inside a closed one if an odd number of them are above it.
const lines = (list) => list.map((at) => ({ at, out: facing3(at), flat: at.map(([x, , z]) => [x, z]) }));
const heights = (list, x, z) =>
  list
    .filter(({ flat }) => within(flat, x, z))
    .map(({ at: [q], out }) => q[1] - (out[0] * (x - q[0]) + out[2] * (z - q[2])) / out[1]);
test('the body is the drawing: a point well inside one is inside the other, and a point well outside is outside', () => {
  // The same places every time, spread by chance so that no wall is missed for being thin. The body is drawn at most
  // 0.57 inside the drawing, and 0.3 more round an edge.
  let seed = 54;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const { p, body } of drawn) {
    const list = lines(body.map((t) => t.at)),
      count = [0, 0];
    for (let n = 0; n < 60 * p.w * p.d; n++) {
      const x = random() * STUD * p.w,
        z = random() * STUD * p.d,
        up = heights(list, x / STUD - p.w / 2, z / STUD - p.d / 2);
      for (let y = random() * 3; y < PLATE * p.h; y += 3) {
        const deep = depth(p, [x, y, z]);
        if (Math.abs(deep) < 0.9) continue;
        assert.equal(up.filter((h) => h > y / STUD).length % 2 === 1, deep > 0, `${p.id} at ${[x, y, z]}`);
        count[+(deep > 0)]++;
      }
    }
    assert.ok(count[1] > 50, `${p.id}: ${count[1]} points inside`);
  }
});

test('a pane fills its window and a leaf its doorway, touching nothing, with a line of air at each side, at the sill and at the lintel', () => {
  for (const [frame, sheet] of [
    ['wf43', 'wp43'],
    ['df46', 'dl46'],
  ].map((pair) => pair.map((id) => drawn.find(({ p }) => p.id === id)))) {
    // A sheet has the box of its frame and goes in where the frame stands, one plate up. It claims what is free there.
    const { p } = sheet;
    assert.deepEqual([p.w, p.d], [frame.p.w, frame.p.d], p.id);
    for (const [u, v] of cells(p).flatMap(([i, j]) => halves(i, j)))
      assert.equal(
        claimed(p, u, v) << 1,
        ~claimed(frame.p, u, v) & (2 ** frame.p.h - 1),
        `${p.id}: half cell ${u}, ${v}`,
      );
    assert.deepEqual(
      p.bot,
      frame.p.rail.map((rail) => 3 * rail),
      p.id,
    );
    // No triangle of the frame comes into the box round the sheet, not even to touch it, and the sheet is not inside it.
    const [low, high] = [0, 1].map((n) => span(sheet.whole).map((ends, k) => ends[n] + (k === 1 ? 0.4 : 0)));
    for (const { at } of frame.whole)
      assert.equal(clipped(at, low, high).length, 0, `${p.id} meets its frame at ${at}`);
    assert.ok(depth(frame.p, [(STUD * p.w) / 2, PLATE * (1 + p.h / 2), (STUD * p.d) / 2]) < 0, p.id);
    // How far it is to the frame, straight out from each side of the sheet, straight down from its foot and straight
    // up from its head.
    const upright = lines(frame.whole.map((t) => t.at)),
      lying = lines(frame.whole.map((t) => t.at.map(([x, y, z]) => [y, x, z])));
    for (const s of [0.03, 0.41, 0.97])
      for (const t of [0.29, 0.62]) {
        const [x, y, z] = low.map((c, k) => c + (k === 2 ? t : s) * (high[k] - c)),
          across = heights(lying, y, z),
          along = heights(upright, x, z),
          air = [
            low[0] - Math.max(...across.filter((c) => c < low[0])),
            Math.min(...across.filter((c) => c > high[0])) - high[0],
            low[1] - Math.max(...along.filter((c) => c < low[1])),
            Math.min(...along.filter((c) => c > high[1])) - high[1],
          ];
        for (const gap of air) assert.ok(gap > 0 && gap <= 0.1, `${p.id}: ${air} of air at ${[x, y, z]}`);
      }
  }
});

test('a body keeps the clearance of a brick: 0.0225 studs at each side and 0.0175 above and below', () => {
  for (const { p, body } of drawn) {
    const height = p.h * 0.4,
      side = (size) => [-size / 2 + 0.0225, size / 2 - 0.0225],
      expected = [side(p.w), [0.0175, height - 0.0175], side(p.d)];
    // A face that stands inside its cell, where no neighbour comes up to it, is drawn where it is.
    if (p.bracket) {
      expected[1] = p.bracket === 'up' ? [0.0175, 1] : [0.2, height - 0.0175];
      expected[2][0] = -0.2;
    }
    // A sheet is half a stud narrower than its box at each side, which is where the posts of its frame are.
    if (p.sheet) [expected[0], expected[2]] = [side(p.w - 1), [-0.1, 0.1]];
    span(body).forEach((ends, k) =>
      ends.forEach((end, n) => {
        // A wing comes to its back edge with the rounded tip of its wide end, not with a face.
        const short = (p.wedge === 'r' || p.wedge === 'l') && k === 2 && n === 0 ? 0.03 : 0;
        assert.ok(
          near(end, expected[k][n]) || (end > expected[k][n] && end < expected[k][n] + short),
          `${p.id}: ${'xyz'[k]} ${ends}, not ${expected[k]}`,
        );
      }),
    );
  }
});

// The flat faces of a drawing: which way each one faces and how far out it lies. Without what is hidden inside, and
// without the pieces of a round, which run on into one another.
function flats(p) {
  const found = [];
  for (const { axis, shape, from, to } of solids(p)) {
    // The way from [across, up the shape, along] to [x, y, z] is the way back as well.
    const lie = facing[axis],
      way = shape.map(([a, b], k) => {
        const [c, d] = shape[(k + 1) % shape.length];
        return [(c - a) / Math.hypot(c - a, d - b), (d - b) / Math.hypot(c - a, d - b)];
      }),
      round = way.map(([a, b], k) => Math.abs(a * way.at(k - 1)[1] - b * way.at(k - 1)[0]) < 0.24),
      turn = Math.sign(area(shape)),
      seen = (at) => depth(p, lie(at)) < 0;
    shape.forEach(([a, b], k) => {
      const next = (k + 1) % shape.length,
        [c, d] = way[k],
        out = [turn * d, -turn * c],
        long = Math.hypot(shape[next][0] - a, shape[next][1] - b);
      if (round[k] || round[next]) return;
      const free = range(Math.floor(long)).some((t) =>
        range(to - from).some((s) =>
          seen([a + c * (t + 0.5) + out[0] * 0.01, b + d * (t + 0.5) + out[1] * 0.01, from + s + 0.5]),
        ),
      );
      if (free) found.push({ out: lie([...out, 0]), far: out[0] * a + out[1] * b });
    });
    for (const [end, sign] of [
      [from, -1],
      [to, 1],
    ]) {
      const free = range(Math.max(...shape.map((q) => q[0]))).some((a) =>
        range(Math.max(...shape.map((q) => q[1]))).some(
          (b) => within(shape, a + 0.5, b + 0.5) && seen([a + 0.5, b + 0.5, end + sign * 0.01]),
        ),
      );
      if (free) found.push({ out: lie([0, 0, sign]), far: sign * end });
    }
  }
  return found;
}
test('every flat face of a drawing is in the body as a flat face, in its place or a clearance inside it', () => {
  const GAP = [0.45, 0.35, 0.45];
  for (const { p, body } of drawn) {
    const wanted = flats(p).map(({ out, far }) => {
        const k = out.findIndex((c) => Math.abs(c) === 1);
        // A slanted face keeps clear as much as the straight ones do. A straight one keeps clear where a neighbour can
        // come up to it, which is on the half-stud grid and between two plates, and stays in its place elsewhere.
        if (k < 0) return { out, far: far - Math.hypot(...out.map((c, i) => c * GAP[i])) };
        return { out, far: far % (k === 1 ? PLATE : HALF) ? far : far - GAP[k] };
      }),
      found = body
        .map(({ at, normal }) => ({ at, normal, out: unit(facing3(at)) }))
        .filter(({ normal, out }) => normal.every((n) => dot(n, out) > 0.99999))
        .map(({ at: [[x, y, z]], out }) => ({
          out,
          far: dot(out, [STUD * (x + p.w / 2), STUD * y, STUD * (z + p.d / 2)]),
        })),
      same = (a) => (b) => dot(a.out, b.out) > 0.99999 && near(a.far, b.far, 2e-3),
      say = ({ out, far }) => `${p.id}: facing ${out.map((c) => c.toFixed(3))}, ${far.toFixed(3)} out`;
    for (const face of wanted) assert.ok(found.some(same(face)), `${say(face)} is missing`);
    for (const face of found) assert.ok(wanted.some(same(face)), `${say(face)} is not in the drawing`);
  }
});

test('a body is moulded, not cut: no edge that sticks out is sharp, and the light runs round it without a crease', () => {
  for (const { p, body } of drawn)
    for (const [[one], [other]] of edges(body)) {
      const [n, m] = [one, other].map((t) => unit(facing3(t.at))),
        away = other.at[(other.k + 2) % 3];
      if (dot(n, minus(away, one.at[0])) > -1e-7) continue;
      assert.ok(dot(n, m) > Math.cos((24 * Math.PI) / 180), `${p.id}: an edge at ${one.at[one.k]}`);
      // The edge runs from corner k to the next in one triangle and back again in the other.
      for (const [a, b] of [
        [one.k, (other.k + 1) % 3],
        [(one.k + 1) % 3, other.k],
      ])
        assert.ok(dot(one.normal[a], other.normal[b]) > 0.9999, `${p.id}: a crease at ${one.at[a]}`);
    }
});

test("the edges are as round as a brick's: every body goes flat as far from its ends as a brick does", () => {
  // From each end of a body along x, y and z, how far in the flat faces begin that run that way. In between is the
  // rounding, so a sharper edge makes this shorter and a softer one longer.
  const rounding = (body) => {
    const flat = body.filter((t) => t.normal.every((n) => dot(n, unit(facing3(t.at))) > 0.99999)),
      whole = span(body);
    return [0, 1, 2].map((k) => {
      const [low, high] = span(flat.filter((t) => Math.abs(facing3(t.at)[k]) < 1e-9))[k];
      return [low - whole[k][0], whole[k][1] - high];
    });
  };
  const brick = rounding(triangles(mould(kit, { id: 'plain', w: 2, d: 2, h: 3 })).slice(0, -48 * 4))[0][0];
  assert.ok(near(brick, 0.035), `a brick's own is ${brick}`);
  for (const { p, body } of drawn)
    rounding(body).forEach((ends, k) =>
      ends.forEach((far, n) => {
        // A wing ends in a tip at z-, which is as round but has no flat face across it to measure from.
        if ((p.wedge === 'r' || p.wedge === 'l') && k === 2 && n === 0) return;
        assert.ok(
          near(far, brick, 1e-5),
          `${p.id}: ${'xyz'[k]}${'-+'[n]} is rounded over ${far}, a brick over ${brick}`,
        );
      }),
    );
});

test('a part has at most twice the triangles of the plain brick of its size, arches aside', () => {
  for (const { p, whole } of drawn) {
    const plain = triangles(mould(kit, { id: 'plain', w: p.w, d: p.d, h: p.h })).length;
    assert.ok(whole.length <= (p.arch ? 3 : 2) * plain, `${p.id}: ${whole.length} triangles beside ${plain}`);
  }
});

test('studs stand where the row has them, on the plate it has them on, and are the studs of a brick to the byte', () => {
  for (const { p, rest } of drawn) {
    const wanted = range(p.w).flatMap((i) =>
      range(p.d)
        .filter((j) => top(p, i, j))
        .map((j) => [i, j, 32 - Math.clz32(column(p, i, j))]),
    );
    assert.deepEqual(
      studs(p),
      [...wanted.map(([i, j, level]) => [2 * i + 1, 2 * j + 1, level]), ...(p.jump || []).map((at) => [...at, p.h])],
      p.id,
    );
    wanted.forEach(([i, j, level], n) => {
      const brick = triangles(mould(kit, { id: 'plain', w: p.w, d: p.d, h: level })),
        first = brick.length - 48 * p.w * p.d + 48 * (i * p.d + j);
      assert.deepEqual(rest.slice(48 * n, 48 * n + 48), brick.slice(first, first + 48), `${p.id}: cell ${i}, ${j}`);
    });
    // Nothing else is drawn but the open stud of a jumper and the side studs of a bracket.
    const more = rest.length - 48 * wanted.length;
    assert.equal(more > 0, !!(p.jumper || p.bracket), `${p.id}: ${more} triangles more`);
  }
});

test('a stud stands on the highest plate its cell claims, whichever half of the cell that is in', () => {
  for (const at of range(4)) {
    const vol = range(8).map((k) => (k === [0, 1, 4, 5][at] ? 4 : k % 4 < 2 ? 1 : 0));
    assert.deepEqual(studs({ id: 'one of two', w: 2, d: 1, h: 3, vol }), [[1, 1, 3]], `half cell ${at}`);
  }
  // On a part three cells by two, with plastic in one half cell and nowhere else, each half cell in turn.
  for (const v of range(4))
    for (const u of range(6)) {
      const vol = range(24).map((k) => (k === 6 * v + u ? 4 : 0));
      assert.deepEqual(
        studs({ id: 'one of six', w: 3, d: 2, h: 3, vol }),
        [[2 * (u >> 1) + 1, 2 * (v >> 1) + 1, 3]],
        `half cell ${u}, ${v}`,
      );
    }
});

test('the stud of a jumper is as big as any and hollow, with a dark wall and a darker floor', () => {
  for (const { p, rest } of drawn.filter(({ p }) => p.jumper)) {
    const [P, Q] = p.jump[0],
      [x, z] = [(P - p.w) / 2, (Q - p.d) / 2],
      top = p.h * 0.4,
      brick = span(triangles(mould(kit, { id: 'plain', w: 1, d: 1, h: p.h })).slice(-48));
    span(rest).forEach((ends, k) =>
      ends.forEach((end, n) => assert.ok(near(end, brick[k][n] + [x, 0, z][k]), `${p.id}: ${'xyz'[k]} ${ends}`)),
    );
    // Looking straight down on it, from the middle outwards.
    const seen = (r) =>
      rest
        .filter((t) => facing3(t.at)[1] > 1e-6)
        .filter((t) =>
          within(
            t.at.map(([a, , c]) => [a, c]),
            x + r,
            z + 0.003,
          ),
        )
        .sort((a, b) => b.at[0][1] - a.at[0][1])[0];
    for (const r of [0.004, 0.1, 0.17]) {
      assert.ok(near(seen(r).shade, 0.22), `${p.id}: the floor`);
      assert.ok(
        seen(r).at.every((q) => near(q[1], top) && q[1] < top + 0.1),
        `${p.id}: the floor is down on the plate`,
      );
    }
    for (const r of [0.2, 0.27]) assert.deepEqual([seen(r).shade, near(seen(r).at[0][1], top + 0.13)], [1, true]);
    const walls = rest.filter((t) => t.shade === 0.5);
    assert.equal(walls.length, 24, `${p.id}: the wall of the bore`);
    for (const { at, normal } of walls)
      at.forEach((q, k) => assert.ok(dot(minus([x, q[1], z], q), normal[k]) > 0.18, `${p.id}: the wall faces inwards`));
  }
  for (const { p, whole } of drawn.filter(({ p }) => !p.jumper))
    assert.ok(
      whole.every((t) => t.shade === 1),
      p.id,
    );
});

test('a bracket has two side studs on its wall, as big as any and level with the middle of a brick beside it', () => {
  const today = triangles(mould(kit, { id: 'plain', w: 1, d: 1, h: 3, tile: true, sideStuds: ['z-'] })).slice(300),
    side = span(today),
    // Where each corner of a triangle is and which way it faces.
    corners = (list) => list.flatMap((t) => t.at.map((q, c) => [...q, ...t.normal[c]])),
    theirs = corners(today);
  for (const { p, rest } of drawn.filter(({ p }) => p.bracket)) {
    // Ten twentieths above the foot of the plate, or below its top.
    const y = p.bracket === 'up' ? 0.5 : 0.7,
      two = rest.slice(-160);
    assert.equal(rest.length, 48 * 2 + 160, p.id);
    [-0.5, 0.5].forEach((x, n) => {
      const found = span(two.slice(80 * n, 80 * n + 80));
      [side[0].map((end) => end + x), side[1].map((end) => end - 0.5825 + y), [-0.35, -0.2]].forEach((ends, k) =>
        ends.forEach((end, m) => assert.ok(near(found[k][m], end), `${p.id}: ${'xyz'[k]} ${found[k]}, not ${ends}`)),
      );
      // And round in the same way all along: corner for corner today's side stud, moved to where this one is.
      const move = found.map(([low], k) => low - side[k][0]),
        mine = corners(two.slice(80 * n, 80 * n + 80)).map((c) => c.map((v, k) => (k < 3 ? v - move[k] : v)));
      for (const [some, others] of [
        [mine, theirs],
        [theirs, mine],
      ])
        for (const c of some)
          assert.ok(
            others.some((o) => c.every((v, k) => near(v, o[k]))),
            `${p.id}: ${c}`,
          );
    });
  }
});

test('drawing a part leaves its row alone and gives the same thing each time, laid out as every part is', () => {
  const layout = (g) => Object.entries(g.attributes).map(([name, a]) => [name, a.itemSize, a.array.constructor.name]);
  for (const p of rows) {
    const [one, other] = [mould(kit, p), mould(kit, p)];
    assert.equal(one.index, null, p.id);
    assert.deepEqual(layout(one), layout(mould(kit, PARTS[0])), p.id);
    for (const [name, a] of Object.entries(one.attributes))
      assert.equal(a.array.length, a.itemSize * one.attributes.position.count, `${p.id}: ${name}`);
    for (const name of Object.keys(one.attributes))
      assert.deepEqual(one.attributes[name].array, other.attributes[name].array, `${p.id}: ${name}`);
    for (const of of [outline, elevation, boxes]) assert.deepEqual(of(p), of(p), p.id);
  }
  assert.deepEqual([...PARTS, ...ROWS], written);
});

test('the studs a part is drawn with are the studs of its compiled shape, for every part there is and is to come', () => {
  const every = [...PARTS, ...ROWS],
    inOrder = (list) => list.map((at) => at.join()).sort();
  for (const p of every) assert.deepEqual(inOrder(studs(p)), inOrder(compile(p, every)[0].studs), p.id);
});
