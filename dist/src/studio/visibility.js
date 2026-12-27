// Which pieces are hidden: the ones the user hid and, during instruction playback, the ones that are not built yet.
import { lowered, shownAt } from '../step-plan.js';
import { sectionSide } from '../view.js';
import { model, state, hud, world } from './stage.js';
import { keepWhole, showSelection } from './selection.js';

// Answers whether that hid any that were in sight.
export function hideOthers() {
  const keep = new Set(state.sel),
    before = state.visOff;
  state.visOff = new Set(model.bricks.filter((b) => !keep.has(b.id)).map((b) => b.id));
  applyHidden();
  return [...state.visOff].some((id) => !before.has(id));
}
// The ids of the pieces that instruction playback does not draw: those it has not come to yet, and while a sub-build is
// built by itself all the others.
export function notBuiltYet() {
  if (!state.steps) return [];
  const shown = shownAt(state.steps.list, state.steps.i);
  return model.bricks.filter((b) => !shown.has(b.id)).map((b) => b.id);
}
// Whether the section plane cuts a piece away where it is drawn. It leaves a sub-build that stands on the plate whole.
export const isCutAway = (id) => state.behind.has(id) && !world.lowered.has(id);
// Whether it would cut a piece away that is not in the build yet.
export const wouldBeCut = (b) => !!state.view.section && sectionSide(b, state.view.section, world.extents) < 0;
export function applyHidden() {
  const { steps } = state;
  world.setHidden(
    new Set([...state.visOff, ...notBuiltYet()]),
    steps ? lowered(steps.list, steps.i, model.bricks) : undefined,
  );
  if (keepWhole()) showSelection();
  hud.dirty = true;
}
