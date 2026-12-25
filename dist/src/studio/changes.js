// What follows every change to the document: it is saved a moment later and checked a moment after that, and whatever
// pointed at a piece that is gone (the selection, the piece in hand, an aimed ghost, instruction playback) is dropped.
// Leaving the page saves at once.
import { diagnose } from '../check.js';
import { model, settings, state, hud } from './stage.js';
import { saveSettings, autosave } from './persist.js';
import { toast } from './feedback.js';
import { brickOf, carry, showSelection } from './selection.js';
import { closeSteps } from './steps-view.js';
import { ignoreId } from './aim.js';
import { endDrag } from './drag.js';

let saveTimer;
export function watchModel() {
  // Undo and redo can flip gravity back, so the saved setting follows the model.
  model.onChange(() => {
    if (state.drag) endDrag(false);
    if (model.gravity !== settings.gravity) saveSettings();
    if (model.fallen)
      toast(
        `${model.fallen === 1 ? '1 piece' : model.fallen + ' pieces'} fell${model.dissolved ? '. Patterns they belonged to are now plain pieces.' : ''}`,
      );
    state.saved = 'Saving…';
    clearTimeout(saveTimer);
    saveTimer = setTimeout(autosave, 250);
    if (state.selected && !brickOf(state.selected)) state.selected = null;
    if (state.carry?.mode === 'move' && !brickOf(state.carry.id)) carry(null);
    if (state.aim) state.aim.ok = !model.valid(state.aim, ignoreId());
    if (state.steps) {
      closeSteps();
    }
    const live = (id) => !!brickOf(id);
    state.sel = state.sel.filter(live);
    state.measure = state.measure.filter(live);
    showSelection();
    clearTimeout(checkTimer);
    checkTimer = setTimeout(runCheck, 500);
    hud.dirty = true;
  });
}
let checkTimer;
export function runCheck() {
  state.findings = diagnose(model.bricks, model);
  hud.dirty = true;
}
export function saveOnLeave() {
  window.addEventListener('pagehide', () => {
    clearTimeout(saveTimer);
    autosave();
  });
}
