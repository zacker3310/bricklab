// Drags with the Move tool: the gizmo's handles and the selection box.
import { UNIT } from '../model.js';
import { moved, rotated, axisParam } from '../cad.js';
import { model, session, state, hud, world } from './stage.js';
import { toast, clickSound } from './feedback.js';
import { gizmoPoint, pivotMoved, selectFree, showSelection, selBricks } from './selection.js';
import { bindPress } from './press.js';
import { wholeSel } from './whole.js';
import { middlesOnScreen } from './lasso.js';
import { commit as make, sides, toCopy, told } from './commit.js';
import { plural, tellAlong, turnError } from './transform.js';
import { clickWorld } from './build-tool.js';
import { closeViewPanel } from './view-actions.js';

// Gizmo drags. The pieces follow the pointer on the lattice as a preview; the document only changes on release, as one step.
const AXES = { x: { x: 1, y: 0, z: 0 }, y: { x: 0, y: 1, z: 0 }, z: { x: 0, y: 0, z: 1 } };
const onPlane = (ray, y) => {
  if (Math.abs(ray.dir.y) < 1e-4) return null;
  const t = (y - ray.origin.y) / ray.dir.y;
  return t < 0 ? null : { x: ray.origin.x + ray.dir.x * t, z: ray.origin.z + ray.dir.z * t };
};
function dragPoint(handle, ray, o) {
  if (handle in AXES) return axisParam(ray.origin, ray.dir, o, AXES[handle]);
  const p = onPlane(ray, o.y);
  if (!p) return null;
  return handle === 'xz' ? p : Math.atan2(-(p.z - o.z), p.x - o.x);
}
// What turning `b` made of it, as a patch. An offset is named where it changed.
const turnedTo = (b, { x, z, r, dx, dz }) => ({ x, z, r, ...(dx !== b.dx && { dx }), ...(dz !== b.dz && { dz }) });
export function startDrag(handle, e) {
  const seen = selBricks(),
    // A group goes whole, with what is hidden of it.
    list = wholeSel(),
    o = gizmoPoint(seen);
  world.controls.enabled = false;
  world.gizmoActive(handle);
  state.drag = {
    handle,
    // Only the pointer that took the handle moves it and lets go of it.
    pointer: e.pointerId,
    list,
    along: list.length - seen.length,
    // What is turned: with symmetry on and both halves selected, the half that was picked first.
    turning: handle === 'ring' ? toCopy(list) : list,
    o,
    from: dragPoint(handle, world.rayAt(e.clientX, e.clientY), o),
    patches: null,
    key: '',
    note: '',
    // Where and when a finger went down, until it slides away: a tap is for what lies under the handle.
    tap: e.pointerType === 'mouse' ? null : { x: e.clientX, y: e.clientY, at: e.timeStamp },
    // The same for a mouse, which moves the pieces from its first pixel on.
    click: e.pointerType === 'mouse' ? { x: e.clientX, y: e.clientY, add: e.shiftKey || e.metaKey || e.ctrlKey } : null,
  };
  hud.dirty = true;
}
// Esc in the middle of a drag cancels it. It listens ahead of the other keys, which know nothing of the drag and would
// clear the selection.
export function bindDragKeys() {
  bindPress();
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.key !== 'Escape' || !state.drag) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      endDrag(false);
    },
    true,
  );
}
// Whether the pointer has gone further from `at` than a tap may slip. The browser merges the movements that fall within a
// frame into one that ends where the last did, so the way there counts as well.
const slidAway = (e, at) =>
  [e, ...(e.getCoalescedEvents?.() ?? [])].some((p) => Math.hypot(p.clientX - at.x, p.clientY - at.y) > 6);
const whyNot = (d, err) => (d.handle === 'ring' ? turnError(err, d.turning) : err);
export function moveDrag(e) {
  const d = state.drag;
  // A finger never lands and lifts on one spot, so nothing moves until it has slid away from where it went down.
  if (d.tap && !slidAway(e, d.tap)) return;
  d.tap = null;
  if (d.click && slidAway(e, d.click)) d.click = null;
  const now = dragPoint(d.handle, world.rayAt(e.clientX, e.clientY), d.o);
  if (now === null || d.from === null) return;
  // How far along the studs, in half studs: with half steps to the nearest one, and otherwise to the nearest whole stud.
  const step = (by) => (state.half ? Math.round(2 * by) : 2 * Math.round(by));
  let patches = null,
    key = '',
    note = '';
  if (d.handle === 'xz') {
    const X = step(now.x - d.from.x),
      Z = step(now.z - d.from.z);
    key = `${X},${Z}`;
    if (X || Z) {
      patches = moved(d.list, { X, Z });
      note = `Move X ${X / 2}, Z ${Z / 2} studs`;
    }
  } else if (d.handle === 'ring') {
    let turns = Math.round((now - d.from) / (Math.PI / 2)) % 4;
    turns = (turns + 4) % 4;
    key = String(turns);
    if (turns) {
      let list = d.turning;
      for (let i = 0; i < turns; i++) {
        const step = rotated(list, state.pivot);
        list = list.map((b, j) => ({ ...b, ...step[j].patch }));
      }
      patches = list.map((b, i) => ({ id: b.id, patch: turnedTo(d.turning[i], b) }));
      note = `Rotate ${turns * 90}°`;
    }
  } else {
    const up = d.handle === 'y',
      n = up ? Math.round((now - d.from) / UNIT) : step(now - d.from),
      by = up ? n : n / 2;
    key = String(by);
    if (by) {
      patches = moved(d.list, { [up ? 'y' : d.handle.toUpperCase()]: n });
      note = `Move ${d.handle.toUpperCase()} ${by > 0 ? '+' : ''}${by} ${up ? 'plates' : 'studs'}`;
    }
  }
  if (key === d.key) return;
  d.key = key;
  // A hand that trembles has not dragged it yet.
  if (patches) d.click = null;
  d.patches = patches;
  const both = patches && sides({ update: patches }),
    err = both && whyNot(d, both.error ?? told(model.check(both.ops), both.ops)),
    // What the other side of the plane does is drawn as well.
    patched = new Map((both?.ops?.update ?? patches ?? []).map((p) => [p.id, p.patch]));
  d.note = err ? `${note}: ${err}` : note;
  world.outlineWarn = !!err;
  world.setOverrides(patched);
  world.select(state.sel, !!err);
  // Turned about a pivot the pieces go round the handles, and otherwise they take the handles along.
  const seen = d.list.slice(0, d.list.length - d.along),
    shown = seen.map((b) => ({ ...b, ...patched.get(b.id) }));
  world.gizmo(gizmoPoint(shown, d.handle === 'ring' ? state.pivot : pivotMoved(seen, shown)));
  hud.dirty = true;
}
export function endDrag(commit) {
  const d = state.drag;
  state.drag = null;
  world.gizmoActive(null);
  world.controls.enabled = true;
  world.overrides = new Map();
  session.start = null;
  const { revision } = model;
  if (commit && d.patches) {
    const err = make(
      { update: d.patches },
      d.handle === 'ring' ? `Rotate ${plural(d.turning.length)}` : `Move ${plural(d.list.length)}`,
    );
    if (err) toast(whyNot(d, err));
    else {
      clickSound();
      tellAlong(d.along, 'Moved');
    }
  }
  // An edit has already redrawn the build. Without one the pieces go back here.
  if (model.revision === revision) world.sync();
  showSelection();
  hud.dirty = true;
  // Pressed and let go on the spot, a handle is not what was meant where a piece lies under it.
  if (commit && d.click && world.hit(d.click.x, d.click.y)?.id)
    clickWorld(d.click.x, d.click.y, false, { add: d.click.add });
}
// Ends the selection box that is being drawn, and selects nothing.
export function dropBox() {
  state.box = null;
  world.controls.enabled = true;
  session.start = null;
  hud.dirty = true;
}
export function endBox() {
  const box = state.box;
  state.box = null;
  world.controls.enabled = true;
  session.start = null;
  hud.dirty = true;
  const x0 = Math.min(box.x0, box.x1),
    x1 = Math.max(box.x0, box.x1),
    y0 = Math.min(box.y0, box.y1),
    y1 = Math.max(box.y0, box.y1);
  if (x1 - x0 < 4 && y1 - y0 < 4) {
    clickWorld(box.x0, box.y0, false, { add: true });
    return;
  }
  selectFree(
    middlesOnScreen()
      .filter((p) => p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1)
      .map((p) => p.id),
    { add: true },
  );
  if (state.sel.length) closeViewPanel();
}
