// Ways of looking at the build: what the View panel's own controls and commands do. None of them touches the document.
import { LIGHTS, SCALES, nextLight, picturePrefs, viewPrefs } from '../view.js';
import { state, hud, world } from './stage.js';
import { toast } from './feedback.js';
import { setAim } from './aim.js';
import { updatePreview } from './build-tool.js';
import { closeWheel, stopSticky } from './wheel-actions.js';
import { armed } from '../wheel.js';
import { carry, showSelection } from './selection.js';
import { focusOn } from './keyboard.js';
import { closeSectionBar, inSight, leaveExploded, sectionOff, shownBox } from './inside.js';
import { viewPanelShown } from '../hud/view.js';

// Does what a control or a command of the View panel asks for, and answers whether the id was one of those. A drag in
// progress has the scene to itself, so nothing happens then.
export function viewAction(id) {
  const act = verbs[id];
  if (!act) return false;
  if (!state.drag && !state.box && !state.lasso) act();
  return true;
}
const verbs = {
  __proto__: null,
  view: () => (viewPanelShown(state, hud.mode !== 'desktop') ? closeViewPanel() : openViewPanel()),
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
  ortho() {
    world.setProjection(world.flat ? 'perspective' : 'orthographic');
    state.view.ortho = world.flat;
    updatePreview();
    toast(world.flat ? 'Orthographic camera' : 'Perspective camera');
  },
  turntable: () => (state.view.turntable ? stopTurntable() : startTurntable()),
  'png:clear'() {
    state.view.clear = !state.view.clear;
    saveViewPrefs();
  },
  ...Object.fromEntries(
    SCALES.map((scale) => [
      `png:${scale}`,
      () => {
        state.view.png = scale;
        saveViewPrefs();
      },
    ]),
  ),
};
// Opens the panel in front of whatever has its place, and answers whether it is open. Steps keeps its own.
function openViewPanel() {
  if (state.steps) {
    toast('Leave Steps to open the View Panel');
    return false;
  }
  if (state.view.explode) {
    toast('Leave the exploded view to open the View Panel');
    return false;
  }
  closeWheel();
  setAim(null);
  if (hud.mode !== 'desktop' || state.sheet !== 'tree') state.sheet = false;
  state.menu = false;
  closeSectionBar();
  state.view.panel = true;
  hud.dirty = true;
  return true;
}
// Also makes room for what stands there next. On a touch screen that is where the bar of the section plane is.
export function closeViewPanel() {
  state.view.panel = false;
  if (hud.mode !== 'desktop') closeSectionBar();
  hud.dirty = true;
}
// Another build has come on the plate. What was set for looking at the old one goes, and what belongs to the workshop
// stays: the panel, the light and X-ray.
export function resetView() {
  stopTurntable();
  leaveExploded();
  sectionOff();
}

// --- The turntable ---

// Whether the build is only there to be looked at: the camera works, and a press on a piece or on the plate does nothing. So it is while a
// fix is shown and not made.
export const lookOnly = () => !!(state.steps || state.fix || state.view.turntable || state.view.explode);
// While the steps are edited a press picks a piece for them. It still does nothing to the piece.
export const picking = () => !!state.steps?.edit && !state.view.turntable;
// Circles whatever is drawn, or the middle of an empty plate, with every control but Stop put away.
function startTurntable() {
  closeWheel();
  // A press does nothing now, so nothing waits for one.
  if (armed(state.sticky)) stopSticky();
  carry(null);
  setAim(null);
  world.marks(null);
  state.modal = null;
  if (state.sheet !== 'tree') state.sheet = false;
  state.menu = false;
  state.view.turntable = true;
  showSelection();
  const seen = inSight();
  world.turntable(seen.length ? shownBox(seen) : { x: 0, x2: 0, y: 0, y2: 0, z: 0, z2: 0 });
  // The controls that had the focus are gone, and come back as others.
  hud.focus = -1;
  hud.dirty = true;
}
export function stopTurntable() {
  if (!state.view.turntable) return;
  state.view.turntable = false;
  world.turntable(null);
  showSelection();
  hud.focus = -1;
  hud.dirty = true;
}

// --- What the device keeps ---

// The light is a taste of this device's, as the sound is, and so is what a picture is saved as, so no build carries them.
// They have a key of their own.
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
  Object.assign(state.view, picturePrefs(raw), { buffer: world.bufferSize });
}
// Where the device has no room they last until the studio is closed. No build gives way for it.
function saveViewPrefs() {
  const { light, png, clear } = state.view;
  try {
    localStorage.setItem(KEY, JSON.stringify({ light, ...(png !== 1 && { png }), ...(clear && { clear }) }));
  } catch (err) {
    console.warn('[Bricklab] View settings could not be saved', err);
  }
}
