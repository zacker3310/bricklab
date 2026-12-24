import { resolve, patternCopies } from './params.js';
// Domain model: integer stud coordinates; one plate is the vertical unit. A stud pitch is 8 mm and a plate 3.2 mm, so in
// world units (one stud) a plate is .4.
export const UNIT = 0.4,
  LIMIT = 2000,
  SIZE = 32;
// Gravity is opt-in: a new workshop lets pieces float until gravity is switched on in Workshop settings.
export const DEFAULT_GRAVITY = false;
export const COLORS = [
  ['Sunflower', '#f4c747'],
  ['Coral', '#ef6454'],
  ['Ocean', '#2895a6'],
  ['Azure', '#397bd6'],
  ['Leaf', '#65a45b'],
  ['Cream', '#eee7d3'],
  ['Snow', '#f6f7f8'],
  ['Ink', '#29333d'],
  ['Stone', '#8c9ba6'],
  ['Cocoa', '#85593f'],
  ['Lilac', '#ac83d0'],
  ['Rose', '#ed9db5'],
];
export const GROUPS = ['Bricks', 'Plates', 'Tiles', 'Slopes', 'Round', 'Studs', 'Holes', 'Links'];
// Side faces in the piece's own frame before rotation: x runs along its width, z along its depth.
const X = ['x-', 'x+'],
  Z = ['z-', 'z+'],
  ALL = [...X, ...Z];
// Rectangular families named "depth × width". Ids keep the original scheme (b24 is a 2 × 4 brick) so saved projects still load.
const sized = (prefix, group, h, sizes, extra = {}) =>
  sizes.map(([d, w]) => ({ id: `${prefix}${d}${w}`, name: `${d} × ${w}`, group, w, d, h, ...extra }));
export const PARTS = [
  ...sized('b', 'Bricks', 3, [
    [1, 1],
    [1, 2],
    [1, 3],
    [1, 4],
    [1, 6],
    [1, 8],
    [2, 2],
    [2, 3],
    [2, 4],
    [2, 6],
  ]),
  ...sized('p', 'Plates', 1, [
    [1, 1],
    [1, 2],
    [1, 3],
    [1, 4],
    [1, 6],
    [2, 2],
    [2, 3],
    [2, 4],
    [2, 6],
    [4, 4],
    [6, 6],
  ]),
  ...sized(
    't',
    'Tiles',
    1,
    [
      [1, 1],
      [1, 2],
      [1, 4],
      [2, 2],
      [2, 4],
    ],
    { tile: true },
  ),
  { id: 'tr22', name: '2 × 2 round', group: 'Tiles', w: 2, d: 2, h: 1, tile: true, round: true },
  // Slopes fall away along their depth (z), from a full-height back edge to a low front edge.
  { id: 's12', name: '1 × 2', group: 'Slopes', w: 1, d: 2, h: 3, slope: true },
  { id: 's13', name: '1 × 3', group: 'Slopes', w: 1, d: 3, h: 3, slope: true },
  { id: 's22', name: '2 × 2', group: 'Slopes', w: 2, d: 2, h: 3, slope: true },
  { id: 's23', name: '2 × 3', group: 'Slopes', w: 2, d: 3, h: 3, slope: true },
  { id: 's24', name: '2 × 4', group: 'Slopes', w: 4, d: 2, h: 3, slope: true },
  { id: 'r11', name: '1 × 1 brick', group: 'Round', w: 1, d: 1, h: 3, round: true },
  { id: 'r22', name: '2 × 2 brick', group: 'Round', w: 2, d: 2, h: 3, round: true },
  { id: 'rp11', name: '1 × 1 plate', group: 'Round', w: 1, d: 1, h: 1, round: true },
  { id: 'rp22', name: '2 × 2 plate', group: 'Round', w: 2, d: 2, h: 1, round: true },
  { id: 'c11', name: '1 × 1 cone', group: 'Round', w: 1, d: 1, h: 3, round: true, cone: true },
  { id: 'd22', name: '2 × 2 dome', group: 'Round', w: 2, d: 2, h: 3, round: true, dome: true },
  // Side studs slot into side holes. Opposite-side pieces carry them on their long faces (both x faces for a 1 × 1).
  { id: 'n11o', name: '1 × 1, 2 sides', group: 'Studs', w: 1, d: 1, h: 3, sideStuds: X },
  { id: 'n11a', name: '1 × 1, 4 sides', group: 'Studs', w: 1, d: 1, h: 3, sideStuds: ALL },
  { id: 'n12o', name: '1 × 2, 2 sides', group: 'Studs', w: 2, d: 1, h: 3, sideStuds: Z },
  { id: 'n14o', name: '1 × 4, 2 sides', group: 'Studs', w: 4, d: 1, h: 3, sideStuds: Z },
  { id: 'n22a', name: '2 × 2, 4 sides', group: 'Studs', w: 2, d: 2, h: 3, sideStuds: ALL },
  { id: 'h11o', name: '1 × 1, 2 sides', group: 'Holes', w: 1, d: 1, h: 3, sideHoles: X },
  { id: 'h11a', name: '1 × 1, 4 sides', group: 'Holes', w: 1, d: 1, h: 3, sideHoles: ALL },
  { id: 'h12o', name: '1 × 2, 2 sides', group: 'Holes', w: 2, d: 1, h: 3, sideHoles: Z },
  { id: 'h14o', name: '1 × 4, 2 sides', group: 'Holes', w: 4, d: 1, h: 3, sideHoles: Z },
  { id: 'h22a', name: '2 × 2, 4 sides', group: 'Holes', w: 2, d: 2, h: 3, sideHoles: ALL },
  // Links carry studs on one side and holes on the opposite side, so identical pieces slot into each other sideways.
  // Holes face +x/+z and studs face -x/-z; "in a grid" links do both, so they join in rows and columns.
  { id: 'l11r', name: '1 × 1, in a row', group: 'Links', w: 1, d: 1, h: 3, sideStuds: ['x-'], sideHoles: ['x+'] },
  {
    id: 'l11g',
    name: '1 × 1, in a grid',
    group: 'Links',
    w: 1,
    d: 1,
    h: 3,
    sideStuds: ['x-', 'z-'],
    sideHoles: ['x+', 'z+'],
  },
  { id: 'l12e', name: '1 × 2, end to end', group: 'Links', w: 2, d: 1, h: 3, sideStuds: ['x-'], sideHoles: ['x+'] },
  { id: 'l12s', name: '1 × 2, side by side', group: 'Links', w: 2, d: 1, h: 3, sideStuds: ['z-'], sideHoles: ['z+'] },
  { id: 'l14s', name: '1 × 4, side by side', group: 'Links', w: 4, d: 1, h: 3, sideStuds: ['z-'], sideHoles: ['z+'] },
  {
    id: 'l22g',
    name: '2 × 2, in a grid',
    group: 'Links',
    w: 2,
    d: 2,
    h: 3,
    sideStuds: ['x-', 'z-'],
    sideHoles: ['x+', 'z+'],
  },
];
// How a piece is named outside its catalog tab, e.g. "Brick 2 × 4" or "Side studs 1 × 1, 2 sides".
const SINGULAR = {
  Bricks: 'Brick',
  Plates: 'Plate',
  Tiles: 'Tile',
  Slopes: 'Slope',
  Round: 'Round',
  Studs: 'Side studs',
  Holes: 'Holes',
  Links: 'Link',
};
export const fullName = (p) => `${SINGULAR[p.group]} ${p.name}`;
const COALESCE = 1200;
const BY_ID = new Map(PARTS.map((p) => [p.id, p]));
export const part = (id) => BY_ID.get(id);
export function dims(b) {
  const p = part(b.part);
  return b.r % 2 ? { w: p.d, d: p.w, h: p.h } : { w: p.w, d: p.d, h: p.h };
}
export function bounds(b) {
  const d = dims(b);
  return { ...d, x: b.x, z: b.z, y: b.y, x2: b.x + d.w, z2: b.z + d.d, y2: b.y + d.h };
}
export function overlap(a, b) {
  return a.x < b.x2 && a.x2 > b.x && a.z < b.z2 && a.z2 > b.z && a.y < b.y2 && a.y2 > b.y;
}
// Physics. Studded tops (bricks, plates, rounds and the baseplate) grip the piece above, so the two hold each other up.
// Smooth tops (tiles, slopes and domes) carry weight but grip nothing, so nothing can hang beneath them.
// Side studs slot into a facing side hole on the same course, and that grip holds both pieces like a top stud does.
// A piece is held when a chain of grips and resting contacts reaches the baseplate; anything else falls.
export const COPY_LOCKED = 'This piece comes from a pattern. Edit its source, or dissolve the pattern first.';
export const UNHELD = 'Nothing is holding this up. Rest it on the plate or on another piece.';
export const SIDE_CLASH = 'Side studs need a matching hole or open space.';
export const topStuds = (p) => !p.tile && !p.slope && !p.dome;
export const studded = (b) => topStuds(part(b.part));
// Rotating a piece a quarter turn (as the scene does, about +y) carries each local face to the next world face.
const TURN = { 'x+': 'z-', 'z-': 'x-', 'x-': 'z+', 'z+': 'x+' },
  OPPOSITE = { 'x+': 'x-', 'x-': 'x+', 'z+': 'z-', 'z-': 'z+' };
export const turn = (f, r) => {
  for (let i = 0; i < r; i++) f = TURN[f];
  return f;
};
export function sideFaces(b) {
  const p = part(b.part);
  return {
    studs: new Set((p.sideStuds || []).map((f) => turn(f, b.r))),
    holes: new Set((p.sideHoles || []).map((f) => turn(f, b.r))),
  };
}
// Where a piece p turned r goes when the pointer lands on target at world point (null target: the plate). The face hit is
// the one whose plane the point is furthest out past (or least far in from), measured in world units, so studs count as
// the top, hole bores as their wall, and the faces' small inset from the stud grid doesn't matter. A hit on the top (or
// the underside) stacks the piece on top; a hit on a wall sets it flush against that face, on the target's course or as
// high up a taller wall as the point, so side studs meet the holes they face.
export function anchor(target, point, p, r) {
  const d = r % 2 ? { w: p.d, d: p.w, h: p.h } : { w: p.w, d: p.d, h: p.h },
    x = Math.floor(point.x - d.w / 2 + 0.5),
    z = Math.floor(point.z - d.d / 2 + 0.5);
  if (!target) return { x, y: 0, z };
  const a = bounds(target),
    gap = {
      top: point.y - a.y2 * UNIT,
      bottom: a.y * UNIT - point.y,
      'x-': a.x - point.x,
      'x+': point.x - a.x2,
      'z-': a.z - point.z,
      'z+': point.z - a.z2,
    },
    f = Object.keys(gap).reduce((m, k) => (gap[k] > gap[m] ? k : m));
  if (f === 'top' || f === 'bottom') return { x, y: a.y2, z };
  const y = Math.max(a.y, Math.min(a.y2 - d.h, Math.floor(point.y / UNIT - d.h / 2 + 0.5)));
  return f === 'x-'
    ? { x: a.x - d.w, y, z }
    : f === 'x+'
      ? { x: a.x2, y, z }
      : f === 'z-'
        ? { x, y, z: a.z - d.d }
        : { x, y, z: a.z2 };
}
// The face of box a that touches box o side to side over some shared height, or null.
export function facing(a, o) {
  if (a.y >= o.y2 || o.y >= a.y2) return null;
  const xs = a.x < o.x2 && o.x < a.x2,
    zs = a.z < o.z2 && o.z < a.z2;
  if (zs && a.x2 === o.x) return 'x+';
  if (zs && o.x2 === a.x) return 'x-';
  if (xs && a.z2 === o.z) return 'z+';
  if (xs && o.z2 === a.z) return 'z-';
  return null;
}
// 'grip' when every side stud between b and o slots into a hole on the same course, 'clash' when a side stud presses on anything else, null when no side stud is involved.
export function side(b, o, a = bounds(b), ob = bounds(o)) {
  const f = facing(a, ob);
  if (!f) return null;
  const g = OPPOSITE[f],
    mine = sideFaces(b),
    theirs = sideFaces(o);
  if (!mine.studs.has(f) && !theirs.studs.has(g)) return null;
  const aligned = a.y === ob.y && a.h === ob.h;
  return aligned && (!mine.studs.has(f) || theirs.holes.has(g)) && (!theirs.studs.has(g) || mine.holes.has(f))
    ? 'grip'
    : 'clash';
}
const cell = (x, z) => (x + SIZE / 2) * SIZE + z + SIZE / 2;
// Pieces indexed by the stud cells they cover. Falling is vertical, so the index stays valid as pieces drop.
export function columns(bricks) {
  const index = new Map();
  for (const b of bricks) {
    const a = bounds(b);
    for (let x = a.x; x < a.x2; x++)
      for (let z = a.z; z < a.z2; z++) {
        const k = cell(x, z);
        if (!index.has(k)) index.set(k, []);
        index.get(k).push(b);
      }
  }
  return index;
}
const inside = (v) => v >= -SIZE / 2 && v < SIZE / 2;
export function contacts(b, index) {
  const a = bounds(b),
    below = new Set(),
    above = new Set(),
    beside = new Set();
  for (let x = a.x; x < a.x2; x++)
    for (let z = a.z; z < a.z2; z++)
      for (const o of index.get(cell(x, z)) || []) {
        if (o === b) continue;
        const ob = bounds(o);
        if (ob.y2 === a.y) below.add(o);
        else if (ob.y === a.y2) above.add(o);
      }
  // Side grips live in the ring of cells just outside each face.
  const ring = [];
  for (let z = a.z; z < a.z2; z++) {
    if (inside(a.x - 1)) ring.push(cell(a.x - 1, z));
    if (inside(a.x2)) ring.push(cell(a.x2, z));
  }
  for (let x = a.x; x < a.x2; x++) {
    if (inside(a.z - 1)) ring.push(cell(x, a.z - 1));
    if (inside(a.z2)) ring.push(cell(x, a.z2));
  }
  for (const k of ring) for (const o of index.get(k) || []) if (side(b, o, a) === 'grip') beside.add(o);
  return { below, above, beside };
}
// Every piece that could touch or overlap b: those in its footprint's columns and in the ring of cells just outside it.
export function neighbours(b, index) {
  const a = bounds(b),
    out = new Set(),
    take = (k) => {
      for (const o of index.get(k) || []) if (o !== b) out.add(o);
    };
  for (let x = a.x; x < a.x2; x++) for (let z = a.z; z < a.z2; z++) take(cell(x, z));
  for (let z = a.z; z < a.z2; z++) {
    if (inside(a.x - 1)) take(cell(a.x - 1, z));
    if (inside(a.x2)) take(cell(a.x2, z));
  }
  for (let x = a.x; x < a.x2; x++) {
    if (inside(a.z - 1)) take(cell(x, a.z - 1));
    if (inside(a.z2)) take(cell(x, a.z2));
  }
  return [...out];
}
// Everything that can hold b up: whatever it sits on, what it hangs from if its own studs grip the piece above, and side grips.
export function holders(b, index) {
  const { below, above, beside } = contacts(b, index);
  return [...below, ...(studded(b) ? above : []), ...beside];
}
function held(target, index) {
  const seen = new Set([target]),
    stack = [target];
  while (stack.length) {
    const b = stack.pop();
    if (b.y === 0) return true;
    for (const o of holders(b, index))
      if (!seen.has(o)) {
        seen.add(o);
        stack.push(o);
      }
  }
  return false;
}
export function heldSet(bricks, index) {
  const out = new Set(),
    queue = bricks.filter((b) => b.y === 0);
  queue.forEach((b) => out.add(b));
  while (queue.length) {
    const b = queue.pop();
    const { below, above, beside } = contacts(b, index);
    for (const o of [...above, ...beside])
      if (!out.has(o)) {
        out.add(o);
        queue.push(o);
      }
    for (const o of below)
      if (studded(o) && !out.has(o)) {
        out.add(o);
        queue.push(o);
      }
  }
  return out;
}
// Unions loose pieces into rigid groups. `joined(a,o)` decides which contacts bind two pieces together.
function groups(loose, index, joined) {
  const parent = new Map(loose.map((b) => [b, b])),
    root = (b) => {
      while (parent.get(b) !== b) {
        parent.set(b, parent.get(parent.get(b)));
        b = parent.get(b);
      }
      return b;
    };
  for (const b of loose) {
    const { below, above, beside } = contacts(b, index);
    for (const o of below) if (parent.has(o) && joined(o, b)) parent.set(root(o), root(b));
    for (const o of above) if (parent.has(o) && joined(b, o)) parent.set(root(o), root(b));
    for (const o of beside) if (parent.has(o)) parent.set(root(o), root(b));
  }
  const out = new Map();
  for (const b of loose) {
    const r = root(b);
    if (!out.has(r)) out.set(r, []);
    out.get(r).push(b);
  }
  return [...out.values()];
}
// How far a group can drop before one of its pieces lands on the plate or on a piece outside the group.
function clearance(group, index) {
  const members = new Set(group);
  let drop = Infinity;
  for (const m of group) {
    const a = bounds(m);
    drop = Math.min(drop, a.y);
    for (let x = a.x; x < a.x2; x++)
      for (let z = a.z; z < a.z2; z++)
        for (const o of index.get(cell(x, z)) || []) {
          if (members.has(o)) continue;
          const ob = bounds(o);
          if (ob.y2 <= a.y) drop = Math.min(drop, a.y - ob.y2);
        }
  }
  return drop;
}
// Drops every unheld piece until the whole build is held. Gripped pieces fall as one rigid group, lowest group first.
// If every group is blocked by another falling group, groups in contact fall together for that step.
// Returns the input array untouched when nothing needs to fall.
export function settle(bricks) {
  let index = columns(bricks);
  if (heldSet(bricks, index).size === bricks.length) return { bricks, fallen: 0 };
  const start = new Map(bricks.map((b) => [b.id, b.y])),
    work = bricks.map((b) => ({ ...b }));
  index = columns(work);
  for (;;) {
    const holding = heldSet(work, index);
    if (holding.size === work.length) break;
    const loose = work.filter((b) => !holding.has(b));
    const fall = (list) => {
      let moved = false;
      for (const g of list.sort((a, b) => Math.min(...a.map((m) => m.y)) - Math.min(...b.map((m) => m.y)))) {
        const d = clearance(g, index);
        if (d > 0) {
          g.forEach((m) => (m.y -= d));
          moved = true;
        }
      }
      return moved;
    };
    if (!fall(groups(loose, index, studded))) fall(groups(loose, index, () => true));
  }
  return { bricks: work, fallen: work.filter((b) => b.y !== start.get(b.id)).length };
}
export class Model {
  constructor({ gravity = DEFAULT_GRAVITY } = {}) {
    this.bricks = [];
    this.past = [];
    this.future = [];
    this.name = 'Untitled build';
    this.revision = 0;
    this.fallen = 0;
    this.gravity = gravity;
    this.assemblies = [];
    this.parameters = [];
    this.features = [];
    this.extra = {};
    this.lastAdded = [];
    this.listeners = new Set();
  }
  onChange(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  // Snapshots carry the gravity setting so undo never restores floating pieces into a world where gravity is on.
  snapshot() {
    return {
      name: this.name,
      gravity: this.gravity,
      extra: this.extra,
      assemblies: this.assemblies.map((a) => ({ ...a })),
      parameters: this.parameters.map((p) => ({ ...p })),
      features: this.features.map((f) => ({ ...f, sources: [...f.sources] })),
      bricks: this.bricks.map((b) => ({ ...b })),
    };
  }
  emit() {
    this.revision++;
    for (const fn of this.listeners) fn();
  }
  get undoLabel() {
    return this.past.at(-1)?.label || null;
  }
  get redoLabel() {
    return this.future.at(-1)?.label || null;
  }
  // One edit, atomic: if fn throws the document is restored and nothing is recorded, and an edit that changes nothing leaves
  // history (and any redo) alone. With gravity on, every edit ends by settling, so whatever lost its support falls; `fallen`
  // counts the pieces that moved. Successive edits sharing a `coalesce` key within a moment of each other are one undo step.
  transaction(fn, label = 'Edit', coalesce = null) {
    const old = this.snapshot();
    this.spaceCache = null;
    try {
      fn();
      ({ bricks: this.bricks, fallen: this.fallen } = this.gravity
        ? settle(this.bricks)
        : { bricks: this.bricks, fallen: 0 });
      this.dissolved = 0;
      if (this.fallen && this.features.length) {
        const kept = reconcile(this.bricks, this.features, this.parameters);
        this.dissolved = this.features.length - kept.features.length;
        this.bricks = kept.bricks;
        this.features = kept.features;
      }
      this.prune();
    } catch (err) {
      Object.assign(this, old);
      this.spaceCache = null;
      throw err;
    }
    if (
      old.name === this.name &&
      old.gravity === this.gravity &&
      JSON.stringify(old.bricks) === JSON.stringify(this.bricks) &&
      JSON.stringify(old.assemblies) === JSON.stringify(this.assemblies) &&
      JSON.stringify(old.parameters) === JSON.stringify(this.parameters) &&
      JSON.stringify(old.features) === JSON.stringify(this.features)
    )
      return false;
    const now = performance.now();
    if (!(coalesce && coalesce === this.coalesceKey && now - this.coalesceAt < COALESCE && this.past.length)) {
      this.past.push({ label, state: old });
      if (this.past.length > 80) this.past.shift();
    }
    this.coalesceKey = coalesce;
    this.coalesceAt = now;
    this.future = [];
    this.emit();
    return true;
  }
  // Assemblies with no piece left in them or beneath them go away with their last piece.
  prune() {
    if (!this.assemblies.length) return;
    const live = new Set(),
      byId = new Map(this.assemblies.map((a) => [a.id, a]));
    for (const b of this.bricks)
      for (let a = byId.get(b.assembly); a && !live.has(a.id); a = byId.get(a.parent)) live.add(a.id);
    if (live.size !== this.assemblies.length) this.assemblies = this.assemblies.filter((a) => live.has(a.id));
  }
  // The cell index and held pieces for the build without `ignore`, kept until the next edit so pointer moves can ask cheaply.
  space(ignore = null) {
    const c = this.spaceCache;
    if (c && c.revision === this.revision && c.size === this.bricks.length && c.ignore === ignore) return c;
    const list = ignore ? this.bricks.filter((b) => b.id !== ignore) : this.bricks,
      index = columns(list);
    let holding = null;
    return (this.spaceCache = {
      revision: this.revision,
      size: this.bricks.length,
      ignore,
      index,
      get holding() {
        return (holding ??= heldSet(list, index));
      },
    });
  }
  // Shape, colour, plate bounds and collisions, checked against `others`.
  fits(b, ignore = null, others = this.bricks) {
    if (
      !part(b.part) ||
      !Number.isInteger(b.x) ||
      !Number.isInteger(b.z) ||
      !Number.isInteger(b.y) ||
      !Number.isInteger(b.r) ||
      b.r < 0 ||
      b.r > 3 ||
      !COLORS.some((c) => c[1] === b.color)
    )
      return 'Invalid brick';
    const a = bounds(b);
    if (a.x < -16 || a.z < -16 || a.x2 > 16 || a.z2 > 16 || a.y < 0 || a.y2 > 96) return 'Outside the build plate';
    let clash = false;
    for (const o of others) {
      if (o.id === ignore || o === b) continue;
      const ob = bounds(o);
      if (overlap(a, ob)) return 'Space is occupied';
      clash ||= side(b, o, a, ob) === 'clash';
    }
    return clash ? SIDE_CLASH : null;
  }
  // Fits, and with gravity on is held once placed. `ignore` is the piece being replaced, so a move can't lean on the spot it leaves.
  valid(b, ignore = null) {
    const err = this.fits(b, ignore);
    if (err || !this.gravity) return err;
    const after = this.bricks.filter((o) => o.id !== ignore);
    after.push(b);
    return held(b, columns(after)) ? null : UNHELD;
  }
  add(b) {
    if (this.bricks.length >= LIMIT) return 'The 2,000-piece limit is reached';
    const err = this.valid(b);
    if (err) return err;
    const id = crypto.randomUUID();
    this.transaction(() => this.bricks.push({ ...b, id }), `Place ${fullName(part(b.part))}`);
    this.lastAdded = [id];
    return null;
  }
  // Places a batch atomically. Pieces in the batch may hold each other up.
  addMany(list) {
    return this.batch({ add: list }, `Place ${list.length} pieces`);
  }
  // Works out what a batch would leave behind, or why it can't happen. The batch is judged as a whole against the finished
  // result, so a group can move into the space it is leaving.
  plan({ add = [], update = [], remove = [], parameters = this.parameters, features = this.features }) {
    const gone = new Set(remove),
      patches = new Map(update.map((u) => [u.id, u.patch])),
      byId = new Map(this.bricks.map((b) => [b.id, b]));
    for (const id of patches.keys()) if (!byId.has(id)) return { error: 'Choose a brick first' };
    // Copies can't be edited alone, but an edit that also names their source (select all, then move) just leaves them to regenerate.
    const named = (id) => patches.has(id) || gone.has(id);
    for (const id of [...patches.keys(), ...gone]) {
      const copy = byId.get(id);
      if (!copy?.feature) continue;
      const f = this.features.find((o) => o.id === copy.feature);
      if (!f?.sources.some(named)) return { error: COPY_LOCKED };
      patches.delete(id);
      gone.delete(id);
    }
    const size = this.bricks.reduce((n, b) => n + (gone.has(b.id) ? 0 : 1), 0) + add.length;
    if (add.length && size > LIMIT) return { error: 'The 2,000-piece limit is reached' };
    const after = [],
      changed = [];
    for (const b of this.bricks) {
      if (gone.has(b.id)) continue;
      const patch = patches.get(b.id);
      if (patch) {
        const next = { ...b, ...patch };
        after.push(next);
        changed.push(next);
      } else after.push(b);
    }
    const added = add.map((raw) => ({
      part: raw.part,
      x: raw.x,
      y: raw.y,
      z: raw.z,
      r: raw.r,
      color: raw.color,
      id: crypto.randomUUID(),
    }));
    after.push(...added);
    changed.push(...added);
    // Patterns rebuild from their sources' final state, and every copy is judged like any other changed piece.
    let nextFeatures = features,
      finished = after;
    const touching = parameters !== this.parameters || features !== this.features,
      { values, errors } = resolve(parameters),
      problem = Object.values(errors)[0];
    if (touching && problem) return { error: problem };
    if (features.length || this.features.length) {
      const live = new Map(after.filter((b) => !b.feature).map((b) => [b.id, b]));
      nextFeatures = features
        .map((f) => ({ ...f, sources: f.sources.filter((id) => live.has(id)) }))
        .filter((f) => f.sources.length);
      const old = new Map(this.bricks.filter((b) => b.feature).map((b) => [b.id, b])),
        made = new Map();
      let total = after.filter((b) => !b.feature).length;
      for (const f of nextFeatures) {
        const sources = f.sources.map((id) => live.get(id)),
          { copies, error } = patternCopies(f, sources, values),
          failure = error || (total + copies.length > LIMIT ? 'The 2,000-piece limit is reached' : null);
        if (failure && touching) return { error: failure };
        if (failure) {
          for (const [id, b] of old)
            if (b.feature === f.id) {
              made.set(id, b);
              total++;
            }
          continue;
        }
        total += copies.length;
        for (const c of copies) made.set(c.id, old.has(c.id) ? { ...old.get(c.id), ...c } : c);
      }
      // Copies that still exist keep their place in the list, so regenerating to the same result is byte-identical.
      finished = [];
      for (const b of after) {
        if (!b.feature) finished.push(b);
        else if (made.has(b.id)) {
          finished.push(made.get(b.id));
          made.delete(b.id);
        }
      }
      finished.push(...made.values());
      changed.length = 0;
      const lastChanged = new Set();
      for (const b of finished) {
        const before = b.feature ? old.get(b.id) : byId.get(b.id);
        if (!before || JSON.stringify(before) !== JSON.stringify(b)) lastChanged.add(b);
      }
      changed.push(...lastChanged);
    }
    for (const b of changed) {
      const err = this.fits(b, null, []);
      if (err) return { error: err };
    }
    const index = columns(finished);
    for (const b of changed) {
      const err = this.fits(b, null, neighbours(b, index));
      if (err) return { error: err };
    }
    if (this.gravity && changed.length) {
      const holding = heldSet(finished, index);
      if (!changed.every((b) => holding.has(b))) return { error: UNHELD };
    }
    return { after: finished, added, features: nextFeatures, parameters };
  }
  // A dry run: null if the batch would be accepted, otherwise why not.
  check(ops) {
    return this.plan(ops).error || null;
  }
  batch(ops, label = 'Edit', coalesce = null) {
    const plan = this.plan(ops);
    if (plan.error) return plan.error;
    this.transaction(
      () => {
        this.bricks = plan.after;
        this.features = plan.features;
        this.parameters = plan.parameters;
        if (ops.assemblies) this.assemblies = ops.assemblies;
      },
      label,
      coalesce,
    );
    this.lastAdded = plan.added.map((b) => b.id);
    return null;
  }
  update(id, patch) {
    const b = this.bricks.find((b) => b.id === id);
    if (!b) return 'Choose a brick first';
    if (b.feature) return COPY_LOCKED;
    if (this.features.length) return this.batch({ update: [{ id, patch }] }, describe(b, patch));
    const next = { ...b, ...patch };
    const err = this.valid(next, id);
    if (err) return err;
    this.transaction(() => Object.assign(b, patch), describe(b, patch));
    return null;
  }
  remove(id) {
    const b = this.bricks.find((b) => b.id === id);
    if (!b || b.feature) return;
    if (this.features.length) {
      this.batch({ remove: [id] }, `Delete ${fullName(part(b.part))}`);
      return;
    }
    this.transaction(() => (this.bricks = this.bricks.filter((o) => o.id !== id)), `Delete ${fullName(part(b.part))}`);
  }
  // Turning gravity on drops floating pieces as one undoable step; undo brings back both the setting and the positions.
  setGravity(on) {
    if (on === this.gravity) return;
    this.transaction(() => (this.gravity = on), on ? 'Gravity on' : 'Gravity off');
  }
  undo() {
    if (!this.past.length) return false;
    const { label, state } = this.past.pop();
    this.future.push({ label, state: this.snapshot() });
    Object.assign(this, state);
    this.coalesceKey = null;
    this.fallen = 0;
    this.emit();
    return true;
  }
  redo() {
    if (!this.future.length) return false;
    const { label, state } = this.future.pop();
    this.past.push({ label, state: this.snapshot() });
    Object.assign(this, state);
    this.coalesceKey = null;
    this.fallen = 0;
    this.emit();
    return true;
  }
  replace(data) {
    const clean = validateProject(data, { gravity: this.gravity });
    this.transaction(
      () => Object.assign(this, { assemblies: [], parameters: [], features: [], extra: {} }, clean),
      'Open project',
    );
  }
  // Replaces the parameter list. Everything that depends on it regenerates in one step, or nothing changes.
  setParameters(list, label = 'Change parameters') {
    return this.batch({ parameters: list.map((p) => ({ ...p })) }, label);
  }
  // A linked linear pattern. Its expressions may name parameters; its copies stay derived from the sources until it's dissolved.
  addPattern({ sources, count, x, y, z, name }) {
    for (const id of sources) {
      const b = this.bricks.find((o) => o.id === id);
      if (!b) return 'Choose a brick first';
      if (b.feature) return COPY_LOCKED;
    }
    const f = {
      id: crypto.randomUUID(),
      name: String(name || `Pattern ${this.features.length + 1}`).slice(0, 60),
      sources: [...sources],
      count: String(count),
      x: String(x),
      y: String(y),
      z: String(z),
    };
    return this.batch({ features: [...this.features, f] }, `Add ${f.name}`);
  }
  editPattern(id, patch) {
    const f = this.features.find((o) => o.id === id);
    if (!f) return 'That pattern is gone';
    return this.batch({ features: this.features.map((o) => (o === f ? { ...o, ...patch } : o)) }, `Edit ${f.name}`);
  }
  // Keeps the copies as ordinary pieces and forgets the link.
  dissolvePattern(id) {
    const f = this.features.find((o) => o.id === id);
    if (!f) return 'That pattern is gone';
    this.transaction(() => {
      this.features = this.features.filter((o) => o !== f);
      for (const b of this.bricks) if (b.feature === id) delete b.feature;
    }, `Dissolve ${f.name}`);
    return null;
  }
  // The topmost assembly a piece belongs to, or null.
  rootOf(b) {
    const byId = new Map(this.assemblies.map((a) => [a.id, a]));
    let a = byId.get(b?.assembly) || null;
    while (a?.parent) a = byId.get(a.parent);
    return a;
  }
  // Every piece that moves with this one: its whole top-level assembly, or just itself.
  members(id) {
    const b = this.bricks.find((x) => x.id === id),
      root = this.rootOf(b);
    if (!root) return b ? [id] : [];
    return this.bricks.filter((o) => this.rootOf(o)?.id === root.id).map((o) => o.id);
  }
  // Groups pieces into a new assembly. Pieces already in an assembly bring it along, nested inside the new one.
  group(ids, name = 'Group') {
    const list = this.bricks.filter((b) => ids.includes(b.id));
    if (list.length < 2) return 'Pick at least two pieces to group';
    const roots = new Set(list.map((b) => this.rootOf(b)?.id || null));
    if (roots.size === 1 && !roots.has(null)) return 'These pieces are already one group';
    const id = crypto.randomUUID();
    this.transaction(() => {
      for (const r of roots) {
        const a = this.assemblies.find((a) => a.id === r);
        if (a) a.parent = id;
      }
      for (const b of this.bricks) if (ids.includes(b.id) && !b.assembly) b.assembly = id;
      this.assemblies.push({ id, name: String(name).slice(0, 60) });
    }, `Group ${list.length} pieces`);
    return null;
  }
  // Dissolves one assembly: its pieces go loose and anything nested inside it comes out a level.
  ungroup(id) {
    const a = this.assemblies.find((a) => a.id === id);
    if (!a) return 'That group is gone';
    this.transaction(() => {
      for (const o of this.assemblies)
        if (o.parent === id) {
          if (a.parent) o.parent = a.parent;
          else delete o.parent;
        }
      for (const b of this.bricks)
        if (b.assembly === id) {
          if (a.parent) b.assembly = a.parent;
          else delete b.assembly;
        }
      this.assemblies = this.assemblies.filter((o) => o.id !== id);
    }, `Ungroup ${a.name}`);
    return null;
  }
  // Gravity is a workshop setting, not part of the project, so files never carry it. Files stay at version 1 until they hold
  // something version 1 can't say, so an older studio can still open them. Fields this version doesn't know pass through.
  serialize() {
    const out = {
      format: 'bricklab',
      version: this.assemblies.length || this.parameters.length || this.features.length ? 2 : 1,
      name: this.name,
      bricks: this.bricks.map((b) => ({ ...b })),
    };
    if (this.assemblies.length) out.assemblies = this.assemblies.map((a) => ({ ...a }));
    if (this.parameters.length) out.parameters = this.parameters.map((p) => ({ ...p }));
    if (this.features.length) out.features = this.features.map((f) => ({ ...f, sources: [...f.sources] }));
    return { ...out, ...this.extra };
  }
}
function describe(b, patch) {
  const name = fullName(part(b.part)),
    differs = (k) => k in patch && patch[k] !== b[k];
  if (differs('color')) return `Paint ${name}`;
  if (differs('x') || differs('z')) return `Move ${name}`;
  if (differs('r')) return `Rotate ${name}`;
  if (differs('y')) return `${patch.y > b.y ? 'Raise' : 'Lower'} ${name}`;
  return `Edit ${name}`;
}
// Gravity can put pattern pieces somewhere their pattern wouldn't. Those patterns dissolve, keeping the pieces where they landed; otherwise every later edit would regenerate into a collision.
function reconcile(bricks, features, parameters) {
  const { values } = resolve(parameters),
    byId = new Map(bricks.map((b) => [b.id, b])),
    kept = [],
    gone = new Set();
  for (const f of features) {
    const { copies, error } = patternCopies(f, f.sources.map((id) => byId.get(id)).filter(Boolean), values),
      same =
        error ||
        copies.every((c) => {
          const b = byId.get(c.id);
          return b && b.x === c.x && b.y === c.y && b.z === c.z;
        });
    if (same) kept.push(f);
    else gone.add(f.id);
  }
  if (!gone.size) return { bricks, features };
  return {
    features: kept,
    bricks: bricks.map((b) => {
      if (!gone.has(b.feature)) return b;
      const { feature, ...rest } = b;
      return rest;
    }),
  };
}
const KNOWN = new Set(['format', 'version', 'name', 'bricks', 'assemblies', 'parameters', 'features']);
function validParameters(raw) {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) throw Error('Invalid parameter list');
  for (const p of raw) if (typeof p?.name !== 'string' || typeof p.expr !== 'string') throw Error('Invalid parameter');
  return raw.map((p) => ({ ...p }));
}
function validFeatures(raw, bricks) {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) throw Error('Invalid pattern list');
  const ids = new Set(),
    byId = new Map(bricks.map((b) => [b.id, b]));
  for (const f of raw) {
    if (
      typeof f?.id !== 'string' ||
      ids.has(f.id) ||
      !Array.isArray(f.sources) ||
      !['count', 'x', 'y', 'z'].every((k) => typeof f[k] === 'string')
    )
      throw Error('Invalid pattern');
    ids.add(f.id);
    for (const id of f.sources)
      if (!byId.has(id) || byId.get(id).feature) throw Error('A pattern refers to a source piece that is missing');
    for (const b of bricks)
      if (!b.feature && b.id.startsWith(f.id + '/')) throw Error('A piece has an id that clashes with a pattern');
  }
  for (const b of bricks)
    if (b.feature !== undefined && !ids.has(b.feature)) throw Error('A piece refers to a pattern that is missing');
  return raw.map((f) => ({ ...f, name: String(f.name || 'Pattern').slice(0, 60), sources: [...f.sources] }));
}
function validAssemblies(raw) {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) throw Error('Invalid assembly list');
  const ids = new Set(),
    out = [];
  for (const a of raw) {
    if (typeof a?.id !== 'string' || ids.has(a.id)) throw Error('Invalid or duplicate assembly ID');
    ids.add(a.id);
    out.push({ ...a, name: String(a.name || 'Group').slice(0, 60) });
  }
  const byId = new Map(out.map((a) => [a.id, a]));
  for (const a of out) {
    if (a.parent !== undefined && !byId.has(a.parent)) throw Error('An assembly refers to a parent that is missing');
    const seen = new Set([a.id]);
    for (let p = byId.get(a.parent); p; p = byId.get(p.parent)) {
      if (seen.has(p.id)) throw Error('Assembly parents form a loop');
      seen.add(p.id);
    }
  }
  return out;
}
export function validateProject(data, { gravity = DEFAULT_GRAVITY } = {}) {
  if (
    data?.format !== 'bricklab' ||
    ![1, 2].includes(data.version) ||
    !Array.isArray(data.bricks) ||
    data.bricks.length > LIMIT
  )
    throw Error('This is not a supported Bricklab project');
  const assemblies = validAssemblies(data.assemblies),
    known = new Set(assemblies.map((a) => a.id));
  const m = new Model();
  const ids = new Set();
  for (const raw of data.bricks) {
    if (typeof raw.id !== 'string' || ids.has(raw.id)) throw Error('Invalid or duplicate brick ID');
    if (raw.assembly !== undefined && !known.has(raw.assembly))
      throw Error('A piece refers to an assembly that is missing');
    const b = { ...raw };
    const err = m.fits(b);
    if (err) throw Error(err);
    m.bricks.push(b);
    ids.add(b.id);
  }
  // With gravity on, floating pieces settle onto whatever is below them rather than failing the import.
  const settled = gravity ? settle(m.bricks) : { bricks: m.bricks, fallen: 0 },
    out = { name: String(data.name || 'Untitled build').slice(0, 60), bricks: settled.bricks };
  const parameters = validParameters(data.parameters);
  let features = validFeatures(data.features, out.bricks);
  if (settled.fallen && features.length) {
    const kept = reconcile(out.bricks, features, parameters);
    out.bricks = kept.bricks;
    features = kept.features;
  }
  if (assemblies.length) out.assemblies = assemblies;
  if (parameters.length) out.parameters = parameters;
  if (features.length) out.features = features;
  const extra = Object.fromEntries(Object.entries(data).filter(([k]) => !KNOWN.has(k)));
  if (Object.keys(extra).length) out.extra = extra;
  return out;
}
export function starter(kind = 'blank') {
  const m = new Model();
  m.name = kind === 'blank' ? 'Untitled build' : kind === 'tower' ? 'Colour tower' : 'Sunshine studio';
  const add = (p, x, y, z, c, r = 0) => {
    const b = { id: crypto.randomUUID(), part: p, x, y, z, color: COLORS[c][1], r };
    if (!m.fits(b)) m.bricks.push(b);
  };
  if (kind === 'studio') {
    for (let x = -6; x < 6; x += 4) for (let z = -4; z < 4; z += 4) add('p44', x, 0, z, 5);
    for (let y = 1; y < 13; y += 3) {
      for (let x = -6; x < 6; x += 2) {
        add('b12', x, y, -4, y === 10 ? 2 : 5);
        if (x !== -2 && x !== 0) add('b12', x, y, 3, y === 10 ? 2 : 5);
      }
      for (let z = -3; z < 3; z += 2) {
        add('b12', -6, y, z, 5, 1);
        add('b12', 5, y, z, 5, 1);
      }
    }
    // Dark window panes and a recessed teal door.
    for (let y = 1; y < 10; y += 3) {
      add('b12', -1, y, 2, 2);
      add('b12', -4, y, 2, y === 4 ? 7 : 2);
      add('b12', 2, y, 2, y === 4 ? 7 : 2);
    }
    // Two ceiling layers with staggered joints tie the walls together so the roof has something to hold it.
    for (let x = -6; x < 6; x += 4) for (let z = -4; z < 4; z += 2) add('p24', x, 13, z, 2);
    for (let z = -4; z < 4; z += 4) {
      add('p24', -6, 14, z, 2, 1);
      add('p44', -4, 14, z, 2);
      add('p44', 0, 14, z, 2);
      add('p24', 4, 14, z, 2, 1);
    }
    for (let x = -6; x < 6; x += 2) {
      add('s22', x, 15, -4, 1, 2);
      add('s22', x, 15, 2, 1);
      add('b22', x, 15, -2, 1);
      add('b22', x, 15, 0, 1);
      add('s22', x, 18, -2, 1, 2);
      add('s22', x, 18, 0, 1);
    }
    for (let z = 4; z < 13; z += 2) {
      add('t22', -1, 0, z, 8);
    }
    add('b22', 3, 21, -2, 5);
    add('p22', 3, 24, -2, 7);
    for (let y = 0; y < 12; y += 3) add('r11', 9, y, -2, 9);
    for (let x = 7; x <= 9; x += 2) for (let z = -3; z <= -1; z += 2) add('r22', x, 12, z, 4);
    add('r22', 8, 15, -2, 4);
    add('p22', -10, 0, 5, 9);
    add('r11', -10, 1, 5, 4);
    add('p22', -10, 4, 5, 0);
    add('p22', 9, 0, 7, 9);
    add('r11', 9, 1, 7, 4);
    add('p22', 9, 4, 7, 1);
  } else if (kind === 'tower') {
    for (let y = 0; y < 36; y += 3) {
      for (let x = -3; x < 3; x += 2)
        for (let z = -3; z < 3; z += 2)
          if (x === -3 || x === 1 || z === -3 || z === 1) add('b22', x, y, z, (y / 3) % 6);
    } // A plate cap closes the hollow shaft so the centre slope has something to rest on.
    add('p44', -3, 36, -3, 1);
    add('p24', -3, 36, 1, 1);
    add('p24', 1, 36, -3, 1, 1);
    add('p22', 1, 36, 1, 1);
    for (let x = -3; x < 3; x += 2) for (let z = -3; z < 3; z += 2) add('s22', x, 37, z, 1);
  }
  return m.serialize();
}
