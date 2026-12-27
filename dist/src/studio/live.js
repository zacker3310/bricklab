// What a screen reader hears of a studio that is drawn on a canvas: each message as it appears, the control that gets the
// focus with its state, where the ghost of the keyboard is, and each step of the instructions. All of it goes through the one live region of the page, which is
// a polite one. What is in it already is not put there again, and nothing is said in the middle of a drag or while
// somebody types, but only what holds once that is over.
import { typing } from '../commands.js';
import { state } from './stage.js';
import { focusedZone } from './keyboard.js';
import { waitingIn } from './aim-keys.js';

// How long the focus has to rest on a control before it is named, in milliseconds: a key held down goes past many.
const REST = 150;
// The message and the control that were spoken last, each until it goes, the id of that control, and what waits to be said.
let message = null,
  control = null,
  at = null,
  next = null,
  since = 0,
  // Both in one sentence, where they came together: that goes when either does.
  joint = null;

const region = () => document.querySelector('#a11y');
// Says something at once, in place of what is there.
export function speak(words) {
  next = null;
  if (region().textContent !== words) region().textContent = words;
}
// Takes words away that hold no longer, unless something else has been said since.
export function unsay(words) {
  if (words && region().textContent === words) region().textContent = '';
}
// Of a choice among several it is said that it is the chosen one, and of a switch that it is on.
const CHOICE = /^(tool|part|color|wheelcolor|category|finish):/;
function named(zone) {
  if (!zone) return null;
  const is =
    zone.disabled && !/unavailable/.test(zone.label)
      ? 'unavailable'
      : zone.on && (CHOICE.test(zone.id) ? 'chosen' : 'on');
  if (is) return `${zone.label}, ${is}`;
  return zone.value === undefined ? zone.label : `${zone.label} Now ${zone.value}`;
}
// The ghost that the keyboard moves is told of as a control is, while no control has the focus.
const ghost = () => (state.aim?.keys && !state.modal ? { id: 'aim', label: waitingIn(state.aim) } : null);
// Called with every frame.
export function announce(t) {
  if (state.drag || state.box || state.lasso || typing()) return;
  const toast = (t < state.toastUntil && state.toast) || null,
    zone = focusedZone() ?? ghost(),
    name = named(zone);
  if (toast !== message) {
    // What came of a press on a control says already how that is now, also where its name was still waiting to be said.
    if (toast) next = { message: toast };
    else {
      unsay(message);
      unsay(joint);
    }
    message = toast;
  }
  if (name !== control) {
    if (name && !(next?.message && zone.id === at && at !== 'aim')) next = { ...next, control: name };
    else if (!name) {
      unsay(control);
      unsay(joint);
      if (next) delete next.control;
    }
    control = name;
    at = zone?.id ?? null;
    since = t;
  }
  if (!next || (next.control && t - since < REST)) return;
  const words = [next.message, next.control].filter(Boolean);
  if (words.length > 1) words[0] = words[0].replace(/[^.!?]$/, '$&.');
  joint = words.length > 1 ? words.join(' ') : null;
  if (words.length) speak(words.join(' '));
}
