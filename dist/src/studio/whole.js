// A selection holds the pieces that are in sight. Where it is about a whole group, the group may have more: pieces that are
// hidden, or that the section plane cuts away. An edit that moves, turns, copies, locks or deletes takes these along, so that
// it never pulls a group apart, and says so.
import { unseenOf } from '../outline.js';
import { outOfSight } from '../view.js';
import { model, state } from './stage.js';
import { selBricks } from './selection.js';

// The pieces of the selected groups that are out of sight, and no others. The ones in sight are selBricks().
export function unseenOfSel() {
  const { sel, exact, picked } = state;
  return unseenOf(model, { sel, exact, picked, hidden: outOfSight(state) }).map((id) => model.piece(id));
}
// All of them. Those in sight come first, since with symmetry on the side of the first one leads.
export const wholeSel = () => [...selBricks(), ...unseenOfSel()];
export const wentAlong = (n) => `${n} hidden piece${n === 1 ? '' : 's'} went along`;
