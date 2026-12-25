// Locking on the desktop and with a finger: by key, by button, in the hierarchy panel and on the wheel, what a lock
// refuses, and which selections leave locked pieces out. That the document keeps a lock is in locked.spec.js.
import { expect, COLOR } from './support/studio.js';
import { test, textShown } from './support/panels.js';
import { arrowDrag, boxOf, build, clickGround, clickPiece, middle, piece, spots } from './support/move.js';
import { hoverSlot, openWheel, pickSlot } from './support/wheel.js';
import { smallTargets } from './support/phone.js';

const LOCKED = 'This piece is locked. Unlock it first.';
// Two pieces that stand alone, two that are joined, and a group of two.
const ROW = {
  ...build([
    piece('a', 'b22', -10, 0, 0, COLOR.coral),
    piece('b', 'b22', -10, 0, 8, COLOR.coral),
    piece('low', 'b22', -2, 0, 0, COLOR.azure),
    piece('high', 'b22', -2, 3, 0, COLOR.azure),
    { ...piece('one', 'b11', 4, 0, 0, COLOR.leaf), assembly: 'g' },
    { ...piece('two', 'b11', 7, 0, 0, COLOR.leaf), assembly: 'g' },
  ]),
  version: 2,
  assemblies: [{ id: 'g', name: 'Pair' }],
};
const locking = (...ids) => ({
  ...ROW,
  bricks: ROW.bricks.map((b) => (ids.includes(b.id) ? { ...b, locked: true } : b)),
});
const at = (id) => ROW.bricks.find((b) => b.id === id);
const lockedOnes = (d) => d.project.bricks.filter((b) => b.locked).map((b) => b.id);

async function open(studio, project = ROW) {
  await studio.open({ project });
  await studio.click('tool:transform');
}
async function command(studio, words) {
  await studio.press('ControlOrMeta+k');
  await studio.page.keyboard.type(words);
  await studio.press('Enter');
}

test('L locks what is selected in one step and unlocks it again, and the panel says so', async ({ studio }) => {
  await open(studio);
  await clickPiece(studio, at('a'));
  await clickPiece(studio, at('b'), { modifiers: ['Shift'] });
  await studio.press('l');
  let d = await studio.diag();
  expect(lockedOnes(d)).toEqual(['a', 'b']);
  expect(d.locked).toBe(2);
  expect(d.sel, 'they stay selected').toEqual(['a', 'b']);
  expect(d.undoLabel).toBe('Lock 2 pieces');
  expect(d.history.undo).toBe(1);
  expect(await textShown(studio)).toEqual(expect.arrayContaining(['2 pieces, locked', 'Unlock']));
  await studio.press('l');
  d = await studio.diag();
  expect(lockedOnes(d)).toEqual([]);
  expect(d.undoLabel).toBe('Unlock 2 pieces');
  expect(d.project).toEqual(ROW);
  await studio.press('ControlOrMeta+z');
  expect(lockedOnes(await studio.diag())).toEqual(['a', 'b']);
});

test('the Lock button locks the rest of a selection that is locked in part', async ({ studio }) => {
  await open(studio, locking('a'));
  await clickPiece(studio, at('a'));
  expect((await studio.diag()).sel, 'a click still selects a locked piece').toEqual(['a']);
  expect(await textShown(studio)).toEqual(expect.arrayContaining(['Brick 2 × 2, locked', 'Unlock']));
  await clickPiece(studio, at('b'), { modifiers: ['Shift'] });
  expect(await textShown(studio)).toEqual(expect.arrayContaining(['2 pieces, 1 locked', 'Lock']));
  await studio.click('edit:lock');
  let d = await studio.diag();
  expect(lockedOnes(d)).toEqual(['a', 'b']);
  expect(d.undoLabel).toBe('Lock 1 piece');
  await studio.click('edit:lock');
  d = await studio.diag();
  expect(lockedOnes(d)).toEqual([]);
});

test('L with nothing selected, or with another tool, locks nothing', async ({ studio }) => {
  await open(studio);
  await studio.press('l');
  await studio.until((d) => d.toast === 'Select some pieces with the Move tool first', 'to be told what is missing');
  await clickPiece(studio, at('a'));
  await studio.press('b');
  await studio.press('l');
  const d = await studio.diag();
  expect(d.history).toEqual({ undo: 0, redo: 0 });
  expect(d.tool).toBe('build');
});

test('a drag that holds a locked piece says why it cannot go, and moves nothing', async ({ studio }) => {
  await open(studio, locking('a'));
  await clickPiece(studio, at('a'));
  await clickPiece(studio, at('b'), { modifiers: ['Shift'] });
  const [from, to] = await arrowDrag(studio, 'x', 3);
  await studio.page.mouse.move(from.x, from.y);
  await studio.page.mouse.down();
  await studio.page.mouse.move(to.x, to.y, { steps: 8 });
  await studio.until((d) => d.hint?.includes(LOCKED), 'the reason beside the drag');
  // Locked by a key in the middle of a drag, nothing changes either.
  await studio.press('l');
  expect((await studio.diag()).history.undo).toBe(0);
  await studio.page.mouse.up();
  const d = await studio.until((d) => d.toast === LOCKED, 'the reason after it');
  expect(d.project).toEqual(locking('a'));
  expect(d.history.undo).toBe(0);
});

test('Select all, Invert, same part, same colour and linked leave locked pieces out', async ({ studio }) => {
  await open(studio, locking('b', 'low', 'two'));
  await studio.press('ControlOrMeta+a');
  let d = await studio.diag();
  expect(d.sel).toEqual(['a', 'high', 'one']);
  expect(d.toast).toBe('3 locked pieces left out');
  // The group whose other piece is locked does not come back whole when one more piece is added.
  await clickGround(studio, 0, 9);
  await clickPiece(studio, at('a'));
  await studio.press('ControlOrMeta+i');
  expect((await studio.diag()).sel).toEqual(['high', 'one']);
  await clickPiece(studio, at('a'), { modifiers: ['Shift'] });
  d = await studio.diag();
  expect(d.sel.toSorted()).toEqual(['a', 'high', 'one']);
  await studio.click('xf:nudge:z:1');
  d = await studio.diag();
  expect(d.history.undo, 'and so they all move').toBe(1);
  await clickGround(studio, 0, 9);
  await clickPiece(studio, { ...at('a'), z: 1 });
  await studio.click('xf:samepart');
  expect((await studio.diag()).sel).toEqual(['a', 'high']);
  await studio.click('xf:samecolor');
  expect((await studio.diag()).sel).toEqual(['a', 'high']);
  await studio.press('ControlOrMeta+z');
  await clickGround(studio, 0, 9);
  await clickPiece(studio, at('high'));
  await studio.click('xf:connected');
  expect((await studio.diag()).sel).toEqual(['high']);
});

test('a box and a loop leave locked pieces out, and keep one that was selected before', async ({ studio }) => {
  await open(studio, locking('a', 'b'));
  await clickPiece(studio, at('a'));
  const on = async (id) => {
      const m = middle([at(id)]);
      return studio.screen(m.x, m.y, m.z);
    },
    all = await Promise.all(ROW.bricks.map((b) => on(b.id))),
    left = Math.min(...all.map((p) => p.x)) - 30,
    right = Math.max(...all.map((p) => p.x)) + 30,
    top = Math.min(...all.map((p) => p.y)) - 40,
    bottom = Math.max(...all.map((p) => p.y)) + 40;
  await studio.drag({ x: left, y: bottom }, { x: right, y: top }, { modifiers: ['Shift'] });
  let d = await studio.diag();
  expect(d.sel.toSorted()).toEqual(['a', 'high', 'low', 'one', 'two']);
  await studio.press('Escape');
  await studio.press('j');
  await studio.page.mouse.move(left, bottom);
  await studio.page.mouse.down();
  for (const [x, y] of [
    [right, bottom],
    [right, top],
    [left, top],
    [left, bottom],
  ])
    await studio.page.mouse.move(x, y, { steps: 6 });
  await studio.page.mouse.up();
  d = await studio.until((d) => d.sel.length, 'the loop to take the rest');
  expect(d.sel.toSorted()).toEqual(['high', 'low', 'one', 'two']);
});

test('everything is locked: a selection of all of it says so', async ({ studio }) => {
  await open(studio, locking('a', 'b', 'low', 'high', 'one', 'two'));
  await studio.press('ControlOrMeta+a');
  const d = await studio.diag();
  expect(d.sel).toEqual([]);
  expect(d.toast).toBe('6 locked pieces left out');
});

test('"Unlock all pieces" takes every lock off in one step, of hidden pieces too', async ({ studio }) => {
  await open(studio, locking('a', 'low', 'one'));
  await clickPiece(studio, at('a'));
  await command(studio, 'Hide selection');
  await command(studio, 'Unlock all');
  let d = await studio.until((d) => d.history.undo === 1, 'the locks to go');
  expect(d.project).toEqual(ROW);
  expect(d.undoLabel).toBe('Unlock 3 pieces');
  expect(d.visOff).toBe(1);
  await command(studio, 'Unlock all');
  d = await studio.until((d) => d.toast === 'Nothing is locked', 'to be told that there is nothing to do');
  expect(d.history.undo).toBe(1);
});

test('the lock of a row in the panel locks its pieces, and shows a lock in part', async ({ studio }) => {
  await open(studio, locking('one'));
  await studio.press('g');
  const state = (d) => Object.fromEntries(d.tree.rows.map((row) => [row.name, row.locked]));
  let d = await studio.until((d) => d.tree, 'the panel');
  expect(state(d)).toEqual({ Pair: 'some', 'Loose pieces': 'none' });
  await studio.click('tree:lock:group:g');
  d = await studio.diag();
  expect(state(d).Pair).toBe('all');
  expect(d.undoLabel).toBe('Lock 1 piece');
  expect(d.sel, 'the lock of a row selects nothing').toEqual([]);
  await studio.click('tree:lock:group:g');
  d = await studio.diag();
  expect(d.project).toEqual(ROW);
  expect(d.undoLabel).toBe('Unlock 2 pieces');
});

test('a piece picked by its own row is still the only one after its lock', async ({ studio }) => {
  await open(studio);
  await studio.press('g');
  await studio.click('tree:fold:g');
  await studio.click('tree:pick:piece:one');
  await studio.press('l');
  const d = await studio.diag();
  expect(d.sel).toEqual(['one']);
  expect(lockedOnes(d)).toEqual(['one']);
});

test('the wheel of a locked piece gives the reason, and L unlocks it there', async ({ studio }) => {
  await studio.open({ project: locking('a') });
  await openWheel(studio, 'a', { button: 'right' });
  for (const [slot, label] of [
    ['paint', 'Paint'],
    ['move', 'Move'],
    ['delete', 'Delete'],
  ]) {
    await hoverSlot(studio, slot);
    await studio.until((d) => d.hint === `${label}: ${LOCKED}`, `the reason for ${label}`);
  }
  await studio.press('l');
  let d = await studio.diag();
  expect(d.project).toEqual(ROW);
  expect(d.wheel?.id, 'the wheel stays open').toBe('a');
  await studio.press('l');
  expect(lockedOnes(await studio.diag())).toEqual(['a']);
  await pickSlot(studio, 'use');
  d = await studio.until((d) => d.tool === 'build', 'Use to work on a locked piece');
  expect(d.project).toEqual(locking('a'));
});

test('a pattern is locked by its source, and a copy by itself is not', async ({ studio }) => {
  const fence = {
    ...build([
      piece('post', 'b11', 0, 0, 0, COLOR.coral),
      { ...piece('row/1/0', 'b11', 2, 0, 0, COLOR.coral), feature: 'row' },
    ]),
    version: 2,
    features: [{ id: 'row', name: 'Row', sources: ['post'], count: '2', x: '2', y: '0', z: '0' }],
  };
  await open(studio, fence);
  await clickPiece(studio, fence.bricks[1]);
  await studio.press('l');
  let d = await studio.diag();
  expect(d.toast).toContain('comes from a pattern');
  expect(d.history.undo).toBe(0);
  await studio.press('ControlOrMeta+a');
  await studio.press('l');
  d = await studio.diag();
  expect(lockedOnes(d)).toEqual(['post']);
  expect(d.locked, 'the copy is held by it').toBe(2);
  expect(d.undoLabel).toBe('Lock 1 piece');
  await studio.press('l');
  expect((await studio.diag()).project).toEqual(fence);
});

test.describe('with a finger', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });
  test('Lock is among the edit tools, and the bar shows that a selection is locked', async ({ studio }) => {
    await studio.open({ project: ROW });
    await studio.tap('tool:transform');
    const on = middle([at('a')]);
    await studio.tapWorld(on.x, boxOf(at('a')).y2, on.z);
    await studio.until((d) => d.sel.length === 1, 'the piece to be selected');
    expect(await studio.hasZone('xf:unlock')).toBe(false);
    await studio.tap('edit:more');
    await studio.tap('edit:lock');
    let d = await studio.diag();
    expect(lockedOnes(d)).toEqual(['a']);
    await studio.tap('edit:more');
    expect(await textShown(studio)).toContain('1 locked');
    d = await studio.diag();
    expect(smallTargets(d.zones)).toEqual([]);
    await studio.tap('xf:unlock');
    d = await studio.diag();
    expect(spots(d.project.bricks)).toEqual(spots(ROW.bricks));
    expect(lockedOnes(d)).toEqual([]);
    expect(await studio.hasZone('xf:unlock')).toBe(false);
  });
});
