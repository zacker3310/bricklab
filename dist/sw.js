// Bricklab's service worker: it makes the studio installable and lets it open offline.
// Network first: online, every file comes from the server (through the HTTP cache), so the studio is always one
// consistent version and local edits show straight away. Each response also refreshes the offline copy. Offline, files
// come from that copy. Installing a new version precaches the whole studio, so it opens offline from the first visit
// after install. VERSION follows package.json and SHELL lists every file in dist/; tests/pwa.test.js checks both.
const VERSION = '0.12.60';
const CACHE = `bricklab-${VERSION}`;
const SHELL = [
  './',
  'builds/concorde.bricklab',
  'builds/concorde.jpg',
  'builds/blank.jpg',
  'builds/studio.jpg',
  'builds/tower.jpg',
  'index.html',
  'manifest.webmanifest',
  'fonts/OFL.txt',
  'fonts/geist.woff2',
  'icons/apple-touch-icon.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon.svg',
  'icons/maskable-512.png',
  'icons/maskable.svg',
  'src/alternatives.js',
  'src/bom.js',
  'src/booklet.js',
  'src/cad.js',
  'src/catalog.js',
  'src/check-worker.js',
  'src/check.js',
  'src/checker.js',
  'src/clear-order.js',
  'src/clip.js',
  'src/commands.js',
  'src/connect.js',
  'src/copies.js',
  'src/exchange.js',
  'src/finishes.js',
  'src/gltf.js',
  'src/hinge.js',
  'src/hud.js',
  'src/hud/builds.js',
  'src/hud/cameras.js',
  'src/hud/catalog.js',
  'src/hud/colours.js',
  'src/hud/desktop.js',
  'src/hud/dialogs.js',
  'src/hud/edit.js',
  'src/hud/exchange.js',
  'src/hud/fix.js',
  'src/hud/help.js',
  'src/hud/hinge.js',
  'src/hud/history.js',
  'src/hud/inside.js',
  'src/hud/panels.js',
  'src/hud/phone.js',
  'src/hud/piece-wheel.js',
  'src/hud/plate.js',
  'src/hud/primitives.js',
  'src/hud/safe-area.js',
  'src/hud/sharing.js',
  'src/hud/steps.js',
  'src/hud/symmetry.js',
  'src/hud/theme.js',
  'src/hud/versions.js',
  'src/hud/view.js',
  'src/instances.js',
  'src/instructions.js',
  'src/joints.js',
  'src/keep.js',
  'src/ldraw-worker.js',
  'src/ldraw.js',
  'src/library-idb.js',
  'src/library.js',
  'src/links.js',
  'src/main.js',
  'src/marquee.js',
  'src/model.js',
  'src/mould.js',
  'src/outline.js',
  'src/params.js',
  'src/parts.js',
  'src/pick-grid.js',
  'src/pictures-files.js',
  'src/pictures.js',
  'src/pose.js',
  'src/refusals.js',
  'src/repair.js',
  'src/scene.js',
  'src/see-through.js',
  'src/shape.js',
  'src/share.js',
  'src/shelf.js',
  'src/slice.js',
  'src/snap.js',
  'src/space.js',
  'src/step-plan.js',
  'src/steps.js',
  'src/studio-ui.js',
  'src/studio/actions.js',
  'src/studio/aim-keys.js',
  'src/studio/aim.js',
  'src/studio/boot.js',
  'src/studio/build-tool.js',
  'src/studio/builds.js',
  'src/studio/cameras.js',
  'src/studio/catalog-actions.js',
  'src/studio/changes.js',
  'src/studio/chosen.js',
  'src/studio/command-list.js',
  'src/studio/commit.js',
  'src/studio/design.js',
  'src/studio/diagnostics.js',
  'src/studio/drag.js',
  'src/studio/edit-actions.js',
  'src/studio/feedback.js',
  'src/studio/fields.js',
  'src/studio/files.js',
  'src/studio/fixes.js',
  'src/studio/hinge.js',
  'src/studio/history-bar.js',
  'src/studio/inside.js',
  'src/studio/interchange.js',
  'src/studio/keyboard.js',
  'src/studio/lasso.js',
  'src/studio/live.js',
  'src/studio/loop.js',
  'src/studio/persist.js',
  'src/studio/pictures.js',
  'src/studio/plate.js',
  'src/studio/pointer.js',
  'src/studio/press.js',
  'src/studio/print.js',
  'src/studio/selection.js',
  'src/studio/sharing.js',
  'src/studio/spots.js',
  'src/studio/stage.js',
  'src/studio/step-edit.js',
  'src/studio/steps-view.js',
  'src/studio/symmetry.js',
  'src/studio/transform.js',
  'src/studio/versions.js',
  'src/studio/view-actions.js',
  'src/studio/visibility.js',
  'src/studio/webmcp.js',
  'src/studio/wheel-actions.js',
  'src/studio/whole.js',
  'src/symmetry.js',
  'src/timeline.js',
  'src/tool-input.js',
  'src/turned.js',
  'src/view.js',
  'src/walk.js',
  'src/wheel.js',
  'vendor/BufferGeometryUtils.js',
  'vendor/OrbitControls.js',
  'vendor/RoundedBoxGeometry.js',
  'vendor/THREE-LICENSE.txt',
  'vendor/three.core.js',
  'vendor/three.webgpu.js'
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

// Older versions' copies go once this one is in charge.
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(key => key.startsWith('bricklab-') && key !== CACHE).map(key => caches.delete(key))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  event.respondWith(fromNetwork(event));
});

async function fromNetwork(event) {
  const request = event.request;
  try {
    const response = await fetch(request);
    if (response.ok && response.type === 'basic') {
      const copy = response.clone();
      event.waitUntil(caches.open(CACHE).then(cache => cache.put(request, copy)));
    }
    return response;
  } catch (err) {
    // Query strings such as ?renderer=webgl pick options, not files, so they don't change which copy answers.
    const cache = await caches.open(CACHE);
    const copy = await cache.match(request, {ignoreSearch: true})
      ?? (request.mode === 'navigate' ? await cache.match('./') : undefined);
    if (copy) return copy;
    throw err;
  }
}
