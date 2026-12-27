// The section plane, on the desktop: a build cut open at a plane, with what is behind it out of sight and out of reach.
import { expect, COLOR, UNIT, project } from './support/studio.js';
import { piece, build } from './support/phone.js';
import { openOn } from './support/pick.js';
import { test, palette, paletteInput, highlighted, textShown, textSeen, pressPrint } from './support/panels.js';
import { shoot } from './support/print.js';
import { holdToForced, expectAsForced } from './support/shadow.js';
import { screenColours, shows, watchUploads, takeUploads, total, quiet, holdPictures } from './support/render.js';

const { coral, azure, leaf } = COLOR;
// Two bricks apart along X. The middle between them is at 4 studs.
const PAIR = build('Pair', [piece('left', 'b22', 0, 0, 0, coral), piece('right', 'b22', 6, 0, 0, azure)]);
// A brick on a brick, for a plane that lies between two courses.
const STACK = build('Stack', [piece('low', 'b22', 0, 0, 0, coral), piece('high', 'b22', 0, 3, 0, azure)]);
const RENDERERS = [
  ['webgl', 'WebGL 2'],
  ['webgpu', 'WebGPU'],
];
const section = async (studio) => (await studio.diag()).view.section;
async function command(studio, text, name) {
  await studio.press('ControlOrMeta+K');
  await expect(paletteInput(studio.page)).toBeFocused();
  await studio.page.keyboard.type(text);
  await expect(highlighted(studio.page)).toHaveText([name]);
  await studio.page.keyboard.press('Enter');
  await expect(palette(studio.page)).toHaveCount(0);
  await studio.frames();
}
const open = (studio) => command(studio, 'section', 'Section Plane');
// The colour of the middle of a piece's front face and of its top.
async function seen(studio, [x, y, z]) {
  const d = await studio.settled(),
    at = project(d.camera, studio.viewport(), [x, y * UNIT, z]);
  return (await screenColours(studio.page, [at]))[0];
}

for (const [renderer, name] of RENDERERS)
  test(`on ${name} the far piece goes, comes back, and is not under the pointer meanwhile`, async ({ studio }) => {
    await openOn(studio, renderer, { project: PAIR });
    await studio.press('v');
    expect(shows(await seen(studio, [7, 1.5, 2]), azure)).toBe(true);
    await open(studio);
    // The camera of a new studio stands on the far side of X.
    expect((await studio.diag()).view).toMatchObject({
      section: { axis: 'x', at: 4, flip: false },
      bar: 'section',
      cut: 1,
    });
    expect(shows(await seen(studio, [7, 1.5, 2]), azure)).toBe(false);
    expect(shows(await seen(studio, [1, 1.5, 2]), coral)).toBe(true);
    // What is picked is what is seen: a click where it was finds nothing there.
    await studio.clickWorld(7, 1.5, 2);
    expect((await studio.diag()).wheel).toBeNull();
    await studio.clickWorld(1, 1.5, 2);
    expect((await studio.diag()).wheel?.id).toBe('left');
    await studio.press('Escape');
    // Flip shows the other one.
    await studio.click('section:flip');
    expect(await section(studio)).toEqual({ axis: 'x', at: 4, flip: true });
    expect(shows(await seen(studio, [7, 1.5, 2]), azure)).toBe(true);
    expect(shows(await seen(studio, [1, 1.5, 2]), coral)).toBe(false);
    await studio.click('section:off');
    expect((await studio.diag()).view).toMatchObject({ section: null, bar: null, cut: 0 });
    expect(shows(await seen(studio, [7, 1.5, 2]), azure)).toBe(true);
    expect(shows(await seen(studio, [1, 1.5, 2]), coral)).toBe(true);
    expect((await studio.diag()).project.bricks).toEqual(PAIR.bricks);
    expect((await studio.diag()).history).toEqual({ undo: 0, redo: 0 });
  });

test('in the flat camera too a click goes through to what is seen', async ({ studio }) => {
  await studio.open({ project: PAIR });
  await studio.press('v');
  await studio.press('o');
  await open(studio);
  expect((await studio.diag()).view.cut).toBe(1);
  await studio.clickWorld(7, 1.5, 2);
  expect((await studio.diag()).wheel).toBeNull();
  await studio.clickWorld(1, 1.5, 2);
  expect((await studio.diag()).wheel?.id).toBe('left');
});

test('the buttons, the track and the arrow keys move the plane by whole steps and stop at the ends', async ({
  studio,
}) => {
  await studio.open({ project: PAIR });
  await open(studio);
  await studio.click('section:more');
  expect((await section(studio)).at).toBe(5);
  await studio.click('section:less', { modifiers: ['Shift'] });
  expect((await section(studio)).at).toBe(1);
  await studio.click('section:more', { modifiers: ['Shift'] });
  await studio.click('section:more', { modifiers: ['Shift'] });
  expect((await studio.diag()).view).toMatchObject({ section: { at: 8 }, cut: 0 });
  expect((await studio.zone('section:more')).disabled).toBe(true);
  await studio.press('ArrowRight');
  expect((await section(studio)).at).toBe(8);
  await studio.press('ArrowLeft');
  await studio.press('ArrowDown');
  expect((await section(studio)).at).toBe(6);
  await studio.press('Shift+ArrowLeft');
  expect((await section(studio)).at).toBe(2);
  await studio.press('ArrowRight');
  expect((await section(studio)).at).toBe(3);
  // The track goes from one end of the build to the other.
  const track = await studio.zone('section:track'),
    y = track.y + track.h / 2;
  await studio.drag({ x: track.x + track.w / 2, y }, { x: track.x + track.w + 200, y });
  expect((await section(studio)).at).toBe(8);
  await studio.mouseClick(track.x + track.w / 2, y);
  expect((await section(studio)).at).toBe(4);
  // Up goes by plates.
  await studio.click('section:y');
  expect(await section(studio)).toEqual({ axis: 'y', at: 2, flip: false });
  await studio.click('section:more', { modifiers: ['Shift'] });
  expect((await section(studio)).at).toBe(3);
  await studio.click('section:z');
  expect((await section(studio)).axis).toBe('z');
});

test('Done and Esc close the bar and keep the cut, and the panel and the command open it again', async ({ studio }) => {
  await studio.open({ project: PAIR });
  await studio.click('view');
  await studio.click('section');
  expect((await studio.diag()).view).toMatchObject({ panel: false, bar: 'section', cut: 1 });
  await studio.click('section:done');
  expect((await studio.diag()).view).toMatchObject({ bar: null, cut: 1 });
  await open(studio);
  expect(await section(studio)).toEqual({ axis: 'x', at: 4, flip: false });
  await studio.press('Escape');
  expect((await studio.diag()).view).toMatchObject({ bar: null, cut: 1 });
  // The arrows are the Move tool's again.
  await studio.press('w');
  await studio.clickWorld(1, 1.5, 2);
  await studio.press('ArrowLeft');
  expect((await studio.bricks())[0].x).not.toBe(0);
  expect((await section(studio)).at).toBe(4);
});

test('a plane through a selection starts in its middle, and what it cuts away is no longer selected', async ({
  studio,
}) => {
  await studio.open({ project: PAIR });
  await studio.press('w');
  await studio.clickWorld(7, 1.5, 2);
  expect((await studio.diag()).sel).toEqual(['right']);
  await open(studio);
  expect((await section(studio)).at).toBe(7);
  expect((await studio.diag()).sel).toEqual(['right']);
  await studio.press('Shift+ArrowLeft');
  expect((await studio.diag()).view.cut).toBe(1);
  expect((await studio.diag()).sel).toEqual([]);
});

test('Select all and Delete leave what is behind the plane alone', async ({ studio }) => {
  await studio.open({ project: PAIR, settings: { gravity: false } });
  await studio.press('w');
  await studio.press('ControlOrMeta+A');
  expect((await studio.diag()).sel).toEqual(['left', 'right']);
  await open(studio);
  expect((await studio.diag()).sel).toEqual(['left']);
  await studio.press('ControlOrMeta+A');
  expect((await studio.diag()).sel).toEqual(['left']);
  await studio.press('Delete');
  expect((await studio.bricks()).map((b) => b.id)).toEqual(['right']);
  await studio.press('ControlOrMeta+Z');
  expect((await studio.bricks()).map((b) => b.id).toSorted()).toEqual(['left', 'right']);
});

test('the box and the loop take only what is seen', async ({ studio }) => {
  await studio.open({ project: PAIR });
  await studio.press('w');
  await open(studio);
  await studio.click('section:done');
  const a = await studio.screen(-3, 0, 5),
    b = await studio.screen(9, 6, -3);
  await studio.drag(a, b, { modifiers: ['Shift'] });
  expect((await studio.diag()).sel).toEqual(['left']);
});

test('what is measured or has the wheel open and goes behind the plane is let go', async ({ studio }) => {
  await studio.open({ project: PAIR });
  await studio.press('m');
  await studio.clickWorld(1, 1.5, 2);
  await studio.clickWorld(7, 1.5, 2);
  expect((await studio.diag()).measure).toEqual(['left', 'right']);
  await open(studio);
  expect((await studio.diag()).measure).toEqual(['left']);
});

test('a piece placed or moved behind the plane says so, and Undo takes it back', async ({ studio }) => {
  await studio.open({ project: PAIR });
  await open(studio);
  await studio.click('part:b22');
  await studio.clickWorld(9, 0, 5);
  let d = await studio.diag();
  expect(d.pieces).toBe(3);
  expect(await textSeen(studio)).toContain('Placed behind the section plane');
  expect(d.view.cut).toBe(2);
  await studio.press('ControlOrMeta+Z');
  expect((await studio.diag()).view.cut).toBe(1);
  await studio.press('v');
  await studio.clickWorld(1, 1.5, 2);
  await studio.press('m');
  await studio.clickWorld(9, 0, 5);
  d = await studio.diag();
  expect(await textSeen(studio)).toContain('Moved behind the section plane');
  expect(d.view.cut).toBe(2);
});

test('moving a selection behind the plane says so and lets go of it', async ({ studio }) => {
  await studio.open({ project: build('Free', [PAIR.bricks[0], { ...PAIR.bricks[1], z: 6 }]) });
  await studio.press('w');
  await studio.clickWorld(1, 1.5, 2);
  // Through the middle of the selected brick, and then four studs on.
  await open(studio);
  await studio.press('Shift+ArrowRight');
  expect((await studio.diag()).view).toMatchObject({ section: { at: 5 }, cut: 1 });
  await studio.click('section:done');
  for (let i = 0; i < 4; i++) await studio.click('xf:nudge:x:1');
  expect((await studio.diag()).sel).toEqual(['left']);
  await studio.click('xf:nudge:x:1');
  const d = await studio.diag();
  expect(d.view.cut).toBe(2);
  expect(d.sel).toEqual([]);
  expect(await textSeen(studio)).toContain('1 piece went behind the section plane');
  await studio.press('ControlOrMeta+Z');
  expect((await studio.diag()).view.cut).toBe(1);
});

test('a group of which one brick goes behind the plane is let go whole, and a loose piece stays selected', async ({
  studio,
}) => {
  const bricks = [
    { ...piece('a', 'b22', 0, 0, 0, coral), assembly: 'g' },
    { ...piece('b', 'b22', 2, 0, 0, leaf), assembly: 'g' },
    piece('loose', 'b22', 0, 0, 6, coral),
    piece('far', 'b22', 8, 0, 0, azure),
  ];
  await studio.open({ project: build('Group', bricks, { version: 2, assemblies: [{ id: 'g', name: 'Two' }] }) });
  await open(studio);
  expect((await studio.diag()).view).toMatchObject({ section: { axis: 'x', at: 5 }, cut: 1 });
  await studio.click('section:done');
  await studio.press('w');
  await studio.clickWorld(1, 1.5, 2);
  await studio.clickWorld(1, 1.5, 8, { modifiers: ['Shift'] });
  expect((await studio.diag()).sel.toSorted()).toEqual(['a', 'b', 'loose']);
  for (let i = 0; i < 3; i++) await studio.click('xf:nudge:x:1');
  let d = await studio.diag();
  expect(d.view.cut).toBe(2);
  expect(d.sel).toEqual(['loose']);
  expect(await textSeen(studio)).toContain('1 piece went behind the section plane, the rest of the group was let go');
  await studio.click('xf:nudge:y:1');
  d = await studio.diag();
  const at = (id) => d.project.bricks.find((b) => b.id === id);
  expect([at('a').x, at('a').y, at('b').x, at('b').y]).toEqual([3, 0, 5, 0]);
  // The plane itself lets go of a group in the same way.
  await studio.press('ControlOrMeta+Z');
  for (let i = 0; i < 3; i++) await studio.press('ControlOrMeta+Z');
  await studio.press('Escape');
  await studio.clickWorld(1, 1.5, 2);
  expect((await studio.diag()).sel.toSorted()).toEqual(['a', 'b']);
  await open(studio);
  for (let i = 0; i < 3; i++) await studio.click('section:less');
  d = await studio.diag();
  expect(d.view).toMatchObject({ section: { at: 2 }, cut: 2 });
  expect(d.sel).toEqual([]);
});

test('Undo of a delete behind the plane brings the piece back unseen, and it is there once the plane is off', async ({
  studio,
}) => {
  await studio.open({ project: PAIR });
  await studio.press('w');
  await studio.clickWorld(7, 1.5, 2);
  await studio.press('Delete');
  expect((await studio.diag()).pieces).toBe(1);
  await open(studio);
  // Alone, the left brick is cut through the middle. Two studs on, all of it is kept.
  await studio.click('section:more');
  await studio.press('ControlOrMeta+Z');
  const d = await studio.diag();
  expect(d.pieces).toBe(2);
  expect(d.view.cut).toBe(1);
  await studio.clickWorld(7, 1.5, 2);
  expect((await studio.diag()).sel).toEqual([]);
  await command(studio, 'unhide', 'Show All Pieces');
  expect((await studio.diag()).view).toMatchObject({ section: null, bar: null, cut: 0 });
  await studio.clickWorld(7, 1.5, 2);
  expect((await studio.diag()).sel).toEqual(['right']);
});

test('the plane goes with the last piece, so a new brick is seen and Undo brings back all of the build', async ({
  studio,
}) => {
  await studio.open({ project: build('One', [PAIR.bricks[0]]) });
  await open(studio);
  expect((await studio.diag()).view).toMatchObject({ section: { axis: 'x', at: 1 }, bar: 'section' });
  await studio.press('w');
  await studio.clickWorld(0.5, 1.5, 2);
  await studio.press('Delete');
  let d = await studio.diag();
  expect(d.pieces).toBe(0);
  expect(d.view).toMatchObject({ section: null, bar: null, cut: 0 });
  // Where the plane would have hidden it.
  await studio.click('part:b22');
  await studio.clickWorld(5, 0, 5);
  d = await studio.diag();
  expect(d.pieces).toBe(1);
  expect((await textSeen(studio)).filter((text) => /behind the section plane/.test(text))).toEqual([]);
  await studio.press('v');
  await studio.clickWorld(d.project.bricks[0].x + 1, 1.5, d.project.bricks[0].z + 2);
  expect((await studio.diag()).wheel?.id).toBe(d.project.bricks[0].id);
  await studio.press('Escape');
  await studio.press('ControlOrMeta+Z');
  await studio.press('ControlOrMeta+Z');
  d = await studio.diag();
  expect(d.project.bricks).toEqual([PAIR.bricks[0]]);
  expect(d.view).toMatchObject({ section: null, cut: 0 });
  await open(studio);
  expect((await studio.diag()).view.bar).toBe('section');
});

test('the plane moves with a piece in hand, and the piece goes back where it was', async ({ studio }) => {
  await studio.open({ project: PAIR });
  await studio.press('v');
  await studio.clickWorld(1, 1.5, 2);
  await studio.press('m');
  expect((await studio.diag()).carry).toEqual({ mode: 'move' });
  await open(studio);
  const track = await studio.zone('section:track'),
    y = track.y + track.h / 2;
  await studio.drag({ x: track.x + track.w / 2, y }, { x: track.x, y });
  expect((await studio.diag()).view).toMatchObject({ section: { at: 0 }, cut: 2 });
  // Esc is for the piece first.
  await studio.press('Escape');
  let d = await studio.diag();
  expect(d.carry).toBeNull();
  expect(d.view.bar).toBe('section');
  expect(d.project.bricks).toEqual(PAIR.bricks);
  await studio.press('Escape');
  d = await studio.diag();
  expect(d.view.bar).toBeNull();
});

test('a stud under a plane between two courses stays whole', async ({ studio }) => {
  await studio.open({ project: STACK });
  await open(studio);
  await studio.click('section:y');
  expect(await section(studio)).toEqual({ axis: 'y', at: 3, flip: false });
  expect((await studio.diag()).view.cut).toBe(1);
  // The side of a stud, above the plane.
  expect(shows(await seen(studio, [0.5, 3.25, 0.78]), coral)).toBe(true);
  // And at the top of the build nothing of the highest piece goes.
  await studio.press('Shift+ArrowUp');
  expect((await section(studio)).at).toBe(6);
  expect((await studio.diag()).view.cut).toBe(0);
  expect(shows(await seen(studio, [0.5, 6.25, 0.78]), azure)).toBe(true);
});

test('another build, and Undo back to the first, come without a section, and the way of looking stays', async ({
  studio,
}) => {
  await studio.open({ project: PAIR });
  await studio.press('x');
  await open(studio);
  await command(studio, 'new build', 'New Build');
  await studio.until((d) => d.pieces === 0, 'the empty plate');
  let d = await studio.diag();
  expect(d.view).toMatchObject({ section: null, bar: null, cut: 0, xray: true });
  await open(studio);
  d = await studio.diag();
  expect(d.view.section).toBeNull();
  expect(await textSeen(studio)).toContain('There is nothing to cut yet');
  await studio.press('ControlOrMeta+Z');
  d = await studio.until((now) => now.pieces === 2, 'the first build');
  expect(d.view).toMatchObject({ section: null, bar: null, cut: 0, xray: true });
});

test('Steps, the View panel and the undo steps take the place of the bar, and the cut stays', async ({ studio }) => {
  await studio.open({ project: PAIR });
  await open(studio);
  await studio.click('view');
  expect((await studio.diag()).view).toMatchObject({ panel: true, bar: null, cut: 1 });
  await studio.click('section');
  await studio.click('steps:open');
  let d = await studio.diag();
  expect(d.view).toMatchObject({ bar: null, cut: 1 });
  expect(d.steps).not.toBeNull();
  await open(studio);
  d = await studio.diag();
  expect(d.view.bar).toBeNull();
  expect(await textSeen(studio)).toContain('Leave Steps to set the section plane');
  await studio.press('Escape');
  expect((await studio.diag()).view.cut).toBe(1);
});

test('Check shows what it found with the plane off', async ({ studio }) => {
  const air = build('Air', [...PAIR.bricks, piece('air', 'b22', 10, 9, 0, leaf)]);
  await studio.open({ project: air, settings: { gravity: false } });
  await open(studio);
  expect((await studio.diag()).view.cut).toBeGreaterThan(0);
  await studio.click('check');
  await studio.click('check:show:0');
  const d = await studio.diag();
  expect(d.view.section).toBeNull();
  expect(d.sel).toContain('air');
});

for (const [renderer, name] of RENDERERS)
  test(`on ${name} a build with no section sends what it did, and moving the plane sends only the pieces it passes`, async ({
    studio,
    page,
  }) => {
    await watchUploads(page);
    const many = [];
    for (let x = -16; x < 16; x += 2)
      for (let z = -16; z < 14; z += 2) many.push(piece(`p${x}.${z}`, 'b22', x, 0, z, coral));
    await openOn(studio, renderer, { project: build('Many', many) });
    await holdPictures(page);
    await open(studio);
    await quiet(studio);
    await takeUploads(page);
    await studio.press('ArrowRight');
    await quiet(studio);
    const { cut } = (await studio.diag()).view;
    expect(cut).toBe(7 * 15);
    // Sixteen numbers for the place of a piece and three for its colour, four bytes each. Fifteen pieces come or go.
    expect(total(await takeUploads(page), 'vertex')).toBeLessThanOrEqual(2 * 15 * 19 * 4);
  });

// The pieces that the scene draws right now.
const drawnPieces = (page) =>
  page.evaluate(async () => {
    const { world } = await import('./src/studio/stage.js');
    return [...world.batches.values()].reduce((n, mesh) => n + mesh.count, 0);
  });

for (const [renderer, name] of RENDERERS)
  test(`on ${name} no frame has a shadow of what is cut away, also after an edit`, async ({ studio }) => {
    await openOn(studio, renderer, { project: PAIR });
    await open(studio);
    await holdToForced(studio);
    await studio.press('ArrowRight');
    await studio.click('section:flip');
    await studio.click('section:y');
    await studio.press('ArrowUp');
    await studio.click('section:x');
    await studio.click('section:off');
    await open(studio);
    await studio.click('part:b22');
    await studio.clickWorld(9, 0, 5);
    await studio.press('ControlOrMeta+Z');
    await expectAsForced(studio, 'moving the plane and building', 7);
  });

for (const [renderer, name] of RENDERERS)
  test(`on ${name} the snapshot has the cut and says so, and the card has the whole build`, async ({
    studio,
    page,
  }) => {
    await openOn(studio, renderer, { project: PAIR });
    await open(studio);
    const d = await studio.settled(),
      spots = [
        [1, 1.5, 2],
        [7, 1.5, 2],
      ].map(([x, y, z]) => project(d.camera, studio.viewport(), [x, y * UNIT, z])),
      snapshot = await shoot(studio);
    const [near, far] = spots.map(({ x, y }) => snapshot.at(Math.round(x), Math.round(y)));
    expect(shows(near, coral)).toBe(true);
    expect(shows(far, azure)).toBe(false);
    expect(await textSeen(studio)).toContain('Snapshot downloaded: section plane on');
    await studio.click('export');
    expect((await textShown(studio)).join(' ')).toContain('The section plane is on.');
    await studio.press('Escape');
    // The picture on the card: both colours are in it, and the screen has the cut again.
    const hues = await page.evaluate(async () => {
      const { world } = await import('./src/studio/stage.js'),
        { data } = await world.picture({ width: 320 }),
        found = { red: 0, blue: 0 };
      for (let i = 0; i < data.length; i += 4) {
        if (data[i] > 150 && data[i + 2] < 110) found.red++;
        if (data[i + 2] > 150 && data[i] < 110) found.blue++;
      }
      return found;
    });
    expect(hues.red).toBeGreaterThan(100);
    expect(hues.blue).toBeGreaterThan(100);
    expect(await drawnPieces(page)).toBe(1);
    expect((await studio.diag()).view.cut).toBe(1);
  });

test('printed steps have the whole build, and the cut is back after them', async ({ studio, page }) => {
  await studio.open({ project: PAIR });
  await open(studio);
  await studio.click('steps:open');
  await page.evaluate(async () => {
    const { world } = await import('./src/studio/stage.js'),
      { readSoon } = world;
    window.e2ePrinted = [];
    // What the scene holds when the picture of a page is taken off what it is drawn on.
    world.readSoon = function (...args) {
      window.e2ePrinted.push([...world.batches.values()].reduce((n, mesh) => n + mesh.count, 0));
      return readSoon.apply(this, args);
    };
  });
  await studio.click('steps:print');
  await pressPrint(page);
  const printed = await page.evaluate(() => window.e2ePrinted);
  // On the cover and in the only step.
  expect(printed).toEqual([2, 2]);
  await studio.press('Escape');
  expect(await drawnPieces(page)).toBe(1);
  expect((await studio.diag()).view.cut).toBe(1);
});

test('the document says nothing of a section, and a reload has none', async ({ studio }) => {
  await studio.open({ project: PAIR });
  await open(studio);
  expect(JSON.stringify((await studio.diag()).project)).not.toContain('section');
  await studio.reload();
  expect((await studio.diag()).view).toMatchObject({ section: null, cut: 0 });
});

test('a place behind the plane says so before anything is placed there', async ({ studio }) => {
  await studio.open({ project: PAIR });
  await open(studio);
  await studio.click('part:b22');
  await studio.hoverWorld(2, 0, 5);
  expect((await studio.diag()).snapWhy).not.toContain('section plane');
  await studio.hoverWorld(7, 0, 5);
  expect((await studio.diag()).snapWhy).toMatch(/^Behind the section plane\. /);
});

test('Steps outlines and picks nothing behind the plane', async ({ studio }) => {
  await studio.open({ project: PAIR });
  await open(studio);
  await studio.click('section:done');
  await studio.click('steps:open');
  const outlined = async () => {
    const { outlined, framed } = (await studio.diag()).stepsView;
    expect(framed.step + framed.pick).toBe(outlined.length);
    return outlined;
  };
  expect(await outlined()).toEqual(['left']);
  await studio.press('e');
  // One kind of piece in the step, and only one of the two in sight.
  await studio.click('steps:card:0');
  expect(await outlined()).toEqual(['left']);
  await studio.click('steps:card:0');
  await studio.click('steps:card:0');
  expect(await outlined()).toEqual(['left']);
  expect((await studio.diag()).project.instructions).toBeUndefined();
});
