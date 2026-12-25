// Steps with an order that a builder or an assistant stored in the build: it is what Steps plays and prints, and Steps
// stays where it is while that order changes under it.
import { expect, COLOR } from './support/studio.js';
import { piece, build } from './support/phone.js';
import { call, listenForTools } from './support/tools.js';
import { test, textShown, printedPages } from './support/panels.js';

const BRICKS = [
  piece('base-left', 'b22', -2, 0, -1, COLOR.coral),
  piece('base-right', 'b22', 0, 0, -1, COLOR.coral),
  piece('middle', 'b22', -2, 3, -1, COLOR.sunflower),
  piece('cap', 'p22', -2, 6, -1, COLOR.leaf),
];
const stair = (steps) => build('Stair', BRICKS, steps && { instructions: { steps } });
// The automatic order of the stair is the two bases, the middle and the cap.
const OWN = [{ ids: ['base-right'] }, { ids: ['base-left', 'middle'], note: 'Mind the gap' }, { ids: ['cap'] }];
const ROOF = [
  { ids: ['base-left', 'base-right'] },
  { ids: ['middle'], sub: 'roof' },
  { ids: ['cap'], sub: 'roof' },
  { attach: 'roof', name: 'Roof' },
];

async function open(studio, project) {
  await listenForTools(studio.page);
  await studio.open({ project });
  await studio.click('steps:open');
  return studio.until((d) => d.steps, 'Steps to open');
}
const edit = async (studio, input) => expect(await call(studio, 'edit_brick_steps', input)).toMatchObject({ ok: true });
const now = async (studio) => {
  const { steps, stepsView } = await studio.diag();
  return [steps?.i, steps?.n, stepsView?.ids];
};

test('Steps plays the order a build has stored, also after a reload', async ({ studio }) => {
  const d = await open(studio, stair(OWN));
  expect(d.steps).toEqual({ i: 0, n: 3 });
  for (let visit = 0; visit < 2; visit++) {
    for (const [i, ids, shown] of [
      [0, ['base-right'], 1],
      [1, ['base-left', 'middle'], 3],
      [2, ['cap'], 4],
    ]) {
      const { steps, stepsView, hiddenBySteps } = await studio.diag();
      expect(steps).toEqual({ i, n: 3 });
      expect(stepsView).toMatchObject({ ids, shown, kind: 'step', auto: false });
      expect(hiddenBySteps).toBe(4 - shown);
      expect(await textShown(studio)).toContain(`Step ${i + 1} of 3`);
      await studio.press('ArrowRight');
    }
    if (visit) break;
    await studio.reload();
    await studio.click('steps:open');
    await studio.until((d) => d.steps, 'Steps to open again');
  }
  expect((await studio.diag()).project).toEqual(stair(OWN));
});

test('a piece placed after the order was stored comes last, in a step that is worked out', async ({ studio }) => {
  await studio.open({ project: stair(OWN) });
  await studio.clickWorld(8, 0, 8);
  await studio.until((d) => d.pieces === 5, 'a brick to be placed');
  await studio.click('steps:open');
  for (let i = 0; i < 4; i++) await studio.press('ArrowRight');
  const { steps, stepsView } = await studio.diag();
  expect(steps).toEqual({ i: 3, n: 4 });
  expect(stepsView).toMatchObject({ auto: true, shown: 5 });
});

test('a sub-build is drawn by itself while it is built, and its join brings it to the build', async ({ studio }) => {
  await open(studio, stair(ROOF));
  for (const [kind, name, shown, words] of [
    ['step', null, 2, '2 pieces'],
    ['sub', 'Roof', 1, 'Roof'],
    ['sub', 'Roof', 2, 'Roof'],
    ['join', 'Roof', 4, 'Add Roof'],
  ]) {
    expect((await studio.diag()).stepsView).toMatchObject({ kind, name, shown });
    expect(await textShown(studio)).toContain(words);
    await studio.press('ArrowRight');
  }
});

test('Print follows the stored order and says where a sub-build is added', async ({ studio, page }) => {
  await page.addInitScript(() => (window.print = () => {}));
  await open(studio, stair(ROOF));
  await studio.click('steps:print');
  const pages = await printedPages(page);
  expect(pages.map(({ heading, summary, parts }) => [heading, summary, parts])).toEqual([
    ['Stair', '4 pieces in 4 steps', ['2 × Brick 2 × 2, Coral', '1 × Brick 2 × 2, Sunflower', '1 × Plate 2 × 2, Leaf']],
    ['Step 1 of 4', null, ['2 × Brick 2 × 2, Coral']],
    ['Step 2 of 4', 'Build Roof on its own', ['1 × Brick 2 × 2, Sunflower']],
    ['Step 3 of 4', 'Build Roof on its own', ['1 × Plate 2 × 2, Leaf']],
    ['Step 4 of 4', 'Add Roof', []],
  ]);
});

test('Steps stays open and with the same pieces while an assistant changes the order, and through undo', async ({
  studio,
}) => {
  await open(studio, stair());
  await studio.press('ArrowRight');
  expect(await now(studio)).toEqual([1, 3, ['middle']]);
  await edit(studio, { op: 'split', ids: ['base-right'], before: 1 });
  expect(await now(studio)).toEqual([2, 4, ['middle']]);
  await studio.press('ControlOrMeta+Z');
  expect(await now(studio)).toEqual([1, 3, ['middle']]);
  await studio.press('ControlOrMeta+Shift+Z');
  expect(await now(studio)).toEqual([2, 4, ['middle']]);
  await studio.click('undo');
  expect(await now(studio)).toEqual([1, 3, ['middle']]);
  expect((await studio.diag()).project).toEqual(stair());
});

test('undoing a split on the last step holds to the end of the shorter list, and redo works from there', async ({
  studio,
}) => {
  await open(studio, stair([{ ids: ['base-left', 'base-right'] }, { ids: ['middle', 'cap'] }]));
  await edit(studio, { op: 'split', ids: ['cap'], before: 3 });
  await studio.press('ArrowRight');
  await studio.press('ArrowRight');
  expect(await now(studio)).toEqual([2, 3, ['cap']]);
  await studio.press('ControlOrMeta+Z');
  expect(await now(studio)).toEqual([1, 2, ['middle', 'cap']]);
  await studio.press('ControlOrMeta+Shift+Z');
  expect((await now(studio)).slice(1, 2)).toEqual([3]);
  // The bar is still drawn, frame after frame.
  const { frames } = await studio.diag();
  await studio.press('ArrowLeft');
  expect((await studio.diag()).frames).toBeGreaterThan(frames);
});

test('the order is worked out while Steps is open or an assistant asks, and not when a piece is placed', async ({
  studio,
}) => {
  await listenForTools(studio.page);
  await studio.open({ project: stair(OWN) });
  const count = async () => (await studio.diag()).stepsWorked;
  const before = await count();
  for (const [x, z] of [
    [8, 8],
    [-8, 8],
    [8, -8],
  ])
    await studio.clickWorld(x, 0, z);
  await studio.until((d) => d.pieces === 7, 'three bricks to be placed');
  await studio.press('ControlOrMeta+Z');
  await studio.press('w');
  await studio.clickWorld(-1, 7, 0);
  await studio.press('ArrowRight');
  await studio.press('Delete');
  expect(await count()).toBe(before);
  await studio.click('steps:open');
  await studio.until((d) => d.steps, 'Steps to open');
  expect(await count()).toBe(before + 1);
  // Playing works out nothing.
  await studio.press('ArrowRight');
  await studio.press('ArrowRight');
  expect(await count()).toBe(before + 1);
  await studio.press('Escape');
  await studio.press('ControlOrMeta+Z');
  expect(await count()).toBe(before + 1);
});
