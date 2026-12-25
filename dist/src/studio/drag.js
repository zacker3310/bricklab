// Drags with the Move tool: the gizmo's handles and the selection box.
import { UNIT } from '../model.js';
import { boxOf, moved, rotated, axisParam } from '../cad.js';
import { model, session, state, hud, world } from './stage.js';
import { toast, clickSound } from './feedback.js';
import { showSelection, selBricks, setSel } from './selection.js';
import { plural } from './transform.js';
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
export function startDrag(handle, e) {
  const list = selBricks(),
    b = boxOf(list),
    o = { x: (b.x + b.x2) / 2, y: ((b.y + b.y2) / 2) * UNIT, z: (b.z + b.z2) / 2 };
  world.controls.enabled = false;
  world.gizmoActive(handle);
  state.drag = {
    handle,
    list,
    o,
    from: dragPoint(handle, world.rayAt(e.clientX, e.clientY), o),
    patches: null,
    key: '',
    note: '',
    // Where and when a finger went down, until it slides away: a tap is for what lies under the handle.
    tap: e.pointerType === 'mouse' ? null : { x: e.clientX, y: e.clientY, at: e.timeStamp },
  };
  hud.dirty = true;
}
// Esc in the middle of a drag cancels it. It listens ahead of the other keys, which know nothing of the drag and would
// clear the selection.
export function bindDragKeys() {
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
export function moveDrag(e) {
  const d = state.drag;
  // A finger never lands and lifts on one spot, so nothing moves until it has slid away from where it went down.
  if (d.tap && !slidAway(e, d.tap)) return;
  d.tap = null;
  const now = dragPoint(d.handle, world.rayAt(e.clientX, e.clientY), d.o);
  if (now === null || d.from === null) return;
  let patches = null,
    key = '',
    note = '';
  if (d.handle === 'xz') {
    const dx = Math.round(now.x - d.from.x),
      dz = Math.round(now.z - d.from.z);
    key = `${dx},${dz}`;
    if (dx || dz) {
      patches = moved(d.list, { x: dx, z: dz });
      note = `Move X ${dx}, Z ${dz} studs`;
    }
  } else if (d.handle === 'ring') {
    let turns = Math.round((now - d.from) / (Math.PI / 2)) % 4;
    turns = (turns + 4) % 4;
    key = String(turns);
    if (turns) {
      let list = d.list;
      for (let i = 0; i < turns; i++) {
        const step = rotated(list);
        list = list.map((b, j) => ({ ...b, ...step[j].patch }));
      }
      patches = list.map((b) => ({ id: b.id, patch: { x: b.x, z: b.z, r: b.r } }));
      note = `Turn ${turns * 90}°`;
    }
  } else {
    const by = Math.round((now - d.from) / (d.handle === 'y' ? UNIT : 1));
    key = String(by);
    if (by) {
      patches = moved(d.list, { [d.handle]: by });
      note = `Move ${d.handle.toUpperCase()} ${by > 0 ? '+' : ''}${by} ${d.handle === 'y' ? 'plates' : 'studs'}`;
    }
  }
  if (key === d.key) return;
  d.key = key;
  d.patches = patches;
  const err = patches && model.check({ update: patches });
  d.note = err ? `${note}: ${err}` : note;
  world.outlineWarn = !!err;
  world.setOverrides(new Map((patches || []).map((p) => [p.id, p.patch])));
  world.select(state.sel, !!err);
  const shown = boxOf(d.list.map((b) => ({ ...b, ...patches?.find((p) => p.id === b.id)?.patch })));
  world.gizmo({ x: (shown.x + shown.x2) / 2, y: ((shown.y + shown.y2) / 2) * UNIT, z: (shown.z + shown.z2) / 2 });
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
    const err = model.batch(
      { update: d.patches },
      d.handle === 'ring' ? `Turn ${plural(d.list.length)}` : `Move ${plural(d.list.length)}`,
    );
    if (err) toast(err);
    else clickSound();
  }
  // An edit has already redrawn the build. Without one the pieces go back here.
  if (model.revision === revision) world.sync();
  showSelection();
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
  const inside = [];
  for (const b of model.bricks) {
    if (state.visOff.has(b.id)) continue;
    const q = boxOf([b]),
      p = world.project((q.x + q.x2) / 2, ((q.y + q.y2) / 2) * UNIT, (q.z + q.z2) / 2);
    if (p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1) inside.push(b.id);
  }
  setSel([...state.sel, ...inside]);
  if (state.sel.length) closeViewPanel();
}
