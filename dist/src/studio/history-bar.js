// The history bar's doing: opening and leaving it, going to a step, and scrolling its marks. Its drawing is in
// ../hud/history.js. A step is gone to as one change, however far it is, and the steps ahead stay until something is built.
import { timeline } from '../timeline.js';
import { historyMetrics, historyShown } from '../hud/history.js';
import { model, state, hud, world } from './stage.js';
import { toast } from './feedback.js';
import { carry } from './selection.js';
import { setAim } from './aim.js';
import { closeWheel } from './wheel-actions.js';
import { closeSteps } from './steps-view.js';
import { closeViewPanel } from './view-actions.js';
import { closeSectionBar } from './inside.js';
import { endDrag } from './drag.js';
import { chosenBefore } from './chosen.js';

const shown = () => historyShown(state, hud.mode !== 'desktop');

// Does what a control or a command of the bar asks for, and answers whether the id was one of those.
export function historyAction(id) {
  if (id === 'edit:history') shown() ? closeHistory() : openHistory();
  else if (id === 'history:close') closeHistory();
  else if (id === 'history:back') goTo(timeline(model).at - 1);
  else if (id === 'history:forward') goTo(timeline(model).at + 1);
  else if (id.startsWith('history:go:')) goTo(Number(id.slice(11)));
  else return false;
  return true;
}
function openHistory() {
  if (!timeline(model).n) {
    // Undo itself goes on past the opening of this build.
    toast(model.past.length ? 'No steps in this build yet. Undo goes back to the one before.' : 'Nothing to undo yet');
    return;
  }
  closeSteps();
  closeViewPanel();
  closeSectionBar();
  closeWheel();
  carry(null);
  setAim(null);
  state.modal = null;
  state.menu = false;
  if (hud.mode !== 'desktop') state.sheet = false;
  // No step yet, so that the first drawing brings the one the build is at into sight.
  state.history = { first: 0, at: null, n: null };
}
export function closeHistory() {
  state.history = null;
  hud.dirty = true;
}
function goTo(step) {
  const { at, n } = timeline(model),
    to = Math.max(0, Math.min(n, step));
  if (to === at) return;
  if (state.drag) endDrag(false);
  carry(null);
  const choose = to < at && chosenBefore(at - to);
  model.go(to - at);
  if (choose) choose();
}
// The keys while the bar is up. Answers whether the key was one of them.
export function historyKey(key) {
  // An open wheel has the keys, and Esc puts back what is in hand.
  if (!shown() || state.wheel || (key === 'escape' && state.carry)) return false;
  const { at, n } = timeline(model),
    to = { arrowleft: at - 1, arrowup: at - 1, arrowright: at + 1, arrowdown: at + 1, home: 0, end: n }[key];
  if (key === 'escape') closeHistory();
  else if (to === undefined) return false;
  else goTo(to);
  hud.dirty = world.dirty = true;
  return true;
}

// --- Scrolling ---

const overMarks = (x, y) => {
  if (!shown()) return false;
  const { track } = historyMetrics(hud);
  return x >= track.x && x <= track.x + track.w && y >= track.y && y <= track.y + track.h;
};
function scrollTo(first) {
  const { n, fits } = historyMetrics(hud);
  state.history.first = Math.max(0, Math.min(n + 1 - fits, first));
  hud.dirty = true;
}
// The mouse wheel over the marks, whichever way it turns. `deltaMode` 1 counts lines and 2 pages.
export function wheelHistory(e) {
  if (!overMarks(e.clientX, e.clientY)) return;
  const { pitch, fits } = historyMetrics(hud),
    by = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
  scrollTo(state.history.first + (e.deltaMode === 1 ? by : e.deltaMode ? by * fits : by / pitch));
}
// A press on the marks holds them, and a drag from there moves them along.
export const grabHistory = (e) =>
  overMarks(e.clientX, e.clientY) ? { x: e.clientX, first: historyMetrics(hud).first } : null;
export function dragHistory(held, e) {
  // The bar may have gone while it was held.
  if (shown()) scrollTo(held.first - (e.clientX - held.x) / historyMetrics(hud).pitch);
}
// What diagnostics says of the bar.
export function historyReport() {
  if (!state.history) return null;
  const { at, n, labels } = timeline(model);
  return { at, n, label: labels[at - 1] ?? null };
}
