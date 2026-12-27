// Where an edit made by hand goes into the build. With symmetry on, state.sym, it is made on both sides of the plane as
// one step, and what ends up without a mirror image is said in words. With symmetry off this only passes it on. The rules
// are in ../symmetry.js, and what turns symmetry on and off is in symmetry.js here.
//
// Groups, parameters, linked patterns, fixes and what an assistant does are not mirrored. They come by here as well once
// they are made, since any change of the build does, so what they leave without an image is said too.
import { bothSides, joined, landing, leading, leftAlone, pairing, sourcesOf, UNLIKE } from '../symmetry.js';
import { model, state } from './stage.js';
import { moving, plainly, refused } from '../refusals.js';
import { toast } from './feedback.js';

// Which pieces had their image when the build was last looked at, while symmetry is on.
let pairs = null;
// The edit in progress, or null: the pieces it is about, by id, which of them are pairs, how many images a pattern kept, and
// the pairing it is held against.
let making = null;
// A run of moves of one selection, as when an arrow key is pressed again and again. Which pieces are pairs is settled when
// it begins, so one that goes past the mirror spot of another does not take that along. { key, no, at, revision, held, was }.
let run = null;
const RUN = 1200;
const going = (key) =>
  key && run?.key === key && run.revision === model.revision && performance.now() - run.at < RUN ? run : null;
// The run that a piece is in while its wheel raises and lowers it.
const byWheel = (id) => `wheel:${id}`;
export const heldBy = (id) => (state.sym && going(`${byWheel(id)}:${state.sym.axis}${state.sym.at}`)?.held) || null;
// What was found of the last edit that was looked at: at which revision, how many pieces it reached on the other side,
// what to say of those left alone, and the pieces it added that were asked for.
let last = { revision: null, also: 0, words: null, added: null };
const ofLast = () => (state.sym && last.revision === model.revision ? last : null);

// What a person is told of the model's answer to an edit.
export const told = (why, ops) => refused(why, model, ops);
// Whether the last edit that was made here changed anything. Pieces may be moved to where they are.
let altered = false;
export const changed = () => altered;
// Makes an edit, as Model.batch takes it, and answers why not, or nothing. `plain` makes the same edit without symmetry
// where a shorter way than a batch does it. `lift` is the id of a piece that its wheel raises or lowers: each press is a step
// of its own to undo, and all of them one run. `make` takes the edit, and that of both sides, in place of Model.batch.
export function commit(...edit) {
  const { revision } = model,
    err = onSides(...edit);
  altered = model.revision !== revision;
  return err;
}
function onSides(ops, label, { coalesce = null, lift = null, make = null, plain = null } = {}) {
  const { sym } = state,
    batch = make ?? ((...edit) => model.batch(...edit));
  if (!sym) return told(plain ? plain() : batch(ops, label, coalesce), ops);
  const name = coalesce ?? (lift && byWheel(lift)),
    // Steps of one move are one step to undo as long as the plane stays where it is.
    key = name && `${name}:${sym.axis}${sym.at}`,
    before = going(key),
    no = before ? before.no : (run?.no ?? 0) + 1,
    at = performance.now(),
    both = bothSides(model.bricks, ops, sym, { held: before?.held, keep: sourcesOf(model) });
  if (both.error) return both.error;
  const asked = new Set([...(ops.update ?? []).map((u) => u.id), ...(ops.remove ?? [])]),
    held = before?.held ?? both.pairs,
    was = before?.was ?? pairs;
  making = { asked, held, was, kept: both.kept };
  const theirs = asked.size + (ops.add ?? []).length > 1 ? 'their' : 'its',
    { revision } = model,
    { behind } = state,
    err = batch(both.ops, both.also ? `${label} and ${theirs} mirror image` : label, coalesce && `${key}:${no}`);
  making = null;
  if (err) return told(err, both.ops);
  const done = model.revision !== revision;
  if (done) run = { key, no, at, revision: model.revision, held, was };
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
  return both.error ?? told(model.check(both.ops), both.ops);
}
// The edit as it would be made.
export const sides = (ops) =>
  state.sym ? bothSides(model.bricks, ops, state.sym, { keep: sourcesOf(model) }) : { ops };
// Which of these pieces to copy: with both halves of something picked, the half that was picked first.
export const toCopy = (list) => (state.sym ? leading(model.bricks, list, state.sym) : list);

// What a piece in hand would do at a spot, as { why, ghosts }: why it can't go there, or null, and the pieces to draw.
// `ignore` is the id of the piece that is moved there. The pointer asks with every move, so the answer is kept.
let spot = {};
export function spotFor(b, ignore) {
  if (!state.sym)
    return {
      why: plainly(model.valid(b, ignore), model.bricks, [b], moving(model, [ignore]), model.turned),
      ghosts: b,
    };
  const { part, x, y, z, r, dx, dz, color, finish } = b,
    key = JSON.stringify([part, x, y, z, r, dx, dz, color, finish, ignore, state.sym, model.revision]);
  if (spot.key !== key) {
    const { why, ghosts, gone } = landing(model, b, ignore, state.sym);
    spot = { key, why: plainly(why, model.bricks, ghosts, moving(model, gone), model.turned), ghosts };
  }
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
    was = making?.was ?? pairs,
    alone = was && leftAlone(was, model, state.sym, making?.asked, now, making?.kept),
    met = making && joined(model.bricks, state.sym, making.held),
    // What is said of a pair says already where it is not one of a kind.
    said = [met && alone === UNLIKE ? null : alone, met, behind],
    list = said.filter(Boolean),
    words =
      alone || met ? list.map((text, i) => (i < list.length - 1 ? text.replace(/\.$/, '') : text)).join('. ') : null;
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
