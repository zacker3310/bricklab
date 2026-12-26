// Helpers for the phone tests: touch gestures the shared driver does not have yet, and the measurements the layout
// checks are built on. Like the driver, nothing here changes the studio except through a finger.
import zlib from 'node:zlib';
import { expect, GLIDE, SETTINGS, SLOTS } from './studio.js';
import { test as base } from './files.js';
import { listenForLabels } from './visual.js';

// The studio of the files tests, which records every word the studio writes, in a page that also knows which of them are
// on screen right now: see labels() in visual.js.
export const test = base.extend({
  studio: async ({ studio }, use) => {
    await studio.page.addInitScript(listenForLabels);
    await use(studio);
  },
});

// The smallest touch target the README promises on phones, in CSS pixels.
export const TARGET = 44;
// How long a finger has to rest before it counts as a hold, in milliseconds. Mirrors LONG_PRESS in dist/src/main.js.
const LONG_PRESS = 450;
// How near a Move gizmo handle a finger still grabs it, in pixels. Mirrors the touch tolerance in dist/src/main.js.
const GRAB = 26;

export const isLandscape = (studio) => studio.viewport().width > studio.viewport().height;

// A piece and a project file, as an earlier visit would have left them in device storage.
export const piece = (id, part, x, y, z, color, r = 0) => ({ id, part, x, y, z, r, color });
export const build = (name, bricks, more = {}) => ({
  format: 'bricklab',
  version: more.parameters || more.features ? 2 : 1,
  name,
  bricks,
  ...more,
});

// The workshop settings saved on this device, or null.
export function savedSettings(studio) {
  return studio.page.evaluate((key) => JSON.parse(localStorage.getItem(key) || 'null'), SETTINGS);
}

const within = (zone, x, y) => x >= zone.x && x <= zone.x + zone.w && y >= zone.y && y <= zone.y + zone.h;
const round = (value) => Math.round(value * 10) / 10;

// The zone a press at this point lands on, or undefined for open build area. Later zones are drawn over earlier ones.
export const topZone = (zones, x, y) => zones.findLast((zone) => within(zone, x, y));

// Zones that reach outside a frame given by its four edges, as readable strings (empty when everything fits).
function outside(zones, { left, top, right, bottom }) {
  const slack = 0.01;
  return zones
    .filter(
      (zone) =>
        zone.x < left - slack ||
        zone.y < top - slack ||
        zone.x + zone.w > right + slack ||
        zone.y + zone.h > bottom + slack,
    )
    .map((zone) => `${zone.id} at ${round(zone.x)}, ${round(zone.y)} size ${round(zone.w)} x ${round(zone.h)}`);
}

// Zones that reach past the edge of the screen.
export function offScreen(zones, viewport) {
  return outside(zones, { left: 0, top: 0, right: viewport.width, bottom: viewport.height });
}

// Zones that reach into the strips a phone keeps for itself. `insets` is how deep each strip is: {top, right, bottom,
// left} in pixels.
export function outsideSafeArea(zones, viewport, insets) {
  return outside(zones, {
    left: insets.left,
    top: insets.top,
    right: viewport.width - insets.right,
    bottom: viewport.height - insets.bottom,
  });
}

// The screens the layout is held to beside the project's own: shorter phones, and tablets. Each is given as it is held
// upright, and `turnTo` lays it the way the project's phone lies.
export const TABLETS = [
  [820, 1180],
  [768, 1024],
];
export const SCREENS = [[320, 568], [360, 640], [375, 667], ...TABLETS];
// What is left of a phone's screen while the browser keeps its bars on it, given the same way.
export const shortScreens = (studio) =>
  isLandscape(studio)
    ? [
        [264, 568],
        [280, 640],
        [331, 667],
        [280, 740],
        [300, 844],
      ]
    : [
        [320, 454],
        [360, 560],
        [375, 553],
      ];
export async function turnTo(studio, [short, long]) {
  const size = isLandscape(studio) ? { width: long, height: short } : { width: short, height: long };
  await studio.page.setViewportSize(size);
  await studio.frames(2);
}

// Has the page answer that its main pointer is 'coarse', a finger, or 'fine', a mouse or a trackpad, whatever the browser
// says. Call it before `studio.open`. A test can plug a mouse in later by setting `window.e2ePointer`.
export async function setPointer(studio, kind) {
  await studio.page.addInitScript((first) => {
    window.e2ePointer = first;
    const ask = window.matchMedia.bind(window);
    window.matchMedia = (query) => {
      const pointer = /^\(pointer: (\w+)\)$/.exec(query);
      return pointer ? { matches: pointer[1] === window.e2ePointer } : ask(query);
    };
  }, kind);
}

// Gives the phone a camera island, rounded corners or a home indicator: the safe-area insets a page reads through
// env(), in pixels. Call it before `studio.open`, because the studio reads them as it starts. The browser keeps the
// override for as long as this connection to the page stays open, so it is left open until the page goes.
export async function setSafeAreas(studio, { top = 0, right = 0, bottom = 0, left = 0 }) {
  const client = await studio.page.context().newCDPSession(studio.page);
  const insets = { top, right, bottom, left, topMax: top, rightMax: right, bottomMax: bottom, leftMax: left };
  await client.send('Emulation.setSafeAreaInsetsOverride', { insets });
}

// Zones narrower or shorter than a 44 px target, in the order they are drawn, as "id: 32 wide, 32 high" naming only the
// sides that fall short.
export function smallTargets(zones) {
  return zones.flatMap((zone) => {
    const short = [zone.w < TARGET && `${round(zone.w)} wide`, zone.h < TARGET && `${round(zone.h)} high`];
    const sides = short.filter(Boolean);
    return sides.length ? [`${zone.id}: ${sides.join(', ')}`] : [];
  });
}

// The widest circle that fits inside one slot of the piece wheel, in pixels. A slot is one wedge of a ring, so its
// zone's box (the whole wheel) says nothing about how big a target it is. The ring runs from the centre button to the
// edge of the zone.
export function slotTarget(slotZone, centreZone) {
  const outer = slotZone.w / 2;
  const inner = centreZone.w / 2;
  const half = Math.sin(Math.PI / SLOTS.length);
  // A circle of radius r, centred c from the middle, fits when c - r >= inner, c + r <= outer and c * half >= r.
  const radius = Math.min((outer - inner) / 2, (outer * half) / (1 + half));
  return round(radius * 2);
}

// Diagnostics, after checking that no control reaches past the edge of the screen. The phone tests read the studio
// through this, so every state they look at is also checked for fit. Given the diagnostics a wait has just returned,
// it checks those instead of reading again: a toast is gone within seconds, and a second look can come too late.
export async function view(studio, d = null) {
  d ??= await studio.diag();
  expect(offScreen(d.zones, studio.viewport()), 'controls reaching past the edge of the screen').toEqual([]);
  return d;
}

// Waits until diagnostics satisfies `check`, and returns the diagnostics that did, after the same on-screen check as
// `view`.
export async function viewWhen(studio, check, what) {
  return view(studio, await studio.until(check, what));
}

// Waits for the view to stop gliding and returns diagnostics. The driver's `settled` compares the camera to its last
// digit, and that can flicker between two values for as long as the camera rests, so here it has to hold still to a
// thousandth of a stud.
export async function atRest(studio) {
  const place = ({ camera }) => [...camera.position, ...camera.target].map((value) => value.toFixed(3)).join();
  let d = await studio.diag();
  const still = async () => {
    const before = place(d);
    await studio.frames(3);
    d = await studio.diag();
    return place(d) === before;
  };
  await expect.poll(still, { message: 'whether the view has stopped moving', timeout: GLIDE }).toBe(true);
  return d;
}

// Waits for the camera to arrive at a position and returns diagnostics. Turning and panning ease out over a long
// tail of frames, so this waits for the camera to get there instead of for it to stop altogether. The easing is a
// number of drawn frames, however slowly the machine draws them, so the wait is as long as the driver allows a glide.
export async function cameraAt(studio, position, what) {
  const adrift = async () => {
    const { camera } = await studio.diag();
    return Math.max(...camera.position.map((value, i) => Math.abs(value - position[i])));
  };
  await expect.poll(adrift, { message: `how far the camera is from ${what}`, timeout: GLIDE }).toBeLessThan(0.02);
  return studio.diag();
}

// Every zone with this id, in drawing order. A toast's Undo shares its id with the Undo button, so there can be two.
export async function zonesWithId(studio, id) {
  return (await studio.diag()).zones.filter((zone) => zone.id === id);
}

// Taps a screen point after checking that the press lands on `expected`: a zone id, or null for open build area.
export async function tapAt(studio, x, y, expected) {
  const top = topZone((await studio.diag()).zones, x, y);
  if ((top?.id ?? null) !== expected) {
    const found = top ? `"${top.id}"` : 'the open build area';
    throw new Error(`A tap at ${Math.round(x)}, ${Math.round(y)} lands on ${found}, not on "${expected}"`);
  }
  await studio.page.touchscreen.tap(x, y);
  await studio.frames();
}

// Taps the middle of one particular zone: for a disabled control, which the driver's tap refuses, and for when two
// zones share an id and the driver's tap would take the top one.
export async function tapZone(studio, zone) {
  await tapAt(studio, zone.x + zone.w / 2, zone.y + zone.h / 2, zone.id);
}

// Taps the Undo button in the bar. A toast can carry a second Undo with the same id, which is drawn after it.
export async function tapUndo(studio) {
  await tapZone(studio, (await zonesWithId(studio, 'undo'))[0]);
}

// Taps the Undo on the toast that follows an edit. `d` is the diagnostics that showed the toast. The toast only stays
// a few seconds, so the tap goes straight to where it was just seen, without another look that could come too late.
export async function tapToastUndo(studio, d) {
  const zones = d.zones.filter((zone) => zone.id === 'undo');
  if (zones.length < 2) throw new Error('No toast is offering Undo');
  const undo = zones.at(-1);
  const point = { x: undo.x + undo.w / 2, y: undo.y + undo.h / 2 };
  if (topZone(d.zones, point.x, point.y) !== undo) throw new Error('The Undo on the toast is covered at its centre');
  await studio.page.touchscreen.tap(point.x, point.y);
  await studio.frames();
}

// Taps a zone where nothing is drawn over it. A scrim lies under the sheet or menu it belongs to, so its middle is
// usually covered and the driver's tap would refuse it.
export async function tapUncovered(studio, id) {
  const zones = (await studio.diag()).zones;
  const zone = zones.findLast((candidate) => candidate.id === id);
  if (!zone) throw new Error(`No zone "${id}" on screen`);
  const step = 24;
  for (let y = zone.y + step / 2; y < zone.y + zone.h; y += step) {
    for (let x = zone.x + step / 2; x < zone.x + zone.w; x += step) {
      if (topZone(zones, x, y) === zone) {
        await studio.page.touchscreen.tap(x, y);
        await studio.frames();
        return { x, y };
      }
    }
  }
  throw new Error(`Zone "${id}" is covered everywhere`);
}

// Opens the phone menu and taps one of its entries, such as 'projects' or 'steps:open'.
export async function menu(studio, entry) {
  await studio.tap('menu:toggle');
  await studio.tap(`menu:${entry}`);
}

async function touch(studio, run) {
  const client = await studio.page.context().newCDPSession(studio.page);
  const send = (type, points) => client.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  try {
    return await run(send);
  } finally {
    await client.detach();
  }
}

const fingers = (...points) => points.map((point, id) => ({ x: Math.round(point.x), y: Math.round(point.y), id }));
const between = (from, to, t) => ({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t });

// Presses a finger on a screen point and keeps it there until diagnostics satisfies `check`, then lifts it and returns
// what the studio reports once the finger is up. The studio's long press is a timer, so this waits for what the hold
// causes instead of guessing how long the timer takes. With `slideTo`, the finger slides there before it lifts.
export async function holdUntil(studio, point, check, what = 'the hold to take effect', { slideTo = null } = {}) {
  await touch(studio, async (send) => {
    await send('touchStart', fingers(point));
    try {
      await studio.until(check, what);
      for (let i = 1; slideTo && i <= 8; i++) {
        await send('touchMove', fingers(between(point, slideTo, i / 8)));
      }
    } finally {
      await send('touchEnd', []);
    }
  });
  await studio.frames();
  return studio.diag();
}

// Holds a finger on a piece until its wheel opens, and returns diagnostics once the wheel is laid out. x and z are in
// studs and y in plates, like the document.
export async function holdWorld(studio, x, y, z) {
  const point = await studio.worldPoint(x, y, z);
  await holdUntil(studio, point, (d) => !!d.wheel, 'the piece wheel to open under a held finger');
  const laidOut = (d) => !!d.wheel && d.zones.some((zone) => zone.id === 'wheel:close');
  return studio.until(laidOut, 'the open wheel to be laid out');
}

// Waits until a press that has already reached the studio has lasted longer than a long press. The wait is a timer in
// the page itself: it starts after the studio's own and is longer, so it cannot end first however busy the machine is.
const outlastHold = (studio) =>
  studio.page.evaluate((ms) => new Promise((resolve) => setTimeout(resolve, ms)), LONG_PRESS + 100);

// Rests a finger on a screen point for longer than a long press, then lifts it. Nothing the studio reports changes
// while a control is held, so there is no state to wait for.
export async function longPress(studio, point) {
  await touch(studio, async (send) => {
    await send('touchStart', fingers(point));
    try {
      await studio.frames();
      await outlastHold(studio);
    } finally {
      await send('touchEnd', []);
    }
  });
  await studio.frames();
}

// Puts a finger down on one point, slides it to another and rests it there for longer than a long press. Returns what
// the studio reports with the finger still down, and then lifts it.
//
// The slide has to reach the studio before the press has lasted long enough to be a hold. Movement waits in the browser
// for the next frame, unless something that cannot wait comes in behind it, so the release of a key nobody pressed goes
// out along with the press and the slide (see pressAndMove in the driver). Should the studio have read a hold all the
// same, the touch is called off, the wheel is closed and the finger goes down again.
export async function slideAndRest(studio, from, to) {
  const rested = await touch(studio, async (send) => {
    for (let tries = 1; ; tries++) {
      await studio.frames();
      await Promise.all([
        send('touchStart', fingers(from)),
        send('touchMove', fingers(to)),
        studio.page.keyboard.up('ScrollLock'),
      ]);
      await studio.frames();
      if (!(await studio.diag()).wheel) break;
      await send('touchCancel', []);
      if (tries === 5) throw new Error('Five times over, a finger that slid was read as a hold and opened a wheel');
      await studio.press('Escape');
      await studio.until((d) => !d.wheel, 'the wheel that a slowly delivered slide opened to close');
    }
    try {
      await outlastHold(studio);
      return await studio.diag();
    } finally {
      await send('touchEnd', []);
    }
  });
  await studio.frames();
  return rested;
}

// Puts a finger down and has the phone take the touch away again, as it does when a finger on the build turns out to
// be the start of a swipe to another app.
export async function interruptedTouch(studio, point) {
  await touch(studio, async (send) => {
    await send('touchStart', fingers(point));
    await send('touchCancel', []);
  });
  await studio.frames();
}

// Drags one finger between two screen points in small steps and lifts it.
export async function swipe(studio, from, to, { steps = 10 } = {}) {
  await touch(studio, async (send) => {
    await send('touchStart', fingers(from));
    for (let i = 1; i <= steps; i++) {
      await send('touchMove', fingers(between(from, to, i / steps)));
    }
    await send('touchEnd', []);
  });
  await studio.frames();
}

// Rests one finger on the screen, taps a second one somewhere else, and lifts both. Neither finger moves. The browser
// lifts fingers in the order of their ids, so the resting finger takes the higher id: the tapping finger, last down,
// is then the first to come up, as it is in a real tap.
export async function tapWhileResting(studio, rest, tap) {
  await touch(studio, async (send) => {
    const [tapping, resting] = fingers(tap, rest);
    await send('touchStart', [resting]);
    await send('touchStart', [tapping, resting]);
    await send('touchEnd', []);
  });
  await studio.frames();
}

// Moves two fingers together, each from its own start to its own end, and lifts them: a pinch or a two-finger drag.
export async function twoFingers(studio, [fromA, fromB], [toA, toB], { steps = 10 } = {}) {
  await touch(studio, async (send) => {
    await send('touchStart', fingers(fromA, fromB));
    for (let i = 1; i <= steps; i++) {
      await send('touchMove', fingers(between(fromA, toA, i / steps), between(fromB, toB, i / steps)));
    }
    await send('touchEnd', []);
  });
  await studio.frames();
}

function toSegment(point, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const along = ((point.x - a.x) * dx + (point.y - a.y) * dy) / (dx * dx + dy * dy || 1);
  const t = Math.max(0, Math.min(1, along));
  return Math.hypot(point.x - a.x - t * dx, point.y - a.y - t * dy);
}

// How far a screen point is from the nearest handle of the Move gizmo, in pixels. Infinity when no gizmo is showing.
export function gizmoDistance(gizmo, point) {
  let nearest = Infinity;
  for (const handle of gizmo) {
    for (let i = 1; i < handle.points.length; i++) {
      nearest = Math.min(nearest, toSegment(point, handle.points[i - 1], handle.points[i]));
    }
  }
  return nearest;
}

// Taps a world point with the Move tool. With a selection up, a drag or a long press that starts near one of the gizmo's
// handles belongs to the gizmo. A tap there goes to the piece under it, but a tap that was read as something else would
// vanish without a word, so this refuses a point within its reach.
export async function tapClearOfGizmo(studio, x, y, z) {
  const point = await studio.worldPoint(x, y, z);
  const gap = gizmoDistance((await studio.diag()).gizmo, point);
  if (gap < GRAB * 2) {
    throw new Error(
      `World point (${x}, ${y}, ${z}) is ${Math.round(gap)} px from the Move gizmo, which takes touches within ` +
        `${GRAB} px of a handle; pick a spot further from the selection`,
    );
  }
  await studio.page.touchscreen.tap(point.x, point.y);
  await studio.frames();
}

// The text boxes, lists, tick boxes and buttons of an HTML dialog (a form or the inline number box), with where each sits.
export function domControls(studio, selector) {
  return studio.page.locator(`${selector} :is(input, select, button, [role=option])`).evaluateAll((elements) =>
    elements.map((element) => {
      const box = element.getBoundingClientRect();
      return { id: element.name || element.textContent, x: box.x, y: box.y, w: box.width, h: box.height };
    }),
  );
}

// The controls of an HTML dialog that are narrower or shorter than a 44 px target, by name.
export async function smallControls(studio, selector) {
  const controls = await domControls(studio, selector);
  return controls.filter((control) => control.w < TARGET || control.h < TARGET).map((control) => control.id);
}

// Types into a box of an HTML form the way a finger and a keyboard do: tap it, select what is there, type over it.
export async function typeOver(studio, selector, text) {
  await studio.page.locator(selector).tap();
  await studio.page.keyboard.press('ControlOrMeta+a');
  await studio.page.keyboard.type(text);
}

// The box of an HTML element as a zone, so it can go through the same checks as the drawn controls.
export async function domBox(studio, selector) {
  const box = await studio.page.locator(selector).boundingBox();
  if (!box) throw new Error(`Nothing on the page matches ${selector}`);
  return { id: selector, x: box.x, y: box.y, w: box.width, h: box.height };
}

// The colour drawn at one screen point, as [red, green, blue]. A picture one pixel in size is a PNG with one row of one
// pixel, whose bytes follow the row's filter byte unchanged whichever filter the encoder chose.
export async function pixelAt(studio, x, y) {
  const clip = { x: Math.round(x), y: Math.round(y), width: 1, height: 1 };
  const png = await studio.page.screenshot({ clip, scale: 'css' });
  const packed = [];
  let depth = 0;
  let kind = -1;
  for (let at = 8; at < png.length;) {
    const length = png.readUInt32BE(at);
    const type = png.toString('latin1', at + 4, at + 8);
    if (type === 'IHDR') [depth, kind] = [png[at + 16], png[at + 17]];
    if (type === 'IDAT') packed.push(png.subarray(at + 8, at + 8 + length));
    at += length + 12;
  }
  if (depth !== 8 || (kind !== 2 && kind !== 6)) throw new Error(`Unexpected PNG format: depth ${depth}, type ${kind}`);
  const row = zlib.inflateSync(Buffer.concat(packed));
  return [row[1], row[2], row[3]];
}

// Where a colour sits on the colour wheel in degrees, or null for a grey with no hue to speak of.
export function hueOf([red, green, blue]) {
  const max = Math.max(red, green, blue);
  const spread = max - Math.min(red, green, blue);
  if (max === 0 || spread / max < 0.15) return null;
  let sixth = (red - green) / spread + 4;
  if (max === red) sixth = ((green - blue) / spread + 6) % 6;
  else if (max === green) sixth = (blue - red) / spread + 2;
  return sixth * 60;
}

const rgbOf = (hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));

// Which of a few named colours a pixel is, or 'none'. `palette` maps names to hex colours, like COLOR. Light and shade
// change how bright a piece is drawn but hardly its hue, so the match is by hue, within 30 degrees.
export function colourOf(pixel, palette) {
  const hue = hueOf(pixel);
  if (hue === null) return 'none';
  let best = 'none';
  let nearest = 30;
  for (const [name, hex] of Object.entries(palette)) {
    const apart = Math.abs(hueOf(rgbOf(hex)) - hue);
    const gap = Math.min(apart, 360 - apart);
    if (gap <= nearest) [best, nearest] = [name, gap];
  }
  return best;
}

// Which of a few named colours is drawn at a screen point, or 'none'.
export async function colourAt(studio, point, palette) {
  return colourOf(await pixelAt(studio, point.x, point.y), palette);
}
