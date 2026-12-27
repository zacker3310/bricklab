// Edits that do what they say, on the desktop: the Undo in a message, typed values, groups that stay whole, copies of
// groups, what a click picks, and what Undo leaves selected.
import {
  test,
  form,
  fillForm,
  applyForm,
  formError,
  inline,
  inlineError,
  textSeen,
  textShown,
} from './support/panels.js';
import { expect, COLOR } from './support/studio.js';
import { call, listenForTools } from './support/tools.js';
import { build, clickGround, clickPiece, handle, hold, piece, release, spots, arrowDrag } from './support/move.js';

const a = piece('a', 'b22', -8, 0, -2, COLOR.coral),
  b = piece('b', 'b22', -4, 0, -2, COLOR.coral),
  c = piece('c', 'b22', 0, 0, 4, COLOR.ocean),
  THREE = build([a, b, c]),
  inWing = (o) => ({ ...o, assembly: 'wing' }),
  WING = build([inWing(a), inWing(b), c], { version: 2, assemblies: [{ id: 'wing', name: 'Wing' }] });

async function open(studio, project = THREE) {
  await studio.open({ project });
  await studio.press('w');
  return studio.until((d) => d.tool === 'transform', 'the Move tool to be in hand');
}
const where = async (studio) => spots(await studio.bricks());
const said = async (studio, words) => expect(await textSeen(studio)).toContain(words);
const undos = (d) => d.zones.filter((z) => z.id === 'undo').length;
async function command(studio, name) {
  await studio.press('ControlOrMeta+k');
  await studio.page.keyboard.type(name);
  await studio.page.keyboard.press('Enter');
  await studio.frames();
}
const names = (d) => (d.project.assemblies ?? []).map((g) => g.name).sort();
// The pieces of each group, by the group's name.
const members = (d) =>
  Object.fromEntries(
    (d.project.assemblies ?? []).map((g) => [g.name, d.project.bricks.filter((o) => o.assembly === g.id).length]),
  );

// ---- 1. The Undo in a message ----

test('the Undo in a message goes as soon as another edit is made, undone or redone', async ({ studio }) => {
  await open(studio);
  await clickPiece(studio, c);
  await studio.press('Delete');
  await studio.until((d) => undos(d) === 2, 'the message to offer Undo');
  await said(studio, '1 piece deleted');
  await clickPiece(studio, a);
  await studio.press(']');
  const after = await studio.diag();
  expect(after.history.undo).toBe(2);
  expect(undos(after)).toBe(1);
  // One of its own still works.
  await studio.press('Delete');
  await studio.until((d) => undos(d) === 2, 'the next message to offer Undo');
  await studio.click('undo');
  expect((await studio.bricks()).map((o) => o.id)).toEqual(['a', 'b']);
});

test('another plate, then a copy of everything: no Undo is left that would take back the wrong one', async ({
  studio,
}) => {
  await open(studio);
  await studio.click('plate');
  await studio.click('plate:48');
  await studio.until((d) => d.plate === 48 && undos(d) === 2, 'the message about the plate');
  await studio.press('ControlOrMeta+a');
  await studio.press('ControlOrMeta+d');
  const copied = await studio.until((d) => d.pieces === 6, 'the copy');
  expect(undos(copied)).toBe(1);
  await studio.click('undo');
  const back = await studio.diag();
  expect([back.pieces, back.plate]).toEqual([3, 48]);
});

test('an edit that changed nothing offers no Undo of the edit before it', async ({ studio }) => {
  await open(studio);
  await clickPiece(studio, c);
  await studio.press(']');
  await studio.press('v');
  await clickPiece(studio, a);
  await studio.clickSlot('paint');
  await studio.click(`wheelcolor:${COLOR.coral}`);
  const d = await studio.diag();
  await said(studio, 'Painted Coral');
  expect([d.history.undo, undos(d)]).toEqual([1, 1]);
});

// ---- 4. Typed values ----

const typeIn = async (studio, id, text) => {
  await studio.click(id);
  await expect(inline(studio.page)).toBeFocused();
  await studio.page.keyboard.type(text);
};

test('Tab applies a typed place and goes to the next field, Shift+Tab to the one before', async ({ studio }) => {
  await open(studio);
  await clickPiece(studio, c);
  await typeIn(studio, 'field:x', '6');
  await studio.page.keyboard.press('Tab');
  await expect(inline(studio.page)).toHaveValue('0');
  expect((await where(studio)).c).toEqual([6, 0, 4, 0]);
  await studio.page.keyboard.type('3');
  await studio.page.keyboard.press('Tab');
  await expect(inline(studio.page)).toHaveValue('4');
  expect((await where(studio)).c).toEqual([6, 3, 4, 0]);
  await studio.page.keyboard.press('Shift+Tab');
  await expect(inline(studio.page)).toHaveValue('3');
  await studio.page.keyboard.press('Shift+Tab');
  await expect(inline(studio.page)).toHaveValue('6');
  // Going past values as they are is no edit.
  expect((await studio.diag()).history.undo).toBe(2);
  await studio.page.keyboard.press('Shift+Tab');
  await expect(inline(studio.page)).toHaveValue('4');
  await studio.page.keyboard.press('Escape');
  await expect(inline(studio.page)).toHaveCount(0);
});

test('a press elsewhere applies a typed place and does nothing else', async ({ studio }) => {
  await open(studio);
  await clickPiece(studio, c);
  await typeIn(studio, 'field:x', '6');
  // On a control, which is not pressed.
  await studio.click('xf:nudge:y:1');
  await expect(inline(studio.page)).toHaveCount(0);
  let d = await studio.diag();
  expect(spots(d.project.bricks).c).toEqual([6, 0, 4, 0]);
  expect(d.history.undo).toBe(1);
  // On the ground, which would have cleared the selection.
  await typeIn(studio, 'field:x', '7');
  const p = await studio.worldPoint(-8, 0, 8);
  await studio.mouseClick(p.x, p.y);
  await expect(inline(studio.page)).toHaveCount(0);
  d = await studio.diag();
  expect([spots(d.project.bricks).c, d.sel, d.history.undo]).toEqual([[7, 0, 4, 0], ['c'], 2]);
  // The next press is one of its own again, once it can be no double click.
  await studio.page.waitForTimeout(600);
  await studio.mouseClick(p.x, p.y);
  expect((await studio.diag()).sel).toEqual([]);
});

test('a double click elsewhere is one press, and its second half reaches nothing', async ({ studio, page }) => {
  await open(studio);
  await clickPiece(studio, c);
  const p = await studio.worldPoint(-8, 0, 8);
  await typeIn(studio, 'field:x', '6');
  await page.mouse.dblclick(p.x, p.y);
  await expect(inline(page)).toHaveCount(0);
  expect((await studio.diag()).sel).toEqual(['c']);
  // On Undo it would take back at once what was typed.
  const z = await studio.pointOn('undo');
  await typeIn(studio, 'field:x', '7');
  await page.mouse.dblclick(z.x, z.y);
  await studio.frames();
  expect((await where(studio)).c).toEqual([7, 0, 4, 0]);
});

test('after a press elsewhere the keyboard still works every button', async ({ studio, page }) => {
  await open(studio);
  await clickPiece(studio, c);
  await typeIn(studio, 'field:x', '6');
  const p = await studio.worldPoint(-8, 0, 8);
  await studio.mouseClick(p.x, p.y);
  // No press of the mouse from here on.
  await command(studio, 'Set Position');
  await fillForm(page, { x: '7' });
  await page.keyboard.press('Enter');
  await expect(form(page)).toHaveCount(0);
  expect((await where(studio)).c).toEqual([7, 0, 4, 0]);
});

test('a value that cannot be read keeps the field open on Tab and on a press elsewhere, and says so', async ({
  studio,
}) => {
  await open(studio);
  await clickPiece(studio, c);
  await typeIn(studio, 'field:x', 'far');
  const leave = [
    () => studio.page.keyboard.press('Tab'),
    async () => {
      const p = await studio.worldPoint(-8, 0, 8);
      await studio.mouseClick(p.x, p.y);
    },
  ];
  for (const go of leave) {
    await go();
    expect(await inlineError(studio.page)).toContain('Enter a number, like 4, +2, 24mm or 3 plates');
    await expect(inline(studio.page)).toHaveValue('far');
    await expect(inline(studio.page)).toBeFocused();
    const d = await studio.diag();
    expect([d.sel, d.history.undo]).toEqual([['c'], 0]);
  }
  await studio.page.keyboard.press('Escape');
  await expect(inline(studio.page)).toHaveCount(0);
  expect((await studio.diag()).history.undo).toBe(0);
});

test('a second press elsewhere lets go of a refused value, unless it was changed since', async ({ studio }) => {
  await open(studio);
  await clickPiece(studio, c);
  const p = await studio.worldPoint(-8, 0, 8),
    away = async () => {
      await studio.mouseClick(p.x, p.y);
      // Two presses in one breath are one, as nobody has read a word between them.
      await studio.page.waitForTimeout(600);
    };
  await typeIn(studio, 'field:x', 'far');
  await studio.page.mouse.dblclick(p.x, p.y);
  await studio.page.waitForTimeout(600);
  expect(await inlineError(studio.page)).toMatch(/^Enter a number.*Press elsewhere again to let go of it\.$/);
  await inline(studio.page).fill('farther');
  await away();
  await expect(inline(studio.page)).toHaveValue('farther');
  await away();
  await expect(inline(studio.page)).toHaveCount(0);
  const d = await studio.diag();
  expect([d.sel, d.history.undo, spots(d.project.bricks).c]).toEqual([['c'], 0, [0, 0, 4, 0]]);
  await away();
  expect((await studio.diag()).sel).toEqual([]);
});

test('a field whose pieces are gone closes at the first press, and says so', async ({ studio }) => {
  await listenForTools(studio.page);
  await open(studio);
  await clickPiece(studio, c);
  await typeIn(studio, 'field:x', '6');
  await call(studio, 'edit_brick_build', { remove: ['c'] });
  const p = await studio.worldPoint(-8, 0, 8);
  await studio.mouseClick(p.x, p.y);
  await expect(inline(studio.page)).toHaveCount(0);
  await said(studio, 'Some of these pieces are gone');
  expect((await studio.diag()).history.undo).toBe(1);
});

test('a typed expression goes to its own parameter, wherever that stands by now', async ({ studio }) => {
  await listenForTools(studio.page);
  const [gap, high] = [
    { name: 'gap', expr: '2' },
    { name: 'high', expr: '5' },
  ];
  await open(studio, { ...THREE, version: 2, parameters: [gap, high] });
  await command(studio, 'Parameters and Patterns');
  await typeIn(studio, 'param:edit:0', '9');
  await call(studio, 'set_brick_parameters', { parameters: [high, gap] });
  await studio.frames(4);
  // The field goes with it.
  expect((await inline(studio.page).boundingBox()).y).toBe((await studio.zone('param:edit:1')).y);
  await studio.page.keyboard.press('Enter');
  expect((await studio.diag()).project.parameters).toEqual([high, { ...gap, expr: '9' }]);
  await typeIn(studio, 'param:edit:1', '7');
  await call(studio, 'set_brick_parameters', { parameters: [high] });
  await studio.page.keyboard.press('Enter');
  await expect(inline(studio.page)).toHaveCount(0);
  await said(studio, 'That parameter is gone');
  expect((await studio.diag()).project.parameters).toEqual([high]);
});

test('a click that no pointer made is let through after a press elsewhere', async ({ studio, page }) => {
  await open(studio);
  await clickPiece(studio, c);
  await typeIn(studio, 'field:x', '6');
  const p = await studio.worldPoint(-8, 0, 8);
  await studio.mouseClick(p.x, p.y);
  await page.evaluate(() => {
    const button = document.createElement('button');
    button.id = 'by-assistive-technology';
    button.onclick = () => (button.textContent = 'clicked');
    document.body.append(button);
  });
  // As a screen reader does it: a click, and no press before it.
  await page.locator('#by-assistive-technology').dispatchEvent('click');
  await expect(page.locator('#by-assistive-technology')).toHaveText('clicked');
});

test('Tab goes from one parameter to the next in Design', async ({ studio }) => {
  const parameters = [
    { name: 'gap', expr: '2' },
    { name: 'rise', expr: '3' },
  ];
  await open(studio, { ...THREE, version: 2, parameters });
  await command(studio, 'Parameters and Patterns');
  await typeIn(studio, 'param:edit:0', '5');
  await studio.page.keyboard.press('Tab');
  await expect(inline(studio.page)).toHaveValue('3');
  await studio.page.keyboard.type('6');
  await studio.page.keyboard.press('Enter');
  const { project, history } = await studio.diag();
  expect(project.parameters.map((p) => p.expr)).toEqual(['5', '6']);
  expect(history.undo).toBe(2);
});

test('an open field follows its place when the window changes, with what was typed', async ({ studio }) => {
  await open(studio);
  await clickPiece(studio, c);
  await typeIn(studio, 'field:x', '6');
  await studio.page.setViewportSize({ width: 1100, height: 820 });
  await studio.frames(4);
  const zone = await studio.zone('field:x'),
    box = await inline(studio.page).boundingBox();
  expect([box.x, box.y]).toEqual([zone.x, zone.y]);
  await expect(inline(studio.page)).toHaveValue('6');
  // A window too small for the panel it belongs to keeps it on the screen.
  await studio.page.setViewportSize({ width: 390, height: 700 });
  await studio.frames(4);
  const small = await inline(studio.page).boundingBox();
  expect(small.x >= 0 && small.x + small.width <= 390 && small.y + small.height <= 700).toBe(true);
  await studio.page.keyboard.press('Enter');
  expect((await where(studio)).c).toEqual([6, 0, 4, 0]);
});

test('Array takes units, linked or not', async ({ studio }) => {
  const { page } = studio;
  await open(studio);
  await clickPiece(studio, c);
  await command(studio, 'Array Selection');
  await fillForm(page, { count: '2', x: '25mm' });
  await applyForm(page);
  await expect(formError(page)).toHaveText('Steps are whole studs; 25mm lands between them');
  await fillForm(page, { x: '24mm', y: '2 studs' });
  await applyForm(page);
  await expect(form(page)).toHaveCount(0);
  let copies = (await studio.bricks()).filter((o) => !['a', 'b', 'c'].includes(o.id));
  expect(copies.map((o) => [o.x, o.y, o.z])).toEqual([[3, 5, 4]]);
  await studio.press('ControlOrMeta+z');
  await studio.press('Escape');
  await clickPiece(studio, c);
  await command(studio, 'Array Selection');
  await fillForm(page, { count: '2', x: '32mm', link: true });
  await applyForm(page);
  await expect(form(page)).toHaveCount(0);
  const { project } = await studio.diag();
  expect(project.features[0]).toMatchObject({ count: '2', x: '4', y: '0', z: '0' });
  copies = project.bricks.filter((o) => o.feature);
  expect(copies.map((o) => [o.x, o.y, o.z])).toEqual([[4, 0, 4]]);
});

// ---- 5. A group moves whole ----

// Hides `b`, a piece of the group, in the panel, and selects what is left of the group on the build.
async function halfHidden(studio, project = WING) {
  await open(studio, project);
  await studio.press('g');
  await studio.click('tree:fold:wing');
  await studio.click('tree:eye:piece:b');
  await studio.press('g');
  await clickPiece(studio, a);
  const d = await studio.until((now) => now.sel.length === 1, 'the piece in sight to be selected');
  expect(d.hiddenByHand).toBe(1);
  return d;
}

test('a group with a hidden piece is nudged, turned, dragged, typed and deleted whole, and says so', async ({
  studio,
}) => {
  await halfHidden(studio);
  const apart = async () => {
    const { a: one, b: two } = await where(studio);
    return [two[0] - one[0], two[1] - one[1], two[2] - one[2]];
  };
  await studio.press(']');
  let d = await studio.diag();
  expect(await apart()).toEqual([4, 0, 0]);
  await said(studio, '1 hidden piece went along');
  expect(d.undoLabel).toEqual('Move 2 pieces');
  await studio.press('[');

  await hold(studio, await arrowDrag(studio, 'z', -3));
  await release(studio);
  d = await studio.diag();
  expect(spots(d.project.bricks)).toEqual({ a: [-8, 0, -5, 0], b: [-4, 0, -5, 0], c: [0, 0, 4, 0] });
  await said(studio, '1 hidden piece went along');
  expect(d.undoLabel).toEqual('Move 2 pieces');

  await typeIn(studio, 'field:x', '-6');
  await studio.page.keyboard.press('Enter');
  expect(await apart()).toEqual([4, 0, 0]);
  expect((await where(studio)).a[0]).toBe(-6);

  await studio.press('r');
  d = await studio.diag();
  await said(studio, '1 hidden piece went along');
  expect(d.undoLabel).toEqual('Rotate 2 pieces');
  expect((await apart()).map(Math.abs)).toEqual([0, 0, 4]);

  const { undo } = d.history;
  await studio.press('Delete');
  d = await studio.diag();
  expect(d.project.bricks.map((o) => o.id)).toEqual(['c']);
  await said(studio, '2 pieces deleted, 1 of them hidden');
  expect(d.history.undo).toEqual(undo + 1);
});

test('with symmetry on and pieces that fall the message still counts the hidden ones', async ({ studio }) => {
  const on = piece('d', 'b22', -4, 3, -2, COLOR.ocean);
  await halfHidden(studio, { ...WING, bricks: [...WING.bricks, on] });
  await command(studio, 'Workshop Settings');
  await studio.click('gravity');
  await studio.press('Escape');
  await studio.press('ArrowUp');
  await studio.press('ArrowUp');
  await said(studio, 'Moved. 1 piece fell. 1 hidden piece went along');
  await studio.press('y');
  await studio.press('ArrowUp');
  // Two that have nothing across the plane, and the hidden one with them.
  expect([...(await textSeen(studio))].filter((t) => /mirror image\. 1 hidden piece went along$/.test(t))).toHaveLength(
    1,
  );
});

const undo = (studio) => studio.press('ControlOrMeta+z');
const eye = async (studio, ...rows) => {
  await studio.press('g');
  for (const row of rows) await studio.click(`tree:eye:${row}`);
  await studio.press('g');
};

test('only pieces that are out of sight go along unseen, whatever else is hidden', async ({ studio }) => {
  await open(studio, WING);
  await eye(studio, 'loose:');
  // One piece picked for itself in a group that is all in sight goes alone.
  await clickPiece(studio, a, { modifiers: ['Alt'] });
  await studio.press('Delete');
  expect((await studio.bricks()).map((o) => o.id)).toEqual(['b', 'c']);
  await said(studio, '1 piece deleted');
  await undo(studio);
  expect((await studio.diag()).sel).toEqual(['a']);
});

test('a group that Undo brings back is selected whole', async ({ studio }) => {
  await open(studio, WING);
  await eye(studio, 'loose:');
  await clickPiece(studio, a);
  await studio.press('ControlOrMeta+Shift+g');
  await studio.press('Escape');
  await clickPiece(studio, a);
  expect((await studio.diag()).sel).toEqual(['a']);
  await undo(studio);
  expect((await studio.diag()).sel).toEqual(['a', 'b']);
  await studio.press('Delete');
  await said(studio, '2 pieces deleted');
});

test('pieces of the group that come into sight join the selection, but not one picked for itself', async ({
  studio,
}) => {
  await halfHidden(studio);
  await command(studio, 'Show All Pieces');
  expect((await studio.diag()).sel).toEqual(['a', 'b']);
  await studio.press(']');
  expect((await studio.diag()).undoLabel).toBe('Move 2 pieces');
  await eye(studio, 'piece:b', 'loose:');
  expect((await studio.diag()).sel).toEqual(['a']);
  // By its own eye, with others still hidden.
  await eye(studio, 'piece:b');
  expect((await studio.diag()).sel).toEqual(['a', 'b']);
  await eye(studio, 'piece:b');
  await studio.press('Escape');
  await clickPiece(studio, (await studio.bricks())[0], { modifiers: ['Alt'] });
  await command(studio, 'Show All Pieces');
  expect((await studio.diag()).sel).toEqual(['a']);
});

test('a group picked by its row is selected whole again too, and a piece taken out of it stays out', async ({
  studio,
}) => {
  await open(studio, WING);
  await eye(studio, 'piece:b').catch(async () => {
    await studio.click('tree:fold:wing');
    await studio.click('tree:eye:piece:b');
    await studio.press('g');
  });
  await studio.press('g');
  await studio.click('tree:pick:group:wing');
  expect((await studio.diag()).sel).toEqual(['a']);
  await studio.click('tree:eye:piece:b');
  expect((await studio.diag()).sel).toEqual(['a', 'b']);
  await studio.click('tree:pick:piece:b', { modifiers: ['Shift'] });
  expect((await studio.diag()).sel).toEqual(['a']);
  await studio.click('tree:eye:loose:');
  await studio.click('tree:eye:loose:');
  expect((await studio.diag()).sel).toEqual(['a']);
});

test('a piece taken out of a selection stays out of its edits when it is hidden, and comes back with its group', async ({
  studio,
}) => {
  await open(studio, WING);
  await studio.press('g');
  await studio.click('tree:fold:wing');
  await clickPiece(studio, a);
  const row = () => studio.click('tree:pick:piece:b', { modifiers: ['Shift'] });
  await row();
  expect((await studio.diag()).sel).toEqual(['a']);
  await command(studio, 'Isolate Selection');
  await studio.press('Delete');
  expect((await studio.bricks()).map((o) => o.id)).toEqual(['b', 'c']);
  await said(studio, '1 piece deleted');
  await undo(studio);
  await command(studio, 'Show All Pieces');
  expect((await studio.diag()).sel).toEqual(['a']);
  // By the row of the group, and hidden by its own eye.
  await studio.click('tree:pick:group:wing');
  await row();
  await studio.click('tree:eye:piece:b');
  await studio.press(']');
  expect((await studio.diag()).undoLabel).toBe('Move 1 piece');
  await studio.click('tree:eye:piece:b');
  expect((await studio.diag()).sel).toEqual(['a']);
  // Taken in again, the group is whole as it was before, and its copy is a group.
  await undo(studio);
  await studio.click('tree:pick:group:wing');
  await row();
  await row();
  expect([...(await studio.diag()).sel].sort()).toEqual(['a', 'b']);
  await studio.press('ControlOrMeta+d');
  await studio.until((d) => d.project.bricks.length === 5, 'the copy');
  expect(Object.values(members(await studio.diag()))).toEqual([2, 2]);
});

test('pieces that the section plane gives back join the selection of their group', async ({ studio }) => {
  await open(studio);
  await studio.press('ControlOrMeta+a');
  await studio.press('ControlOrMeta+g');
  await studio.press('Escape');
  await command(studio, 'Section Plane');
  const cut = await studio.until((d) => d.view.cut > 0 && d.view.cut < 3, 'the plane to cut some of them away');
  await command(studio, 'Select All');
  expect((await studio.diag()).sel).toHaveLength(3 - cut.view.cut);
  await command(studio, 'Show All Pieces');
  expect((await studio.diag()).sel).toHaveLength(3);
});

test('a selected piece that an assistant puts into a group takes the group into the selection', async ({ studio }) => {
  await listenForTools(studio.page);
  await open(studio, WING);
  await clickPiece(studio, c);
  await call(studio, 'edit_brick_build', { regroup: [{ pieces: ['c'], to: 'wing' }] });
  expect([...(await studio.diag()).sel].sort()).toEqual(['a', 'b', 'c']);
  await studio.press(']');
  expect((await studio.diag()).undoLabel).toBe('Move 3 pieces');
});

test('no hidden piece is said to have gone along when nothing moved', async ({ studio }) => {
  await halfHidden(studio);
  await command(studio, 'Mirror Selection in Z');
  const d = await studio.diag();
  expect(d.history.undo).toBe(0);
  expect(await textSeen(studio)).not.toContain('1 hidden piece went along');
});

for (const name of ['Linked Mirror Image', 'Linked Copies Around a Point', 'Array Selection'])
  test(`linked copies of a group take its hidden pieces along, and say so: ${name}`, async ({ studio }) => {
    await halfHidden(studio);
    await command(studio, name);
    if (name === 'Array Selection') await form(studio.page).locator('input[name=link]').check();
    await applyForm(studio.page);
    await expect(form(studio.page)).toHaveCount(0);
    expect((await studio.diag()).project.features[0].sources).toEqual(['a', 'b']);
    await said(studio, 'Linked. 1 hidden piece went along');
  });

test('a group that the section plane cuts moves whole too', async ({ studio }) => {
  await open(studio);
  await studio.press('ControlOrMeta+a');
  await studio.press('ControlOrMeta+g');
  await studio.press('Escape');
  await command(studio, 'Section Plane');
  const cut = await studio.until((d) => d.view.cut > 0 && d.view.cut < 3, 'the plane to cut some of them away');
  const before = spots(cut.project.bricks);
  await command(studio, 'Select All');
  expect((await studio.diag()).sel).toHaveLength(3 - cut.view.cut);
  await studio.press(']');
  const after = await where(studio);
  for (const id of ['a', 'b', 'c']) expect(after[id][1] - before[id][1], id).toBe(1);
  await said(studio, `${cut.view.cut} hidden piece${cut.view.cut === 1 ? '' : 's'} went along`);
});

test('a locked piece in a group refuses the whole of it, hidden or not', async ({ studio }) => {
  const locked = { ...WING, bricks: [inWing(a), { ...inWing(b), locked: true }, c] };
  await halfHidden(studio, locked);
  await studio.press(']');
  let d = await studio.diag();
  await said(studio, 'This piece is locked. Unlock it first.');
  expect(d.history.undo).toEqual(0);
  await command(studio, 'Unlock Selection');
  await studio.press(']');
  d = await studio.diag();
  expect(spots(d.project.bricks)).toMatchObject({ a: [-8, 1, -2, 0], b: [-4, 1, -2, 0] });
});

test('one piece that was picked out of a half hidden group moves alone', async ({ studio }) => {
  await halfHidden(studio);
  await studio.press('g');
  await studio.click('tree:pick:piece:a');
  await studio.press(']');
  expect(await where(studio)).toMatchObject({ a: [-8, 1, -2, 0], b: [-4, 0, -2, 0] });
});

// ---- 6. Copies of a group ----

test('a copy, a twin and an array of a group are groups with names of their own, in one step each', async ({
  studio,
}) => {
  await open(studio, WING);
  await clickPiece(studio, a);
  await clickPiece(studio, c, { modifiers: ['Shift'] });
  await studio.press('ControlOrMeta+d');
  let d = await studio.until((now) => now.pieces === 6, 'the copy');
  expect(members(d)).toEqual({ Wing: 2, 'Wing 2': 2 });
  expect(d.project.bricks.filter((o) => !o.assembly)).toHaveLength(2);
  expect([d.history.undo, d.undoLabel, d.sel.length]).toEqual([1, 'Copy 3 pieces', 3]);
  await studio.press('ControlOrMeta+z');
  d = await studio.diag();
  expect([names(d), d.pieces, d.history.undo]).toEqual([['Wing'], 3, 0]);
  await studio.press('ControlOrMeta+Shift+z');
  expect(members(await studio.diag())).toEqual({ Wing: 2, 'Wing 2': 2 });
  await studio.press('ControlOrMeta+z');

  await studio.press('Escape');
  await clickPiece(studio, a);
  await command(studio, 'Mirror Copy in Z');
  d = await studio.until((now) => now.pieces === 5, 'the twin');
  expect([members(d), d.history.undo]).toEqual([{ Wing: 2, 'Wing 2': 2 }, 1]);
  await studio.press('ControlOrMeta+z');

  await studio.press('Escape');
  await clickPiece(studio, a);
  await command(studio, 'Array Selection');
  await fillForm(studio.page, { count: '3', x: '0', y: '3' });
  await applyForm(studio.page);
  d = await studio.until((now) => now.pieces === 7, 'the array');
  expect([members(d), d.history.undo]).toEqual([{ Wing: 2, 'Wing 2': 2, 'Wing 3': 2 }, 1]);
});

test('with symmetry on the copy of a group that reaches over the plane is one group', async ({ studio }) => {
  const left = piece('l', 'b22', -6, 0, 0, COLOR.coral),
    right = piece('r', 'b22', 4, 0, 0, COLOR.coral),
    groups = { version: 2, assemblies: [{ id: 'wing', name: 'Wing' }] };
  await open(studio, build([inWing(left), inWing(right)], groups));
  await studio.press('y');
  await clickPiece(studio, left);
  await command(studio, 'Copy Selection');
  let d = await studio.until((now) => now.pieces === 4, 'the copy on both sides');
  expect([members(d), d.history.undo]).toEqual([{ Wing: 2, 'Wing 2': 2 }, 1]);
});

test('with symmetry on the copy of a group on one side makes a group on each', async ({ studio }) => {
  await open(studio, WING);
  await clickPiece(studio, c);
  await studio.press('Delete');
  await studio.press('Escape');
  await studio.press('y');
  await clickPiece(studio, a);
  await command(studio, 'Array Selection');
  await fillForm(studio.page, { count: '2', x: '0', y: '3' });
  await applyForm(studio.page);
  const d = await studio.until((now) => now.pieces === 6, 'the copy on both sides');
  expect(members(d)).toEqual({ Wing: 2, 'Wing 2': 2, 'Wing 3': 2 });
  expect(d.history.undo).toBe(2);
});

// ---- 7. A click under a handle, 9. one piece of a group ----

test('a click on a piece under a handle picks it, and a drag from there still moves', async ({ studio }) => {
  const long = piece('a', 'b24', 0, 0, 0, COLOR.sunflower),
    end = piece('n', 'b12', 4, 0, 0, COLOR.coral);
  await open(studio, build([long, end]));
  const over = async () => {
    const d = await studio.settled(),
      [tail, tip] = handle(d, 'x'),
      at = await studio.screen(5, 1.5, 1),
      part = Math.hypot(at.x - tail.x, at.y - tail.y) / Math.hypot(tip.x - tail.x, tip.y - tail.y);
    return { x: tail.x + (tip.x - tail.x) * part, y: tail.y + (tip.y - tail.y) * part };
  };
  await clickPiece(studio, long);
  const p = await over();
  // Out and back again is a drag that came to nothing, and no click.
  await hold(studio, [p, { x: p.x + 90, y: p.y }, p]);
  await release(studio);
  let d = await studio.diag();
  expect([d.sel, d.history.undo]).toEqual([['a'], 0]);
  await studio.mouseClick(p.x, p.y, { modifiers: ['Shift'] });
  expect([...(await studio.diag()).sel].sort()).toEqual(['a', 'n']);
  await studio.press('Escape');
  await clickPiece(studio, long);
  await studio.mouseClick(p.x, p.y);
  d = await studio.diag();
  expect([d.sel, d.history.undo]).toEqual([['n'], 0]);
  // A hand is not that still.
  await studio.press('Escape');
  await clickPiece(studio, long);
  await hold(studio, [p, { x: p.x + 2, y: p.y + 1 }], { steps: 2 });
  await release(studio);
  d = await studio.diag();
  expect([d.sel, d.history.undo]).toEqual([['n'], 0]);
});

test('a click on a handle over the ground leaves the selection as it is', async ({ studio }) => {
  await open(studio);
  await clickPiece(studio, c);
  const [tail, tip] = handle(await studio.settled(), 'x');
  await studio.mouseClick(tip.x, tip.y);
  expect(tail).not.toEqual(tip);
  expect((await studio.diag()).sel).toEqual(['c']);
});

test('Alt and a click picks one piece of a group, and with Shift adds one or takes it out', async ({ studio }) => {
  const far = { ...c, x: 9, z: 8 };
  await open(studio, { ...WING, bricks: [...WING.bricks.slice(0, 2), far] });
  await clickPiece(studio, a, { modifiers: ['Alt'] });
  expect((await studio.diag()).sel).toEqual(['a']);
  await studio.press(']');
  expect(await where(studio)).toMatchObject({ a: [-8, 1, -2, 0], b: [-4, 0, -2, 0] });
  await studio.press('[');
  await studio.press('Escape');
  await clickPiece(studio, b);
  expect((await studio.diag()).sel).toHaveLength(2);
  await clickPiece(studio, a, { modifiers: ['Alt', 'Shift'] });
  expect((await studio.diag()).sel).toEqual(['b']);
  await clickPiece(studio, far, { modifiers: ['Alt', 'Shift'] });
  expect((await studio.diag()).sel).toEqual(['b', 'c']);
  // Without Alt the whole group comes, as always.
  await studio.press('Escape');
  await clickPiece(studio, b);
  expect([...(await studio.diag()).sel].sort()).toEqual(['a', 'b']);
});

test('the rows of equal pieces say where each one stands', async ({ studio }) => {
  const half = { ...inWing(b), dx: 10 };
  await open(studio, { ...WING, version: 5, plate: 0, bricks: [inWing(a), half, c] });
  await studio.press('g');
  await studio.click('tree:fold:wing');
  const shown = await textShown(studio);
  expect(shown).toContain('X -8, Y 0, Z -2');
  expect(shown).toContain('X -3.5, Y 0, Z -2');
});

// ---- 8. What Undo leaves selected ----

test('Undo and Redo keep the selection, bring back what a delete took, and go back to what was copied', async ({
  studio,
}) => {
  await open(studio);
  await clickPiece(studio, a);
  await studio.press(']');
  await studio.press('ControlOrMeta+z');
  expect((await studio.diag()).sel).toEqual(['a']);
  await studio.press('ControlOrMeta+Shift+z');
  expect((await studio.diag()).sel).toEqual(['a']);
  await studio.press('Delete');
  expect((await studio.diag()).sel).toEqual([]);
  await studio.press('ControlOrMeta+z');
  expect((await studio.diag()).sel).toEqual(['a']);
  await studio.press('ControlOrMeta+d');
  const copy = await studio.until((d) => d.pieces === 4, 'the copy');
  expect(copy.sel).not.toContain('a');
  await studio.press('ControlOrMeta+z');
  expect((await studio.diag()).sel).toEqual(['a']);
  // Also a delete that was redone, with another edit after it.
  await studio.press('Delete');
  await studio.click('plate');
  await studio.click('plate:48');
  await studio.until((d) => d.plate === 48, 'the larger plate');
  await studio.press('Escape');
  await studio.press('ControlOrMeta+z');
  await studio.press('ControlOrMeta+z');
  await studio.press('ControlOrMeta+Shift+z');
  expect((await studio.diag()).pieces).toBe(2);
  await studio.press('ControlOrMeta+z');
  expect((await studio.diag()).sel).toEqual(['a']);
  // A selection that was let go stays let go.
  await studio.press('Escape');
  await studio.press('ControlOrMeta+z');
  expect((await studio.diag()).sel).toEqual([]);
});

// ---- 10. A press that began before a dialog opened ----

test('a step back in the history bar brings the selection back as Undo does', async ({ studio }) => {
  await open(studio);
  await clickPiece(studio, c);
  await studio.press('Delete');
  await studio.press('k');
  await studio.click('history:back');
  expect((await studio.diag()).sel).toEqual(['c']);
  await studio.click('history:forward');
  expect((await studio.diag()).sel).toEqual([]);
  await studio.click('history:back');
  expect((await studio.diag()).sel).toEqual(['c']);
  // Over two steps at once.
  await studio.press(']');
  await studio.press('Delete');
  await studio.click('history:go:0');
  expect((await studio.diag()).sel).toEqual(['c']);
});

test('a press that began before the palette or a dialog opened places nothing when it ends', async ({ studio }) => {
  await studio.open({ project: THREE });
  const p = await studio.worldPoint(-4, 0, 8),
    { mouse, keyboard } = studio.page;
  for (const [key, shut] of [
    ['ControlOrMeta+k', false],
    ['ControlOrMeta+k', true],
    ['h', false],
    ['h', true],
  ]) {
    await mouse.move(p.x, p.y);
    await mouse.down();
    await keyboard.press(key);
    if (shut) await keyboard.press('Escape');
    await mouse.up();
    await studio.frames();
    if (!shut) await keyboard.press('Escape');
    await studio.frames();
    expect((await studio.diag()).pieces, `${key}${shut ? ', closed again' : ''}`).toBe(3);
  }
  // The next press is one like any other.
  await studio.mouseClick(p.x, p.y);
  expect((await studio.diag()).pieces).toBe(4);
});

test('a drag that a dialog interrupts moves nothing', async ({ studio }) => {
  await open(studio);
  await clickPiece(studio, c);
  await hold(studio, await arrowDrag(studio, 'x', 3));
  await studio.page.keyboard.press('ControlOrMeta+k');
  await release(studio);
  await studio.page.keyboard.press('Escape');
  await studio.frames();
  const d = await studio.diag();
  expect([spots(d.project.bricks).c, d.history.undo, d.sel]).toEqual([[0, 0, 4, 0], 0, ['c']]);
  await clickGround(studio, 8, 8);
  expect((await studio.diag()).sel).toEqual([]);
});

// ---- 11. The plane of symmetry ----

test('the plane is typed on its chip and in a form, and Shift moves it four studs', async ({ studio }) => {
  const { page } = studio;
  await open(studio);
  await studio.press('y');
  await studio.click('sym:more', { modifiers: ['Shift'] });
  expect((await studio.diag()).symmetry).toEqual({ axis: 'x', at: 4 });
  await studio.click('sym:less', { modifiers: ['Shift'] });
  await studio.click('sym:less');
  expect((await studio.diag()).symmetry).toEqual({ axis: 'x', at: -0.5 });
  await typeIn(studio, 'sym:at', '6.5');
  await page.keyboard.press('Enter');
  expect((await studio.diag()).symmetry).toEqual({ axis: 'x', at: 6.5 });
  await typeIn(studio, 'sym:at', '+12mm');
  await page.keyboard.press('Enter');
  expect((await studio.diag()).symmetry).toEqual({ axis: 'x', at: 8 });
  await typeIn(studio, 'sym:at', '99');
  await page.keyboard.press('Enter');
  expect(await inlineError(page)).toBe('Numbers from -16 to 16');
  await page.keyboard.press('Escape');
  await command(studio, 'Type the Symmetry Plane');
  await fillForm(page, { axis: 'z', at: '-3' });
  await applyForm(page);
  await expect(form(page)).toHaveCount(0);
  const d = await studio.diag();
  expect([d.symmetry, d.history.undo]).toEqual([{ axis: 'z', at: -3 }, 0]);
});
