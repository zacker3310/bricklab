// The same with a finger: Undo and what is half done, grey controls that say why, and the second piece of Measure.
import { expect, COLOR } from './support/studio.js';
import { build, holdWorld, menu, piece, tapUndo } from './support/phone.js';
import { test, textSeen, textShown } from './support/panels.js';

const TWO = build('Two', [piece('a', 'b24', -6, 0, 0, COLOR.coral), piece('b', 'b24', 3, 0, 0, COLOR.azure)]);
const same = (now, before) => expect([now.history, now.project]).toEqual([before.history, before.project]);
const spoken = async (studio) => (await textSeen(studio)).join(' ');
async function edited(studio) {
  await studio.open({ project: TWO });
  await holdWorld(studio, 4, 3, 1);
  await studio.tapSlot('raise');
  await studio.tap('wheel:close');
  return studio.until((d) => d.history.undo === 1 && !d.wheel, 'the edit before');
}

test('Undo puts a carried piece back, aimed or not, and stops there', async ({ studio }) => {
  const before = await edited(studio);
  for (const aimed of [false, true]) {
    await holdWorld(studio, -5, 3, 1);
    await studio.tapSlot('move');
    await studio.until((d) => d.carry, 'the piece in hand');
    if (aimed) {
      await studio.tapWorld(-2, 0, 8);
      await studio.until((d) => d.aim, 'a ghost');
    }
    await tapUndo(studio);
    const back = await studio.until((d) => !d.carry, 'it to go back');
    same(back, before);
    expect([back.aim, back.ghosts]).toEqual([null, []]);
  }
  await tapUndo(studio);
  expect((await studio.until((d) => d.history.undo === 0, 'the undo')).project.bricks).toEqual(TWO.bricks);
});

test('Undo can be pressed while a piece is in hand and nothing was edited yet', async ({ studio }) => {
  await studio.open({ project: TWO });
  await holdWorld(studio, -5, 3, 1);
  await studio.tapSlot('copy');
  const d = await studio.until((now) => now.carry, 'the copy in hand');
  expect(d.zones.find((z) => z.id === 'undo').disabled).toBe(false);
  await tapUndo(studio);
  const gone = await studio.until((now) => !now.carry, 'the copy to go');
  expect(gone.zones.find((z) => z.id === 'undo').disabled).toBe(true);
});

test('a grey Place says why when it is pressed, and stays grey', async ({ studio }) => {
  await studio.open({ project: TWO });
  await holdWorld(studio, -5, 3, 1);
  await studio.tapSlot('move');
  // On top of the other brick, and then lowered into it.
  await studio.tapWorld(4, 3, 1);
  await studio.until((d) => d.aim?.ok && d.aim.y === 3, 'a free spot');
  await studio.tap('aim:lower');
  let d = await studio.until((now) => !now.aim.ok, 'a spot that is taken');
  const place = d.zones.find((z) => z.id === 'aim:place');
  expect(place.disabled).toBe(true);
  await studio.page.touchscreen.tap(place.x + place.w / 2, place.y + place.h / 2);
  await expect.poll(() => spoken(studio)).toMatch(/in the way|taken|space|occupied|collid/i);
  d = await studio.diag();
  expect([d.zones.find((z) => z.id === 'aim:place').disabled, d.history.undo]).toEqual([true, 0]);
});

test('Split without a picked piece, and the View Panel in Steps, say what is missing', async ({ studio }) => {
  await studio.open({ project: TWO });
  await menu(studio, 'steps:open');
  await studio.tap('steps:edit');
  const d = await studio.until((now) => now.zones.some((z) => z.id === 'steps:split'), 'the editor'),
    press = async (id) => {
      const z = d.zones.find((zone) => zone.id === id);
      expect(z.disabled).toBe(true);
      await studio.page.touchscreen.tap(z.x + z.w / 2, z.y + z.h / 2);
    };
  await press('steps:split');
  await expect.poll(() => spoken(studio)).toContain('Pick');
  await press('view');
  await expect.poll(() => spoken(studio)).toContain('Leave Steps to open the View Panel');
  expect((await studio.diag()).history.undo).toBe(0);
});

test('Measure asks for the second piece after the first', async ({ studio }) => {
  await studio.open({ project: TWO });
  await menu(studio, 'tool:measure');
  await studio.tapWorld(-5, 3, 1);
  await studio.until((d) => d.measure.length === 1, 'the first piece');
  expect(await textShown(studio)).toContain('Now tap the second piece');
  await studio.tapWorld(4, 3, 1);
  await studio.until((d) => d.measure.length === 2, 'the second piece');
  expect(await textShown(studio)).not.toContain('Now tap the second piece');
});
