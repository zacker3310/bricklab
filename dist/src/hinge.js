// A build with its hinge open. Every piece keeps the place it has with the hinge closed, and the model goes on asking the
// lattice about that. Here is the rest: which pieces turn, what is in their way, what is held and what falls. Nothing in
// this file runs for a build without an open hinge, but for hingedTo(), which only a hinge part asks.
//
// `joints` is a list of one record, { a, b, angle }: piece a stands, and piece b turns with all of its top-level group, by
// so many tenths of a degree. Closed is no record at all.
import {
  bounds,
  cell,
  columns,
  dropped,
  fullName,
  heldBy,
  contacts,
  deepFrozen,
  fell,
  overlap,
  part,
  reach as groundReach,
  sameSpot,
  unheld,
} from './model.js';
import { mirrored } from './cad.js';
import { OUT, boxesAt, isHinge, linesOf, mate } from './joints.js';
import { PLATE, QUARTER, STUD, meets, reach, within } from './pose.js';

export const CLOSED = Object.freeze([]);
// What is said, by what it is said of.
export const HINGE = {
  none: 'These two pieces are not a hinge',
  angle: 'An angle is a number of degrees with at most one decimal',
  one: 'One turned hinge at a time. Close the other one first.',
  other: 'This hinge turns its other side. Close it first.',
  together: 'Both sides of this hinge are in one group. Ungroup them first.',
  both: 'These are both sides of a turned hinge. Close the hinge first.',
  another: 'Another hinge holds this side where it is.',
  bad: 'Invalid joint',
  copy: 'A copy of a pattern does not turn. Dissolve the pattern first.',
  mirror: 'The mirror image of this hinge would not turn, so it cannot be mirrored.',
  foreign: 'This file keeps something else under "joints", so no hinge can be turned in it',
  apart: 'This would pull a turned hinge apart. Close the hinge first.',
  way: 'A turned hinge is in the way.',
  closes: 'The hinge needs this space when it closes.',
  studs: 'The studs of the plate are in the way. Lift the turning side off the plate.',
  falls: 'Pieces would fall into a turned hinge. Close the hinge first.',
  loose: 'Not all of the turned hinge would be held. Close the hinge first.',
  hangs: 'Part of the turning side would have nothing to hold it.',
  // Said after what stopped a turn or what fell, where that was a piece the builder may have meant to turn.
  grouped: 'Only pieces grouped with the turning part turn with it.',
  gravity: 'Close the hinge, or rest the build on the ground, to turn gravity on.',
  // Said, and no refusal: a build that is opened is let settle.
  closed: 'The hinge was closed, because nothing held its turning side.',
  build: 'Close the hinge to build on this piece.',
};
// Thrown where an edit made in a function of the caller's own cannot be, so that all of it is taken back.
export class Refused extends Error {}
// An angle as it is read, in degrees.
export const degrees = (a) => String(a / 10);

// The hinge that piece b makes with piece a, for b to turn, or null.
export function mateOf(a, b) {
  if (!isHinge(a) || !isHinge(b)) return null;
  const lines = linesOf(b, bounds(b));
  for (const p of linesOf(a, bounds(a)))
    for (const q of lines) {
      const found = mate(p, q);
      if (found) return found;
    }
  return null;
}
// The pieces that a hinge part makes a hinge with. They are in the four cells round its line.
export function hingedTo(b, index) {
  const out = new Set();
  for (const { px, pz } of linesOf(b, bounds(b)))
    for (const x of new Set([Math.floor((px - 1) / STUD), Math.floor(px / STUD)]))
      for (const z of new Set([Math.floor((pz - 1) / STUD), Math.floor(pz / STUD)]))
        for (const o of index.get(cell(x, z)) || []) if (o !== b && isHinge(o) && mateOf(o, b)) out.add(o);
  return out;
}

// The top-level group of a piece, as Model.members() has it, or the piece alone.
function sideOf(bricks, assemblies, b) {
  const byId = new Map(assemblies.map((a) => [a.id, a])),
    tops = new Map(),
    top = (id) => {
      if (!tops.has(id)) {
        let a = byId.get(id);
        while (a?.parent) a = byId.get(a.parent);
        tops.set(id, a);
      }
      return tops.get(id);
    },
    own = b.assembly === undefined ? undefined : top(b.assembly);
  return new Set(own ? bricks.filter((o) => o.assembly !== undefined && top(o.assembly) === own) : [b]);
}
// An open hinge: { a, b, angle, px, pz, lo, hi, side }, with `side` the pieces that turn and `links` the pairs of pieces, one
// of each side, that hold each other on the line. Or { error }.
export function frameOf(bricks, assemblies, { a: stands, b: turns, angle }, index = columns(bricks)) {
  const [a, b] = [stands, turns].map((id) => bricks.find((o) => o.id === id)),
    found = a && b && a !== b && mateOf(a, b);
  if (!found) return { error: HINGE.none };
  if (!Number.isInteger(angle)) return { error: HINGE.angle };
  const { lo, hi } = found;
  if (!angle || angle < lo || angle > hi)
    return { error: `This hinge turns from ${degrees(lo)} to ${degrees(hi)} degrees` };
  const side = sideOf(bricks, assemblies, b),
    links = [];
  if (side.has(a)) return { error: HINGE.together };
  // A pattern numbers its copies again when its sources change, so no record can go by the id of one.
  if (a.feature || [...side].some((o) => o.feature)) return { error: HINGE.copy };
  for (const o of side) {
    if (!isHinge(o)) continue;
    for (const p of hingedTo(o, index)) {
      if (side.has(p)) continue;
      const other = mateOf(p, o);
      if (other.px !== found.px || other.pz !== found.pz || angle < other.lo || angle > other.hi)
        return { error: HINGE.another };
      links.push([p, o]);
    }
  }
  return { a, b, angle, ...found, side, links };
}

// ---- What is in the way

const high = (p, q) => p.y < q.y2 && q.y < p.y2,
  hit = (turned, standing, { px, pz, angle }) =>
    turned.some((m) => standing.some((w) => high(m, w) && meets(m, w, px, pz, angle))),
  // Studs come up one plate over the top of a piece. `a` and `o` are bounds.
  level = (a, o) => o.y <= a.y2 && a.y <= o.y2,
  // The box of a whole piece in twentieths. Side studs reach out of it, and the cells round it are taken with room for those
  // of both pieces.
  whole = (a) => ({ x: (a.X * STUD) / 2, z: (a.Z * STUD) / 2, x2: (a.X2 * STUD) / 2, z2: (a.Z2 * STUD) / 2 }),
  around = (a, { px, pz, angle }) => reach(whole(a), px, pz, angle, 2 * OUT),
  // Of two pieces in the way the lower one is named, then the one with the lesser x, then z. Two that share a corner, as a
  // pane and its frame do, go by their part.
  before = (a, b, p, q) => a.y - b.y || a.X - b.X || a.Z - b.Z || (p.part < q.part ? -1 : 1);
// Why the turning side cannot stand where the frame has it, or null: { error } or { by } with the piece it meets. Its closed
// place is not asked here. `work.asked` counts how often a piece is looked at.
export function blocked(frame, index, plate, work = { asked: 0 }) {
  const { side, px, pz, angle } = frame,
    // The pieces that stand, by the cell, for the cells the turning side comes to. Its own columns are gone through once.
    others = new Map(),
    standing = (k) => {
      if (!others.has(k)) {
        const list = index.get(k) || [];
        work.asked += list.length;
        others.set(
          k,
          list.filter((o) => !side.has(o)).map((o) => ({ o, a: bounds(o) })),
        );
      }
      return others.get(k);
    },
    far = groundReach(plate),
    over = (box) => !within(box, px, pz, angle, far),
    // On the plate a piece can only stand where the studs of the plate are under its sockets again.
    even = !(angle % (2 * QUARTER)) || (!(angle % QUARTER) && !((px - pz) % STUD));
  for (const t of side) {
    const a = bounds(t);
    if (over(whole(a)) && boxesAt(a).some(over))
      return { error: `The turning side would go ${plate ? 'over the edge of the plate' : 'off the table'}` };
  }
  if (plate && !even && [...side].some((t) => t.y === 0)) return { error: HINGE.studs };
  let first = null;
  for (const t of side) {
    const a = bounds(t),
      cells = around(a, frame),
      seen = new Set();
    let own = null;
    for (let x = cells.x; x < cells.x2; x++)
      for (let z = cells.z; z < cells.z2; z++)
        for (const s of standing(cell(x, z))) {
          work.asked++;
          if (seen.has(s.o) || !level(a, s.a)) continue;
          seen.add(s.o);
          if (first && before(first.a, s.a, first.o, s.o) < 0) continue;
          if (hit((own ??= boxesAt(a)), boxesAt(s.a), frame)) first = s;
        }
  }
  return first && { by: first.o };
}
// The pieces of the turning side by the cells they can touch, for asking about one standing piece after another.
export function coverOf(frame) {
  const cover = new Map();
  for (const t of frame.side) {
    const a = bounds(t),
      piece = { a, boxes: null },
      cells = around(a, frame);
    for (let x = cells.x; x < cells.x2; x++)
      for (let z = cells.z; z < cells.z2; z++) {
        const k = cell(x, z);
        if (!cover.has(k)) cover.set(k, []);
        cover.get(k).push(piece);
      }
  }
  return cover;
}
// Whether a standing piece meets the turning side, or would on its way down to where it is from `above` plates higher.
export function inSwing(b, frame, cover, above = 0) {
  const a = bounds(b),
    way = { y: a.y, y2: a.y2 + above },
    seen = new Set();
  let boxes = null;
  for (let x = a.x; x < a.x2; x++)
    for (let z = a.z; z < a.z2; z++)
      for (const t of cover.get(cell(x, z)) || []) {
        if (seen.has(t) || !level(way, t.a)) continue;
        seen.add(t);
        boxes ??= boxesAt(a).map((box) => ({ ...box, y2: box.y2 + PLATE * above }));
        if (hit((t.boxes ??= boxesAt(t.a)), boxes, frame)) return true;
      }
  return false;
}

// ---- What is held

// The pieces by the cells they cover, as columns() has them, and by height as well: near(b) is an index for asking about b,
// with only what comes near its height in it. A dense build has a hundred pieces over one cell, and b touches two.
const BAND = 8;
function byHeight(bricks) {
  const index = new Map(),
    bands = (b) => [Math.floor(b.y / BAND), Math.floor((b.y + part(b.part).h) / BAND)];
  for (const b of bricks) {
    const a = bounds(b),
      [low, high] = bands(b);
    for (let n = low; n <= high; n++) {
      if (!index.has(n)) index.set(n, new Map());
      const cells = index.get(n);
      for (let x = a.x; x < a.x2; x++)
        for (let z = a.z; z < a.z2; z++) {
          const k = cell(x, z);
          if (!cells.has(k)) cells.set(k, []);
          cells.get(k).push(b);
        }
    }
  }
  return (b) => {
    const [low, high] = bands(b);
    if (low === high) return index.get(low);
    const levels = Array.from({ length: high - low + 1 }, (_, i) => index.get(low + i));
    return { get: (k) => levels.flatMap((cells) => cells.get(k) || []) };
  };
}
// The pieces a chain of holders joins to the ground. Inside each side the lattice says who holds whom. Across, only the hinge
// does, and it holds both ways, as it does when it is closed.
export function heldOpen(bricks, { side, links }) {
  const out = new Set(),
    near = byHeight(bricks),
    queue = bricks.filter((b) => b.y === 0),
    across = new Map();
  for (const [p, o] of links)
    for (const [from, to] of [
      [p, o],
      [o, p],
    ])
      across.set(from, [...(across.get(from) || []), to]);
  for (const b of queue) out.add(b);
  while (queue.length) {
    const b = queue.pop(),
      turns = side.has(b),
      next = heldBy(contacts(b, near(b))).filter((o) => side.has(o) === turns);
    for (const o of [...next, ...(across.get(b) || [])])
      if (!out.has(o)) {
        out.add(o);
        queue.push(o);
      }
  }
  return out;
}

// What an edit has to know of the hinge that was open before it: which pieces there were, whose turned, how the two parts
// stood, and on what.
export const sides = (bricks, frame, { plate, gravity }) => ({
  all: new Map(bricks.map((b) => [b.id, b])),
  turned: new Set([...frame.side].map((b) => b.id)),
  ...{ off: frame.off, angle: frame.angle, plate, gravity },
});
// Whether each of these pieces was there before, where it is now.
export const unmoved = ({ all }, bricks) =>
  bricks.every((b) => {
    const o = all.get(b.id);
    return o === b || (o && sameSpot(o, b));
  });
// The joints a build keeps when an edit leaves it with these pieces: the record, none when the turning side went as a whole,
// or { error }.
export function carriedOn(joints, was, bricks) {
  const left = new Set(bricks.map((b) => b.id)),
    [{ b }] = joints;
  // That piece a is gone as well, whoever asks for the frame will find.
  if (left.has(b)) return joints;
  for (const id of was.turned) if (left.has(id)) return { error: HINGE.apart };
  return CLOSED;
}
// Whether something that is not in the group of a piece stands on the studs of that group. It does not turn with it.
export function carries(model, id) {
  const index = columns(model.bricks),
    side = new Set(model.members(id));
  return [...side].some((o) => [...contacts(model.piece(o), index).gripAbove.keys()].some((p) => !side.has(p.id)));
}
// Why a hinge does not turn: a piece is in the way. One that grips the turning side looks as if it belonged to it.
function blockedBy(b, side, index) {
  const { gripBelow, gripAbove, beside } = contacts(b, index),
    gripped = [...gripBelow.keys(), ...gripAbove.keys(), ...beside].some((o) => side.has(o));
  return `Blocked by ${fullName(part(b.part))}.${gripped ? ` ${HINGE.grouped}` : ''}`;
}
// What becomes of a build with its hinge open: { bricks, joints, fallen } with whatever fell where it landed, or { error }.
// The closed build is known to fit. `was` is the hinge before the edit, from sides(), or null. `changed` are the pieces the
// edit is refused for if nothing holds them, and `turning` says that the angle is what the edit sets.
export function judged(
  { bricks, assemblies, joints, plate, gravity },
  { index = columns(bricks), was = null, changed = [], turning = false, work = { asked: 0, walked: 0 } } = {},
) {
  const frame = frameOf(bricks, assemblies, joints[0], index),
    { error, side } = frame;
  // What is open was not in one group, so an edit would make it one.
  if (error === HINGE.together && !turning) return { error: HINGE.both };
  if (error) return { error: turning || error === HINGE.another ? error : HINGE.apart };
  if (was) {
    if (frame.off !== was.off) return { error: HINGE.apart };
    for (const b of bricks)
      if (was.all.has(b.id) && was.turned.has(b.id) !== side.has(b)) return { error: HINGE.apart };
  }
  // Where nothing has moved and nothing has come, nothing has come into the way unless the angle or the plate is another,
  // and what was held is held still, at any angle, unless something has gone.
  const still = !!was && unmoved(was, bricks),
    clear = still && was.angle === joints[0].angle && was.plate === plate,
    stop = clear ? null : blocked(frame, index, plate, work);
  if (stop?.error) return stop;
  if (stop) return { error: turning ? blockedBy(stop.by, side, index) : HINGE.way };
  if (!gravity || (still && was.gravity && was.all.size === bricks.length)) return { bricks, joints, fallen: 0 };
  work.walked = bricks.length;
  const held = heldOpen(bricks, frame);
  if (held.size === bricks.length) return { bricks, joints, fallen: 0 };
  if (changed.some((b) => !held.has(b))) return { error: unheld(plate) };
  if (!held.has(frame.a) || [...side].some((b) => !held.has(b))) return { error: turning ? HINGE.hangs : HINGE.loose };
  // The rest falls as it would if the turning side were not there, and may not meet it on the way, nor end where it closes.
  const standing = bricks.filter((b) => !side.has(b)),
    loose = new Set(standing.filter((b) => !held.has(b))),
    down = dropped(standing, loose, columns(standing)).bricks,
    cover = coverOf(frame),
    landed = new Map();
  for (const [i, b] of standing.entries()) {
    if (down[i] === b) continue;
    landed.set(b, down[i]);
    const a = bounds(down[i]);
    if (inSwing(down[i], frame, cover, b.y - down[i].y)) return { error: HINGE.falls };
    for (let x = a.x; x < a.x2; x++)
      for (let z = a.z; z < a.z2; z++)
        for (const o of index.get(cell(x, z)) || [])
          if (side.has(o) && overlap(a, bounds(o))) return { error: HINGE.falls };
  }
  const after = bricks.map((b) => landed.get(b) ?? b);
  // Where a part that turns has come down there may be one hinge more than there was.
  if ([...landed.keys()].some(isHinge) && frameOf(after, assemblies, joints[0]).error) return { error: HINGE.falls };
  return { bricks: after, joints, fallen: fell(bricks, after) };
}
// Why the image of these pieces across a plane is not to be had, or null: two of them are a closed hinge, and their images
// are none. `images` are the pieces as they would stand, in the same order. An edit that parts them in any other way moves
// two pieces, which nobody has to be kept from.
export function partsHinge(list, images) {
  const hinges = list.filter(isHinge);
  if (hinges.length < 2) return null;
  // A piece that is none is refused as such, where every piece of an edit is asked about.
  if (images.some((b) => !part(b.part) || ![0, 1, 2, 3].includes(b.r))) return null;
  const index = columns(hinges),
    image = new Map(list.map((b, i) => [b, images[i]])),
    // How one of two pieces stands from the other.
    from = (a, b) => {
      const [p, q] = [a, b].map(bounds);
      return [a.part, b.part, a.r, b.r, q.X - p.X, q.y - p.y, q.Z - p.Z].join();
    };
  for (const b of list)
    if (isHinge(b))
      for (const a of hingedTo(b, index)) {
        const [p, q] = [image.get(a), image.get(b)];
        if (mateOf(p, q)) continue;
        const mirror = (axis) => mirrored([a, b], axis).map(({ patch }, i) => ({ ...[a, b][i], ...patch }));
        if (['x', 'z'].some((axis) => from(...mirror(axis)) === from(p, q))) return HINGE.mirror;
      }
  return null;
}
const plain = (o) => typeof o === 'object' && o !== null && !Array.isArray(o);
export const isList = (joints) => Array.isArray(joints) && Array.from(joints).every(plain);
// The joints of a file, or null when they cannot be read. A record keeps whatever else it holds.
export function readJoints(raw) {
  if (!isList(raw) || raw.length > 1) return null;
  const [rec] = raw;
  if (raw.length && !(typeof rec.a === 'string' && typeof rec.b === 'string' && Number.isInteger(rec.angle)))
    return null;
  return raw.length ? Object.freeze([deepFrozen({ ...rec })]) : CLOSED;
}
