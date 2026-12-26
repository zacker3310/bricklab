// Getting the renderer up: what the splash says meanwhile, which renderer to use and why, what happens when WebGPU fails
// in mid-session, and the message that stays on the splash when 3D cannot start at all.
import { LIMIT } from '../model.js';
import { StudioUI } from '../studio-ui.js';
import { model, state, canvas, hud, world } from './stage.js';

const RENDERER = 'bricklab.renderer.v1',
  LOST = 'bricklab.webgpu-lost';
// Found or decided while the entry boots, so they have no value until updateSplash() and chooseRenderer() run. They are
// exported as the other late bindings are, though so far only this module reads them, and `fallback` below likewise.
export let splash, splashText, askedRenderer;
export function updateSplash() {
  // The splash in index.html covers the download of the scripts; once this module runs they're here, and the renderer is next.
  splash = document.getElementById('splash');
  splashText = splash?.querySelector('p');
  if (splashText) splashText.textContent = 'Warming up the renderer…';
  splashGone = !splash;
}
// The studio UI is drawn by the 3D renderer, so a failure to start it is reported on the splash, which stays up.
function showFatal(message) {
  splash?.classList.add('error');
  if (splashText) splashText.textContent = message;
}
// Fades the splash once the first frame with both the build and the studio UI is on screen.
export let splashGone;
export function hideSplash() {
  splashGone = true;
  splash.classList.add('done');
  const remove = () => splash.remove();
  splash.addEventListener('transitionend', remove, { once: true });
  setTimeout(remove, 800);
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
// loss in a session reopens on WebGPU and only a second one switches. Each reload's pagehide autosaves the build.
let switching = false;
function onRendererFailure(info) {
  if (askedRenderer || switching) return;
  switching = true;
  if (info.lost) {
    let seen = false;
    try {
      seen = sessionStorage.getItem(LOST) === '1';
      sessionStorage.setItem(LOST, '1');
    } catch {}
    if (!seen) {
      console.warn('[Bricklab] WebGPU device lost, reopening', info);
      location.reload();
      return;
    }
  }
  console.warn('[Bricklab] WebGPU failed on this device, reopening with WebGL 2', info);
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
export async function startRenderer() {
  try {
    await world.init(document.querySelector('#world'), canvas, model, {
      webgl: askedRenderer ? askedRenderer === 'webgl' : !!fallback,
      onFailure: onRendererFailure,
    });
    state.backend = world.backend;
    if (fallback && !askedRenderer)
      state.rendererNote = `WebGPU failed here${fallback.reason ? ` (${fallback.reason})` : ''}, so it uses WebGL 2 until the browser updates.`;
    world.ui = new StudioUI(world.geometries, () => world.shine());
    world.ui.resize(innerWidth, innerHeight);
    hud.dirty = true;
    console.info('[Bricklab] Ready', { backend: world.backend, pieces: model.bricks.length, capacity: LIMIT });
    if (fallback?.notice && !askedRenderer) {
      state.toast = 'WebGPU had trouble on this device, so the studio is using WebGL.';
      state.toastUntil = performance.now() + 6000;
      try {
        localStorage.setItem(RENDERER, JSON.stringify({ ...fallback, notice: false }));
      } catch {}
    }
  } catch (err) {
    console.error('[Bricklab] Renderer initialization failed', err);
    showFatal('3D could not start. Enable WebGL 2, then reload.');
    throw err;
  }
}
