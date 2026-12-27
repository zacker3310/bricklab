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
