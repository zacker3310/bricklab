// What is kept on this device: the project and the workshop settings. Both are read back when the studio opens and
// written when asked.
import { starter, validateProject } from '../model.js';
import { model, settings, state, hud } from './stage.js';
import { toast } from './feedback.js';

const STORAGE = 'bricklab.project.v1',
  SETTINGS = 'bricklab.settings.v1';
export let restored = false;
export function restore() {
  try {
    const raw = JSON.parse(localStorage.getItem(SETTINGS) || '{}');
    for (const key of Object.keys(settings)) if (typeof raw[key] === 'boolean') settings[key] = raw[key];
  } catch (e) {
    console.warn('[Bricklab] Saved settings could not be read', e);
  }
  model.gravity = settings.gravity;
  try {
    const raw = localStorage.getItem(STORAGE);
    if (raw) {
      Object.assign(model, validateProject(JSON.parse(raw), { gravity: model.gravity }));
      restored = true;
    }
  } catch (e) {
    console.warn('[Bricklab] Saved project could not be restored', e);
  }
  if (!restored) Object.assign(model, validateProject(starter('blank'), { gravity: model.gravity }));
}
export function saveSettings() {
  settings.gravity = model.gravity;
  settings.sound = state.sound;
  settings.coach = state.coach;
  // The tip is only written down once it has gone.
  const { coach, ...kept } = settings;
  try {
    localStorage.setItem(SETTINGS, JSON.stringify(coach ? kept : settings));
  } catch (err) {
    console.warn('[Bricklab] Settings could not be saved', err);
  }
}
// The tip for a first-time builder has done its work, on this visit and on the next ones.
export function dropCoach() {
  if (!state.coach) return;
  state.coach = false;
  saveSettings();
}
export function autosave() {
  try {
    localStorage.setItem(STORAGE, JSON.stringify(model.serialize()));
    state.saved = 'Saved on this device';
  } catch (err) {
    state.saved = 'Save failed. Export your work.';
    toast('Device storage is full. Export your project to keep it.');
    console.warn('[Bricklab] Autosave failed', err);
  }
  hud.dirty = true;
}
