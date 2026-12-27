// Moving the section plane costs what the cut costs and no more: the renderer writes the shaders of a mesh the first time
// each pass draws it, so the meshes of cut pieces are handed on from one place of the plane to the next. What is counted here
// is that work and what is kept, not time, and what is on screen is held to a scene whose meshes were all made anew.
import { test, expect, COLOR } from './support/studio.js';
import { build, clickPiece, piece } from './support/move.js';
import { openOn } from './support/pick.js';
import { highlighted, palette } from './support/panels.js';
import { holdPictures, quiet, watchUploads } from './support/render.js';

const { coral, azure, leaf, sunflower } = COLOR,
  RENDERERS = [
    ['webgl', 'WebGL 2'],
    ['webgpu', 'WebGPU'],
  ],
  FINISHES = [undefined, 'transparent', 'metallic'],
  finished = (b, finish) => (finish ? { ...b, finish } : b);
// Three kinds in three finishes, no two of a finish cut at the same place, so that there is another number of shapes at each
// step, and the last pieces of a finish go behind the plane and come back. At one end more of them are cut at once than in the
// middle, where the plane begins.
const MANY = build(
  ['b18', 'b24', 'p24'].flatMap((part, i) => [
    ...[11, 12].map((x, k) => piece(`end${part}${k}`, i ? part : 'b14', x, 0, -15 + 5 * i + 2 * k, sunflower)),
    ...FINISHES.flatMap((finish, j) =>
      [0, 1].map((k) =>
        finished(
          piece(
            `${part}${j}${k}`,
            part,
            -10 + 3 * i + 2 * j + 7 * k,
            3 * k,
            -13 + 9 * j + 3 * i,
            [coral, azure, leaf][i],
          ),
          finish,
        ),
      ),
    ),
  ]),
  { version: 7 },
);
async function command(studio, text, name = text) {
  await studio.press('ControlOrMeta+K');
  await studio.page.keyboard.type(text);
  await expect(highlighted(studio.page)).toHaveText([name]);
  await studio.page.keyboard.press('Enter');
  await expect(palette(studio.page)).toHaveCount(0);
  await studio.frames();
}
const open = (studio) => command(studio, 'section', 'Section Plane');
// Has every step of the plane seen from one end of the build to the other and back.
async function sweep(studio) {
  for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowLeft'])
    for (let i = 0, last = null; ; i++) {
      await studio.press(key);
      await studio.frames();
      const { at } = (await studio.diag()).view.section;
      if (at === last) break;
      last = at;
      expect(i).toBeLessThan(60);
    }
}
// Counts the shaders that the renderer writes for the build, and the pipelines it asks the card for, from here on.
const count = (page) =>
  page.evaluate(async () => {
    const { world } = await import('./src/studio/stage.js'),
      { backend, debug } = world.renderer,
      { createRenderPipeline } = backend;
    window.e2eMade = { shaders: 0, pipelines: 0 };
    debug.onNodeBuilderCreated = (_, { scene }) => {
      if (scene === world.scene) window.e2eMade.shaders++;
    };
    backend.createRenderPipeline = function () {
      window.e2eMade.pipelines++;
      return createRenderPipeline.apply(this, arguments);
    };
  });
const made = (page) => page.evaluate(() => window.e2eMade);
// What is kept of all that was ever drawn.
const held = (page) =>
  page.evaluate(async () => {
    const { world } = await import('./src/studio/stage.js'),
      { renderer: r } = world;
    // The interface keeps for a while what it showed before. It lets go of that here, as it does after some redraws, so
    // that two counts with the same on screen are the same.
    for (let i = 0; i < 60; i++) world.ui.dropIdle();
    return {
      batches: world.batches.size,
      cuts: world.cuts.size,
      children: world.scene.children.length,
      // The interface has its own, which come with what it shows.
      drawn: [...r._objects._renderObjects].filter(({ scene }) => scene !== world.ui.scene).length,
      geometries: r.info.memory.geometries,
      attributes: r.info.memory.attributes,
      spare: world.spare.length,
      notes: Object.keys(r.backend.vaoCache ?? {}).length,
    };
  });
// How many pixels change when every mesh of the scene is made anew, buffers and all.
const unlikeAnew = (page) =>
  page.evaluate(async () => {
    await new Promise(requestAnimationFrame);
    const { world } = await import('./src/studio/stage.js'),
      { canvas } = new OffscreenCanvas(...world.bufferSize).getContext('2d', { willReadFrequently: true }),
      pixels = () => {
        const paper = canvas.getContext('2d');
        paper.drawImage(world.renderer.domElement, 0, 0);
        return paper.getImageData(0, 0, canvas.width, canvas.height).data;
      };
    world.anotherFrame();
    world.render(false);
    const now = pixels();
    for (const [name, mesh] of [...world.batches]) {
      const { count, boundingSphere, visible, instanceMatrix, instanceColor } = mesh,
        [places, colours] = [instanceMatrix.array.slice(), instanceColor.array.slice()],
        anew = world.remesh(name, instanceColor.count);
      anew.instanceMatrix.array.set(places);
      anew.instanceColor.array.set(colours);
      Object.assign(anew, { count, boundingSphere, visible });
    }
    world.recast();
    world.anotherFrame();
    world.render(false);
    const then = pixels();
    let off = 0;
    for (let i = 0; i < now.length; i += 4) if ([0, 1, 2].some((c) => Math.abs(now[i + c] - then[i + c]) > 2)) off++;
    return off;
  });

for (const [renderer, name] of RENDERERS)
  test.describe(`on ${name}`, () => {
    // A small window, for a machine that draws without a graphics card.
    test.beforeEach(({ page }) => page.setViewportSize({ width: 960, height: 600 }));

    test('the plane goes through a whole build and back, and no shader is written for it', async ({ studio, page }) => {
      await openOn(studio, renderer, { project: MANY });
      await holdPictures(page);
      await open(studio);
      await quiet(studio);
      await count(page);
      await sweep(studio);
      expect(await made(page)).toEqual({ shaders: 0, pipelines: 0 });
    });

    test('the plane keeps no more after many ways through a build than after the first, and nothing once it is off', async ({
      studio,
      page,
    }) => {
      await openOn(studio, renderer, { project: MANY });
      await holdPictures(page);
      await open(studio);
      await studio.click('section:off');
      await quiet(studio);
      const before = await held(page);
      await open(studio);
      await sweep(studio);
      await quiet(studio);
      const swept = await held(page);
      await sweep(studio);
      await quiet(studio);
      expect(await held(page)).toEqual(swept);
      await studio.click('section:off');
      await quiet(studio);
      expect(await held(page)).toEqual(before);
      expect(before.spare).toBe(0);
    });

    test('a mesh for later is made ready only in a frame that has drawn nothing yet', async ({ studio, page }) => {
      await openOn(studio, renderer, { project: MANY });
      await holdPictures(page);
      await open(studio);
      await quiet(studio);
      // The sun's pass belongs to a frame's first drawing, and a mesh that it has not drawn would show old places later.
      const spares = await page.evaluate(async () => {
        const { world } = await import('./src/studio/stage.js'),
          seen = () => world.spare.length;
        await new Promise(requestAnimationFrame);
        world.dropSpare();
        world.anotherFrame();
        world.drawBuild();
        world.prepare();
        const drawn = seen();
        world.anotherFrame();
        world.prepare();
        return [drawn, seen()];
      });
      expect(spares).toEqual([0, 2]);
    });

    test('X-ray between two steps of the plane leaves nothing old on the screen', async ({ studio, page }) => {
      await openOn(studio, renderer, { project: MANY });
      await holdPictures(page);
      await open(studio);
      await sweep(studio);
      for (let i = 0; i < 4; i++) {
        await studio.press('x');
        for (let k = 0; k < 2; k++) await studio.press('ArrowRight');
        await studio.press('x');
        for (let k = 0; k < 2; k++) await studio.press('ArrowRight');
        await studio.frames();
        expect(await unlikeAnew(page), `time ${i}`).toBeLessThan(10);
      }
    });

    test('a piece that is given a finish and its old one again is drawn from the shape that stayed', async ({
      studio,
      page,
    }) => {
      const metal = { ...piece('metal', 'b18', -4, 0, 2, azure), finish: 'metallic' };
      await openOn(studio, renderer, {
        project: build([metal, piece('solid', 'b18', -4, 0, -2, coral)], { version: 7 }),
      });
      await holdPictures(page);
      await open(studio);
      await studio.click('section:done');
      await studio.press('w');
      await quiet(studio);
      await studio.clickWorld(-2, 1.5, 3);
      expect((await studio.diag()).sel).toEqual(['metal']);
      for (const finish of ['Solid', 'Metal', 'Solid', 'Metal']) {
        await command(studio, `Finish: ${finish}`);
        await studio.frames();
        expect(await unlikeAnew(page), finish).toBeLessThan(10);
      }
    });

    test('at every step a mesh that is handed on shows its new pieces, as one made for them would', async ({
      studio,
      page,
    }) => {
      await openOn(studio, renderer, { project: MANY });
      await holdPictures(page);
      await open(studio);
      await sweep(studio);
      for (const id of ['section:x', 'section:flip', 'section:y', 'section:z']) {
        await studio.click(id);
        for (let i = 0; i < 9; i++) {
          await studio.press('ArrowRight');
          await studio.frames();
          // Every other time, so that what is looked at has been handed on more than once.
          if (i % 2) expect(await unlikeAnew(page), `${id}, step ${i}`).toBeLessThan(10);
        }
      }
    });

    test('a mesh that was handed on keeps its pieces when the shape it had before goes for good', async ({
      studio,
      page,
    }) => {
      // Two of one shape in two finishes, and a solid one that the plane has not come to.
      const solid = piece('solid', 'b18', -4, 0, 4, coral),
        metal = { ...piece('metal', 'b18', -4, 0, -2, azure), finish: 'metallic' },
        far = piece('far', 'b18', -12, 0, 8, sunflower);
      await openOn(studio, renderer, { project: build([solid, metal, far], { version: 7 }) });
      await holdPictures(page);
      await open(studio);
      for (let at = (await studio.diag()).view.section.at; at !== 1; at += Math.sign(1 - at))
        await studio.press(at < 1 ? 'ArrowRight' : 'ArrowLeft');
      await studio.click('section:done');
      await studio.press('w');
      await quiet(studio);
      const drawing = (first) =>
        page.evaluate(async (first) => {
          const { world } = await import('./src/studio/stage.js');
          if (first) window.e2eMesh = [...world.batches].find(([name, mesh]) => /^b18\|\|/.test(name) && mesh.count)[1];
          return [...world.batches.values()].includes(window.e2eMesh);
        }, first);
      expect(await drawing(true)).toBe(true);
      // The solid one becomes another kind of batch, and the far one moves into the plane until it has that mesh.
      await studio.clickWorld(-1, 3, 4.5);
      expect((await studio.diag()).sel).toEqual(['solid']);
      await command(studio, 'Finish: Clear');
      await studio.press('Escape');
      expect(await drawing(false)).toBe(false);
      await studio.clickWorld(-8.5, 3, 8.5);
      expect((await studio.diag()).sel).toEqual(['far']);
      for (let i = 0; i < 12 && !(await drawing(false)); i++) {
        await studio.press('ArrowRight');
        await studio.frames();
      }
      expect(await drawing(false)).toBe(true);
      await studio.press('Escape');
      await studio.clickWorld(-1, 3, -1.5);
      expect((await studio.diag()).sel).toEqual(['metal']);
      await studio.press('Delete');
      expect(await unlikeAnew(page)).toBeLessThan(10);
    });

    for (const before of [false, true])
      test(`a piece moved between two drawings of one frame is where it is once X-ray goes ${before ? 'off' : 'on, and off'}`, async ({
        studio,
        page,
      }) => {
        const moved = piece('moved', 'b24', -4, 0, 2, coral);
        await openOn(studio, renderer, { project: build([moved, piece('other', 'b24', 4, 0, -4, azure)]) });
        await holdPictures(page);
        await studio.press('w');
        await clickPiece(studio, moved);
        if (before) await studio.press('x');
        await quiet(studio);
        await page.evaluate(async () => {
          const { world } = await import('./src/studio/stage.js'),
            key = (key) => window.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key }));
          await new Promise(requestAnimationFrame);
          world.drawBuild();
          for (let i = 0; i < 4; i++) key('ArrowRight');
          world.drawBuild();
          key('x');
        });
        await studio.until((d) => d.view.xray !== before, 'X-ray to change');
        if (!before) await studio.press('x');
        await quiet(studio);
        const d = await studio.diag();
        expect(d.view.xray).toBe(false);
        expect(d.project.bricks[0].x).toBe(0);
        expect(await unlikeAnew(page)).toBeLessThan(10);
      });

    test('a piece that moves out of sight casts no shadow from where it was once X-ray is on', async ({
      studio,
      page,
    }) => {
      const near = piece('near', 'b24', -4, 0, 2, coral);
      await openOn(studio, renderer, { project: build([near, piece('high', 'p24', 4, 20, -4, azure)]) });
      await holdPictures(page);
      await quiet(studio);
      const waiting = await page.evaluate(async () => {
        const { world } = await import('./src/studio/stage.js'),
          draw = () => {
            world.anotherFrame();
            world.render(false);
          };
        // The whole plate is seen, with the shadow that falls on it, and neither the camera nor the sun's box reaches as
        // high as the piece goes.
        world.camera.position.set(0, 34, 24);
        world.controls.target.set(0, 0, 0);
        world.controls.update();
        // The first map a studio draws is drawn once more, in the next frame that moves the camera.
        for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
        draw();
        world.explode(4);
        draw();
        const waits = world.batches.get('p24').instanceMatrix.updateRanges.length;
        world.xray(true);
        draw();
        // Every piece is looked at, and none is drawn otherwise than it was.
        world.setHidden(new Set());
        return waits;
      });
      expect(waiting, 'what nothing has drawn waits').toBeGreaterThan(0);
      expect(await unlikeAnew(page)).toBeLessThan(10);
    });

    test('a piece that comes back into sight while X-ray is on casts its shadow', async ({ studio, page }) => {
      const near = piece('near', 'b24', -4, 0, 2, coral);
      await openOn(studio, renderer, { project: build([near, piece('high', 'p24', 4, 20, -4, azure)]) });
      await holdPictures(page);
      await quiet(studio);
      await page.evaluate(async () => {
        const { world } = await import('./src/studio/stage.js'),
          draw = () => {
            world.anotherFrame();
            world.render(false);
          };
        world.camera.position.set(0, 34, 24);
        world.controls.target.set(0, 0, 0);
        world.controls.update();
        for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
        draw();
        // Sent while it is seen, and then out of sight of both when X-ray goes on.
        world.explode(4);
        world.seeAll();
        draw();
        world.xray(true);
        draw();
        world.explode(0);
        draw();
      });
      expect(await unlikeAnew(page)).toBeLessThan(10);
    });

    test('a step sends the places of its pieces once, and the next drawing sends nothing', async ({ studio, page }) => {
      await watchUploads(page);
      await openOn(studio, renderer, { project: MANY });
      await holdPictures(page);
      await open(studio);
      await sweep(studio);
      await quiet(studio);
      const sent = await page.evaluate(async () => {
        const { world } = await import('./src/studio/stage.js'),
          { axis, at, flip } = world.cut,
          out = [],
          draw = () => {
            const before = window.__uploads.now.vertex;
            world.anotherFrame();
            world.drawBuild();
            return window.__uploads.now.vertex - before;
          };
        for (let i = 1; i <= 12; i++) {
          world.section({ axis, at: at + i, flip });
          out.push([draw(), draw()]);
        }
        return out;
      });
      expect(sent.some(([first]) => first > 0)).toBe(true);
      expect(sent.map(([, next]) => next)).toEqual(sent.map(() => 0));
    });
  });
