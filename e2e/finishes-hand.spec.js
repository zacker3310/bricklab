// Choosing a finish: the buttons under all the colours, for the piece in hand and for one the paint ring is out for, and
// the commands, for a selection as well.
import { test, expect, COLOR, LATER_COLOR } from './support/studio.js';
import { openWheel, pickSlot } from './support/wheel.js';
import { build, clickPiece } from './support/move.js';
import { palette, highlighted } from './support/panels.js';

async function command(studio, name) {
  await studio.press('ControlOrMeta+K');
  await studio.page.keyboard.type(name);
  await expect(highlighted(studio.page)).toHaveText([name]);
  await studio.page.keyboard.press('Enter');
  await expect(palette(studio.page)).toHaveCount(0);
  await studio.frames();
}
const piece = (id, x, color, more = {}) => ({ id, part: 'b24', x, y: 0, z: 0, r: 0, color, ...more });
const finishes = async (studio) => (await studio.diag()).project.bricks.map((b) => b.finish);
// The finishes that the catalog's pieces and its colours are drawn in, and that of the ghost.
const looks = (studio) =>
  studio.page.evaluate(async () => {
    const { hud, world } = await import('./src/studio/stage.js'),
      of = (kind) => [...new Set(hud.items.filter((it) => it.kind === kind).map((it) => it.finish ?? 'solid'))].join();
    return {
      pieces: of('piece'),
      swatches: of('swatch'),
      ghost: [...world.ghosts].find(([, m]) => m === world.ghost.material)[0] ?? 'solid',
    };
  });

test('a finish chosen on the page is in hand, is seen before it is placed, stays with every colour, and is gone after a reload', async ({
  studio,
}) => {
  await studio.open();
  expect(await looks(studio)).toEqual({ pieces: 'solid', swatches: 'solid', ghost: 'solid' });
  await studio.click('colours');
  await studio.click('finish:transparent');
  let d = await studio.diag();
  expect(d.palette, 'the page stays for a colour').toEqual({ wheel: false, page: 0 });
  expect(d.hand.finish).toBe('transparent');
  expect(d.history.undo).toBe(0);
  await studio.click(`color:${COLOR.azure}`);
  await studio.hoverWorld(0, 0, 0);
  expect(await looks(studio)).toEqual({ pieces: 'transparent', swatches: 'transparent', ghost: 'transparent' });
  await studio.clickWorld(0, 0, 0);
  await studio.click(`color:${COLOR.coral}`);
  await studio.clickWorld(6, 0, 6);
  await studio.click('colours');
  await studio.click('finish:metallic');
  await studio.press('Escape');
  await studio.clickWorld(-6, 0, 6);
  await studio.click('colours');
  await studio.click('finish:solid');
  await studio.press('Escape');
  await studio.clickWorld(-6, 0, -6);
  d = await studio.until((now) => now.pieces === 4, 'four pieces');
  expect(d.project.bricks.map((b) => [b.color, b.finish])).toEqual([
    [COLOR.azure, 'transparent'],
    [COLOR.coral, 'transparent'],
    [COLOR.coral, 'metallic'],
    [COLOR.coral, undefined],
  ]);
  expect('finish' in d.project.bricks[3]).toBe(false);
  await command(studio, 'Finish: Metal');
  expect((await studio.diag()).hand.finish).toBe('metallic');
  await studio.reload();
  d = await studio.diag();
  expect(d.hand.finish).toBeUndefined();
  expect(d.project.bricks.map((b) => b.finish)).toEqual(['transparent', 'transparent', 'metallic', undefined]);
});

test('from the ring the buttons give that piece the finish, a step each, and paint changes the colour alone', async ({
  studio,
}) => {
  await studio.open({ project: build([piece('a', -8, COLOR.coral), piece('b', 4, COLOR.azure)]) });
  await studio.click('tool:select');
  await openWheel(studio, 'a');
  await pickSlot(studio, 'paint');
  await studio.click('wheelcolor:all');
  await studio.click('finish:metallic');
  let d = await studio.until((now) => now.history.undo === 1, 'the finish');
  expect(await finishes(studio)).toEqual(['metallic', undefined]);
  expect(d.undoLabel).toBe('Change the finish of Brick 2 × 4');
  expect(d.palette).toEqual({ wheel: true, page: 0 });
  expect(d.hand.finish, 'the piece in hand is as it was').toBeUndefined();
  // Again it has nothing to do.
  await studio.click('finish:metallic');
  expect((await studio.diag()).history.undo).toBe(1);
  await studio.click(`wheelcolor:${LATER_COLOR.plum}`);
  d = await studio.until((now) => now.history.undo === 2, 'the paint');
  expect(d.project.bricks[0]).toMatchObject({ color: LATER_COLOR.plum, finish: 'metallic' });
  await studio.press('Control+z');
  await studio.press('Control+z');
  await studio.until((now) => now.history.undo === 0, 'both steps back');
  expect(await finishes(studio)).toEqual([undefined, undefined]);
});

test('a command gives a whole selection a finish in one step, and refuses as paint does', async ({ studio }) => {
  const project = build([
    piece('a', -8, COLOR.coral),
    piece('b', -2, COLOR.azure, { finish: 'transparent' }),
    piece('c', 4, COLOR.leaf),
    piece('d', 10, COLOR.leaf, { locked: true }),
  ]);
  await studio.open({ project });
  await studio.click('tool:transform');
  // All but the locked one.
  await studio.press('ControlOrMeta+a');
  await studio.until((d) => d.sel.length === 3, 'three pieces');
  await command(studio, 'Finish: Clear');
  let d = await studio.until((now) => now.history.undo === 1, 'the finish');
  expect(await finishes(studio)).toEqual(['transparent', 'transparent', 'transparent', undefined]);
  expect(d.undoLabel).toBe('Change the finish of 2 pieces');
  expect(d.toast).toBe('2 pieces are clear now');
  expect(d.hand.finish).toBeUndefined();
  await command(studio, 'Finish: Clear');
  d = await studio.diag();
  expect([d.toast, d.history.undo]).toEqual(['They are clear already', 1]);
  await studio.press('Control+z');
  await studio.until((now) => now.history.undo === 0, 'one undo for all');
  expect(await finishes(studio)).toEqual([undefined, 'transparent', undefined, undefined]);
  // With a locked one among them nothing changes at all.
  await clickPiece(studio, project.bricks[3], { modifiers: ['Shift'] });
  await studio.until((d) => d.sel.length === 4, 'the locked one as well');
  await command(studio, 'Finish: Metal');
  d = await studio.diag();
  expect(d.toast).toBe('1 piece is locked. Unlock it first.');
  expect(d.history.undo).toBe(0);
  expect(d.project).toEqual(project);
});

test('Move carries a clear piece as a clear one, and a copy of it is clear', async ({ studio }) => {
  await studio.open({ project: build([piece('a', -8, COLOR.coral, { finish: 'transparent' })]) });
  await studio.click('tool:select');
  for (const [slot, n] of [
    ['move', 1],
    ['copy', 2],
  ]) {
    await openWheel(studio, 'a');
    await pickSlot(studio, slot);
    await studio.hoverWorld(2, 0, 7);
    await studio.until((d) => d.carry, 'the piece to be carried');
    expect((await looks(studio)).ghost).toBe('transparent');
    await studio.clickWorld(slot === 'move' ? 2 : -9, 0, slot === 'move' ? 7 : -7);
    const d = await studio.until((now) => now.history.undo === n, `${slot} to land`);
    expect(d.project.bricks.map((b) => b.finish)).toEqual(Array(n).fill('transparent'));
  }
});

test('a copy that a pattern makes takes no finish of its own, and all of them take that of their source', async ({
  studio,
}) => {
  const source = piece('a', -8, COLOR.coral);
  await studio.open({ project: build([source]) });
  await studio.press('w');
  await clickPiece(studio, source);
  await studio.click('xf:around');
  await studio.page.locator('.form button[type="submit"], form button[type="submit"]').click();
  const { project } = await studio.until((d) => d.pieces === 4, 'three copies');
  await studio.press('Escape');
  const copy = project.bricks.find((b) => b.id !== 'a');
  await clickPiece(studio, copy);
  await studio.until((d) => d.sel.length === 1 && d.sel[0] === copy.id, 'the copy alone');
  await command(studio, 'Finish: Metal');
  const d = await studio.diag();
  expect(d.toast).toBe('This piece comes from a pattern. Edit its source, or dissolve the pattern first.');
  expect(d.project).toEqual(project);
  await clickPiece(studio, source);
  await studio.until((now) => now.sel[0] === 'a', 'the source');
  await command(studio, 'Finish: Metal');
  await studio.until((now) => now.history.undo === 2, 'the finish');
  expect(await finishes(studio)).toEqual(Array(4).fill('metallic'));
});

test('a command for the selection leaves the steps editor, which does not show it, and one for the hand does not', async ({
  studio,
}) => {
  await studio.open({ project: build([piece('a', -8, COLOR.coral), piece('b', 4, COLOR.azure)]) });
  await studio.click('steps:open');
  await studio.click('steps:edit');
  await command(studio, 'Finish: Clear');
  expect((await studio.diag()).steps).toBeTruthy();
  await command(studio, 'Finish: Solid');
  await studio.click('steps:edit');
  await studio.click('steps:close');
  await studio.press('w');
  await clickPiece(studio, piece('a', -8, COLOR.coral));
  await studio.click('steps:open');
  await studio.click('steps:edit');
  await command(studio, 'Finish: Metal');
  const d = await studio.until((now) => now.history.undo === 1, 'the finish');
  expect(d.steps).toBeFalsy();
  expect(await finishes(studio)).toEqual(['metallic', undefined]);
});

test('the buttons on the page are for the piece in hand, also while pieces are selected', async ({ studio }) => {
  const project = build([piece('a', -8, COLOR.coral), piece('b', 4, COLOR.azure)]);
  await studio.open({ project });
  await studio.press('w');
  await clickPiece(studio, project.bricks[0]);
  await studio.until((d) => d.sel.length === 1, 'the piece to be selected');
  await studio.click('colours');
  await studio.click('finish:metallic');
  let d = await studio.diag();
  expect([d.hand.finish, d.history.undo, d.sel]).toEqual(['metallic', 0, ['a']]);
  expect(d.project).toEqual(project);
  // With the page closed the command is for what is selected.
  await studio.press('Escape');
  await command(studio, 'Finish: Clear');
  d = await studio.until((now) => now.history.undo === 1, 'the finish');
  expect([d.hand.finish, ...d.project.bricks.map((b) => b.finish)]).toEqual(['metallic', 'transparent', undefined]);
});
