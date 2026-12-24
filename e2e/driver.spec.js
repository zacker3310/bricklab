// The driver's own behaviour, where a mistake in it would make every other test lie.
import { test, expect, shape } from './support/studio.js';
import { place, expectCamera, HOME, brick } from './support/build.js';

// Counts the presses a drag makes, and whether a wheel was open at any press after the first: each press after the first
// is one the studio read as a hold and the driver backed out of.
function countPresses(studio) {
  const mouse = studio.page.mouse;
  const down = mouse.down.bind(mouse);
  const seen = { presses: 0 };
  mouse.down = (options) => {
    seen.presses++;
    return down(options);
  };
  return seen;
}

// A drag that starts on a piece must reach the studio as a drag at the first attempt, however slowly this machine
// draws: if the first movement trailed the press by the 450 ms a hold takes, the driver would have to press again.
test('a drag that starts on a piece is one press, and the wheel never opens', async ({ studio }) => {
  await studio.open();
  await place(studio, 2, 0, 1);
  // The same spot on the brick that the test below proves is one where a resting press opens the wheel.
  const from = await studio.worldPoint(2, 3, 1);
  const quarter = studio.viewport().height / 4;
  for (const round of [1, 2, 3]) {
    const seen = countPresses(studio);
    await studio.drag(from, { x: from.x + quarter, y: from.y }, { button: 'right' });
    expect(seen.presses, `orbit ${round} took one press`).toBe(1);
    await expectCamera(studio, { position: [-42, 30, 34], target: HOME.target });
    expect((await studio.diag()).wheel).toBeNull();
    // Back to where it started, so the next round presses the same spot on the brick.
    await studio.drag(from, { x: from.x - quarter, y: from.y }, { button: 'right' });
    await expectCamera(studio, HOME);
  }
  const d = await studio.diag();
  expect(d.wheel).toBeNull();
  expect(d.project.bricks.map(shape)).toEqual([brick('b24', 0, 0, 0)]);
});

// On a slow machine the first movement of a drag can reach the studio after the 450 ms a hold takes, and the studio then
// opens the piece's wheel instead of dragging. Here the movement of the first press is held back on purpose.
test('a drag whose first movement arrives late is backed out and made again', async ({ studio }) => {
  await studio.open();
  await place(studio, 2, 0, 1);
  const mouse = studio.page.mouse;
  const down = mouse.down.bind(mouse);
  const move = mouse.move.bind(mouse);
  let presses = 0;
  let late = false;
  let wheels = 0;
  mouse.down = (options) => {
    late = presses++ === 0;
    return down(options);
  };
  mouse.move = async (x, y, options) => {
    if (late) {
      late = false;
      await studio.until((d) => !!d.wheel, 'the hold to open the wheel');
      wheels++;
    }
    return move(x, y, options);
  };
  const from = await studio.worldPoint(2, 3, 1);
  await studio.drag(from, { x: from.x + studio.viewport().height / 4, y: from.y }, { button: 'right' });
  await expectCamera(studio, { position: [-42, 30, 34], target: HOME.target });
  const d = await studio.diag();
  expect(wheels, 'the late movement really did let the hold open the wheel').toBe(1);
  expect(presses, 'one press was backed out and one more made').toBe(2);
  expect(d.wheel).toBeNull();
  expect(d.selected).toBeNull();
  expect(d.project.bricks.map(shape)).toEqual([brick('b24', 0, 0, 0)]);
});
