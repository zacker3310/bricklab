// Turning live symmetry on and off and moving its plane. The plane is state.sym, for the visit only: it is not kept in
// the file, and another build starts without one. What it does to an edit is in commit.js.
import { planeOf } from '../symmetry.js';
import { reach } from '../model.js';
import { parseNumber } from '../cad.js';
import { askFields } from '../commands.js';
import { chooses } from '../wheel.js';
import { model, state, hud } from './stage.js';
import { toast } from './feedback.js';
import { selBricks, showSelection } from './selection.js';
import { planeChanged } from './commit.js';
import { closeSteps } from './steps-view.js';
import { setAim } from './aim.js';
import { updatePreview } from './build-tool.js';
import { typeInto } from './fields.js';

// How far the plane goes with one press, in studs, and with Shift: four of them, as a piece that is moved does.
const STEP = 0.5,
  FAR = 4;
// Does what a control or a command of symmetry asks for, and answers whether the id was one of those.
export function symmetryAction(id, { keep = false } = {}) {
  if (!/^(sym:|edit:sym(:|$))/.test(id)) return false;
  // The pieces are on their way somewhere.
  if (state.drag) return true;
  const { sym } = state;
  if (id === 'edit:sym') setAxis(!sym ? 'x' : sym.axis === 'x' ? 'z' : null);
  else if (id === 'edit:sym:x' || id === 'edit:sym:z') setAxis(id.slice(9));
  else if (id === 'edit:sym:off' || id === 'sym:off') setAxis(null);
  else if (id === 'edit:sym:at') planeDialog();
  else if (sym && id === 'sym:at') typePlane();
  else if (sym && (id === 'sym:less' || id === 'sym:more')) {
    const far = reach(model.plate),
      by = keep ? FAR : STEP,
      at = Math.max(-far, Math.min(far, sym.at + (id === 'sym:more' ? by : -by)));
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
  } else toast('Symmetry is off already');
}
// Where a typed number puts the plane. Throws what is wrong with it.
function readAt(text, now) {
  const far = reach(model.plate),
    at = parseNumber(text, now, 'stud', STEP);
  if (Math.abs(at) > far) throw Error(`Numbers from -${far} to ${far}`);
  return at + 0;
}
// On the chip, over the number that is there.
function typePlane() {
  typeInto('sym:at', state.sym.at, (text) => {
    if (!state.sym) return null;
    try {
      setPlane({ ...state.sym, at: readAt(text, state.sym.at) });
      return null;
    } catch (e) {
      return e.message;
    }
  });
}
// In a form, which also says which way the plane lies. It turns symmetry on where it is off.
async function planeDialog() {
  const now = state.sym ?? planeOf(state.tool === 'transform' ? selBricks() : [], 'x'),
    values = await askFields(
      'Symmetry Plane',
      [
        {
          name: 'axis',
          label: 'Across',
          value: now.axis,
          options: [
            ['x', 'X'],
            ['z', 'Z'],
          ],
        },
        { name: 'at', label: 'At (studs)', value: now.at },
      ],
      (v) => {
        try {
          readAt(v.at, now.at);
          return null;
        } catch (e) {
          return e.message;
        }
      },
    );
  if (!values) return;
  closeSteps();
  setPlane({ axis: values.axis, at: readAt(values.at, now.at) });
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
