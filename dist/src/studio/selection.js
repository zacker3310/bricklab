// The pieces that are picked out: the one the wheel is open on, the Move tool's selection, the piece in hand and the two
// being measured, with the outline, gizmo and line that show them in the scene.
import { UNIT } from '../model.js';
import { boxOf } from '../cad.js';
import { model, state, hud, world } from './stage.js';
import { lookOnly } from './view-actions.js';

export const brickOf = (id) => model.bricks.find((b) => b.id === id);
// Sets or clears the piece in hand; a piece being moved is hidden from the scene until it's dropped or put back.
export function carry(c) {
  state.carry = c;
  const hidden = c?.mode === 'move' ? c.id : null;
  if (hidden !== (world.hidden ?? null)) world.carrying(hidden);
  if (!c) world.preview(null);
  hud.dirty = true;
}
export function select(id) {
  state.selected = id;
  showSelection();
  hud.dirty = true;
}
// Draws whatever the current mode has selected. The wheel's piece wins; otherwise it's the Move tool's selection, the pieces
// being measured, or the current instruction step.
export function showSelection() {
  // The turntable shows the build and nothing about it.
  if (state.view.turntable) {
    world.select([]);
    world.gizmo(null);
    world.line(null);
    return;
  }
  const onMove = state.tool === 'transform' && !state.wheel && !lookOnly(),
    list = onMove ? selBricks() : [];
  world.select(
    state.selected
      ? [state.selected]
      : state.steps
        ? state.steps.list[state.steps.i].ids
        : onMove
          ? state.sel
          : state.tool === 'measure'
            ? state.measure
            : [],
  );
  if (list.length) {
    const b = boxOf(list);
    world.gizmo({ x: (b.x + b.x2) / 2, y: ((b.y + b.y2) / 2) * UNIT, z: (b.z + b.z2) / 2 });
  } else world.gizmo(null);
  const [a, c] = state.tool === 'measure' && state.measure.length === 2 ? state.measure.map(brickOf) : [];
  if (a && c) {
    const mid = (o) => {
      const q = boxOf([o]);
      return { x: (q.x + q.x2) / 2, y: ((q.y + q.y2) / 2) * UNIT, z: (q.z + q.z2) / 2 };
    };
    world.line(mid(a), mid(c));
  } else world.line(null);
}
export const selBricks = () => state.sel.map(brickOf).filter(Boolean);
export function setSel(ids) {
  const out = new Set();
  for (const id of ids) for (const m of model.members(id)) if (!state.visOff.has(m)) out.add(m);
  state.sel = [...out];
  showSelection();
  hud.dirty = true;
}
