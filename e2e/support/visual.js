// What the screenshot tests need on top of the driver: a way to read what the studio has written on screen, a way to
// bring the studio to rest, so that a picture holds only what stays on screen, how closely a picture has to match its
// baseline, and where the named views put the camera. At the end is a way to look at the messages, which do not stay.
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
export function listenForLabels() {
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
      window.e2eLabels.push({ text: String(text), size: parseFloat(this.font.match(/[\d.]+px/)[0]) });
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

// Every label of the interface as it was last drawn, as { text, size } with the size of its type in pixels, in the order
// the studio lays them out. That is the bars, the panels and the toolbar, then whatever is open over them, then a message
// if one is up.
export async function lettering(studio) {
  await studio.frames();
  const shown = await studio.page.evaluate(() => window.e2eLabels);
  if (!shown) throw new Error('Nothing is listening to the studio: take `test` from support/visual.js');
  return shown;
}

// What the screen says right now: the text of each of those labels.
export const labels = async (studio) => (await lettering(studio)).map(({ text }) => text);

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

// Zones that are not controls: the scrims behind the phone's catalog and menu, and the catalog's own panel.
// Nor is the build's name
// one here: the line under it tells of saving and changes by itself. That no message leaves it a button that it lies over
// is in tests/first-hour.test.js.
const BACKDROP = ['sheet:close', 'menu:close', 'sheet:panel', 'lib:rename'];
export const controls = (zones) => zones.filter((zone) => !BACKDROP.includes(zone.id));

// The page's clock stands still from the moment the studio loads. A message stays up for a few seconds, which a busy
// machine can use up before it has been looked at; with this it stays until `letMessageGo` moves the clock on. Frames
// and timers go on as ever. Call it before `studio.open`.
export async function stopClock(studio) {
  await studio.page.addInitScript(() => {
    let now = performance.now();
    const nextFrame = window.requestAnimationFrame.bind(window);
    performance.now = () => now;
    // The studio holds the time a frame is given against the end of the message, so both come from the same clock.
    window.requestAnimationFrame = (draw) => nextFrame(() => draw(now));
    window.e2eMinuteLater = () => {
      now += 60_000;
    };
  });
}

// Waits until a message is up, on however many lines it is set.
export async function messageUp(studio, words) {
  const said = async () => (await labels(studio)).join(' ');
  await expect.poll(said, { message: `the message "${words}" to come up` }).toContain(words);
}

// Lets the message on screen run out of time, and waits until it has gone. For a clock that `stopClock` holds.
export async function letMessageGo(studio, words) {
  await studio.page.evaluate(() => window.e2eMinuteLater());
  const said = async () => (await labels(studio)).join(' ');
  await expect.poll(said, { message: `the message "${words}" to go` }).not.toContain(words);
}

// The screen as it is now, as pixels.
export const picture = async (studio) => decodePng(await studio.page.screenshot());

// Whether any lettering shows inside a box of a picture. On a dialog nothing but letters is this light.
export function lettered(image, { x, y, w, h }) {
  for (let py = Math.ceil(y); py < Math.min(image.height, Math.floor(y + h)); py++) {
    for (let px = Math.ceil(x); px < Math.min(image.width, Math.floor(x + w)); px++) {
      if (image.at(px, py).every((level) => level > 100)) return true;
    }
  }
  return false;
}

// Whether two pictures of the screen differ inside a zone's box, by `differ(was, is)` of one level. The same drawing
// comes out the same twice on one machine, so a level or two is all that is forgiven.
function differs(before, after, box, differ = (was, is) => Math.abs(was - is) > 2) {
  for (let y = Math.max(0, Math.ceil(box.y)); y < Math.min(before.height, Math.floor(box.y + box.h)); y++) {
    for (let x = Math.max(0, Math.ceil(box.x)); x < Math.min(before.width, Math.floor(box.x + box.w)); x++) {
      const is = after.at(x, y);
      if (before.at(x, y).some((level, channel) => differ(level, is[channel]))) return true;
    }
  }
  return false;
}

// The controls that something lies over, by id: `up` is a picture of the screen with it and `gone` one without. A
// control has to look the same in both, down to a shadow. One behind an open catalog or menu is dimmed and takes no
// press, so a shadow may fall on it, and only the thing itself, which is lighter than anything dimmed, has to stay off.
export function covered(up, gone, zones) {
  const over = zones.findLastIndex((zone) => zone.id === 'sheet:close' || zone.id === 'menu:close');
  const lighter = (was, is) => was - is > 2;
  return controls(zones.filter((zone, i) => differs(up, gone, zone, i < over ? lighter : undefined))).map((z) => z.id);
}

// The box round every pixel that has become white or ink in `after`: the mark is a white line with a dark one round it, so
// that one of them shows on any ground. Null when there is none.
function whitened(before, after) {
  const white = (pixel) => pixel.every((level) => level > 235),
    ink = (pixel) => pixel.every((level) => level < 45);
  const [xs, ys] = [[], []];
  for (let y = 0; y < after.height; y++) {
    for (let x = 0; x < after.width; x++) {
      const [was, is] = [before.at(x, y), after.at(x, y)];
      if (!(white(is) && !white(was)) && !(ink(is) && !ink(was))) continue;
      xs.push(x);
      ys.push(y);
    }
  }
  if (!xs.length) return null;
  const edge = (values) => values.reduce(([low, high], v) => [Math.min(low, v), Math.max(high, v)], [Infinity, 0]);
  const [[left, right], [top, bottom]] = [edge(xs), edge(ys)];
  return { x: left, y: top, w: right + 1 - left, h: bottom + 1 - top };
}

// Whether a line lies across a stretch of pixels: any of them is white.
const lineAcross = (image, x, y, dx, dy) =>
  Array.from({ length: 9 }, (_, i) => [x + dx * i, y + dy * i]).some(
    ([px, py]) => px < image.width && py < image.height && image.at(px, py).every((level) => level > 235),
  );

// Moves keyboard focus over the controls on screen with Tab, from the first, and checks that each of those `among` lets
// through is marked while it has it: by a white line close round it that stays on the screen. The slots of the wheel are
// wedges with one box between them, so a slot has to be marked round its own icon. What an open catalog lies over is
// passed by, and what an open menu lies over never gets the focus. Nothing may have focus yet.
export async function expectFocusMarked(studio, among = () => true) {
  const { width, height } = studio.viewport();
  const { zones } = await studio.diag();
  const back = zones.findLastIndex((zone) => zone.id === 'sheet:close' || zone.id === 'menu:close');
  const before = await picture(studio);
  const middle = ({ x, y, w, h }) => ({ x: x + w / 2, y: y + h / 2 });
  const menu = zones[back]?.id === 'menu:close';
  for (const [i, zone] of zones.entries()) {
    if (menu && i < back) continue;
    await studio.press('Tab');
    if (menu) expect.soft((await studio.diag()).focus, 'Tab stays in the menu').toBe(zone.id);
    if (i < back || !among(zone)) continue;
    const after = await picture(studio);
    const mark = whitened(before, after);
    expect.soft(mark, `the mark on ${zone.id}`).not.toBeNull();
    if (!mark) continue;
    if (zone.id.startsWith('slot:')) {
      const [at, slot] = [middle(mark), await studio.slotPoint(zone.id.slice(5))];
      expect.soft(Math.hypot(at.x - slot.x, at.y - slot.y), `how far the mark is from ${zone.id}`).toBeLessThan(8);
      expect.soft(Math.max(mark.w, mark.h), `the size of the mark on ${zone.id}`).toBeLessThanOrEqual(56);
      continue;
    }
    // A backdrop is as large as the screen, and what it lies behind may hide the lower part of its mark.
    const [x, y] = [Math.max(1, zone.x - 5), Math.max(1, zone.y - 5)];
    const sides = { left: mark.x - x, top: mark.y - y };
    if (!BACKDROP.includes(zone.id)) {
      sides.right = Math.min(width - 1, zone.x + zone.w + 5) - (mark.x + mark.w);
      sides.bottom = Math.min(height - 1, zone.y + zone.h + 5) - (mark.y + mark.h);
    }
    const far = Object.entries(sides).filter(([, off]) => Math.abs(off) > 2);
    expect.soft(far, `sides of the mark that are not close round ${zone.id}`).toEqual([]);
    // The box round the mark says little about a side that has gone off the screen, so the left and the top are looked for
    // by themselves, past the round of the corner.
    const past = { x: Math.round(Math.min(zone.w / 2, 24)), y: Math.round(Math.min(zone.h / 2, 24)) };
    const line = {
      left: lineAcross(after, Math.max(0, Math.floor(zone.x) - 7), Math.floor(zone.y) + past.y, 1, 0),
      top: lineAcross(after, Math.floor(zone.x) + past.x, Math.max(0, Math.floor(zone.y) - 7), 0, 1),
    };
    expect.soft(line, `the left and the top of the mark on ${zone.id}`).toEqual({ left: true, top: true });
  }
}

// Checks that a press on the canvas, which gives it the browser's focus, draws nothing along the edges of the screen.
export async function expectNoFrame(studio, press) {
  const { width: w, height: h } = studio.viewport();
  const edges = {
    top: { x: 0, y: 0, w, h: 4 },
    right: { x: w - 4, y: 0, w: 4, h },
    bottom: { x: 0, y: h - 4, w, h: 4 },
    left: { x: 0, y: 0, w: 4, h },
  };
  const before = await picture(studio);
  await press();
  await studio.settled();
  expect(await studio.page.evaluate(() => document.activeElement.id), 'what has the focus of the browser').toBe('hud');
  const after = await picture(studio);
  const drawn = Object.keys(edges).filter((edge) => differs(before, after, edges[edge]));
  expect(drawn, 'edges of the screen with a line along them').toEqual([]);
}

// Checks that the message on screen lies over no control, then lets it go and returns the diagnostics it was seen with.
export async function expectOffControls(studio, words) {
  await messageUp(studio, words);
  await studio.settled();
  const shown = await studio.diag();
  const up = await picture(studio);
  await letMessageGo(studio, words);
  const { zones } = await studio.diag();
  const gone = await picture(studio);
  expect(differs(up, gone, { x: 0, y: 0, w: up.width, h: up.height }), `"${words}" is drawn`).toBe(true);
  expect.soft(covered(up, gone, zones), `controls that "${words}" lies over`).toEqual([]);
  return shown;
}
