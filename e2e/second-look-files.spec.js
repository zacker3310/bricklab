// What a power user found, on the desktop: an LDraw file wider than the plate, a file with steps of its own, the keys of the
// section bar, Edit inside Steps, and what is said of a hinge.
import { expect, COLOR } from './support/studio.js';
import { test, textSeen, textShown } from './support/panels.js';
import { chooseFile } from './support/files.js';
import { build, piece } from './support/move.js';
import { gate } from './support/hinge.js';
import { stored } from './support/steps.js';
import { call, listenForTools } from './support/tools.js';

const line = (x, z) => `1 4 ${x * 20 + 40} -24 ${z * 20 + 20} 1 0 0 0 1 0 0 0 1 3001.dat`;
// Fifteen bricks in a row, 60 studs wide or deep, with a step after each.
const wall = (parted) =>
  ['0 Long Wall', ...Array.from({ length: 15 }, (_, i) => line(i * 4 - 30, 0) + (parted ? '\n0 STEP' : ''))].join('\n');
const file = (name, text) => ({ name, mimeType: '', buffer: Buffer.from(text) });
const reported = (studio) => studio.until((d) => d.modal === 'report', 'the report', { timeout: 30_000 });
const words = async (studio) => (await textShown(studio)).join(' ').replaceAll('\u00a0', ' ');

test('a file 60 studs wide of another program comes in whole, on a plate that holds it', async ({ studio }) => {
  await studio.open({ settings: { gravity: true } });
  await chooseFile(studio, file('wall.ldr', wall(false)));
  const d = await reported(studio);
  expect(d.pieces).toBe(15);
  expect(d.exchange.counts).toMatchObject({ placed: 15, refused: 0 });
  expect(d.project.plate).toBe(64);
  expect(await words(studio)).not.toContain('steps were not kept');
  await studio.press('Escape');
  await studio.press('ControlOrMeta+z');
  await studio.until((now) => now.pieces === 0, 'the build before it');
});

test('the report says that the steps of a file are not followed, and an assistant is told as well', async ({
  studio,
}) => {
  await listenForTools(studio.page);
  await studio.open();
  await chooseFile(studio, file('wall.ldr', wall(true)));
  await reported(studio);
  expect(await words(studio)).toContain("The file's own steps were not kept. The steps here are worked out afresh.");
  await studio.press('Escape');
  const done = await call(studio, 'import_ldraw_build', { text: wall(true) });
  expect(done).toMatchObject({ ok: true, pieces: 15, report: { steps: 15, refused: [] } });
  expect(done.notes.join(' ')).toContain('steps were not kept');
});

test('with the section bar up the hint says what the arrows do, and once it is closed what they do then', async ({
  studio,
}) => {
  await studio.open({
    project: build([piece('a', 'b24', -6, 0, 0, COLOR.coral), piece('b', 'b24', 4, 0, 0, COLOR.azure)]),
  });
  await studio.click('tool:transform');
  await studio.press('ControlOrMeta+a');
  const hint = async () => (await studio.diag()).hint,
    at = async () => (await studio.diag()).view.section.at;
  expect(await hint()).toContain('Arrows nudge');
  await studio.press('ControlOrMeta+k');
  await studio.page.keyboard.type('Section Plane');
  await studio.press('Enter');
  await studio.until((d) => d.view.bar === 'section', 'the bar');
  expect(await hint()).toContain('Arrows move the plane');
  expect(await hint()).not.toContain('nudge');
  const [was, { project }] = [await at(), await studio.diag()];
  await studio.press('ArrowRight');
  expect(await at()).not.toBe(was);
  expect((await studio.diag()).project).toEqual(project);
  await studio.press('Escape');
  expect(await hint()).not.toContain('the plane');
});

const TOWER = build(['a', 'b', 'c', 'd', 'e'].map((id, i) => piece(id, 'b24', 0, 3 * i, 0, COLOR.coral)));
test('Edit pressed inside Steps stays on the step that is open, and opening Steps by it goes to the pieces', async ({
  studio,
}) => {
  await studio.open({ project: TOWER });
  await studio.click('tool:transform');
  await studio.press('ControlOrMeta+a');
  await studio.click('steps:open');
  for (let i = 0; i < 6; i++) await studio.press('ArrowLeft');
  await studio.press('ArrowRight');
  await studio.press('ArrowRight');
  expect((await studio.diag()).steps.i).toBe(2);
  await studio.click('steps:edit');
  let d = await studio.diag();
  expect([d.stepsView.edit, d.steps.i, d.stepsView.pick]).toEqual([true, 2, ['a', 'b', 'c']]);
  for (let i = 0; i < 4 && (await studio.diag()).stepsView; i++) await studio.press('Escape');
  await studio.until((now) => !now.stepsView, 'Steps to close');
  await studio.press('ControlOrMeta+k');
  await studio.page.keyboard.type('Edit Instruction Steps');
  await studio.press('Enter');
  d = await studio.until((now) => now.stepsView?.edit, 'the editor');
  expect(d.steps.i).toBe(4);
});

test('from the Steps bar only pieces that the open step shows are picked, and a key moves no other', async ({
  studio,
}) => {
  await studio.open({ project: TOWER });
  await studio.click('tool:transform');
  // The three on top.
  await studio.clickWorld(2, 15, 1);
  for (const y of [10.5, 7.5]) await studio.clickWorld(2, y, 2, { modifiers: ['Shift'] });
  expect((await studio.diag()).sel.toSorted()).toEqual(['c', 'd', 'e']);
  await studio.click('steps:open');
  for (let i = 0; i < 6; i++) await studio.press('ArrowLeft');
  for (let i = 0; i < 2; i++) await studio.click('steps:next');
  await studio.click('steps:edit');
  expect((await studio.diag()).stepsView.pick).toEqual(['c']);
  await studio.press('[');
  expect(await stored(studio)).toEqual([['a'], ['c'], ['b'], ['d'], ['e']]);
});
test('Edit on a step that shows none of the selected pieces picks nothing', async ({ studio }) => {
  await studio.open({ project: TOWER });
  await studio.click('tool:transform');
  await studio.clickWorld(1, 15, 1);
  expect((await studio.diag()).sel).toEqual(['e']);
  await studio.click('steps:open');
  for (let i = 0; i < 6; i++) await studio.press('ArrowLeft');
  await studio.click('steps:next');
  await studio.click('steps:edit');
  const d = await studio.diag();
  expect([d.stepsView.edit, d.steps.i, d.stepsView.pick]).toEqual([true, 1, []]);
  // With nothing picked the key moves the step that is open.
  await studio.press('[');
  expect(await stored(studio)).toEqual([['b'], ['a'], ['c'], ['d'], ['e']]);
});

test('Undo names the last angle of a run on the hinge, and grouping its two sides says to close it', async ({
  studio,
}) => {
  await studio.open({ project: gate() });
  await studio.click('tool:transform');
  await studio.clickWorld(3.5, 6, 0.5);
  await studio.until((d) => d.sel.join() === 'arm', 'the arm to be selected');
  // One after the other as a hand does it, within the time that makes them one step.
  const { cx, cy } = await studio.zone('hinge:more');
  for (let i = 0; i < 3; i++) await studio.page.mouse.click(cx, cy);
  await studio.frames();
  let d = await studio.diag();
  const { angle } = d.project.joints[0];
  expect([d.history.undo, d.undoLabel]).toEqual([1, `Turn hinge to ${angle / 10}°`]);
  await studio.press('ControlOrMeta+a');
  await studio.press('ControlOrMeta+g');
  await expect
    .poll(async () => (await textSeen(studio)).join(' ').replaceAll('\u00a0', ' '))
    .toContain('both sides of a turned hinge. Close the hinge first.');
  d = await studio.diag();
  expect(d.history.undo).toBe(1);
});
