// A view that is kept for a step: kept and let go in the editor, gone to when the step comes, and left again for where the
// builder had the camera.
import { expect, project } from './support/studio.js';
import { PAPER, test, onPaper, printedPages, textSeen } from './support/panels.js';
import { call, listenForTools } from './support/tools.js';
import { run, stair } from './support/steps.js';

const [LEFT, RIGHT, MIDDLE, CAP] = ['base-left', 'base-right', 'middle', 'cap'];
const PLAIN = [{ ids: [LEFT, RIGHT] }, { ids: [MIDDLE] }, { ids: [CAP] }];
const AT = { position: [-20, 14, 30], target: [0, 1, 0] };
const steps = async (studio) => (await studio.diag()).project.instructions?.steps ?? null;
const camera = async (studio) => (await studio.settled()).camera;
const near = (a, b, by = 0.002) =>
  a.projection === b.projection &&
  Math.hypot(...a.position.map((v, i) => v - b.position[i]), ...a.target.map((v, i) => v - b.target[i])) < by;
const kept = (view) => ({ projection: 'perspective', ...view });
const orbit = (studio, by = 160) => studio.drag({ x: 1100, y: 200 }, { x: 1100 - by, y: 230 });
async function play(studio, project, { edit = false, ...options } = {}) {
  await studio.open({ project, ...options });
  await studio.click('steps:open');
  await studio.until((d) => d.steps, 'Steps to open');
  if (edit) await studio.click('steps:edit');
}

test('a view is kept for a step, gone to when the step comes, and left again for the builder’s own', async ({
  studio,
}) => {
  await play(studio, stair(), { edit: true });
  await orbit(studio);
  const here = await camera(studio);
  await studio.click('steps:view');
  let d = await studio.settled();
  expect(near(d.camera, here)).toBe(true);
  expect(near(kept(d.project.instructions.steps[0].camera), here)).toBe(true);
  expect(d.project.instructions.steps.slice(1)).toEqual(PLAIN.slice(1));
  expect([d.history.undo, d.undoLabel, d.stepsView.kept]).toEqual([1, 'Keep view for step 1', true]);
  expect((await textSeen(studio)).join(' ')).toContain('View kept for step 1');

  // The next step has none, and the camera is the builder's.
  await studio.press('ArrowRight');
  expect(near(await camera(studio), here)).toBe(true);
  await orbit(studio, -300);
  const mine = await camera(studio);
  await studio.press('ArrowLeft');
  // At once, and without a glide after it.
  expect(near((await studio.diag()).camera, here)).toBe(true);
  expect(near(await camera(studio), here)).toBe(true);
  await studio.press('ArrowRight');
  expect(near(await camera(studio), mine)).toBe(true);
});

test('turning away from a kept view lasts until its step comes again, and leaving Steps from it gives the builder’s camera back', async ({
  studio,
}) => {
  await play(studio, stair([{ ...PLAIN[0], camera: AT }, ...PLAIN.slice(1)]), { edit: true });
  const here = kept(AT);
  await studio.press('ArrowRight');
  await orbit(studio, -300);
  const mine = await camera(studio);
  expect(near(mine, here)).toBe(false);
  await studio.press('ArrowLeft');
  await orbit(studio, 90);
  const d = await studio.settled();
  expect([near(d.camera, here), d.stepsView.kept]).toEqual([false, false]);
  await studio.press('ArrowRight');
  await studio.press('ArrowLeft');
  expect(near(await camera(studio), here)).toBe(true);
  await studio.press('Escape');
  await studio.press('Escape');
  expect((await studio.diag()).steps).toBeNull();
  expect(near(await camera(studio), mine)).toBe(true);
});

test('the same button lets a view go, and keeps another once the camera was moved', async ({ studio }) => {
  await play(studio, stair([{ ...PLAIN[0], camera: AT }, ...PLAIN.slice(1)]), { edit: true });
  expect(near(await camera(studio), kept(AT))).toBe(true);
  await orbit(studio);
  const other = await camera(studio);
  await run(studio, "Keep or free this step's view");
  expect(near(kept((await steps(studio))[0].camera), other)).toBe(true);
  expect(near(await camera(studio), other)).toBe(true);
  await studio.click('steps:view');
  expect(await steps(studio)).toEqual(PLAIN);
  const d = await studio.settled();
  expect([d.undoLabel, d.stepsView.kept, near(d.camera, other)]).toEqual(['Free view of step 1', false, true]);
  expect((await textSeen(studio)).join(' ')).toContain('Step 1 follows your view again');
  // Undo puts it back, and the camera with it. One more, and the first is there again.
  await studio.press('ControlOrMeta+Z');
  expect(near(await camera(studio), other)).toBe(true);
  await studio.press('ControlOrMeta+Z');
  expect(near(await camera(studio), kept(AT))).toBe(true);
});

test('two steps in a row with one view each show it, also after the camera was turned between them', async ({
  studio,
}) => {
  await play(studio, stair([{ ...PLAIN[0], camera: AT }, { ...PLAIN[1], camera: AT }, PLAIN[2]]));
  await orbit(studio);
  expect(near(await camera(studio), kept(AT))).toBe(false);
  await studio.press('ArrowRight');
  expect(near(await camera(studio), kept(AT))).toBe(true);
  // An edit on the step does not take the camera out of the builder's hand.
  await studio.click('steps:edit');
  await orbit(studio);
  const turned = await camera(studio);
  await studio.press('[');
  expect((await studio.diag()).history.undo).toBe(1);
  expect(near(await camera(studio), turned)).toBe(true);
});

for (const renderer of ['webgl', 'webgpu'])
  test(`a flat view is kept as one, and the builder's own camera is as it was after it (${renderer})`, async ({
    studio,
  }) => {
    await play(studio, stair([PLAIN[0], { ...PLAIN[1], camera: { ...AT, projection: 'orthographic' } }, PLAIN[2]]), {
      renderer,
    });
    const before = await camera(studio);
    await studio.press('ArrowRight');
    let d = await studio.settled();
    expect(d.camera.projection).toBe('orthographic');
    expect(d.view.ortho).toBe(true);
    expect(near(d.camera, { ...AT, projection: 'orthographic' })).toBe(true);
    await studio.press('ArrowRight');
    d = await studio.settled();
    expect([near(d.camera, before), d.view.ortho]).toEqual([true, false]);
  });

test('a kept view of a sub-build goes before the one that would show all of it', async ({ studio }) => {
  await play(
    studio,
    stair([PLAIN[0], { ...PLAIN[1], sub: 'a' }, { ...PLAIN[2], sub: 'a', camera: AT }, { attach: 'a', name: 'Post' }]),
    { edit: true },
  );
  const before = await camera(studio);
  await studio.press('ArrowRight');
  expect(near(await camera(studio), before)).toBe(false);
  await studio.press('ArrowRight');
  expect(near(await camera(studio), kept(AT))).toBe(true);
  // Let go, the camera stays, and the join has the builder's.
  await studio.click('steps:view');
  expect(near(await camera(studio), kept(AT))).toBe(true);
  await studio.press('ArrowRight');
  expect(near(await camera(studio), before)).toBe(true);
});

test('a step with a view of its own is printed from there, and the camera stays', async ({ studio }) => {
  await studio.page.addInitScript(() => (window.print = () => {}));
  const flat = { position: [9, 1, 40], target: [9, 1, 0], projection: 'orthographic' };
  await play(studio, stair([PLAIN[0], { ...PLAIN[1], camera: flat }, PLAIN[2]]));
  const before = await camera(studio);
  await studio.press('ArrowRight');
  // Its front, straight on and well to the left. From the builder's own side it is somewhere else.
  const spot = project(flat, PAPER, onPaper(-1, 4.5, 1)),
    there = await camera(studio);
  await studio.click('steps:print');
  const pages = await printedPages(studio.page, [spot]);
  const yellow = ([r, g, b]) => r > 120 && g > 90 && b < 110 && r > b + 60;
  expect(there.projection).toBe('orthographic');
  expect(yellow(pages[2].pictures[0].colours[0])).toBe(true);
  expect(yellow(pages[3].pictures[0].colours[0])).toBe(false);
  expect(near(await camera(studio), there)).toBe(true);
  await studio.press('ArrowLeft');
  expect(near(await camera(studio), before)).toBe(true);
  expect((await studio.diag()).history.undo).toBe(0);
});

test('an assistant keeps the view it gives or the one on screen, and lets it go', async ({ studio }) => {
  await listenForTools(studio.page);
  await studio.open({ project: stair() });
  const ask = (input) => call(studio, 'edit_brick_steps', { op: 'view', ...input }),
    flat = { ...AT, projection: 'orthographic' };
  expect(await ask({ step: 1, camera: flat, dry_run: true })).toMatchObject({ ok: true, step: 1 });
  expect((await studio.diag()).project).toEqual(stair());
  expect(await ask({ step: 1, camera: flat })).toMatchObject({ ok: true });
  expect((await call(studio, 'list_brick_steps', {})).steps[0].camera).toEqual(flat);
  const here = await camera(studio);
  expect(await ask({ step: 2 })).toMatchObject({ ok: true });
  expect(near(kept((await steps(studio))[1].camera), here)).toBe(true);
  expect((await ask({ step: 2, camera: { position: [1, 2, 3] } })).threw).toBe('A view needs a position and a target');
  expect((await ask({ step: 2, camera: { ...AT, lens: 3 } })).threw).toBeTruthy();
  expect((await ask({ step: 2, camera: { ...AT, projection: 'fisheye' } })).threw).toBeTruthy();
  expect((await ask({ step: 3, camera: null })).threw).toBe('This step has no view of its own');
  for (const step of [1, 2]) expect(await ask({ step, camera: null })).toMatchObject({ ok: true });
  expect(await steps(studio)).toEqual(PLAIN);
});

const FLAT = { ...AT, projection: 'orthographic' };
test('Steps opened again from the palette, and a view that was let go, still give the builder their own camera back', async ({
  studio,
}) => {
  await play(studio, stair([PLAIN[0], { ...PLAIN[1], camera: FLAT }, PLAIN[2]]));
  const before = await studio.settled();
  const same = async () => {
    const d = await studio.settled();
    expect(near(d.camera, before.camera)).toBe(true);
    expect(d.view).toEqual(before.view);
  };
  await studio.press('ArrowRight');
  expect(near(await camera(studio), FLAT)).toBe(true);
  await run(studio, 'Step through instructions');
  expect((await studio.diag()).steps.i).toBe(0);
  await same();
  // Let go on its step, where the camera stays until the next step or the end of Steps.
  await studio.press('ArrowRight');
  await studio.click('steps:edit');
  await studio.click('steps:view');
  expect(near(await camera(studio), FLAT)).toBe(true);
  await studio.click('steps:close');
  await same();
});

test('a sub-build is seen from the side the builder is on, whichever step comes before it', async ({ studio }) => {
  await play(
    studio,
    stair([{ ...PLAIN[0], camera: FLAT }, { ...PLAIN[1], sub: 'a' }, { attach: 'a', name: 'Post' }, PLAIN[2]]),
  );
  await studio.press('ArrowRight');
  const after = await camera(studio);
  expect(after.projection).toBe('perspective');
  await studio.press('ArrowRight');
  await studio.press('ArrowLeft');
  expect(near(await camera(studio), after)).toBe(true);
});

test('the command does nothing to a view that nobody has seen yet', async ({ studio }) => {
  await studio.open({ project: stair([PLAIN[0], { ...PLAIN[1], camera: AT }, PLAIN[2]]) });
  await studio.click('tool:transform');
  await studio.clickWorld(-1, 4.5, 1);
  expect((await studio.diag()).sel).toEqual([MIDDLE]);
  await run(studio, "Keep or free this step's view");
  const d = await studio.diag();
  expect([d.steps.i, d.history.undo]).toEqual([1, 0]);
  expect(d.stepsView.view).toEqual(AT);
  expect((await textSeen(studio)).join(' ')).toContain('Go to a step');
});

test('a view that is kept while the camera still glides is the one it stays on', async ({ studio }) => {
  await play(studio, stair(), { edit: true });
  const view = await studio.zone('steps:view'),
    { mouse } = studio.page;
  await mouse.move(1100, 200);
  await mouse.down();
  await mouse.move(1000, 215);
  await mouse.move(860, 235);
  await mouse.up();
  await mouse.click(view.cx, view.cy);
  const d = await studio.settled();
  expect(near(kept(d.project.instructions.steps[0].camera), d.camera)).toBe(true);
  expect(d.stepsView.kept).toBe(true);
});

test('another plate chosen at a kept view is what the camera goes back to', async ({ studio }) => {
  await listenForTools(studio.page);
  await play(studio, stair([{ ...PLAIN[0], camera: AT }, PLAIN[1], PLAIN[2]]));
  await call(studio, 'edit_brick_build', { plate: 64 });
  const home = await camera(studio);
  if ((await studio.diag()).steps) await studio.press('Escape');
  expect(near(await camera(studio), home)).toBe(true);
});

for (const flat of [false, true])
  test(`the builder's camera comes back after a view was let go, whatever is done on that step (${flat ? 'flat' : 'perspective'})`, async ({
    studio,
  }) => {
    await studio.open({ project: stair([{ ...PLAIN[0], camera: AT }, ...PLAIN.slice(1)]) });
    if (flat) await studio.press('o');
    const mine = await camera(studio);
    expect(mine.projection).toBe(flat ? 'orthographic' : 'perspective');
    for (const act of [
      () => studio.press('e'),
      async () => {
        await studio.page.setViewportSize({ width: 1300, height: 800 });
        await studio.frames(3);
      },
    ]) {
      await studio.click('steps:open');
      await studio.click('steps:edit');
      await studio.click('steps:view');
      const freed = await camera(studio);
      await act();
      expect(near(await camera(studio), freed)).toBe(true);
      await studio.press('ArrowRight');
      expect(near(await camera(studio), mine)).toBe(true);
      await studio.click('steps:close');
      expect(near(await camera(studio), mine)).toBe(true);
      await studio.press('ControlOrMeta+Z');
    }
  });

test('a view that is kept in a narrow window stays exactly there when only the strip comes and goes', async ({
  studio,
}) => {
  // The step's pieces are partly past the side, where a view that is gone to would step back.
  await play(studio, stair(), { edit: true });
  await studio.page.setViewportSize({ width: 700, height: 900 });
  await studio.page.evaluate(async () => {
    const { world } = await import('./src/studio/stage.js');
    world.look({ position: [5, 6, 14], target: [5, 1, 0], projection: 'perspective' });
  });
  const here = await camera(studio);
  await studio.click('steps:view');
  expect(near(await camera(studio), here)).toBe(true);
  await studio.press('e');
  expect(near(await camera(studio), here)).toBe(true);
  await studio.press('e');
  expect(near(await camera(studio), here)).toBe(true);
  // Gone to from elsewhere it does step back, or this would show nothing.
  await studio.press('ArrowRight');
  await studio.drag({ x: 350, y: 150 }, { x: 250, y: 160 });
  await studio.press('ArrowLeft');
  expect(near(await camera(studio), here)).toBe(false);
});

test('another plate chosen in its dialog at a kept view is what the camera goes back to', async ({ studio }) => {
  await play(studio, stair([{ ...PLAIN[0], camera: AT }, PLAIN[1], PLAIN[2]]));
  await run(studio, 'Build plate…');
  await studio.click('plate:64');
  const home = await camera(studio);
  expect(near(home, kept(AT))).toBe(false);
  expect((await studio.diag()).steps).not.toBeNull();
  await studio.click('steps:close');
  expect(near(await camera(studio), home)).toBe(true);
});

test('Cancel on a fix over a step that let go of its view still gives the builder their own camera back', async ({
  studio,
}) => {
  const project = stair([{ ids: [LEFT, RIGHT], camera: AT }, { ids: [MIDDLE] }, { ids: [CAP, 'loose'] }]);
  project.bricks = [...project.bricks, { ...project.bricks[0], id: 'loose', x: 12, y: 9, z: 12 }];
  await studio.open({ project });
  const mine = await camera(studio);
  await studio.click('steps:open');
  await studio.click('steps:edit');
  await studio.click('steps:view');
  await run(studio, 'fix what');
  await studio.until((d) => d.fix, 'the fix');
  await studio.press('Escape');
  await studio.until((d) => !d.fix && d.steps, 'the steps again');
  await studio.press('ArrowRight');
  expect(near(await camera(studio), mine)).toBe(true);
});
