import { resolve, patternCopies } from './params.js';
// Domain model: integer stud coordinates; one plate is the vertical unit. A stud pitch is 8 mm and a plate 3.2 mm, so in
// world units (one stud) a plate is .4.
export const UNIT = 0.4,
  LIMIT = 4000,
  SIZE = 32;
// The space pieces stand in: from LOW up to HIGH studs along x and along z, and CEILING plates high.
export const LOW = -SIZE / 2,
  HIGH = SIZE / 2,
  CEILING = 96;
// What everyone says who has to refuse a piece because the build is full.
export const LIMIT_REACHED = `The ${LIMIT.toLocaleString('en-US')}-piece limit is reached`;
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
// The number of a stud cell. It is one of its own for every cell from -128 up to 127, which is room for a space of 128
// studs and what lies round it, however large the plate is.
const ROOM = 256;
export const cell = (x, z) => (x + ROOM / 2) * ROOM + z + ROOM / 2;
// Pieces indexed by the stud cells they cover. Falling is vertical, so the index stays valid as pieces drop. `look` is
// shown the bounds of each piece on the way, for a caller that would otherwise go through them all again.
export function columns(bricks, look = null) {
  const index = new Map();
  for (const b of bricks) {
    const a = bounds(b);
    look?.(a);
    putIn(index, b, a);
  }
  return index;
}
function putIn(index, b, a = bounds(b)) {
  for (let x = a.x; x < a.x2; x++)
    for (let z = a.z; z < a.z2; z++) {
      const k = cell(x, z);
      if (!index.has(k)) index.set(k, []);
      index.get(k).push(b);
    }
}
// The cells of an index that change when the pieces in `gone` are taken out of it and those in `come` put in, each with
// the pieces it then has. `index` itself is not written to, nor is any list in it.
function changedCells(index, gone, come) {
  const own = new Map(),
    each = (b, change) => {
      const a = bounds(b);
      for (let x = a.x; x < a.x2; x++)
        for (let z = a.z; z < a.z2; z++) {
          const k = cell(x, z);
          if (!own.has(k)) own.set(k, [...(index.get(k) || [])]);
          change(own.get(k));
        }
    };
  for (const b of gone) each(b, (list) => list.splice(list.indexOf(b), 1));
  for (const b of come) each(b, (list) => list.push(b));
  return own;
}
// That index with those changes in it, for as long as `index` stays as it is.
function exchanged(index, gone, come) {
  const own = changedCells(index, gone, come);
  return { get: (k) => own.get(k) || index.get(k) };
}
const inside = (v) => v >= LOW && v < HIGH;
// Whether a piece begins beyond the edge of the plate. No edit and no file puts one there.
const beyond = ({ x, z }) => !(inside(x) && inside(z));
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
  return holdersAmong(b, contacts(b, index));
}
const holdersAmong = (b, { below, above, beside }) => [...below, ...(studded(b) ? above : []), ...beside];
// And everything a piece holds, from the same look-up: whatever sits on it, side grips, and what hangs from it by studs of
// its own.
const heldBy = ({ below, above, beside }) => [...above, ...beside, ...[...below].filter(studded)];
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
// Finds out which pieces are held, one by one, in the build that `index` is of. A piece is held when a chain of holders
// leads from it to the plate, or to a piece `sure` knows to be held.
//
// held(b) follows the holders of b, what it sits on first, then what it hangs from, then side grips, and goes on from
// each in the same way. In a tower that is straight down. No piece is looked up twice, whatever number of searches come
// by it, because each search settles every piece it meets. `open` are the ones it has met and not settled. From each of
// them a chain of holders leads to the piece the search has got to, so once that one is held, all of them are. A piece
// whose holders have all been followed in vain is loose, unless they led back to one met before it: `low` is how far back
// in `open` they led. Then the two hold each other, and it is settled when the earlier one is.
function seeker(index, sure = () => false) {
  const links = new Map(),
    standing = new Set(),
    loose = new Set(),
    near = (b) => {
      if (!links.has(b)) links.set(b, contacts(b, index));
      return links.get(b);
    },
    known = (b) => b.y === 0 || standing.has(b) || sure(b);
  function held(b) {
    if (known(b)) return true;
    if (loose.has(b)) return false;
    const open = [],
      met = new Map(),
      path = [],
      meet = (o) => {
        met.set(o, open.length);
        path.push({ at: open.length, low: open.length, holders: holdersAmong(o, near(o)), next: 0 });
        open.push(o);
      };
    meet(b);
    while (path.length) {
      const here = path.at(-1);
      if (here.next === here.holders.length) {
        path.pop();
        if (here.low === here.at) for (const o of open.splice(here.at)) loose.add(o);
        else path.at(-1).low = Math.min(path.at(-1).low, here.low);
        continue;
      }
      const o = here.holders[here.next++];
      if (known(o)) {
        for (const p of open) standing.add(p);
        return true;
      }
      if (loose.has(o)) continue;
      if (met.has(o)) here.low = Math.min(here.low, met.get(o));
      else meet(o);
    }
    return false;
  }
  return {
    held,
    loose,
    near,
    get asked() {
      return links.size;
    },
  };
}
// The same question about one piece only, as it is asked with every move of the pointer. With nothing to remember for other
// pieces, it can go on from the lowest piece met so far each time. So it goes down before it goes sideways, and goes
// sideways low down, where the plate is near, before it goes up again.
function carried(b, index, sure = () => false) {
  const met = new Set([b]),
    waiting = new Map([[b.y, [b]]]);
  let asked = 0;
  while (waiting.size) {
    const y = Math.min(...waiting.keys()),
      here = waiting.get(y).pop();
    if (!waiting.get(y).length) waiting.delete(y);
    if (y === 0 || sure(here)) return { held: true, asked };
    asked++;
    for (const o of holdersAmong(here, contacts(here, index))) {
      if (met.has(o)) continue;
      met.add(o);
      if (waiting.has(o.y)) waiting.get(o.y).push(o);
      else waiting.set(o.y, [o]);
    }
  }
  return { held: false, asked };
}
// The pieces an edit leaves without support in a build that was wholly held before it. `taken` are the pieces that no
// longer stand where they stood, because they were removed, moved, turned or made another part. `put` are the pieces
// that stand somewhere new. `bricks` is the build after the edit and `index` its cell index.
//
// Whether one piece holds another depends only on the part each is, where it stands and how it is turned. So a piece
// that was there before and still is can only have come loose if a taken piece held it, or if one that holds it has come
// loose. The put pieces and what the taken ones held are asked first, and whatever is found loose puts in question what
// it holds in its turn. A piece that is never asked is held by the chain of pieces that held it before. This is the set
// heldSet() leaves out, found without walking what the edit did not touch.
//
// `only` is for a dry run: the pieces the edit is refused for if they are loose. Then just those are asked, and what else
// comes loose is left open.
export function loosened({ taken, put }, bricks, index, only = null) {
  const fresh = new Set(put),
    // When nothing was taken, everything that was there is held, so a put piece need only find one of those.
    search = seeker(index, taken.length ? undefined : (b) => !fresh.has(b)),
    // It takes a look at the place of every taken piece to tell what it held. When that comes to more than a quarter of
    // the pieces that stayed, all of those are asked instead, so that no edit costs much more than a walk of the build.
    many = 4 * taken.length > bricks.length - put.length + 4;
  for (const b of only || put) search.held(b);
  if (only) return { loose: search.loose, asked: search.asked };
  if (many) for (const b of bricks) search.held(b);
  else for (const b of taken) for (const o of heldBy(contacts(b, index))) search.held(o);
  // The set grows while it is gone through, and the ones that join it have their turn.
  for (const b of search.loose) for (const o of heldBy(search.near(b))) search.held(o);
  return { loose: search.loose, near: search.near, index, asked: search.asked + (many ? 0 : taken.length) };
}
// Whether one piece holds another depends on nothing but the part each is, where it stands and how it is turned.
const sameSpot = (a, b) => a.part === b.part && a.x === b.x && a.y === b.y && a.z === b.z && a.r === b.r;
// Whether every piece of `before` is still in its place in `after`: the same object, or another that stands exactly
// where it stood and is frozen, so it will go on standing there. `after` may go on past the end of `before`.
function stays(before, after) {
  if (after.length < before.length) return false;
  for (let i = 0; i < before.length; i++)
    if (before[i] !== after[i] && !(Object.isFrozen(after[i]) && sameSpot(before[i], after[i]))) return false;
  return true;
}
// The pieces to take out of one list and to put in it to have those of the other. The two are mostly alike at both ends,
// and what is the same there is passed over.
function difference(from, to) {
  const short = Math.min(from.length, to.length);
  let start = 0,
    end = 0;
  while (start < short && from[start] === to[start]) start++;
  while (end < short - start && from.at(-1 - end) === to.at(-1 - end)) end++;
  const gone = new Set(from.slice(start, from.length - end)),
    come = to.slice(start, to.length - end).filter((b) => !gone.delete(b));
  return { gone: [...gone], come };
}
// Which of those an edit takes from their places, and which it puts in new ones. A piece that was painted or put in a
// group is another object in the same place, so it is neither. No two pieces of the list before have the same id.
function moves({ gone, come }) {
  const taken = new Map(gone.map((b) => [b.id, b])),
    put = come.filter((b) => {
      const was = taken.get(b.id);
      return !(was && sameSpot(was, b) && taken.delete(b.id));
    });
  return { taken: [...taken.values()], put };
}
// Unions loose pieces into rigid groups. `near(b)` is what touches a piece, and `joined(a,o)` decides which contacts bind
// two pieces together.
function groups(loose, near, joined) {
  const parent = new Map(loose.map((b) => [b, b])),
    root = (b) => {
      while (parent.get(b) !== b) {
        parent.set(b, parent.get(parent.get(b)));
        b = parent.get(b);
      }
      return b;
    };
  for (const b of loose) {
    const { below, above, beside } = near(b);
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
// Drops the pieces in `loose` until every one of them is held, in a build where every other piece is held already.
// Gripped pieces fall as one rigid group, lowest group first. If every group is blocked by another falling group, groups
// in contact fall together for that step. The other pieces do not move, and a landing takes no support away, so they
// stay held: only the loose ones are copied, and after each step only those still falling are asked again. Pieces that
// grip each other hold each other, so all of a rigid group is held as soon as one of it is, and only its lowest piece is
// asked. A piece that falls comes back as a new object, and one that does not is the object it was. `near`, if the
// pieces were looked up before, is what touches each of them where it stands.
//
// `lopsided` is for a list with a piece beyond the plate's edge in it. Such a piece holds the one it grips on the edge and
// is not held by it, so it matters which of the two is asked, and the whole list is walked after each step instead.
function dropped(bricks, loose, index, near = null, lopsided = false) {
  const from = bricks.filter((b) => loose.has(b)),
    to = from.map((b) => ({ ...b })),
    copy = new Map(from.map((b, i) => [b, to[i]])),
    cells = exchanged(index, from, to),
    fall = (list) => {
      let moved = false;
      for (const g of list.sort((a, b) => Math.min(...a.map((m) => m.y)) - Math.min(...b.map((m) => m.y)))) {
        const d = clearance(g, cells);
        if (d > 0) {
          g.forEach((m) => (m.y -= d));
          moved = true;
        }
      }
      return moved;
    };
  let falling = to,
    asked = 0,
    grouped = near
      ? (joined) => groups(from, near, joined).map((g) => g.map((b) => copy.get(b)))
      : (joined) => groups(to, (b) => contacts(b, cells), joined);
  while (falling.length) {
    const rigid = grouped(studded);
    if (!fall(rigid)) fall(grouped(() => true));
    const air = new Set(falling),
      search = seeker(cells, (b) => !air.has(b));
    if (lopsided) {
      const holding = heldSet([...bricks.filter((b) => !loose.has(b)), ...to], cells);
      falling = falling.filter((b) => !holding.has(b));
    } else {
      for (const g of rigid)
        if (search.held(g.reduce((low, b) => (b.y < low.y ? b : low)))) for (const b of g) air.delete(b);
      falling = falling.filter((b) => air.has(b));
    }
    asked += search.asked;
    grouped = (joined) => groups(falling, search.near, joined);
  }
  let i = 0;
  return {
    asked,
    bricks: bricks.map((b) => {
      if (!loose.has(b)) return b;
      const now = to[i++];
      return now.y === b.y ? b : Object.freeze(now);
    }),
  };
}
// How many pieces of a list fell. They go by their ids, so of two that share one the later in the list speaks for both.
function fell(before, after) {
  const start = new Map(before.map((b) => [b.id, b.y]));
  return after.filter((b) => b.y !== start.get(b.id)).length;
}
// Lets everything that nothing holds fall until the whole build is held, and says how many pieces that moved. Returns the
// input array untouched when nothing needs to fall.
export function settle(bricks) {
  const index = columns(bricks),
    holding = heldSet(bricks, index);
  if (holding.size === bricks.length) return { bricks, fallen: 0 };
  const loose = new Set(bricks.filter((b) => !holding.has(b))),
    down = dropped(bricks, loose, index, null, bricks.some(beyond)).bricks;
  return { bricks: down, fallen: fell(bricks, down) };
}
// A piece, a group, a parameter and a pattern are values. Once one is in the document its object never changes: an edit
// puts a new object in its place, and what the edit did not touch stays the object it was. Everything the model makes
// is frozen, so that holds whoever is holding it.
// `b` with `patch` laid over it: `b` itself when that leaves exactly what is already there, a new object otherwise.
function patched(b, patch) {
  const same = Object.keys(patch).every((k) => Object.hasOwn(b, k) && Object.is(b[k], patch[k]));
  return same ? b : deepFrozen({ ...b, ...patch });
}
// `o` without one of its fields.
function without(o, key) {
  const { [key]: gone, ...rest } = o;
  return Object.freeze(rest);
}
// A pattern holds a list, and a field this version does not know can hold anything, lists and objects inside each other
// included. What is known to be frozen all the way down is in here, so it is looked at once and not at every edit.
const FROZEN = new WeakSet();
// A list or an object that somebody may still be able to write to. A file holds no other kind of value with something in
// it, and one that a caller put there (a date, a function) is taken as it is and not looked into.
const writable = (v) => (Array.isArray(v) || plainObject(v)) && !FROZEN.has(v);
// Freezes `o`, which the model has just made, all the way down: a list or an object inside it that somebody can still
// write to is replaced by a frozen copy. Each is copied once, one after the other, because a file can hold them nested
// deeper than a function can call itself.
function deepFrozen(o) {
  const copies = new Map([[o, o]]);
  // Copying what is inside adds to the map, so this goes on until there is nothing further in.
  for (const c of copies.values()) {
    for (const key of Object.keys(c)) {
      const v = c[key];
      if (!writable(v)) continue;
      if (!copies.has(v)) copies.set(v, Array.isArray(v) ? [...v] : { ...v });
      c[key] = copies.get(v);
    }
    FROZEN.add(Object.freeze(c));
  }
  return o;
}
// What can be kept for later as it is: `o` itself when nothing can write to it or to anything in it, and a copy like
// that when somebody still can.
function kept(o) {
  if (FROZEN.has(o)) return o;
  if (!Object.isFrozen(o)) return deepFrozen({ ...o });
  for (const key in o) if (writable(o[key])) return deepFrozen({ ...o });
  if (writable(o)) FROZEN.add(o);
  return o;
}
// Whether two entries of a list would read the same in a file, which is how the model has always told an edit from no
// edit. The same object is the same entry. Two different objects are compared field by field: with the same keys in the
// same order they read the same when every field holds the very same value, and differ when one holds another text,
// number a file can hold or boolean. Anything else (a key only one has, two nested values, undefined) is left to JSON,
// which decided before.
// JSON cannot write every value: a list nested tens of thousands deep, which a file can hold, is too much for it. Two
// such entries count as different, so an edit that changed the document is never cut short before its step is recorded.
const plainValue = (v) =>
  typeof v === 'string' || typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v));
const plainObject = (o) =>
  typeof o === 'object' &&
  o !== null &&
  Object.getPrototypeOf(o) === Object.prototype &&
  typeof o.toJSON !== 'function';
function same(a, b) {
  if (a === b) return true;
  if (plainObject(a) && plainObject(b)) {
    const keys = Object.keys(a),
      others = Object.keys(b);
    if (keys.length === others.length) {
      let i = 0;
      while (i < keys.length && keys[i] === others[i] && a[keys[i]] === b[keys[i]]) i++;
      if (i === keys.length) return true;
      if (keys[i] === others[i] && plainValue(a[keys[i]]) && plainValue(b[keys[i]])) return false;
    }
  }
  try {
    return JSON.stringify([a]) === JSON.stringify([b]);
  } catch {
    return false;
  }
}
// Two lists read the same when they are as long as each other and every entry reads the same as the one in its place,
// so the same entries in another order are a change. An edit that touched nothing is found by comparing references.
function sameAll(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (!same(a[i], b[i])) return false;
  return true;
}
// The lists of pieces, as snapshots hold them, of builds that were known to be wholly held when the snapshot was taken.
const RESTED = new WeakSet();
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
    // Which build is on the plate: an object that belongs to whoever opened the build. It is carried as it is, never
    // looked into and never written to, and it is no part of the document.
    this.build = {};
    this.lastAdded = [];
    this.listeners = new Set();
    this.idIndex = null;
    // How many functions given to transaction() are running: one inside another when an edit makes an edit.
    this.editing = 0;
    // How many times an edit, or the dry run of one, has walked the support of the whole build.
    this.supportPasses = 0;
    // How many pieces edits and dry runs have looked up, each to see what holds it or what it holds. A walk of the whole
    // build counts every piece of it once.
    this.supportAsked = 0;
    // A list of frozen pieces known to be wholly held, or null. It is never the live list and never written to, so it
    // goes on being true of those pieces whatever happens to the document. An empty build is wholly held.
    this.resting = [];
    // The list of pieces of the last snapshot. Every piece in it is frozen, and it is never written to.
    this.seen = [];
    // The cell index of a build that was at rest, the list it is of and how many pieces of that lie beyond the plate, or
    // null. restingCells() looks after it.
    this.cellIndex = null;
  }
  onChange(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  // Snapshots carry the gravity setting so undo never restores floating pieces into a world where gravity is on, and which
  // build is on the plate, so undoing an opening brings back the build and which one it is together.
  // A snapshot copies the four lists and shares what is in them, which nothing can write to: what the model makes is
  // frozen. So the steps kept for undo hold one object for each piece an edit did not touch, however many steps there
  // are. A piece, group, parameter or pattern that a caller put in a list itself and can still write to is copied, as
  // every one of them was before, so writing to it later changes neither a step kept for undo nor what a failed edit
  // goes back to. The same goes for the fields this version does not know, which anybody can write to. A piece that is
  // the one in its place in the last snapshot was frozen then and is not asked again, so only the pieces that changed
  // since are asked.
  snapshot() {
    const bricks = [...this.bricks],
      seen = this.seen;
    for (let i = 0; i < bricks.length; i++) if (bricks[i] !== seen[i]) bricks[i] = kept(bricks[i]);
    this.seen = bricks;
    if (this.rests()) RESTED.add(bricks);
    return {
      build: this.build,
      name: this.name,
      gravity: this.gravity,
      extra: kept(this.extra),
      assemblies: this.assemblies.map(kept),
      parameters: this.parameters.map(kept),
      features: this.features.map(kept),
      bricks,
    };
  }
  // Puts a snapshot back, and with it what was known about its pieces being held. The model adds to its list of pieces
  // and replaces entries of it in place, and so may a function given to transaction() with any of the four lists and the
  // fields this version does not know, so it takes copies and the snapshot's own stay as they were taken.
  restore(state) {
    Object.assign(this, state);
    this.extra = { ...state.extra };
    this.bricks = [...state.bricks];
    this.assemblies = [...state.assemblies];
    this.parameters = [...state.parameters];
    this.features = [...state.features];
    this.resting = RESTED.has(state.bricks) ? state.bricks : null;
    this.seen = state.bricks;
  }
  // Tells everyone who listens that something changed. `before` is the snapshot taken before the change. When the change
  // put another build on the plate, each of them is handed that snapshot, the build that was left, and serialize() writes
  // it as a document. The history holds the same snapshot, so nobody can write to it from then on.
  emit(before = this) {
    this.revision++;
    const left = before.build === this.build ? undefined : Object.freeze(before);
    if (left) for (const list of [left.bricks, left.assemblies, left.parameters, left.features]) Object.freeze(list);
    for (const fn of this.listeners) fn(left);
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
  //
  // Settling walks the support of the whole build, and an edit of a build known to rest does without it. If every piece
  // was held before the edit, and after it each of them is still in its place (the same object, or a new one that is the
  // same part, stands in the same spot and is turned the same way), then each is held by the same chain of pieces as
  // before. So painting and grouping cost nothing here. An edit that takes pieces from their places, or puts some in new
  // ones, finds out beforehand what that leaves without support and hands it over as `found`, which is what loosened()
  // said of that edit. Only those pieces fall, and nothing is worked out a second time.
  //
  // What a caller's own function does is not known beforehand. After one, after gravity is switched on, and at the first
  // edit after pieces were put in place from outside, the whole build is settled. supportPasses counts those walks.
  transaction(fn, label = 'Edit', coalesce = null, found = null) {
    const old = this.snapshot();
    this.spaceCache = null;
    this.idIndex = null;
    try {
      this.editing++;
      try {
        fn();
      } finally {
        this.editing--;
      }
      // The build is known to rest when it is the list last seen to (nothing moved, or whoever added pieces checked
      // them and said so), or when it rested before and every piece is still in its place.
      const rested =
        old.gravity &&
        this.gravity &&
        (this.rests() ||
          (RESTED.has(old.bricks) && this.bricks.length === old.bricks.length && stays(old.bricks, this.bricks)));
      let fallen = 0;
      if (this.gravity && !rested) {
        if (!found) {
          this.supportPasses++;
          this.supportAsked += this.bricks.length;
          ({ bricks: this.bricks, fallen } = settle(this.bricks));
        } else if (found.loose.size) {
          const { bricks, asked } = dropped(this.bricks, found.loose, found.index, found.near);
          this.supportAsked += asked;
          // Whatever fell is another object. Only a patch that gave a piece the id of another one needs the ids looked at.
          fallen = this.byId().twins ? fell(this.bricks, bricks) : bricks.filter((b, i) => b !== this.bricks[i]).length;
          this.bricks = bricks;
        }
      }
      this.fallen = fallen;
      this.dissolved = 0;
      if (this.fallen && this.features.length) {
        const kept = reconcile(this.bricks, this.features, this.parameters);
        this.dissolved = this.features.length - kept.features.length;
        this.bricks = kept.bricks;
        this.features = kept.features;
      }
      this.prune();
      // After a settle every piece is held. That is worth remembering only if none of them can be moved in place.
      if (!this.gravity) this.resting = this.cellIndex = null;
      else if (!this.rests())
        this.resting = rested || found || this.bricks.every(Object.isFrozen) ? [...this.bricks] : null;
    } catch (err) {
      this.restore(old);
      this.spaceCache = null;
      throw err;
    }
    if (
      old.build === this.build &&
      old.name === this.name &&
      old.gravity === this.gravity &&
      sameAll(old.bricks, this.bricks) &&
      sameAll(old.assemblies, this.assemblies) &&
      sameAll(old.parameters, this.parameters) &&
      sameAll(old.features, this.features) &&
      same(old.extra, this.extra)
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
    this.emit(old);
    return true;
  }
  // Whether the build as it stands is known to be wholly held: entry for entry, it is the list last seen to be.
  rests() {
    const known = this.resting;
    if (!known || known.length !== this.bricks.length) return false;
    for (let i = 0; i < known.length; i++) if (known[i] !== this.bricks[i]) return false;
    return true;
  }
  // The cell index of a build in which what an edit leaves without support can be found near the edit, by loosened(): one
  // with gravity on that is known to rest. It is null for any other, and then the whole build has to be walked. So it is
  // for two builds only a caller can make. Two pieces of one id (`twins`) cannot be told apart by it, and a piece beyond
  // the plate can hold one that does not know of it, because contacts() looks no further than the edge.
  //
  // To make the index again takes longer than all the rest of a removal. So it is kept, and what has changed in the list
  // since it was last asked for is changed in it, whether that was one edit, an undo or several of either.
  restingCells() {
    if (!this.gravity || !this.rests() || this.byId().twins) return null;
    const list = this.resting,
      kept = this.cellIndex || { list: [], map: new Map(), beyond: 0 };
    if (kept.list !== list) {
      const { gone, come } = difference(kept.list, list);
      if (gone.length + come.length >= list.length) {
        let over = 0;
        const map = columns(list, (a) => (over += beyond(a)));
        this.cellIndex = { list, map, beyond: over };
      } else {
        // Everything is worked out before anything is written, so that an error cannot leave the index half changed.
        const cells = changedCells(kept.map, gone, come),
          more = come.filter(beyond).length - gone.filter(beyond).length;
        for (const [k, own] of cells)
          if (own.length) kept.map.set(k, own);
          else kept.map.delete(k);
        kept.beyond += more;
        kept.list = list;
      }
    }
    return this.cellIndex.beyond ? null : this.cellIndex.map;
  }
  // What an edit of a build at rest leaves without support, found before the edit is made. A dry run says in `only` which
  // pieces it needs to know that of.
  judge(edit, bricks, index, only = null) {
    const found = loosened(edit, bricks, index, only);
    this.supportAsked += found.asked;
    return found;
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
  // Pieces by id, so that finding one does not walk the list. The index is built the first time it is asked for. add,
  // update and remove keep it in step with what they do; every other edit drops it, and it is built again when next
  // asked for. While a function given to transaction() runs it may put any piece in place of another, so an index built
  // then answers that one question and is not kept. A list put in place from outside, or one that grew or shrank there,
  // is told by being another list or another length. What cannot be told is an entry overwritten in place outside any
  // edit, or an id written onto a piece that a caller made and can still write to. Nothing in the studio does either.
  // Ids are unique in every document the model makes. If a caller has given two pieces one id (`twins`), the first in
  // the list answers to it here and the last one in plan(), as when both were walks. A piece left without an id counts as
  // such a pair, because it cannot be told by it either.
  tracked() {
    const c = this.idIndex;
    return c && c.list === this.bricks && c.size === this.bricks.length ? c : null;
  }
  byId() {
    let c = this.tracked();
    if (!c) {
      const map = new Map();
      for (const b of this.bricks) map.set(b.id, b);
      const twins = map.size !== this.bricks.length || map.has(undefined);
      c = { list: this.bricks, size: this.bricks.length, map, twins };
      if (!this.editing) this.idIndex = c;
    }
    return c;
  }
  // The piece with this id, or undefined.
  piece(id) {
    const c = this.byId();
    return c.twins ? this.bricks.find((b) => b.id === id) : c.map.get(id);
  }
  // Called inside an edit once `index` says what the list now holds: it stays the index.
  follow(index) {
    index.list = this.bricks;
    index.size = this.bricks.length;
    this.idIndex = index;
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
    if (a.x < LOW || a.z < LOW || a.x2 > HIGH || a.z2 > HIGH || a.y < 0 || a.y2 > CEILING)
      return 'Outside the build plate';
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
    // The plate holds whatever stands on it, so there is nothing to look up.
    if (b.y === 0) return null;
    const aside = this.bricks.filter((o) => o.id === ignore),
      rests = this.rests();
    // In a build known to rest, a piece standing exactly where the one stepping aside stood is held as that one was. And
    // a piece that joins it takes no support away, so it is held as soon as any piece holds it.
    if (rests && aside.length === 1 && sameSpot(aside[0], b)) return null;
    const cells = this.restingCells(),
      index = cells ? exchanged(cells, aside, []) : columns(this.bricks.filter((o) => o.id !== ignore)),
      { held, asked } = carried(b, index, rests && !aside.length ? (o) => o !== b : undefined);
    this.supportAsked += asked;
    return held ? null : UNHELD;
  }
  add(b) {
    if (this.bricks.length >= LIMIT) return LIMIT_REACHED;
    const err = this.valid(b);
    if (err) return err;
    const id = crypto.randomUUID(),
      piece = deepFrozen({ ...b, id }),
      index = this.tracked(),
      // valid() has just found the piece held, so a build that rested still does with the piece in it.
      rested = this.gravity && this.rests();
    this.transaction(
      () => {
        this.bricks.push(piece);
        if (index) {
          index.map.set(id, piece);
          this.follow(index);
        }
        if (rested) this.resting = [...this.bricks];
      },
      `Place ${fullName(part(b.part))}`,
    );
    this.lastAdded = [id];
    return null;
  }
  // Places a batch atomically. Pieces in the batch may hold each other up.
  addMany(list) {
    return this.batch({ add: list }, `Place ${list.length} pieces`);
  }
  // Works out what a batch would leave behind, or why it can't happen. The batch is judged as a whole against the finished
  // result, so a group can move into the space it is leaving. A dry run (`dry`) only needs to know whether it can happen, so
  // it does not find out what would fall.
  plan({ add = [], update = [], remove = [], parameters = this.parameters, features = this.features }, dry = false) {
    const gone = new Set(remove),
      patches = new Map(update.map((u) => [u.id, u.patch])),
      byId = this.byId().map;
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
    if (add.length && size > LIMIT) return { error: LIMIT_REACHED };
    const after = [],
      changed = [];
    for (const b of this.bricks) {
      if (gone.has(b.id)) continue;
      const patch = patches.get(b.id);
      if (patch) {
        const next = patched(b, patch);
        after.push(next);
        changed.push(next);
      } else after.push(b);
    }
    const added = add.map((raw) =>
      Object.freeze({
        part: raw.part,
        x: raw.x,
        y: raw.y,
        z: raw.z,
        r: raw.r,
        color: raw.color,
        id: crypto.randomUUID(),
      }),
    );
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
      // A pattern that keeps all its sources and is already the document's own stays the object it is.
      nextFeatures = features
        .map((f) => {
          const sources = f.sources.filter((id) => live.has(id));
          return sources.length === f.sources.length && Object.isFrozen(f) && Object.isFrozen(f.sources)
            ? f
            : deepFrozen({ ...f, sources });
        })
        .filter((f) => f.sources.length);
      const old = new Map(this.bricks.filter((b) => b.feature).map((b) => [b.id, b])),
        made = new Map();
      let total = after.filter((b) => !b.feature).length;
      for (const f of nextFeatures) {
        const sources = f.sources.map((id) => live.get(id)),
          { copies, error } = patternCopies(f, sources, values),
          failure = error || (total + copies.length > LIMIT ? LIMIT_REACHED : null);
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
        for (const c of copies) made.set(c.id, old.has(c.id) ? patched(old.get(c.id), c) : Object.freeze(c));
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
        if (!before || !same(before, b)) lastChanged.add(b);
      }
      changed.push(...lastChanged);
    }
    for (const b of changed) {
      const err = this.fits(b, null, []);
      if (err) return { error: err };
    }
    const cells = this.restingCells(),
      edit = cells && difference(this.bricks, finished),
      index =
        edit && edit.gone.length + edit.come.length < finished.length
          ? exchanged(cells, edit.gone, edit.come)
          : columns(finished);
    for (const b of changed) {
      const err = this.fits(b, null, neighbours(b, index));
      if (err) return { error: err };
    }
    // `found` is what the edit will leave without support, where that can be told without walking the build. Where it
    // cannot, `rests` says whether the walk found the finished build wholly held, so that the edit need not settle it.
    let found = null,
      rests = false;
    if (cells) found = this.judge(moves(edit), finished, index, dry ? changed : null);
    else if (this.gravity && this.rests() && stays(this.bricks, finished))
      // Every piece that was there is held as it was. Only the pieces after them in the list are in question.
      found = this.judge({ taken: [], put: finished.slice(this.bricks.length) }, finished, index);
    else if (this.gravity && changed.length) {
      this.supportPasses++;
      this.supportAsked += finished.length;
      const holding = heldSet(finished, index);
      if (!changed.every((b) => holding.has(b))) return { error: UNHELD };
      rests = holding.size === finished.length && finished.every(Object.isFrozen);
    }
    if (found && changed.some((b) => found.loose.has(b))) return { error: UNHELD };
    return { after: finished, added, features: nextFeatures, parameters, rests, found };
  }
  // A dry run: null if the batch would be accepted, otherwise why not.
  check(ops) {
    return this.plan(ops, true).error || null;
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
        if (plan.rests) this.resting = [...this.bricks];
      },
      label,
      coalesce,
      plan.found,
    );
    // Lists a caller hands in are taken as they are, and from here on what is in them belongs to the document.
    if (ops.parameters) this.parameters.forEach(Object.freeze);
    if (ops.assemblies) this.assemblies.forEach(Object.freeze);
    this.lastAdded = plan.added.map((b) => b.id);
    return null;
  }
  update(id, patch) {
    const b = this.piece(id);
    if (!b) return 'Choose a brick first';
    if (b.feature) return COPY_LOCKED;
    if (this.features.length) return this.batch({ update: [{ id, patch }] }, describe(b, patch));
    const next = patched(b, patch),
      cells = sameSpot(b, next) ? null : this.restingCells();
    let err = cells ? this.fits(next, id) : this.valid(next, id),
      found = null;
    if (cells && !err) {
      const after = this.bricks.map((o) => (o === b ? next : o));
      found = this.judge({ taken: [b], put: [next] }, after, exchanged(cells, [b], [next]));
      if (found.loose.has(next)) err = UNHELD;
    }
    if (err) return err;
    const index = this.tracked();
    this.transaction(
      () => {
        this.bricks[this.bricks.indexOf(b)] = next;
        // The index follows unless the patch gave the piece another id, or the id was not the only one of its kind.
        if (index && !index.twins && next.id === id) {
          index.map.set(id, next);
          this.follow(index);
        }
      },
      describe(b, patch),
      null,
      found,
    );
    return null;
  }
  remove(id) {
    const b = this.piece(id);
    if (!b || b.feature) return;
    if (this.features.length) {
      this.batch({ remove: [id] }, `Delete ${fullName(part(b.part))}`);
      return;
    }
    const index = this.tracked(),
      left = this.bricks.filter((o) => o.id !== id),
      cells = this.restingCells(),
      found = cells && this.judge({ taken: [b], put: [] }, left, exchanged(cells, [b], []));
    this.transaction(
      () => {
        this.bricks = left;
        if (index && !index.twins) {
          index.map.delete(id);
          this.follow(index);
        }
      },
      `Delete ${fullName(part(b.part))}`,
      null,
      found,
    );
  }
  // Turning gravity on drops floating pieces as one undoable step; undo brings back both the setting and the positions.
  setGravity(on) {
    if (on === this.gravity) return;
    this.transaction(() => (this.gravity = on), on ? 'Gravity on' : 'Gravity off');
  }
  undo() {
    if (!this.past.length) return false;
    const { label, state } = this.past.pop(),
      before = this.snapshot();
    this.future.push({ label, state: before });
    this.restore(state);
    this.coalesceKey = null;
    this.fallen = 0;
    this.emit(before);
    return true;
  }
  redo() {
    if (!this.future.length) return false;
    const { label, state } = this.future.pop(),
      before = this.snapshot();
    this.past.push({ label, state: before });
    this.restore(state);
    this.coalesceKey = null;
    this.fallen = 0;
    this.emit(before);
    return true;
  }
  // Puts a document in place of the one on the plate, as one undo step with this label, and returns whether anything
  // changed. `build` is the object that says which build the document is; left out, the build on the plate stays the one
  // it is and only its content changes. A document that is refused throws what validateProject throws and changes nothing.
  replace(data, { label = 'Open project', build = this.build } = {}) {
    const clean = validateProject(data, { gravity: this.gravity });
    // With gravity on, validateProject has just settled the whole build, so the edit need not do it a second time.
    if (this.gravity) {
      this.supportPasses++;
      this.supportAsked += clean.bricks.length;
    }
    return this.transaction(() => {
      Object.assign(this, { assemblies: [], parameters: [], features: [], extra: {} }, clean, { build });
      if (this.gravity) this.resting = [...this.bricks];
    }, label);
  }
  // Replaces the parameter list. Everything that depends on it regenerates in one step, or nothing changes.
  setParameters(list, label = 'Change parameters') {
    return this.batch({ parameters: list.map((p) => Object.freeze({ ...p })) }, label);
  }
  // A linked linear pattern. Its expressions may name parameters; its copies stay derived from the sources until it's dissolved.
  addPattern({ sources, count, x, y, z, name }) {
    for (const id of sources) {
      const b = this.piece(id);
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
      this.bricks = this.bricks.map((b) => (b.feature === id ? without(b, 'feature') : b));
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
    const b = this.piece(id),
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
      const assemblies = [...this.assemblies];
      for (const r of roots) {
        const i = assemblies.findIndex((a) => a.id === r);
        if (i >= 0) assemblies[i] = Object.freeze({ ...assemblies[i], parent: id });
      }
      assemblies.push(Object.freeze({ id, name: String(name).slice(0, 60) }));
      this.assemblies = assemblies;
      this.bricks = this.bricks.map((b) =>
        ids.includes(b.id) && !b.assembly ? Object.freeze({ ...b, assembly: id }) : b,
      );
    }, `Group ${list.length} pieces`);
    return null;
  }
  // Dissolves one assembly: its pieces go loose and anything nested inside it comes out a level.
  ungroup(id) {
    const a = this.assemblies.find((a) => a.id === id);
    if (!a) return 'That group is gone';
    // What was inside `a` moves up to where `a` was, or comes loose if `a` was at the top.
    const lifted = (o, key) => (a.parent ? Object.freeze({ ...o, [key]: a.parent }) : without(o, key));
    this.transaction(() => {
      this.assemblies = this.assemblies
        .map((o) => (o.parent === id ? lifted(o, 'parent') : o))
        .filter((o) => o.id !== id);
      this.bricks = this.bricks.map((b) => (b.assembly === id ? lifted(b, 'assembly') : b));
    }, `Ungroup ${a.name}`);
    return null;
  }
  // Gravity is a workshop setting, not part of the project, so files never carry it. Files stay at version 1 until they hold
  // something version 1 can't say, so an older studio can still open them. Fields this version doesn't know pass through.
  // Without an argument this is the document on the plate; given the snapshot a listener was handed, the build that was left.
  serialize(state = this) {
    const out = {
      format: 'bricklab',
      version: state.assemblies.length || state.parameters.length || state.features.length ? 2 : 1,
      name: state.name,
      bricks: state.bricks.map((b) => ({ ...b })),
    };
    if (state.assemblies.length) out.assemblies = state.assemblies.map((a) => ({ ...a }));
    if (state.parameters.length) out.parameters = state.parameters.map((p) => ({ ...p }));
    if (state.features.length) out.features = state.features.map((f) => ({ ...f, sources: [...f.sources] }));
    return { ...out, ...state.extra };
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
    bricks: bricks.map((b) => (gone.has(b.feature) ? without(b, 'feature') : b)),
  };
}
const KNOWN = new Set(['format', 'version', 'name', 'bricks', 'assemblies', 'parameters', 'features']);
function validParameters(raw) {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) throw Error('Invalid parameter list');
  for (const p of raw) if (typeof p?.name !== 'string' || typeof p.expr !== 'string') throw Error('Invalid parameter');
  return raw.map((p) => deepFrozen({ ...p }));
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
  return raw.map((f) => deepFrozen({ ...f, name: String(f.name || 'Pattern').slice(0, 60) }));
}
function validAssemblies(raw) {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) throw Error('Invalid assembly list');
  const ids = new Set(),
    out = [];
  for (const a of raw) {
    if (typeof a?.id !== 'string' || ids.has(a.id)) throw Error('Invalid or duplicate assembly ID');
    ids.add(a.id);
    out.push(deepFrozen({ ...a, name: String(a.name || 'Group').slice(0, 60) }));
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
// The file versions this studio opens.
export const FILE_VERSIONS = [1, 2];
export function validateProject(data, { gravity = DEFAULT_GRAVITY } = {}) {
  if (
    data?.format !== 'bricklab' ||
    !FILE_VERSIONS.includes(data.version) ||
    !Array.isArray(data.bricks) ||
    data.bricks.length > LIMIT
  )
    throw Error('This is not a supported Bricklab project');
  const assemblies = validAssemblies(data.assemblies),
    known = new Set(assemblies.map((a) => a.id));
  const m = new Model(),
    index = new Map();
  const ids = new Set();
  for (const raw of data.bricks) {
    if (typeof raw.id !== 'string' || ids.has(raw.id)) throw Error('Invalid or duplicate brick ID');
    if (raw.assembly !== undefined && !known.has(raw.assembly))
      throw Error('A piece refers to an assembly that is missing');
    const b = deepFrozen({ ...raw });
    // Where the piece may lie at all comes first: only then are there cells to look its neighbours up in.
    const err = m.fits(b, null, []) || m.fits(b, null, neighbours(b, index));
    if (err) throw Error(err);
    m.bricks.push(b);
    putIn(index, b);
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
  if (Object.keys(extra).length) out.extra = { ...deepFrozen(extra) };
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
