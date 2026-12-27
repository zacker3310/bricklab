// Turning a hinge: the buttons, the typed angle and the palette's commands. Its drawing is in ../hud/hinge.js.
import { degrees } from '../hinge.js';
import { parseAngle } from '../cad.js';
import { askFields, inlineInput } from '../commands.js';
import { hingeInHand, steppedAngle } from '../hud/hinge.js';
import { model, state, hud } from './stage.js';
import { clickSound, toast } from './feedback.js';
import { openCatalog } from './catalog-actions.js';

// Does what a control or a command asks for, and answers whether the id was one of these.
export function hingeAction(id) {
  if (id === 'hinge:parts') {
    openCatalog('Hinges');
    return true;
  }
  const act = verbs[id];
  if (!act) return false;
  const h = hingeInHand(state);
  if (h) act(h);
  else toast('Select the side of a hinge that should turn');
  return true;
}
const verbs = {
  'hinge:less': (h) => step(h, -1),
  'hinge:more': (h) => step(h, 1),
  'hinge:close': (h) => (h.angle ? said(turn(h, 0)) : toast('This hinge is closed')),
  'hinge:type': askAngle,
  // On the desktop the angle is typed where it stands. A touch screen's keyboard would cover it there.
  'field:hinge': (h) => (hud.mode === 'desktop' ? typeAngle(h) : askAngle(h)),
};
// Turns it, and answers why not, or null. A run of presses is one step for Undo.
function turn({ a, b, angle }, to, run = null) {
  if (to === angle) return null;
  const err = model.setJoint({ a, b, angle: to }, null, run);
  if (err) return err;
  clickSound();
  if (state.sym) toast('Only this hinge was turned. Symmetry does not turn its mirror image.');
  return null;
}
const said = (err) => err && toast(err);
const step = (h, way) => said(turn(h, steppedAngle(h, way), `hinge:${h.a}:${h.b}`));
// Turns it to a typed angle, and answers what is wrong with that, or null.
function typed(h, text) {
  try {
    return turn(h, parseAngle(text, h.angle));
  } catch (e) {
    return e.message;
  }
}
function typeAngle(h) {
  const zone = hud.zones.find((z) => z.id === 'field:hinge');
  if (zone) inlineInput(zone, degrees(h.angle), (text) => typed(h, text));
}
function askAngle(h) {
  askFields(
    'Hinge Angle',
    [{ name: 'angle', label: `Degrees (${degrees(h.lo)} to ${degrees(h.hi)})`, value: degrees(h.angle) }],
    ({ angle }) => typed(h, angle),
  );
}
