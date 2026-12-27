// Looking inside a build: the section plane with the pieces it cuts away, and the exploded view. None of it touches the
// document. The rules are in ../view.js, the bars are drawn by ../hud/inside.js, and the scene leaves out what is cut away
// and lifts what is pulled apart by itself.
import { UNIT } from '../model.js';
import { chooses } from '../wheel.js';
import { withGroups } from '../outline.js';
import { SPREAD_START, cutAway, defaultSection, explodedBox, sectionAt, stepSection, stepSpread } from '../view.js';
import { framed } from '../space.js';
import { alongTrack, sectionBarShown, sectionLayout } from '../hud/inside.js';
import { model, state, hud, world } from './stage.js';
import { toast } from './feedback.js';
import { carry, keepWhole, select, selBricks, showSelection } from './selection.js';
import { updatePreview } from './build-tool.js';
import { closeWheel, stopSticky } from './wheel-actions.js';
import { closeHistory } from './history-bar.js';
import { closeViewPanel } from './view-actions.js';
import { closeSteps } from './steps-view.js';
import { isCutAway, notBuiltYet } from './visibility.js';
import { setAim } from './aim.js';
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
  // The same as Off where the bar is not up.
  uncut: sectionOff,
  explode: () => (state.view.explode ? leaveExploded() : explode()),
  'explode:less': () => spreadBy(-1),
  'explode:more': () => spreadBy(1),
  'explode:done': leaveExploded,
};
// Whether there is what an id is about. The first of each makes it.
const there = (id) =>
  id === 'section' ||
  id === 'explode' ||
  !!(id === 'uncut' || id.startsWith('section:') ? state.view.section : state.view.explode);
// Does what a control or a command of the two asks for, and answers whether the id was one of those. A drag in
// progress has the scene to itself, so nothing happens then.
export function insideAction(id, { keep = false } = {}) {
  const act = verbs[id];
  if (!act) return false;
  if (state.drag || state.box || state.lasso) return true;
  if (there(id)) act(keep);
  // The only one of these that is a command while there is no plane.
  else if (id === 'uncut') toast('The section is off already');
  return true;
}
// The plane across an axis, through the middle of what is selected, or of all there is.
function fresh(axis) {
  const chosen = chooses(state) ? selBricks() : [];
  return defaultSection(chosen.length ? chosen : model.bricks, world.eye.position, axis, world.pose);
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
// Puts the plane and its bar back as they were before sectionOff().
export function sectionBack({ section, bar }) {
  if (section) setSection(section);
  state.view.bar = bar;
}
function across(axis) {
  if (axis !== state.view.section.axis && model.bricks.length) setSection(fresh(axis));
}
const move = (way, far) =>
  setSection(stepSection(state.view.section, model.bricks, way * (far ? FAR[state.view.section.axis] : 1), world.pose));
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
// Works out which pieces are cut away, and lets go of the ones that were selected, measured or had the wheel open. One that
// was selected takes the whole of its group along, or the next move would pull the group apart. Answers which pieces were
// not cut away before, and how many that are still in sight were let go with their group.
function lookBehind() {
  const before = state.behind;
  state.behind = new Set(cutAway(model.bricks, state.view.section, world.extents, world.pose));
  state.view.cut = state.behind.size;
  const seen = (id) => !state.behind.has(id),
    gone = [...state.behind].filter((id) => !before.has(id));
  if (!gone.length) {
    if (keepWhole()) showSelection();
    return { gone, along: 0 };
  }
  const lost = withGroups(
      model.bricks,
      model.assemblies,
      state.sel.filter((id) => !seen(id)),
    ),
    along = state.sel.filter((id) => lost.has(id) && seen(id)).length;
  state.sel = state.sel.filter((id) => !lost.has(id) && seen(id));
  keepWhole();
  if (state.sticky?.id === 'regroup' && !state.sel.length) stopSticky();
  state.measure = state.measure.filter(seen);
  if (state.wheel && !seen(state.wheel.id)) closeWheel();
  if (state.selected && !seen(state.selected)) select(null);
  showSelection();
  return { gone, along };
}
// Called after every change of the document. What an edit put behind the plane is out of sight at once, so it is told. The
// words are answered as well, or null.
export function followSection() {
  if (!state.view.section) return null;
  // With the last piece there is nothing to cut, and nothing to move the plane by.
  if (!model.bricks.length) {
    sectionOff();
    return null;
  }
  const { gone, along } = lookBehind(),
    count = gone.filter((id) => id !== state.carry?.id).length;
  if (!count || model.fallen) return null;
  const words = `${plural(count)} went behind the section plane${along ? ', the rest of the group was let go' : ''}`;
  toast(words);
  return words;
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
  if (shown())
    setSection(
      sectionAt(state.view.section, model.bricks, alongTrack(sectionLayout(hud).track, e.clientX), world.pose),
    );
}

// --- The exploded view ---

// The pieces that are drawn.
export function inSight() {
  const waiting = new Set(notBuiltYet());
  return model.bricks.filter((b) => !state.visOff.has(b.id) && !isCutAway(b.id) && !waiting.has(b.id));
}
// The box round pieces as they are drawn.
export const shownBox = (list) =>
  state.view.explode
    ? explodedBox(list, state.view.explode.spread, world.pose)
    : world.round(list.map((b) => ({ ...b, ...world.lowered.get(b.id) })));
// What the camera looked at before, how far away it was, and where in x and z it was turned to in here.
let before = null;
function explode() {
  if (!model.bricks.length) {
    toast('There is nothing to explode yet');
    return;
  }
  closeSteps();
  closeHistory();
  closeViewPanel();
  closeSectionBar();
  closeWheel();
  // A press does nothing now, so nothing waits for one.
  if (state.sticky) stopSticky();
  carry(null);
  setAim(null);
  world.marks(null);
  state.modal = null;
  state.menu = false;
  if (state.sheet !== 'tree' || hud.mode !== 'desktop') state.sheet = false;
  const { position, target } = world.view();
  before = { target, away: Math.hypot(...position.map((v, i) => v - target[i])) };
  pullApart(SPREAD_START);
  showSelection();
  updatePreview();
}
function pullApart(spread) {
  state.view.explode = { spread };
  world.explode(spread);
  frame();
  hud.dirty = true;
}
function spreadBy(steps) {
  const { spread } = state.view.explode,
    next = stepSpread(spread, steps);
  if (next !== spread) pullApart(next);
}
// How much of the build's height is left free under it, for the bar and the tools at the foot of the screen.
const FOOT = 0.27;
// Has the camera look at the build as it is drawn, whole and clear of the bars, from the side it is on and from no nearer
// than it is.
function frame() {
  const seen = inSight();
  if (!seen.length) return;
  const { position, target, projection } = world.view(),
    box = shownBox(seen),
    foot = box.y - (box.y2 - box.y) * FOOT,
    mx = (box.x + box.x2) / 2,
    mz = (box.z + box.z2) / 2,
    // framed() takes a build to stand on the ground in the middle of the plate, and goes back as far as it has to. From
    // here it always has to.
    about = { x: box.x - mx, x2: box.x2 - mx, y: 0, y2: box.y2 - foot, z: box.z - mz, z2: box.z2 - mz },
    way = position.map((v, i) => v - target[i]),
    away = Math.hypot(...way),
    near = { position: way.map((v) => v / away), target: [0, 0, 0] },
    fits = framed(near, about, world.flat, world.camera.aspect),
    to = [fits.target[0] + mx, fits.target[1] + foot * UNIT, fits.target[2] + mz],
    back = Math.max(away, Math.hypot(...fits.position.map((v, i) => v - fits.target[i])));
  Object.assign(before, { x: to[0], z: to[2] });
  world.look({ position: to.map((v, i) => v + (way[i] / away) * back), target: to, projection });
}
// Puts every piece back where it is, and the camera as far from what it looked at as it was, on the side it is on now. One
// that was turned to something else in here stays with that, which has come down with the build.
export function leaveExploded() {
  if (!state.view.explode) return;
  const { spread } = state.view.explode;
  state.view.explode = null;
  world.explode(0);
  const { position, target, projection } = world.view(),
    way = position.map((v, i) => v - target[i]),
    by = before.away / Math.hypot(...way);
  if (Math.hypot(target[0] - before.x, target[2] - before.z) < 0.01)
    world.look({ position: before.target.map((v, i) => v + way[i] * by), target: before.target, projection });
  else {
    const to = [target[0], target[1] / (1 + spread), target[2]];
    world.look({ position: to.map((v, i) => v + way[i]), target: to, projection });
  }
  showSelection();
  updatePreview();
  hud.dirty = true;
}
// Called after every change of the document. There may be nothing left to pull apart.
export function followExploded() {
  if (!model.bricks.length) leaveExploded();
}
// The keys while the build is pulled apart. Answers whether the key was one of them.
export function explodeKey(key) {
  const way = { arrowright: 1, arrowup: 1, arrowleft: -1, arrowdown: -1 }[key];
  if (key === 'escape') leaveExploded();
  else if (way) spreadBy(way);
  else return false;
  return true;
}
