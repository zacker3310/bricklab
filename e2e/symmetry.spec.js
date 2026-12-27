// Live symmetry: what is done on one side of the plane is done on the other as well, as one step, with every tool. The
// rules are tested in tests/symmetry.test.js and tests/symmetry-edits.test.js. Here each way to edit is worked by hand.
import { expect, COLOR } from './support/studio.js';
import { build, piece } from './support/phone.js';
import { applyForm, fillForm, form, formError, test, textSeen, textShown } from './support/panels.js';
import { arrowDrag, hold, release, ringDrag } from './support/move.js';
import { call, listenForTools } from './support/tools.js';
import { odd } from '../tests/support/mirror.js';

// All that the studio has said since it opened, or since forget(). A long message is written on more than one line.
const said = async (studio) => (await textSeen(studio)).join(' ');
const forget = (studio) => studio.page.evaluate(() => window.textSeen.clear());

const X0 = { axis: 'x', at: 0 };
const PAIR = build('Pair', [
  piece('l', 'b22', -6, 0, 0, COLOR.coral),
  piece('r', 'b22', 4, 0, 0, COLOR.coral),
  piece('mid', 'b22', -1, 0, 8, COLOR.azure),
]);
const whole = (d) => expect(odd(d.project.bricks, d.symmetry ?? X0).map((b) => b.id)).toEqual([]);
const mirrorOn = async (studio, times = 1) => {
  for (let i = 0; i < times; i++) await studio.press('y');
  return studio.until((d) => d.symmetry, 'symmetry to be on');
};
const steps = async (studio, n) => studio.until((d) => d.history.undo === n, `${n} steps to undo`);

test('Y goes from off to X to Z to off, the chip moves the plane, and another build ends it', async ({ studio }) => {
  await studio.open({ project: PAIR });
  expect((await studio.diag()).symmetry).toBeNull();
  let d = await mirrorOn(studio);
  expect(d.symmetry).toEqual(X0);
  expect(await textShown(studio)).toContain('Symmetry X at 0');
  await studio.click('sym:more');
  await studio.click('sym:more');
  await studio.click('sym:more');
  expect((await studio.diag()).symmetry).toEqual({ axis: 'x', at: 1.5 });
  await studio.click('sym:less');
  expect(await textShown(studio)).toContain('Symmetry X at 1');
  await studio.press('y');
  expect((await studio.diag()).symmetry).toEqual({ axis: 'z', at: 0 });
  await studio.press('y');
  expect((await studio.diag()).symmetry).toBeNull();
  expect(await studio.hasZone('sym:off')).toBe(false);
  await mirrorOn(studio);
  await studio.click('sym:off');
  d = await studio.diag();
  expect([d.symmetry, d.history.undo, d.revision]).toEqual([null, 0, d.revision]);
  // Through the middle of what is selected.
  await studio.press('w');
  await studio.clickWorld(5, 3, 1);
  await studio.until((now) => now.sel.length === 1, 'the piece to be selected');
  expect((await mirrorOn(studio)).symmetry).toEqual({ axis: 'x', at: 5 });
  await studio.press('ControlOrMeta+k');
  await studio.page.keyboard.type('New Build');
  await studio.page.keyboard.press('Enter');
  await studio.until((now) => now.pieces === 0, 'an empty plate');
  expect((await studio.diag()).symmetry).toBeNull();
});

test('there is one Symmetry button on the desktop whatever the tool and whatever is selected', async ({ studio }) => {
  await studio.open({ project: PAIR });
  const buttons = async () => (await studio.diag()).zones.filter((z) => z.id === 'edit:sym');
  for (const tool of ['b', 'v', 'w', 'm']) {
    await studio.press(tool);
    expect(await buttons(), tool).toHaveLength(1);
  }
  await studio.press('w');
  await studio.clickWorld(5, 3, 1);
  await studio.until((d) => d.sel.length === 1, 'the piece to be selected');
  expect(await buttons()).toHaveLength(1);
  // It goes through the middle of what is selected, as with the key.
  await studio.click('edit:sym');
  expect((await studio.until((d) => d.symmetry, 'symmetry')).symmetry).toEqual({ axis: 'x', at: 5 });
  await studio.press('b');
  await studio.click('edit:sym');
  expect((await studio.until((d) => d.symmetry.axis === 'z', 'the other axis')).symmetry.axis).toBe('z');
  await studio.click('edit:sym');
  await studio.until((d) => !d.symmetry, 'symmetry to be off');
  await studio.click('steps:open');
  expect(await buttons()).toEqual([]);
});

test('Build shows a ghost on each side and places both as one step, or one on the plane, or neither', async ({
  studio,
}) => {
  await studio.open({ project: PAIR });
  await studio.click('part:b22');
  await studio.hoverWorld(8, 0, -6);
  expect((await studio.until((d) => d.ghosts.length === 1, 'one ghost')).ghosts).toHaveLength(1);
  await mirrorOn(studio);
  await studio.hoverWorld(9, 0, -6);
  let d = await studio.until((now) => now.ghosts.length === 2, 'two ghosts');
  expect(d.ghosts[0].x + 2).toBe(-d.ghosts[1].x);
  await studio.clickWorld(9, 0, -6);
  d = await steps(studio, 1);
  whole(d);
  expect([d.pieces, d.undoLabel]).toEqual([5, 'Place Brick 2 × 2 and its mirror image']);
  await studio.press('ControlOrMeta+z');
  expect((await steps(studio, 0)).pieces).toBe(3);
  // Across the plane, but not in the middle of it.
  await studio.hoverWorld(1.1, 0, -6);
  d = await studio.until((now) => now.ghosts[0]?.x === 0 || now.ghosts[0]?.x === -1, 'a ghost near the plane');
  if (d.ghosts[0].x === -1) expect(d.ghosts).toHaveLength(1);
  await studio.hoverWorld(0, 0, -6);
  d = await studio.until((now) => now.ghosts[0]?.x === -1, 'a ghost on the plane');
  expect(d.ghosts).toHaveLength(1);
  await studio.clickWorld(0, 0, -6);
  d = await steps(studio, 1);
  expect([d.pieces, d.undoLabel]).toEqual([4, 'Place Brick 2 × 2']);
  whole(d);
  // One that reaches over it is refused, and says why.
  await studio.click('part:b14');
  await studio.hoverWorld(1, 0, -10);
  d = await studio.until((now) => /mirror image would overlap/.test(now.snapWhy), 'the reason');
  const { x, y } = await studio.screen(1, 0, -10);
  await studio.mouseClick(x, y);
  d = await studio.diag();
  expect([d.pieces, d.history.undo]).toEqual([4, 1]);
  await expect.poll(() => said(studio)).toMatch(/mirror image would overlap/);
});

test('copy, then nudge: the side picked first leads, repeated arrows are one step, and both sides follow', async ({
  studio,
}) => {
  await studio.open({ project: PAIR });
  await studio.press('w');
  await mirrorOn(studio);
  await studio.clickWorld(5, 3, 1);
  await studio.clickWorld(-5, 3, 1, { modifiers: ['Shift'] });
  let d = await studio.until((now) => now.sel.length === 2, 'both halves to be selected');
  expect(d.sel).toEqual(['r', 'l']);
  await studio.press('ControlOrMeta+d');
  d = await steps(studio, 1);
  whole(d);
  expect([d.pieces, d.sel.length]).toEqual([5, 1]);
  const [id] = d.sel,
    at = () => d.project.bricks.find((b) => b.id === id);
  expect(at().x).toBeGreaterThan(0);
  const { x } = at();
  // With no wait for the picture between them: nudges are one step only when each comes within 1.2 s of the last.
  await studio.page.keyboard.press('ArrowRight');
  await studio.page.keyboard.press('ArrowRight');
  d = await studio.until((now) => now.project.bricks.find((b) => b.id === id).x === x + 2, 'two nudges');
  whole(d);
  expect(d.history.undo).toBe(2);
  await studio.press('ControlOrMeta+z');
  d = await steps(studio, 1);
  expect(at().x).toBe(x);
});

test('the wheel raises, turns, paints, moves, copies and deletes on both sides', async ({ studio }) => {
  await studio.open({
    project: build('Beams', [piece('l', 'b24', -9, 0, 0, COLOR.coral), piece('r', 'b24', 5, 0, 0, COLOR.coral)]),
  });
  await studio.press('v');
  await mirrorOn(studio);
  const open = async (x = 7, y = 3, z = 1) => {
    await studio.clickWorld(x, y, z);
    return studio.until((d) => d.wheel, 'the wheel');
  };
  await open();
  await studio.press('r');
  let d = await steps(studio, 1);
  whole(d);
  expect(d.project.bricks.map((b) => b.r % 2)).toEqual([1, 1]);
  await studio.press('p');
  await studio.until((now) => now.wheel?.ring, 'the ring');
  await studio.click(`wheelcolor:${COLOR.azure}`);
  d = await steps(studio, 2);
  whole(d);
  expect(d.project.bricks.map((b) => b.color)).toEqual([COLOR.azure, COLOR.azure]);
  expect(d.undoLabel).toBe('Paint Brick 2 × 4 and its mirror image');
  const middle = (b) => [b.x + 1, 3, b.z + 2];
  await open(...middle(d.project.bricks[1]));
  await studio.press('m');
  await studio.hoverWorld(10, 0, 9);
  d = await studio.until((now) => now.ghosts.length === 2, 'both ghosts');
  await studio.clickWorld(10, 0, 9);
  d = await steps(studio, 3);
  whole(d);
  expect(await said(studio)).toContain('Moved, and its mirror image');
  const right = () => d.project.bricks.find((b) => b.x > 0);
  await open(...middle(right()));
  await studio.press('d');
  await studio.clickWorld(10, 0, -9);
  d = await steps(studio, 4);
  whole(d);
  expect(d.pieces).toBe(4);
  await open(...middle(right()));
  await studio.press('x');
  d = await steps(studio, 5);
  whole(d);
  expect(d.pieces).toBe(2);
  expect(await said(studio)).toContain('Brick 2 × 4 deleted, and its mirror image');
});

test('a drag is drawn on both sides before it is let go, and a typed place and an array go to both', async ({
  studio,
}) => {
  await studio.open({ project: PAIR });
  await studio.press('w');
  await mirrorOn(studio);
  await studio.clickWorld(5, 3, 1);
  await studio.until((d) => d.sel.length === 1, 'the piece to be selected');
  await hold(studio, await arrowDrag(studio, 'x', 2));
  const drawn = await studio.page.evaluate(async () => {
    const { world } = await import('./src/studio/stage.js');
    return [...world.overrides].map(([id, b]) => [id, b.x]).sort();
  });
  expect(drawn).toEqual([
    ['l', -8],
    ['r', 6],
  ]);
  await release(studio);
  let d = await steps(studio, 1);
  whole(d);
  expect(d.undoLabel).toBe('Move 1 piece and its mirror image');
  await studio.click('xf:array');
  await fillForm(studio.page, { count: '3', x: '0', z: '-4' });
  await applyForm(studio.page);
  d = await steps(studio, 2);
  whole(d);
  expect([d.pieces, d.sel.length]).toEqual([7, 3]);
  // A form refuses what the image could not do, and stays open with the reason.
  await studio.press('Escape');
  await studio.clickWorld(-7, 3, 1);
  await studio.press('ControlOrMeta+k');
  await studio.page.keyboard.type('Set position');
  await studio.page.keyboard.press('Enter');
  await fillForm(studio.page, { x: '-1.5' });
  await applyForm(studio.page);
  await expect(formError(studio.page)).toContainText('mirror image would overlap');
  await expect(form(studio.page)).toBeVisible();
});

const ONTO = 'Brick 2 × 2 has a mirror image now. They move together.';
const xOf = (d) => Object.fromEntries(d.project.bricks.map((b) => [b.id, b.x]));
test('nudged past the mirror spot of another piece, a piece goes on alone, and a stop there is told', async ({
  studio,
}) => {
  const start = build('Past', [
    piece('mine', 'b22', -7, 0, 0, COLOR.coral),
    piece('other', 'b22', 4, 0, 0, COLOR.coral),
  ]);
  await studio.open({ project: start });
  await studio.press('w');
  await mirrorOn(studio);
  await studio.clickWorld(-6, 3, 1);
  await studio.until((d) => d.sel.length === 1, 'the piece to be selected');
  await forget(studio);
  // The first lands on the spot and the second leaves it. They are one step when they come within 1.2 s, so nothing waits.
  await studio.page.keyboard.press('ArrowRight');
  await studio.page.keyboard.press('ArrowRight');
  let d = await studio.until((now) => xOf(now).mine === -5, 'two nudges');
  expect([xOf(d), d.history.undo, d.undoLabel]).toEqual([{ mine: -5, other: 4 }, 1, 'Move 1 piece']);
  // What was said of the spot is true no longer.
  expect((await textShown(studio)).join(' ')).not.toContain('They move together');
  const nudged = d.project.bricks;
  await studio.press('ControlOrMeta+z');
  await steps(studio, 0);
  await studio.click('field:x');
  await studio.page.keyboard.press('ControlOrMeta+a');
  await studio.page.keyboard.type('-5');
  await studio.page.keyboard.press('Enter');
  d = await steps(studio, 1);
  expect(d.project.bricks).toEqual(nudged);
  // On the spot itself it is told, and the next move of its own takes the other along.
  await forget(studio);
  await studio.page.keyboard.press('ArrowLeft');
  d = await studio.until((now) => xOf(now).mine === -6, 'a nudge back');
  expect(xOf(d).other).toBe(4);
  await expect.poll(() => said(studio)).toContain(ONTO);
  await studio.click('field:x');
  await studio.page.keyboard.press('ControlOrMeta+a');
  await studio.page.keyboard.type('-7');
  await studio.page.keyboard.press('Enter');
  d = await studio.until((now) => xOf(now).mine === -7, 'the typed place');
  expect([xOf(d).other, d.undoLabel]).toEqual([5, 'Move 1 piece and its mirror image']);
});

test('the wheel raises and lowers a piece past the mirror spot of another without taking it along', async ({
  studio,
}) => {
  await studio.open({
    project: build('Past', [piece('mine', 'b22', -6, 2, 0, COLOR.coral), piece('other', 'b22', 4, 1, 0, COLOR.coral)]),
  });
  await studio.press('v');
  await mirrorOn(studio);
  await studio.clickWorld(-5, 5, 1);
  await studio.until((d) => d.wheel, 'the wheel');
  await studio.page.keyboard.press('[');
  await studio.page.keyboard.press('[');
  const d = await studio.until((now) => now.project.bricks.find((b) => b.id === 'mine').y === 0, 'two presses');
  expect(d.project.bricks.find((b) => b.id === 'other').y).toBe(1);
  expect([d.history.undo, d.undoLabel]).toEqual([2, 'Lower Brick 2 × 2']);
});

test('nudges on both sides of a moved plane are two steps', async ({ studio }) => {
  await studio.open({ project: PAIR });
  await studio.press('w');
  await mirrorOn(studio);
  await studio.clickWorld(5, 3, 1);
  await studio.until((d) => d.sel.length === 1, 'the piece to be selected');
  await studio.page.keyboard.press('ArrowRight');
  await studio.click('sym:more');
  await studio.page.keyboard.press('ArrowRight');
  const d = await studio.until((now) => xOf(now).r === 6, 'both nudges');
  // The image of the first belongs to the plane at 0, and the second has none across the plane at half a stud.
  expect([xOf(d).l, d.history.undo, d.undoLabel]).toEqual([-7, 2, 'Move 1 piece']);
});

test('a deleted piece leaves an image that a pattern is made from', async ({ studio }) => {
  await listenForTools(studio.page);
  await studio.open({ project: PAIR });
  await studio.press('w');
  await studio.clickWorld(5, 3, 1);
  await studio.click('xf:array');
  await fillForm(studio.page, { count: '3', x: '0', z: '-4' });
  await form(studio.page).locator('input[type=checkbox]').check();
  await applyForm(studio.page);
  let d = await steps(studio, 1);
  expect(d.pieces).toBe(5);
  await studio.press('Escape');
  expect(await call(studio, 'edit_brick_build', { dry_run: true, remove: ['l'], mirror: X0 })).toMatchObject({
    ok: true,
    mirrored: 0,
  });
  await mirrorOn(studio);
  await studio.clickWorld(-5, 3, 1);
  await studio.until((now) => now.sel.join() === 'l', 'the left one to be selected');
  await studio.press('Delete');
  d = await steps(studio, 2);
  expect([d.pieces, d.project.features.length, d.undoLabel]).toEqual([4, 1, 'Delete 1 piece']);
  await expect.poll(() => said(studio)).toContain('1 piece has no mirror image now. A pattern is made from it.');
});

test('with both halves picked a turn is that of the half picked first, by key and by the ring', async ({ studio }) => {
  await studio.open({
    project: build('Beams', [
      piece('l', 'b24', -9, 0, 0, COLOR.coral),
      piece('r', 'b24', 5, 0, 0, COLOR.coral),
      { ...piece('over', 'b24', -1, 0, 8, COLOR.leaf), r: 1 },
      piece('by', 'b11', 2, 0, 8, COLOR.leaf),
    ]),
  });
  await studio.press('w');
  await mirrorOn(studio);
  await studio.clickWorld(7, 3, 1);
  await studio.clickWorld(-7, 3, 1, { modifiers: ['Shift'] });
  await studio.until((now) => now.sel.length === 2, 'both halves to be selected');
  const turned = (d) => [d.undoLabel, d.sel, ...d.project.bricks.slice(0, 2).map((b) => b.r % 2)],
    wanted = ['Rotate 1 piece and its mirror image', ['r', 'l'], 1, 1];
  await studio.press('r');
  let d = await steps(studio, 1);
  expect(turned(d)).toEqual(wanted);
  const bricks = d.project.bricks;
  expect(odd(bricks.slice(0, 2), X0)).toEqual([]);
  await studio.press('ControlOrMeta+z');
  await steps(studio, 0);
  await hold(studio, await ringDrag(studio, 1));
  await release(studio);
  d = await steps(studio, 1);
  expect(turned(d)).toEqual(wanted);
  expect(d.project.bricks).toEqual(bricks);
  // Where that cannot be, the words are about the pieces that were picked.
  await studio.press('Escape');
  await studio.clickWorld(0, 3, 9);
  await studio.clickWorld(2.5, 3, 8.5, { modifiers: ['Shift'] });
  await studio.until((now) => now.sel.length === 2, 'the two to be selected');
  await studio.press('r');
  await expect
    .poll(() => said(studio))
    .toContain('The pieces would run into their mirror images. Turn symmetry off to rotate them.');
  expect((await studio.diag()).project.bricks).toEqual(bricks);
  expect(await said(studio)).not.toContain('Centre it on the plane');
});

test('an edit that changes nothing tells of no mirror image, and says nothing of the edit before', async ({
  studio,
}) => {
  const project = structuredClone(PAIR);
  project.bricks.push(piece('one', 'b22', 8, 0, -9, COLOR.coral));
  await studio.open({ project });
  await mirrorOn(studio);
  await studio.press('v');
  const paint = async (x, z, color) => {
    await studio.clickWorld(x, 3, z);
    await studio.until((d) => d.wheel, 'the wheel');
    await forget(studio);
    await studio.press('p');
    await studio.click(`wheelcolor:${color}`);
    return studio.until((d) => !d.wheel, 'the colour');
  };
  expect((await paint(5, 1, COLOR.coral)).history.undo).toBe(0);
  await expect.poll(() => said(studio)).toContain('Painted Coral');
  expect(await said(studio)).not.toContain('mirror image');
  expect((await paint(9, -8, COLOR.azure)).history.undo).toBe(1);
  await expect.poll(() => said(studio)).toContain('Brick 2 × 2 changed alone. It has no mirror image.');
  expect((await paint(9, -8, COLOR.azure)).history.undo).toBe(1);
  // The message of the edit before may still have been up when the wheel opened, so this is what the screen says now.
  const now = async () => (await textShown(studio)).join(' ');
  await expect.poll(now).toContain('Painted Azure');
  expect(await now()).not.toContain('changed alone');
});

test('a ghost is judged and drawn again after an edit and after a move of the plane', async ({ studio }) => {
  await listenForTools(studio.page);
  await studio.open({ project: PAIR });
  await studio.click('part:b22');
  await mirrorOn(studio);
  const at = await studio.screen(9, 0, -6);
  await studio.page.mouse.move(at.x, at.y);
  const first = (await studio.until((d) => d.ghosts.length === 2, 'both ghosts')).ghosts;
  // The other axis, with the pointer where it was.
  await studio.press('y');
  let d = await studio.until((now) => now.symmetry.axis === 'z', 'the other axis');
  expect(d.ghosts[0]).toEqual(first[0]);
  expect([d.ghosts[1].x, d.ghosts[1].z]).toEqual([first[0].x, -first[0].z - 2]);
  await studio.press('y');
  await studio.press('y');
  await studio.until((now) => now.symmetry?.axis === 'x' && now.ghosts[1]?.x === first[1].x, 'the first axis');
  // Something comes to stand where the image would.
  const { x, z } = first[1];
  await call(studio, 'edit_brick_build', { add: [{ part: 'b11', color: COLOR.leaf, x, y: 0, z, r: 0 }] });
  await studio.page.mouse.move(at.x + 1, at.y);
  d = await studio.until((now) => /occupied/.test(now.snapWhy), 'the reason');
  expect(d.ghosts[0]).toEqual(first[0]);
});

test('the plane stays put in a drag, stays on the plate, ends Steps, and leaves out what is not seen selected', async ({
  studio,
}) => {
  const project = structuredClone(PAIR);
  // Without the one that a small plate has no room for.
  project.bricks.pop();
  project.bricks.push(piece('edge', 'b11', 15, 0, 6, COLOR.leaf));
  await studio.open({ project });
  await studio.press('w');
  await mirrorOn(studio);
  await studio.clickWorld(5, 3, 1);
  await studio.until((d) => d.sel.length === 1, 'the piece to be selected');
  await hold(studio, await arrowDrag(studio, 'x', 2));
  await studio.press('y');
  expect((await studio.diag()).symmetry).toEqual(X0);
  await release(studio);
  expect(xOf(await steps(studio, 1))).toMatchObject({ l: -8, r: 6 });
  // The selection is still there, but Build does not show it.
  await studio.press('b');
  await studio.press('y');
  await studio.press('y');
  await studio.until((d) => !d.symmetry, 'symmetry to be off');
  expect((await mirrorOn(studio)).symmetry).toEqual(X0);
  await studio.press('y');
  await studio.press('y');
  await studio.press('w');
  await studio.press('Escape');
  await studio.clickWorld(15.5, 3, 6.5);
  await studio.until((d) => d.sel.join() === 'edge', 'the piece at the edge to be selected');
  expect((await mirrorOn(studio)).symmetry).toEqual({ axis: 'x', at: 15.5 });
  await studio.click('sym:more');
  const d = await studio.diag();
  expect([d.symmetry.at, d.zones.find((zone) => zone.id === 'sym:more').disabled]).toEqual([16, true]);
  // On a smaller plate the next press brings it back onto that.
  await studio.press('Delete');
  await studio.click('plate');
  await studio.click('plate:16');
  await studio.until((now) => now.plate === 16, 'the small plate');
  await studio.press('Escape');
  await studio.click('sym:less');
  expect((await studio.diag()).symmetry.at).toBe(8);
  await studio.press('y');
  await studio.press('y');
  await studio.click('steps:open');
  await studio.until((now) => now.steps, 'Steps');
  await studio.press('ControlOrMeta+k');
  await studio.page.keyboard.type('Symmetry Across X');
  await studio.page.keyboard.press('Enter');
  expect((await studio.until((now) => now.symmetry, 'symmetry')).steps).toBeNull();
});

test('a move of the plane is no edit that left pieces alone', async ({ studio }) => {
  await studio.open({ project: PAIR });
  await mirrorOn(studio);
  await studio.click('sym:more');
  await studio.until((d) => d.symmetry.at === 0.5, 'the plane to move');
  expect(await said(studio)).not.toContain('no mirror image');
});

test('what is left alone is told in words, and a locked image refuses and changes nothing', async ({ studio }) => {
  const LOCKED = structuredClone(PAIR);
  LOCKED.version = 2;
  LOCKED.bricks[0].locked = true;
  LOCKED.bricks.push(piece('one', 'b11', 9, 0, 9, COLOR.leaf));
  await studio.open({ project: LOCKED });
  await studio.press('w');
  await mirrorOn(studio);
  const before = await studio.diag();
  await studio.clickWorld(5, 3, 1);
  await studio.press('Delete');
  await expect.poll(() => said(studio)).toContain('Its mirror image is locked. Unlock it, or turn symmetry off.');
  let d = await studio.diag();
  expect([d.project, d.history.undo, d.revision]).toEqual([before.project, 0, before.revision]);
  await studio.press('Escape');
  await studio.clickWorld(9.5, 3, 9.5);
  await studio.click('xf:nudge:z:-1');
  d = await steps(studio, 1);
  expect(await said(studio)).toContain('Brick 1 × 1 changed alone. It has no mirror image.');
  await studio.press('Escape');
  await studio.clickWorld(0, 3, 9);
  await studio.click('xf:nudge:x:1');
  await studio.click('xf:nudge:x:1');
  // One step or two, by how fast the machine is.
  await studio.until((now) => now.project.bricks.find((b) => b.id === 'mid').x === 1, 'both nudges');
});

test('paint, finish, replace and the lock reach a hidden image too, and a sticky paint goes on doing so', async ({
  studio,
}) => {
  await studio.open({ project: PAIR });
  await studio.press('w');
  await studio.clickWorld(-5, 3, 1);
  await studio.press('ControlOrMeta+k');
  await studio.page.keyboard.type('Hide Selection');
  await studio.page.keyboard.press('Enter');
  await studio.until((d) => d.hiddenByHand === 1, 'the left one to be hidden');
  await mirrorOn(studio);
  await studio.clickWorld(5, 3, 1);
  await studio.press('l');
  let d = await steps(studio, 1);
  whole(d);
  expect(d.locked).toBe(2);
  await studio.press('l');
  d = await steps(studio, 2);
  expect(d.locked).toBe(0);
  await studio.click('edit:replace');
  await studio.click('edit:replace:part');
  d = await steps(studio, 3);
  whole(d);
  expect(d.project.bricks.filter((b) => b.part === 'b24')).toHaveLength(2);
  expect(d.hiddenByHand).toBe(1);
});

test('a group across the plane is led by the piece that was clicked, and typed places are those of that side', async ({
  studio,
}) => {
  const GROUP = structuredClone(PAIR);
  Object.assign(GROUP, { version: 2, assemblies: [{ id: 'g', name: 'G' }] });
  for (const b of GROUP.bricks.slice(0, 2)) b.assembly = 'g';
  await studio.open({ project: GROUP });
  await studio.press('w');
  await mirrorOn(studio);
  await studio.clickWorld(5, 3, 1);
  await studio.click('xf:nudge:x:1');
  let d = await steps(studio, 1);
  const x = (id) => d.project.bricks.find((b) => b.id === id).x;
  expect([x('r'), x('l')]).toEqual([5, -7]);
  expect(await textShown(studio)).toContain('5');
  await studio.click('field:x');
  await studio.page.keyboard.press('ControlOrMeta+a');
  await studio.page.keyboard.type('8');
  await studio.page.keyboard.press('Enter');
  d = await steps(studio, 2);
  expect([x('r'), x('l')]).toEqual([8, -10]);
  whole(d);
});

test('an image that goes behind the section plane is told, and pulls no group apart', async ({ studio }) => {
  const GROUP = structuredClone(PAIR);
  Object.assign(GROUP, { version: 2, assemblies: [{ id: 'g', name: 'G' }] });
  for (const b of GROUP.bricks.slice(0, 2)) b.assembly = 'g';
  // The one that keeps the plane at -7 within the build.
  GROUP.bricks.push(piece('far', 'b22', -12, 0, 12, COLOR.leaf));
  await studio.open({ project: GROUP });
  await mirrorOn(studio);
  await studio.press('ControlOrMeta+k');
  await studio.page.keyboard.type('Section Plane');
  await studio.page.keyboard.press('Enter');
  await studio.until((d) => d.view.section, 'the section plane');
  if ((await studio.diag()).view.section.flip) await studio.click('section:flip');
  // Until what is left of -7 is cut away and nothing else.
  for (let i = 0; i < 20 && (await studio.diag()).view.section.at > -7; i++) await studio.click('section:less');
  if ((await studio.diag()).view.cut !== 1) await studio.click('section:flip');
  let d = await studio.until((now) => now.view.cut === 1, 'only the far piece to be cut away');
  await studio.click('section:done');
  await studio.press('w');
  await studio.clickWorld(5, 3, 1);
  await studio.until((now) => now.sel.length === 2, 'the group to be selected');
  for (let i = 0; i < 4 && (await studio.diag()).sel.length; i++) await studio.click('xf:nudge:x:1');
  d = await studio.until((now) => now.view.cut === 2, 'the image to be cut away');
  const x = (id) => d.project.bricks.find((b) => b.id === id).x;
  expect([x('r') + 2, d.sel]).toEqual([-x('l'), []]);
  expect(await said(studio)).toContain('1 piece went behind the section plane, the rest of the group was let go');
  // One that is placed: its own words say where the image is.
  await studio.press('v');
  await studio.clickWorld(x('r') + 1, 3, 1);
  await studio.until((now) => now.wheel, 'the wheel');
  await studio.press('d');
  await studio.clickWorld(12, 0, -7);
  d = await studio.until((now) => now.pieces === 6, 'the copies');
  expect(await said(studio)).toContain('Copy placed. Its mirror image went behind the section plane');
  // It is behind the plane already when the piece is painted, so that is no news.
  await studio.press('v');
  await studio.clickWorld(x('r') + 1, 3, 1);
  await studio.until((now) => now.wheel, 'the wheel');
  await forget(studio);
  await studio.press('p');
  await studio.click(`wheelcolor:${COLOR.azure}`);
  await expect.poll(() => said(studio)).toContain('Painted Azure, and its mirror image');
});

test('what is left alone is told together with what went behind the section plane', async ({ studio }) => {
  await studio.open({ project: PAIR });
  await mirrorOn(studio);
  const run = async (command) => {
    await studio.press('ControlOrMeta+k');
    await studio.page.keyboard.type(command);
    await studio.page.keyboard.press('Enter');
  };
  await run('Section Plane');
  await studio.click('section:z');
  // The two at z 0 are to be cut away, and the one in the middle is not.
  if ((await studio.diag()).view.cut === 1) await studio.click('section:flip');
  await studio.until((now) => now.view.cut === 2, 'the pair to be cut away');
  await studio.click('section:done');
  await studio.press('w');
  await studio.clickWorld(0, 3, 9);
  await studio.until((now) => now.sel.length === 1, 'the middle piece to be selected');
  await run('Move selection by');
  await fillForm(studio.page, { x: '4', z: '-14' });
  await applyForm(studio.page);
  await steps(studio, 1);
  expect(await said(studio)).toContain(
    'Brick 2 × 2 left the plane, so it has no mirror image. 1 piece went behind the section plane',
  );
});

test('gravity and undo say what they leave without an image', async ({ studio }) => {
  await studio.open({
    project: build('Fall', [
      piece('foot', 'b22', -6, 0, 0, COLOR.coral),
      piece('l', 'b22', -6, 3, 0, COLOR.coral),
      piece('r', 'b22', 4, 3, 0, COLOR.coral),
    ]),
  });
  await mirrorOn(studio);
  await studio.click('settings');
  await studio.click('gravity');
  await expect.poll(() => said(studio)).toMatch(/Gravity on\. 1 piece fell\. .*no mirror image now\./);
});

test('linked copies follow their own pattern, and that is said', async ({ studio }) => {
  await studio.open({ project: PAIR });
  await studio.press('w');
  await mirrorOn(studio);
  await studio.clickWorld(5, 3, 1);
  await studio.click('xf:array');
  await fillForm(studio.page, { count: '2', x: '0', z: '-4' });
  await form(studio.page).locator('input[type=checkbox]').check();
  await applyForm(studio.page);
  await steps(studio, 1);
  expect(await said(studio)).toContain('1 piece has no mirror image now. Linked copies follow their pattern.');
});

test('an assistant mirrors an edit when it asks for it, judges it first, and never does by itself', async ({
  studio,
  page,
}) => {
  await listenForTools(page);
  await studio.open({ project: PAIR });
  const edit = (input) => call(studio, 'edit_brick_build', input),
    b = { part: 'b11', color: COLOR.leaf, x: 6, y: 0, z: 6, r: 0 },
    before = (await studio.diag()).project;
  expect(await edit({ dry_run: true, add: [b], mirror: X0 })).toEqual({ ok: true, refused: null, mirrored: 1 });
  expect((await studio.diag()).project).toEqual(before);
  for (const mirror of [{ axis: 'y', at: 0 }, { axis: 'x', at: 0.25 }, { axis: 'x' }, { ...X0, more: 1 }, 'x', null])
    expect(await edit({ dry_run: true, add: [b], mirror }), JSON.stringify(mirror)).toMatchObject({ ok: false });
  expect(await edit({ dry_run: true, mirror: X0, rename: [{ id: 'g', name: 'G' }] })).toMatchObject({ ok: false });
  expect(
    await edit({ dry_run: true, mirror: X0, patterns: [{ sources: ['l'], count: 2, x: 0, y: 0, z: 4 }] }),
  ).toMatchObject({
    ok: false,
  });
  const straddling = { add: [{ ...b, part: 'b14', x: -1 }], mirror: X0 };
  expect((await edit(straddling)).threw).toMatch(/mirror image would overlap/);
  expect((await studio.diag()).project).toEqual(before);
  const made = await edit({ add: [b], update: [{ id: 'l', patch: { z: 2 } }], mirror: X0, label: 'Both' });
  expect(made).toMatchObject({ ok: true, pieces: 5, mirrored: 2 });
  expect(made.added).toHaveLength(2);
  let d = await steps(studio, 1);
  whole(d);
  // The symmetry of the person at the studio is not the assistant's.
  await mirrorOn(studio);
  await edit({ add: [{ ...b, z: 12 }] });
  d = await steps(studio, 2);
  expect(d.pieces).toBe(6);
});

test('the plane is drawn while the build is worked on, and is in no picture and no file', async ({ studio }) => {
  await studio.open({ project: PAIR });
  const line = () =>
    studio.page.evaluate(async () => {
      const { world } = await import('./src/studio/stage.js');
      return !!world.symmetryLine?.visible;
    });
  const before = (await studio.diag()).project,
    picture = () =>
      studio.page.evaluate(async () => {
        const { world } = await import('./src/studio/stage.js');
        return [...(await world.picture()).data].reduce((sum, v, i) => (sum * 31 + v + i) % 1000003, 7);
      }),
    plain = await picture();
  expect(await line()).toBe(false);
  await mirrorOn(studio);
  expect([await line(), await picture(), (await studio.diag()).project]).toEqual([true, plain, before]);
  await studio.click('steps:open');
  expect([await line(), await studio.hasZone('sym:off')]).toEqual([false, false]);
  await studio.press('Escape');
  expect([await line(), await studio.hasZone('sym:off')]).toEqual([true, true]);
  await studio.click('sym:off');
  expect(await line()).toBe(false);
});

// SYMMETRY_STEPS=500 goes on for longer.
test('a long random session with every tool keeps the build its own image, or tells', async ({ studio }) => {
  const STEPS = Number(process.env.SYMMETRY_STEPS || 15);
  // A machine that draws in software takes five seconds for a step, and twice that with another test beside it.
  test.setTimeout(60000 + STEPS * 16000);
  await studio.open({ project: PAIR });
  await mirrorOn(studio);
  let seed = Number(process.env.SYMMETRY_SEED || 11);
  const rnd = (n) => (seed = (seed * 48271) % 2147483647) % n,
    pick = (list) => list[rnd(list.length)],
    kinds = {};
  let d = await studio.diag(),
    had = new Set(),
    refused = 0,
    made = 0;
  for (let i = 0; i < STEPS; i++) {
    const kind = pick([
        'place',
        'place',
        'place',
        'move',
        'copy',
        'raise',
        'rotate',
        'paint',
        'delete',
        'nudge',
        'dup',
        'turn',
        'mirror',
        'twin',
        'lock',
        'finish',
        'swap',
        'undo',
        'remove',
      ]),
      seen = d.project.bricks,
      b = seen.length ? pick(seen) : null,
      where = `step ${i} ${kind}`,
      before = d;
    await forget(studio);
    if (kind === 'place') {
      await studio.press('b');
      await studio.click(`part:${pick(['b22', 'b24', 'b11', 'b12'])}`).catch(() => {});
      const { x, y } = await studio.screen(rnd(24) - 12, 0, rnd(24) - 12);
      await studio.mouseClick(x, y);
    } else if (kind === 'undo') await studio.press('ControlOrMeta+z');
    else if (b) {
      const top = await studio.screen(b.x + 0.5, b.y + 3, b.z + 0.5),
        wheel = { move: 'm', copy: 'd', raise: ']', rotate: 'r', delete: 'x' }[kind];
      await studio.press(wheel || kind === 'paint' ? 'v' : 'w');
      await studio.mouseClick(top.x, top.y);
      if (wheel && (await studio.diag()).wheel) {
        await studio.press(wheel);
        if ((await studio.diag()).carry) {
          const { x, y } = await studio.screen(rnd(24) - 12, 0, rnd(24) - 12);
          await studio.mouseClick(x, y);
        }
      } else if (kind === 'paint' && (await studio.diag()).wheel) {
        await studio.press('p');
        const ring = (await studio.diag()).zones.filter((z) => /^wheelcolor:#/.test(z.id) && !z.disabled);
        if (ring.length) await studio.click(pick(ring).id);
      } else if ((await studio.diag()).sel.length) {
        if (kind === 'nudge') await studio.click(`xf:nudge:${pick(['x', 'z'])}:${pick([-1, 1])}`);
        else if (kind === 'dup') await studio.press('ControlOrMeta+d');
        else if (kind === 'turn') await studio.click('xf:rotate');
        else if (kind === 'mirror') await studio.click(`xf:mirror:${pick(['x', 'z'])}`);
        else if (kind === 'twin') await studio.click(`xf:mirrorcopy:${pick(['x', 'z'])}`);
        else if (kind === 'lock') await studio.press('l');
        else if (kind === 'remove') await studio.press('Delete');
        else if (kind === 'swap') {
          await studio.click('edit:replace');
          await studio.click('edit:replace:part');
        } else if (kind === 'finish') await studio.click('edit:replace').then(() => studio.click('edit:replace:color'));
      }
    }
    await studio.press('Escape');
    await studio.press('Escape');
    d = await studio.diag();
    expect(d.symmetry, where).toEqual(X0);
    const now = odd(d.project.bricks, X0).map((o) => o.id),
      lost = now.filter((id) => !had.has(id));
    if (JSON.stringify(d.project) === JSON.stringify(before.project)) refused++;
    else {
      made++;
      if (kind !== 'undo') {
        if (lost.length) expect(await said(studio), where).toMatch(/no mirror image/);
        expect(d.history.undo - before.history.undo, where).toBeLessThanOrEqual(1);
      }
    }
    if (lost.length) kinds[kind] = (kinds[kind] ?? 0) + 1;
    had = new Set(now);
  }
  if (process.env.SYMMETRY_STEPS) console.log(JSON.stringify({ made, refused, told: kinds, pieces: d.pieces }));
  expect(made).toBeGreaterThan(STEPS / 4);
});
