// Instruction playback: stepping through the build order, and printing it.
import { part, fullName } from '../model.js';
import { colourName, partsList } from '../bom.js';
import { placeOf, resolveSteps, shownAt, unheld } from '../step-plan.js';
import { armed } from '../wheel.js';
import { model, state, hud, world } from './stage.js';
import { toast } from './feedback.js';
import { carry, frameStep, framed, showSelection, stepSelection } from './selection.js';
import { applyHidden, isCutAway } from './visibility.js';
import { closeWheel, stopSticky } from './wheel-actions.js';
import { setAim } from './aim.js';
import { closeViewPanel } from './view-actions.js';
import { closeSectionBar, inSight, leaveExploded, shownBox } from './inside.js';
import { boxOf } from '../cad.js';
import { frames } from '../view.js';
import { clearView, keptView } from '../space.js';
import { stepsEdges } from '../hud/steps.js';

// How often the order was worked out. In a large build that takes a while, so it is done when somebody looks at the steps
// or edits them, and never because a piece was placed.
export let worked = 0;
// The steps of the build as it is now: the order it has stored, or the automatic one.
export function stepsNow() {
  worked++;
  return resolveSteps(model.bricks, model.instructions);
}
// Instruction playback hides what isn't built yet and outlines what this step adds. An edit of the pieces ends it, since
// the steps went stale. One of the steps themselves does not: see followSteps.
export function openSteps() {
  if (!model.bricks.length) {
    toast('There is nothing to build yet');
    return;
  }
  // From the palette they can be opened while they are open. They begin again then, with the camera given back first.
  closeSteps();
  closeWheel();
  if (armed(state.sticky)) stopSticky();
  carry(null);
  setAim(null);
  world.preview(null);
  world.marks(null);
  state.modal = null;
  closeViewPanel();
  closeSectionBar();
  leaveExploded();
  // `edit` is whether the editor is open, `pick` the ids picked in it, and `early` says for each step which of its pieces
  // nothing holds yet. That is only worked out for the editor.
  state.steps = {
    list: stepsNow(),
    i: 0,
    page: 0,
    pieces: [...model.bricks],
    edit: false,
    pick: [],
    early: [],
    began: false,
    // What the camera was set for, or null while it is the builder's, and the view to go back to then: see aimCamera().
    held: null,
    free: null,
    // Whether it is on the view that is kept for the step.
    kept: false,
    // Where the piece is on screen that the note points at, and the box round all that is shown while there is one.
    spot: null,
    all: null,
  };
  showStep();
}
export function goStep(i) {
  const st = state.steps;
  if (!st || i < 0 || i >= st.list.length) return;
  // Another step with the same view shows it again, wherever the camera was turned meanwhile.
  // One that let go of its view is left as well.
  if (i !== st.i && /^(view|freed)/.test(st.held)) st.held = 'left';
  st.i = i;
  st.page = 0;
  showStep();
}
function showStep() {
  applyHidden();
  showSelection();
  aimCamera();
  Object.assign(state.steps, { spot: null, all: null });
  followNote();
  followView();
  tell();
}
// Keeps the note of the step on the piece it points at, wherever the camera goes. There is no spot while that piece is out
// of sight.
export function followNote() {
  const st = state.steps;
  if (!st) return;
  const { note, at } = st.list[st.i],
    b = note && at && !state.visOff.has(at) && !isCutAway(at) ? model.piece(at) : null,
    // With the box on screen round all that is built so far, which the note keeps off where it can.
    spot = b ? world.spotOf(b) : null,
    was = st.spot;
  if (spot ? was && Math.abs(spot.x - was.x) <= 0.5 && Math.abs(spot.y - was.y) <= 0.5 : !was) return;
  st.spot = spot && { ...spot, built: world.boxOnScreen((st.all ??= shownBox(inSight()))) };
  hud.dirty = true;
}
// What is drawn on a canvas a screen reader cannot read, so the step and its note are said in words as well.
function tell() {
  const region = document.querySelector('#a11y'),
    st = state.steps;
  let words = '';
  if (st) {
    const { ids, sub, attach, name, note } = st.list[st.i];
    words = [
      `Step ${st.i + 1} of ${st.list.length}.`,
      attach ? `Add ${name}.` : `${plural(ids.length, 'piece')}.`,
      sub && `Build ${name} on its own.`,
      note && `Note: ${note}`,
    ]
      .filter(Boolean)
      .join(' ');
  }
  region.setAttribute('role', 'status');
  if (region.textContent !== words) region.textContent = words;
}
// What a step wants of the camera, as { key, view }, or null for nothing. The view that is kept for it goes first. A
// sub-build is built far from where it goes, so it is brought into the middle of the picture. `from` is the view that it
// is seen from the side of, and `edges` what is covered of the picture.
function wanted(step, list, from, edges) {
  const { sub, camera } = step;
  if (camera) {
    const projection = camera.projection === 'orthographic' ? 'orthographic' : 'perspective',
      boxes = () => frames(list, list.indexOf(step), model.bricks).flatMap((group) => group.boxes);
    return {
      key: `view:${JSON.stringify(camera)}`,
      kept: { ...camera, projection },
      view: () => ({
        ...keptView(camera, boxes(), { flat: projection === 'orthographic', shape: world.camera.aspect }),
        projection,
      }),
    };
  }
  if (!sub) return null;
  const all = list
    .findLast((s) => s.attach === sub)
    .ids.map((id) => ({ ...model.piece(id), ...world.lowered.get(id) }));
  return {
    key: `sub:${sub}`,
    view: () => ({
      ...clearView(from, boxOf(all), {
        flat: from.projection === 'orthographic',
        shape: world.camera.aspect,
        least: world.controls.minDistance,
        edges,
      }),
      projection: from.projection,
    }),
  };
}
// Sets the camera for the step that is showing, once for all the steps in a row that want the same, so that the builder can
// turn it there. After them it goes back to where the builder had it.
function aimCamera(again = false) {
  const st = state.steps,
    // The step before may have a view of its own, and a sub-build is seen from the side that the builder is on.
    want = wanted(st.list[st.i], st.list, st.free ?? world.view(), stepsEdges(hud, st.edit));
  if ((want?.key ?? null) === st.held || (!want && st.held === 'freed')) return;
  if (!want) {
    freeCamera();
    return;
  }
  const here = world.view();
  st.free ??= here;
  st.held = want.key;
  // Whoever has just kept a view is on it already.
  if (again || !want.kept || !sameView(here, want.kept)) lookAt(want.view());
  else world.settle();
  st.landed = world.view();
}
// Sets it anew where the step still holds it and the builder has not turned it: another part of the screen is free now.
// A kept view does not go by the bars, only by the shape of the screen: `turned` says that this is another. One that was
// let go of is no longer the step's, and the camera stays.
export function aimAgain(turned = false) {
  const st = state.steps;
  if (
    !st?.held ||
    st.held === 'freed' ||
    !sameView(world.view(), st.landed) ||
    (st.held.startsWith('view:') && !turned)
  )
    return;
  st.held = null;
  aimCamera(true);
}
// Whether the camera is on the view that is kept for the step.
export const onKept = ({ list, i, landed }) => !!list[i].camera && sameView(world.view(), landed);
// Keeps the button of the editor that says so up to date.
export function followView() {
  const st = state.steps;
  if (!st || st.kept === onKept(st)) return;
  st.kept = !st.kept;
  hud.dirty = true;
}
// Leaves the camera where it is when the step lets go of its view. The next step, or the end of Steps, still gives the
// builder their own back.
export function keepCamera() {
  const st = state.steps,
    { sub } = st.list[st.i];
  st.held = sub ? `sub:${sub}` : 'freed';
  st.landed = world.view();
}
// The camera has gone home for another plate, and from there the builder's own view goes on.
export function movedHome() {
  if (state.steps?.free) state.steps.free = world.view();
}
// A phone that is turned leaves other parts of the screen free. Called once, after the scene and the HUD follow the window.
export function bindSteps() {
  window.addEventListener('resize', () => {
    hud.draw();
    aimAgain(true);
  });
}
const sameView = (a, b) =>
  !!b &&
  a.projection === b.projection &&
  Math.hypot(...a.position.map((v, i) => v - b.position[i]), ...a.target.map((v, i) => v - b.target[i])) < 1e-3;
// Goes back to the builder's own view, except that a camera that was changed from flat or to it meanwhile stays so.
function freeCamera() {
  const { free, landed } = state.steps,
    { projection } = world.view();
  if (!free) return;
  Object.assign(state.steps, { free: null, held: null });
  lookAt({ ...free, projection: projection === landed.projection ? free.projection : projection });
}
function lookAt(view) {
  world.look(view);
  state.view.ortho = world.flat;
}
// Shows the step again once Steps is back after something else was shown. One that has a view, or is part of a sub-build,
// is gone to again.
export function resumeSteps() {
  const st = state.steps;
  if (!st) return;
  if (st.held !== 'freed') st.held = null;
  showStep();
}
// Turns to the next of a step's parts, where the bar has no room for all of them, and after the last to the first.
export function turnCards() {
  if (!state.steps) openSteps();
  else if (hud.stepCards.pages > 1) state.steps.page = (hud.stepCards.page + 1) % hud.stepCards.pages;
  else toast('The bar shows every part of this step');
}
// Called after every change of the document. While the pieces are what they were, the change was one of the order, or of
// something the steps do not know of. Then Steps stays open at the pieces it was showing. Otherwise it closes, unless the
// steps are being edited: whoever does that undoes and redoes as well, also past the edits made here. `left` is there when
// another build has come on the plate.
export function followSteps(left) {
  const st = state.steps;
  if (!st) return;
  if (left || !model.bricks.length || !(st.edit || sameBuild(st.pieces))) {
    closeSteps();
    return;
  }
  const step = st.list[st.i];
  st.list = stepsNow();
  st.i = placeOf(st.list, step, st.i);
  st.page = 0;
  st.pieces = [...model.bricks];
  st.pick = st.pick.filter((id) => model.piece(id));
  st.early = st.edit ? unheld(st.list, model.bricks) : [];
  showStep();
}
// An untouched piece is the same object after any edit and after undo. One that was put back may be another that says the
// same.
const sameBuild = (pieces) =>
  pieces.length === model.bricks.length &&
  pieces.every((b, i) => b === model.bricks[i] || JSON.stringify(b) === JSON.stringify(model.bricks[i]));
// What diagnostics says of the step that is showing.
export function stepsReport() {
  if (!state.steps) return null;
  const { list, i, edit, pick, early, spot, kept } = state.steps,
    { ids, sub, attach, name, note, at, camera, auto } = list[i],
    kind = attach ? 'join' : sub ? 'sub' : 'step';
  return {
    edit,
    pick,
    kind,
    name,
    auto,
    ids,
    shown: shownAt(list, i).size,
    // How many pieces stand on the plate for as long as they are built by themselves.
    lowered: world.lowered.size,
    outlined: stepSelection(state.steps),
    framed,
    early: early[i]?.length ?? 0,
    note,
    at,
    spot: spot && { x: spot.x, y: spot.y },
    view: camera,
    kept,
    // The box that the note is in, and the words of it that are there.
    ...(note && hud.noteTile),
  };
}
export function closeSteps() {
  if (!state.steps) return;
  freeCamera();
  state.steps = null;
  tell();
  applyHidden();
  showSelection();
}
// Each step rendered to an image on a printable page, printed from a hidden frame so the studio stays as it is.
export function printSteps() {
  const st = state.steps,
    canvas = document.querySelector('#world'),
    at = st.i,
    mine = world.view(),
    // Where the builder looks from when no step says otherwise.
    free = { ...(st.free ?? mine), projection: 'perspective' },
    pages = [];
  let looking = st.held;
  world.gizmo(null);
  world.xray(false);
  // Nothing that was only set for looking is on paper.
  world.section(null);
  // From where the builder looks, but on paper a build is always drawn as the eye sees it.
  if (looking) world.look(free);
  world.flat = false;
  looking = null;
  st.list.forEach((step, n) => {
    st.i = n;
    applyHidden();
    frameStep({ ...st, pick: [] }, null);
    const want = wanted(step, st.list, free);
    if (looking !== (want?.key ?? null)) world.look(want ? want.view() : free);
    looking = want?.key ?? null;
    // The sun's map is drawn once in a frame, and each step has its own shadows.
    world.anotherFrame();
    world.render(false);
    const parts = step.parts
        .map((p) => `<li>${p.qty} × ${esc(fullName(part(p.part)))}, ${esc(colourName(p.color, p.finish))}</li>`)
        .join(''),
      about = step.attach ? `Add ${step.name}` : step.sub ? `Build ${step.name} on its own` : '';
    pages.push(
      `<section><h2>Step ${n + 1} of ${st.list.length}</h2>${about && `<p>${esc(about)}</p>`}${step.note ? `<aside class="note" dir="auto">${esc(step.note)}</aside>` : ''}${parts && `<ul>${parts}</ul>`}<img alt="Step ${n + 1}" src="${canvas.toDataURL('image/jpeg', 0.82)}"></section>`,
    );
  });
  st.i = at;
  if (st.held || st.list.some((s) => s.sub || s.camera)) world.look(mine);
  world.flat = mine.projection === 'orthographic';
  world.section(state.view.section);
  applyHidden();
  world.xray(state.view.xray);
  showSelection();
  const l = partsList(model.bricks),
    frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;width:0;height:0;border:0';
  frame.title = 'Printable instructions';
  frame.srcdoc = `<!doctype html><meta charset="utf-8"><title>${esc(model.name)}: instructions</title><style>body{font:14px system-ui,sans-serif;color:#17202a;margin:24px}section{break-after:page}img{width:100%;border-radius:8px}h1{margin:0 0 6px}h2{margin:0 0 6px}h2+p{margin:0 0 6px}.note{margin:0 0 8px;padding:8px 12px;border-radius:8px;background:#f4c747;overflow-wrap:anywhere;print-color-adjust:exact;-webkit-print-color-adjust:exact}ul{margin:0 0 12px;padding-left:18px}</style><section><h1>${esc(model.name)}</h1><p>${plural(l.total, 'piece')} in ${plural(st.list.length, 'step')}</p><ul>${l.rows.map((r) => `<li>${r.qty} × ${esc(r.name)}, ${esc(r.colour)}</li>`).join('')}</ul></section>${pages.join('')}`;
  frame.onload = () => {
    frame.contentWindow.print();
    setTimeout(() => frame.remove(), 60000);
  };
  document.body.append(frame);
  toast('Opening the print dialog');
}
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
