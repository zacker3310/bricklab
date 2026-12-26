// The pictures of builds on their cards: when one is taken of the build on the plate, and which are held for the cards that
// are on screen. What a picture is and where it is kept is in ../pictures.js, and the scene draws it (`picture` in
// ../scene.js).
//
// A picture is taken when a build is left, when it is saved by hand, when the page is hidden, and else once nothing was
// built for a moment. The one that is kept says what the build looked like, so none is taken of a build that looks as its
// picture does. One that another tab or an older studio has built on shows its old picture until it is on the plate again.
import { lookOf, lookOfDoc } from '../pictures.js';
import { pictured } from '../hud/builds.js';
import { model, session, state, hud, world } from './stage.js';
import { keeper, pictures } from './persist.js';

// How long nothing is built before a picture is taken, and until it is tried again where it could not be, in
// milliseconds.
const PAUSE = 1500,
  AGAIN = 300;
// Whether the build may look different from its picture, and when that is seen to.
let due = true,
  at = 0;
// What the picture of the build on the plate shows, as { id, look }, or null while nobody has asked, and whether somebody
// is asking.
let known = null,
  asking = false;
const counts = { taken: 0, stored: 0, skipped: 0 };

export function watchPictures() {
  at = performance.now() + PAUSE;
  model.onChange(() => {
    due = true;
    at = performance.now() + PAUSE;
  });
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && pictureNow());
}
// Has the picture taken in the next quiet frame.
export function pictureSoon() {
  at = 0;
}
// A hand that is at work has the frames to itself.
const atWork = () => !!(session.start || state.drag || state.box || state.lasso || state.carry);
// Steps, X-ray and the turntable are not how the build looks.
const looksOtherwise = () => !!(state.steps || state.view.xray || state.view.turntable);

// Called in every frame, before the scene is drawn. A picture is taken in one that has nothing to draw.
export function tendPictures(time) {
  if (!due || time < at || world.dirty || atWork()) return;
  const id = pictures.off ? null : keeper.project;
  if (id === null || looksOtherwise()) {
    if (id !== null) counts.skipped++;
    at = time + AGAIN;
  } else if (known?.id !== id) ask(id);
  else take(id);
}
async function ask(id) {
  if (asking) return;
  asking = true;
  const before = known,
    look = await pictures.look(id);
  asking = false;
  // Unless a picture was taken meanwhile.
  if (known === before) known = { id, look };
}
// Takes it there and then, whatever is on screen, if there is a picture to be taken at all.
export function pictureNow() {
  const id = keeper.project;
  if (due && id !== null && !pictures.off && !atWork() && !looksOtherwise()) take(id);
}
// Undo and Redo may leave the build on the plate too, with its last edits undone before anybody took a picture of that.
export function pictureBefore(id) {
  const step = (id === 'undo' ? model.past : model.future).at(-1);
  if (step && step.state.build !== model.build) pictureNow();
}
function take(id) {
  const look = lookOf(model);
  due = false;
  if (known?.id === id && known.look === look) return;
  known = { id, look };
  counts.taken++;
  const shot = world.picture({ now: document.visibilityState === 'hidden' });
  // Another one can be on its way to the store before this is waited for.
  shot.catch(() => {});
  pictures
    .put(id, look, async () => jpegOf(await shot))
    .then((stored) => {
      if (!stored) return;
      counts.stored++;
      lookAtPictures([id]);
    });
}
async function jpegOf({ width, height, data }) {
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  canvas.getContext('2d').putImageData(new ImageData(data, width, height), 0, 0);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
  return blob && blob.arrayBuffer();
}

// --- The cards ---

// The projects whose pictures were asked for since My builds was opened.
let asked = new Set();
// Has the pictures on screen read again: those of these projects, or all. What is there stays until then.
export function lookAtPictures(ids = [...asked]) {
  for (const id of ids) asked.delete(id);
  hud.dirty = true;
}
// Called after the interface was laid out: fetches the pictures of the cards that are on screen and lets go of the others.
export function showPictures() {
  const held = state.library.pictures,
    wanted = pictured(hud);
  if (!wanted.length && !held.size && !asked.size) return;
  for (const [id, { image }] of held)
    if (!wanted.includes(id)) {
      image.close();
      held.delete(id);
    }
  for (const id of asked) if (!wanted.includes(id)) asked.delete(id);
  for (const id of wanted) if (!asked.has(id)) fetchPicture(id);
}
async function fetchPicture(id) {
  asked.add(id);
  const held = state.library.pictures,
    record = await pictures.get(id);
  if (!record || held.get(id)?.key === record.key) return;
  let image;
  try {
    image = await createImageBitmap(new Blob([record.jpeg], { type: 'image/jpeg' }));
  } catch {
    // It is no image, so it is none. The build gets another one the next time it is on the plate.
    if (known?.id === id) {
      known = null;
      due = true;
    }
    pictures.drop(id);
    return;
  }
  // The card has gone meanwhile, or got a later picture.
  if (!pictured(hud).includes(id)) return image.close();
  held.get(id)?.image.close();
  held.set(id, { key: record.key, image });
  hud.dirty = true;
}

// --- Builds that are gone ---

// Drops the pictures of builds that are in the library no more, nor in the trash.
export const sweepPictures = () =>
  pictures.sweep(async () => {
    const { builds, trash } = await keeper.shelf();
    return new Set([...builds, ...trash].map(({ id }) => id));
  });
// Makes a copy of a build, which has its picture from the start.
export async function duplicateBuild(id) {
  if (id === keeper.project) pictureNow();
  const copy = await keeper.duplicate(id);
  pictures
    .copy(id, copy.id, async () => lookOfDoc((await keeper.read(copy.id)).doc))
    .then((kept) => kept && lookAtPictures([copy.id]));
  return copy;
}

// For diagnostics: how many were taken, stored and put off, and how many are held for the cards on screen, as images and
// as textures.
export const picturesReport = () => ({
  ...counts,
  held: state.library.pictures.size,
  textures: world.ui?.pictures.size ?? 0,
});
