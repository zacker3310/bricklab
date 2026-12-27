// LDraw and glTF in the studio: opening an LDraw file as a new build with a report of what became of it, and handing the
// build over in both formats. What an assistant is given of this (webmcp.js) goes through the same functions.
import { oneLine, exportLdraw } from '../ldraw.js';
import { exportGlb } from '../gltf.js';
import { poseOf } from '../turned.js';
import {
  BROKEN,
  LARGEST,
  missingParts,
  number,
  outWords,
  reportRows,
  reportText,
  startReading,
  stepNote,
  titleOf,
  unread,
} from '../exchange.js';
import { model, state, hud, world } from './stage.js';
import { keeper } from './persist.js';
import { arrive, refuse } from './builds.js';
import { toast } from './feedback.js';
import { closeWheel } from './wheel-actions.js';
import { download, safeName } from './files.js';
import { plural } from './transform.js';

const CANCELLED = 'Not opened. Your build is as it was.';
// Where the last file was read, 'worker' or 'page'. Diagnostics reports it.
let readBy = null;
// Reads LDraw text away from the page. `done` gets what was read; what is returned has cancel().
function read(text, name, done) {
  return startReading({
    text,
    name,
    spawn: () => new Worker(new URL('../ldraw-worker.js', import.meta.url), { type: 'module' }),
    later(fn, ms) {
      const timer = setTimeout(fn, ms);
      return () => clearTimeout(timer);
    },
    done(result, by) {
      readBy = by;
      done(result);
    },
  });
}
export const readText = (text, name) => new Promise((resolve) => read(text, name, resolve));

// Puts what was read on the plate as a build of its own, in one undo step, and gives what there is to say of it. Its
// pieces get new ids: every file has a first piece, and that is not the first piece of the file before it. The build that
// was there is saved first, and where that cannot be done this throws and nothing changes. Null where it was not `wanted`
// any more when its turn came.
export async function openRead({ doc, report }, wanted) {
  const bricks = doc.bricks.map((b) => ({ ...b, id: crypto.randomUUID() })),
    height = new Map(bricks.map((b) => [b.id, b.y]));
  if (!(await keeper.openNew({ ...doc, bricks }, { label: 'Import LDraw', wanted }))) return null;
  arrive();
  hud.dirty = true;
  return notesOn(report, model.bricks.filter((b) => b.y !== height.get(b.id)).length);
}
// What a report says beside its four counts.
function notesOn(report, fell) {
  return [
    fell && `${plural(fell)} fell, because gravity is on.`,
    report.recoloured && `${plural(report.recoloured)} took the nearest colour there is.`,
    report.ignoredLines &&
      `${number(report.ignoredLines)} ${report.ignoredLines === 1 ? 'line that only draws was' : 'lines that only draw were'} left out.`,
    stepNote(report),
  ].filter(Boolean);
}
function showReport(result, file, notes) {
  state.exchange = {
    file,
    opened: !!result.doc,
    name: result.doc?.name ?? titleOf(file),
    rows: reportRows(result),
    notes,
  };
  state.modal = 'report';
  // What was said of the file before this one is no word on this one.
  if (state.toast === CANCELLED) state.toast = '';
  hud.dirty = true;
}
// Opens an LDraw file. The dialog that says it is being read is the only thing that keeps the reading going: however it
// is closed, by its buttons, by Esc or by the palette, the file is dropped and the build on the plate stays.
export async function openLdraw(file) {
  const whole = oneLine(file.name.slice(0, 200)),
    job = { file: whole.length > 80 ? whole.slice(0, 79) + '…' : whole };
  closeWheel();
  world.preview(null);
  state.exchange = job;
  state.modal = 'reading';
  hud.dirty = true;
  let reading = null;
  const wanted = () => state.modal === 'reading' && state.exchange === job,
    watch = setInterval(() => {
      if (wanted()) return;
      clearInterval(watch);
      reading?.cancel();
      toast(CANCELLED);
    }, 100),
    finish = async (result) => {
      if (!wanted()) return;
      const { name } = model;
      let notes = [];
      try {
        if (result.doc) notes = await openRead(result, wanted);
      } catch (err) {
        clearInterval(watch);
        state.modal = null;
        return refuse(err, 'plate', name);
      }
      // Closed while the build before it was being saved: the watch says so.
      if (!notes) return;
      clearInterval(watch);
      showReport(result, job.file, notes);
    };
  if (file.size > LARGEST.ldraw) return finish(unread('The file is larger than 8 MB'));
  try {
    const text = await file.text();
    if (wanted()) reading = read(text, file.name, finish);
  } catch {
    finish(unread(BROKEN));
  }
}
export async function copyReport() {
  const text = reportText(state.exchange);
  let copied = true;
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    copied = copyTheOldWay(text);
  }
  toast(copied ? 'Report copied' : 'This browser did not let the studio copy the report.');
}
// For a browser that has no clipboard to offer, or keeps it from the page.
export function copyTheOldWay(text) {
  const box = Object.assign(document.createElement('textarea'), { value: text, readOnly: true });
  box.style.cssText = 'position:fixed;left:-10000px;top:0';
  document.body.append(box);
  box.select();
  let copied = false;
  try {
    copied = document.execCommand('copy');
  } catch {}
  box.remove();
  document.querySelector('#hud').focus({ preventScroll: true });
  return copied;
}

// --- Out ---

// The build as LDraw and as binary glTF, each with its report.
export const asLdraw = () => exportLdraw(model.serialize(), { name: safeName() });
export function asGlb() {
  const shapeOf = (id) => {
    const { attributes, index } = world.geometries.get(id);
    return {
      positions: attributes.position.array,
      normals: attributes.normal.array,
      colors: attributes.color?.array ?? null,
      indices: index?.array ?? null,
    };
  };
  return exportGlb(model.serialize(), shapeOf, { pose: poseOf(model) });
}
function nothingToExport() {
  if (!model.bricks.length) toast('There is nothing to export yet. Add a brick first.');
  return !model.bricks.length;
}
// An LDraw file that would leave pieces out is not written before that has been said.
export function exportLdr() {
  if (nothingToExport()) return;
  closeWheel();
  if (missingParts(model.bricks).length) state.modal = 'missing';
  else writeLdr();
}
export function writeLdr() {
  const { text, report } = asLdraw();
  download(new Blob([text], { type: 'text/plain' }), safeName() + '.ldr');
  toast('LDraw file downloaded' + outWords(report));
}
export function exportGltf() {
  if (nothingToExport()) return;
  try {
    download(new Blob([asGlb().bytes], { type: 'model/gltf-binary' }), safeName() + '.glb');
    toast('3D model downloaded');
  } catch (err) {
    toast('The 3D model could not be written. Please try again.');
  }
}
export const interchangeReport = () => ({
  readBy,
  file: state.exchange?.file ?? null,
  counts: state.exchange?.rows ? Object.fromEntries(state.exchange.rows.map((r) => [r.id, r.count])) : null,
});
