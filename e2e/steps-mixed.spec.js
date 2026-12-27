// Sub-builds, notes, frames and kept views together: left in the middle, undone, with symmetry on, and with their pieces
// taken away.
import { expect } from './support/studio.js';
import { test, textShown } from './support/panels.js';
import { call, listenForTools } from './support/tools.js';
import { ON, run, stair } from './support/steps.js';

const [LEFT, RIGHT, MIDDLE, CAP] = ['base-left', 'base-right', 'middle', 'cap'];
const AT = { position: [-20, 14, 30], target: [0, 1, 0], projection: 'orthographic' };
const FULL = [
  { ids: [LEFT, RIGHT], note: 'Two', at: RIGHT },
  { ids: [MIDDLE], sub: 'a', note: 'Here', at: MIDDLE, camera: AT },
  { ids: [CAP], sub: 'a' },
  { attach: 'a', name: 'Post', note: 'On top', at: CAP },
];
const near = (a, b) =>
  a.projection === b.projection &&
  Math.hypot(...a.position.map((v, i) => v - b.position[i]), ...a.target.map((v, i) => v - b.target[i])) < 0.002;
const drawn = (studio) =>
  studio.page.evaluate(async () => {
    const { world } = await import('./src/studio/stage.js');
    return [world.hiddenSet.size, world.lowered.size, world.frameMeshes.length, world.overrides.size];
  });

const LEAVE = {
  Escape: async (studio) => {
    for (let i = 0; i < 3 && (await studio.diag()).steps; i++) await studio.press('Escape');
  },
  Done: (studio) => studio.click('steps:close'),
  'taking a piece away and undoing it': async (studio) => {
    await studio.press('ControlOrMeta+Z');
    await call(studio, 'edit_brick_build', { remove: [CAP] });
    await studio.press('ControlOrMeta+Z');
    if ((await studio.diag()).steps) await studio.click('steps:close');
  },
};
for (const [how, leave] of Object.entries(LEAVE))
  test(`left by ${how} from the middle of everything, the studio is as it was`, async ({ studio }) => {
    await listenForTools(studio.page);
    await studio.open({ project: stair(FULL) });
    const before = await studio.settled();
    await studio.click('steps:open');
    await studio.press('ArrowRight');
    await studio.click('steps:edit');
    // On the plate, where the sub-build is built.
    await studio.clickWorld(-1, 1.5, 1);
    const during = await studio.settled();
    expect(during.stepsView).toMatchObject({ kind: 'sub', lowered: 2, kept: true, pick: [MIDDLE], at: MIDDLE });
    expect(during.stepsView.spot).not.toBeNull();
    await leave(studio);
    const after = await studio.settled();
    expect(after.steps).toBeNull();
    expect(after.project).toEqual(before.project);
    expect(near(after.camera, before.camera)).toBe(true);
    expect(after.view).toEqual(before.view);
    expect(await drawn(studio)).toEqual([0, 0, 0, 0]);
    expect(await textShown(studio)).not.toContain('Here');
    await expect(studio.page.locator('#a11y')).toHaveText('');
  });

test('every edit is one undo step, and undo and redo in Steps go through them all', async ({ studio }) => {
  await studio.open({ project: stair() });
  await studio.click('steps:open');
  await studio.press('ArrowRight');
  await studio.click('steps:edit');
  const seen = [(await studio.diag()).project];
  const did = async (act) => {
    await act();
    const d = await studio.diag();
    expect(d.history.undo).toBe(seen.length);
    seen.push(d.project);
  };
  await did(() => studio.click('steps:sub'));
  await did(() => studio.click('steps:view'));
  await did(() => studio.click('steps:view'));
  await did(() => studio.click('steps:sub'));
  for (let i = seen.length - 2; i >= 0; i--) {
    await studio.press('ControlOrMeta+Z');
    expect((await studio.diag()).project).toEqual(seen[i]);
  }
  for (const project of seen.slice(1)) {
    await studio.press('ControlOrMeta+Shift+Z');
    expect((await studio.diag()).project).toEqual(project);
  }
  expect((await studio.diag()).steps).not.toBeNull();
});

test('with symmetry on the steps are edited as without it, and its line is not shown over them', async ({ studio }) => {
  await studio.open({ project: stair() });
  await run(studio, 'Live symmetry');
  const on = await studio.diag();
  expect(on.symmetry ?? on.sym).toBeTruthy();
  const line = () =>
    studio.page.evaluate(async () => (await import('./src/studio/stage.js')).world.symmetryLine?.visible ?? false);
  expect(await line()).toBe(true);
  await studio.click('steps:open');
  expect(await line()).toBe(false);
  await studio.press('ArrowRight');
  await studio.click('steps:edit');
  await studio.clickWorld(...ON[MIDDLE]);
  expect((await studio.diag()).stepsView.pick).toEqual([MIDDLE]);
  await studio.click('steps:sub');
  await studio.click('steps:sub');
  const d = await studio.diag();
  expect(d.pieces).toBe(4);
  expect(d.project.bricks).toEqual(stair().bricks);
});

test('pieces that a sub-build, a note and a view belong to are deleted, and undo brings all of it back', async ({
  studio,
}) => {
  await listenForTools(studio.page);
  await studio.open({ project: stair(FULL) });
  await call(studio, 'edit_brick_build', { remove: [CAP, MIDDLE] });
  await studio.click('steps:open');
  let d = await studio.diag();
  expect(d.steps.n).toBe(1);
  expect(d.stepsView).toMatchObject({ note: 'Two', at: RIGHT, lowered: 0 });
  await studio.press('Escape');
  await studio.press('ControlOrMeta+Z');
  d = await studio.diag();
  expect(d.project).toEqual(stair(FULL));
  // The piece alone that a note points at: the note stays, and points at nothing.
  await call(studio, 'edit_brick_build', { remove: [CAP] });
  await studio.click('steps:open');
  await studio.press('ArrowRight');
  await studio.press('ArrowRight');
  expect((await studio.diag()).stepsView).toMatchObject({ kind: 'join', note: 'On top', at: null, spot: null });
});

test('Cancel on a fix brings back the step with its view, its note and its sub-build, and the camera after them', async ({
  studio,
}) => {
  const view = { position: [-20, 14, 30], target: [0, 2, 0], projection: 'orthographic' },
    project = stair([
      { ids: [LEFT, RIGHT], note: 'Start here', at: LEFT, camera: view },
      { ids: [MIDDLE], sub: 'sub-1' },
      { attach: 'sub-1', name: 'Post' },
      { ids: [CAP, 'loose'] },
    ]);
  // A new list: every test has its stair from the same one.
  project.bricks = [...project.bricks, { ...project.bricks[0], id: 'loose', x: 12, y: 9, z: 12 }];
  await studio.open({ project });
  const own = await studio.settled(),
    heard = () => studio.page.locator('#a11y').textContent();
  await studio.click('steps:open');
  for (const i of [0, 1]) {
    if (i) await studio.press('ArrowRight');
    const before = await studio.settled(),
      said = await heard();
    await studio.press('ControlOrMeta+K');
    await studio.page.keyboard.type('fix what');
    await studio.page.keyboard.press('Enter');
    expect((await studio.until((d) => d.fix, 'the fix')).steps).toBeFalsy();
    await studio.press('Escape');
    await studio.until((d) => !d.fix, 'Esc to let go');
    const d = await studio.settled();
    expect(d.steps).toEqual(before.steps);
    expect(d.stepsView).toEqual(before.stepsView);
    expect(d.camera).toEqual(before.camera);
    expect(d.view).toEqual(before.view);
    expect(await heard()).toBe(said);
  }
  await studio.press('Escape');
  const d = await studio.settled();
  expect(d.camera).toEqual(own.camera);
  expect(d.view).toEqual(own.view);
});
