// Tab, and the button beside Place: going round the places near the pointer where the piece in hand could go. They are
// worked out in ../alternatives.js, with a mouse only once Tab asks for them.
//
// With a mouse the choice is kept in session.pick for as long as the solver would give the same answer: a turn, another
// piece, an edit, or a move of the pointer that changes the answer ends it. On a touch screen it belongs to the ghost.
import { LIMIT } from '../model.js';
import { places } from '../alternatives.js';
import { model, session, state } from './stage.js';
import { wouldBeCut } from './visibility.js';

// What the solver was last asked about the piece in hand, and what it said.
let last = null;
const keyOf = (asked, found) => {
  const { part, r, color, ignore, offset, raw, half } = asked;
  return JSON.stringify([part, r, color, ignore, offset, raw, half, found.spot, model.revision]);
};
// The spots there are now. A full build takes no new piece anywhere, and the piece that was pointed at may be gone.
function find(asked) {
  if (model.bricks.length >= LIMIT && !asked.ignore) return [];
  // Pointed at nothing but a frame, it has no other place to go.
  if (asked.frameOnly) return [];
  const target = (asked.target && model.piece(asked.target.id)) || null;
  return places(model, { ...asked, target, cutAway: wouldBeCut }).filter((found) => found.ok);
}
// Takes note of what the solver said, and answers what to go by: that, or the spot that Tab went on to.
export function chosen(asked, found) {
  last = { asked, key: keyOf(asked, found) };
  if (session.pick?.key !== last.key) session.pick = null;
  return session.pick ? session.pick.list[session.pick.i] : found;
}
const sameSpot = (a, b) => ['x', 'y', 'z', 'r', 'dx', 'dz'].every((k) => a[k] === b[k]);
// Goes on to the next spot under the pointer. Answers whether there was one.
export function nextUnderPointer() {
  if (!session.candidate || !last) return false;
  const list = session.pick?.list ?? find(last.asked),
    // Where the solver refuses the spot that was pointed at, that is none of them, and the first is the next.
    at = list.findIndex((found) => sameSpot(found.spot, session.candidate));
  if (!list.length || (list.length === 1 && at === 0)) return false;
  session.pick = { key: last.key, list, i: (at + 1) % list.length };
  return true;
}
// Which spot of how many the piece in hand is at, as { i, n } counted from one, or null when nobody asked. On a touch
// screen `i` is 0 once the ghost was raised, lowered or turned off all of them.
export function spotReport() {
  const { aim } = state;
  if (aim)
    return aim.spots?.length ? { i: aim.spots.findIndex((s) => sameSpot(s, aim)) + 1, n: aim.spots.length } : null;
  const { pick } = session;
  return pick && session.candidate ? { i: pick.i + 1, n: pick.list.length } : null;
}
// The spots round a ghost: worked out afresh when the piece, its turn or the build is another than they were found for.
// `asked` is what the solver was asked when the ghost was aimed.
export function spotsFor(asked, { part, r, spots, found }) {
  const { half } = state,
    key = JSON.stringify([part, asked.r, half, model.revision]);
  if (spots && found === key) return { spots, found };
  return {
    found: key,
    spots: find({ ...asked, part, half }).map((s) => s.spot),
  };
}
// What the solver was asked last.
export const lastAsked = () => last?.asked;
