// What the studio hands to the graphics card, counted where it is handed over: an init script wraps the calls that fill
// a buffer and adds up their bytes, frame by frame (watchUploads in support/render.js; it only watches). A build should
// cost what changed, not what it holds: turning the camera sends no piece at all, and an edit sends the pieces it
// touched.
//
// The pieces of a part are drawn from two vertex buffers, a matrix and a colour for each piece. A piece that changes is
// written into them where it sits, so `vertex` bytes, the bytes written into vertex buffers that already exist, are the
// measure here. Before the scene learned to send only what changed (commit fd61cd2) every drawn frame wrote every
// part's buffers again whole, each with room for 2,000 pieces: 54 parts x 2,000 x 76 bytes = 8,208,000 bytes a frame.
import { test, expect, project, UNIT, COLOR } from './support/studio.js';
import {
  wall,
  still,
  quiet,
  watchUploads,
  hide,
  markPictures,
  holdPictures,
  takeUploads,
  total,
  screenColours,
  shows,
} from './support/render.js';

// One piece in its part's buffers: a 4 x 4 matrix and a colour, as 32-bit floats.
const SLOT = (16 + 3) * 4;
// "A few kilobytes": a thousandth of what one frame used to send.
const FEW_KB = 4096;
// A frame where only the camera moved still tells every mesh in the scene where the camera is: one 4 x 4 matrix, 64
// bytes, written into that mesh's own uniform block. That is the whole allowance, and it does not grow with the build:
// the scene has 88 meshes whatever it holds (the 83 parts, the ground, the base plate, its studs, its grid and the
// markers that show where a piece will connect), and MESHES leaves room for a few more. A part's matrices in a uniform
// block would be one write of 4,096 bytes or more, as the markers' were on every frame before.
const MATRIX = 64;
const MESHES = 91;

// How many frames the camera turns for. Without a graphics card, as in CI, a frame of 2,000 pieces takes up to five
// seconds to draw. Every one of them is held to the allowance, and the old scene breaks it in the first.
const TURN = 8;

const most = (frames, kind) => Math.max(0, ...frames.map((frame) => frame[kind]));

// Puts the numbers of one scenario in the test's output and in its report, whether or not the checks after it pass.
function record(what, frames) {
  const line =
    `${what}: ${frames.length} frames, ${frames.filter((frame) => frame.vertex + frame.uniform > 0).length} with ` +
    `uploads; vertex ${total(frames, 'vertex')} bytes in all, ${most(frames, 'vertex')} at most in a frame; ` +
    `new vertex buffers ${total(frames, 'made')}; uniform ${total(frames, 'uniform')} in all, ` +
    `${most(frames, 'uniform')} at most in a frame, ${most(frames, 'largest')} at most in one write`;
  test.info().annotations.push({ type: 'uploads', description: line });
  console.log(`[uploads] ${line}`);
}

// Where the top centre of a 2 x 4 brick is, as the driver's world coordinates: x and z in studs, y in plates.
const top = (brick) => [brick.x + 2, brick.y + 3, brick.z + 1];

// Six parts with four pieces each, set apart on the plate: a build where no part has many pieces.
function assortment() {
  const bricks = [];
  ['b24', 'p24', 't24', 's24', 'b22', 'r22'].forEach((part, row) => {
    for (let i = 0; i < 4; i++) {
      bricks.push({
        id: `${part}-${i}`,
        part,
        x: -16 + i * 6,
        y: 0,
        z: -14 + row * 4,
        r: 0,
        color: Object.values(COLOR)[(row + i) % 12],
      });
    }
  });
  return { format: 'bricklab', version: 1, name: 'An assortment', bricks };
}

// Eight 2 x 2 bricks in one column, in the air over the far corner of the plate: above the box the sun's shadow is
// drawn in, and above the top of the screen unless the camera is pulled all the way back.
function tower() {
  const bricks = [];
  for (let i = 0; i < 8; i++) {
    bricks.push({ id: `high${i}`, part: 'b22', x: 14, y: 57 + i * 3, z: -16, r: 0, color: Object.values(COLOR)[i] });
  }
  return { format: 'bricklab', version: 1, name: 'A tower in the air', bricks };
}

// Opens the tower, lets the camera draw it once, selects all of it with the Move tool and closes in on the plate until
// neither the camera nor the sun has the tower in view. The count starts there.
async function outOfView(studio, seed) {
  const { page } = studio,
    middle = [15, 69 * UNIT, -15];
  await studio.open({ project: seed });
  await holdPictures(page);
  let d = await quiet(studio);
  expect(d.project.bricks).toEqual(seed.bricks);

  // Pulled all the way back, the camera has the tower on screen.
  for (let i = 0; i < 4; i++) await studio.click('minus');
  d = await studio.settled();
  const far = project(d.camera, studio.viewport(), middle);
  expect(far.y, 'how far down the screen the middle of the tower is, pulled back').toBeGreaterThan(0);
  await studio.click('tool:transform');
  await studio.press('Control+a');
  await studio.until((now) => now.sel.length === 8, 'the tower to be selected');
  await quiet(studio);

  // Close in on the middle of the plate, the tower is more than a screen above the top.
  for (let i = 0; i < 14; i++) await studio.click('plus');
  d = await studio.settled();
  const near = project(d.camera, studio.viewport(), middle);
  expect(near.y, 'how far down the screen it is, close in').toBeLessThan(-studio.viewport().height);
  await quiet(studio);
  await takeUploads(page);
}

// Selects a 2 x 4 brick with the Move tool, takes the z arrow by its middle and pulls it as far across the screen as
// one stud toward the viewer reaches from the brick's centre: one step of a drag. The piece follows as a preview, and
// the document changes on release. Returns what was handed over for that step, the mouse button still down.
async function dragOneStud(studio, target) {
  const { page } = studio;
  await studio.click('tool:transform');
  await studio.clickWorld(...top(target));
  let d = await studio.until((now) => now.sel.length === 1 && now.gizmo.length, 'the brick to be selected');
  expect(d.sel).toEqual([target.id]);
  const [from, tip] = d.gizmo.find((handle) => handle.id === 'z').points,
    grip = { x: (from.x + tip.x) / 2, y: (from.y + tip.y) / 2 },
    centre = [target.x + 2, (target.y + 1.5) * UNIT, target.z + 1],
    here = project(d.camera, studio.viewport(), centre),
    there = project(d.camera, studio.viewport(), [centre[0], centre[1], centre[2] + 1]);
  await page.mouse.move(grip.x, grip.y);
  await page.mouse.down();
  await quiet(studio);
  await takeUploads(page);
  await page.mouse.move(grip.x + there.x - here.x, grip.y + there.y - here.y);
  d = await quiet(studio);
  expect(d.history.undo, 'edits before the release').toBe(0);
  return takeUploads(page);
}

test('turning the camera around 2,000 pieces sends none of them again', async ({ studio, page }) => {
  await watchUploads(page);
  await studio.open({ project: wall(2000) });
  await holdPictures(page);
  let d = await still(studio);
  expect(d.pieces).toBe(2000);
  record('loading 2,000 pieces', await takeUploads(page));

  // The right button turns the camera. It goes down on the ground beside the plate, where there is no piece to open a
  // wheel on, and moves far enough to be a drag before the count starts. Every move then waits for its frame. The count
  // does not wait for the camera to stop first: it eases out over dozens of frames, and nothing depends on where it is.
  const from = await studio.worldPoint(24, 0, 0);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down({ button: 'right' });
  await page.mouse.move(from.x - 10, from.y);
  await studio.frames(2);
  const before = (await studio.diag()).frames;
  await takeUploads(page);
  for (let i = 1; i <= TURN; i++) {
    await page.mouse.move(from.x - 10 - i * 30, from.y);
    await studio.frames(1);
  }
  const frames = await takeUploads(page);
  d = await studio.diag();
  await page.mouse.up({ button: 'right' });
  record('orbit, 2,000 pieces', frames);

  expect(d.frames - before, 'frames drawn while the camera turned').toBeGreaterThanOrEqual(TURN);
  expect(d.pieces).toBe(2000);
  expect(most(frames, 'vertex'), 'vertex bytes in any one frame').toBe(0);
  expect(most(frames, 'made'), 'bytes of new vertex buffers in any one frame').toBe(0);
  expect(most(frames, 'largest'), 'bytes of the largest uniform write').toBeLessThanOrEqual(MATRIX);
  expect(most(frames, 'uniform'), 'uniform bytes in any one frame').toBeLessThanOrEqual(MESHES * MATRIX);
  expect(total(frames, 'uniform'), 'uniform bytes while the camera turned').toBeGreaterThan(0);
});

test('placing one piece on 1,999 sends that piece', async ({ studio, page }) => {
  await watchUploads(page);
  await studio.open({ project: wall(1999) });
  let d = await still(studio);
  expect(d.pieces).toBe(1999);

  // The build gets its first picture before anything is counted.
  await studio.until((now) => now.pictures.stored === 1, 'the first picture');
  await markPictures(page);
  // The top layer stops short of the near rows, so the layer under it is open there.
  await takeUploads(page);
  await studio.clickWorld(2, 45, 9);
  await studio.until((now) => now.pieces === 2000, 'the 2,000th piece');
  d = await still(studio);
  expect(await hide(page)).toBe(1);
  await studio.frames(3);
  const all = await takeUploads(page),
    frames = all.filter((frame) => !frame.picture),
    pictures = all.filter((frame) => frame.picture);
  record('placing one piece on 1,999', frames);

  expect(d.pieces).toBe(2000);
  expect(total(frames, 'vertex'), 'vertex bytes from the click to rest').toBeLessThan(FEW_KB);
  expect(total(frames, 'vertex'), 'vertex bytes from the click to rest').toBeGreaterThanOrEqual(SLOT);
  // When the page is hidden a picture of the build is taken, in a frame of its own that shows nothing. That drawing has another
  // size than the screen, so the renderer makes every mesh ready anew and sends the part that changed whole, once.
  expect(pictures.length).toBe(1);
  expect(total(pictures, 'vertex'), 'vertex bytes for the picture').toBeLessThanOrEqual(2048 * SLOT);
});

test('one step of dragging one piece among 1,999 sends that piece', async ({ studio, page }) => {
  await watchUploads(page);
  const seed = wall(1999),
    target = seed.bricks[1998];
  await studio.open({ project: seed });
  await holdPictures(page);
  await still(studio);
  const frames = await dragOneStud(studio, target);
  record('one step of dragging one piece among 1,999', frames);

  await page.mouse.up();
  const d = await studio.until((now) => now.history.undo === 1, 'the drag to land');
  expect(d.project.bricks[1998]).toEqual({ ...target, z: target.z + 1 });
  expect(total(frames, 'vertex'), 'vertex bytes for the step').toBeLessThanOrEqual(4 * SLOT);
  expect(total(frames, 'vertex'), 'vertex bytes for the step').toBeGreaterThanOrEqual(SLOT);
});

// A part with few pieces has small buffers, and the renderer would rather keep a small part's matrices in a uniform
// block, which it can only send whole. The lower bound says the moved piece went the same way as in a big part.
test('one step of dragging one piece of a part that has four sends that piece', async ({ studio, page }) => {
  await watchUploads(page);
  const seed = assortment(),
    target = seed.bricks[0];
  await studio.open({ project: seed });
  await holdPictures(page);
  const d = await still(studio);
  expect(d.project.bricks).toEqual(seed.bricks);
  record('loading 24 pieces of six parts', await takeUploads(page));
  const frames = await dragOneStud(studio, target);
  record('one step of dragging one piece of a part that has four', frames);

  await page.mouse.up();
  const after = await studio.until((now) => now.history.undo === 1, 'the drag to land');
  expect(after.project.bricks[0]).toEqual({ ...target, z: target.z + 1 });
  expect(total(frames, 'vertex'), 'vertex bytes for the step').toBeLessThanOrEqual(4 * SLOT);
  expect(total(frames, 'vertex'), 'vertex bytes for the step').toBeGreaterThanOrEqual(SLOT);
});

test('undoing the removal of 2,000 pieces sends each of them once', async ({ studio, page }) => {
  await watchUploads(page);
  await studio.open({ project: wall(2000) });
  await holdPictures(page);
  await still(studio);
  await studio.click('tool:transform');
  await studio.press('Control+a');
  await studio.until((now) => now.sel.length === 2000, 'every piece to be selected');
  await studio.press('Delete');
  await studio.until((now) => now.pieces === 0, 'every piece to go');
  await quiet(studio);

  await takeUploads(page);
  await studio.press('Control+z');
  await studio.until((now) => now.pieces === 2000, 'undo to bring every piece back');
  const d = await still(studio);
  const frames = await takeUploads(page);
  record('undo of a 2,000-piece removal', frames);

  expect(d.pieces).toBe(2000);
  expect(d.sel, 'what the removal took is picked again').toHaveLength(2000);
  expect(total(frames, 'vertex'), 'vertex bytes from the undo to rest').toBeLessThan(2000 * SLOT + FEW_KB);
  expect(total(frames, 'vertex'), 'vertex bytes from the undo to rest').toBeGreaterThanOrEqual(2000 * SLOT);
});

// The sun's pass and the camera's pass each keep their own note of how new a part's pieces on the card are, and a pass
// that comes to a part late takes the card to be current. So a change that waits while nothing draws a part is lost if
// the pass that draws it next is one that never drew it before. Here the camera draws the tower, then nothing does
// while it comes down, then the sun does: every step that waited has to be handed over then.
test('a tower moved while nothing draws it is sent when the sun comes to draw it', async ({ studio, page }) => {
  await watchUploads(page);
  const seed = tower();
  await outOfView(studio, seed);

  // Down three plates at a time until something is handed over: the sun has come to draw the tower.
  const frames = [];
  let steps = 0;
  while (total(frames, 'vertex') === 0 && steps < 12) {
    steps++;
    await studio.press('Shift+PageDown');
    await studio.until((now) => now.project.bricks[0].y === seed.bricks[0].y - 3 * steps, `step ${steps} down`);
    await quiet(studio);
    frames.push(...(await takeUploads(page)));
  }
  record('a tower of 8 brought down while nothing draws it', frames);

  expect(steps, 'steps down before the sun drew the tower').toBeGreaterThan(1);
  expect(total(frames, 'vertex'), 'vertex bytes once the sun drew the tower').toBe(steps * 8 * SLOT);
});

// A part that keeps changing while nothing draws it has its changes waiting, one range of its buffers for each edit.
// Past 64 of them (RANGES in dist/src/scene.js) the scene lets go of the list and marks every piece of the part instead.
// Every edit here moves the whole tower, so losing any piece from that mark leaves it where it was before all of them.
test('a tower moved 66 times while nothing draws it is sent once, whole, when it is looked at', async ({
  studio,
  page,
}) => {
  await watchUploads(page);
  const seed = tower();
  await outOfView(studio, seed);

  // Down three plates, then down and up by one until 66 edits are waiting: four plates down in all. The 66th is the first
  // to find more than 64 ranges, and nothing after it adds to the mark.
  await page.keyboard.press('Shift+PageDown');
  for (let i = 0; i < 65; i++) await page.keyboard.press(i % 2 ? 'PageUp' : 'PageDown');
  const landed = seed.bricks.map((brick) => ({ ...brick, y: brick.y - 4 }));
  await studio.until((now) => now.project.bricks[0].y === landed[0].y, 'the last of the moves');
  let d = await quiet(studio);
  expect(d.project.bricks).toEqual(landed);
  expect(total(await takeUploads(page), 'vertex'), 'vertex bytes while nothing draws the tower').toBe(0);

  await studio.press('Control+k');
  await page.keyboard.type('Frame Selection');
  await studio.press('Enter');
  await studio.settled();
  d = await quiet(studio);
  const frames = await takeUploads(page);
  record('a tower of 8 looked at after 66 moves', frames);
  expect(total(frames, 'vertex'), 'vertex bytes once the camera drew the tower').toBe(8 * SLOT);

  // And it stands where it landed. A brick left behind would show the colour of the one that belongs under it. Only the
  // first five colours are strong enough to be told by their hue.
  await studio.press('Escape');
  await studio.until((now) => now.sel.length === 0, 'the selection to clear');
  await quiet(studio);
  const points = landed.map(({ y }) => project(d.camera, studio.viewport(), [15, (y + 1.5) * UNIT, -14])),
    seen = await screenColours(page, points);
  expect(seen.slice(0, 5).map((rgb, i) => shows(rgb, landed[i].color))).toEqual([true, true, true, true, true]);
});
