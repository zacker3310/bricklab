// Mouse, pen and touch on the canvas: presses, moves and releases, sorted into clicks on controls, clicks in the world,
// drags, long presses and flicks on the wheel.
import { SLOTS, armed, chooses, slotAt } from '../wheel.js';
import { onBar } from '../hud/primitives.js';
import { pickHandle } from '../cad.js';
import { session, state, canvas, hud, world } from './stage.js';
import { toast } from './feedback.js';
import { openWheel, closeWheel, useSlot } from './wheel-actions.js';
import { setAim } from './aim.js';
import { handOver } from './aim-keys.js';
import { action } from './actions.js';
import { covered, updatePreview, clickWorld } from './build-tool.js';
import { dragTree, grabTree, letGoTree, wheelTree } from './edit-actions.js';
import { dragHistory, grabHistory, wheelHistory } from './history-bar.js';
import { dragSection, grabSection } from './inside.js';
import { dropLasso, endLasso, moveLasso, startLasso } from './lasso.js';
import { bindDragKeys, startDrag, moveDrag, endDrag, endBox } from './drag.js';
import { lookOnly, picking } from './view-actions.js';

// Pointer input. Presses on a piece can open the wheel three ways: a click with Select, a right-click with any tool, or a
// long press with any tool. With Select, pressing on a piece and flicking toward a slot picks it in one motion.
// A press is long by the times its two events carry. The timer only opens the wheel while the button is still down; on a
// busy machine it can run before a release that happened first is handled, and then the release takes it back.
const LONG_PRESS = 450,
  FLICK = 22;
// Controls that are grey for a reason a person can mend. Asked for then, what they do is refused and only says why.
const SAYS_WHY = /^(aim:(place|next)|view|steps:(shift:-?1|split|join))$/;
let activePointers = new Set(),
  multiGesture = false,
  pressTimer = 0;
export let lastPointerType = 'mouse';
// Where and when a press stopped the turntable. The controls that come back stand where Stop was, and the second press
// of a double one is not meant for them.
let stopped = null;
export function bindPointer() {
  session.pointers = activePointers;
  bindDragKeys();
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      canvas.focus({ preventScroll: true });
      lastPointerType = e.pointerType;
      handOver(e, true);
      activePointers.add(e.pointerId);
      if (activePointers.size > 1) {
        multiGesture = true;
        clearTimeout(pressTimer);
        // Two fingers move the camera, whatever the first was drawing.
        dropLasso();
      }
      session.noSnap = e.altKey;
      if (stopped && e.timeStamp - stopped.at < 400 && Math.hypot(e.clientX - stopped.x, e.clientY - stopped.y) < 24) {
        e.stopImmediatePropagation();
        return;
      }
      const zone = hud.hit(e.clientX, e.clientY),
        // Bars and panels keep a press as well, also between their controls.
        bar = !zone && onBar(hud, e.clientX, e.clientY),
        waiting = !zone && !bar && !state.modal && !lookOnly() && armed(state.sticky);
      if (waiting && state.sticky.id === 'lasso' && e.button === 0 && activePointers.size === 1) {
        if (startLasso(e)) e.stopImmediatePropagation();
        return;
      }
      // Presses that are about the selection: a gizmo handle starts a drag, and Shift draws a selection box.
      if (
        !zone &&
        !bar &&
        !waiting &&
        !state.modal &&
        !lookOnly() &&
        (chooses(state) || (state.tool === 'select' && e.shiftKey)) &&
        !(state.tool === 'select' && state.sticky) &&
        !state.wheel &&
        !state.carry &&
        e.button === 0 &&
        activePointers.size === 1
      ) {
        const handle =
          state.tool === 'transform' && state.sel.length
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
        !zone && !bar && !waiting && !state.modal && !state.carry && !state.wheel && !lookOnly()
          ? (world.hit(e.clientX, e.clientY)?.id ?? null)
          : null;
      // A Select press on a piece may become a flick, so it doesn't start moving the camera.
      const flickable =
        !!brick && state.tool === 'select' && e.button === 0 && e.pointerType === 'mouse' && !state.sticky;
      world.controls.enabled = !zone && !bar && !state.modal && !flickable;
      // A press on the build takes the focus back from the controls.
      if (!zone && !bar && !state.modal && !lookOnly()) hud.focus = -1;
      session.start = {
        x: e.clientX,
        y: e.clientY,
        zone: zone?.id,
        bar,
        // The rows of the hierarchy panel, or the marks of the history bar, when the press is on them.
        rows: grabTree(e),
        marks: grabHistory(e),
        // Whether the press holds the section plane by its track.
        plane: e.button === 0 && grabSection(zone, e),
        button: e.button,
        brick,
        // Begun when the build was only there to be looked at, a press does nothing to it when it ends either.
        look: lookOnly(),
        // Begun in the editor of the steps, it picks a piece there, and does nothing once the editor is gone.
        picks: picking(),
        flickable,
        shift: e.shiftKey,
        add: e.shiftKey || e.metaKey || e.ctrlKey,
        at: e.timeStamp,
        // Whether holding still here means something: on a piece, or on a slot or wheel colour.
        holdable: !!brick || /^(slot|wheelcolor):/.test(zone?.id || ''),
        held: false,
        aim: null,
      };
      hud.pressed = zone && !zone.disabled ? zone.id : null;
      hud.dirty = true;
      // Holding still on a piece opens its wheel; holding a slot or a wheel colour keeps that action going.
      clearTimeout(pressTimer);
      if (session.start.holdable)
        pressTimer = setTimeout(() => {
          if (!session.start || multiGesture) return;
          session.start.held = true;
          if (session.start.brick) {
            world.controls.enabled = false;
            session.start.aim = state.aim;
            openWheel(session.start.brick, { x: session.start.x, y: session.start.y });
          } else hud.dirty = true;
        }, LONG_PRESS);
      if (zone || bar || state.modal) e.stopImmediatePropagation();
    },
    true,
  );
  canvas.addEventListener('pointermove', (e) => {
    session.lastPointer = { x: e.clientX, y: e.clientY };
    if (session.clicked && Math.hypot(e.clientX - session.clicked.x, e.clientY - session.clicked.y) >= 4)
      session.clicked = null;
    lastPointerType = e.pointerType;
    session.noSnap = e.altKey;
    handOver(e);
    if (state.drag) {
      moveDrag(e);
      return;
    }
    if (state.lasso) {
      moveLasso(e);
      return;
    }
    if (state.box) {
      state.box.x1 = e.clientX;
      state.box.y1 = e.clientY;
      hud.dirty = true;
      return;
    }
    const z = hud.hit(e.clientX, e.clientY);
    const byTouch = e.pointerType !== 'mouse';
    if (hud.hover !== z?.id || hud.byTouch !== byTouch) {
      hud.hover = z?.id;
      hud.byTouch = byTouch;
      hud.dirty = true;
    }
    canvas.style.cursor = z
      ? 'pointer'
      : onBar(hud, e.clientX, e.clientY)
        ? 'default'
        : state.carry || armed(state.sticky) || state.tool === 'build'
          ? 'crosshair'
          : 'grab';
    const dist = session.start ? Math.hypot(e.clientX - session.start.x, e.clientY - session.start.y) : 0;
    if (session.start?.rows && dist > 6) dragTree(session.start.rows, e);
    if (session.start?.marks && dist > 6) dragHistory(session.start.marks, e);
    if (session.start?.plane) dragSection(e);
    if (dist > 10) {
      clearTimeout(pressTimer);
      session.start.holdable = false;
    }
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
      // After a press on a control the hand is at rest there, and Tab goes on among them. After one on the build it does not.
      session.clicked =
        !session.start || session.start.zone || session.start.bar || state.modal
          ? { x: e.clientX, y: e.clientY }
          : null;
      if (state.drag) {
        const { tap } = state.drag;
        endDrag(true);
        // A finger's reach round a handle covers the pieces near it, so a tap there goes to them.
        if (tap && !multiGesture && e.timeStamp - tap.at < LONG_PRESS) clickWorld(tap.x, tap.y, true);
        return;
      }
      if (state.lasso) {
        endLasso(e);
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
        dist = Math.hypot(e.clientX - st.x, e.clientY - st.y),
        moved = dist > 6,
        long = e.timeStamp - st.at >= LONG_PRESS,
        // Held long enough, but let go before the timer had a chance to run.
        late = long && !st.held && st.holdable && !multiGesture;
      if (st.held && !long) {
        st.held = false;
        // A flick with Select would have opened the wheel anyway, so that one stays.
        if (st.brick && !(st.flickable && dist > FLICK)) {
          closeWheel();
          if (st.aim) setAim(st.aim);
        }
      } else if (late) st.held = true;
      const zone = hud.hit(e.clientX, e.clientY),
        w = state.wheel;
      session.start = null;
      hud.pressed = null;
      // Releasing a flick (or a long press that opened the wheel) over a slot picks it; anywhere else leaves the wheel open.
      if (st.rows && moved) letGoTree(st.rows, e);
      else if (st.zone === 'sheet:handle' && moved && e.clientY - st.y > 20) state.sheet = false;
      else if (w?.flick) {
        w.flick = null;
        if (w.hi >= 0) {
          const slot = SLOTS[w.hi];
          w.hi = -1;
          // With Select a press with Shift already down draws the box, so what counts is Shift as the flick ends.
          useSlot(slot.id, w.id, st.shift || e.shiftKey);
        }
      } else if (!moved && !multiGesture && st.zone && zone?.id === st.zone) {
        if (zone.disabled) {
          if (zone.id.startsWith('slot:')) toast(zone.label.replace(', unavailable: ', ': '));
          else if (SAYS_WHY.test(zone.id)) action(zone.id);
        } else {
          stopped =
            st.zone === 'turntable' && state.view.turntable ? { x: e.clientX, y: e.clientY, at: e.timeStamp } : null;
          action(st.zone, { keep: st.shift || st.held, add: st.add, told: zone.told });
        }
      } else if (
        !moved &&
        !multiGesture &&
        !st.zone &&
        !st.bar &&
        !covered(e.clientX, e.clientY) &&
        !state.modal &&
        (st.picks ? picking() : !st.look)
      ) {
        if (state.wheel) closeWheel();
        else if (((st.button === 2 && !st.held) || late) && st.brick) openWheel(st.brick);
        // A held press whose wheel is gone by now had it closed with a key, so there is nothing left to do.
        else if (st.button === 0 && !st.held)
          clickWorld(e.clientX, e.clientY, e.pointerType !== 'mouse', { add: st.add, at: e.timeStamp });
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
    dropLasso();
    activePointers.clear();
    multiGesture = false;
    session.start = null;
    clearTimeout(pressTimer);
    hud.pressed = null;
    hud.dirty = true;
    world.controls.enabled = true;
  });
  // A finger lifting also counts as leaving, so this clears only the hover preview; an aimed ghost stays until placed or cancelled.
  canvas.addEventListener('pointerleave', (e) => {
    if (!session.start) {
      session.lastPointer = null;
      if (e.pointerType === 'mouse' && hud.hover) {
        hud.hover = null;
        hud.dirty = true;
      }
      updatePreview();
    }
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener(
    'wheel',
    (e) => {
      wheelTree(e);
      wheelHistory(e);
      if (hud.hit(e.clientX, e.clientY) || state.modal) {
        e.stopImmediatePropagation();
        e.preventDefault();
      }
    },
    { capture: true, passive: false },
  );
}
