// A second model of a part and of two parts together: slow, simple, and written from the words of the design, its red
// team and its rulings (.buildloop/design/slice-3-*.md) before dist/src/shape.js was. Here a part is a heap of cubes,
// half a stud by half a stud by one plate, and its studs and what takes them are points. It is turned by moving every
// cube and every point, and two pieces are compared cube by cube and point by point. The tests hold the two models
// together; nothing in the studio reads this file.
//
// Lengths along x and z are in half studs and heights in plates, so every number is whole. A cube is named by its low
// corner. A stud, and a place that takes one, is the point in the middle of the stud's foot.

import { PARTS } from '../../dist/src/parts.js';
import { ROWS } from '../rows-pending.js';

// The rows that say more of themselves than a box: those that ship, and those that are to come.
export const LATER = [...PARTS.filter((p) => p.since), ...ROWS];

const TURN = { 'x+': 'z-', 'z-': 'x-', 'x-': 'z+', 'z+': 'x+' },
  OPPOSITE = { 'x+': 'x-', 'x-': 'x+', 'z+': 'z-', 'z-': 'z+' };
const same = (p, q) => p.x === q.x && p.y === q.y && p.z === q.z;
const inOrder = (p, q) => p.x - q.x || p.z - q.z || p.y - q.y;

// What a row says of each half cell: a list has one entry for every cell or one for every half cell.
function reader({ w, d }, list, otherwise) {
  if (!list) return otherwise;
  return list.length === w * d ? (x, z) => list[(z >> 1) * w + (x >> 1)] : (x, z) => list[z * 2 * w + x];
}
// The columns of a part, one for every half cell: which plates hold plastic, from the lowest up.
export function columns(row) {
  const { w, d, h } = row,
    mask = reader(row, row.vol, () => 2 ** h - 1);
  return (x, z) => {
    if (x < 0 || z < 0 || x >= 2 * w || z >= 2 * d) return [];
    return Array.from({ length: h }, (_, y) => y).filter((y) => Math.floor(mask(x, z) / 2 ** y) % 2 === 1);
  };
}
// The first plate that is free above the lowest plastic of a column.
const sill = (plates) => plates.find((y) => !plates.includes(y + 1)) + 1;

// A part in its own frame, before it is turned.
function made(row) {
  const { w, d } = row,
    plates = columns(row),
    under = reader(row, row.bot, (x, z) => (plates(x, z)[0] === 0 ? 1 : 0)),
    smooth = row.tile || row.slope || row.dome,
    out = { w, d, h: row.h, cubes: [], studs: [], seats: [], rails: [], grooves: [], knobs: [], bores: [] };
  for (let x = 0; x < 2 * w; x++)
    for (let z = 0; z < 2 * d; z++)
      plates(x, z).forEach((y, i) => {
        // The lowest cube of a hollow leaves room for the part of a stud that rises into it.
        out.cubes.push({ x, y, z, hollow: i === 0 && under(x, z) === 2 });
      });
  for (let i = 0; i < w; i++)
    for (let j = 0; j < d; j++) {
      const middle = { x: 2 * i + 1, z: 2 * j + 1 },
        column = plates(2 * i, 2 * j),
        top = row.top ? row.top[j * w + i] : column.length && !smooth ? 1 : 0;
      if (top === 1) out.studs.push({ ...middle, y: column.at(-1) + 1, open: false });
      if (top === 2 || row.rail?.[j * w + i]) out.rails.push({ ...middle, y: sill(column) });
      if (under(2 * i, 2 * j) === 1 && column.length) out.seats.push({ ...middle, y: column[0], kind: 'socket' });
      if (under(2 * i, 2 * j) === 3) out.grooves.push({ ...middle, y: column[0] });
    }
  for (const [x, z] of row.jump || []) out.studs.push({ x, y: plates(x, z).at(-1) + 1, z, open: true });
  receivers(out, row.tubes || []);
  for (const [list, faces] of [
    [out.knobs, row.sideStuds || []],
    [out.bores, row.sideHoles || []],
  ])
    for (const face of faces)
      for (let k = 1; k < 2 * (face[0] === 'x' ? d : w); k += 2)
        list.push(
          face[0] === 'x' ? { x: face === 'x+' ? 2 * w : 0, z: k, face } : { x: k, z: face === 'z+' ? 2 * d : 0, face },
        );
  return out;
}
// The tubes and the pins between the sockets. A tube stands wherever four sockets of plate 0 meet, and where the row
// lists one. A pin stands halfway between two neighbouring sockets where no tube does and the row is one stud wide: the
// part has no second row of sockets beside the two. A part that lists tubes has no pins.
function receivers(out, listed) {
  const sockets = [...out.seats],
    socket = (x, y, z) => sockets.some((s) => same(s, { x, y, z })),
    four = (x, y, z) => [-1, 1].every((i) => [-1, 1].every((j) => socket(x + i, y, z + j))),
    tubes = [];
  for (let x = 2; x < 2 * out.w; x += 2)
    for (let z = 2; z < 2 * out.d; z += 2) if (four(x, 0, z)) tubes.push({ x, y: 0, z, kind: 'tube' });
  for (const [x, z] of listed)
    if (!tubes.some((t) => same(t, { x, y: 0, z }))) tubes.push({ x, y: 0, z, kind: 'tube' });
  const row = (x, y, z, i, j) => socket(x, y, z) && socket(x + i, y, z + j);
  out.seats.push(...tubes);
  if (listed.length) return;
  for (const { x, y, z } of sockets) {
    if (socket(x + 2, y, z) && ![-2, 2].some((j) => row(x, y, z + j, 2, 0)))
      out.seats.push({ x: x + 1, y, z, kind: 'pin' });
    if (socket(x, y, z + 2) && ![-2, 2].some((i) => row(x + i, y, z, 0, 2)))
      out.seats.push({ x, y, z: z + 1, kind: 'pin' });
  }
}
// A quarter turn as the studio turns a piece: what was at its x+ end is at the z- end afterwards, what was at z+ is at x+.
function quarter(p) {
  const far = 2 * p.w,
    point = (q) => ({ ...q, x: q.z, z: far - q.x }),
    faced = (q) => ({ ...point(q), face: TURN[q.face] });
  return {
    w: p.d,
    d: p.w,
    h: p.h,
    cubes: p.cubes.map((c) => ({ ...c, x: c.z, z: far - 1 - c.x })),
    studs: p.studs.map(point),
    seats: p.seats.map(point),
    rails: p.rails.map(point),
    grooves: p.grooves.map(point),
    knobs: p.knobs.map(faced),
    bores: p.bores.map(faced),
  };
}
// A row turned r quarter turns, with its low corner at (0, 0, 0).
export function part(row, r = 0) {
  let p = made(row);
  for (let i = 0; i < r; i++) p = quarter(p);
  for (const list of [p.studs, p.seats, p.rails, p.grooves]) list.sort(inOrder);
  return p;
}

const key = (x, y, z) => ((x + 500) * 1000 + z + 500) * 1000 + y + 500;
const has = (p, x, y, z) => p.cubes.has(key(x, y, z));
// A turned part in the world, its low corner at X and Z half studs and y plates.
export function stand(p, X, y, Z) {
  const to = (q) => ({ ...q, x: q.x + X, y: q.y + y, z: q.z + Z }),
    beside = (q) => ({ ...q, x: q.x + X, z: q.z + Z }),
    cubes = new Map(p.cubes.map(to).map((c) => [key(c.x, c.y, c.z), c]));
  return {
    ...{ X, y, Z, X2: X + 2 * p.w, y2: y + p.h, Z2: Z + 2 * p.d, h: p.h, cubes },
    ...{ studs: p.studs.map(to), seats: p.seats.map(to), rails: p.rails.map(to), grooves: p.grooves.map(to) },
    ...{ knobs: p.knobs.map(beside), bores: p.bores.map(beside) },
  };
}

// Whether some plastic of one is where some plastic of the other is.
export function overlap(a, o) {
  for (const k of a.cubes.keys()) if (o.cubes.has(k)) return true;
  return false;
}
// The cubes of `up` that stand right on `low`: none of its own beneath, and beneath it one of `low` with none above.
const standing = (up, low) =>
  [...up.cubes.values()].filter(({ x, y, z }) => !has(up, x, y - 1, z) && has(low, x, y - 1, z) && !has(low, x, y, z));
// 1 when a stands on o, 2 when o stands on a, 3 when both do, 0 when neither does.
export const touch = (a, o) => (standing(a, o).length ? 1 : 0) + (standing(o, a).length ? 2 : 0);

// What takes a stud: the socket, tube or pin whose middle it stands under. A pin takes an open stud and no other.
const seatOf = (stud, up) => up.seats.find((s) => same(s, stud) && (s.kind !== 'pin' || stud.open));
// What of `low` is held in `up`: its studs, and its rails where a groove sits on them.
function engaged(low, up) {
  const out = [];
  for (const stud of low.studs) {
    const seat = seatOf(stud, up);
    if (seat) out.push({ ...stud, type: seat.kind === 'socket' ? 'stud' : seat.kind });
  }
  for (const rail of low.rails) if (up.grooves.some((g) => same(g, rail))) out.push({ ...rail, type: 'rail' });
  return out;
}
export const grips = (low, up) => engaged(low, up).length;
// The four cubes a stud rises into: its foot is wider than a quarter of a stud, so it reaches into all of them.
const into = ({ x, y, z }, p) =>
  [-1, 0].flatMap((i) => [-1, 0].map((j) => p.cubes.get(key(x + i, y, z + j)))).filter(Boolean);
// Whether a stud of `low` meets an underside of `up` that neither takes it nor is hollow there.
export const studClash = (low, up) =>
  low.studs.some(
    (stud) => !seatOf(stud, up) && into(stud, up).some(({ x, y, z, hollow }) => !has(up, x, y - 1, z) && !hollow),
  );

// The face of box a that touches box o side to side over some shared height, or null.
export function facing(a, o) {
  const share = (low, high, low2, high2) => Math.min(high, high2) > Math.max(low, low2);
  if (!share(a.y, a.y2, o.y, o.y2)) return null;
  if (share(a.Z, a.Z2, o.Z, o.Z2)) {
    if (a.X2 === o.X) return 'x+';
    if (o.X2 === a.X) return 'x-';
  }
  if (share(a.X, a.X2, o.X, o.X2)) {
    if (a.Z2 === o.Z) return 'z+';
    if (o.Z2 === a.Z) return 'z-';
  }
  return null;
}
// What the side studs of p meet in q, one answer for each stud: nothing, a hole of q for it, or plain plastic. A side
// stud is as high as its brick here, because today's rule counts any height the two share, and it reaches half a stud
// to either side along the face.
const pressed = (p, q) =>
  p.knobs.map(({ x, z, face }) => {
    const out = face[1] === '+' ? 0 : -1,
      front = [-1, 0].map((k) => (face[0] === 'x' ? [x + out, z + k] : [x + k, z + out]));
    let met = false;
    for (const [i, k] of front) for (let y = p.y; y < p.y2; y++) met ||= has(q, i, y, k);
    if (!met) return 'nothing';
    const level = p.y === q.y && p.h === q.h,
      hole = q.bores.some((b) => b.x === x && b.z === z && b.face === OPPOSITE[face]);
    return level && hole ? 'hole' : 'plastic';
  });
// 'grip' when side studs of either sit in holes of the other and none presses on anything else, 'clash' when one does.
// Two pieces in one place are refused for that, and nothing is said of their sides.
export function side(a, o) {
  if (overlap(a, o)) return null;
  const met = [...pressed(a, o), ...pressed(o, a)];
  return met.includes('plastic') ? 'clash' : met.includes('hole') ? 'grip' : null;
}
// How far a may fall before it lands on o, or Infinity when none of o is beneath it.
export function fall(a, o) {
  let room = Infinity;
  for (const { x, y, z } of a.cubes.values()) {
    if (has(a, x, y - 1, z)) continue;
    for (let top = y; top > o.y; top--)
      if (has(o, x, top - 1, z) && !has(o, x, top, z)) {
        room = Math.min(room, y - top);
        break;
      }
  }
  return room;
}
// The cells of two pieces that rest on each other: for a cell of each, the middle of what the two share.
function rest(up, low) {
  const found = new Map();
  for (const c of standing(up, low)) {
    const from = (axis, low1, low2) => {
      const start = (corner) => corner + 2 * Math.floor((c[axis] - corner) / 2),
        lo = Math.max(start(low1), start(low2)),
        hi = Math.min(start(low1), start(low2)) + 2;
      return (lo + hi) / 2;
    };
    const at = { x: from('x', up.X, low.X), y: c.y, z: from('z', up.Z, low.Z) };
    found.set([at.x, at.y, at.z].join(), at);
  }
  return [...found.values()].sort(inOrder);
}
// How a meets o in one direction, as the connection graph lists it: 'below' is o beneath a, 'above' is o on top of a.
export function joins(a, o, dir) {
  const edge = (type, list) => ({ type, count: list.length, at: list.map((p) => [p.x / 2, p.y, p.z / 2]), dir });
  if (dir === 'side') {
    if (side(a, o) !== 'grip') return [];
    const places = [a, o].flatMap((p) => {
      const q = p === a ? o : a,
        met = pressed(p, q);
      return p.knobs.filter((_, i) => met[i] === 'hole').map(({ x, z }) => ({ x, y: a.y + a.h / 2, z }));
    });
    return [edge('side', places.sort(inOrder))];
  }
  const [low, up] = dir === 'below' ? [o, a] : [a, o],
    held = engaged(low, up);
  if (!held.length) {
    const cells = rest(up, low);
    return cells.length ? [edge('rest', cells)] : [];
  }
  return ['stud', 'tube', 'pin', 'rail']
    .map((type) => held.filter((p) => p.type === type).sort((p, q) => (p.open || 0) - (q.open || 0) || inOrder(p, q)))
    .filter((list) => list.length)
    .map((list) => edge(list[0].type, list));
}
// The build plate, a stud in the middle of every cell of it: null when the piece is not down on it, 'grip' when it may
// stand there, 'clash' when a stud is in its way, when it is half a stud off, or when it has no socket for one.
export function ground(a) {
  if (a.y !== 0) return null;
  if (a.X % 2 || a.Z % 2) return 'clash';
  const studs = [];
  for (let x = a.X + 1; x < a.X2; x += 2) for (let z = a.Z + 1; z < a.Z2; z += 2) studs.push({ x, y: 0, z });
  const socket = a.seats.some((s) => s.kind === 'socket' && s.y === 0);
  return studClash({ studs }, a) || !socket ? 'clash' : 'grip';
}

// Mulberry32, as in tools/perf-scene.mjs: the same whole-number arithmetic on every machine.
export function dice(seed) {
  let a = seed | 0;
  const rnd = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (below) => Math.floor(rnd() * below);
  return { int, pick: (list) => list[int(list.length)], chance: (p) => rnd() < p };
}

// A row nobody would sell, made to reach what the parts of the studio do not: random plates in random half cells, then
// studs, rails, sockets, hollows and grooves wherever that plastic allows them, and open studs, tubes, side studs and
// side holes besides. Every one of them is sound.
export function randomRow(rng, id) {
  const { int, pick, chance } = rng,
    w = pick([1, 1, 2, 2, 2, 3, 4]),
    d = pick([1, 1, 2, 2, 3]),
    h = chance(0.03) ? 30 : pick([1, 1, 2, 3, 3, 3, 4, 6]),
    all = 2 ** h - 1,
    row = { id, w, d, h, ...(chance(0.15) ? { [pick(['tile', 'slope', 'dome'])]: true } : {}) },
    cells = Array.from({ length: w * d }, (_, n) => ({ i: n % w, j: Math.floor(n / w) }));
  const column = () => {
    const kind = int(10);
    if (kind < 4) return all;
    if (kind === 4) return 0;
    if (kind < 7) return all - (2 ** int(h) - 1); // open from the foot up
    if (kind === 7) return 2 ** (1 + int(h)) - 1; // open from the top down
    if (kind === 8) return h > 2 ? 1 + 2 ** (h - 1) : all; // a sill and a lintel
    return 1 + int(all);
  };
  // Now and then the whole part hangs some plates above its foot, and mostly on sockets: four of them never meet up there
  // when every cell is drawn by itself.
  const hung = h > 1 && chance(0.12) ? 1 + int(h - 1) : 0;
  if (hung) row.vol = cells.map(() => all - (2 ** hung - 1));
  else if (chance(0.7)) {
    const whole = cells.map(column);
    if (!whole.some(Boolean)) whole[int(whole.length)] = all;
    row.vol = whole;
    if (chance(0.6)) {
      const halves = Array.from({ length: 4 * w * d }, (_, n) => whole[Math.floor(n / (4 * w)) * w + ((n >> 1) % w)]);
      // One half of a cell across, one along, or a single corner of it is something else.
      for (const { i, j } of cells) {
        if (!chance(0.45)) continue;
        const other = column(),
          part = pick(['across', 'along', 'corner']),
          far = int(2);
        for (let x = 0; x < 2; x++)
          for (let z = 0; z < 2; z++)
            if (part === 'across' ? x === far : part === 'along' ? z === far : x === far && z === far)
              halves[(2 * j + z) * 2 * w + 2 * i + x] = other;
      }
      if (halves.some(Boolean)) row.vol = halves;
    }
  }
  const plates = columns(row),
    around = (x, z) => [plates(x - 1, z - 1), plates(x, z - 1), plates(x - 1, z), plates(x, z)],
    // Whether four half cells all hold plastic and agree about `height` of it.
    level = (four, height) => four.every((p) => p.length && height(p) === height(four[0])),
    top = (p) => p.at(-1),
    foot = (p) => p[0],
    smooth = row.tile || row.slope || row.dome;
  for (const cell of cells) cell.four = around(2 * cell.i + 1, 2 * cell.j + 1);
  if (chance(0.5) || (!smooth && cells.some(({ four }) => four.some((p) => p.length) && !level(four, top)))) {
    // 1 a stud, 2 a rail, 3 a stud on the lintel and a rail on the sill, which takes the second list to say.
    const kinds = cells.map(({ four }) => {
      const may = [0],
        stud = level(four, top),
        rail = level(four, sill);
      if (stud) may.push(1, 1, 1);
      if (rail) may.push(2);
      if (stud && rail && sill(four[0]) !== top(four[0]) + 1) may.push(3, 3, 3);
      return pick(may);
    });
    const lists = kinds.includes(3) || (kinds.includes(2) && chance(0.3));
    row.top = lists ? kinds.map((kind) => kind & 1) : kinds;
    if (lists) row.rail = kinds.map((kind) => kind >> 1);
  }
  const mixed = ({ four }) => new Set(four.map((p) => foot(p) === 0)).size > 1;
  if (hung) row.bot = cells.map(() => (chance(0.9) ? 1 : 2));
  else if (chance(0.6) || cells.some(mixed)) {
    if (chance(0.5))
      row.bot = cells.map(({ four }) =>
        !four.some((p) => p.length) ? 0 : pick(level(four, foot) ? [0, 1, 1, 1, 2, 3] : [0, 2, 2]),
      );
    else {
      row.bot = Array(4 * w * d).fill(0);
      for (const { i, j, four } of cells) {
        const one = level(four, foot) && chance(0.7) ? pick([1, 1, 1, 3]) : null;
        four.forEach((p, n) => {
          if (p.length) row.bot[(2 * j + (n >> 1)) * 2 * w + 2 * i + (n % 2)] = one ?? pick([0, 2, 2, 2]);
        });
      }
    }
  }
  const inside = [];
  for (let x = 1; x < 2 * w; x++) for (let z = 1; z < 2 * d; z++) inside.push([x, z]);
  if (chance(0.4)) {
    const { studs: solid, rails } = made(row),
      studs = solid.map(({ x, z }) => [x, z]),
      railed = (x, z) => rails.some((q) => same(q, { x, y: top(plates(x, z)) + 1, z })),
      free = ([x, z]) =>
        level(around(x, z), top) && !railed(x, z) && !studs.some(([p, q]) => Math.abs(p - x) + Math.abs(q - z) < 2),
      jump = [];
    for (let n = 1 + int(2); n > 0; n--) {
      const spots = inside.filter(free);
      if (!spots.length) break;
      const spot = pick(spots);
      jump.push(spot);
      studs.push(spot);
    }
    if (jump.length) row.jump = jump;
  }
  if (chance(0.4)) {
    const spots = inside.filter(([x, z]) => !(x % 2 && z % 2) && around(x, z).every((p) => foot(p) === 0));
    if (spots.length) row.tubes = Array.from({ length: 1 + int(2) }, () => pick(spots));
  }
  const wall = {
    'x-': (n) => plates(0, n),
    'x+': (n) => plates(2 * w - 1, n),
    'z-': (n) => plates(n, 0),
    'z+': (n) => plates(n, 2 * d - 1),
  };
  for (const face of Object.keys(wall)) {
    const long = 2 * (face[0] === 'x' ? d : w);
    if (!Array.from({ length: long }, (_, n) => n).every((n) => wall[face](n).length === h) || !chance(0.35)) continue;
    const kind = pick(['sideStuds', 'sideHoles']);
    row[kind] = [...(row[kind] || []), face];
  }
  return row;
}
