// A locked piece in the studio: nothing a person presses changes it, and the words say why. The commands lock and unlock
// what is selected; there is no button for it yet.
import { test, expect, COLOR } from './support/studio.js';
import { listenForWords, openWheel, pickSlot, timesPrinted } from './support/wheel.js';

const piece = (id, x, more = {}) => ({ id, part: 'b22', x, y: 3, z: 0, r: 0, color: COLOR.sunflower, ...more });
const project = {
  format: 'bricklab',
  version: 1,
  name: 'Locked',
  bricks: [piece('a', 0, { locked: true, finish: 'metallic' }), piece('b', 8)],
};
const WORDS = 'This piece is locked. Unlock it first.';

for (const [slot, label] of [
  ['delete', 'Delete'],
  ['raise', 'Raise'],
  ['rotate', 'Rotate'],
])
  test(`${label} on the wheel of a locked piece says why not, and changes nothing`, async ({ studio }) => {
    await listenForWords(studio);
    await studio.open({ project });
    await openWheel(studio, 'a', { button: 'right' });
    await pickSlot(studio, slot);
    await expect.poll(() => timesPrinted(studio, `${label}: ${WORDS}`)).toBeGreaterThan(0);
    const d = await studio.diag();
    expect(d.project).toEqual(project);
    expect(d.history).toEqual({ undo: 0, redo: 0 });
  });

test('a locked piece is unlocked and locked again by command, each as one step', async ({ studio }) => {
  await studio.open({ project });
  await studio.click('tool:transform');
  await studio.clickWorld(1, 6, 1);
  await studio.until((d) => d.sel[0] === 'a', 'the locked piece to be selected');
  const command = async (words) => {
    await studio.press('ControlOrMeta+k');
    await studio.page.keyboard.type(words);
    await studio.press('Enter');
  };
  await command('unlock');
  let d = await studio.until((d) => d.history.undo === 1, 'the piece to be unlocked');
  expect('locked' in d.project.bricks[0]).toBe(false);
  expect(d.toast).toBe('1 piece unlocked');
  await command('unlock');
  await studio.until((d) => d.toast === 'Nothing in the selection is locked', 'to be told there is nothing to do');
  await command('lock selection');
  d = await studio.until((d) => d.history.undo === 2, 'the piece to be locked');
  expect(d.project).toEqual(project);
  await studio.press('ControlOrMeta+z');
  d = await studio.until((d) => d.history.undo === 1, 'undo to unlock it');
  expect('locked' in d.project.bricks[0]).toBe(false);
});

test('a copy made with the wheel keeps the finish and not the lock', async ({ studio }) => {
  await studio.open({ project });
  await openWheel(studio, 'a', { button: 'right' });
  await pickSlot(studio, 'copy');
  await studio.clickWorld(-6, 0, 6);
  const d = await studio.until((d) => d.project.bricks.length === 3, 'the copy to be put down');
  expect(d.project.bricks[2]).toMatchObject({ part: 'b22', finish: 'metallic' });
  expect('locked' in d.project.bricks[2]).toBe(false);
});

test('a mirrored copy keeps the finish', async ({ studio }) => {
  await studio.open({ project });
  await studio.click('tool:transform');
  await studio.clickWorld(1, 6, 1);
  await studio.until((d) => d.sel[0] === 'a', 'the piece to be selected');
  await studio.press('ControlOrMeta+k');
  await studio.page.keyboard.type('Mirror Copy in Z');
  await studio.press('Enter');
  const d = await studio.until((d) => d.project.bricks.length === 3, 'the mirrored copy');
  expect(d.project.bricks[2].finish).toBe('metallic');
});

test.describe('with a finger', () => {
  test.use({ hasTouch: true });
  test('an aimed copy keeps the finish', async ({ studio }) => {
    await studio.open({ project });
    await studio.tap('tool:select');
    await studio.tapWorld(1, 6, 1);
    await studio.until((d) => d.wheel?.id === 'a', 'the wheel to open');
    await studio.tapSlot('copy');
    await studio.tapWorld(-6, 0, 6);
    await studio.until((d) => d.aim?.ok, 'the tap to aim');
    await studio.tap('aim:place');
    const d = await studio.until((d) => d.project.bricks.length === 3, 'the copy to be put down');
    expect(d.project.bricks[2].finish).toBe('metallic');
  });
  test('the ghost of an aimed copy has the finish of its piece, whatever is in hand, and is placed in it', async ({
    studio,
  }) => {
    const plain = { id: 'plain', part: 'b22', x: 6, y: 0, z: -6, r: 0, color: COLOR.azure };
    await studio.open({ project: { ...project, bricks: [...project.bricks, plain] } });
    await studio.tap('sheet:toggle');
    await studio.tap('colours');
    await studio.tap('finish:transparent');
    await studio.tap('colours:back');
    await studio.tap('sheet:handle');
    const ghost = () =>
      studio.page.evaluate(async () => {
        const { world } = await import('./src/studio/stage.js');
        return [...world.ghosts].find(([, material]) => material === world.ghost.material)[0];
      });
    let pieces = 3;
    for (const [id, on, finish] of [
      ['a', [1, 6, 1], 'metallic'],
      ['plain', [7, 3, -5], undefined],
    ]) {
      await studio.tap('tool:select');
      await studio.tapWorld(...on);
      await studio.until((d) => d.wheel?.id === id, 'the wheel to open');
      await studio.tapSlot('copy');
      await studio.tapWorld(-6, 0, id === 'a' ? 6 : 0);
      await studio.until((d) => d.aim?.ok, 'the tap to aim');
      expect(await ghost(), `the ghost of ${id}`).toBe(finish);
      await studio.tap('aim:place');
      const d = await studio.until((d) => d.pieces === pieces + 1, 'the copy to be put down');
      expect(d.project.bricks[pieces++].finish).toBe(finish);
    }
  });
});
