// What a part is made of: a row of the parts table compiled into its four turned shapes, and a shape put into the world.
//
// The 54 parts of the studio have to come out as the boxes they are today. The parts with holes in them, and random
// rows, are held to the slow model of tests/support/slow-shape.js, which moves every cube and every point by itself.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PARTS } from '../dist/src/model.js';
// The studio as it was before it read shapes.
import { bounds, sideFaces } from './oracle-1/model.js';
import { worldConnectors } from './oracle-1/connect.js';
import { compile, placed } from '../dist/src/shape.js';
import { LATER, dice, part, randomRow } from './support/slow-shape.js';

const FULL = process.env.BRICKLAB_FULL === '1',
  SEED = Number(process.env.BRICKLAB_SEED) || 20261225,
  TURNS = [0, 1, 2, 3];
// The parts the studio began with, all of them boxes.
const FIRST = PARTS.filter((p) => !p.since);
const later = (id) => LATER.find((row) => row.id === id) || assert.fail(`no part ${id}`);
const times = (n, value) => Array(n).fill(value);

test('the module reads no other file, so that the model can read it', () => {
  const source = readFileSync(new URL('../dist/src/shape.js', import.meta.url), 'utf8'),
    code = source.replace(/^\s*\/\/.*$/gm, '');
  assert.doesNotMatch(code, /\bimport\b|\bfrom\s*['"]/);
});
test('each of the 54 parts is a plain box at every turn, with the studs and sockets it has today, in their order', () => {
  assert.equal(FIRST.length, 54);
  for (const row of FIRST)
    for (const r of TURNS) {
      const s = compile(row)[r],
        b = { part: row.id, x: 0, y: 0, z: 0, r },
        { w, d, h } = bounds(b),
        what = `${row.id} turned ${r}`;
      const today = (type) =>
        worldConnectors(b)
          .filter((c) => c.type === type)
          .map(({ pos: [x, y, z] }) => [2 * x, 2 * z, y]);
      assert.deepEqual([s.w, s.d, s.h], [w, d, h], what);
      assert.deepEqual([s.full, s.plain, s.blockedBase, s.footing], [true, true, false, true], what);
      assert.deepEqual(s.studs, today('stud'), what);
      assert.equal(s.solid, s.studs.length, what);
      assert.deepEqual(s.sockets, today('antistud'), what);
      assert.deepEqual([s.sideStuds, s.sideHoles], [[...sideFaces(b).studs], [...sideFaces(b).holes]], what);
      assert.deepEqual([s.vol, s.lo, s.hi], [2 ** h - 1, 0, h].map((v) => times(4 * w * d, v)), what); // prettier-ignore
      assert.deepEqual([s.rails, s.grooves], [[], []], what);
    }
});

test('a shape says of every half cell which plates hold plastic, where they start and end, and what is underneath', () => {
  // A down bracket: a wall three plates high at z-, and at z+ a plate two plates up.
  const down = compile(later('kd12'))[0];
  assert.deepEqual(down.vol, [...times(8, 7), ...times(8, 4)]);
  assert.deepEqual(down.starts, [...times(8, 1), ...times(8, 4)]);
  assert.deepEqual(down.ends, times(16, 8));
  assert.deepEqual(down.lo, [...times(8, 0), ...times(8, 2)]);
  assert.deepEqual(down.hi, times(16, 3));
  assert.deepEqual(down.bot, [...times(8, 2), ...times(8, 1)]);
  assert.deepEqual(down.runs, [...times(8, [[0, 3]]), ...times(8, [[2, 3]])]);
  assert.deepEqual(down.top, [0, 0, 1, 1]);
  assert.deepEqual([down.studs, down.sockets, down.pins], [[[1, 3, 3], [3, 3, 3]], [[1, 3, 2], [3, 3, 2]], [[2, 3, 2]]]); // prettier-ignore
  assert.deepEqual([down.full, down.plain, down.blockedBase, down.footing], [false, false, false, false]);
  // Turned once, what was at z+ is at x+.
  const turned = compile(later('kd12'))[1];
  assert.deepEqual(turned.vol, times(4, [7, 7, 4, 4]).flat());
  assert.deepEqual(turned.top, [0, 1, 0, 1]);
  assert.deepEqual(turned.studs, [[3, 1, 3], [3, 3, 3]]); // prettier-ignore

  // A window: two posts half a stud thick, and between them a sill and a lintel with nothing in between.
  const window = compile(later('wf43'))[0],
    row = (post, middle) => times(2, [post, ...times(6, middle), post]).flat();
  assert.deepEqual(window.vol, row(511, 257));
  assert.deepEqual(window.starts, row(1, 257));
  assert.deepEqual(window.ends, row(512, 514));
  assert.deepEqual(window.runs, row([[0, 9]], [[0, 1], [8, 9]])); // prettier-ignore
  assert.deepEqual([window.lo, window.hi], [times(16, 0), times(16, 9)]);
  assert.deepEqual(window.top, [0, 3, 3, 0]);
  assert.deepEqual([window.studs, window.rails], [[[3, 1, 9], [5, 1, 9]], [[3, 1, 1], [5, 1, 1]]]); // prettier-ignore

  // A corner brick: the last cell holds nothing at all.
  const corner = compile(later('cb22'))[0];
  assert.deepEqual(corner.vol, [...times(8, 7), 7, 7, 0, 0, 7, 7, 0, 0]);
  assert.deepEqual(corner.lo, [...times(8, 0), 0, 0, -1, -1, 0, 0, -1, -1]);
  assert.deepEqual(corner.hi, [...times(8, 3), 3, 3, 0, 0, 3, 3, 0, 0]);
  assert.deepEqual(corner.runs[10], []);
  assert.deepEqual(corner.pins, [[1, 2, 0], [2, 1, 0]]); // prettier-ignore

  // The open stud of a jumper comes after the solid ones, of which it has none; its tube takes the place of a pin.
  const jumper = compile(later('j12'))[0];
  assert.deepEqual([jumper.studs, jumper.solid], [[[2, 1, 1]], 0]);
  assert.deepEqual([jumper.tubes, jumper.pins], [[[2, 1, 0]], []]);
  assert.equal(jumper.full, true, 'it fills its box');
  assert.equal(jumper.plain, false, 'but its stud is not where a stud of today is');
  // A pane is as wide as its frame, and there is nothing of it where the posts are.
  const pane = compile(later('wp43'))[0];
  assert.deepEqual([pane.vol, pane.lo], [row(0, 127), row(-1, 0)]);
  assert.deepEqual([pane.grooves, pane.sockets, pane.footing], [[[3, 1, 0], [5, 1, 0]], [], false]); // prettier-ignore
});

test('a part is a plain box with a socket under every cell and a stud on all of them or on none, and no other is', () => {
  const [w, d] = [3, 2],
    all = (value) => times(w * d, value),
    kind = (more) =>
      compile({ id: 'x9', w, d, h: 3, ...more }).map((s) => (s.plain ? 'plain' : s.full ? 'full' : 'open'));
  assert.deepEqual(kind({}), times(4, 'plain'));
  for (const smooth of ['tile', 'slope', 'dome']) assert.deepEqual(kind({ [smooth]: true }), times(4, 'plain'), smooth);
  assert.deepEqual(kind({ top: all(1), bot: all(1), vol: all(7) }), times(4, 'plain'), 'the same, said cell by cell');
  assert.deepEqual(kind({ top: all(0), jump: [[2, 2]] }), times(4, 'full'), 'an open stud'); // prettier-ignore
  assert.deepEqual(kind({ tile: true, jump: [[2, 2]] }), times(4, 'full'), 'an open stud on a tile'); // prettier-ignore
  for (let n = 0; n < w * d; n++) {
    const but = (usual, value) => all(usual).fill(value, n, n + 1);
    for (const [what, more, want] of [
      ['no stud on it', { top: but(1, 0) }, 'full'],
      ['the only stud on it', { top: but(0, 1) }, 'full'],
      ['the only stud of a tile on it', { tile: true, top: but(0, 1) }, 'full'],
      ['no room under it', { bot: but(1, 0) }, 'full'],
      ['a hollow under it', { bot: but(1, 2) }, 'full'],
      ['the only socket under it', { bot: but(0, 1) }, 'full'],
      ['nothing in its highest plate', { vol: but(7, 3) }, 'open'],
      ['nothing in it at all', { vol: but(7, 0) }, 'open'],
    ])
      assert.deepEqual(kind(more), times(4, want), `cell ${n} has ${what}`);
  }
});
test('the masks by the point have an entry for every half-stud point of the part, its edges with it', () => {
  for (const row of [...PARTS, ...LATER])
    for (const s of compile(row))
      for (const key of ['takes', 'pinned', 'jams', 'grooved']) {
        assert.equal(s[key].length, (2 * s.w + 1) * (2 * s.d + 1), `${row.id}: ${key}`);
        assert.ok(!s[key].includes(undefined), `${row.id}: a gap in ${key}`);
      }
});
test('every part of the slice has the studs, sockets and tubes its design counts', () => {
  const counts = {
    ...{ cb22: [3, 3, 0], cp22: [3, 3, 0], j12: [1, 2, 1], j22: [1, 4, 1] },
    ...{ i12: [2, 1, 0], i13: [3, 1, 0], i22: [4, 2, 0], i23: [6, 2, 0], ku12: [2, 2, 0], kd12: [2, 2, 0] },
    ...{ wr23: [3, 3, 1], wl23: [3, 3, 1], wr24: [4, 4, 1], wl24: [4, 4, 1] },
    ...{ wc22: [3, 3, 1], wc33: [6, 6, 3], wc44: [10, 10, 6] },
    ...{ a14: [4, 2, 0], a16: [6, 2, 0], a142: [4, 2, 0], a162: [6, 2, 0] },
    ...{ pn12: [0, 2, 0], pn14: [0, 4, 0], pn122: [2, 2, 0] },
    ...{ wf22: [2, 2, 0], wf43: [2, 4, 0], df46: [2, 4, 0], wp43: [0, 0, 0], dl46: [0, 0, 0] },
  };
  assert.deepEqual(Object.keys(counts).sort(), LATER.map((row) => row.id).sort());
  for (const row of LATER)
    for (const s of compile(row, LATER))
      assert.deepEqual([s.studs.length, s.sockets.length, s.tubes.length], counts[row.id], row.id);
});
test('of the parts of the slice these have pins underneath, and the others none', () => {
  // Looked up in the LDraw library: 2420 and 2357 (corners), 3660a and 3747a (inverted slopes, two wide), 99780 and 99781
  // (brackets) have a solid stud underneath between two sockets. The wings 43722a and 41769a have tubes there instead.
  const pins = {
    ...{ cb22: 2, cp22: 2, i22: 1, i23: 1, ku12: 1, kd12: 1 },
    ...{ pn12: 1, pn14: 3, pn122: 1, wf22: 1, wf43: 3, df46: 3 },
  };
  for (const row of LATER) for (const s of compile(row, LATER)) assert.equal(s.pins.length, pins[row.id] ?? 0, row.id);
});
test('four sockets meet in a tube at the foot of a part, and in nothing any higher', () => {
  const brick = { id: 'x9', w: 2, d: 2, h: 3 },
    middle = (row) => {
      const [s] = compile(row),
        at = 2 * 5 + 2;
      return [s.sockets.length, s.tubes, s.pins, s.takes[at], s.jams[at]];
    };
  assert.deepEqual(middle(brick), [4, [[2, 2, 0]], [], 1, 0]);
  // The same brick with nothing in its lowest plate: a stud under the middle of it is in the way.
  assert.deepEqual(middle({ ...brick, vol: times(4, 6), bot: times(4, 1) }), [4, [], [], 0, 2]);
});
test('a pin stands between two sockets, and nowhere else', () => {
  // A plate four studs long and one wide, and nothing to hold a stud under its third cell.
  const shapes = compile({ id: 'x9', w: 4, d: 1, h: 1, bot: [1, 1, 0, 1] });
  assert.deepEqual(shapes.map((s) => s.pins), [[[2, 1, 0]], [[1, 6, 0]], [[6, 1, 0]], [[1, 2, 0]]]); // prettier-ignore
  // Two sockets, and beside each of them a cell of the part, of which the eight half cells are given. Plastic there takes
  // no pin away: a row is wider than one stud only where there are sockets beside both.
  const pins = (beside) => {
    const row = { id: 'x9', w: 2, d: 2, h: 3, vol: [...times(8, 7), ...beside], top: [1, 1, 0, 0] };
    return compile({ ...row, bot: [...times(8, 1), ...beside.map((mask) => (mask ? 2 : 0))] }).map(
      (s) => s.pins.length,
    );
  };
  for (const [what, beside, count] of [
    ['nothing', [0, 0, 0, 0, 0, 0, 0, 0], 1],
    ['plastic in one cell', [7, 0, 0, 0, 0, 7, 0, 0], 1],
    ['plastic in the other', [0, 0, 7, 0, 0, 0, 0, 7], 1],
    ['a half cell of both, near by', [7, 0, 0, 1, 0, 0, 0, 0], 1],
    ['a wall as long as the two', [7, 7, 7, 7, 0, 0, 0, 0], 1],
    ['plastic all over both', times(8, 7), 1],
    ['both, and one of them a plate up', [7, 0, 0, 6, 0, 0, 0, 0], 1],
  ])
    assert.deepEqual(pins(beside), times(4, count), `beside the two: ${what}`);
  const three = { id: 'x9', w: 2, d: 3, h: 3, bot: [1, 1, 1, 1, 1, 1] },
    count = (row) => compile(row).map((s) => s.pins.length);
  assert.deepEqual(count(three), times(4, 0), 'sockets beside both');
  assert.deepEqual(count({ ...three, d: 2, bot: [1, 1, 1, 0] }), times(4, 2), 'a socket beside one of the two');
  assert.deepEqual(count({ ...three, d: 2, bot: [1, 1, 2, 2], tubes: [[2, 2]] }), times(4, 0), 'a row that lists a tube'); // prettier-ignore
  const step = compile({ id: 'x9', w: 2, d: 1, h: 2, vol: [3, 2], bot: [1, 1] });
  assert.deepEqual(step.map((s) => [s.sockets.length, s.pins]), times(4, [2, []]), 'two sockets a plate apart'); // prettier-ignore
});
test('open studs are listed along z and then along x, however the part is turned and the row lists them', () => {
  // Two of them on a step two plates high, and the third on the three plates behind it.
  const jump = [[4, 6], [2, 6], [2, 2]], // prettier-ignore
    row = { id: 'x9', w: 3, d: 4, h: 3, vol: [...times(24, 7), ...times(24, 3)], top: times(12, 0) };
  for (const listed of [jump, jump.toReversed()])
    // prettier-ignore
    assert.deepEqual(compile({ ...row, jump: listed }).map((s) => s.studs), [
      [[2, 2, 3], [2, 6, 2], [4, 6, 2]],
      [[2, 4, 3], [6, 2, 2], [6, 4, 2]],
      [[2, 2, 2], [4, 2, 2], [4, 6, 3]],
      [[2, 2, 2], [2, 4, 2], [6, 2, 3]],
    ]);
});
test('a hollow leaves a stud room at the foot of its plastic, and no higher', () => {
  const inTheWay = (vol, bot) => compile({ id: 'x9', w: 1, d: 1, h: 5, vol: [vol], bot: [bot] })[0].jams[3 + 1];
  assert.deepEqual([inTheWay(0b10101, 0), inTheWay(0b10101, 2)], [0b10101, 0b10100]);
  assert.deepEqual([inTheWay(0b10100, 0), inTheWay(0b10100, 2)], [0b10100, 0b10000], 'a foot two plates up');
});
test('a part stands on the plate if there is room for a stud under every cell, and a socket under one', () => {
  const [w, d] = [3, 2],
    plate = (vol, bot) => compile({ id: 'x9', w, d, h: 3, vol, bot }).map((s) => [s.blockedBase, s.footing]),
    but = (list, n, value) => list.map((usual, i) => (i === n ? value : usual)),
    [bricks, sockets] = [times(w * d, 7), times(w * d, 1)];
  for (let n = 0; n < w * d; n++) {
    assert.deepEqual(plate(bricks, but(sockets, n, 0)), times(4, [true, true]), `cell ${n} blocked`);
    assert.deepEqual(plate(bricks, but(sockets, n, 2)), times(4, [false, true]), `cell ${n} hollow`);
    assert.deepEqual(plate(but(bricks, n, 6), but(sockets, n, 0)), times(4, [false, true]), `cell ${n} a plate up`);
    assert.deepEqual(plate(bricks, but(times(w * d, 2), n, 1)), times(4, [false, true]), `one socket, in cell ${n}`);
  }
  assert.deepEqual(plate(bricks, times(w * d, 2)), times(4, [false, false]), 'hollow all over');
});
test('a left wing is the mirror image of its right one, tube and all', () => {
  // Mirrored end to end: what is n half studs from one end is as far from the other.
  const mirrored = ({ w, d, vol, bot, top, studs, sockets, tubes, pins }) => {
    const swap = (list, wide) => list.map((_, n) => list[n - (n % wide) + wide - 1 - (n % wide)]),
      far = (list) => list.map(([X, Z, y]) => [2 * w - X, Z, y]).sort((p, q) => p[0] - q[0] || p[1] - q[1]);
    return { w, d, vol: swap(vol, 2 * w), bot: swap(bot, 2 * w), top: swap(top, w), ...{ studs: far(studs) }, sockets: far(sockets), tubes: far(tubes), pins: far(pins) }; // prettier-ignore
  };
  const facts = ({ w, d, vol, bot, top, studs, sockets, tubes, pins }) => ({ w, d, vol, bot, top, studs, sockets, tubes, pins }); // prettier-ignore
  for (const [right, left] of [
    ['wr23', 'wl23'],
    ['wr24', 'wl24'],
  ])
    // prettier-ignore
    assert.deepEqual(mirrored(compile(later(right))[0]), facts(compile(later(left))[0]), right);
});

// ---- Against the slow model

// The same facts of a part from its cubes and points: what the arrays and lists of a compiled shape have to say.
function facts(p) {
  const W = 2 * p.w,
    half = (value) => Array.from({ length: W * 2 * p.d }, (_, n) => value(n % W, Math.floor(n / W))),
    column = (x, z) =>
      p.cubes
        .filter((c) => c.x === x && c.z === z)
        .map((c) => c.y)
        .sort((a, b) => a - b),
    sum = (list) => list.reduce((total, y) => total + 2 ** y, 0),
    under = (list, x, z) => list.some((s) => Math.abs(s.x - x - 0.5) < 1 && Math.abs(s.z - z - 0.5) < 1),
    seats = (kind) => p.seats.filter((s) => s.kind === kind),
    points = (list) => list.map(({ x, z, y }) => [x, z, y]),
    faces = (list) => [...new Set(list.map((k) => k.face))];
  const runs = (x, z) => {
    const plates = column(x, z),
      first = plates.filter((y) => !plates.includes(y - 1)),
      last = plates.filter((y) => !plates.includes(y + 1));
    return first.map((y, i) => [y, last[i] + 1]);
  };
  return {
    ...{ w: p.w, d: p.d, h: p.h },
    vol: half((x, z) => sum(column(x, z))),
    starts: half((x, z) => sum(runs(x, z).map(([start]) => start))),
    ends: half((x, z) => sum(runs(x, z).map(([, end]) => end))),
    lo: half((x, z) => column(x, z)[0] ?? -1),
    hi: half((x, z) => (column(x, z).at(-1) ?? -1) + 1),
    runs: half(runs),
    bot: half(
      (x, z) =>
      p.cubes.some((c) => c.x === x && c.z === z && c.hollow) ? 2 : under(seats('socket'), x, z) ? 1 : under(p.grooves, x, z) ? 3 : 0, // prettier-ignore
    ),
    top: Array.from({ length: p.w * p.d }, (_, n) => {
      const middle = (q) => q.x === 2 * (n % p.w) + 1 && q.z === 2 * Math.floor(n / p.w) + 1;
      return (p.studs.some((s) => !s.open && middle(s)) ? 1 : 0) + (p.rails.some(middle) ? 2 : 0);
    }),
    studs: points([...p.studs.filter((s) => !s.open), ...p.studs.filter((s) => s.open)]),
    solid: p.studs.filter((s) => !s.open).length,
    ...{ sockets: points(seats('socket')), tubes: points(seats('tube')), pins: points(seats('pin')) },
    ...{ rails: points(p.rails), grooves: points(p.grooves) },
    ...{ sideStuds: faces(p.knobs), sideHoles: faces(p.bores) },
    full: p.cubes.length === 4 * p.w * p.d * p.h,
    footing: p.seats.some((s) => s.kind === 'socket' && s.y === 0),
  };
}
test('a compiled shape says the same as a heap of cubes and points turned one by one', (t) => {
  const seen = {
      halfCells: 0,
      twoRuns: 0,
      rails: 0,
      grooves: 0,
      open: 0,
      tubes: 0,
      pins: 0,
      raised: 0,
      'four raised sockets that meet': 0,
      sides: 0,
      high: 0,
    },
    look = (row, name) =>
      compile(row).forEach((s, r) => {
        const want = facts(part(row, r));
        assert.deepEqual(Object.fromEntries(Object.keys(want).map((k) => [k, s[k]])), want, `${name} turned ${r}`);
      });
  for (const row of [...PARTS, ...LATER]) look(row, row.id);
  for (let i = 0; i < (FULL ? 20000 : 400); i++) {
    const row = randomRow(dice(SEED + i), `random-${SEED + i}`),
      s = compile(row)[0];
    look(row, `${row.id}: ${JSON.stringify(row)}`);
    if (row.vol?.length === 4 * row.w * row.d) seen.halfCells++;
    if (s.runs.some((list) => list.length > 1)) seen.twoRuns++;
    if (s.studs.length > s.solid) seen.open++;
    const socket = (X, Z, level) => s.sockets.some(([x, z, y]) => x === X && z === Z && y === level),
      meet = ([X, Z, y]) => y > 0 && socket(X + 2, Z, y) && socket(X, Z + 2, y) && socket(X + 2, Z + 2, y);
    if (s.sockets.some(([, , level]) => level > 0)) seen.raised++;
    if (s.sockets.some(meet)) seen['four raised sockets that meet']++;
    if (s.sideStuds.length && s.sideHoles.length) seen.sides++;
    if (s.h === 30) seen.high++;
    for (const kind of ['rails', 'grooves', 'tubes', 'pins']) if (s[kind].length) seen[kind]++;
  }
  t.diagnostic(`random rows by what was in them: ${JSON.stringify(seen)}`);
  for (const [what, count] of Object.entries(seen)) assert.ok(count >= 5, `only ${count} random rows with ${what}`);
});
test('a list by the cell says what the same list by the half cell says, plastic and undersides', () => {
  const seen = { vol: 0, bot: 0, hollow: 0 };
  for (let i = 0; i < 300; i++) {
    const row = randomRow(dice(SEED + 7000 + i), 'cells'),
      { w, d } = row,
      halves = (list) =>
        Array.from({ length: 4 * w * d }, (_, n) => list[Math.floor(n / (4 * w)) * w + ((n >> 1) % w)]),
      by = (key) => row[key]?.length === w * d,
      other = { ...row },
      // An underside given for a cell is that of the plastic in it.
      vol = compile(row)[0].vol;
    if (by('vol')) other.vol = halves(row.vol);
    if (by('bot')) other.bot = halves(row.bot).map((kind, n) => (vol[n] ? kind : 0));
    for (const key of ['vol', 'bot']) if (by(key)) seen[key]++;
    if (by('bot') && row.bot.includes(2)) seen.hollow++;
    assert.deepEqual(compile(other), compile(row), JSON.stringify(row));
  }
  for (const [what, count] of Object.entries(seen))
    assert.ok(count > 30, `only ${count} rows with ${what} by the cell`);
});
test('a rail is 2 in the list of tops, or 1 in a list of its own where the top has a stud to speak of', () => {
  const sill = { id: 'x9', w: 2, d: 1, h: 5, vol: [17, 17] },
    rails = (row) => compile({ ...sill, ...row }).map((s) => [s.rails, s.studs.length, s.top]);
  assert.deepEqual(rails({ top: [2, 0] }), rails({ top: [0, 0], rail: [1, 0] }));
  assert.deepEqual(rails({ top: [2, 0] })[0], [[[1, 1, 1]], 0, [2, 0]]);
  assert.deepEqual(rails({ top: [1, 1], rail: [0, 1] })[0], [[[3, 1, 1]], 2, [1, 3]]);
  assert.deepEqual(rails({ rail: [0, 1] }), rails({ top: [1, 1], rail: [0, 1] }), 'the studs nobody has to ask for');
});
test('an open stud stands over the rail of its cell when it is on the lintel, and never where the rail is', () => {
  const sill = { id: 'x9', w: 2, d: 1, h: 5, vol: [17, 17], top: [0, 2], jump: [[3, 1]] },
    [s] = compile(sill);
  assert.deepEqual([s.studs, s.rails], [[[3, 1, 5]], [[3, 1, 1]]]);
  for (const row of [{ vol: [17, 1] }, { vol: [17, 1], top: [0, 0], rail: [0, 1] }, { vol: [17, 31] }])
    assert.throws(() => compile({ ...sill, ...row }), /x9: jump \[3,1\] .*rail of cell \(1, 0\)/, JSON.stringify(row));
});

test('a shape is frozen all the way down, and keeps nothing of the row it was made from', () => {
  const thaw = (value) => JSON.parse(JSON.stringify(value));
  const walk = (value, path) => {
    if (typeof value !== 'object' || value === null) return;
    assert.ok(Object.isFrozen(value), `${path} is not frozen`);
    for (const [k, v] of Object.entries(value)) walk(v, `${path}.${k}`);
  };
  for (const id of ['cb22', 'j12', 'kd12', 'wf43', 'wp43', 'wr24']) {
    const row = thaw(later(id)),
      shapes = compile(row),
      before = thaw(shapes);
    walk(shapes, id);
    assert.throws(() => shapes[0].vol.fill(0), TypeError);
    for (const key of Object.keys(row)) if (Array.isArray(row[key])) row[key].length = 0;
    row.w = 9;
    assert.deepEqual(thaw(shapes), before, `${id} changed with its row`);
  }
  const frozen = (value) => {
    if (typeof value === 'object' && value) Object.values(value).forEach(frozen);
    return Object.freeze(value);
  };
  assert.doesNotThrow(() => compile(frozen(thaw(later('wr24'))), frozen(thaw(LATER))), 'a row that cannot be written');
});

// ---- Rows that no part can be

// Each takes a good row, spoils one thing about it, and says which words the complaint has to have beside its id.
const good = { id: 'x9', w: 2, d: 2, h: 3 };
const BAD = [
  ['no width', { w: undefined }, /\bw\b.*undefined/],
  ['a width of nothing', { w: 0 }, /\bw\b.*0/],
  ['a depth that is no whole number', { d: 1.5 }, /\bd\b.*1\.5/],
  ['a width with no end', { w: Infinity }, /\bw\b.*Infinity/],
  ['a height in letters', { h: '3' }, /\bh\b.*3/],
  ['a height past what a mask holds', { h: 31 }, /\bh\b.*31.*30/],
  ['volume that is no list', { vol: 7 }, /vol.*list/],
  ['volume for three cells of four', { vol: [7, 7, 7] }, /vol.*3.*4.*16/],
  ['volume for eight half cells of sixteen', { vol: times(8, 7) }, /vol.*8.*4.*16/],
  ['volume above the part', { vol: [7, 7, 7, 8] }, /vol.*8.*0 to 7/],
  ['volume below nothing', { vol: [7, 7, 7, -1] }, /vol.*-1/],
  ['a gap in the list of volumes', { vol: [7, 7, undefined, 7] }, /vol.*undefined/],
  ['a part made of nothing', { vol: [0, 0, 0, 0] }, /no plastic/],
  ['tops for two cells of four', { top: [1, 1] }, /top.*2.*4/],
  ['tops by the half cell', { top: times(16, 1) }, /top.*16.*4/],
  ['a top there is no word for', { top: [1, 1, 1, 3] }, /top.*3.*0 to 2/],
  ['a stud on nothing', { vol: [7, 7, 7, 0], top: [1, 1, 1, 1] }, /stud.*cell \(1, 1\)/],
  ['a rail on nothing', { vol: [7, 7, 7, 0], top: [1, 1, 1, 2] }, /rail.*cell \(1, 1\)/],
  ['a rail on nothing, in its own list', { vol: [7, 7, 7, 0], rail: [0, 0, 0, 1] }, /rail.*cell \(1, 1\)/],
  ['rails that are no list', { rail: 1 }, /rail.*list/],
  ['rails for two cells of four', { rail: [1, 1] }, /rail.*2.*4/],
  ['a rail there is no word for', { rail: [2, 0, 0, 0] }, /rail.*2.*0 to 1/],
  ['a stud half over an edge', { vol: [...times(8, 7), ...times(8, 1)].fill(1, 0, 2), top: [1, 0, 0, 0] }, /stud.*cell \(0, 0\)/], // prettier-ignore
  ['a stud nobody asked for on an uneven top', { vol: times(16, 7).fill(1, 0, 2) }, /stud.*cell \(0, 0\)/],
  ['a stud nobody asked for on half a cell', { vol: times(16, 7).fill(0, 0, 1) }, /stud.*cell \(0, 0\)/],
  ['a rail on an uneven sill', { vol: times(16, 5).fill(7, 0, 1), top: [2, 0, 0, 0] }, /rail.*cell \(0, 0\)/],
  ['a stud and a rail in one place', { rail: [1, 0, 0, 0] }, /stud.*rail.*cell \(0, 0\)/],
  ['undersides for three cells', { bot: [1, 1, 1] }, /bot.*3.*4.*16/],
  ['an underside there is no word for', { bot: [1, 1, 1, 4] }, /bot.*4.*0 to 3/],
  ['a socket under nothing', { vol: [7, 7, 7, 0], bot: [1, 1, 1, 1] }, /underside.*cell \(1, 1\)/],
  ['a hollow under nothing', { vol: [7, 7, 7, 0], bot: [1, 1, 1, 2] }, /underside.*cell \(1, 1\)/],
  ['a hollow under an empty half cell', { vol: times(16, 7).fill(0, 0, 1), bot: times(16, 2), top: times(4, 0) }, /underside.*cell \(0, 0\)/], // prettier-ignore
  ['a socket over half a cell', { bot: times(16, 1).fill(2, 0, 1) }, /socket.*cell \(0, 0\)/],
  ['a groove over half a cell', { bot: times(16, 3).fill(0, 5, 6) }, /groove.*cell \(0, 0\)/],
  ['a socket at two heights', { vol: times(16, 7).fill(6, 0, 1), bot: times(16, 1) }, /socket.*cell \(0, 0\)/],
  ['a socket nobody asked for at two heights', { vol: times(16, 7).fill(6, 0, 1) }, /socket.*cell \(0, 0\)/],
  ['a groove at two heights', { vol: [6, 7, 7, 7, 7, 7, ...times(10, 7)], bot: [3, 1, 1, 1] }, /groove.*cell \(0, 0\)/],
  ['jumps that are no list', { top: times(4, 0), jump: '2,2' }, /jump.*list/],
  ['a jump that is no point', { top: times(4, 0), jump: [[2]] }, /jump.*\[2\]/],
  ['a jump with a height', { top: times(4, 0), jump: [[2, 2, 3]] }, /jump.*\[2,2,3\]/],
  ['a jump that is a number', { top: times(4, 0), jump: [2, 2] }, /jump.*2, not a point/],
  ['a jump that is nothing', { top: times(4, 0), jump: [null] }, /jump.*null, not a point/],
  ['a jump between half studs along z', { top: times(4, 0), jump: [[2, 1.5]] }, /jump.*1\.5.*not a point/],
  ['a jump between half studs along x', { top: times(4, 0), jump: [[1.5, 2]] }, /jump.*1\.5.*not a point/],
  ['a jump on the edge', { top: times(4, 0), jump: [[0, 2]] }, /jump.*0,2.*inside/],
  ['a jump past the edge', { top: times(4, 0), jump: [[2, 4]] }, /jump.*2,4.*inside/],
  ['a jump past the other edge', { top: times(4, 0), jump: [[4, 2]] }, /jump.*4,2.*inside/],
  ['a jump outside', { top: times(4, 0), jump: [[2, -1]] }, /jump.*2,-1.*inside/],
  ['a jump over an empty cell', { vol: [7, 7, 7, 0], top: times(4, 0), jump: [[2, 2]] }, /jump.*2,2/],
  ['a jump over a step', { vol: [7, 7, 7, 3], top: times(4, 0), jump: [[2, 2]] }, /jump.*2,2/],
  ['a jump beside a stud', { jump: [[2, 1]] }, /jump.*2,1.*stud/],
  ['a jump on a stud', { jump: [[1, 1]] }, /jump.*1,1.*stud/],
  ['two jumps side by side', { top: times(4, 0), jump: [[2, 1], [2, 2]] }, /jump.*2,2.*stud/], // prettier-ignore
  ['tubes that are no list', { tubes: true }, /tubes.*list/],
  ['a tube on the edge', { tubes: [[2, 0]] }, /tubes.*2,0.*inside/],
  ['a tube in the middle of a cell', { tubes: [[1, 1]] }, /tubes.*1,1.*socket/],
  ['a tube under an empty cell', { vol: [7, 7, 7, 0], tubes: [[2, 2]] }, /tubes.*2,2/],
  ['a tube under a raised cell', { vol: [7, 7, 7, 6], tubes: [[2, 2]] }, /tubes.*2,2/],
  ['side studs that are no list', { sideStuds: 'x+' }, /sideStuds.*list/],
  ['a side that is no side', { sideStuds: ['y+'] }, /sideStuds.*y\+/],
  ['a side named twice', { sideHoles: ['x+', 'x+'] }, /sideHoles.*x\+.*twice/],
  ['a side with studs and holes', { sideStuds: ['x+'], sideHoles: ['x+'] }, /x\+.*studs.*holes/],
  ['side studs on a low wall', { vol: [7, 7, 1, 7], top: [1, 1, 1, 1], sideStuds: ['x-'] }, /sideStuds.*x-.*wall/],
  ['side holes in a wall with a gap', { vol: [7, 7, 7, 0], sideHoles: ['z+'] }, /sideHoles.*z\+.*wall/],
  ['a partner that is no name', { mirror: 3 }, /mirror.*3/],
];
test('a row that no part can be is refused, with its name and what is wrong with it', () => {
  assert.doesNotThrow(() => compile(good));
  for (const [what, change, words] of BAD) {
    const row = { ...good, ...change };
    assert.throws(
      () => compile(row),
      (error) => {
        assert.match(error.message, /\bx9\b/, `${what}: the complaint does not name the row: ${error.message}`);
        assert.match(error.message, words, what);
        return true;
      },
      `${what} was let through`,
    );
  }
});
test('a stud, a rail, a socket, a groove, a jump or a tube needs all four half cells it stands in', () => {
  // The part is 2 by 2 and the four half cells are those of its cell (1, 0), or those round its middle.
  const whole = times(16, 5),
    cell = [2, 3, 6, 7],
    middle = [5, 6, 9, 10],
    flat = { ...good, top: times(4, 0) };
  const spoiled = (i, mask) => whole.map((all, n) => (n === i ? mask : all));
  for (const [what, four, row, mask, words] of [
    ['a stud', cell, { ...flat, top: [0, 1, 0, 0] }, 1, /stud of cell \(1, 0\)/],
    ['a stud over a gap', cell, { ...flat, top: [0, 1, 0, 0] }, 0, /stud of cell \(1, 0\)/],
    ['a rail', cell, { ...flat, rail: [0, 1, 0, 0] }, 7, /rail of cell \(1, 0\)/],
    ['a socket', cell, { ...flat, bot: [2, 1, 2, 2] }, 6, /socket of cell \(1, 0\)/],
    ['a groove', cell, { ...flat, bot: [2, 3, 2, 2] }, 6, /groove of cell \(1, 0\)/],
    ['a jump', middle, { ...flat, bot: times(4, 2), jump: [[2, 2]] }, 1, /jump \[2,2\]/],
    ['a tube', middle, { ...flat, bot: times(4, 2), tubes: [[2, 2]] }, 6, /tubes \[2,2\]/],
  ]) {
    assert.doesNotThrow(() => compile({ ...row, vol: whole }), `${what} on level plastic`);
    for (const i of four)
      assert.throws(() => compile({ ...row, vol: spoiled(i, mask) }), words, `${what} with half cell ${i} spoiled`);
  }
});
test('side studs and side holes need the whole wall they are on, and no more than that wall', () => {
  // Long plans as well as a square one, in which one wall is as far off as the other.
  for (const [w, d] of [
    [2, 2],
    [1, 3],
    [3, 1],
  ]) {
    const halves = 4 * w * d,
      row = { ...good, w, d, top: times(w * d, 0) };
    for (let i = 0; i < halves; i++) {
      const [X, Z] = [i % (2 * w), Math.floor(i / (2 * w))],
        walls = { 'x-': X === 0, 'x+': X === 2 * w - 1, 'z-': Z === 0, 'z+': Z === 2 * d - 1 };
      for (const [face, there] of Object.entries(walls))
        for (const key of ['sideStuds', 'sideHoles'])
          for (const mask of [1, 3, 5]) {
            const make = () => compile({ ...row, vol: times(halves, 7).fill(mask, i, i + 1), [key]: [face] }),
              where = `${w} × ${d}, ${key} on ${face} with half cell ${i} spoiled`;
            if (there)
              assert.throws(make, new RegExp(`${key} are on ${face[0]}\\${face[1]}, which is not a whole wall`), where);
            else assert.doesNotThrow(make, where);
          }
    }
  }
});
test('what is no row at all is refused in words', () => {
  for (const [what, row, words] of [
    ['nothing', undefined, /^Not a row .*undefined/],
    ['null', null, /^Not a row .*null/],
    ['a name', 'b24', /b24/],
    ['a list', [good], /row/],
    ['a row with no id', { name: '2 × 2', w: 2, d: 2, h: 3 }, /2 × 2.*id/],
    ['a row with an empty id', { ...good, id: '' }, /id/],
    ['a row with a number for an id', { ...good, id: 7 }, /id/],
  ])
    assert.throws(() => compile(row), { message: words }, what);
});
test('a mirror partner is looked for among the rows, when the rows are given', () => {
  const wing = later('wr24'),
    twin = later('wl24');
  assert.doesNotThrow(() => compile(wing), 'without the rows its word is taken');
  assert.doesNotThrow(() => compile(wing, LATER));
  assert.doesNotThrow(() => compile({ ...good, mirror: 'x9' }, [{ ...good, mirror: 'x9' }]), 'its own mirror image');
  for (const [what, rows, words] of [
    ['a partner that is not there', [wing], /wr24.*wl24/],
    ['a partner of another width', [wing, { ...twin, w: 3 }], /wr24.*wl24.*size/],
    ['a partner of another depth', [wing, { ...twin, d: 3 }], /wr24.*wl24.*size/],
    ['a partner of another height', [wing, { ...twin, h: 2 }], /wr24.*wl24.*size/],
    ['a partner that names nobody', [wing, { ...twin, mirror: undefined }], /wr24.*wl24.*back/],
    ['a partner that names another', [wing, { ...twin, mirror: 'wr23' }], /wr24.*wl24.*back/],
  ])
    assert.throws(() => compile(wing, rows), words, what);
});

// ---- A shape in the world

test('a placed piece has the box it has today, every field of it, and its exact box in half studs', () => {
  for (const row of FIRST)
    for (const r of TURNS)
      for (const [x, y, z] of [
        [0, 0, 0],
        [-16, 0, 15],
        [3, 7, -9],
      ]) {
        // prettier-ignore
        const b = { id: 'b', part: row.id, color: '#fff', x, y, z, r },
          today = bounds(b),
          a = placed(b, compile(row)[r]);
        assert.deepEqual(Object.fromEntries(Object.keys(today).map((k) => [k, a[k]])), today, row.id);
        assert.deepEqual(Object.keys(a).slice(0, 9), Object.keys(today), 'in their order');
        assert.deepEqual(
          [a.X, a.X2, a.Z, a.Z2],
          [today.x, today.x2, today.z, today.z2].map((v) => 2 * v),
        );
        assert.deepEqual([a.s.w, a.s.d], [today.w, today.d]);
      }
});
test('half a stud along, a piece covers one cell more and its exact box is one half stud on', () => {
  const s = compile(PARTS.find((p) => p.id === 'b24'))[1],
    at = (more) => placed({ part: 'b24', x: -3, y: 6, z: 2, r: 1, ...more }, s),
    square = at({});
  assert.deepEqual([square.x, square.x2, square.z, square.z2], [-3, -1, 2, 6]);
  assert.deepEqual([square.X, square.X2, square.Z, square.Z2], [-6, -2, 4, 12]);
  const along = at({ dx: 10 });
  assert.deepEqual([along.x, along.x2, along.z, along.z2], [-3, 0, 2, 6], 'the cells it touches');
  assert.deepEqual([along.X, along.X2, along.Z, along.Z2], [-5, -1, 4, 12]);
  const across = at({ dx: 0, dz: 10 });
  assert.deepEqual([across.x, across.x2, across.z, across.z2], [-3, -1, 2, 7]);
  assert.deepEqual([across.X, across.X2, across.Z, across.Z2], [-6, -2, 5, 13]);
  assert.deepEqual([across.w, across.d, across.h, across.y, across.y2], [2, 4, 3, 6, 9], 'nothing else changes');
  assert.equal(across.s, s);
  // Only ten twentieths is half a stud. Whatever else a file carries there means nothing, as it does today.
  for (const value of [undefined, null, 0, -0, 5, 20, -10, 10.5, '10', true, NaN, {}])
    assert.deepEqual(at({ dx: value, dz: value }), square, String(value));
});
