// What follows every change to the document: it is saved a moment later and checked a moment after that, and whatever
// pointed at a piece that is gone (the selection, the piece in hand, an aimed ghost, instruction playback) is dropped.
// Leaving the page saves at once. Saving has a listener of its own, which goes before all others: it must hear of every
// change, also when one of the others fails.
import { diagnose } from '../check.js';
import { HINGE } from '../hinge.js';
import { createChecker } from '../checker.js';
import { missingParts } from '../exchange.js';
import { model, session, settings, state, hud } from './stage.js';
import { saveSettings, saving, autosave } from './persist.js';
import { hush, toast } from './feedback.js';
import { brickOf, carry, followPivot, keepWhole, showSelection } from './selection.js';
import { keepChosen } from './chosen.js';
import { followSteps } from './steps-view.js';
import { endBooklet } from './print.js';
import { followExploded, followSection } from './inside.js';
import { resetView } from './view-actions.js';
import { ignoreId } from './aim.js';
import { spotsFor } from './spots.js';
import { endDrag } from './drag.js';
import { updatePreview } from './build-tool.js';
import { forgetEdits } from './edit-actions.js';
import { closeFix } from './fixes.js';
import { followSymmetry, spotFor } from './commit.js';

let saveTimer;
export function saveOnChange() {
  model.onChange(() => {
    saving();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(autosave, 250);
  });
}
export function watchModel() {
  // Undo and redo can flip gravity back, so the saved setting follows the model.
  model.onChange((left) => {
    if (left) {
      hush();
      forgetEdits();
      resetView();
    }
    endBooklet();
    // The Undo in a message is about the edit it speaks of, which is not the last one any more.
    state.toastAction = null;
    if (state.drag) endDrag(false);
    closeFix();
    if (model.gravity !== settings.gravity) saveSettings();
    const news = [
      model.closed && HINGE.closed,
      model.fallen &&
        `${model.fallen === 1 ? '1 piece' : model.fallen + ' pieces'} fell${model.dissolved ? '. Patterns they belonged to are now plain pieces.' : ''}`,
    ].filter(Boolean);
    if (news.length) toast(news.join(' '));
    if (state.selected && !brickOf(state.selected)) state.selected = null;
    if (state.carry?.mode === 'move' && !brickOf(state.carry.id)) carry(null);
    if (state.aim) {
      state.aim.ok = !spotFor(state.aim, ignoreId()).why;
      if (state.aim.asked) Object.assign(state.aim, spotsFor(state.aim.asked, state.aim));
    }
    followSteps(left);
    // The dialog that says which pieces an LDraw file would leave out has nothing to say once they are gone.
    if (state.modal === 'missing' && !missingParts(model.bricks).length) state.modal = 'export';
    if (!left) keepChosen();
    const live = (id) => !!brickOf(id);
    followPivot();
    state.sel = state.sel.filter(live);
    state.measure = state.measure.filter(live);
    followSymmetry(followSection());
    followExploded();
    keepWhole();
    showSelection();
    // The spot that Tab went on to belonged to the build as it was.
    if (session.pick) updatePreview();
    clearTimeout(checkTimer);
    checkTimer = setTimeout(checkSoon, 500);
    hud.dirty = true;
  });
}
let checkTimer;
// How the findings in state were worked out, 'worker' or 'inline', and the revision of the build they describe. It has
// no value until the entry's first runCheck(). Diagnostics reports it.
export let lastCheck;
// After an edit the build is checked in a worker, so that checking a large build does not hold up a frame. The worker
// is made when the first edit asks for it. Where it cannot be used the checker runs the check here instead.
const checker = createChecker({
  spawn: () => new Worker(new URL('../check-worker.js', import.meta.url), { type: 'module' }),
  check: (doc) => diagnose(doc.bricks, doc),
  deliver(findings, revision, mode) {
    state.findings = findings;
    lastCheck = { mode, revision };
    hud.dirty = true;
  },
  gaveUp: (reason) => console.warn('[Bricklab] Builds are checked on the page from now on', reason),
});
// Asks for the build to be checked in the background. The findings reach state when the worker answers, unless the
// build has been asked about again by then.
function checkSoon() {
  checker.request(model, model.revision);
}
// Checks the build here and now, so the findings are in state when it returns. The first frame and the Check and Parts
// buttons count on that.
export function runCheck() {
  checker.now(model, model.revision);
}
export function saveOnLeave() {
  window.addEventListener('pagehide', () => {
    clearTimeout(saveTimer);
    autosave();
  });
}
