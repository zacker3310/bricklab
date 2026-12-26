// Looking inside a build: the section plane, its bar and the pieces it cuts away. None of it touches the document. The
// rules are in ../view.js, the bar is drawn by ../hud/inside.js, and the scene leaves out what is cut away by itself.
import { cutAway, defaultSection, sectionAt, stepSection } from '../view.js';
import { alongTrack, sectionBarShown, sectionLayout } from '../hud/inside.js';
import { model, state, hud, world } from './stage.js';
import { toast } from './feedback.js';
import { brickOf, select, selBricks, showSelection } from './selection.js';
import { updatePreview } from './build-tool.js';
import { closeWheel, stopSticky } from './wheel-actions.js';
import { closeHistory } from './history-bar.js';
import { closeViewPanel } from './view-actions.js';
import { plural } from './transform.js';

const shown = () => sectionBarShown(state, hud.mode !== 'desktop');
// What Shift makes of a step: the same as for a piece that is moved.
const FAR = { x: 4, y: 3, z: 4 };

const verbs = {
  __proto__: null,
  section: () => (shown() ? closeSectionBar() : openSection()),
  'section:x': () => across('x'),
  'section:y': () => across('y'),
  'section:z': () => across('z'),
  'section:flip': () => setSection({ ...state.view.section, flip: !state.view.section.flip }),
  'section:less': (keep) => move(-1, keep),
  'section:more': (keep) => move(1, keep),
  // A press on the track has already moved the plane.
  'section:track'() {},
  'section:off': sectionOff,
  'section:done': closeSectionBar,
};
// Does what a control or a command of the section plane asks for, and answers whether the id was one of those. A drag in
// progress has the scene to itself, so nothing happens then.
export function insideAction(id, { keep = false } = {}) {
  const act = verbs[id];
  if (!act) return false;
  if (!state.drag && !state.box && !state.lasso && (id === 'section' || state.view.section)) act(keep);
  return true;
}
// The plane across an axis, through the middle of what is selected, or of all there is.
function fresh(axis) {
  const chosen = state.tool === 'transform' ? selBricks() : [];
  return defaultSection(chosen.length ? chosen : model.bricks, world.eye.position, axis);
}
function openSection() {
  if (state.steps) {
    toast('Leave Steps to set the section plane');
    return;
  }
  if (!model.bricks.length) {
    toast('There is nothing to cut yet');
    return;
  }
  closeWheel();
  closeHistory();
  closeViewPanel();
  state.modal = null;
  state.menu = false;
  if (hud.mode !== 'desktop') state.sheet = false;
  state.view.bar = 'section';
  if (!state.view.section) setSection(fresh('x'));
  hud.dirty = true;
}
export function closeSectionBar() {
  if (state.view.bar !== 'section') return;
  state.view.bar = null;
  hud.dirty = true;
}
export function sectionOff() {
  closeSectionBar();
  if (state.view.section) setSection(null);
}
function across(axis) {
  if (axis !== state.view.section.axis) setSection(fresh(axis));
}
const move = (way, far) =>
  setSection(stepSection(state.view.section, model.bricks, way * (far ? FAR[state.view.section.axis] : 1)));
// The scene and the list of what is cut away go by the plane that is set here.
function setSection(section) {
  const was = state.view.section;
  if (section && was && ['axis', 'at', 'flip'].every((k) => section[k] === was[k])) return;
  state.view.section = section;
  world.section(section);
  lookBehind();
  updatePreview();
  hud.dirty = true;
}
// Works out which pieces are cut away, and lets go of the ones that were selected, measured or had the wheel open.
// Answers which of them were not cut away before.
function lookBehind() {
  const before = state.behind;
  state.behind = new Set(cutAway(model.bricks, state.view.section));
  state.view.cut = state.behind.size;
  const seen = (id) => !state.behind.has(id),
    gone = [...state.behind].filter((id) => !before.has(id));
  if (!gone.length) return gone;
  state.sel = state.sel.filter(seen);
  if (state.sticky?.id === 'regroup' && !state.sel.length) stopSticky();
  state.measure = state.measure.filter(seen);
  if (state.wheel && !seen(state.wheel.id)) closeWheel();
  if (state.selected && !seen(state.selected)) select(null);
  showSelection();
  return gone;
}
// Called after every change of the document. What an edit put behind the plane is out of sight at once, so it is told.
export function followSection() {
  if (!state.view.section) return;
  const gone = lookBehind().filter((id) => brickOf(id) && id !== state.carry?.id);
  if (gone.length && !model.fallen) toast(`${plural(gone.length)} went behind the section plane`);
}
// What to say of a piece that was placed or moved: nothing special where it can be seen.
export const orBehind = (id, words, did) => (state.behind.has(id) ? `${did} behind the section plane` : words);

// --- The keys and the track ---

// The keys while the bar is up. Answers whether the key was one of them.
export function sectionKey(key, far) {
  // A piece in hand or a ghost that waits to be placed has the keys first.
  if (!shown() || state.carry || state.aim) return false;
  const way = { arrowright: 1, arrowup: 1, arrowleft: -1, arrowdown: -1 }[key];
  if (key === 'escape') closeSectionBar();
  else if (way) move(way, far);
  else return false;
  return true;
}
// A press on the track takes hold of the plane, and moves it there.
export function grabSection(zone, e) {
  if (zone?.id !== 'section:track') return null;
  dragSection(e);
  return true;
}
export function dragSection(e) {
  // The bar may have gone while the track was held.
  if (shown()) setSection(sectionAt(state.view.section, model.bricks, alongTrack(sectionLayout(hud).track, e.clientX)));
}
