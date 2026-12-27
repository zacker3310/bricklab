// A graphics card that goes away. On WebGPU the studio has always opened again by itself; on WebGL 2 the screen used to go
// dark and stay so. The browser's own way of losing a context for a test is used, on the canvas a person looks at.
import { test, says, placeBrick } from './support/files.js';
import { expect } from './support/studio.js';

const lose = (page) =>
  page.evaluate(() => {
    window.beforeLoss = true;
    document.querySelector('#world').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext();
  });
const isNew = (page) => expect.poll(() => page.evaluate(() => !window.beforeLoss)).toBe(true);

test.beforeEach(({ studio }) => studio.allowErrors(/Device Lost|context lost/i));

test('a lost WebGL 2 context keeps the build, opens the studio again and says so', async ({ studio, page }) => {
  await studio.open();
  await placeBrick(studio, 0, 0);
  const { project } = await studio.diag();
  // Before the save that waits a quarter of a second after the edit.
  await lose(page);
  await expect(page.locator('#splash')).toContainText('graphics');
  await isNew(page);
  await studio.ready();
  expect((await studio.diag()).project).toEqual(project);
  await says(studio, /graphics/);
  await placeBrick(studio, 6, 0);
});

test('a second loss does not open it again by itself, and Try Again does', async ({ studio, page }) => {
  await studio.open();
  await placeBrick(studio, 0, 0);
  await lose(page);
  await isNew(page);
  await studio.ready();
  await placeBrick(studio, 6, 0);
  await lose(page);
  const again = page.locator('#splash').getByRole('button', { name: 'Try Again' });
  await expect(again).toBeVisible();
  await page.waitForTimeout(5000);
  expect(await page.evaluate(() => window.beforeLoss)).toBe(true);
  await again.click();
  await isNew(page);
  await studio.ready();
  expect((await studio.diag()).pieces).toBe(2);
});

test('with session storage refused it opens again once and not twice', async ({ studio, page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(window, 'sessionStorage', {
      get() {
        throw new DOMException('refused', 'SecurityError');
      },
    }),
  );
  await studio.open();
  await lose(page);
  await isNew(page);
  await studio.ready();
  await lose(page);
  await expect(page.locator('#splash').getByRole('button', { name: 'Try Again' })).toBeVisible();
  await page.waitForTimeout(5000);
  expect(await page.evaluate(() => window.beforeLoss)).toBe(true);
});

test('a build that nothing could save stays, and can be downloaded', async ({ studio, page }) => {
  studio.allowErrors(/./);
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('full', 'QuotaExceededError');
    };
    Object.defineProperty(window, 'indexedDB', { value: undefined });
  });
  await studio.open();
  await placeBrick(studio, 0, 0);
  await lose(page);
  const save = page.locator('#splash').getByRole('button', { name: 'Download Project' });
  await expect(save).toBeVisible();
  const [file] = await Promise.all([page.waitForEvent('download'), save.click()]);
  expect(file.suggestedFilename()).toBe('untitled-build.bricklab');
  await page.waitForTimeout(4000);
  expect(await page.evaluate(() => window.beforeLoss)).toBe(true);
});

test('Try Again does not throw away a build that nobody has yet at the first press', async ({ studio, page }) => {
  studio.allowErrors(/./);
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('full', 'QuotaExceededError');
    };
    Object.defineProperty(window, 'indexedDB', { value: undefined });
  });
  await studio.open();
  await placeBrick(studio, 0, 0);
  await lose(page);
  const again = page.locator('#splash').getByRole('button', { name: 'Try Again' });
  await again.click();
  await expect(page.locator('#splash p')).toContainText('once more');
  expect(await page.evaluate(() => window.beforeLoss)).toBe(true);
  await again.click();
  await isNew(page);
});

test('behind the words no key edits the build, and an open palette does not lie over them', async ({
  studio,
  page,
}) => {
  await studio.open();
  await placeBrick(studio, 0, 0);
  await lose(page);
  await isNew(page);
  await studio.ready();
  await studio.press('ControlOrMeta+k');
  await lose(page);
  const again = page.locator('#splash').getByRole('button', { name: 'Try Again' });
  await expect(again).toBeVisible();
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await page.mouse.click(20, 20);
  for (const key of ['ControlOrMeta+a', 'Delete', 'Delete', 'ControlOrMeta+z']) await page.keyboard.press(key);
  await again.click();
  await isNew(page);
  await studio.ready();
  expect((await studio.diag()).pieces).toBe(1);
});
