// The edit tools when something else happens in between: an undo after Tab, Steps, a dialog, a second finger, a pattern.
import { test, expect, COLOR } from './support/studio.js';
import { build, piece } from './support/move.js';
import { palette, highlighted } from './support/panels.js';
import { listenForTools, call } from './support/tools.js';

const BRIDGE = build([
  piece('left', 'b22', -4, 0, 0, COLOR.coral),
  piece('right', 'b22', 2, 0, 0, COLOR.coral),
  piece('deck', 'b24', -4, 3, 0, COLOR.azure),
  piece('end', 'b24', 0, 3, 0, COLOR.azure),
]);
const GROUPED = {
  format: 'bricklab',
  version: 2,
  name: 'Grouped',
  bricks: [
    piece('post', 'b11', -8, 0, 0, COLOR.coral),
    { ...piece('row/1/0', 'b11', -6, 0, 0, COLOR.coral), feature: 'row' },
    { ...piece('row/2/0', 'b11', -4, 0, 0, COLOR.coral), feature: 'row' },
    { ...piece('seen', 'b22', 4, 0, 0, COLOR.azure), assembly: 'pair' },
    { ...piece('unseen', 'b22', 8, 0, 0, COLOR.azure), assembly: 'pair' },
    { ...piece('kept', 'b22', 4, 0, 8, COLOR.leaf), assembly: 'kay' },
  ],
  assemblies: [
    { id: 'pair', name: 'Pair' },
    { id: 'kay', name: 'Kay' },
  ],
  features: [{ id: 'row', name: 'Row', sources: ['post'], count: '3', x: '2', y: '0', z: '0' }],
};
const groupOf = (d, id) => d.project.bricks.find((b) => b.id === id).assembly ?? null;
async function command(studio, name) {
  await studio.press('ControlOrMeta+K');
  await studio.page.keyboard.type(name);
  await expect(highlighted(studio.page)).toHaveText([name]);
  await studio.page.keyboard.press('Enter');
  await expect(palette(studio.page)).toHaveCount(0);
  await studio.frames();
}

test('after Tab and Undo the ghost, its words and a click agree, and Tab goes on at once', async ({ studio, page }) => {
  await studio.open({ project: BRIDGE });
  await studio.clickWorld(10, 0, 10);
  await studio.until((d) => d.pieces === 5, 'a brick to take back');
  await studio.click('category:Plates');
  await studio.click('part:p22');
  await studio.hoverWorld(1, 6, 1);
  for (let i = 0; i < 3; i++) await studio.press('Tab');
  expect((await studio.diag()).snap.i).toBe(4);
  await studio.press('ControlOrMeta+z');
  await studio.until((d) => d.pieces === 4, 'the brick to be gone');
  let d = await studio.diag();
  expect(d.snap).toBeNull();
  expect(d.snapWhy).not.toMatch(/^\d of/);
  await studio.press('Tab');
  expect((await studio.diag()).snap.i, 'the first Tab counts').toBe(2);
  await studio.hoverWorld(12, 0, 12);
  await studio.hoverWorld(1, 6, 1);
  for (let i = 0; i < 3; i++) await studio.press('Tab');
  await studio.press('ControlOrMeta+Shift+z');
  await studio.until((now) => now.pieces === 5, 'the brick to be back');
  const ghost = await page.evaluate(async () => {
      const { session } = await import('./src/studio/stage.js');
      const { x, y, z } = session.candidate;
      return [x, y, z];
    }),
    at = await studio.screen(1, 6, 1);
  await page.mouse.click(at.x, at.y);
  d = await studio.until((now) => now.pieces === 6, 'the plate to be placed');
  const placed = d.project.bricks.at(-1);
  expect([placed.x, placed.y, placed.z]).toEqual(ghost);
});

test('while Tab goes round, the hint says how to get to the controls, and a dialog has Tab to itself', async ({
  studio,
}) => {
  await studio.open({ project: BRIDGE });
  await studio.click('category:Plates');
  await studio.click('part:p22');
  await studio.hoverWorld(1, 6, 1);
  await studio.press('Tab');
  expect((await studio.diag()).hint).toMatch(/Tab for the next {2}· {2}Shift\+Tab for the controls$/);
  await studio.press('h');
  await studio.press('Tab');
  expect((await studio.diag()).focus).toBe('close');
});

for (const [name, id] of [
  ['Select by drawing a loop', 'lasso'],
  ['Set or clear the pivot', 'pivot'],
])
  test(`"${name}" asked for in Steps leaves them, and works`, async ({ studio }) => {
    await studio.open({ project: GROUPED });
    await studio.press('w');
    await studio.press('ControlOrMeta+a');
    await studio.click('steps:open');
    await command(studio, name);
    const d = await studio.diag();
    expect([d.steps, d.sticky]).toEqual([null, { id }]);
  });

test('Move to says what really moved, with hidden pieces and without the copies of a pattern', async ({ studio }) => {
  await studio.open({ project: GROUPED });
  await studio.press('g');
  await studio.click('tree:pick:pattern:row');
  await studio.click('tree:regroup');
  await studio.click('tree:pick:group:kay');
  let d = await studio.diag();
  expect([d.toast, d.undoLabel]).toEqual([
    '1 piece moved to Kay. Copies of a pattern stay out of groups.',
    'Move 1 piece to Kay',
  ]);
  expect(['post', 'row/1/0'].map((id) => groupOf(d, id))).toEqual(['kay', null]);

  await studio.click('tree:fold:pair');
  await studio.click('tree:eye:piece:unseen');
  await studio.click('tree:pick:group:pair');
  await studio.click('tree:regroup');
  await studio.click('tree:pick:group:kay');
  d = await studio.diag();
  expect([d.toast, d.undoLabel]).toEqual(['2 pieces moved to Kay', 'Move 2 pieces to Kay']);
  // What was moved is still what is selected, so it can come out again as it went in.
  await studio.click('tree:regroup');
  await studio.click('tree:out');
  d = await studio.diag();
  expect(d.project.assemblies.find((a) => a.id === 'pair').parent).toBeUndefined();
});

test('with nothing but copies selected Move to says that they cannot be in a group', async ({ studio }) => {
  await studio.open({ project: GROUPED });
  await studio.press('g');
  await studio.press('w');
  await studio.clickWorld(-5.5, 3, 0.5);
  const { project } = await studio.diag();
  await studio.click('tree:regroup');
  await studio.click('tree:pick:group:kay');
  const d = await studio.diag();
  expect(d.toast).toBe('Copies of a pattern cannot be in a group');
  expect(d.project).toEqual(project);
});

test('a dialog that opens in the middle of a loop ends it', async ({ studio, page }) => {
  await studio.open({ project: BRIDGE });
  await studio.press('j');
  const at = await studio.screen(-3, 6, 1);
  await page.mouse.move(at.x - 120, at.y - 90);
  await page.mouse.down();
  await page.mouse.move(at.x + 120, at.y - 90, { steps: 4 });
  await page.keyboard.press('h');
  await page.mouse.move(at.x + 120, at.y + 90, { steps: 4 });
  await page.mouse.move(at.x - 120, at.y + 90, { steps: 4 });
  await page.mouse.up();
  await studio.frames();
  const d = await studio.diag();
  expect([d.modal, d.sel, d.lasso]).toEqual(['help', [], 'armed']);
});

test('the panel makes way for Steps, and Tab passes over what is only its background', async ({ studio }) => {
  await studio.open({ project: GROUPED });
  await studio.press('g');
  const seen = new Set();
  await studio.pointerAway();
  for (let i = 0; i < 60; i++) {
    await studio.press('Shift+Tab');
    seen.add((await studio.diag()).focus);
  }
  expect([...seen].filter((id) => ['tree:panel', 'tree:list'].includes(id))).toEqual([]);
  expect([...seen].some((id) => id.startsWith('tree:pick:'))).toBe(true);
  await studio.press('Escape');
  await studio.click('steps:open');
  const d = await studio.diag();
  expect(d.tree).toBeNull();
  expect(d.zones.filter((zone) => zone.id.startsWith('tree:'))).toEqual([]);
});

test('an assistant is told what is wrong with a list that is none, and with a field that is none', async ({
  studio,
  page,
}) => {
  await listenForTools(page);
  await studio.open({ project: GROUPED });
  const { project } = await studio.diag();
  for (const [input, words] of [
    [{ regroup: [{ pieces: null, to: 'kay' }] }, 'as lists of ids'],
    [{ regroup: [{ pieces: ['post'], to: 'kay' }], colour: 'red' }, 'not colour'],
    [{ remove: ['post'], force: true }, 'not force'],
  ])
    for (const dry_run of [true, false]) {
      const said = JSON.stringify(await call(studio, 'edit_brick_build', { ...input, dry_run }));
      expect(said).toContain(words);
    }
  expect((await studio.diag()).project).toEqual(project);
});
