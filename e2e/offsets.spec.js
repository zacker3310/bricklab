// Pieces half a stud off, by mouse and keyboard: the snap to the stud of a jumper, half steps, typed positions and what
// the scene shows of them. phone-offsets.spec.js has the same for a finger.
import { COLOR, UNIT, project } from './support/studio.js';
import { test, expect, says } from './support/files.js';
import {
  arrowDrag,
  build,
  clickGround,
  clickPiece,
  hold,
  piece,
  release,
  ringDrag,
  squareDrag,
} from './support/move.js';
import { compare } from './support/pick.js';
import { screenColours, shows } from './support/render.js';
import { about, call, listenForTools } from './support/tools.js';
import { dataOf } from '../tests/fixtures/index.js';

const X = { dx: 10 };
const hint = async (studio) => (await studio.diag()).hint;
const later = (bricks, more = {}) => build(bricks, { version: 5, ...more });
const JUMPERS = later([piece('j', 'j12', 0, 0, 0, COLOR.snow), piece('k', 'j22', -6, 0, 4, COLOR.snow)]);
// A brick off along x on a jumper, and one of whole studs beside it.
const OFF = later([
  piece('j', 'j12', 0, 0, 0, COLOR.snow),
  { ...piece('up', 'b11', 0, 1, 0, COLOR.coral), ...X },
  piece('far', 'b22', -8, 0, 4, COLOR.ocean),
]);
const TABLE = later([piece('a', 'b22', 0, 0, 0, COLOR.sunflower), piece('b', 'b12', -6, 0, 3, COLOR.coral)], {
  plate: 0,
});
const place = (b) => [b.x, b.y, b.z, b.dx ?? 0, b.dz ?? 0];
const where = async (studio, id) => place((await studio.bricks()).find((b) => b.id === id));
const last = async (studio) => (await studio.bricks()).at(-1);

async function openWithMove(studio, doc, options) {
  await studio.open({ project: doc, ...options });
  await studio.press('w');
  await studio.until((d) => d.tool === 'transform', 'the Move tool to be in hand');
}
const HALF = { settings: { gravity: false, sound: false, half: true } };

test('a 1 x 1 pointed at a jumper goes onto its stud, is saved as version 5 and is there after a reload', async ({
  studio,
}) => {
  await studio.open({ project: JUMPERS });
  await studio.click('category:Bricks');
  await studio.click('part:b11');
  await studio.hoverWorld(0.8, 1, 0.3);
  expect((await studio.diag()).snapWhy).toBe('Snapped: Locks 1 stud onto Jumper plate 1 × 2');
  await studio.clickWorld(0.8, 1, 0.3);
  expect(place(await last(studio))).toEqual([0, 1, 0, 10, 0]);
  await studio.clickWorld(-5.2, 1, 5.3);
  expect(place(await last(studio))).toEqual([-6, 1, 4, 10, 10]);
  const { project: doc } = await studio.autosaved().then(() => studio.diag());
  expect(doc.version).toBe(5);
  await studio.reload();
  expect((await studio.diag()).project).toEqual(doc);
  // Undone, there is nothing in the build that needs that version.
  await studio.press('w');
  await clickPiece(studio, doc.bricks[2]);
  await studio.press('Delete');
  expect((await studio.diag()).project.version).toBe(5);
});
test('a piece that is carried off a jumper loses its half on whole studs, and finds it again', async ({ studio }) => {
  await studio.open({ project: OFF });
  await studio.press('v');
  await clickPiece(studio, { ...OFF.bricks[1] });
  await studio.clickSlot('move');
  await studio.clickWorld(4.5, 0, 6.5);
  expect((await studio.bricks())[1]).toEqual(piece('up', 'b11', 4, 0, 6, COLOR.coral));
  expect((await studio.diag()).project.version).toBe(3);
  await clickPiece(studio, (await studio.bricks())[1]);
  await studio.clickSlot('move');
  await studio.clickWorld(1, 1, 0.5);
  expect(await where(studio, 'up')).toEqual([0, 1, 0, 10, 0]);
  expect((await studio.diag()).history.undo).toBe(2);
});
test('the switch turns half steps on, and arrow keys and the steppers then go half a stud', async ({ studio }) => {
  await studio.open({ project: TABLE });
  await studio.click('settings');
  await studio.click('half');
  expect((await studio.diag()).toast).toBe('Half steps on');
  await studio.click('close');
  await studio.press('w');
  await clickPiece(studio, TABLE.bricks[0]);
  expect(await hint(studio)).toContain('Arrows go half a stud');
  await studio.click('xf:nudge:x:1');
  expect(await where(studio, 'a')).toEqual([0, 0, 0, 10, 0]);
  await studio.click('xf:nudge:z:-1');
  expect(await where(studio, 'a')).toEqual([0, 0, -1, 10, 10]);
  await studio.click('xf:nudge:y:1');
  expect(await where(studio, 'a')).toEqual([0, 1, -1, 10, 10]);
  const before = await studio.bricks();
  await studio.press('ArrowRight');
  const [a] = await studio.bricks(),
    exact = (b) => b.x + b.z + (b.dx ? 0.5 : 0) + (b.dz ? 0.5 : 0);
  expect(Math.abs(exact(a) - exact(before[0]))).toBe(0.5);
  // It is kept on this device, and off again the arrows go by whole studs and leave the half as it is.
  await studio.reload();
  await studio.press('w');
  await clickPiece(studio, (await studio.bricks())[0]);
  await studio.click('settings');
  await studio.click('half');
  await studio.click('close');
  const [from] = await studio.bricks();
  await studio.click('xf:nudge:x:1');
  expect(await where(studio, 'a')).toEqual([from.x + 1, from.y, from.z, from.dx ?? 0, from.dz ?? 0]);
  // While the mouse is on the button the line has the name of that.
  await studio.page.mouse.move(700, 120);
  await expect.poll(() => hint(studio)).toContain('Arrows nudge');
});
test('on a plate with studs half a step is refused with the reason and changes nothing', async ({ studio }) => {
  await openWithMove(studio, later([piece('a', 'b22', 0, 0, 0, COLOR.coral)]), HALF);
  await clickPiece(studio, piece('a', 'b22', 0, 0, 0));
  const before = await studio.diag();
  await studio.click('xf:nudge:x:1');
  const after = await studio.diag();
  expect(after.toast).toBe('Half a stud off, it cannot stand on the plate');
  expect([after.project, after.history]).toEqual([before.project, before.history]);
});
test('the fields show and take a half, and height does not', async ({ studio }) => {
  await openWithMove(studio, OFF);
  await clickPiece(studio, OFF.bricks[1]);
  const type = async (axis, shows, text) => {
    await studio.click(`field:${axis}`);
    const input = studio.page.locator('input.bl-inline');
    await expect(input).toHaveValue(shows);
    await studio.page.keyboard.type(text);
    await studio.page.keyboard.press('Enter');
    return input;
  };
  const input = await type('y', '1', '1.5');
  await expect(input).toHaveJSProperty('validationMessage', 'Positions are whole plates; 1.5 lands between them');
  await studio.page.keyboard.press('Escape');
  await type('y', '1', '6');
  await type('x', '0.5', '3.5');
  expect(await where(studio, 'up')).toEqual([3, 6, 0, 10, 0]);
  await type('z', '0', '+0.5');
  expect(await where(studio, 'up')).toEqual([3, 6, 0, 10, 10]);
  await type('x', '3.5', '-2');
  expect(await where(studio, 'up')).toEqual([-2, 6, 0, 0, 10]);
});
test('Move selection by takes all three at once: a spot off along both, where half of the way is none', async ({
  studio,
}) => {
  await openWithMove(studio, later([piece('k', 'j22', 0, 0, 0, COLOR.snow), piece('a', 'b11', 4, 0, 0, COLOR.coral)]));
  await clickPiece(studio, piece('a', 'b11', 4, 0, 0));
  await studio.press('ControlOrMeta+K');
  await studio.page.keyboard.type('move selection by');
  await studio.page.keyboard.press('Enter');
  const dialog = studio.page.locator('dialog.bl-dialog');
  await expect(dialog.locator('h2')).toHaveText('Move By');
  await dialog.locator('input[name="x"]').fill('-3.5');
  await dialog.locator('input[name="z"]').fill('0.5');
  await dialog.getByRole('button', { name: 'Apply' }).click();
  await expect(dialog.locator('p.bl-error')).toHaveText('Half a stud off, it cannot stand on the plate');
  await dialog.locator('input[name="y"]').fill('1');
  await dialog.getByRole('button', { name: 'Apply' }).click();
  await expect(dialog).toHaveCount(0);
  expect(await where(studio, 'a')).toEqual([0, 1, 0, 10, 10]);
  expect((await studio.diag()).history.undo).toBe(1);
});
test('the handles go by halves with half steps on, Undo in the middle of a drag spoils nothing, and a turn keeps the half', async ({
  studio,
}) => {
  await openWithMove(studio, TABLE, HALF);
  await clickPiece(studio, TABLE.bricks[0]);
  await hold(studio, await arrowDrag(studio, 'x', 2.5));
  expect(await hint(studio)).toBe('Move X +2.5 studs');
  await release(studio);
  expect(await where(studio, 'a')).toEqual([2, 0, 0, 10, 0]);
  await hold(studio, await squareDrag(studio, -1, 1.5));
  // Undo lets go of the drag, and takes back nothing that was there before it.
  await studio.press('ControlOrMeta+Z');
  await release(studio);
  expect((await studio.diag()).history.undo).toBe(1);
  expect(await where(studio, 'a')).toEqual([2, 0, 0, 10, 0]);
  await studio.press('Escape');
  const b = { ...TABLE.bricks[1] };
  await clickPiece(studio, b);
  await studio.click('xf:nudge:x:1');
  await hold(studio, await ringDrag(studio, 1));
  await release(studio);
  const turned = (await studio.bricks()).find((o) => o.id === 'b');
  expect(turned.r).toBe(1);
  // The middle of a 1 x 2 turned in place moves by the half that keeps the box on its cells.
  expect([turned.dx, turned.dz].filter(Boolean)).toHaveLength(1);
  await hold(studio, await ringDrag(studio, 3));
  await release(studio);
  expect(await where(studio, 'b')).toEqual([-6, 0, 3, 10, 0]);
});
test('with half steps on a piece in hand goes to the nearest half on the table', async ({ studio }) => {
  await studio.open({ project: TABLE, ...HALF });
  await studio.click('category:Bricks');
  await studio.click('part:b11');
  await studio.clickWorld(6, 0, 6.5);
  expect(place(await last(studio))).toEqual([5, 0, 6, 10, 0]);
  expect(await hint(studio)).toContain('Half steps');
});
test('the ghost is drawn where the click then puts the piece, half a stud on along x and along z', async ({
  studio,
}) => {
  await studio.open({ project: TABLE, ...HALF });
  await studio.click('category:Bricks');
  await studio.click('part:b22');
  await studio.click(`color:${COLOR.coral}`);
  await studio.hoverWorld(6.5, 0, 6.5);
  // The top of the piece from 5.5 to 7.5 along both, a little way in from each side of it, and a little way out behind the
  // two sides that face away from the camera.
  const at = (x, z) => studio.worldPoint(x, 3, z),
    inside = [await at(5.7, 6.1), await at(6.1, 5.7), await at(7.35, 7), await at(7, 7.35)],
    outside = [await at(5.3, 6), await at(6, 5.3)],
    seen = await screenColours(studio.page, [...inside, ...outside]);
  expect(seen.map((pixel) => shows(pixel, COLOR.coral))).toEqual([true, true, true, true, false, false]);
  await studio.clickWorld(6.5, 0, 6.5);
  expect(place(await last(studio))).toEqual([5, 0, 5, 10, 10]);
});
test('the lasso, the pivot, a copy and a twin go by where a piece half a stud off stands', async ({ studio }) => {
  const pieces = [
    piece('a', 'b11', 0, 0, 0, COLOR.sunflower),
    { ...piece('b', 'b11', 1, 0, 0, COLOR.coral), ...X },
    piece('c', 'b11', -8, 0, 0, COLOR.sunflower),
    { ...piece('d', 'b11', -8, 0, 1, COLOR.coral), dz: 10 },
    // This one is in the way of a copy along x.
    piece('e', 'b11', -7, 0, 0, COLOR.snow),
  ];
  await openWithMove(studio, later(pieces, { plate: 0 }), HALF);
  // A narrow loop round the middle of a piece. Half a stud along x or z is some 13 px to the side, so it is not in there.
  const loop = async (id) => {
    const { camera } = await studio.settled(),
      b = pieces.find((o) => o.id === id),
      { x, y } = project(camera, studio.viewport(), [b.x + (b.dx ? 1 : 0.5), 1.5 * UNIT, b.z + (b.dz ? 1 : 0.5)]),
      corners = [
        { x: x - 6, y: y - 16 },
        { x: x + 6, y: y - 16 },
        { x: x + 6, y: y + 16 },
        { x: x - 6, y: y + 16 },
      ];
    await hold(studio, corners, { steps: 2 });
    await release(studio);
  };
  const lasso = async (...ids) => {
    await studio.press('j');
    await loop(ids[0]);
    await studio.page.keyboard.down('Shift');
    for (const id of ids.slice(1)) await loop(id);
    await studio.page.keyboard.up('Shift');
    await studio.press('Escape');
    expect((await studio.diag()).sel).toEqual(ids);
  };
  const added = async (n) => (await studio.bricks()).slice(-n).map(place);
  // Two and a half studs across, so the copy goes three on. The twin meets them where they end.
  await lasso('a', 'b');
  await studio.click('xf:dup');
  expect(await added(2)).toEqual([
    [3, 0, 0, 0, 0],
    [4, 0, 0, 10, 0],
  ]);
  await studio.press('ControlOrMeta+Z');
  await lasso('a', 'b');
  // A pattern is offered the same step.
  await studio.click('xf:array');
  await expect(studio.page.locator('dialog.bl-dialog input[name="x"]')).toHaveValue('3');
  await studio.page.keyboard.press('Escape');
  await studio.click('xf:mirrorcopy:x');
  expect(await added(2)).toEqual([
    [4, 0, 0, 0, 0],
    [2, 0, 0, 10, 0],
  ]);
  await lasso('c', 'd');
  await studio.click('xf:dup');
  expect(await added(2)).toEqual([
    [-8, 0, 3, 0, 0],
    [-8, 0, 4, 0, 10],
  ]);
  await studio.press('ControlOrMeta+Z');
  await lasso('c', 'd');
  await studio.click('xf:mirrorcopy:z');
  expect(await added(2)).toEqual([
    [-8, 0, 4, 0, 0],
    [-8, 0, 2, 0, 10],
  ]);
  // The point to turn about goes along by the same half.
  await lasso('b');
  await studio.press('n');
  await clickGround(studio, 0, 6);
  await studio.click('xf:nudge:x:-1');
  expect((await studio.diag()).pivot).toEqual({ x: -0.5, z: 6 });
  await studio.click('xf:nudge:z:-1');
  expect((await studio.diag()).pivot).toEqual({ x: -0.5, z: 5.5 });
});
test('a build with a piece half a stud off on the table does not go back to a plate with studs', async ({ studio }) => {
  await studio.open({ project: dataOf('halves-table-v5.bricklab') });
  const before = await studio.diag();
  await studio.click('plate');
  await studio.click('plate:32');
  const d = await studio.diag();
  expect(d.project).toEqual(before.project);
  expect(d.history).toEqual(before.history);
});
test('Measure counts halves', async ({ studio }) => {
  await studio.open({
    project: later(
      [piece('a', 'b22', 0, 0, 0, COLOR.sunflower), { ...piece('b', 'b22', 5, 0, 0, COLOR.coral), ...X }],
      {
        plate: 0,
      },
    ),
  });
  await studio.press('m');
  await clickPiece(studio, piece('a', 'b22', 0, 0, 0));
  await clickPiece(studio, { ...piece('b', 'b22', 5, 0, 0), ...X });
  await says(studio, 'X 3.5 studs · Y 0 plates · Z 0 studs');
});
test('the outline, the handles and the wheel are where the piece stands', async ({ studio }) => {
  await openWithMove(studio, OFF);
  await clickPiece(studio, OFF.bricks[1]);
  let d = await studio.settled();
  // An arrow starts a little way from the middle, so the line through it goes back there.
  const [tail, tip] = d.gizmo.find((h) => h.id === 'x').points,
    middle = project(d.camera, studio.viewport(), [1, 2.5 * UNIT, 0.5]),
    back = 0.12 / 0.93;
  expect(Math.abs(tail.x - (tip.x - tail.x) * back - middle.x)).toBeLessThan(3);
  expect(Math.abs(tail.y - (tip.y - tail.y) * back - middle.y)).toBeLessThan(3);
  await studio.press('Escape');
  await studio.press('v');
  await clickPiece(studio, OFF.bricks[1]);
  d = await studio.settled();
  const top = project(d.camera, studio.viewport(), [1, 4 * UNIT, 0.5]);
  expect(Math.hypot(d.wheel.x - top.x, d.wheel.y - top.y)).toBeLessThan(2);
});
for (const [file, where] of [
  ['halves-v5.bricklab', 'on jumpers'],
  ['halves-table-v5.bricklab', 'on the table'],
])
  test(`the pointer finds a piece half a stud off ${where} wherever it is drawn`, async ({ studio }) => {
    const doc = dataOf(file);
    await studio.open({ project: doc });
    await studio.press('t');
    await studio.settled();
    const { wrong, ids, drawn } = await compare(studio);
    expect([wrong, drawn]).toEqual([[], doc.bricks.length]);
    expect(ids.length).toBeGreaterThan(1);
  });
test('an assistant adds, moves and takes back a half, and is told the reason on a plate', async ({ studio }) => {
  await listenForTools(studio.page);
  await studio.open({ project: OFF });
  const edit = (input) => call(studio, 'edit_brick_build', input);
  for (const name of ['add_build_bricks', 'edit_brick_build']) {
    const { description, inputSchema } = await about(studio, name);
    expect(description).toMatch(/cannot stand on a build plate/);
    expect(JSON.stringify(inputSchema)).toContain('"dx":{"type":"integer","enum":[0,10]}');
  }
  expect(await edit({ update: [{ id: 'far', patch: { dx: 10 } }], dry_run: true })).toMatchObject({
    ok: false,
    refused: 'Half a stud off, it cannot stand on the plate',
  });
  expect(await edit({ update: [{ id: 'far', patch: { dx: 10, dz: 10, y: 1 } }] })).toMatchObject({ ok: true });
  expect(await where(studio, 'far')).toEqual([-8, 1, 4, 10, 10]);
  expect(await edit({ update: [{ id: 'far', patch: { dx: 0, dz: 0 } }] })).toMatchObject({ ok: true });
  expect((await studio.bricks())[2]).toEqual(piece('far', 'b22', -8, 1, 4, COLOR.ocean));
  expect(
    await call(studio, 'add_build_bricks', {
      bricks: [{ part: 'b11', x: 0, y: 4, z: 0, dx: 10, dz: 0, r: 0, color: COLOR.leaf }],
    }),
  ).not.toHaveProperty('threw');
  expect(place(await last(studio))).toEqual([0, 4, 0, 10, 0]);
  expect(await last(studio)).not.toHaveProperty('dz');
  expect(await edit({ update: [{ id: 'far', patch: { dx: 5 } }], dry_run: true })).toMatchObject({ ok: false });
});

test('“half steps” in the Commands finds the switch first', async ({ studio, page }) => {
  await studio.open({ project: null });
  await studio.press('ControlOrMeta+K');
  await page.keyboard.type('half steps');
  await expect(page.locator('dialog.bl-palette li[role=option] span').first()).toHaveText('Half Steps On or Off');
});
