// The pictures of the pieces are whole: nothing of a piece is sunk in the tile it stands on.
import { expect } from './support/studio.js';
import { test } from './support/panels.js';

// Enough points to a stud to tell a cut corner from the slope of the board.
test.use({ deviceScaleFactor: 3 });

for (const renderer of ['webgl', 'webgpu'])
  test(`the leaf of a door is a straight board in its tile, on ${renderer}`, async ({ studio, page }) => {
    await studio.open({ renderer });
    await studio.click('category:Walls');
    const box = await studio.zone('part:dl46');
    await studio.pointerAway();
    await studio.frames(5);
    const clip = { x: box.x, y: box.y, width: box.w, height: box.h * 0.75 },
      shot = await page.screenshot({ clip });
    // How high the board is at each column where there is some of it.
    const columns = await page.evaluate(async (data) => {
      const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob()),
        c = new OffscreenCanvas(image.width, image.height).getContext('2d');
      c.drawImage(image, 0, 0);
      const { data: px, width, height } = c.getImageData(0, 0, image.width, image.height);
      return Array.from({ length: width }, (_, x) => {
        let n = 0;
        for (let y = 0; y < height; y++) {
          const i = 4 * (y * width + x);
          if (px[i] > 120 && px[i] - px[i + 2] > 70) n++;
        }
        return n;
      }).filter(Boolean);
    }, shot.toString('base64'));
    const inner = columns.slice(4, -12);
    expect(inner.length).toBeGreaterThan(5);
    expect(Math.min(...inner) / Math.max(...inner), inner.join(' ')).toBeGreaterThan(0.95);
  });
