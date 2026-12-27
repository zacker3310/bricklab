// The page of the version before with the modules of this one. A service worker answers from its cache where the network
// does not, so a page that is on the way when the network goes can come from there and the modules after it from here.
// The page is kept as it was: its splash has no button, and nothing in it watches the start.
import { readFile } from 'node:fs/promises';
import { test, says, placeBrick } from './support/files.js';
import { expect } from './support/studio.js';

const OLD = new URL('./fixtures/page-0.12.53.html', import.meta.url);
const again = (page) => page.locator('#splash').getByRole('button', { name: 'Try Again' });

test.beforeEach(async ({ page }) => {
  const body = await readFile(OLD, 'utf8');
  expect(body).not.toContain('Try Again');
  await page.route(
    (url) => /\/(index\.html)?$/.test(url.pathname),
    (route) => route.fulfill({ contentType: 'text/html', body }),
  );
});

test('the studio starts with the page of 0.12.53, builds and saves', async ({ studio }) => {
  await studio.open();
  await expect(studio.page.locator('#splash')).toHaveCount(0);
  await placeBrick(studio, 0, 0);
  await studio.autosaved();
});

test('a lost screen with that page opens again once, and then has its button', async ({ studio, page }) => {
  studio.allowErrors(/Device Lost|context lost/i);
  const lose = () =>
    page.evaluate(() => {
      window.beforeLoss = true;
      document.querySelector('#world').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext();
    });
  const isNew = () => expect.poll(() => page.evaluate(() => !window.beforeLoss)).toBe(true);
  await studio.open();
  await placeBrick(studio, 0, 0);
  await lose();
  await isNew();
  await studio.ready();
  await says(studio, /as it was/);
  await lose();
  await expect(again(page)).toBeVisible();
  expect((await again(page).boundingBox()).height).toBeGreaterThanOrEqual(44);
  await again(page).click();
  await isNew();
  await studio.ready();
  expect((await studio.diag()).pieces).toBe(1);
});

test('where 3D cannot start that page says so and offers Try Again', async ({ studio, page }) => {
  studio.allowErrors(/./);
  await page.addInitScript(() => {
    if (sessionStorage.getItem('second')) return;
    const { getContext } = HTMLCanvasElement.prototype;
    HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
      return /webgl|webgpu/.test(kind) ? null : getContext.call(this, kind, ...rest);
    };
  });
  await page.goto('./?renderer=webgl', { waitUntil: 'commit' });
  await expect(page.locator('#splash p')).toContainText('3D could not start');
  await expect(again(page)).toBeVisible();
  await page.evaluate(() => sessionStorage.setItem('second', '1'));
  await again(page).click();
  await studio.ready();
});
