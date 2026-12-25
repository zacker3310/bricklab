// The keyboard: shortcuts, the keys that drive the wheel and the Move tool, and focus moving from control to control.
import { SLOTS } from '../wheel.js';
import { typing } from '../commands.js';
import { session, state, hud, world } from './stage.js';
import { toast } from './feedback.js';
import { carry, select, showSelection, setSel } from './selection.js';
import { nudge, transformAction } from './transform.js';
import { goStep, closeSteps } from './steps-view.js';
import { openWheel, closeWheel, stopSticky, useSlot } from './wheel-actions.js';
import { setAim } from './aim.js';
import { action } from './actions.js';
import { updatePreview } from './build-tool.js';

export function bindKeyboard() {
  // Keys act on the piece the wheel is open on: 1–8 pick slots, arrows and Enter pick by direction, and each action also
  // has a letter (R rotate, [ ] lower/raise, P paint, D copy, M move, X or Delete delete, U use). Shift keeps it going.
  window.addEventListener('keyup', (e) => {
    if (e.key === 'Alt' && session.noSnap) {
      session.noSnap = false;
      updatePreview();
    }
  });
  window.addEventListener('keydown', (e) => {
    if (typing()) return;
    if (e.key === 'Alt' && !session.noSnap) {
      session.noSnap = true;
      updatePreview();
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      hud.focus = (hud.focus + (e.shiftKey ? -1 : 1) + hud.zones.length) % hud.zones.length;
      hud.dirty = true;
      return;
    }
    if ((e.key === 'Enter' || e.key === ' ') && hud.focus >= 0) {
      e.preventDefault();
      const z = hud.zones[hud.focus];
      if (z && !z.disabled) action(z.id, { keep: e.shiftKey });
      return;
    }
    hud.focus = -1;
    const key = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && key === 'k') {
      e.preventDefault();
      action('palette');
      return;
    }
    if (state.steps) {
      if (key === 'arrowright' || key === 'arrowdown') {
        e.preventDefault();
        goStep(state.steps.i + 1);
      } else if (key === 'arrowleft' || key === 'arrowup') {
        e.preventDefault();
        goStep(state.steps.i - 1);
      } else if (key === 'escape') closeSteps();
      else if (key === 'f') world.home();
      hud.dirty = true;
      return;
    }
    if ((e.ctrlKey || e.metaKey) && key === 'z') {
      e.preventDefault();
      action(e.shiftKey ? 'redo' : 'undo');
      return;
    }
    if ((e.ctrlKey || e.metaKey) && key === 's') {
      e.preventDefault();
      action('download');
      return;
    }
    if (key === 'escape') {
      if (state.tool === 'measure' && state.measure.length && !state.modal && !state.carry && !state.wheel) {
        state.measure = [];
        showSelection();
      } else if (
        state.tool === 'transform' &&
        state.sel.length &&
        !state.modal &&
        !state.wheel &&
        !state.sheet &&
        !state.menu &&
        !state.carry
      )
        setSel([]);
      else if (state.modal) state.modal = null;
      else if (state.sheet) state.sheet = false;
      else if (state.menu) state.menu = false;
      else if (state.aim) setAim(null);
      else if (state.carry) {
        carry(null);
        toast('Put back');
      } else if (state.wheel) closeWheel();
      else if (state.sticky) stopSticky();
      else select(null);
      hud.dirty = true;
      return;
    }
    if (state.modal) return;
    const w = state.wheel;
    if (state.tool === 'transform' && !w && !state.carry && !state.aim) {
      const cmd = e.ctrlKey || e.metaKey,
        sized = e.shiftKey ? 4 : 1,
        dirs = { arrowright: 'right', arrowleft: 'right', arrowup: 'away', arrowdown: 'away' }[key];
      if (dirs && state.sel.length) {
        e.preventDefault();
        const a = world.cameraAxes()[dirs],
          out = key === 'arrowright' || key === 'arrowup' ? 1 : -1;
        nudge(a.axis, a.sign * out * sized);
        return;
      }
      if ((key === '[' || key === ']' || key === 'pageup' || key === 'pagedown') && state.sel.length) {
        e.preventDefault();
        nudge('y', (key === ']' || key === 'pageup' ? 1 : -1) * (e.shiftKey ? 3 : 1));
        return;
      }
      const map = cmd
        ? { a: 'all', i: 'invert', d: 'dup', g: e.shiftKey ? 'ungroup' : 'group' }
        : { delete: 'delete', backspace: 'delete' };
      if (map[key]) {
        e.preventDefault();
        transformAction(map[key]);
        hud.dirty = true;
        return;
      }
    }
    if (w && !w.ring) {
      if (/^[1-8]$/.test(e.key)) {
        e.preventDefault();
        useSlot(SLOTS[+e.key - 1].id, w.id, e.shiftKey);
        return;
      }
      if (['arrowright', 'arrowdown', 'arrowleft', 'arrowup'].includes(key)) {
        e.preventDefault();
        w.hi = (Math.max(w.hi, 0) + (key === 'arrowright' || key === 'arrowdown' ? 1 : 7)) % 8;
        hud.dirty = true;
        return;
      }
      if (key === 'enter' && w.hi >= 0) {
        e.preventDefault();
        useSlot(SLOTS[w.hi].id, w.id, e.shiftKey);
        return;
      }
    }
    const slotKey = SLOTS.find((s) => s.key === key)?.id || (key === 'delete' || key === 'backspace' ? 'delete' : null);
    if (w && slotKey) {
      e.preventDefault();
      useSlot(slotKey, w.id, e.shiftKey);
      return;
    }
    if (state.carry && key === 'r') {
      e.preventDefault();
      action('rotate');
      return;
    }
    const keys = {
      b: 'tool:build',
      v: 'tool:select',
      w: 'tool:transform',
      m: 'tool:measure',
      r: 'rotate',
      f: 'home',
      h: 'help',
    };
    if (e.ctrlKey || e.metaKey) return;
    if (keys[key]) {
      e.preventDefault();
      action(keys[key]);
    }
    if (key === 't') {
      world.home('top');
      toast('Top view');
    }
    if (key === 'enter' && state.selected && !w) {
      openWheel(state.selected);
      return;
    }
    if (key === '[' || key === ']') {
      e.preventDefault();
      session.heightOffset += key === ']' ? 1 : -1;
      updatePreview();
      toast('Placement offset: ' + session.heightOffset + ' plates');
    }
  });
}
