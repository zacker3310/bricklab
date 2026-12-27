// The fixes of Check: a repair is worked out when it is asked for, shown on the build as it would be, and made or let go of
// from its bar. The rules are in ../repair.js and the bar is drawn by ../hud/fix.js.
import { boxOf } from '../cad.js';
import { makeRepair, repair, repairable, same } from '../repair.js';
import { model, state, hud, world } from './stage.js';
import { toast, clickSound } from './feedback.js';
import { lastCheck, runCheck } from './changes.js';
import { brickOf, carry, setSel, showSelection } from './selection.js';
import { closeWheel } from './wheel-actions.js';
import { setAim } from './aim.js';
import { updatePreview } from './build-tool.js';
import { withFallen } from './transform.js';
import { applyHidden } from './visibility.js';
import { resumeSteps } from './steps-view.js';
import { sectionBack } from './inside.js';

// Does what a control or a command of the fixes asks for, and answers whether the id was one of those. `show` brings pieces
// into view, as the Show button does.
export function fixAction(id, show) {
  if (id === 'check:fix') fixFirst(show);
  else if (id.startsWith('check:fix:')) {
    if (lastCheck.revision !== model.revision) {
      runCheck();
      state.page = 0;
      toast('The build has changed. Check again.');
    } else {
      const finding = state.findings[+id.slice(10)],
        found = repair(model, finding);
      if (found) preview(finding, found, show);
      else toast(`No safe fix found. ${finding.fix}`);
    }
  } else if (id === 'fix:apply') apply();
  else if (id === 'fix:cancel') cancelFix();
  else return false;
  return true;
}
// The first finding that can be put right, for who asks without having Check open.
function fixFirst(show) {
  runCheck();
  for (const finding of state.findings) {
    const found = repairable(finding) && repair(model, finding);
    if (found) {
      preview(finding, found, show);
      return;
    }
  }
  toast(state.findings.length ? 'No safe fix found. Check says what to do.' : 'Nothing to fix');
}
function preview(finding, found, show) {
  const { tool, measure, sel, exact, picked, visOff, steps } = state,
    // Leaving Steps clears what its record says of the camera, so a copy is kept.
    was = { tool, measure, sel, exact, picked, visOff, steps: steps && { ...steps }, view: { ...state.view } };
  const changed = found.bricks.filter((b) => brickOf(b.id) && !same(b, brickOf(b.id))),
    ghosts = found.bricks.filter((b) => !brickOf(b.id)),
    ids = changed.length ? changed.map((b) => b.id) : finding.ids;
  // Nothing else that waits for a press stays up beside the bar.
  closeWheel();
  carry(null);
  setAim(null);
  // That also takes the Move tool and leaves Steps, and no piece is hidden or cut away after it.
  show(ids);
  state.fix = { code: finding.code, found, changed, ghosts, was };
  world.setOverrides(new Map(changed.map((b) => [b.id, b])));
  showSelection();
  updatePreview();
  const box = boxOf([...ids.map(brickOf), ...changed, ...ghosts]),
    // On a touch screen the bar lies over the foot of the picture, so the pieces go a little higher in it.
    down = hud.mode === 'desktop' ? 0 : 8;
  world.focus({ ...box, y: box.y - down, y2: box.y2 - down });
}
function apply() {
  const { found } = state.fix ?? {};
  if (!found) return;
  // The pieces go to their places with the edit itself, not once before it.
  letGo();
  const err = makeRepair(model, found);
  if (err) {
    world.sync();
    toast(err);
    return;
  }
  clickSound();
  runCheck();
  if (found.ops.add) setSel(model.lastAdded);
  const done = { Drop: 'Dropped', Swap: 'Swapped', Add: 'Added', Dissolve: 'Dissolved' };
  toast(withFallen(found.label.replace(/^\w+/, (word) => done[word])), 'undo');
}
function letGo() {
  state.fix = null;
  world.overrides = new Map();
  world.preview(null);
  showSelection();
  hud.dirty = true;
}
// Any other edit, and whatever else is asked for, ends the preview. The build then looks as it is.
export function closeFix() {
  if (!state.fix) return;
  letGo();
  world.sync();
  updatePreview();
}
// Let go of by who asked for it, a fix gives back what it took to show it. The camera stays, as it may have been moved
// since, but for a step that has a view to be seen from.
export function cancelFix() {
  if (!state.fix) return;
  const { view, ...was } = state.fix.was;
  Object.assign(state, was);
  applyHidden();
  sectionBack(view);
  closeFix();
  resumeSteps();
}
// What diagnostics says of it.
export const fixReport = () => ({
  fix: state.fix && { code: state.fix.code, label: state.fix.found.label },
  // The pieces that are drawn as a fix would have them.
  preview: (state.fix?.changed ?? []).map(({ id, part, x, y, z }) => ({ id, part, x, y, z })),
});
// The keys while a fix is shown. Answers whether the key was one of them. Only those that look at the build another way
// go on to do what they always do.
export function fixKey(key, repeat) {
  if (!state.fix) return false;
  if (key === 'enter') {
    if (!repeat) apply();
  } else if (key === 'escape') cancelFix();
  else if (['f', 't', 'o', 'x', 'h'].includes(key)) return false;
  return true;
}
