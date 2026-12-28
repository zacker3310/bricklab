// What the graphics card keeps of the words in the interface, while a row is built with the keys.
import { test, expect } from './support/studio.js';
import { openOn } from './support/pick.js';

const kept = (page) =>
  page.evaluate(async () => {
    const { world } = await import('./src/studio/stage.js'),
      { texture, material } = world.ui.cache,
      words = [...texture.keys()].filter((key) => key.startsWith('text|'));
    return {
      words: words.length,
      placed: words.filter((key) => /\|Placed /.test(key)).length,
      decals: [...material.keys()].filter((key) => key.startsWith('decal')).length - texture.size,
      card: world.renderer.info.memory.textures - texture.size,
    };
  });
for (const renderer of ['webgl', 'webgpu'])
  test(`the words of pieces placed long ago are let go on ${renderer}`, async ({ studio, page }) => {
    await openOn(studio, renderer);
    // The first piece brings the textures of the build with it.
    for (const key of ['Enter', 'Enter', 'ArrowRight', 'ArrowDown']) await studio.press(key);
    const before = await kept(page);
    for (let i = 0; i < 3; i++) {
      for (let n = 0; n < 6; n++) await studio.press('Enter');
      await studio.press('ArrowDown');
    }
    const placed = await studio.until((d) => d.pieces >= 16, 'the pieces');
    expect(placed.pieces).toBeGreaterThan(15);
    // Every one of these redraws the interface.
    for (let i = 0; i < 70; i++) await studio.press(i % 2 ? 'ArrowLeft' : 'ArrowRight');
    const after = await kept(page);
    expect(after.placed).toBeLessThanOrEqual(1);
    expect(after.words).toBeLessThan(before.words + 12);
    expect(after.decals).toBe(0);
    // Nothing of them is left on the card. The picture for My Builds, which is taken meanwhile, has three textures of its own.
    expect(after.card).toBeLessThanOrEqual(before.card + 3);
  });
