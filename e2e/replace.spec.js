// The eyedropper, which puts the part and the colour of a piece in the hand without leaving the tool, and Replace, which
// gives the part or the colour in hand to everything selected.
import { expect, COLOR } from './support/studio.js';
import { test, textShown } from './support/panels.js';
import { boxOf, build, clickGround, clickPiece, middle, piece, piecePoint } from './support/move.js';
import { openWheel, pickSlot } from './support/wheel.js';
import { smallTargets } from './support/phone.js';
import { call, listenForTools } from './support/tools.js';

const ROW = build([
  piece('a', 'b22', -10, 0, 0, COLOR.coral, 1),
  piece('b', 'b22', -10, 0, 8, COLOR.azure),
  piece('c', 'p22', -2, 0, 0, COLOR.leaf),
  piece('d', 'b12', 6, 0, 8, COLOR.leaf),
]);
const [A, B, C, D] = ROW.bricks;
const changed = (more) => ({ ...ROW, bricks: ROW.bricks.map((b) => ({ ...b, ...more[b.id] })) });
const parts = (d) => Object.fromEntries(d.project.bricks.map((b) => [b.id, b.part]));
const colors = (d) => Object.fromEntries(d.project.bricks.map((b) => [b.id, b.color]));
const NONE = { undo: 0, redo: 0 };
async function command(studio, words) {
  await studio.press('ControlOrMeta+k');
  await studio.page.keyboard.type(words);
  await studio.press('Enter');
}
async function move(studio, project = ROW) {
  await studio.open({ project });
  await studio.click('tool:transform');
}

for (const [tool, key] of [
  ['build', 'b'],
  ['select', 'v'],
  ['measure', 'm'],
  ['transform', 'w'],
])
  test(`I picks up a piece with the ${tool} tool in hand, and the tool stays`, async ({ studio }) => {
    await studio.open({ project: ROW });
    await studio.press(key);
    await studio.press('i');
    let d = await studio.diag();
    expect(d.sticky).toEqual({ id: 'pick' });
    expect(d.tool).toBe(tool);
    expect(d.hint).toMatch(/^Click a piece to pick it up/);
    expect(d.zones.some((zone) => zone.id === 'sticky:stop')).toBe(true);
    await clickPiece(studio, A);
    d = await studio.until((d) => !d.sticky, 'the piece to be picked up');
    expect(d.hand).toEqual({ part: 'b22', color: COLOR.coral, rotation: 1 });
    expect(d.toast).toBe('Picked up Coral brick 2 × 2');
    expect([d.tool, d.wheel, d.measure, d.sel]).toEqual([tool, null, [], []]);
    expect(d.project).toEqual(ROW);
    expect(d.history).toEqual(NONE);
  });

test('the selection stays while a piece is picked up, Shift goes on, and Esc or open ground stops', async ({
  studio,
}) => {
  await move(studio);
  await clickPiece(studio, C);
  await clickPiece(studio, D, { modifiers: ['Shift'] });
  await studio.press('i');
  let d = await studio.diag();
  expect(d.gizmo, 'no handle takes the press').toEqual([]);
  await clickPiece(studio, A, { modifiers: ['Shift'] });
  d = await studio.diag();
  expect(d.sticky).toEqual({ id: 'pick' });
  expect(d.hand.color).toBe(COLOR.coral);
  await clickPiece(studio, B);
  d = await studio.diag();
  expect(d.sticky).toBeNull();
  expect(d.hand.color).toBe(COLOR.azure);
  expect(d.sel).toEqual(['c', 'd']);
  expect(d.gizmo.length).toBeGreaterThan(0);
  await studio.press('i');
  await studio.press('Escape');
  d = await studio.diag();
  expect([d.sticky, d.sel]).toEqual([null, ['c', 'd']]);
  await studio.press('i');
  await clickGround(studio, 0, 12);
  d = await studio.diag();
  expect([d.sticky, d.sel]).toEqual([null, ['c', 'd']]);
  await studio.press('i');
  await studio.press('i');
  expect((await studio.diag()).sticky, 'the key again stops it').toBeNull();
});

test('a press held on a piece picks it up and opens no wheel', async ({ studio }) => {
  await studio.open({ project: ROW });
  await studio.press('v');
  await studio.press('i');
  const at = await piecePoint(studio, A);
  await studio.page.mouse.move(at.x, at.y);
  await studio.page.mouse.down();
  await studio.page.waitForTimeout(700);
  expect((await studio.diag()).wheel).toBeNull();
  await studio.page.mouse.up();
  const d = await studio.until((d) => !d.sticky, 'the piece to be picked up');
  expect(d.hand.part).toBe('b22');
  expect(d.wheel).toBeNull();
});

test('a piece in hand goes back first, and a locked piece can be picked up', async ({ studio }) => {
  const project = changed({ a: { locked: true } });
  await studio.open({ project });
  await openWheel(studio, 'b', { button: 'right' });
  await pickSlot(studio, 'move');
  await studio.until((d) => d.carry, 'the piece to be in hand');
  await studio.press('i');
  expect((await studio.diag()).carry).toBeNull();
  await clickPiece(studio, A);
  const d = await studio.until((d) => !d.sticky, 'the locked piece to be picked up');
  expect(d.hand.color).toBe(COLOR.coral);
  expect(d.project).toEqual(project);
});

test('with one piece selected or its wheel open, I takes that piece at once', async ({ studio }) => {
  await move(studio);
  await clickPiece(studio, D);
  await command(studio, 'eyedropper');
  let d = await studio.until((d) => d.hand.part === 'b12', 'the selected piece to be in hand');
  expect(d.sticky).toBeNull();
  expect(d.sel).toEqual(['d']);
  // It is in hand already, so this time another piece is wanted.
  await studio.press('i');
  expect((await studio.diag()).sticky).toEqual({ id: 'pick' });
  await studio.press('v');
  await openWheel(studio, 'a');
  await studio.press('i');
  d = await studio.diag();
  expect(d.hand).toEqual({ part: 'b22', color: COLOR.coral, rotation: 1 });
  expect([d.tool, d.wheel]).toEqual(['select', null]);
});

test('a finish is picked up and built with, and stays in hand when a colour of the catalog is chosen', async ({
  studio,
}) => {
  await studio.open({ project: changed({ a: { finish: 'transparent' } }) });
  await studio.press('i');
  await clickPiece(studio, A);
  let d = await studio.until((d) => !d.sticky, 'the piece to be picked up');
  expect(d.hand).toEqual({ part: 'b22', color: COLOR.coral, rotation: 1, finish: 'transparent' });
  expect(d.toast).toBe('Picked up Coral brick 2 × 2, clear');
  expect(await textShown(studio)).toContain('Coral, Clear');
  await clickGround(studio, 1, 9);
  d = await studio.until((d) => d.pieces === 5, 'a piece to be placed');
  expect(d.project.bricks[4]).toMatchObject({ part: 'b22', color: COLOR.coral, finish: 'transparent' });
  await studio.click(`color:${COLOR.azure}`);
  await clickGround(studio, 9, 0);
  d = await studio.until((d) => d.pieces === 6, 'another piece to be placed');
  expect(d.hand).toEqual({ part: 'b22', color: COLOR.azure, rotation: 1, finish: 'transparent' });
  expect(d.project.bricks[5]).toMatchObject({ color: COLOR.azure, finish: 'transparent' });
});

test('Replace gives the part in hand to the whole selection in one step, and says what was left', async ({
  studio,
}) => {
  await move(studio);
  await studio.press('i');
  await clickPiece(studio, C);
  await studio.press('ControlOrMeta+a');
  await studio.click('edit:replace');
  expect(await textShown(studio)).toEqual(
    expect.arrayContaining(['Replace 4 Pieces', 'To Plate 2 × 2', 'To Leaf', 'Done']),
  );
  await studio.click('edit:replace:part');
  let d = await studio.diag();
  expect(parts(d)).toEqual({ a: 'p22', b: 'p22', c: 'p22', d: 'p22' });
  expect(d.toast).toBe('3 pieces replaced, 1 was that part already');
  expect(d.undoLabel).toBe('Replace 3 pieces');
  expect(d.history.undo).toBe(1);
  expect(d.sel).toEqual(['a', 'b', 'c', 'd']);
  expect(d.replacing, 'ready for the colour as well').toBe(true);
  await studio.click('edit:replace:color');
  d = await studio.diag();
  expect(new Set(Object.values(colors(d)))).toEqual(new Set([COLOR.leaf]));
  expect(d.toast).toBe('2 pieces painted, 2 were Leaf already');
  expect(d.undoLabel).toBe('Paint 2 pieces');
  await studio.click('edit:replace');
  expect((await studio.diag()).replacing).toBe(false);
  await command(studio, 'swap');
  await studio.until((d) => d.toast === 'Nothing to replace', 'to be told that all of them are that part');
  await command(studio, 'recolour');
  d = await studio.until((d) => d.toast === 'Nothing to paint', 'to be told that all of them have that colour');
  expect(d.history.undo).toBe(2);
  await studio.press('ControlOrMeta+z');
  await studio.press('ControlOrMeta+z');
  expect((await studio.diag()).project).toEqual(ROW);
});

test('a part chosen in the catalog while Replace is open keeps the selection and the tool', async ({ studio }) => {
  await move(studio);
  await clickPiece(studio, A);
  await clickPiece(studio, B, { modifiers: ['Shift'] });
  await studio.click('edit:replace');
  await studio.click('part:b24');
  let d = await studio.diag();
  expect([d.tool, d.sel, d.replacing]).toEqual(['transform', ['a', 'b'], true]);
  expect(await textShown(studio)).toContain('To Brick 2 × 4');
  await studio.press('Escape');
  d = await studio.diag();
  expect([d.replacing, d.sel]).toEqual([false, ['a', 'b']]);
  // Without it, choosing a part goes to Build as it always did.
  await studio.click('part:b22');
  expect((await studio.diag()).tool).toBe('build');
  await studio.press('w');
  d = await studio.diag();
  expect([d.replacing, d.sel]).toEqual([false, ['a', 'b']]);
});

test('Replace works from the keyboard alone', async ({ studio }) => {
  await move(studio);
  await studio.press('ControlOrMeta+a');
  for (let i = 0; i < 80 && (await studio.diag()).focus !== 'edit:replace'; i++) await studio.press('Shift+Tab');
  expect((await studio.diag()).focus).toBe('edit:replace');
  await studio.press('Enter');
  expect((await studio.diag()).focus).toBe('edit:replace:part');
  await studio.press('Tab');
  expect((await studio.diag()).focus).toBe('edit:replace:color');
  await studio.press('Enter');
  const d = await studio.diag();
  expect(new Set(Object.values(colors(d)))).toEqual(new Set([d.hand.color]));
  expect(d.history.undo).toBe(1);
});

test('a replacement that cannot stand, or that a lock or a pattern refuses, changes nothing', async ({ studio }) => {
  const project = {
    ...ROW,
    version: 2,
    bricks: [
      A,
      { ...B, z: 2 },
      { ...C, locked: true },
      D,
      { ...piece('row/1/0', 'b12', 6, 0, 10, COLOR.leaf), feature: 'row' },
    ],
    features: [{ id: 'row', name: 'Row', sources: ['d'], count: '2', x: '0', y: '0', z: '2' }],
  };
  await move(studio, project);
  await studio.click('part:b24');
  await studio.press('w');
  await clickPiece(studio, A);
  await command(studio, 'swap');
  await studio.until(
    (d) => /^Space is occupied by a /.test(d.toast),
    'the reason: a longer brick would run into its neighbour',
  );
  await clickPiece(studio, C, { modifiers: ['Shift'] });
  await command(studio, 'swap');
  await studio.until((d) => d.toast === '1 piece is locked. Unlock it first.', 'the reason: a lock');
  await clickPiece(studio, project.bricks[4]);
  await command(studio, 'recolour');
  let d = await studio.until((d) => d.toast?.includes('comes from a pattern'), 'the reason: a copy by itself');
  expect(d.project).toEqual(project);
  expect(d.history).toEqual(NONE);
  await studio.press('Escape');
  await command(studio, 'swap');
  d = await studio.until(
    (d) => d.toast === 'Select some pieces with the Move Tool first',
    'to be told what is missing',
  );
  expect(d.history).toEqual(NONE);
});

test('pressing fast makes one step, and an undo from elsewhere closes what is about pieces that are gone', async ({
  studio,
}) => {
  await studio.open({ project: ROW });
  await clickGround(studio, 0, 9);
  await studio.until((d) => d.pieces === 5, 'a piece to be placed');
  await studio.press('w');
  const { project } = await studio.diag(),
    at = await piecePoint(studio, project.bricks[4]);
  await studio.page.mouse.click(at.x, at.y);
  await studio.click('edit:replace');
  await studio.press('ControlOrMeta+z');
  let d = await studio.diag();
  expect([d.sel, d.replacing]).toEqual([[], false]);
  await clickPiece(studio, A);
  expect((await studio.diag()).replacing, 'it does not come back with the next selection').toBe(false);
  await studio.press('ControlOrMeta+a');
  await studio.click('edit:replace');
  const button = await studio.pointOn('edit:replace:part');
  await Promise.all([studio.page.mouse.dblclick(button.x, button.y), studio.page.keyboard.press('i')]);
  d = await studio.until((d) => d.history.undo, 'the replacement');
  expect(d.history.undo).toBe(1);
  expect(new Set(Object.values(parts(d))).size).toBe(1);
});

test('an assistant replaces parts in one step, and a dry run says the same and changes nothing', async ({ studio }) => {
  await listenForTools(studio.page);
  await studio.open({ project: changed({ c: { locked: true } }) });
  const update = [
    { id: 'a', patch: { part: 'p22' } },
    { id: 'b', patch: { part: 'p22', color: COLOR.leaf, finish: 'metallic' } },
  ];
  const before = await studio.diag();
  expect(await call(studio, 'edit_brick_build', { update, dry_run: true })).toEqual({ ok: true, refused: null });
  expect((await studio.diag()).project).toEqual(before.project);
  expect(await call(studio, 'edit_brick_build', { update, label: 'Flatten' })).toMatchObject({ ok: true, pieces: 4 });
  const d = await studio.diag();
  expect(parts(d)).toEqual({ a: 'p22', b: 'p22', c: 'p22', d: 'b12' });
  expect(d.project.bricks[1]).toEqual({ ...B, part: 'p22', color: COLOR.leaf, finish: 'metallic' });
  expect(d.history.undo).toBe(1);
  for (const [bad, words] of [
    [{ id: 'a', patch: { part: 'nope' } }, 'Unknown'],
    [{ id: 'c', patch: { part: 'b22' } }, 'locked'],
    [{ id: 'a', patch: { assembly: 'g' } }, 'not assembly'],
  ]) {
    const dry = await call(studio, 'edit_brick_build', { update: [bad], dry_run: true });
    expect(dry.ok, words).toBe(false);
    expect(await call(studio, 'edit_brick_build', { update: [bad] })).toEqual({ threw: dry.refused });
  }
  expect((await studio.diag()).project).toEqual(d.project);
});

test('Esc is for the wheel and for a piece in hand before it is for Replace', async ({ studio }) => {
  await move(studio);
  await clickPiece(studio, C);
  await studio.click('edit:replace');
  await openWheel(studio, 'b', { button: 'right' });
  await studio.press('Escape');
  let d = await studio.diag();
  expect([d.wheel, d.replacing]).toEqual([null, true]);
  await openWheel(studio, 'b', { button: 'right' });
  await pickSlot(studio, 'move');
  await studio.until((d) => d.carry, 'the piece to be in hand');
  await studio.press('Escape');
  d = await studio.diag();
  expect([d.carry, d.project]).toEqual([null, ROW]);
});

test('what Replace gives is among the recent pieces and colours', async ({ studio, page }) => {
  const shelf = () => page.evaluate(() => JSON.parse(localStorage.getItem('bricklab.catalog.v1') ?? '{}'));
  await move(studio);
  await clickPiece(studio, D);
  await clickPiece(studio, C, { modifiers: ['Shift'] });
  await studio.click('edit:replace');
  await studio.click('part:b23');
  await studio.click(`color:${COLOR.coral}`);
  expect(await shelf()).toEqual({});
  await studio.click('edit:replace:part');
  await studio.until((d) => parts(d).d === 'b23', 'the part to be replaced');
  expect((await shelf()).recent).toEqual(['b23']);
  await studio.click('edit:replace:color');
  await studio.until((d) => colors(d).d === COLOR.coral, 'the colour to be given');
  expect((await shelf()).recentColours).toEqual([COLOR.coral]);
});

test('the finish in hand goes with its colour, and a solid colour leaves the finish of a piece alone', async ({
  studio,
}) => {
  const project = changed({ a: { finish: 'transparent' }, c: { finish: 'metallic' } }),
    looks = (d) => Object.fromEntries(d.project.bricks.map((b) => [b.id, [b.color, b.finish]]));
  await move(studio, project);
  await studio.press('i');
  await clickPiece(studio, A);
  await clickPiece(studio, C);
  await clickPiece(studio, D, { modifiers: ['Shift'] });
  await command(studio, 'recolour');
  let d = await studio.until((d) => d.history.undo === 1, 'the pieces to be painted');
  expect([looks(d).c, looks(d).d]).toEqual([
    [COLOR.coral, 'transparent'],
    [COLOR.coral, 'transparent'],
  ]);
  await studio.click('edit:replace');
  await studio.click(`color:${COLOR.azure}`);
  await studio.click('edit:replace:color');
  d = await studio.until((d) => d.history.undo === 2, 'the pieces to be painted again');
  expect(looks(d).c).toEqual([COLOR.azure, 'transparent']);
});

test('with gravity on, a stack that would come apart is refused with what to do about it', async ({ studio }) => {
  const project = build([piece('low', 'b22', 0, 0, 0, COLOR.coral), piece('high', 'b22', 0, 3, 0, COLOR.azure)]);
  await studio.open({ project, settings: { gravity: true } });
  await studio.click('category:Plates');
  await studio.click('part:p22');
  await studio.press('w');
  await studio.press('ControlOrMeta+a');
  await command(studio, 'swap');
  const d = await studio.until((d) => d.toast?.includes('gravity'), 'the reason');
  expect(d.toast).toBe('They would not reach each other. Turn gravity off first.');
  expect(d.project).toEqual(project);
  expect(d.history).toEqual(NONE);
});

test('a copy in hand goes back when I takes the piece that is selected', async ({ studio }) => {
  await move(studio);
  await clickPiece(studio, D);
  await openWheel(studio, 'b', { button: 'right' });
  await pickSlot(studio, 'copy');
  await studio.until((d) => d.carry, 'the copy to be in hand');
  await studio.press('i');
  const d = await studio.diag();
  expect(d.carry).toBeNull();
  expect(d.project).toEqual(ROW);
});

test('a key held down does not take a tool up and put it away by turns', async ({ studio, page }) => {
  await studio.open({ project: ROW });
  const held = (key) =>
    page.evaluate((key) => {
      for (const repeat of [false, true, true, true])
        window.dispatchEvent(new KeyboardEvent('keydown', { key, repeat, bubbles: true, cancelable: true }));
    }, key);
  await held('i');
  expect((await studio.diag()).sticky).toEqual({ id: 'pick' });
  await studio.press('Escape');
  await studio.press('w');
  await clickPiece(studio, A);
  await held('l');
  const d = await studio.diag();
  expect(d.history.undo).toBe(1);
  expect(d.project.bricks[0].locked).toBe(true);
});

test('a notice stays when a tool that waited is put away', async ({ studio, page }) => {
  await studio.open({ project: ROW });
  await page.evaluate(async () => (await import('./src/studio/feedback.js')).toast('A notice about your work'));
  await studio.press('i');
  await studio.press('Escape');
  const d = await studio.diag();
  expect([d.sticky, d.toast]).toEqual([null, 'A notice about your work']);
});

test('the catalog shows the piece that was picked up, whatever page it was on', async ({ studio, page }) => {
  await page.setViewportSize({ width: 1000, height: 600 });
  await studio.open({ project: build([piece('a', 'b11', 0, 0, 0, COLOR.coral)]) });
  // The catalog opens where the 2 × 4 in hand is, on the second of its two pages.
  expect((await studio.diag()).zones.some((zone) => zone.id === 'part:b11')).toBe(false);
  await studio.press('i');
  await studio.clickWorld(0.5, 1.2, 0.5);
  const d = await studio.until((d) => d.hand.part === 'b11', 'the piece to be picked up');
  expect(d.zones.some((zone) => zone.id === 'part:b11')).toBe(true);
});

test.describe('with a finger', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });
  const tapPiece = async (studio, b) => {
    const m = middle([b]);
    await studio.tapWorld(m.x, boxOf(b).y2, m.z);
  };
  test('a piece is picked up and given to the selection by taps alone', async ({ studio }) => {
    await studio.open({ project: ROW });
    await studio.tap('tool:transform');
    await studio.tap('edit:more');
    await studio.tap('edit:pick');
    let d = await studio.diag();
    expect(d.sticky).toEqual({ id: 'pick' });
    expect(d.toast).toBe('Tap a piece to pick it up');
    await tapPiece(studio, C);
    d = await studio.until((d) => d.hand.part === 'p22', 'the tap to pick it up');
    expect([d.sticky, d.sel]).toEqual([null, []]);
    await tapPiece(studio, A);
    await tapPiece(studio, D);
    await studio.tap('edit:replace');
    d = await studio.diag();
    expect(smallTargets(d.zones)).toEqual([]);
    // The catalog opens from the dock and gives another part, and the bar is still there.
    await studio.tap('sheet:toggle');
    await studio.tap('part:p12');
    d = await studio.diag();
    expect([d.tool, d.replacing, d.sheet]).toEqual(['transform', true, false]);
    await studio.tap('edit:replace:part');
    d = await studio.diag();
    expect(parts(d)).toEqual({ a: 'p12', b: 'b22', c: 'p22', d: 'p12' });
    expect(d.history.undo).toBe(1);
  });
  test('an aimed ghost goes when the eyedropper is taken up', async ({ studio }) => {
    await studio.open({ project: ROW });
    await studio.tapWorld(0, 0, 8);
    await studio.until((d) => d.aim, 'the tap to aim');
    await studio.press('i');
    let d = await studio.diag();
    expect([d.aim, d.tool]).toEqual([null, 'build']);
    await tapPiece(studio, C);
    d = await studio.until((d) => !d.sticky, 'the tap to pick it up');
    expect([d.hand.color, d.aim, d.pieces]).toEqual([COLOR.leaf, null, 4]);
  });
});
