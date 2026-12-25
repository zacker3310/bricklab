import { bounds, dims, turn, part } from '../../dist/src/model.js';
// Lattice geometry with no renderer in it: nominal units, group transforms, measuring, gizmo maths and number entry.
// Positions are whole studs and plates, turns are quarter turns about +y. Group transforms return patches for Model.batch.
export const STUD_MM = 8,
  PLATE_MM = 3.2;
export function boxOf(list) {
  const box = { x: Infinity, z: Infinity, y: Infinity, x2: -Infinity, z2: -Infinity, y2: -Infinity };
  for (const b of list) {
    const a = bounds(b);
    box.x = Math.min(box.x, a.x);
    box.z = Math.min(box.z, a.z);
    box.y = Math.min(box.y, a.y);
    box.x2 = Math.max(box.x2, a.x2);
    box.z2 = Math.max(box.z2, a.z2);
    box.y2 = Math.max(box.y2, a.y2);
  }
  return box;
}
export const moved = (list, { x = 0, y = 0, z = 0 }) =>
  list.map((b) => ({ id: b.id, patch: { x: b.x + x, y: b.y + y, z: b.z + z } }));
// One quarter turn about the lattice point (px,pz). A piece's new corner comes from its old far edge, as the scene turns it.
const quarter = (b, px = 0, pz = 0) => ({ x: px + b.z - pz, z: pz + px - b.x - dims(b).w, r: (b.r + 1) % 4 });
// Turns a group a quarter turn in place. The box keeps its corner when its sides are the same parity, and otherwise moves by
// the truncated half-difference, so the offsets of two turns cancel and four turns always come home with no drift.
export function rotated(list) {
  const box = boxOf(list),
    w = box.x2 - box.x,
    d = box.z2 - box.z,
    turned = list.map((b) => ({ id: b.id, ...quarter(b) })),
    after = boxOf(turned.map((t, i) => ({ ...list[i], ...t }))),
    dx = box.x + Math.trunc((w - d) / 2) - after.x,
    dz = box.z + Math.trunc((d - w) / 2) - after.z;
  return turned.map(({ id, x, z, r }) => ({ id, patch: { x: x + dx, z: z + dz, r } }));
}
// What a piece's asymmetry looks like at a given turn: where each kind of side feature and a slope's low edge face.
const look = (p, r) => ({
  studs: (p.sideStuds || [])
    .map((f) => turn(f, r))
    .sort()
    .join(),
  holes: (p.sideHoles || [])
    .map((f) => turn(f, r))
    .sort()
    .join(),
  low: p.slope ? turn('z+', r) : '',
});
const flip = (face, axis) => (face.startsWith(axis) ? axis + (face[1] === '+' ? '-' : '+') : face);
// The turn that makes a part look like its mirror image, keeping its footprint. Null if the catalog can't make that shape.
export function mirrorTurn(p, r, axis) {
  const now = look(p, r),
    want = {
      studs:
        now.studs &&
        now.studs
          .split(',')
          .map((f) => flip(f, axis))
          .sort()
          .join(),
      holes:
        now.holes &&
        now.holes
          .split(',')
          .map((f) => flip(f, axis))
          .sort()
          .join(),
      low: now.low && flip(now.low, axis),
    };
  for (const t of [r, (r + 2) % 4, (r + 1) % 4, (r + 3) % 4]) {
    if (p.w !== p.d && t % 2 !== r % 2) continue;
    const l = look(p, t);
    if (l.studs === want.studs && l.holes === want.holes && l.low === want.low) return t;
  }
  return null;
}
export function mirrored(list, axis, { plane = null } = {}) {
  const box = boxOf(list),
    twice = plane === null ? (axis === 'x' ? box.x + box.x2 : box.z + box.z2) : plane * 2;
  return list.map((b) => {
    const a = bounds(b),
      p = part(b.part),
      patch = { r: mirrorTurn(p, b.r, axis) ?? b.r };
    if (axis === 'x') patch.x = twice - a.x2;
    else patch.z = twice - a.z2;
    return { id: b.id, patch };
  });
}
// Copies stepped from the originals; the originals themselves aren't included, so one copy means count 2.
const fresh = (b) => ({ part: b.part, x: b.x, y: b.y, z: b.z, r: b.r, color: b.color });
export function arrayed(list, count, { x = 0, y = 0, z = 0 }) {
  const out = [];
  for (let i = 1; i < count; i++)
    for (const b of list) out.push({ ...fresh(b), x: b.x + x * i, y: b.y + y * i, z: b.z + z * i });
  return out;
}
// Copies turned around a lattice point. The lattice only has quarter turns, so a pattern is 2 or 4 around.
export function circled(list, count, { x: px = 0, z: pz = 0 }) {
  if (count !== 2 && count !== 4) throw Error('A circular pattern on the stud grid is 2 or 4 around');
  const out = [],
    per = 4 / count;
  for (const b of list) {
    let now = fresh(b);
    for (let i = 1; i < 4; i++) {
      now = { ...now, ...quarter(now, px, pz) };
      if (i % per === 0) out.push(now);
    }
  }
  return out;
}
const gapBetween = (a0, a1, b0, b1) => Math.max(0, b0 - a1, a0 - b1);
// Nominal distances between two pieces' boxes: per-axis clear gap, straight-line gap, and centre to centre.
export function measure(a, b) {
  const A = bounds(a),
    B = bounds(b),
    gap = {
      x: gapBetween(A.x, A.x2, B.x, B.x2),
      y: gapBetween(A.y, A.y2, B.y, B.y2),
      z: gapBetween(A.z, A.z2, B.z, B.z2),
    },
    mm = (x, y, z) => Math.hypot(x * STUD_MM, y * PLATE_MM, z * STUD_MM);
  return {
    gap,
    touching: !gap.x && !gap.y && !gap.z,
    mm: {
      gap: mm(gap.x, gap.y, gap.z),
      centre: mm((B.x + B.x2 - A.x - A.x2) / 2, (B.y + B.y2 - A.y - A.y2) / 2, (B.z + B.z2 - A.z - A.z2) / 2),
    },
  };
}
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
// How far along an axis the view ray passes closest, or null when the ray runs along the axis and the answer means nothing.
export function axisParam(origin, dir, axisOrigin, axis) {
  const w = { x: origin.x - axisOrigin.x, y: origin.y - axisOrigin.y, z: origin.z - axisOrigin.z },
    a = dot(dir, dir),
    b = dot(dir, axis),
    c = dot(axis, axis),
    d = dot(dir, w),
    e = dot(axis, w),
    den = a * c - b * b;
  if (Math.abs(den) < 1e-4 * a * c) return null;
  return (a * e - b * d) / den;
}
const toSegment = (p, a, b) => {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
};
// The handle nearest the pointer, by screen distance to its polyline, within `tolerance` pixels.
export function pickHandle(handles, p, tolerance) {
  let best = null,
    dist = tolerance;
  for (const h of handles)
    for (let i = 1; i < h.points.length; i++) {
      const d = toSegment(p, h.points[i - 1], h.points[i]);
      if (d < dist) {
        dist = d;
        best = h.id;
      }
    }
  return best;
}
// A typed position: "7" or "-2" is absolute, "+3" or "~-1" is relative, and a unit converts (24mm, 2 studs, 5 plates).
// The result has to land on the lattice.
export function parseNumber(text, current, unit) {
  const m = /^\s*([+~])?\s*(-?\d*\.?\d+)\s*(mm|studs?|plates?)?\s*$/i.exec(text);
  if (!m) throw Error('Enter a number, like 4, +2, 24mm or 3 plates');
  const mmPer = unit === 'plate' ? PLATE_MM : STUD_MM,
    given = (m[3] || unit).toLowerCase(),
    inMm = +m[2] * (given === 'mm' ? 1 : given.startsWith('stud') ? STUD_MM : PLATE_MM),
    value = inMm / mmPer + (m[1] ? current : 0),
    whole = Math.round(value);
  if (Math.abs(value - whole) > 1e-6) throw Error(`Positions are whole ${unit}s; ${text.trim()} lands between them`);
  return whole;
}
