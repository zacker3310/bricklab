// Helpers for the piece-wheel tests that the shared driver does not have yet. Like the driver, they only read what the
// studio reports and move a real mouse; none of them changes the studio's state.
import { SLOTS } from './studio.js';

// The footprint and height of a rectangular piece (a brick, plate or tile) as it sits on the plate, in studs and
// plates. Mirrors dims() in dist/src/model.js: ids read depth then width, and a quarter turn swaps the two.
export function sizeOf(brick) {
  const match = /^([bpt])(\d)(\d)$/.exec(brick.part);
  if (!match) throw new Error(`sizeOf only knows bricks, plates and tiles, not "${brick.part}"`);
  const [, family, depth, width] = match;
  const turned = brick.r % 2 === 1;
  return { w: Number(turned ? depth : width), d: Number(turned ? width : depth), h: family === 'b' ? 3 : 1 };
}

// The world point in the middle of a piece's top face. The wheel opens on it, and it is a safe place to click the piece
// as long as nothing is stacked there.
export function topOf(brick) {
  const { w, d, h } = sizeOf(brick);
  return [brick.x + w / 2, brick.y + h, brick.z + d / 2];
}

// The world point to click on the bare plate so that a piece like `brick` lands with its corner at (x, z).
export function spotFor(brick, x, z) {
  const { w, d } = sizeOf(brick);
  return [x + w / 2, 0, z + d / 2];
}

async function find(studio, id) {
  const brick = (await studio.bricks()).find((other) => other.id === id);
  if (!brick) throw new Error(`No piece "${id}" in the build`);
  return brick;
}

// Clicks a screen point with the press and the release sent to the browser together. The driver's own click waits on
// the page between the two, and on a busy machine that wait can outlast the 450 ms the studio takes for a hold. The
// studio then rightly reads the click as a press and hold: on a slot or a wheel colour that keeps the action going, and
// on a piece it opens the wheel. Use this wherever a press lands on one of those. `modifiers` are held for the click.
export async function clickAt(studio, point, { modifiers = [], button = 'left' } = {}) {
  for (const key of modifiers) await studio.page.keyboard.down(key);
  await studio.page.mouse.click(point.x, point.y, { button });
  for (const key of modifiers) await studio.page.keyboard.up(key);
  await studio.frames();
}

// Clicks a world point that lies on a piece, such as a side face when something is stacked on its top.
export async function clickSpot(studio, x, y, z, options = {}) {
  await clickAt(studio, await studio.worldPoint(x, y, z), options);
}

// Clicks a piece on its top face, wherever it is now.
export async function clickPiece(studio, id, options = {}) {
  await clickSpot(studio, ...topOf(await find(studio, id)), options);
}

// Clicks a slot of the open wheel.
export async function pickSlot(studio, name, options = {}) {
  await clickAt(studio, await studio.slotPoint(name), options);
}

// Clicks a colour of the open colour ring.
export async function pickColour(studio, color, options = {}) {
  await clickAt(studio, await studio.pointOn(`wheelcolor:${color}`), options);
}

// Clicks a piece and waits for the wheel to be open and laid out on it. A left click needs the Select tool in hand; a
// right click works with any tool. Returns diagnostics with the wheel open.
export async function openWheel(studio, id, options = {}) {
  await clickPiece(studio, id, options);
  return studio.until(
    (d) => d.wheel?.id === id && d.zones.some((zone) => zone.id === 'wheel:close'),
    `the wheel to open on piece "${id}"`,
  );
}

// Moves the pointer onto a wheel slot without pressing, so the hint line describes it.
export async function hoverSlot(studio, name) {
  const point = await studio.slotPoint(name);
  await studio.page.mouse.move(point.x, point.y);
  await studio.frames();
}

// Presses on a piece and flicks toward a slot, letting go a little way out, all in one motion. The flick is short
// enough to end over the wheel's centre, so the pointer never rests on a slot.
export async function flick(studio, id, name, options = {}) {
  const from = await studio.worldPoint(...topOf(await find(studio, id)));
  const angle = -Math.PI / 2 + (SLOTS.indexOf(name) * Math.PI) / 4;
  const to = { x: from.x + 30 * Math.cos(angle), y: from.y + 30 * Math.sin(angle) };
  await studio.drag(from, to, { steps: 4, ...options });
}

// Presses the mouse on a screen point and keeps it down without moving. Returns whether the wheel was open `early` and
// `late` milliseconds into the press. Both are read by timers on the page's own clock that the press itself starts: the
// early one just before the studio handles the press and the late one just after. Timers fire in the order they fall
// due, so each look lands on the right side of the studio's own hold timer however busy the machine is. The button is
// still down afterwards; the caller lets go.
export async function holdForWheel(studio, point, early, late) {
  await studio.page.mouse.move(point.x, point.y);
  await studio.page.evaluate(
    ({ early, late }) => {
      window.e2eHold = new Promise((resolve) => {
        const open = {};
        const look = (when, ms) =>
          setTimeout(() => {
            open[when] = !!window.bricklabDiagnostics().wheel;
            if (when === 'late') resolve(open);
          }, ms);
        addEventListener('pointerdown', () => look('early', early), { capture: true, once: true });
        addEventListener('pointerdown', () => look('late', late), { once: true });
      });
    },
    { early, late },
  );
  await studio.page.mouse.down();
  return studio.page.evaluate(() => window.e2eHold);
}

// Makes the studio's hold timer, the only one it sets for 450 ms, run as soon as the press is handled ('early') or not at
// all ('never'). That stands for a page that stalls in the middle of a press: its timers and its input then run in any
// order, while the events still say when the press and the release really happened. Call it before studio.open().
export async function skewHoldTimer(studio, when) {
  await studio.page.addInitScript((when) => {
    const setTimer = window.setTimeout;
    window.e2eHolds = 0;
    window.setTimeout = (run, ms, ...rest) => {
      if (ms !== 450) return setTimer(run, ms, ...rest);
      window.e2eHolds++;
      if (when === 'early') queueMicrotask(run);
      return 0;
    };
  }, when);
}

// How many times the studio has set its hold timer since `skewHoldTimer`.
export const holdTimers = (studio) => studio.page.evaluate(() => window.e2eHolds);

// Presses the mouse on a piece that stands on the plate and at once drags it a little way down the screen, keeping the
// button down: a press that becomes a drag well inside the half second a hold takes. The driver sends press and movement
// together and makes the press again if the studio read it as a hold all the same. Returns where the pointer is, for
// studio.letGo. Letting go there is harmless: straight below the piece is Lower, which a piece on the plate does not
// offer.
export async function pressAndDragAway(studio, id) {
  const point = await studio.worldPoint(...topOf(await find(studio, id)));
  const away = { x: point.x, y: point.y + 30 };
  await studio.page.mouse.move(point.x, point.y);
  await studio.pressAndMove(point, away);
  return away;
}

// Presses a screen point, keeps the button down long enough for the studio to count the press as held, and lets go.
// The studio shows nothing while a slot or a colour is held, so there is no state to wait on; the wait runs on the
// page's own clock instead, after the press, so the studio's hold timer has fired by the time the button comes up.
export async function pressAndHold(studio, point) {
  await studio.page.mouse.move(point.x, point.y);
  await studio.page.mouse.down();
  await pageWait(studio, 700);
  await studio.page.mouse.up();
  await studio.frames();
}

// Lets time pass on the page's own clock. Any timer the studio started earlier that was due sooner has fired by the
// time this returns, however busy the machine is. Use it only where the studio shows nothing to wait on.
export function pageWait(studio, ms) {
  return studio.page.evaluate((ms) => new Promise((resolve) => setTimeout(resolve, ms)), ms);
}

// The slots of the open wheel that are dimmed right now, clockwise from the top.
export function unavailable(d) {
  return SLOTS.filter((name) => d.zones.find((zone) => zone.id === `slot:${name}`).disabled);
}

// Every Undo button on screen. The toolbar's comes first; while a toast offers Undo, its button is the second.
export function undoZones(d) {
  return d.zones.filter((zone) => zone.id === 'undo');
}

// The studio draws its words (toasts, the hint line, labels) into textures, so there is no text in the page to read and
// diagnostics does not report them. This listens to the browser's own text drawing instead and notes every string the
// studio prints, and how wide it came out. It only listens. Call it before studio.open().
export async function listenForWords(studio) {
  await studio.page.addInitScript(() => {
    const words = [];
    const widths = {};
    const fillText = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (text, ...rest) {
      words.push(String(text));
      widths[text] = this.measureText(text).width;
      return fillText.call(this, text, ...rest);
    };
    window.e2eWords = words;
    window.e2eWidths = widths;
  });
}

// How many times the studio has printed exactly this text since the page loaded. The studio prints a text once for
// each place it shows in (the hint line, a toast, a label) and then reuses the print, so 0 means it was never shown and
// 2 means it was shown in two places. Poll it: the print happens on the frame after the studio decides what to say.
export async function timesPrinted(studio, text) {
  const words = await studio.page.evaluate(() => window.e2eWords && [...window.e2eWords]);
  if (!words) throw new Error('Call listenForWords(studio) before studio.open() to read what the studio prints');
  return words.filter((word) => word === text).length;
}

// How wide this text came out when the studio last printed it, in pixels.
export const printedWidth = (studio, text) => studio.page.evaluate((text) => window.e2eWidths[text], text);
