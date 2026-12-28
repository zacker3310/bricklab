// Editing the instruction steps on the desktop: pick pieces, move them, split and join steps, move a step, go back to
// the automatic order. Every edit is one undo step, and Steps stays open and in place.
import { expect } from './support/studio.js';
import { test, palette, printFrame, textShown, zoneIds } from './support/panels.js';
import { recordText, says } from './support/files.js';
import { call, listenForTools } from './support/tools.js';
import { ON, at, expectFits, run, stair, stored } from './support/steps.js';

const STRIP = ['edit', 'shift:-1', 'shift:1', 'split', 'join', 'sub', 'note', 'view', 'auto', 'cards'].map(
  (id) => `steps:${id}`,
);
const [LEFT, RIGHT, MIDDLE, CAP] = ['base-left', 'base-right', 'middle', 'cap'];
const pick = (studio, id, options) => studio.clickWorld(...ON[id], options);
const adding = async (studio, act) => {
  await studio.page.keyboard.down('Shift');
  await act();
  await studio.page.keyboard.up('Shift');
};
async function edit(studio, steps, i = 0) {
  await studio.open({ project: stair(steps) });
  await studio.click('steps:open');
  await studio.until((d) => d.steps, 'Steps to open');
  for (let k = 0; k < i; k++) await studio.press('ArrowRight');
  await studio.click('steps:edit');
  expect((await studio.diag()).stepsView.edit).toBe(true);
}

test('Edit opens the strip and closes it again, and playing goes on as before', async ({ studio }) => {
  await studio.open({ project: stair() });
  await studio.click('steps:open');
  expect(zoneIds(await studio.diag())).toEqual(expect.arrayContaining(['steps:edit']));
  expect(zoneIds(await studio.diag())).not.toContain('steps:split');
  await studio.press('e');
  const d = await studio.diag();
  expect(d.stepsView.edit).toBe(true);
  expect(zoneIds(d)).toEqual(
    expect.arrayContaining([...STRIP, 'steps:prev', 'steps:next', 'steps:close', 'steps:print']),
  );
  const off = d.zones.filter((zone) => STRIP.includes(zone.id) && zone.disabled).map((zone) => zone.id);
  expect(off).toEqual(['steps:shift:-1', 'steps:split', 'steps:join', 'steps:auto', 'steps:cards']);
  await studio.press('ArrowRight');
  expect(await at(studio)).toEqual([[], 1, 3]);
  await studio.click('steps:edit');
  expect((await studio.diag()).stepsView.edit).toBe(false);
  expect(d.history).toEqual({ undo: 0, redo: 0 });
  expect((await studio.diag()).project).toEqual(stair());
});

test('a picked piece goes to the next step with ], and Undo takes it back with Steps open', async ({ studio }) => {
  await edit(studio);
  await pick(studio, RIGHT);
  expect(await at(studio)).toEqual([[RIGHT], 0, 3]);
  expect(await textShown(studio)).toContain('1 picked');
  await studio.press(']');
  expect(await stored(studio)).toEqual([[LEFT], [MIDDLE, RIGHT], [CAP]]);
  expect(await at(studio)).toEqual([[RIGHT], 1, 3]);
  let d = await studio.diag();
  expect([d.undoLabel, d.history.undo]).toEqual(['Move 1 piece later', 1]);
  expect(d.project.bricks).toEqual(stair().bricks);

  await studio.press('ControlOrMeta+Z');
  d = await studio.diag();
  expect(d.project).toEqual(stair());
  expect(d.stepsView.edit).toBe(true);
  expect(await at(studio)).toEqual([[RIGHT], 1, 3]);
  await studio.press('ControlOrMeta+Shift+Z');
  expect(await stored(studio)).toEqual([[LEFT], [MIDDLE, RIGHT], [CAP]]);
});

test('Shift adds pieces, a plain click picks one alone, and a click on the plate lets go', async ({ studio }) => {
  await edit(studio);
  await pick(studio, RIGHT);
  await adding(studio, () => pick(studio, LEFT));
  expect(await at(studio)).toEqual([[RIGHT, LEFT], 0, 3]);
  await adding(studio, () => pick(studio, RIGHT));
  expect(await at(studio)).toEqual([[LEFT], 0, 3]);
  await pick(studio, RIGHT);
  expect(await at(studio)).toEqual([[RIGHT], 0, 3]);
  await studio.clickWorld(8, 0, -8);
  expect(await at(studio)).toEqual([[], 0, 3]);
  // Nothing was placed on the plate.
  expect((await studio.diag()).pieces).toBe(4);
});

test('a click on a piece of an earlier step goes there, and Shift picks it from where you are', async ({ studio }) => {
  await edit(studio, null, 2);
  await adding(studio, () => pick(studio, RIGHT));
  await adding(studio, () => pick(studio, CAP));
  expect(await at(studio)).toEqual([[RIGHT, CAP], 2, 3]);
  await pick(studio, MIDDLE);
  expect(await at(studio)).toEqual([[MIDDLE], 1, 3]);
});

test('a press on a piece that Steps has not come to picks nothing', async ({ studio }) => {
  await edit(studio);
  await pick(studio, CAP);
  expect((await studio.diag()).stepsView.pick).not.toContain(CAP);
});

test('New step, Join and moving a step are one undo step each', async ({ studio }) => {
  await edit(studio);
  await pick(studio, RIGHT);
  await studio.click('steps:split');
  expect(await stored(studio)).toEqual([[LEFT], [RIGHT], [MIDDLE], [CAP]]);
  expect(await at(studio)).toEqual([[RIGHT], 1, 4]);
  expect((await studio.diag()).undoLabel).toBe('New step 2');

  await studio.press('Escape');
  await studio.click('steps:shift:-1');
  expect(await stored(studio)).toEqual([[RIGHT], [LEFT], [MIDDLE], [CAP]]);
  expect(await at(studio)).toEqual([[], 0, 4]);
  expect((await studio.diag()).undoLabel).toBe('Move step 2 earlier');

  await studio.press('ArrowRight');
  await studio.click('steps:join');
  expect(await stored(studio)).toEqual([[RIGHT, LEFT], [MIDDLE], [CAP]]);
  expect(await at(studio)).toEqual([[], 0, 3]);
  expect((await studio.diag()).history.undo).toBe(3);
  for (let k = 0; k < 3; k++) await studio.press('ControlOrMeta+Z');
  const d = await studio.diag();
  expect(d.project).toEqual(stair());
  expect(d.stepsView.edit).toBe(true);
});

test('Enter twice on Earlier does it twice, though the cards on the bar change', async ({ studio }) => {
  await edit(studio, [{ ids: [LEFT] }, { ids: [RIGHT] }, { ids: [MIDDLE, CAP] }], 2);
  for (let i = 0; i < 90 && (await studio.diag()).focus !== 'steps:shift:-1'; i++) await studio.press('Tab');
  await studio.press('Enter');
  await studio.press('Enter');
  expect(await stored(studio)).toEqual([[MIDDLE, CAP], [LEFT], [RIGHT]]);
  expect((await studio.diag()).focus).toBe('steps:shift:-1');
});

test('the cards pick pieces from the keyboard, one of a kind with each press', async ({ studio }) => {
  await edit(studio);
  for (let i = 0; i < 90 && (await studio.diag()).focus !== 'steps:card:0'; i++) await studio.press('Tab');
  for (const [picked, words] of [
    [[LEFT], '1 of 2'],
    [[LEFT, RIGHT], '2 of 2'],
    [[], '× 2'],
  ]) {
    await studio.press('Enter');
    expect((await at(studio))[0]).toEqual(picked);
    expect(await textShown(studio)).toContain(words);
  }
});

test('Esc lets go of the pieces, then of the editor, then of Steps', async ({ studio }) => {
  await edit(studio);
  await pick(studio, RIGHT);
  await studio.press('Escape');
  expect((await studio.diag()).stepsView).toMatchObject({ edit: true, pick: [] });
  await studio.press('Escape');
  expect((await studio.diag()).stepsView).toMatchObject({ edit: false });
  await studio.press('Escape');
  expect((await studio.diag()).stepsView).toBeNull();
});

test('the editor starts with what the Move tool had selected, at the step that places it', async ({ studio }) => {
  await studio.open({ project: stair() });
  await studio.click('tool:transform');
  await pick(studio, CAP);
  expect((await studio.diag()).sel).toEqual([CAP]);
  // Opened by Edit itself. Pressed inside Steps it stays on the step that is open: second-look-files.spec.js.
  await studio.press('ControlOrMeta+k');
  await studio.page.keyboard.type('Edit Instruction Steps');
  await studio.press('Enter');
  expect(await at(studio)).toEqual([[CAP], 2, 3]);
  // Only the first time: whoever let go of it means to pick something else.
  await studio.press('Escape');
  await studio.press('e');
  await studio.press('e');
  expect(await at(studio)).toEqual([[], 2, 3]);
});

test('the editor stays open when an edit of the pieces is undone under it', async ({ studio }) => {
  await studio.open({ project: stair() });
  await studio.clickWorld(8, 0, 8);
  await studio.until((d) => d.pieces === 5, 'a brick to be placed');
  await studio.click('steps:open');
  await studio.click('steps:edit');
  await studio.press('ArrowRight');
  const { steps } = await studio.diag();
  await studio.press('ControlOrMeta+Z');
  const d = await studio.diag();
  expect(d.pieces).toBe(4);
  expect(d.stepsView.edit).toBe(true);
  expect(d.steps.i).toBeLessThanOrEqual(steps.i);
  await studio.press('ArrowRight');
  await studio.press('ArrowRight');
  expect((await studio.diag()).steps).toEqual({ i: 2, n: 3 });
});

test('Auto goes back to the automatic order at once when there is only an order to lose', async ({ studio }) => {
  await edit(studio, [{ ids: [RIGHT] }, { ids: [LEFT] }, { ids: [MIDDLE, CAP] }], 1);
  await studio.click('steps:auto');
  let d = await studio.diag();
  expect(d.project).toEqual(stair());
  expect(d.stepsView.edit).toBe(true);
  expect(d.undoLabel).toBe('Automatic steps');
  await studio.click('undo');
  expect(await stored(studio)).toEqual([[RIGHT], [LEFT], [MIDDLE, CAP]]);
});

test('Auto says what goes with the order and waits for a yes', async ({ studio, page }) => {
  const own = [
    { ids: [RIGHT], note: 'First' },
    { ids: [LEFT], sub: 'w', note: 'Second' },
    { attach: 'w', name: 'Wing' },
    { ids: [MIDDLE, CAP] },
  ];
  await edit(studio, own);
  await studio.click('steps:auto');
  const dialog = page.locator('dialog.bl-dialog');
  await expect(dialog).toContainText('2 notes and 1 sub-build');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  expect((await studio.diag()).project).toEqual(stair(own));
  expect((await studio.diag()).history.undo).toBe(0);

  await studio.click('steps:auto');
  await dialog.locator('button.bl-primary').click();
  await expect(dialog).toHaveCount(0);
  expect((await studio.diag()).project).toEqual(stair());
  await studio.press('ControlOrMeta+Z');
  expect((await studio.diag()).project).toEqual(stair(own));
});

test('a piece that nothing holds yet is said, and not refused', async ({ studio }) => {
  await edit(studio, [{ ids: [LEFT, RIGHT] }, { ids: [CAP] }, { ids: [MIDDLE] }]);
  const words = 'Nothing holds 1 piece here yet';
  expect(await textShown(studio)).not.toContain(words);
  await studio.press('ArrowRight');
  expect(await textShown(studio)).toContain(words);
  await studio.press(']');
  expect(await textShown(studio)).not.toContain(words);
});

test('the palette edits the steps too, and opens the editor first', async ({ studio, page }) => {
  await studio.open({ project: stair() });
  await run(studio, 'Edit Instruction Steps');
  expect((await studio.diag()).stepsView.edit).toBe(true);
  await run(studio, 'Move This Step or What Is Picked Later');
  expect(await stored(studio)).toEqual([[MIDDLE], [LEFT, RIGHT], [CAP]]);
  await run(studio, 'Join This Step with the One Before');
  expect(await stored(studio)).toEqual([[MIDDLE, LEFT, RIGHT], [CAP]]);
  await pick(studio, RIGHT);
  await run(studio, 'Put Picked Pieces in a New Step');
  expect(await stored(studio)).toEqual([[MIDDLE, LEFT], [RIGHT], [CAP]]);

  await run(studio, 'Move Picked Pieces to a Step');
  const dialog = page.locator('dialog.bl-dialog');
  await dialog.locator('input').fill('9');
  await page.keyboard.press('Enter');
  await expect(dialog.locator('[role=alert]')).toHaveText('There is no step 9');
  await dialog.locator('input').fill('3');
  await page.keyboard.press('Enter');
  await expect(dialog).toHaveCount(0);
  expect(await stored(studio)).toEqual([
    [MIDDLE, LEFT],
    [CAP, RIGHT],
  ]);
  await run(studio, 'Reset Steps to the Automatic Order');
  expect((await studio.diag()).project).toEqual(stair());
  await expect(palette(page)).toHaveCount(0);
});

test('from outside Steps a command about a step only opens the editor', async ({ studio }) => {
  await studio.open({ project: stair() });
  await run(studio, 'Move This Step or What Is Picked Later');
  const d = await studio.diag();
  expect(d.stepsView.edit).toBe(true);
  expect(d.history.undo).toBe(0);
  expect(d.toast).toMatch(/Go to a step/);
});

test('an edit of the assistant while the editor is open is not taken back by the next one', async ({ studio }) => {
  await listenForTools(studio.page);
  await edit(studio);
  await call(studio, 'edit_brick_steps', { op: 'split', ids: [CAP], before: 1 });
  expect(await at(studio)).toEqual([[], 1, 3]);
  await pick(studio, RIGHT);
  await studio.press(']');
  expect(await stored(studio)).toEqual([[CAP], [LEFT], [MIDDLE, RIGHT]]);
});

test('steps from a newer studio cannot be edited, and the words say so', async ({ studio }) => {
  await studio.open({ project: { ...stair(), instructions: 'by hand' } });
  await studio.click('steps:open');
  await studio.click('steps:edit');
  const d = await studio.diag();
  expect(d.stepsView.edit).toBe(false);
  expect(d.toast).toBeTruthy();
  expect(d.project.instructions).toBe('by hand');
});

test('presses in a row that go the same way are one undo step, and the other way another', async ({ studio }) => {
  await edit(studio, [{ ids: [LEFT] }, { ids: [RIGHT] }, { ids: [MIDDLE] }, { ids: [CAP] }]);
  for (let k = 0; k < 3; k++) await studio.page.keyboard.press(']');
  await studio.frames();
  expect(await stored(studio)).toEqual([[RIGHT], [MIDDLE], [CAP], [LEFT]]);
  let d = await studio.diag();
  expect([d.history.undo, d.undoLabel]).toEqual([1, 'Move step 1 later']);
  await studio.press('[');
  d = await studio.diag();
  expect([d.history.undo, d.undoLabel]).toEqual([2, 'Move step 4 earlier']);
  // At the end there is nowhere to go, and nothing is recorded for it.
  await studio.press(']');
  await studio.press(']');
  expect((await studio.diag()).history.undo).toBe(3);
  expect((await studio.diag()).toast).toBe('This is the last step already');
});

test('a step lets go of the picked pieces that it does not show, and going on does not pick them again', async ({
  studio,
}) => {
  await edit(studio, null, 2);
  await adding(studio, () => pick(studio, RIGHT));
  await adding(studio, () => pick(studio, CAP));
  expect((await studio.diag()).stepsView.outlined).toEqual([RIGHT, CAP]);
  await studio.press('ArrowLeft');
  expect((await studio.diag()).stepsView).toMatchObject({ pick: [RIGHT], outlined: [RIGHT] });
  await studio.press('ArrowRight');
  expect((await studio.diag()).stepsView).toMatchObject({ pick: [RIGHT], outlined: [RIGHT] });
});

test('Undo and Redo leave nothing picked that the step they come to does not show', async ({ studio }) => {
  const four = [LEFT, RIGHT, MIDDLE, CAP].map((id) => ({ ids: [id] }));
  await edit(studio, four, 3);
  await adding(studio, () => pick(studio, MIDDLE));
  await adding(studio, () => pick(studio, CAP));
  await studio.press('[');
  expect(await stored(studio)).toEqual([[LEFT], [RIGHT, MIDDLE, CAP]]);
  // The pieces that were moved stay picked, wherever they went.
  expect(await at(studio)).toEqual([[MIDDLE, CAP], 1, 2]);
  const drawn = async () => {
    const [picked, i] = await at(studio);
    const shown = (await stored(studio)).slice(0, i + 1).flat();
    expect(picked.filter((id) => !shown.includes(id))).toEqual([]);
  };
  await studio.press('ControlOrMeta+Z');
  expect(await stored(studio)).toEqual([[LEFT], [RIGHT], [MIDDLE], [CAP]]);
  await drawn();
  await studio.press('ControlOrMeta+Shift+Z');
  await drawn();
});

test('another build on the plate, or none, closes the editor', async ({ studio }) => {
  await listenForTools(studio.page);
  await edit(studio);
  await pick(studio, RIGHT);
  await call(studio, 'edit_brick_build', { remove: [LEFT, RIGHT, MIDDLE, CAP] });
  expect((await studio.diag()).pieces).toBe(0);
  expect((await studio.diag()).stepsView).toBeNull();
  await studio.press('ControlOrMeta+Z');
  await studio.press('e');
  expect((await studio.diag()).stepsView).toBeNull();
});

test('a piece deleted by the assistant leaves the picks and the editor stays', async ({ studio }) => {
  await listenForTools(studio.page);
  await edit(studio);
  await pick(studio, RIGHT);
  await adding(studio, () => pick(studio, LEFT));
  await call(studio, 'edit_brick_build', { remove: [RIGHT] });
  expect(await at(studio)).toEqual([[LEFT], 0, 3]);
  expect((await studio.diag()).stepsView.edit).toBe(true);
});

test('a drag that moves the camera while the steps are edited picks nothing', async ({ studio, page }) => {
  await edit(studio);
  const from = await studio.worldPoint(...ON[RIGHT]);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 90, from.y + 30, { steps: 5 });
  await page.mouse.up();
  expect((await at(studio))[0]).toEqual([]);
});

test('Print from the editor prints every step and comes back to the picked pieces', async ({ studio, page }) => {
  await page.addInitScript(() => (window.print = () => {}));
  await edit(studio, null, 1);
  await pick(studio, MIDDLE);
  await studio.click('steps:print');
  await expect(page.locator('iframe[title="Printable Instructions"]')).toHaveCount(1);
  expect(await at(studio)).toEqual([[MIDDLE], 1, 3]);
});

test('in a narrow window the strip keeps off the catalog and its buttons stay wide enough', async ({
  studio,
  page,
}) => {
  await edit(studio);
  for (const width of [1100, 820, 760]) {
    await page.setViewportSize({ width, height: 700 });
    await studio.frames(2);
    await expectFits(studio, 'the strip', STRIP);
    const zones = (await studio.diag()).zones.filter((zone) => STRIP.includes(zone.id));
    expect(Math.min(...zones.map((zone) => zone.x)), `${width} wide`).toBeGreaterThan(256);
  }
});

test('where a sub-build joins, a click finds the step of any piece, and no edit splits it from its join', async ({
  studio,
}) => {
  const own = [{ ids: [LEFT, RIGHT] }, { ids: [MIDDLE], sub: 'w' }, { ids: [CAP], sub: 'w' }, { attach: 'w' }];
  await edit(studio, own, 3);
  expect((await studio.diag()).stepsView.kind).toBe('join');
  await studio.press('[');
  expect((await studio.diag()).toast).toBe('A sub-build has to be finished before it joins the build');
  await studio.click('steps:join');
  expect((await studio.diag()).toast).toBe('A sub-build joins the build in this step. It cannot be joined to another.');
  expect((await studio.diag()).history.undo).toBe(0);
  await pick(studio, CAP);
  expect(await at(studio)).toEqual([[CAP], 2, 4]);
  // The cap is all of its step, which goes before the other step of the roof. The join stays last.
  await studio.press('[');
  expect(await stored(studio)).toEqual([[LEFT, RIGHT], [CAP], [MIDDLE], '+w']);
});

// --- What the review of 25 December found ---

test('Rotate and the commands for a selection leave Steps, because what they change is not what is picked', async ({
  studio,
}) => {
  await studio.open({ project: stair() });
  await studio.press('w');
  await studio.clickWorld(...ON[CAP]);
  expect((await studio.diag()).sel).toEqual([CAP]);
  const begin = async () => {
    await studio.click('steps:open');
    await studio.click('steps:edit');
    await studio.press('Escape');
    for (const key of ['ArrowLeft', 'ArrowLeft']) await studio.press(key);
    expect(await at(studio)).toEqual([[], 0, 3]);
  };
  await begin();
  await studio.click('rotate');
  let d = await studio.diag();
  expect(d.stepsView, 'after Rotate').toBeNull();
  expect(d.project.bricks.map((b) => b.r)).toEqual([0, 0, 0, 1]);

  await begin();
  await pick(studio, RIGHT);
  await run(studio, 'Lock Selection');
  d = await studio.diag();
  expect(d.stepsView, 'after Lock').toBeNull();
  expect(d.project.bricks.filter((b) => b.locked).map((b) => b.id)).toEqual([CAP]);
  await run(studio, 'Unlock Selection');
  await begin();
  await run(studio, 'Delete Selection');
  d = await studio.diag();
  expect(d.stepsView, 'after Delete').toBeNull();
  expect(d.project.bricks.map((b) => b.id)).toEqual([LEFT, RIGHT, MIDDLE]);
});

test('turning the piece in hand of the Build tool leaves the editor open', async ({ studio }) => {
  await edit(studio);
  await studio.click('rotate');
  const d = await studio.diag();
  expect([d.stepsView.edit, d.history.undo]).toEqual([true, 0]);
});

test('an edit that takes a note with it says so', async ({ studio, page }) => {
  await recordText(page);
  await edit(studio, [{ ids: [LEFT], note: 'one' }, { ids: [RIGHT], note: 'two' }, { ids: [MIDDLE, CAP] }], 1);
  await studio.click('steps:join');
  expect(await stored(studio)).toEqual([
    [LEFT, RIGHT],
    [MIDDLE, CAP],
  ]);
  await says(studio, 'Removed 1 note from the steps. Undo brings it back.');
  await studio.press('ControlOrMeta+Z');
  expect((await studio.diag()).project.instructions.steps[1].note).toBe('two');
});

test('Reset does nothing when the steps have changed while it asked', async ({ studio, page }) => {
  await listenForTools(page);
  await recordText(page);
  await edit(studio, [{ ids: [RIGHT], note: 'First' }, { ids: [LEFT, MIDDLE, CAP] }]);
  await studio.click('steps:auto');
  const dialog = page.locator('dialog.bl-dialog');
  await expect(dialog).toContainText('1 note');
  const theirs = [
    { ids: [LEFT], note: 'a' },
    { ids: [RIGHT], note: 'b' },
    { ids: [MIDDLE, CAP], note: 'c' },
  ];
  await call(studio, 'edit_brick_steps', { op: 'replace', steps: theirs });
  const { project } = await studio.diag();
  await dialog.locator('button.bl-primary').click();
  await expect(dialog).toHaveCount(0);
  await studio.frames();
  expect((await studio.diag()).project).toEqual(project);
  await says(studio, 'The steps have changed meanwhile. Reset them again if you still want to.');
});

test('holding E opens the editor once, and Cmd with a bracket is no edit of the steps', async ({ studio, page }) => {
  await studio.open({ project: stair() });
  await studio.click('steps:open');
  await page.keyboard.down('e');
  for (let i = 0; i < 5; i++) await page.keyboard.down('e');
  await page.keyboard.up('e');
  await studio.frames();
  expect((await studio.diag()).stepsView.edit).toBe(true);
  await studio.press('ControlOrMeta+]');
  expect((await studio.diag()).history.undo).toBe(0);
});

test('Undo back into another build closes the editor', async ({ studio }) => {
  await listenForTools(studio.page);
  await studio.open({ project: stair() });
  const row = `0 Row\r\n1 4 0 -24 0 1 0 0 0 1 0 0 0 1 3003.dat\r\n0 STEP\r\n1 4 80 -24 0 1 0 0 0 1 0 0 0 1 3003.dat\r\n`;
  await call(studio, 'import_ldraw_build', { text: row });
  await studio.until((d) => d.project.name === 'Row', 'the other build');
  await studio.click('steps:open');
  await studio.click('steps:edit');
  expect((await studio.diag()).stepsView.edit).toBe(true);
  await studio.press('ControlOrMeta+Z');
  const d = await studio.diag();
  expect([d.project.name, d.stepsView]).toEqual(['Stair', null]);
});

test('Auto is there when nothing but a leftover is stored', async ({ studio }) => {
  await studio.open({ project: { ...stair(), instructions: { steps: [], paper: 'A5' } } });
  await studio.click('steps:open');
  await studio.click('steps:edit');
  expect((await studio.diag()).zones.find((zone) => zone.id === 'steps:auto').disabled).toBe(false);
});

test('the name of a sub-build is printed as words, whatever is in it', async ({ studio, page }) => {
  await page.addInitScript(() => (window.print = () => {}));
  const name = '<b id="mark">Wing</b>';
  await edit(studio, [{ ids: [LEFT, RIGHT] }, { ids: [MIDDLE], sub: 'w' }, { attach: 'w', name }, { ids: [CAP] }]);
  await studio.click('steps:print');
  const frame = printFrame(page);
  await expect(frame.locator('section')).toHaveCount(5);
  await expect(frame.locator('#mark')).toHaveCount(0);
  await expect(frame.getByText(`Add ${name}`)).toHaveCount(1);
});
