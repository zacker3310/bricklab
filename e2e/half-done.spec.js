// What is half done and Undo: a piece in hand, a box, a loop, the ring of colours and a fix that is only shown are what
// Undo takes back first, and the edits before them stay as they are. And what is in hand after the catalog or a new plate.
import { expect, COLOR } from './support/studio.js';
import { openOn } from './support/pick.js';
import { build, piece } from './support/phone.js';
import { test, palette, paletteInput, textSeen, zoneIds } from './support/panels.js';
import { clickPiece, openWheel, pickSlot } from './support/wheel.js';

const TWO = build('Two', [piece('a', 'b24', -8, 0, 0, COLOR.coral), piece('b', 'b24', 4, 0, 0, COLOR.azure)]);
// Two bricks, the second of them raised by a plate: an edit that Undo would take back.
async function edited(studio, renderer = 'webgl') {
  await openOn(studio, renderer, { project: TWO });
  await studio.click('tool:select');
  await openWheel(studio, 'b');
  await pickSlot(studio, 'raise');
  await studio.press('Escape');
  return studio.until((d) => d.history.undo === 1 && !d.wheel, 'the edit before');
}
const command = async (studio, words) => {
  await studio.press('ControlOrMeta+k');
  await expect(palette(studio.page)).toBeVisible();
  await paletteInput(studio.page).fill(words);
  await studio.page.keyboard.press('Enter');
  await studio.frames(3);
};
const UNDO = {
  button: (studio) => studio.click('undo'),
  key: (studio) => studio.press('ControlOrMeta+z'),
  command: (studio) => command(studio, 'undo'),
};
const same = (now, before) => expect([now.history, now.project]).toEqual([before.history, before.project]);

for (const renderer of ['webgl', 'webgpu'])
  for (const [how, undo] of Object.entries(UNDO))
    test(`Undo puts a carried piece back and stops there, by ${how} on ${renderer}`, async ({ studio }) => {
      const before = await edited(studio, renderer);
      await openWheel(studio, 'a');
      await pickSlot(studio, 'move');
      await studio.until((d) => d.carry, 'the piece in hand');
      await studio.hoverWorld(-6, 0, 8);
      await undo(studio);
      same(await studio.until((d) => !d.carry, 'it to go back'), before);
      expect(await textSeen(studio)).toContain('Put back');
      // It is drawn where it stood, so a click there finds it.
      await openWheel(studio, 'a');
      await studio.press('Escape');
      await undo(studio);
      const last = await studio.until((d) => d.history.undo === 0, 'the edit to be undone');
      expect(last.project.bricks).toEqual(TWO.bricks);
    });

test('Undo drops a copy, and Redo ends the carry before it does anything', async ({ studio }) => {
  const before = await edited(studio);
  await openWheel(studio, 'a');
  await pickSlot(studio, 'copy');
  await studio.until((d) => d.carry, 'the copy in hand');
  await studio.press('ControlOrMeta+z');
  same(await studio.until((d) => !d.carry, 'the copy to go'), before);
  expect(await textSeen(studio)).toContain('Copy cancelled');
  await studio.press('ControlOrMeta+z');
  const undone = await studio.until((d) => d.history.redo === 1, 'the undo');
  await openWheel(studio, 'a');
  await pickSlot(studio, 'move');
  await studio.until((d) => d.carry, 'the piece in hand');
  await studio.click('redo');
  same(await studio.until((d) => !d.carry, 'it to go back'), undone);
  await studio.click('redo');
  same(await studio.until((d) => d.history.redo === 0, 'the redo'), before);
});

test('the Undo of a message takes back what the message speaks of, with the next copy in hand', async ({ studio }) => {
  await studio.open({ project: TWO });
  await studio.click('tool:select');
  await openWheel(studio, 'a');
  await pickSlot(studio, 'copy', { modifiers: ['Shift'] });
  await studio.until((d) => d.carry, 'the copy in hand');
  await clickPiece(studio, 'b');
  const placed = await studio.until((d) => d.pieces === 3 && d.carry, 'a copy, and the next one in hand');
  expect(zoneIds(placed).filter((id) => id === 'undo')).toHaveLength(2);
  const said = placed.zones.findLast((z) => z.id === 'undo');
  await studio.mouseClick(said.x + said.w / 2, said.y + said.h / 2);
  await studio.until((d) => d.pieces === 2, 'the copy to be taken back');
});

test('Undo ends a selection box and a loop that are being drawn', async ({ studio }) => {
  const before = await edited(studio);
  const from = await studio.worldPoint(-14, 0, 10),
    to = await studio.worldPoint(-2, 0, 14),
    { mouse, keyboard } = studio.page;
  for (const lasso of [false, true]) {
    if (lasso) await studio.press('j');
    else await keyboard.down('Shift');
    await mouse.move(from.x, from.y);
    await mouse.down();
    await mouse.move(to.x, to.y, { steps: 4 });
    if (!lasso) await keyboard.up('Shift');
    await studio.press('ControlOrMeta+z');
    same(await studio.diag(), before);
    await mouse.move(from.x + 5, to.y, { steps: 4 });
    await mouse.up();
    const after = await studio.diag();
    same(after, before);
    expect(after.sel).toEqual([]);
  }
});

test('Undo closes the ring of colours, and leaves a fix that is only shown', async ({ studio }) => {
  await studio.open({ project: { ...TWO, bricks: [TWO.bricks[0], { ...TWO.bricks[1], y: 6 }] } });
  await studio.click('tool:select');
  await openWheel(studio, 'a');
  await pickSlot(studio, 'rotate');
  const before = await studio.until((d) => d.history.undo === 1, 'an edit');
  await pickSlot(studio, 'paint');
  await studio.until((d) => d.wheel?.ring, 'the ring');
  await studio.press('ControlOrMeta+z');
  same(await studio.until((d) => !d.wheel?.ring, 'the ring to go'), before);
  await command(studio, 'fix what');
  await studio.until((d) => d.fix, 'the fix');
  await studio.press('ControlOrMeta+z');
  same(await studio.until((d) => !d.fix, 'the fix to go'), before);
  await studio.press('ControlOrMeta+z');
  await studio.until((d) => d.history.undo === 0, 'the undo');
});

test('a piece picked in the catalog takes the move handles away', async ({ studio }) => {
  await studio.open({ project: TWO });
  await studio.press('w');
  await studio.press('ControlOrMeta+a');
  expect((await studio.until((d) => d.sel.length === 2, 'both')).gizmo?.length).toBeGreaterThan(0);
  await studio.click('part:b22');
  const d = await studio.until((now) => now.tool === 'build', 'Build in hand');
  expect(d.gizmo ?? []).toEqual([]);
});

test('an empty plate comes with Build in hand, and a build that is opened leaves the tool', async ({ studio }) => {
  await studio.open({ project: TWO });
  for (const key of ['v', 'w', 'm']) {
    await studio.press(key);
    await studio.click('projects');
    await studio.click('lib:tab:new');
    await studio.click('starter:blank');
    const d = await studio.until((now) => now.pieces === 0 && !now.modal, 'an empty plate');
    expect([d.tool, zoneIds(d).includes('part:b24')]).toEqual(['build', true]);
    await studio.press(key);
    await studio.click('projects');
    await studio.click('lib:tab:new');
    await studio.click('starter:studio');
    const opened = await studio.until((now) => now.pieces > 0 && !now.modal, 'a starter');
    expect(opened.tool).toBe({ v: 'select', w: 'transform', m: 'measure' }[key]);
  }
});

test('the question mark opens Help as H does, wherever the keyboard has it', async ({ studio }) => {
  await studio.open({ project: TWO });
  for (const key of ['Shift+?', '?']) {
    await studio.press(key);
    await studio.until((d) => d.modal === 'help', `Help by ${key}`);
    await studio.press('Escape');
    await studio.until((d) => !d.modal, 'it to close');
  }
  // On a Russian keyboard it is Shift and 7.
  await studio.page.evaluate(() =>
    window.dispatchEvent(new KeyboardEvent('keydown', { key: '?', code: 'Digit7', shiftKey: true, bubbles: true })),
  );
  await studio.until((d) => d.modal === 'help', 'Help by the sign');
});
