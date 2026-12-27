// A graphics card that goes away. On WebGPU the studio has always opened again by itself; on WebGL 2 the screen used to go
// dark and stay so. The browser's own way of losing a context for a test is used, on the canvas a person looks at.
import { test, says, placeBrick, written } from './support/files.js';
import { expect } from './support/studio.js';

const lose = (page) =>
  page.evaluate(() => {
    window.beforeLoss = true;
    document.querySelector('#world').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext();
  });
const AS_IT_WAS = 'The graphics stopped for a moment, so the studio opened again. Your build is as it was.';
const BRICK = { id: 'a', part: 'b22', x: 0, y: 0, z: 0, r: 0, color: '#ef6454' };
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
  await says(studio, AS_IT_WAS);
  await placeBrick(studio, 6, 0);
});

// Nothing of a build can be saved here, in a tab that can still remember that it had a loss.
const noRoom = (page) =>
  page.addInitScript(() => {
    const { setItem } = Storage.prototype;
    Storage.prototype.setItem = function (key, value) {
      if (/project|kept|library/.test(key)) throw new DOMException('full', 'QuotaExceededError');
      return setItem.call(this, key, value);
    };
    Object.defineProperty(window, 'indexedDB', { value: undefined });
  });
const loseDevice = (page) =>
  page.evaluate(async () => {
    window.beforeLoss = true;
    const { world } = await import('./src/studio/stage.js');
    world.renderer.backend.device.destroy();
    // Three.js does not tell of a device that was destroyed on purpose.
    setTimeout(() => world.renderer.onDeviceLost({ api: 'WebGPU', message: 'for a test', reason: 'unknown' }), 50);
  });
const onWebGPU = async (studio) => {
  await studio.open({ renderer: null });
  test.skip((await studio.diag()).backend !== 'WebGPU', 'This machine has no WebGPU.');
};

test('a lost WebGPU device keeps the build and opens the studio again too', async ({ studio, page }) => {
  await onWebGPU(studio);
  await placeBrick(studio, 0, 0);
  const { project } = await studio.diag();
  await loseDevice(page);
  await isNew(page);
  await studio.ready();
  expect((await studio.diag()).project).toEqual(project);
  await says(studio, AS_IT_WAS);
});

for (const second of [false, true])
  test(`a WebGPU device lost ${second ? 'twice' : 'once'} with a build that nothing could save offers it first`, async ({
    studio,
    page,
  }) => {
    studio.allowErrors(/./);
    await noRoom(page);
    if (second) await page.addInitScript(() => sessionStorage.setItem('bricklab.webgpu-lost', '1'));
    await onWebGPU(studio);
    await placeBrick(studio, 0, 0);
    await loseDevice(page);
    const splash = page.locator('#splash'),
      save = splash.getByRole('button', { name: 'Download Project' }),
      again = splash.getByRole('button', { name: 'Try Again' });
    await expect(save).toBeVisible();
    const [file] = await Promise.all([page.waitForEvent('download'), save.click()]);
    expect(file.suggestedFilename()).toBe('untitled-build.bricklab');
    await page.waitForTimeout(2000);
    expect(await page.evaluate(() => window.beforeLoss)).toBe(true);
    await again.click();
    await again.click();
    await isNew(page);
    await studio.ready();
    // Lost twice, WebGPU is left, as it is for a build that is saved.
    expect((await studio.diag()).backend).toBe(second ? 'WebGL 2' : 'WebGPU');
    expect((await studio.diag()).pieces).toBe(0);
    expect((await written(studio)).join(' ')).not.toContain('as it was');
  });

test('an emptied build that could not be saved comes back, and nobody is told that it is as it was', async ({
  studio,
  page,
}) => {
  studio.allowErrors(/./);
  await studio.open();
  await placeBrick(studio, 0, 0);
  await studio.autosaved();
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('full', 'QuotaExceededError');
    };
    IDBDatabase.prototype.transaction = () => {
      throw new DOMException('gone', 'UnknownError');
    };
  });
  await studio.press('ControlOrMeta+z');
  await studio.until((d) => d.pieces === 0, 'the brick to go');
  await lose(page);
  await expect(page.locator('#splash p')).toHaveText('The graphics stopped. The studio is opening again.');
  await isNew(page);
  await studio.ready();
  expect((await studio.diag()).pieces).toBe(1);
  await says(studio, /opened again\. Look over your build/);
  expect((await written(studio)).join(' ')).not.toContain('as it was');
});

// The library alone has the build and answers after most of its two seconds, and the screen goes before that.
for (const mirror of ['gone', 'refused'])
  test(`a screen that goes before the library has answered writes no empty build, with the copy here ${mirror}`, async ({
    studio,
    page,
  }) => {
    studio.allowErrors(/./);
    await studio.open();
    await placeBrick(studio, 0, 0);
    await expect.poll(async () => (await studio.diag()).library.saves).toBeGreaterThan(0);
    const { project } = await studio.diag();
    await page.goto('about:blank');
    await page.addInitScript((mirror) => {
      if (location.protocol === 'about:') return;
      if (sessionStorage.getItem('second')) return;
      sessionStorage.setItem('second', '1');
      window.beforeLoss = true;
      if (mirror === 'gone') localStorage.removeItem('bricklab.project.v1');
      else localStorage.setItem('bricklab.project.v1', '{"format":"bricklab","version":99,"bricks":[');
      const { setItem } = Storage.prototype;
      Storage.prototype.setItem = function (key, value) {
        if (key === 'bricklab.project.v1' && !/"part"/.test(value)) sessionStorage.setItem('emptied', value);
        return setItem.call(this, key, value);
      };
      const { open } = IDBFactory.prototype;
      IDBFactory.prototype.open = function (...args) {
        const request = open.apply(this, args),
          { addEventListener } = request;
        const later = (fn) => (event) => setTimeout(() => fn.call(request, event), 1600);
        request.addEventListener = (type, fn, ...rest) =>
          addEventListener.call(request, type, type === 'success' ? later(fn) : fn, ...rest);
        let heard = null;
        Object.defineProperty(request, 'onsuccess', {
          get: () => heard,
          set: (fn) => addEventListener.call(request, 'success', (heard = later(fn))),
        });
        return request;
      };
      const { getContext } = HTMLCanvasElement.prototype;
      HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
        const context = getContext.call(this, kind, ...rest);
        if (kind === 'webgl2' && this.id === 'world' && !window.gone) {
          window.gone = true;
          setTimeout(() => context.getExtension('WEBGL_lose_context').loseContext(), 300);
        }
        return context;
      };
    }, mirror);
    await page.goto('./?renderer=webgl', { waitUntil: 'commit' });
    await isNew(page);
    await studio.ready();
    expect(await page.evaluate(() => sessionStorage.getItem('emptied'))).toBeNull();
    expect((await studio.diag()).project.bricks).toEqual(project.bricks);
  });

for (const what of ['the palette', 'a field'])
  test(`the words lie over ${what} that was open, and it is closed`, async ({ studio, page }) => {
    await studio.open({ project: { format: 'bricklab', version: 1, name: 'One', bricks: [BRICK] } });
    if (what === 'a field') {
      await studio.press('w');
      await studio.press('ControlOrMeta+a');
      await studio.click('field:x');
      await page.keyboard.type('5');
    } else await studio.press('ControlOrMeta+k');
    await lose(page);
    await expect(page.locator('#splash p')).toContainText('graphics');
    await expect(page.locator('dialog[open], input.bl-inline')).toHaveCount(0, { timeout: 1000 });
    expect(await page.evaluate(() => window.beforeLoss)).toBe(true);
    const middle = await page.evaluate(() => {
      const { x, y, width, height } = document.querySelector('#splash p').getBoundingClientRect();
      return !!document.elementFromPoint(x + width / 2, y + height / 2)?.closest('#splash');
    });
    expect(middle).toBe(true);
    await isNew(page);
    await studio.ready();
    expect((await studio.diag()).project.bricks).toEqual([BRICK]);
  });

for (const [width, height] of [
  [568, 264],
  [320, 568],
])
  test(`both buttons are whole and a fingertip high on ${width} by ${height}`, async ({ studio, page }) => {
    studio.allowErrors(/./);
    await noRoom(page);
    await studio.open();
    await placeBrick(studio, 0, 0);
    await page.setViewportSize({ width, height });
    await lose(page);
    const splash = page.locator('#splash');
    await expect(splash.getByRole('button', { name: 'Download Project' })).toBeVisible();
    for (const words of [/Download it before/, /once more/]) {
      await expect(splash.locator('p')).toContainText(words);
      const boxes = [];
      for (const part of [...(await splash.getByRole('button').all()), splash.locator('p')])
        boxes.push(await part.boundingBox());
      for (const box of boxes) {
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.y).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(width);
        expect(box.y + box.height).toBeLessThanOrEqual(height);
      }
      for (const box of boxes.slice(0, 2)) expect(box.height).toBeGreaterThanOrEqual(44);
      if (String(words).includes('Download')) await splash.getByRole('button', { name: 'Try Again' }).click();
    }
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
