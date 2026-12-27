// What the studio says back: the toast at the bottom of the screen, and the click a placed brick makes.
import { HINGE } from '../hinge.js';
import { model, state, hud } from './stage.js';
import { talks } from './persist.js';

let audioContext;
// Whether the studio is still busy with the event in which it last said something.
let speaking = false;
// How long the message that nobody has seen yet will be up, or 0 when there is none.
let unseen = 0;
// `actionId` adds a button to the toast, such as Undo after a delete.
//
// An edit that takes patterns apart gets two messages in a row: that pieces fell and what that did to their patterns, as
// changes.js says after any edit, and then the edit's own. Only the last is seen, so unless it speaks of the patterns
// itself, that news takes the place of what it says of the edit. Both together would not fit on a phone held upright.
//
// Its `time` begins when it is on screen, not when it is said: a slow machine can take longer than that for one frame.
export function toast(message, actionId = null, time = 3400) {
  if (speaking && model.fallen && model.dissolved && !/pattern/i.test(message)) {
    const news = `${model.fallen} fell, pattern${model.dissolved === 1 ? '' : 's'} dissolved`;
    // What follows the fall in the edit's own message stays, such as how to take it back.
    message = message.includes('fell') ? message.replace(/^.*fell/, news) : news;
  }
  speaking = true;
  said++;
  queueMicrotask(() => (speaking = false));
  state.toast = message;
  state.toastAction = actionId ? { id: actionId, label: { undo: 'Undo' }[actionId] } : null;
  state.toastUntil = Infinity;
  unseen = time;
  hud.dirty = true;
}
// Says that a build has come on the plate, and whether its hinge had to be closed for that.
export const toastOpened = (message, actionId) =>
  toast(model.closed ? `${message.replace(/\.?$/, '.')} ${HINGE.closed}` : message, actionId);
// Takes the message away that was up before `since` things had been said: what it spoke of is behind a dialog now, or on
// the plate no more. What the studio has to say of the saved builds stays until it has been read.
let said = 0;
export const count = () => said;
export function hush(since = said) {
  if (said !== since || !state.toast || talks()) return;
  state.toast = state.toastAction = null;
  unseen = 0;
  hud.dirty = true;
}
// The frame that has just been drawn had the message in it.
export function toastSeen() {
  if (!unseen) return;
  state.toastUntil = performance.now() + unseen;
  setTimeout(() => (hud.dirty = true), unseen + 100);
  unseen = 0;
}
// A browser can take most of a second to hand out its first audio context, so the first click of a visit waits for the
// frame after the one that draws the edit it belongs to. After that a click plays at once.
export function clickSound() {
  if (!state.sound) return;
  if (audioContext) playClick();
  else requestAnimationFrame(() => requestAnimationFrame(playClick));
}
function playClick() {
  try {
    audioContext ??= new AudioContext();
    audioContext.resume();
    const osc = audioContext.createOscillator(),
      gain = audioContext.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(650, audioContext.currentTime);
    osc.frequency.exponentialRampToValueAtTime(290, audioContext.currentTime + 0.06);
    gain.gain.setValueAtTime(0.035, audioContext.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + 0.075);
    osc.connect(gain).connect(audioContext.destination);
    osc.start();
    osc.stop(audioContext.currentTime + 0.08);
  } catch {}
}
