// The versions of a build in My builds: what their controls do. When one is kept and what restoring does is the keeper's
// (../keep.js). This asks it and says what came of it. In state.library, beside what builds.js has there:
//   versions   the versions of the build whose page it is, as they were last read, or null
//   unread     why they could not be read, or null
//   version    the id of the one that is looked at
import { askFields } from '../commands.js';
import { displayName, momentText, reasonText } from '../shelf.js';
import { model, state, hud, world } from './stage.js';
import { keeper } from './persist.js';
import { toastOpened } from './feedback.js';
import { applyHidden } from './visibility.js';
import { about, during, expect, follow, keepForGood, once, onPlate } from './builds.js';
import { putDown, refuse, show, showOpened, tell } from './builds.js';
import { pictureSoon } from './pictures.js';

const PLATE = 'plate';
export const versionsState = () => ({ versions: null, unread: null, version: null });
// The page of builds that was on screen before the versions were.
let page = 0;

export const versionVerbs = {
  versions: (id) => once(() => openVersions(id)),
  version(id) {
    Object.assign(state.library, { view: 'version', version: id, said: null });
    follow('lib:back');
  },
  // One level up: from a version, or from what was said of one, to the list, and from the list to the build.
  back() {
    const lib = state.library,
      { view, version, id } = lib;
    Object.assign(lib, { view: view === 'versions' ? 'build' : 'versions', notice: null, said: null });
    if (view === 'versions') state.page = page;
    follow(view === 'versions' ? `lib:versions:${id}` : `lib:version:${version}`);
    readVersions();
  },
  keep: () => once(saveVersion),
  revert: (id) => once(() => restoreVersion(id)),
  variant: (id) => once(() => openAsCopy(id)),
};

async function openVersions(id) {
  if (id === PLATE) await onPlate();
  if (!about(id).project) return tell(reasonText(keeper.reachable ? 'nothing' : 'unavailable'));
  const lib = state.library;
  if (state.modal !== 'projects') show('builds');
  page = state.page;
  state.page = 0;
  Object.assign(lib, { view: 'versions', id, versions: null, unread: null, version: null, said: null });
  follow('lib:back');
  hud.dirty = true;
  await readVersions();
}
// Reads the versions again, where they are on screen.
let reading = 0;
export async function readVersions() {
  const lib = state.library,
    { view, id } = lib;
  if (view !== 'versions' && view !== 'version') return;
  const turn = ++reading,
    { project } = about(id);
  let news;
  try {
    news = { versions: project ? await keeper.versions(project) : [], unread: null };
  } catch (err) {
    news = { unread: err.code };
  }
  if (turn !== reading || lib.id !== id) return;
  Object.assign(lib, news);
  // One that is looked at can have made place for newer ones.
  if (lib.view === 'version' && !lib.versions?.some((version) => version.id === lib.version)) lib.view = 'versions';
  hud.dirty = true;
}
// Why something was not done with a version. The way back is to the versions.
function refuseVersion(err) {
  const { view, id } = state.library,
    names = { unsaved: model.name, gone: 'This version' };
  refuse(err, id ?? PLATE, names[err.code] ?? about(id ?? PLATE).name);
  if (state.library.notice && (view === 'versions' || view === 'version')) state.library.notice.to = 'versions';
}

async function saveVersion() {
  const { build } = model;
  if (!keeper.reachable) return tell(reasonText('unavailable'));
  const typed = await askFields('Save a Version', [
    { name: 'label', label: 'Name, If You Like', value: '', wide: true, maxLength: 60 },
  ]);
  if (!typed) return;
  if (model.build !== build) return tell('The build on the plate has changed, so no version was saved.');
  try {
    await onPlate();
    const { label } = await during('Saving a version...', keeper.saveVersion(typed.label));
    keepForGood();
    pictureSoon();
    tell(label === null ? 'Version saved' : `Version saved as ${displayName(label)}`);
  } catch (err) {
    refuseVersion(err);
  }
  readVersions();
}
async function restoreVersion(id) {
  const wish = expect(`version:${id}`);
  if (!wish) return;
  const { time } = state.library.versions.find((version) => version.id === id);
  try {
    const restored = await during('Restoring...', keeper.restoreVersion(id, { wanted: wish.wanted }));
    if (restored) showRestored(restored, time);
  } catch (err) {
    if (wish.wanted()) refuseVersion(err);
  } finally {
    wish.done();
  }
}
// A version has come on the plate.
export function showRestored({ name }, time) {
  pictureSoon();
  state.modal = null;
  putDown();
  // What is hidden now may not have been there then, or the other way round.
  state.visOff = new Set();
  applyHidden();
  world.home();
  toastOpened(`${displayName(name)} is as it was ${momentText(time, Date.now())}`, 'undo');
}
async function openAsCopy(id) {
  const wish = expect(`copy:${id}`);
  if (!wish) return;
  try {
    const opened = await during('Opening...', keeper.openVersion(id, { wanted: wish.wanted }));
    if (opened) showOpened(opened);
  } catch (err) {
    if (wish.wanted()) refuseVersion(err);
  } finally {
    wish.done();
  }
}
