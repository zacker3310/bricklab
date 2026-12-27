// What a screen reader hears: each message as it appears and the control that gets the focus, in one polite live region.
// And messages are of now: what was said of the thing before goes when another build, a file or a dialog comes.
import { expect } from './support/studio.js';
import { build, piece } from './support/phone.js';
import { chooseFile } from './support/files.js';
import { test, textShown } from './support/panels.js';

const ONE = build('One', [piece('a', 'b24', 0, 0, 0, '#ef6454')]);
// Everything the region has said since the studio opened, in order.
const listen = (page) =>
  page.addInitScript(() => {
    window.heard = [];
    addEventListener('DOMContentLoaded', () =>
      new MutationObserver(() => {
        const text = document.querySelector('#a11y').textContent;
        if (text) window.heard.push(text);
      }).observe(document.querySelector('#a11y'), { childList: true, characterData: true, subtree: true }),
    );
  });
const heard = (page) => page.evaluate(() => window.heard);
const forget = (page) => page.evaluate(() => void (window.heard.length = 0));
const toControl = async (studio, id) => {
  for (let i = 0; i < 80; i++) {
    await studio.press('Tab');
    if ((await studio.diag()).focus === id) return;
  }
  throw Error(`Tab never came to ${id}`);
};

test.beforeEach(({ page }) => listen(page));

test('there is one live region, it is polite, and it says each message', async ({ studio, page }) => {
  await studio.open();
  await expect(page.locator('[aria-live], [role=status], [role=alert]')).toHaveCount(1);
  await expect(page.locator('#a11y')).toHaveAttribute('role', 'status');
  await expect.poll(() => heard(page)).toContain('Make yourself at home. Add your first brick.');
  await studio.press('ControlOrMeta+z');
  await expect.poll(() => heard(page)).toContain('There is nothing to undo');
  // A press says what came of it.
  await studio.click('part:b22');
  await studio.clickWorld(2, 0, 1);
  await studio.press('Shift+Tab');
  await toControl(studio, 'undo');
  await studio.press('Enter');
  await expect.poll(() => heard(page)).toContain('Undone: Place Brick 2 × 2');
  await studio.press('Escape');
  // It is silent once the message has gone.
  await expect(page.locator('#a11y')).toHaveText('');
});

test('the control that gets the focus is named, with its state', async ({ studio, page }) => {
  await studio.open();
  await toControl(studio, 'design');
  await expect(page.locator('#a11y')).toHaveText('Parameters and Patterns');
  await toControl(studio, 'part:b24');
  await expect(page.locator('#a11y')).toHaveText('Brick 2 × 4, chosen');
  await toControl(studio, 'color:#f4c747');
  await expect(page.locator('#a11y')).toHaveText('Sunflower, chosen');
  await toControl(studio, 'tool:build');
  await expect(page.locator('#a11y')).toHaveText('Build (B), chosen');
  await toControl(studio, 'undo');
  await expect(page.locator('#a11y')).toHaveText('Undo, unavailable');
  await studio.click('view');
  await toControl(studio, 'xray');
  await expect(page.locator('#a11y')).toHaveText('X-ray');
  await studio.press('Enter');
  await expect.poll(() => heard(page)).toContain('X-ray on');
});

test('nothing is said twice in a row, and Tab held down says only where it ends', async ({ studio, page }) => {
  await studio.open();
  await studio.until((d) => d.toast === null, 'the greeting to go');
  await forget(page);
  await page.keyboard.down('Tab');
  for (let i = 0; i < 25; i++) await page.keyboard.down('Tab');
  await page.keyboard.up('Tab');
  await studio.settled();
  await expect.poll(async () => (await heard(page)).length).toBeGreaterThan(0);
  const all = await heard(page);
  expect(all.length).toBeLessThan(8);
  expect(all.filter((text, i) => text === all[i - 1])).toEqual([]);
});

test('a drag and typing say nothing until they are over', async ({ studio, page }) => {
  await studio.open({ project: ONE });
  await studio.press('w');
  await studio.press('ControlOrMeta+a');
  await studio.until((d) => d.toast === null, 'the greeting to go');
  await forget(page);
  const { gizmo } = await studio.diag(),
    handle = gizmo.find((h) => h.id === 'x').points.at(-1);
  await page.mouse.move(handle.x, handle.y);
  await page.mouse.down();
  for (let i = 1; i < 30; i++) await page.mouse.move(handle.x + i * 5, handle.y + i * 2);
  expect(await heard(page)).toEqual([]);
  await page.mouse.up();
  await studio.click('field:x');
  await page.keyboard.type('12');
  expect((await heard(page)).length).toBeLessThan(2);
  await page.keyboard.press('Escape');
});

test('opening a dialog, another build or a file takes away the message of the thing before', async ({
  studio,
  page,
}) => {
  await studio.open();
  await studio.press('ControlOrMeta+z');
  await expect.poll(() => textShown(studio)).toContain('There is nothing to undo');
  await studio.press('h');
  await studio.until((d) => d.modal === 'help', 'Help');
  expect((await studio.diag()).toast).toBeNull();
  await studio.press('Escape');

  await studio.press('ControlOrMeta+z');
  await studio.until((d) => d.toast?.includes('nothing to undo'), 'the message');
  await chooseFile(studio, {
    name: 'one.bricklab',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(ONE)),
  });
  await studio.until((d) => d.pieces === 1, 'the file to open');
  expect((await studio.diag()).toast).toBe('Project opened: 1 piece');
  await studio.press('ControlOrMeta+k');
  await studio.frames();
  expect((await studio.diag()).toast).toBeNull();
  await expect(page.locator('dialog[open]')).toHaveCount(1);
});
