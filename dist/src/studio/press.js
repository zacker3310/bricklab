// Presses that belong to something else by the time they end: one that began on the build before a dialog came in front of
// it, and those of other fingers while a handle of the Move tool is dragged.
import { onDialog } from '../commands.js';
import { session, state, hud, world } from './stage.js';
import { endDrag } from './drag.js';
import { dropLasso } from './lasso.js';

// Lets go of the press in progress, so that nothing comes of it when it ends.
export function dropPress() {
  if (state.drag) endDrag(false);
  dropLasso();
  if (state.box || session.start) world.controls.enabled = true;
  state.box = null;
  session.start = null;
  hud.pressed = null;
  hud.dirty = true;
}
export function bindPress() {
  onDialog(dropPress);
  // The pointers that came down during a drag. What they do is kept from the build until they lift.
  const others = new Set();
  const keep = (e) => {
    e.preventDefault();
    e.stopImmediatePropagation();
  };
  const listen = (type, listener) => window.addEventListener(type, listener, { capture: true, passive: false });
  listen('pointerdown', (e) => {
    others.delete(e.pointerId);
    if (!state.drag || e.pointerId === state.drag.pointer) return;
    others.add(e.pointerId);
    keep(e);
    // With another finger beside it, the first one is no tap any more, however soon it lifts.
    if (state.drag.tap) state.drag.tap.at = -Infinity;
    // The drag is not an edit yet, so it is what Undo takes back, also while there is nothing else to undo.
    if (['undo', 'redo'].includes(hud.hit(e.clientX, e.clientY)?.id)) endDrag(false);
  });
  listen('pointermove', (e) => others.has(e.pointerId) && keep(e));
  for (const type of ['pointerup', 'pointercancel']) listen(type, (e) => others.delete(e.pointerId) && keep(e));
}
