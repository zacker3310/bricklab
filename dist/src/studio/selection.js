// The pieces that are picked out: the one the wheel is open on, the Move tool's selection, the piece in hand and the two
// being measured, with the outline, gizmo and line that show them in the scene.
import { UNIT, bounds, lockedIds } from '../model.js';
import { exactBox } from '../cad.js';
import { piecesIn, unitsOf, withGroups } from '../outline.js';
import { shownAt } from '../step-plan.js';
import { frames, keptBox, outOfSight, roundAll } from '../view.js';
import { shownBox } from '../turned.js';
import { armed, chooses } from '../wheel.js';
import { toast } from './feedback.js';
import { model, state, hud, world } from './stage.js';
import { lookOnly } from './view-actions.js';
import { dropTip } from './persist.js';
import { isCutAway } from './visibility.js';

export const brickOf = (id) => model.piece(id);
// Sets or clears the piece in hand; a piece being moved is hidden from the scene until it's dropped or put back.
export function carry(c) {
  state.carry = c;
  const hidden = c?.mode === 'move' ? c.id : null;
  if (hidden !== (world.hidden ?? null)) world.carrying(hidden);
  if (!c) world.preview(null);
  hud.dirty = true;
}
// Lets go of the piece in hand without putting it down, and says so.
export function putBack() {
  const copying = state.carry.mode === 'copy';
  carry(null);
  toast(copying ? 'Copy cancelled' : 'Put back');
}
export function select(id) {
  state.selected = id;
  showSelection();
  hud.dirty = true;
}
// In Steps that is what the step adds, or in its editor what is picked.
export const stepSelection = ({ list, i, pick }) => (pick.length ? pick : list[i].ids.filter((id) => !isCutAway(id)));
// Lets go of the picked pieces that are not drawn now, whatever took them out of sight: a key would move them unseen.
function trimPick(steps) {
  const shown = shownAt(steps.list, steps.i);
  steps.pick = steps.pick.filter((id) => shown.has(id) && !state.visOff.has(id) && !isCutAway(id));
}
// Each of those pieces has a frame, yellow round what the step adds and white round what is picked. Returned is how many
// there are of each kind.
export const FRAME = { step: '#f4c747', join: '#f4c747', pick: '#ffffff', no: '#ff485d' };
export function frameStep({ list, i, pick }, section = state.view.section) {
  const cut = section ? [...state.behind].filter((id) => !world.lowered.has(id)) : [],
    groups = frames(list, i, model.bricks, {
      pick,
      section,
      unseen: new Set([...state.visOff, ...cut]),
      pose: world.pose,
    });
  world.highlight(groups.map(({ kind, boxes }) => ({ boxes, color: FRAME[kind] })));
  framed = { ...NONE, ...Object.fromEntries(groups.map((g) => [g.kind, g.boxes.length])) };
}
const NONE = { step: 0, pick: 0, join: 0 };
export let framed = NONE;
// What the keyboard is on has a white frame, while nothing else is framed: the pieces of the row with the focus in the
// hierarchy panel, or the ghost that the arrows move, which is red where it may not stand.
export let keyFrame = null;
export function frameKeys(box, color = FRAME.pick) {
  keyFrame = box && { boxes: [box], color };
  if (!state.steps) noFrames();
}
function noFrames() {
  world.highlight(keyFrame && [keyFrame]);
  framed = NONE;
}
// Draws whatever the current mode has selected. The wheel's piece wins; otherwise it's the Move tool's selection, the pieces
// being measured, or the current instruction step.
export function showSelection() {
  if (state.steps) trimPick(state.steps);
  held = state.exact && model.assemblies.length ? unitsOf(model, { ...state, hidden: outOfSight(state) }).groups : [];
  // Replacing is about what the Move tool has selected.
  if (!state.sel.length || !chooses(state)) state.replacing = false;
  // Once a tool is used, its tip has done its work.
  if (state.tool === 'transform' ? state.sel.length : state.tool === 'measure' && state.measure.length)
    dropTip(state.tool);
  // The turntable and the exploded view show the build and nothing about it.
  world.symmetryAt(lookOnly() ? null : state.sym);
  if (state.view.turntable || state.view.explode) {
    noFrames();
    world.select([]);
    world.gizmo(null);
    world.line(null);
    return;
  }
  if (state.steps) frameStep(state.steps);
  else noFrames();
  const onMove = chooses(state) && !state.wheel && !lookOnly(),
    list = onMove ? selBricks() : [];
  world.select(
    state.selected
      ? [state.selected]
      : state.steps
        ? []
        : onMove || state.fix
          ? state.sel
          : state.tool === 'measure'
            ? state.measure
            : [],
  );
  // While a tool waits for a press there are no handles for it to land on, and with Select a press is for a piece.
  if (list.length && state.tool === 'transform' && !armed(state.sticky)) world.gizmo(gizmoPoint(list));
  else world.gizmo(null);
  standing = state.pivot ? list : [];
  const [a, c] = state.tool === 'measure' && state.measure.length === 2 ? state.measure.map(brickOf) : [];
  if (a && c) {
    const mid = (o) => {
      const q = keptBox(o, state.view.section, world.pose);
      return { x: (q.x + q.x2) / 2, y: ((q.y + q.y2) / 2) * UNIT, z: (q.z + q.z2) / 2 };
    };
    world.line(mid(a), mid(c));
  } else world.line(null);
}
// Where the Move tool's handles stand: on the pivot, or in the middle of the pieces, and always half way up them.
export function gizmoPoint(list, pivot = state.pivot) {
  const { pose } = world,
    b = pose ? roundAll(list.map((o) => shownBox(o, pose))) : exactBox(list);
  return { x: pivot?.x ?? (b.x + b.x2) / 2, y: ((b.y + b.y2) / 2) * UNIT, z: pivot?.z ?? (b.z + b.z2) / 2 };
}
// The selected pieces as they stood when they were last looked at, while there is a pivot.
let standing = [];
// The pivot after the pieces `before` have become `after`. It goes along when all of them were moved together, and not
// when they were turned.
export function pivotMoved(before, after) {
  const { pivot } = state;
  if (!pivot) return pivot;
  const from = before.map((b) => bounds(b)),
    to = after.map((b) => b && bounds(b)),
    // How far the first of them went, in half studs.
    [X, Z] = from[0] && to[0] ? [to[0].X - from[0].X, to[0].Z - from[0].Z] : [0, 0],
    together = before.every(
      (b, i) => after[i] && after[i].r === b.r && to[i].X - from[i].X === X && to[i].Z - from[i].Z === Z,
    );
  return together ? { x: pivot.x + X / 2, z: pivot.z + Z / 2 } : pivot;
}
// Called after every edit, so undo and redo take the pivot back and forth as well.
export function followPivot() {
  if (state.pivot && standing.length)
    state.pivot = pivotMoved(
      standing,
      standing.map((b) => brickOf(b.id)),
    );
}
// The groups that are whole in a selection made in the panel, as it was when it was last looked at.
let held = [];
// Called when pieces may have come into sight or gone into another group. A group that was selected has all of its pieces in
// sight selected again, or the next move would pull it apart. A piece that was picked for itself stays alone. Answers
// whether any joined.
export function keepWhole() {
  if (!state.sel.length || !model.assemblies.length) return false;
  const on = new Set(state.sel),
    unseen = outOfSight(state),
    whole = state.exact
      ? held.map((id) => piecesIn(model, [id])).filter((ids) => ids.some((id) => on.has(id)))
      : [[...withGroups(model.bricks, model.assemblies, state.sel)]],
    more = whole.flat().filter((id) => !on.has(id) && !unseen.has(id));
  if (!more.length) return false;
  state.sel = [...state.sel, ...more];
  return true;
}
export const selBricks = () => state.sel.map(brickOf).filter(Boolean);
// Selects these pieces, each with the whole of its topmost group. `exact` takes just these, as the hierarchy panel picks
// them, and `picked` are the ids of the rows that were picked there.
export function setSel(ids, { exact = false, picked = [], first = null } = {}) {
  const whole = exact ? new Set(ids) : withGroups(model.bricks, model.assemblies, ids),
    // The piece that was pointed at goes before the rest of its group: with symmetry on, the side of the first one leads.
    list = whole.has(first) ? new Set([first, ...whole]) : whole;
  const unseen = outOfSight(state);
  state.sel = [...list].filter((id) => !unseen.has(id));
  state.exact = exact && state.sel.length > 0;
  state.picked = state.exact ? picked : [];
  showSelection();
  hud.dirty = true;
}
// Adds pieces that were picked on the build, with their groups. What was picked in the panel before stays as it is.
export function addSel(ids, first = null) {
  const more = withGroups(model.bricks, model.assemblies, ids),
    { groups } = state.exact ? unitsOf(model, { sel: more }) : { groups: [] };
  setSel([...state.sel, ...more], {
    exact: state.exact,
    picked: [...state.picked, ...groups],
    first: state.sel[0] ?? first,
  });
}
// Selects many pieces that nobody pointed at one by one, such as all of them or those in a box, and leaves locked ones
// out, so that what is selected can be moved: how many is the answer. With `add` they join the selection, which keeps a locked piece it had.
export function selectFree(ids, { add = false } = {}) {
  const before = add ? state.sel : [],
    had = new Set(before),
    locked = lockedIds(model),
    unseen = outOfSight(state),
    asked = [...withGroups(model.bricks, model.assemblies, ids)].filter((id) => !had.has(id) && !unseen.has(id)),
    free = asked.filter((id) => !locked.has(id)),
    left = asked.length - free.length;
  // A group whose locked pieces stay behind is not whole, and must not become so with the next piece that is added.
  if (left) setSel([...before, ...free], { exact: true, picked: add ? state.picked : [] });
  else if (add) addSel(ids);
  else setSel(ids);
  if (left) toast(`${left} locked piece${left === 1 ? '' : 's'} left out`);
  return left;
}
