// What is kept on this device: the builds and the workshop settings. Both are read back when the studio opens and
// written when asked. Where a build goes and which one opens is decided in ../keep.js; this gives it the plate, the
// browser's storage and the library, and shows what it has to say.
import { starter, validateProject } from '../model.js';
import { Keeper } from '../keep.js';
import { openStore } from '../library-idb.js';
import { Pictures, isFull } from '../pictures.js';
import { openPictures } from '../pictures-files.js';
import { model, settings, state, hud, welcome } from './stage.js';
import { toast } from './feedback.js';
import { defineCommands } from './command-list.js';
import { pictureNow } from './pictures.js';

const SETTINGS = 'bricklab.settings.v1',
  SAVING = 'Saving…';
// Whether a build that was saved before is on the plate since the start.
export let restored = false;
// Which builds there are and which one is on the plate. It has no value until restore() is called.
export let keeper;
// Settles when the plate is as it will be at the start. It has no value before restore() either.
export let arrived;
const log = (what, err) => console.warn('[Bricklab] ' + what, err);
// The pictures on the cards of My builds. What takes and shows them is in pictures.js.
export const pictures = new Pictures({ openStore: openPictures, log });
// The library's store. A save that finds the device full fails as it does without pictures and gives the library free, and
// the pictures go meanwhile. Once they have, what is not saved is asked for again, in a turn of its own.
const makingRoom = (store) => ({
  ...store,
  batch: (ops) =>
    store.batch(ops).catch((err) => {
      if (isFull(err)) pictures.giveWay().then((room) => room && keeper.again());
      throw err;
    }),
});
// Puts the build of the last visit on the plate. One that this device has at hand is there when this returns. Otherwise
// the library is asked, and the promise settles when the plate is as it will be, after two seconds at most.
export function restore() {
  try {
    const raw = JSON.parse(localStorage.getItem(SETTINGS) || '{}');
    for (const key of Object.keys(settings)) if (typeof raw[key] === 'boolean') settings[key] = raw[key];
  } catch (e) {
    console.warn('[Bricklab] Saved settings could not be read', e);
  }
  model.gravity = settings.gravity;
  Object.assign(model, validateProject(starter('blank'), { gravity: model.gravity }));
  keeper = new Keeper({
    model,
    // A browser can refuse even to hand its storage over, so it is asked for with every call.
    storage: {
      getItem: (key) => localStorage.getItem(key),
      setItem: (key, value) => localStorage.setItem(key, value),
    },
    openStore: async () => makingRoom(await openStore()),
    say,
    status,
    log,
    leaves: () => pictureNow(),
  });
  const opened = keeper.open();
  restored = keeper.restored;
  arrived = opened.then(() => {
    if (restored || !keeper.restored) return;
    restored = true;
    welcome();
  });
  return arrived;
}
export function saveSettings() {
  settings.gravity = model.gravity;
  settings.sound = state.sound;
  settings.half = state.half;
  settings.coach = state.coach;
  settings.tipSelect = state.tips.select;
  settings.tipMove = state.tips.transform;
  settings.tipMeasure = state.tips.measure;
  // A tip is only written down once it has gone, and half steps while they are on.
  const { coach, half, tipSelect, tipMove, tipMeasure, ...rest } = settings,
    gone = Object.entries({ coach, tipSelect, tipMove, tipMeasure }).filter(([, on]) => !on),
    kept = { ...rest, ...(half && { half }), ...Object.fromEntries(gone) };
  keeper.makeRoom(() => {
    try {
      localStorage.setItem(SETTINGS, JSON.stringify(kept));
      return true;
    } catch (err) {
      console.warn('[Bricklab] Settings could not be saved', err);
      return false;
    }
  });
}
// The tip for a first-time builder has done its work, on this visit and on the next ones.
export function dropCoach() {
  if (!state.coach) return;
  state.coach = false;
  saveSettings();
}
// The same for the tip of another tool, once that was used or the tip was tapped.
export function dropTip(tool) {
  if (!state.tips[tool] || hud.mode === 'desktop') return;
  state.tips[tool] = false;
  hud.dirty = true;
  saveSettings();
}
export const autosave = () => keeper.autosave();
// Saves the build and answers whether the library has it.
export const flush = () => keeper.flush();
// The newest saved text that nobody could open, or null.
export const keptText = () => keeper.unopened;
export function libraryReport() {
  const { state, project, saves, failures, kept } = keeper;
  return { state, project, saves, failures, kept };
}

// --- The status line ---

// What it said before the edit that is being saved, and what it says as soon as its present line has been on screen.
let settled = '',
  next = null;
export function saving() {
  if (state.saved !== SAVING) settled = state.saved;
  state.saved = SAVING;
  next = null;
}
// A failure is seen at least once, also where the library makes good for it a moment later.
function status(message) {
  if (next !== null) next = message ?? next;
  else if (message === null) {
    if (state.saved === SAVING) state.saved = settled;
  } else if (hud.dirty && state.saved !== SAVING) {
    next = message;
    requestAnimationFrame(showNext);
  } else state.saved = message;
  hud.dirty = true;
}
function showNext() {
  if (next === null) return;
  if (hud.dirty) return requestAnimationFrame(showNext);
  state.saved = next;
  next = null;
  hud.dirty = true;
}

// --- Messages ---

// What is still to be said, one after the other. Nothing is said before the renderer is up: nobody would see it, and
// what the renderer has to say would take its place.
const unsaid = [];
let talking = true;
function say(message) {
  unsaid.push(message);
  // With a text that could not be opened comes the command to download it.
  defineCommands();
  if (!talking) sayNext();
}
// Whether one of them is on screen or still to come.
export const talks = () => talking;
export function sayNext() {
  const message = unsaid.shift();
  talking = message !== undefined;
  if (!talking) return;
  // Longer than most messages are up, since these are longer to read and are said once.
  const time = Math.max(3400, 70 * message.length),
    next = () => {
      // On a slow machine it may have come up late, or not yet.
      if (state.toast === message && performance.now() < state.toastUntil) return setTimeout(next, 200);
      hud.dirty = true;
      sayNext();
    };
  toast(message, null, time);
  setTimeout(next, time + 100);
}
