// The interface through many sizes of the window. Its tiles are as wide as the window makes them, so each size needs some
// of its own, and those of the sizes before have to go: they used to stay for as long as the page was open.
import { test, expect, COLOR } from './support/studio.js';
import { openOn } from './support/pick.js';
import { build, piece } from './support/phone.js';

const ONE = build('One', [piece('a', 'b24', 0, 0, 0, COLOR.coral)]);
// What the interface has in its scene and of shapes, and what the renderer keeps ready to draw or has on the card.
const kept = (page) =>
  page.evaluate(async () => {
    const { world } = await import('./src/studio/stage.js');
    return {
      meshes: world.ui.scene.children.length,
      shapes: world.ui.cache.geometry.size,
      drawn: world.renderer._objects._renderObjects.size,
      card: world.renderer.info.memory.geometries,
      // What WebGL notes of the buffers of all it ever drew. WebGPU has no such notes.
      notes: Object.keys(world.renderer.backend.vaoCache ?? {}).length,
    };
  });

for (const renderer of ['webgl', 'webgpu'])
  test(`the interface lets go of what earlier sizes of the window needed: ${renderer}`, async ({ studio, page }) => {
    await openOn(studio, renderer, { project: ONE });
    const start = await kept(page);
    // No size comes twice, in either direction.
    for (let i = 1; i <= 180; i++) {
      await page.setViewportSize({ width: 1440 - i, height: 900 - i });
      await studio.frames(1);
    }
    // A tile stays for 60 redraws, and at a new size no more than a handful are new.
    const { meshes, shapes, drawn, card, notes } = await kept(page);
    expect(meshes, 'meshes').toBeLessThan(start.meshes * 5);
    expect(drawn, 'what the renderer keeps ready to draw').toBeLessThan(start.drawn * 5);
    expect(shapes, 'shapes').toBeLessThan(300);
    expect(card, 'shapes on the card').toBeLessThan(start.card + 300);
    expect(notes, 'notes of buffers').toBeLessThan(start.notes + 600);
    // Every control is still there to be seen and pressed.
    await page.setViewportSize({ width: 1440, height: 900 });
    await studio.settled();
    await studio.click('tool:select');
    expect((await studio.diag()).tool).toBe('select');
  });
