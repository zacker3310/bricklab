// What the studio says back: the toast at the bottom of the screen, and the click a placed brick makes.
import { state, hud } from './stage.js';

let audioContext;
// `actionId` adds a button to the toast, such as Undo after a delete.
export function toast(message, actionId = null) {
  state.toast = message;
  state.toastAction = actionId ? { id: actionId, label: { undo: 'Undo' }[actionId] } : null;
  state.toastUntil = performance.now() + 3400;
  hud.dirty = true;
  setTimeout(() => (hud.dirty = true), 3500);
}
export function clickSound() {
  if (!state.sound) return;
  try {
    audioContext ??= new AudioContext();
    audioContext.resume();
    const osc = audioContext.createOscillator(),
      gain = audioContext.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(650, audioContext.currentTime);
    osc.frequency.exponentialRampToValueAtTime(290, audioContext.currentTime + 0.06);
    gain.gain.setValueAtTime(0.035, audioContext.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + 0.075);
    osc.connect(gain).connect(audioContext.destination);
    osc.start();
    osc.stop(audioContext.currentTime + 0.08);
  } catch {}
}
