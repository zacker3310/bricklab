// Copy, Cut and Paste, and the keys that the palette shows beside its commands, with any tool in hand.
import { expect } from './support/studio.js';
import { build, piece } from './support/phone.js';
import { test, textSeen, form, inline } from './support/panels.js';

const TWO = build('Two', [piece('a', 'b22', 0, 0, 0, '#ef6454'), piece('b', 'b22', 0, 3, 0, '#397bd6')]);
const bricks = async (studio) => (await studio.diag()).project.bricks;

test('Copy and Paste put copies beside, selected, as one step of undo', async ({ studio }) => {
  await studio.open({ project: TWO });
  await studio.press('w');
  await studio.press('ControlOrMeta+a');
  await studio.press('ControlOrMeta+c');
  expect((await bricks(studio)).length).toBe(2);
  await studio.press('ControlOrMeta+v');
  const d = await studio.until((d) => d.pieces === 4, 'the copies to stand there');
  expect(d.sel).toEqual(d.project.bricks.slice(2).map((b) => b.id));
  expect(d.undoLabel).toBe('Paste 2 pieces');
  const [a, b, c, e] = d.project.bricks;
  expect([c.y, e.y - c.y]).toEqual([a.y, b.y - a.y]);
  expect(Math.abs(c.x - a.x) + Math.abs(c.z - a.z)).toBe(2);
  await studio.press('ControlOrMeta+z');
  expect((await bricks(studio)).length).toBe(2);
  expect(await textSeen(studio)).toEqual(expect.arrayContaining(['2 pieces copied. Paste puts them down.']));
});

test('Cut takes the pieces away, and Paste brings them into the build that is open then', async ({ studio, page }) => {
  await studio.open({ project: TWO });
  await studio.press('w');
  await studio.press('ControlOrMeta+a');
  await studio.press('ControlOrMeta+x');
  await studio.until((d) => d.pieces === 0, 'the pieces to go');
  await studio.press('ControlOrMeta+z');
  await studio.until((d) => d.pieces === 2, 'the pieces to come back');
  await studio.press('ControlOrMeta+k');
  await page.keyboard.type('New Build');
  await page.keyboard.press('Enter');
  await studio.until((d) => d.pieces === 0, 'an empty plate');
  await studio.press('ControlOrMeta+v');
  const d = await studio.until((d) => d.pieces === 2, 'the pieces on the new plate');
  expect(d.sel.length).toBe(2);
  expect(d.project.bricks.map((b) => [b.x, b.y, b.z])).toEqual([
    [0, 0, 0],
    [0, 3, 0],
  ]);
});

test('with Build in hand the keys do what the palette says beside them', async ({ studio, page }) => {
  await studio.open({ project: TWO });
  await studio.press('ControlOrMeta+a');
  await studio.until((d) => d.sel.length === 2 && d.tool === 'transform', 'everything to be selected');
  await studio.press('b');
  await studio.press('ControlOrMeta+g');
  await studio.until((d) => d.project.assemblies.length === 1, 'a group');
  await studio.press('b');
  await studio.press('ControlOrMeta+d');
  await studio.until((d) => d.pieces === 4, 'copies');
  await studio.press('b');
  // What is about to go is shown first, also to a key that is held down.
  await page.keyboard.down('Delete');
  for (let i = 0; i < 5; i++) await page.keyboard.down('Delete');
  await page.keyboard.up('Delete');
  await studio.frames();
  expect((await studio.diag()).pieces).toBe(4);
  await studio.press('Delete');
  await studio.until((d) => d.pieces === 2, 'the copies to go');
  await studio.press('b');
  await studio.press('Delete');
  const d = await studio.diag();
  expect([d.pieces, d.tool]).toEqual([2, 'build']);
  expect(await textSeen(studio)).toContain('Select some pieces with the Move Tool first');
});

test('Paste with Build in hand shows what came, and with nothing copied it says so and leaves the tool', async ({
  studio,
}) => {
  await studio.open({ project: TWO });
  await studio.press('ControlOrMeta+v');
  let d = await studio.diag();
  expect([d.pieces, d.tool]).toEqual([2, 'build']);
  expect(await textSeen(studio)).toContain('Copy or cut some pieces first');
  await studio.press('ControlOrMeta+a');
  await studio.press('ControlOrMeta+c');
  await studio.press('b');
  await studio.press('ControlOrMeta+v');
  d = await studio.until((now) => now.pieces === 4, 'the copies');
  expect([d.sel.length, d.tool]).toEqual([2, 'transform']);
  expect(await textSeen(studio)).toContain('2 pieces pasted');
});

test('Cut and Copy take the hidden pieces of a whole group along and say so, and the group is a group again', async ({
  studio,
}) => {
  const { bricks: made, ...rest } = TWO;
  const wing = { ...rest, assemblies: [{ id: 'g', name: 'Wing' }] };
  await studio.open({ project: { ...wing, bricks: made.map((b) => ({ ...b, assembly: 'g' })) } });
  await studio.press('w');
  await studio.clickWorld(1, 6, 1);
  await studio.until((d) => d.sel.length === 2, 'the group');
  // One of the two is hidden by itself.
  await studio.clickWorld(1, 6, 1, { modifiers: ['Alt'] });
  await studio.until((d) => d.sel.length === 1, 'one piece of it');
  await studio.press('ControlOrMeta+k');
  await studio.page.keyboard.type('Hide Selection');
  await studio.page.keyboard.press('Enter');
  await studio.until((d) => d.sel.length === 0, 'it to be hidden');
  await studio.clickWorld(1, 3, 1);
  await studio.until((d) => d.sel.length === 1, 'the rest of the group');
  await studio.press('ControlOrMeta+x');
  await studio.until((d) => d.pieces === 0, 'the whole group to go');
  expect(await textSeen(studio)).toContain('2 pieces cut, 1 of them hidden. Paste puts them down.');
  await studio.press('ControlOrMeta+v');
  const d = await studio.until((d) => d.pieces === 2, 'the group again');
  expect(d.project.assemblies.map((a) => a.name)).toEqual(['Wing']);
  expect(new Set(d.project.bricks.map((b) => b.assembly))).toEqual(new Set([d.project.assemblies[0].id]));
  expect(d.sel.length).toBe(2);
});

const PAIR = {
  ...{ format: 'bricklab', version: 1, name: 'Pair' },
  bricks: [
    { id: 'a', part: 'b22', x: 0, y: 0, z: 0, r: 0, color: '#ef6454' },
    { id: 'b', part: 'b22', x: -6, y: 0, z: 0, r: 0, color: '#397bd6' },
  ],
};
test('with the wheel open Cmd and a letter do what they do without it, on its piece', async ({ studio }) => {
  await studio.open({ project: PAIR });
  await studio.press('v');
  const wheel = async () => {
    await studio.clickWorld(-5, 3, 1);
    await studio.until((d) => d.wheel?.id === 'b', 'the wheel');
  };
  await wheel();
  await studio.press('ControlOrMeta+c');
  expect((await studio.diag()).wheel?.id).toBe('b');
  await studio.press('ControlOrMeta+x');
  let d = await studio.until((d) => d.pieces === 1, 'it to be cut');
  expect([d.wheel, d.project.bricks[0].id, d.undoLabel]).toEqual([null, 'a', 'Cut 1 piece']);
  await studio.press('ControlOrMeta+v');
  d = await studio.until((d) => d.pieces === 2, 'it to be pasted');
  expect(d.project.bricks[1]).toMatchObject({ part: 'b22', x: -6, y: 0, z: 0, color: '#397bd6' });
  await studio.press('ControlOrMeta+z');
  await studio.press('ControlOrMeta+z');
  await studio.until((d) => d.pieces === 2 && d.project.bricks.some((b) => b.id === 'b'), 'both as they were');
  await studio.press('Escape');
  await studio.press('v');
  await wheel();
  await studio.press('ControlOrMeta+d');
  d = await studio.until((d) => d.pieces === 3, 'the copy');
  expect([d.wheel, d.carry, d.sel.length]).toEqual([null, null, 1]);
  await studio.press('ControlOrMeta+z');
  await studio.press('v');
  await studio.press('Escape');
  await wheel();
  await studio.press('ControlOrMeta+a');
  d = await studio.until((d) => d.sel.length === 2, 'all of it');
  expect([d.wheel, d.tool]).toEqual([null, 'select']);
  // The browser's own, such as Cmd+R and Cmd+P, are nobody's here.
  await studio.press('Escape');
  await wheel();
  const { project } = await studio.diag();
  await studio.press('ControlOrMeta+m');
  await studio.press('ControlOrMeta+u');
  d = await studio.diag();
  expect([d.wheel?.id, d.carry, d.project]).toEqual(['b', null, project]);
  // Plain letters stay the wheel's.
  await studio.press('x');
  await studio.until((d) => d.pieces === 1, 'the wheel to delete it');
});

test('with the wheel of the Build Tool Cmd+X cuts its piece too', async ({ studio }) => {
  await studio.open({ project: PAIR });
  await studio.clickWorld(-5, 3, 1, { button: 'right' });
  await studio.until((d) => d.wheel?.id === 'b', 'the wheel');
  await studio.press('ControlOrMeta+x');
  await studio.until((d) => d.pieces === 1, 'it to be cut');
  await studio.press('ControlOrMeta+v');
  await studio.until((d) => d.pieces === 2, 'it to be pasted');
});

test('Ctrl+Y is Redo', async ({ studio }) => {
  await studio.open();
  await studio.clickWorld(2, 0, 1);
  await studio.press('Control+z');
  await studio.until((d) => d.pieces === 0, 'the piece to go');
  await studio.press('Control+y');
  await studio.until((d) => d.pieces === 1, 'the piece to come back');
});

test('in a field the same keys are for its text', async ({ studio, page }) => {
  await studio.open({ project: TWO });
  await studio.press('w');
  await studio.press('ControlOrMeta+a');
  await studio.press('ControlOrMeta+c');
  await studio.click('field:x');
  await expect(inline(page)).toBeFocused();
  await page.keyboard.type('12');
  for (const key of ['a', 'x', 'v']) await page.keyboard.press(`ControlOrMeta+${key}`);
  await expect(inline(page)).toHaveValue('12');
  expect((await studio.diag()).pieces).toBe(2);
  await page.keyboard.press('Escape');
  await studio.press('ControlOrMeta+k');
  await page.keyboard.type('Set Position');
  await page.keyboard.press('Enter');
  await expect(form(page)).toHaveCount(1);
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('Delete');
  expect((await studio.diag()).pieces).toBe(2);
});

// One key is one step or none, whatever else is in hand, and Undo has the build to the letter.
const LINKED = {
  ...{ format: 'bricklab', version: 6, name: 'Linked', plate: 32 },
  bricks: [
    { id: 'tower', part: 'b22', x: -1, y: 0, z: 5, r: 0, color: '#ef6454' },
    { id: 'w/1/0', part: 'b22', x: -1, y: 0, z: -7, r: 2, color: '#ef6454', feature: 'w' },
  ],
  features: [{ id: 'w', name: 'Two', kind: 'circular', sources: ['tower'], count: '2', cx: '0', cz: '0' }],
};
const steps = async (studio, keys) => {
  for (const key of keys) {
    const before = await studio.diag();
    await studio.press(`ControlOrMeta+${key}`);
    const after = await studio.diag();
    expect(after.history.undo - before.history.undo, key).toBeLessThanOrEqual(1);
    if (after.history.undo === before.history.undo) {
      expect(after.project, key).toEqual(before.project);
      continue;
    }
    await studio.press('ControlOrMeta+z');
    expect((await studio.diag()).project, `${key} undone`).toEqual(before.project);
    await studio.press('ControlOrMeta+Shift+z');
    expect((await studio.diag()).project, `${key} done again`).toEqual(after.project);
  }
};

test('the keys on the source of a linked pattern and on one of its copies', async ({ studio }) => {
  await studio.open({ project: LINKED });
  const { project } = await studio.until((d) => d.pieces === 2, 'the copy');
  const copy = project.bricks.find((b) => b.id !== 'tower');
  await studio.press('v');
  await studio.clickWorld(copy.x + 1, 3, copy.z + 1);
  await studio.until((d) => d.wheel?.id === copy.id, 'the wheel on a copy');
  await studio.press('ControlOrMeta+x');
  expect((await studio.diag()).project).toEqual(project);
  await studio.press('Escape');
  await studio.press('w');
  await studio.clickWorld(0, 3, 6);
  await studio.until((d) => d.sel.join() === 'tower', 'the source');
  await steps(studio, ['c', 'v', 'd', 'a', 'c', 'x', 'v', 'g']);
});

test('while a piece is carried the keys leave the build and the piece as they are', async ({ studio }) => {
  await studio.open({ project: PAIR });
  await studio.press('v');
  await studio.clickWorld(-5, 3, 1);
  await studio.until((d) => d.wheel?.id === 'b', 'the wheel');
  await studio.press('ControlOrMeta+c');
  await studio.press('m');
  await studio.until((d) => d.carry?.mode === 'move', 'it to be carried');
  for (const key of ['ControlOrMeta+c', 'ControlOrMeta+x', 'ControlOrMeta+d', 'ControlOrMeta+a', 'Delete'])
    await studio.press(key);
  const d = await studio.diag();
  expect([d.carry?.mode, d.project]).toEqual(['move', PAIR]);
});

test('with symmetry on the keys take and put down both sides as one step', async ({ studio }) => {
  await studio.open({ project: { ...PAIR, bricks: [PAIR.bricks[1], { ...PAIR.bricks[1], id: 'c', x: 4 }] } });
  await studio.press('y');
  await studio.press('v');
  await studio.clickWorld(-5, 3, 1);
  await studio.until((d) => d.wheel?.id === 'b', 'the wheel');
  await studio.press('ControlOrMeta+x');
  await studio.until((d) => d.pieces === 0, 'both to be cut');
  await studio.press('ControlOrMeta+v');
  await studio.until((d) => d.pieces === 2, 'both to come back');
  await steps(studio, ['c', 'd', 'x', 'v', 'a', 'g']);
});

test('a key that is refused with the wheel open leaves the wheel and what was selected', async ({ studio }) => {
  const { bricks } = PAIR;
  const project = { ...PAIR, version: 4, bricks: [...bricks, { ...bricks[0], id: 'l', x: 6, locked: true }] };
  await studio.open({ project });
  await studio.press('w');
  await studio.clickWorld(1, 3, 1);
  await studio.clickWorld(-5, 3, 1, { modifiers: ['Shift'] });
  await studio.until((d) => d.sel.length === 2, 'two of them');
  await studio.clickWorld(7, 3, 1, { button: 'right' });
  await studio.until((d) => d.wheel?.id === 'l', 'the wheel on the locked one');
  await studio.press('ControlOrMeta+x');
  let d = await studio.diag();
  expect([d.wheel?.id, [...d.sel].sort(), d.pieces]).toEqual(['l', ['a', 'b'], 3]);
  // Grouping is about what is selected, where something is.
  await studio.press('ControlOrMeta+g');
  d = await studio.until((d) => d.project.assemblies?.length === 1, 'the group');
  expect(d.project.bricks.filter((b) => b.assembly).map((b) => b.id)).toEqual(['a', 'b']);
});

for (const [what, key, more] of [
  ['Cut on a locked piece', 'x', { locked: true }],
  ['Group on one piece', 'g', {}],
])
  test(`${what}, refused with the wheel open, leaves the tool, the wheel and the selection`, async ({ studio }) => {
    const { bricks } = PAIR;
    await studio.open({ project: { ...PAIR, version: 4, bricks: [bricks[1], { ...bricks[0], ...more }] } });
    await studio.press('b');
    await studio.clickWorld(1, 3, 1, { button: 'right' });
    const before = await studio.until((d) => d.wheel?.id === 'a', 'the wheel');
    await studio.press(`ControlOrMeta+${key}`);
    await studio.frames();
    const d = await studio.diag();
    expect([d.tool, d.wheel, d.sel, d.project]).toEqual([before.tool, before.wheel, before.sel, before.project]);
  });
