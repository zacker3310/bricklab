// The keyboard: shortcuts, the keys that drive the wheel and the Move tool, and focus moving from control to control.
import { SLOTS, armed, chooses } from '../wheel.js';
import { typing } from '../commands.js';
import { model, session, state, hud, world } from './stage.js';
import { toast } from './feedback.js';
import { brickOf, putBack, select, showSelection, setSel } from './selection.js';
import { need, nudge, transformAction } from './transform.js';
import { goStep, closeSteps } from './steps-view.js';
import { closeWheel, openWheel, stopSticky, useSlot } from './wheel-actions.js';
import { setAim } from './aim.js';
import { aimKey, aimTab } from './aim-keys.js';
import { action } from './actions.js';
import { updatePreview } from './build-tool.js';
import { closeViewPanel, lookOnly } from './view-actions.js';
import { stepKey } from './step-edit.js';
import { viewPanelShown } from '../hud/view.js';
import { treeShown } from '../hud/edit.js';
import { focusRow, treeKey } from './edit-actions.js';
import { historyKey } from './history-bar.js';
import { explodeKey, sectionKey } from './inside.js';
import { fixKey } from './fixes.js';
import { lastPointerType } from './pointer.js';
import { nextUnderPointer } from './spots.js';

// The focus is a place in the list of controls on screen, and that list changes: a dialog brings one of its own, and a
// panel or a message takes its controls with it when it goes. So the control that was given the focus is remembered, and
// once its place holds another, however that came about, nothing is focused until the next Tab. A button that changes its
// name where it stands, as Group does to Ungroup, is still the same control.
let focused = null;
export function focusOn(id) {
  hud.dirty = true;
  hud.draw();
  hud.focus = hud.zones.findIndex((zone) => zone.id === id && !zone.disabled);
  focused = hud.zones[hud.focus];
  hud.dirty = true;
}
// Whether something lies over the whole build: a dialog, or the catalog, the menu or the colours of a touch layout. No key
// edits what is behind it.
const covered = () =>
  !!state.modal ||
  !!state.menu ||
  (hud.mode !== 'desktop' && !!(state.palette || (state.sheet === 'tree' ? treeShown(state) : state.sheet)));
// The controls of the open menu, which are its rows and what closes it. Nothing else takes the focus while it is open.
const inMenu = ({ id }) => id.startsWith('menu:') && id !== 'menu:toggle',
  isRow = (zone) => inMenu(zone) && zone.id !== 'menu:close';
const ONCE = new Set(['pieces', 'star']);
// The control that was just pressed keeps the focus where the press put others before it in the list or took them away,
// as turning a page of the catalog does. It may be off now, as More is on the last page.
function follow(id) {
  if (hud.focus < 0) return;
  hud.draw();
  const at = hud.zones.findIndex((zone) => zone.id === id);
  if (at < 0) return;
  hud.focus = at;
  focused = hud.zones[at];
  hud.dirty = true;
}
function dropStaleFocus() {
  if (hud.focus < 0) return;
  // Lays out any pending change first, as a click does.
  hud.draw();
  const { id, x, y } = focused,
    zone = hud.zones[hud.focus],
    renamed = zone?.x === x && zone.y === y && !hud.zones.some((z) => z.id === id);
  if (zone?.id === id || renamed) return;
  hud.focus = -1;
  hud.dirty = true;
}
// The control that has the focus, or null: while its place in the list holds another, nothing has it.
export function focusedZone() {
  const zone = hud.zones[hud.focus];
  return zone && focused && (zone.id === focused.id || (zone.x === focused.x && zone.y === focused.y)) ? zone : null;
}
// The key that was pressed, with what Shift did to it undone. Where a bracket turns into a brace with Shift, as on a US
// keyboard, the brace stands for the bracket. What Shift makes of a digit differs from layout to layout, so a digit is
// known by its place, unless what was typed there is a letter or a digit itself: some layouts, such as Dvorak for one
// hand, have letters in that row.
function plainKey(e) {
  if (e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
    if (e.key === '{') return '[';
    if (e.key === '}') return ']';
    if (/^Digit[1-8]$/.test(e.code) && !/^[a-z\d]$/i.test(e.key)) return e.code.slice(-1);
  }
  return e.key.toLowerCase();
}
// Whether Tab is about the piece in hand: the pointer holds one over the build, and has moved if the last press was on
// a control, and none has the focus. Otherwise, and with Shift always, Tab moves the focus.
const tabGoesRound = () =>
  lastPointerType === 'mouse' &&
  hud.focus < 0 &&
  !session.clicked &&
  !armed(state.sticky) &&
  !state.modal &&
  !lookOnly() &&
  !state.wheel &&
  (state.tool === 'build' || !!state.carry);
// The keys of the edits that have one beside them in the command palette, with every tool in hand. Answers whether the key
// was one of them. From a tool that does not show what is selected, Delete and Cut show it first, so that nothing goes that
// nobody saw. The piece with the wheel on it is in plain sight.
function editKey(e, key) {
  const cmd = e.ctrlKey || e.metaKey;
  if (e.altKey) return false;
  const verb = cmd
    ? { a: 'all', i: 'invert', d: 'dup', g: e.shiftKey ? 'ungroup' : 'group', c: 'copy', x: 'cut', v: 'paste' }[key]
    : { delete: 'delete', backspace: 'delete' }[key];
  if (!verb) return false;
  e.preventDefault();
  // A key held down shows what is about to go, and does not take it away as well.
  if (e.repeat && ['copy', 'cut', 'paste', 'delete'].includes(verb)) return true;
  // The tool in hand stays where there is nothing to do.
  if (!state.sel.length && !['all', 'invert', 'paste'].includes(verb)) need();
  else if (['delete', 'cut'].includes(verb) && !chooses(state) && state.sel.join() !== state.wheel?.id) {
    action('tool:transform');
    toast(`This is what is selected. Press ${verb === 'cut' ? 'it' : 'Delete'} again to ${verb} it.`);
  } else action(`xf:${verb}`);
  return true;
}
// The same with the wheel open, on its piece alone where one is needed and it is not selected. The wheel goes with the
// piece, and when something else is selected.
function wheelEdit(e, key, wheel) {
  const { sel, exact, picked } = state,
    { revision } = model,
    own = !e.altKey && !sel.includes(wheel.id) && (['c', 'x', 'd'].includes(key) || (key === 'g' && !sel.length));
  if (own) {
    setSel([wheel.id], { exact: true });
    if (key === 'c') {
      e.preventDefault();
      if (!e.repeat) transformAction('copy');
      setSel(sel, { exact, picked });
      return;
    }
  }
  const chosen = state.sel.join();
  editKey(e, key);
  // Refused, it leaves everything as it was.
  if (own && model.revision === revision) setSel(sel, { exact, picked });
  if (state.wheel !== wheel || (brickOf(wheel.id) && (own ? model.revision === revision : state.sel.join() === chosen)))
    return;
  state.wheel = null;
  state.palette = null;
  showSelection();
}
export function bindKeyboard() {
  // Besides every key: a press, for what changed by itself before it, such as a dialog that closed once its build had
  // loaded; a click on a control, once it has acted; and a command from the palette, which runs as the palette closes.
  window.addEventListener('pointerdown', dropStaleFocus, true);
  window.addEventListener('pointerup', dropStaleFocus);
  window.addEventListener('close', dropStaleFocus, true);
  // Keys act on the piece the wheel is open on: 1–8 pick slots, the arrows step a highlight round the wheel (right and
  // down clockwise, left and up back) and Enter picks it, and each action also has a letter (R rotate, [ ] lower/raise,
  // P paint, D copy, M move, X or Delete delete, U use). Shift keeps it going.
  window.addEventListener('keyup', (e) => {
    if (e.key === 'Alt' && session.noSnap) {
      session.noSnap = false;
      updatePreview();
    }
  });
  window.addEventListener('keydown', (e) => {
    if (typing()) return;
    dropStaleFocus();
    if (e.key === 'Alt' && !session.noSnap) {
      session.noSnap = true;
      updatePreview();
    }
    // A modifier on its own says nothing yet: Shift is on its way to being Shift+Tab or Shift+Enter.
    if (['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) return;
    if (e.key === 'Tab') {
      e.preventDefault();
      if (!e.shiftKey && !covered() && aimTab()) return;
      if (!e.shiftKey && tabGoesRound()) {
        // The build may have changed since the pointer moved.
        updatePreview();
        if (nextUnderPointer()) {
          updatePreview();
          return;
        }
      }
      // The key before this one may have changed the list and not been drawn yet.
      hud.draw();
      if (!e.shiftKey && hud.focus < 0 && focusRow()) return;
      const n = hud.zones.length,
        menu = hud.zones.some(inMenu),
        passed = (zone) => zone?.still || (menu && !inMenu(zone));
      // The panels that only keep presses from the build behind them are passed over.
      do {
        if (e.shiftKey) hud.focus = (hud.focus > 0 ? hud.focus : n) - 1;
        else hud.focus = (hud.focus + 1) % n;
      } while (passed(hud.zones[hud.focus]));
      focused = hud.zones[hud.focus];
      hud.dirty = true;
      return;
    }
    if (hud.focus >= 0 && !e.ctrlKey && !e.metaKey && !e.altKey && treeKey(e.key.toLowerCase())) {
      e.preventDefault();
      return;
    }
    if ((e.key === 'Enter' || e.key === ' ') && hud.focus >= 0) {
      e.preventDefault();
      const z = hud.zones[hud.focus],
        before = focused;
      // A key held down does not go on opening the search or turning the star on and off.
      if (z && !z.disabled && !(e.repeat && ONCE.has(z.id)))
        action(z.id, { keep: e.shiftKey, add: e.shiftKey, told: z.told });
      // Unless the press gave the focus to another control, as Replace gives it to the first of its choices.
      if (focused === before) {
        follow(z?.id);
        if (z?.id === 'menu:toggle' && state.menu) focusOn(hud.zones.find(isRow).id);
      }
      dropStaleFocus();
      return;
    }
    hud.focus = -1;
    const key = plainKey(e),
      over = covered();
    if (state.palette && !state.modal) {
      // Esc closes the page with all the colours and nothing behind it. Any other key does what it does without it.
      state.palette = null;
      hud.dirty = true;
      if (key === 'escape') return;
    }
    if ((e.ctrlKey || e.metaKey) && key === 'k') {
      e.preventDefault();
      // The palette's commands act on the build, so a dialog or the menu that covers it closes first.
      if (state.modal) action('close');
      state.menu = false;
      action('palette');
      return;
    }
    // The turntable takes every other key. A key still held from starting it does not stop it.
    if (state.view.turntable) {
      if (!e.repeat && ['escape', 'enter', ' '].includes(key)) {
        e.preventDefault();
        action('turntable');
      }
      return;
    }
    if (over && (((e.ctrlKey || e.metaKey) && key === 'z') || (e.ctrlKey && key === 'y'))) {
      e.preventDefault();
      return;
    }
    // The search for a piece is no edit, and the catalog that is open is where it is wanted.
    const search = e.key === '/' && !state.modal;
    if (over && !state.modal && key !== 'escape' && !search && !e.ctrlKey && !e.metaKey) return;
    // With a dialog open over Steps, Esc is the only one of the keys below that acts: it closes the dialog.
    if (state.steps && state.modal && key !== 'escape') return;
    if (((e.ctrlKey || e.metaKey) && key === 'z') || (e.ctrlKey && key === 'y')) {
      e.preventDefault();
      action(e.shiftKey || key === 'y' ? 'redo' : 'undo');
      return;
    }
    // Steps takes every other key, unless a dialog is open over it.
    if (state.steps && !state.modal) {
      if (!e.ctrlKey && !e.metaKey && !e.altKey && stepKey(key, e.repeat)) e.preventDefault();
      else if (key === 'arrowright' || key === 'arrowdown') {
        e.preventDefault();
        goStep(state.steps.i + 1);
      } else if (key === 'arrowleft' || key === 'arrowup') {
        e.preventDefault();
        goStep(state.steps.i - 1);
      } else if (key === 'escape') closeSteps();
      else if (key === 'f') world.home();
      else if (key === 'o' && !e.ctrlKey && !e.metaKey && !e.repeat) action('ortho');
      hud.dirty = true;
      return;
    }
    if ((e.ctrlKey || e.metaKey) && key === 's') {
      e.preventDefault();
      state.menu = false;
      action('download');
      return;
    }
    // So does a fix that is shown and not made yet.
    if (!state.modal && state.fix) {
      const own = e.ctrlKey || e.metaKey || e.altKey;
      // The browser keeps its function keys. Its own Select all would take the page.
      if (own ? key === 'a' : key.length < 2 || !/^f\d/.test(key)) e.preventDefault();
      if (own || fixKey(key, e.repeat)) return;
    }
    // So does the exploded view, but for the keys that look at the build another way.
    if (
      state.view.explode &&
      !state.modal &&
      !(key === 'escape' && hud.mode !== 'desktop' && (state.sheet || state.menu))
    ) {
      if (!e.ctrlKey && !e.metaKey && explodeKey(key)) e.preventDefault();
      else if (e.ctrlKey || e.metaKey || !(['f', 't', 'o', 'x', 'h'].includes(key) || e.key === '?')) return;
    }
    // A tool that waits for a press has Esc first.
    if (
      !(key === 'escape' && armed(state.sticky)) &&
      !e.ctrlKey &&
      !e.metaKey &&
      (historyKey(key) || sectionKey(key, e.shiftKey))
    ) {
      e.preventDefault();
      return;
    }
    if (key === 'escape') {
      if (armed(state.sticky) && !state.modal) stopSticky();
      else if (viewPanelShown(state, hud.mode !== 'desktop') && !state.carry) closeViewPanel();
      else if (state.replacing && !state.modal && !state.sheet && !state.menu && !state.wheel && !state.carry)
        state.replacing = false;
      else if (state.tool === 'measure' && state.measure.length && !state.modal && !state.carry && !state.wheel) {
        state.measure = [];
        showSelection();
      } else if (
        chooses(state) &&
        state.sel.length &&
        !state.modal &&
        !state.wheel &&
        !state.sheet &&
        !state.menu &&
        !state.carry
      )
        setSel([]);
      else if (state.modal === 'projects' && state.library.view !== 'grid') action('lib:back');
      else if (state.modal === 'cams' && state.viewOpen) action('cams');
      else if (state.modal) state.modal = null;
      else if (state.sheet && hud.mode !== 'desktop') state.sheet = false;
      else if (state.menu) state.menu = false;
      else if (state.aim) setAim(null);
      else if (state.carry) putBack();
      else if (state.wheel) closeWheel();
      else if (state.sticky) stopSticky();
      else if (state.sheet) state.sheet = false;
      else select(null);
      hud.dirty = true;
      return;
    }
    if (over && !search) return;
    if (aimKey(e, key)) {
      e.preventDefault();
      return;
    }
    const w = state.wheel;
    // Select has nothing for the keys to work on until something is selected, but selects everything itself.
    const all = state.tool === 'select' && !state.sticky && key === 'a' && (e.ctrlKey || e.metaKey);
    if ((chooses(state) || all) && !w && !state.carry && !state.aim) {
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
      const bracket = key === '[' || key === ']',
        page = key === 'pageup' || key === 'pagedown';
      // With nothing selected a bracket says what is missing, but leaves the browser its own Cmd+[ and Cmd+].
      if (state.sel.length ? bracket || page : bracket && !cmd) {
        e.preventDefault();
        nudge('y', (key === ']' || key === 'pageup' ? 1 : -1) * (e.shiftKey ? 3 : 1));
        return;
      }
    }
    // With the wheel open too, a letter with Cmd or Ctrl does what it does without it, and is never one of the wheel's own.
    if (w && (e.ctrlKey || e.metaKey) && /^\p{L}$/u.test(key)) {
      wheelEdit(e, key, w);
      return;
    }
    if (!w && !state.carry && !state.aim && editKey(e, key)) return;
    if (w && !w.ring) {
      if (/^[1-8]$/.test(key)) {
        e.preventDefault();
        useSlot(SLOTS[+key - 1].id, w.id, e.shiftKey);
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
    // By the sign and not by its place: some keyboards need Shift and a digit for it, and those digits pick from the wheel.
    if (e.key === '/' && !w && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      action('pieces');
      return;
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
      x: 'xray',
      o: 'ortho',
      g: 'edit:tree',
      j: 'edit:lasso',
      n: 'edit:pivot',
      l: 'edit:lock',
      i: 'edit:pick',
      k: 'edit:history',
      y: 'edit:sym',
    };
    if (e.ctrlKey || e.metaKey) return;
    // By the sign, like the slash: it is on another key from layout to layout.
    if (e.key === '?') {
      e.preventDefault();
      action('help');
      return;
    }
    // The wheel of the one piece that is selected, as a click on it opens it.
    if (key === 'a' && !w && !state.carry && !state.sticky && chooses(state) && state.sel.length === 1)
      openWheel(state.sel[0]);
    if (keys[key]) {
      e.preventDefault();
      // Held down, X would have the whole build flash and O have it jump, and L, I, K and Y would do and undo by turns.
      if (!'xoliky'.includes(key) || !e.repeat) action(keys[key]);
    }
    if (key === 't') {
      world.home('top');
      updatePreview();
      toast('Top view');
    }
    // One plate for each bracket typed. Some keyboards need Shift to type one, so Shift is no bigger step here.
    if (e.key === '[' || e.key === ']') {
      e.preventDefault();
      session.heightOffset += e.key === ']' ? 1 : -1;
      updatePreview();
      toast(`Placement offset: ${session.heightOffset} plate${Math.abs(session.heightOffset) === 1 ? '' : 's'}`);
    }
  });
}
