// The exploded view, on the desktop: every course lifted off the one below, to look at and not to edit.
import { expect, COLOR, UNIT, project } from './support/studio.js';
import { openOn } from './support/pick.js';
import { piece, build } from './support/phone.js';
import { test, palette, paletteInput, highlighted, textShown, textSeen } from './support/panels.js';
import { screenColours, shows, watchUploads, takeUploads, total, quiet, holdPictures } from './support/render.js';
import { shoot } from './support/print.js';
import { holdToForced, expectAsForced } from './support/shadow.js';

const { coral, azure, snow } = COLOR;
const STACK = build('Stack', [piece('low', 'b22', 0, 0, 0, snow), piece('high', 'b22', 0, 3, 0, coral)]);
const RENDERERS = [
  ['webgl', 'WebGL 2'],
  ['webgpu', 'WebGPU'],
];
async function command(studio, text, name) {
  await studio.press('ControlOrMeta+K');
  await expect(paletteInput(studio.page)).toBeFocused();
  await studio.page.keyboard.type(text);
  await expect(highlighted(studio.page)).toHaveText([name]);
  await studio.page.keyboard.press('Enter');
  await expect(palette(studio.page)).toHaveCount(0);
  await studio.frames();
}
const open = (studio) => command(studio, 'exploded', 'Exploded View');
const spread = async (studio) => (await studio.diag()).view.explode?.spread ?? null;
async function seen(studio, [x, y, z]) {
  const d = await studio.settled(),
    at = project(d.camera, studio.viewport(), [x, y * UNIT, z]);
  return (await screenColours(studio.page, [at]))[0];
}
// Where every piece is drawn, and how: the numbers that the scene holds for the card.
const placed = (page) =>
  page.evaluate(async () => {
    const { world } = await import('./src/studio/stage.js');
    return [...world.batches]
      .filter(([, mesh]) => mesh.count)
      .map(([name, mesh]) => [
        name,
        ...Array.from({ length: mesh.count }, (_, i) => [
          world.table.idAt(name, i),
          ...mesh.instanceMatrix.array.slice(i * 16, i * 16 + 16),
          ...mesh.instanceColor.array.slice(i * 3, i * 3 + 3),
        ]).sort(),
      ])
      .sort();
  });

for (const [renderer, name] of RENDERERS)
  test(`on ${name} the upper piece rises, and Done puts every piece and the camera exactly back`, async ({
    studio,
    page,
  }) => {
    await openOn(studio, renderer, { project: STACK });
    const before = await studio.settled(),
      was = await placed(page);
    expect(shows(await seen(studio, [1, 4.5, 2]), coral)).toBe(true);
    await open(studio);
    expect(await spread(studio)).toBe(0.5);
    // Its foot is at 4.5 plates now, where its middle was, and it reaches up to 7.5.
    expect(shows(await seen(studio, [1, 6.5, 2]), coral)).toBe(true);
    expect(shows(await seen(studio, [1, 3.7, 2]), coral)).toBe(false);
    // A click finds nothing to do.
    await studio.clickWorld(1, 6.5, 2);
    let d = await studio.diag();
    expect(d.wheel).toBeNull();
    expect(d.project.bricks).toEqual(STACK.bricks);
    await studio.click('explode:done');
    d = await studio.settled();
    expect(d.view.explode).toBeNull();
    expect(await placed(page)).toEqual(was);
    for (const k of ['position', 'target'])
      d.camera[k].forEach((v, i) => expect(v).toBeCloseTo(before.camera[k][i], 6));
    expect(d.history).toEqual({ undo: 0, redo: 0 });
  });

test('the buttons and the arrow keys change the spread between none and three times as high', async ({
  studio,
  page,
}) => {
  await studio.open({ project: STACK });
  await open(studio);
  await studio.click('explode:more');
  expect(await spread(studio)).toBe(0.75);
  await studio.press('ArrowRight');
  await studio.press('ArrowUp');
  expect(await spread(studio)).toBe(1.25);
  await studio.press('ArrowLeft');
  await studio.click('explode:less');
  expect(await spread(studio)).toBe(0.75);
  for (let i = 0; i < 6; i++) await studio.press('ArrowRight');
  expect(await spread(studio)).toBe(2);
  expect((await studio.zone('explode:more')).disabled).toBe(true);
  // The top of the matrix is where the piece stands: three times as high.
  const high = (await placed(page))[0].find((row) => row[0] === 'high');
  expect(high[14]).toBeCloseTo(9 * UNIT, 5);
  for (let i = 0; i < 9; i++) await studio.press('ArrowDown');
  expect(await spread(studio)).toBe(0);
  expect((await studio.zone('explode:less')).disabled).toBe(true);
  await studio.press('Escape');
  expect(await spread(studio)).toBeNull();
});

// A build may be 96 plates high.
for (const storeys of [1, 90])
  test(`the whole height of a tower of ${storeys} is framed clear of the bars, and leaving brings the old distance back`, async ({
    studio,
  }) => {
    const tower = build(
      'Tower',
      Array.from({ length: storeys }, (_, i) => piece(`t${i}`, 'p24', 0, i, 0, i % 2 ? coral : azure)),
    );
    await studio.open({ project: tower });
    const before = await studio.settled();
    expect(before.pieces).toBe(storeys);
    await open(studio);
    for (let i = 0; i < 6; i++) await studio.press('ArrowRight');
    const d = await studio.settled(),
      done = await studio.zone('explode:done');
    for (const [x, z] of [
      [0, 0],
      [4, 0],
      [0, 2],
      [4, 2],
    ]) {
      const top = project(d.camera, studio.viewport(), [x, ((storeys - 1) * 3 + 1) * UNIT, z]),
        foot = project(d.camera, studio.viewport(), [x, 0, z]);
      expect(top.y).toBeGreaterThan(80);
      expect(foot.y).toBeLessThan(done.y - 10);
    }
    await studio.press('Escape');
    const after = await studio.settled();
    after.camera.position.forEach((v, i) => expect(v).toBeCloseTo(before.camera.position[i], 4));
  });

test('an edit from the palette leaves the view first, and Undo and Redo stay in it', async ({ studio, page }) => {
  await studio.open({ project: STACK });
  await studio.press('w');
  await studio.clickWorld(1, 4.5, 2);
  expect((await studio.diag()).sel).toEqual(['high']);
  await open(studio);
  // The selection has no outline and no handles meanwhile.
  expect((await studio.diag()).gizmo).toEqual([]);
  await command(studio, 'delete selection', 'Delete Selection');
  let d = await studio.diag();
  expect(d.view.explode).toBeNull();
  expect(d.pieces).toBe(1);
  await open(studio);
  await studio.press('ControlOrMeta+Z');
  d = await studio.diag();
  expect(d.pieces).toBe(2);
  expect(d.view.explode).toEqual({ spread: 0.5 });
  expect((await placed(page))[0].find((row) => row[0] === 'high')[14]).toBeCloseTo(4.5 * UNIT, 5);
  await studio.press('ControlOrMeta+Shift+Z');
  expect((await studio.diag()).pieces).toBe(1);
  expect(await spread(studio)).toBe(0.5);
});

test('keys that edit do nothing in it, and a tool, Steps and the section plane leave it', async ({ studio }) => {
  await studio.open({ project: STACK });
  await studio.press('w');
  await studio.press('ControlOrMeta+A');
  await open(studio);
  for (const key of ['Delete', 'r', 'l', ']', 'ControlOrMeta+D', 'b']) await studio.press(key);
  let d = await studio.diag();
  expect(d.project.bricks).toEqual(STACK.bricks);
  expect(d.view.explode).not.toBeNull();
  await studio.click('tool:select');
  expect(await spread(studio)).toBeNull();
  await open(studio);
  await studio.click('steps:open');
  d = await studio.diag();
  expect(d.view.explode).toBeNull();
  expect(d.steps).not.toBeNull();
  await open(studio);
  d = await studio.diag();
  expect(d.view.explode).not.toBeNull();
  expect(d.steps).toBeNull();
  await command(studio, 'section', 'Section Plane');
  d = await studio.diag();
  expect(d.view.explode).toBeNull();
  expect(d.view.bar).toBe('section');
});

test('Check shows what it found with the build together again', async ({ studio }) => {
  await studio.open({
    project: build('Air', [...STACK.bricks, piece('air', 'b22', 6, 9, 0, azure)]),
    settings: { gravity: false },
  });
  await open(studio);
  await studio.click('check');
  await studio.click('check:show:0');
  const d = await studio.diag();
  expect(d.view.explode).toBeNull();
  expect(d.sel).toEqual(['air']);
});

test('the ways of looking work in it, the turntable too, and the View panel says why it does not open', async ({
  studio,
}) => {
  await studio.open({ project: STACK });
  await open(studio);
  for (const key of ['o', 'x', 't', 'f']) await studio.press(key);
  let d = await studio.settled();
  expect(d.view).toMatchObject({ ortho: true, xray: true, explode: { spread: 0.5 } });
  await command(studio, 'view panel', 'View Panel');
  d = await studio.diag();
  expect(d.view.panel).toBe(false);
  expect(await textSeen(studio)).toContain('Leave the exploded view to open the View Panel');
  await studio.click('turntable');
  expect((await studio.diag()).view).toMatchObject({ turntable: true, explode: { spread: 0.5 } });
  await studio.click('turntable');
  await studio.frames();
  expect((await studio.diag()).zones.some((z) => z.id === 'explode:done')).toBe(true);
});

test('what the section plane cuts away stays away, and the plane is as it was afterwards', async ({ studio, page }) => {
  await studio.open({ project: build('Three', [...STACK.bricks, piece('far', 'b22', 6, 0, 0, azure)]) });
  await command(studio, 'section', 'Section Plane');
  const { view } = await studio.diag();
  expect(view.cut).toBe(1);
  await open(studio);
  expect((await placed(page)).flat().map((row) => row[0])).not.toContain('far');
  await studio.press('Escape');
  expect((await studio.diag()).view).toMatchObject({ section: view.section, cut: 1, explode: null });
});

test('an empty plate has nothing to explode, and another build comes together', async ({ studio }) => {
  await studio.open();
  await open(studio);
  let d = await studio.diag();
  expect(d.view.explode).toBeNull();
  expect(await textSeen(studio)).toContain('There is nothing to explode yet');
  await studio.click('part:b22');
  await studio.clickWorld(1, 0, 1);
  await open(studio);
  expect(await spread(studio)).toBe(0.5);
  await command(studio, 'new build', 'New Build');
  d = await studio.until((now) => now.pieces === 0, 'the empty plate');
  expect(d.view.explode).toBeNull();
});

for (const [renderer, name] of RENDERERS)
  test(`on ${name} the snapshot is exploded and says so, the card is not, and every shadow goes along`, async ({
    studio,
    page,
  }) => {
    await openOn(studio, renderer, { project: STACK });
    await holdToForced(studio);
    await open(studio);
    await studio.press('ArrowRight');
    await studio.press('ArrowLeft');
    await expectAsForced(studio, 'pulling the build apart', 3);
    const d = await studio.settled(),
      at = project(d.camera, studio.viewport(), [1, 6.5 * UNIT, 2]),
      shot = await shoot(studio);
    expect(shows(shot.at(Math.round(at.x), Math.round(at.y)), coral)).toBe(true);
    expect(await textSeen(studio)).toContain('Snapshot downloaded: exploded');
    await studio.click('export');
    expect((await textShown(studio)).join(' ')).toContain('The build is pulled apart.');
    await studio.press('Escape');
    const now = await placed(page),
      during = await page.evaluate(async () => {
        const { world } = await import('./src/studio/stage.js'),
          { drawBuild } = world;
        let y = null;
        world.drawBuild = function () {
          const mesh = world.batches.get('b22');
          // The first drawing is the picture's. The screen's come after it.
          y ??= Array.from({ length: mesh.count }, (_, i) => mesh.instanceMatrix.array[i * 16 + 13]);
          return drawBuild.call(this);
        };
        await world.picture({ width: 320 });
        delete world.drawBuild;
        return y;
      });
    expect(Math.max(...during)).toBeCloseTo(3 * UNIT, 5);
    expect(await placed(page)).toEqual(now);
  });

test('a step of the spread sends the pieces and nothing else, and at rest nothing is sent', async ({
  studio,
  page,
}) => {
  await watchUploads(page);
  await studio.open({ project: STACK });
  await holdPictures(page);
  await open(studio);
  await quiet(studio);
  await takeUploads(page);
  await studio.press('ArrowRight');
  await quiet(studio);
  expect(total(await takeUploads(page), 'vertex')).toBeLessThanOrEqual(2 * 19 * 4);
});

test('saving a view waits until the build is together again, and what was looked at is kept on the way out', async ({
  studio,
}) => {
  await studio.open({ project: STACK });
  await open(studio);
  await command(studio, 'save this view', 'Save This View');
  let d = await studio.diag();
  expect(await textSeen(studio)).toContain('Leave the exploded view to change the saved views');
  expect(d.history).toEqual({ undo: 0, redo: 0 });
  expect(d.view.explode).not.toBeNull();
  // Somebody who has looked elsewhere meanwhile stays there. What was high up comes down with the build.
  const from = await studio.worldPoint(8, 0, -8);
  await studio.drag(from, { x: from.x - 200, y: from.y });
  const { camera } = await studio.settled();
  await studio.press('Escape');
  d = await studio.settled();
  expect(Math.abs(camera.target[0] - 1)).toBeGreaterThan(0.5);
  expect(d.camera.target[0]).toBeCloseTo(camera.target[0], 3);
  expect(d.camera.target[2]).toBeCloseTo(camera.target[2], 3);
  expect(d.camera.target[1]).toBeCloseTo(camera.target[1] / 1.5, 3);
});
