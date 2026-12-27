// What happens to sub-builds, notes and views when their pieces fall, are replaced, copied, grouped or made by a pattern,
// and when the build is sent as a link.
import { expect } from './support/studio.js';
import { test, textSeen } from './support/panels.js';
import { call, listenForTools } from './support/tools.js';
import { ON, run, stair } from './support/steps.js';
import { clipboard, heldBy } from './support/links.js';

const [LEFT, RIGHT, MIDDLE, CAP] = ['base-left', 'base-right', 'middle', 'cap'];
const VIEW = { position: [-20, 14, 30], target: [0, 1, 0] };
const FULL = [
  { ids: [LEFT, RIGHT], note: 'Two', at: RIGHT },
  { ids: [MIDDLE], sub: 'a', note: 'Here', at: MIDDLE, camera: VIEW },
  { ids: [CAP], sub: 'a' },
  { attach: 'a', name: 'Post', note: 'On top', at: CAP },
];
// Plays the steps from the first to the last and gives what each showed. Every piece comes once, and what a sub-build is
// made of comes before it joins. Each piece of a step has its frame.
async function played(studio) {
  await studio.click('steps:open');
  const { steps, project } = await studio.diag(),
    seen = [];
  for (let i = 0; i < steps.n; i++) {
    if (i) await studio.press('ArrowRight');
    const { stepsView } = await studio.settled();
    seen.push(stepsView);
    if (stepsView.kind !== 'join') expect(stepsView.framed.step).toBe(stepsView.ids.length);
    else expect(stepsView.framed.join).toBe(1);
  }
  await studio.click('steps:close');
  const placed = seen.filter((s) => s.kind !== 'join').flatMap((s) => s.ids);
  expect(placed.toSorted()).toEqual(project.bricks.map((b) => b.id).toSorted());
  expect(seen.at(-1).shown).toBe(project.bricks.length);
  return seen;
}
const brick = (d, id) => d.project.bricks.find((b) => b.id === id);
async function open(studio, settings = null) {
  await listenForTools(studio.page);
  await studio.open({ project: stair(FULL), settings });
}
async function select(studio, id) {
  await studio.click('tool:transform');
  await studio.clickWorld(...ON[id]);
  expect((await studio.diag()).sel).toEqual([id]);
}

test('a piece of a sub-build that falls stays in it, with its note, and one undo puts all of it back', async ({
  studio,
}) => {
  await open(studio, { gravity: true });
  await select(studio, MIDDLE);
  await studio.press('Delete');
  const d = await studio.diag();
  expect(brick(d, CAP).y).toBe(3);
  const seen = await played(studio);
  expect(seen.map((s) => s.kind)).toEqual(['step', 'sub', 'join']);
  // It is built on the plate, and joins where it fell to.
  expect(seen[1].lowered).toBe(1);
  expect(seen[2]).toMatchObject({ note: 'On top', at: CAP });
  await studio.press('ControlOrMeta+Z');
  expect((await studio.diag()).project).toEqual(stair(FULL));
});

test('a piece that is replaced or painted keeps its step, its note and its view', async ({ studio }) => {
  await open(studio);
  await select(studio, MIDDLE);
  await run(studio, 'Replace Selection with the Part in Hand');
  await run(studio, 'Paint Selection with the Colour in Hand');
  const d = await studio.diag();
  expect(brick(d, MIDDLE).part).toBe('b24');
  expect(d.project.instructions.steps).toEqual(FULL);
  const seen = await played(studio);
  expect(seen[1]).toMatchObject({ kind: 'sub', ids: [MIDDLE], note: 'Here', at: MIDDLE, kept: true });
});

test('a copy of a sub-build comes after the steps there are and takes no note with it', async ({ studio }) => {
  await open(studio);
  await call(studio, 'edit_brick_build', {
    add: [MIDDLE, CAP]
      .map((id) => ({ ...stair().bricks.find((b) => b.id === id), id: undefined, x: 8 }))
      .map(({ id, ...b }) => b),
  });
  let d = await studio.diag();
  expect(d.pieces).toBe(6);
  let seen = await played(studio);
  expect(seen.slice(0, 4).map((s) => s.kind)).toEqual(['step', 'sub', 'sub', 'join']);
  expect(seen.slice(4).every((s) => s.kind === 'step' && !s.note)).toBe(true);
  await studio.press('ControlOrMeta+Z');
  // By hand, as Copy does it.
  await studio.click('tool:transform');
  await studio.press('ControlOrMeta+A');
  await studio.press('ControlOrMeta+D');
  d = await studio.diag();
  if (d.pieces === 4) {
    await studio.press('Enter');
    d = await studio.diag();
  }
  expect(d.pieces).toBe(8);
  expect(d.project.instructions.steps.slice(0, 4)).toEqual(FULL);
  seen = await played(studio);
  expect(seen.filter((s) => s.note).length).toBe(3);
});

test('a group is no part of the steps: made and taken apart, they stay as they were', async ({ studio }) => {
  await open(studio);
  await studio.click('tool:transform');
  await studio.press('ControlOrMeta+A');
  await studio.press('ControlOrMeta+G');
  let d = await studio.diag();
  expect(d.project.assemblies).toHaveLength(1);
  expect(d.project.instructions.steps).toEqual(FULL);
  await played(studio);
  await studio.click('tool:transform');
  await studio.clickWorld(...ON[MIDDLE]);
  await studio.press('ControlOrMeta+Shift+G');
  d = await studio.diag();
  expect(d.project.assemblies ?? []).toEqual([]);
  expect(d.project.instructions.steps).toEqual(FULL);
});

test('copies of a pattern in a sub-build keep their step and their note when the pattern is dissolved', async ({
  studio,
}) => {
  await open(studio);
  expect(
    await call(studio, 'edit_brick_build', {
      patterns: [{ name: 'Row', kind: 'linear', sources: [CAP], count: 3, x: 4, y: 0, z: 0 }],
    }),
  ).toMatchObject({ ok: true });
  let d = await studio.diag();
  const copies = d.project.bricks.map((b) => b.id).filter((id) => id.includes('/')),
    [{ id }] = d.project.features;
  expect(copies).toHaveLength(2);
  expect(await call(studio, 'edit_brick_steps', { op: 'sub_build', ids: copies, name: 'Copies' })).toMatchObject({
    ok: true,
  });
  d = await studio.diag();
  const at = d.project.instructions.steps.findIndex((s) => s.ids?.includes(copies[0]));
  await call(studio, 'edit_brick_steps', { op: 'note', step: at + 1, text: 'Copied', piece: copies[0] });
  await played(studio);
  expect(await call(studio, 'edit_brick_build', { patterns: [{ id, dissolve: true }] })).toMatchObject({ ok: true });
  d = await studio.diag();
  expect(d.project.features ?? []).toEqual([]);
  expect(d.pieces).toBe(6);
  const seen = await played(studio),
    step = seen.find((s) => s.note === 'Copied');
  expect(step).toMatchObject({ kind: 'sub', name: 'Copies' });
  expect(step.ids).toContain(step.at);
  expect(seen.slice(0, 4).map((s) => s.kind)).toEqual(['step', 'sub', 'sub', 'join']);
});

test.describe('as a link', () => {
  test.use({ permissions: ['clipboard-read', 'clipboard-write'] });
  test('a link holds sub-builds, notes and views, and whoever opens it plays them', async ({ studio, page }) => {
    await open(studio);
    await run(studio, 'Share a link');
    await expect.poll(async () => (await textSeen(studio)).join(' ')).toContain('Link copied');
    const link = await clipboard(page);
    expect(await heldBy(link)).toEqual(stair(FULL));
    await page.evaluate(() => localStorage.clear());
    await page.goto(`./?renderer=webgl${new URL(link).hash}`);
    await studio.until((d) => d.project?.instructions?.steps.length === 4, 'the build of the link');
    const d = await studio.diag();
    expect(d.project.instructions.steps.map((s) => s.note)).toEqual(['Two', 'Here', undefined, 'On top']);
    const seen = await played(studio);
    expect(seen.map((s) => s.kind)).toEqual(['step', 'sub', 'sub', 'join']);
    expect(seen[1].view).toEqual(VIEW);
    expect(seen.every((s) => !s.note || s.at)).toBe(true);
  });
});
