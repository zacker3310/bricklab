// The piece wheel: opening it on a piece and keeping it there, applying a slot or a paint colour, and the sticky modes
// that keep one slot going from piece to piece.
import { COLORS, part, finishOf, fullName } from '../model.js';
import { colourName, finishName } from '../bom.js';
import { SLOTS, armed, tweak, blockedSlots } from '../wheel.js';
import { model, session, state, hud, world } from './stage.js';
import { toast, clickSound } from './feedback.js';
import { brickOf, carry, select, showSelection } from './selection.js';
import { setAim } from './aim.js';
import { dropLasso } from './lasso.js';
import { change, updatePreview } from './build-tool.js';
import { commit, heldBy } from './commit.js';
import { slotWhy } from '../refusals.js';
import { dropTip } from './persist.js';
import { withFallen } from './transform.js';
import { used } from './catalog-actions.js';

// The piece wheel. It opens on a piece and follows it on screen; `flick` is the press point when it was opened by
// pressing on the piece, so dragging from there toward a slot and letting go picks that slot.
export function openWheel(id, flick = null) {
  const b = brickOf(id);
  if (!b) return;
  // The wheel is up before the aim is dropped, so that nothing is aimed at under the pointer in its place.
  state.wheel = { id, hi: -1, ring: false, keep: false, flick, ...world.screenOf(b) };
  setAim(null);
  select(id);
  // This is what the tip of Select tells of.
  if (state.tool === 'select') dropTip('select');
}
export function closeWheel() {
  if (!state.wheel) return;
  state.wheel = null;
  state.palette = null;
  select(null);
}
// Keeps the wheel on its piece as the camera moves, and closes it if the piece is gone (deleted, undone).
export function followWheel() {
  const w = state.wheel;
  if (!w) return;
  const b = brickOf(w.id);
  if (!b) {
    closeWheel();
    return;
  }
  const p = world.screenOf(b);
  if (Math.abs(p.x - w.x) > 0.5 || Math.abs(p.y - w.y) > 0.5) {
    w.x = p.x;
    w.y = p.y;
    hud.dirty = true;
  }
}
export function stopSticky() {
  const waited = armed(state.sticky);
  dropLasso();
  state.sticky = null;
  if (waited) {
    // What the tool asked for is no longer wanted. Any other message stays.
    if (state.toast === state.asked) state.toast = null;
    showSelection();
    // The ghost under the pointer stood aside for it.
    updatePreview();
  }
  hud.dirty = true;
}
// Makes the piece in hand one like `b`, with the catalog open where it is, and answers what it is called.
export function takeInHand(b) {
  Object.assign(state, {
    part: b.part,
    color: b.color,
    finish: finishOf(b),
    rotation: b.r,
    category: part(b.part).group,
    leaf: null,
  });
  hud.dirty = true;
  return `${colourName(b.color)} ${fullName(part(b.part)).toLowerCase()}${state.finish ? `, ${finishName(state.finish)}` : ''}`;
}
// Applies a wheel slot to a piece. `keep` makes it a sticky mode: later clicks on pieces apply it directly until Esc.
export function useSlot(slotId, id, keep = false) {
  const b = brickOf(id),
    slot = SLOTS.find((s) => s.id === slotId);
  if (!b || !slot) return;
  // The same reasons that dim a slot, so a key, a click and a flick are refused in the same words.
  const held = slot.kind === 'tweak' ? heldBy(id) : null,
    why = slotWhy(model, b, slotId, blockedSlots(model, b, state.sym, held)[slotId], state.sym, held);
  if (why) {
    toast(`${slot.label}: ${why}`);
    return;
  }
  if (slot.kind === 'tweak') {
    const err = change(b, tweak(slotId, b), id);
    if (err) {
      toast(`${slot.label}: ${err}`);
      return;
    }
    clickSound();
  } else if (slot.kind === 'picker') {
    if (!state.wheel || state.wheel.id !== id) openWheel(id);
    state.wheel.ring = true;
    state.wheel.keep = keep;
    hud.dirty = true;
    return;
  } else if (slot.kind === 'remove') {
    const name = fullName(part(b.part));
    const err = commit({ remove: [id] }, `Delete ${name}`, { plain: () => model.remove(id) });
    if (err) {
      toast(`${slot.label}: ${err}`);
      return;
    }
    clickSound();
    closeWheel();
    toast(withFallen(`${name} deleted`, 'Deleted'), 'undo');
  } else if (slot.kind === 'carry') {
    const finish = finishOf(b);
    carry({ mode: slotId, id, part: b.part, color: b.color, r: b.r, ...(finish && { finish }) });
    session.heightOffset = 0;
    closeWheel();
    const touch = hud.mode !== 'desktop';
    if (slotId === 'move') toast(touch ? 'Tap where it should go.' : 'Click where it should go. Esc puts it back.');
    else toast(touch ? 'Tap where the copy should go.' : 'Click where the copy should go. Esc cancels.');
  } else if (slot.kind === 'switch') {
    const taken = takeInHand(b);
    state.tool = 'build';
    // Sticky modes work with Select in hand, so none outlasts the switch to Build, and Use has none of its own.
    stopSticky();
    closeWheel();
    toast(`Building with ${taken}`);
  }
  if (keep && slot.kind !== 'switch') {
    state.sticky = { id: slotId };
    state.tool = 'select';
    closeWheel();
    showSelection();
  }
  hud.dirty = true;
  world.dirty = true;
}
export function paintFromWheel(color, keep) {
  const w = state.wheel;
  if (!w) return;
  const { revision } = model,
    err = change(brickOf(w.id), { color });
  if (err) {
    toast(err);
    return;
  }
  state.color = color;
  used({ colour: color });
  clickSound();
  if (keep || w.keep) {
    state.sticky = { id: 'paint', color };
    state.tool = 'select';
  }
  closeWheel();
  toast(
    withFallen(`Painted ${COLORS.find((c) => c[1] === color)[0]}`, 'Painted'),
    model.revision !== revision && 'undo',
  );
}
// A click on a piece while a sticky mode is on applies that mode straight away.
export function applySticky(id) {
  const st = state.sticky;
  if (st.id === 'paint') {
    const err = change(brickOf(id), { color: st.color });
    if (err) toast(err);
    else {
      used({ colour: st.color });
      clickSound();
    }
  } else useSlot(st.id, id);
}
