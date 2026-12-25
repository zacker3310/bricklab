// Aiming by touch: the ghost that shows where a piece would go, the adjustments in its bubble, and putting it down.
import { dims } from '../model.js';
import { model, state, hud, world } from './stage.js';
import { toast, clickSound } from './feedback.js';
import { carry } from './selection.js';
import { makeCandidate, updatePreview } from './build-tool.js';

// Touch placement. Touch has no hover, so the first tap aims: the ghost shows where the piece would go, with a bubble of
// adjustments above it. Tapping the ghost (or Place) puts it down. The ghost follows the camera like the wheel does.
export const ignoreId = () => (state.carry?.mode === 'move' ? state.carry.id : null);
export function setAim(a) {
  state.aim = a
    ? { part: a.part, color: a.color, r: a.r, x: a.x, y: a.y, z: a.z, ok: !model.valid(a, ignoreId()) }
    : null;
  if (a) state.coach = false;
  followAim(true);
  updatePreview();
  hud.dirty = true;
}
export function followAim(force = false) {
  const a = state.aim;
  if (!a) return;
  const p = world.screenOf(a);
  if (force || !a.screen || Math.abs(p.x - a.screen.x) > 0.5 || Math.abs(p.y - a.screen.y) > 0.5) {
    a.screen = p;
    hud.dirty = true;
  }
}
function inAim(point) {
  const a = state.aim,
    d = dims(a);
  return point.x >= a.x && point.x <= a.x + d.w && point.z >= a.z && point.z <= a.z + d.d;
}
export function aimOrPlace(x, y) {
  const hit = world.hit(x, y);
  if (state.aim && hit && inAim(hit.point)) {
    placeAim();
    return;
  }
  const c = makeCandidate(x, y);
  if (c) setAim(c);
}
export function placeAim() {
  const a = state.aim,
    c = state.carry;
  if (!a) return;
  if (!a.ok) {
    toast(model.valid(a, ignoreId()) || "It can't go there");
    return;
  }
  const err =
    c?.mode === 'move'
      ? model.update(c.id, { x: a.x, y: a.y, z: a.z, r: a.r })
      : model.add({ part: a.part, color: a.color, r: a.r, x: a.x, y: a.y, z: a.z });
  if (err) {
    toast(err);
    return;
  }
  clickSound();
  try {
    navigator.vibrate?.(12);
  } catch {}
  if (c && !(c.mode === 'copy' && state.sticky?.id === 'copy')) carry(null);
  setAim(null);
  toast(c?.mode === 'move' ? 'Moved' : 'Placed', 'undo');
}
// Adjusts the aimed ghost from its bubble. Turning also turns the piece in hand, so the next aim keeps the rotation.
export function adjustAim(how) {
  const a = state.aim;
  if (!a) return;
  if (how === 'rotate') {
    a.r = (a.r + 1) % 4;
    if (state.carry) state.carry.r = a.r;
    else state.rotation = a.r;
  } else if (how === 'raise') a.y++;
  else if (how === 'lower') a.y = Math.max(0, a.y - 1);
  setAim(a);
}
