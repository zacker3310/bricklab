// The sun's shadow map is a second drawing of the whole build, from the sun. It is kept between frames and drawn again
// only when something that casts a shadow changed: a camera that turns, a pointer that hovers, a selection and the
// interface leave it alone. No picture may show the difference, so every frame here is held, pixel for pixel, to the
// same frame with the map drawn afresh.
import { test, expect, COLOR } from './support/studio.js';
import { wall, quiet } from './support/render.js';
import { chooseFile } from './support/files.js';
import { build, piece, clickPiece, squareDrag, hold, release } from './support/move.js';
import { palette, paletteInput, highlighted } from './support/panels.js';
import { openOn } from './support/pick.js';
import { countMaps, takeMaps, holdToForced, expectAsForced } from './support/shadow.js';

const top = (brick) => [brick.x + 2, brick.y + 3, brick.z + 1];
const UNDO = 'ControlOrMeta+z',
  REDO = 'ControlOrMeta+Shift+z';

async function command(studio, name) {
  await studio.press('ControlOrMeta+K');
  await expect(paletteInput(studio.page)).toBeFocused();
  await studio.page.keyboard.type(name);
  await expect(highlighted(studio.page)).toHaveText([name]);
  await studio.page.keyboard.press('Enter');
  await expect(palette(studio.page)).toHaveCount(0);
  await studio.frames();
}
async function useWheel(studio, brick, slot) {
  await studio.clickWorld(...top(brick), { button: 'right' });
  await studio.until((d) => d.wheel?.id === brick.id, 'the wheel to open on the brick');
  await studio.clickSlot(slot);
}
// Turns the camera with the right button, one move for each frame, and leaves the button down.
async function turn(studio, moves) {
  const { page } = studio,
    from = await studio.worldPoint(24, 0, 0);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down({ button: 'right' });
  for (let i = 1; i <= moves; i++) {
    await page.mouse.move(from.x - i * 20, from.y);
    await studio.frames(1);
  }
}

for (const [renderer, name] of [
  ['webgl', 'WebGL 2'],
  ['webgpu', 'WebGPU'],
]) {
  test.describe(`on ${name}`, () => {
    test('turning, zooming, hovering, selecting and the interface draw no shadow map, and an edit draws one', async ({
      studio,
      page,
    }) => {
      const seed = wall(65);
      await openOn(studio, renderer, { project: seed });
      // The renderer draws the map in the first two frames, because the texture it is in is new in the first of them.
      await studio.press('f');
      await quiet(studio);
      await countMaps(studio);
      await takeMaps(studio);

      await turn(studio, 12);
      const turned = await takeMaps(studio);
      expect(turned.frames, 'frames drawn while the camera turned').toBeGreaterThanOrEqual(10);
      expect(turned.maps, 'maps drawn while the camera turned').toBe(0);
      await page.mouse.up({ button: 'right' });
      await page.mouse.wheel(0, -200);
      await studio.press('f');
      await studio.hoverWorld(2, 0, 5);
      await studio.click('tool:transform');
      await studio.press('ControlOrMeta+a');
      await studio.press('Escape');
      await studio.click('tool:build');
      await quiet(studio);
      const idle = await takeMaps(studio);
      expect(idle.frames).toBeGreaterThan(5);
      expect(idle.maps, 'maps drawn for the view, the ghost, the selection and the interface').toBe(0);

      await studio.clickWorld(2, 0, 5);
      await studio.until((d) => d.pieces === 66, 'the brick to land');
      await quiet(studio);
      expect((await takeMaps(studio)).maps, 'maps drawn for one brick').toBe(1);
      await studio.press(UNDO);
      await quiet(studio);
      expect((await takeMaps(studio)).maps, 'maps drawn for one undo').toBe(1);
    });

    test('every frame of placing, painting, deleting, undoing and redoing is the forced one', async ({ studio }) => {
      const seed = wall(64),
        target = seed.bricks[27];
      await openOn(studio, renderer, { project: seed });
      await holdToForced(studio);
      // The 65th brick of one part gives it a new mesh.
      await studio.clickWorld(2, 0, 5);
      await studio.until((d) => d.pieces === 65, 'the brick to land');
      await expectAsForced(studio, 'a part that outgrew its room');
      await studio.press(UNDO);
      await studio.until((d) => d.pieces === 64, 'the undo');
      await expectAsForced(studio, 'undo');
      await studio.press(REDO);
      await studio.until((d) => d.pieces === 65, 'the redo');
      await expectAsForced(studio, 'redo');
      await useWheel(studio, target, 'paint');
      await studio.click(`wheelcolor:${COLOR.ink}`);
      await studio.until((d) => d.project.bricks[27].color === COLOR.ink, 'the paint');
      await expectAsForced(studio, 'paint');
      await useWheel(studio, target, 'delete');
      await studio.until((d) => d.pieces === 64, 'the brick to go');
      await expectAsForced(studio, 'delete');
      // The camera flies on over it all.
      await studio.press('t');
      await studio.settled();
      await expectAsForced(studio, 'another view');
    });

    test('every frame of a drag, a turn of the camera in it, a carry and a cancel is the forced one', async ({
      studio,
      page,
    }) => {
      const seed = build([
        piece('low', 'b24', -2, 0, -6, COLOR.azure),
        piece('one', 'b24', -2, 3, -6, COLOR.coral),
        piece('far', 'b22', 8, 0, -8, COLOR.leaf),
      ]);
      await openOn(studio, renderer, { project: seed });
      await holdToForced(studio);
      await studio.click('tool:transform');
      await clickPiece(studio, seed.bricks[1]);
      await studio.until((d) => d.sel[0] === 'one', 'the brick to be selected');
      const [grip, away] = await squareDrag(studio, 4, 8);
      await hold(studio, [grip, away]);
      await expectAsForced(studio, 'half way through a drag', 3);
      await page.keyboard.press('t');
      await page.keyboard.press('f');
      await studio.frames(4);
      await expectAsForced(studio, 'the camera moving in the middle of a drag');
      await release(studio);
      await studio.until((d) => d.history.undo === 1, 'the drag to land');
      await expectAsForced(studio, 'the drag at rest');

      // An undo while the next drag is held.
      await studio.settled();
      const [again, back] = await squareDrag(studio, -4, 0);
      await hold(studio, [again, back]);
      await page.keyboard.press(UNDO);
      await studio.frames();
      await expectAsForced(studio, 'undo in the middle of a drag', 3);
      await release(studio);
      await expectAsForced(studio, 'that drag let go', 0);

      const far = seed.bricks[2];
      await studio.click('tool:select');
      await studio.clickWorld(far.x + 1, far.y + 3, far.z + 1, { button: 'right' });
      await studio.until((d) => d.wheel?.id === 'far', 'the wheel to open');
      await studio.clickSlot('move');
      await studio.until((d) => d.carry?.mode === 'move', 'the brick to be in hand');
      await expectAsForced(studio, 'a brick in hand');
      await studio.press('Escape');
      await studio.until((d) => !d.carry, 'the brick to be put back');
      await expectAsForced(studio, 'the brick put back');
    });

    test('every frame of Steps, of hiding by hand and of opening another build is the forced one', async ({
      studio,
      page,
    }) => {
      const seed = wall(64);
      await openOn(studio, renderer, { project: seed });
      await holdToForced(studio);
      await studio.click('steps:open');
      await studio.until((d) => d.steps, 'the steps to open');
      await expectAsForced(studio, 'the first step');
      // The camera flies while the pages turn.
      await page.keyboard.press('t');
      await studio.click('steps:next');
      await studio.click('steps:next');
      await studio.until((d) => d.steps.i === 2, 'the third step');
      await expectAsForced(studio, 'the third step');
      await studio.press('ArrowLeft');
      await studio.press('ArrowLeft');
      await studio.until((d) => d.steps.i === 0, 'the first step again');
      await expectAsForced(studio, 'back to the first step');
      await studio.click('steps:close');
      await studio.until((d) => !d.steps, 'the steps to close');
      await expectAsForced(studio, 'the steps left');

      await studio.click('tool:transform');
      await studio.press('ControlOrMeta+a');
      await command(studio, 'Hide selection');
      await studio.until((d) => d.visOff === 64, 'every brick to be hidden');
      await expectAsForced(studio, 'every brick hidden');
      await command(studio, 'Show all pieces');
      await studio.until((d) => d.visOff === 0, 'the bricks to come back');
      await expectAsForced(studio, 'every brick shown');

      const other = build([piece('lone', 'b26', 0, 0, 0, COLOR.rose), piece('high', 'p44', 0, 3, 0, COLOR.snow)]);
      await chooseFile(studio, {
        name: 'other.bricklab',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(other)),
      });
      await studio.until((d) => d.pieces === 2 && !d.modal, 'the file to open');
      await expectAsForced(studio, 'another build');
      await page.setViewportSize({ width: 1000, height: 700 });
      await studio.press(UNDO);
      await studio.until((d) => d.pieces === 64, 'the first build to come back');
      await expectAsForced(studio, 'the window made smaller, and an undo');

      // One that arrives while the camera is being turned by hand.
      await turn(studio, 4);
      await page.evaluate(async (data) => {
        const { model } = await import('./src/studio/stage.js');
        model.replace(data, { build: {} });
      }, other);
      await page.mouse.move(400, 300);
      await studio.until((d) => d.pieces === 2, 'the build to open');
      await page.mouse.up({ button: 'right' });
      await expectAsForced(studio, 'a build opened while the camera turned', 5);
    });

    // Sixty bricks placed with a frame drawn after each, then all of them deleted between two frames.
    test('sixty edits in a row show the forced frames', async ({ studio }) => {
      await openOn(studio, renderer, { project: wall(40) });
      await holdToForced(studio);
      const edit = (apart) =>
        studio.page.evaluate(
          async ({ apart, colours }) => {
            const { model } = await import('./src/studio/stage.js');
            const refused = [];
            for (let i = 0; i < 60; i++) {
              const at = { x: -16 + 2 * (i % 16), y: 0, z: 0 + 2 * Math.floor(i / 16) + 2, r: 0 },
                color = colours[i % colours.length];
              if (apart) refused.push(model.add({ part: i % 3 ? 'b22' : 'r22', ...at, color }));
              else model.remove(model.bricks[40].id);
              if (apart) await new Promise(requestAnimationFrame);
            }
            return refused.filter(Boolean);
          },
          { apart, colours: Object.values(COLOR) },
        );
      const { pieces } = await studio.diag();
      expect(await edit(true)).toEqual([]);
      expect((await studio.diag()).pieces).toBe(pieces + 60);
      await expectAsForced(studio, 'an edit for each frame', 55);
      await edit(false);
      await studio.until((d) => d.pieces === pieces, 'the sixty to go');
      await expectAsForced(studio, 'sixty edits between two frames');
    });

    // A snapshot is drawn in a frame of the renderer that has been drawn already, and there the map stays as the first
    // drawing had it, whether or not that drawing needed a new one. So the same is done twice, once with the map drawn in
    // every frame. The pages here are drawn in the same way. Printed steps begin a frame each: see as-opened.spec.js.
    test('snapshots straight after an edit, printed pages and the frame after them are what they were with no map kept', async ({
      studio,
    }) => {
      await openOn(studio, renderer, { project: wall(40) });
      await studio.press('f');
      await quiet(studio);
      const run = (every) =>
        studio.page.evaluate(async (every) => {
          const { world, model } = await import('./src/studio/stage.js'),
            { shadow } = world.scene.children.find((o) => o.isDirectionalLight && o.castShadow),
            canvas = document.querySelector('#world'),
            shots = [],
            shot = async () => {
              const copy = new OffscreenCanvas(canvas.width, canvas.height);
              copy.getContext('2d').drawImage(canvas, 0, 0);
              const { data } = copy.getContext('2d').getImageData(0, 0, canvas.width, canvas.height),
                hash = await crypto.subtle.digest('SHA-256', data);
              return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
            },
            frame = () => new Promise(requestAnimationFrame);
          shadow.autoUpdate = every;
          await frame();
          world.render(false);
          shots.push(shot());
          const refused = model.add({ part: 'b24', x: 0, y: 0, z: 6, r: 0, color: '#f4c747' });
          world.render(false);
          shots.push(shot());
          await frame();
          world.render(false);
          shots.push(shot());
          model.undo();
          for (const step of [5, 20, 40]) {
            world.setHidden(new Set(model.bricks.slice(step).map((b) => b.id)));
            world.render(false);
            shots.push(shot());
          }
          await frame();
          world.render(false);
          shots.push(shot());
          shadow.autoUpdate = false;
          return { refused, shots: await Promise.all(shots) };
        }, every);
      const kept = await run(false),
        drawn = await run(true);
      expect(kept.refused).toBe(null);
      expect(kept.shots).toEqual(drawn.shots);
      expect(new Set(kept.shots.slice(0, 5)).size, 'different pictures: before, two snapshots, two pages').toBe(5);
      expect(kept.shots.at(-1), 'the build as it was').toBe(kept.shots[0]);
    });
  });
}
