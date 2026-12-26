// Which pieces are hidden: the ones the user hid and, during instruction playback, the ones that are not built yet.
import { shownAt } from '../step-plan.js';
import { model, state, hud, world } from './stage.js';

export function hideOthers() {
  const keep = new Set(state.sel);
  state.visOff = new Set(model.bricks.filter((b) => !keep.has(b.id)).map((b) => b.id));
  applyHidden();
}
// The ids of the pieces that instruction playback does not draw: those it has not come to yet, and while a sub-build is
// built by itself all the others.
export function notBuiltYet() {
  if (!state.steps) return [];
  const shown = shownAt(state.steps.list, state.steps.i);
  return model.bricks.filter((b) => !shown.has(b.id)).map((b) => b.id);
}
export function applyHidden() {
  world.setHidden(new Set([...state.visOff, ...notBuiltYet()]));
  hud.dirty = true;
}
