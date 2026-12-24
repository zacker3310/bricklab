// What the screenshot tests need on top of the driver: a way to bring the studio to rest, so that a picture holds only
// what stays on screen, how closely a picture has to match its baseline, and where the named views put the camera.
import { expect } from './studio.js';

// How closely a picture must match its baseline, passed to every toHaveScreenshot. On one machine the studio draws the
// same picture bit for bit, run after run, so this allows only what another machine of the same platform might round
// differently: about five grey levels in a pixel, and twenty pixels beyond that. The project default in
// playwright.config.js (one pixel in a hundred, at Playwright's stock colour tolerance) lets 12,960 pixels of a desktop
// picture differ, and by its count a toast left on screen changes 993 of them, a ghost brick 4,079, a build drawn
// without its shadows 1,981 and a button left lit none at all.
export const TIGHT = { threshold: 0.02, maxDiffPixels: 20 };

// Where the studio puts the camera for its named views. Mirrors home() in dist/src/scene.js.
export const VIEW = {
  home: { position: [34, 30, 42], target: [0, 2.2, 0] },
  top: { position: [0, 52, 0.01], target: [0, 2.2, 0] },
};

// The longest a toast stays up, and how often the studio sweeps an expired toast off the screen. Both mirror
// dist/src/main.js, where the opening toast stays 5000 ms, one raised by an action 3400, and the notice that WebGPU
// gave way to WebGL the full 6000.
const TOAST_MS = 6000;
const SWEEP_MS = 1000;

// Checks that the camera is at a named view, to within the rounding of the orbit maths.
export function expectView(camera, view) {
  for (const key of ['position', 'target']) {
    camera[key].forEach((value, i) => expect(value, `camera ${key} ${'xyz'[i]}`).toBeCloseTo(view[key][i], 5));
  }
}

// Moves the mouse onto a spot with no control under it, so no button is drawn as hovered. For the desktop only: a phone
// has no mouse, and moving one there would switch the studio to mouse behaviour.
export async function park(studio) {
  const spot = { x: 4, y: studio.viewport().height - 4 };
  const { zones } = await studio.diag();
  const over = zones.findLast((z) => spot.x >= z.x && spot.x <= z.x + z.w && spot.y >= z.y && spot.y <= z.y + z.h);
  if (over) throw new Error(`The parking spot is under the control "${over.id}"`);
  await studio.page.mouse.move(spot.x, spot.y);
  await studio.frames();
}

// Waits until the studio has drawn nothing new for a stretch of animation frames, and returns diagnostics. The studio
// redraws only when something changed and counts every redraw, so a count that stands still is a screen that does.
async function quiet(studio) {
  let last = -1;
  for (let i = 0; i < 100; i++) {
    await studio.frames(10);
    const d = await studio.diag();
    if (d.frames === last) return d;
    last = d.frames;
  }
  throw new Error('The studio never stopped redrawing');
}

// Brings the studio to rest for a picture and returns diagnostics. Call it after the last action and take the picture
// straight after it. In order: any toast expires, the pointer leaves the build, the camera settles and drawing stops.
//
// Diagnostics does not report the toast, so its end can't be waited on as state. What ends a toast is the page's own
// clock, so that is what this waits on: no toast outlives TOAST_MS, an action may have raised one as late as now, and
// the studio's once-a-second sweep then redraws without it.
export async function still(studio) {
  const { page } = studio;
  const from = await page.evaluate(() => performance.now());
  await page.waitForFunction((until) => performance.now() > until, from + TOAST_MS + SWEEP_MS);
  await studio.pointerAway();
  await studio.settled();
  const d = await quiet(studio);
  await expect(page.locator('#splash'), 'the splash').toHaveCount(0);
  // Each of these draws a ghost piece over the build: the mouse aiming one, a finger aiming one, a piece being carried.
  expect(d.snapWhy, 'what the mouse is aiming').toBe('');
  expect(d.aim, 'what a finger is aiming').toBeNull();
  expect(d.carry, 'the piece in hand').toBeNull();
  return d;
}
