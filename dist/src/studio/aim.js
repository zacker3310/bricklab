// Aiming by touch: the ghost that shows where a piece would go, the adjustments in its bubble, and putting it down.
import { UNIT, bounds, offsetsOf } from '../model.js';
import { putAt } from '../cad.js';
import { model, state, hud, world } from './stage.js';
import { toast, clickSound } from './feedback.js';
import { brickOf, carry } from './selection.js';
import { change, makeCandidate, place, updatePreview } from './build-tool.js';
import { added, leftOut, spotFor } from './commit.js';
import { withFallen } from './transform.js';
import { dropCoach } from './persist.js';
import { lastAsked, nextUnderPointer, spotReport, spotsFor } from './spots.js';
import { orBehind } from './inside.js';
import { used } from './catalog-actions.js';
import { comeDown, goOn, judge, placedWords } from './aim-keys.js';

// Touch placement. Touch has no hover, so the first tap aims: the ghost shows where the piece would go, with a bubble of
// adjustments above it. Tapping the ghost (or Place) puts it down. The ghost follows the camera like the wheel does. A ghost
// that the keyboard moves is the same one, with `keys` on it: see aim-keys.js.
export const ignoreId = () => (state.carry?.mode === 'move' ? state.carry.id : null);
export function setAim(a) {
  // It is seen in the finish that it would be placed in.
  const { finish } = state.carry ?? state;
  state.aim = a
    ? {
        part: a.part,
        color: a.color,
        ...(finish && { finish }),
        r: a.r,
        x: a.x,
        y: a.y,
        z: a.z,
        ...offsetsOf(a),
        ok: !spotFor(a, ignoreId()).why,
        // What the solver was asked for this ghost, and the spots round it that the bubble's button goes through.
        asked: a.asked,
        ...(a.asked && spotsFor(a.asked, a)),
        ...(a.keys && { keys: a.keys }),
      }
    : null;
  if (a?.keys) judge(state.aim);
  // The first lesson on a phone is about a tap, which a key does not teach.
  if (a && !a.keys) dropCoach();
  followAim(true);
  updatePreview();
  hud.dirty = true;
  if (a?.keys && a.keys.part !== a.part) comeDown();
}
export function followAim(force = false) {
  const a = state.aim;
  if (!a) return;
  if (a.keys && a.keys.revision !== model.revision) judge(a);
  const p = world.screenOf(a);
  if (force || !a.screen || Math.abs(p.x - a.screen.x) > 0.5 || Math.abs(p.y - a.screen.y) > 0.5) {
    a.screen = p;
    hud.dirty = true;
  }
}
// Whether a screen point is on the ghost as it is seen: the view ray enters the space the piece would fill, and nothing
// built stands in front of it there.
function onAim(x, y) {
  const a = state.aim,
    box = bounds(a),
    ray = world.rayAt(x, y),
    { origin } = ray,
    enter = meets(
      ray,
      { x: box.X / 2, y: box.y * UNIT, z: box.Z / 2 },
      { x: box.X2 / 2, y: box.y2 * UNIT, z: box.Z2 / 2 },
    );
  if (!enter) return false;
  const { id, point } = world.hit(x, y) || {};
  return !id || Math.hypot(point.x - origin.x, point.y - origin.y, point.z - origin.z) > enter - 0.01;
}
// How far along a view ray a box begins, or null where the ray passes it by.
export function meets({ origin, dir }, low, high) {
  let enter = 0,
    leave = Infinity;
  for (const k of ['x', 'y', 'z']) {
    // Looking straight along an axis plane a direction can be 0, which must not divide 0 by 0.
    const step = dir[k] || 1e-9,
      t = [(low[k] - origin[k]) / step, (high[k] - origin[k]) / step];
    enter = Math.max(enter, Math.min(...t));
    leave = Math.min(leave, Math.max(...t));
  }
  return enter > leave ? null : enter || 1e-9;
}
export function aimOrPlace(x, y) {
  if (state.aim && onAim(x, y)) {
    placeAim();
    return;
  }
  const c = makeCandidate(x, y);
  if (c) setAim({ ...c, asked: lastAsked() });
}
// Puts the ghost on the next of the spots round it, or takes the mouse's piece on to its next one.
export function nextSpot() {
  const { aim } = state;
  if (!aim) {
    if (nextUnderPointer()) updatePreview();
    else toast('Point at a place where a piece in hand could go in more than one way');
    return;
  }
  const { i, n } = spotReport() ?? { n: 0 };
  if (n && !(n === 1 && i === 1)) setAim({ ...aim, dx: 0, dz: 0, ...aim.spots[i % n] });
  else toast('This is the only spot here. Aim somewhere else for more.');
}
export function placeAim() {
  const a = state.aim,
    c = state.carry;
  if (!a) return;
  if (!a.ok) {
    toast(spotFor(a, ignoreId()).why || "It can't go there");
    return;
  }
  const { revision } = model,
    err =
      c?.mode === 'move'
        ? change(brickOf(c.id), putAt(brickOf(c.id), a))
        : place({
            part: a.part,
            color: a.color,
            ...(a.finish && { finish: a.finish }),
            r: a.r,
            x: a.x,
            y: a.y,
            z: a.z,
            ...offsetsOf(a),
          });
  if (err) {
    toast(err);
    return;
  }
  clickSound();
  if (!c) used({ part: a.part, colour: a.color });
  try {
    navigator.vibrate?.(12);
  } catch {}
  if (c && !(c.mode === 'copy' && state.sticky?.id === 'copy')) carry(null);
  const [id, did] = c?.mode === 'move' ? [c.id, 'Moved'] : [added().at(-1), a.keys ? placedWords(a) : 'Placed'];
  if (a.keys && (!c || state.carry)) goOn(a);
  else setAim(null);
  toast(leftOut() ?? orBehind(id, withFallen(did), did), model.revision !== revision && 'undo');
}
// Adjusts the aimed ghost from its bubble. Turning also turns the piece in hand, so the next aim keeps the rotation.
export function adjustAim(how) {
  const a = state.aim;
  if (!a) return;
  if (how === 'rotate') {
    a.r = (a.r + 1) % 4;
    if (a.asked) a.asked = { ...a.asked, r: a.r };
    if (state.carry) state.carry.r = a.r;
    else state.rotation = a.r;
  } else if (how === 'raise') a.y++;
  else if (how === 'lower') a.y = Math.max(0, a.y - 1);
  if (a.keys && how === 'rotate') comeDown();
  else setAim(a);
}
