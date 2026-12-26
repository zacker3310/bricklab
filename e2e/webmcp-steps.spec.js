// An assistant that edits the steps does it as a builder does: the same words, one undo step, and Steps stays open.
import { expect, COLOR } from './support/studio.js';
import { piece, build } from './support/phone.js';
import { about, call, listenForTools } from './support/tools.js';
import { test } from './support/panels.js';

const BRICKS = [
  piece('a', 'b22', -8, 0, 0, COLOR.coral),
  piece('b', 'b22', -4, 0, 0, COLOR.sunflower),
  piece('c', 'b22', 0, 0, 0, COLOR.leaf),
  piece('d', 'b22', 4, 0, 0, COLOR.azure),
];
const row = (instructions) => build('Row', BRICKS, instructions ? { instructions } : {});
const OWN = { steps: [{ ids: ['a'] }, { ids: ['b', 'c'] }, { ids: ['d'] }] };
// What a newer studio may have stored: a record of another kind, and a key beside the steps.
const RICH = {
  steps: [
    { ids: ['a'], note: 'First', at: 'a' },
    { turn: 'over' },
    { ids: ['b'], sub: 'w', camera: { position: [10, 10, 10], target: [0, 0, 0] }, note: 'Second' },
    { attach: 'w', name: 'Wing' },
    { ids: ['c', 'd'] },
  ],
  paper: 'A5',
};
async function open(studio, instructions, { playing = true } = {}) {
  await listenForTools(studio.page);
  await studio.open({ project: row(instructions) });
  if (!playing) return;
  await studio.click('steps:open');
  await studio.until((d) => d.steps, 'Steps to open');
}
const stored = async (studio) => (await studio.diag()).project.instructions?.steps.map((s) => s.ids);

test('a reset leaves nothing of the steps, says what went, and Undo brings back all of it', async ({ studio }) => {
  await open(studio, RICH);
  await studio.press('ArrowRight');
  const removed = { notes: 2, views: 1, sub_builds: 1, other: 2 };
  const dry = await call(studio, 'edit_brick_steps', { op: 'reset', dry_run: true });
  expect(dry).toMatchObject({ ok: true, steps: 1, removed });
  expect((await studio.diag()).project).toEqual(row(RICH));

  expect(await call(studio, 'edit_brick_steps', { op: 'reset' })).toMatchObject({ ok: true, removed });
  let d = await studio.diag();
  expect(d.project).toEqual(row());
  expect(d.project).not.toHaveProperty('instructions');
  expect(d.history).toEqual({ undo: 1, redo: 0 });
  expect(d.steps).toEqual({ i: 0, n: 1 });

  await studio.press('ControlOrMeta+Z');
  d = await studio.diag();
  expect(d.project).toEqual(row(RICH));
  expect(d.steps.n).toBe(4);
});

test('a dry run and a refusal change nothing, and Steps stays where it was', async ({ studio }) => {
  await open(studio, OWN);
  await studio.press('ArrowRight');
  const before = await studio.diag();
  const move = { op: 'move', ids: ['c'], to: 3 };
  expect(await call(studio, 'edit_brick_steps', { ...move, dry_run: true })).toMatchObject({ ok: true, step: 3 });
  expect((await call(studio, 'edit_brick_steps', { op: 'join', step: 1 })).threw).toBe(
    'There is no step before this one to join',
  );
  for (const key of ['project', 'history', 'steps', 'revision'])
    expect((await studio.diag())[key]).toEqual(before[key]);

  expect(await call(studio, 'edit_brick_steps', { ...move, label: 'Leaf goes with azure' })).toMatchObject({
    ok: true,
  });
  const after = await studio.diag();
  expect(after.steps).toEqual({ i: 1, n: 3 });
  expect([after.history.undo, after.undoLabel]).toEqual([1, 'Leaf goes with azure']);
});

test('edits asked for at once each start from what the one before left', async ({ studio }) => {
  await open(studio, OWN, { playing: false });
  // None of the three waits for another, and the second names a step by where the first has put it.
  const answers = await studio.page.evaluate(() => {
    const ask = (input) => window.e2eTools.edit_brick_steps.execute(input);
    return Promise.all([
      ask({ op: 'order', step: 3, to: 1 }),
      ask({ op: 'join', step: 2 }),
      ask({ op: 'split', ids: ['c'], before: 1 }),
    ]);
  });
  expect(answers.map((a) => a.ok)).toEqual([true, true, true]);
  expect(await stored(studio)).toEqual([['c'], ['d', 'a'], ['b']]);
  expect((await studio.diag()).history.undo).toBe(3);
});

test('an order from before a piece was deleted loses that piece and nothing else', async ({ studio }) => {
  await open(studio, OWN);
  await call(studio, 'edit_brick_build', { remove: ['b'] });
  expect((await studio.diag()).steps).toBeNull();
  expect(await call(studio, 'edit_brick_steps', { op: 'order', step: 3, to: 1 })).toMatchObject({ ok: true });
  expect(await stored(studio)).toEqual([['d'], ['a'], ['c']]);
  await studio.press('ControlOrMeta+Z');
  await studio.press('ControlOrMeta+Z');
  expect((await studio.diag()).project).toEqual(row(OWN));
});

test('the tool says what Steps shows of an order, and no more', async ({ studio }) => {
  await open(studio, null, { playing: false });
  const { description } = await about(studio, 'edit_brick_steps');
  expect(description).not.toContain('does not show this order yet');
  expect(description).toContain('Steps in the studio plays this order');
});

test('an edit says which notes go with it, in a dry run too, and nothing when none do', async ({ studio }) => {
  await open(studio, { steps: [{ ids: ['a'], note: 'one' }, { ids: ['b'], note: 'two' }, { ids: ['c', 'd'] }] });
  const join = { op: 'join', step: 2 },
    removed = { notes: 1, views: 0, sub_builds: 0, other: 0 };
  expect(await call(studio, 'edit_brick_steps', { ...join, dry_run: true })).toMatchObject({ ok: true, removed });
  expect(await call(studio, 'edit_brick_steps', join)).toMatchObject({ ok: true, removed });
  expect(await call(studio, 'edit_brick_steps', { op: 'join', step: 2 })).not.toHaveProperty('removed');
});
