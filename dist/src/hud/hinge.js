// The controls of a hinge: a row in the desktop inspector, and a strip that goes with the Move bar on touch screens. They
// are there while the selection is one whole side of a hinge. What they do is in ../studio/hinge.js.
import { degrees } from '../hinge.js';
import { unseenOf } from '../outline.js';
import { outOfSight } from '../view.js';
import { chooses } from '../wheel.js';
import { C } from './theme.js';
import { remembered } from './edit.js';

const handFor = remembered((s) => {
  const { model, sel, exact, picked } = s;
  return model.hingeOf([...sel, ...unseenOf(model, { sel, exact, picked, hidden: outOfSight(s) })]);
});
// The hinge that the selection is a side of, { a, b, angle, lo, hi }, or null, and null as well for a tool that does not work
// on a selection. Hidden pieces of a selected group count as selected. It is looked for again when the build, the selection
// or what is hidden changes.
export const hingeInHand = (s) =>
  chooses(s)
    ? handFor(s, s.model, s.model.revision, s.sel, s.exact, s.picked, s.visOff, s.visOff.size, s.behind)
    : null;

// Fifteen degrees, in tenths.
const STEP = 150;
// The next multiple of that one way, or the end of the way if that is nearer.
export function steppedAngle({ angle, lo, hi }, way) {
  const next = way < 0 ? (Math.ceil(angle / STEP) - 1) * STEP : (Math.floor(angle / STEP) + 1) * STEP;
  return Math.max(lo, Math.min(hi, next));
}
const limits = ({ lo, hi }) => `${degrees(lo)} to ${degrees(hi)} degrees`;
const stepper = (h, way) => ({
  disabled: way < 0 ? h.angle <= h.lo : h.angle >= h.hi,
  aria: `Turn Hinge to ${degrees(steppedAngle(h, way))} Degrees`,
});
const angleField = (hud, h, x, y, wide, high) =>
  hud.field('field:hinge', `${degrees(h.angle)}°`, x, y, wide, high, `Hinge angle, ${limits(h)}. Click to type.`);

// A row of the inspector, from `x` to `right` and `high` pixels high.
export function hingeRow(hud, h, x, right, y, high) {
  hud.text('Hinge', x, y + high / 2, 13, C.muted, 650);
  const from = x + 42;
  hud.button('hinge:less', '−', from, y, high, high, stepper(h, -1));
  angleField(hud, h, from + high + 4, y, right - from - 2 * high - 8, high);
  hud.button('hinge:more', '+', right - high, y, high, high, stepper(h, 1));
}
// Four of a fingertip's size in a line `wide` pixels long.
export function hingeKeys(hud, h, x, y, wide, gap) {
  const bw = (wide - 3 * gap) / 4,
    at = (i) => x + i * (bw + gap);
  hud.button('hinge:less', '−15°', at(0), y, bw, 46, stepper(h, -1));
  angleField(hud, h, at(1), y, bw, 46);
  hud.button('hinge:more', '+15°', at(2), y, bw, 46, stepper(h, 1));
  hud.button('hinge:close', 'Close', at(3), y, bw, 46, { small: true, disabled: !h.angle, aria: 'Close Hinge' });
}
