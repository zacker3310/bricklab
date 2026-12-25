// Files in and out: saving something as a download, the snapshot image, opening a showcase build and opening a project
// file from this device.
import { fileName } from '../shelf.js';
import { model, state, hud, world } from './stage.js';
import { toast } from './feedback.js';
import { showSelection } from './selection.js';
import { closeWheel } from './wheel-actions.js';
import { plural } from './transform.js';
import { LARGEST, kindOf } from '../exchange.js';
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
export async function photo() {
  state.modal = null;
  closeWheel();
  world.preview(null);
  world.marks(null);
  world.select(null);
  world.gizmo(null);
  world.line(null);
  world.render(false);
  document.querySelector('#world').toBlob((blob) => {
    if (blob) {
      download(blob, safeName() + '.png');
      toast('Snapshot downloaded');
    } else toast('Image export failed. Please try again.');
    showSelection();
  }, 'image/png');
  hud.dirty = true;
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
    try {
      if (kindOf(file.name, await file.slice(0, 4096).text()) === 'ldraw') await openLdraw(file);
      else {
        if (file.size > LARGEST.project) throw Error('Project file exceeds 2 MB');
        const data = JSON.parse(await file.text());
        if (await openNew(data)) toast(`Project opened: ${plural(model.bricks.length)}`);
      }
    } catch (err) {
      tell('Could not open project: ' + err.message);
    }
    e.target.value = '';
  });
}
