import { HALF, bounds, dims, finishOf, fullName, offsetsOf, overlap, shapeOf, turn, part } from './model.js';
// Lattice geometry with no renderer in it: nominal units, group transforms, measuring, gizmo maths and number entry.
// Positions are whole studs, or half a stud on from one, and whole plates; turns are quarter turns about +y. Group
// transforms return patches for Model.batch.
export const STUD_MM = 8,
  PLATE_MM = 3.2;
// The box of whole cells that pieces reach into, and with it the exact one: half a stud less where a piece at the side
// stands off.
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
export function exactBox(list) {
  const box = { x: Infinity, z: Infinity, y: Infinity, x2: -Infinity, z2: -Infinity, y2: -Infinity };
  for (const b of list) {
    const a = bounds(b);
    box.x = Math.min(box.x, a.X / 2);
    box.z = Math.min(box.z, a.Z / 2);
    box.y = Math.min(box.y, a.y);
    box.x2 = Math.max(box.x2, a.X2 / 2);
    box.z2 = Math.max(box.z2, a.Z2 / 2);
    box.y2 = Math.max(box.y2, a.y2);
  }
  return box;
}
const half = (v) => (v === HALF ? 1 : 0);
// `patch` with what it makes of the offsets of piece b: `hx` and `hz` say whether it is to stand half a stud on. They are
// named only where b has one or gets one, so a patch for pieces on whole studs says nothing of them.
function offset(patch, b, hx, hz) {
  if (hx || half(b.dx)) patch.dx = hx * HALF;
  if (hz || half(b.dz)) patch.dz = hz * HALF;
  return patch;
}
// Moves pieces by `x` and `z` studs, `y` plates, and `X` and `Z` half studs.
export const moved = (list, { x = 0, y = 0, z = 0, X = 0, Z = 0 }) =>
  list.map((b) => {
    const toX = 2 * (b.x + x) + half(b.dx) + X,
      toZ = 2 * (b.z + z) + half(b.dz) + Z;
    return {
      id: b.id,
      patch: offset({ x: Math.floor(toX / 2), y: b.y + y, z: Math.floor(toZ / 2) }, b, toX & 1, toZ & 1),
    };
  });
// The patch that puts a piece at a spot, as the solver names one: without an offset the spot is on whole studs.
export const putAt = (b, { x, y, z, r, dx, dz }) => offset({ x, y, z, r }, b, half(dx), half(dz));
// One quarter turn about the lattice point (px,pz). A piece's new corner comes from its old far edge, as the scene turns it,
// and its two offsets change places. It counts in half studs: a pivot that went along with pieces that moved by a half is
// half a stud off on one axis alone.
const quarter = (b, px = 0, pz = 0) => {
  const a = bounds(b),
    X = 2 * (px - pz) + a.Z,
    Z = 2 * (pz + px) - a.X2;
  return offset({ x: Math.floor(X / 2), z: Math.floor(Z / 2), r: (b.r + 1) % 4 }, b, X & 1, Z & 1);
};
// Turns a group a quarter turn in place. The box keeps its corner when its sides are the same parity, and otherwise moves by
// the truncated half-difference, so the offsets of two turns cancel and four turns always come home with no drift.
// Pieces that all stand off alike, as one on a jumper does, keep that, and so stay on the stud they are on.
// With a pivot, as pivotAt gives them, the group swings about that point instead.
export function rotated(list, pivot = null) {
  if (pivot) return list.map((b) => ({ id: b.id, patch: quarter(b, pivot.x, pivot.z) }));
  const [{ dx, dz } = {}] = list;
  if ((half(dx) || half(dz)) && list.every((b) => half(b.dx) === half(dx) && half(b.dz) === half(dz)))
    return rotated(list.map(({ dx: _x, dz: _z, ...whole }) => whole));
  const box = boxOf(list),
    w = box.x2 - box.x,
    d = box.z2 - box.z,
    turned = list.map((b) => ({ id: b.id, ...quarter(b) })),
    after = boxOf(turned.map((t, i) => ({ ...list[i], ...t }))),
    byX = box.x + Math.trunc((w - d) / 2) - after.x,
    byZ = box.z + Math.trunc((d - w) / 2) - after.z;
  return turned.map(({ id, ...patch }) => ({ id, patch: { ...patch, x: patch.x + byX, z: patch.z + byZ } }));
}
// The nearest point a quarter turn can use and land every piece on whole studs: a corner between studs or the middle of one.
export function pivotAt({ x, z }) {
  const corner = { x: Math.round(x) + 0, z: Math.round(z) + 0 },
    middle = { x: Math.floor(x) + 0.5, z: Math.floor(z) + 0.5 },
    far = (p) => Math.hypot(p.x - x, p.z - z);
  return far(corner) <= far(middle) ? corner : middle;
}
const flip = (face, axis) => (face.startsWith(axis) ? axis + (face[1] === '+' ? '-' : '+') : face);
// What a part looks like at a given turn, or in a mirror across `axis`, as a number: what looks the same has the same one,
// whatever the part and the turn. Each is worked out once, from its plastic and what is under it by the half cell, its
// studs and tubes, where each kind of side feature faces and a slope's low edge.
const LOOKS = new Map(),
  SEEN = new Map();
function look(p, r, axis = '') {
  const key = p.id + r + axis;
  if (!LOOKS.has(key)) {
    const text = described(p, r, axis);
    if (!SEEN.has(text)) SEEN.set(text, SEEN.size);
    LOOKS.set(key, SEEN.get(text));
  }
  return LOOKS.get(key);
}
function described(p, r, axis) {
  const s = shapeOf({ part: p.id, r }),
    [W, D] = [2 * s.w, 2 * s.d],
    from = (i) => {
      const [X, Z] = [i % W, Math.floor(i / W)];
      return axis === 'x' ? Z * W + W - 1 - X : axis === 'z' ? (D - 1 - Z) * W + X : i;
    },
    points = (list) =>
      list
        .map(([X, Z, y]) => [axis === 'x' ? W - X : X, axis === 'z' ? D - Z : Z, y].join(' '))
        .sort()
        .join(),
    faces = (list = []) =>
      list
        .map((f) => flip(turn(f, r), axis || '-'))
        .sort()
        .join();
  return [
    `${s.w} ${s.d} ${s.h}`,
    s.vol.map((_, i) => `${s.vol[from(i)]}.${s.bot[from(i)]}`).join(),
    ...[s.studs, s.rails, s.tubes].map(points),
    ...[p.sideStuds, p.sideHoles, p.slope && ['z+']].map((list) => faces(list || [])),
  ].join('|');
}
// The part and the turn that make the mirror image of a part, in the footprint it has. The part is its own image where it
// can be, and otherwise the image is the part its row names. Null if the catalog can't make that shape.
function mirrorOf(p, r, axis) {
  const want = look(p, r, axis);
  for (const q of p.mirror ? [p, part(p.mirror)] : [p])
    for (const t of [r, (r + 2) % 4, (r + 1) % 4, (r + 3) % 4]) if (look(q, t) === want) return { part: q.id, r: t };
  return null;
}
export const mirrorTurn = (p, r, axis) => mirrorOf(p, r, axis)?.r ?? null;
export function mirrored(list, axis, { plane = null } = {}) {
  const box = boxOf(list),
    twice = plane === null ? (axis === 'x' ? box.x + box.x2 : box.z + box.z2) : plane * 2;
  return list.map((b) => {
    const a = bounds(b),
      image = mirrorOf(part(b.part), b.r, axis),
      patch = { r: image?.r ?? b.r };
    if (image && image.part !== b.part) patch.part = image.part;
    if (axis === 'x') patch.x = twice - a.x2;
    else patch.z = twice - a.z2;
    return { id: b.id, patch };
  });
}
// Live symmetry. `sym` is { axis: 'x' | 'z', at }: the plane x = at or z = at, in studs, on a whole or a half stud.
// Adding 0 makes a plane at -0 one at 0, which would otherwise reach a piece's position.
export const imageOf = (b, sym) => ({ ...b, ...mirrored([b], sym.axis, { plane: sym.at + 0 })[0].patch });
// Which side of the plane the middle of a piece is on: -1, 1, or 0 for on it.
export function sideOf(b, sym) {
  const a = bounds(b);
  return Math.sign((sym.axis === 'x' ? a.X + a.X2 : a.Z + a.Z2) - 4 * sym.at);
}
// Where a piece stands and what it looks like there, as text. Two pieces with the same text can't be told apart by shape,
// whatever turn each is written with.
export const standing = (b) => {
  const a = bounds(b);
  return [b.part, a.X, a.y, a.Z, a.X2, a.Z2, look(part(b.part), b.r)].join('|');
};
// Pieces by where they stand, for finding many partners in one build. Pattern copies are left out: a copy goes where its
// source sends it, so it can't answer for another piece.
export function boxIndex(bricks) {
  const index = new Map();
  for (const b of bricks) {
    if (b.feature !== undefined) continue;
    const key = standing(b);
    if (!index.has(key)) index.set(key, b);
  }
  return index;
}
// The piece that is b's mirror image, or null: b is on the plane, b is a pattern copy, or nothing like it stands there.
export function partnerOf(bricks, b, sym, index = boxIndex(bricks)) {
  if (b.feature !== undefined) return null;
  const p = index.get(standing(imageOf(b, sym)));
  return p && p.id !== b.id ? p : null;
}
export const IMAGE_OVERLAPS = 'Its mirror image would overlap it. Centre it on the plane, or turn symmetry off.',
  IMAGE_LOCKED = 'Its mirror image is locked. Unlock it, or turn symmetry off.';
// A piece the model could place somewhere. Anything else has no image, and is left for the model to refuse.
const placeable = (b) => part(b.part) && [b.x, b.y, b.z, b.r].every(Number.isInteger) && b.r >= 0 && b.r <= 3;
// What a patch says about a piece that is that piece's own affair: its id, group and pattern are never mirrored.
const OWN = ['id', 'assembly', 'feature'];
// The patch that makes partner `p` the image of `next`, which is what `patch` makes of p's piece. It holds the kinds of
// key `patch` has, and a corner that has to move because the footprint changed. A turn that already looks right stays.
function imagePatch(patch, next, p, sym) {
  const { id, assembly, feature, part: to, x, y, z, r, dx, dz, ...out } = patch;
  if (![to, x, y, z, r, dx, dz].some((v) => v !== undefined)) return out;
  const t = imageOf(next, sym);
  if (to !== undefined) out.part = t.part;
  if (to !== undefined || r !== undefined) out.r = standing({ ...t, r: p.r }) === standing(t) ? p.r : t.r;
  for (const k of ['x', 'y', 'z']) if (patch[k] !== undefined || t[k] !== p[k]) out[k] = t[k];
  return offset(out, p, half(t.dx), half(t.dz));
}
// The edit `ops` (as for Model.batch) made on both sides of the plane: { ops, mirrored } with `mirrored` the number of
// pieces it reached on the other side, or { error }. What was asked for comes first in each list, and the images after it.
// When a piece and its partner are both in the edit only one can go where it was sent, so one side leads throughout: the
// side of the first piece named that has one. The other side gets the image of what the leading side does.
// Given `how`, { held, keep }, `pairs` in the answer is what each piece named has for an image, by id, or null for none.
// `held` is that of an earlier edit that this one goes on with: a piece is a pair then only with what it was one with before.
// A piece in `keep` is not removed for being an image, and `kept` counts those.
export function symmetric(bricks, ops, sym, how = null) {
  const { held, keep } = how ?? {};
  const byId = new Map(bricks.map((b) => [b.id, b])),
    index = boxIndex(bricks),
    update = new Map((ops.update || []).map((u) => [u.id, u.patch || {}])),
    remove = new Set(ops.remove || []),
    named = [...new Set([...update.keys(), ...remove])]
      .map((id) => byId.get(id))
      .filter((b) => b && b.feature === undefined),
    lead = named.map((b) => sideOf(b, sym)).find((s) => s !== 0),
    images = new Map(),
    pairs = new Map();
  let kept = 0;
  for (const b of named) {
    const there = partnerOf(bricks, b, sym, index),
      p = there && (!held?.has(b.id) || held.get(b.id) === there.id) ? there : null;
    pairs.set(b.id, p?.id ?? null);
    if (p && (update.has(p.id) || remove.has(p.id)) && sideOf(b, sym) !== lead) continue;
    let patch = null;
    if (!remove.has(b.id)) {
      const next = { ...b, ...update.get(b.id) };
      if (!placeable(next)) continue;
      if (['part', 'x', 'y', 'z', 'r', 'dx', 'dz'].some((k) => next[k] !== b[k])) {
        const t = imageOf(next, sym);
        // Centred on the plane and its own image, a piece may stand there, but not together with its partner.
        if (overlap(bounds(next), bounds(t)) && (p || standing(next) !== standing(t))) return { error: IMAGE_OVERLAPS };
      }
      if (p) patch = imagePatch(update.get(b.id), next, p, sym);
    }
    if (!p) continue;
    if (!patch && keep?.has(p.id) && !remove.has(p.id)) {
      kept++;
      continue;
    }
    // A lock lets nothing through but unlocking.
    if (p.locked === true && !(patch && Object.keys(patch).every((k) => k === 'locked')))
      return { error: IMAGE_LOCKED };
    images.set(p.id, patch);
  }
  // The image stands in for whatever the partner was asked itself, even when it is no change at all.
  let reached = 0;
  for (const [id, patch] of images) {
    if (!patch || Object.keys(patch).length) reached++;
    if (!patch) {
      remove.add(id);
      update.delete(id);
      continue;
    }
    remove.delete(id);
    const own = Object.entries(update.get(id) || {}).filter(([k]) => OWN.includes(k)),
      whole = { ...Object.fromEntries(own), ...patch };
    if (Object.keys(whole).length) update.set(id, whole);
    else update.delete(id);
  }
  const asked = ops.add || [],
    twins = [];
  if (asked.length) {
    // What will stand there once the rest of the edit is done, and what this edit is adding.
    const there = new Set(asked.filter(placeable).map(standing)),
      left = new Set();
    for (const b of bricks) {
      if (b.feature !== undefined) continue;
      const next = { ...b, ...update.get(b.id) },
        key = !remove.has(b.id) && placeable(next) ? standing(next) : null;
      if (key) there.add(key);
      if ((remove.has(b.id) || update.has(b.id)) && key !== standing(b)) left.add(b.part);
    }
    // A pattern copy goes where its source goes, and nothing here says which piece that is. So a copy only counts when no
    // piece of its part leaves its place. If it stays after all, the model refuses the twin and the whole edit with it.
    for (const b of bricks) if (b.feature !== undefined && !left.has(b.part)) there.add(standing(b));
    for (const raw of asked) {
      if (!placeable(raw)) continue;
      const { id, feature, ...twin } = imageOf(raw, sym),
        key = standing(twin);
      if (key === standing(raw)) continue;
      if (overlap(bounds(raw), bounds(twin))) return { error: IMAGE_OVERLAPS };
      if (!there.has(key)) twins.push(twin);
    }
  }
  return {
    ops: {
      ...ops,
      add: [...asked, ...twins],
      update: Array.from(update, ([id, patch]) => ({ id, patch })),
      remove: [...remove],
    },
    mirrored: reached + twins.length,
    ...(how && { pairs, kept }),
  };
}
// Patches that make every piece in the list another part. A part that fits the old footprint only when turned is turned;
// otherwise the piece keeps its turn and its corner. Pieces that are that part already are left out.
export function replacedPart(list, to) {
  return list
    .filter((b) => b.part !== to)
    .map((b) => {
      const was = dims(b),
        fits = (r) => {
          const d = dims({ part: to, r });
          return d.w === was.w && d.d === was.d;
        },
        turned = (b.r + 1) % 4;
      return { id: b.id, patch: !fits(b.r) && fits(turned) ? { part: to, r: turned } : { part: to } };
    });
}
// A finish goes with its colour. Without one the pieces keep theirs, as they do when they are painted from the wheel.
export const recoloured = (list, to, finish) =>
  list
    .filter((b) => b.color !== to || (finish && finishOf(b) !== finish))
    .map((b) => ({ id: b.id, patch: { color: to, ...(finish && { finish }) } }));
// Copies stepped from the originals; the originals themselves aren't included, so one copy means count 2.
// A copy has the shape, place, colour and finish of its piece. It is not locked, and in no group or pattern.
export const fresh = (b) => ({
  part: b.part,
  x: b.x,
  y: b.y,
  z: b.z,
  r: b.r,
  color: b.color,
  ...(finishOf(b) && { finish: b.finish }),
  ...offsetsOf(b),
});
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
      x: gapBetween(A.X, A.X2, B.X, B.X2) / 2,
      y: gapBetween(A.y, A.y2, B.y, B.y2),
      z: gapBetween(A.Z, A.Z2, B.Z, B.Z2) / 2,
    },
    mm = (x, y, z) => Math.hypot(x * STUD_MM, y * PLATE_MM, z * STUD_MM);
  return {
    gap,
    touching: !gap.x && !gap.y && !gap.z,
    mm: {
      gap: mm(gap.x, gap.y, gap.z),
      centre: mm((B.X + B.X2 - A.X - A.X2) / 4, (B.y + B.y2 - A.y - A.y2) / 2, (B.Z + B.Z2 - A.Z - A.Z2) / 4),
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
// A freehand path in screen pixels made short: a point nearer than `gap` to the last one kept is dropped, but never an end.
export function thin(path, gap = 6) {
  const out = [];
  for (const p of path) {
    const last = out.at(-1);
    if (!last || Math.hypot(p.x - last.x, p.y - last.y) >= gap) out.push(p);
  }
  const end = path.at(-1),
    last = out.at(-1);
  if (end && (end.x !== last.x || end.y !== last.y)) out.push(end);
  return out;
}
// The ids of the points [{ id, x, y }] inside a loop of corners, by the even and odd rule: a point is inside when a line
// from it to far away crosses the loop an odd number of times. Fewer than three corners enclose nothing.
export function lassoPick(points, loop) {
  if (loop.length < 3) return [];
  const inside = (p) => {
    let odd = false;
    for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
      const a = loop[i],
        b = loop[j];
      if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) odd = !odd;
    }
    return odd;
  };
  return points.filter(inside).map((p) => p.id);
}
// The rows of the hierarchy panel, top to bottom: groups, each open one followed by its groups and then its pieces one
// level deeper, then patterns, then one row for the loose pieces, which opens to them. `ids` are all the pieces a row stands for, in build
// order; a pattern stands for its sources and its copies, so a source is also in the row of its group or the loose one.
// `hidden` and `locked` are sets of piece ids, `open` one of group ids, with null in it for the row of the loose ones. Without `locked`, the pieces' own fields say.
export function tree({ bricks, assemblies, features }, { hidden = new Set(), locked = null, open = new Set() } = {}) {
  const byId = new Map(assemblies.map((a) => [a.id, a])),
    push = (map, key, value) => (map.has(key) ? map.get(key).push(value) : map.set(key, [value]));
  // A group whose parent is missing stands at the top, and so does one group of a loop of parents: the one at which a
  // walk up from the groups in order first comes back to where it has been.
  const walked = new Map(),
    cut = new Set();
  for (const a of assemblies) {
    let up = a;
    for (; up && !walked.has(up); up = byId.get(up.parent)) walked.set(up, a);
    if (up && walked.get(up) === a) cut.add(up);
  }
  const above = (a) => (cut.has(a) ? undefined : byId.get(a.parent)),
    kids = new Map(),
    own = new Map();
  for (const a of assemblies) push(kids, above(a), a);
  for (const b of bricks) push(own, byId.get(b.assembly), b);
  // Rows collect their pieces first; ids and states are worked out from them at the end.
  const rows = [],
    shown = new Map(),
    row = (id, kind, name, depth = 0, list = []) => {
      rows.push({ id, kind, name, depth, list });
      return rows.at(-1);
    },
    groups = (parent, depth) => (kids.get(parent) || []).map((a) => ({ a, depth })).reverse(),
    todo = groups(undefined, 0);
  while (todo.length) {
    const { a, b, depth } = todo.pop();
    if (b) row(b.id, 'piece', fullName(part(b.part)), depth, [b]);
    else {
      shown.set(a, row(a.id, 'group', a.name, depth));
      if (open.has(a.id))
        todo.push(...(own.get(a) || []).map((b) => ({ b, depth: depth + 1 })).reverse(), ...groups(a, depth + 1));
    }
  }
  // The nearest group at or above `a` that has a row. The groups on the way remember it, so a deep closed one is walked once.
  const nearest = new Map(),
    showing = (a) => {
      const way = [];
      for (; !shown.has(a) && !nearest.has(a); a = above(a)) way.push(a);
      const found = nearest.get(a) || a;
      for (const w of way) nearest.set(w, found);
      return found;
    };
  const patterns = new Map(features.map((f) => [f.id, row(f.id, 'pattern', f.name)])),
    feeds = new Map(),
    loose = [];
  for (const f of features) for (const id of new Set(f.sources)) push(feeds, id, patterns.get(f.id));
  for (const b of bricks) {
    const group = byId.get(b.assembly),
      made = patterns.get(b.feature);
    for (let a = group && showing(group); a; a = above(a)) shown.get(a).list.push(b);
    for (const r of feeds.get(b.id) || []) r.list.push(b);
    if (made) made.list.push(b);
    if (!group && !made) loose.push(b);
  }
  if (loose.length) {
    row(null, 'loose', 'Loose pieces', 0, loose);
    if (open.has(null)) for (const b of loose) row(b.id, 'piece', fullName(part(b.part)), 1, [b]);
  }
  const state = (list, has) => {
      const n = list.filter(has).length;
      return !n ? 'none' : n === list.length ? 'all' : 'some';
    },
    isLocked = (b) => (locked ? locked.has(b.id) : b.locked === true),
    isHidden = (b) => hidden.has(b.id);
  return rows.map(({ id, kind, name, depth, list }) => ({
    id,
    kind,
    name,
    depth,
    ids: list.map((b) => b.id),
    open: (kind === 'group' || kind === 'loose') && open.has(id),
    locked: state(list, isLocked),
    hidden: state(list, isHidden),
  }));
}
// An angle as it is typed, in degrees with at most one decimal: 45, or +15 and ~-15 from what it is `now`. Angles are in
// tenths of a degree here, and ten times what is typed is one of these for every tenth there is, to the last bit.
export function parseAngle(text, now) {
  const m = /^\s*([+~])?\s*(-?\d*\.?\d+)\s*°?\s*$/.exec(text);
  if (!m) throw Error('Enter an angle in degrees, like 45 or +15');
  const by = Number(m[2]) * 10;
  if (!Number.isInteger(by)) throw Error('Angles go to a tenth of a degree');
  return by + (m[1] ? now : 0);
}
// A typed position: "7" or "-2" is absolute, "+3" or "~-1" is relative, and a unit converts (24mm, 2 studs, 5 plates).
// The result has to land on the lattice, which has a place every `step`: 1, or 0.5 where a half will do.
export function parseNumber(text, current, unit, step = 1) {
  const m = /^\s*([+~])?\s*(-?\d*\.?\d+)\s*(mm|studs?|plates?)?\s*$/i.exec(text);
  if (!m) throw Error('Enter a number, like 4, +2, 24mm or 3 plates');
  const mmPer = unit === 'plate' ? PLATE_MM : STUD_MM,
    given = (m[3] || unit).toLowerCase(),
    inMm = +m[2] * (given === 'mm' ? 1 : given.startsWith('stud') ? STUD_MM : PLATE_MM),
    value = inMm / mmPer + (m[1] ? current : 0),
    place = Math.round(value / step) * step;
  if (Math.abs(value - place) > 1e-6)
    throw Error(`Positions are whole ${step < 1 ? 'or half ' : ''}${unit}s; ${text.trim()} lands between them`);
  return place;
}
