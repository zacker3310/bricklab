// A start that fails. The studio is some 130 modules, and one that is missing, never comes or is of another version than
// the rest used to leave "Loading the workshop…" up for ever. What tells the person is a script of the page itself, since
// it cannot be one of the modules that fail. The server's answers are changed on their way here, as a bad connection or a
// new version that is put up in the middle of a visit would change them.
import { test, expect } from './support/studio.js';

const LOADING = /Loading the workshop|Warming up/;
const words = (page) => page.locator('#splash p');
const again = (page) => page.locator('#splash').getByRole('button', { name: 'Try Again' });
const NOTHING = { contentType: 'text/javascript', body: 'export const nothing = 1;' };
const MISSING = { status: 404, contentType: 'text/plain', body: 'Not found' };
// How often the page has been opened.
function visits(page) {
  const seen = { n: 0 };
  page.on('request', (r) => r.isNavigationRequest() && r.frame() === page.mainFrame() && seen.n++);
  return seen;
}
const go = (page) => page.goto('./?renderer=webgl', { waitUntil: 'commit' });
// Long enough for a loop to show itself.
const LOOP = 2500;

test.describe('a start that fails', () => {
  // The browser logs the file that failed, and the module that could not be read.
  test.beforeEach(({ studio }) => studio.allowErrors(/Failed to load resource|does not provide an export|on purpose/));

  for (const [what, file] of [
    ['the entry', 'src/main.js'],
    ['a module', 'src/wheel.js'],
    ['the renderer', 'vendor/three.core.js'],
  ])
    test(`${what} that is not there is told, with a way to try again`, async ({ studio, page }) => {
      const seen = visits(page);
      await page.route(`**/${file}`, (r) => r.fulfill(MISSING));
      await go(page);
      await expect(again(page)).toBeVisible();
      await expect(words(page)).toHaveText('A part of the studio could not be loaded.');
      await page.waitForTimeout(LOOP);
      expect(seen.n, 'one more try by itself, and no more').toBe(2);
      await page.unrouteAll();
      await again(page).click();
      await studio.ready();
      expect((await studio.diag()).frames).toBeGreaterThan(0);
    });

  test('no connection is told at once, and nothing is opened again by itself', async ({ page }) => {
    const seen = visits(page);
    await page.route('**/src/wheel.js', (r) => r.abort('internetdisconnected'));
    await go(page);
    await expect(again(page)).toBeVisible();
    await expect(words(page)).toHaveText('A part of the studio could not be loaded.');
    await page.waitForTimeout(LOOP);
    expect(seen.n).toBe(1);
  });

  for (const [what, answer] of [
    ['503', { status: 503, body: 'Service Unavailable' }],
    ['404', { status: 404, body: 'Not found' }],
  ])
    test(`where the server answers ${what} the page there is stays, with its button`, async ({ page }) => {
      const seen = visits(page);
      // The page itself has come, and everything after it is refused.
      await page.route('**/*', (r) =>
        r.request().isNavigationRequest() && seen.n < 2
          ? r.fallback()
          : r.fulfill({ contentType: 'text/plain', ...answer }),
      );
      await go(page);
      await expect(again(page)).toBeVisible();
      await expect(words(page)).toHaveText('A part of the studio could not be loaded.');
      await page.waitForTimeout(LOOP);
      expect(seen.n).toBe(1);
    });

  test('modules of two versions open again once, and then it says so', async ({ page }) => {
    const seen = visits(page);
    await page.route('**/src/wheel.js', (r) => r.fulfill(NOTHING));
    await go(page);
    await expect(again(page)).toBeVisible();
    await expect(words(page)).toHaveText('The studio did not start.');
    await page.waitForTimeout(LOOP);
    expect(seen.n).toBe(2);
    // Asked for by hand it is one try, not two.
    await again(page).click();
    await expect.poll(() => seen.n).toBe(3);
    await expect(again(page)).toBeVisible();
    await page.waitForTimeout(LOOP);
    expect(seen.n).toBe(3);
  });

  for (const refused of [false, true])
    test(`modules of two versions are whole the second time${refused ? ', also without session storage' : ''}`, async ({
      studio,
      page,
    }) => {
      if (refused)
        await page.addInitScript(() =>
          Object.defineProperty(window, 'sessionStorage', {
            get() {
              throw new DOMException('refused', 'SecurityError');
            },
          }),
        );
      const seen = visits(page);
      let first = true;
      await page.route('**/src/wheel.js', (r) => (first ? ((first = false), r.fulfill(NOTHING)) : r.continue()));
      await go(page);
      await studio.ready();
      expect(seen.n).toBe(2);
      expect((await studio.diag()).frames).toBeGreaterThan(0);
      // A later visit has its own try again.
      first = true;
      await page.reload({ waitUntil: 'commit' });
      await expect.poll(() => seen.n).toBe(4);
      await studio.ready();
    });

  test('modules of two versions are opened again once where session storage is refused and they stay broken', async ({
    page,
  }) => {
    await page.addInitScript(() =>
      Object.defineProperty(window, 'sessionStorage', {
        get() {
          throw new DOMException('refused', 'SecurityError');
        },
      }),
    );
    const seen = visits(page);
    await page.route('**/src/wheel.js', (r) => r.fulfill(NOTHING));
    await go(page);
    await expect(again(page)).toBeVisible();
    await page.waitForTimeout(LOOP);
    expect(seen.n).toBe(2);
  });

  test('a module that breaks as it starts is told', async ({ page }) => {
    const seen = visits(page);
    await page.route('**/src/studio/loop.js', async (r) => {
      const body = await (await r.fetch()).text();
      await r.fulfill({ contentType: 'text/javascript', body: `${body}\nthrow new Error('on purpose');` });
    });
    await go(page);
    await expect(again(page)).toBeVisible();
    await expect(words(page)).toHaveText('The studio did not start.');
    await page.waitForTimeout(LOOP);
    expect(seen.n).toBe(2);
  });

  test('a link that somebody sent is still in the address after the second try', async ({ page }) => {
    await page.route('**/src/wheel.js', (r) => r.fulfill(NOTHING));
    await page.goto('./?renderer=webgl#b=b1.abc', { waitUntil: 'commit' });
    await expect(again(page)).toBeVisible();
    expect(new URL(page.url()).hash).toBe('#b=b1.abc');
  });
});

test('a start that hangs says so after ten seconds and can be tried again', async ({ studio, page }) => {
  // The first request is held for good; only the page that opens again gets its file.
  let held = true;
  const seen = visits(page);
  await page.route('**/src/wheel.js', (r) => (held ? undefined : r.continue()));
  // The page's own clock says when the button came, however slow the machine that asks.
  await page.addInitScript(() => {
    const look = () => {
      const button = document.querySelector('#splash button');
      if (button && !button.hidden) window.cameAt ??= performance.now();
      else if (button) window.wordsBefore = document.querySelector('#splash p').textContent;
      if (!window.cameAt) requestAnimationFrame(look);
    };
    look();
  });
  await go(page);
  await expect(again(page)).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => window.cameAt);
  expect(await page.evaluate(() => window.wordsBefore)).toMatch(LOADING);
  expect(await page.evaluate(() => window.cameAt)).toBeGreaterThan(9900);
  await expect(words(page)).toHaveText('The studio is taking longer than it should to load.');
  const box = await again(page).boundingBox();
  expect(box.height).toBeGreaterThanOrEqual(44);
  await page.keyboard.press('Tab');
  await expect(again(page)).toBeFocused();
  held = false;
  await page.keyboard.press('Enter');
  await studio.ready();
  expect(seen.n).toBe(2);
});

for (const [long, told] of [
  ['3 seconds', false],
  ['until after the message', true],
])
  test(`a start that takes ${long} shows the studio and leaves no message`, async ({ studio, page }) => {
    let seen;
    const message = new Promise((resolve) => (seen = resolve));
    await page.route('**/src/wheel.js', async (r) => {
      await (told ? message : new Promise((resolve) => setTimeout(resolve, 3000)));
      await r.continue();
    });
    await go(page);
    if (told) await expect(again(page)).toBeVisible({ timeout: 30_000 });
    seen();
    await studio.ready();
    await expect(page.locator('#splash')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Try Again' })).toHaveCount(0);
  });

test('without WebGL it says so and offers to try again', async ({ studio, page }) => {
  studio.allowErrors(/./);
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
      return /webgl/.test(kind) ? null : get.call(this, kind, ...rest);
    };
  });
  const seen = visits(page);
  await go(page);
  await expect(words(page)).toHaveText('3D could not start. Enable WebGL 2, then reload.');
  await expect(again(page)).toBeVisible();
  await page.waitForTimeout(LOOP);
  expect(seen.n).toBe(1);
});

// The renderer is up by then, so it is not what is wrong: a scene of another version fails like this on what it draws first.
for (const old of [false, true])
  test(`files that do not fit each other are not taken for a browser without WebGL${old ? ', in the page before this' : ''}`, async ({
    studio,
    page,
    baseURL,
  }) => {
    studio.allowErrors(/./);
    let pages = 0;
    if (old)
      await page.route(
        (url) => url.pathname === new URL(baseURL).pathname,
        (r) => {
          pages++;
          return r.fulfill({ contentType: 'text/html', path: 'e2e/fixtures/page-0.12.53.html' });
        },
      );
    await page.route('**/src/scene.js', async (r) => {
      const answer = await r.fetch(),
        body = await answer.text(),
        after = '    this.renderer.setPixelRatio(';
      expect(body).toContain(after);
      // Not kept under the tag of the real file: a server that is asked for that one again would call this one unchanged.
      const { etag, ...headers } = answer.headers();
      headers['cache-control'] = 'no-store';
      await r.fulfill({ response: answer, headers, body: body.replace(after, `    this.notThereYet();\n${after}`) });
    });
    await go(page);
    await expect(again(page)).toBeVisible();
    await expect(words(page)).toHaveText('The studio did not start.');
    expect(pages > 0).toBe(old);
    await page.unrouteAll();
    await again(page).click();
    await studio.ready();
  });
