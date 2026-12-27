// Turning live symmetry on and off and moving its plane. The plane is state.sym, for the visit only: it is not kept in
// the file, and another build starts without one. What it does to an edit is in commit.js.
import { planeOf } from '../symmetry.js';
import { reach } from '../model.js';
import { chooses } from '../wheel.js';
import { model, state, hud } from './stage.js';
import { toast } from './feedback.js';
import { selBricks, showSelection } from './selection.js';
import { planeChanged } from './commit.js';
import { closeSteps } from './steps-view.js';
import { setAim } from './aim.js';
import { updatePreview } from './build-tool.js';

// Does what a control or a command of symmetry asks for, and answers whether the id was one of those.
export function symmetryAction(id) {
  if (!/^(sym:|edit:sym(:|$))/.test(id)) return false;
  // The pieces are on their way somewhere.
  if (state.drag) return true;
  const { sym } = state;
  if (id === 'edit:sym') setAxis(!sym ? 'x' : sym.axis === 'x' ? 'z' : null);
  else if (id === 'edit:sym:x' || id === 'edit:sym:z') setAxis(id.slice(9));
  else if (id === 'edit:sym:off' || id === 'sym:off') setAxis(null);
  else if (sym && (id === 'sym:less' || id === 'sym:more')) {
    const far = reach(model.plate),
      at = Math.max(-far, Math.min(far, sym.at + (id === 'sym:more' ? 0.5 : -0.5)));
    setPlane({ ...sym, at });
  }
  return true;
}
// The plane goes through the middle of what the Move tool has selected, or of the plate.
function setAxis(axis) {
  if (axis) {
    closeSteps();
    setPlane(planeOf(chooses(state) ? selBricks() : [], axis));
  } else if (state.sym) {
    setPlane(null);
    toast('Symmetry off');
  }
}
function setPlane(sym) {
  state.sym = sym;
  planeChanged();
  showSelection();
  if (state.aim) setAim(state.aim);
  else updatePreview();
  hud.dirty = true;
}
// Another build is on the plate.
export function forgetSymmetry() {
  if (state.sym) setPlane(null);
}
