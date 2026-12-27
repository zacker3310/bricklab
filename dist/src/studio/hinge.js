// Turning a hinge: the buttons, the typed angle and the palette's commands. Its drawing is in ../hud/hinge.js.
import { HINGE, carries, degrees } from '../hinge.js';
import { outOfSight } from '../view.js';
import { parseAngle } from '../cad.js';
import { askFields } from '../commands.js';
import { hingeInHand, steppedAngle } from '../hud/hinge.js';
import { model, state, hud } from './stage.js';
import { clickSound, toast } from './feedback.js';
import { openCatalog } from './catalog-actions.js';
import { typeInto } from './fields.js';
import { wentAlong } from './whole.js';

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
  const hidden = outOfSight(state),
    along = hidden.size ? model.members(b).filter((id) => hidden.has(id)).length : 0,
    news = [
      // What stands on the turning side and is no part of it falls, or stays in the air where there is no gravity.
      model.fallen
        ? `${model.fallen === 1 ? '1 piece' : `${model.fallen} pieces`} fell. ${HINGE.grouped}`
        : !angle && !model.gravity && carries(model, b) && HINGE.grouped,
      along && `${wentAlong(along)}.`,
      state.sym && 'Only this hinge was turned. Symmetry does not turn its mirror image.',
    ].filter(Boolean);
  if (news.length) toast(news.join(' '), model.fallen ? 'undo' : null);
  return null;
}
const said = (err) => err && toast(err);
const step = (h, way) => said(turn(h, steppedAngle(h, way), `hinge:${h.a}:${h.b}`));
// An assistant may change the build while the field is open.
function lost({ a, b }) {
  const h = hingeInHand(state);
  return h?.a === a && h.b === b ? null : 'This hinge is not selected any more';
}
// Turns it to a typed angle, and answers what is wrong with that, or null.
function typed(asked, text) {
  const why = lost(asked);
  if (why) return why;
  const h = hingeInHand(state);
  try {
    return turn(h, parseAngle(text, h.angle));
  } catch (e) {
    return e.message;
  }
}
const typeAngle = (h) =>
  typeInto(
    'field:hinge',
    degrees(h.angle),
    (text) => typed(h, text),
    () => lost(h),
  );
function askAngle(h) {
  askFields(
    'Hinge Angle',
    [{ name: 'angle', label: `Degrees (${degrees(h.lo)} to ${degrees(h.hi)})`, value: degrees(h.angle) }],
    ({ angle }) => typed(h, angle),
    'Turn',
    HINGE.grouped,
  );
}
