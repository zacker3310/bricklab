// The frame loop: keeps the wheel and the aimed ghost on their pieces, redraws the interface and hands it to the 3D
// renderer, and lets go of the splash and of a toast that has had its time.
import { state, hud, world } from './stage.js';
import { splashGone, hideSplash } from './boot.js';
import { followWheel } from './wheel-actions.js';
import { followAim } from './aim.js';
import { followKeys } from './edit-actions.js';
import { followNote, followView } from './steps-view.js';
import { toastSeen } from './feedback.js';
import { announce } from './live.js';
import { stopTurntable } from './view-actions.js';
import { showPictures, tendPictures } from './pictures.js';

let lastHud = 0;
export function loop(t) {
  // What comes up by itself ends the turntable: a dialog once a file has been read, the wheel of a piece held since before.
  if (state.modal || state.wheel) stopTurntable();
  followWheel();
  followAim();
  followNote();
  followView();
  hud.draw();
  followKeys();
  if (world.ui && world.ui.version !== hud.version) {
    world.ui.update(hud.items);
    world.ui.version = hud.version;
    world.dirty = true;
    showPictures();
  }
  tendPictures(t);
  world.tick(t);
  toastSeen();
  announce(t);
  if (!splashGone && world.ui && world.frames) hideSplash();
  if (t - lastHud > 1000) {
    lastHud = t;
    if (state.toast && t > state.toastUntil) {
      state.toast = '';
      hud.dirty = true;
    }
  }
  hud.draw();
  requestAnimationFrame(loop);
}
