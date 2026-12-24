// Which pieces are hidden: the ones the user hid and, during instruction playback, the ones that are not built yet.
import { model, state, hud, world } from './stage.js';

export function hideOthers() {
  const keep = new Set(state.sel);
  state.visOff = new Set(model.bricks.filter((b) => !keep.has(b.id)).map((b) => b.id));
  applyHidden();
}
export function applyHidden() {
  const set = new Set(state.visOff);
  if (state.steps) {
    const shown = new Set(state.steps.list.slice(0, state.steps.i + 1).flatMap((s) => s.ids));
    for (const b of model.bricks) if (!shown.has(b.id)) set.add(b.id);
  }
  world.setHidden(set);
  hud.dirty = true;
}
