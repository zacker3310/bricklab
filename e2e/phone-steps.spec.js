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
import { KIT, ON, at, expectFits, quantities, stair, stored } from './support/steps.js';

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

test('the strip fits every screen, a fingertip to each button and none over another', async ({ studio }) => {
  test.slow();
  await openSteps(studio, KIT);
  await studio.tap('steps:edit');
  for (const size of screens(studio)) {
    if (size) await turnTo(studio, size);
    await expectFits(studio, 'the strip');
    await studio.tap('steps:next');
    await expectFits(studio, 'the last step');
    await studio.tap('steps:prev');
  }
});

test('the strip keeps inside the safe areas', async ({ studio }) => {
  const insets = isLandscape(studio)
    ? { left: 59, right: 59, bottom: 21, top: 0 }
    : { top: 59, bottom: 34, left: 0, right: 0 };
  await setSafeAreas(studio, insets);
  await openSteps(studio, KIT);
  await studio.tap('steps:edit');
  const steps = (await studio.diag()).zones.filter((zone) => zone.id.startsWith('steps:'));
  expect(steps.map((zone) => zone.id)).toContain('steps:split');
  expect(outsideSafeArea(steps, studio.viewport(), insets)).toEqual([]);
  await expectFits(studio, 'with an island');
});

test('a tap picks a piece and a second one lets it go, and Later moves it', async ({ studio }) => {
  await openSteps(studio, stair());
  await studio.tap('steps:edit');
  const tap = (id) => studio.tapWorld(...ON[id]);
  await tap('base-left');
  await tap('base-right');
  expect((await at(studio))[0]).toEqual(['base-left', 'base-right']);
  await tap('base-left');
  expect((await at(studio))[0]).toEqual(['base-right']);
  await studio.tap('steps:shift:1');
  expect(await stored(studio)).toEqual([['base-left'], ['middle', 'base-right'], ['cap']]);
  expect(await at(studio)).toEqual([['base-right'], 1, 3]);
  // A tap on a piece of an earlier step adds it without going there.
  await tap('base-left');
  expect(await at(studio)).toEqual([['base-right', 'base-left'], 1, 3]);
  await studio.tap('undo');
  expect(await stored(studio)).toBeNull();
  expect((await studio.diag()).stepsView.edit).toBe(true);
});
