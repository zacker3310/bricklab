// Ways of looking at the build: what the View panel's own controls and commands do. None of them touches the document.
import { LIGHTS, nextLight, viewPrefs } from '../view.js';
import { state, hud, world } from './stage.js';
import { toast } from './feedback.js';
import { setAim } from './aim.js';
import { closeWheel } from './wheel-actions.js';
import { focusOn } from './keyboard.js';
import { viewPanelShown } from '../hud/view.js';

// Does what a control or a command of the View panel asks for, and answers whether the id was one of those. A drag in
// progress has the scene to itself, so nothing happens then.
export function viewAction(id) {
  const act = verbs[id];
  if (!act) return false;
  if (!state.drag && !state.box) act();
  return true;
}
const verbs = {
  __proto__: null,
  view: () => (viewPanelShown(state) ? closeViewPanel() : openViewPanel()),
  'viewpanel:close': closeViewPanel,
  // The command for the lights opens the panel they are in. With a keyboard, Enter then goes through them.
  light() {
    if (openViewPanel() && hud.mode === 'desktop') focusOn('light:next');
  },
  'light:next'() {
    setLight(nextLight(state.view.light));
    saveViewPrefs();
    toast(`Lighting: ${LIGHTS[state.view.light].name}`);
  },
  xray() {
    state.view.xray = !state.view.xray;
    world.xray(state.view.xray);
    toast(state.view.xray ? 'X-ray on' : 'X-ray off');
  },
};
// Opens the panel in front of whatever has its place, and answers whether it is open. Steps keeps its own.
function openViewPanel() {
  if (state.steps) {
    toast('Leave Steps to open the View panel');
    return false;
  }
  closeWheel();
  setAim(null);
  state.sheet = state.menu = false;
  state.view.panel = true;
  hud.dirty = true;
  return true;
}
export function closeViewPanel() {
  state.view.panel = false;
  hud.dirty = true;
}
// Another build has come on the plate. What was set for looking at the old one goes, and what belongs to the workshop
// stays. So far there is only the latter.
export function resetView() {}

// --- What the device keeps ---

// The light is a taste of this device's, as the sound is, so no build carries it. It has a key of its own.
const KEY = 'bricklab.view.v1';
function setLight(id) {
  state.view.light = id;
  world.light(LIGHTS[id]);
}
// Called once, as soon as there is a scene to light.
export function applyViewPrefs() {
  let raw = null;
  try {
    raw = JSON.parse(localStorage.getItem(KEY));
  } catch (err) {
    console.warn('[Bricklab] Saved view settings could not be read', err);
  }
  setLight(viewPrefs(raw).light);
}
// Where the device has no room the light lasts until the studio is closed. No build gives way for it.
function saveViewPrefs() {
  try {
    localStorage.setItem(KEY, JSON.stringify({ light: state.view.light }));
  } catch (err) {
    console.warn('[Bricklab] View settings could not be saved', err);
  }
}
