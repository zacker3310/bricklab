// The parts that turn, the line each turns about, and what they are made of once they are turned. Like the shapes of the
// other parts this is arithmetic on whole numbers, and this file reads nothing but the arithmetic.
import { PLATE, QUARTER, STUD, TURN } from './pose.js';

// The version of a file with one of these parts in it.
export const HINGE_VERSION = 9;
// Rows as parts.js has them. They are a prototype and stay out of that table, so its tabs and lists are as they were. The
// catalog has a page for them that search and the palette open: `words` are what they are looked for by. `joints` says where a part turns:
//   kind, gender  only one of each gender of one kind go together
//   at            a point on the upright line, from the part's x-, bottom, z- corner, in twentieths of a stud
//   lo, hi        how far the one of gender m turns, in tenths of a degree, when both parts are at the same quarter turn
export const HINGES = [
  {
    id: 'hp11',
    name: '1 × 1, post',
    full: 'Hinge 1 × 1, post',
    group: 'Hinges',
    words: 'doors gates lids turning',
    w: 1,
    d: 1,
    h: 3,
    since: HINGE_VERSION,
    joints: [{ kind: 'hinge', gender: 'f', at: [STUD, 0, 0] }],
  },
  {
    id: 'ha14',
    name: '1 × 4, arm',
    full: 'Hinge 1 × 4, arm',
    group: 'Hinges',
    words: 'doors gates lids turning',
    w: 4,
    d: 1,
    h: 3,
    since: HINGE_VERSION,
    joints: [{ kind: 'hinge', gender: 'm', at: [0, 0, 0], lo: 0, hi: 2 * QUARTER }],
  },
];
const BY_ID = new Map(HINGES.map((row) => [row.id, row]));
export const isHinge = (b) => BY_ID.has(b.part);

// The lines a piece turns about, in the world. `a` is its bounds.
export function linesOf(b, a) {
  const { w, d, joints } = BY_ID.get(b.part);
  return joints.map(({ at: [x, y, z], ...j }) => {
    const [px, pz] = [
      [x, z],
      [z, STUD * w - x],
      [STUD * w - x, STUD * d - z],
      [STUD * d - z, x],
    ][b.r];
    return { ...j, r: b.r, px: (a.X * STUD) / 2 + px, y: a.y * PLATE + y, pz: (a.Z * STUD) / 2 + pz };
  });
}
// The hinge that two lines make, for the one of `turns` to turn about that of `stands`: where it is and how far it goes from
// the place the piece has now, or null. Quarter turns between the two pieces come off the limits, and a pair that is past
// its own limits where it stands makes none.
export function mate(stands, turns) {
  if (stands.kind !== turns.kind || stands.gender === turns.gender) return null;
  if (stands.px !== turns.px || stands.pz !== turns.pz || stands.y !== turns.y) return null;
  const [m, f] = turns.gender === 'm' ? [turns, stands] : [stands, turns],
    off = QUARTER * ((m.r - f.r + 4) % 4);
  for (const round of [0, TURN]) {
    const [lo, hi] = [m.lo - off + round, m.hi - off + round];
    if (lo <= 0 && hi >= 0)
      return { px: m.px, pz: m.pz, off, ...(m === turns ? { lo, hi } : { lo: 0 - hi, hi: 0 - lo }) };
  }
  return null;
}

// ---- What a turned piece can meet

// A stud is taken for a block 12 across and as high as a plate, as the lattice counts it, and one on a side for a block of
// 10 by 10 that reaches out 4. That can refuse what would just go by, and never lets through what would not.
const [RADIUS, SIDE] = [6, 5];
export const OUT = 4;
const HALF = STUD / 2,
  BOXES = new WeakMap();
// The boxes a shape is made of, from its corner: { x, z, x2, z2, y, y2 } in twentieths, and `stud` where it
// is one, or a rail, and not the body of the part.
export function boxesOf(s) {
  if (!BOXES.has(s)) BOXES.set(s, made(s));
  return BOXES.get(s);
}
// The plastic: half cells side by side whose columns are alike are taken together, as wide as they go and then as deep.
function body({ w, d, vol, runs }) {
  const out = [],
    [W, D] = [2 * w, 2 * d],
    done = new Set(),
    like = (i, mask) => vol[i] === mask && !done.has(i);
  for (let Z = 0; Z < D; Z++)
    for (let X = 0; X < W; X++) {
      const mask = vol[Z * W + X];
      if (!mask || done.has(Z * W + X)) continue;
      let [X2, Z2] = [X + 1, Z + 1];
      while (X2 < W && like(Z * W + X2, mask)) X2++;
      const alike = (z) => Array.from({ length: X2 - X }, (_, i) => z * W + X + i).every((i) => like(i, mask));
      while (Z2 < D && alike(Z2)) Z2++;
      for (let z = Z; z < Z2; z++) for (let x = X; x < X2; x++) done.add(z * W + x);
      for (const [y, y2] of runs[Z * W + X])
        out.push({ x: X * HALF, z: Z * HALF, x2: X2 * HALF, z2: Z2 * HALF, y: y * PLATE, y2: y2 * PLATE });
    }
  return out;
}
function made(s) {
  const out = body(s),
    round = (x, z, y) => ({
      x: x - RADIUS,
      z: z - RADIUS,
      x2: x + RADIUS,
      z2: z + RADIUS,
      y,
      y2: y + PLATE,
      stud: true,
    });
  for (const [X, Z, y] of s.studs) out.push(round(X * HALF, Z * HALF, y * PLATE));
  // A rail counts as a block over the whole cell, which is more than it is.
  for (const [X, Z, y] of s.rails)
    out.push({
      ...{ x: (X - 1) * HALF, z: (Z - 1) * HALF, x2: (X + 1) * HALF, z2: (Z + 1) * HALF },
      ...{ y: y * PLATE, y2: (y + 1) * PLATE, stud: true },
    });
  for (const face of s.sideStuds) {
    const along = face[0] === 'x' ? s.d : s.w,
      wall = face[1] === '-' ? -OUT : STUD * (face[0] === 'x' ? s.w : s.d),
      mid = (s.h * PLATE) / 2;
    for (let i = 0; i < along; i++) {
      const from = STUD * i + HALF - SIDE,
        [p, q] = [
          [wall, wall + OUT],
          [from, from + 2 * SIDE],
        ],
        [x, z] = face[0] === 'x' ? [p, q] : [q, p];
      out.push({ x: x[0], x2: x[1], z: z[0], z2: z[1], y: mid - SIDE, y2: mid + SIDE, stud: true });
    }
  }
  return out;
}
// The same in the world, of a piece with these bounds.
export function boxesAt(a) {
  const [x, y, z] = [a.X * HALF, a.y * PLATE, a.Z * HALF];
  return boxesOf(a.s).map((o) => ({
    x: o.x + x,
    z: o.z + z,
    x2: o.x2 + x,
    z2: o.z2 + z,
    y: o.y + y,
    y2: o.y2 + y,
    stud: o.stud,
  }));
}
