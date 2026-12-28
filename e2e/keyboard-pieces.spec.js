// One piece picked with the keyboard alone, from the list of pieces and groups: which one is meant is framed on the build,
// Enter picks it, Shift+Enter adds it, and A opens its wheel.
import { test, expect, COLOR } from './support/studio.js';
import { build, piece } from './support/phone.js';

const THREE = build('Three', [
  piece('a', 'b22', -6, 0, 0, COLOR.coral),
  piece('b', 'b22', 0, 0, 0, COLOR.azure),
  piece('c', 'b22', 6, 0, 0, COLOR.leaf),
]);
const GROUPED = {
  ...THREE,
  version: 2,
  bricks: THREE.bricks.map((b) => (b.id === 'c' ? b : { ...b, assembly: 'g' })),
  assemblies: [{ id: 'g', name: 'Pair' }],
};
const keys = async (studio, ...list) => {
  for (const key of list) await studio.press(key);
};
const at = (d, id) => d.project.bricks.find((b) => b.id === id);

test('G and Tab go to the list, and the loose pieces open to one row each', async ({ studio }) => {
  await studio.open({ project: THREE });
  await keys(studio, 'g', 'Tab');
  let d = await studio.diag();
  expect(d.focus).toBe('tree:pick:loose:');
  expect(d.tree.total).toBe(1);
  await keys(studio, 'ArrowRight', 'ArrowDown');
  d = await studio.diag();
  expect(d.tree.rows.map((row) => [row.kind, row.id, row.depth, row.count])).toEqual([
    ['loose', null, 0, 3],
    ['piece', 'a', 1, 1],
    ['piece', 'b', 1, 1],
    ['piece', 'c', 1, 1],
  ]);
  expect(d.focus).toBe('tree:pick:piece:a');
  await expect(studio.page.locator('#a11y')).toHaveText('Brick 2 × 2, Coral, X -6, Y 0, Z 0, 1 piece');
  await studio.press('ArrowLeft');
  expect((await studio.diag()).focus).toBe('tree:pick:loose:');
  await studio.press('ArrowLeft');
  expect((await studio.diag()).tree.total).toBe(1);
});
test('the piece that is meant is framed, and nothing is once the focus has gone', async ({ studio }) => {
  await studio.open({ project: THREE });
  await keys(studio, 'g', 'Tab', 'ArrowRight', 'ArrowDown');
  const framed = async () => (await studio.diag()).tree.framed;
  expect(await framed()).toMatchObject({ x: -6, x2: -4, z: 0, z2: 2 });
  await studio.press('ArrowDown');
  expect(await framed()).toMatchObject({ x: 0, x2: 2 });
  await studio.press('Enter');
  expect((await studio.diag()).sel).toEqual(['b']);
  await studio.press('ArrowDown');
  expect(await framed()).toMatchObject({ x: 6, x2: 8 });
  expect((await studio.diag()).sel).toEqual(['b']);
  await studio.press('w');
  expect(await framed()).toBeNull();
});
test('Enter picks one, Shift+Enter adds another, and after W the arrows move them', async ({ studio }) => {
  await studio.open({ project: THREE });
  await keys(studio, 'g', 'Tab', 'ArrowRight', 'ArrowDown', 'Enter', 'ArrowDown', 'ArrowDown', 'Shift+Enter');
  let d = await studio.diag();
  expect(d.sel).toEqual(['a', 'c']);
  expect(d.hint).toMatch(/W, then arrows move/);
  await keys(studio, 'w', 'ArrowDown');
  d = await studio.diag();
  expect(d.focus).toBeNull();
  expect(d.sel).toEqual(['a', 'c']);
  expect([at(d, 'a').z, at(d, 'b').z, at(d, 'c').z]).toEqual([1, 0, 1]);
  // And Tab goes back to the row that had the focus.
  await studio.press('Tab');
  expect((await studio.diag()).focus).toBe('tree:pick:piece:c');
});
test('A opens the wheel of the piece, and its keys work on that one alone', async ({ studio }) => {
  await studio.open({ project: GROUPED });
  await keys(studio, 'g', 'Tab', 'ArrowRight', 'ArrowDown', 'ArrowDown', 'a');
  let d = await studio.diag();
  expect(d.wheel).toMatchObject({ id: 'b', ring: false });
  expect(d.focus).toBeNull();
  await studio.press('r');
  await studio.press(']');
  d = await studio.diag();
  expect([at(d, 'b').r, at(d, 'b').y, at(d, 'a').r, at(d, 'a').y]).toEqual([1, 1, 0, 0]);
  await keys(studio, 'Escape', 'Tab');
  d = await studio.diag();
  expect(d.wheel).toBeNull();
  expect(d.focus).toBe('tree:pick:piece:b');
});
test('A on a group or on a hidden piece says why, and with one piece selected it needs no list', async ({ studio }) => {
  await studio.open({ project: GROUPED });
  await keys(studio, 'g', 'Tab', 'a');
  let d = await studio.diag();
  expect(d.wheel).toBeNull();
  expect(d.toast).toBe('The wheel is for one piece. Open the group to get to it.');
  await studio.click('tree:eye:loose:');
  await keys(studio, 'End', 'a');
  d = await studio.diag();
  expect(d.wheel).toBeNull();
  expect(d.toast).toBe('These pieces are hidden. Show them to select them.');
  await keys(studio, 'Home', 'ArrowRight', 'ArrowDown', 'Enter', 'g', 'a');
  expect((await studio.diag()).wheel).toMatchObject({ id: 'a' });
});
test('a piece out of sight comes into sight when its row is reached', async ({ studio }) => {
  const project = build('Far', [piece('a', 'b22', -14, 0, -14, COLOR.coral), piece('b', 'b22', 13, 0, 13, COLOR.leaf)]);
  await studio.open({ project });
  for (let i = 0; i < 7; i++) await studio.click('plus');
  await studio.pointerAway();
  await keys(studio, 'g', 'Tab', 'ArrowRight', 'ArrowDown', 'ArrowDown', 'a');
  await studio.settled();
  const { wheel } = await studio.diag(),
    { width, height } = studio.viewport();
  expect(wheel.id).toBe('b');
  expect(wheel.x).toBeGreaterThan(280);
  expect(wheel.x).toBeLessThan(width);
  expect(wheel.y).toBeGreaterThan(80);
  expect(wheel.y).toBeLessThan(height - 100);
});
test.describe('in a narrow window', () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test('A puts the list away, so that the whole wheel is in sight', async ({ studio }) => {
    await studio.open({ project: THREE });
    await keys(studio, 'g', 'Tab', 'ArrowRight', 'ArrowDown', 'a');
    const d = await studio.diag();
    expect(d.wheel).toMatchObject({ id: 'a' });
    expect(d.tree).toBeNull();
  });
});
for (const [width, height] of [
  [320, 568],
  [390, 844],
  [844, 390],
])
  test.describe(`${width} by ${height}`, () => {
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: true });
    for (const view of ['front', 'left', 'top'])
      test(`seen from the ${view} the camera stays near and shows the piece of the row`, async ({ studio }) => {
        const at = [-14, 0, 13],
          bricks = at.flatMap((x) => at.map((z) => piece(`${x}/${z}`, 'b22', x, 0, z, COLOR.coral)));
        await studio.open({ project: build('Tower', [...bricks, piece('high', 'b22', 5, 60, 5, COLOR.leaf)]) });
        await studio.page.evaluate(async (id) => (await import('./src/studio/actions.js')).action(id), `view:${view}`);
        await studio.settled();
        const from = () => studio.page.evaluate(async () => (await import('./src/studio/stage.js')).world.view());
        const { position, target } = await from(),
          before = Math.hypot(...position.map((v, i) => v - target[i]));
        await keys(studio, 'g', 'Tab', 'ArrowRight');
        for (const { id, x, y, z } of [...bricks, { id: 'high', x: 5, y: 60, z: 5 }]) {
          await studio.press('ArrowDown');
          await studio.settled();
          const d = await studio.diag(),
            panel = d.zones.find((zone) => zone.id === 'tree:panel'),
            p = await studio.screen(x + 1, y + 3, z + 1),
            name = `${id} at ${p.x.toFixed()}, ${p.y.toFixed()}`;
          expect(d.focus).toBe(`tree:pick:piece:${id}`);
          const eye = (await from()).position,
            to = [x + 1, (y + 3) * 0.4, z + 1];
          expect(Math.hypot(...eye.map((v, i) => v - to[i])), name).toBeLessThan(1.6 * before);
          expect(p.x > 0 && p.x < width && p.y > 0 && p.y < height, name).toBe(true);
          expect(p.x > panel.x && p.x < panel.x + panel.w && p.y > panel.y, name).toBe(false);
        }
      });
    test('the piece of the row with the focus is beside the open list and not behind it', async ({ studio }) => {
      const at = [-14, 0, 13],
        bricks = at.flatMap((x) => at.map((z) => piece(`${x}/${z}`, 'b22', x, 0, z, COLOR.coral)));
      await studio.open({ project: build('Nine', bricks) });
      await keys(studio, 'g', 'Tab', 'ArrowRight');
      for (const b of bricks) {
        await studio.press('ArrowDown');
        const d = await studio.diag(),
          panel = d.zones.find((z) => z.id === 'tree:panel'),
          { x, z } = b;
        expect(d.focus).toBe(`tree:pick:piece:${b.id}`);
        for (const corner of [
          [x, 0, z],
          [x + 2, 0, z],
          [x, 0, z + 2],
          [x + 2, 0, z + 2],
          [x + 1, 3, z + 1],
        ]) {
          const p = await studio.screen(...corner),
            name = `${b.id} at ${p.x.toFixed()}, ${p.y.toFixed()}`;
          expect(p.x > 0 && p.x < width && p.y > 0 && p.y < height, name).toBe(true);
          expect(p.x > panel.x && p.x < panel.x + panel.w && p.y > panel.y, name).toBe(false);
        }
      }
    });
  });
test('G and then Tab go to the list straight after a piece was placed with the keys', async ({ studio }) => {
  await studio.open({ project: THREE });
  await keys(studio, 'Enter', 'Enter');
  let d = await studio.diag();
  const { pieces } = d;
  expect(d.aim).not.toBeNull();
  await studio.press('g');
  d = await studio.diag();
  expect([d.tree !== null, d.aim]).toEqual([true, null]);
  await studio.press('Tab');
  d = await studio.diag();
  expect(d.focus).toMatch(/^tree:/);
  await keys(studio, 'ArrowDown', 'Enter');
  d = await studio.diag();
  expect(d.pieces).toBe(pieces);
});
