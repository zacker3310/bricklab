// The lasso and the pivot on the desktop: two tools that wait for a press, which then belongs to them alone.
import { test, expect, COLOR, project, UNIT } from './support/studio.js';
import { build, piece, clickPiece, clickGround, hold, release, handle, ringDrag, spots } from './support/move.js';

const ROW = build([
  piece('a', 'b22', -10, 0, 0, COLOR.coral),
  piece('b', 'b22', -4, 0, 0, COLOR.azure),
  piece('c', 'b22', 2, 0, 0, COLOR.leaf),
  piece('d', 'b22', 8, 0, 0, COLOR.ink),
]);
// The screen point over the middle of a piece, which is what the lasso goes by.
async function middleOf(studio, id) {
  const d = await studio.settled(),
    b = d.project.bricks.find((o) => o.id === id);
  return project(d.camera, studio.viewport(), [b.x + 1, (b.y + 1.5) * UNIT, b.z + 1]);
}
// A loop round a screen point, or round several that lie in a row.
function loop(points, r = 34) {
  const x0 = Math.min(...points.map((p) => p.x)) - r,
    x1 = Math.max(...points.map((p) => p.x)) + r,
    y0 = Math.min(...points.map((p) => p.y)) - r,
    y1 = Math.max(...points.map((p) => p.y)) + r;
  return [
    { x: x0, y: y0 },
    { x: x1, y: y0 },
    { x: x1, y: y1 },
    { x: x0, y: y1 },
    { x: x0, y: y0 + 6 },
  ];
}
async function draw(studio, ids, more) {
  const path = loop(await Promise.all(ids.map((id) => middleOf(studio, id))));
  // The sides are straight, and software drawing takes a second for a frame.
  await hold(studio, path, { steps: 2, ...more });
  await release(studio);
  return studio.diag();
}

test('J arms the lasso, a loop selects the pieces whose middle is in it, and Shift adds another', async ({
  studio,
}) => {
  await studio.open({ project: ROW });
  await studio.press('j');
  let d = await studio.diag();
  expect(d.tool).toBe('transform');
  expect(d.lasso).toBe('armed');
  expect(d.sticky).toEqual({ id: 'lasso' });
  expect(d.hint).toMatch(/^Draw around the pieces/);
  expect(d.zones.some((zone) => zone.id === 'sticky:stop')).toBe(true);
  const { camera } = d;
  d = await draw(studio, ['b']);
  expect(d.sel).toEqual(['b']);
  expect(d.camera, 'the loop did not move the view').toEqual(camera);
  expect(d.lasso, 'ready for another loop').toBe('armed');
  await studio.page.keyboard.down('Shift');
  d = await draw(studio, ['d']);
  await studio.page.keyboard.up('Shift');
  expect(d.sel).toEqual(['b', 'd']);
  d = await draw(studio, ['a']);
  expect(d.sel).toEqual(['a']);
  expect(d.history.undo).toBe(0);
  await studio.press('Escape');
  d = await studio.diag();
  expect(d.lasso).toBeNull();
  expect(d.sel, 'Esc stops the lasso and keeps what it took').toEqual(['a']);
  expect(d.gizmo.length).toBeGreaterThan(0);
});
test('a loop is drawn from any place, also where a handle was, and only while it is drawn', async ({ studio }) => {
  await studio.open({ project: ROW });
  await studio.press('w');
  await studio.press('ControlOrMeta+a');
  await studio.press('j');
  expect((await studio.diag()).gizmo).toEqual([]);
  const path = loop([await middleOf(studio, 'c')]);
  await hold(studio, path);
  expect((await studio.diag()).lasso).toBe('drawing');
  await studio.press('Escape');
  await release(studio);
  const d = await studio.diag();
  expect(d.lasso).toBeNull();
  expect(d.sel, 'a loop that was given up takes nothing').toEqual(['a', 'b', 'c', 'd']);
  expect(d.project.bricks).toEqual(ROW.bricks);
});
test('a click or an empty loop with the lasso changes nothing', async ({ studio }) => {
  await studio.open({ project: ROW });
  await clickless(studio);
  const at = await middleOf(studio, 'b');
  await studio.page.mouse.click(at.x, at.y);
  expect((await studio.diag()).sel).toEqual(['a', 'b', 'c', 'd']);
  await hold(studio, loop([{ x: 720, y: 180 }], 20));
  await release(studio);
  const d = await studio.diag();
  expect(d.sel).toEqual(['a', 'b', 'c', 'd']);
  expect(d.toast).toBe('No pieces inside that loop');
});
async function clickless(studio) {
  await studio.press('w');
  await studio.press('ControlOrMeta+a');
  await studio.press('j');
}
test('the lasso never takes what is hidden, and takes a group whole', async ({ studio }) => {
  const [a, b, c, d4] = ROW.bricks;
  await studio.open({
    project: {
      ...ROW,
      version: 2,
      bricks: [{ ...a, assembly: 'g' }, { ...b, assembly: 'g' }, c, d4],
      assemblies: [{ id: 'g', name: 'Pair' }],
    },
  });
  await studio.press('w');
  await clickPiece(studio, c);
  await studio.click('edit:tree');
  await studio.click('tree:fold:g');
  await studio.click('tree:eye:piece:a');
  await studio.press('j');
  let d = await draw(studio, ['b', 'c']);
  expect(d.sel).toEqual(['b', 'c']);
  await studio.press('Escape');
  await studio.click('tree:eye:piece:a');
  await studio.press('j');
  d = await draw(studio, ['b']);
  expect(d.sel).toEqual(['a', 'b']);
});

test('N sets a point to turn about: the handles stand there, and R, Turn and the ring go round it', async ({
  studio,
}) => {
  await studio.open({ project: ROW });
  await studio.press('w');
  await clickPiece(studio, ROW.bricks[2]);
  await studio.press('n');
  let d = await studio.diag();
  expect(d.sticky).toEqual({ id: 'pivot' });
  expect(d.gizmo).toEqual([]);
  expect(d.hint).toMatch(/^Click the point to rotate about/);
  await clickGround(studio, 0, 6);
  d = await studio.diag();
  expect(d.sticky).toBeNull();
  expect(d.pivot).toEqual({ x: 0, z: 6 });
  const [tail] = handle(d, 'ring'),
    about = project(d.camera, studio.viewport(), [0, 1.5 * UNIT, 6]);
  expect(Math.hypot(tail.x - about.x, tail.y - about.y)).toBeLessThan(400);
  await studio.press('r');
  // (2, 0) to (4, 2) about (0, 6): a quarter turn as the ring counts it.
  expect(spots(await studio.bricks()).c).toEqual([-6, 0, 2, 1]);
  await studio.click('xf:rotate');
  await studio.press('r');
  await studio.press('r');
  d = await studio.diag();
  expect(spots(d.project.bricks), 'four turns come home').toEqual(spots(ROW.bricks.map((b) => ({ ...b }))));
  expect(d.history.undo).toBe(4);
  const path = await ringDrag(studio, 1);
  await hold(studio, path, { steps: 2 });
  await release(studio);
  d = await studio.diag();
  expect(spots(d.project.bricks).c).toEqual([-6, 0, 2, 1]);
  expect(d.pivot, 'a turn leaves the point where it is').toEqual({ x: 0, z: 6 });
});
test('the pivot goes with the pieces, there and back, and stays for the next selection until it is cleared', async ({
  studio,
}) => {
  await studio.open({ project: ROW });
  await studio.press('w');
  await clickPiece(studio, ROW.bricks[2]);
  await studio.press('n');
  await clickGround(studio, 0, 4);
  await studio.click('xf:nudge:x:1');
  expect((await studio.diag()).pivot).toEqual({ x: 1, z: 4 });
  await studio.press('ControlOrMeta+z');
  expect((await studio.diag()).pivot).toEqual({ x: 0, z: 4 });
  const [from, to] = await arrowDrag2(studio);
  await hold(studio, [from, to]);
  await release(studio);
  expect((await studio.diag()).pivot).toEqual({ x: 0, z: 6 });
  await studio.press('Escape');
  await clickPiece(studio, ROW.bricks[3]);
  expect((await studio.diag()).pivot).toEqual({ x: 0, z: 6 });
  await studio.press('n');
  let d = await studio.diag();
  expect(d.pivot).toBeNull();
  await studio.press('r');
  d = await studio.diag();
  expect(spots(d.project.bricks).d, 'and turns are in place again').toEqual([8, 0, 0, 1]);
});
// The handles stand at the pivot and not in the middle of the piece, so this reads the way along Z off the picture.
async function arrowDrag2(studio) {
  const d = await studio.settled(),
    [tail, tip] = handle(d, 'z'),
    from = { x: (tail.x + tip.x) / 2, y: (tail.y + tip.y) / 2 },
    at = (z) => project(d.camera, studio.viewport(), [0, 1.5 * UNIT, z]),
    [near, far] = [at(5), at(7)];
  return [from, { x: from.x + far.x - near.x, y: from.y + far.y - near.y }];
}
test('a turn that cannot be is refused whole and says why', async ({ studio }) => {
  await studio.open({ project: ROW });
  await studio.press('w');
  await clickPiece(studio, ROW.bricks[3]);
  await studio.press('n');
  await clickGround(studio, 15, -6);
  await studio.press('r');
  const d = await studio.diag();
  expect(d.toast).toMatch(/Outside the build plate/);
  expect(d.project.bricks).toEqual(ROW.bricks);
  expect(d.history.undo).toBe(0);
});
test('the pivot needs a selection, can be typed, and is about one build', async ({ studio, page }) => {
  await studio.open({ project: ROW });
  await studio.press('n');
  let d = await studio.diag();
  expect(d.toast).toBe('Select some pieces with the Move Tool first');
  expect(d.sticky).toBeNull();
  await studio.press('w');
  await studio.press('ControlOrMeta+a');
  const typed = async (x, z) => {
    await studio.press('ControlOrMeta+k');
    await page.keyboard.type('type the pivot');
    await page.keyboard.press('Enter');
    await page.locator('dialog.bl-dialog input[name=x]').fill(x);
    await page.locator('dialog.bl-dialog input[name=z]').fill(z);
    await page.keyboard.press('Enter');
  };
  await typed('0.5', '1');
  await expect(page.locator('.bl-error')).toHaveText('Both whole or both a half: 2 and 3, or 2.5 and 3.5');
  await page.locator('dialog.bl-dialog input[name=z]').fill('-1.5');
  await page.keyboard.press('Enter');
  d = await studio.until((d) => d.pivot, 'the pivot to be set');
  expect(d.pivot).toEqual({ x: 0.5, z: -1.5 });
  await studio.click('projects');
  await studio.click('lib:tab:new');
  await studio.click('starter:studio');
  d = await studio.until((d) => d.project.name !== ROW.name, 'the starter');
  expect(d.pivot).toBeNull();
});
test('a loop let go outside the window is over, and one that is broken off with Esc takes nothing', async ({
  studio,
  page,
}) => {
  await studio.open({ project: ROW });
  await studio.press('j');
  await page.mouse.move(600, 300);
  await page.mouse.down();
  await page.mouse.move(700, 600);
  expect((await studio.diag()).lasso).toBe('drawing');
  await page.mouse.move(700, 1200);
  await page.mouse.up();
  await studio.frames();
  expect((await studio.diag()).lasso).toBe('armed');
  await page.mouse.move(600, 300);
  await page.mouse.down();
  await page.mouse.move(1000, 700);
  await studio.press('Escape');
  await page.mouse.move(600, 700);
  await page.mouse.up();
  const d = await studio.diag();
  expect(d.lasso).toBeNull();
  expect(d.sel).toEqual([]);
});
test('Steps ends what waits for a press', async ({ studio, page }) => {
  await studio.open({ project: ROW });
  await studio.press('j');
  await studio.click('steps:open');
  const before = (await studio.diag()).camera;
  await page.mouse.move(700, 400);
  await page.mouse.down();
  await page.mouse.move(820, 460, { steps: 6 });
  expect((await studio.diag()).sticky).toBeNull();
  await page.mouse.up();
  await studio.settled();
  expect((await studio.diag()).camera, 'the drag turned the view').not.toEqual(before);
});
