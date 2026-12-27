// The pictures of builds on their cards: when one is taken of the build on the plate, and which are held for the cards that
// are on screen. What a picture is and where it is kept is in ../pictures.js, and the scene draws it (`picture` in
// ../scene.js).
//
// A picture is taken when a build is left, when it is saved by hand, when the page is hidden and when My builds is opened.
// Else one is taken once nothing was built for a moment, of a build that has none or an old one from the start, and after
// that RARELY at most: every picture is written to the device. The one that is kept says what the build looked like, so
// none is taken of a build that looks as its picture does. One that another tab or an older studio has built on shows its old picture until it is on the plate again.
import { lookOf, lookOfDoc } from '../pictures.js';
import { pictured } from '../hud/builds.js';
import { model, session, state, hud, world } from './stage.js';
import { keeper, pictures } from './persist.js';

// In milliseconds: how long nothing is built before a picture is taken, how long a build that is being built on goes with
// the picture it has, and how long until it is tried again where the moment was no good or where it failed.
const PAUSE = 1500,
  RARELY = 5 * 60_000,
  AGAIN = 300,
  FAILED = 30_000;
// Whether the build may look different from its picture, when that is seen to, and whether a person has saved it, so that
// it is not put off.
let due = true,
  at = 0,
  soon = false;
// What the picture of the build on the plate shows, as { id, look, since }, or null while nobody has asked, and whether
// somebody is asking. `since` is when the picture was last known to show the build as it was, or -Infinity.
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
  if (!due) return;
  at = 0;
  soon = true;
}
// A hand that is at work has the frames to itself.
const atWork = () =>
  !!(session.pointers.size || session.start || state.drag || state.box || state.lasso || state.carry);
// Steps, X-ray and the turntable are not how the build looks, and a graphics card that is gone draws nothing.
const looksOtherwise = () => !!(state.steps || state.view.xray || state.view.turntable || world.lost);

// Called in every frame, before the scene is drawn. A picture is taken in one that has nothing to draw.
export function tendPictures(time) {
  if (!due || time < at || world.dirty || atWork()) return;
  const id = pictures.off ? null : keeper.project;
  if (id === null || looksOtherwise()) {
    if (id !== null) counts.skipped++;
    at = time + AGAIN;
  } else if (known?.id !== id) ask(id);
  else if (soon || time >= known.since + RARELY) take(id);
}
async function ask(id) {
  if (asking) return;
  asking = true;
  const before = known,
    look = await pictures.look(id);
  asking = false;
  // Unless a picture was taken meanwhile.
  if (known === before) known = { id, look, since: look === lookOf(model) ? performance.now() : -Infinity };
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
// Whether the library has every build. One that has not answered yet may only be slow, and then it is asked again: a build
// that was left gets no second chance of a picture until somebody opens it.
async function saved() {
  for (let tries = 0; tries < 20; tries++) {
    // One that refuses is not asked for the sake of a picture: it would count against it, and it is given up after a few.
    if (keeper.state !== 'ready' || keeper.failures) return false;
    if (await keeper.flush()) return true;
  }
  return false;
}
// The library goes first: a picture is written only once every build is saved, and none is where that fails.
function take(id) {
  const look = lookOf(model);
  due = soon = false;
  if (known?.id === id && known.look === look) return;
  const mine = (known = { id, look, since: performance.now() });
  counts.taken++;
  const shot = world.picture({ now: document.visibilityState === 'hidden' });
  // Another one can be on its way to its file before this is waited for.
  shot.catch(() => {});
  pictures
    .put(id, look, async () => {
      const jpeg = await jpegOf(await shot);
      return (await saved()) && jpeg;
    })
    .then((stored) => {
      if (stored) {
        counts.stored++;
        lookAtPictures([id]);
      } else if (known === mine) {
        // What there is of this build has to be looked up again, and it is still due.
        known = null;
        due = true;
        at = performance.now() + FAILED;
      }
    });
}
// A card is small and dark, and so is the studio's ground: an ink build could hardly be made out on it. What is dark is
// lifted, more than what is light.
const LIFTED = Uint8ClampedArray.from({ length: 256 }, (_, v) => 255 * (v / 255) ** 0.75);
async function jpegOf({ width, height, data }) {
  for (let i = 0; i < data.length; i++) if (i % 4 < 3) data[i] = LIFTED[data[i]];
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  canvas.getContext('2d').putImageData(new ImageData(data, width, height), 0, 0);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
  return blob && blob.arrayBuffer();
}

// --- The cards ---

// The projects whose pictures were asked for since My builds was opened, each with what tells the last time from those
// before.
const asked = new Map();
// Has the pictures on screen read again: those of these projects, or all. What is there stays until then.
export function lookAtPictures(ids = [...asked.keys()]) {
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
  for (const id of asked.keys()) if (!wanted.includes(id)) asked.delete(id);
  for (const id of wanted) if (!asked.has(id)) fetchPicture(id);
}
// The picture of what a new build can start from comes with the studio, next to the marquee builds.
async function shipped(id, name) {
  try {
    const res = await fetch(`./builds/${name}.jpg`);
    return res.ok ? { key: id, jpeg: await res.arrayBuffer() } : null;
  } catch {
    return null;
  }
}
async function fetchPicture(id) {
  const mine = {};
  asked.set(id, mine);
  const held = state.library.pictures,
    start = /^(starter|marquee):(\w+)$/.exec(id),
    record = start ? await shipped(id, start[2]) : await pictures.get(id);
  if (!record || held.get(id)?.key === record.key) return;
  let image;
  try {
    image = await createImageBitmap(new Blob([record.jpeg], { type: 'image/jpeg' }));
  } catch {
    if (asked.get(id) !== mine || start) return;
    // It is no image, so it is none. The build gets another one the next time it is on the plate. Only once it is dropped:
    // who asks before that is told its look, and takes it for a picture that is right.
    await pictures.drop(id, record.key);
    if (keeper.project !== id) return;
    known = { id: null };
    due = true;
    return;
  }
  // The card has gone meanwhile, or its picture was asked for again.
  if (asked.get(id) !== mine || !pictured(hud).includes(id)) return image.close();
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
