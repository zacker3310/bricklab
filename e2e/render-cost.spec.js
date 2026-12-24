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
import { wall, still, quiet, watchUploads, takeUploads, total } from './support/render.js';

// One piece in its part's buffers: a 4 x 4 matrix and a colour, as 32-bit floats.
const SLOT = (16 + 3) * 4;
// "A few kilobytes": a thousandth of what one frame used to send.
const FEW_KB = 4096;
// A frame where only the camera moved still tells every mesh in the scene where the camera is: one 4 x 4 matrix, 64
// bytes, written into that mesh's own uniform block. That is the whole allowance, and it does not grow with the build:
// the scene has 59 meshes whatever it holds (the 54 parts, the ground, the base plate, its studs, its grid and the
// markers that show where a piece will connect), and MESHES leaves room for a few more. A part's matrices in a uniform
// block would be one write of 4,096 bytes or more, as the markers' were on every frame before.
const MATRIX = 64;
const MESHES = 64;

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
  let d = await still(studio);
  expect(d.pieces).toBe(2000);
  record('loading 2,000 pieces', await takeUploads(page));

  // The right button turns the camera. It goes down on the ground beside the plate, where there is no piece to open a
  // wheel on, and moves far enough to be a drag before the count starts. Every move then waits for its frame.
  const from = await studio.worldPoint(24, 0, 0);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down({ button: 'right' });
  await page.mouse.move(from.x - 10, from.y);
  await quiet(studio);
  const before = (await studio.diag()).frames;
  await takeUploads(page);
  for (let i = 1; i <= 60; i++) {
    await page.mouse.move(from.x - 10 - i * 4, from.y);
    await studio.frames(1);
  }
  const frames = await takeUploads(page);
  d = await studio.diag();
  await page.mouse.up({ button: 'right' });
  record('orbit, 2,000 pieces', frames);

  expect(d.frames - before, 'frames drawn while the camera turned').toBeGreaterThanOrEqual(60);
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

  // The top layer stops short of the near rows, so the layer under it is open there.
  await takeUploads(page);
  await studio.clickWorld(2, 45, 9);
  await studio.until((now) => now.pieces === 2000, 'the 2,000th piece');
  d = await still(studio);
  const frames = await takeUploads(page);
  record('placing one piece on 1,999', frames);

  expect(d.pieces).toBe(2000);
  expect(total(frames, 'vertex'), 'vertex bytes from the click to rest').toBeLessThan(FEW_KB);
  expect(total(frames, 'vertex'), 'vertex bytes from the click to rest').toBeGreaterThanOrEqual(SLOT);
});

test('one step of dragging one piece among 1,999 sends that piece', async ({ studio, page }) => {
  await watchUploads(page);
  const seed = wall(1999),
    target = seed.bricks[1998];
  await studio.open({ project: seed });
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
  expect(d.sel).toEqual([]);
  expect(total(frames, 'vertex'), 'vertex bytes from the undo to rest').toBeLessThan(2000 * SLOT + FEW_KB);
  expect(total(frames, 'vertex'), 'vertex bytes from the undo to rest').toBeGreaterThanOrEqual(2000 * SLOT);
});
