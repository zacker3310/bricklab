// Steps and its editor under a finger, on every phone and tablet, upright and on its side.
import { expect } from './support/studio.js';
import {
  test,
  SCREENS,
  isLandscape,
  menu,
  outsideSafeArea,
  setSafeAreas,
  shortScreens,
  turnTo,
} from './support/phone.js';
import { labels } from './support/visual.js';
import { KIT, expectFits, quantities } from './support/steps.js';

const screens = (studio) => [null, ...SCREENS, ...shortScreens(studio)];
async function openSteps(studio, project) {
  await studio.open({ project });
  await menu(studio, 'steps:open');
  await studio.until((d) => d.steps, 'Steps to open');
}

test('More brings up every part of a step on every screen, one page after the other', async ({ studio }) => {
  test.slow();
  await openSteps(studio, KIT);
  for (const size of screens(studio)) {
    if (size) await turnTo(studio, size);
    const at = size?.join(' by ') ?? 'this phone',
      seen = quantities(await labels(studio));
    // The next step has one part. Coming back from it begins at the first page.
    if ((await studio.diag()).zones.some((zone) => zone.id === 'steps:cards')) {
      await expectFits(studio, 'the tab');
      for (let turns = 0; turns < 6; turns++) {
        await studio.tap('steps:cards');
        const more = quantities(await labels(studio));
        if (!more.length || seen.includes(more[0])) break;
        seen.push(...more);
      }
    }
    expect(seen, at).toEqual([1, 2, 3, 4, 5]);
    await studio.tap('steps:next');
    await studio.tap('steps:prev');
  }
});

test('the tab over the Steps bar keeps inside the safe areas', async ({ studio }) => {
  const insets = isLandscape(studio)
    ? { left: 59, right: 59, bottom: 21, top: 0 }
    : { top: 59, bottom: 34, left: 0, right: 0 };
  await setSafeAreas(studio, insets);
  await openSteps(studio, KIT);
  const steps = (await studio.diag()).zones.filter((zone) => zone.id.startsWith('steps:'));
  expect(steps.map((zone) => zone.id)).toContain('steps:cards');
  expect(outsideSafeArea(steps, studio.viewport(), insets)).toEqual([]);
  await expectFits(studio, 'with an island');
});
