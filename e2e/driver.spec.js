// The driver's own behaviour, where a mistake in it would make every other test lie.
import { test, expect, shape } from './support/studio.js';
import { place, expectCamera, HOME, brick } from './support/build.js';

// The middle of the top of the 2 x 4 brick these tests put down: x and z in studs, y in plates.
const TOP = [1, 3, 2];

// Counts the presses that reach the page from now on. A drag takes one: each press after the first is one the studio read
// as a hold and the driver backed out of. Returns a function that says how many there have been.
async function countPresses(studio) {
  await studio.page.evaluate(() => {
    window.e2ePresses = 0;
    addEventListener('pointerdown', () => window.e2ePresses++, { capture: true });
  });
  return () => studio.page.evaluate(() => window.e2ePresses);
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
  const presses = await countPresses(studio);
  for (let i = 0; i < 3; i++) {
    // The middle of the brick's top, wherever the view has it now: the spot the test below proves a resting press
    // opens the wheel on.
    const from = await studio.worldPoint(...TOP);
    await studio.drag(from, { x: from.x + (i % 2 ? -40 : 40), y: from.y }, { button: 'right', steps: 2 });
    expect(await presses(), `drag ${i + 1} took one press`).toBe(i + 1);
    expect((await studio.diag()).wheel).toBeNull();
  }
  const after = await studio.settled();
  expect(after.wheel).toBeNull();
  expect(after.selected).toBeNull();
  expect(after.project.bricks.map(shape)).toEqual([brick('b24', 0, 0, 0)]);
  expect(after.history).toEqual(before.history);
});

// What lets the driver press and move in one breath: the page gets the movement right behind the press, ahead of the key
// release sent after it, whichever button is down. If the key came first, the movement would be waiting for a frame.
for (const button of ['left', 'right']) {
  test(`the first movement of a drag reaches the page right behind the press, with the ${button} button`, async ({
    studio,
  }) => {
    await studio.open();
    const from = await studio.worldPoint(6, 0, 6);
    await studio.page.mouse.move(from.x, from.y);
    await studio.page.evaluate(() => {
      window.e2eSeen = [];
      for (const type of ['pointerdown', 'pointermove', 'keyup'])
        addEventListener(type, (e) => window.e2eSeen.push([type, e.buttons ?? null]), { capture: true });
    });
    const held = { left: 1, right: 2 }[button];
    for (let i = 0; i < 3; i++) {
      const first = { x: from.x + 14, y: from.y };
      await studio.pressAndMove(from, first, button);
      const seen = await studio.page.evaluate(() => window.e2eSeen);
      await studio.letGo(first, button);
      expect(seen).toEqual([
        ['pointerdown', held],
        ['pointermove', held],
        ['keyup', null],
      ]);
      await studio.page.mouse.move(from.x, from.y);
      await studio.frames();
      await studio.page.evaluate(() => (window.e2eSeen.length = 0));
    }
  });
}

// On a slow machine the first movement of a drag can reach the studio after the 450 ms a hold takes, and the studio then
// opens the piece's wheel instead of dragging. Here the movement of the first press is held back on purpose.
test('a drag whose first movement arrives late is backed out and made again', async ({ studio }) => {
  test.slow();
  await studio.open();
  await place(studio, 2, 0, 1);
  const send = studio.sendInput.bind(studio);
  let presses = 0;
  let wheels = 0;
  studio.sendInput = async (...events) => {
    const [first, ...rest] = events;
    if (first[1].type !== 'mousePressed' || presses++) return send(...events);
    await send(first);
    await studio.until((d) => !!d.wheel, 'the hold to open the wheel');
    wheels++;
    await send(...rest);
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
