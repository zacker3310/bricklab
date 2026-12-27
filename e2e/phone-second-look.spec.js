// What a second look found, on a phone: the button for the next spot lays a wide plate flush on the walls, and the two mirrors
// of the Move bar are told apart.
import { test, expect, COLOR } from './support/studio.js';
import { build, piece, turnTo, view, viewWhen } from './support/phone.js';
import { test as writing, written } from './support/files.js';

const HOUSE = build('House', [
  piece('n1', 'b18', -8, 0, -3, COLOR.coral),
  piece('n2', 'b18', 0, 0, -3, COLOR.coral),
  piece('s1', 'b18', -8, 0, 2, COLOR.coral),
  piece('s2', 'b18', 0, 0, 2, COLOR.coral),
  { ...piece('w', 'b14', -8, 0, -2, COLOR.coral), r: 1 },
  { ...piece('e', 'b14', 7, 0, -2, COLOR.coral), r: 1 },
]);
test('the next spot of a wide plate on the walls is the one flush with them', async ({ studio }) => {
  await studio.open({ project: HOUSE });
  await studio.tap('sheet:toggle');
  await studio.tap('category:Plates');
  await studio.tap('part:p66');
  await studio.tapWorld(-2.5, 3, 2.5);
  let d = await viewWhen(studio, (now) => now.aim, 'the tap to aim');
  expect(d.aim.z).toBe(0);
  await studio.tap('aim:next');
  d = await view(studio);
  expect(d.snap.i).toBe(2);
  expect([d.aim.x, d.aim.y, d.aim.z]).toEqual([-5, 3, -3]);
  await studio.tap('aim:place');
  d = await viewWhen(studio, (now) => now.pieces === 7, 'the plate to be placed');
  expect(d.project.bricks.at(-1)).toMatchObject({ x: -5, y: 3, z: -3 });
});
writing('Mirror makes a copy, and Link Mirror under More asks for a linked one', async ({ studio }) => {
  await studio.open({ project: build('One', [piece('a', 'b24', -2, 0, -1, COLOR.coral)]) });
  await turnTo(studio, [320, 568]);
  await studio.tap('tool:transform');
  await studio.tapWorld(0, 3, 0);
  await viewWhen(studio, (now) => now.sel.length === 1, 'the piece to be selected');
  await studio.tap('edit:more');
  await studio.settled();
  await expect.poll(() => written(studio)).toContain('Link');
  await studio.tap('xf:reflect');
  await viewWhen(studio, (now) => now.pieces === 1, 'nothing to be copied yet');
  await expect(studio.page.locator('dialog[open]')).toContainText('Linked Mirror');
});
