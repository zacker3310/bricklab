// Files in and out: saving something as a download, the snapshot image, opening a showcase build and opening a project
// file from this device.
import { fileName } from '../shelf.js';
import { model, state, hud, world } from './stage.js';
import { toast, toastOpened } from './feedback.js';
import { closeWheel } from './wheel-actions.js';
import { plural } from './transform.js';
import { pictureNotes, pictureOf } from '../view.js';
import { LARGEST, kindOf } from '../exchange.js';
import { fileRefusal } from '../refusals.js';
import { openLdraw } from './interchange.js';
import { openNew, tell } from './builds.js';

export function download(blob, name) {
  const url = URL.createObjectURL(blob),
    a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
export function safeName() {
  return fileName(model.name);
}
// Whether a picture is being made. A large one takes a moment and a lot of memory, so there is one at a time.
let taking = false;
// Saves a picture of the view, as large as was chosen in the Export dialog. The studio is afterwards as it was before.
export async function photo() {
  if (taking) {
    toast('The last picture is still being made');
    return;
  }
  taking = true;
  state.modal = null;
  closeWheel();
  hud.dirty = true;
  try {
    if (pictureOf(state, hud.coarse).scale > 1) {
      toast('Taking the picture…');
      // Until that is on screen: nothing moves while a large one is drawn.
      for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame);
    }
    const picture = pictureOf(state, hud.coarse),
      name = safeName();
    download(await world.capture(picture), name + '.png');
    toast('Snapshot downloaded' + pictureNotes(picture));
  } catch (err) {
    console.warn('[Bricklab] The picture could not be made', err);
    toast('Image export failed. Please try again.');
  } finally {
    taking = false;
  }
}
// A showcase build is a project file like any other: it opens undoably, and a failed fetch leaves the current build alone.
// The dialog stays up while it downloads; if the user closes it or edits meanwhile, they have moved on and it is dropped.
export async function openMarquee(m) {
  const revision = model.revision;
  tell(`Opening ${m.title}...`);
  try {
    const res = await fetch('builds/' + m.file);
    if (!res.ok) throw Error();
    const data = await res.json();
    const wanted = () => state.modal === 'projects';
    if (!wanted() || model.revision !== revision) return;
    if (await openNew(data, { wanted }))
      toast(`${m.title}: ${plural(model.bricks.length)}. Take it apart, or open Steps.`);
  } catch {
    tell(`Could not open ${m.title}. Check your connection and try again.`);
  }
}
export function bindFileInput() {
  document.querySelector('#file').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    let doc = null;
    try {
      if (kindOf(file.name, await file.slice(0, 4096).text()) === 'ldraw') await openLdraw(file);
      else {
        if (file.size > LARGEST.project)
          return tell('This file is larger than the 8 MB a project may have, so it was not opened.');
        doc = JSON.parse(await file.text());
        if (await openNew(doc)) toastOpened(`Project opened: ${plural(model.bricks.length)}`);
      }
    } catch (err) {
      console.warn('[Bricklab] The file could not be opened', err);
      tell(fileRefusal(err, doc));
    } finally {
      e.target.value = '';
    }
  });
}
