// Why something was refused, in words for the person who asked. The rules in model.js answer in a few short sentences that
// assistants, files and tests go by as well, so those stay as they are, and what a person reads is made of them here. No
// words of the browser's own, such as a JSON parser's, get past this module.
import { LIMIT, STUD_CLASH, bounds, fullName, overlap, part } from './model.js';
import { HINGE } from './hinge.js';
import { isNewer } from './shelf.js';
import { bothSides, sourcesOf } from './symmetry.js';
import { tweak } from './wheel.js';

export const OCCUPIED = 'Space is occupied';
const NO_BUILD = 'This file is not a Bricklab build.';

// Why a file was not opened. `err` is what came of reading it, and `doc` what was in it, where it could be read at all.
export function fileRefusal(err, doc) {
  if (doc?.format !== 'bricklab') return NO_BUILD;
  if (isNewer(doc)) return 'This file was saved by a newer version of Bricklab. Update to open it.';
  if (!Array.isArray(doc.bricks)) return NO_BUILD;
  if (doc.bricks.length > LIMIT)
    return `This file has more than the ${LIMIT.toLocaleString('en-US')} pieces a build may hold, so it was not opened.`;
  const broken = doc.bricks.some((b) => !b || typeof b !== 'object');
  if (broken || err?.message === 'Invalid brick' || err?.message === 'Invalid or duplicate brick ID')
    return 'This file has a piece that cannot be read, so it was not opened.';
  if (err?.message === OCCUPIED) return 'Two pieces of this file are in the same space, so it was not opened.';
  // The bare table has an edge as well, a long way off.
  if (err?.message === 'Outside the build plate')
    return 'This file has a piece off the build plate, so it was not opened.';
  if (err?.message === 'Outside the build space')
    return 'This file has a piece outside the build space, so it was not opened.';
  if (err?.message === HINGE.bad) return 'What this file says of a turned hinge cannot be, so it was not opened.';
  // The rules throw plain errors. Any other kind is the browser's.
  return err?.constructor === Error
    ? `Could not open this file: ${err.message.replace(/\.$/, '')}.`
    : 'This file has something in it that cannot be read, so it was not opened.';
}
// The same for a build of the library, as the end of a sentence. The library passes the first error on as the cause.
export function reasonOf(err) {
  const first = err.cause ?? err;
  return first.constructor === Error || first === err ? err.message : 'something in it cannot be read';
}

const named = (b) => {
  const name = fullName(part(b.part)).toLowerCase();
  return `${/^[aeiou]/.test(name) ? 'an' : 'a'} ${name}`;
};
// A piece that is refused because of its studs, and only goes to one kind of place: what that is, and what to do.
function belongs(b, bricks) {
  const p = part(b.part),
    name = fullName(p),
    kind = /^Window pane /.test(name) ? ['pane', 'window'] : /^Door leaf /.test(name) ? ['door leaf', 'door'] : null;
  if (kind) {
    // The lintel and the sill of a frame are a plate each.
    const frame = bricks.some(
      (o) => /^(Window|Door) frame /.test(fullName(part(o.part))) && part(o.part).h === p.h + 2,
    );
    return `A ${kind[0]} goes into a ${kind[1]} frame. ${frame ? 'Point at the frame.' : 'Place the frame first.'}`;
  }
  if (/^Bracket .*, down$/.test(name))
    return `This bracket hangs over the edge of a piece. ${bricks.length ? 'Point at the edge of one.' : 'Place that piece first.'}`;
  return null;
}
// The ids of the pieces that would no longer be where they are once those in `ids` have gone: the copies that a pattern
// makes of them go along.
export function moving({ bricks, features }, ids) {
  const gone = new Set(ids),
    led = new Set(features.filter((f) => f.sources.some((id) => gone.has(id))).map((f) => f.id));
  if (led.size) for (const b of bricks) if (led.has(b.feature)) gone.add(b.id);
  return gone;
}
// What a person is told of `why`, an answer of the model about `pieces` as they would be. `gone` are the ids of the pieces
// that would no longer be where they are, and none of those is named. What is named stays and is in the way of one of
// `pieces`. Where nothing is, as when a copy of a pattern is what has no room, nothing is named. `turned` are the ids of what
// an open hinge has turned away, as Model.turned gives them: to a piece that stands, none of those is in the way where it
// would be with the hinge closed.
export function plainly(why, bricks, pieces, gone = [], turned = null) {
  if (why !== OCCUPIED && why !== STUD_CLASH) return why;
  const left = new Set(gone),
    others = bricks.filter((o) => !left.has(o.id));
  if (why === STUD_CLASH) return (pieces.length === 1 && belongs(pieces[0], others)) || why;
  const placed = pieces.map((b) => ({ box: bounds(b), turns: !!turned?.has(b.id) })),
    inWay = others.find((o) => {
      const box = bounds(o);
      return placed.some((a) => (a.turns || !turned?.has(o.id)) && overlap(a.box, box));
    });
  return inWay ? `${OCCUPIED} by ${named(inWay)}` : why;
}
// The same of an edit, as Model.batch takes it, with all that it does on both sides of a plane in it.
export function refused(why, model, { add = [], update = [], remove = [] }) {
  if (!why) return why;
  const going = new Set([...update.map(({ id }) => id), ...remove]),
    led = new Set(model.features.filter((f) => f.sources.some((id) => going.has(id))).map((f) => f.id)),
    // Copies in the edit whose source is in it too are made anew from that, and do not go where the edit says.
    pieces = [
      ...add,
      ...update.map(({ id, patch }) => ({ ...model.piece(id), ...patch })).filter((b) => !led.has(b.feature)),
    ];
  return plainly(why, model.bricks, pieces, moving(model, going), model.turned);
}
// The same of a slot of the piece wheel that is dimmed for `b`. `sym` and `held` are those that blockedSlots() was asked with.
export function slotWhy(model, b, slot, why, sym = null, held = null) {
  if (why !== OCCUPIED && why !== STUD_CLASH) return why;
  const ops = { update: [{ id: b.id, patch: tweak(slot, b) }] },
    both = sym ? bothSides(model.bricks, ops, sym, { held, keep: sourcesOf(model) }) : { ops };
  return refused(why, model, both.ops ?? ops);
}
