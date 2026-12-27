// Placing in the world: where the piece in hand would go under the pointer, the ghost that previews it, and what a
// plain click does with each tool.
import { LIMIT, LIMIT_REACHED, describe, fullName, part } from '../model.js';
import { putAt } from '../cad.js';
import { solve } from '../snap.js';
import { outOfSight, sectionSide } from '../view.js';
import { model, session, state, hud, world } from './stage.js';
import { armed } from '../wheel.js';
import { toast, clickSound } from './feedback.js';
import { addSel, brickOf, carry, select, showSelection, setSel } from './selection.js';
import { openWheel, applySticky } from './wheel-actions.js';
import { aimOrPlace, ignoreId } from './aim.js';
import { added, commit, leftOut, spotFor } from './commit.js';
import { withFallen } from './transform.js';
import { lastPointerType } from './pointer.js';
import { orBehind } from './inside.js';
import { closeViewPanel, lookOnly, picking } from './view-actions.js';
import { pickStep } from './step-edit.js';
import { pickOne, pressArmed } from './edit-actions.js';
import { chosen } from './spots.js';
import { used } from './catalog-actions.js';

let lastSolve = null;
const placed = () => added().at(-1);
// Puts a new piece into the build, as Model.add does.
export const place = (b) => commit({ add: [b] }, `Place ${fullName(part(b.part))}`, { plain: () => model.add(b) });
// Gives one piece of the build other values, as Model.update does. `lift` is for the wheel: see commit().
export const change = (b, patch, lift = null) =>
  commit({ update: [{ id: b.id, patch }] }, describe(b, patch), { lift, plain: () => model.update(b.id, patch) });
// Drops a carried piece (Move) or a copy of it (Copy) where the pointer points. A sticky Copy keeps the copy in hand.
function dropCarried() {
  const c = state.carry,
    { revision } = model;
  session.candidate = makeCandidate(session.lastPointer.x, session.lastPointer.y);
  if (!session.candidate) return;
  const from = c.mode === 'move' && brickOf(c.id),
    err = from ? change(from, putAt(from, session.candidate)) : place(session.candidate);
  if (err) {
    toast(err);
    return;
  }
  clickSound();
  if (!(c.mode === 'copy' && state.sticky?.id === 'copy')) carry(null);
  toast(
    leftOut() ??
      (c.mode === 'move'
        ? orBehind(c.id, withFallen('Moved'), 'Moved')
        : orBehind(placed(), withFallen('Copy placed'), 'Copied')),
    // Put back where it was, it is no edit that could be undone.
    model.revision !== revision && 'undo',
  );
  updatePreview();
}
// Where the piece in hand would go: the Build piece, or a carried piece (Move/Copy) with its own shape, colour and turn.
export function makeCandidate(x, y) {
  const ray = world.rayAt(x, y),
    // With nothing at all under the pointer, not even the ground, it may still look through a frame.
    away = (from, along) => from + along * 1e4,
    hit = world.hit(x, y) ?? {
      point: { x: away(ray.origin.x, ray.dir.x), y: away(ray.origin.y, ray.dir.y), z: away(ray.origin.z, ray.dir.z) },
      dir: ray.dir,
      frameOnly: true,
    };
  const c = state.carry,
    finish = c ? c.finish : state.finish,
    ignore = c?.mode === 'move' ? c.id : null,
    id = c ? c.part : state.part,
    target = hit.id && hit.id !== ignore ? brickOf(hit.id) : null,
    asked = {
      part: id,
      r: c ? c.r : state.rotation,
      color: c ? c.color : state.color,
      target,
      point: hit.point,
      dir: hit.dir,
      eye: ray.origin,
      unseen: outOfSight(state),
      frameOnly: hit.frameOnly,
      ignore,
      offset: session.heightOffset,
      raw: session.noSnap,
      half: state.half,
    },
    solved = solve(model, asked);
  if (!solved) return null;
  const found = chosen(asked, solved);
  lastSolve = found;
  return { part: id, color: c ? c.color : state.color, ...(finish && { finish }), ...found.spot };
}
const behind = (b) => !!state.view.section && sectionSide(b, state.view.section, world.extents) < 0;
export function updatePreview() {
  if (state.fix) {
    world.preview(state.fix.ghosts, true);
    return;
  }
  if (state.aim) {
    world.preview(state.modal || state.wheel ? null : spotFor(state.aim, ignoreId()).ghosts, state.aim.ok);
    return;
  }
  if (
    lookOnly() ||
    armed(state.sticky) ||
    lastPointerType !== 'mouse' ||
    !session.lastPointer ||
    state.modal ||
    state.wheel ||
    hud.hit(session.lastPointer.x, session.lastPointer.y) ||
    !(state.tool === 'build' || state.carry)
  ) {
    session.candidate = null;
    world.preview(null);
    world.marks(null);
    if (state.snapWhy) {
      state.snapWhy = '';
      hud.dirty = true;
    }
    return;
  }
  session.candidate = makeCandidate(session.lastPointer.x, session.lastPointer.y);
  // A full build takes no new piece anywhere. One that only moves is already counted.
  const full = model.bricks.length >= LIMIT && state.carry?.mode !== 'move',
    // With symmetry on both sides have to be free, and the piece that is moved may go where its image was.
    both = state.sym && session.candidate && spotFor(session.candidate, ignoreId()),
    ok = !!session.candidate && (both ? !both.why : lastSolve.ok) && !full;
  world.preview(both ? both.ghosts : session.candidate, ok);
  world.marks(ok ? lastSolve.marks : null);
  const why = !session.candidate
    ? ''
    : full
      ? LIMIT_REACHED
      : both && !!both.why === lastSolve.ok
        ? (both.why ?? '')
        : session.pick
          ? `${session.pick.i + 1} of ${session.pick.list.length}: ${lastSolve.why}`
          : (behind(session.candidate) ? 'Behind the section plane. ' : '') +
            (lastSolve.snapped ? 'Snapped: ' : '') +
            lastSolve.why;
  if (why !== state.snapWhy) {
    state.snapWhy = why;
    state.spots = !!session.pick;
    hud.dirty = true;
  }
}
// A plain click in the world: drop what's carried, place in Build, or with Select open the wheel (or apply a sticky mode).
export function clickWorld(x, y, touch = false, mods = {}) {
  session.lastPointer = { x, y };
  if (picking()) pickStep(world.hit(x, y)?.id, { add: mods.add || touch });
  if (lookOnly()) return;
  if (armed(state.sticky)) {
    pressArmed(x, y, mods.add);
    return;
  }
  if (state.tool === 'measure' && !state.carry) {
    const id = world.hit(x, y)?.id;
    // A piece is measured against another one, so a second click on the first changes nothing.
    if (id && !(state.measure.length === 1 && state.measure[0] === id)) {
      state.measure = state.measure.length >= 2 ? [id] : [...state.measure, id];
      // The distance is shown where the View panel stands, and so is what the Move tool can do with a selection.
      if (state.measure.length === 2) closeViewPanel();
      showSelection();
    }
    return;
  }
  if (state.tool === 'transform' && !state.carry) {
    const id = world.hit(x, y)?.id;
    if (!id) {
      if (!mods.add && !touch) setSel([]);
      return;
    }
    // Alt picks one piece out of its group, as its row in the hierarchy panel does.
    if (session.noSnap && !touch) {
      pickOne(id, mods.add);
      closeViewPanel();
      return;
    }
    const group = model.members(id);
    if (mods.add || touch) {
      const { exact, picked } = state;
      if (state.sel.includes(id)) {
        const gone = new Set(group);
        setSel(
          state.sel.filter((o) => !gone.has(o)),
          { exact, picked },
        );
      } else addSel(group, id);
    } else setSel(group, { first: id });
    if (state.sel.length) closeViewPanel();
    return;
  }
  if (touch && (state.carry || state.tool === 'build')) {
    aimOrPlace(x, y);
    return;
  }
  if (state.carry) {
    dropCarried();
    return;
  }
  if (state.tool === 'build') {
    session.candidate = makeCandidate(x, y);
    if (session.candidate) {
      const err = place(session.candidate);
      if (err) toast(err);
      else {
        clickSound();
        used({ part: session.candidate.part, colour: session.candidate.color });
        if (leftOut()) toast(leftOut(), 'undo');
        else if (state.behind.has(placed())) toast(orBehind(placed(), '', 'Placed'), 'undo');
        else if (model.bricks.length % 25 === 0) toast(model.bricks.length + ' pieces. Looking good!');
        updatePreview();
      }
    }
    return;
  }
  const id = world.hit(x, y)?.id;
  if (!id) {
    select(null);
    return;
  }
  if (state.sticky) applySticky(id);
  else openWheel(id);
}
