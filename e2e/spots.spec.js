// Tab with a piece in hand: it goes round the places near the pointer where the piece could go, and says which of how many.
// With nothing in the hand it moves the focus, as camera-keys.spec.js tests.
import { test, expect, COLOR } from './support/studio.js';
import { build, piece } from './support/move.js';
import { LIMIT } from '../dist/src/model.js';

// A deck on two pillars: over it, under it and on the plate below are all near the pointer.
const BRIDGE = build([
  piece('left', 'b22', -4, 0, 0, COLOR.coral),
  piece('right', 'b22', 2, 0, 0, COLOR.coral),
  piece('deck', 'b24', -4, 3, 0, COLOR.azure),
  piece('end', 'b24', 0, 3, 0, COLOR.azure),
]);
const added = (d) => d.project.bricks.find((b) => !BRIDGE.bricks.some((o) => o.id === b.id));

async function point(studio) {
  await studio.open({ project: BRIDGE });
  await studio.click('category:Plates');
  await studio.click('part:p22');
  await studio.hoverWorld(1, 6, 1);
}

test('Tab goes round every spot and back to the first, and a click places the one that is shown', async ({
  studio,
}) => {
  await point(studio);
  let d = await studio.diag();
  const plain = d.snapWhy;
  expect(d.snap).toBeNull();
  await studio.press('Tab');
  d = await studio.diag();
  expect(d.focus).toBeNull();
  const { n } = d.snap;
  expect(d.snap.i).toBe(2);
  expect(n).toBeGreaterThan(3);
  const said = new Set();
  for (let i = 2; i <= n; i++) {
    d = await studio.diag();
    expect(d.snap).toEqual({ i, n });
    expect(d.snapWhy).toMatch(new RegExp(`^${i} of ${n}: `));
    expect(d.hint).toMatch(/Tab for the next/);
    said.add(d.snapWhy);
    await studio.press('Tab');
  }
  d = await studio.diag();
  expect(d.snap).toEqual({ i: 1, n });
  expect(d.snapWhy).toBe(`1 of ${n}: ${plain}`);
  expect(d.history.undo).toBe(0);
  // On to one that is not the first, and there it goes.
  await studio.press('Tab');
  const { x, y } = await studio.screen(1, 6, 1);
  await studio.page.mouse.move(x + 1, y);
  await studio.page.mouse.click(x + 1, y);
  await studio.frames();
  d = await studio.diag();
  const chosen = added(d);
  expect(d.history.undo).toBe(1);
  expect([chosen.x, chosen.y, chosen.z]).not.toEqual([0, 6, 0]);
  expect(d.snap, 'the next piece starts at the first spot again').toBeNull();
});
test('without Tab a click places what it always did', async ({ studio }) => {
  await point(studio);
  await studio.clickWorld(1, 6, 1);
  const at = added(await studio.diag());
  expect([at.x, at.y, at.z, at.r]).toEqual([0, 6, 0, 0]);
});
test('Tab is the focus again after a click on a control, with one spot, with the focus on, and with Shift', async ({
  studio,
}) => {
  await point(studio);
  await studio.press('Shift+Tab');
  let d = await studio.diag();
  expect(d.focus).toBe('help');
  expect(d.snap).toBeNull();
  await studio.press('Tab');
  d = await studio.diag();
  expect(d.focus).toBe(d.zones[0].id);
  await studio.press('Escape');
  // The empty plate far from anything is one place.
  await studio.hoverWorld(12, 0, 12);
  await studio.press('Tab');
  expect((await studio.diag()).focus).not.toBeNull();
  await studio.press('Escape');
  await studio.click('part:p24');
  await studio.press('Tab');
  d = await studio.diag();
  expect(d.focus, 'the hand is on the controls').not.toBeNull();
  expect(d.snap).toBeNull();
});
test('after a click on the build Tab goes on to the next spot, also where a control had the focus', async ({
  studio,
}) => {
  await point(studio);
  await studio.clickWorld(1, 6, 1);
  expect((await studio.diag()).pieces).toBe(5);
  await studio.press('Tab');
  let d = await studio.diag();
  expect(d.focus).toBeNull();
  expect(d.snap.i).toBe(2);
  expect(d.hint).toMatch(/Tab for the next/);
  // Shift+Tab goes to the controls, as the hint says, and a click on the build comes back from them.
  await studio.press('Shift+Tab');
  expect((await studio.diag()).focus).not.toBeNull();
  await studio.clickWorld(1, 7, 1);
  await studio.press('Tab');
  d = await studio.diag();
  expect(d.focus).toBeNull();
  expect(d.snap.i).toBe(2);
});
test('a turn, another piece, Alt and moving away all start afresh', async ({ studio, page }) => {
  await point(studio);
  const afresh = async (act) => {
    await studio.hoverWorld(12, 0, 12);
    await studio.hoverWorld(1, 6, 1);
    await studio.press('Tab');
    expect((await studio.diag()).snap).not.toBeNull();
    await act();
    expect((await studio.diag()).snap).toBeNull();
  };
  await afresh(() => studio.press('r'));
  await afresh(() => studio.press(']'));
  await studio.press('[');
  await afresh(() => studio.hoverWorld(-10, 0, 10));
  await afresh(async () => {
    await page.keyboard.down('Alt');
    await studio.frames();
  });
  await page.keyboard.up('Alt');
});
test('Tab works on a piece that is being moved too', async ({ studio }) => {
  await studio.open({ project: { ...BRIDGE, bricks: [...BRIDGE.bricks, piece('hand', 'p22', 10, 0, 8, COLOR.leaf)] } });
  await studio.press('v');
  await studio.clickWorld(11, 1, 9);
  await studio.clickSlot('move');
  await studio.hoverWorld(1, 6, 1);
  await studio.press('Tab');
  const { snap } = await studio.diag();
  expect(snap.i).toBe(2);
  const { x, y } = await studio.screen(1, 6, 1);
  await studio.page.mouse.click(x, y);
  await studio.frames();
  const d = await studio.diag(),
    hand = d.project.bricks.find((b) => b.id === 'hand');
  expect(d.pieces).toBe(5);
  expect(d.undoLabel).not.toBeNull();
  expect([hand.x, hand.y, hand.z]).not.toEqual([10, 0, 8]);
  expect([hand.x, hand.y, hand.z]).not.toEqual([0, 6, 0]);
});
test('a full build has no spot for another piece, so there Tab is the focus', async ({ studio }) => {
  const many = Array.from({ length: LIMIT }, (_, i) =>
    piece(`p${i}`, 'b11', (i % 32) - 16, Math.floor(i / 1024) * 3, (Math.floor(i / 32) % 32) - 16, COLOR.coral),
  );
  await studio.open({ project: build(many) });
  await studio.hoverWorld(2, 12, 2);
  await studio.press('Tab');
  const d = await studio.diag();
  expect(d.snap).toBeNull();
  expect(d.focus).not.toBeNull();
});
