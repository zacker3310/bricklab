// Typing over a drawn value. The box itself is inlineInput() of ../commands.js; here it is told where the value stands on
// the screen now, and which one Tab goes to next.
import { inlineInput } from '../commands.js';
import { state, hud } from './stage.js';
import { action } from './actions.js';
import { focusOn } from './keyboard.js';

const zoneOf = (id) => hud.zones.findLast((zone) => zone.id === id);
// The values that Tab goes round, by the id of one of them. A parameter may stand on another page.
function round(id) {
  if (id.startsWith('field:'))
    return ['x', 'y', 'z', 'hinge'].map((name) => `field:${name}`).filter((field) => zoneOf(field) || field === id);
  if (id.startsWith('param:edit:')) return state.model.parameters.map((_, i) => `param:edit:${i}`);
  return [id];
}
function layOut() {
  hud.dirty = true;
  hud.draw();
}
function goOn(id, step) {
  const all = round(id),
    to = all[(all.indexOf(id) + step + all.length) % all.length];
  layOut();
  if (all.length < 2) {
    focusOn(id);
    return;
  }
  if (!zoneOf(to) && zoneOf('page:next')) {
    for (state.page = 0; ; state.page++) {
      layOut();
      if (zoneOf(to) || zoneOf('page:next')?.disabled !== false) break;
    }
  }
  if (zoneOf(to)) action(to);
}
// `commit` is given what was typed, and returns why it is refused, or null.
export function typeInto(id, value, commit) {
  const zone = zoneOf(id);
  if (zone) inlineInput(zone, value, commit, { at: () => zoneOf(id), next: (step) => goOn(id, step) });
}
