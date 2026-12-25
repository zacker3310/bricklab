// Ways of looking at the build: what the View panel's own controls and commands do. None of them touches the document.
import { state, hud } from './stage.js';
import { toast } from './feedback.js';
import { setAim } from './aim.js';
import { closeWheel } from './wheel-actions.js';
import { viewPanelShown } from '../hud/view.js';

// Does what a control or a command of the View panel asks for, and answers whether the id was one of those. A drag in
// progress has the scene to itself, so nothing happens then.
export function viewAction(id) {
  const act = verbs[id];
  if (!act) return false;
  if (!state.drag && !state.box) act();
  return true;
}
const verbs = {
  __proto__: null,
  view: () => (viewPanelShown(state) ? closeViewPanel() : openViewPanel()),
  'viewpanel:close': closeViewPanel,
};
// Opens the panel in front of whatever has its place, and answers whether it is open. Steps keeps its own.
function openViewPanel() {
  if (state.steps) {
    toast('Leave Steps to open the View panel');
    return false;
  }
  closeWheel();
  setAim(null);
  state.sheet = state.menu = false;
  state.view.panel = true;
  hud.dirty = true;
  return true;
}
export function closeViewPanel() {
  state.view.panel = false;
  hud.dirty = true;
}
// Another build has come on the plate. What was set for looking at the old one goes, and what belongs to the workshop
// stays. So far there is only the latter.
export function resetView() {}
