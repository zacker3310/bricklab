// What the screenshot tests need on top of the driver: a way to read what the studio has written on screen, a way to
// bring the studio to rest, so that a picture holds only what stays on screen, how closely a picture has to match its
// baseline, and where the named views put the camera.
import { readFileSync } from 'node:fs';
import { test as base, expect } from './studio.js';
import { decodePng } from './files.js';

export { expect };

// How closely a picture must match its baseline, by the platform that draws it.
//
// On a Mac bit for bit: the studio draws the same picture run after run (0 pixels different in 33 captures), so slack
// buys nothing, and the slack this file once allowed (5 grey levels a pixel and 20 pixels beyond that) let through a
// panel 3 levels lighter, bricks 3 percent darker, a dimmer sun, a stronger grid, a redder swatch and a missing bullet,
// full stop and letter.
//
// CI's machines do not all have the same processor, and the software renderer rounds differently on them. Measured on
// CI run 51693296746: the eleven pictures differ from their baselines by one level in 12 to 150 scattered pixels, along
// edges and in letters, and by more than one level in 0 to 31. So Linux forgives one level (the largest such step, one
// level in every channel, measures .0039 as Playwright counts it; two levels of grey measure .0076) and 40 pixels beyond
// that. The words (see still) are held exactly there too, and the flat spots (see matches) to one level.
const EXACT = { threshold: 0, maxDiffPixels: 0 };
const MATCH = { darwin: EXACT, linux: { threshold: 0.004, maxDiffPixels: 40 } };
const LEVELS = { darwin: 0, linux: 1 };

// Where the studio puts the camera for its named views. Mirrors home() in dist/src/scene.js.
export const VIEW = {
  home: { position: [34, 30, 42], target: [0, 2.2, 0] },
  top: { position: [0, 52, 0.01], target: [0, 2.2, 0] },
};

// How long to wait for a message to leave the screen. The longest stays six seconds and the studio looks once a second
// for one to take down; on CI that second is counted in frames drawn in software.
const MESSAGE = process.env.CI ? 60_000 : 20_000;
// How far the colours of a flat spot may differ among themselves in the baseline, in levels of a channel: the gentle
// slope of a lit face, and nothing like the step at an edge or a letter.
const FLAT = 2;
const BLOCK = [-1, 0, 1].flatMap((dy) => [-1, 0, 1].map((dx) => [dx, dy]));

// The studio prints its own lettering, and diagnostics does not repeat it. But before the renderer draws a frame of
// the interface it measures every label in it, in the order they are laid out, and that can be listened to. This goes
// in before the studio loads and changes nothing: every call is passed straight on. A frame's labels are measured in
// one go, so a new list starts whenever the last one has ended. It is the listener of support/panels.js; one copy in
// the driver would serve both.
function listenForLabels() {
  const measure = CanvasRenderingContext2D.prototype.measureText;
  let measuring = false;
  window.e2eLabels = [];
  CanvasRenderingContext2D.prototype.measureText = function (text) {
    // Only the renderer's own measuring counts: the layout code also measures text it is merely trying for size.
    if (new Error().stack.includes('studio-ui.js')) {
      if (!measuring) {
        measuring = true;
        window.e2eLabels = [];
        queueMicrotask(() => {
          measuring = false;
        });
      }
      window.e2eLabels.push(String(text));
    }
    return measure.call(this, text);
  };
}

// The driver's test, with the studio's lettering listened to from its first frame, so that labels() can read it.
export const test = base.extend({
  studio: async ({ studio }, use) => {
    await studio.page.addInitScript(listenForLabels);
    await use(studio);
  },
});

// What the screen says right now: every label of the interface as it was last drawn, in the order the studio lays
// them out. That is the bars, the panels and the toolbar, then whatever is open over them, then a message if one is up.
export async function labels(studio) {
  await studio.frames();
  const shown = await studio.page.evaluate(() => window.e2eLabels);
  if (!shown) throw new Error('Nothing is listening to the studio: take `test` from support/visual.js');
  return shown;
}

// Checks that the camera is at a named view, to within the rounding of the orbit maths.
export function expectView(camera, view) {
  for (const key of ['position', 'target']) {
    camera[key].forEach((value, i) => expect(value, `camera ${key} ${'xyz'[i]}`).toBeCloseTo(view[key][i], 5));
  }
}

// Moves the mouse onto a spot with no control under it, so no button is drawn as hovered and nothing is being aimed.
// For the desktop only: a phone has no mouse, and moving one there would switch the studio to mouse behaviour.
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
// straight after it. `says` is every label the screen must show, in the order the studio lays them out (see labels).
//
// A message stays up for a few seconds and diagnostics does not report it, but it is a label like any other. So this
// waits until the screen says exactly `says`, which is also when the last message has gone, then for the camera to
// settle and the drawing to stop.
export async function still(studio, says) {
  const { page } = studio;
  await expect
    .poll(() => labels(studio), {
      message: 'what the screen says, once any message has gone',
      timeout: MESSAGE,
      intervals: [100, 250],
    })
    .toEqual(says);
  await studio.settled();
  const d = await quiet(studio);
  await expect(page.locator('#splash'), 'the splash').toHaveCount(0);
  // Each of these draws a ghost piece over the build: the mouse aiming one, a finger aiming one, a piece being carried.
  expect(d.snapWhy, 'what the mouse is aiming').toBe('');
  expect(d.aim, 'what a finger is aiming').toBeNull();
  expect(d.carry, 'the piece in hand').toBeNull();
  expect(await labels(studio), 'what the screen says at rest').toEqual(says);
  return d;
}

// A spot of the picture that is one flat colour: the face of a panel, the stud of a swatch, the top of a tile.
export const spot = (what, x, y) => ({ what, x: Math.round(x), y: Math.round(y) });

// A flat spot given by where it is in the build: studs across and deep, plates up.
export async function worldSpot(studio, what, x, y, z) {
  const point = await studio.screen(x, y, z);
  return spot(what, point.x, point.y);
}

// The top of the stud the plate carries on the square that starts at x, z. Mirrors the studs in dist/src/scene.js,
// which end 0.11 above the ground, a little over a quarter of a plate.
export const plateStud = (studio, x, z) => worldSpot(studio, `the plate's stud at ${x}, ${z}`, x + 0.5, 0.275, z + 0.5);

// The middle of every colour swatch on screen, which is the top of the stud each one carries.
export const swatches = (d) =>
  d.zones
    .filter((zone) => zone.id.startsWith('color:'))
    .map((zone) => spot(`the swatch ${zone.id.slice(6)}`, zone.x + zone.w / 2, zone.y + zone.h / 2));

// Compares the screen with the picture kept under `name`, then holds each of the `flat` spots to that picture exactly:
// the nine pixels around the spot must be the nine of the baseline, to the last level on a Mac and to one on Linux. On
// Linux, where the comparison above forgives a few pixels, this is what still sees a small spot change its colour. A
// spot is refused if the baseline is not flat there, because an edge or a letter is where two machines may differ
// honestly.
export async function matches(studio, name, flat) {
  const { page } = studio;
  await expect(page).toHaveScreenshot(name, MATCH[process.platform] ?? EXACT);
  const baseline = decodePng(readFileSync(base.info().snapshotPath(name, { kind: 'screenshot' })));
  const screen = decodePng(await page.screenshot());
  for (const { what, x, y } of flat) {
    const around = (image) => BLOCK.map(([dx, dy]) => image.at(x + dx, y + dy));
    const [was, is] = [around(baseline), around(screen)];
    const levels = (channel) => was.map((pixel) => pixel[channel]);
    const spread = Math.max(...[0, 1, 2].map((channel) => Math.max(...levels(channel)) - Math.min(...levels(channel))));
    const where = `${what} at ${x}, ${y}`;
    expect(spread, `how far the baseline's colours differ around ${where}: not a flat spot`).toBeLessThanOrEqual(FLAT);
    const off = Math.max(...is.flatMap((pixel, i) => pixel.map((level, channel) => Math.abs(level - was[i][channel]))));
    expect(off, `how many levels the colour of ${where} is off: ${is} for ${was}`).toBeLessThanOrEqual(
      LEVELS[process.platform] ?? 0,
    );
  }
}
