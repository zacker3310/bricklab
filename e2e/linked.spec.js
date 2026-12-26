// Patterns that go round a point or across a plane: making one from the selection, following its source, changing it in
// Design, keeping it over a reload, dissolving it, and the same for an assistant.
import { expect, COLOR } from './support/studio.js';
import { build, clickPiece, groundPoint, piece } from './support/move.js';
import {
  test,
  after,
  applyForm,
  cancelForm,
  fillForm,
  form,
  formError,
  formValues,
  palette,
  textSeen,
  textShown,
} from './support/panels.js';
import { call, listenForTools } from './support/tools.js';

const COPY_LOCKED = 'This piece comes from a pattern. Edit its source, or dissolve the pattern first.';
const LINKED_SAID = 'Linked. Change it any time in Design.';
const tower = piece('tower', 'b22', -1, 0, 5, COLOR.coral);
const TOWER = build([tower], { version: 2, parameters: [{ name: 'mid', expr: '0' }] });
const spot = ({ id, part, x, z, r }) => [id.replace(/^[^/]*(?=\/)/, 'f'), part, x, z, r];
const spots = (d) => d.project.bricks.map(spot);
const patternsListed = async (studio) => after(await textShown(studio), 'PATTERNS');

async function pick(studio, brick) {
  await studio.press('w');
  await clickPiece(studio, brick);
  expect((await studio.diag()).sel).toEqual([brick.id]);
}
async function run(studio, words, name) {
  await studio.press('ControlOrMeta+k');
  await palette(studio.page).getByRole('combobox').fill(words);
  await expect(palette(studio.page).getByRole('option')).toHaveText([name]);
  await studio.press('Enter');
}
async function openDesign(studio) {
  await studio.click('design');
  return studio.until((d) => d.modal === 'design', 'Design to open');
}

test('copies around a point are made in one step, follow their source, stay over a reload and dissolve', async ({
  studio,
  page,
}) => {
  await studio.open({ project: TOWER });
  await pick(studio, tower);
  await studio.click('xf:around');
  await expect(form(page).locator('h2')).toHaveText('Copies around a point');
  expect(await formValues(page)).toEqual({ count: '4', cx: '0', cz: '0' });
  for (const [values, why] of [
    [{ count: '3' }, 'A circular pattern is 2 or 4 around; 3 comes to 3'],
    [{ count: '4', cx: '0.25' }, 'Centre X (0.25) has to come to a whole or a half stud; it comes to 0.25'],
    [
      { cx: '0.5' },
      'The centre has to be a stud corner or the middle of a stud, or copies would stand between the studs',
    ],
    [{ cx: '0', cz: '6' }, 'Every copy would land on its source. Move the centre.'],
    [{ cz: '30' }, 'Outside the build plate'],
    [{ cz: 'ghost' }, 'ghost is not defined'],
  ]) {
    await fillForm(page, values);
    await applyForm(page);
    await expect(formError(page)).toHaveText(why);
  }
  expect((await studio.diag()).project).toEqual(TOWER);
  await fillForm(page, { cx: 'mid', cz: '0' });
  await applyForm(page);
  let d = await studio.until((now) => now.pieces === 4, 'the copies to be made');
  await expect(form(page)).toHaveCount(0);
  expect(spots(d)).toEqual([
    ['tower', 'b22', -1, 5, 0],
    ['f/1/0', 'b22', 5, -1, 1],
    ['f/2/0', 'b22', -1, -7, 2],
    ['f/3/0', 'b22', -7, -1, 3],
  ]);
  expect(d.project.version).toBe(6);
  expect(d.project.features).toEqual([
    {
      id: expect.any(String),
      name: 'Pattern 1',
      kind: 'circular',
      sources: ['tower'],
      count: '4',
      cx: 'mid',
      cz: '0',
    },
  ]);
  expect([d.undoLabel, d.history]).toEqual(['Add Pattern 1', { undo: 1, redo: 0 }]);
  expect(await textSeen(studio)).toContain(LINKED_SAID);

  // The source goes a stud to the right, and each copy goes where that takes it, in the same step.
  await studio.click('xf:nudge:x:1');
  d = await studio.until((now) => now.history.undo === 2, 'the source to move');
  expect(spots(d).map(([, , x, z]) => [x, z])).toEqual([
    [0, 5],
    [5, -2],
    [-2, -7],
    [-7, 0],
  ]);

  await studio.autosaved();
  await studio.reload();
  expect((await studio.diag()).project).toEqual(d.project);

  await openDesign(studio);
  expect((await patternsListed(studio)).slice(0, 2)).toEqual(['1. Pattern 1', '4 pieces · 4 around (mid, 0)']);
  await studio.click('pattern:edit:0');
  await expect(form(page).locator('h2')).toHaveText('Pattern 1');
  expect(await formValues(page)).toEqual({ count: '4', cx: 'mid', cz: '0' });
  await fillForm(page, { count: '5' });
  await applyForm(page);
  await expect(formError(page)).toHaveText('A circular pattern is 2 or 4 around; 5 comes to 5');
  await fillForm(page, { count: '2' });
  await applyForm(page);
  d = await studio.until((now) => now.pieces === 2, 'the pattern to be two around');
  expect(d.undoLabel).toBe('Edit Pattern 1');
  expect((await patternsListed(studio))[1]).toBe('2 pieces · 2 around (mid, 0)');

  await studio.click('pattern:dissolve:0');
  d = await studio.until((now) => !now.project.features, 'the pattern to dissolve');
  expect(d.pieces).toBe(2);
  expect(d.project.version).toBe(2);
  expect(d.project.bricks.some((b) => 'feature' in b)).toBe(false);
  expect(d.undoLabel).toBe('Dissolve Pattern 1');
});

test('a linked mirror image takes the far side of the selection, and turns a right wing into a left one', async ({
  studio,
  page,
}) => {
  const wing = piece('wing', 'wr23', 2, 0, 5, COLOR.azure);
  await studio.open({ project: build([wing]) });
  await pick(studio, wing);
  await studio.click('xf:reflect');
  await expect(form(page).locator('h2')).toHaveText('Linked mirror image');
  const { axis, at: right } = await formValues(page);
  expect([axis, right]).toEqual(['x', '5']);
  // The plane is offered anew for the other axis, but not over a number that was typed.
  await fillForm(page, { axis: 'z' });
  expect((await formValues(page)).at).toBe('7');
  await fillForm(page, { axis: 'x' });
  expect((await formValues(page)).at).toBe('5');
  await fillForm(page, { at: '0', axis: 'z' });
  expect((await formValues(page)).at).toBe('0');
  await fillForm(page, { at: 'x y', axis: 'x' });
  await applyForm(page);
  await expect(formError(page)).not.toBeEmpty();
  await fillForm(page, { at: '0' });
  await applyForm(page);
  let d = await studio.until((now) => now.pieces === 2, 'the image to be made');
  expect(spots(d)[1].slice(0, 4)).toEqual(['f/1/0', 'wl23', -5, 5]);
  expect(d.project.features[0]).toMatchObject({ kind: 'mirror', axis: 'x', at: '0', sources: ['wing'] });

  await openDesign(studio);
  expect((await patternsListed(studio)).slice(0, 2)).toEqual(['1. Pattern 1', '2 pieces · mirror X at 0']);
  await studio.click('pattern:edit:0');
  expect(await formValues(page)).toEqual({ axis: 'x', at: '0' });
  await fillForm(page, { axis: 'z' });
  // A plane that is there already is somebody's choice, and stays.
  expect(await formValues(page)).toEqual({ axis: 'z', at: '0' });
  await applyForm(page);
  d = await studio.until((now) => now.history.undo === 2, 'the image to change sides');
  expect(spots(d)[1].slice(0, 4)).toEqual(['f/1/0', 'wl23', 2, -7]);
  // The palette undoes it like any other step.
  await studio.click('close');
  await studio.press('ControlOrMeta+z');
  d = await studio.until((now) => now.history.undo === 1, 'undo to put the image back');
  expect(spots(d)[1].slice(0, 4)).toEqual(['f/1/0', 'wl23', -5, 5]);
});

test('the centre is offered where the pivot is, and beside a piece that stands on the middle', async ({
  studio,
  page,
}) => {
  const middle = piece('middle', 'b24', -1, 0, -1, COLOR.leaf);
  await studio.open({ project: build([middle]) });
  await pick(studio, middle);
  await run(studio, 'around', 'Linked copies around a point…');
  // The corner of the piece that is nearest: about the middle its copies would stand in it.
  const { cx, cz } = await formValues(page);
  expect([Math.abs(cx), Math.abs(cz)]).toEqual([1, 1]);
  await cancelForm(page);
  await studio.click('edit:pivot');
  const ground = await groundPoint(studio, 4, 4);
  await studio.mouseClick(ground.x, ground.y);
  const { pivot } = await studio.until((d) => d.pivot, 'the pivot to be set');
  await studio.click('xf:around');
  expect(await formValues(page)).toMatchObject({ cx: String(pivot.x), cz: String(pivot.z) });
  await cancelForm(page);
  const d = await studio.diag();
  expect([d.pieces, d.history.undo]).toEqual([1, 0]);
});

test('a copy cannot be the source of another pattern, and nothing selected asks for a selection', async ({
  studio,
  page,
}) => {
  const image = { ...piece('w/1/0', 'b22', -1, 0, -7, COLOR.coral, 2), feature: 'w' },
    project = build([tower, image], {
      version: 6,
      features: [{ id: 'w', name: 'Two', kind: 'circular', sources: ['tower'], count: '2', cx: '0', cz: '0' }],
      plate: 32,
    });
  await studio.open({ project });
  await studio.press('w');
  await run(studio, 'reflection', 'Linked mirror image…');
  await expect(form(page)).toHaveCount(0);
  expect(await textSeen(studio)).toContain('Select some pieces with the Move tool first');
  await studio.press('ControlOrMeta+a');
  for (const id of ['xf:around', 'xf:reflect']) {
    await studio.click(id);
    await fillForm(page, id === 'xf:around' ? { cx: '7' } : { at: '9' });
    await applyForm(page);
    await expect(formError(page)).toHaveText(COPY_LOCKED);
    await cancelForm(page);
  }
  expect((await studio.diag()).project).toEqual(project);
});

test('with gravity on, an image that nothing would hold up is refused in the form, which stays open', async ({
  studio,
  page,
}) => {
  const foot = piece('foot', 'b22', 2, 0, 5, COLOR.leaf),
    top = piece('top', 'b22', 2, 3, 5, COLOR.coral);
  await studio.open({ project: build([foot, top]), settings: { gravity: true, sound: false } });
  await pick(studio, top);
  await studio.click('xf:reflect');
  await fillForm(page, { at: '0' });
  await applyForm(page);
  await expect(formError(page)).toHaveText('Nothing is holding this up. Rest it on the plate or on another piece.');
  await cancelForm(page);
  // With what carries it, the image stands.
  await studio.press('ControlOrMeta+a');
  await studio.click('xf:reflect');
  await fillForm(page, { at: '0' });
  await applyForm(page);
  const d = await studio.until((now) => now.pieces === 4, 'both images to be made');
  expect(d.project.features).toHaveLength(1);
  expect(await textSeen(studio)).toContain(LINKED_SAID);
});

test('an assistant makes, changes and dissolves patterns, each with a dry run and in one step', async ({ studio }) => {
  await listenForTools(studio.page);
  await studio.open({ project: TOWER });
  const ask = (input) => call(studio, 'edit_brick_build', input),
    now = async () => (await studio.diag()).project;
  const make = {
    label: 'Four towers',
    patterns: [{ kind: 'circular', name: 'Towers', sources: ['tower'], count: 4, cx: 'mid', cz: 0 }],
  };
  expect(await ask({ ...make, dry_run: true })).toEqual({ ok: true, refused: null });
  expect(await now()).toEqual(TOWER);
  const made = await ask(make);
  expect(made).toMatchObject({ ok: true, pieces: 4, patterns: [expect.any(String)] });
  const [id] = made.patterns;
  let d = await studio.diag();
  expect([d.undoLabel, d.history.undo]).toEqual(['Four towers', 1]);
  expect(d.project.features).toEqual([
    { id, name: 'Towers', kind: 'circular', sources: ['tower'], count: '4', cx: 'mid', cz: '0' },
  ]);
  // A linear one beside it, and a change of the first, in one step. Whatever is not named stays.
  await ask({ add: [{ part: 'b11', color: COLOR.leaf, x: 10, y: 0, z: 10, r: 0 }] });
  const post = (await now()).bricks.at(-1).id,
    both = {
      patterns: [
        { id, count: 2 },
        { sources: [post], count: 3, x: 0, y: 0, z: -2 },
      ],
    };
  expect(await ask({ ...both, dry_run: true })).toEqual({ ok: true, refused: null });
  const second = await ask(both);
  expect(second).toMatchObject({ ok: true, pieces: 5, patterns: [id, expect.any(String)] });
  d = await studio.diag();
  expect(d.history.undo).toBe(3);
  expect(d.project.features.map((f) => [f.kind, f.count])).toEqual([
    ['circular', '2'],
    [undefined, '3'],
  ]);
  const before = d.project;
  for (const [bad, why] of [
    [{ patterns: 'x' }, 'Supply patterns as a list'],
    [{ patterns: [] }, 'Supply patterns as a list'],
    [{ patterns: [null] }, 'Supply patterns as a list'],
    [{ patterns: [{ id: 'gone', count: 2 }] }, 'That pattern is gone'],
    [{ patterns: [{ id: 'gone', dissolve: true }] }, 'That pattern is gone'],
    [{ patterns: [{ id, kind: 'mirror' }] }, 'A pattern keeps its kind'],
    [{ patterns: [{ id, x: 1 }] }, 'not x'],
    [{ patterns: [{ id, count: 3 }] }, 'A circular pattern is 2 or 4 around'],
    [
      {
        patterns: [
          { id, count: 2 },
          { id, count: 4 },
        ],
      },
      'once',
    ],
    [
      {
        patterns: [
          { id, count: 2 },
          { id: second.patterns[1], dissolve: true },
        ],
      },
      'an edit of its own',
    ],
    [{ patterns: [{ id, count: 2, dissolve: true }] }, 'an edit of its own'],
    [{ patterns: [{ kind: 'spiral', sources: ['tower'] }] }, 'Supply kind as linear, circular or mirror'],
    [{ patterns: [{ kind: 'mirror', sources: ['tower'], axis: 'y', at: 0 }] }, 'A mirror goes across X or Z'],
    [{ patterns: [{ kind: 'mirror', sources: ['tower'], axis: 'x' }] }, 'Supply at'],
    [{ patterns: [{ kind: 'mirror', sources: [], axis: 'x', at: 0 }] }, 'Supply sources'],
    [{ patterns: [{ kind: 'mirror', axis: 'x', at: 0 }] }, 'Supply sources'],
    [{ patterns: [{ kind: 'mirror', sources: ['gone'], axis: 'x', at: 0 }] }, 'Choose a brick first'],
    [{ patterns: [{ kind: 'mirror', sources: [`${id}/1/0`], axis: 'x', at: 9 }] }, COPY_LOCKED],
    [{ patterns: [{ id, count: 4 }], remove: [post] }, 'an edit of their own'],
    [{ patterns: [{ id, count: 4 }], rename: [{ id, name: 'X' }] }, 'an edit of their own'],
  ]) {
    const dry = await ask({ ...bad, dry_run: true });
    expect(dry.ok, why).toBe(false);
    expect(dry.refused).toContain(why);
    expect(await ask(bad)).toEqual({ threw: dry.refused });
  }
  expect(await now()).toEqual(before);
  const loose = { patterns: made.patterns.concat(second.patterns[1]).map((one) => ({ id: one, dissolve: true })) };
  expect(await ask({ ...loose, dry_run: true })).toEqual({ ok: true, refused: null });
  expect(await now()).toEqual(before);
  expect(await ask(loose)).toMatchObject({ ok: true, pieces: 5, patterns: [] });
  d = await studio.diag();
  expect(d.project.features).toBeUndefined();
  expect(d.history.undo).toBe(4);
});

test('an assistant makes a pattern beside one that a file brought broken, as Design does', async ({ studio }) => {
  await listenForTools(studio.page);
  const bad = { id: 'bad', name: 'Bad', kind: 'circular', sources: ['tower'], count: '3', cx: '0', cz: '0' };
  await studio.open({
    project: build([tower, piece('post', 'b11', 10, 0, 10, COLOR.leaf)], { version: 6, features: [bad], plate: 32 }),
  });
  const ask = (input) => call(studio, 'edit_brick_build', input),
    make = { patterns: [{ sources: ['post'], count: 3, x: 0, y: 0, z: -2 }] };
  expect(await ask({ ...make, dry_run: true })).toEqual({ ok: true, refused: null });
  expect((await studio.diag()).history.undo).toBe(0);
  expect(await ask(make)).toMatchObject({ ok: true, pieces: 4 });
  const d = await studio.diag();
  expect(d.history.undo).toBe(1);
  expect(d.project.features[0]).toEqual(bad);
});
