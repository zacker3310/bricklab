// Choosing the plate a build stands on, or the bare table. The dialog is in ../hud/plate.js.
import { plateName } from '../model.js';
import { model, state, world } from './stage.js';
import { toast } from './feedback.js';
import { closeWheel } from './wheel-actions.js';
import { movedHome } from './steps-view.js';

// The plate that was asked for last stays in state while the dialog is open, and is refused there if pieces are off it.
export function openPlates() {
  state.modal = 'plate';
  state.plateAsked = null;
  closeWheel();
  world.preview(null);
}
export function choosePlate(plate) {
  if (plate !== model.plate) {
    if (model.setPlate(plate)) {
      state.plateAsked = plate;
      return;
    }
    world.home();
    movedHome();
    toast(`Now on ${plate ? 'a' : 'the'} ${plateName(plate)}`, 'undo');
  }
  state.modal = null;
}
