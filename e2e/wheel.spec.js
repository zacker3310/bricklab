// The piece wheel holds every per-piece action. These tests open it each way a person can, pick every action with the
// mouse, the keyboard and a flick, and check the document and the studio's reported state after each step.
import { test, expect, shape, COLOR, RING, SLOTS, wordsBegin, overView } from './support/studio.js';
import {
  clickAt,
  clickPiece,
  clickSpot,
  flick,
  holdForWheel,
  holdTimers,
  hoverSlot,
  listenForWords,
  openWheel,
  pageWait,
  pickColour,
  pickSlot,
  pressAndDragAway,
  pressAndHold,
  printedWidth,
  skewHoldTimer,
  spotFor,
  timesPrinted,
  topOf,
  unavailable,
  undoZones,
} from './support/wheel.js';
import { AIM, coloursAt } from './support/build.js';
import { gesture } from './support/move.js';

const piece = (id, part, x, y, z, color = COLOR.sunflower, r = 0) => ({ id, part, x, y, z, r, color });
// A project as an earlier visit would have left it on this device.
const bench = (...bricks) => ({ format: 'bricklab', version: 1, name: 'Wheel bench', bricks });
const UNTOUCHED = { undo: 0, redo: 0 };
const TOOLS = [
  ['build', 'Build'],
  ['select', 'Select'],
  ['transform', 'Move'],
  ['measure', 'Measure'],
];
const title = (slot) => slot[0].toUpperCase() + slot.slice(1);
// Why the studio refuses an edit. Mirrors COPY_LOCKED and UNHELD in dist/src/model.js.
const LOCKED = 'This piece comes from a pattern. Edit its source, or dissolve the pattern first.';
const UNHELD = 'Nothing is holding this up. Rest it on the plate or on another piece.';

// Three bricks far enough apart that one's wheel never covers another.
const trio = () => [
  piece('a', 'b22', 0, 0, 0),
  piece('b', 'b22', 8, 0, -8, COLOR.ocean),
  piece('c', 'b22', -8, 0, 8, COLOR.leaf),
];

// Waits until the studio has printed `text` in exactly `times` places.
const expectPrinted = (studio, text, times = 1) =>
  expect.poll(() => timesPrinted(studio, text), { message: `"${text}" printed on screen` }).toBe(times);

const wheelIsOpen = (id) => (d) => d.wheel?.id === id && d.zones.some((zone) => zone.id === 'wheel:close');

// The wheel reports the screen point of the top of its piece. Allow a pixel or so: the report is rounded, and the wheel
// follows a moving piece one frame behind. Returns diagnostics with the wheel in place.
async function expectWheelOn(studio, id) {
  const brick = (await studio.bricks()).find((other) => other.id === id);
  const top = await studio.screen(...topOf(brick));
  return studio.until(
    (d) => d.wheel?.id === id && Math.abs(d.wheel.x - top.x) < 2 && Math.abs(d.wheel.y - top.y) < 2,
    `the wheel to sit on piece "${id}"`,
  );
}

// ---- Opening and closing ----

test('with Select, clicking a piece opens the wheel on it', async ({ studio }) => {
  // Many steps on one page: allow extra time when the machine is busy.
  test.slow();
  const near = piece('near', 'b24', 0, 0, 0);
  const far = piece('far', 'b22', 8, 0, -8, COLOR.ocean);
  await studio.open({ project: bench(near, far) });
  await studio.click('tool:select');

  // The bare plate is not a piece, so nothing opens there.
  await studio.clickWorld(-8, 0, 8);
  expect((await studio.diag()).wheel).toBeNull();

  // Wherever the piece is clicked, here near a corner of its top, the wheel centres on the piece.
  const corner = { far: [8.4, 3, -7.6], near: [0.4, 3, 0.4] };
  for (const brick of [far, near]) {
    await clickSpot(studio, ...corner[brick.id]);
    await studio.until(wheelIsOpen(brick.id), `the wheel to open on the piece "${brick.id}"`);
    const opened = await expectWheelOn(studio, brick.id);
    expect(opened.selected).toBe(brick.id);
    // All eight actions and the centre are laid out around the piece, and the colour ring is not out yet.
    expect(opened.zones.filter((zone) => zone.id.startsWith('slot:')).map((zone) => zone.id.slice(5))).toEqual(SLOTS);
    expect(opened.wheel.ring).toBe(false);
    expect(opened.zones.some((zone) => zone.id.startsWith('wheelcolor:'))).toBe(false);
    const centre = await studio.zone('wheel:close');
    expect(Math.abs(centre.cx - opened.wheel.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(centre.cy - opened.wheel.y)).toBeLessThanOrEqual(1);
    await studio.press('Escape');
    await studio.until((d) => !d.wheel, 'the wheel to close');
  }

  const end = await studio.diag();
  expect(end.project.bricks).toEqual([near, far]);
  expect(end.history).toEqual(UNTOUCHED);
});

test('opening the wheel with Build in hand puts the aim at the brick under it away', async ({ studio }) => {
  const plate = piece('a', 'p66', -3, 0, -3, COLOR.stone);
  await studio.open({ project: bench(plate) });
  // Close enough that the wheel, which opens in the middle of the plate, leaves the corner of the plate to be seen.
  for (let zooms = 0; zooms < 4; zooms++) await studio.click('plus');
  const corner = [
    [2.5, 1, -2.5],
    [2.5, 1, -1.5],
  ];
  const aimed = () => coloursAt(studio, corner, { stud: AIM.stud, ghost: COLOR.sunflower });
  await studio.hoverWorld(2, 1, -2);
  expect((await studio.diag()).snapWhy).toBe('Locks 6 studs onto Plate 6 × 6');
  expect(await aimed()).toEqual(['stud', 'stud']);
  // The pointer does not move again once the wheel is open, so opening it is what has to clear the aim.
  await clickSpot(studio, 2, 1, -2, { button: 'right' });
  const opened = await studio.until(wheelIsOpen('a'), 'the wheel to open on the plate');
  expect(opened.snapWhy).toBe('');
  expect(await aimed()).toEqual(['none', 'none']);
});

for (const [tool, label] of TOOLS) {
  test(`with ${label}, right-clicking a piece opens its wheel and does nothing else`, async ({ studio }) => {
    const brick = piece('a', 'b24', 0, 0, 0);
    await studio.open({ project: bench(brick) });
    await studio.click(`tool:${tool}`);

    // The bare plate is not a piece: a right-click there opens nothing and places nothing.
    await studio.clickWorld(-8, 0, 8, { button: 'right' });
    const bare = await studio.diag();
    expect(bare.wheel).toBeNull();
    expect(bare.project.bricks).toEqual([brick]);

    const opened = await openWheel(studio, 'a', { button: 'right' });
    expect(opened.tool).toBe(tool);
    // No brick was stacked on it, and it was neither selected for the Move tool nor measured.
    expect(opened.project.bricks).toEqual([brick]);
    expect(opened.history).toEqual(UNTOUCHED);
    expect(opened.sel).toEqual([]);
    expect(opened.measure).toEqual([]);
  });

  test(`with ${label}, holding the mouse still on a piece for half a second opens its wheel`, async ({ studio }) => {
    const brick = piece('a', 'b24', 0, 0, 0);
    await studio.open({ project: bench(brick) });
    await studio.click(`tool:${tool}`);
    // The wheel comes up while the button is still down, about half a second into the press: it is not there yet
    // after 350 ms, as it would be had the press itself opened it, and it is there by 600 ms.
    const point = await studio.worldPoint(...topOf(brick));
    expect(await holdForWheel(studio, point, 350, 600)).toEqual({ early: false, late: true });
    expect((await studio.diag()).wheel?.id).toBe('a');
    await studio.page.mouse.up();
    await studio.frames();
    // Letting go leaves it open and does nothing the tool would do on a click.
    const released = await studio.diag();
    expect(released.wheel?.id).toBe('a');
    expect(released.tool).toBe(tool);
    expect(released.project.bricks).toEqual([brick]);
    expect(released.history).toEqual(UNTOUCHED);
    expect(released.sel).toEqual([]);
    expect(released.measure).toEqual([]);
  });
}

// Holds the left button on a piece until its wheel opens, presses `keys` with the button still down, lets go, and
// returns what the studio then reports.
async function holdThenPress(studio, id, ...keys) {
  const brick = (await studio.bricks()).find((other) => other.id === id);
  await holdForWheel(studio, await studio.worldPoint(...topOf(brick)), 350, 600);
  await studio.until(wheelIsOpen(id), 'the wheel to open under the held mouse');
  for (const key of keys) await studio.press(key);
  await studio.page.mouse.up();
  await studio.frames();
  return studio.diag();
}

test('a wheel closed with Esc while the button is held stays closed when it comes up', async ({ studio }) => {
  // Four holds on one page: allow extra time when the machine is busy.
  test.slow();
  const brick = piece('a', 'b24', 0, 0, 0);
  await studio.open({ project: bench(brick) });
  for (const [tool, label] of TOOLS) {
    await studio.click(`tool:${tool}`);
    const released = await holdThenPress(studio, 'a', 'Escape');
    expect(released.wheel, `with ${label}`).toBeNull();
    // Nor does letting go do what a click with the tool would.
    expect(released.tool).toBe(tool);
    expect(released.project.bricks).toEqual([brick]);
    expect(released.history).toEqual(UNTOUCHED);
    expect(released.sel).toEqual([]);
    expect(released.measure).toEqual([]);
  }
});

test('a wheel closed with Esc while the right button is held stays closed when it comes up', async ({ studio }) => {
  const brick = piece('a', 'b24', 0, 0, 0);
  await studio.open({ project: bench(brick) });
  const point = await studio.worldPoint(...topOf(brick));
  await studio.page.mouse.move(point.x, point.y);
  await studio.page.mouse.down({ button: 'right' });
  await studio.until(wheelIsOpen('a'), 'the wheel to open under the held right button');
  await studio.press('Escape');
  await studio.page.mouse.up({ button: 'right' });
  await studio.frames();
  const released = await studio.diag();
  expect(released.wheel).toBeNull();
  expect(released.history).toEqual(UNTOUCHED);
});

// How many of the lines the studio has printed so far end with this text. A hint starts with where the piece would snap.
const hintsWith = (studio, text) =>
  studio.page.evaluate((text) => window.e2eWords.filter((word) => word.endsWith(text)).length, text);

test('Esc with a piece in hand says what it did: a moved piece is put back, a copy is cancelled', async ({
  studio,
}) => {
  await listenForWords(studio);
  const brick = piece('a', 'b24', 0, 0, 0);
  await studio.open({ project: bench(brick) });
  for (const [slot, hint, said] of [
    ['move', 'Esc puts it back', 'Put back'],
    ['copy', 'Esc cancels', 'Copy cancelled'],
  ]) {
    await openWheel(studio, 'a', { button: 'right' });
    await pickSlot(studio, slot);
    expect((await studio.diag()).carry.mode).toBe(slot);
    await expect.poll(() => hintsWith(studio, hint), `the hint with ${slot}`).toBeGreaterThan(0);
    expect(await timesPrinted(studio, said)).toBe(0);
    await studio.press('Escape');
    expect((await studio.diag()).carry).toBeNull();
    await expect.poll(() => timesPrinted(studio, said), said).toBeGreaterThan(0);
  }
  expect(await studio.bricks()).toEqual([brick]);
});

test('an action picked with a key while the button is held is not followed by the wheel when it comes up', async ({
  studio,
}) => {
  // Five holds on one page: allow extra time when the machine is busy.
  test.slow();
  const brick = piece('a', 'b22', 0, 0, 0);
  await studio.open({ project: bench(brick) });

  const used = await holdThenPress(studio, 'a', 'u');
  expect(used.wheel).toBeNull();
  expect(used.tool).toBe('build');
  const building = await holdThenPress(studio, 'a', 'b');
  expect(building.wheel).toBeNull();
  const copying = await holdThenPress(studio, 'a', 'd');
  expect(copying.wheel).toBeNull();
  expect(copying.carry.mode).toBe('copy');
  await studio.press('Escape');
  const restored = await holdThenPress(studio, 'a', 'x', 'Control+z');
  expect(restored.wheel).toBeNull();
  expect(restored.project.bricks).toEqual([brick]);
  expect(restored.history).toEqual({ undo: 0, redo: 1 });

  // With the piece in hand there is no wheel over it, so the first click puts it down.
  const moving = await holdThenPress(studio, 'a', 'm');
  expect(moving.wheel).toBeNull();
  expect(moving.carry.mode).toBe('move');
  await studio.clickWorld(...spotFor(brick, -8, 6));
  const dropped = await studio.until((d) => d.history.undo === 1, 'the first click to put the piece down');
  expect(dropped.carry).toBeNull();
  expect(dropped.project.bricks).toEqual([{ ...brick, x: -8, z: 6 }]);
});

test('after a long press, sliding to a slot and letting go picks it', async ({ studio }) => {
  const brick = piece('a', 'b22', 0, 0, 0);
  await studio.open({ project: bench(brick) });
  const point = await studio.worldPoint(...topOf(brick));
  await holdForWheel(studio, point, 350, 600);
  await studio.until(wheelIsOpen('a'), 'the wheel to open under the held mouse');
  // Rotate sits to the right. Slide onto it with the button still down, then let go.
  await studio.page.mouse.move(point.x + 60, point.y, { steps: 6 });
  await studio.page.mouse.up();
  const picked = await studio.until((d) => d.history.undo === 1, 'Rotate to be picked on release');
  expect(picked.project.bricks).toEqual([{ ...brick, r: 1 }]);
  expect(picked.undoLabel).toBe('Rotate Brick 2 × 2');
  expect(picked.wheel.id).toBe('a');
  expect(picked.tool).toBe('build');
});

test('a press that drags away from a piece pans the view and never opens the wheel', async ({ studio }) => {
  // On a busy machine the press may have to be made more than once: allow extra time.
  test.slow();
  const brick = piece('a', 'b24', 0, 0, 0);
  await studio.open({ project: bench(brick) });
  const before = await studio.settled();
  const away = await pressAndDragAway(studio, 'a');
  // Keep the button down well past the half second a still press needs. The press moved, so it is not a hold.
  await pageWait(studio, 700);
  expect((await studio.diag()).wheel).toBeNull();
  await studio.letGo(away);
  const after = await studio.settled();
  expect(after.wheel).toBeNull();
  expect(after.project.bricks).toEqual([brick]);
  expect(after.history).toEqual(UNTOUCHED);
  // The drag moved the view instead.
  expect(after.camera.target).not.toEqual(before.camera.target);
});

test('a click is a click even when the hold timer runs before the release is handled', async ({ studio }) => {
  // Many steps on one page: allow extra time when the machine is busy.
  test.slow();
  const brick = piece('a', 'b22', 0, 0, 0);
  const top = topOf(brick);
  await skewHoldTimer(studio, 'early');
  await studio.open({ project: bench(brick) });

  // With Build the click stacks a brick. With Move it selects the piece, and with Measure it picks it.
  await clickSpot(studio, ...top);
  expect(await holdTimers(studio)).toBe(1);
  const stacked = await studio.until((d) => d.pieces === 2, 'the click to place a brick');
  expect(stacked.wheel).toBeNull();
  await studio.press('Control+z');
  await studio.until((d) => d.pieces === 1, 'undo to take the brick back');
  await studio.click('tool:transform');
  await clickSpot(studio, ...top);
  const selected = await studio.until((d) => d.sel.length, 'the click to select the piece');
  expect(selected.sel).toEqual(['a']);
  expect(selected.wheel).toBeNull();
  await studio.click('tool:measure');
  await clickSpot(studio, ...top);
  const measured = await studio.until((d) => d.measure.length, 'the click to pick the piece');
  expect(measured.measure).toEqual(['a']);
  expect(measured.wheel).toBeNull();

  // With Select it opens the wheel, and a click on a slot applies it once without keeping it going.
  await studio.click('tool:select');
  await openWheel(studio, 'a');
  await pickSlot(studio, 'raise');
  const raised = await studio.until((d) => d.project.bricks[0].y === 1, 'the click to raise the piece');
  expect(raised.sticky).toBeNull();
  expect(raised.wheel?.id).toBe('a');
  expect(await holdTimers(studio)).toBe(5);
});

// Presses on a piece, drags down and to the left, where its wheel has Delete, and lets go, all in a moment.
async function quickDragToDelete(studio, brick) {
  const from = await studio.worldPoint(...topOf(brick));
  const to = { x: from.x - 45, y: from.y + 45 };
  await gesture(studio, [[0, from], [40, to], [80]], { pointer: 'mouse' });
}

test('a quick drag from a piece picks nothing on the wheel, even when the hold timer runs first', async ({
  studio,
}) => {
  const brick = piece('a', 'b22', 0, 0, 0);
  await skewHoldTimer(studio, 'early');
  await studio.open({ project: bench(brick) });
  await quickDragToDelete(studio, brick);
  const after = await studio.diag();
  expect(await holdTimers(studio)).toBe(1);
  expect(after.project.bricks).toEqual([brick]);
  expect(after.history).toEqual(UNTOUCHED);
  expect(after.wheel).toBeNull();
});

test('with Select the same quick drag is a flick and picks its slot', async ({ studio }) => {
  const brick = piece('a', 'b22', 0, 0, 0);
  await skewHoldTimer(studio, 'early');
  await studio.open({ project: bench(brick) });
  await studio.click('tool:select');
  await quickDragToDelete(studio, brick);
  const flicked = await studio.until((d) => d.history.undo === 1, 'the flick to pick Delete');
  expect(await holdTimers(studio)).toBe(1);
  expect(flicked.pieces).toBe(0);
  expect(flicked.wheel).toBeNull();
});

test('a press held long enough opens the wheel on release, even when the hold timer has not run', async ({
  studio,
}) => {
  const brick = piece('a', 'b22', 0, 0, 0);
  await skewHoldTimer(studio, 'never');
  await studio.open({ project: bench(brick) });
  await pressAndHold(studio, await studio.worldPoint(...topOf(brick)));
  const held = await studio.until((d) => d.wheel || d.pieces > 1, 'the release to be handled');
  expect(held.wheel?.id).toBe('a');
  expect(held.project.bricks).toEqual([brick]);
});

test('a press that strays from its spot and comes back is not a hold, however long it lasts', async ({ studio }) => {
  const brick = piece('a', 'b22', 0, 0, 0);
  // With no timer, only the release can take the press for a hold.
  await skewHoldTimer(studio, 'never');
  await studio.open({ project: bench(brick) });
  await studio.click('tool:measure');
  const at = await studio.worldPoint(...topOf(brick));
  await gesture(studio, [[0, at], [50, { x: at.x, y: at.y + 30 }], [100, at], [700]], { pointer: 'mouse' });
  const after = await studio.until((d) => d.wheel || d.measure.length, 'the release to be handled');
  expect(after.wheel).toBeNull();
  expect(after.measure).toEqual(['a']);
});

test.describe('with a finger', () => {
  test.use({ hasTouch: true });

  test('a tap keeps the aimed ghost when the hold timer runs before the finger is seen to lift', async ({ studio }) => {
    const brick = piece('a', 'b24', 0, 0, 0);
    await skewHoldTimer(studio, 'early');
    await studio.open({ project: bench(brick) });
    await studio.tapWorld(-6, 0, 8);
    const aimed = await studio.until((d) => d.aim, 'the first tap to aim');
    await studio.tapWorld(...topOf(brick));
    const moved = await studio.until((d) => d.wheel || d.aim?.y === 3, 'the second tap to aim on top of the brick');
    expect(await holdTimers(studio)).toBe(1);
    expect(moved.wheel).toBeNull();
    expect(moved.aim).toMatchObject({ x: 0, y: 3, z: 0, r: aimed.aim.r, ok: true });
    expect(moved.pieces).toBe(1);
    // The third tap is low on the front of the ghost. The brick shows through there, so this press as well opens a wheel
    // that has to go again, and the ghost has to be back for the tap to put it down.
    await studio.tapWorld(2, 3.4, 2);
    const placed = await studio.until((d) => d.wheel || d.pieces === 2, 'the third tap to put the ghost down');
    expect(await holdTimers(studio)).toBe(2);
    expect(placed.wheel).toBeNull();
    expect(placed.aim).toBeNull();
    expect(shape(placed.project.bricks[1])).toEqual(shape({ ...brick, y: 3 }));
    expect(placed.history).toEqual({ undo: 1, redo: 0 });
  });
});

test('clicking the centre of the wheel closes it, and so does Esc', async ({ studio }) => {
  const brick = piece('a', 'b24', 0, 0, 0);
  await studio.open({ project: bench(brick) });
  await studio.click('tool:select');

  await openWheel(studio, 'a');
  await studio.click('wheel:close');
  const closed = await studio.until((d) => !d.wheel, 'a click on the centre to close the wheel');
  expect(closed.selected).toBeNull();
  expect(closed.zones.some((zone) => zone.id.startsWith('slot:'))).toBe(false);

  await openWheel(studio, 'a');
  await studio.press('Escape');
  const escaped = await studio.until((d) => !d.wheel, 'Esc to close the wheel');
  expect(escaped.selected).toBeNull();
  expect(escaped.project.bricks).toEqual([brick]);
  expect(escaped.history).toEqual(UNTOUCHED);
});

test('clicking outside the wheel closes it without placing or picking anything', async ({ studio }) => {
  const brick = piece('a', 'b24', 0, 0, 0);
  const other = piece('b', 'b22', 8, 0, -8, COLOR.ocean);
  await studio.open({ project: bench(brick, other) });

  // With Build in hand a click on the plate would place a brick. While the wheel is open it only closes the wheel.
  await openWheel(studio, 'a', { button: 'right' });
  await studio.clickWorld(-8, 0, 8);
  const closed = await studio.until((d) => !d.wheel, 'a click on the plate to close the wheel');
  expect(closed.project.bricks).toEqual([brick, other]);
  expect(closed.history).toEqual(UNTOUCHED);
  expect(closed.selected).toBeNull();

  // With Select a click on a piece would open its wheel. While another wheel is open it only closes that one.
  await studio.click('tool:select');
  await openWheel(studio, 'a');
  await clickPiece(studio, 'b');
  const again = await studio.until((d) => !d.wheel, 'a click on another piece to close the wheel');
  expect(again.selected).toBeNull();
  expect(again.project.bricks).toEqual([brick, other]);
});

test('the wheel closes when its piece is undone away', async ({ studio }) => {
  await studio.open();
  await studio.clickWorld(2, 0, 1);
  const placed = await studio.until((d) => d.pieces === 1, 'a brick to be placed');
  await openWheel(studio, placed.project.bricks[0].id, { button: 'right' });
  await studio.press('Control+z');
  const gone = await studio.until((d) => d.pieces === 0 && !d.wheel, 'the wheel to close with its piece');
  expect(gone.selected).toBeNull();
  expect(gone.zones.some((zone) => zone.id.startsWith('slot:'))).toBe(false);
});

test('the wheel follows its piece as the view zooms, and slides inward at the window edge', async ({ studio }) => {
  const brick = piece('a', 'b22', 12, 0, -12);
  await studio.open({ project: bench(brick) });
  await openWheel(studio, 'a', { button: 'right' });
  const { width } = studio.viewport();

  // Zoom in until the piece is nearer the right edge than the wheel is wide. The wheel keeps reporting the piece.
  let followed = await expectWheelOn(studio, 'a');
  for (let zooms = 0; followed.wheel.x < width - 90 && zooms < 8; zooms++) {
    await studio.click('plus');
    followed = await expectWheelOn(studio, 'a');
  }
  expect(followed.wheel.x).toBeGreaterThan(width - 90);
  expect(followed.wheel.x).toBeLessThan(width);

  // The ring itself has slid left just far enough to stay on screen, and has not moved up or down.
  const ring = followed.zones.find((zone) => zone.id === 'slot:raise');
  const gap = width - (ring.x + ring.w);
  expect(gap).toBeGreaterThanOrEqual(0);
  expect(gap).toBeLessThanOrEqual(16);
  expect(Math.abs(ring.y + ring.h / 2 - followed.wheel.y)).toBeLessThanOrEqual(1);

  // Its slots work where they are drawn.
  await pickSlot(studio, 'rotate');
  const turned = await studio.until((d) => d.history.undo === 1, 'Rotate to apply at the edge');
  expect(turned.project.bricks).toEqual([{ ...brick, r: 1 }]);
});

// ---- The eight actions, picked with a click ----

test('Raise, Lower and Rotate apply at once, keep the wheel open and are one undo step each', async ({ studio }) => {
  const brick = piece('a', 'b24', 0, 0, 0);
  await studio.open({ project: bench(brick) });
  await studio.click('tool:select');
  await openWheel(studio, 'a');

  const picks = [
    ['raise', { y: 1 }],
    ['raise', { y: 2 }],
    ['rotate', { r: 1 }],
    ['lower', { y: 1 }],
  ];
  const states = [brick];
  for (const [slot, change] of picks) {
    await pickSlot(studio, slot);
    states.push({ ...states.at(-1), ...change });
    // The wheel is still open, and it has moved with the piece.
    const applied = await expectWheelOn(studio, 'a');
    expect(applied.sticky).toBeNull();
    expect(applied.project.bricks, `after ${slot}`).toEqual([states.at(-1)]);
    expect(applied.history).toEqual({ undo: states.length - 1, redo: 0 });
    expect(applied.undoLabel).toBe(`${title(slot)} Brick 2 × 4`);
  }

  // Each undo takes back exactly one of them, newest first, and the wheel stays on the piece.
  for (let left = picks.length - 1; left >= 0; left--) {
    await studio.press('Control+z');
    const undone = await expectWheelOn(studio, 'a');
    expect(undone.project.bricks, `with ${left} steps left`).toEqual([states[left]]);
    expect(undone.history).toEqual({ undo: left, redo: picks.length - left });
  }
});

test('Lower is unavailable for a piece on the plate and says why', async ({ studio }) => {
  const brick = piece('a', 'b24', 0, 0, 0);
  const why = 'Lower: The plate is in the way';
  await listenForWords(studio);
  await studio.open({ project: bench(brick) });
  await studio.click('tool:select');
  const opened = await openWheel(studio, 'a');
  expect(unavailable(opened)).toEqual(['lower']);

  // The hint line gives the reason as soon as the pointer is on the dimmed slot.
  expect(await timesPrinted(studio, why)).toBe(0);
  await hoverSlot(studio, 'lower');
  await expectPrinted(studio, why, 1);
  // Clicking it says so again in a toast, and changes nothing.
  await pickSlot(studio, 'lower');
  await expectPrinted(studio, why, 2);
  const refused = await studio.diag();
  expect(refused.project.bricks).toEqual([brick]);
  expect(refused.history).toEqual(UNTOUCHED);
  expect(refused.wheel.id).toBe('a');

  // One plate up there is room below, so Lower is offered and brings the piece back down.
  await pickSlot(studio, 'raise');
  await studio.until((d) => d.project.bricks[0].y === 1 && !unavailable(d).length, 'Lower to be offered once raised');
  await pickSlot(studio, 'lower');
  const lowered = await studio.until(
    (d) => d.project.bricks[0].y === 0 && unavailable(d).length,
    'Lower to apply and be dimmed again',
  );
  expect(lowered.project.bricks).toEqual([brick]);
  expect(unavailable(lowered)).toEqual(['lower']);
  expect(lowered.history).toEqual({ undo: 2, redo: 0 });
});

test('the Lower keys give the same reason on the plate as a click does', async ({ studio }) => {
  const brick = piece('a', 'b24', 0, 0, 0);
  await listenForWords(studio);
  await studio.open({ project: bench(brick) });
  await studio.click('tool:select');
  await openWheel(studio, 'a');
  for (const key of ['[', '5']) await studio.press(key);
  await expectPrinted(studio, 'Lower: The plate is in the way');
  expect(await timesPrinted(studio, 'Lower: Outside the build plate')).toBe(0);
  const refused = await studio.diag();
  expect(refused.project.bricks).toEqual([brick]);
  expect(refused.wheel.id).toBe('a');
});

test('a piece on top dims Raise and a neighbour dims Rotate, and each says why', async ({ studio }) => {
  const low = piece('low', 'b11', 0, 0, 0);
  const high = piece('high', 'b11', 0, 3, 0, COLOR.coral);
  const bar = piece('bar', 'b12', 8, 0, -8, COLOR.ocean);
  const post = piece('post', 'b11', 8, 0, -7, COLOR.leaf);
  await listenForWords(studio);
  await studio.open({ project: bench(low, high, bar, post) });
  await studio.click('tool:select');

  // The brick above hides the top of the low one, so click its front face.
  await clickSpot(studio, 0.5, 1.5, 1);
  const onLow = await studio.until(wheelIsOpen('low'), 'the wheel to open on the low brick');
  expect(unavailable(onLow)).toEqual(['raise', 'lower']);
  await hoverSlot(studio, 'raise');
  await expectPrinted(studio, 'Raise: Space is occupied by a brick 1 × 1', 1);
  await pickSlot(studio, 'raise');
  await expectPrinted(studio, 'Raise: Space is occupied by a brick 1 × 1', 2);
  expect((await studio.diag()).history).toEqual(UNTOUCHED);
  await studio.press('Escape');

  // Turning the 1 × 2 would swing it into the post beside it.
  const onBar = await openWheel(studio, 'bar');
  expect(unavailable(onBar)).toEqual(['rotate', 'lower']);
  await hoverSlot(studio, 'rotate');
  await expectPrinted(studio, 'Rotate: Space is occupied by a brick 1 × 1', 1);
  await pickSlot(studio, 'rotate');
  await expectPrinted(studio, 'Rotate: Space is occupied by a brick 1 × 1', 2);
  const refused = await studio.diag();
  expect(refused.project.bricks).toEqual([low, high, bar, post]);
  expect(refused.history).toEqual(UNTOUCHED);
});

test('Paint opens the colour ring, a colour paints the piece and closes the wheel, and undo takes it back', async ({
  studio,
}) => {
  const brick = piece('a', 'b24', 0, 0, 0);
  await listenForWords(studio);
  await studio.open({ project: bench(brick) });
  await studio.click('tool:select');
  await openWheel(studio, 'a');

  await pickSlot(studio, 'paint');
  const ring = await studio.until(
    (d) => d.wheel?.ring && d.zones.some((zone) => zone.id.startsWith('wheelcolor:')),
    'the colour ring to open',
  );
  // The ring offers eleven colours and the page with all of them, and nothing is painted until one is picked.
  const offered = ring.zones.filter((zone) => zone.id.startsWith('wheelcolor:')).map((zone) => zone.id);
  expect(offered).toEqual(RING);
  expect(ring.project.bricks).toEqual([brick]);
  expect(ring.history).toEqual(UNTOUCHED);

  await pickColour(studio, COLOR.coral);
  const painted = await studio.until((d) => d.history.undo === 1, 'the piece to be painted');
  expect(painted.project.bricks).toEqual([{ ...brick, color: COLOR.coral }]);
  expect(painted.wheel).toBeNull();
  expect(painted.sticky).toBeNull();
  expect(painted.undoLabel).toBe('Paint Brick 2 × 4');
  await expectPrinted(studio, 'Painted Coral');

  // Undo brings the old colour back.
  await studio.press('Control+z');
  const undone = await studio.until((d) => d.history.undo === 0, 'undo to take the paint back');
  expect(undone.project.bricks).toEqual([brick]);
  expect(undone.history).toEqual({ undo: 0, redo: 1 });
  expect(undone.redoLabel).toBe('Paint Brick 2 × 4');
});

test('Copy picks up a copy and a click places it', async ({ studio }) => {
  // Not the piece, colour or turn the Build tool starts with, so the copy can only have come from this piece.
  const brick = piece('a', 'p24', 0, 0, 0, COLOR.lilac, 1);
  await studio.open({ project: bench(brick) });
  await studio.click('tool:select');
  await openWheel(studio, 'a');

  await pickSlot(studio, 'copy');
  // A copy is in hand and the wheel has made way. The build has not changed yet.
  const carrying = await studio.until((d) => d.carry, 'a copy to be picked up');
  expect(carrying.carry).toEqual({ mode: 'copy' });
  expect(carrying.wheel).toBeNull();
  expect(carrying.project.bricks).toEqual([brick]);
  expect(carrying.history).toEqual(UNTOUCHED);

  await studio.clickWorld(...spotFor(brick, 8, -6));
  const placed = await studio.until((d) => d.pieces === 2, 'the copy to be placed');
  expect(placed.project.bricks[0]).toEqual(brick);
  expect(shape(placed.project.bricks[1])).toEqual({ ...shape(brick), x: 8, z: -6 });
  expect(placed.project.bricks[1].id).not.toBe('a');
  expect(placed.carry).toBeNull();
  expect(placed.sticky).toBeNull();
  expect(placed.history).toEqual({ undo: 1, redo: 0 });
  expect(placed.undoLabel).toBe('Place Plate 2 × 4');

  // The hand is empty again, so another click places nothing.
  await studio.clickWorld(...spotFor(brick, -8, 4));
  expect((await studio.diag()).pieces).toBe(2);
});

test('Esc cancels a copy and leaves the build alone', async ({ studio }) => {
  const brick = piece('a', 'b24', 0, 0, 0, COLOR.coral, 1);
  await studio.open({ project: bench(brick) });
  await studio.click('tool:select');
  await openWheel(studio, 'a');
  await pickSlot(studio, 'copy');
  await studio.until((d) => d.carry?.mode === 'copy', 'a copy to be picked up');
  await studio.hoverWorld(...spotFor(brick, 8, -6));

  await studio.press('Escape');
  const cancelled = await studio.until((d) => !d.carry, 'Esc to empty the hand');
  expect(cancelled.project.bricks).toEqual([brick]);
  expect(cancelled.history).toEqual(UNTOUCHED);
  // With nothing in hand, a click where the copy was heading places nothing.
  await studio.clickWorld(...spotFor(brick, 8, -6));
  expect((await studio.diag()).project.bricks).toEqual([brick]);
});

test('Move carries the piece, and a click drops it at the new spot as one undo step', async ({ studio }) => {
  const brick = piece('a', 'b22', 0, 0, 0, COLOR.coral, 1);
  await studio.open({ project: bench(brick) });
  await studio.click('tool:select');
  await openWheel(studio, 'a');

  await pickSlot(studio, 'move');
  // The piece is in hand. Until it is dropped the document still has it where it was.
  const carrying = await studio.until((d) => d.carry, 'the piece to be picked up');
  expect(carrying.carry).toEqual({ mode: 'move' });
  expect(carrying.wheel).toBeNull();
  expect(carrying.project.bricks).toEqual([brick]);
  expect(carrying.history).toEqual(UNTOUCHED);

  await studio.clickWorld(...spotFor(brick, -8, 4));
  const dropped = await studio.until((d) => !d.carry, 'the piece to be dropped');
  expect(dropped.project.bricks).toEqual([{ ...brick, x: -8, z: 4 }]);
  expect(dropped.sticky).toBeNull();
  expect(dropped.history).toEqual({ undo: 1, redo: 0 });
  expect(dropped.undoLabel).toBe('Move Brick 2 × 2');

  await studio.press('Control+z');
  const undone = await studio.until((d) => d.history.undo === 0, 'undo to take the move back');
  expect(undone.project.bricks).toEqual([brick]);
  expect(undone.history).toEqual({ undo: 0, redo: 1 });
  expect(undone.redoLabel).toBe('Move Brick 2 × 2');
});

test('Esc puts a carried piece back exactly where it was', async ({ studio }) => {
  const brick = piece('a', 'b24', 0, 0, 0, COLOR.coral, 1);
  await studio.open({ project: bench(brick) });
  await studio.click('tool:select');
  await openWheel(studio, 'a');
  await pickSlot(studio, 'move');
  await studio.until((d) => d.carry?.mode === 'move', 'the piece to be picked up');
  await studio.hoverWorld(...spotFor(brick, -8, 4));

  await studio.press('Escape');
  const back = await studio.until((d) => !d.carry, 'Esc to put the piece back');
  expect(back.project.bricks).toEqual([brick]);
  expect(back.history).toEqual(UNTOUCHED);
  // It is back in the scene too: clicking where it stands opens its wheel again.
  await openWheel(studio, 'a');
});

test('undo with nothing to undo puts a carried piece back too', async ({ studio }) => {
  const brick = piece('a', 'b24', 0, 0, 0, COLOR.coral, 1);
  await studio.open({ project: bench(brick) });
  await studio.click('tool:select');
  await openWheel(studio, 'a');
  await pickSlot(studio, 'move');
  await studio.until((d) => d.carry?.mode === 'move', 'the piece to be picked up');

  await studio.press('Control+z');
  const back = await studio.until((d) => !d.carry, 'undo to put the piece back');
  expect(back.project.bricks).toEqual([brick]);
  expect(back.history).toEqual(UNTOUCHED);
  // Clicking where it stands finds it, so it is back in the scene as well.
  await openWheel(studio, 'a');
});

test('R turns a carried piece before it is dropped', async ({ studio }) => {
  const brick = piece('a', 'b24', 0, 0, 0, COLOR.coral, 1);
  const turned = { ...brick, r: 2 };
  await studio.open({ project: bench(brick) });
  await studio.click('tool:select');
  await openWheel(studio, 'a');
  await pickSlot(studio, 'move');
  await studio.until((d) => d.carry?.mode === 'move', 'the piece to be picked up');

  await studio.press('r');
  await studio.clickWorld(...spotFor(turned, -8, 4));
  const dropped = await studio.until((d) => !d.carry, 'the piece to be dropped');
  expect(dropped.project.bricks).toEqual([{ ...turned, x: -8, z: 4 }]);
  // The turn and the move are one step together.
  expect(dropped.history).toEqual({ undo: 1, redo: 0 });
  await studio.press('Control+z');
  const undone = await studio.until((d) => d.history.undo === 0, 'undo to take the move back');
  expect(undone.project.bricks).toEqual([brick]);
});

test('Delete removes the piece and the toast offers Undo, which restores it', async ({ studio }) => {
  const brick = piece('a', 'b24', 0, 0, 0);
  const other = piece('b', 'b22', 8, 0, -8, COLOR.ocean);
  await listenForWords(studio);
  await studio.open({ project: bench(brick, other) });
  await studio.click('tool:select');
  await openWheel(studio, 'a');

  await pickSlot(studio, 'delete');
  const deleted = await studio.until(
    (d) => d.pieces === 1 && undoZones(d).length === 2,
    'the piece to go and the toast to offer Undo',
  );
  expect(deleted.project.bricks).toEqual([other]);
  expect(deleted.wheel).toBeNull();
  expect(deleted.sticky).toBeNull();
  expect(deleted.history).toEqual({ undo: 1, redo: 0 });
  expect(deleted.undoLabel).toBe('Delete Brick 2 × 4');

  // The second Undo on screen is the toast's own button, apart from the toolbar's.
  const [toolbar, offered] = undoZones(deleted);
  expect(offered).not.toEqual(toolbar);
  await clickAt(studio, { x: offered.x + offered.w / 2, y: offered.y + offered.h / 2 });
  const restored = await studio.until((d) => d.pieces === 2, 'Undo in the toast to bring the piece back');
  expect(restored.project.bricks).toEqual([brick, other]);
  expect(restored.history).toEqual({ undo: 0, redo: 1 });
  await expectPrinted(studio, 'Brick 2 × 4 deleted');
});

test('Use switches to Build with that piece and colour in hand, so the next click places one like it', async ({
  studio,
}) => {
  const brick = piece('a', 'p24', 0, 0, 0, COLOR.lilac, 1);
  await listenForWords(studio);
  await studio.open({ project: bench(brick) });
  // The catalog starts on Bricks, so this plate is not among the pieces on show.
  expect(await studio.hasZone('part:p24')).toBe(false);
  await studio.click('tool:select');
  await openWheel(studio, 'a');

  await pickSlot(studio, 'use');
  const using = await studio.until(
    (d) => d.tool === 'build' && d.zones.some((zone) => zone.id === 'part:p24'),
    'Build to take over with the catalog on Plates',
  );
  expect(using.wheel).toBeNull();
  expect(using.sticky).toBeNull();
  expect(using.project.bricks).toEqual([brick]);
  expect(using.history).toEqual(UNTOUCHED);
  await expectPrinted(studio, 'Building with Lilac plate 2 × 4');

  // The next click places the same plate, in the same colour, turned the same way.
  await studio.clickWorld(...spotFor(brick, -8, 4));
  const placed = await studio.until((d) => d.pieces === 2, 'a second plate to be placed');
  expect(placed.project.bricks.map(shape)).toEqual([shape(brick), { ...shape(brick), x: -8, z: 4 }]);
  expect(placed.undoLabel).toBe('Place Plate 2 × 4');
});

// ---- Keeping an action going ----

test('holding Shift while picking Delete keeps deleting each piece clicked next, until Esc', async ({ studio }) => {
  const [a, b, c] = trio();
  await listenForWords(studio);
  await studio.open({ project: bench(a, b, c) });
  // Build is in hand, where a click on a piece would stack a brick on it.
  await openWheel(studio, 'a', { button: 'right' });

  await pickSlot(studio, 'delete', { modifiers: ['Shift'] });
  const kept = await studio.until((d) => d.sticky, 'Delete to keep going');
  expect(kept.sticky).toEqual({ id: 'delete' });
  expect(kept.project.bricks).toEqual([b, c]);
  expect(kept.wheel).toBeNull();
  // Keeping an action going hands over to Select, so the clicks that follow land on pieces.
  expect(kept.tool).toBe('select');
  // A chip names what is going on and offers to stop it.
  await studio.zone('sticky:stop');
  await expectPrinted(studio, 'Deleting');

  // The next piece clicked goes at once, with no wheel in between.
  await clickPiece(studio, 'b');
  const again = await studio.until((d) => d.pieces === 1, 'the next piece clicked to be deleted');
  expect(again.project.bricks).toEqual([c]);
  expect(again.wheel).toBeNull();
  expect(again.sticky).toEqual({ id: 'delete' });
  expect(again.history).toEqual({ undo: 2, redo: 0 });

  await studio.press('Escape');
  await studio.until(
    (d) => !d.sticky && !d.zones.some((zone) => zone.id === 'sticky:stop'),
    'Esc to stop deleting and clear the chip',
  );
  // A click is an ordinary click again: it opens the wheel and deletes nothing.
  const opened = await openWheel(studio, 'c');
  expect(opened.project.bricks).toEqual([c]);
});

test('holding Shift while picking a colour keeps painting each piece clicked next, until Esc', async ({ studio }) => {
  // Many steps on one page: allow extra time when the machine is busy.
  test.slow();
  const [a, b, c] = trio();
  const coral = (brick) => ({ ...brick, color: COLOR.coral });
  await listenForWords(studio);
  await studio.open({ project: bench(a, b, c) });
  await studio.click('tool:select');
  await openWheel(studio, 'a');
  await pickSlot(studio, 'paint');

  await pickColour(studio, COLOR.coral, { modifiers: ['Shift'] });
  const kept = await studio.until((d) => d.sticky, 'Paint to keep going');
  expect(kept.sticky).toEqual({ id: 'paint', color: COLOR.coral });
  expect(kept.project.bricks).toEqual([coral(a), b, c]);
  expect(kept.wheel).toBeNull();
  await expectPrinted(studio, 'Painting Coral');

  // Each piece clicked next is painted at once, as its own undo step.
  await clickPiece(studio, 'b');
  const second = await studio.until((d) => d.history.undo === 2, 'the next piece clicked to be painted');
  expect(second.project.bricks).toEqual([coral(a), coral(b), c]);
  expect(second.wheel).toBeNull();
  await clickPiece(studio, 'c');
  const third = await studio.until((d) => d.history.undo === 3, 'the piece after that to be painted');
  expect(third.project.bricks).toEqual([coral(a), coral(b), coral(c)]);
  expect(third.undoLabel).toBe('Paint Brick 2 × 2');

  await studio.press('Escape');
  await studio.until((d) => !d.sticky, 'Esc to stop painting');
  const opened = await openWheel(studio, 'b');
  expect(opened.history).toEqual({ undo: 3, redo: 0 });
});

test('Shift on Paint itself keeps the colour picked next going, and the chip stops it', async ({ studio }) => {
  // Many steps on one page: allow extra time when the machine is busy.
  test.slow();
  const [a, b] = trio();
  const lilac = (brick) => ({ ...brick, color: COLOR.lilac });
  await studio.open({ project: bench(a, b) });
  await studio.click('tool:select');
  await openWheel(studio, 'a');

  await pickSlot(studio, 'paint', { modifiers: ['Shift'] });
  const ring = await studio.until((d) => d.wheel?.ring, 'the colour ring to open');
  expect(ring.sticky).toBeNull();
  await pickColour(studio, COLOR.lilac);
  const kept = await studio.until((d) => d.sticky, 'the colour to keep going');
  expect(kept.sticky).toEqual({ id: 'paint', color: COLOR.lilac });
  await clickPiece(studio, 'b');
  const painted = await studio.until((d) => d.history.undo === 2, 'the next piece clicked to be painted');
  expect(painted.project.bricks).toEqual([lilac(a), lilac(b)]);

  // The chip sits lower while a toast shows. Let the toast clear so the chip holds still under the click.
  await studio.until((d) => undoZones(d).length === 1, 'the toast to clear');
  await studio.click('sticky:stop');
  await studio.until(
    (d) => !d.sticky && !d.zones.some((zone) => zone.id === 'sticky:stop'),
    'Stop to end the painting and clear the chip',
  );
  const opened = await openWheel(studio, 'b');
  expect(opened.project.bricks).toEqual([lilac(a), lilac(b)]);
  expect(opened.history).toEqual({ undo: 2, redo: 0 });
});

test('with Shift, Copy stays in hand so each click places another copy', async ({ studio }) => {
  // Many steps on one page: allow extra time when the machine is busy.
  test.slow();
  const brick = piece('a', 'b22', 0, 0, 0, COLOR.leaf);
  const copyAt = (x, z) => ({ ...shape(brick), x, z });
  await studio.open({ project: bench(brick) });
  await studio.click('tool:select');
  await openWheel(studio, 'a');

  await pickSlot(studio, 'copy', { modifiers: ['Shift'] });
  const kept = await studio.until((d) => d.carry && d.sticky, 'Copy to keep going with a copy in hand');
  expect(kept.carry).toEqual({ mode: 'copy' });
  expect(kept.sticky).toEqual({ id: 'copy' });

  await studio.clickWorld(...spotFor(brick, -6, -6));
  const first = await studio.until((d) => d.pieces === 2, 'the first copy to be placed');
  expect(first.carry).toEqual({ mode: 'copy' });
  await studio.clickWorld(...spotFor(brick, 4, 8));
  const second = await studio.until((d) => d.pieces === 3, 'the second copy to be placed');
  expect(second.carry).toEqual({ mode: 'copy' });
  expect(second.project.bricks.map(shape)).toEqual([shape(brick), copyAt(-6, -6), copyAt(4, 8)]);
  expect(second.history).toEqual({ undo: 2, redo: 0 });

  // Esc empties the hand but Copy is still going: clicking a piece picks up a copy of it. A second Esc ends it.
  await studio.press('Escape');
  const emptied = await studio.until((d) => !d.carry, 'Esc to empty the hand');
  expect(emptied.sticky).toEqual({ id: 'copy' });
  await clickPiece(studio, 'a');
  const refilled = await studio.until((d) => d.carry, 'a click on a piece to pick up a copy of it');
  expect(refilled.wheel).toBeNull();
  await studio.press('Escape');
  await studio.press('Escape');
  const stopped = await studio.until((d) => !d.sticky && !d.carry, 'Esc to stop copying');
  expect(stopped.pieces).toBe(3);
});

test('Shift with an action key keeps that action going too', async ({ studio }) => {
  const [a, b] = trio();
  await studio.open({ project: bench(a, b) });
  await studio.click('tool:select');
  await openWheel(studio, 'a');

  await studio.press('Shift+KeyR');
  const kept = await studio.until((d) => d.sticky, 'Rotate to keep going');
  expect(kept.sticky).toEqual({ id: 'rotate' });
  expect(kept.project.bricks).toEqual([{ ...a, r: 1 }, b]);
  expect(kept.wheel).toBeNull();

  await clickPiece(studio, 'b');
  const turned = await studio.until((d) => d.history.undo === 2, 'the next piece clicked to be turned');
  expect(turned.project.bricks).toEqual([
    { ...a, r: 1 },
    { ...b, r: 1 },
  ]);
  expect(turned.undoLabel).toBe('Rotate Brick 2 × 2');
});

test('Use hands over to Build whether or not Shift is held, and leaves no action going', async ({ studio }) => {
  const [a, b] = trio();
  await studio.open({ project: bench(a, b) });
  await studio.click('tool:select');
  await openWheel(studio, 'a');
  await pickSlot(studio, 'use', { modifiers: ['Shift'] });
  const using = await studio.until((d) => d.tool === 'build', 'Build to take over');
  expect(using.sticky).toBeNull();
  expect(using.zones.some((zone) => zone.id === 'sticky:stop')).toBe(false);

  // Use picked while another action is kept going ends that one too, since Build has no use for it.
  await studio.click('tool:select');
  await openWheel(studio, 'a');
  await pickSlot(studio, 'rotate', { modifiers: ['Shift'] });
  await studio.until((d) => d.sticky, 'Rotate to keep going');
  await openWheel(studio, 'b', { button: 'right' });
  await pickSlot(studio, 'use');
  const over = await studio.until((d) => d.tool === 'build', 'Build to take over again');
  expect(over.sticky).toBeNull();
});

test('pressing and holding a slot keeps the action going, like Shift', async ({ studio }) => {
  const [a, b, c] = trio();
  await studio.open({ project: bench(a, b, c) });
  await studio.click('tool:select');
  await openWheel(studio, 'a');

  await pressAndHold(studio, await studio.slotPoint('delete'));
  const kept = await studio.until((d) => d.pieces === 2, 'the held slot to delete the piece');
  expect(kept.sticky).toEqual({ id: 'delete' });
  expect(kept.project.bricks).toEqual([b, c]);

  await clickPiece(studio, 'b');
  const again = await studio.until((d) => d.pieces === 1, 'the next piece clicked to be deleted');
  expect(again.project.bricks).toEqual([c]);
});

test('pressing and holding a colour keeps painting, like Shift', async ({ studio }) => {
  const [a, b] = trio();
  const lilac = (brick) => ({ ...brick, color: COLOR.lilac });
  await studio.open({ project: bench(a, b) });
  await studio.click('tool:select');
  await openWheel(studio, 'a');
  await pickSlot(studio, 'paint');
  await studio.until((d) => d.wheel?.ring, 'the colour ring to open');

  await pressAndHold(studio, await studio.pointOn(`wheelcolor:${COLOR.lilac}`));
  const kept = await studio.until((d) => d.history.undo === 1, 'the held colour to paint the piece');
  expect(kept.sticky).toEqual({ id: 'paint', color: COLOR.lilac });
  expect(kept.project.bricks).toEqual([lilac(a), b]);
  expect(kept.wheel).toBeNull();

  await clickPiece(studio, 'b');
  const again = await studio.until((d) => d.history.undo === 2, 'the next piece clicked to be painted');
  expect(again.project.bricks).toEqual([lilac(a), lilac(b)]);
});

// ---- Every way of picking: digits, letters, arrows and a flick ----

// A lone brick floating one brick above the plate, so every action including Lower is available.
const LONE = piece('a', 'b22', 0, 3, 0);

// What the studio should report once `slot` has been picked for the lone brick, as it was in `before`.
function picked(slot, before) {
  const [brick] = before.project.bricks;
  const idle = { bricks: [brick], steps: 0, label: null, wheel: null, carry: null, sticky: null, tool: 'select' };
  const edit = (change) => ({
    ...idle,
    bricks: [{ ...brick, ...change }],
    steps: 1,
    label: `${title(slot)} Brick 2 × 2`,
    wheel: { id: brick.id, ring: false },
  });
  return {
    raise: () => edit({ y: brick.y + 1 }),
    paint: () => ({ ...idle, wheel: { id: brick.id, ring: true } }),
    rotate: () => edit({ r: (brick.r + 1) % 4 }),
    copy: () => ({ ...idle, carry: { mode: 'copy' } }),
    lower: () => edit({ y: brick.y - 1 }),
    delete: () => ({ ...idle, bricks: [], steps: 1, label: 'Delete Brick 2 × 2' }),
    move: () => ({ ...idle, carry: { mode: 'move' } }),
    use: () => ({ ...idle, tool: 'build' }),
  }[slot]();
}

// Waits for the whole effect of picking `slot`, and nothing more, since diagnostics `before`.
async function expectPicked(studio, slot, before) {
  const report = async () => {
    const d = await studio.diag();
    const steps = d.history.undo - before.history.undo;
    return {
      bricks: d.project.bricks,
      steps,
      label: steps ? d.undoLabel : null,
      wheel: d.wheel && { id: d.wheel.id, ring: d.wheel.ring },
      carry: d.carry,
      sticky: d.sticky,
      tool: d.tool,
    };
  };
  await expect.poll(report, { message: `what picking ${title(slot)} leaves behind` }).toEqual(picked(slot, before));
}

// Returns the studio to the Select tool with the brick in the build and nothing open or in hand, whatever the last pick
// left behind.
async function putBack(studio, slot) {
  if (slot === 'delete') await studio.press('Control+z');
  else if (slot === 'use') await studio.click('tool:select');
  else await studio.press('Escape');
  await studio.until(
    (d) => d.pieces === 1 && !d.wheel && !d.carry && d.tool === 'select',
    `the studio to settle after ${title(slot)}`,
  );
}

test('the digits 1 to 8 pick the eight actions, clockwise from Raise at the top', async ({ studio }) => {
  // Many steps on one page: allow extra time when the machine is busy.
  test.slow();
  await studio.open({ project: bench(LONE) });
  await studio.click('tool:select');
  for (const [index, slot] of SLOTS.entries()) {
    const before = await openWheel(studio, 'a');
    await studio.press(String(index + 1));
    await expectPicked(studio, slot, before);
    await putBack(studio, slot);
  }
});

test('each action has a key of its own: ] p r d [ x m u, and Delete or Backspace delete too', async ({ studio }) => {
  // Many steps on one page: allow extra time when the machine is busy.
  test.slow();
  const keys = [
    [']', 'raise'],
    ['p', 'paint'],
    ['r', 'rotate'],
    ['d', 'copy'],
    ['[', 'lower'],
    ['x', 'delete'],
    ['Delete', 'delete'],
    ['Backspace', 'delete'],
    ['m', 'move'],
    ['u', 'use'],
  ];
  await studio.open({ project: bench(LONE) });
  await studio.click('tool:select');
  for (const [key, slot] of keys) {
    const before = await openWheel(studio, 'a');
    await studio.press(key);
    await expectPicked(studio, slot, before);
    await putBack(studio, slot);
  }
});

test('the arrow keys walk a highlight around the wheel and Enter picks it', async ({ studio }) => {
  await studio.open({ project: bench(LONE) });
  await studio.click('tool:select');
  const opened = await openWheel(studio, 'a');

  // Nothing is highlighted at first, so Enter alone picks nothing.
  await studio.press('Enter');
  const idle = await studio.diag();
  expect(idle.project.bricks).toEqual([LONE]);
  expect(idle.history).toEqual(UNTOUCHED);
  expect(idle.wheel).toEqual(opened.wheel);

  // The walk starts from the top. Right and Down step clockwise, Left and Up step back.
  const walks = [
    [['ArrowRight', 'ArrowRight'], 'rotate'],
    [['ArrowDown', 'ArrowDown'], 'lower'],
    [['ArrowLeft', 'ArrowLeft'], 'rotate'],
    [['ArrowUp', 'ArrowUp'], 'raise'],
  ];
  for (const [arrows, slot] of walks) {
    const before = await studio.diag();
    for (const arrow of arrows) await studio.press(arrow);
    // Moving the highlight changes nothing by itself.
    expect((await studio.diag()).project.bricks).toEqual(before.project.bricks);
    await studio.press('Enter');
    await expectPicked(studio, slot, before);
  }
});

test('pressing on a piece with Select and flicking toward a slot picks it in one motion', async ({ studio }) => {
  // Many steps on one page: allow extra time when the machine is busy.
  test.slow();
  await studio.open({ project: bench(LONE) });
  await studio.click('tool:select');
  const { camera } = await studio.settled();
  // Every direction in turn: up is Raise, up and right is Paint, and so on round to Use.
  for (const slot of SLOTS) {
    const before = await studio.diag();
    await flick(studio, 'a', slot);
    await expectPicked(studio, slot, before);
    await putBack(studio, slot);
  }
  // The presses never became a pan of the view.
  expect((await studio.settled()).camera).toEqual(camera);
});

test('a flick toward an unavailable action changes nothing and says why', async ({ studio }) => {
  const brick = piece('a', 'b22', 0, 0, 0);
  await listenForWords(studio);
  await studio.open({ project: bench(brick) });
  await studio.click('tool:select');

  await flick(studio, 'a', 'lower');
  await expectPrinted(studio, 'Lower: The plate is in the way');
  // The flick opened the wheel and left it open, with the piece as it was.
  const refused = await studio.until(wheelIsOpen('a'), 'the wheel to stay open after the flick');
  expect(refused.project.bricks).toEqual([brick]);
  expect(refused.history).toEqual(UNTOUCHED);
});

test('holding Shift during a flick keeps the action going', async ({ studio }) => {
  const [a, b] = trio();
  await studio.open({ project: bench(a, b) });
  await studio.click('tool:select');

  // Shift goes down once the press has begun: a press with Shift already down draws a box in Select.
  const { mouse, keyboard } = studio.page,
    from = await studio.worldPoint(...topOf(a));
  await mouse.move(from.x, from.y);
  await mouse.down();
  await keyboard.down('Shift');
  await mouse.move(from.x, from.y - 30, { steps: 4 });
  await mouse.up();
  await keyboard.up('Shift');
  const kept = await studio.until((d) => d.sticky, 'Raise to keep going');
  expect(kept.sticky).toEqual({ id: 'raise' });
  expect(kept.project.bricks).toEqual([{ ...a, y: 1 }, b]);
  expect(kept.wheel).toBeNull();

  await clickPiece(studio, 'b');
  const raised = await studio.until((d) => d.history.undo === 2, 'the next piece clicked to be raised');
  expect(raised.project.bricks).toEqual([
    { ...a, y: 1 },
    { ...b, y: 1 },
  ]);
});

// ---- Linked patterns ----

const source = piece('a', 'b22', -6, 0, 0, COLOR.coral);
const copy = { ...piece('f/1/0', 'b22', 4, 0, 0, COLOR.coral), feature: 'f' };
const pattern = { id: 'f', name: 'Row', sources: ['a'], count: '2', x: '10', y: '0', z: '0' };
// A version 2 project: one brick and the copy a linked pattern makes of it, ten studs along.
const row = () => ({ format: 'bricklab', version: 2, name: 'Row', bricks: [source, copy], features: [pattern] });

test('a piece made by a linked pattern only offers Copy and Use, and says why for the rest', async ({ studio }) => {
  const dimmed = ['raise', 'paint', 'rotate', 'lower', 'delete', 'move'];
  await listenForWords(studio);
  await studio.open({ project: row() });
  await studio.click('tool:select');
  const opened = await openWheel(studio, copy.id);
  expect(unavailable(opened)).toEqual(dimmed);

  for (const slot of dimmed) {
    const why = `${title(slot)}: ${LOCKED}`;
    // The hint line gives the reason on hover. A click repeats it in a toast and changes nothing.
    await hoverSlot(studio, slot);
    await expectPrinted(studio, why, 1);
    await pickSlot(studio, slot);
    await expectPrinted(studio, why, 2);
    const refused = await studio.diag();
    expect(refused.project, `after clicking ${title(slot)}`).toEqual(row());
    expect(refused.history).toEqual(UNTOUCHED);
    expect(refused.wheel).toEqual(opened.wheel);
    expect(refused.carry).toBeNull();
    expect(refused.tool).toBe('select');
  }
});

test('the Paint keys are refused on a piece from a pattern', async ({ studio }) => {
  await listenForWords(studio);
  await studio.open({ project: row() });
  await studio.click('tool:select');
  const opened = await openWheel(studio, copy.id);
  for (const key of ['p', '2']) {
    await studio.press(key);
    const refused = await studio.diag();
    expect(refused.wheel, `after pressing ${key}`).toEqual(opened.wheel);
    expect(refused.project).toEqual(row());
    expect(refused.history).toEqual(UNTOUCHED);
  }
  await expectPrinted(studio, `Paint: ${LOCKED}`);
});

test('a colour that a piece refuses is not taken in hand', async ({ studio }) => {
  // Many steps on one page: allow extra time when the machine is busy.
  test.slow();
  await listenForWords(studio);
  await studio.open({ project: row() });
  // A piece from a pattern is never offered the colours. So bring them out for a piece that is on its own for now, its
  // pattern dissolved, and then link the pattern again with the Undo of the message that told of it: any other Undo puts
  // the colours away first.
  await studio.click('design');
  await studio.click('pattern:dissolve:0');
  await studio.until((d) => !d.project.features, 'the pattern to dissolve');
  // The message stays up for a slow machine too.
  await studio.page.evaluate(async () => {
    const { state } = await import('./src/studio/stage.js');
    state.toastUntil = Infinity;
  });
  await studio.click('close');
  await studio.click('tool:select');
  await openWheel(studio, copy.id);
  await pickSlot(studio, 'paint');
  await studio.until((d) => d.wheel?.ring, 'the colours to come out');
  await studio.click('undo');
  const linked = await studio.until((d) => d.project.features, 'undo to link the pattern again');
  expect(linked.wheel).toMatchObject({ id: copy.id, ring: true });

  await pickColour(studio, COLOR.ocean);
  await expectPrinted(studio, LOCKED);
  const refused = await studio.diag();
  expect(refused.project).toEqual(row());
  expect(refused.history).toEqual({ undo: 0, redo: 1 });
  await studio.press('Escape');

  // So the next brick has the colour Build had before.
  await studio.click('tool:build');
  await studio.clickWorld(2, 0, 8);
  const placed = await studio.until((d) => d.pieces === 3, 'a brick to be placed');
  expect(placed.project.bricks[2].color).toBe(COLOR.sunflower);
});

test('Copy and Use still work on a piece from a pattern, and what they make is an ordinary piece', async ({
  studio,
}) => {
  await studio.open({ project: row() });
  await studio.click('tool:select');

  await openWheel(studio, copy.id);
  await pickSlot(studio, 'copy');
  await studio.until((d) => d.carry?.mode === 'copy', 'a copy to be picked up');
  await studio.clickWorld(...spotFor(copy, 0, 8));
  const copied = await studio.until((d) => d.pieces === 3, 'the copy to be placed');
  expect(shape(copied.project.bricks[2])).toEqual({ ...shape(copy), x: 0, z: 8 });
  expect(copied.project.bricks[2]).not.toHaveProperty('feature');
  // The pattern and its own two pieces are as they were.
  expect(copied.project.bricks.slice(0, 2)).toEqual([source, copy]);
  expect(copied.project.features).toEqual([pattern]);

  await openWheel(studio, copy.id);
  await pickSlot(studio, 'use');
  await studio.until((d) => d.tool === 'build' && !d.wheel, 'Build to take over');
  await studio.clickWorld(...spotFor(copy, -6, 8));
  const built = await studio.until((d) => d.pieces === 4, 'a brick like it to be placed');
  expect(shape(built.project.bricks[3])).toEqual({ ...shape(copy), x: -6, z: 8 });
  expect(built.project.bricks[3]).not.toHaveProperty('feature');
  expect(built.project.features).toEqual([pattern]);
});

test('the source of a pattern keeps every action, and its copy follows it', async ({ studio }) => {
  const ocean = (brick) => ({ ...brick, color: COLOR.ocean });
  await studio.open({ project: row() });
  await studio.click('tool:select');
  const opened = await openWheel(studio, source.id);
  expect(unavailable(opened)).toEqual(['lower']);

  await pickSlot(studio, 'paint');
  await pickColour(studio, COLOR.ocean);
  const painted = await studio.until((d) => d.history.undo === 1, 'the source to be painted');
  expect(painted.project.bricks).toEqual([ocean(source), ocean(copy)]);
  expect(painted.undoLabel).toBe('Paint Brick 2 × 2');

  await studio.press('Control+z');
  const undone = await studio.until((d) => d.history.undo === 0, 'undo to take the paint back');
  expect(undone.project).toEqual(row());
});

// ---- Gravity ----

const GRAVITY = { gravity: true, sound: true };

test('with gravity on, deleting a supporting piece drops what stood on it, and one undo brings it all back', async ({
  studio,
}) => {
  const base = piece('base', 'b22', 0, 0, 0, COLOR.stone);
  const middle = piece('middle', 'b22', 0, 3, 0, COLOR.coral);
  const cap = piece('cap', 'p22', 0, 6, 0, COLOR.ocean);
  await listenForWords(studio);
  await studio.open({ project: bench(base, middle, cap), settings: GRAVITY });
  await studio.click('tool:select');

  // The stack hides the top of the bottom brick, so click its front face.
  await clickSpot(studio, 1, 1.5, 2);
  await studio.until(wheelIsOpen('base'), 'the wheel to open on the bottom brick');
  await pickSlot(studio, 'delete');
  const fallen = await studio.until((d) => d.pieces === 2, 'the bottom brick to go');
  // Both pieces that stood on it are down by its height, as part of the same step.
  expect(fallen.project.bricks).toEqual([
    { ...middle, y: 0 },
    { ...cap, y: 3 },
  ]);
  expect(fallen.history).toEqual({ undo: 1, redo: 0 });
  expect(fallen.undoLabel).toBe('Delete Brick 2 × 2');
  await expectPrinted(studio, 'Deleted. 2 pieces fell');

  await studio.press('Control+z');
  const restored = await studio.until((d) => d.pieces === 3, 'undo to bring the stack back');
  expect(restored.project.bricks).toEqual([base, middle, cap]);
  expect(restored.history).toEqual({ undo: 0, redo: 1 });
});

test('with gravity on, turning a support away drops the piece it held and a toast says how many fell', async ({
  studio,
}) => {
  const beam = piece('beam', 'b14', 0, 0, 0, COLOR.ocean);
  const rider = piece('rider', 'b11', 3, 3, 0, COLOR.coral);
  await listenForWords(studio);
  await studio.open({ project: bench(beam, rider), settings: GRAVITY });
  await studio.click('tool:select');

  // Click the beam's top away from the end the rider stands on.
  await clickSpot(studio, 1, 3, 0.5);
  await studio.until(wheelIsOpen('beam'), 'the wheel to open on the beam');
  await pickSlot(studio, 'rotate');
  const fallen = await studio.until((d) => d.history.undo === 1, 'the beam to turn');
  expect(fallen.project.bricks).toEqual([
    { ...beam, r: 1 },
    { ...rider, y: 0 },
  ]);
  expect(fallen.undoLabel).toBe('Rotate Brick 1 × 4');
  await expectPrinted(studio, '1 piece fell');

  await studio.press('Control+z');
  const restored = await studio.until((d) => d.history.undo === 0, 'undo to turn the beam back');
  expect(restored.project.bricks).toEqual([beam, rider]);
});

test('with gravity on, moving a support away says how many pieces fell', async ({ studio }) => {
  const beam = piece('beam', 'b14', 0, 0, 0, COLOR.ocean);
  const rider = piece('rider', 'b11', 3, 3, 0, COLOR.coral);
  await listenForWords(studio);
  await studio.open({ project: bench(beam, rider), settings: GRAVITY });
  await studio.click('tool:select');
  await clickSpot(studio, 1, 3, 0.5);
  await studio.until(wheelIsOpen('beam'), 'the wheel to open on the beam');
  await pickSlot(studio, 'move');
  await studio.until((d) => d.carry, 'the beam to be picked up');
  await studio.clickWorld(...spotFor(beam, -8, 4));
  const fallen = await studio.until((d) => d.history.undo === 1, 'the beam to be dropped');
  expect(fallen.project.bricks).toEqual([
    { ...beam, x: -8, z: 4 },
    { ...rider, y: 0 },
  ]);
  await expectPrinted(studio, 'Moved. 1 piece fell');
  // Moved again with nothing on it, it says no more than that.
  await openWheel(studio, 'beam');
  await pickSlot(studio, 'move');
  await studio.clickWorld(...spotFor(beam, -8, 10));
  await studio.until((d) => d.history.undo === 2, 'the beam to be dropped again');
  await expectPrinted(studio, 'Moved');
});

test.describe('with gravity on and a finger', () => {
  test.use({ hasTouch: true });

  test('Place says how many pieces fell when a support is moved', async ({ studio }) => {
    const beam = piece('beam', 'b14', 0, 0, 0, COLOR.ocean);
    const rider = piece('rider', 'b11', 3, 3, 0, COLOR.coral);
    await listenForWords(studio);
    await studio.open({ project: bench(beam, rider), settings: GRAVITY });
    await studio.tap('tool:select');
    await studio.tapWorld(1, 3, 0.5);
    await studio.until(wheelIsOpen('beam'), 'the wheel to open on the beam');
    await studio.tapSlot('move');
    await studio.until((d) => d.carry, 'the beam to be picked up');
    await studio.tapWorld(...spotFor(beam, -8, 4));
    await studio.until((d) => d.aim?.ok, 'the tap to aim');
    await studio.tap('aim:place');
    const fallen = await studio.until((d) => d.history.undo === 1, 'the beam to be put down');
    expect(fallen.project.bricks[1]).toEqual({ ...rider, y: 0 });
    await expectPrinted(studio, 'Moved. 1 piece fell');
  });
});

// Held upright, a phone shows a message across the top of the build, where Home is at the right edge. The Undo of the
// message is at its right end, so the more it says the closer that comes.
test.describe('with gravity on and a phone held upright', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  const base = piece('base', 'b24', 0, 0, 0, COLOR.stone);
  const rider = piece('rider', 'b22', 0, 3, 0, COLOR.coral);
  // Deletes the support under the rider with a finger, by either way there is.
  const DELETE = {
    'the wheel': async (studio) => {
      await studio.tap('tool:select');
      await studio.tapWorld(3, 3, 1);
      await studio.until(wheelIsOpen('base'), 'the wheel to open on the support');
      await studio.tapSlot('delete');
    },
    'the Move tool': async (studio) => {
      await studio.tap('tool:transform');
      await studio.tapWorld(3, 3, 1);
      await studio.until((d) => d.sel.length, 'the tap to select the support');
      await studio.tap('xf:delete');
    },
  };

  // Waits for a message that offers Undo and checks that this Undo keeps off View and Home, and that the words of the message, which
  // are to be `text`, end before it begins. Returns diagnostics with the message up.
  async function expectRoom(studio, text) {
    const d = await studio.until((d) => undoZones(d).length === 2, 'a message that offers Undo');
    const undo = undoZones(d)[1];
    const home = d.zones.find((zone) => zone.id === 'home');
    expect(undo.x + undo.w, 'where Undo ends, and Home begins').toBeLessThanOrEqual(home.x);
    expect(overView(d.zones, undo), 'what the Undo lies over').toEqual([]);
    await expectPrinted(studio, text);
    const begins = await wordsBegin(studio, text);
    expect(begins, 'where the words begin, on the screen').toBeGreaterThanOrEqual(8);
    expect(begins + (await printedWidth(studio, text)), 'where the words end').toBeLessThanOrEqual(undo.x);
    return d;
  }

  for (const [way, remove] of Object.entries(DELETE)) {
    test(`what a delete by ${way} says keeps off Home, so a tap on Home takes nothing back`, async ({ studio }) => {
      await listenForWords(studio);
      await studio.open({ project: bench(base, rider), settings: GRAVITY });
      await remove(studio);
      const said = await expectRoom(studio, 'Deleted. 1 piece fell');
      expect(said.history).toEqual({ undo: 1, redo: 0 });
      await studio.tap('home');
      const after = await studio.diag();
      expect(after.project.bricks).toEqual([{ ...rider, y: 0 }]);
      expect(after.history).toEqual({ undo: 1, redo: 0 });
    });
  }

  test('a message has room to say that a pattern came apart too', async ({ studio }) => {
    const twin = { ...piece('f/1/0', 'b22', -6, 3, 0, COLOR.coral), feature: 'f' };
    const under = piece('under', 'b22', -6, 0, 0, COLOR.stone);
    const pattern = { id: 'f', name: 'Row', sources: ['rider'], count: '2', x: '-6', y: '0', z: '0' };
    await listenForWords(studio);
    await studio.open({
      project: { ...bench(base, under, rider, twin), version: 2, features: [pattern] },
      settings: GRAVITY,
    });
    await DELETE['the wheel'](studio);
    const said = await expectRoom(studio, '1 fell, pattern dissolved');
    expect(said.project.features ?? []).toEqual([]);
  });
});

test('with gravity on, Raise is unavailable for a piece nothing would hold, and says why', async ({ studio }) => {
  const brick = piece('a', 'b22', 0, 0, 0);
  await listenForWords(studio);
  await studio.open({ project: bench(brick), settings: GRAVITY });
  await studio.click('tool:select');
  const opened = await openWheel(studio, 'a');
  expect(unavailable(opened)).toEqual(['raise', 'lower']);

  await hoverSlot(studio, 'raise');
  await expectPrinted(studio, `Raise: ${UNHELD}`, 1);
  await pickSlot(studio, 'raise');
  await expectPrinted(studio, `Raise: ${UNHELD}`, 2);
  const refused = await studio.diag();
  expect(refused.project.bricks).toEqual([brick]);
  expect(refused.history).toEqual(UNTOUCHED);
});
