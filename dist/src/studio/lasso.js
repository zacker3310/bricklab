// The lasso: a loop drawn round pieces on the screen selects the ones whose middle is inside it. state.sticky says that it
// waits for a press, and state.lasso holds the loop while one is drawn. The selection box goes by the same middles.
import { UNIT } from '../model.js';
import { lassoPick, thin } from '../cad.js';
import { keptBox, outOfSight } from '../view.js';
import { canvas, model, session, state, hud, world } from './stage.js';
import { toast } from './feedback.js';
import { selectFree } from './selection.js';
import { closeViewPanel } from './view-actions.js';

// A press that goes no further than this, in pixels, is a tap and not a loop.
const TAP = 12;
// Where the middle of every piece in sight is on the screen, as { id, x, y }. Pieces behind the camera are left out.
export function middlesOnScreen() {
  const { eye } = world,
    unseen = outOfSight(state),
    { pose } = world;
  eye.updateMatrixWorld();
  const e = eye.matrixWorldInverse.elements,
    out = [];
  for (const b of model.bricks) {
    if (unseen.has(b.id)) continue;
    const q = keptBox(b, state.view.section, pose),
      [x, y, z] = [(q.x + q.x2) / 2, ((q.y + q.y2) / 2) * UNIT, (q.z + q.z2) / 2];
    if (e[2] * x + e[6] * y + e[10] * z + e[14] < 0) out.push({ id: b.id, ...world.project(x, y, z) });
  }
  return out;
}
// What one finger does to the camera outside a loop. A finger that draws leaves the camera alone, but the camera still
// hears of it: when a second finger comes down the two of them pinch and pan as they always do.
let oneFinger = null;
function release() {
  if (oneFinger === null) return;
  world.controls.touches.ONE = oneFinger;
  oneFinger = null;
}
// Takes a press for the lasso, and answers whether the camera must not hear of it.
export function startLasso(e) {
  const touch = e.pointerType === 'touch';
  state.lasso = {
    path: [{ x: e.clientX, y: e.clientY }],
    // A touch screen has no Shift, so there a loop always adds.
    add: touch || e.shiftKey || e.metaKey || e.ctrlKey,
  };
  session.start = null;
  world.preview(null);
  hud.dirty = true;
  // A loop may leave the window and be let go out there.
  canvas.setPointerCapture(e.pointerId);
  world.controls.enabled = touch;
  if (touch) {
    oneFinger = world.controls.touches.ONE;
    world.controls.touches.ONE = null;
  }
  return !touch;
}
export function moveLasso(e) {
  // The browser merges the movements within a frame into one, and the loop goes through all of them.
  const points = e.getCoalescedEvents?.() ?? [];
  for (const p of points.length ? points : [e]) state.lasso.path.push({ x: p.clientX, y: p.clientY });
  hud.dirty = true;
}
// Gives up the loop that is being drawn, if there is one.
export function dropLasso() {
  if (!state.lasso) return;
  state.lasso = null;
  release();
  world.controls.enabled = true;
  hud.dirty = true;
}
export function endLasso(e) {
  const { path, add } = state.lasso;
  path.push({ x: e.clientX, y: e.clientY });
  dropLasso();
  // A dialog has come in front of what was being drawn round.
  if (state.modal) return;
  if (path.every((p) => Math.hypot(p.x - path[0].x, p.y - path[0].y) < TAP)) return;
  const inside = lassoPick(middlesOnScreen(), thin(path));
  // What can be done with them is shown where the View panel stands.
  if (inside.length) closeViewPanel();
  if (!inside.length) toast('No pieces inside that loop');
  else selectFree(inside, { add: add || e.shiftKey });
}
