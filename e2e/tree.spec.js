// The hierarchy panel on the desktop: what its rows say, and selecting, renaming, hiding and moving by them.
import { test, expect, COLOR } from './support/studio.js';
import { piece, clickGround, clickPiece, spots } from './support/move.js';
import { listenForTools, call } from './support/tools.js';

const HOUSE = {
  format: 'bricklab',
  version: 2,
  name: 'House',
  bricks: [
    { ...piece('door', 'b22', -8, 0, 0, COLOR.coral), assembly: 'inner' },
    { ...piece('knob', 'b22', -4, 0, 0, COLOR.coral), assembly: 'inner' },
    { ...piece('wall', 'b22', 0, 0, 0, COLOR.azure), assembly: 'outer' },
    { ...piece('wheel', 'b22', 4, 0, 8, COLOR.ink), assembly: 'car' },
    { ...piece('axle', 'b22', 8, 0, 8, COLOR.ink), assembly: 'car' },
    piece('loose', 'b22', 8, 0, -4, COLOR.leaf),
  ],
  assemblies: [
    { id: 'inner', name: 'Inner', parent: 'outer' },
    { id: 'outer', name: 'Outer' },
    { id: 'car', name: 'Car' },
  ],
};
const PATTERN = {
  format: 'bricklab',
  version: 2,
  name: 'Fence',
  bricks: [
    piece('post', 'b11', 0, 0, 0, COLOR.coral),
    { ...piece('row/1/0', 'b11', 2, 0, 0, COLOR.coral), feature: 'row' },
  ],
  features: [{ id: 'row', name: 'Row', sources: ['post'], count: '2', x: '2', y: '0', z: '0' }],
};
// 4,000 pieces in 200 groups, with everything in one group over them.
const FULL = {
  format: 'bricklab',
  version: 2,
  name: 'Full',
  bricks: Array.from({ length: 4000 }, (_, i) => ({
    ...piece(`p${i}`, 'p22', ((i % 16) - 8) * 2, Math.floor(i / 256), ((Math.floor(i / 16) % 16) - 8) * 2, COLOR.stone),
    assembly: `g${i % 200}`,
  })),
  assemblies: Array.from({ length: 200 }, (_, i) => ({ id: `g${i}`, name: `Group ${i + 1}` })),
};
const pick = (kind, id = '') => `tree:pick:${kind}:${id}`;
const names = (d) => d.tree.rows.map((row) => `${'  '.repeat(row.depth)}${row.name} ${row.count}`);
const parents = (d) => Object.fromEntries((d.project.assemblies ?? []).map((a) => [a.id, a.parent ?? null]));
const groupOf = (d, id) => d.project.bricks.find((b) => b.id === id).assembly ?? null;

async function open(studio, project = HOUSE) {
  await studio.open({ project });
  await studio.press('g');
  return studio.until((d) => d.tree, 'the hierarchy panel to open');
}

test('G puts the groups where the catalog was, and G, Esc and the cross put the catalog back', async ({ studio }) => {
  const d = await open(studio);
  expect(names(d)).toEqual(['Outer 3', 'Car 2', 'Loose pieces 1']);
  expect(d.zones.some((zone) => zone.id.startsWith('part:'))).toBe(false);
  for (const close of [() => studio.press('g'), () => studio.press('Escape'), () => studio.click('tree:close')]) {
    await close();
    const shut = await studio.until((d) => !d.tree, 'the panel to close');
    expect(shut.zones.some((zone) => zone.id.startsWith('part:'))).toBe(true);
    await studio.press('g');
    await studio.until((d) => d.tree, 'the panel to open again');
  }
});

test('the arrow of a group opens it to its groups and its pieces', async ({ studio }) => {
  await open(studio);
  await studio.click('tree:fold:outer');
  expect(names(await studio.diag())).toEqual(['Outer 3', '  Inner 2', '  Brick 2 × 2 1', 'Car 2', 'Loose pieces 1']);
  await studio.click('tree:fold:inner');
  expect((await studio.diag()).tree.rows.filter((row) => row.depth === 2).map((row) => row.id)).toEqual([
    'door',
    'knob',
  ]);
  await studio.click('tree:fold:outer');
  expect(names(await studio.diag())).toEqual(['Outer 3', 'Car 2', 'Loose pieces 1']);
});

test('a group inside a group is picked and moved by itself, and Ungroup dissolves that one', async ({ studio }) => {
  await open(studio);
  await studio.click('tree:fold:outer');
  await studio.click(pick('group', 'inner'));
  let d = await studio.diag();
  expect(d.tool).toBe('transform');
  expect(d.sel).toEqual(['door', 'knob']);
  expect(d.gizmo.length).toBeGreaterThan(0);
  await studio.click('xf:nudge:z:1');
  d = await studio.diag();
  expect(spots(d.project.bricks)).toMatchObject({ door: [-8, 0, 1, 0], knob: [-4, 0, 1, 0], wall: [0, 0, 0, 0] });
  expect(d.history.undo).toBe(1);
  expect(d.sel).toEqual(['door', 'knob']);
  await studio.click('xf:ungroup');
  d = await studio.diag();
  expect(parents(d)).toEqual({ outer: null, car: null });
  expect(d.undoLabel).toBe('Ungroup Inner');
  expect(['door', 'knob', 'wall'].map((id) => groupOf(d, id))).toEqual(['outer', 'outer', 'outer']);
});

test('one piece of a group is picked by its own row', async ({ studio }) => {
  await open(studio);
  await studio.click('tree:fold:outer');
  await studio.click(pick('piece', 'wall'));
  expect((await studio.diag()).sel).toEqual(['wall']);
  await studio.click('xf:delete');
  expect((await studio.bricks()).map((b) => b.id)).toEqual(['door', 'knob', 'wheel', 'axle', 'loose']);
});

test('Shift adds a row and takes it out again, and a piece added on the build does not widen the rest', async ({
  studio,
}) => {
  await open(studio);
  await studio.click('tree:fold:outer');
  await studio.click(pick('group', 'inner'));
  await studio.click(pick('loose'), { modifiers: ['Shift'] });
  expect((await studio.diag()).sel).toEqual(['door', 'knob', 'loose']);
  await studio.click(pick('group', 'inner'), { modifiers: ['Shift'] });
  expect((await studio.diag()).sel).toEqual(['loose']);
  await studio.click(pick('group', 'inner'));
  await clickPiece(studio, HOUSE.bricks[4], { modifiers: ['Shift'] });
  const d = await studio.diag();
  expect(d.sel.toSorted()).toEqual(['axle', 'door', 'knob', 'wheel']);
  // Without Shift the build selects whole groups, as it always did.
  await clickGround(studio, -12, 10);
  expect((await studio.diag()).sel).toEqual([]);
  await clickPiece(studio, HOUSE.bricks[2]);
  expect((await studio.diag()).sel.toSorted()).toEqual(['door', 'knob', 'wall']);
});

test('Rename gives the picked group a name in one step, and refuses an empty one', async ({ studio, page }) => {
  await open(studio);
  await studio.click(pick('group', 'car'));
  await studio.click('tree:rename');
  const name = page.locator('dialog.bl-dialog input');
  await expect(name).toHaveValue('Car');
  await name.fill('  ');
  await page.keyboard.press('Enter');
  await expect(page.locator('.bl-error')).toHaveText('A group needs a name');
  await name.fill('Truck');
  await page.keyboard.press('Enter');
  let d = await studio.until((d) => names(d).includes('Truck 2'), 'the new name');
  expect(d.undoLabel).toBe('Rename to Truck');
  expect(d.history.undo).toBe(1);
  await studio.press('ControlOrMeta+z');
  d = await studio.diag();
  expect(names(d)).toContain('Car 2');
  // The same name again is no step.
  await studio.click('tree:rename');
  await page.keyboard.press('Enter');
  await expect(name).toHaveCount(0);
  expect((await studio.diag()).history).toEqual({ undo: 0, redo: 1 });
});

test('Move to puts the selection in the group picked next, and nothing else can be grabbed meanwhile', async ({
  studio,
}) => {
  await open(studio);
  await studio.click(pick('loose'));
  await studio.click('tree:regroup');
  let d = await studio.diag();
  expect(d.sticky).toEqual({ id: 'regroup' });
  expect(d.gizmo).toEqual([]);
  await studio.click(pick('group', 'car'));
  d = await studio.diag();
  expect(groupOf(d, 'loose')).toBe('car');
  expect(d.sticky).toBeNull();
  expect(d.undoLabel).toBe('Move 1 piece to Car');
  expect(d.history.undo).toBe(1);
  expect(d.sel, 'the selection is still what was moved').toEqual(['loose']);
  // A whole group goes as one, and comes out as one.
  await studio.click('tree:fold:outer');
  await studio.click(pick('group', 'inner'));
  await studio.click('tree:regroup');
  await studio.click(pick('group', 'car'));
  d = await studio.diag();
  expect(parents(d)).toEqual({ inner: 'car', outer: null, car: null });
  await studio.click('tree:regroup');
  await studio.click('tree:out');
  d = await studio.diag();
  expect(parents(d)).toEqual({ inner: null, outer: null, car: null });
  for (let i = 0; i < 3; i++) await studio.press('ControlOrMeta+z');
  expect((await studio.diag()).project).toEqual(HOUSE);
});

test('a group is refused inside itself, and Esc stops the move and keeps the selection', async ({ studio }) => {
  await open(studio);
  await studio.click('tree:fold:outer');
  await studio.click(pick('group', 'outer'));
  await studio.click('tree:regroup');
  await studio.click(pick('group', 'inner'));
  let d = await studio.diag();
  expect(d.toast).toBe('A group cannot go inside itself');
  expect(d.project).toEqual(HOUSE);
  expect(d.sticky).toEqual({ id: 'regroup' });
  await studio.press('Escape');
  d = await studio.diag();
  expect(d.sticky).toBeNull();
  expect(d.sel).toEqual(['door', 'knob', 'wall']);
  expect(d.tree).not.toBeNull();
  expect(d.gizmo.length).toBeGreaterThan(0);
  expect(d.history.undo).toBe(0);
});

test('the eye hides the pieces of a row and shows them again, and a hidden row cannot be picked', async ({
  studio,
}) => {
  await open(studio);
  await studio.click(pick('group', 'outer'));
  await studio.click('tree:fold:outer');
  await studio.click('tree:eye:group:inner');
  let d = await studio.diag();
  expect(d.hiddenByHand).toBe(2);
  expect(d.sel).toEqual(['wall']);
  expect(d.tree.rows.map((row) => row.hidden)).toEqual(['some', 'all', 'none', 'none', 'none']);
  await studio.click(pick('group', 'inner'));
  d = await studio.diag();
  expect(d.sel).toEqual(['wall']);
  expect(d.toast).toBe('These pieces are hidden. Show them to select them.');
  // The eye of the group over it hides the rest, and then brings all of them back.
  await studio.click('tree:eye:group:outer');
  expect((await studio.diag()).hiddenByHand).toBe(3);
  await studio.click('tree:eye:group:outer');
  d = await studio.diag();
  expect(d.hiddenByHand).toBe(0);
  expect(d.project).toEqual(HOUSE);
  expect(d.history.undo).toBe(0);
});

test('a pattern has a row for its source and its copies, and takes a name', async ({ studio, page }) => {
  await open(studio, PATTERN);
  expect(names(await studio.diag())).toEqual(['Row 2', 'Loose pieces 1']);
  await studio.click(pick('pattern', 'row'));
  expect((await studio.diag()).sel).toEqual(['post', 'row/1/0']);
  await studio.click('tree:rename');
  await page.locator('dialog.bl-dialog input').fill('Fence');
  await page.keyboard.press('Enter');
  const d = await studio.until((d) => names(d).includes('Fence 2'), 'the new name');
  expect(d.project.bricks).toEqual(PATTERN.bricks);
  expect(d.project.features).toEqual([{ ...PATTERN.features[0], name: 'Fence' }]);
});

test('the arrow keys walk the rows once one has the focus, fold them, and bring the next ones into sight', async ({
  studio,
}) => {
  // As many groups as in the full build, with two pieces in each: software drawing takes long over 4,000 at every key.
  await open(studio, {
    ...FULL,
    bricks: FULL.assemblies.flatMap((a) => FULL.bricks.filter((b) => b.assembly === a.id).slice(0, 2)),
  });
  for (let i = 0; i < 60; i++) {
    if ((await studio.diag()).focus === pick('group', 'g0')) break;
    await studio.press('Tab');
  }
  expect((await studio.diag()).focus).toBe(pick('group', 'g0'));
  await studio.press('ArrowRight');
  expect((await studio.diag()).tree.total).toBe(202);
  await studio.press('ArrowLeft');
  await studio.press('End');
  let d = await studio.diag();
  expect(d.focus).toBe(pick('group', 'g199'));
  expect(d.tree.rows.at(-1).id).toBe('g199');
  await studio.press('Enter');
  d = await studio.diag();
  expect(d.sel).toHaveLength(2);
  await studio.press('Home');
  await studio.press('ArrowDown');
  expect((await studio.diag()).focus).toBe(pick('group', 'g1'));
  expect((await studio.diag()).history.undo, 'no arrow moved a piece').toBe(0);
});

test('a full build of 4,000 pieces shows only the rows in sight, and the wheel brings the others', async ({
  studio,
  page,
}) => {
  let d = await open(studio, FULL);
  expect(d.tree.total).toBe(200);
  expect(d.tree.rows.length).toBeLessThan(25);
  const row = await studio.zone(pick('group', 'g3'));
  await page.mouse.move(row.cx, row.cy);
  const { camera } = d;
  await page.mouse.wheel(0, 340);
  d = await studio.until((d) => d.tree.at > 5, 'the wheel to move the rows');
  expect(d.camera).toEqual(camera);
  await page.mouse.wheel(0, 100000);
  d = await studio.until((d) => d.tree.rows.at(-1).id === 'g199', 'the last row');
  expect(d.tree.rows.length).toBeLessThan(25);
  // Every control in the list lies inside it, also of a row that is cut off by its edge.
  const list = d.zones.find((zone) => zone.id === 'tree:list');
  for (const zone of d.zones.filter((zone) => /^tree:(pick|fold|eye):/.test(zone.id))) {
    expect(zone.y).toBeGreaterThanOrEqual(list.y);
    expect(zone.y + zone.h).toBeLessThanOrEqual(list.y + list.h);
  }
});

test('opening another build folds the list and starts it at the top', async ({ studio }) => {
  await open(studio);
  await studio.click('tree:fold:outer');
  await studio.click(pick('group', 'inner'));
  await studio.click('tree:regroup');
  await studio.click('projects');
  await studio.click('lib:tab:new');
  await studio.click('starter:studio');
  let d = await studio.until((d) => d.project.name !== 'House', 'the starter to open');
  expect(d.sticky).toBeNull();
  expect(d.tree.rows.every((row) => row.depth === 0)).toBe(true);
  await studio.press('ControlOrMeta+z');
  d = await studio.until((d) => d.project.name === 'House', 'undo to bring the house back');
  expect(names(d)).toEqual(['Outer 3', 'Car 2', 'Loose pieces 1']);
});

test('an assistant renames and regroups in one step, tries it first, and is refused what is not offered', async ({
  studio,
  page,
}) => {
  await listenForTools(page);
  await studio.open({ project: HOUSE });
  const edit = {
    rename: [{ id: 'car', name: 'Truck' }],
    regroup: [
      { pieces: ['loose'], to: 'car' },
      { groups: ['inner'], to: null },
    ],
  };
  const ask = (input) => call(studio, 'edit_brick_build', input);
  expect(await ask({ ...edit, dry_run: true })).toEqual({ ok: true, refused: null });
  expect((await studio.diag()).project).toEqual(HOUSE);
  expect(await ask(edit)).toMatchObject({ ok: true, pieces: 6 });
  let d = await studio.diag();
  expect(d.project.assemblies.find((a) => a.id === 'car').name).toBe('Truck');
  expect(groupOf(d, 'loose')).toBe('car');
  expect(parents(d).inner).toBeNull();
  expect(d.history.undo).toBe(1);
  await studio.press('ControlOrMeta+z');
  for (const [bad, why] of [
    [{ rename: [{ id: 'gone', name: 'X' }] }, 'That group is gone'],
    [{ rename: [{ id: 'car', name: 'X', parent: 'outer' }] }, 'not parent'],
    [{ regroup: [{ groups: ['outer'], to: 'inner' }] }, 'inside itself'],
    [{ regroup: [{ pieces: ['loose'], to: 'car', x: 1 }] }, 'not x'],
    [{ regroup: [{ pieces: 'loose', to: 'car' }] }, 'as lists of ids'],
    [{ rename: 'car' }, 'as lists'],
    [{ ...edit, remove: ['loose'] }, 'an edit of its own'],
    // A list of views beside it would be left out without a word.
    [{ ...edit, cameras: [] }, 'an edit of its own'],
  ]) {
    const dry = await ask({ ...bad, dry_run: true });
    expect(dry.ok, why).toBe(false);
    expect(dry.refused).toContain(why);
    expect(await ask(bad)).toEqual({ threw: dry.refused });
  }
  d = await studio.diag();
  expect(d.project).toEqual(HOUSE);
  expect(d.history.undo).toBe(0);
});
