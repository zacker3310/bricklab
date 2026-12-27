// Sub-builds in the studio: a step or picked pieces built aside, on the plate and in the middle of the picture, and joined
// where they go. The camera comes back when the sub-build is done.
import { expect, COLOR } from './support/studio.js';
import {
  test,
  applyForm,
  fillForm,
  form,
  picture,
  printedPages,
  printFrame,
  shows,
  textSeen,
  textShown,
  zoneIds,
} from './support/panels.js';

import { piece, build } from './support/phone.js';
import { call, listenForTools } from './support/tools.js';
import { ON, at, run, stair } from './support/steps.js';

const [LEFT, RIGHT, MIDDLE, CAP] = ['base-left', 'base-right', 'middle', 'cap'];
const ASIDE = [
  { ids: [LEFT, RIGHT] },
  { ids: [MIDDLE], sub: 'sub-1' },
  { ids: [CAP], sub: 'sub-1' },
  { attach: 'sub-1', name: 'Roof' },
];
const steps = async (studio) => (await studio.diag()).project.instructions?.steps ?? null;
async function play(studio, project, { edit = false, i = 0, ...options } = {}) {
  await studio.open({ project, ...options });
  await studio.click('steps:open');
  await studio.until((d) => d.steps, 'Steps to open');
  for (let k = 0; k < i; k++) await studio.press('ArrowRight');
  if (edit) await studio.click('steps:edit');
}
const camera = async (studio) => (await studio.settled()).camera;
const near = (a, b) =>
  [...a.position, ...a.target].every((v, k) => Math.abs(v - [...b.position, ...b.target][k]) < 1e-3) &&
  a.projection === b.projection;

test('Sub builds a step on its own and puts it back in place, one undo step each', async ({ studio }) => {
  await play(studio, stair(), { edit: true, i: 1 });
  await studio.click('steps:sub');
  expect(await steps(studio)).toEqual([
    { ids: [LEFT, RIGHT] },
    { ids: [MIDDLE], sub: 'sub-1' },
    { attach: 'sub-1', name: 'Sub-build 1' },
    { ids: [CAP] },
  ]);
  let d = await studio.diag();
  expect([d.steps, d.history.undo, d.undoLabel]).toEqual([{ i: 1, n: 4 }, 1, 'Build step 2 on its own']);
  expect(d.stepsView).toMatchObject({ kind: 'sub', name: 'Sub-build 1', shown: 1, lowered: 1 });
  expect(await textShown(studio)).toContain('Sub-build 1');
  await studio.click('steps:sub');
  expect(await steps(studio)).toEqual([{ ids: [LEFT, RIGHT] }, { ids: [MIDDLE] }, { ids: [CAP] }]);
  await studio.press('ControlOrMeta+Z');
  await studio.press('ControlOrMeta+Z');
  d = await studio.diag();
  expect(d.project).toEqual(stair());
  expect(d.stepsView).toMatchObject({ edit: true, kind: 'step', lowered: 0 });
});

test('picked pieces become a sub-build that is shown from its first step, and nothing stays picked', async ({
  studio,
}) => {
  await play(studio, stair(), { edit: true, i: 2 });
  await studio.clickWorld(...ON[MIDDLE], { modifiers: ['Shift'] });
  await studio.clickWorld(...ON[CAP], { modifiers: ['Shift'] });
  expect((await at(studio))[0]).toEqual([MIDDLE, CAP]);
  await studio.click('steps:sub');
  expect((await steps(studio)).slice(1)).toEqual([
    { ids: [MIDDLE], sub: 'sub-1' },
    { ids: [CAP], sub: 'sub-1' },
    { attach: 'sub-1', name: 'Sub-build 1' },
  ]);
  expect(await at(studio)).toEqual([[], 1, 4]);
  // One piece is no sub-build, and that is said without changing anything.
  await studio.press('ArrowLeft');
  await studio.clickWorld(...ON[RIGHT]);
  const { revision } = await studio.diag();
  await studio.click('steps:sub');
  expect(await textSeen(studio)).toContain('Pick at least two pieces to build on their own');
  expect((await studio.diag()).revision).toBe(revision);
});

test('a group that is picked whole gives the sub-build its name', async ({ studio }) => {
  const project = structuredClone(stair());
  project.assemblies = [{ id: 'g', name: 'Chimney' }];
  for (const b of project.bricks.slice(2)) b.assembly = 'g';
  await studio.open({ project });
  await studio.click('tool:transform');
  await studio.clickWorld(...ON[CAP]);
  expect((await studio.diag()).sel.toSorted()).toEqual([CAP, MIDDLE]);
  await run(studio, 'subassembly');
  expect((await steps(studio)).at(-1)).toEqual({ attach: 'sub-1', name: 'Chimney' });
});

for (const renderer of ['webgl', 'webgpu'])
  test(`a sub-build stands on the plate in the middle of the picture (${renderer})`, async ({ studio }) => {
    // Far off to one side and high up, on a post.
    const post = Array.from({ length: 8 }, (_, i) => piece(`post-${i}`, 'b22', 9, 3 * i, 9, COLOR.stone)),
      top = [piece('roof', 'b24', 9, 24, 8, COLOR.coral), piece('tip', 'b22', 9, 27, 8, COLOR.leaf)];
    await play(
      studio,
      build('Post', [...post, ...top], {
        instructions: {
          steps: [
            { ids: post.map((b) => b.id) },
            { ids: ['roof'], sub: 'a' },
            { ids: ['tip'], sub: 'a' },
            { attach: 'a', name: 'Top' },
          ],
        },
      }),
      { renderer },
    );
    const before = await camera(studio);
    await studio.press('ArrowRight');
    const first = await camera(studio);
    expect(near(before, first)).toBe(false);
    expect((await studio.diag()).stepsView).toMatchObject({ shown: 1, lowered: 2 });
    // Its front is where a piece on the plate has it.
    const spot = await studio.screen(11, 1.5, 10),
      size = studio.viewport();
    expect(Math.abs(spot.x - size.width / 2)).toBeLessThan(260);
    await expect.poll(async () => shows((await picture(studio.page)).at(spot.x, spot.y), COLOR.coral)).toBe(true);
    // The camera is set once for the sub-build, and stays where the builder turns it.
    await studio.drag({ x: 1100, y: 200 }, { x: 1000, y: 220 });
    const turned = await camera(studio);
    await studio.press('ArrowRight');
    expect(near(turned, await camera(studio))).toBe(true);
    // At the join everything is in its place again, and so is the camera.
    await studio.press('ArrowRight');
    expect((await studio.diag()).stepsView).toMatchObject({ kind: 'join', shown: 10, lowered: 0 });
    expect(near(before, await camera(studio))).toBe(true);
    // Leaving from the middle of it does the same.
    await studio.press('ArrowLeft');
    expect(near(before, await camera(studio))).toBe(false);
    await studio.press('Escape');
    expect((await studio.diag()).steps).toBeNull();
    expect(near(before, await camera(studio))).toBe(true);
    const front = await studio.screen(11, 25.5, 10);
    await expect.poll(async () => shows((await picture(studio.page)).at(front.x, front.y), COLOR.coral)).toBe(true);
  });

test('a flat camera chosen during a sub-build is kept after it', async ({ studio }) => {
  await play(studio, stair(ASIDE), { i: 1 });
  await studio.press('o');
  await studio.press('Escape');
  const d = await studio.settled();
  expect([d.camera.projection, d.view.ortho]).toEqual(['orthographic', true]);
});

test('pieces of a sub-build are picked where they are drawn, also behind a section plane', async ({ studio }) => {
  await studio.open({ project: stair(ASIDE) });
  // The plane across y cuts everything above the first course away.
  await run(studio, 'Section Plane');
  await studio.click('section:y');
  while (!(await studio.zone('section:less')).disabled) await studio.click('section:less');
  await studio.click('section:done');
  expect((await studio.diag()).view.cut).toBeGreaterThan(1);
  await studio.click('steps:open');
  await studio.press('ArrowRight');
  await studio.click('steps:edit');
  expect((await studio.diag()).stepsView.outlined).toEqual([MIDDLE]);
  await studio.clickWorld(-1, 1.5, 1);
  expect((await at(studio))[0]).toEqual([MIDDLE]);
});

test('the name is asked for in a form, from the bar and from the palette, and an empty one is taken off', async ({
  studio,
}) => {
  await play(studio, stair(ASIDE), { edit: true, i: 1 });
  await studio.click('steps:name');
  await expect(form(studio.page)).toHaveCount(1);
  await fillForm(studio.page, { name: '<b>Dach</b>' });
  await applyForm(studio.page);
  await expect.poll(async () => (await steps(studio)).at(-1)).toEqual({ attach: 'sub-1', name: '<b>Dach</b>' });
  expect((await studio.diag()).undoLabel).toBe('Rename sub-build');
  expect((await studio.diag()).steps.i).toBe(1);
  await run(studio, 'Name This Sub-build');
  await fillForm(studio.page, { name: '' });
  await applyForm(studio.page);
  await expect.poll(async () => (await steps(studio)).at(-1)).toEqual({ attach: 'sub-1' });
  // Outside the editor the words are only words.
  await studio.click('steps:edit');
  expect(zoneIds(await studio.diag())).not.toContain('steps:name');
});

test('a sub-build of everything plays, and Undo in the middle of it goes back to the steps there were', async ({
  studio,
}) => {
  await play(studio, stair(), { edit: true, i: 2 });
  const before = await camera(studio);
  for (const id of [LEFT, RIGHT, MIDDLE, CAP]) await studio.clickWorld(...ON[id], { modifiers: ['Shift'] });
  await studio.click('steps:sub');
  expect((await studio.diag()).steps).toEqual({ i: 0, n: 4 });
  expect((await studio.diag()).stepsView.kind).toBe('sub');
  await studio.press('ControlOrMeta+Z');
  expect((await studio.diag()).project).toEqual(stair());
  expect((await studio.diag()).stepsView).toMatchObject({ kind: 'step', edit: true });
  expect(near(before, await camera(studio))).toBe(true);
});

test('paper shows a sub-build on the plate, and the studio is as it was after it', async ({ studio }) => {
  await studio.page.addInitScript(() => {
    window.print = () => {};
  });
  await play(studio, stair(ASIDE));
  const before = await studio.settled();
  await studio.click('steps:print');
  const pages = await printedPages(studio.page);
  expect(pages.map((page) => page.summary)).toEqual([
    '4 pieces in 4 steps',
    null,
    'Build Roof on its own',
    'Build Roof on its own',
    'Add Roof',
  ]);
  expect(new Set(pages.slice(1).map((page) => page.pictures[0].digest)).size).toBe(4);
  await expect(printFrame(studio.page).locator('section')).toHaveCount(5);
  const after = await studio.settled();
  expect(near(before.camera, after.camera)).toBe(true);
  expect([after.steps, after.stepsView]).toEqual([before.steps, before.stepsView]);
});

test('an assistant makes, names and dissolves a sub-build with a dry run first', async ({ studio }) => {
  await listenForTools(studio.page);
  await studio.open({ project: stair() });
  const ask = (input) => call(studio, 'edit_brick_steps', input);
  const make = { op: 'sub_build', ids: [MIDDLE, CAP], name: 'Top' };
  expect(await ask({ ...make, dry_run: true })).toMatchObject({ ok: true, step: 2, steps: 4 });
  expect((await studio.diag()).project).toEqual(stair());
  expect(await ask(make)).toMatchObject({ ok: true, step: 2, steps: 4 });
  expect((await ask({ op: 'name', step: 4, name: 'Hat' })).ok).toBe(true);
  expect((await steps(studio)).at(-1)).toEqual({ attach: 'sub-1', name: 'Hat' });
  expect((await ask({ op: 'sub', step: 2, on: true, dry_run: true })).refused).toBe(
    'This step is already built on its own',
  );
  expect((await ask({ op: 'sub', step: 2 })).threw).toBe('Supply on as true or false');
  expect((await ask({ op: 'name', step: 2, name: 7 })).threw).toBe('Supply name as a text');
  expect(await ask({ op: 'sub', step: 4, on: false })).toMatchObject({ ok: true, steps: 3 });
  expect((await studio.diag()).history.undo).toBe(3);
});

test('the picture of the build has every piece in its place while a sub-build stands on the plate', async ({
  studio,
}) => {
  await studio.open({ project: stair(ASIDE) });
  const taken = () =>
    studio.page.evaluate(async () => {
      const { world } = await import('./src/studio/stage.js');
      return JSON.stringify(await world.picture({ width: 160 }));
    });
  const whole = await taken();
  await studio.click('steps:open');
  await studio.press('ArrowRight');
  expect((await studio.diag()).stepsView.lowered).toBeGreaterThan(0);
  expect((await taken()) === whole).toBe(true);
  // And the step is drawn as it was after it.
  expect((await studio.diag()).stepsView.lowered).toBeGreaterThan(0);
});
