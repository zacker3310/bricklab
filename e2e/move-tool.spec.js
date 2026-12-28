// The Move tool (W): selecting pieces, nudging them with keys, dragging the gizmo, typing positions and the panel's
// actions. Every test seeds a small build whose pieces have ids it can read, so selections and positions are checked
// exactly.
import { test, expect, shape, COLOR } from './support/studio.js';
import {
  piece,
  build,
  spots,
  boxOf,
  middle,
  clickPiece,
  clickGround,
  hold,
  release,
  arrowDrag,
  squareDrag,
  ringDrag,
  arrowStep,
  countRebuilds,
  gesture,
  gizmoDistance,
  gizmoShift,
  handle,
  recordWords,
  words,
} from './support/move.js';

// Four pieces spread over the plate, far enough apart that each can be clicked whatever else is selected.
const a = piece('a', 'b24', 0, 0, 0, COLOR.sunflower);
const b = piece('b', 'b24', -10, 0, -6, COLOR.coral);
const c = piece('c', 'b22', 8, 0, -8, COLOR.ocean);
const p = piece('p', 'p22', -6, 0, 8, COLOR.sunflower);
const four = { a: [0, 0, 0, 0], b: [-10, 0, -6, 0], c: [8, 0, -8, 0], p: [-6, 0, 8, 0] };
// A 1 x 2 brick on the end of `a`: together they make a shape with no symmetry, so turns and mirrors show.
const n = piece('n', 'b12', 4, 0, 0, COLOR.coral);

// Opens the studio on a seeded build and takes the Move tool.
async function openWithMove(studio, bricks, more) {
  await studio.open({ project: build(bricks, more) });
  await studio.press('w');
  await studio.until((d) => d.tool === 'transform', 'the Move tool to be in hand');
}

// What is selected, in a stable order.
const selection = async (studio) => [...(await studio.diag()).sel].sort();
// Where every piece is: { id: [x, y, z, r] }.
const layout = async (studio) => spots(await studio.bricks());
// Pieces without their ids, in a stable order, for builds that gained pieces with ids of their own.
const shapes = (bricks) => bricks.map(shape).sort((one, two) => one.x - two.x || one.z - two.z || one.y - two.y);

// The document, its history and its revision are exactly as they were at `before`.
function expectUntouched(now, before) {
  expect(now.project).toEqual(before.project);
  expect(now.history).toEqual(before.history);
  expect(now.revision).toBe(before.revision);
}

// Clicks a position field in the Move panel and returns the input that opens over it, checking what it shows.
async function openField(studio, axis, shows) {
  await studio.click(`field:${axis}`);
  const input = studio.page.locator('input.bl-inline');
  await expect(input).toBeFocused();
  await expect(input).toHaveValue(shows);
  return input;
}

// Types a position into a field of the Move panel and presses Enter. The field opens with its value selected, so
// typing replaces it.
async function typeInto(studio, axis, shows, text) {
  const input = await openField(studio, axis, shows);
  await studio.page.keyboard.type(text);
  await studio.page.keyboard.press('Enter');
  return input;
}

// Opens the Array dialog for the current selection.
async function openArray(studio) {
  await studio.click('xf:array');
  const dialog = studio.page.locator('dialog.bl-dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('h2')).toHaveText('Array');
  return {
    dialog,
    field: (name) => dialog.locator(`input[name="${name}"]`),
    error: dialog.locator('p.bl-error'),
    apply: dialog.getByRole('button', { name: 'Apply' }),
    cancel: dialog.getByRole('button', { name: 'Cancel' }),
  };
}

// ---- Selecting ----

test('W takes the Move tool, a click selects one piece and a click on another selects that one instead', async ({
  studio,
}) => {
  await studio.open({ project: build([a, b, c, p]) });
  expect((await studio.diag()).tool).toBe('build');
  await studio.press('w');
  const start = await studio.until((d) => d.tool === 'transform', 'the Move tool to be in hand');
  expect(start.sel).toEqual([]);
  expect(start.gizmo).toEqual([]);

  await clickPiece(studio, a);
  await expect.poll(() => selection(studio)).toEqual(['a']);
  // The gizmo comes with the selection: three arrows, the square and the ring.
  expect((await studio.diag()).gizmo.map((handle) => handle.id)).toEqual(['x', 'y', 'z', 'xz', 'ring']);

  await clickPiece(studio, c);
  await expect.poll(() => selection(studio)).toEqual(['c']);
  // Selecting is not an edit.
  expectUntouched(await studio.diag(), start);
});

test('the Move button in the toolbar takes the Move tool too', async ({ studio }) => {
  await studio.open({ project: build([a, b]) });
  await studio.click('tool:transform');
  await studio.until((d) => d.tool === 'transform', 'the Move tool to be in hand');
  await clickPiece(studio, b);
  await expect.poll(() => selection(studio)).toEqual(['b']);
});

test('Shift-click and ControlOrMeta-click add a piece to the selection and take it out again', async ({ studio }) => {
  await openWithMove(studio, [a, b, c, p]);
  await clickPiece(studio, a);
  await clickPiece(studio, b, { modifiers: ['Shift'] });
  await expect.poll(() => selection(studio)).toEqual(['a', 'b']);
  await clickPiece(studio, p, { modifiers: ['ControlOrMeta'] });
  await expect.poll(() => selection(studio)).toEqual(['a', 'b', 'p']);

  await clickPiece(studio, b, { modifiers: ['ControlOrMeta'] });
  await expect.poll(() => selection(studio)).toEqual(['a', 'p']);
  await clickPiece(studio, a, { modifiers: ['Shift'] });
  await expect.poll(() => selection(studio)).toEqual(['p']);
});

test('a click on open ground clears the selection, and a Shift-click there keeps it', async ({ studio }) => {
  await openWithMove(studio, [a, b, c, p]);
  await clickPiece(studio, a);
  await clickPiece(studio, b, { modifiers: ['Shift'] });
  await expect.poll(() => selection(studio)).toEqual(['a', 'b']);

  await clickGround(studio, 10, 8, { modifiers: ['Shift'] });
  await expect.poll(() => selection(studio)).toEqual(['a', 'b']);
  await clickGround(studio, 10, 8);
  await expect.poll(() => selection(studio)).toEqual([]);
  expect((await studio.diag()).gizmo).toEqual([]);
});

test('Esc clears the selection and keeps the Move tool in hand', async ({ studio }) => {
  await openWithMove(studio, [a, b, c, p]);
  await clickPiece(studio, a);
  await clickPiece(studio, c, { modifiers: ['Shift'] });
  await expect.poll(() => selection(studio)).toEqual(['a', 'c']);

  await studio.press('Escape');
  await expect.poll(() => selection(studio)).toEqual([]);
  expect((await studio.diag()).tool).toBe('transform');
});

test('Shift-drag on open ground draws a box that selects the pieces whose centre is inside it', async ({ studio }) => {
  const in1 = piece('in1', 'b22', -5, 0, -1, COLOR.ocean);
  const in2 = piece('in2', 'b22', 4, 0, 3, COLOR.leaf);
  const cut = piece('cut', 'b24', 0, 0, 7, COLOR.coral, 1);
  const out = piece('out', 'b24', 8, 0, -12, COLOR.sunflower);
  await openWithMove(studio, [in1, in2, cut, out]);
  const centre = async (one) => {
    const at = middle([one]);
    return studio.screen(at.x, at.y, at.z);
  };
  const [first, second, edge] = [await centre(in1), await centre(in2), await centre(cut)];
  // The box takes in the centres of in1 and in2 with a little to spare, so both bricks poke out of it. Its left side
  // runs through the `cut` brick, 15 px inside that brick's centre: part of the brick is in the box, its centre is not.
  const from = { x: edge.x + 15, y: first.y - 12 };
  const to = { x: second.x + 12, y: second.y + 12 };
  // The layout only proves the rule if in1's centre is well inside the box, and so is a corner of `cut`.
  const { x2, y2, z } = boxOf(cut);
  const corner = await studio.screen(x2, y2, z);
  expect(first.x).toBeGreaterThan(from.x + 10);
  expect(corner.x).toBeGreaterThan(from.x + 10);
  expect(corner.y).toBeGreaterThan(from.y + 10);
  expect(corner.y).toBeLessThan(to.y - 10);

  await studio.drag(from, to, { modifiers: ['Shift'] });
  await expect.poll(() => selection(studio)).toEqual(['in1', 'in2']);

  // A second box adds to what is selected: this one is drawn round `out` alone.
  const far = await centre(out);
  await studio.drag({ x: far.x - 25, y: far.y + 60 }, { x: far.x + 25, y: far.y - 25 }, { modifiers: ['Shift'] });
  await expect.poll(() => selection(studio)).toEqual(['in1', 'in2', 'out']);
});

test('ControlOrMeta+A selects every piece and ControlOrMeta+I inverts the selection', async ({ studio }) => {
  await openWithMove(studio, [a, b, c, p]);
  // Starting from one piece selected tells "all" apart from "everything else".
  await clickPiece(studio, a);
  await expect.poll(() => selection(studio)).toEqual(['a']);
  await studio.press('ControlOrMeta+a');
  await expect.poll(() => selection(studio)).toEqual(['a', 'b', 'c', 'p']);
  // Everything, inverted, is nothing.
  await studio.press('ControlOrMeta+i');
  await expect.poll(() => selection(studio)).toEqual([]);

  await clickPiece(studio, c);
  await expect.poll(() => selection(studio)).toEqual(['c']);
  await studio.press('ControlOrMeta+i');
  await expect.poll(() => selection(studio)).toEqual(['a', 'b', 'p']);
  await studio.press('ControlOrMeta+i');
  await expect.poll(() => selection(studio)).toEqual(['c']);
});

test('All and Invert in the panel select every piece and swap the selection, as their keys do', async ({ studio }) => {
  await openWithMove(studio, [a, b, c, p]);
  await clickPiece(studio, c);
  await expect.poll(() => selection(studio)).toEqual(['c']);
  await studio.click('xf:invert');
  await expect.poll(() => selection(studio)).toEqual(['a', 'b', 'p']);
  await studio.click('xf:all');
  await expect.poll(() => selection(studio)).toEqual(['a', 'b', 'c', 'p']);
  // Selecting is not an edit.
  expect((await studio.diag()).history).toEqual({ undo: 0, redo: 0 });
});

test('Same part and Same colour in the panel select the matching pieces', async ({ studio }) => {
  // a and b are both 2 x 4 bricks; a and p are both Sunflower.
  await openWithMove(studio, [a, b, c, p]);
  await clickPiece(studio, a);
  await studio.click('xf:samepart');
  await expect.poll(() => selection(studio)).toEqual(['a', 'b']);

  await studio.press('Escape');
  await clickPiece(studio, a);
  await studio.click('xf:samecolor');
  await expect.poll(() => selection(studio)).toEqual(['a', 'p']);
});

test('Linked in the panel selects everything gripped to the selection, not what merely touches it', async ({
  studio,
}) => {
  const base = piece('base', 'p22', 0, 0, 0, COLOR.stone);
  const on = piece('on', 'b24', 0, 1, 0, COLOR.sunflower);
  // Flush against the side of `on`, but smooth walls grip nothing.
  const beside = piece('beside', 'b22', 4, 0, 0, COLOR.coral);
  await openWithMove(studio, [base, on, beside, b]);
  await clickPiece(studio, on);
  await expect.poll(() => selection(studio)).toEqual(['on']);
  await studio.click('xf:connected');
  await expect.poll(() => selection(studio)).toEqual(['base', 'on']);
});

// ---- Nudging with keys and the panel ----

const ARROWS = ['ArrowRight', 'ArrowUp', 'ArrowLeft', 'ArrowDown'];

// Presses each arrow key plain and with Shift, and checks `a` lands where the camera says that key points.
async function expectArrowsToFollow(studio, camera, from) {
  let at = from;
  for (const key of ARROWS) {
    const step = arrowStep(camera, studio.viewport(), middle([{ ...a, x: at.x, z: at.z }]), key);
    for (const [pressed, studs] of [
      [key, 1],
      [`Shift+${key}`, 4],
    ]) {
      at = { x: at.x + step.x * studs, z: at.z + step.z * studs };
      await studio.press(pressed);
      await expect.poll(() => layout(studio), `where ${pressed} leaves the piece`).toEqual({ a: [at.x, 0, at.z, 0] });
    }
  }
  return at;
}

test('arrow keys nudge the selection one stud the way they point on screen, and four studs with Shift', async ({
  studio,
}) => {
  await openWithMove(studio, [a]);
  await clickPiece(studio, a);
  const { camera } = await studio.settled();
  // Right then left and up then down, each by 1 and by 4, bring the piece home again.
  expect(await expectArrowsToFollow(studio, camera, { x: 0, z: 0 })).toEqual({ x: 0, z: 0 });
});

test('arrow keys follow the camera: after each quarter-turn orbit they nudge along a different axis', async ({
  studio,
}) => {
  // Four orbits, each a few dozen drawn frames. In software on CI that once took just over the three minutes allowed.
  test.slow();
  await openWithMove(studio, [a]);
  await clickPiece(studio, a);
  const { height } = studio.viewport();
  let was = arrowStep((await studio.settled()).camera, studio.viewport(), middle([a]), 'ArrowRight');
  for (const turn of ['first', 'second']) {
    // A right-drag across a quarter of the window's height swings the view a quarter turn round the plate.
    const from = await studio.worldPoint(-3, 0, -3);
    await studio.drag(from, { x: from.x + height / 4, y: from.y }, { button: 'right', steps: 20 });
    const { camera } = await studio.settled();
    const now = arrowStep(camera, studio.viewport(), middle([a]), 'ArrowRight');
    expect(now, `the ${turn} orbit has to change which way is right`).not.toEqual(was);
    expect(await expectArrowsToFollow(studio, camera, { x: 0, z: 0 })).toEqual({ x: 0, z: 0 });
    was = now;
  }
});

test('brackets and Page Up and Page Down change height by a plate, and Shift with Page Up or Down by a brick', async ({
  studio,
}) => {
  await openWithMove(studio, [a, b]);
  await clickPiece(studio, a);
  const steps = [
    [']', 1],
    ['PageUp', 2],
    ['Shift+PageUp', 5],
    ['[', 4],
    ['PageDown', 3],
    ['Shift+PageDown', 0],
    // The plate is the floor: a piece on it goes no lower.
    ['[', 0],
    ['PageDown', 0],
  ];
  for (const [key, height] of steps) {
    await studio.press(key);
    await expect.poll(() => layout(studio), `height after ${key}`).toEqual({ a: [0, height, 0, 0], b: four.b });
  }
});

test('the minus and plus buttons beside each position in the panel nudge one step along that axis', async ({
  studio,
}) => {
  await openWithMove(studio, [a, b]);
  await clickPiece(studio, a);
  const steps = [
    ['xf:nudge:x:1', [1, 0, 0, 0]],
    ['xf:nudge:z:1', [1, 0, 1, 0]],
    ['xf:nudge:y:1', [1, 1, 1, 0]],
    ['xf:nudge:x:-1', [0, 1, 1, 0]],
    ['xf:nudge:z:-1', [0, 1, 0, 0]],
    ['xf:nudge:y:-1', [0, 0, 0, 0]],
  ];
  for (const [button, spot] of steps) {
    await studio.click(button);
    await expect.poll(() => layout(studio), `after ${button}`).toEqual({ a: spot, b: four.b });
  }
  expect((await studio.diag()).undoLabel).toBe('Move 1 piece');
});

test('repeated nudges of the same selection are one undo step', async ({ studio }) => {
  await openWithMove(studio, [a, b]);
  await clickPiece(studio, a);
  // Three presses one after another, as fast as a finger taps a key, with no wait for the picture in between: nudges
  // only count as one step when each comes within 1.2 s of the last.
  await studio.page.keyboard.type(']]]');
  const raised = await studio.until((d) => spots(d.project.bricks).a[1] === 3, 'three nudges to lift the piece');
  expect(raised.history).toEqual({ undo: 1, redo: 0 });
  expect(raised.undoLabel).toBe('Move 1 piece');

  // Nudging a different selection starts a new step.
  await clickPiece(studio, b);
  await studio.page.keyboard.type(']]');
  const both = await studio.until((d) => spots(d.project.bricks).b[1] === 2, 'two nudges to lift the other piece');
  expect(both.history).toEqual({ undo: 2, redo: 0 });

  await studio.press('ControlOrMeta+z');
  await expect.poll(() => layout(studio)).toEqual({ a: [0, 3, 0, 0], b: four.b });
  await studio.press('ControlOrMeta+z');
  await expect.poll(() => layout(studio)).toEqual({ a: four.a, b: four.b });
  expect((await studio.diag()).history).toEqual({ undo: 0, redo: 2 });
});

test('a nudge into an occupied spot or off the plate is refused and changes nothing', async ({ studio }) => {
  // `a` starts one stud short of its neighbour, and `rim` sits against the plate's +x edge.
  const near = piece('a', 'b24', -1, 0, 0, COLOR.sunflower);
  const neighbour = piece('k', 'b24', 4, 0, 0, COLOR.coral);
  const rim = piece('rim', 'b24', 12, 0, 6, COLOR.ocean);
  await openWithMove(studio, [near, neighbour, rim]);
  await clickPiece(studio, near);
  await studio.click('xf:nudge:x:1');
  const touching = await studio.until((d) => spots(d.project.bricks).a[0] === 0, 'the piece to reach its neighbour');
  expect(touching.history).toEqual({ undo: 1, redo: 0 });

  await studio.click('xf:nudge:x:1');
  expectUntouched(await studio.diag(), touching);

  await clickPiece(studio, rim);
  await expect.poll(() => selection(studio)).toEqual(['rim']);
  await studio.click('xf:nudge:x:1');
  expectUntouched(await studio.diag(), touching);
  // It is the edge that stops it: the other way is free.
  await studio.click('xf:nudge:x:-1');
  await expect.poll(() => layout(studio)).toEqual({ a: [0, 0, 0, 0], k: [4, 0, 0, 0], rim: [11, 0, 6, 0] });
});

// ---- The gizmo ----

for (const [axis, by, lands] of [
  ['x', 3, [3, 0, 0, 0]],
  ['z', -2, [0, 0, -2, 0]],
  ['y', 4, [0, 4, 0, 0]],
]) {
  const far = `${by} ${axis === 'y' ? 'plates' : 'studs'}`;
  const title = `dragging the gizmo's ${axis} arrow ${far} moves the selection that far, on release, as one undo step`;
  test(title, async ({ studio }) => {
    await openWithMove(studio, [a, b]);
    await clickPiece(studio, a);
    const before = await studio.diag();

    await hold(studio, await arrowDrag(studio, axis, by));
    // Mid-drag the gizmo has gone with the preview, and the document has not changed.
    const during = await studio.diag();
    expectUntouched(during, before);
    expect(gizmoShift(before, during)).toBeGreaterThan(5);

    await release(studio);
    const after = await studio.until((d) => d.history.undo === 1, 'the drag to land as one edit');
    expect(spots(after.project.bricks)).toEqual({ a: lands, b: four.b });
    expect(after.undoLabel).toBe('Move 1 piece');
    expect(after.sel).toEqual(['a']);
    // The gizmo stays where the preview had it.
    expect(gizmoShift(during, after)).toBeLessThan(0.5);

    await studio.press('ControlOrMeta+z');
    await expect.poll(() => layout(studio)).toEqual({ a: four.a, b: four.b });
    expect((await studio.diag()).history).toEqual({ undo: 0, redo: 1 });
  });
}

test('a gizmo arrow moves in whole studs: a drag rounds to the nearest stud, and under half a stud is no move', async ({
  studio,
}) => {
  await openWithMove(studio, [a]);
  await clickPiece(studio, a);
  await hold(studio, await arrowDrag(studio, 'x', 2.4));
  await release(studio);
  await expect.poll(() => layout(studio)).toEqual({ a: [2, 0, 0, 0] });

  const moved = await studio.diag();
  expect(moved.history).toEqual({ undo: 1, redo: 0 });
  await hold(studio, await arrowDrag(studio, 'x', -0.4));
  await release(studio);
  expectUntouched(await studio.diag(), moved);

  await hold(studio, await arrowDrag(studio, 'x', 0.6));
  await release(studio);
  await expect.poll(() => layout(studio)).toEqual({ a: [3, 0, 0, 0] });
  expect((await studio.diag()).history).toEqual({ undo: 2, redo: 0 });
});

test("dragging the gizmo's square slides the whole selection across the plate, on release, as one undo step", async ({
  studio,
}) => {
  await openWithMove(studio, [a, b, c]);
  await clickPiece(studio, a);
  await clickPiece(studio, b, { modifiers: ['Shift'] });
  await expect.poll(() => selection(studio)).toEqual(['a', 'b']);
  const before = await studio.diag();

  await hold(studio, await squareDrag(studio, -2, 3));
  const during = await studio.diag();
  expectUntouched(during, before);
  expect(gizmoShift(before, during)).toBeGreaterThan(5);

  await release(studio);
  const after = await studio.until((d) => d.history.undo === 1, 'the drag to land as one edit');
  expect(spots(after.project.bricks)).toEqual({ a: [-2, 0, 3, 0], b: [-12, 0, -3, 0], c: four.c });
  expect(after.undoLabel).toBe('Move 2 pieces');
  expect(gizmoShift(during, after)).toBeLessThan(0.5);

  await studio.press('ControlOrMeta+z');
  await expect.poll(() => layout(studio)).toEqual({ a: four.a, b: four.b, c: four.c });
});

test("dragging the gizmo's ring turns the selection in quarter turns, on release, as one undo step", async ({
  studio,
}) => {
  await openWithMove(studio, [a, b]);
  await clickPiece(studio, a);
  const before = await studio.diag();

  // A quarter of the way round, anticlockwise seen from above.
  await hold(studio, await ringDrag(studio, 1), { steps: 3 });
  expectUntouched(await studio.diag(), before);
  await release(studio);
  const turned = await studio.until((d) => d.history.undo === 1, 'the turn to land as one edit');
  // The 2 x 4 brick now runs along z, about the same middle, and its turn count went up by one.
  expect(spots(turned.project.bricks)).toEqual({ a: [1, 0, -1, 1], b: four.b });
  expect(turned.undoLabel).toBe('Rotate 1 piece');

  // A third of a quarter is not enough to turn it; two thirds snaps to the next quarter.
  await hold(studio, await ringDrag(studio, 1 / 3), { steps: 3 });
  await release(studio);
  expectUntouched(await studio.diag(), turned);
  await hold(studio, await ringDrag(studio, 2 / 3), { steps: 3 });
  await release(studio);
  await expect.poll(() => layout(studio)).toEqual({ a: [0, 0, 0, 2], b: four.b });

  // Clockwise turns it back the other way.
  await hold(studio, await ringDrag(studio, -1), { steps: 3 });
  await release(studio);
  await expect.poll(() => layout(studio)).toEqual({ a: [1, 0, -1, 1], b: four.b });
  expect((await studio.diag()).history).toEqual({ undo: 3, redo: 0 });
});

test('a gizmo drag into an occupied spot is refused on release: the pieces go back and nothing changes', async ({
  studio,
}) => {
  const blocker = piece('k', 'b24', 6, 0, 0, COLOR.coral);
  await openWithMove(studio, [a, blocker]);
  await clickPiece(studio, a);
  const before = await studio.diag();

  // Three studs along x would put `a` over the first stud of the brick in its way.
  await hold(studio, await arrowDrag(studio, 'x', 3));
  const during = await studio.diag();
  expectUntouched(during, before);
  expect(gizmoShift(before, during)).toBeGreaterThan(5);
  await release(studio);
  const after = await studio.diag();
  expectUntouched(after, before);
  expect(after.sel).toEqual(['a']);
  expect(gizmoShift(before, after)).toBeLessThan(0.5);
  // The brick is drawn back where it was, too: a click on its old place finds it there.
  await studio.press('Escape');
  await expect.poll(() => selection(studio)).toEqual([]);
  await clickPiece(studio, a);
  await expect.poll(() => selection(studio)).toEqual(['a']);

  // Two studs is free, so the same drag made shorter goes through.
  await hold(studio, await arrowDrag(studio, 'x', 2));
  await release(studio);
  await expect.poll(() => layout(studio)).toEqual({ a: [2, 0, 0, 0], k: [6, 0, 0, 0] });
});

test('undo, redo and letting go of a gizmo drag each redraw the build once', async ({ studio }) => {
  await openWithMove(studio, [a, b]);
  await clickPiece(studio, a);
  const rebuilds = await countRebuilds(studio);

  await hold(studio, await arrowDrag(studio, 'x', 3));
  expect(await rebuilds(), 'the drag itself is drawn as it goes').toBeGreaterThan(0);
  await release(studio);
  await studio.until((d) => d.history.undo === 1, 'the drag to land');
  expect(await rebuilds(), 'letting go').toBe(1);
  await studio.press('ControlOrMeta+z');
  await studio.until((d) => d.history.undo === 0, 'undo to take the move back');
  expect(await rebuilds(), 'undo').toBe(1);
  await studio.press('ControlOrMeta+Shift+z');
  await studio.until((d) => d.history.undo === 1, 'redo to bring the move back');
  expect(await rebuilds(), 'redo').toBe(1);

  // A drag that is refused or cancelled changes no document, so it has to draw the pieces back itself, once.
  await hold(studio, await arrowDrag(studio, 'y', -2));
  await rebuilds();
  await release(studio);
  expect(await rebuilds(), 'letting go of a refused drag').toBe(1);
  await hold(studio, await arrowDrag(studio, 'x', 2));
  await rebuilds();
  await studio.press('Escape');
  expect(await rebuilds(), 'Esc').toBe(1);
  await release(studio);
  expect(await rebuilds(), 'letting go after Esc').toBe(0);

  // Undo with a piece in hand puts the piece back into the scene and leaves the edit before it to the next Undo.
  await studio.press('Escape');
  await clickPiece(studio, b, { button: 'right' });
  await studio.until((d) => d.wheel?.id === 'b', 'the wheel to open');
  await studio.press('m');
  await studio.until((d) => d.carry, 'the piece to be picked up');
  await rebuilds();
  await studio.press('ControlOrMeta+z');
  const back = await studio.until((d) => !d.carry, 'the piece to be put back');
  expect(back.history.undo).toBe(1);
  expect(await rebuilds(), 'undo with a piece in hand').toBe(1);
  await studio.press('ControlOrMeta+z');
  await studio.until((d) => d.history.undo === 0, 'the next undo to take the move back');
  expect(await rebuilds(), 'the undo after it').toBe(1);
  await clickPiece(studio, b);
  await expect.poll(() => selection(studio)).toEqual(['b']);
});

test('Esc in the middle of a gizmo drag puts the pieces back, and letting go then moves nothing', async ({
  studio,
}) => {
  await openWithMove(studio, [a, b]);
  await clickPiece(studio, a);
  const before = await studio.diag();

  await hold(studio, await arrowDrag(studio, 'x', 3));
  expect(gizmoShift(before, await studio.diag())).toBeGreaterThan(5);
  await studio.press('Escape');
  // Only the drag is over: the piece is still selected, with the gizmo back where it first stood.
  const cancelled = await studio.diag();
  expectUntouched(cancelled, before);
  expect(cancelled.sel).toEqual(['a']);
  expect(gizmoShift(before, cancelled)).toBeLessThan(0.5);

  await release(studio);
  expectUntouched(await studio.diag(), before);
  // A second Esc is an ordinary one and clears the selection. The brick is drawn back where it was, too: a click on
  // its old place finds it there.
  await studio.press('Escape');
  await expect.poll(() => selection(studio)).toEqual([]);
  await clickPiece(studio, a);
  await expect.poll(() => selection(studio)).toEqual(['a']);
  // The next drag is a drag like any other.
  await hold(studio, await arrowDrag(studio, 'x', 2));
  await release(studio);
  await expect.poll(() => layout(studio)).toEqual({ a: [2, 0, 0, 0], b: four.b });
});

test('undo in the middle of a gizmo drag cancels the drag and leaves the edit before it alone', async ({ studio }) => {
  await openWithMove(studio, [a, b]);
  await clickPiece(studio, a);
  await studio.click('xf:nudge:z:1');
  const nudged = await studio.until((d) => d.history.undo === 1, 'the nudge to land');
  expect(spots(nudged.project.bricks)).toEqual({ a: [0, 0, 1, 0], b: four.b });

  await hold(studio, await arrowDrag(studio, 'x', 3));
  expect(gizmoShift(nudged, await studio.diag())).toBeGreaterThan(5);
  await studio.press('ControlOrMeta+z');
  // The drag is over and nothing else happened: the gizmo is back on the piece where the nudge left it.
  const cancelled = await studio.diag();
  expectUntouched(cancelled, nudged);
  expect(cancelled.sel).toEqual(['a']);
  expect(gizmoShift(nudged, cancelled)).toBeLessThan(0.5);

  // Letting go of the mouse now moves nothing.
  await release(studio);
  expectUntouched(await studio.diag(), nudged);
  // With no drag going on, undo takes the nudge back.
  await studio.press('ControlOrMeta+z');
  await expect.poll(() => layout(studio)).toEqual({ a: four.a, b: four.b });
  const undone = await studio.diag();
  expect(undone.history).toEqual({ undo: 0, redo: 1 });
  expect(undone.redoLabel).toBe('Move 1 piece');

  // Redo in the middle of a drag cancels the drag the same way, and the nudge can still be redone afterwards.
  await hold(studio, await arrowDrag(studio, 'x', 3));
  await studio.press('ControlOrMeta+Shift+z');
  await release(studio);
  expectUntouched(await studio.diag(), undone);
  await studio.press('ControlOrMeta+Shift+z');
  await expect.poll(() => layout(studio)).toEqual({ a: [0, 0, 1, 0], b: four.b });
  // It brings back the nudge alone; the dragged moves never happened.
  expect((await studio.diag()).history).toEqual({ undo: 1, redo: 0 });
});

test('undo in the middle of a gizmo drag with nothing to undo cancels the drag too', async ({ studio }) => {
  await openWithMove(studio, [a, b]);
  await clickPiece(studio, a);
  const before = await studio.diag();
  expect(before.history).toEqual({ undo: 0, redo: 0 });

  await hold(studio, await arrowDrag(studio, 'x', 3));
  expect(gizmoShift(before, await studio.diag())).toBeGreaterThan(5);
  await studio.press('ControlOrMeta+z');
  const cancelled = await studio.diag();
  expectUntouched(cancelled, before);
  expect(gizmoShift(before, cancelled)).toBeLessThan(0.5);

  await release(studio);
  expectUntouched(await studio.diag(), before);
});

// The three shapes of screen the studio lays itself out for. The gizmo is the same size on each and the build is not: on a
// phone held sideways a stud is some 8 px long, so a finger that slips by half that is already nearer the next one.
const SCREENS = {
  'a wide screen': { width: 1440, height: 900 },
  'a phone held upright': { width: 390, height: 844 },
  'a phone on its side': { width: 844, height: 390 },
};
// How near a handle of the gizmo a finger or a pen takes hold of it, in pixels. Mirrors dist/src/studio/pointer.js.
const FINGER_REACH = 26;

// Selects `a`, and returns a screen point on the piece `n` beside it that the gizmo's x arrow runs over, and a function
// that gives the point `by` pixels further along that arrow.
async function overNeighbour(studio) {
  await openWithMove(studio, [a, n]);
  await studio.tapWorld(2, 3, 1);
  await expect.poll(() => selection(studio)).toEqual(['a']);
  const at = await studio.worldPoint(5, 3, 0.5);
  const d = await studio.diag();
  expect(gizmoDistance(d.gizmo, at), 'the point is in reach of a handle').toBeLessThan(FINGER_REACH);
  const [tail, tip] = handle(d, 'x');
  const length = Math.hypot(tip.x - tail.x, tip.y - tail.y);
  const along = (by) => ({
    x: at.x + ((tip.x - tail.x) / length) * by,
    y: at.y + ((tip.y - tail.y) / length) * by,
  });
  return { at, along };
}

for (const [screen, viewport] of Object.entries(SCREENS)) {
  test.describe(`with a finger on ${screen}`, () => {
    test.use({ hasTouch: true, viewport });

    test('a tap near the gizmo that slips a little still reaches the piece under it', async ({ studio }) => {
      const { at, along } = await overNeighbour(studio);
      const before = await studio.diag();
      // No finger lands and lifts on the same spot. Anywhere else on the build up to 6 px is a tap, so it is here too.
      let picked = false;
      for (const slip of [0, 1, 2, 4, 5, -1, -4]) {
        await gesture(studio, [[0, at], [40, along(slip)], [80]]);
        picked = !picked;
        const tapped = await studio.diag();
        expect(tapped.sel, `after a slip of ${slip} px`).toEqual(picked ? ['a', 'n'] : ['a']);
        expectUntouched(tapped, before);
      }
    });
  });
}

test('a tap of a pen near the gizmo that slips a little still reaches the piece under it', async ({ studio }) => {
  await openWithMove(studio, [a, n]);
  await clickPiece(studio, a);
  const before = await studio.diag();
  const at = await studio.worldPoint(5, 3, 0.5);
  expect(gizmoDistance(before.gizmo, at), 'the point is in reach of a handle').toBeLessThan(FINGER_REACH);
  await gesture(studio, [[0, at], [40, { x: at.x + 3, y: at.y }], [80]], { pointer: 'pen' });
  const tapped = await studio.diag();
  expect(tapped.sel).toEqual(['a', 'n']);
  expectUntouched(tapped, before);
});

test.describe('with a finger', () => {
  test.use({ hasTouch: true });

  test('a tap near the gizmo reaches the piece under it, and a drag there still moves the selection', async ({
    studio,
  }) => {
    const { at } = await overNeighbour(studio);
    await studio.page.touchscreen.tap(at.x, at.y);
    await expect.poll(() => selection(studio)).toEqual(['a', 'n']);
    await studio.page.touchscreen.tap(at.x, at.y);
    await expect.poll(() => selection(studio)).toEqual(['a']);
    expect((await studio.diag()).history).toEqual({ undo: 0, redo: 0 });

    // From the same spot, two studs back along the arrow. However quick it is, it picks nothing under the finger.
    const [from, to] = await arrowDrag(studio, 'x', -2);
    const back = { x: at.x + to.x - from.x, y: at.y + to.y - from.y };
    await gesture(studio, [[0, at], [60, back], [120]]);
    await expect.poll(() => layout(studio)).toEqual({ a: [-2, 0, 0, 0], n: [4, 0, 0, 0] });
    expect(await selection(studio)).toEqual(['a']);

    // And a second tap in the middle of the selected piece lets go of it.
    await studio.tapWorld(0, 3, 1);
    await expect.poll(() => selection(studio)).toEqual([]);
  });

  test('a finger that comes back from a drag, rests, or is joined by another near the gizmo makes no tap', async ({
    studio,
  }) => {
    const { at, along } = await overNeighbour(studio);
    const before = await studio.diag();
    const outAndBack = [[0, at], [60, along(60)], [120, at], [180]];
    const TOUCHES = [
      // As quick as a tap, and a drag all the same: it ends where it began.
      ['goes out and comes back', outAndBack],
      ['goes out and comes back within one frame', outAndBack, { atOnce: true }],
      // As still as a tap, and longer.
      ['rests for more than half a second', [[0, at], [600]]],
      ['is joined by another', [[0, at], [40, at, along(-60)], [80]]],
    ];
    for (const [what, steps, options] of TOUCHES) {
      await gesture(studio, steps, options);
      const after = await studio.diag();
      expectUntouched(after, before);
      expect(after.sel, `after a finger that ${what}`).toEqual(['a']);
    }
    // The spot is a good one: a tap there does reach the piece.
    await gesture(studio, [[0, at], [80]]);
    expect(await selection(studio)).toEqual(['a', 'n']);
  });
});

test('a click on a handle of the gizmo picks the piece under it, as it does without the gizmo', async ({ studio }) => {
  await openWithMove(studio, [a, n]);
  await clickPiece(studio, a);
  const before = await studio.diag();
  // Where the handle crosses `n`. Not dragged, the press is a click on the piece.
  const [tail, tip] = handle(before, 'x');
  const over = await studio.screen(5, 1.5, 1);
  const part = Math.hypot(over.x - tail.x, over.y - tail.y) / Math.hypot(tip.x - tail.x, tip.y - tail.y);
  await studio.mouseClick(tail.x + (tip.x - tail.x) * part, tail.y + (tip.y - tail.y) * part);
  const after = await studio.diag();
  expectUntouched(after, before);
  expect(after.sel).toEqual(['n']);
  // Without a selection there is no gizmo, and the same click does the same.
  await studio.press('Escape');
  await studio.mouseClick(tail.x + (tip.x - tail.x) * part, tail.y + (tip.y - tail.y) * part);
  await expect.poll(() => selection(studio)).toEqual(['n']);
});

// ---- Typed positions ----

test('a typed number is an absolute position, and one with a sign in front is relative', async ({ studio }) => {
  await openWithMove(studio, [a, b]);
  await clickPiece(studio, a);
  // Each plain number is typed over a different position, so it can only be right as an absolute one.
  const entries = [
    ['x', '0', '7', [7, 0, 0, 0]],
    ['x', '7', '+3', [10, 0, 0, 0]],
    ['x', '10', '4', [4, 0, 0, 0]],
    ['z', '0', '-2', [4, 0, -2, 0]],
    ['z', '-2', '-5', [4, 0, -5, 0]],
    ['z', '-5', '~-1', [4, 0, -6, 0]],
    ['y', '0', '6', [4, 6, -6, 0]],
    ['y', '6', '2', [4, 2, -6, 0]],
  ];
  for (const [index, [axis, shows, text, spot]] of entries.entries()) {
    const input = await typeInto(studio, axis, shows, text);
    await expect(input, `the ${axis} field closes after ${text}`).toHaveCount(0);
    const d = await studio.diag();
    expect(spots(d.project.bricks), `after typing ${text} for ${axis}`).toEqual({ a: spot, b: four.b });
    expect(d.history).toEqual({ undo: index + 1, redo: 0 });
    expect(d.undoLabel).toBe('Move 1 piece');
  }
});

test('typed millimetres, studs and plates convert to grid positions', async ({ studio }) => {
  await openWithMove(studio, [a, b]);
  await clickPiece(studio, a);
  const entries = [
    // A stud is 8 mm and a plate 3.2 mm.
    ['x', '0', '24mm', [3, 0, 0, 0]],
    ['x', '3', '2 studs', [2, 0, 0, 0]],
    ['x', '2', '+16 mm', [4, 0, 0, 0]],
    ['y', '0', '2 studs', [4, 5, 0, 0]],
    ['y', '5', '9.6mm', [4, 3, 0, 0]],
    ['y', '3', '6 plates', [4, 6, 0, 0]],
    ['z', '0', '5 plates', [4, 6, 2, 0]],
  ];
  for (const [axis, shows, text, spot] of entries) {
    const input = await typeInto(studio, axis, shows, text);
    await expect(input, `the ${axis} field closes after ${text}`).toHaveCount(0);
    expect(await layout(studio), `after typing ${text} for ${axis}`).toEqual({ a: spot, b: four.b });
  }
});

test('a typed value that lands between grid positions is refused with a message and changes nothing', async ({
  studio,
}) => {
  await openWithMove(studio, [a, b]);
  await clickPiece(studio, a);
  const before = await studio.diag();
  const refusals = [
    ['x', '2.25', 'Positions are whole or half studs; 2.25 lands between them'],
    ['x', '2.5', 'Half a stud off, it cannot stand on the plate'],
    ['x', '10mm', 'Positions are whole or half studs; 10mm lands between them'],
    ['y', '0.5', 'Positions are whole plates; 0.5 lands between them'],
    ['y', '1 stud', 'Positions are whole plates; 1 stud lands between them'],
    ['z', 'far', 'Enter a number, like 4, +2, 24mm or 3 plates'],
  ];
  for (const [axis, text, message] of refusals) {
    const input = await typeInto(studio, axis, '0', text);
    // The field stays open on what was typed, and says why.
    await expect(input).toHaveJSProperty('validationMessage', message);
    await expect(input).toHaveValue(text);
    expectUntouched(await studio.diag(), before);
    await studio.page.keyboard.press('Escape');
    await expect(input).toHaveCount(0);
  }
  expectUntouched(await studio.diag(), before);
  expect((await studio.diag()).sel).toEqual(['a']);
});

test('a typed position that is occupied or off the plate is refused and the field says why', async ({ studio }) => {
  const blocker = piece('k', 'b24', 6, 0, 0, COLOR.coral);
  await openWithMove(studio, [a, blocker]);
  await clickPiece(studio, a);
  const before = await studio.diag();
  const refusals = [
    ['x', '3', 'Space is occupied by a brick 2 × 4'],
    ['x', '+13', 'Outside the build plate'],
    ['y', '-1', 'Outside the build plate'],
  ];
  for (const [axis, text, message] of refusals) {
    const input = await typeInto(studio, axis, '0', text);
    await expect(input).toHaveJSProperty('validationMessage', message);
    expectUntouched(await studio.diag(), before);
    await studio.page.keyboard.press('Escape');
    await expect(input).toHaveCount(0);
  }

  // Right up against the other brick is fine.
  const input = await typeInto(studio, 'x', '0', '2');
  await expect(input).toHaveCount(0);
  expect(await layout(studio)).toEqual({ a: [2, 0, 0, 0], k: [6, 0, 0, 0] });
});

test('Esc in a position field leaves it without moving anything', async ({ studio }) => {
  await openWithMove(studio, [a, b]);
  await clickPiece(studio, a);
  const before = await studio.diag();
  const input = await openField(studio, 'x', '0');
  await studio.page.keyboard.type('9');
  await studio.page.keyboard.press('Escape');
  await expect(input).toHaveCount(0);
  const after = await studio.diag();
  expectUntouched(after, before);
  // Esc went to the field, not to the studio: the piece is still selected.
  expect(after.sel).toEqual(['a']);
});

// ---- The panel's actions ----

test('Rotate in the panel and the R key each give the selection a quarter turn about its middle', async ({
  studio,
}) => {
  await openWithMove(studio, [a, n, b]);
  await clickPiece(studio, n);
  await clickPiece(studio, a, { modifiers: ['Shift'] });
  await expect.poll(() => selection(studio)).toEqual(['a', 'n']);

  // The pair is 6 x 2 with the small brick on its +x end. Anticlockwise from above, that end swings round to -z.
  await studio.click('xf:rotate');
  await expect.poll(() => layout(studio)).toEqual({ a: [2, 0, 0, 1], n: [2, 0, -2, 1], b: four.b });
  const once = await studio.diag();
  expect(once.undoLabel).toBe('Rotate 2 pieces');
  expect(once.history).toEqual({ undo: 1, redo: 0 });

  // A second quarter makes a half turn: the same 6 x 2 footprint, with the small brick now on the -x end.
  await studio.press('r');
  await expect.poll(() => layout(studio)).toEqual({ a: [2, 0, 0, 2], n: [0, 0, 1, 2], b: four.b });
  expect((await studio.diag()).history).toEqual({ undo: 2, redo: 0 });
});

test('Flip X mirrors the selection in place, left to right', async ({ studio }) => {
  await openWithMove(studio, [a, n, b]);
  await clickPiece(studio, n);
  await clickPiece(studio, a, { modifiers: ['Shift'] });
  await studio.click('xf:mirror:x');
  // The pair still covers x 0 to 6, with the small brick on the other end.
  await expect.poll(() => layout(studio)).toEqual({ a: [2, 0, 0, 0], n: [0, 0, 0, 0], b: four.b });
  const d = await studio.diag();
  expect(d.undoLabel).toBe('Mirror 2 pieces');
  expect(d.history).toEqual({ undo: 1, redo: 0 });
  expect(d.pieces).toBe(3);
});

test('Flip Z mirrors the selection in place, front to back', async ({ studio }) => {
  await openWithMove(studio, [a, n, b]);
  await clickPiece(studio, n);
  await clickPiece(studio, a, { modifiers: ['Shift'] });
  await studio.click('xf:mirror:z');
  // The pair still covers z 0 to 2; the 1-deep brick moves from the near row to the far one.
  await expect.poll(() => layout(studio)).toEqual({ a: [0, 0, 0, 0], n: [4, 0, 1, 0], b: four.b });
  const d = await studio.diag();
  expect(d.undoLabel).toBe('Mirror 2 pieces');
  expect(d.history).toEqual({ undo: 1, redo: 0 });
});

test('Flip Z turns a slope round to face the other way, and Flip X leaves it as it was', async ({ studio }) => {
  // A slope falls away along z, so its mirror image in z faces the opposite way and in x is itself.
  const slope = piece('s', 's22', -4, 0, 4, COLOR.ocean);
  await openWithMove(studio, [slope, b]);
  await clickPiece(studio, slope);
  await studio.click('xf:mirror:z');
  await expect.poll(() => layout(studio)).toEqual({ s: [-4, 0, 4, 2], b: four.b });
  const flipped = await studio.diag();
  expect(flipped.history).toEqual({ undo: 1, redo: 0 });

  await studio.click('xf:mirror:x');
  expectUntouched(await studio.diag(), flipped);
});

test('Mirror Copy X adds a mirrored copy alongside the selection and selects both', async ({ studio }) => {
  await openWithMove(studio, [a, n]);
  await clickPiece(studio, n);
  await clickPiece(studio, a, { modifiers: ['Shift'] });
  await studio.click('xf:mirrorcopy:x');
  const d = await studio.until((now) => now.pieces === 4, 'the mirrored copy to appear');
  // The originals cover x 0 to 6. Their mirror image starts there: the small brick first, then the long one.
  expect(shapes(d.project.bricks)).toEqual([
    { part: 'b24', x: 0, y: 0, z: 0, r: 0, color: COLOR.sunflower },
    { part: 'b12', x: 4, y: 0, z: 0, r: 0, color: COLOR.coral },
    { part: 'b12', x: 6, y: 0, z: 0, r: 0, color: COLOR.coral },
    { part: 'b24', x: 8, y: 0, z: 0, r: 0, color: COLOR.sunflower },
  ]);
  expect(spots(d.project.bricks)).toMatchObject({ a: [0, 0, 0, 0], n: [4, 0, 0, 0] });
  expect(d.sel).toHaveLength(4);
  expect(d.undoLabel).toBe('Mirror copy of 2 pieces');
  expect(d.history).toEqual({ undo: 1, redo: 0 });

  await studio.press('ControlOrMeta+z');
  await expect.poll(() => layout(studio)).toEqual({ a: [0, 0, 0, 0], n: [4, 0, 0, 0] });
});

test('Mirror Copy Z adds a mirrored copy behind the selection', async ({ studio }) => {
  await openWithMove(studio, [a, n]);
  await clickPiece(studio, n);
  await clickPiece(studio, a, { modifiers: ['Shift'] });
  await studio.click('xf:mirrorcopy:z');
  const d = await studio.until((now) => now.pieces === 4, 'the mirrored copy to appear');
  // The originals cover z 0 to 2, so the copy covers z 2 to 4 with the 1-deep brick against its far side.
  expect(shapes(d.project.bricks)).toEqual([
    { part: 'b24', x: 0, y: 0, z: 0, r: 0, color: COLOR.sunflower },
    { part: 'b24', x: 0, y: 0, z: 2, r: 0, color: COLOR.sunflower },
    { part: 'b12', x: 4, y: 0, z: 0, r: 0, color: COLOR.coral },
    { part: 'b12', x: 4, y: 0, z: 3, r: 0, color: COLOR.coral },
  ]);
  expect(d.sel).toHaveLength(4);
  expect(d.undoLabel).toBe('Mirror copy of 2 pieces');
});

test('ControlOrMeta+D puts a copy right beside the selection and selects the copy', async ({ studio }) => {
  await openWithMove(studio, [a, b]);
  await clickPiece(studio, a);
  await studio.press('ControlOrMeta+d');
  const d = await studio.until((now) => now.pieces === 3, 'the copy to appear');
  const copy = d.project.bricks.find((brick) => !['a', 'b'].includes(brick.id));
  // One brick's length along x, touching the original.
  expect(shape(copy)).toEqual({ part: 'b24', x: 4, y: 0, z: 0, r: 0, color: COLOR.sunflower });
  expect(spots(d.project.bricks)).toMatchObject({ a: four.a, b: four.b });
  expect(d.sel).toEqual([copy.id]);
  expect(d.undoLabel).toBe('Copy 1 piece');
  expect(d.history).toEqual({ undo: 1, redo: 0 });
});

test('a copy goes behind the selection when the spot beside it is taken', async ({ studio }) => {
  const beside = piece('k', 'b24', 4, 0, 0, COLOR.coral);
  await openWithMove(studio, [a, beside]);
  await clickPiece(studio, a);
  await studio.click('xf:dup');
  const d = await studio.until((now) => now.pieces === 3, 'the copy to appear');
  const copy = d.project.bricks.find((brick) => !['a', 'k'].includes(brick.id));
  expect(shape(copy)).toEqual({ part: 'b24', x: 0, y: 0, z: 2, r: 0, color: COLOR.sunflower });
  expect(d.sel).toEqual([copy.id]);
});

test('Delete removes the selection and the toast offers Undo, which brings it back', async ({ studio }) => {
  await openWithMove(studio, [a, b, c, p]);
  await clickPiece(studio, a);
  await clickPiece(studio, b, { modifiers: ['Shift'] });
  await expect.poll(() => selection(studio)).toEqual(['a', 'b']);
  const undoButtons = (d) => d.zones.filter((zone) => zone.id === 'undo');
  const [toolbar, ...others] = undoButtons(await studio.diag());
  expect(others).toEqual([]);

  await studio.page.keyboard.press('Delete');
  // A second Undo comes up, away from the toolbar's: the one in the toast.
  const gone = await studio.until((d) => undoButtons(d).length === 2, 'the toast to offer Undo');
  expect(spots(gone.project.bricks)).toEqual({ c: four.c, p: four.p });
  expect(gone.sel).toEqual([]);
  expect(gone.undoLabel).toBe('Delete 2 pieces');
  expect(gone.history).toEqual({ undo: 1, redo: 0 });
  const toast = undoButtons(gone).find((zone) => Math.abs(zone.y - toolbar.y) > toolbar.h);
  expect(toast, 'an Undo button away from the toolbar').toBeDefined();

  // The toast only stays a few seconds, so the click goes straight to where it was just seen.
  await studio.page.mouse.click(toast.x + toast.w / 2, toast.y + toast.h / 2);
  await expect.poll(() => layout(studio)).toEqual(four);
  expect((await studio.diag()).history).toEqual({ undo: 0, redo: 1 });
});

test('with gravity on, Delete says how many pieces fell and which patterns came apart', async ({ studio }) => {
  const rider = piece('rider', 'b22', 1, 3, 0, COLOR.coral);
  const twin = { ...piece('f/1/0', 'b22', -4, 3, 0, COLOR.coral), feature: 'f' };
  const under = piece('under', 'b22', -4, 0, 0, COLOR.stone);
  const pattern = { id: 'f', name: 'Row', sources: ['rider'], count: '2', x: '-5', y: '0', z: '0' };
  await recordWords(studio);
  await studio.open({
    project: build([a, under, rider, twin], { version: 2, features: [pattern] }),
    settings: { gravity: true, sound: true },
  });
  await studio.press('w');
  await studio.until((d) => d.tool === 'transform', 'the Move tool to be in hand');
  // The rider hides the top of the brick, so click its front face.
  await studio.clickWorld(2, 1.5, 2);
  await expect.poll(() => selection(studio)).toEqual(['a']);
  await studio.press('Delete');
  const gone = await studio.until((d) => d.pieces === 3, 'the support to be deleted');
  expect(spots(gone.project.bricks).rider).toEqual([1, 0, 0, 0]);
  expect(gone.project.features ?? []).toEqual([]);
  await expect.poll(() => words(studio)).toContain('1 fell, pattern dissolved');
});

test('Delete in the panel and the Backspace key remove the selection too', async ({ studio }) => {
  await openWithMove(studio, [a, b, c, p]);
  await clickPiece(studio, c);
  await clickPiece(studio, p, { modifiers: ['Shift'] });
  await expect.poll(() => selection(studio)).toEqual(['c', 'p']);
  await studio.click('xf:delete');
  const gone = await studio.until((d) => d.pieces === 2, 'the two pieces to be deleted');
  expect(spots(gone.project.bricks)).toEqual({ a: four.a, b: four.b });
  expect(gone.sel).toEqual([]);
  expect(gone.undoLabel).toBe('Delete 2 pieces');
  expect(gone.history).toEqual({ undo: 1, redo: 0 });

  await clickPiece(studio, b);
  await expect.poll(() => selection(studio)).toEqual(['b']);
  await studio.press('Backspace');
  await expect.poll(() => layout(studio)).toEqual({ a: four.a });
  const last = await studio.diag();
  expect(last.undoLabel).toBe('Delete 1 piece');
  expect(last.history).toEqual({ undo: 2, redo: 0 });
});

test('Array makes copies a step apart through its dialog and selects the whole row', async ({ studio }) => {
  const source = piece('a', 'b24', -8, 0, 2, COLOR.sunflower);
  await openWithMove(studio, [source, b]);
  await clickPiece(studio, source);
  const { dialog, field, apply } = await openArray(studio);
  // It opens on three in a row, a brick's length apart.
  await expect(field('count')).toHaveValue('3');
  await expect(field('x')).toHaveValue('4');
  await expect(field('y')).toHaveValue('0');
  await expect(field('z')).toHaveValue('0');
  await expect(field('link')).not.toBeChecked();

  await field('x').fill('5');
  await field('y').fill('3');
  await field('z').fill('-3');
  await apply.click();
  await expect(dialog).toHaveCount(0);
  const d = await studio.until((now) => now.pieces === 4, 'the array to make its copies');
  const copies = d.project.bricks.filter((brick) => !['a', 'b'].includes(brick.id));
  expect(shapes(copies)).toEqual([
    { part: 'b24', x: -3, y: 3, z: -1, r: 0, color: COLOR.sunflower },
    { part: 'b24', x: 2, y: 6, z: -4, r: 0, color: COLOR.sunflower },
  ]);
  expect(spots(d.project.bricks)).toMatchObject({ a: [-8, 0, 2, 0], b: four.b });
  expect([...d.sel].sort()).toEqual(['a', ...copies.map((brick) => brick.id)].sort());
  expect(d.undoLabel).toBe('Array of 3');
  expect(d.history).toEqual({ undo: 1, redo: 0 });
  expect(d.project.features).toBeUndefined();

  await studio.press('ControlOrMeta+z');
  await expect.poll(() => layout(studio)).toEqual({ a: [-8, 0, 2, 0], b: four.b });
});

test('the count in the Array dialog is the total, so 5 makes four copies', async ({ studio }) => {
  const source = piece('a', 'b22', -10, 0, 2, COLOR.leaf);
  await openWithMove(studio, [source]);
  await clickPiece(studio, source);
  const { dialog, field, apply } = await openArray(studio);
  await expect(field('x')).toHaveValue('2');
  await field('count').fill('5');
  await field('x').fill('3');
  await apply.click();
  await expect(dialog).toHaveCount(0);
  const d = await studio.until((now) => now.pieces === 5, 'the array to make its copies');
  expect(d.project.bricks.map((brick) => brick.x).sort((one, two) => one - two)).toEqual([-10, -7, -4, -1, 2]);
  expect(d.undoLabel).toBe('Array of 5');
});

test('a refused array shows the reason in the dialog and changes nothing', async ({ studio }) => {
  await openWithMove(studio, [a, b]);
  await clickPiece(studio, a);
  const before = await studio.diag();
  const { dialog, field, error, apply, cancel } = await openArray(studio);
  await expect(error).toHaveText('');
  const refusals = [
    ['count', '1', 'An array needs at least 2'],
    ['count', '2.5', '2.5 has to come to a whole number'],
    // Back to three, now stepping by less than the brick is long, so the copies would overlap it.
    ['count', '3', null],
    ['x', '2', 'Space is occupied by a brick 2 × 4'],
    ['x', '9', 'Outside the build plate'],
  ];
  for (const [name, value, message] of refusals) {
    await field(name).fill(value);
    if (!message) continue;
    await apply.click();
    await expect(error).toHaveText(message);
    await expect(dialog).toBeVisible();
    expectUntouched(await studio.diag(), before);
  }

  await cancel.click();
  await expect(dialog).toHaveCount(0);
  const after = await studio.diag();
  expectUntouched(after, before);
  expect(after.sel).toEqual(['a']);
});

test('Keep linked makes the array a pattern, whose copies follow their source', async ({ studio }) => {
  const source = piece('a', 'b24', -8, 0, 2, COLOR.sunflower);
  await openWithMove(studio, [source, b]);
  await clickPiece(studio, source);
  const { dialog, field, apply } = await openArray(studio);
  await field('link').check();
  await apply.click();
  await expect(dialog).toHaveCount(0);

  const d = await studio.until((now) => now.pieces === 4, 'the pattern to make its copies');
  expect(d.project.features).toHaveLength(1);
  const [pattern] = d.project.features;
  const step = { count: '3', x: '4', y: '0', z: '0' };
  expect(pattern).toEqual({ id: expect.any(String), name: 'Pattern 1', sources: ['a'], ...step });
  // A project with a pattern in it is a version 2 file.
  expect(d.project.version).toBe(2);
  const copies = d.project.bricks.filter((brick) => brick.feature === pattern.id);
  expect(shapes(copies)).toEqual([
    { part: 'b24', x: -4, y: 0, z: 2, r: 0, color: COLOR.sunflower },
    { part: 'b24', x: 0, y: 0, z: 2, r: 0, color: COLOR.sunflower },
  ]);
  expect(d.project.bricks.filter((brick) => !brick.feature).map((brick) => brick.id)).toEqual(['a', 'b']);
  expect(d.undoLabel).toBe('Add Pattern 1');
  expect(d.history).toEqual({ undo: 1, redo: 0 });
  expect(d.sel).toEqual(['a']);

  // Moving the source moves its copies with it.
  await studio.click('xf:nudge:z:1');
  const moved = await studio.until((now) => spots(now.project.bricks).a[2] === 3, 'the source to move');
  expect(shapes(moved.project.bricks.filter((brick) => brick.feature === pattern.id))).toEqual([
    { part: 'b24', x: -4, y: 0, z: 3, r: 0, color: COLOR.sunflower },
    { part: 'b24', x: 0, y: 0, z: 3, r: 0, color: COLOR.sunflower },
  ]);
});

const assemblies = (d) => Object.fromEntries(d.project.bricks.map((brick) => [brick.id, brick.assembly ?? null]));

test('ControlOrMeta+G groups the selection, and its pieces then select as one', async ({ studio }) => {
  await openWithMove(studio, [a, b, c, p]);
  await clickPiece(studio, a);
  await clickPiece(studio, b, { modifiers: ['Shift'] });
  await expect.poll(() => selection(studio)).toEqual(['a', 'b']);
  await studio.zone('xf:group');

  await studio.press('ControlOrMeta+g');
  const d = await studio.until((now) => now.project.assemblies?.length === 1, 'the group to be made');
  expect(d.project.assemblies).toEqual([{ id: expect.any(String), name: 'Group 1' }]);
  const group = d.project.assemblies[0].id;
  expect(assemblies(d)).toEqual({ a: group, b: group, c: null, p: null });
  expect(spots(d.project.bricks)).toEqual(four);
  expect(d.undoLabel).toBe('Group 2 pieces');
  expect(d.history).toEqual({ undo: 1, redo: 0 });
  // The panel now offers to take the group apart.
  await studio.zone('xf:ungroup');
  expect(await studio.hasZone('xf:group')).toBe(false);

  await studio.press('Escape');
  await expect.poll(() => selection(studio)).toEqual([]);
  await clickPiece(studio, b);
  await expect.poll(() => selection(studio)).toEqual(['a', 'b']);
  // Adding or removing either one adds or removes both.
  await clickPiece(studio, c);
  await clickPiece(studio, a, { modifiers: ['Shift'] });
  await expect.poll(() => selection(studio)).toEqual(['a', 'b', 'c']);
  await clickPiece(studio, b, { modifiers: ['Shift'] });
  await expect.poll(() => selection(studio)).toEqual(['c']);
});

test('a group moves as one, and survives a reload', async ({ studio }) => {
  await openWithMove(studio, [a, b, c, p]);
  await clickPiece(studio, a);
  await clickPiece(studio, b, { modifiers: ['Shift'] });
  await studio.press('ControlOrMeta+g');
  const grouped = await studio.until((d) => d.project.assemblies?.length === 1, 'the group to be made');
  await studio.autosaved();
  await studio.reload();

  const back = await studio.diag();
  expect(back.project).toEqual(grouped.project);
  await studio.press('w');
  await clickPiece(studio, a);
  await expect.poll(() => selection(studio)).toEqual(['a', 'b']);
  await studio.click('xf:nudge:y:1');
  await expect.poll(() => layout(studio)).toEqual({ ...four, a: [0, 1, 0, 0], b: [-10, 1, -6, 0] });
  expect((await studio.diag()).undoLabel).toBe('Move 2 pieces');
});

test('Shift+ControlOrMeta+G ungroups, and the pieces select one at a time again', async ({ studio }) => {
  const grouped = [{ ...a, assembly: 'g' }, { ...b, assembly: 'g' }, c];
  await openWithMove(studio, grouped, { version: 2, assemblies: [{ id: 'g', name: 'Group 1' }] });
  await clickPiece(studio, a);
  await expect.poll(() => selection(studio)).toEqual(['a', 'b']);

  await studio.press('ControlOrMeta+Shift+KeyG');
  const d = await studio.until((now) => !now.project.assemblies, 'the group to be taken apart');
  expect(assemblies(d)).toEqual({ a: null, b: null, c: null });
  expect(d.project.version).toBe(1);
  expect(d.undoLabel).toBe('Ungroup Group 1');
  expect(d.history).toEqual({ undo: 1, redo: 0 });
  await studio.zone('xf:group');

  await studio.press('Escape');
  await clickPiece(studio, a);
  await expect.poll(() => selection(studio)).toEqual(['a']);
  // Undo puts the group back together.
  await studio.press('ControlOrMeta+z');
  const again = await studio.until((now) => now.project.assemblies?.length === 1, 'undo to regroup');
  expect(assemblies(again)).toEqual({ a: 'g', b: 'g', c: null });
});

test('Group and Ungroup in the panel make a group and take it apart, as their keys do', async ({ studio }) => {
  await openWithMove(studio, [a, b, c, p]);
  await clickPiece(studio, a);
  await clickPiece(studio, b, { modifiers: ['Shift'] });
  await expect.poll(() => selection(studio)).toEqual(['a', 'b']);
  await studio.click('xf:group');
  const made = await studio.until((d) => d.project.assemblies?.length === 1, 'the group to be made');
  const group = made.project.assemblies[0].id;
  expect(assemblies(made)).toEqual({ a: group, b: group, c: null, p: null });
  expect(made.undoLabel).toBe('Group 2 pieces');

  await studio.click('xf:ungroup');
  const apart = await studio.until((d) => !d.project.assemblies, 'the group to be taken apart');
  expect(assemblies(apart)).toEqual({ a: null, b: null, c: null, p: null });
  expect(apart.undoLabel).toBe('Ungroup Group 1');
  expect(apart.history).toEqual({ undo: 2, redo: 0 });
});

test('Isolate hides every other piece, and Show all brings them back', async ({ studio }) => {
  await openWithMove(studio, [a, b, c, p]);
  await clickPiece(studio, a);
  expect((await studio.diag()).visOff).toBe(0);
  await studio.click('xf:isolate');
  const alone = await studio.until((d) => d.visOff === 3, 'the other three pieces to be hidden');
  // Hiding is a view, not an edit: the pieces are all still in the document.
  expect(spots(alone.project.bricks)).toEqual(four);
  expect(alone.history).toEqual({ undo: 0, redo: 0 });
  await studio.zone('xf:showall');
  expect(await studio.hasZone('xf:isolate')).toBe(false);

  // A hidden piece can't be selected: not by select all, and a click where it stood lands on the plate.
  await studio.press('ControlOrMeta+a');
  await expect.poll(() => selection(studio)).toEqual(['a']);
  await clickPiece(studio, b);
  await expect.poll(() => selection(studio)).toEqual([]);

  await clickPiece(studio, a);
  await studio.click('xf:showall');
  await studio.until((d) => d.visOff === 0, 'the hidden pieces to come back');
  await studio.zone('xf:isolate');
  await clickPiece(studio, b);
  await expect.poll(() => selection(studio)).toEqual(['b']);
});

test('Linked and Same part leave hidden pieces out of the selection', async ({ studio }) => {
  const base = piece('base', 'p22', 0, 0, 0, COLOR.stone);
  const on = piece('on', 'b24', 0, 1, 0, COLOR.sunflower);
  await openWithMove(studio, [base, on, b]);
  await clickPiece(studio, on);
  await studio.click('xf:isolate');
  await studio.until((d) => d.visOff === 2, 'the other two pieces to be hidden');
  // `base` is gripped to `on` and `b` is the same part, but neither can be seen, so neither is picked up.
  await studio.click('xf:connected');
  expect(await selection(studio)).toEqual(['on']);
  await studio.click('xf:samepart');
  expect(await selection(studio)).toEqual(['on']);

  await studio.click('xf:showall');
  await studio.until((d) => d.visOff === 0, 'the hidden pieces to come back');
  await studio.click('xf:connected');
  await expect.poll(() => selection(studio)).toEqual(['base', 'on']);
  await studio.click('xf:samepart');
  await expect.poll(() => selection(studio)).toEqual(['b', 'base', 'on']);
});

test('a hidden piece still takes up its space', async ({ studio }) => {
  const beside = piece('k', 'b24', 4, 0, 0, COLOR.coral);
  await openWithMove(studio, [a, beside]);
  await clickPiece(studio, a);
  await studio.click('xf:isolate');
  const alone = await studio.until((d) => d.visOff === 1, 'the neighbour to be hidden');
  await studio.click('xf:nudge:x:1');
  expectUntouched(await studio.diag(), alone);
  // Away from the hidden brick is free.
  await studio.click('xf:nudge:x:-1');
  await expect.poll(() => layout(studio)).toEqual({ a: [-1, 0, 0, 0], k: [4, 0, 0, 0] });
});

// ---- What the studio says ----
// Toasts and the hint line are drawn rather than laid out in HTML, and diagnostics does not carry their text, so these
// tests note what the studio paints (recordWords in support/move.js).

const says = (studio, text) => expect.poll(() => words(studio), `the studio to say "${text}"`).toContain(text);

test('a refused nudge says why: the space is occupied, or it is outside the build plate', async ({ studio }) => {
  const neighbour = piece('k', 'b24', 4, 0, 0, COLOR.coral);
  const rim = piece('rim', 'b24', 12, 0, 6, COLOR.ocean);
  await recordWords(studio);
  await openWithMove(studio, [a, neighbour, rim]);
  await clickPiece(studio, a);
  await expect.poll(() => selection(studio)).toEqual(['a']);
  const before = await studio.diag();
  expect(await words(studio)).not.toContain('Space is occupied by a brick 2 × 4');
  await studio.click('xf:nudge:x:1');
  await says(studio, 'Space is occupied by a brick 2 × 4');
  expectUntouched(await studio.diag(), before);

  await clickPiece(studio, rim);
  await expect.poll(() => selection(studio)).toEqual(['rim']);
  expect(await words(studio)).not.toContain('Outside the build plate');
  await studio.click('xf:nudge:x:1');
  await says(studio, 'Outside the build plate');
  expectUntouched(await studio.diag(), before);
});

test('the hint says why while a gizmo drag sits on a spot it cannot take, and a toast says so on release', async ({
  studio,
}) => {
  const blocker = piece('k', 'b24', 6, 0, 0, COLOR.coral);
  await recordWords(studio);
  await openWithMove(studio, [a, blocker]);
  await clickPiece(studio, a);
  const before = await studio.diag();

  await hold(studio, await arrowDrag(studio, 'x', 3));
  await says(studio, 'Move X +3 studs: Space is occupied by a brick 2 × 4');
  // That was the hint. The toast, which says only why, comes when the mouse lets go.
  expect(await words(studio)).not.toContain('Space is occupied by a brick 2 × 4');
  await release(studio);
  await says(studio, 'Space is occupied by a brick 2 × 4');
  expectUntouched(await studio.diag(), before);
});

test('the hint says how far a gizmo drag will move or turn the selection', async ({ studio }) => {
  await recordWords(studio);
  await openWithMove(studio, [a, b]);
  await clickPiece(studio, a);
  const drags = [
    [() => arrowDrag(studio, 'z', -2), 'Move Z -2 studs', [0, 0, -2, 0]],
    [() => arrowDrag(studio, 'y', 4), 'Move Y +4 plates', [0, 4, -2, 0]],
    [() => squareDrag(studio, 3, 1), 'Move X 3, Z 1 studs', [3, 4, -1, 0]],
    [() => ringDrag(studio, 1), 'Rotate 90°', [4, 4, -2, 1]],
  ];
  for (const [path, hint, lands] of drags) {
    expect(await words(studio)).not.toContain(hint);
    await hold(studio, await path(), { steps: 3 });
    await says(studio, hint);
    await release(studio);
    await expect.poll(() => layout(studio), `where the piece is after "${hint}"`).toEqual({ a: lands, b: four.b });
  }
});

test('Copy says so when there is no room beside, behind or on top of the selection, and changes nothing', async ({
  studio,
}) => {
  const beside = piece('k1', 'b24', 4, 0, 0, COLOR.coral);
  const behind = piece('k2', 'b24', 0, 0, 2, COLOR.ocean);
  // One stud of the top is taken, on the far corner, which is enough to keep a copy off it.
  const onTop = piece('k3', 'b11', 0, 3, 0, COLOR.leaf);
  await recordWords(studio);
  await openWithMove(studio, [a, beside, behind, onTop]);
  await clickPiece(studio, a);
  await expect.poll(() => selection(studio)).toEqual(['a']);
  const before = await studio.diag();
  await studio.press('ControlOrMeta+d');
  await says(studio, 'No room for a copy right beside it');
  const after = await studio.diag();
  expectUntouched(after, before);
  expect(after.sel).toEqual(['a']);
});

test('Group needs at least two pieces: one on its own is refused, and the studio says so', async ({ studio }) => {
  await recordWords(studio);
  await openWithMove(studio, [a, b]);
  await clickPiece(studio, a);
  await expect.poll(() => selection(studio)).toEqual(['a']);
  const before = await studio.diag();
  await studio.press('ControlOrMeta+g');
  await says(studio, 'Pick at least two pieces to group');
  const after = await studio.diag();
  expectUntouched(after, before);
  expect(after.project.assemblies).toBeUndefined();
});

test('with nothing selected, Delete and Copy change nothing and the studio asks for a selection', async ({
  studio,
}) => {
  await recordWords(studio);
  await openWithMove(studio, [a, b]);
  const before = await studio.diag();
  expect(before.sel).toEqual([]);
  await studio.press('Delete');
  await says(studio, 'Select some pieces with the Move Tool first');
  await studio.press('ControlOrMeta+d');
  await studio.press('Backspace');
  expectUntouched(await studio.diag(), before);
});
