// What stopped a person in the first hour with a phone: bars that let a press through to the build, a build cut open with
// nothing to say so, tools that did not say what they want, Help that could not be read, and Undo that left a ghost.
import { test, textShown, textSeen } from './support/panels.js';
import { isLandscape, menu, viewWhen, view, smallTargets, setPointer } from './support/phone.js';
import { expect, COLOR } from './support/studio.js';

const brick = (id, x, z) => ({ id, part: 'b24', x, y: 0, z, r: 0, color: COLOR.sunflower });
const TRIO = {
  ...{ format: 'bricklab', version: 1, name: 'Three Bricks', gravity: false },
  bricks: [brick('a', -8, -2), brick('b', 0, -2), brick('c', 7, -2)],
};
const ids = (d) => d.zones.map((z) => z.id);
const LINE = {
  select: 'Tap a piece for its actions. To pick several, use Move.',
  transform: 'Tap pieces to select them, then drag a handle to move them.',
  measure: 'Tap two pieces to see how far apart they are.',
};
const command = async (studio, words) => {
  await menu(studio, 'palette');
  await studio.page.keyboard.type(words);
  await studio.page.keyboard.press('Enter');
  await studio.frames(3);
};

test('1. a tap on a bar between its buttons aims nothing, and a drag from there turns no camera', async ({
  studio,
}) => {
  await studio.open();
  const { width, height } = studio.viewport();
  const before = await studio.settled();
  for (const [x, y] of isLandscape(studio)
    ? [
        [10, 200],
        [80, 70],
      ]
    : [
        [width / 2, 9],
        [12, height - 40],
        [width - 11, height - 40],
      ]) {
    await studio.page.touchscreen.tap(x, y);
    await studio.frames();
    expect((await studio.diag()).aim, `${x}, ${y}`).toBeNull();
    await studio.drag({ x, y }, { x: width / 2, y: height / 2 });
  }
  const d = await studio.settled();
  expect([d.pieces, d.camera]).toEqual([0, before.camera]);
});

test("2. the build's name opens Rename", async ({ studio, page }) => {
  await studio.open({ project: TRIO });
  const d = await view(studio);
  expect(smallTargets(d.zones.filter((z) => z.id === 'lib:rename'))).toEqual([]);
  await studio.tap('lib:rename');
  const input = page.locator('dialog.bl-dialog:not(.bl-palette) input');
  await expect(input).toHaveValue('Three Bricks');
  await input.fill('A Name That Is Far Longer Than Any Bar Has Room For');
  await page.keyboard.press('Enter');
  const long = await studio.until((now) => now.project.name.startsWith('A Name'), 'the new name');
  const box = long.zones.find((z) => z.id === 'lib:rename'),
    undo = long.zones.find((z) => z.id === 'undo');
  expect(box.x + box.w).toBeLessThanOrEqual(undo.x);
});

test('4. a section says that it is on after Done, and one tap takes it away', async ({ studio }) => {
  await studio.open({ project: TRIO });
  await command(studio, 'section plane');
  await studio.tap('section:done');
  const d = await viewWhen(studio, (now) => ids(now).includes('uncut'), 'the lit control');
  expect(d.view.section).not.toBeNull();
  expect(smallTargets(d.zones.filter((z) => z.id === 'uncut'))).toEqual([]);
  expect(await textShown(studio)).toContain('Section On');
  await studio.tap('uncut');
  await studio.until((now) => !now.view.section && !ids(now).includes('uncut'), 'the whole build');
});

test('4. the exploded view has a lit Done at every size', async ({ studio, page }) => {
  await studio.open({ project: TRIO });
  await command(studio, 'exploded view');
  for (const [width, height] of [
    [320, 568],
    [568, 320],
    [568, 264],
    [390, 844],
    [844, 390],
  ]) {
    await page.setViewportSize({ width, height });
    await studio.frames(3);
    await viewWhen(studio, (d) => ids(d).includes('explode:done'), `Done at ${width} x ${height}`);
  }
  await studio.tap('explode:done');
  await studio.until((d) => !d.view.explode, 'the build together again');
});

for (const [tool, line] of Object.entries(LINE))
  test(`8. ${tool} says what it wants, once`, async ({ studio, page }) => {
    await studio.open({ project: TRIO });
    const choose = () => (tool === 'measure' ? menu(studio, 'tool:measure') : studio.tap(`tool:${tool}`));
    await choose();
    await viewWhen(studio, (d) => ids(d).includes(`tip:${tool}`), 'the line');
    const read = async () => (await textShown(studio)).join(' ');
    await expect.poll(read).toContain(line.slice(0, 20));
    // Nothing lies over it.
    const d = await studio.diag(),
      tip = d.zones.find((z) => z.id === `tip:${tool}`);
    const over = d.zones.filter(
      (z) => z !== tip && z.x < tip.x + tip.w && tip.x < z.x + z.w && z.y < tip.y + tip.h && tip.y < z.y + z.h,
    );
    expect(over.map((z) => z.id)).toEqual([]);
    // The other tools keep theirs. This one has done its work once the tool was used.
    const at = await studio.worldPoint(2, 3, -1);
    await page.touchscreen.tap(at.x, at.y);
    await studio.until((now) => !ids(now).includes(`tip:${tool}`), 'the line to go');
    await studio.reload();
    await choose();
    await studio.until((now) => now.tool === tool, tool);
    expect(ids(await studio.diag())).not.toContain(`tip:${tool}`);
    await studio.tap(tool === 'select' ? 'tool:transform' : 'tool:select');
    await viewWhen(studio, (now) => ids(now).some((id) => id.startsWith('tip:')), 'the line of another tool');
  });

test('8. a tap on a line puts it away', async ({ studio }) => {
  await studio.open({ project: TRIO });
  await studio.tap('tool:select');
  await studio.tap('tip:select');
  const d = await studio.until((now) => !ids(now).includes('tip:select'), 'the line to go');
  expect([d.wheel, d.tool]).toEqual([null, 'select']);
});

test('10. Undo and Redo take an aimed ghost away, so Place adds nothing', async ({ studio }) => {
  await studio.open();
  await studio.tapWorld(2, 0, 1);
  await studio.tap('aim:place');
  await studio.until((d) => d.pieces === 1, 'a piece');
  await studio.tapWorld(-3, 0, 1);
  await studio.until((d) => d.aim, 'a ghost');
  await studio.tap('undo');
  const undone = await studio.until((d) => d.pieces === 0, 'Undo');
  expect([undone.aim, undone.ghosts, ids(undone).includes('aim:place')]).toEqual([null, [], false]);
  await studio.tapWorld(-3, 0, 1);
  await studio.until((d) => d.aim, 'another ghost');
  await studio.tap('redo');
  const redone = await studio.until((d) => d.pieces === 1, 'Redo');
  expect(redone.aim).toBeNull();
});

test('6. no key edits the build behind the menu, the catalog or the colours', async ({ studio }) => {
  await studio.open({ project: TRIO });
  await studio.tapWorld(2, 0, 4);
  await studio.tap('aim:place');
  await studio.until((d) => d.pieces === 4, 'a step to undo');
  for (const open of ['menu:toggle', 'sheet:toggle']) {
    await studio.tap(open);
    await studio.until((d) => d.menu || d.sheet, 'it to open');
    for (const key of ['ControlOrMeta+z', 'Delete', '[', 'l']) await studio.press(key);
    expect((await studio.diag()).pieces, open).toBe(4);
    await studio.press('Escape');
    await studio.until((d) => !d.menu && !d.sheet, 'it to close');
  }
  await studio.press('ControlOrMeta+z');
  await studio.until((d) => d.pieces === 3, 'Undo');
});

test('3. Help on a touch screen is about touch, on pages where one has no room', async ({ studio, page }) => {
  await studio.open();
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [568, 320],
    [844, 390],
    [568, 264],
  ]) {
    await page.setViewportSize({ width, height });
    await studio.frames();
    await menu(studio, 'help');
    await studio.until((d) => d.modal === 'help', 'Help');
    const read = [];
    for (;;) {
      read.push(...(await textShown(studio)));
      const next = (await studio.diag()).zones.find((z) => z.id === 'page:next');
      if (!next || next.disabled) break;
      await studio.tap('page:next');
    }
    const said = read.join(' ');
    expect(said).toContain('One finger orbits');
    expect(said).toContain('Keep Your Work');
    expect(said).not.toMatch(/right-drag|Tab|Cmd|Ctrl|⌘|Esc|Shift/i);
    await studio.tap('close');
  }
  // With a mouse in a window as small it is about the keys.
  await setPointer(studio, 'fine');
  await studio.reload();
  await studio.press('h');
  await expect.poll(async () => (await textSeen(studio)).join(' ')).toContain('right-drag to orbit');
});
