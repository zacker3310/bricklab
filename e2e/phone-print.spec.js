// Pictures at print size under a finger: the options in the Export dialog on every size of phone, upright and on its side,
// and the picture that comes of them. The contract is .buildloop/spec/cad-44.md.
import { expect, says } from './support/files.js';
import { test, menu, offScreen, smallTargets } from './support/phone.js';
import { KIT, choose, scene, shoot } from './support/print.js';
import { still } from './support/render.js';

const SHOTS = process.env.PRINT_SHOTS;
const tap = (studio) => (id) => studio.tap(id);

for (const [width, height] of [
  [390, 844],
  [320, 568],
])
  test(`every option can be hit on ${width} by ${height}, in this layout`, async ({ studio, page }, info) => {
    const size = info.project.name === 'phone-landscape' ? { width: height, height: width } : { width, height };
    await page.setViewportSize(size);
    await studio.open({ project: KIT });
    await menu(studio, 'export');
    const d = await studio.until((now) => now.modal === 'export', 'the Export dialog');
    expect(smallTargets(d.zones)).toEqual([]);
    expect(offScreen(d.zones, size)).toEqual([]);
    await studio.tap('png:2');
    await says(studio, new RegExp(`^${size.width * 2} × ${size.height * 2} pixels`));
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/export-${size.width}x${size.height}.png` });
    const { width: w, height: h } = await shoot(studio, () => studio.tap('photo'));
    expect([w, h]).toEqual([size.width * 2, size.height * 2]);
  });

test.describe('on a screen of pixel ratio 3', () => {
  test.use({ deviceScaleFactor: 3 });
  test('a picture of the largest size comes, and the studio is as it was', async ({ studio, page }) => {
    await studio.open({ project: KIT });
    await menu(studio, 'export');
    const d = await studio.until((now) => now.modal === 'export', 'the Export dialog'),
      largest = d.zones.filter((z) => z.id.startsWith('png:') && !z.disabled && z.id !== 'png:clear').at(-1).id;
    await choose(studio, [largest], tap(studio));
    await studio.tap('close');
    await still(studio);
    const before = await scene(page),
      { width, height } = await shoot(studio, () => menu(studio, 'photo')),
      times = +largest.slice(4);
    expect([width, height]).toEqual([before.canvas[0] * times, before.canvas[1] * times]);
    expect(await scene(page)).toEqual(before);
  });
});
