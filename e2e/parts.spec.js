// The parts that came with file version 3, on screen: a build round each family (LATER in tests/fixtures/index.js) in the
// studio, held to its picture, and seen from four sides on both renderers. That each part can be taken from its tab and
// placed is in build.spec.js, and that it is picked by its own shape in pick.spec.js.
import { openOn } from './support/pick.js';
import { test, expect, labels, picture, letMessageGo, messageUp, stopClock } from './support/visual.js';
import { LATER, dataOf } from '../tests/fixtures/index.js';

// The middle of the window, clear of the panels, the bars and the toolbar.
const STAGE = { x: 290, y: 130, width: 850, height: 560 };
// Bit for bit on a Mac, and one level and a few pixels on CI's machines: see MATCH in support/visual.js.
const MATCH = process.platform === 'darwin' ? { threshold: 0 } : { threshold: 0.004, maxDiffPixels: 40 };
const WELCOME = 'Welcome back. Your build is right here.';

// Opens a family's build and takes the camera close to it, with nothing over the stage.
async function lookAt(studio, file, renderer) {
  const data = dataOf(file);
  await openOn(studio, renderer, { project: data });
  expect((await studio.diag()).project).toEqual(data);
  await studio.page.mouse.move(720, 420);
  for (let i = 0; i < 3; i++) {
    await studio.page.mouse.wheel(0, -240);
    await studio.frames();
  }
  await messageUp(studio, WELCOME);
  await letMessageGo(studio, WELCOME);
  await still(studio);
}
async function still(studio) {
  await studio.pointerAway();
  await studio.settled();
  await studio.frames(10);
  expect((await labels(studio)).join(' ')).not.toContain(WELCOME);
}
// A quarter turn round the build. A drag as long as the window is high is a whole turn.
async function quarter(studio) {
  await studio.drag({ x: 500, y: 640 }, { x: 500 + studio.viewport().height / 4, y: 640 }, { button: 'right' });
  await still(studio);
}

for (const { file } of LATER) {
  const family = file.split('-')[0];

  test(`the build of ${family} matches its picture`, async ({ studio }) => {
    await stopClock(studio);
    await lookAt(studio, file, 'webgl');
    await expect(studio.page).toHaveScreenshot(`${family}.png`, { ...MATCH, maxDiffPixelRatio: 0, clip: STAGE });
  });

  test(`${family} look the same from four sides on WebGPU as on WebGL`, async ({ studio }) => {
    test.slow();
    await stopClock(studio);
    const seen = {};
    for (const renderer of ['webgpu', 'webgl']) {
      await lookAt(studio, file, renderer);
      seen[renderer] = [];
      for (let side = 0; side < 4; side++) {
        if (side) await quarter(studio);
        seen[renderer].push(await picture(studio));
      }
    }
    for (const [side, one] of seen.webgpu.entries()) {
      const other = seen.webgl[side];
      let off = 0;
      for (let y = STAGE.y; y < STAGE.y + STAGE.height; y++)
        for (let x = STAGE.x; x < STAGE.x + STAGE.width; x++) {
          const is = other.at(x, y);
          if (one.at(x, y).some((level, channel) => Math.abs(level - is[channel]) > 24)) off++;
        }
      expect(off / (STAGE.width * STAGE.height), `how much differs from side ${side}`).toBeLessThan(0.01);
    }
  });
}
