// The driver's own behaviour, where a mistake in it would make every other test lie.
import { test, expect, shape } from './support/studio.js';
import { place, expectCamera, HOME, brick } from './support/build.js';

// The middle of the top of the 2 x 4 brick these tests put down: x and z in studs, y in plates.
const TOP = [1, 3, 2];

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
// The drags are short and go back and forth, so the brick stays under the pointer. There are three of them because
// each costs a minute where frames are drawn in software, which is also where the test has its teeth: before the key
// release, two presses in three were read as holds there.
test('a drag that starts on a piece is one press, and the wheel never opens', async ({ studio }) => {
  test.slow();
  await studio.open();
  await place(studio, 2, 0, 1);
  const before = await studio.settled();
  const seen = countPresses(studio);
  for (let i = 0; i < 3; i++) {
    // The middle of the brick's top, wherever the view has it now: the spot the test below proves a resting press
    // opens the wheel on.
    const from = await studio.worldPoint(...TOP);
    await studio.drag(from, { x: from.x + (i % 2 ? -40 : 40), y: from.y }, { button: 'right', steps: 2 });
    expect(seen.presses, `drag ${i + 1} took one press`).toBe(i + 1);
    expect((await studio.diag()).wheel).toBeNull();
  }
  const after = await studio.settled();
  expect(after.wheel).toBeNull();
  expect(after.selected).toBeNull();
  expect(after.project.bricks.map(shape)).toEqual([brick('b24', 0, 0, 0)]);
  expect(after.history).toEqual(before.history);
});

// On a slow machine the first movement of a drag can reach the studio after the 450 ms a hold takes, and the studio then
// opens the piece's wheel instead of dragging. Here the movement of the first press is held back on purpose.
test('a drag whose first movement arrives late is backed out and made again', async ({ studio }) => {
  test.slow();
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
  const from = await studio.worldPoint(...TOP);
  await studio.drag(from, { x: from.x + studio.viewport().height / 4, y: from.y }, { button: 'right' });
  await expectCamera(studio, { position: [-42, 30, 34], target: HOME.target });
  const d = await studio.diag();
  expect(wheels, 'the late movement really did let the hold open the wheel').toBe(1);
  expect(presses, 'one press was backed out and one more made').toBe(2);
  expect(d.wheel).toBeNull();
  expect(d.selected).toBeNull();
  expect(d.project.bricks.map(shape)).toEqual([brick('b24', 0, 0, 0)]);
});
