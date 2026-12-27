import { isKind, patternCopies, patternTexts, problems, resolve } from './params.js';
import { PARTS, COLORS, GROUPS } from './parts.js';
import { FOREIGN_STEPS, copied, foreignSteps, validInstructions } from './instructions.js';
import { compile, facing, fall, grips, ground, overlap, placed, side as between, studClash, touch } from './shape.js';
import { HINGES, HINGE_VERSION, isHinge } from './joints.js';
import {
  CLOSED,
  HINGE,
  Refused,
  carriedOn,
  coverOf,
  degrees,
  frameOf,
  heldOpen,
  hingedTo,
  inSwing,
  judged,
  isList,
  mateOf,
  partsHinge,
  readJoints,
  sides,
  unmoved,
} from './hinge.js';
export { PARTS, COLORS, GROUPS, HINGE, HINGE_VERSION, Refused };
// What two pieces do to each other is asked of their shapes, by their bounds(). So is what the plate makes of a piece.
export { facing, ground, overlap };
// Domain model: integer stud coordinates; one plate is the vertical unit. A stud pitch is 8 mm and a plate 3.2 mm, so in
// world units (one stud) a plate is .4.
export const UNIT = 0.4,
  LIMIT = 4000;
// What a build stands on: a plate so many studs a side, or 0 for the bare table. The table has room for TABLE studs a side,
// and nowhere is a build higher than CEILING plates. A document that says nothing of it stands on the default plate.
export const PLATES = [16, 32, 48, 64, 0],
  DEFAULT_PLATE = 32,
  TABLE = 128,
  CEILING = 96;
// How far from its middle that ground goes, in studs.
export const reach = (plate) => (plate || TABLE) / 2;
// How the studio speaks of it: by a word, and by the size as well.
export const groundName = (plate) => (plate ? 'plate' : 'table'),
  plateName = (plate) => (plate ? `${plate} × ${plate} plate` : 'bare table');
// What everyone says who has to refuse a piece because the build is full.
export const LIMIT_REACHED = `The ${LIMIT.toLocaleString('en-US')}-piece limit is reached`;
// Gravity is opt-in: a new workshop lets pieces float until gravity is switched on in Workshop settings.
export const DEFAULT_GRAVITY = false;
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
  Wedges: 'Wedge plate',
  Walls: 'Wall',
};
export const fullName = (p) => p.full ?? `${SINGULAR[p.group]} ${p.name}`;
// A name the way a title has it: a capital on every main word, and on the first and the last. Files, messages and the
// assistant's answers keep the names as they are in the table.
const SMALL = new Set('a an the and or of to in on at by for from with as'.split(' '));
export const titled = (name) =>
  name
    .split(' ')
    .map((word, i, { length }) =>
      i && i < length - 1 && SMALL.has(word) ? word : word.charAt(0).toUpperCase() + word.slice(1),
    )
    .join(' ');
export const partTitle = (p) => titled(fullName(p));
const COALESCE = 1200,
  // How many kinds of piece a refusal names.
  NAMED = 3,
  // The table is laid out in squares so many studs a side, as far as the build needs with so many studs to spare.
  SQUARE = 16,
  SPARE = 4;
// Every part there is, with those that have no tab in the catalog.
export const EVERY_PART = [...PARTS, ...HINGES];
const ROWS = EVERY_PART,
  BY_ID = new Map(ROWS.map((p) => [p.id, p]));
export const part = (id) => BY_ID.get(id);
// The four turned shapes of every row, made once, here. A row that no part can be stops the studio.
const SHAPES = new Map(ROWS.map((p) => [p.id, compile(p, ROWS)]));
// Of a turn that is none of the four, which only a caller can make up, the box is what dims() says.
export function shapeOf(b) {
  const turns = SHAPES.get(b.part);
  return turns && (turns[b.r] || turns[b.r % 2 ? 1 : 0]);
}
export function dims(b) {
  const p = part(b.part);
  return b.r % 2 ? { w: p.d, d: p.w, h: p.h } : { w: p.w, d: p.d, h: p.h };
}
// Where a piece is: the box of whole cells it reaches into, its exact box in half studs, and its shape. This is the one
// place that reads `dx` and `dz`, which say in twentieths of a stud how far a piece stands on from its whole stud. A half,
// written 10, is the only such place there is.
export function bounds(b) {
  // Of a part that is not in the table dims() throws what it always has.
  return placed(b, shapeOf(b) || dims(b));
}
export const HALF = 10;
export const isHalf = (b) => b.dx === HALF || b.dz === HALF;
// The offsets of a piece, to be spread over another one: only those it has.
export const offsetsOf = (b) => ({ ...(b.dx === HALF && { dx: HALF }), ...(b.dz === HALF && { dz: HALF }) });
// The corner of a piece moved by X and Z half studs, with the offsets it then has.
export const halfOn = (b, X, Z) => {
  const x = 2 * b.x + (b.dx === HALF ? 1 : 0) + X,
    z = 2 * b.z + (b.dz === HALF ? 1 : 0) + Z;
  return { x: x >> 1, z: z >> 1, ...(x & 1 && { dx: HALF }), ...(z & 1 && { dz: HALF }) };
};
// Physics. Studs (on bricks, plates, rounds and the baseplate) grip the piece whose sockets they are in, so the two hold
// each other up. Smooth tops (tiles, slopes and domes) carry weight but grip nothing, so nothing can hang beneath them.
// Side studs slot into a facing side hole on the same course, and that grip holds both pieces like a top stud does.
// A piece is held when a chain of grips and resting contacts reaches the baseplate; anything else falls.
export const COPY_LOCKED = 'This piece comes from a pattern. Edit its source, or dissolve the pattern first.';
export const LOCKED = 'This piece is locked. Unlock it first.';
export const FOREIGN_LOCK = 'This file keeps something else under "locked" on a piece, so it cannot be locked here';
export const FOREIGN_FINISH =
  'This file keeps something else under "finish" on a piece, so its finish cannot be changed here';
const foreignOffset = (key) =>
  `This file keeps something else under "${key}" on a piece, so it cannot be put half a stud off here`;
// How many saved views a build keeps, and why one cannot be saved in a file with something unreadable under their name.
export const VIEW_LIMIT = 24;
export const FOREIGN_VIEWS = 'This file keeps something else under "cameras", so views cannot be saved in it';
export const unheld = (plate) => `Nothing is holding this up. Rest it on the ${groundName(plate)} or on another piece.`;
export const UNHELD = unheld(DEFAULT_PLATE);
export const SIDE_CLASH = 'Side studs need a matching hole or open space.';
// Said over the stud of a jumper, which stands where the sides of most parts are, and by pieces half a stud apart.
export const STUD_CLASH = 'Studs need a matching socket or open space.';
export const OFF_STUDS = 'Half a stud off, it cannot stand on the plate';
export const topStuds = (p) => !p.tile && !p.slope && !p.dome;
export const studded = (b) => topStuds(part(b.part));
// Rotating a piece a quarter turn (as the scene does, about +y) carries each local face to the next world face.
const TURN = { 'x+': 'z-', 'z-': 'x-', 'x-': 'z+', 'z+': 'x+' };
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
      'x-': a.X / 2 - point.x,
      'x+': point.x - a.X2 / 2,
      'z-': a.Z / 2 - point.z,
      'z+': point.z - a.Z2 / 2,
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
// 'grip' when every side stud between b and o slots into a hole on the same course, 'clash' when a side stud presses on
// anything else, null when no side stud is involved.
export function side(b, o, a = bounds(b), ob = bounds(o)) {
  return between(a, ob);
}
// The number of a stud cell. It is one of its own for every cell from -128 up to 127, which is room for a space of 128
// studs and what lies round it, however large the plate is.
const ROOM = 256;
export const cell = (x, z) => (x + ROOM / 2) * ROOM + z + ROOM / 2;
// Pieces indexed by the stud cells they cover. Falling is vertical, so the index stays valid as pieces drop.
export function columns(bricks) {
  const index = new Map();
  for (const b of bricks) {
    putIn(index, b);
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
// What touches a piece: the pieces it stands on, those that stand on it and those its side studs or side holes hold on to.
// A piece in a window can do the first two at once. `gripBelow` are the pieces below that hold it by studs or a rail, with how
// many, and `gripAbove` those above that it holds so.
export function contacts(b, index) {
  const a = bounds(b),
    below = new Set(),
    above = new Set(),
    beside = new Set(),
    gripBelow = new Map(),
    gripAbove = new Map();
  for (let x = a.x; x < a.x2; x++)
    for (let z = a.z; z < a.z2; z++)
      for (const o of index.get(cell(x, z)) || []) {
        if (o === b) continue;
        const ob = bounds(o),
          met = touch(a, ob);
        if (met & 1 && !below.has(o)) {
          below.add(o);
          const n = grips(ob, a);
          if (n) gripBelow.set(o, n);
        }
        if (met & 2 && !above.has(o)) {
          above.add(o);
          const n = grips(a, ob);
          if (n) gripAbove.set(o, n);
        }
      }
  // Side grips live in the ring of cells just outside each face, and a piece with no side studs and no side holes has none.
  if (a.s.sideStuds.length || a.s.sideHoles.length) {
    const ring = [];
    for (let z = a.z; z < a.z2; z++) {
      ring.push(cell(a.x - 1, z), cell(a.x2, z));
    }
    for (let x = a.x; x < a.x2; x++) {
      ring.push(cell(x, a.z - 1), cell(x, a.z2));
    }
    for (const k of ring) for (const o of index.get(k) || []) if (between(a, bounds(o)) === 'grip') beside.add(o);
  }
  // A hinge holds as a side grip does.
  if (isHinge(b)) for (const o of hingedTo(b, index)) beside.add(o);
  return { below, above, beside, gripBelow, gripAbove };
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
    take(cell(a.x - 1, z));
    take(cell(a.x2, z));
  }
  for (let x = a.x; x < a.x2; x++) {
    take(cell(x, a.z - 1));
    take(cell(x, a.z2));
  }
  return [...out];
}
// Everything that can hold b up: whatever it sits on, what it hangs from if its own studs grip the piece above, and side grips.
export function holders(b, index) {
  return holdersAmong(contacts(b, index));
}
const holdersAmong = ({ below, gripAbove, beside }) => [...below, ...gripAbove.keys(), ...beside];
// And everything a piece holds, from the same look-up: whatever sits on it, side grips, and what hangs from it by studs of
// its own.
export const heldBy = ({ above, beside, gripBelow }) => [...above, ...beside, ...gripBelow.keys()];
export function heldSet(bricks, index) {
  const out = new Set(),
    queue = bricks.filter((b) => b.y === 0);
  queue.forEach((b) => out.add(b));
  while (queue.length) {
    const b = queue.pop();
    for (const o of heldBy(contacts(b, index)))
      if (!out.has(o)) {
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
        path.push({ at: open.length, low: open.length, holders: holdersAmong(near(o)), next: 0 });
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
    for (const o of holdersAmong(contacts(here, index))) {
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
const sameOffset = (a, b) => (a.dx === HALF) === (b.dx === HALF) && (a.dz === HALF) === (b.dz === HALF),
  sameSpot = (a, b) =>
    a.part === b.part && a.x === b.x && a.y === b.y && a.z === b.z && a.r === b.r && sameOffset(a, b);
export { sameSpot };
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
// Unions loose pieces into rigid groups. `near(b)` is what touches a piece. Pieces that grip each other are one group, and
// with `all` so are pieces that only touch.
function groups(loose, near, all) {
  const parent = new Map(loose.map((b) => [b, b])),
    root = (b) => {
      while (parent.get(b) !== b) {
        parent.set(b, parent.get(parent.get(b)));
        b = parent.get(b);
      }
      return b;
    };
  for (const b of loose) {
    const { below, above, beside, gripBelow, gripAbove } = near(b);
    for (const o of all ? below : gripBelow.keys()) if (parent.has(o)) parent.set(root(o), root(b));
    for (const o of all ? above : gripAbove.keys()) if (parent.has(o)) parent.set(root(o), root(b));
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
          drop = Math.min(drop, fall(a, bounds(o)));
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
export function dropped(bricks, loose, index, near = null) {
  const from = bricks.filter((b) => loose.has(b)),
    to = from.map((b) => ({ ...b })),
    copy = new Map(from.map((b, i) => [b, to[i]])),
    cells = exchanged(index, from, to),
    lower = (list) => {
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
      ? (all) => groups(from, near, all).map((g) => g.map((b) => copy.get(b)))
      : (all) => groups(to, (b) => contacts(b, cells), all);
  while (falling.length) {
    const rigid = grouped(false);
    if (!lower(rigid)) lower(grouped(true));
    const air = new Set(falling),
      search = seeker(cells, (b) => !air.has(b));
    for (const g of rigid)
      if (search.held(g.reduce((low, b) => (b.y < low.y ? b : low)))) for (const b of g) air.delete(b);
    falling = falling.filter((b) => air.has(b));
    asked += search.asked;
    grouped = (all) => groups(falling, search.near, all);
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
export function fell(before, after) {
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
    down = dropped(bricks, loose, index).bricks;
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
// The fields of a piece that it need not have. `says` are the values an edit may store. `none` are those that say the same as
// no field at all, and an edit that asks for one of them takes the field away. A file may hold any other value there:
// it is carried as it is, says nothing here, and no edit writes over it, which is what `foreign` tells whoever tries.
const none = (key, v) => v === undefined || OPTIONAL[key].none.includes(v);
const OPTIONAL = {
  locked: { says: [true], none: [false], foreign: FOREIGN_LOCK },
  finish: { says: ['transparent', 'metallic'], none: ['solid'], foreign: FOREIGN_FINISH },
  dx: { says: [HALF], none: [0], foreign: foreignOffset('dx') },
  dz: { says: [HALF], none: [0], foreign: foreignOffset('dz') },
};
const OPTIONS = Object.keys(OPTIONAL);
// What a pattern's copies have of their source beside its part, place and colour.
const INHERITED = ['finish', 'dx', 'dz'];
// In a file older than version 5 `dx` and `dz` are fields nobody reads, and 10 may be what one of them holds. In memory
// that 10 is this object, so that no reader takes it for an offset. A file gets the number back.
const NOT_HALF = Object.freeze({ kept: HALF });
// Before version 6 there was one kind of pattern, and `kind` was a field nobody reads. In memory it is an object like that
// too, whatever a file had there, and a file gets back what it holds.
const NOT_KIND = (kept) => Object.freeze({ kept });
// How a piece is finished, 'transparent' or 'metallic', or undefined for a solid one. Whatever counts, copies or draws
// pieces asks this and not the field, which may hold a word of another studio.
export const finishOf = (b) =>
  b.finish !== undefined && OPTIONAL.finish.says.includes(b.finish) ? b.finish : undefined;
// Why a piece does not take a patch, or null. A locked one takes nothing but its unlocking.
function barred(b, patch) {
  if (b.locked === true && Object.keys(patch).some((key) => key !== 'locked')) return LOCKED;
  for (const key of OPTIONS) {
    if (!(key in patch) || Object.is(patch[key], b[key])) continue;
    const { says, foreign } = OPTIONAL[key],
      known = (v) => none(key, v) || says.includes(v);
    if (!known(patch[key])) return 'Invalid brick';
    if (!known(b[key])) return foreign;
  }
  return null;
}
// A piece as a patch leaves it, which barred() has let through.
function edited(b, patch) {
  if (!OPTIONS.some((key) => key in patch)) return patched(b, patch);
  const rest = { ...patch },
    gone = OPTIONS.filter((key) => key in rest && none(key, rest[key]));
  for (const key of gone) delete rest[key];
  return gone.filter((key) => !none(key, b[key])).reduce(without, patched(b, rest));
}
// A pattern's copy as it was, made again as `c`. It takes the finish and the offsets of its source, and loses them when the
// source has none. One that this studio does not know is not the pattern's, so it stays.
function remade(was, c) {
  let next = c;
  const gone = [];
  for (const key of INHERITED) {
    if (none(key, was[key])) continue;
    if (!OPTIONAL[key].says.includes(was[key])) next = without(next, key);
    else if (!(key in c)) gone.push(key);
  }
  return gone.reduce(without, patched(was, next));
}
// A piece without the fields that say the same as no field at all.
const plain = (b) => OPTIONS.filter((key) => key in b && none(key, b[key])).reduce(without, b);
// The optional and unknown fields of a piece that is being added, or null when it says something no edit may store.
function brought(raw) {
  const { id, part, x, y, z, r, color, assembly, feature, ...own } = raw;
  for (const key of Object.keys(own)) if (own[key] === undefined) delete own[key];
  for (const key of OPTIONS) {
    if (!(key in own)) continue;
    if (none(key, own[key])) delete own[key];
    else if (!OPTIONAL[key].says.includes(own[key])) return null;
  }
  return own;
}
// The ids of the pieces no edit may touch: the locked ones, and the copies a pattern makes of them. A copy has no lock of
// its own. The end of its id says which of the pattern's sources it is made from.
export function lockedIds({ bricks, features }) {
  const out = new Set(bricks.filter((b) => b.locked === true).map((b) => b.id));
  if (!out.size || !features.length) return out;
  const sources = new Map(features.map((f) => [f.id, f.sources]));
  for (const b of bricks) if (out.has(sources.get(b.feature)?.[b.id.split('/').at(-1)])) out.add(b.id);
  return out;
}
// The stored steps as they read once these patterns take the place of those. A copy's id ends in the place of its source
// in the pattern, so when a source goes, the copies of the ones after it take over the ids before theirs. The steps go
// with the copies, and forget those that are gone.
function followed(instructions, features, next) {
  if (!Array.isArray(instructions?.steps)) return instructions;
  const places = new Map();
  for (const f of next) {
    const was = features.find((o) => o.id === f.id);
    if (was && was.sources.some((id, k) => f.sources[k] !== id))
      places.set(
        f.id,
        was.sources.map((id) => f.sources.indexOf(id)),
      );
  }
  if (!places.size) return instructions;
  const renamed = (id) => {
    const [, feature, i, k] = (typeof id === 'string' && /^(.*)\/(\d+)\/(\d+)$/.exec(id)) || [],
      place = places.get(feature)?.[k];
    return place === undefined ? id : place < 0 ? null : `${feature}/${i}/${place}`;
  };
  const steps = instructions.steps.map((rec) => {
    if (!plainObject(rec)) return rec;
    const out = { ...rec };
    if (Array.isArray(rec.ids)) out.ids = rec.ids.map(renamed).filter((id) => id !== null);
    if ('at' in rec) out.at = renamed(rec.at);
    if (out.at === null && rec.at !== null) delete out.at;
    return out;
  });
  return deepFrozen({ ...instructions, steps });
}
// A pattern holds a list, and a field this version does not know can hold anything, lists and objects inside each other
// included. What is known to be frozen all the way down is in here, so it is looked at once and not at every edit.
const FROZEN = new WeakSet([NOT_HALF]);
// A list or an object that somebody may still be able to write to. A file holds no other kind of value with something in
// it, and one that a caller put there (a date, a function) is taken as it is and not looked into.
const writable = (v) => (Array.isArray(v) || plainObject(v)) && !FROZEN.has(v);
// Freezes `o`, which the model has just made, all the way down: a list or an object inside it that somebody can still
// write to is replaced by a frozen copy. Each is copied once, one after the other, because a file can hold them nested
// deeper than a function can call itself.
export function deepFrozen(o) {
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
// What a build holds besides its pieces, its name and the gravity it stands in, in the order a file has it. This is the
// one list of it: a new build, an opened one, a snapshot, what undo puts back, what tells an edit from no edit and what a
// file says all go by it, so nothing in it can stay behind from one build to the next or change without an undo step.
//   start   what a build has of it before anybody edits it
//   keep    what a snapshot holds of a value: something nobody can write to
//   lend    what the model gets when a snapshot is put back: the lists and the unknown fields are its own to write to
//   same    whether two values read the same in a file
//   write   what a file says of it, sharing nothing a caller could write to, or undefined for no mention at all
//   raises  whether a file that has it is one a version 1 studio cannot read
const LIST = {
  start: () => [],
  keep: (list) => list.map(kept),
  lend: (list) => [...list],
  same: sameAll,
  write: (list) => (list.length ? list.map((o) => ({ ...o })) : undefined),
};
// A pattern as a file has it, which gets back what an older one had under `kind`.
const strangeKind = (f) => f.kind !== undefined && !isKind(f.kind);
const told = (f) => ({ ...f, ...(strangeKind(f) && { kind: f.kind.kept }), sources: [...f.sources] });
const HOLDS = Object.entries({
  // The fields of the file that this version does not know. serialize() writes them itself, last and each under
  // its own name.
  extra: { start: () => ({}), keep: kept, lend: (o) => ({ ...o }), same, write: () => undefined },
  // What it stands on, one of PLATES. serialize() writes it, because the version of the file goes by it.
  plate: {
    start: () => DEFAULT_PLATE,
    keep: (plate) => plate,
    lend: (plate) => plate,
    same: (a, b) => a === b,
    write: () => undefined,
  },
  assemblies: { ...LIST, raises: true },
  parameters: { ...LIST, raises: true },
  features: {
    ...LIST,
    raises: true,
    write: (list) => (list.length ? list.map(told) : undefined),
  },
  cameras: LIST,
  // The builder's own order of the steps, or null for the automatic one. It is written as it is held. Tidying what it
  // names is for an edit of the steps, or opening a file and saving it could cut something out of it.
  instructions: {
    start: () => null,
    keep: (o) => o && kept(o),
    lend: (o) => o,
    same,
    write: (o) => (o ? copied(o) : undefined),
  },
});
function ofEach(make) {
  const out = {};
  for (const [key, how] of HOLDS) out[key] = make(how, key);
  return out;
}
// Whether a piece with these bounds is outside the space there is over a plate or the table.
const isOff = (a, plate) =>
  a.x < -reach(plate) || a.z < -reach(plate) || a.x2 > reach(plate) || a.z2 > reach(plate) || a.y < 0 || a.y2 > CEILING;
// Why a build cannot stand on that plate, with the ids of the pieces it is for, or null. The pieces that would be off it
// come first, then those that stand between its studs and those with no room for them. The last two only happen to a build
// that comes from the table.
function offPlate(bricks, plate, from) {
  const listed = (list) => {
      const names = [...new Set(list.map((b) => fullName(part(b.part))))];
      return names.length > NAMED ? `${names.slice(0, NAMED).join(', ')} and others` : names.join(', ');
    },
    count = (list) => `${list.length.toLocaleString('en-US')} piece${list.length === 1 ? '' : 's'}`,
    off = bricks.filter((b) => isOff(bounds(b), plate));
  if (off.length)
    return { ids: off.map((b) => b.id), error: `${count(off)} would be off a ${plateName(plate)}: ${listed(off)}` };
  const jammed = plate && !from ? bricks.filter((b) => ground(bounds(b)) === 'clash') : [],
    between = jammed.filter(isHalf);
  if (between.length)
    return {
      ids: between.map((b) => b.id),
      error: `${count(between)} would stand between the studs of a plate: ${listed(between)}`,
    };
  if (jammed.length)
    return {
      ids: jammed.map((b) => b.id),
      error: `${count(jammed)} would have no room for the studs of a plate: ${listed(jammed)}`,
    };
  return null;
}
// The lists of pieces, as snapshots hold them, of builds that were known to be wholly held when the snapshot was taken.
const RESTED = new WeakSet();
export class Model {
  constructor({ gravity = DEFAULT_GRAVITY } = {}) {
    this.bricks = [];
    this.past = [];
    this.future = [];
    this.name = 'Untitled Build';
    this.revision = 0;
    this.fallen = 0;
    this.gravity = gravity;
    Object.assign(
      this,
      ofEach((how) => how.start()),
    );
    // Which build is on the plate: an object that belongs to whoever opened the build. It is carried as it is, never
    // looked into and never written to, and it is no part of the document.
    this.build = {};
    // The hinge that is open: a list of one record, or of none, which nobody writes to. It is not one of HOLDS, because a
    // build without an open hinge says nothing of it anywhere: not in a file, and not in a step kept for undo.
    this.joints = CLOSED;
    // How many hinges the last opening of a build closed, because nothing would have held them open.
    this.closed = 0;
    // How often a piece was looked at to tell whether a turned one meets it, since the model was made.
    this.poseAsked = 0;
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
    // The cell index of a build that was at rest and the list it is of, or null. restingCells() looks after it.
    this.cellIndex = null;
  }
  onChange(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  // Snapshots carry the gravity setting so undo never restores floating pieces into a world where gravity is on, and which
  // build is on the plate, so undoing an opening brings back the build and which one it is together.
  // A snapshot copies the lists and shares what is in them, which nothing can write to: what the model makes is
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
      ...ofEach((how, key) => how.keep(this[key])),
      bricks,
      ...(this.joints.length && { joints: this.joints }),
    };
  }
  // Puts a snapshot back, and with it what was known about its pieces being held. The model adds to its list of pieces
  // and replaces entries of it in place, and so may a function given to transaction() with any of the lists and the
  // fields this version does not know, so it takes copies and the snapshot's own stay as they were taken.
  restore(state) {
    Object.assign(
      this,
      state,
      ofEach((how, key) => how.lend(state[key])),
    );
    this.joints = state.joints ?? CLOSED;
    this.bricks = [...state.bricks];
    this.resting = RESTED.has(state.bricks) ? state.bricks : null;
    this.seen = state.bricks;
  }
  // Tells everyone who listens that something changed. `before` is the snapshot taken before the change. When the change
  // put another build on the plate, each of them is handed that snapshot, the build that was left, and serialize() writes
  // it as a document. The history holds the same snapshot, so nobody can write to it from then on.
  emit(before = this) {
    this.revision++;
    const left = before.build === this.build ? undefined : Object.freeze(before);
    if (left) for (const key of ['bricks', ...HOLDS.map(([key]) => key)]) Object.freeze(left[key]);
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
    const old = this.snapshot(),
      { closed } = this;
    this.closed = 0;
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
      // With a hinge open the lattice does not say what is held. Whoever made the edit has had it judged, or it is now.
      const open = this.joints.length ? found?.open || this.reopened(old) : null;
      if (open?.error) throw new Refused(open.error);
      if (open) ({ bricks: this.bricks, joints: this.joints, fallen } = open);
      if (this.joints.length) {
        // Nothing falls that has not.
      } else if (this.gravity && !rested) {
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
      this.closed = closed;
      this.spaceCache = null;
      throw err;
    }
    if (
      old.build === this.build &&
      old.name === this.name &&
      old.gravity === this.gravity &&
      sameAll(old.joints ?? CLOSED, this.joints) &&
      sameAll(old.bricks, this.bricks) &&
      HOLDS.every(([key, how]) => how.same(old[key], this[key]))
    )
      return false;
    const now = performance.now();
    if (!(coalesce && coalesce === this.coalesceKey && now - this.coalesceAt < COALESCE && this.past.length)) {
      this.past.push({ label, state: old });
      if (this.past.length > 80) this.past.shift();
    } else if (coalesce.startsWith('hinge:')) this.past.at(-1).label = label;
    this.coalesceKey = coalesce;
    this.coalesceAt = now;
    this.future = [];
    this.emit(old);
    return true;
  }
  // What an edit made by a function of the caller's own has left of a build with its hinge open, as judged() says it.
  reopened(old) {
    const was = old.joints?.length ? sides(old.bricks, frameOf(old.bricks, old.assemblies, old.joints[0]), old) : null,
      goesOn = was && old.joints === this.joints,
      joints = goesOn ? carriedOn(this.joints, was, this.bricks) : this.joints;
    if (joints.error) return joints;
    // When that takes the whole turning side away, what is left is a build like any other.
    if (!joints.length) return { bricks: this.bricks, joints, fallen: 0 };
    return this.judgeOpen({ joints }, { was: goesOn ? was : null, turning: !goesOn });
  }
  // What judged() says of the document with these changes to it, with its work counted.
  judgeOpen(changes, about) {
    const { bricks, assemblies, joints, plate, gravity } = this,
      work = { asked: 0, walked: 0 },
      out = judged({ bricks, assemblies, joints, plate, gravity, ...changes }, { ...about, work });
    this.poseAsked += work.asked;
    if (work.walked) this.supportPasses++;
    this.supportAsked += work.walked;
    return out;
  }
  // The hinge that is open: its frame, whose pieces turn, and what of the rest is held, each worked out once for a build.
  hinge() {
    const c = this.hingeCache;
    if (c && c.revision === this.revision && c.bricks === this.bricks) return c;
    const { revision, bricks, joints } = this,
      frame = frameOf(bricks, this.assemblies, joints[0]);
    let cover = null;
    return (this.hingeCache = {
      revision,
      bricks,
      frame,
      ...sides(bricks, frame, this),
      get cover() {
        return (cover ??= coverOf(frame));
      },
    });
  }
  // The ids of the pieces that are turned, or null when no hinge is open.
  get turned() {
    return this.joints.length ? this.hinge().turned : null;
  }
  // Whether a piece would stand in the way of the open hinge.
  inSwing(b) {
    return !!this.joints.length && inSwing(b, this.hinge().frame, this.hinge().cover);
  }
  // Makes an edit that is a function of its own. Returns null, or why an open hinge does not let it be made.
  guarded(fn, label, coalesce = null, found = null) {
    try {
      this.transaction(fn, label, coalesce, found);
      return null;
    } catch (err) {
      if (err instanceof Refused) return err.message;
      throw err;
    }
  }
  // Why an open hinge would not let such an edit be made, or null. Nothing changes.
  refusal(fn) {
    if (!this.joints.length) return null;
    const old = this.snapshot();
    try {
      this.editing++;
      fn();
      return this.reopened(old).error ?? null;
    } finally {
      this.editing--;
      this.restore(old);
      this.spaceCache = null;
    }
  }
  // Turns a hinge: piece b, with its whole top-level group, stands `angle` tenths of a degree round from its closed place
  // about the line it shares with piece a. 0 closes it. Returns null, or why not.
  setJoint({ a, b, angle }, label = null, coalesce = null) {
    const [had] = this.joints;
    if (angle === 0 && !(had?.a === a && had.b === b)) {
      if (had?.a === b && had.b === a) return HINGE.other;
      const [stands, turns] = [a, b].map((id) => this.piece(id));
      return stands && turns && mateOf(stands, turns) ? null : HINGE.none;
    }
    if (!Number.isInteger(angle)) return HINGE.angle;
    label ??= angle ? `Turn hinge to ${degrees(angle)}°` : 'Close hinge';
    return this.batch({ joints: angle ? [{ a, b, angle }] : [] }, label, coalesce);
  }
  // The hinge that a selection is one whole side of, { a, b, angle, lo, hi } with b on the side that turns, or null. Where
  // one of its hinges is open it is that one, as it is open, whichever side is selected.
  hingeOf(ids) {
    const some = new Set(ids),
      parts = [...some].map((id) => this.piece(id)).filter((b) => b && isHinge(b)),
      index = parts.length && columns(this.bricks);
    let first = null;
    for (const b of parts) {
      const { id } = b;
      const mine = this.members(id);
      if (mine.length !== some.size || !mine.every((o) => some.has(o))) return null;
      for (const a of hingedTo(b, index)) {
        if (some.has(a.id) || a.feature || mine.some((o) => o.feature)) continue;
        const open = this.joints.find((j) => (j.a === a.id && j.b === id) || (j.a === id && j.b === a.id)),
          pair = open ?? { a: a.id, b: id, angle: 0 },
          { lo, hi } = mateOf(this.piece(pair.a), this.piece(pair.b)),
          found = { a: pair.a, b: pair.b, angle: pair.angle, lo, hi };
        if (open) return found;
        first ??= found;
      }
    }
    return first;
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
  // for a build that only a caller can make: two pieces of one id (`twins`) cannot be told apart by it.
  //
  // To make the index again takes longer than all the rest of a removal. So it is kept, and what has changed in the list
  // since it was last asked for is changed in it, whether that was one edit, an undo or several of either.
  restingCells() {
    if (!this.gravity || !this.rests() || this.byId().twins) return null;
    const list = this.resting,
      kept = this.cellIndex || { list: [], map: new Map() };
    if (kept.list !== list) {
      const { gone, come } = difference(kept.list, list);
      if (gone.length + come.length >= list.length) this.cellIndex = { list, map: columns(list) };
      else {
        // Everything is worked out before anything is written, so that an error cannot leave the index half changed.
        const cells = changedCells(kept.map, gone, come);
        for (const [k, own] of cells)
          if (own.length) kept.map.set(k, own);
          else kept.map.delete(k);
        kept.list = list;
      }
    }
    return this.cellIndex.map;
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
    // With a hinge open only what stands can hold a piece that is put down.
    const { turned } = this,
      standingHeld = () => {
        const there = new Set(list),
          side = new Set(list.filter((b) => turned.has(b.id))),
          links = this.hinge().frame.links.filter((pair) => pair.every((b) => there.has(b)));
        return new Set([...heldOpen(list, { side, links })].filter((b) => !side.has(b)));
      };
    return (this.spaceCache = {
      revision: this.revision,
      size: this.bricks.length,
      ignore,
      index,
      get holding() {
        return (holding ??= turned ? standingHeld() : heldSet(list, index));
      },
    });
  }
  // Whether b and o already stood to each other just so before the edit that is being judged. In half studs, as the bounds
  // have it.
  stood(b, o) {
    const was = [this.piece(b.id), this.piece(o.id)];
    if (!was[0] || !was[1] || [b, o].some((c, i) => c.part !== was[i].part || c.r !== was[i].r)) return false;
    const [a, p, wasA, wasP] = [b, o, ...was].map(bounds);
    return ['X', 'y', 'Z'].every((k) => a[k] - p[k] === wasA[k] - wasP[k]);
  }
  // Whether b stood on a plate already with a stud of the plate where it has no room for one. Over a plate one place is
  // like another a whole number of studs away, and like no other half a stud on.
  stoodDown(b) {
    const was = this.plate && this.piece(b.id);
    return !!was && was.part === b.part && was.r === b.r && sameOffset(was, b) && ground(bounds(was)) === 'clash';
  }
  // Shape, colour, plate bounds and collisions, checked against `others`. A fall does not ask what studs meet, on top or at
  // the side, so two pieces can come to stand pressed on each other, and one on the plate. They may stay so, and go on
  // together, until one is moved alone. The table has no studs, so everything has room on it.
  fits(b, ignore = null, others = this.bricks, plate = this.plate) {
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
    if (isOff(a, plate)) return `Outside the build ${plate ? 'plate' : 'space'}`;
    const jammed = !!plate && ground(a) === 'clash' && !this.stoodDown(b);
    let clash = false,
      studs = jammed,
      closes = false;
    for (const o of others) {
      if (o.id === ignore || o === b) continue;
      const ob = bounds(o);
      if (overlap(a, ob)) {
        if (!this.reserves(o, b)) return 'Space is occupied';
        closes = true;
      }
      const side = between(a, ob) === 'clash',
        stud = studClash(a, ob) || studClash(ob, a);
      if (!(side || stud) || this.stood(b, o)) continue;
      clash ||= side;
      studs ||= stud;
    }
    if (closes) return HINGE.closes;
    return clash ? SIDE_CLASH : jammed && isHalf(b) ? OFF_STUDS : studs ? STUD_CLASH : null;
  }
  // Whether what is in the way of b is the closed place of a piece that is turned away from it.
  reserves(o, b) {
    const { turned } = this;
    return !!turned && turned.has(o.id) && !turned.has(b.id);
  }
  // Fits, and with gravity on is held once placed. `ignore` is the piece being replaced, so a move can't lean on the spot it leaves.
  valid(b, ignore = null) {
    const err = this.fits(b, ignore);
    if (!err && this.joints.length) return this.validOpen(b, ignore);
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
    return held ? null : unheld(this.plate);
  }
  // The same with a hinge open. A new piece takes nothing away, so it is asked about alone, and one that moves is judged with
  // all that its move does.
  validOpen(b, ignore) {
    const was = ignore === null ? null : this.piece(ignore);
    if (was) {
      const next = { ...(was.assembly !== undefined && { assembly: was.assembly }), ...b, id: ignore },
        bricks = this.bricks.map((o) => (o === was ? next : o));
      return this.judgeOpen({ bricks }, { was: this.hinge(), changed: [next] }).error ?? null;
    }
    // A part that turns may make a hinge of its own with the turning side, and so may a piece that comes with a group.
    if (isHinge(b) || b.assembly !== undefined) {
      const next = { ...b, id: '' },
        bricks = [...this.bricks, next];
      return this.judgeOpen({ bricks }, { was: this.hinge(), changed: [next] }).error ?? null;
    }
    if (this.inSwing(b)) return HINGE.way;
    if (!this.gravity || b.y === 0) return null;
    const { index, holding } = this.space();
    return holdersAmong(contacts(b, index)).some((o) => holding.has(o)) ? null : unheld(this.plate);
  }
  add(b) {
    if (this.bricks.length >= LIMIT) return LIMIT_REACHED;
    const err = this.valid(b) || (OPTIONS.some((key) => key in b) && !brought(b) ? 'Invalid brick' : null);
    if (err) return err;
    const id = crypto.randomUUID(),
      piece = deepFrozen(plain({ ...b, id })),
      index = this.tracked(),
      // valid() has just found the piece held, so a build that rested still does with the piece in it.
      { joints } = this,
      rested = this.gravity && !joints.length && this.rests();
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
      null,
      joints.length ? { open: { bricks: [...this.bricks, piece], joints, fallen: 0 } } : null,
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
  plan(
    {
      add = [],
      update = [],
      remove = [],
      parameters = this.parameters,
      features = this.features,
      cameras = this.cameras,
      plate = this.plate,
      joints = this.joints,
      assemblies = this.assemblies,
    },
    dry = false,
  ) {
    if (!isList(joints)) return { error: HINGE.bad };
    // A record keeps what else it holds when the same hinge is turned on.
    if (joints !== this.joints)
      joints = joints.map((j) => {
        const had = this.joints.find((o) => o.a === j.a && o.b === j.b);
        return deepFrozen({ ...had, ...j });
      });
    const turning = !sameAll(joints, this.joints);
    if (turning) {
      const error = this.mayTurn(joints);
      if (error) return { error };
    }
    if (plate !== this.plate && !PLATES.includes(plate)) return { error: UNKNOWN_PLATE };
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
    for (const [id, patch] of patches) {
      const error = barred(byId.get(id), patch ?? {});
      if (error) return { error };
    }
    for (const id of gone) if (byId.get(id)?.locked === true) return { error: LOCKED };
    // A record goes by the ids of its two pieces, so no piece changes its id while a hinge is open.
    if (this.joints.length || joints.length)
      for (const [id, patch] of patches) if (patch && 'id' in patch && patch.id !== id) return { error: HINGE.apart };
    if (cameras !== this.cameras) {
      const { cameras: had } = this.extra;
      if ('cameras' in this.extra && !(Array.isArray(had) && !had.length)) return { error: FOREIGN_VIEWS };
      // A view that is new gets its id here.
      if (Array.isArray(cameras))
        cameras = cameras.map((c) =>
          plainObject(c) ? deepFrozen({ ...c, id: c.id === undefined ? crypto.randomUUID() : c.id }) : c,
        );
      const error = camerasProblem(cameras);
      if (error) return { error };
    }
    const size = this.bricks.reduce((n, b) => n + (gone.has(b.id) ? 0 : 1), 0) + add.length;
    if (add.length && size > LIMIT) return { error: LIMIT_REACHED };
    const after = [],
      changed = [];
    for (const b of this.bricks) {
      if (gone.has(b.id)) continue;
      const patch = patches.get(b.id);
      if (patch) {
        const next = edited(b, patch);
        after.push(next);
        changed.push(next);
      } else after.push(b);
    }
    const own = add.map(brought);
    if (own.includes(null)) return { error: 'Invalid brick' };
    const added = add.map((raw, i) => {
      const b = {
        part: raw.part,
        x: raw.x,
        y: raw.y,
        z: raw.z,
        r: raw.r,
        color: raw.color,
        id: crypto.randomUUID(),
      };
      return Object.keys(own[i]).length ? deepFrozen({ ...b, ...own[i] }) : Object.freeze(b);
    });
    if (changed.filter(isHinge).length > 1) {
      const from = this.bricks.filter((b) => patches.get(b.id) && !gone.has(b.id)),
        error = partsHinge(from, changed);
      // Of the pair that is open the rules of an open hinge speak.
      if (error) {
        const pair = from.flatMap((b, i) => (this.joints.some((j) => j.a === b.id || j.b === b.id) ? [i] : [])),
          own = partsHinge(
            pair.map((i) => from[i]),
            pair.map((i) => changed[i]),
          );
        return { error: own ? HINGE.apart : error };
      }
    }
    after.push(...added);
    changed.push(...added);
    // Patterns rebuild from their sources' final state, and every copy is judged like any other changed piece.
    let nextFeatures = features,
      finished = after;
    const touching = parameters !== this.parameters || features !== this.features,
      { values, errors } = resolve(parameters),
      problem = Object.values(errors)[0];
    if (touching && problem) return { error: problem };
    // An edit of the saved views alone touches no piece, so it brings no copy into step either.
    const onlyViews = cameras !== this.cameras && !touching && !changed.length && after.length === this.bricks.length;
    if (!onlyViews && (features.length || this.features.length)) {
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
        had = new Set(this.features),
        changing = new Set(features.filter((f) => !had.has(f)).map((f) => f.id)),
        made = new Map();
      let total = after.filter((b) => !b.feature).length,
        broken = null;
      for (const f of nextFeatures) {
        const sources = f.sources.map((id) => live.get(id)),
          { copies, error, idle } = patternCopies(f, sources, values),
          failure = error || (total + copies.length > LIMIT ? LIMIT_REACHED : null);
        if (failure) {
          // Whether a pattern whose copies cannot follow an edit could follow its sources until now. Where its copies go
          // depends on more than the numbers in a circular or a mirror one, so that edit is refused. A pattern that a file
          // brought broken keeps the copies it has, and so does any linear one.
          if (touching || (isKind(f.kind) && !(broken ??= problems(this).features).has(f.id)))
            return { error: failure };
        }
        // Only of a pattern that is new or changed. A source may come to stand where its copies would.
        if (idle && changing.has(f.id)) return { error: idle };
        if (failure) {
          for (const [id, b] of old)
            if (b.feature === f.id) {
              made.set(id, b);
              total++;
            }
          continue;
        }
        total += copies.length;
        for (const c of copies) made.set(c.id, old.has(c.id) ? remade(old.get(c.id), c) : Object.freeze(c));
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
      // A source that leaves the place where its copies would cover it has more of them than before.
      if (finished.length > LIMIT && finished.length > this.bricks.length) return { error: LIMIT_REACHED };
      changed.length = 0;
      const lastChanged = new Set();
      for (const b of finished) {
        const before = b.feature ? old.get(b.id) : byId.get(b.id);
        if (!before || !same(before, b)) lastChanged.add(b);
      }
      changed.push(...lastChanged);
    }
    // Another plate is asked of every piece, and says for all of them at once which ones it has no place for.
    const off = plate === this.plate ? null : offPlate(finished, plate, this.plate);
    if (off) return off;
    for (const b of changed) {
      const err = this.fits(b, null, [], plate);
      if (err) return { error: err };
    }
    const cells = this.restingCells(),
      edit = cells && difference(this.bricks, finished),
      index =
        edit && edit.gone.length + edit.come.length < finished.length
          ? exchanged(cells, edit.gone, edit.come)
          : columns(finished);
    for (const b of changed) {
      const err = this.fits(b, null, neighbours(b, index), plate);
      if (err) return { error: err };
    }
    const was = this.joints.length ? this.hinge() : null;
    if (turning || was) {
      const next = turning ? joints : carriedOn(joints, was, finished);
      if (next.error) return next;
      if (turning) {
        // A lock on the turning side holds the hinge, open or closed. The records have been read, so this can.
        const still = lockedIds({ bricks: finished, features: nextFeatures }),
          frame = next.length ? frameOf(finished, assemblies, next[0], index) : was.frame;
        if (!frame.error && [...frame.side].some((b) => still.has(b.id))) return { error: LOCKED };
      }
      if (next.length) {
        const own = Object.freeze(next),
          open = this.judgeOpen({ bricks: finished, assemblies, joints: own, plate }, { index, was, changed, turning });
        if (open.error) return open;
        return {
          after: finished,
          added,
          features: nextFeatures,
          parameters,
          cameras,
          plate,
          joints: own,
          found: { open },
        };
      }
      joints = CLOSED;
    }
    // `found` is what the edit will leave without support, where that can be told without walking the build. Where it
    // cannot, `rests` says whether the walk found the finished build wholly held, so that the edit need not settle it.
    let found = null,
      rests = false;
    if (was && this.gravity) {
      // The hinge is closed now. What it held open it holds closed, so there is a walk only if something moved or went.
      const all = was.all.size === finished.length && unmoved(was, finished);
      if (!all) {
        this.supportPasses++;
        this.supportAsked += finished.length;
      }
      const holding = all ? null : heldOpen(finished, { side: new Set(), links: [] });
      if (holding && !changed.every((b) => holding.has(b))) return { error: unheld(plate) };
      rests = (all || holding.size === finished.length) && finished.every(Object.isFrozen);
    } else if (cells) found = this.judge(moves(edit), finished, index, dry ? changed : null);
    else if (this.gravity && this.rests() && stays(this.bricks, finished))
      // Every piece that was there is held as it was. Only the pieces after them in the list are in question.
      found = this.judge({ taken: [], put: finished.slice(this.bricks.length) }, finished, index);
    else if (this.gravity && changed.length) {
      this.supportPasses++;
      this.supportAsked += finished.length;
      const holding = heldSet(finished, index);
      if (!changed.every((b) => holding.has(b))) return { error: unheld(plate) };
      rests = holding.size === finished.length && finished.every(Object.isFrozen);
    }
    if (found && changed.some((b) => found.loose.has(b))) return { error: unheld(plate) };
    return { after: finished, added, features: nextFeatures, parameters, cameras, plate, joints, rests, found };
  }
  // Why these cannot be the open hinges of this build, before anything is asked of its pieces, or null.
  mayTurn(joints) {
    const [had] = this.joints,
      [next] = joints;
    if ('joints' in this.extra) return HINGE.foreign;
    if (joints.length > 1) return HINGE.one;
    if (!had || !next || (had.a === next.a && had.b === next.b)) return null;
    return had.a === next.b && had.b === next.a ? HINGE.other : HINGE.one;
  }
  // A dry run: null if the batch would be accepted, otherwise why not.
  check(ops) {
    return this.plan(ops, true).error || null;
  }
  batch(ops, label = 'Edit', coalesce = null) {
    const plan = this.plan(ops);
    if (plan.error) return plan.error;
    const was = this.features;
    this.transaction(
      () => {
        this.bricks = plan.after;
        this.features = plan.features;
        this.parameters = plan.parameters;
        this.cameras = plan.cameras;
        this.plate = plan.plate;
        this.joints = plan.joints;
        this.instructions = followed(this.instructions, was, plan.features);
        // An empty list that a file came with makes way for what is saved under its name.
        if (plan.cameras.length) delete this.extra.cameras;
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
    const bar = barred(b, patch);
    if (bar) return bar;
    if (this.features.length) return this.batch({ update: [{ id, patch }] }, describe(b, patch));
    const next = edited(b, patch);
    // The place of the piece alone is asked first, for the same reason in the same order as with the hinge closed.
    if (this.joints.length) return this.fits(next, id) || this.batch({ update: [{ id, patch }] }, describe(b, patch));
    const cells = sameSpot(b, next) ? null : this.restingCells();
    let err = cells ? this.fits(next, id) : this.valid(next, id),
      found = null;
    if (cells && !err) {
      const after = this.bricks.map((o) => (o === b ? next : o));
      found = this.judge({ taken: [b], put: [next] }, after, exchanged(cells, [b], [next]));
      if (found.loose.has(next)) err = unheld(this.plate);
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
  // Says why not only when the piece is locked. One that is not there or is a pattern's copy is left alone without a word.
  remove(id) {
    const b = this.piece(id);
    if (!b || b.feature) return;
    if (b.locked === true) return LOCKED;
    if (this.joints.length) return this.batch({ remove: [id] }, `Delete ${fullName(part(b.part))}`) ?? undefined;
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
  // Puts the build on another plate, or on the bare table with 0, as one undo step. It is refused when a piece would have
  // no place there, and then misfits() says which.
  setPlate(plate) {
    return this.batch({ plate }, plate ? `Change to a ${plateName(plate)}` : 'Take the plate away');
  }
  // The ids of the pieces that have no place on that plate.
  misfits(plate) {
    return offPlate(this.bricks, plate, this.plate)?.ids ?? [];
  }
  // How many studs a side of ground are laid out: the plate, or as much of the table as the build takes up.
  get width() {
    if (this.plate) return this.plate;
    const c = this.widthCache;
    if (c && c.list === this.bricks && c.size === this.bricks.length && c.revision === this.revision) return c.width;
    let far = 0;
    for (const b of this.bricks) {
      const a = bounds(b);
      far = Math.max(far, -a.x, -a.z, a.x2, a.z2);
    }
    const wanted = Math.ceil((2 * (far + SPARE)) / SQUARE) * SQUARE,
      width = Math.max(DEFAULT_PLATE, Math.min(TABLE, wanted));
    this.widthCache = { list: this.bricks, size: this.bricks.length, revision: this.revision, width };
    return width;
  }
  // Turning gravity on drops floating pieces as one undoable step; undo brings back both the setting and the positions.
  // It is refused, and says why, when that would pull an open hinge down.
  setGravity(on) {
    if (on === this.gravity) return;
    if (this.guarded(() => (this.gravity = on), on ? 'Gravity on' : 'Gravity off')) return HINGE.gravity;
  }
  undo() {
    return this.go(-1) !== 0;
  }
  redo() {
    return this.go(1) !== 0;
  }
  // Walks n steps through history, back when n is negative, as one change: whoever listens hears of it once. It goes as
  // far as there are steps, and returns how many it made, with the same sign.
  go(n) {
    const back = n < 0,
      [from, to] = back ? [this.past, this.future] : [this.future, this.past],
      steps = Math.min(Math.abs(Math.trunc(n)), from.length);
    if (!steps) return 0;
    const before = this.snapshot();
    let state = before;
    for (let i = 0; i < steps; i++) {
      const step = from.pop();
      to.push({ label: step.label, state });
      ({ state } = step);
    }
    this.restore(state);
    this.coalesceKey = null;
    this.fallen = 0;
    this.closed = 0;
    this.emit(before);
    return back ? -steps : steps;
  }
  // Puts a document in place of the one on the plate, as one undo step with this label, and returns whether anything
  // changed. `build` is the object that says which build the document is; left out, the build on the plate stays the one
  // it is and only its content changes. A document that is refused throws what validateProject throws and changes nothing.
  replace(data, { label = 'Open project', build = this.build } = {}) {
    const { closed = 0, ...clean } = validateProject(data, { gravity: this.gravity }),
      { bricks, joints } = clean;
    // With gravity on, validateProject has just settled the whole build, so the edit need not do it a second time.
    if (this.gravity) {
      this.supportPasses++;
      this.supportAsked += clean.bricks.length;
    }
    return this.transaction(
      () => {
        Object.assign(
          this,
          ofEach((how) => how.start()),
          { joints: CLOSED },
          clean,
          { build, closed },
        );
        if (this.gravity) this.resting = [...this.bricks];
      },
      label,
      null,
      joints ? { open: { bricks, joints, fallen: 0 } } : null,
    );
  }
  // Stores the builder's own order of the steps, as editSteps() in step-plan.js gives it, or goes back to the automatic
  // one with null. What else the file says beside the steps stays. Holding a text to its limits is for whoever made it.
  setInstructions(next, label = 'Edit steps', coalesce = null) {
    if ('instructions' in this.extra) return FOREIGN_STEPS;
    if (next && foreignSteps(next)) return 'That is not a list of steps';
    const raw = { ...this.instructions, steps: [], ...next },
      steps = raw.steps.length || Object.keys(raw).length > 1 ? validInstructions(raw, this.bricks) : null;
    this.transaction(() => (this.instructions = steps && deepFrozen(steps)), label, coalesce);
    return null;
  }
  // Replaces the parameter list. Everything that depends on it regenerates in one step, or nothing changes.
  setParameters(list, label = 'Change parameters') {
    return this.batch({ parameters: list.map((p) => Object.freeze({ ...p })) }, label);
  }
  // A linked pattern as it would join the build: { feature }, or { error }. Without a kind it is linear and has count, x, y
  // and z. A 'circular' one has count, cx and cz, and a 'mirror' axis and at. All but the axis are expressions, and may name
  // parameters.
  draftPattern({ kind, sources, name, axis, ...rest }) {
    if (kind !== undefined && !isKind(kind)) return { error: 'Invalid pattern' };
    for (const id of sources) {
      const b = this.piece(id);
      if (!b) return { error: 'Choose a brick first' };
      if (b.feature) return { error: COPY_LOCKED };
    }
    const f = {
      id: crypto.randomUUID(),
      name: String(name || `Pattern ${this.features.length + 1}`).slice(0, 60),
      ...(kind && { kind }),
      sources: [...sources],
      ...(kind === 'mirror' && { axis: String(axis) }),
    };
    for (const key of patternTexts(f)) f[key] = String(rest[key]);
    return { feature: f };
  }
  // Its copies stay derived from the sources until it's dissolved.
  addPattern(spec) {
    const { feature: f, error } = this.draftPattern(spec);
    return error || this.batch({ features: [...this.features, f] }, `Add ${f.name}`);
  }
  editPattern(id, patch) {
    const f = this.features.find((o) => o.id === id);
    if (!f) return 'That pattern is gone';
    if ('kind' in patch && patch.kind !== f.kind) return 'A pattern keeps its kind';
    return this.batch({ features: this.features.map((o) => (o === f ? { ...o, ...patch } : o)) }, `Edit ${f.name}`);
  }
  // Keeps the copies as ordinary pieces and forgets the link. Of one pattern, or of several as one step.
  dissolvePattern(id, label = null) {
    const ids = new Set([id].flat()),
      gone = this.features.filter((o) => ids.has(o.id));
    if (!gone.length || gone.length < ids.size) return 'That pattern is gone';
    this.transaction(
      () => {
        this.features = this.features.filter((o) => !ids.has(o.id));
        this.bricks = this.bricks.map((b) => (ids.has(b.feature) ? without(b, 'feature') : b));
      },
      label ?? `Dissolve ${gone.length === 1 ? gone[0].name : `${gone.length} patterns`}`,
    );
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
    return this.guarded(() => {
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
  }
  // Dissolves one assembly: its pieces go loose and anything nested inside it comes out a level.
  ungroup(id) {
    const a = this.assemblies.find((a) => a.id === id);
    if (!a) return 'That group is gone';
    // What was inside `a` moves up to where `a` was, or comes loose if `a` was at the top.
    const lifted = (o, key) => (a.parent ? Object.freeze({ ...o, [key]: a.parent }) : without(o, key));
    return this.guarded(() => {
      this.assemblies = this.assemblies
        .map((o) => (o.parent === id ? lifted(o, 'parent') : o))
        .filter((o) => o.id !== id);
      this.bricks = this.bricks.map((b) => (b.assembly === id ? lifted(b, 'assembly') : b));
    }, `Ungroup ${a.name}`);
  }
  // Gravity is a workshop setting, not part of the project, so files never carry it. A file gets the lowest version that
  // says all of it, so an older studio can still open it. Fields this version doesn't know pass through.
  // Without an argument this is the document on the plate; given the snapshot a listener was handed, the build that was left.
  serialize(state = this) {
    const held = HOLDS.some(([key, how]) => how.raises && state[key].length),
      version = versionFor(state.bricks, held, state.plate, state.features);
    const out = {
      format: 'bricklab',
      version,
      name: state.name,
      bricks: state.bricks.map((b) => (version >= 3 && !legible(b) ? readable(b) : given(b))),
    };
    for (const [key, how] of HOLDS) {
      const value = how.write(state[key]);
      if (value !== undefined) out[key] = value;
    }
    if (state.joints?.length) out.joints = state.joints.map((j) => ({ ...j }));
    // From version 6 on that word says something, so one that came from an older file and says nothing is left out.
    if (version >= KIND_VERSION) out.features?.forEach((f, i) => strangeKind(state.features[i]) && delete f.kind);
    // From the version that came with it on, a file always says what the build stands on.
    const { joints, ...extra } = state.extra ?? {};
    // From the version on that has hinges, that word is theirs, and what an older file had under it is left out.
    return {
      ...out,
      ...(version >= HINGE_VERSION ? extra : state.extra),
      ...(version >= PLATE_VERSION && { plate: state.plate }),
    };
  }
}
// The version a file needs: 9 for a hinge part, 8 for a colour or 7 for a part that came with it, 6 for a circular or a
// mirror pattern, 5 for a piece half a stud off, 4 for another plate than the default one, 3 for a part that came with
// that, 2 for groups, parameters and patterns, and otherwise 1.
export const PLATE_VERSION = 4,
  HALF_VERSION = 5,
  KIND_VERSION = 6;
const LATER = new Map(COLORS.filter(([, , since]) => since).map(([, hex, since]) => [hex, since]));
export function versionFor(bricks, held = false, plate = DEFAULT_PLATE, features = []) {
  const since = bricks.reduce((most, b) => Math.max(most, part(b.part).since ?? 0, LATER.get(b.color) ?? 0), 0);
  if (since > KIND_VERSION) return since;
  if (features.some((f) => isKind(f.kind))) return KIND_VERSION;
  if (bricks.some(isHalf)) return HALF_VERSION;
  if (plate !== DEFAULT_PLATE) return PLATE_VERSION;
  return since || (held ? 2 : 1);
}
// What a change to one piece is called.
export function describe(b, patch) {
  const name = fullName(part(b.part)),
    differs = (k) => k in patch && patch[k] !== b[k];
  if (differs('color')) return `Paint ${name}`;
  if (differs('x') || differs('z')) return `Move ${name}`;
  if (differs('r')) return `Rotate ${name}`;
  if (['dx', 'dz'].some((k) => k in patch && none(k, patch[k]) !== none(k, b[k]))) return `Move ${name}`;
  if (differs('y')) return `${patch.y > b.y ? 'Raise' : 'Lower'} ${name}`;
  if (differs('finish')) return `Change the finish of ${name}`;
  if (differs('locked')) return `${patch.locked ? 'Lock' : 'Unlock'} ${name}`;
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
          return b && b.x === c.x && b.y === c.y && b.z === c.z && sameOffset(b, c);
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
function validFeatures(raw, bricks, version) {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) throw Error('Invalid pattern list');
  const ids = new Set(),
    byId = new Map(bricks.map((b) => [b.id, b]));
  // What a pattern of a file may be: one of a kind there is, with a text for each of its numbers. Before version 6 all of
  // them were linear.
  const kinds = version >= KIND_VERSION,
    texts = (f) => patternTexts(kinds ? f : {});
  for (const f of raw) {
    if (
      typeof f?.id !== 'string' ||
      ids.has(f.id) ||
      !Array.isArray(f.sources) ||
      (kinds && 'kind' in f && !isKind(f.kind)) ||
      !texts(f).every((k) => typeof f[k] === 'string') ||
      (kinds && f.kind === 'mirror' && !['x', 'z'].includes(f.axis))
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
  return raw.map((f) =>
    deepFrozen({
      ...f,
      name: String(f.name || 'Pattern').slice(0, 60),
      ...(!kinds && 'kind' in f && { kind: NOT_KIND(f.kind) }),
    }),
  );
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
  // Those whose way up is known to end. A walk stops at one, so groups nested thousands deep are each walked once.
  const byId = new Map(out.map((a) => [a.id, a])),
    ends = new Set();
  for (const a of out) {
    if (a.parent !== undefined && !byId.has(a.parent)) throw Error('An assembly refers to a parent that is missing');
    const seen = new Set([a.id]);
    for (let p = byId.get(a.parent); p && !ends.has(p.id); p = byId.get(p.parent)) {
      if (seen.has(p.id)) throw Error('Assembly parents form a loop');
      seen.add(p.id);
    }
    for (const id of seen) ends.add(id);
  }
  return out;
}
// Why a list of saved views is not one this studio can read or save, or null. A view is where the camera stands and what
// it looks at, in studs from the middle of the plate, under a name.
export function camerasProblem(raw) {
  if (!Array.isArray(raw)) return 'Invalid saved view list';
  if (raw.length > VIEW_LIMIT) return `A build keeps up to ${VIEW_LIMIT} saved views`;
  const ids = new Set(),
    point = (p) => Array.isArray(p) && p.length === 3 && p.every((n) => Number.isFinite(n) && Math.abs(n) <= 1000);
  for (const c of raw) {
    if (c === null || typeof c !== 'object' || Array.isArray(c)) return 'Invalid saved view';
    if (typeof c.id !== 'string' || !c.id || ids.has(c.id)) return 'Invalid or duplicate saved view ID';
    ids.add(c.id);
    if (typeof c.name !== 'string' || !c.name.trim() || c.name.length > 60)
      return 'A saved view needs a name of up to 60 characters';
    if (!point(c.position) || !point(c.target)) return 'A saved view has an invalid position';
    if (Math.hypot(...c.position.map((n, i) => n - c.target[i])) <= 0.001)
      return 'A saved view has to look at something';
    if (c.projection !== undefined && !['perspective', 'orthographic'].includes(c.projection))
      return 'A saved view has an unknown projection';
  }
  return null;
}
// The file versions this studio opens.
export const FILE_VERSIONS = [1, 2, 3, 4, 5, 6, 7, 8, 9];
// What a file or an edit is told that asks for a plate there is not.
const UNKNOWN_PLATE = 'Bricklab does not have a build plate of that size';
// Whether a file of version 3 or later may say this of a piece. A finish nobody knows would not be honoured, and neither
// would an offset that is no half. In versions 1 and 2 they are fields that nobody reads.
const legible = (b) =>
  (!('dx' in b) || b.dx === HALF) && (!('dz' in b) || b.dz === HALF) && (!('finish' in b) || finishOf(b));
// A piece as such a file can have it. A file of version 1 or 2 may have brought such a field along, and once a new
// part joins that build it has to be left out, or the studio would refuse the file that it wrote.
function readable({ ...b }) {
  if (b.dx !== HALF) delete b.dx;
  if (b.dz !== HALF) delete b.dz;
  if (!finishOf(b)) delete b.finish;
  return b;
}
// A piece as a file of version 1 or 2 has it: with what such a file brought along, a 10 that is no offset included.
function given(b) {
  const out = { ...b };
  if (b.dx === NOT_HALF) out.dx = HALF;
  if (b.dz === NOT_HALF) out.dz = HALF;
  return out;
}
// A piece of a file as the studio holds it, or null when the file may not say that of a piece. Versions 3 and 4 came
// before offsets and have none, not even 0.
function received(raw, version) {
  const b = { ...raw };
  if (version < 3) {
    if (b.dx === HALF) b.dx = NOT_HALF;
    if (b.dz === HALF) b.dz = NOT_HALF;
  } else if (version < HALF_VERSION) {
    if ('dx' in b || 'dz' in b) return null;
  } else {
    if (b.dx === 0) delete b.dx;
    if (b.dz === 0) delete b.dz;
  }
  return version < 3 || legible(b) ? b : null;
}
export function validateProject(data, { gravity = DEFAULT_GRAVITY } = {}) {
  if (
    data?.format !== 'bricklab' ||
    !FILE_VERSIONS.includes(data.version) ||
    !Array.isArray(data.bricks) ||
    data.bricks.length > LIMIT
  )
    throw Error('This is not a supported Bricklab project');
  // In a file of an earlier version it is a field of somebody else's, and is kept with the unknown ones.
  const says = data.version >= PLATE_VERSION && data.plate !== undefined,
    plate = says ? data.plate : DEFAULT_PLATE;
  if (says && !PLATES.includes(plate)) throw Error(UNKNOWN_PLATE);
  const assemblies = validAssemblies(data.assemblies),
    known = new Set(assemblies.map((a) => a.id));
  // The rules are asked of an empty model: nothing in a file stood anywhere before.
  const m = new Model(),
    rules = new Model(),
    index = new Map();
  rules.plate = plate;
  const ids = new Set();
  for (const raw of data.bricks) {
    if (typeof raw.id !== 'string' || ids.has(raw.id)) throw Error('Invalid or duplicate brick ID');
    if (raw.assembly !== undefined && !known.has(raw.assembly))
      throw Error('A piece refers to an assembly that is missing');
    const own = received(raw, data.version);
    if (!own) throw Error('Invalid brick');
    const b = deepFrozen(own);
    // Where the piece may lie at all comes first, and then what is in its way there.
    // What a fall left pressed was saved so, and has to open. Check says where it is.
    const refuse = (err) => {
      if (err && ![SIDE_CLASH, OFF_STUDS, STUD_CLASH].includes(err)) throw Error(err);
    };
    refuse(rules.fits(b, null, []));
    refuse(rules.fits(b, null, neighbours(b, index)));
    m.bricks.push(b);
    putIn(index, b);
    ids.add(b.id);
  }
  // An open hinge has to be one, and clear of everything. That nothing holds it is no reason to refuse a file: then it is
  // closed, and the build settles as any other does.
  const hinged = data.version >= HINGE_VERSION && data.joints !== undefined,
    joints = hinged ? readJoints(data.joints) : CLOSED,
    ask = (gravity) => judged({ bricks: m.bricks, assemblies, joints, plate, gravity }, { index });
  if (!joints || (joints.length && ask(false).error)) throw Error('Invalid joint');
  const open = joints.length ? ask(gravity) : null,
    opens = !!open && !open.error;
  // With gravity on, floating pieces settle onto whatever is below them rather than failing the import.
  const settled = opens ? open : gravity ? settle(m.bricks) : { bricks: m.bricks, fallen: 0 },
    out = { name: String(data.name || 'Untitled Build').slice(0, 60), bricks: settled.bricks };
  const parameters = validParameters(data.parameters);
  let features = validFeatures(data.features, out.bricks, data.version);
  if (settled.fallen && features.length) {
    const kept = reconcile(out.bricks, features, parameters);
    out.bricks = kept.bricks;
    features = kept.features;
  }
  if (assemblies.length) out.assemblies = assemblies;
  if (parameters.length) out.parameters = parameters;
  if (features.length) out.features = features;
  if (plate !== DEFAULT_PLATE) out.plate = plate;
  if (opens) out.joints = joints;
  if (open && !opens) out.closed = joints.length;
  const extra = Object.fromEntries(
    Object.entries(data).filter(
      ([k]) => !KNOWN.has(k) && !(k === 'plate' && data.version >= PLATE_VERSION) && !(k === 'joints' && hinged),
    ),
  );
  // What is under a later name is taken when it can be read. Otherwise it stays with the unknown fields as it is, and so
  // does an empty list, which the studio does not write itself.
  if (extra.cameras?.length && !camerasProblem(extra.cameras)) {
    out.cameras = extra.cameras.map((c) => deepFrozen({ ...c }));
    delete extra.cameras;
  }
  if (extra.instructions && !foreignSteps(extra.instructions)) {
    out.instructions = deepFrozen({ ...extra.instructions });
    delete extra.instructions;
  }
  if (Object.keys(extra).length) out.extra = { ...deepFrozen(extra) };
  return out;
}
export function starter(kind = 'blank') {
  const m = new Model();
  m.name = kind === 'blank' ? 'Untitled Build' : kind === 'tower' ? 'Colour Tower' : 'Sunshine Studio';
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
      // The chimney stands on a brick in the roof: a slope has nothing to hold it.
      if (x === 2) add('b22', x, 18, -2, 5);
      else add('s22', x, 18, -2, 1, 2);
      add('s22', x, 18, 0, 1);
    }
    for (let z = 4; z < 13; z += 2) {
      add('t22', -1, 0, z, 8);
    }
    add('b22', 2, 21, -2, 5);
    add('p22', 2, 24, -2, 7);
    for (let y = 0; y < 12; y += 3) add('r22', 8, y, -2, 9);
    for (let z = -3; z <= -1; z += 2) add('b24', 7, 12, z, 4);
    add('r22', 8, 15, -2, 4);
    add('p22', -10, 0, 5, 9);
    add('r22', -10, 1, 5, 4);
    add('p22', -10, 4, 5, 0);
    add('p22', 9, 0, 7, 9);
    add('r22', 9, 1, 7, 4);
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
