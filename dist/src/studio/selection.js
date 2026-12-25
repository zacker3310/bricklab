// The pieces that are picked out: the one the wheel is open on, the Move tool's selection, the piece in hand and the two
// being measured, with the outline, gizmo and line that show them in the scene.
import { UNIT } from '../model.js';
import { boxOf } from '../cad.js';
import { unitsOf, withGroups } from '../outline.js';
import { armed } from '../wheel.js';
import { model, state, hud, world } from './stage.js';

export const brickOf = (id) => model.piece(id);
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
  const onMove = state.tool === 'transform' && !state.wheel && !state.steps,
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
  // While a tool waits for a press there are no handles for it to land on.
  if (list.length && !armed(state.sticky)) {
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
// Selects these pieces, each with the whole of its topmost group. `exact` takes just these, as the hierarchy panel picks
// them, and `picked` are the ids of the rows that were picked there.
export function setSel(ids, { exact = false, picked = [] } = {}) {
  const list = exact ? new Set(ids) : withGroups(model.bricks, model.assemblies, ids);
  state.sel = [...list].filter((id) => !state.visOff.has(id));
  state.exact = exact && state.sel.length > 0;
  state.picked = state.exact ? picked : [];
  showSelection();
  hud.dirty = true;
}
// Adds pieces that were picked on the build, with their groups. What was picked in the panel before stays as it is.
export function addSel(ids) {
  const more = withGroups(model.bricks, model.assemblies, ids),
    { groups } = state.exact ? unitsOf(model, { sel: more }) : { groups: [] };
  setSel([...state.sel, ...more], { exact: state.exact, picked: [...state.picked, ...groups] });
}
