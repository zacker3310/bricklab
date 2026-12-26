// The parts of a step that its bar has no room for: More turns to the next of them.
import { expect } from './support/studio.js';
import { test, textShown, zoneIds } from './support/panels.js';
import { KIT, quantities, run } from './support/steps.js';

const cards = async (studio) => quantities(await textShown(studio));

test('More turns to the parts that did not fit, comes round again, and starts over in the next step', async ({
  studio,
}) => {
  await studio.open({ project: KIT });
  await studio.click('steps:open');
  await studio.until((d) => d.steps, 'Steps to open');
  expect(await cards(studio)).toEqual([1, 2]);
  expect(await textShown(studio)).toContain('+3');
  await studio.click('steps:cards');
  expect(await cards(studio)).toEqual([3, 4]);
  expect(await textShown(studio)).toContain('+1');
  await studio.click('steps:cards');
  expect(await cards(studio)).toEqual([5]);
  expect((await textShown(studio)).filter((word) => /^\+\d/.test(word))).toEqual([]);
  await studio.click('steps:cards');
  expect(await cards(studio)).toEqual([1, 2]);

  await studio.click('steps:cards');
  await studio.press('ArrowRight');
  expect(await cards(studio)).toEqual([1]);
  // Every part of this step is on its bar.
  expect(zoneIds(await studio.diag())).not.toContain('steps:cards');
  await studio.press('ArrowLeft');
  expect(await cards(studio)).toEqual([1, 2]);
});

test('More keeps the focus from the keyboard, and the palette has it too', async ({ studio }) => {
  await studio.open({ project: KIT });
  await studio.click('steps:open');
  for (let i = 0; i < 80 && (await studio.diag()).focus !== 'steps:cards'; i++) await studio.press('Tab');
  await studio.press('Enter');
  await studio.press('Enter');
  expect((await studio.diag()).focus).toBe('steps:cards');
  expect(await cards(studio)).toEqual([5]);
  await run(studio, 'More parts of this step');
  expect(await cards(studio)).toEqual([1, 2]);
});

test('in a narrow window the Steps bar keeps off the catalog', async ({ studio, page }) => {
  await studio.open({ project: KIT });
  await studio.click('steps:open');
  for (const width of [1100, 1024, 820, 760]) {
    await page.setViewportSize({ width, height: 800 });
    await studio.frames(2);
    const { zones } = await studio.diag(),
      steps = zones.filter((zone) => zone.id.startsWith('steps:') && zone.id !== 'steps:open'),
      side = zones.find((zone) => zone.id === 'home');
    expect(Math.min(...steps.map((zone) => zone.x)), `${width} wide`).toBeGreaterThan(256);
    expect(Math.max(...steps.map((zone) => zone.x + zone.w)), `${width} wide`).toBeLessThan(side.x);
  }
});
