// Which pieces are hidden: the ones the user hid and, during instruction playback, the ones that are not built yet.
import { model, state, hud, world } from './stage.js';

export function hideOthers() {
  const keep = new Set(state.sel);
  state.visOff = new Set(model.bricks.filter((b) => !keep.has(b.id)).map((b) => b.id));
  applyHidden();
}
// The ids of the pieces that instruction playback has not come to yet.
export function notBuiltYet() {
  if (!state.steps) return [];
  const shown = new Set(state.steps.list.slice(0, state.steps.i + 1).flatMap((s) => s.ids));
  return model.bricks.filter((b) => !shown.has(b.id)).map((b) => b.id);
}
export function applyHidden() {
  world.setHidden(new Set([...state.visOff, ...notBuiltYet()]));
  hud.dirty = true;
}
