// What the tests of the shadow map need on top of the driver. The sun's map is kept from frame to frame and drawn again
// only when something that casts a shadow changed. These count how often it is drawn, and hold every frame the studio
// draws to the same frame with the map drawn afresh, which is how the studio did it before.
import { expect } from './studio.js';

// Counts the drawings of the sun's map from here on. The renderer draws it with a call of its own render(), from the
// camera of the sun's shadow. The interface has a sun too, which is not counted.
export function countMaps(studio) {
  return studio.page.evaluate(async () => {
    const { world } = await import('./src/studio/stage.js'),
      sun = world.scene.children.find((o) => o.isDirectionalLight && o.castShadow),
      { render } = world.renderer;
    window.e2eMaps = 0;
    world.renderer.render = function (scene, camera) {
      if (camera === sun.shadow.camera) window.e2eMaps++;
      return render.apply(this, arguments);
    };
  });
}
// How often it was drawn since the last call, and how many frames the studio drew.
export function takeMaps(studio) {
  return studio.page.evaluate(async () => {
    const { world } = await import('./src/studio/stage.js'),
      frames = world.frames - (window.e2eFramesBefore ?? 0),
      maps = window.e2eMaps;
    window.e2eMaps = 0;
    window.e2eFramesBefore = world.frames;
    return { maps, frames };
  });
}

// From here on every frame the studio draws is read off the canvas, drawn once more with the map forced, and compared,
// all before the browser goes on. The renderer draws the map at most once in one of its frames, so it is told that the
// next one has begun. A frame that is wrong is found in the first drawing that shows it, so it does no harm that the map
// is right again afterwards.
export function holdToForced(studio) {
  return studio.page.evaluate(async () => {
    const { world } = await import('./src/studio/stage.js'),
      { renderer } = world,
      sun = world.scene.children.find((o) => o.isDirectionalLight && o.castShadow),
      { shadow } = sun,
      canvas = document.querySelector('#world'),
      copy = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true }),
      found = (window.e2eForced = { frames: 0, wrong: [], blank: 0 });
    const pixels = () => {
      Object.assign(copy.canvas, { width: canvas.width, height: canvas.height });
      copy.drawImage(canvas, 0, 0);
      return new Uint32Array(copy.getImageData(0, 0, canvas.width, canvas.height).data.buffer);
    };
    const { render } = world;
    world.render = function (withUI = true) {
      render.call(world, withUI);
      const kept = pixels(),
        waiting = shadow.needsUpdate,
        { nodeFrame } = renderer._nodes;
      nodeFrame.update();
      renderer.info.frame = nodeFrame.frameId;
      shadow.autoUpdate = true;
      render.call(world, withUI);
      shadow.autoUpdate = false;
      shadow.needsUpdate = waiting;
      const forced = pixels();
      // WebGPU does not draw one frame twice the same to the pixel: 10 of 4,495 frames drawn with the map forced both times
      // differed, by 7 pixels at most. A shadow that is out of date is hundreds of pixels wide.
      const chance = renderer.backend.isWebGPUBackend ? 20 : 0;
      let off = 0;
      for (let i = 0; i < kept.length; i++) if (kept[i] !== forced[i]) off++;
      found.frames++;
      if (kept.every((pixel) => pixel === kept[0])) found.blank++;
      if (off > chance) found.wrong.push(`frame ${found.frames}: ${off} pixels`);
    };
  });
}
// The frames compared since the last call. On WebGL 2 none may be off by a pixel.
export async function expectAsForced(studio, what, least = 1) {
  await studio.frames();
  const { frames, wrong, blank } = await studio.page.evaluate(() => {
    const now = { ...window.e2eForced };
    Object.assign(window.e2eForced, { frames: 0, wrong: [], blank: 0 });
    return now;
  });
  expect(wrong, `${what}: frames unlike the ones with the map forced`).toEqual([]);
  expect(blank, `${what}: frames of one colour`).toBe(0);
  expect(frames, `${what}: frames drawn`).toBeGreaterThanOrEqual(least);
}
