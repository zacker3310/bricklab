// What a new build can start from is shown as it is: a picture of the build itself on every card under New.
import { expect } from './support/studio.js';
import { openMyBuilds } from './support/files.js';
import { test } from './support/panels.js';

const drawnOn = (studio) => studio.diag().then((d) => [d.pictures.held, d.pictures.textures]);

test('under New every card has a picture of the build, and they go with the tab', async ({ studio }) => {
  await studio.open();
  await openMyBuilds(studio);
  await studio.click('lib:tab:new');
  await expect.poll(() => drawnOn(studio)).toEqual([4, 4]);
  await studio.click('lib:tab:builds');
  await expect.poll(() => drawnOn(studio)).toEqual([0, 0]);
});

test('without the pictures the cards have a brick and work all the same', async ({ studio, page }) => {
  studio.allowErrors(/Failed to load resource/);
  await page.route('**/builds/*.jpg', (route) => route.abort());
  await studio.open();
  await openMyBuilds(studio);
  await studio.click('lib:tab:new');
  await studio.settled();
  expect(await drawnOn(studio)).toEqual([0, 0]);
  await studio.click('starter:tower');
  await studio.until((d) => d.pieces === 109, 'the tower');
});
