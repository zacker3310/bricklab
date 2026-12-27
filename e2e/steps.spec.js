// Steps: the build as instructions. The studio works out an order from what holds what up and plays it back a step at
// a time, drawing only what has been built so far, and lays the same steps out as pages to print.
import { expect, shape, COLOR } from './support/studio.js';
import { HOME, expectCamera } from './support/build.js';
import { piece, build } from './support/phone.js';
import {
  test,
  openBuild,
  zoneIds,
  textShown,
  textSeen,
  after,
  picture,
  shows,
  colourShown,
  onPaper,
  printedPages,
  printedTitle,
} from './support/panels.js';

// The Sunshine studio starter under My builds: 157 pieces, which the step order turns into 31 steps.
const SUNSHINE = { id: 'starter:studio', pieces: 157, steps: 31 };

// A stair with one course to a step: two coral bricks side by side, a sunflower brick on the left one and a leaf plate
// on top of that.
const STAIR = build('Stair', [
  piece('base-left', 'b22', -2, 0, -1, COLOR.coral),
  piece('base-right', 'b22', 0, 0, -1, COLOR.coral),
  piece('middle', 'b22', -2, 3, -1, COLOR.sunflower),
  piece('cap', 'p22', -2, 6, -1, COLOR.leaf),
]);

// A point on each course that only that course covers from the default camera: the front of the right-hand base brick,
// the front of the middle brick and the top of the cap. What lies behind each point is another colour or the plate.
const COURSES = [
  { at: [1, 1.5, 1], color: COLOR.coral },
  { at: [-1, 4.5, 1], color: COLOR.sunflower },
  { at: [-1, 7, 0], color: COLOR.leaf },
];

// Where those points are on screen. Steps leaves the camera alone, so a test works them out once, before it opens
// Steps, and they hold for the rest of it.
async function coursePoints(studio) {
  const points = [];
  for (const course of COURSES) {
    const { x, y } = await studio.screen(...course.at);
    points.push({ x, y });
  }
  return points;
}

// Which courses of the stair are drawn right now. Diagnostics does not report what Steps hides (its visOff counts
// only what the Move tool has hidden), so this looks.
async function coursesDrawn(studio, points) {
  const shot = await picture(studio.page);
  return COURSES.map((course, i) => shows(shot.at(points[i].x, points[i].y), course.color));
}

// Three bricks on the plate, one azure and two coral, and a leaf plate on one of them. Everything on the plate goes
// down in the first step, the azure brick first because the step order puts like with like; the plate is the second.
const MIXED = build('Mixed', [
  piece('odd', 'b22', -6, 0, 0, COLOR.azure),
  piece('twin-left', 'b22', -2, 0, 0, COLOR.coral),
  piece('twin-right', 'b22', 2, 0, 0, COLOR.coral),
  piece('lid', 'p22', -2, 3, 0, COLOR.leaf),
]);
const MIXED_COLOURS = { azure: COLOR.azure, coral: COLOR.coral, leaf: COLOR.leaf };

// What the toolbar's hint says while Steps is open.
const HINT = 'Arrow keys step through  ·  Orbit to look around  ·  Esc leaves';

// What the Steps bar says about the step that is showing: its title, how many pieces the step adds, and the quantity
// under each kind of piece it needs. The bar prints them after its buttons, the last of which is Print.
async function barSays(studio) {
  const said = after(await textShown(studio), 'Print');
  const rest = said.slice(2);
  const end = rest.findIndex((label) => !label.startsWith('× '));
  return { title: said[0], count: said[1], quantities: end < 0 ? rest : rest.slice(0, end) };
}

// The colour of the piece drawn on each of the bar's first two cards, or null where there is no card. Mirrors
// stepsBar in dist/src/hud.js: the bar starts 10 px left of and 19 px above its back button, and the cards are 62 px
// apart from 174 px in.
async function cardsDrawn(studio) {
  const back = await studio.zone('steps:prev');
  const shot = await picture(studio.page);
  return [0, 1].map((k) => colourShown(shot.at(back.x - 10 + 174 + k * 62 + 28, back.y - 19 + 25), MIXED_COLOURS));
}

async function openSteps(studio) {
  await studio.click('steps:open');
  return studio.until((d) => d.steps !== null, 'Steps to open');
}

const stepNow = async (studio) => (await studio.diag()).steps.i;

// The studio prints from a hidden frame. Printing itself is the browser's business, so the tests swap it for a counter
// before the studio loads (an init script runs in the frame as well) and read the pages the studio laid out.
async function countPrints(page) {
  await page.addInitScript(() => {
    window.print = () => {
      window.top.printsAsked = (window.top.printsAsked || 0) + 1;
    };
  });
}

const printsAsked = (page) => page.evaluate(() => window.printsAsked || 0);

test('Steps opens the Sunshine studio at step 1 of 31 and the arrow keys walk through it', async ({ studio }) => {
  // Some forty key presses on a build of 157 pieces, with the bar read after each.
  test.slow();
  await studio.open();
  await openBuild(studio, SUNSHINE.id, SUNSHINE.pieces);
  const opened = await openSteps(studio);
  expect(opened.steps).toEqual({ i: 0, n: SUNSHINE.steps });
  expect(await barSays(studio)).toEqual({ title: 'Step 1 of 31', count: '8 pieces', quantities: ['× 2', '× 6'] });

  await studio.press('ArrowRight');
  expect(await stepNow(studio)).toBe(1);
  await studio.press('ArrowDown');
  expect(await stepNow(studio)).toBe(2);
  expect((await barSays(studio)).title).toBe('Step 3 of 31');
  await studio.press('ArrowLeft');
  expect(await stepNow(studio)).toBe(1);
  await studio.press('ArrowUp');
  expect(await stepNow(studio)).toBe(0);

  // There is nothing before the first step, and nothing after the last.
  await studio.press('ArrowLeft');
  expect(await stepNow(studio)).toBe(0);
  expect((await barSays(studio)).title).toBe('Step 1 of 31');
  for (let i = 1; i < SUNSHINE.steps; i++) {
    await studio.press('ArrowRight');
    expect(await stepNow(studio)).toBe(i);
    expect((await barSays(studio)).title).toBe(`Step ${i + 1} of 31`);
  }
  await studio.press('ArrowRight');
  expect((await studio.diag()).steps).toEqual({ i: SUNSHINE.steps - 1, n: SUNSHINE.steps });
  expect(await barSays(studio)).toEqual({ title: 'Step 31 of 31', count: '3 pieces', quantities: ['× 3'] });
});

test('the Steps buttons go forward and back, and each one is disabled at its end', async ({ studio }) => {
  // Thirty-odd clicks on a build of 157 pieces.
  test.slow();
  await studio.open();
  await openBuild(studio, SUNSHINE.id, SUNSHINE.pieces);
  await openSteps(studio);
  const disabled = async (id) => (await studio.zone(id)).disabled;
  // A press on a button whatever its state: the driver's own click refuses disabled controls.
  const pressAnyway = async (id) => {
    const zone = await studio.zone(id);
    await studio.mouseClick(zone.cx, zone.cy);
  };

  expect(await disabled('steps:prev')).toBe(true);
  expect(await disabled('steps:next')).toBe(false);
  await pressAnyway('steps:prev');
  expect(await stepNow(studio)).toBe(0);

  await studio.click('steps:next');
  expect(await stepNow(studio)).toBe(1);
  expect((await barSays(studio)).title).toBe('Step 2 of 31');
  expect(await disabled('steps:prev')).toBe(false);
  await studio.click('steps:next');
  expect(await stepNow(studio)).toBe(2);
  await studio.click('steps:prev');
  expect(await stepNow(studio)).toBe(1);
  expect((await barSays(studio)).title).toBe('Step 2 of 31');

  for (let i = 2; i < SUNSHINE.steps; i++) await studio.click('steps:next');
  expect(await stepNow(studio)).toBe(SUNSHINE.steps - 1);
  expect(await disabled('steps:next')).toBe(true);
  expect(await disabled('steps:prev')).toBe(false);
  await pressAnyway('steps:next');
  expect(await stepNow(studio)).toBe(SUNSHINE.steps - 1);

  await studio.click('steps:prev');
  expect(await stepNow(studio)).toBe(SUNSHINE.steps - 2);
  expect(await disabled('steps:next')).toBe(false);
});

test('Steps draws only what has been built so far', async ({ studio }) => {
  await studio.open({ project: STAIR });
  const points = await coursePoints(studio);
  const drawn = () => coursesDrawn(studio, points);
  await expect.poll(drawn).toEqual([true, true, true]);

  expect((await openSteps(studio)).steps).toEqual({ i: 0, n: 3 });
  await expect.poll(drawn).toEqual([true, false, false]);
  await studio.press('ArrowRight');
  await expect.poll(drawn).toEqual([true, true, false]);
  await studio.press('ArrowRight');
  await expect.poll(drawn).toEqual([true, true, true]);
  // Going back takes the later courses away again.
  await studio.press('ArrowLeft');
  await studio.press('ArrowLeft');
  await expect.poll(drawn).toEqual([true, false, false]);
  // Hiding pieces is all Steps does to them: none is moved, removed or marked hidden the way the Move tool hides.
  const d = await studio.diag();
  expect(d.project).toEqual(STAIR);
  expect(d.visOff).toBe(0);
  expect(d.history).toEqual({ undo: 0, redo: 0 });
});

test('the Steps bar shows the pieces each step adds, and how many', async ({ studio }) => {
  await studio.open({ project: MIXED });
  expect((await openSteps(studio)).steps).toEqual({ i: 0, n: 2 });
  // One azure brick and two coral ones, then one plate.
  const first = { title: 'Step 1 of 2', count: '3 pieces', quantities: ['× 1', '× 2'] };
  expect(await barSays(studio)).toEqual(first);
  await expect.poll(() => cardsDrawn(studio)).toEqual(['azure', 'coral']);

  await studio.press('ArrowRight');
  expect(await barSays(studio)).toEqual({ title: 'Step 2 of 2', count: '1 piece', quantities: ['× 1'] });
  await expect.poll(() => cardsDrawn(studio)).toEqual(['leaf', null]);

  await studio.press('ArrowLeft');
  expect(await barSays(studio)).toEqual(first);
  await expect.poll(() => cardsDrawn(studio)).toEqual(['azure', 'coral']);
});

test('Done and Esc leave Steps and bring the whole build back', async ({ studio }) => {
  await studio.open({ project: STAIR });
  const controls = ['steps:prev', 'steps:next', 'steps:close', 'steps:print'];
  const points = await coursePoints(studio);
  const drawn = () => coursesDrawn(studio, points);

  const playing = await openSteps(studio);
  expect(zoneIds(playing)).toEqual(expect.arrayContaining(controls));
  expect(await textShown(studio)).toContain(HINT);
  await expect.poll(drawn).toEqual([true, false, false]);
  await studio.click('steps:close');
  const done = await studio.until((d) => d.steps === null, 'Done to leave Steps');
  for (const id of controls) expect(zoneIds(done)).not.toContain(id);
  expect(await textShown(studio)).not.toContain(HINT);
  await expect.poll(drawn).toEqual([true, true, true]);

  await openSteps(studio);
  await expect.poll(drawn).toEqual([true, false, false]);
  await studio.press('Escape');
  const escaped = await studio.until((d) => d.steps === null, 'Esc to leave Steps');
  for (const id of controls) expect(zoneIds(escaped)).not.toContain(id);
  expect(await textShown(studio)).not.toContain(HINT);
  await expect.poll(drawn).toEqual([true, true, true]);
  // Leaving is not an edit.
  expect(escaped.project).toEqual(STAIR);
  expect(escaped.history).toEqual({ undo: 0, redo: 0 });
});

test('while Steps is open, clicks on the build and the editing keys change nothing', async ({ studio }) => {
  await studio.open({ project: STAIR });
  // One brick placed first, so there is an edit that undo could take back.
  await studio.clickWorld(8, 0, 8);
  const built = await studio.until((d) => d.pieces === 5, 'a brick to be placed');
  expect(built.history).toEqual({ undo: 1, redo: 0 });

  await openSteps(studio);
  // A click that would place a brick, a right-click that would open a wheel on the base, and the key for the Select
  // tool.
  await studio.clickWorld(-8, 0, 8);
  await studio.clickWorld(1, 3, 0, { button: 'right' });
  await studio.press('v');
  const during = await studio.diag();
  expect(during.steps).toEqual({ i: 0, n: 3 });
  expect(during.project).toEqual(built.project);
  expect(during.revision).toBe(built.revision);
  expect(during.history).toEqual({ undo: 1, redo: 0 });
  expect(during.wheel).toBeNull();
  expect(during.tool).toBe('build');

  // The same right-click, click and keys work again once Steps is closed.
  await studio.click('steps:close');
  await studio.clickWorld(1, 3, 0, { button: 'right' });
  expect((await studio.diag()).wheel.id).toBe('base-right');
  await studio.press('Escape');
  await studio.clickWorld(-8, 0, 8);
  const after = await studio.until((d) => d.pieces === 6, 'the click to place a brick after leaving Steps');
  expect(shape(after.project.bricks.at(-1))).toEqual({ part: 'b24', x: -10, y: 0, z: 7, r: 0, color: COLOR.sunflower });
  await studio.press('ControlOrMeta+Z');
  await studio.until((d) => d.pieces === 5, 'undo to work after leaving Steps');
  await studio.press('v');
  expect((await studio.diag()).tool).toBe('select');
});

test('a dialog open over Steps has the keyboard: the arrows wait, and Esc closes it first', async ({ studio }) => {
  await studio.open({ project: STAIR });
  await openSteps(studio);
  await studio.press('ArrowRight');
  await studio.click('help');
  await studio.until((d) => d.modal === 'help', 'Help to open');
  const before = await studio.settled();

  for (const key of ['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp', 'f']) {
    await studio.press(key);
    expect((await studio.diag()).steps, `after ${key}`).toEqual({ i: 1, n: 3 });
  }
  const during = await studio.settled();
  expect(during.modal).toBe('help');
  expect(during.camera).toEqual(before.camera);

  await studio.press('Escape');
  const closed = await studio.diag();
  expect(closed.modal).toBeNull();
  expect(closed.steps).toEqual({ i: 1, n: 3 });
  // The arrows step again, and a second Esc leaves Steps.
  await studio.press('ArrowRight');
  expect((await studio.diag()).steps).toEqual({ i: 2, n: 3 });
  await studio.press('Escape');
  expect((await studio.diag()).steps).toBeNull();
});

test('a dialog open over Steps holds back the shortcuts that undo, redo and save', async ({ studio }) => {
  await studio.open({ project: STAIR });
  await studio.clickWorld(8, 0, 8);
  await studio.clickWorld(-8, 0, 8);
  await studio.until((d) => d.pieces === 6, 'two bricks to be placed');
  await studio.press('ControlOrMeta+Z');
  await openSteps(studio);
  await studio.click('help');
  const { steps, project, history } = await studio.until((d) => d.modal === 'help', 'Help to open');
  expect(history).toEqual({ undo: 1, redo: 1 });

  for (const key of ['ControlOrMeta+Z', 'ControlOrMeta+Shift+Z', 'ControlOrMeta+S']) {
    await studio.press(key);
    expect(await studio.diag(), `after ${key}`).toMatchObject({ modal: 'help', steps, project, history });
  }
  expect(await textSeen(studio)).not.toContain('Project downloaded');
});

test('Steps puts the Move tool away: its panel and handles go, and its keys move and remove nothing', async ({
  studio,
}) => {
  await studio.open({ project: STAIR });
  await studio.press('w');
  await studio.clickWorld(-1, 7, 0);
  const selected = await studio.until((d) => d.gizmo.length > 0, 'the handles to be drawn round the cap');
  expect(selected.sel).toEqual(['cap']);
  expect(zoneIds(selected)).toEqual(expect.arrayContaining(['xf:delete', 'field:x']));

  const playing = await openSteps(studio);
  expect(playing.gizmo).toEqual([]);
  expect(zoneIds(playing).filter((id) => id.startsWith('xf:') || id.startsWith('field:'))).toEqual([]);
  // With the Move tool these keys would nudge the cap, remove it, copy it and turn it. Here the arrow steps and the
  // rest do nothing.
  await studio.press('ArrowRight');
  for (const key of ['Delete', 'Backspace', 'ControlOrMeta+D', 'r']) await studio.press(key);
  const during = await studio.diag();
  expect(during.steps).toEqual({ i: 1, n: 3 });
  expect(during.project).toEqual(STAIR);
  expect(during.history).toEqual({ undo: 0, redo: 0 });

  // Leaving Steps hands the selection back as it was, and Delete works on it again.
  await studio.press('Escape');
  const left = await studio.until((d) => d.steps === null && d.gizmo.length > 0, 'the handles to come back');
  expect(left.sel).toEqual(['cap']);
  expect(left.tool).toBe('transform');
  await studio.press('Delete');
  const removed = await studio.until((d) => d.pieces === 3, 'Delete to remove the cap once Steps is closed');
  expect(removed.project.bricks).toEqual(STAIR.bricks.slice(0, 3));
  expect(removed.undoLabel).toBe('Delete 1 piece');
});

test('the undo and redo shortcuts do what their buttons do in Steps: change the build and leave', async ({
  studio,
}) => {
  await studio.open({ project: STAIR });
  await studio.clickWorld(8, 0, 8);
  const built = await studio.until((d) => d.pieces === 5, 'a brick to be placed');

  await openSteps(studio);
  await studio.press('ControlOrMeta+Z');
  const undone = await studio.until((d) => d.pieces === 4, 'undo to take the brick back');
  expect(undone.steps).toBeNull();
  expect(undone.project).toEqual(STAIR);
  expect(undone.history).toEqual({ undo: 0, redo: 1 });

  // With nothing to undo the shortcut leaves Steps alone, as the dimmed button does.
  await openSteps(studio);
  await studio.press('ControlOrMeta+Z');
  expect((await studio.diag()).steps).toEqual({ i: 0, n: 3 });

  await studio.press('ControlOrMeta+Shift+Z');
  const redone = await studio.until((d) => d.pieces === 5, 'redo to put the brick back');
  expect(redone.steps).toBeNull();
  expect(redone.project).toEqual(built.project);
  expect(redone.history).toEqual({ undo: 1, redo: 0 });
});

test('an edit made from the toolbar leaves Steps, and so does picking a tool', async ({ studio }) => {
  await studio.open({ project: STAIR });
  await studio.clickWorld(8, 0, 8);
  await studio.until((d) => d.pieces === 5, 'a brick to be placed');

  // The step order belongs to the build as it was, so undoing the brick ends the playback.
  await openSteps(studio);
  await studio.click('undo');
  const undone = await studio.until((d) => d.pieces === 4, 'undo to take the brick back');
  expect(undone.steps).toBeNull();

  await openSteps(studio);
  await studio.click('tool:select');
  const picked = await studio.until((d) => d.tool === 'select', 'the Select tool to be picked');
  expect(picked.steps).toBeNull();
});

test('while Steps is open the build can still be orbited, and F brings the default view back', async ({ studio }) => {
  // The glide after the drag is dozens of drawn frames, which CI draws in software.
  test.slow();
  await studio.open({ project: STAIR });
  // The drag starts on the base, where a right-click would open the piece's wheel if Steps were closed.
  const from = await studio.worldPoint(1, 1.5, 1);
  await openSteps(studio);
  await studio.press('ArrowRight');

  // A quarter of the window's height sideways is a quarter turn about the vertical axis.
  await studio.drag(from, { x: from.x + studio.viewport().height / 4, y: from.y }, { button: 'right' });
  await expectCamera(studio, { position: [-42, 30, 34], target: HOME.target });
  const turned = await studio.settled();
  expect(turned.steps).toEqual({ i: 1, n: 3 });
  expect(turned.wheel).toBeNull();

  await studio.press('f');
  await expectCamera(studio, HOME);
  const back = await studio.diag();
  expect(back.steps).toEqual({ i: 1, n: 3 });
  expect(back.project).toEqual(STAIR);
});

test('Steps has nothing to open on an empty plate, and says so', async ({ studio }) => {
  await studio.open();
  await studio.click('steps:open');
  const d = await studio.diag();
  expect(d.steps).toBeNull();
  expect(zoneIds(d)).not.toContain('steps:next');
  expect(await textSeen(studio)).toContain('There is nothing to build yet');
});

test('Print lays out a cover and a page for each step, with its parts and a picture', async ({ studio, page }) => {
  await countPrints(page);
  await studio.open({ project: STAIR });
  const points = await coursePoints(studio);
  await openSteps(studio);
  await studio.press('ArrowRight');
  await studio.click('steps:print');

  const pages = await printedPages(
    page,
    // On paper the frame round the cap is over the middle of it, so that is looked at beside its middle.
    COURSES.map(({ at }, i) => onPaper(...(i === 2 ? [-1.5, 7, -0.4] : at))),
  );
  expect(await textSeen(studio)).toContain('Opening the print dialog');
  await expect.poll(() => printsAsked(page)).toBe(1);
  expect(await printedTitle(page)).toBe('Stair: Instructions');
  expect(pages.map(({ heading, summary, parts }) => ({ heading, summary, parts }))).toEqual([
    {
      heading: 'Stair',
      summary: '4 pieces in 3 steps',
      parts: ['2 × Brick 2 × 2, Coral', '1 × Brick 2 × 2, Sunflower', '1 × Plate 2 × 2, Leaf'],
    },
    { heading: 'Step 1 of 3', summary: null, parts: ['2 × Brick 2 × 2, Coral'] },
    { heading: 'Step 2 of 3', summary: null, parts: ['1 × Brick 2 × 2, Sunflower'] },
    { heading: 'Step 3 of 3', summary: null, parts: ['1 × Plate 2 × 2, Leaf'] },
  ]);

  // The cover has a picture of the whole build and each step has its own, a JPEG as large in every window.
  expect(pages[0].pictures).toHaveLength(1);
  expect(pages[0].pictures[0].alt).toBe('Stair');
  for (const [i, step] of pages.slice(1).entries()) {
    expect(step.pictures).toHaveLength(1);
    expect(step.pictures[0].alt).toBe(`Step ${i + 1}`);
    expect(step.pictures[0].type).toBe('image/jpeg');
    expect([step.pictures[0].width, step.pictures[0].height]).toEqual([1600, 1200]);
  }
  // Each picture shows the build as far as its step: one course, then two, then all three.
  const drawn = (step) => step.pictures[0].colours.map((rgb, i) => shows(rgb, COURSES[i].color));
  expect(drawn(pages[0])).toEqual([true, true, true]);
  expect(pages.slice(1).map(drawn)).toEqual([
    [true, false, false],
    [true, true, false],
    [true, true, true],
  ]);

  // Laying the pages out leaves playback on the step it was at.
  expect((await studio.diag()).steps).toEqual({ i: 1, n: 3 });
  expect((await barSays(studio)).title).toBe('Step 2 of 3');
  await expect.poll(() => coursesDrawn(studio, points)).toEqual([true, true, false]);
});

test('Print covers the whole Sunshine studio: 157 pieces over 31 steps', async ({ studio, page }) => {
  // The studio draws the build 31 times over to make the pictures.
  test.slow();
  await countPrints(page);
  await studio.open();
  await openBuild(studio, SUNSHINE.id, SUNSHINE.pieces);
  await openSteps(studio);
  await studio.click('steps:print');

  const pages = await printedPages(page);
  await expect.poll(() => printsAsked(page)).toBe(1);
  const quantity = (parts) => parts.reduce((total, line) => total + Number(line.split(' × ')[0]), 0);
  const [cover, ...steps] = pages;
  expect(await printedTitle(page)).toBe('Sunshine Studio: Instructions');
  expect(cover.heading).toBe('Sunshine Studio');
  expect(cover.summary).toBe('157 pieces in 31 steps');
  expect(quantity(cover.parts)).toBe(SUNSHINE.pieces);

  expect(steps.map((step) => step.heading)).toEqual(
    Array.from({ length: SUNSHINE.steps }, (_, i) => `Step ${i + 1} of ${SUNSHINE.steps}`),
  );
  // Every piece is asked for in exactly one step, and every step has its own picture.
  expect(steps.reduce((total, step) => total + quantity(step.parts), 0)).toBe(SUNSHINE.pieces);
  expect(steps.map((step) => step.pictures.length)).toEqual(steps.map(() => 1));
  expect(new Set(steps.map((step) => step.pictures[0].digest)).size).toBe(SUNSHINE.steps);
  // The first and the last page ask for what the bar showed for those steps: eight pieces, and three.
  expect(quantity(steps[0].parts)).toBe(8);
  expect(quantity(steps.at(-1).parts)).toBe(3);
});
