// Looking around and working from the keyboard: orbit, pan and zoom with the mouse, the view buttons, the tool and view
// shortcuts, Help, and moving through the controls with Tab.
//
// The camera is checked by the numbers diagnostics reports: where it stands and the point it looks at. A new studio
// looks at (0, 2.2, 0) from (34, 30, 42).
import { test, expect, project, shape, COLOR, GLIDE } from './support/studio.js';
import {
  CATALOG,
  FRONT,
  HOME,
  TOP,
  brick,
  catalogParts,
  expectCamera,
  hint,
  hoverControl,
  place,
  steady,
  tab,
  wheel,
  zoomed,
} from './support/build.js';

// How far the camera stands from the point it looks at in the default view.
const REACH = Math.hypot(...HOME.position.map((value, i) => value - HOME.target[i]));

// Tools and Help

test('B, V, W and M pick the Build, Select, Move and Measure tools, and only Build places', async ({ studio }) => {
  await studio.open();
  expect((await studio.diag()).tool).toBe('build');
  for (const [key, tool] of [
    ['v', 'select'],
    ['w', 'transform'],
    ['m', 'measure'],
  ]) {
    await studio.press(key);
    expect((await studio.diag()).tool, `after ${key.toUpperCase()}`).toBe(tool);
    await studio.hoverWorld(2, 0, 1);
    expect(await hint(studio), `the ${tool} tool offers no placement`).toBe('');
    await studio.clickWorld(2, 0, 1);
    expect((await studio.diag()).pieces, `a click with the ${tool} tool places nothing`).toBe(0);
  }
  await studio.press('b');
  expect((await studio.diag()).tool).toBe('build');
  expect(await place(studio, 2, 0, 1)).toEqual(brick('b24', 0, 0, 0));

  // The same keys work as capitals, as they arrive with Caps Lock on.
  for (const [key, tool] of [
    ['V', 'select'],
    ['W', 'transform'],
    ['M', 'measure'],
    ['B', 'build'],
  ]) {
    await studio.press(key);
    expect((await studio.diag()).tool, `after a capital ${key}`).toBe(tool);
  }
  // With Control or Command held, the letters belong to the browser.
  await studio.press('ControlOrMeta+v');
  expect((await studio.diag()).tool).toBe('build');
});

test('the toolbar buttons pick the same four tools', async ({ studio }) => {
  await studio.open();
  for (const tool of ['select', 'transform', 'measure', 'build']) {
    await studio.click(`tool:${tool}`);
    expect((await studio.diag()).tool).toBe(tool);
  }
});

test('H opens Help, which takes over until Esc closes it', async ({ studio }) => {
  await studio.open();
  const controls = (await studio.diag()).zones.map((zone) => zone.id);
  await studio.press('h');
  let d = await studio.diag();
  expect(d.modal).toBe('help');
  expect(
    d.zones.map((zone) => zone.id),
    'only the dialog can be pressed',
  ).toEqual(['close']);

  // While it is open, tool shortcuts and clicks on the plate wait.
  await studio.press('v');
  await studio.clickWorld(2, 0, 1);
  d = await studio.diag();
  expect(d.modal).toBe('help');
  expect(d.tool).toBe('build');
  expect(d.pieces).toBe(0);

  await studio.press('Escape');
  d = await studio.diag();
  expect(d.modal).toBeNull();
  expect(d.zones.map((zone) => zone.id)).toEqual(controls);

  // The ? button and the dialog's own × do the same by mouse.
  await studio.click('help');
  expect((await studio.diag()).modal).toBe('help');
  await studio.click('close');
  expect((await studio.diag()).modal).toBeNull();
});

// View shortcuts

test('T looks straight down on the plate, and a click still lands where it points', async ({ studio }) => {
  await studio.open();
  await studio.press('t');
  await expectCamera(studio, TOP);
  await studio.hoverWorld(2, 0, 1);
  expect(await hint(studio)).toBe('On the plate');
  expect(await place(studio, 2, 0, 1)).toEqual(brick('b24', 0, 0, 0));
});

test('F brings the default view back after orbiting, panning and zooming', async ({ studio }) => {
  await studio.open();
  const from = await studio.worldPoint(0, 0, 0);
  await studio.drag(from, { x: from.x + 150, y: from.y + 40 }, { button: 'right' });
  await studio.drag(from, { x: from.x - 120, y: from.y + 60 });
  await wheel(studio, -300);
  // Orbit and pan glide to a stop. Let them, so the reset starts from a camera at rest.
  const moved = (await studio.settled()).camera;
  expect(Math.hypot(...moved.target.map((value, i) => value - HOME.target[i]))).toBeGreaterThan(1);
  expect(Math.hypot(...moved.position.map((value, i) => value - HOME.position[i]))).toBeGreaterThan(1);

  await studio.press('f');
  await expectCamera(studio, HOME);
});

// Mouse: orbit, pan and zoom

test('a right-drag orbits: the camera swings round the build and its target stays put', async ({ studio }) => {
  // The glide after the drag is dozens of drawn frames, which CI draws in software.
  test.slow();
  await studio.open();
  // The drag starts on a brick, where a right-click would open the piece's wheel.
  await place(studio, 2, 0, 1);
  const from = await studio.worldPoint(2, 3, 1);
  // A quarter of the window's height sideways is a quarter turn about the vertical axis.
  await studio.drag(from, { x: from.x + studio.viewport().height / 4, y: from.y }, { button: 'right' });
  await expectCamera(studio, { position: [-42, 30, 34], target: HOME.target });
  const d = await studio.diag();
  expect(d.wheel, 'a right-drag is not a right-click').toBeNull();
  expect(d.project.bricks.map(shape)).toEqual([brick('b24', 0, 0, 0)]);
});

test('orbiting stops straight above the build, and just above the plate on the way down', async ({ studio }) => {
  await studio.open();
  const quarter = studio.viewport().height / 4;
  const from = await studio.worldPoint(0, 0, 0);
  // Dragging down tips the camera up and over. It would pass the top; it stops there instead.
  await studio.drag(from, { x: from.x, y: from.y + quarter }, { button: 'right' });
  await expectCamera(studio, { position: [0, HOME.target[1] + REACH, 0], target: HOME.target });

  // Dragging up brings it down again, to 0.47 of a half turn from straight above and no lower.
  await studio.drag({ x: from.x, y: from.y + quarter }, { x: from.x, y: from.y - quarter }, { button: 'right' });
  const lowest = Math.PI * 0.47;
  const flat = (REACH * Math.sin(lowest)) / Math.hypot(HOME.position[0], HOME.position[2]);
  await expectCamera(studio, {
    position: [HOME.position[0] * flat, HOME.target[1] + REACH * Math.cos(lowest), HOME.position[2] * flat],
    target: HOME.target,
  });
});

test('a left-drag pans: the build follows the pointer and nothing is placed', async ({ studio }) => {
  // The glide after the drag is dozens of drawn frames, which CI draws in software.
  test.slow();
  await studio.open();
  const viewport = studio.viewport();
  const by = { x: Math.round(viewport.width / 8), y: -Math.round(viewport.height / 10) };
  const from = await studio.worldPoint(0, 0, 0);
  await studio.drag(from, { x: from.x + by.x, y: from.y + by.y });

  // The camera and the point it looks at slide together. That point started in the middle of the window, so after the
  // pan it should be drawn exactly as far from the middle as the pointer travelled.
  const seen = async () => {
    const { camera } = await studio.diag();
    const was = project(camera, viewport, HOME.target);
    return {
      moved: { x: Math.round(was.x - viewport.width / 2), y: Math.round(was.y - viewport.height / 2) },
      offset: camera.position.map((value, i) => Number((value - camera.target[i]).toFixed(3))),
    };
  };
  // The glide after the drag is counted in drawn frames, so a busy machine needs longer for it.
  await expect.poll(seen, { message: 'the pan to finish', timeout: GLIDE }).toEqual({
    moved: by,
    offset: HOME.position.map((value, i) => Number((value - HOME.target[i]).toFixed(3))),
  });
  expect((await studio.diag()).pieces, 'a drag is not a click').toBe(0);
});

test('the wheel zooms along the line of sight, no closer than 13 studs and no further than 90', async ({ studio }) => {
  await studio.open();
  const middle = await studio.worldPoint(0, 0, 0);
  await studio.page.mouse.move(middle.x, middle.y);
  // Each 100 of wheel travel is a 5% step: three steps in, then four back out.
  await wheel(studio, -300);
  await expectCamera(studio, zoomed(0.95 ** 3));
  await wheel(studio, 400);
  await expectCamera(studio, zoomed(1 / 0.95));

  for (let i = 0; i < 12; i++) await wheel(studio, -400);
  await expectCamera(studio, zoomed(13 / REACH));
  for (let i = 0; i < 16; i++) await wheel(studio, 400);
  await expectCamera(studio, zoomed(90 / REACH));
});

test('the wheel leaves the view alone while the pointer is over a control', async ({ studio }) => {
  await studio.open();
  await hoverControl(studio, 'part:b24');
  await wheel(studio, -300);
  // One step over the plate afterwards: had the first scroll zoomed too, the camera would be four steps in.
  const middle = await studio.worldPoint(0, 0, 0);
  await studio.page.mouse.move(middle.x, middle.y);
  await wheel(studio, -100);
  await expectCamera(studio, zoomed(0.95));
});

// View buttons

test('the plus and minus buttons zoom in and out by a fixed step, and Home brings the default view back', async ({
  studio,
}) => {
  await studio.open();
  await studio.click('plus');
  await expectCamera(studio, zoomed(0.85));
  await studio.click('plus');
  await expectCamera(studio, zoomed(0.85 ** 2));
  await studio.click('minus');
  await expectCamera(studio, zoomed(0.85 ** 2 * 1.15));
  await studio.click('home');
  await expectCamera(studio, HOME);
  await studio.click('minus');
  await expectCamera(studio, zoomed(1.15));
});

test('the plus and minus buttons stop at the same limits as the wheel', async ({ studio }) => {
  await studio.open();
  for (let i = 0; i < 12; i++) await studio.click('plus');
  await expectCamera(studio, zoomed(13 / REACH));
  for (let i = 0; i < 20; i++) await studio.click('minus');
  await expectCamera(studio, zoomed(90 / REACH));
});

test('the View button steps through the top, front and perspective views', async ({ studio }) => {
  await studio.open();
  for (const view of [TOP, FRONT, HOME, TOP]) {
    await studio.click('view');
    await expectCamera(studio, view);
  }
  await studio.click('home');
  await expectCamera(studio, HOME);
});

test('the Grid button hides the plate grid and shows it again', async ({ studio }) => {
  await studio.open();
  // Diagnostics does not report the grid, so this test looks at the picture: a patch of bare plate around its middle,
  // clear of every control, with the pointer parked on the button.
  const middle = await studio.worldPoint(0, 0, 0);
  const clip = { x: Math.round(middle.x) - 120, y: Math.round(middle.y) - 60, width: 240, height: 120 };
  const plate = () => studio.page.screenshot({ clip });
  const shown = await steady(plate);

  await studio.click('grid');
  await expect.poll(async () => (await plate()).equals(shown), { message: 'the grid lines to go' }).toBe(false);
  const hidden = await steady(plate);
  // Thin lines between the studs are detail a bare plate does not have, so the picture with them is the bigger file.
  expect(hidden.length).toBeLessThan(shown.length);

  await studio.click('grid');
  await expect.poll(async () => (await plate()).equals(shown), { message: 'the grid lines to come back' }).toBe(true);
  await studio.click('grid');
  await expect.poll(async () => (await plate()).equals(hidden), { message: 'the grid lines to go again' }).toBe(true);
});

// Keyboard focus

test('Tab moves keyboard focus through the controls in order, and Enter or Space activates the focused one', async ({
  studio,
}) => {
  await studio.open();
  // Nothing has focus at first. Each Tab moves it one control along, in the order the studio lists them: the top bar,
  // the catalog's tabs, pieces and colours, then the view buttons and the toolbar.
  await tab(studio, 'category:Plates');
  await studio.press('Enter');
  expect(await catalogParts(studio)).toEqual(CATALOG.Plates.map(([id]) => id));
  await tab(studio, 'part:p22', 'category:Plates');
  await studio.press('Enter');
  await tab(studio, `color:${COLOR.coral}`, 'part:p22');
  await studio.press('Space');
  await tab(studio, 'plus', `color:${COLOR.coral}`);
  await studio.press('Enter');
  await expectCamera(studio, zoomed(0.85));
  await tab(studio, 'tool:measure', 'plus');
  await studio.press('Enter');
  expect((await studio.diag()).tool).toBe('measure');

  // Past the last control, Tab starts again at the first one: the settings button.
  await tab(studio, 'settings', 'tool:measure');
  await studio.press('Enter');
  expect((await studio.diag()).modal).toBe('settings');
  await studio.press('Escape');
  expect((await studio.diag()).modal).toBeNull();

  // The piece and colour picked by keyboard are what the Build tool now places.
  await studio.press('b');
  expect(await place(studio, 1, 0, 1)).toEqual(brick('p22', 0, 0, 0, 0, COLOR.coral));
});

test('Tab reaches Undo and Redo, and Enter on them steps back and forward', async ({ studio }) => {
  await studio.open();
  expect(await place(studio, 2, 0, 1)).toEqual(brick('b24', 0, 0, 0));
  await tab(studio, 'undo');
  await studio.press('Enter');
  const undone = await studio.until((d) => d.pieces === 0, 'Enter on Undo to take the brick back');
  expect(undone.history).toEqual({ undo: 0, redo: 1 });

  await tab(studio, 'redo', 'undo');
  await studio.press('Enter');
  const redone = await studio.until((d) => d.pieces === 1, 'Enter on Redo to bring the brick back');
  expect(redone.history).toEqual({ undo: 1, redo: 0 });
  expect(redone.project.bricks.map(shape)).toEqual([brick('b24', 0, 0, 0)]);
});
