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
import { piece, build, savedSettings } from './support/phone.js';
import { openWheel, clickPiece, pickColour, undoZones } from './support/wheel.js';
import { test as listening, textSeen, textShown, palette, ringed } from './support/panels.js';

// Two bricks standing apart, a little above the plate, so either can go up or down.
const PAIR = build('Pair', [piece('a', 'b22', -4, 6, 0, COLOR.coral), piece('b', 'b22', 4, 6, 0, COLOR.azure)]);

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

// The View button used to step through these three itself. It opens the View panel now, and they are buttons in it.
test('the View panel reaches the top, front and default views', async ({ studio }) => {
  await studio.open();
  await studio.click('view');
  for (const [button, view] of [
    ['topview', TOP],
    ['view:front', FRONT],
    ['home', HOME],
    ['topview', TOP],
  ]) {
    await studio.click(button);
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
  // Over the build Tab goes on to the next spot for the piece, so the hand goes to the controls first.
  const { cx, cy } = await studio.zone('undo');
  await studio.page.mouse.move(cx, cy);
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

test('Shift+Tab moves the focus one control back, and a modifier key pressed alone leaves it where it is', async ({
  studio,
}) => {
  await studio.open();
  // From nothing it starts at the last control: Help.
  await studio.press('Shift+Tab');
  await studio.press('Enter');
  expect((await studio.diag()).modal).toBe('help');
  await studio.press('Escape');

  await tab(studio, 'check');
  await studio.press('Shift+Tab');
  await studio.press('Enter');
  expect((await studio.diag()).modal, 'Parts comes before Check').toBe('parts');
  await studio.press('Escape');

  await tab(studio, 'tool:measure');
  for (const key of ['Shift', 'Control', 'Alt', 'Meta']) await studio.press(key);
  await studio.press('Enter');
  expect((await studio.diag()).tool).toBe('measure');
});

test('Shift+Tab starts at the last control again once the control that had the focus is gone', async ({ studio }) => {
  await studio.open({ project: PAIR });
  // The last control is Help, unless a message is up that offers Undo.
  const reachesHelp = async (after) => {
    await studio.until((d) => undoZones(d).length === 1, 'the message to go');
    await studio.press('Shift+Tab');
    await studio.press('Enter');
    expect((await studio.diag()).modal, after).toBe('help');
    await studio.press('Escape');
  };

  // Three controls that go when they are used: Done in Steps, and Delete in the Move panel and on the wheel.
  await studio.click('steps:open');
  await tab(studio, 'steps:close');
  await studio.press('Enter');
  expect((await studio.diag()).steps).toBeNull();
  await reachesHelp('after Done in Steps');

  await studio.click('tool:select');
  await openWheel(studio, 'a');
  await tab(studio, 'slot:delete');
  await studio.press('Enter');
  expect((await studio.diag()).project.bricks.map((b) => b.id)).toEqual(['b']);
  await reachesHelp('after Delete on the wheel');

  await studio.press('w');
  await studio.press('ControlOrMeta+a');
  await tab(studio, 'xf:delete');
  await studio.press('Enter');
  expect((await studio.diag()).pieces).toBe(0);
  await reachesHelp('after Delete in the Move panel');

  // And one that goes without being used: a click on the plate clears the selection, and the Move panel with it.
  await studio.press('ControlOrMeta+z');
  await studio.press('ControlOrMeta+a');
  await tab(studio, 'xf:rotate');
  await studio.clickWorld(0, 0, 9);
  expect((await studio.diag()).sel).toEqual([]);
  await reachesHelp('after a click cleared the selection');
});

test('Shift+Tab right behind the key that opens a dialog lands in the dialog', async ({ studio, page }) => {
  await studio.open();
  const { keyboard } = page;
  // Sent together, so that the studio gets the second key before it has drawn the dialog. Now and then a frame comes
  // between them all the same, so this is done a few times over.
  for (let i = 0; i < 6; i++) {
    await Promise.all([keyboard.press('h'), keyboard.down('Shift'), keyboard.press('Tab'), keyboard.up('Shift')]);
    await studio.frames();
    expect((await studio.diag()).modal).toBe('help');
    await studio.press('Enter');
    expect((await studio.diag()).modal, 'Enter on the close button').toBeNull();
  }
});

test('the focus stays on a button that changes its name, and does not slide onto a control that takes its place', async ({
  studio,
}) => {
  await studio.open({ project: PAIR });
  await studio.press('w');
  await studio.press('ControlOrMeta+a');
  await tab(studio, 'xf:group');
  await studio.press('Enter');
  expect((await studio.diag()).undoLabel).toBe('Group 2 pieces');
  // The button reads Ungroup now, and Enter takes the group apart again.
  await studio.press('Enter');
  const ungrouped = await studio.diag();
  expect(ungrouped.history.undo).toBe(2);
  expect(ungrouped.project).toEqual(PAIR);

  // The catalog comes before the wheel in the order of the controls, and there are fewer tiles than bricks. So the place
  // Raise had in that order now belongs to Lower, on the same wheel.
  await studio.click('tool:select');
  await openWheel(studio, 'a');
  await tab(studio, 'slot:raise');
  await studio.click('category:Tiles');
  expect(await catalogParts(studio)).toEqual(CATALOG.Tiles.map(([id]) => id));
  await studio.press('Enter');
  const d = await studio.diag();
  expect(d.wheel.id).toBe('a');
  expect(d.project.bricks).toEqual(PAIR.bricks);
});

test('Enter twice on Back in Design turns one page and removes no parameter', async ({ studio }) => {
  const parameters = ['a', 'b', 'c', 'd', 'e'].map((name) => ({ name, expr: '2' }));
  const project = build('Numbers', PAIR.bricks, { parameters });
  await studio.open({ project });
  await studio.click('design');
  await studio.click('page:next');
  await tab(studio, 'page:prev');
  // The first page has more rows than the second, and there the place of Back belongs to a button that removes one.
  await studio.press('Enter');
  await studio.press('Enter');
  const d = await studio.diag();
  expect(d.zones.map((zone) => zone.id)).toContain('param:edit:0');
  expect(d.project).toEqual(project);
  expect(d.history).toEqual({ undo: 0, redo: 0 });
});

test('Shift+Enter on a focused action keeps it going, like a click with Shift', async ({ studio }) => {
  await studio.open({ project: PAIR });
  await studio.click('tool:select');
  await openWheel(studio, 'a');
  await tab(studio, 'slot:rotate');
  await studio.press('Shift+Enter');
  const kept = await studio.until((d) => d.sticky, 'Rotate to keep going');
  expect(kept.sticky).toEqual({ id: 'rotate' });
  expect(kept.project.bricks.map((b) => b.r)).toEqual([1, 0]);
  await clickPiece(studio, 'b');
  const turned = await studio.until((d) => d.history.undo === 2, 'the next piece clicked to be turned');
  expect(turned.project.bricks.map((b) => b.r)).toEqual([1, 1]);
});

test('Shift+Enter on Raise keeps it going however often it is pressed, or held down', async ({ studio, page }) => {
  await studio.open({ project: PAIR });
  await studio.click('tool:select');
  // The Stop button of the message that names the action comes where Raise was in the order of the controls.
  for (const height of [7, 8]) {
    await openWheel(studio, 'a');
    await tab(studio, 'slot:raise');
    await page.keyboard.down('Shift');
    await studio.press('Enter');
    // A key held down is pressed again and again without being let go.
    if (height === 7) await studio.press('Enter');
    else for (let i = 0; i < 4; i++) await page.keyboard.down('Enter');
    await page.keyboard.up('Enter');
    await page.keyboard.up('Shift');
    await studio.frames();
    const d = await studio.diag();
    expect(d.sticky).toEqual({ id: 'raise' });
    expect(d.project.bricks.map((b) => b.y)).toEqual([height, 6]);
    await studio.press('Escape');
    expect((await studio.diag()).sticky).toBeNull();
  }
});

test('a dialog opens and closes with nothing focused, however it was opened', async ({ studio, page }) => {
  await studio.open();
  const nothingFocused = async (modal) => {
    expect(await ringed(studio), 'the controls with the ring').toEqual([]);
    await studio.press('Enter');
    expect((await studio.diag()).modal).toBe(modal);
    expect(await savedSettings(studio), 'no switch was thrown').toBeNull();
  };
  // By keyboard, by mouse with the focus left on another control, and from the palette opened by its button.
  await tab(studio, 'settings');
  expect(await ringed(studio)).toEqual(['settings']);
  await studio.press('Enter');
  await nothingFocused('settings');
  await studio.press('Escape');

  await tab(studio, 'palette');
  await studio.click('settings');
  await nothingFocused('settings');
  await tab(studio, 'gravity');
  expect(await ringed(studio)).toEqual(['gravity']);
  await studio.click('close');
  await nothingFocused(null);

  await tab(studio, 'palette');
  await studio.press('Enter');
  await expect(palette(page)).toBeVisible();
  await page.keyboard.type('workshop');
  await page.keyboard.press('Enter');
  await studio.until((d) => d.modal === 'settings', 'the settings to open');
  await nothingFocused('settings');

  // Inside the dialog Tab goes round its own controls, and a switch keeps the focus when it is thrown.
  await tab(studio, 'gravity');
  await studio.press('Enter');
  await expect.poll(() => savedSettings(studio)).toEqual({ gravity: true, sound: true });
  await studio.press('Enter');
  await expect.poll(() => savedSettings(studio)).toEqual({ gravity: false, sound: true });
  await studio.press('Shift+Tab');
  await studio.press('Enter');
  expect((await studio.diag()).modal, 'Enter on the close button').toBeNull();
  await studio.press('Enter');
  expect((await studio.diag()).modal, 'and nothing is focused behind it').toBeNull();
});

test('a build that had the focus in My builds has lost it when the dialog is closed and opened again by mouse', async ({
  studio,
}) => {
  await studio.open({ project: PAIR });
  await studio.click('projects');
  await studio.click('lib:tab:new');
  await tab(studio, 'starter:studio');
  await studio.click('close');
  await studio.click('projects');
  await studio.press('Enter');
  const d = await studio.diag();
  expect(d.modal).toBe('projects');
  expect(d.project).toEqual(PAIR);
});

listening('a dialog that closes by itself leaves nothing focused, then or when reopened', async ({ studio, page }) => {
  await studio.open({ project: PAIR });
  // My builds closes once the build picked in it has loaded.
  const openByKeyboard = async () => {
    await studio.click('projects');
    await studio.click('lib:tab:new');
    await tab(studio, 'marquee:concorde');
    await studio.press('Enter');
    await studio.until((d) => d.modal === null && d.pieces > 100, 'the Concorde to open');
  };
  await openByKeyboard();
  await studio.press('Enter');
  await expect(palette(page)).toHaveCount(0);
  expect((await studio.diag()).modal).toBeNull();

  await openByKeyboard();
  await studio.click('projects');
  await studio.press('Enter');
  // Were the Concorde picked again, the studio would say it is opening it, and then close the dialog.
  expect((await textShown(studio)).filter((text) => text.startsWith('Opening'))).toEqual([]);
  expect((await studio.diag()).modal).toBe('projects');
});

// Shift with a bracket or a digit. The keys are named by their place on the keyboard: with Shift held, a US one sends
// another character, { or #, where Playwright's 'Shift+[' would send a plain bracket.

// Presses a key as another keyboard layout does: `key` is the character it types there, and `code` is its place.
// Playwright's own keyboard is always a US one, so this speaks to the browser's input layer directly.
async function typeAs(studio, { key, code, shift = false, alt = false }) {
  const { keyboard } = studio.page;
  if (alt) await keyboard.down('Alt');
  if (shift) await keyboard.down('Shift');
  const client = await studio.page.context().newCDPSession(studio.page);
  const modifiers = (alt ? 1 : 0) + (shift ? 8 : 0);
  await client.send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, modifiers, text: key });
  await client.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, modifiers });
  await client.detach();
  if (shift) await keyboard.up('Shift');
  if (alt) await keyboard.up('Alt');
  await studio.frames();
}

test("Shift with a bracket moves the selection by a brick's height, and leaves where the next piece goes alone", async ({
  studio,
}) => {
  await studio.open({ project: PAIR });
  await studio.press('w');
  await studio.press('ControlOrMeta+a');
  const heights = async () => (await studio.diag()).project.bricks.map((b) => b.y);
  await studio.press('Shift+BracketRight');
  expect(await heights()).toEqual([9, 9]);
  await studio.press('Shift+BracketLeft');
  await studio.press('Shift+BracketLeft');
  expect(await heights()).toEqual([3, 3]);

  await studio.press('b');
  await studio.press('Shift+BracketRight');
  expect(await place(studio, 2, 0, 9)).toEqual(brick('b24', 0, 0, 8));
});

test('a bracket moves where the next piece goes by one plate, on keyboards that type it with Shift too', async ({
  studio,
}) => {
  await studio.open();
  // As a Latin American keyboard types it, and then as a French one does on a Mac, with Option as well.
  await typeAs(studio, { key: ']', code: 'Backslash', shift: true });
  expect(await place(studio, 2, 0, 1)).toEqual(brick('b24', 0, 1, 0));
  await typeAs(studio, { key: ']', code: 'Minus', shift: true, alt: true });
  expect(await place(studio, 2, 0, 9)).toEqual(brick('b24', 0, 2, 8));
  await typeAs(studio, { key: '[', code: 'Quote', shift: true });
  expect(await place(studio, -8, 0, 9)).toEqual(brick('b24', -10, 1, 8));
});

test('Shift with a digit or a bracket on the open wheel keeps that action going', async ({ studio }) => {
  await studio.open({ project: PAIR });
  await studio.click('tool:select');
  for (const [key, id, after] of [
    ['Digit3', 'rotate', { r: 1 }],
    ['BracketRight', 'raise', { y: 7 }],
    ['Digit1', 'raise', { y: 8 }],
    ['BracketLeft', 'lower', { y: 7 }],
  ]) {
    await openWheel(studio, 'a');
    await studio.press(`Shift+${key}`);
    const kept = await studio.until((d) => d.sticky, `Shift+${key} to keep going`);
    expect(kept.sticky).toEqual({ id });
    expect(kept.wheel).toBeNull();
    expect(kept.project.bricks[0]).toMatchObject(after);
    await studio.press('Escape');
    expect((await studio.diag()).sticky).toBeNull();
  }
  // Paint asks for its colour first, and then keeps painting.
  await openWheel(studio, 'a');
  await studio.press('Shift+Digit2');
  await studio.until((d) => d.wheel?.ring, 'the colours to open');
  await pickColour(studio, COLOR.leaf);
  const painting = await studio.until((d) => d.sticky, 'Paint to keep going');
  expect(painting.sticky).toEqual({ id: 'paint', color: COLOR.leaf });
});

test('a key in the row of digits is the letter or the digit it types, on keyboards that have others there', async ({
  studio,
}) => {
  await studio.open({ project: PAIR });
  await studio.click('tool:select');
  // Dvorak for the left hand alone types M with Shift+6 and P with Shift+4.
  const M = { key: 'M', code: 'Digit6', shift: true };
  await openWheel(studio, 'a');
  await typeAs(studio, M);
  const moving = await studio.diag();
  expect(moving.carry).toEqual({ mode: 'move' });
  expect(moving.project).toEqual(PAIR);
  await studio.press('Escape');
  await studio.press('Escape');

  await openWheel(studio, 'a');
  await typeAs(studio, { key: 'P', code: 'Digit4', shift: true });
  expect((await studio.diag()).wheel).toMatchObject({ id: 'a', ring: true });
  await studio.press('Escape');

  // Dvorak for programmers types its digits with Shift, and 3 where 4 is on others.
  await openWheel(studio, 'a');
  await typeAs(studio, { key: '3', code: 'Digit4', shift: true });
  const turned = await studio.diag();
  expect(turned.sticky).toEqual({ id: 'rotate' });
  expect(turned.project.bricks.map((b) => b.r)).toEqual([1, 0]);
  await studio.press('Escape');

  await typeAs(studio, M);
  expect((await studio.diag()).tool).toBe('measure');
});

listening('a bracket with the Move tool and nothing selected asks for a selection', async ({ studio }) => {
  await studio.open({ project: PAIR });
  await studio.press('w');
  await studio.press(']');
  await studio.press('[');
  const said = await textSeen(studio);
  expect(said).toContain('Select some pieces with the Move Tool first');
  expect(said.filter((text) => text.startsWith('Placement offset'))).toEqual([]);
  expect((await studio.diag()).project).toEqual(PAIR);
});

listening('Page Up and Page Down with the Move tool and nothing selected do and say nothing', async ({ studio }) => {
  await studio.open({ project: PAIR });
  await studio.press('w');
  await studio.press('ControlOrMeta+a');
  await studio.press('Delete');
  expect((await studio.diag()).pieces).toBe(0);
  // Anything they said would take the place of the message that offers to undo the delete.
  await studio.press('PageDown');
  await studio.press('PageUp');
  const said = await textSeen(studio);
  expect(said).toContain('2 pieces deleted');
  expect(said).not.toContain('Select some pieces with the Move Tool first');
  expect((await studio.diag()).history).toEqual({ undo: 1, redo: 0 });
});

listening(
  'the browser keeps its own Cmd and Ctrl with a bracket while nothing is selected',
  async ({ studio, page }) => {
    await studio.open({ project: PAIR });
    await studio.press('w');
    // Hears every key after the studio has, and notes the ones it left for the browser to act on.
    await page.evaluate(() => {
      window.leftToBrowser = [];
      window.addEventListener('keydown', (e) => e.defaultPrevented || window.leftToBrowser.push(e.key));
    });
    await studio.press(']');
    await studio.press('ControlOrMeta+BracketLeft');
    await studio.press('ControlOrMeta+BracketRight');
    const left = await page.evaluate(() => window.leftToBrowser);
    expect(left.filter((key) => key === '[' || key === ']')).toEqual(['[', ']']);
    expect((await studio.diag()).project).toEqual(PAIR);
  },
);
