// Getting the renderer up: what the splash says meanwhile, which renderer to use and why, what happens when the graphics
// fail in mid-session, and the message that stays on the splash when 3D cannot start at all. A module that never comes is
// told by the script in index.html, since it can be this one.
import { LIMIT } from '../model.js';
import { StudioUI } from '../studio-ui.js';
import { hashOf, isEmpty } from '../keep.js';
import { closeForms } from '../commands.js';
import { model, state, canvas, hud, world } from './stage.js';
import { arrived, autosave, flush } from './persist.js';
import { download, safeName } from './files.js';

const RENDERER = 'bricklab.renderer.v1',
  LOST = 'bricklab.webgpu-lost',
  LOST_GL = 'bricklab.webgl-lost',
  SAVED = 'bricklab.project.v1',
  // How long a lost context is waited for before the studio opens again without it, in milliseconds.
  RETURN = 6000;
// Found or decided while the entry boots, so they have no value until updateSplash() and chooseRenderer() run. They are
// exported as the other late bindings are, though so far only this module reads them, and `fallback` below likewise.
export let splash, splashText, askedRenderer;
// The splash again, for when the screen has gone.
let cover;
export function updateSplash() {
  // The splash in index.html covers the download of the scripts; once this module runs they're here, and the renderer is next.
  splash = document.getElementById('splash');
  splashText = splash?.querySelector('p');
  if (splash && !splash.querySelector('button')) addButton();
  if (splashText) splashText.textContent = 'Warming up the renderer…';
  cover = splash?.cloneNode(true);
  // The page may have offered it already, for a start that took long.
  cover?.querySelector('button').setAttribute('hidden', '');
  splashGone = !splash;
}
// The page can be the one of 0.12.53 or before, out of the service worker's cache, when the network went as it was asked
// for. Its splash has no button and no look for one.
function addButton() {
  const ways = document.createElement('div'),
    again = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Try Again', hidden: true }),
    look = document.createElement('style');
  ways.className = 'ways';
  again.addEventListener('click', () => location.reload());
  look.textContent =
    '#splash .ways{display:flex;flex-wrap:wrap;justify-content:center;gap:10px}' +
    '#splash button{min-height:44px;padding:0 20px;border-radius:10px;border:0;background:#f4c747;color:#17202a;font:600 14px sans-serif}' +
    '#splash button[hidden]{display:none}@media (max-height:360px){#splash{gap:12px}#splash.error .stack{display:none}}';
  ways.append(again);
  splash.append(look, ways);
}
// The studio UI is drawn by the 3D renderer, so a failure to start it is reported on the splash, which stays up.
function showFatal(message) {
  // Unless the screen has gone meanwhile, which has its own words and way back.
  if (splash && splash === cover) return;
  splash?.classList.add('error');
  if (splashText) splashText.textContent = message;
  splash?.querySelector('button')?.removeAttribute('hidden');
}
// Fades the splash once the first frame with both the build and the studio UI is on screen.
export let splashGone;
export function hideSplash() {
  splashGone = true;
  // The one that goes, since another takes its place when the screen is lost.
  const gone = splash,
    remove = () => gone.remove();
  gone.classList.add('done');
  gone.addEventListener('transitionend', remove, { once: true });
  setTimeout(remove, 800);
}
// The words of the studio are measured and printed once, so the font has to be there first. One that does not come is not
// waited for longer than this, in milliseconds, and the system's own is used.
const FONT_WAIT = 1500;
export function fontReady() {
  const loaded = document.fonts?.load('600 14px Geist').catch(() => {});
  return Promise.race([loaded, new Promise((done) => setTimeout(done, FONT_WAIT))]);
}
export let fallback = null;
export function chooseRenderer() {
  // The renderer is WebGPU unless WebGPU has already failed in this browser: some phone GPUs reject pipelines desktop GPUs
  // accept, leaving the studio see-through and the build blank. Then it's WebGL 2 until the browser updates (its user agent
  // changes), when WebGPU gets another try. ?renderer=webgl or ?renderer=webgpu picks one for this visit and never switches.
  askedRenderer = new URLSearchParams(location.search).get('renderer');
  try {
    fallback = JSON.parse(localStorage.getItem(RENDERER) || 'null');
  } catch {}
  if (fallback?.agent !== navigator.userAgent) fallback = null;
}
// An uncaptured WebGPU error switches at once. A lost device can be passing (a GPU reset, sleep and wake), so the first
// loss in a session reopens on WebGPU and only a second one switches. On WebGL 2 there is nothing to switch to: the second
// loss waits for somebody who asks.
let switching = false;
function onRendererFailure(info) {
  if (switching) return;
  const onGL = world.renderer.backend.isWebGLBackend;
  if (!onGL && askedRenderer) return;
  switching = true;
  if (onGL) {
    console.warn('[Bricklab] The WebGL context was lost', info.message);
    onScreenGone({ back: contextBack(), again: () => lostBefore(LOST_GL) });
  } else if (info.lost && !lostBefore(LOST)) {
    console.warn('[Bricklab] WebGPU device lost, reopening', info);
    onScreenGone();
  } else {
    console.warn('[Bricklab] WebGPU failed on this device, reopening with WebGL 2', info);
    onScreenGone({ go: () => useWebGL(info) });
  }
}
function useWebGL(info) {
  const reason = String(info.message || info.reason || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 160);
  // If the choice can't be remembered, the address carries it instead.
  try {
    localStorage.setItem(
      RENDERER,
      JSON.stringify({
        agent: navigator.userAgent,
        reason: (info.lost ? 'device lost twice: ' : '') + reason,
        notice: true,
      }),
    );
    location.reload();
  } catch {
    const url = new URL(location.href);
    url.searchParams.set('renderer', 'webgl');
    location.replace(url);
  }
}
// Whether this kind of loss was in this tab before, which it was from now on. Where session storage is refused the entry of
// the browser's history remembers it.
function lostBefore(key) {
  try {
    const seen = sessionStorage.getItem(key) === '1';
    sessionStorage.setItem(key, '1');
    return seen;
  } catch {
    const seen = !!history.state?.[key];
    history.replaceState({ ...history.state, [key]: true }, '');
    return seen;
  }
}
// How the build reads, to know it by when the studio has opened again.
const reads = () => hashOf(JSON.stringify(model.serialize()));
function reopen() {
  history.replaceState({ ...history.state, reopened: reads() }, '');
  location.reload();
}
// Until the browser gives a context again, or it has had the time for it. A tab that nobody sees may get none.
async function contextBack() {
  await Promise.race([
    new Promise((resolve) =>
      document.querySelector('#world').addEventListener('webglcontextrestored', resolve, { once: true }),
    ),
    new Promise((resolve) => setTimeout(resolve, RETURN)),
  ]);
  if (document.hidden)
    await new Promise((resolve) => document.addEventListener('visibilitychange', resolve, { once: true }));
}
// What the graphics card held is gone, and Three.js does not make all of it anew, so the studio opens again with `go`, once
// `back` has settled. Where `again` says that it did so before, it waits until somebody asks for it. A build that nothing
// could save is never left by itself.
async function onScreenGone({ go = reopen, back = null, again = () => false } = {}) {
  closeForms();
  coverUp('The graphics stopped. Saving your build…');
  // At the start the build may still be on its way to the plate.
  await arrived;
  autosave();
  // There is nothing to lose with an empty plate, but nobody says that it is saved.
  const bare = isEmpty(model.serialize()),
    saved = bare ? '' : ' Your build is saved.';
  if (!bare && !isSaved() && !(await flush()))
    return coverUp('The graphics stopped, and your build could not be saved here. Download it before you try again.', {
      go,
      ways: [['Download Project', downloadBuild]],
    });
  if (again()) return coverUp(`The graphics stopped again.${saved}`, { go });
  coverUp(`The graphics stopped.${saved} The studio is opening again.`);
  await back;
  go();
}
function isSaved() {
  try {
    return localStorage.getItem(SAVED) === JSON.stringify(model.serialize());
  } catch {
    return false;
  }
}
const downloadBuild = () =>
  download(
    new Blob([JSON.stringify(model.serialize(), null, 2)], { type: 'application/json' }),
    safeName() + '.bricklab',
  );
// Puts the splash back over a screen that has gone, with these words. With `go`, which opens the studio again, it has its
// button, beside those of `ways`: a build that is nowhere yet can be had there. Without it there is nothing to press yet.
function coverUp(message, { go = null, ways = [] } = {}) {
  if (splash !== cover) {
    if (splash.isConnected) splash.remove();
    // It is not for the first frame to take away, and no key reaches the build behind it.
    splashGone = true;
    window.addEventListener('keydown', (e) => e.stopImmediatePropagation(), true);
  }
  splash = cover;
  splash.classList.add('error');
  splash.querySelector('p').textContent = message;
  if (!splash.isConnected) document.body.prepend(splash);
  if (!go) return onTop(splash);
  // What a dialog is about may end with a word, but it would keep every press from the buttons.
  for (const dialog of document.querySelectorAll('dialog[open]')) dialog.close();
  onTop(splash);
  const again = splash.querySelector('button');
  again.hidden = false;
  // With a build that is nowhere yet the first press only says what the second one costs.
  let sure = !ways.length;
  again.addEventListener('click', () => {
    if (sure) return go();
    sure = true;
    splash.querySelector('p').textContent =
      'Your build is not saved. Download it first, or press Try Again once more to go on without it.';
  });
  again.before(
    ...ways.map(([textContent, act]) => {
      const button = Object.assign(document.createElement('button'), { type: 'button', textContent });
      button.addEventListener('click', act);
      return button;
    }),
  );
  splash.querySelector('button').focus();
}
// Over a dialog as well, which nothing else on the page can be. A browser that has no popovers shows the dialog.
function onTop(el) {
  if (!el.showPopover || el.matches(':popover-open')) return;
  el.popover = 'manual';
  Object.assign(el.style, { width: '100%', height: '100%', margin: '0', border: '0', padding: '0' });
  el.showPopover();
}
export async function startRenderer() {
  try {
    await world.init(document.querySelector('#world'), canvas, model, {
      webgl: askedRenderer ? askedRenderer === 'webgl' : !!fallback,
      onFailure: onRendererFailure,
    });
    state.backend = world.backend;
    if (fallback && !askedRenderer)
      state.rendererNote = `WebGPU failed here${fallback.reason ? ` (${fallback.reason})` : ''}, so it uses WebGL 2 until the browser updates.`;
    world.ui = new StudioUI(
      world.geometries,
      () => world.shine(),
      (mesh) => world.forgetArrays(mesh),
    );
    world.ui.resize(innerWidth, innerHeight);
    hud.dirty = true;
    console.info('[Bricklab] Ready', { backend: world.backend, pieces: model.bricks.length, capacity: LIMIT });
    if (history.state?.reopened) {
      const { reopened, ...rest } = history.state;
      history.replaceState(rest, '');
      // A build that only the library has may still be on its way.
      await arrived;
      state.toast = `The graphics stopped for a moment, so the studio opened again. ${
        reopened === reads() ? 'Your build is as it was.' : 'Look over your build: its last edits may be missing.'
      }`;
      state.toastUntil = performance.now() + 6000;
    }
    if (fallback?.notice && !askedRenderer) {
      state.toast = 'WebGPU had trouble on this device, so the studio is using WebGL.';
      state.toastUntil = performance.now() + 6000;
      try {
        localStorage.setItem(RENDERER, JSON.stringify({ ...fallback, notice: false }));
      } catch {}
    }
  } catch (err) {
    console.error('[Bricklab] Renderer initialization failed', err);
    // With the renderer up it is something else: files of two versions, most likely, which opening again puts right.
    showFatal(
      world.renderer && !world.backend
        ? '3D could not start. Enable WebGL 2, then reload.'
        : 'The studio did not start.',
    );
    throw err;
  }
}
