// A turned hinge with the clipboard, with a screen that goes, and for a screen reader.
import { expect } from './support/studio.js';
import { test, textSeen } from './support/panels.js';
import { angleOf, gate } from './support/hinge.js';

const TURNED = () => gate({ angle: 900 });
const all = async (studio) => {
  await studio.open({ project: TURNED() });
  await studio.press('w');
  await studio.press('ControlOrMeta+a');
};
const said = (studio, words) => expect.poll(async () => (await textSeen(studio)).join(' ')).toContain(words);

test('Copy and Paste of a turned hinge put it down closed and say so, and the first one stays turned', async ({
  studio,
}) => {
  await all(studio);
  await studio.press('ControlOrMeta+c');
  await said(studio, '3 pieces copied. Paste puts them down, with the hinge closed.');
  await studio.press('ControlOrMeta+v');
  const d = await studio.until((d) => d.pieces === 6, 'the copy');
  expect(d.project.joints).toEqual(TURNED().joints);
  await studio.press('ControlOrMeta+z');
  expect((await studio.diag()).project.bricks).toEqual(TURNED().bricks);
});

test('Cut takes a turned hinge away, Undo brings it back as it stood, and Copy Selection says that the copy is closed', async ({
  studio,
}) => {
  await all(studio);
  await studio.press('ControlOrMeta+x');
  await studio.until((d) => d.pieces === 0, 'the pieces to go');
  await said(studio, '3 pieces cut. Paste puts them down, with the hinge closed.');
  await studio.press('ControlOrMeta+z');
  const d = await studio.until((d) => d.pieces === 3, 'the pieces to come back');
  expect(angleOf(d)).toBe(900);
  await studio.press('ControlOrMeta+a');
  await studio.press('ControlOrMeta+d');
  const two = await studio.until((d) => d.pieces === 6, 'the copy');
  expect(two.project.joints).toEqual(TURNED().joints);
  await said(studio, 'The hinge is closed in the copy.');
});

test('a hinge is as far open as it was when the studio opens again after the screen has gone', async ({
  studio,
  page,
}) => {
  studio.allowErrors(/Device Lost|context lost/i);
  await studio.open({ project: TURNED() });
  await page.evaluate(() => {
    window.beforeLoss = true;
    document.querySelector('#world').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext();
  });
  await expect.poll(() => page.evaluate(() => !window.beforeLoss)).toBe(true);
  await studio.ready();
  const d = await studio.diag();
  expect(angleOf(d)).toBe(900);
  expect(d.posed.map((p) => p.id)).toEqual(['arm']);
});

test('a screen reader hears the angle of the hinge, and what a press would make of it', async ({ studio, page }) => {
  await studio.open({ project: TURNED() });
  await studio.press('w');
  const { x, z } = { x: 1.5, z: -3 };
  await studio.clickWorld(x, 6, z);
  await studio.until((d) => d.sel.join() === 'arm', 'the arm to be selected');
  const go = async (id) => {
    for (let i = 0; i < 90 && (await studio.diag()).focus !== id; i++) await studio.press('Shift+Tab');
  };
  await go('hinge:more');
  await expect(page.locator('#a11y')).toHaveText('Turn Hinge to 105 Degrees');
  await studio.press('Enter');
  await expect(page.locator('#a11y')).toHaveText('Turn Hinge to 120 Degrees');
  await go('field:hinge');
  await expect(page.locator('#a11y')).toHaveText('Hinge angle, 0 to 180 degrees. Click to type. Now 105°');
});

test('the keys with the wheel open on a turned piece', async ({ studio }) => {
  await studio.open({ project: TURNED() });
  await studio.press('v');
  await studio.clickWorld(1.5, 6, -3);
  await studio.until((d) => d.wheel?.id === 'arm', 'the wheel');
  await studio.press('ControlOrMeta+c');
  await said(studio, '1 piece copied. Paste puts it down, with the hinge closed.');
  await studio.press('ControlOrMeta+x');
  const gone = await studio.until((d) => d.pieces === 2, 'the arm to go');
  expect(gone.wheel).toBeNull();
  await studio.press('ControlOrMeta+z');
  expect(angleOf(await studio.until((d) => d.pieces === 3, 'the arm to come back'))).toBe(900);
});
