// A build as a link: making one, and opening one that somebody sent. The build is in the part of the address behind the #,
// which a browser keeps to itself, so nothing is sent anywhere. What a link means is worked out in ../links.js, how it is
// spelled in ../share.js, and every build that is opened goes through the keeper. In state.library, beside what builds.js
// has there:
//   share   the link that is on screen, or null: { id, name, state, pieces, url, copied, canSend, canSendFile }, `state` being
//           'making', 'ready', 'large' or 'unsupported', and `copied` whether the clipboard took it, once it has answered
import { askFields } from '../commands.js';
import { isEmpty } from '../keep.js';
import { linkTo, opened, refusalOf, sameBuild } from '../links.js';
import { ShareError, decodeShare, readShare } from '../share.js';
import { displayName, fileName } from '../shelf.js';
import { model, state, hud, world } from './stage.js';
import { keeper, talks } from './persist.js';
import { toast, toastOpened } from './feedback.js';
import { applyHidden } from './visibility.js';
import { closeWheel } from './wheel-actions.js';
import { copyTheOldWay } from './interchange.js';
import { download } from './files.js';
import { about, follow, once, openNew, refuse, show, tell } from './builds.js';
import { plural } from '../hud/theme.js';

const PLATE = 'plate';
export const NOTHING = 'There is nothing here to share yet.';
export const sharingState = () => ({ share: null });
export const shareVerbs = {
  share: (id) => once(() => share(id)),
  // Not one of the changes that wait for each other: a clipboard may never answer.
  copylink: () => copyAgain(),
  showlink: () => showLink(state.library.share.url),
  sendlink: () => sendLink(),
  sendfile: () => sendFile(),
  openlink: () => once(openAsked),
};

// --- Making one ---

// A build as its file has it. The one on the plate is taken as it is now, saved or not.
export async function docOf(id) {
  const { project } = about(id);
  if (project === keeper.project) return model.serialize();
  const { doc, name } = await keeper.read(project);
  return { ...doc, name };
}
export const linkOf = (doc) => linkTo(doc, location.href);

async function share(id) {
  if (id === PLATE && isEmpty(model.serialize())) return tell(NOTHING);
  if (state.modal !== 'projects') show('builds');
  const lib = state.library,
    { project, name } = about(id),
    mine = { id, name, state: 'making', pieces: null };
  Object.assign(lib, { view: 'share', id, share: mine, notice: null, said: null });
  follow('lib:back');
  hud.dirty = true;
  const making = docOf(id).then((doc) => {
    mine.pieces = doc.bricks.length;
    mine.file = new File([JSON.stringify(doc, null, 2)], fileName(doc.name) + '.bricklab', {
      type: 'application/json',
    });
    return linkOf(doc);
  });
  // The clipboard is asked within the press, since some browsers do not let a page copy a moment later.
  const copying = copyWhenMade(making);
  try {
    const { url } = await making;
    Object.assign(mine, { url, state: url ? 'ready' : 'large' });
  } catch (err) {
    if (!(err instanceof ShareError)) {
      if (lib.share === mine && lib.view === 'share') refuse(err, project, name);
      return;
    }
    mine.state = 'unsupported';
  }
  mine.canSend = !!mine.url && !!navigator.share;
  mine.canSendFile = !!navigator.canShare?.({ files: [mine.file] });
  hud.dirty = true;
  // Nothing waits for this: the browser may be asking the person first.
  copying.then((copied) => {
    mine.copied = copied;
    hud.dirty = true;
  });
}
// Copies a link that is still being made, and answers whether the browser let it. Where there turns out to be none, what
// is on the clipboard stays there.
async function copyWhenMade(making) {
  const url = making.then((made) => made.url ?? Promise.reject(new Error('There is no link.')));
  try {
    const text = url.then((url) => new Blob([url], { type: 'text/plain' }));
    text.catch(() => {});
    await navigator.clipboard.write([new ClipboardItem({ 'text/plain': text })]);
    return true;
  } catch {
    return url.then(copy, () => false);
  }
}
async function copy(url) {
  try {
    await navigator.clipboard.writeText(url);
    return true;
  } catch {
    return copyTheOldWay(url);
  }
}
async function copyAgain() {
  const { share } = state.library;
  state.library.said = null;
  share.copied = await copy(share.url);
  if (share.copied) tell('Link copied');
  else await showLink(share.url);
  hud.dirty = true;
}
// The link in a box, picked out whole, for a hand to copy.
const showLink = (url) =>
  askFields('Copy This Link', [{ name: 'link', label: 'Link', value: url, wide: true }], undefined, 'Done');

// Hands something to the browser's own sheet, and answers whether that took it. Closing the sheet is an answer too, and so
// is a second press while the sheet is up.
async function send(what) {
  try {
    await navigator.share(what);
    return true;
  } catch (err) {
    return err.name === 'AbortError' || err.name === 'InvalidStateError';
  }
}
async function sendLink() {
  const { name, url } = state.library.share;
  if (!(await send({ title: displayName(name), url }))) tell('This browser did not send the link. Copy it instead.');
}
async function sendFile() {
  const { file } = state.library.share;
  if (await send({ files: [file] })) return;
  download(file, file.name);
  tell('This browser did not send the file, so it was downloaded.');
}

// --- Opening one ---

// Opens the build in the address, if there is one, now and whenever a link is pasted into the open studio.
export function openSharedLink() {
  window.addEventListener('hashchange', look);
  look();
}
// The link in the address: the text of a build, '' where that was cut off, or null.
const inAddress = () => (location.hash === '#b=' ? '' : readShare(location.hash));
// Takes a link out of the address, so that a reload does not open it again. Another one may have come meanwhile.
function forget(text) {
  if (inAddress() === text) history.replaceState(history.state, '', location.pathname + location.search);
}
// The last link wins: one that is still on its way when the next one comes is not opened.
let turn = 0;
async function look() {
  const text = inAddress();
  if (text === null) return;
  const mine = ++turn,
    wanted = () => mine === turn;
  try {
    await openLink(text, wanted);
  } catch (err) {
    console.warn('[Bricklab] A link could not be opened', err);
    if (wanted()) refuseLink(text, { text: 'This link could not be opened.' });
  }
}
async function openLink(text, wanted) {
  let doc, refused;
  try {
    doc = await decodeShare(text);
    refused = refusalOf(doc, { gravity: model.gravity });
  } catch (err) {
    if (!(err instanceof ShareError)) throw err;
    refused = { text: err.message, newer: err.newer };
  }
  // Whether there is a library is known two seconds after the start at the latest.
  // And a form that is open is about the build on the plate, so that stays until the form is done.
  while (keeper.state === 'opening' || document.querySelector('dialog[open]'))
    await new Promise((resolve) => setTimeout(resolve, 50));
  if (!wanted()) return;
  if (refused) return refuseLink(text, refused);
  const plate = model.serialize();
  if (sameBuild(doc, plate, { gravity: model.gravity })) {
    forget(text);
    state.modal = null;
    return toast('This build is already open.');
  }
  if (keeper.reachable || isEmpty(plate)) return take(text, doc, wanted);
  asked = { text, doc, wanted };
  const { name, bricks } = doc;
  notify(
    `This link holds a build, "${displayName(String(name || 'Untitled Build').slice(0, 60))}", ${plural(bricks.length, 'piece')}. This window cannot keep a library, so opening it takes the place of the build on the plate. Undo brings yours back.`,
    [
      ['lib:back', 'Not Now'],
      ['lib:openlink', 'Open It'],
    ],
  );
}
// The link that waits for an answer.
let asked = null;
async function openAsked() {
  const { text, doc, wanted } = asked;
  await take(text, doc, wanted);
}
async function take(text, doc, wanted) {
  const over = !isEmpty(model.serialize());
  if (!(await openNew(doc, { label: 'Open link', wanted }))) return;
  forget(text);
  // The sender's own link has the ids of the sender's build, so what is hidden there would be missing here.
  state.visOff = new Set();
  applyHidden();
  // What the library has to say at the start of a visit stays on screen.
  if (!talks()) toastOpened(opened(model.name, { kept: keeper.project !== null, over: over && !keeper.reachable }));
}
// Says once why a link is not opened. It leaves the address with the notice, except one that an update would open.
function refuseLink(text, { text: why, newer }) {
  const offline = newer && !navigator.onLine;
  notify(offline ? `${why} Go online and reload.` : why, [['lib:back', 'OK']], newer ? null : () => forget(text));
}
// A notice over the plate, and not over My builds: when it goes, the plate is there. `seen` is called when it does.
function notify(text, buttons, seen = null) {
  closeWheel();
  world.preview(null);
  // What was said of the plate would lie over the words. What the library has to say stays.
  if (!talks()) state.toast = null;
  state.modal = 'projects';
  Object.assign(state.library, { view: 'notice', id: null, said: null });
  state.library.notice = { title: 'Shared Link', text, buttons, seen, alone: true };
  follow(buttons[0][0]);
  hud.dirty = true;
}
