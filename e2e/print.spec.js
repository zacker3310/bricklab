// Pictures of the build at print size: the sizes in the Export dialog, that the tiles of a large one join, that a picture
// shows what the dialog says, and that the studio is as it was afterwards, however it ended. The contract is
// .buildloop/spec/cad-44.md. The sizes themselves are held to in tests/print-size.test.js, and the dialog's layout in
// tests/export-dialog.test.js.
import { test, expect, says, copyInHand, fillDeviceStorage, written } from './support/files.js';
import { BOTH, KIT, apart, build, choose, piece, scene, shoot } from './support/print.js';
import { COLOR } from './support/studio.js';
import { run as command } from './support/steps.js';
import { quiet } from './support/render.js';

const prefs = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('bricklab.view.v1')));
const skipWithout = async (studio, renderer) =>
  test.skip(renderer === 'webgpu' && (await studio.diag()).backend !== 'WebGPU', 'This machine has no WebGPU.');
const isCoral = ([r, g, b]) => r > g + 50 && r > b + 50;

test('twice the size is twice the pixels each way, says so, and is kept for the next visit', async ({
  studio,
  page,
}) => {
  await studio.open({ project: KIT });
  expect(await prefs(page), 'nothing is written before a choice').toBeNull();
  await choose(studio, ['png:2']);
  await says(studio, '2880 × 1800 pixels, your view as it is now.');
  expect(await prefs(page)).toEqual({ light: 'workshop', png: 2 });
  const large = await shoot(studio);
  expect(large.name).toBe('print.png');
  expect([large.width, large.height]).toEqual([2880, 1800]);
  await says(studio, 'Snapshot downloaded: 2880 × 1800');
  expect((await studio.diag()).modal).toBeNull();

  await studio.reload();
  expect((await studio.diag()).view.png).toBe(2);
  // Without the dialog, from the top bar.
  expect((await shoot(studio)).width).toBe(2880);
  await choose(studio, ['png:1']);
  expect(await prefs(page)).toEqual({ light: 'workshop' });
  const small = await shoot(studio);
  expect([small.width, small.height]).toEqual([1440, 900]);
  await says(studio, 'Snapshot downloaded');
});

for (const [renderer, name] of BOTH)
  for (const flat of [false, true])
    test(`its tiles join: it is the picture of a window twice as large, in the ${flat ? 'flat' : 'usual'} camera, on ${name}`, async ({
      studio,
      page,
    }) => {
      await page.setViewportSize({ width: 800, height: 600 });
      await studio.open({ project: KIT, renderer });
      await skipWithout(studio, renderer);
      if (flat) await studio.press('o');
      await choose(studio, ['png:2']);
      await quiet(studio);
      const tiled = await shoot(studio);
      await choose(studio, ['png:1']);
      await studio.press('Escape');
      await page.setViewportSize({ width: 1600, height: 1200 });
      await quiet(studio);
      const whole = await shoot(studio),
        { most, off, at } = apart(tiled, whole),
        seam = at.filter(([x, y]) => [799, 800].includes(x) || [599, 600].includes(y));
      // A few on the edges of pieces fall the other way, because the numbers are rounded in another place.
      expect(off, `pixels that differ, by ${most} at most`).toBeLessThan(1600 * 1200 * 0.0005);
      // A tile that is one pixel off has hundreds at its side.
      expect(seam.length, 'of those, at the seams').toBeLessThan(56);
    });

for (const [renderer, name] of BOTH)
  for (const ratio of [1, 2, 3])
    test.describe(`on a screen of pixel ratio ${ratio}`, () => {
      // Small, and one camera at a time, because a machine that draws in software takes minutes over more.
      test.use({ deviceScaleFactor: ratio, viewport: { width: 1000, height: 620 } });
      for (const flat of [false, true])
        test(`the studio is exactly as it was after a picture, in the ${flat ? 'flat' : 'usual'} camera, on ${name}`, async ({
          studio,
          page,
        }) => {
          await studio.open({ project: KIT, renderer });
          await skipWithout(studio, renderer);
          await studio.click('tool:transform');
          await studio.clickWorld(-6, 6, -1);
          await studio.until((d) => d.sel.length === 1, 'a brick to be selected');
          if (flat) await studio.press('o');
          // Below the messages.
          const seen = () => page.screenshot({ clip: { x: 0, y: 200, width: 1000, height: 420 } });
          // One of the size of the view is drawn without tiles, whatever the screen.
          for (const size of ratio === 1 ? ['png:1', 'png:2'] : ['png:2']) {
            await choose(studio, [size]);
            await studio.press('Escape');
            await studio.pointerAway();
            await quiet(studio);
            const before = await scene(page),
              screen = await seen(),
              { width } = await shoot(studio, () => command(studio, 'png'));
            expect(width).toBe(before.canvas[0] * +size.slice(-1));
            expect(await scene(page), size).toEqual(before);
            await studio.pointerAway();
            await quiet(studio);
            expect((await seen()).equals(screen), `the screen, ${size}`).toBe(true);
          }
        });
    });

test('hidden pieces, X-ray and a step are in the picture only as the dialog says', async ({ studio, page }) => {
  await studio.open({ project: KIT });
  const plain = await shoot(studio);
  await studio.click('tool:transform');
  const top = await studio.screen(-6, 6, -1);
  await studio.clickWorld(-6, 6, -1);
  await studio.until((d) => d.sel.length === 1, 'the azure brick');
  await command(studio, 'Hide Selection');
  await choose(studio, []);
  await says(studio, '1440 × 900 pixels, your view as it is now. 1 hidden piece is left out.');
  const without = await shoot(studio);
  await says(studio, 'Snapshot downloaded: 1 piece hidden');
  const colour = (image) => image.at(Math.round(top.x), Math.round(top.y) + 4);
  expect(colour(without)).not.toEqual(colour(plain));
  await command(studio, 'Show All Pieces');
  await command(studio, 'Clear Selection');
  await studio.click('tool:build');
  await studio.press('x');
  await choose(studio, []);
  await says(studio, '1440 × 900 pixels, your view as it is now. X-ray is on.');
  const seen = await shoot(studio);
  await says(studio, 'Snapshot downloaded: X-ray on');
  expect(colour(seen)).not.toEqual(colour(plain));
  await studio.press('x');

  await studio.click('steps:open');
  const before = await scene(page);
  await command(studio, 'png');
  await says(studio, /^Snapshot downloaded: step 1 of \d+$/);
  expect(await scene(page)).toEqual(before);
  await studio.press('Escape');
  // And everything back: the same picture as the first, byte for byte.
  await studio.pointerAway();
  expect((await shoot(studio)).bytes.equals(plain.bytes)).toBe(true);
});

test('a piece in hand is in the picture where it was, and stays in hand', async ({ studio, page }) => {
  await studio.open({ project: build([piece('a', 'b24', 0, 0, 0, COLOR.coral)]) });
  const plain = await shoot(studio);
  await studio.click('tool:select');
  await studio.clickWorld(2, 3, 1);
  await studio.clickSlot('move');
  await studio.until((d) => d.carry?.mode === 'move', 'the brick to be in hand');
  await studio.hoverWorld(8, 0, 8);
  const before = await scene(page),
    held = await shoot(studio, () => command(studio, 'png'));
  expect(apart(held, plain)).toMatchObject({ most: 0, off: 0 });
  const { hidden, hand } = await scene(page);
  expect({ hidden, hand }).toEqual({ hidden: before.hidden, hand: before.hand });
  expect((await studio.diag()).carry).toEqual({ mode: 'move' });
});

test('in the middle of a drag the picture has the build as it is kept, and the drag goes on', async ({
  studio,
  page,
}) => {
  await studio.open({ project: build([piece('a', 'b24', 0, 0, 0, COLOR.coral)]) });
  const plain = await shoot(studio);
  await studio.click('tool:transform');
  await studio.clickWorld(2, 3, 1);
  const { gizmo } = await studio.until((d) => d.gizmo.length === 5, 'the arrows'),
    [from, to] = gizmo.find((h) => h.id === 'x').points,
    at = { x: from.x + (to.x - from.x) * 0.7, y: from.y + (to.y - from.y) * 0.7 };
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await page.mouse.move(at.x + (to.x - from.x) * 2, at.y + (to.y - from.y) * 2, { steps: 6 });
  await studio.frames();
  const before = await scene(page);
  expect(before.hidden[2], 'pieces that are being dragged').toHaveLength(1);
  // Asked for without the palette: a dialog that comes in front of a drag ends it (true-edits.spec.js).
  const held = await shoot(studio, () =>
    page.evaluate(async () => (await import('./src/studio/actions.js')).action('photo')),
  );
  expect(apart(held, plain)).toMatchObject({ most: 0, off: 0 });
  await page.mouse.up();
  const { x } = (await studio.until((d) => d.history.undo === 1, 'the drag to end')).project.bricks[0];
  expect(x).toBeGreaterThan(0);
});

test('the turntable stops for it, and the picture is of the view it stopped at', async ({ studio, page }) => {
  await studio.open({ project: KIT });
  await studio.click('view');
  await studio.click('turntable');
  await studio.frames(20);
  const shot = await shoot(studio, () => command(studio, 'png'));
  expect(shot.width).toBe(1440);
  expect((await studio.diag()).view.turntable).toBe(false);
  await studio.settled();
  await studio.pointerAway();
  expect(apart(await shoot(studio), shot).off).toBeLessThan(1440 * 900 * 0.2);
  expect((await scene(page)).controls[2]).toBe(false);
});

for (const [renderer, name] of BOTH)
  test(`the screen shows the studio, and no tile of the picture, as soon as it is drawn, on ${name}`, async ({
    studio,
    page,
  }) => {
    await studio.open({ project: KIT, renderer });
    test.skip(renderer === 'webgpu' && (await studio.diag()).backend !== 'WebGPU', 'This machine has no WebGPU.');
    await choose(studio, ['png:2', 'png:clear']);
    // The file is made in the task the tiles were drawn in, before the browser shows anything of it.
    await page.evaluate(() => {
      const { toBlob } = HTMLCanvasElement.prototype;
      HTMLCanvasElement.prototype.toBlob = function (...args) {
        // The pictures for My builds come this way as well.
        if (this.width !== 2880) return toBlob.apply(this, args);
        const small = Object.assign(document.createElement('canvas'), { width: 144, height: 90 }),
          paper = small.getContext('2d');
        paper.drawImage(document.querySelector('#world'), 0, 0, 144, 90);
        const { data } = paper.getImageData(0, 0, 144, 90);
        window.shown = data.filter((v, i) => i % 4 === 3 && v < 255).length;
        // The light bar of the tools, right of the last one, which is drawn with the studio only.
        window.lit = [...paper.getImageData(94, 82, 1, 1).data].slice(0, 3);
        toBlob.apply(this, args);
      };
    });
    await shoot(studio);
    expect(await page.evaluate(() => window.shown)).toBe(0);
    const lit = await page.evaluate(() => window.lit);
    expect(Math.min(...lit), 'the interface is there').toBeGreaterThan(200);
  });

test('a second press while one is being made makes no second one', async ({ studio, page }) => {
  await studio.open({ project: KIT });
  await choose(studio, ['png:2']);
  await studio.press('Escape');
  const files = [];
  page.on('download', (file) => files.push(file.suggestedFilename()));
  await studio.clickInTurn('photo', 'photo');
  await says(studio, 'The last picture is still being made');
  await says(studio, 'Snapshot downloaded: 2880 × 1800');
  expect(files).toHaveLength(1);
  // And after it there can be another.
  await shoot(studio);
  await expect.poll(() => files.length).toBe(2);
});

for (const [renderer, name] of BOTH)
  test(`a graphics card that goes between two tiles gives no picture and says so, on ${name}`, async ({
    studio,
    page,
  }) => {
    studio.allowErrors(/Device Lost|context/i);
    await studio.open({ project: KIT, renderer });
    await skipWithout(studio, renderer);
    await choose(studio, ['png:2']);
    await studio.press('Escape');
    const before = await scene(page);
    await page.evaluate(async () => {
      const { world } = await import('./src/studio/stage.js'),
        { backend } = world.renderer,
        { drawBuild } = world;
      let tiles = 0;
      world.drawBuild = function () {
        drawBuild.call(this);
        if (++tiles !== 2) return;
        delete world.drawBuild;
        if (backend.gl) backend.gl.getExtension('WEBGL_lose_context').loseContext();
        else backend.device.destroy();
      };
    });
    const files = [];
    page.on('download', (file) => files.push(file));
    await studio.click('photo');
    await says(studio, 'Image export failed. Please try again.');
    expect(files).toHaveLength(0);
    expect(await scene(page)).toEqual(before);
    // The build can still be changed and kept.
    await studio.press('ControlOrMeta+a');
    const { modal, pieces } = await studio.diag();
    expect([modal, pieces]).toEqual([null, 6]);
  });

test('a browser that gives no canvas of that size, or no file, leaves a message and the studio as it was', async ({
  studio,
  page,
}) => {
  await studio.open({ project: KIT });
  await choose(studio, ['png:2']);
  await studio.press('Escape');
  const before = await scene(page);
  for (const what of ['no context', 'nothing is drawn on it', 'no file']) {
    await page.evaluate((what) => {
      const own = HTMLCanvasElement.prototype,
        { getContext, toBlob } = own,
        large = (canvas) => canvas.width === 2880;
      own.getContext = function (...args) {
        if (large(this) && what === 'no context') return null;
        const context = getContext.apply(this, args);
        // As Safari does with one past its limit: it takes every call, and stays empty.
        if (large(this) && what.startsWith('nothing')) context.fillRect = context.drawImage = () => {};
        return context;
      };
      own.toBlob = function (done, ...rest) {
        if (large(this) && what === 'no file') done(null);
        else toBlob.call(this, done, ...rest);
      };
      window.e2eMend = () => Object.assign(own, { getContext, toBlob });
      window.e2eWritten.length = 0;
    }, what);
    await studio.click('photo');
    await expect
      .poll(async () => (await page.evaluate(async () => (await import('./src/studio/stage.js')).state.toast)) ?? '', {
        message: what,
      })
      .toBe('Image export failed. Please try again.');
    expect(await scene(page), what).toEqual(before);
    await page.evaluate(() => window.e2eMend());
    expect((await shoot(studio)).width, `after ${what}`).toBe(2880);
  }
});

test('on a device that is full, and with no network, the size lasts for the visit and pictures are taken', async ({
  studio,
  page,
  context,
}) => {
  await fillDeviceStorage(page);
  await studio.open();
  await context.setOffline(true);
  await choose(studio, ['png:2']);
  expect((await shoot(studio)).width).toBe(2880);
  expect((await shoot(studio)).width).toBe(2880);
  await context.setOffline(false);
});

test('a snapshot straight after an edit has the edit in it, with its shadow', async ({ studio, page }) => {
  await studio.open({ project: KIT });
  // In one task: the edit, and the picture before any frame of the screen.
  const coming = page.waitForEvent('download');
  await page.evaluate(async () => {
    const { model } = await import('./src/studio/stage.js'),
      { photo } = await import('./src/studio/files.js');
    await new Promise(requestAnimationFrame);
    model.add({ part: 'b24', x: -6, y: 0, z: 8, r: 0, color: '#ef6454' });
    photo();
  });
  const { readFile } = await import('node:fs/promises'),
    { decodePng } = await import('./support/files.js'),
    straight = decodePng(await readFile(await (await coming).path()));
  await quiet(studio);
  const later = await shoot(studio);
  expect(apart(straight, later)).toMatchObject({ most: 0, off: 0 });
});

test('the palette opens the options, and the keyboard does the rest', async ({ studio, page }) => {
  await studio.open({ project: KIT });
  await command(studio, 'Export Options');
  await studio.until((d) => d.modal === 'export', 'the Export dialog');
  for (let i = 0; i < 12 && (await studio.diag()).focus !== 'png:2'; i++) await page.keyboard.press('Tab');
  expect((await studio.diag()).focus).toBe('png:2');
  await page.keyboard.press('Enter');
  const after = await studio.until((d) => d.view.png === 2, 'the size');
  expect(after.focus).toBe('png:2');
  for (let i = 0; i < 12 && (await studio.diag()).focus !== 'photo'; i++) await page.keyboard.press('Shift+Tab');
  expect((await shoot(studio, () => page.keyboard.press('Enter'))).width).toBe(2880);
});

test('a copy in hand is not in the picture, nor is anything else that is laid over the build', async ({ studio }) => {
  await studio.open();
  await copyInHand(studio);
  await studio.hoverWorld(8, 0, 8);
  const held = await shoot(studio, () => command(studio, 'png'));
  await studio.press('Escape');
  await studio.pointerAway();
  const plain = await shoot(studio);
  expect(apart(held, plain)).toMatchObject({ most: 0, off: 0 });
  expect((await written(studio)).join()).toContain('Snapshot downloaded');
  expect(isCoral(plain.at(5, 5))).toBe(false);
});
