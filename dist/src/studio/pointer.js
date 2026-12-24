// Mouse, pen and touch on the canvas: presses, moves and releases, sorted into clicks on controls, clicks in the world,
// drags, long presses and flicks on the wheel.
import { SLOTS, slotAt, blockedSlots } from '../wheel.js';
import { pickHandle } from '../cad.js';
import { model, session, state, canvas, hud, world } from './stage.js';
import { toast } from './feedback.js';
import { brickOf } from './selection.js';
import { openWheel, closeWheel, useSlot } from './wheel-actions.js';
import { action } from './actions.js';
import { updatePreview, clickWorld } from './build-tool.js';
import { startDrag, moveDrag, endDrag, endBox } from './drag.js';

// Pointer input. Presses on a piece can open the wheel three ways: a click with Select, a right-click with any tool, or a
// long press with any tool. With Select, pressing on a piece and flicking toward a slot picks it in one motion.
const LONG_PRESS = 450,
  FLICK = 22;
let activePointers = new Set(),
  multiGesture = false,
  pressTimer = 0;
export let lastPointerType = 'mouse';
export function bindPointer() {
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      canvas.focus({ preventScroll: true });
      lastPointerType = e.pointerType;
      activePointers.add(e.pointerId);
      if (activePointers.size > 1) {
        multiGesture = true;
        clearTimeout(pressTimer);
      }
      session.noSnap = e.altKey;
      const zone = hud.hit(e.clientX, e.clientY);
      // The Move tool's own presses: a gizmo handle starts a drag, and Shift on open ground draws a selection box.
      if (
        !zone &&
        !state.modal &&
        !state.steps &&
        state.tool === 'transform' &&
        !state.wheel &&
        !state.carry &&
        e.button === 0 &&
        activePointers.size === 1
      ) {
        const handle = state.sel.length
          ? pickHandle(world.gizmoHandles(), { x: e.clientX, y: e.clientY }, e.pointerType === 'mouse' ? 12 : 26)
          : null;
        if (handle) {
          startDrag(handle, e);
          e.stopImmediatePropagation();
          return;
        }
        if (e.shiftKey) {
          world.controls.enabled = false;
          state.box = { x0: e.clientX, y0: e.clientY, x1: e.clientX, y1: e.clientY, add: true };
          hud.dirty = true;
          e.stopImmediatePropagation();
          return;
        }
      }
      const brick =
        !zone && !state.modal && !state.carry && !state.wheel && !state.steps
          ? (world.hit(e.clientX, e.clientY)?.id ?? null)
          : null;
      // A Select press on a piece may become a flick, so it doesn't start moving the camera.
      const flickable =
        !!brick && state.tool === 'select' && e.button === 0 && e.pointerType === 'mouse' && !state.sticky;
      world.controls.enabled = !zone && !state.modal && !flickable;
      session.start = {
        x: e.clientX,
        y: e.clientY,
        zone: zone?.id,
        button: e.button,
        brick,
        flickable,
        shift: e.shiftKey,
        add: e.shiftKey || e.metaKey || e.ctrlKey,
        held: false,
      };
      hud.pressed = zone && !zone.disabled ? zone.id : null;
      hud.dirty = true;
      // Holding still on a piece opens its wheel; holding a slot or a wheel colour keeps that action going.
      clearTimeout(pressTimer);
      if (brick || /^(slot|wheelcolor):/.test(zone?.id || ''))
        pressTimer = setTimeout(() => {
          if (!session.start || multiGesture) return;
          session.start.held = true;
          if (session.start.brick) {
            world.controls.enabled = false;
            openWheel(session.start.brick, { x: session.start.x, y: session.start.y });
          } else hud.dirty = true;
        }, LONG_PRESS);
      if (zone || state.modal) e.stopImmediatePropagation();
    },
    true,
  );
  canvas.addEventListener('pointermove', (e) => {
    session.lastPointer = { x: e.clientX, y: e.clientY };
    lastPointerType = e.pointerType;
    session.noSnap = e.altKey;
    if (state.drag) {
      moveDrag(e);
      return;
    }
    if (state.box) {
      state.box.x1 = e.clientX;
      state.box.y1 = e.clientY;
      hud.dirty = true;
      return;
    }
    const z = hud.hit(e.clientX, e.clientY);
    if (hud.hover !== z?.id) {
      hud.hover = z?.id;
      hud.dirty = true;
    }
    canvas.style.cursor = z ? 'pointer' : state.carry || state.tool === 'build' ? 'crosshair' : 'grab';
    const dist = session.start ? Math.hypot(e.clientX - session.start.x, e.clientY - session.start.y) : 0;
    if (dist > 10) clearTimeout(pressTimer);
    if (session.start?.flickable && !state.wheel && dist > FLICK)
      openWheel(session.start.brick, { x: session.start.x, y: session.start.y });
    const w = state.wheel;
    if (w?.flick && !w.ring) {
      const i = slotAt(e.clientX - w.flick.x, e.clientY - w.flick.y, FLICK);
      if (i !== w.hi) {
        w.hi = i;
        hud.dirty = true;
      }
    }
    if (session.start && dist > 6) {
      world.preview(null);
      return;
    }
    updatePreview();
  });
  canvas.addEventListener(
    'pointerup',
    (e) => {
      activePointers.delete(e.pointerId);
      clearTimeout(pressTimer);
      if (state.drag) {
        endDrag(true);
        return;
      }
      if (state.box) {
        endBox();
        return;
      }
      if (!session.start) {
        if (!activePointers.size) multiGesture = false;
        return;
      }
      const st = session.start,
        moved = Math.hypot(e.clientX - st.x, e.clientY - st.y) > 6,
        zone = hud.hit(e.clientX, e.clientY),
        w = state.wheel;
      session.start = null;
      hud.pressed = null;
      // Releasing a flick (or a long press that opened the wheel) over a slot picks it; anywhere else leaves the wheel open.
      if (st.zone === 'sheet:handle' && moved && e.clientY - st.y > 20) state.sheet = false;
      else if (w?.flick) {
        w.flick = null;
        if (w.hi >= 0) {
          const slot = SLOTS[w.hi];
          w.hi = -1;
          if (!blockedSlots(model, brickOf(w.id))[slot.id]) useSlot(slot.id, w.id, st.shift);
          else toast(`${slot.label}: ${blockedSlots(model, brickOf(w.id))[slot.id]}`);
        }
      } else if (!moved && !multiGesture && st.zone && zone?.id === st.zone) {
        if (zone.disabled) {
          if (zone.id.startsWith('slot:')) toast(zone.label.replace(', unavailable: ', ': '));
        } else action(st.zone, { keep: st.shift || st.held });
      } else if (!moved && !multiGesture && !st.zone && !zone && !state.modal) {
        if (state.wheel) closeWheel();
        else if (st.button === 2 && st.brick) openWheel(st.brick);
        else if (st.button === 0 && !st.held)
          clickWorld(e.clientX, e.clientY, e.pointerType !== 'mouse', { add: st.add });
      }
      if (!activePointers.size) multiGesture = false;
      world.controls.enabled = true;
      hud.dirty = true;
    },
    true,
  );
  canvas.addEventListener('pointercancel', () => {
    if (state.drag) endDrag(false);
    state.box = null;
    activePointers.clear();
    multiGesture = false;
    session.start = null;
    clearTimeout(pressTimer);
    hud.pressed = null;
    hud.dirty = true;
    world.controls.enabled = true;
  });
  // A finger lifting also counts as leaving, so this clears only the hover preview; an aimed ghost stays until placed or cancelled.
  canvas.addEventListener('pointerleave', () => {
    if (!session.start) {
      session.lastPointer = null;
      updatePreview();
    }
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener(
    'wheel',
    (e) => {
      if (hud.hit(e.clientX, e.clientY) || state.modal) {
        e.stopImmediatePropagation();
        e.preventDefault();
      }
    },
    { capture: true, passive: false },
  );
}
