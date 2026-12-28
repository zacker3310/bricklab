// Pictures of a build as its pieces come, go and change, compared with baselines kept under e2e/__screenshots__ (one
// set per platform, see playwright.config.js). The baselines were taken before the scene learned to draw only what
// changed (commit fd61cd2 and its instance buffers of 2,000 pieces each), so a match says the cheaper drawing shows the
// same thing: nothing missing, nothing in another piece's colour, no shadow lost.
//
// A part's pieces are drawn from a buffer that starts with room for 64 and doubles when it is full, so the builds here
// sit on those edges: 64 pieces of one part, then one more, then enough to pass 128.
//
// The comparisons are soft: one that fails still fails its test, but the test goes on to the next picture. So a single CI
// run draws every picture that has to be redrawn, not only the first of each test.
import { test, expect, shape, project, COLOR, UNIT } from './support/studio.js';
import { TIGHT, wall, still, coloursAt, screenColours, shows } from './support/render.js';

// Where the top centre of a seeded brick is, as the driver's world coordinates: x and z in studs, y in plates.
const top = (brick) => [brick.x + 2, brick.y + 3, brick.z + 1];

test('one part grows past 64 pieces with a click, then past 128 with a copy of them all', async ({ studio, page }) => {
  const seed = wall(64);
  await studio.open({ project: seed });
  let d = await still(studio);
  expect(d.project.bricks).toEqual(seed.bricks);
  await expect.soft(page).toHaveScreenshot('sixty-four.png', TIGHT);

  // The 65th piece goes on the open plate in front of the rows.
  await studio.clickWorld(2, 0, 5);
  await studio.until((now) => now.pieces === 65, 'the 65th piece');
  d = await still(studio);
  const first = [...seed.bricks.map(shape), { part: 'b24', x: 0, y: 0, z: 4, r: 0, color: COLOR.sunflower }];
  expect(d.project.bricks.map(shape)).toEqual(first);
  await expect.soft(page).toHaveScreenshot('sixty-five.png', TIGHT);

  // A copy of everything has no room beside the build, so it lands on top: 130 pieces.
  await studio.click('tool:transform');
  await studio.press('Control+a');
  await studio.until((now) => now.sel.length === 65, 'every piece to be selected');
  await studio.press('Control+d');
  await studio.until((now) => now.pieces === 130, 'the copy to land');
  await studio.press('Escape');
  await studio.until((now) => now.sel.length === 0, 'the selection to clear');
  d = await still(studio);
  expect(d.project.bricks.map(shape)).toEqual([...first, ...first.map((brick) => ({ ...brick, y: 3 }))]);
  await expect.soft(page).toHaveScreenshot('one-thirty.png', TIGHT);

  // Back to the first 64. Whatever the part was drawn from before it grew has to be gone too, and with it the pieces it
  // held. The picture is the one of the same 64 after an undo with the Build tool in hand, because the buttons look the
  // same here as they do there.
  await studio.press('b');
  await studio.until((now) => now.tool === 'build', 'the Build tool');
  await studio.click('undo');
  await studio.until((now) => now.pieces === 65, 'undo to take the copy back');
  await studio.click('undo');
  await studio.until((now) => now.pieces === 64, 'undo to take the 65th piece back');
  d = await still(studio);
  expect(d.project.bricks).toEqual(seed.bricks);
  await expect.soft(page).toHaveScreenshot('brought-back.png', TIGHT);
});

test('a piece in the middle of a full batch is repainted', async ({ studio, page }) => {
  const seed = wall(64),
    target = seed.bricks[27];
  expect(target.color).toBe(COLOR.snow);
  await studio.open({ project: seed });
  await studio.clickWorld(...top(target), { button: 'right' });
  await studio.until((d) => d.wheel?.id === target.id, 'the wheel to open on the brick');
  await studio.clickSlot('paint');
  await studio.click(`wheelcolor:${COLOR.ink}`);
  await studio.until((d) => !d.wheel, 'the wheel to close');
  const d = await still(studio);
  const repainted = seed.bricks.map((brick) => (brick === target ? { ...brick, color: COLOR.ink } : brick));
  expect(d.project.bricks).toEqual(repainted);
  await expect.soft(page).toHaveScreenshot('repainted.png', TIGHT);
});

test('a piece is deleted from the middle of a full batch, then brought back', async ({ studio, page }) => {
  const seed = wall(64),
    target = seed.bricks[27];
  await studio.open({ project: seed });
  await studio.clickWorld(...top(target), { button: 'right' });
  await studio.until((d) => d.wheel?.id === target.id, 'the wheel to open on the brick');
  await studio.clickSlot('delete');
  await studio.until((d) => d.pieces === 63, 'the brick to go');
  let d = await still(studio);
  expect(d.project.bricks).toEqual(seed.bricks.filter((brick) => brick !== target));
  await expect.soft(page).toHaveScreenshot('deleted.png', TIGHT);

  // The brick drawn last took the place of the one that went. Pointing at it still finds it, and not its neighbour.
  const last = seed.bricks[63];
  await studio.clickWorld(...top(last), { button: 'right' });
  d = await studio.until((now) => now.wheel, 'the wheel to open on the last brick');
  expect(d.wheel.id).toBe(last.id);
  await studio.press('Escape');
  await studio.until((now) => !now.wheel, 'the wheel to close');

  await studio.click('undo');
  await studio.until((now) => now.pieces === 64, 'undo to bring the brick back');
  d = await still(studio);
  expect(d.project.bricks).toEqual(seed.bricks);
  await expect.soft(page).toHaveScreenshot('brought-back.png', TIGHT);
});

test('Steps hides the pieces not built yet, and Done shows them all again', async ({ studio, page }) => {
  const seed = wall(64);
  await studio.open({ project: seed });
  await studio.click('steps:open');
  await studio.until((d) => d.steps, 'the steps to open');
  let d = await still(studio);
  expect(d.steps).toEqual({ i: 0, n: 8 });
  await expect.soft(page).toHaveScreenshot('steps-first.png', TIGHT);

  await studio.click('steps:next');
  await studio.click('steps:next');
  await studio.until((now) => now.steps.i === 2, 'the third step');
  d = await still(studio);
  await expect.soft(page).toHaveScreenshot('steps-third.png', TIGHT);

  await studio.click('steps:close');
  await studio.until((now) => !now.steps, 'the steps to close');
  d = await still(studio);
  expect(d.project.bricks).toEqual(seed.bricks);
  await expect.soft(page).toHaveScreenshot('steps-done.png', TIGHT);
});

test('a piece follows a drag before the document changes, and stays where it is let go', async ({ studio, page }) => {
  const seed = wall(64),
    target = seed.bricks[59];
  await studio.open({ project: seed });
  await studio.click('tool:transform');
  await studio.clickWorld(...top(target));
  let d = await studio.until((now) => now.sel.length === 1 && now.gizmo.length, 'the brick to be selected');
  expect(d.sel).toEqual([target.id]);

  // Takes the z arrow by its middle and pulls it as far across the screen as six studs toward the viewer reach from
  // the brick's centre, where the arrows meet.
  const [from, tip] = d.gizmo.find((handle) => handle.id === 'z').points,
    grip = { x: (from.x + tip.x) / 2, y: (from.y + tip.y) / 2 },
    centre = [target.x + 2, 1.5 * UNIT, target.z + 1],
    here = project(d.camera, studio.viewport(), centre),
    there = project(d.camera, studio.viewport(), [centre[0], centre[1], centre[2] + 6]),
    pull = { x: there.x - here.x, y: there.y - here.y };
  await page.mouse.move(grip.x, grip.y);
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) {
    await page.mouse.move(grip.x + (pull.x * i) / 12, grip.y + (pull.y * i) / 12);
    await studio.frames(1);
  }
  d = await still(studio, { held: true });
  // The document has not changed yet: the drag is a preview.
  expect(d.project.bricks).toEqual(seed.bricks);
  expect(d.history.undo).toBe(0);
  await expect.soft(page).toHaveScreenshot('dragging.png', TIGHT);

  await page.mouse.up();
  d = await studio.until((now) => now.history.undo === 1, 'the drag to land');
  const landed = seed.bricks.map((brick) => (brick === target ? { ...brick, z: target.z + 6 } : brick));
  expect(d.project.bricks).toEqual(landed);
  d = await still(studio);
  expect(d.project.bricks).toEqual(landed);
  await expect.soft(page).toHaveScreenshot('dragged.png', TIGHT);
});

// A 2 x 4 brick is four studs wide and two deep, and a quarter turn makes it two wide and four deep over the same corner.
test('a turned brick covers the studs it stands on, and no others', async ({ studio, page }) => {
  const turned = { id: 'turned', part: 'b24', x: 0, y: 0, z: 0, r: 1, color: COLOR.coral };
  await studio.open({ project: { format: 'bricklab', version: 1, name: 'A turned brick', bricks: [turned] } });
  const d = await still(studio);
  expect(d.project.bricks).toEqual([turned]);

  // The studs at its two far corners, then the open plate beside it on the side it would cover if it were not turned.
  const at = ([x, y, z]) => project(d.camera, studio.viewport(), [x, y * UNIT, z]),
    seen = await screenColours(
      page,
      [
        [0.5, 3, 3.5],
        [1.5, 3, 0.5],
        [2.5, 0, 0.8],
      ].map(at),
    );
  expect(seen.map((rgb) => shows(rgb, COLOR.coral))).toEqual([true, true, false]);

  await studio.clickWorld(0.5, 3, 3.5, { button: 'right' });
  await studio.until((now) => now.wheel?.id === turned.id, 'the wheel to open on the end of the brick');
});

// Printing draws every step within one frame of the renderer, which hands a part's changes to the card only once in a
// frame. The three bricks are one part, and the document holds them from the top down while the steps go from the bottom
// up, so each step puts bricks where the card still holds others.
test('each printed step shows the pieces placed so far', async ({ studio, page }) => {
  // The real print dialog would stay open over the page.
  await page.addInitScript(() => {
    window.print = () => {};
  });
  const colours = [COLOR.coral, COLOR.sunflower, COLOR.leaf],
    bricks = colours
      .map((color, i) => ({ id: `course${i}`, part: 'b22', x: 0, y: i * 3, z: 0, r: 0, color }))
      .reverse();
  await studio.open({ project: { format: 'bricklab', version: 1, name: 'Three courses', bricks } });
  let d = await still(studio);
  expect(d.project.bricks).toEqual(bricks);

  await studio.click('steps:open');
  d = await studio.until((now) => now.steps, 'the steps to open');
  expect(d.steps).toEqual({ i: 0, n: 3 });
  await studio.click('steps:print');
  const images = page.frameLocator('iframe[title="Printable Instructions"]').locator('img');
  // The cover's, and one for each step.
  await expect(images).toHaveCount(4);
  // The middle of each brick's front.
  const { view, size } = (await studio.diag()).booklet,
    points = colours.map((_, i) => project(view, { width: size[0], height: size[1] }, [1, (i * 3 + 1.5) * UNIT, 2]));
  const pictures = await images.evaluateAll((all) =>
      Promise.all(
        all.map(async (image) => {
          const bytes = new Uint8Array(await (await fetch(image.src)).arrayBuffer());
          return btoa(bytes.reduce((text, byte) => text + String.fromCharCode(byte), ''));
        }),
      ),
    ),
    drawn = [];
  for (const picture of pictures) {
    const seen = await coloursAt(page, picture, points);
    drawn.push(seen.map((rgb, i) => shows(rgb, colours[i])));
  }
  expect(drawn).toEqual([
    [true, true, true],
    [true, false, false],
    [true, true, false],
    [true, true, true],
  ]);
});
