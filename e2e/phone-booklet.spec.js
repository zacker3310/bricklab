// The booklet on a phone and a tablet: from the Steps strip to the Print button that ends it. Whether a real phone then
// prints is not known here: this goes up to the call for it.
import { expect } from './support/studio.js';
import { test, SCREENS, menu, shortScreens, turnTo } from './support/phone.js';
import { progress } from './support/panels.js';
import { stair } from './support/steps.js';

test('Print in the Steps strip makes a booklet that ends on a Print button, on every screen', async ({
  studio,
  page,
}) => {
  test.slow();
  await page.addInitScript(() => {
    if (window.top === window) window.asked = 0;
    window.print = () => window.top.asked++;
  });
  await studio.open({ project: stair() });
  await menu(studio, 'steps:open');
  await studio.until((d) => d.steps, 'Steps to open');
  let asked = 0;
  for (const size of [null, ...SCREENS, ...shortScreens(studio)]) {
    if (size) await turnTo(studio, size);
    const at = size?.join(' by ') ?? 'this phone',
      zone = (await studio.diag()).zones.find(({ id }) => id === 'steps:print');
    expect(Math.min(zone.w, zone.h), `Print at ${at}`).toBeGreaterThanOrEqual(44);
    // The first picture is let through and the others wait.
    await page.evaluate(async () => {
      // Where Cancel is in every frame, from the first one.
      window.places = new Set();
      window.watching = true;
      const look = () => {
        const button = [...document.querySelectorAll('.bl-progress button')].find((b) => b.textContent === 'Cancel');
        if (button) {
          const { x, y, width, height } = button.getBoundingClientRect();
          window.places.add([x, y, width, height].join());
        }
        if (window.watching) requestAnimationFrame(look);
      };
      look();
      const { world } = await import('./src/studio/stage.js'),
        { topDown } = Object.getPrototypeOf(world);
      let n = 0;
      window.letThrough = 1;
      world.topDown = async function (...args) {
        const mine = ++n;
        while (window.letThrough < mine) await new Promise((resolve) => setTimeout(resolve, 5));
        return topDown.apply(this, args);
      };
    });
    await studio.tap('steps:print');
    // While it is drawn too, with a picture in the dialog.
    await expect(progress(page).locator('img')).toBeVisible();
    const cancel = await progress(page).getByRole('button', { name: 'Cancel' }).boundingBox();
    expect(cancel.y + cancel.height, `Cancel while it is drawn at ${at}`).toBeLessThanOrEqual(
      page.viewportSize().height - 4,
    );
    await page.evaluate(() => (window.letThrough = 1000));
    const go = progress(page).getByRole('button', { name: 'Print' });
    await expect(go).toBeVisible();
    await studio.frames(2);
    const places = await page.evaluate(() => {
      window.watching = false;
      return [...window.places];
    });
    expect(places, `the places of Cancel at ${at}`).toHaveLength(1);
    const { width, height } = page.viewportSize();
    for (const name of ['Cancel', 'Print']) {
      const box = await progress(page).getByRole('button', { name }).boundingBox();
      expect(Math.min(box.width, box.height), `${name} at ${at}`).toBeGreaterThanOrEqual(44);
      expect(
        box.x >= 0 && box.y >= 0 && box.x + box.width <= width && box.y + box.height <= height,
        `${name} at ${at}`,
      ).toBe(true);
    }
    await go.tap();
    await expect(progress(page)).toHaveCount(0);
    expect(await page.evaluate(() => window.asked), at).toBe(++asked);
  }
});
