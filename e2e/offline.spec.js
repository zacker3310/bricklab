// The studio with no network. A first visit installs the service worker, which keeps a copy of the whole studio on the
// device; from then on the studio has to open, draw and hold your build with the network gone. The Concorde ships as a
// file beside the studio, so it has to open offline as well.
//
// With no network the worker looks an address up in its copy in two ways, and each has a test that the other cannot
// pass for it: it ignores a query string, so options in the address do not change which file answers, and it answers
// any other address that is opened as a page with the studio itself. Online, every file the worker fetches replaces
// its copy, which the last test checks with a file that changes on the server between two visits.
//
// No console error is allowed here. Offline, the worker is refused every request and answers each from its copy, and
// none of that reaches the page; an error on the page means the studio asked for a file that was not on the device.
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test as base, expect, shape, COLOR } from './support/studio.js';
import { fragment } from './support/links.js';

const DIST = fileURLToPath(new URL('../dist', import.meta.url));
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.bricklab': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
};

const test = base.extend({
  // The studio on a server of its own, where a file can be replaced between two visits as a deploy would replace it.
  // The shared server cannot do that: it serves dist/ as it is on disk, to every test at once. Like the shared one,
  // this server lets the browser keep nothing, so each visit asks it again.
  ownServer: async ({}, use) => {
    const replaced = new Map();
    const server = createServer(async (request, response) => {
      const path = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
      try {
        if (path.includes('..')) throw new Error('outside the studio');
        const file = join(DIST, path.endsWith('/') ? `${path}index.html` : path);
        const body = replaced.get(path) ?? (await readFile(file));
        const type = TYPES[extname(path)] || TYPES['.html'];
        response.writeHead(200, { 'content-type': type, 'cache-control': 'no-store' }).end(body);
      } catch {
        response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('Not found');
      }
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    await use({
      url: `http://127.0.0.1:${server.address().port}/`,
      replace: (path, body) => replaced.set(path, body),
    });
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  },
});

// Everywhere else the service worker is blocked; here it is what is being tested.
test.use({ serviceWorkers: 'allow' });

const concorde = JSON.parse(readFileSync(join(DIST, 'builds/concorde.bricklab'), 'utf8'));
// The Concorde as a later deploy might ship it: renamed, and one piece lighter.
const newerConcorde = { ...concorde, name: 'Concorde, second issue', bricks: concorde.bricks.slice(0, -1) };
const CONCORDE = '/builds/concorde.bricklab';
const REFUSED = 'net::ERR_INTERNET_DISCONNECTED';
const RENDERER = 'bricklab.renderer.v1';
// A file of the studio that any server hands over as something a browser shows. A deployed one gives a build file as a
// download, which never becomes a page.
const SCRIPT = '/src/model.js';

// The path of a file of the studio. The studio is at the root of the test server, and at /studio/ where it is deployed.
const pathOf = (studio, file) => new URL(`.${file}`, studio.page.url()).pathname;

// Waits until the studio's service worker is in charge of the page. The worker takes charge only after it has
// installed, and installing is what copies every file of the studio onto the device.
async function inCharge(studio) {
  await expect
    .poll(() => studio.page.evaluate(() => navigator.serviceWorker.controller?.state), {
      message: 'the service worker to take charge of the page',
    })
    .toBe('activated');
}

// Visits the studio online and waits until its service worker has the whole studio on the device.
async function firstVisit(studio) {
  await studio.open();
  await inCharge(studio);
}

// The list, still growing, of what the service worker asks the network for and how it is refused. The worker tries the
// network first for every file, so with the network cut these refusals are the proof that the worker was cut off as
// well, and that what answered was its copy on the device.
function refusals(context) {
  const refused = [];
  context.on('requestfailed', (request) => {
    if (request.serviceWorker()) refused.push(`${new URL(request.url()).pathname} ${request.failure()?.errorText}`);
  });
  return refused;
}

// Cuts the network and opens the studio again: at `address`, or where it already is. Returns what the worker was
// refused from then on (see refusals).
async function reopenOffline(studio, context, address = null) {
  const refused = refusals(context);
  await context.setOffline(true);
  const response = await (address ? studio.page.goto(address) : studio.page.reload());
  expect(response.status(), 'the status the page opened with').toBe(200);
  expect(response.fromServiceWorker(), 'the page was answered by the service worker').toBe(true);
  await studio.ready();
  for (const path of [new URL(studio.page.url()).pathname, pathOf(studio, '/src/main.js')]) {
    expect(refused, 'what the service worker was refused').toContain(`${path} ${REFUSED}`);
  }
  return refused;
}

// The studio is up and drawing: a renderer, a frame, and the toolbar.
function expectDrawn(d) {
  expect(d.backend).toBe('WebGL 2');
  expect(d.frames).toBeGreaterThan(0);
  expect(d.zones.map((zone) => zone.id)).toContain('tool:build');
}

// Opens the Concorde from My builds and returns diagnostics once it is the build on the plate.
async function openConcorde(studio) {
  await studio.click('projects');
  await studio.click('lib:tab:new');
  await studio.click('marquee:concorde');
  return studio.until((d) => d.modal === null && d.undoLabel === 'Open project', 'the Concorde to open');
}

// The Concorde as the service worker holds it for offline use.
const keptConcorde = (studio) =>
  studio.page.evaluate(async (path) => (await (await caches.match(path))?.json()) ?? null, `.${CONCORDE}`);

test('opens and draws with no network, still holding the build saved on this device', async ({ studio, context }) => {
  await firstVisit(studio);
  await studio.clickWorld(2, 0, 1);
  await studio.until((d) => d.pieces === 1, 'the brick to be placed');
  await studio.autosaved();

  await reopenOffline(studio, context);
  const back = await studio.diag();
  expectDrawn(back);
  expect(back.project.name).toBe('Untitled Build');
  expect(back.project.bricks.map(shape)).toEqual([{ part: 'b24', x: 0, y: 0, z: 0, r: 0, color: COLOR.sunflower }]);
});

test('opens with no network at the address the installed app starts from', async ({ studio, context, page }) => {
  // That address carries no ?renderer=, so the studio picks its renderer as on any visit. A visit on which WebGPU
  // failed leaves a note on the device that picks WebGL 2 from then on; the note is put there here, as such a visit
  // would have left it, because CI has no WebGPU to start.
  await page.addInitScript((key) => {
    localStorage.setItem(key, JSON.stringify({ agent: navigator.userAgent, reason: '', notice: false }));
  }, RENDERER);
  await firstVisit(studio);

  await reopenOffline(studio, context, './');
  expect(new URL(page.url()).search).toBe('');
  const back = await studio.diag();
  expectDrawn(back);
  expect(back.project).toEqual({ format: 'bricklab', version: 1, name: 'Untitled Build', bricks: [] });
});

test('opens the Concorde from My builds with no network', async ({ studio, context }) => {
  await firstVisit(studio);
  const refused = await reopenOffline(studio, context);

  const d = await openConcorde(studio);
  expect(d.project).toEqual(concorde);
  expect(d.pieces).toBe(concorde.bricks.length);
  expect(d.modal).toBe(null);
  expect(d.undoLabel).toBe('Open project');
  const asked = `${pathOf(studio, CONCORDE)} ${REFUSED}`;
  await expect.poll(() => refused, 'what the service worker was refused').toContain(asked);
});

test('opens a link somebody sent with no network, and takes it out of the address', async ({
  studio,
  context,
  page,
}) => {
  await firstVisit(studio);
  // None of its pieces is half a stud off, so a studio writes version 4 for them.
  const fort = { ...concorde, version: 4, name: 'Fort', bricks: concorde.bricks.slice(0, 40) };
  // Another address than the one that is open, or the browser would stay on the page it has.
  await reopenOffline(studio, context, `./?renderer=webgl&from=a-friend${await fragment(fort)}`);
  const { project } = await studio.until((d) => d.project.name === 'Fort', 'the link to open');
  expect(project).toEqual(fort);
  expect(new URL(page.url()).hash).toBe('');
});

test('answers for a file from its copy when the address carries a query string and there is no network', async ({
  studio,
  context,
  page,
}) => {
  await firstVisit(studio);
  const asked = `${pathOf(studio, SCRIPT)} ${REFUSED}`;
  const refused = refusals(context);
  await context.setOffline(true);
  // A file opened as a page names no icon of its own, so the browser asks for the usual one, which the studio does not
  // have. That request is the browser's, it fails, and it is the only thing here that may.
  const unanswered = [];
  page.on('console', (message) => {
    if (message.type() === 'error') unanswered.push(new URL(message.location().url).pathname);
  });
  studio.allowErrors(/^console\.error: Failed to load resource: net::ERR_FAILED$/);

  // The copy holds the file under its plain address. Opened as a page, a miss would be answered with the studio instead
  // (see the next test), so what comes back has to be the file itself.
  const response = await page.goto(`.${SCRIPT}?from=a-shared-link`);
  expect(response.status(), 'the status the file opened with').toBe(200);
  expect(response.fromServiceWorker(), 'the file was answered by the service worker').toBe(true);
  expect(response.headers()['content-type'], 'the type of what answered').toContain('javascript');
  expect(await response.text()).toBe(readFileSync(join(DIST, SCRIPT), 'utf8'));
  expect(refused, 'what the service worker was refused').toContain(asked);
  expect(
    unanswered.filter((path) => path !== '/favicon.ico'),
    'what went unanswered, the icon aside',
  ).toEqual([]);
});

test('opens the studio with no network at an address it holds no copy of', async ({ studio, context }) => {
  await firstVisit(studio);
  await studio.clickWorld(2, 0, 1);
  await studio.until((d) => d.pieces === 1, 'the brick to be placed');
  await studio.autosaved();

  // Nothing in the copy is called this, with or without its query string.
  await reopenOffline(studio, context, './workbench?renderer=webgl');
  const back = await studio.diag();
  expectDrawn(back);
  expect(back.project.bricks.map(shape)).toEqual([{ part: 'b24', x: 0, y: 0, z: 0, r: 0, color: COLOR.sunflower }]);
});

test('keeps the newer file for offline use when one has changed on the server since the install', async ({
  studio,
  context,
  page,
  ownServer,
}) => {
  await page.goto(`${ownServer.url}?renderer=webgl`);
  await studio.ready();
  await inCharge(studio);
  expect(await keptConcorde(studio), 'the Concorde kept at the install').toEqual(concorde);

  // The server gets a newer Concorde. On the next visit, still online, opening it fetches it through the worker.
  ownServer.replace(CONCORDE, JSON.stringify(newerConcorde));
  await studio.reload();
  const online = await openConcorde(studio);
  expect(online.project).toEqual(newerConcorde);
  await expect.poll(() => keptConcorde(studio), 'the Concorde kept after the second visit').toEqual(newerConcorde);

  // The plate is cleared again before the network goes, so that the build saved on this device is not the Concorde
  // and opening it offline is a change that can be seen: opening the build that is already on the plate changes
  // nothing and leaves nothing to undo.
  await studio.click('projects');
  await studio.click('lib:tab:new');
  await studio.click('starter:blank');
  await studio.until((d) => d.modal === null && d.pieces === 0, 'the empty plate');
  await studio.autosaved();

  // Opening the Concorde now asks the network, is refused, and puts whatever the copy holds on the plate.
  const refused = await reopenOffline(studio, context);
  const back = await studio.diag();
  expect(back.project.bricks).toEqual([]);
  expect(back.history).toEqual({ undo: 0, redo: 0 });
  const offline = await openConcorde(studio);
  expect(offline.project).toEqual(newerConcorde);
  expect(offline.history).toEqual({ undo: 1, redo: 0 });
  const asked = `${pathOf(studio, CONCORDE)} ${REFUSED}`;
  await expect.poll(() => refused, 'what the service worker was refused').toContain(asked);
});
