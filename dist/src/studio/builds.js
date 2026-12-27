// My builds: what its controls do. The builds themselves are the keeper's (../keep.js), which does each thing whole or
// refuses it; this asks it, says what came of it, and puts down whatever was in hand of a build that has gone.
//
// state.library is what the dialog is drawn from (../hud/builds.js):
//   tab       'builds', 'new' or 'trash'
//   view      'grid', 'build' for the page of one build, 'versions' and 'version' (see versions.js), 'share' (see
//             sharing.js), or 'notice' for something to say or to ask
//   id        the build whose page it is. The one on the plate is always 'plate', whether it is a project yet or not.
//   builds, trash   as they were last read, or null
//   failed    why they could not be read, or null
//   notice    { text, buttons: [[action, label]], to }, `to` being the view it goes back to where that is not the grid.
//             One that did not come from My builds has `alone` and a title of its own, and nothing is behind it but the
//             plate. `seen` is called once when it goes.
//   said      { text, undo }: what just happened, in the row at the foot
//   pictures  the pictures of the cards on screen, by project: { key, image }, see pictures.js
//   project   the project on the plate, or null, and whether there is a library: `reachable`, `opening`, `tired`
import { starter } from '../model.js';
import { MARQUEE } from '../marquee.js';
import { askFields } from '../commands.js';
import { LibraryError } from '../library.js';
import { isEmpty } from '../keep.js';
import { reasonOf } from '../refusals.js';
import { buildName, displayName, fileName, reasonText } from '../shelf.js';
import { pageOf } from '../hud/builds.js';
import { model, session, state, hud, world } from './stage.js';
import { keeper, talks } from './persist.js';
import { toast, toastOpened } from './feedback.js';
import { carry, select, showSelection } from './selection.js';
import { applyHidden } from './visibility.js';
import { closeWheel, stopSticky } from './wheel-actions.js';
import { setAim } from './aim.js';
import { closeSteps } from './steps-view.js';
import { download, openMarquee } from './files.js';
import { focusOn } from './keyboard.js';
import { readVersions, versionVerbs, versionsState } from './versions.js';
import { shareVerbs, sharingState } from './sharing.js';
import { plural } from './transform.js';
import { resetView } from './view-actions.js';
import { duplicateBuild, lookAtPictures, pictureNow, sweepPictures } from './pictures.js';
import { plural as counted } from '../hud/theme.js';

const PLATE = 'plate',
  // How long deleted builds are kept, in milliseconds.
  KEPT_FOR = 30 * 24 * 60 * 60_000,
  // How long something may take before it is said to be under way.
  A_MOMENT = 400;

export const shelfState = () => ({
  tab: 'builds',
  view: 'grid',
  id: null,
  builds: null,
  trash: null,
  failed: null,
  notice: null,
  said: null,
  pictures: new Map(),
  ...versionsState(),
  ...sharingState(),
  get project() {
    return keeper.project;
  },
  get reachable() {
    return keeper.reachable;
  },
  get opening() {
    return keeper.state === 'opening';
  },
  // Whether the library can still be read but takes no more saves.
  get tired() {
    return keeper.state === 'unavailable' && keeper.reachable;
  },
});

// Does what a control or a command of My builds asks for, and answers whether the id was one of those.
export function libraryAction(id) {
  // Whatever is done next, by its button or past it, the notice has been read.
  const { notice } = state.library;
  if (notice?.seen && state.modal === 'projects') {
    notice.seen();
    notice.seen = null;
  }
  if (id === 'projects') show('builds');
  else if (id.startsWith('starter:')) openStarter(id.slice(8));
  else if (id.startsWith('marquee:')) openMarquee(MARQUEE.find((m) => m.id === id.slice(8)));
  else if (id.startsWith('lib:')) {
    const [verb, ...rest] = id.slice(4).split(':');
    (verbs[verb] ?? versionVerbs[verb] ?? shareVerbs[verb])(rest.join(':') || PLATE);
  } else return false;
  return true;
}
const verbs = {
  tab: (tab) => turnTo(tab),
  trash: () => show('trash'),
  new: () => openStarter('blank'),
  open: (id) => openBuild(id),
  more(id) {
    Object.assign(state.library, { view: 'build', id, said: null });
    follow('lib:back');
  },
  back() {
    const { view, id, notice } = state.library;
    if (notice?.to || view === 'versions' || view === 'version') return versionVerbs.back();
    if (view === 'share') {
      Object.assign(state.library, { view: 'build', share: null, said: null });
      return follow(`lib:share:${id}`);
    }
    Object.assign(state.library, { view: 'grid', notice: null });
    if (notice?.alone) return (state.modal = null);
    follow(view === 'build' ? `lib:more:${id}` : `lib:tab:${state.library.tab}`);
  },
  page(way) {
    state.library.said = null;
    const { page, pages } = pageOf(hud);
    state.page = Math.min(pages - 1, Math.max(0, page + (way === 'next' ? 1 : -1)));
    follow(`lib:page:${way}`);
  },
  rename: (id) => rename(id),
  duplicate: (id) => once(() => duplicate(id)),
  delete: (id) => once(() => remove(id)),
  undelete: () => once(undelete),
  restore: (id) => once(() => restore(id)),
  file: (id) => once(() => downloadBuild(id)),
  empty: (sure) => (sure === 'yes' ? once(emptyTrash) : askToEmpty()),
};

// --- The dialog ---

export function show(tab) {
  // The build on the plate has a card there too.
  pictureNow();
  state.modal = 'projects';
  closeWheel();
  world.preview(null);
  // What was said of the plate would lie over the builds. What the library has to say stays.
  if (!talks()) state.toast = null;
  turnTo(tab);
}
function turnTo(tab) {
  Object.assign(state.library, { tab, view: 'grid', id: null, notice: null, said: null });
  state.page = 0;
  refresh();
}
// Reads the builds and the trash again. What was read before stays on screen meanwhile.
let reading = 0;
export async function refresh() {
  const turn = ++reading,
    lib = state.library;
  let news;
  try {
    news = { ...(await keeper.shelf()), failed: null };
  } catch (err) {
    news = { failed: err.code };
  }
  if (turn !== reading) return;
  Object.assign(lib, news);
  // Another tab may have deleted the build whose page is open.
  const ofBuild = ['build', 'versions', 'version', 'share'].includes(lib.view);
  if (ofBuild && lib.id !== PLATE && !lib.failed && !lib.builds.some(({ id }) => id === lib.id)) lib.view = 'grid';
  else readVersions();
  // Another tab may have taken some of them anew.
  lookAtPictures();
}
// The keyboard's focus goes along when what it was on makes place for something else.
export const follow = (id) => hud.focus >= 0 && focusOn(id);
// Says what came of something: in the row at the foot of My builds, where it covers no control, or else as a message.
export function tell(text, undo = null) {
  if (state.modal !== 'projects') return toast(text, undo && 'undo');
  state.library.said = { text, undo };
  state.toast = null;
  hud.dirty = true;
}
function notify(text, buttons) {
  state.modal = 'projects';
  Object.assign(state.library, { view: 'notice', notice: { text, buttons }, said: null });
  follow(buttons[0][0]);
  hud.dirty = true;
}
const OK = ['lib:back', 'OK'];
// Why something was not done, and buttons for what there is to do about it.
export function refuse(err, id, name) {
  if (!(err instanceof LibraryError)) throw err;
  const text = reasonText(err.code, { name: displayName(name), reason: reasonOf(err) }),
    ways = {
      unsaved: [['lib:file', 'Download File']],
      full: [['lib:trash', 'Open the Trash']],
      refused: [
        [`lib:file:${id}`, 'Download File'],
        [`lib:delete:${id}`, 'Delete'],
      ],
    };
  ways.newer = ways.refused;
  if (state.modal === 'projects' || ways[err.code]) notify(text, [...(ways[err.code] ?? []), OK]);
  else toast(text);
  refresh();
}
// Waits for something, and says so where that takes longer than a moment.
export async function during(text, work) {
  const timer = setTimeout(() => tell(text), A_MOMENT);
  try {
    return await work;
  } finally {
    clearTimeout(timer);
    if (state.library.said?.text === text) state.library.said = null;
    if (state.toast === text) state.toast = null;
    hud.dirty = true;
  }
}
// A second press while something is being changed is the same press, by a hand that did not wait.
let busy = false;
export async function once(work) {
  if (busy) return;
  busy = true;
  try {
    await work();
  } finally {
    busy = false;
  }
}

// --- What can be done with a build ---

// The project behind a card, or null for a plate that is none yet, and the name it goes by.
export function about(id) {
  if (id === PLATE || id === keeper.project) return { project: keeper.project, name: model.name };
  const { builds, trash } = state.library,
    name = [...(builds ?? []), ...(trash ?? [])].find((build) => build.id === id)?.name;
  return { project: id, name: name ?? 'This build' };
}
// A build has come on the plate or gone from it, so nothing of the old one stays in hand, picked out or measured.
export function putDown() {
  setAim(null);
  carry(null);
  session.heightOffset = 0;
  closeWheel();
  closeSteps();
  resetView();
  state.measure = [];
  select(null);
}
export function arrive() {
  state.modal = null;
  putDown();
  world.home();
}
// What is on its way to the plate. Closing My builds takes the wish back, and so does choosing something else.
let coming = null;
export function expect(id) {
  if (coming?.id === id) return null;
  const mine = (coming = { id }),
    dialog = state.modal;
  return { wanted: () => coming === mine && state.modal === dialog, done: () => coming === mine && (coming = null) };
}
export function showOpened({ name, pieces, already }) {
  arrive();
  if (already) return;
  // A copy has the ids of the build it was made of, so what is hidden there would be missing here.
  state.visOff = new Set();
  applyHidden();
  toastOpened(`Opened ${displayName(name)}. ${plural(pieces)}.`);
}
async function openBuild(id) {
  const { project, name } = about(id);
  if (id === PLATE || project === keeper.project) {
    coming = null;
    state.modal = null;
    return;
  }
  const wish = expect(project);
  if (!wish) return;
  const { wanted, done } = wish;
  try {
    const opened = await during(`Opening ${displayName(name)}...`, keeper.openProject(project, { wanted }));
    if (opened) showOpened(opened);
  } catch (err) {
    if (wanted()) refuse(err, project, err.code === 'unsaved' ? model.name : name);
  } finally {
    done();
  }
}
// Opens a document as a build of its own, and answers whether it is open. What the document itself is refused for is the
// caller's to say.
export async function openNew(doc, options) {
  const { name } = model;
  try {
    if (!(await during('Opening...', keeper.openNew(doc, options)))) return false;
  } catch (err) {
    refuse(err, PLATE, name);
    return false;
  }
  arrive();
  return true;
}
// There is nothing on an empty plate yet for any other tool. The View panel stays, but the groups of nothing would stand in
// front of the catalog.
function buildInHand() {
  state.tool = 'build';
  if (hud.mode === 'desktop') state.sheet = false;
  stopSticky();
  showSelection();
}
async function openStarter(kind) {
  const wish = expect(`starter:${kind}`);
  if (!wish) return;
  try {
    if (await openNew(starter(kind), { wanted: wish.wanted })) {
      if (kind === 'blank') buildInHand();
      toast(kind === 'blank' ? 'A fresh plate. What will you build?' : 'Ready for your own twist.');
    }
  } finally {
    wish.done();
  }
}
async function rename(id) {
  const { project, name } = about(id),
    { build } = model,
    typed = await askFields(
      'Rename Build',
      [{ name: 'name', label: 'Name', value: name, wide: true, maxLength: 60 }],
      (values) => (buildName(values.name) ? null : 'Give the build a name'),
    );
  if (!typed) return;
  // A build that is no project yet has no id to find it by.
  if (project === null && model.build !== build)
    return tell('The build on the plate has changed, so nothing was renamed.');
  try {
    const called = await keeper.rename(project, typed.name);
    tell(`Renamed to ${displayName(called)}`);
  } catch (err) {
    refuse(err, project, name);
  }
  refresh();
}
// The project on the plate. A build that was only just begun is saved first, so that it has one.
export async function onPlate() {
  if (keeper.project === null && keeper.reachable && !isEmpty(model.serialize())) await keeper.flush();
  return keeper.project;
}
async function duplicate(id) {
  if (id === PLATE) await onPlate();
  const { project, name } = about(id);
  if (!project) return tell(reasonText(keeper.reachable ? 'nothing' : 'unavailable'));
  try {
    const copy = await during('Duplicating...', duplicateBuild(project));
    keepForGood();
    toGrid('builds');
    tell(`Duplicated as ${displayName(copy.name)}`);
  } catch (err) {
    refuse(err, project, name);
  }
  refresh();
}
// The build that was deleted last, and the revision of the plate right after, where it was the one on it.
let deleted = null;
async function remove(id) {
  if (id === PLATE) await onPlate();
  const { project, name } = about(id);
  if (!project) return tell(reasonText(keeper.reachable ? 'nothing' : 'unavailable'));
  try {
    // Whether it was the one on the plate to the end: Undo may have taken it off meanwhile.
    const here = await during('Deleting...', keeper.remove(project));
    if (here) putDown();
    deleted = { project, name, revision: here ? model.revision : null };
    toGrid(state.library.tab);
    tell(`Deleted ${displayName(name)}`, 'lib:undelete');
    follow('lib:undelete');
  } catch (err) {
    refuse(err, project, name);
  }
  refresh();
}
async function undelete() {
  const { project, name, revision } = deleted;
  // Nothing was done on the empty plate since, so the build goes back there.
  if (revision !== model.revision) return restore(project, name);
  model.undo();
  putDown();
  tell(`Restored ${displayName(name)}`);
  refresh();
}
async function restore(project, name = about(project).name) {
  try {
    await during('Restoring...', keeper.restore(project));
    tell(`Restored ${displayName(name)}`);
  } catch (err) {
    refuse(err, project, name);
  }
  refresh();
}
async function downloadBuild(id) {
  const { project, name } = about(id);
  try {
    const doc = project === keeper.project ? model.serialize() : { ...(await keeper.read(project)).doc, name };
    download(new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' }), fileName(name) + '.bricklab');
    tell('Project downloaded');
  } catch (err) {
    refuse(err, project, name);
  }
}
// Only what the question was about is forgotten: another tab may have deleted something since.
let emptied = 0;
function askToEmpty() {
  const { trash } = state.library;
  if (!trash?.length) return;
  emptied = trash[0].deleted + 1;
  notify(`Delete ${counted(trash.length, 'build')} for good? This cannot be undone.`, [
    ['lib:empty:yes', 'Delete for Good'],
    ['lib:back', 'Keep Them'],
  ]);
}
async function emptyTrash() {
  toGrid('trash');
  try {
    const count = await during('Emptying the trash...', keeper.emptyTrash(emptied));
    tell(`${counted(count, 'build')} deleted for good`);
    sweepPictures();
  } catch (err) {
    refuse(err, null, 'This build');
  }
  refresh();
}
function toGrid(tab) {
  if (state.library.tab !== tab) state.page = 0;
  Object.assign(state.library, { tab, view: 'grid', notice: null });
  hud.dirty = true;
}
// A browser may clear what it thinks nobody will miss. Once somebody has kept a build on purpose it is asked not to.
let askedToKeep = false;
export function keepForGood() {
  if (askedToKeep) return;
  askedToKeep = true;
  navigator.storage?.persist?.().catch(() => {});
}

// --- What happens by itself ---

// Coming back to this tab shows what another has done to the build on it, and once a visit, when there is time, the trash
// lets go of what has been in it for long enough.
export function tendBuilds() {
  window.addEventListener('focus', lookAgain);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && lookAgain());
  const idle = window.requestIdleCallback ?? ((work) => setTimeout(work, 1000));
  idle(async () => {
    await keeper.emptyTrash(Date.now() - KEPT_FOR).catch(() => {});
    // An older studio does not know of the pictures, so what it has thrown away is seen to here.
    sweepPictures();
  });
}
async function lookAgain() {
  // A piece on its way with the pointer belongs to the build as it is.
  const wanted = () => !state.drag && !session.start;
  if (!wanted()) return;
  try {
    const news = await keeper.lookAgain({ wanted });
    if (news) hud.dirty = true;
    if (news === 'updated') toast('Updated from another tab.');
    if (news === 'gone')
      toast('This build was deleted in another tab. It stays here, and is saved again when you build on it.');
  } catch (err) {
    console.warn('[Bricklab] The library could not be looked at again', err);
  }
  if (state.modal === 'projects') refresh();
}
