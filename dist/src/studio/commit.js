// Where an edit made by hand goes into the build. With symmetry on, state.sym, it is made on both sides of the plane as
// one step, and what ends up without a mirror image is said in words. With symmetry off this only passes it on. The rules
// are in ../symmetry.js, and what turns symmetry on and off is in symmetry.js here.
//
// Groups, parameters, linked patterns, fixes and what an assistant does are not mirrored. They come by here as well once
// they are made, since any change of the build does, so what they leave without an image is said too.
import { bothSides, landing, leading, leftAlone, pairing } from '../symmetry.js';
import { model, state } from './stage.js';
import { toast } from './feedback.js';

// Which pieces had their image when the build was last looked at, while symmetry is on.
let pairs = null;
// The pieces the edit in progress is about, by id.
let asked = new Set();
// What was found of the last edit that was looked at: at which revision, how many pieces it reached on the other side,
// what to say of those left alone, and the pieces it added that were asked for.
let last = { revision: null, also: 0, words: null, added: null };
const ofLast = () => (state.sym && last.revision === model.revision ? last : null);

// Makes an edit, as Model.batch takes it, and answers why not, or nothing. `plain` makes the same edit without symmetry
// where a shorter way than a batch does it.
export function commit(ops, label, { coalesce = null, plain = () => model.batch(ops, label, coalesce) } = {}) {
  const { sym } = state;
  if (!sym) return plain();
  const both = bothSides(model.bricks, ops, sym);
  if (both.error) return both.error;
  asked = new Set([...(ops.update ?? []).map((u) => u.id), ...(ops.remove ?? [])]);
  const theirs = asked.size + (ops.add ?? []).length > 1 ? 'their' : 'its',
    { revision } = model,
    { behind } = state,
    err = model.batch(
      both.ops,
      both.also ? `${label} and ${theirs} mirror image` : label,
      // Steps of one move are one step to undo as long as the plane stays where it is.
      coalesce && `${coalesce}:${sym.axis}${sym.at}`,
    );
  asked = new Set();
  if (err) return err;
  const done = model.revision !== revision;
  last = {
    revision: model.revision,
    words: done ? last.words : null,
    also: done ? both.also : 0,
    theirs,
    added: model.lastAdded.slice(0, (ops.add ?? []).length),
    // Whether an image is out of sight now, behind the section plane, and was not before.
    hidden: images(both.ops, ops).some((id) => state.behind.has(id) && !behind.has(id)),
  };
}
// The ids of the pieces that an edit reached or added on the other side. It has been made.
function images(made, ops) {
  const named = new Set((ops.update ?? []).map((u) => u.id));
  return [
    ...made.update.map((u) => u.id).filter((id) => !named.has(id)),
    ...model.lastAdded.slice((ops.add ?? []).length),
  ];
}
// The ids of the pieces that the last edit was asked to add. Their images are not among them.
export const added = () => ofLast()?.added ?? model.lastAdded;
// Why an edit would be refused, or null.
export function trial(ops) {
  const both = sides(ops);
  return both.error ?? model.check(both.ops);
}
// The edit as it would be made.
export const sides = (ops) => (state.sym ? bothSides(model.bricks, ops, state.sym) : { ops });
// Which of these pieces to copy: with both halves of something picked, the half that was picked first.
export const toCopy = (list) => (state.sym ? leading(model.bricks, list, state.sym) : list);

// What a piece in hand would do at a spot, as { why, ghosts }: why it can't go there, or null, and the pieces to draw.
// `ignore` is the id of the piece that is moved there. The pointer asks with every move, so the answer is kept.
let spot = {};
export function spotFor(b, ignore) {
  if (!state.sym) return { why: model.valid(b, ignore), ghosts: b };
  const { part, x, y, z, r, dx, dz, color, finish } = b,
    key = JSON.stringify([part, x, y, z, r, dx, dz, color, finish, ignore, state.sym, model.revision]);
  if (spot.key !== key) spot = { key, ...landing(model, b, ignore, state.sym) };
  return spot;
}

// Called after every change of the build, and when the plane has changed. `behind` is what was said of pieces that the
// edit put behind the section plane, which is said with it.
export function followSymmetry(behind = null) {
  if (!state.sym) {
    pairs = null;
    return;
  }
  const now = pairing(model.bricks, state.sym),
    alone = pairs && leftAlone(pairs, model, state.sym, asked, now),
    words = alone && behind ? `${alone.replace(/\.$/, '')}. ${behind}` : alone;
  pairs = now;
  last = { revision: model.revision, also: 0, words, added: null };
  if (words) toast(words);
}
export function planeChanged() {
  pairs = null;
  followSymmetry();
}
// What to say of the last edit: what it left without an image, where it did, and otherwise `message`, with a word about
// the other side.
export const leftOut = () => ofLast()?.words ?? null;
export function onBothSides(message) {
  const { also, theirs, hidden } = ofLast() ?? {};
  if (hidden) return `${message}. ${theirs === 'its' ? 'Its' : 'Their'} mirror image went behind the section plane`;
  return also ? `${message}, and ${theirs} mirror image` : message;
}
