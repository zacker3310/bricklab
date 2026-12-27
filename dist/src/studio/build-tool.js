// Placing in the world: where the piece in hand would go under the pointer, the ghost that previews it, and what a
// plain click does with each tool.
import { LIMIT, LIMIT_REACHED, UNIT, bounds, describe, fullName, part } from '../model.js';
import { putAt } from '../cad.js';
import { solve } from '../snap.js';
import { outOfSight } from '../view.js';
import { model, session, state, hud, world } from './stage.js';
import { armed, chooses } from '../wheel.js';
import { onBar } from '../hud/primitives.js';
import { toast, clickSound } from './feedback.js';
import { addSel, brickOf, carry, select, showSelection, setSel } from './selection.js';
import { openWheel, applySticky } from './wheel-actions.js';
import { aimOrPlace, ignoreId, meets } from './aim.js';
import { added, commit, leftOut, spotFor, told } from './commit.js';
import { withFallen } from './transform.js';
import { lastPointerType } from './pointer.js';
import { orBehind } from './inside.js';
import { wouldBeCut } from './visibility.js';
import { closeViewPanel, lookOnly, picking } from './view-actions.js';
import { pickStep } from './step-edit.js';
import { pickOne, pressArmed } from './edit-actions.js';
import { chosen } from './spots.js';
import { used } from './catalog-actions.js';

let lastSolve = null,
  // Whether the pointer was beside the ground and on no piece when the last spot was looked for.
  offGround = false;
// How far from the pointer a ghost at the edge of the plate may be, in studs.
const BESIDE = 1.5;
// The second click of a double one puts nothing down where the first just has. How soon that is, in milliseconds, and how
// near at most, in pixels. `put` is the click that put a piece down last, with the piece, and the tool and the build as it left
// them: after Undo or with another tool a click is a new one.
const TWICE = 300,
  NEAR = 6;
let put = null;
const putDown = (x, y, at, id) => (put = { x, y, at, id, tool: state.tool, revision: model.revision, hand: inHand() });
// What is in hand and how it goes down. Whoever changes that between two clicks means both of them.
const inHand = () =>
  [state.part, state.color, state.finish, state.rotation, state.carry?.r, session.heightOffset, state.half].join();
// Half of the way on screen from a stud where `b` stands to the nearest one beside it, or before or behind it. Less than
// that away a click is at the same stud.
function halfStud({ x, y, z }) {
  const at = (dx, dz) => world.pixelOf(x + dx, y * UNIT, z + dz),
    from = at(0, 0),
    next = state.half ? 0.5 : 1;
  return Math.min(...[at(next, 0), at(0, next)].map((to) => Math.hypot(to.x - from.x, to.y - from.y))) / 2;
}
// Whether a click is the second of a double one: soon after the first, and at the same spot. Seen from far away the next
// stud is a few pixels on, and a click there is one of its own, unless it would put a piece on the one just put down. At the
// same stud the pointer may now be on the side of that piece, and the next would go beside it: it is a double click still.
function again(x, y, at) {
  if (!put || put.tool !== state.tool || put.revision !== model.revision || at - put.at >= TWICE) return false;
  if (put.hand !== inHand()) return false;
  const away = Math.hypot(x - put.x, y - put.y),
    b = model.piece(put.id);
  if (away >= NEAR) return false;
  if (!b || away < halfStud(b)) return true;
  if (state.tool !== 'build' && !state.carry) return world.hit(x, y)?.id === b.id;
  const next = pointed(x, y);
  return !!next && ['x', 'z', 'dx', 'dz'].every((k) => (next[k] ?? 0) === (b[k] ?? 0));
}
// Whether a control or a bar has a point of the screen, so that nothing of the build is under it.
export const covered = (x, y) => !!hud.hit(x, y) || onBar(hud, x, y);
const placed = () => added().at(-1);
// Puts a new piece into the build, as Model.add does.
export const place = (b) => commit({ add: [b] }, `Place ${fullName(part(b.part))}`, { plain: () => model.add(b) });
// Gives one piece of the build other values, as Model.update does. `lift` is for the wheel: see commit().
export const change = (b, patch, lift = null) =>
  commit({ update: [{ id: b.id, patch }] }, describe(b, patch), { lift, plain: () => model.update(b.id, patch) });
// Drops a carried piece (Move) or a copy of it (Copy) where the pointer points. A sticky Copy keeps the copy in hand.
function dropCarried(at) {
  const c = state.carry,
    { revision } = model;
  session.candidate = pointed(session.lastPointer.x, session.lastPointer.y);
  if (!session.candidate) return;
  const from = c.mode === 'move' && brickOf(c.id),
    err = from ? change(from, putAt(from, session.candidate)) : place(session.candidate);
  if (err) {
    toast(err);
    return;
  }
  clickSound();
  if (!(c.mode === 'copy' && state.sticky?.id === 'copy')) carry(null);
  putDown(session.lastPointer.x, session.lastPointer.y, at, from ? from.id : placed());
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
  const ground = model.width / 2;
  offGround = !hit.id && !!(hit.frameOnly || Math.max(Math.abs(hit.point.x), Math.abs(hit.point.z)) > ground);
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
// The same for a mouse, which is shown the ghost before it clicks. Beside the ground there is one only while it is under the
// pointer or right next to it.
function pointed(x, y) {
  const found = makeCandidate(x, y);
  if (!found || !offGround) return found;
  const box = bounds(found),
    up = box.y2 - session.heightOffset;
  return meets(
    world.rayAt(x, y),
    { x: box.X / 2 - BESIDE, y: 0, z: box.Z / 2 - BESIDE },
    { x: box.X2 / 2 + BESIDE, y: up * UNIT, z: box.Z2 / 2 + BESIDE },
  )
    ? found
    : null;
}
// A piece in hand as the edit it would be.
const asEdit = (b) => (ignoreId() ? { update: [{ id: ignoreId(), patch: b }] } : { add: [b] });
export function updatePreview() {
  if (state.fix) {
    world.preview(state.fix.ghosts, true);
    return;
  }
  if (state.aim) {
    world.preview(state.modal || state.wheel ? null : spotFor(state.aim, ignoreId()).ghosts, state.aim.ok);
    world.marks(state.aim.marks ?? null);
    state.snapWhy = '';
    return;
  }
  if (
    lookOnly() ||
    armed(state.sticky) ||
    lastPointerType !== 'mouse' ||
    !session.lastPointer ||
    state.modal ||
    state.wheel ||
    covered(session.lastPointer.x, session.lastPointer.y) ||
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
  session.candidate = pointed(session.lastPointer.x, session.lastPointer.y);
  // A full build takes no new piece anywhere. One that only moves is already counted.
  const full = model.bricks.length >= LIMIT && state.carry?.mode !== 'move',
    // With symmetry on both sides have to be free, and the piece that is moved may go where its image was.
    both = state.sym && session.candidate && spotFor(session.candidate, ignoreId()),
    // What the model says of it, or in more words what is in the way.
    said =
      session.candidate && !lastSolve.ok
        ? both
          ? (both.why ?? lastSolve.why)
          : told(lastSolve.why, asEdit(session.candidate))
        : lastSolve?.why,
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
          ? `${session.pick.i + 1} of ${session.pick.list.length}: ${said}`
          : (wouldBeCut(session.candidate) ? 'Behind the section plane. ' : '') +
            (lastSolve.snapped ? 'Snapped: ' : '') +
            said;
  if (why !== state.snapWhy) {
    state.snapWhy = why;
    state.spots = !!session.pick;
    hud.dirty = true;
  }
}
// A plain click in the world: drop what's carried, place in Build, or with Select open the wheel (or apply a sticky mode).
export function clickWorld(x, y, touch = false, mods = {}) {
  session.lastPointer = { x, y };
  if (!touch && again(x, y, mods.at)) return;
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
  if (
    !state.carry &&
    (state.tool === 'transform' || (state.tool === 'select' && mods.add && !touch && !state.sticky))
  ) {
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
    dropCarried(mods.at);
    return;
  }
  if (state.tool === 'build') {
    session.candidate = pointed(x, y);
    if (session.candidate) {
      const err = place(session.candidate);
      if (err) toast(err);
      else {
        putDown(x, y, mods.at, placed());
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
    if (chooses(state) && !mods.add) setSel([]);
    select(null);
    return;
  }
  if (state.sticky) applySticky(id);
  else openWheel(id);
}
