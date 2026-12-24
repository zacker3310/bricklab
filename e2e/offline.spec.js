// The studio with no network. A first visit installs the service worker, which keeps a copy of the whole studio on the
// device; from then on the studio has to open, draw and hold your build with the network gone. The Concorde ships as a
// file beside the studio, so it has to open offline as well.
//
// No console error is allowed here. Offline, the worker is refused every request and answers each from its copy, and
// none of that reaches the page; an error on the page means the studio asked for a file that was not on the device.
import { readFileSync } from 'node:fs';
import { test, expect, shape, COLOR } from './support/studio.js';

// Everywhere else the service worker is blocked; here it is what is being tested.
test.use({ serviceWorkers: 'allow' });

const concorde = JSON.parse(readFileSync(new URL('../dist/builds/concorde.bricklab', import.meta.url), 'utf8'));
const REFUSED = 'net::ERR_INTERNET_DISCONNECTED';

// Visits the studio online and waits until its service worker is in charge of the page. The worker takes charge only
// after it has installed, and installing is what copies every file of the studio onto the device.
async function firstVisit(studio) {
  await studio.open();
  await expect
    .poll(() => studio.page.evaluate(() => navigator.serviceWorker.controller?.state), {
      message: 'the service worker to take charge of the page',
    })
    .toBe('activated');
}

// Cuts the network and opens the studio again. Returns the list, still growing, of what the service worker asked the
// network for and how it was refused. The worker tries the network first for every file, so those refusals are the
// proof that it was cut off as well, and that what answered the page was its copy on the device.
async function reopenOffline(studio, context) {
  const refused = [];
  context.on('requestfailed', (request) => {
    if (request.serviceWorker()) refused.push(`${new URL(request.url()).pathname} ${request.failure()?.errorText}`);
  });
  await context.setOffline(true);
  const response = await studio.page.reload();
  expect(response.status(), 'the status the page opened with').toBe(200);
  expect(response.fromServiceWorker(), 'the page was answered by the service worker').toBe(true);
  await studio.ready();
  for (const path of ['/', '/src/main.js']) {
    expect(refused, 'what the service worker was refused').toContain(`${path} ${REFUSED}`);
  }
  return refused;
}

test('opens and draws with no network, still holding the build saved on this device', async ({ studio, context }) => {
  await firstVisit(studio);
  await studio.clickWorld(2, 0, 1);
  await studio.until((d) => d.pieces === 1, 'the brick to be placed');
  await studio.autosaved();

  await reopenOffline(studio, context);
  const back = await studio.diag();
  expect(back.backend).toBe('WebGL 2');
  expect(back.frames).toBeGreaterThan(0);
  expect(back.zones.map((zone) => zone.id)).toContain('tool:build');
  expect(back.project.name).toBe('Untitled build');
  expect(back.project.bricks.map(shape)).toEqual([{ part: 'b24', x: 0, y: 0, z: 0, r: 0, color: COLOR.sunflower }]);
});

test('opens the Concorde from My builds with no network', async ({ studio, context }) => {
  await firstVisit(studio);
  const refused = await reopenOffline(studio, context);

  await studio.click('projects');
  await studio.click('marquee:concorde');
  const d = await studio.until((d) => d.pieces === concorde.bricks.length, 'the Concorde to open');
  expect(d.project).toEqual(concorde);
  expect(d.modal).toBe(null);
  expect(d.undoLabel).toBe('Open project');
  await expect
    .poll(() => refused, 'what the service worker was refused')
    .toContain(`/builds/concorde.bricklab ${REFUSED}`);
});
