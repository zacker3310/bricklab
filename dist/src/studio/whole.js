// A selection holds the pieces that are in sight. Where it is about a whole group, the group may have more: pieces that are
// hidden, or that the section plane cuts away. An edit that moves, turns, copies, locks or deletes takes these along, so that
// it never pulls a group apart, and says so.
import { piecesIn, unitsOf } from '../outline.js';
import { outOfSight } from '../view.js';
import { model, state } from './stage.js';
import { selBricks } from './selection.js';

// The pieces of the selected groups that are out of sight, and no others. The ones in sight are selBricks().
export function unseenOfSel() {
  const hidden = outOfSight(state);
  if (!state.sel.length || !hidden.size || !model.assemblies.length) return [];
  const { groups } = unitsOf(model, { sel: state.sel, exact: state.exact, picked: state.picked, hidden }),
    on = new Set(state.sel);
  return piecesIn(model, groups)
    .filter((id) => hidden.has(id) && !on.has(id))
    .map((id) => model.piece(id));
}
// All of them. Those in sight come first, since with symmetry on the side of the first one leads.
export const wholeSel = () => [...selBricks(), ...unseenOfSel()];
export const wentAlong = (n) => `${n} hidden piece${n === 1 ? '' : 's'} went along`;
