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
  fell,
  overlap,
  part,
  reach as groundReach,
  unheld,
} from './model.js';
import { OUT, boxesAt, isHinge, linesOf, mate } from './joints.js';
import { QUARTER, STUD, meets, reach, within } from './pose.js';

export const CLOSED = Object.freeze([]);
// What is said, by what it is said of.
export const HINGE = {
  none: 'These two pieces are not a hinge',
  angle: 'An angle is a number of degrees with at most one decimal',
  one: 'One turned hinge at a time. Set the other one to 0 first.',
  other: 'This hinge turns its other side. Set it to 0 first.',
  together: 'Both sides of this hinge are in one group. Ungroup them first.',
  another: 'Another hinge holds this side where it is.',
  foreign: 'This file keeps something else under "joints", so no hinge can be turned in it',
  apart: 'This would pull a turned hinge apart. Set the hinge to 0 first.',
  way: 'A turned hinge is in the way.',
  closes: 'The hinge needs this space when it closes.',
  studs: 'The studs of the plate are in the way. Lift the turning side off the plate.',
  falls: 'Pieces would fall into a turned hinge. Set the hinge to 0 first.',
  hangs: 'Part of the turning side would have nothing to hold it.',
  gravity: 'Close the hinge, or rest the build on the ground, to turn gravity on.',
  build: 'Set the hinge to 0 to build on this piece.',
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
    turned.some((m) => standing.some((w) => high(m, w) && meets(m, w, px, pz, angle)));
// Why the turning side cannot stand where the frame has it, or null: { error } or { by } with the piece it meets. Its closed
// place is not asked here. `work` counts the pairs of pieces that are looked at.
export function blocked(frame, index, plate, work = { pairs: 0 }) {
  const { side, px, pz, angle } = frame,
    boxes = new Map(),
    ofPiece = (o) => {
      if (!boxes.has(o)) boxes.set(o, boxesAt(bounds(o)));
      return boxes.get(o);
    },
    // On the plate a piece can only stand where the studs of the plate are under its sockets again.
    even = !(angle % (2 * QUARTER)) || (!(angle % QUARTER) && !((px - pz) % STUD));
  for (const t of side) {
    const own = ofPiece(t);
    if (!own.every((box) => box.stud || within(box, px, pz, angle, groundReach(plate))))
      return { error: `The turning side would go ${plate ? 'over the edge of the plate' : 'off the table'}` };
    if (plate && t.y === 0 && !even) return { error: HINGE.studs };
  }
  for (const t of side) {
    const own = ofPiece(t),
      a = bounds(t),
      seen = new Set();
    for (const box of own) {
      const cells = reach(box, px, pz, angle, OUT);
      for (let x = cells.x; x < cells.x2; x++)
        for (let z = cells.z; z < cells.z2; z++)
          for (const o of index.get(cell(x, z)) || []) {
            // Studs come up one plate over the top of a piece.
            if (seen.has(o) || o.y > a.y2 || o.y + part(o.part).h < a.y || side.has(o)) continue;
            seen.add(o);
            work.pairs++;
            if (hit(own, ofPiece(o), frame)) return { by: o };
          }
    }
  }
  return null;
}
// The boxes of the turning side by the cells they can touch, for asking about one standing piece after another.
export function coverOf({ side, px, pz, angle }) {
  const cover = new Map();
  for (const t of side)
    for (const box of boxesAt(bounds(t))) {
      const cells = reach(box, px, pz, angle, OUT);
      for (let x = cells.x; x < cells.x2; x++)
        for (let z = cells.z; z < cells.z2; z++) {
          const k = cell(x, z);
          if (!cover.has(k)) cover.set(k, []);
          cover.get(k).push(box);
        }
    }
  return cover;
}
// Whether a standing piece meets the turning side, or would on its way down to where it is from `above` plates higher.
export function inSwing(b, frame, cover, above = 0) {
  const a = bounds(b),
    boxes = boxesAt(a).map((box) => ({ ...box, y2: box.y2 + 8 * above }));
  for (let x = a.x; x < a.x2; x++)
    for (let z = a.z; z < a.z2; z++) {
      const turned = cover.get(cell(x, z));
      if (turned && hit(turned, boxes, frame)) return true;
    }
  return false;
}

// ---- What is held

// The pieces a chain of holders joins to the ground. Inside each side the lattice says who holds whom. Across, only the hinge
// does, and it holds both ways, as it does when it is closed.
export function heldOpen(bricks, index, { side, links }) {
  const out = new Set(),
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
      next = heldBy(contacts(b, index)).filter((o) => side.has(o) === turns);
    for (const o of [...next, ...(across.get(b) || [])])
      if (!out.has(o)) {
        out.add(o);
        queue.push(o);
      }
  }
  return out;
}

// What an edit has to know of the hinge that was open before it: whose pieces turned, and how the two parts stood.
export const sides = (bricks, frame) => ({
  all: new Set(bricks.map((b) => b.id)),
  turned: new Set([...frame.side].map((b) => b.id)),
  off: frame.off,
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
// What becomes of a build with its hinge open: { bricks, joints, fallen } with whatever fell where it landed, or { error }.
// The closed build is known to fit. `was` is the hinge before the edit, from sides(), or null. `changed` are the pieces the
// edit is refused for if nothing holds them, and `turning` says that the angle is what the edit sets.
export function judged(
  { bricks, assemblies, joints, plate, gravity },
  { index = columns(bricks), was = null, changed = [], turning = false, work } = {},
) {
  const frame = frameOf(bricks, assemblies, joints[0], index),
    { error, side } = frame;
  if (error) return { error: turning || error === HINGE.together || error === HINGE.another ? error : HINGE.apart };
  if (was) {
    if (frame.off !== was.off) return { error: HINGE.apart };
    for (const b of bricks)
      if (was.all.has(b.id) && was.turned.has(b.id) !== side.has(b)) return { error: HINGE.apart };
  }
  const stop = blocked(frame, index, plate, work);
  if (stop) return { error: stop.error ?? (turning ? `Blocked by ${fullName(part(stop.by.part))}.` : HINGE.way) };
  if (!gravity) return { bricks, joints, fallen: 0 };
  const held = heldOpen(bricks, index, frame);
  if (held.size === bricks.length) return { bricks, joints, fallen: 0 };
  if (changed.some((b) => !held.has(b))) return { error: unheld(plate) };
  if (!held.has(frame.a) || [...side].some((b) => !held.has(b))) return { error: turning ? HINGE.hangs : HINGE.falls };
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
// The joints of a file, or null when they cannot be read.
export function readJoints(raw) {
  if (!Array.isArray(raw) || raw.length > 1) return null;
  const [rec] = raw;
  if (raw.length && !(rec && typeof rec.a === 'string' && typeof rec.b === 'string' && Number.isInteger(rec.angle)))
    return null;
  return raw.length ? Object.freeze([Object.freeze({ a: rec.a, b: rec.b, angle: rec.angle })]) : CLOSED;
}
