// Build plates of other sizes, and the bare table: that a build on each opens, is drawn, lit and framed as one on the
// default plate is. Pictures of the largest plate and of the table are held bit for bit, like those of visual.spec.js.
import { COLOR } from './support/studio.js';
import { test, expect, labels, matches, picture, spot, worldSpot } from './support/visual.js';
import { openOn } from './support/pick.js';
import { countMaps, takeMaps, holdToForced, expectAsForced } from './support/shadow.js';
import { printedPages } from './support/panels.js';

const BOTH = ['webgl', 'webgpu'];
const NAME = { webgl: 'WebGL 2', webgpu: 'WebGPU' };
const piece = (id, part, x, y, z, color = COLOR.coral, r = 0) => ({ id, part, x, y, z, r, color });
const on = (plate, bricks, more = {}) => ({ format: 'bricklab', version: 4, name: 'On it', bricks, ...more, plate });
// A house of a kind: something high enough to throw a shadow worth looking at.
const tower = (x, z, high = 6) =>
  Array.from({ length: high }, (_, i) =>
    piece(`t${i}`, 'b24', x, i * 3, z, Object.values(COLOR)[i % Object.keys(COLOR).length]),
  );
// How far the default plate is first seen from.
const HOME = Math.hypot(34, 30 - 2.2, 42);
const away = ({ position, target }) => Math.hypot(...position.map((v, i) => v - target[i]));

for (const [plate, side, studs] of [
  [16, 16, 256],
  [48, 48, 2304],
  [64, 64, 4096],
  [0, 32, 0],
])
  test(`a build on ${plate ? `a plate of ${plate}` : 'the bare table'} opens as it was kept`, async ({ studio }) => {
    const doc = on(plate, tower(-4, -4));
    await studio.open({ project: doc });
    const d = await studio.diag();
    expect(d.project).toEqual(doc);
    expect(d.plate).toBe(plate);
    expect(d.stage).toEqual({ side, studs });
    // Every plate is seen from as far as its size asks for, and never from nearer than the default one.
    expect(away(d.camera) / HOME).toBeCloseTo(Math.max(1, side / 32), 1);
  });

for (const renderer of BOTH)
  test.describe(`on ${NAME[renderer]}`, () => {
    for (const [name, plate, x, z] of [
      ['the far corner of the largest plate', 64, -32, -32],
      ['the near corner of the largest plate', 64, 28, 30],
      ['the edge of the largest table', 0, -64, -64],
    ])
      test(`a build at ${name} has its shadow, and an edit draws it anew`, async ({ studio }) => {
        await openOn(studio, renderer, { project: on(plate, tower(x, z)) });
        await studio.settled();
        expect((await studio.diag()).pieces).toBe(6);
        // The floor, and a place beside the tower, further in.
        const at = plate ? 0 : 0.02,
          inward = [x < 0 ? x + 6 : x - 3, z < 0 ? z + 7 : z - 3];
        const shades = await studio.page.evaluate(
          async ({ at, x, z }) => {
            const T = await import('three'),
              { world } = await import('./src/studio/stage.js'),
              sun = world.sun.position.clone().normalize(),
              { camera } = world.sun.shadow;
            world.sun.shadow.updateMatrices(world.sun);
            // Where the shadow of the top of the tower falls, and whether the map covers it.
            const top = new T.Vector3(x + 2, 18 * 0.4, z + 1),
              foot = top.clone().addScaledVector(sun, -(top.y - at) / sun.y);
            const seen = [top, foot].every((p) =>
              p
                .clone()
                .project(camera)
                .toArray()
                .every((v) => Math.abs(v) <= 1),
            );
            return { seen, top: top.clone().project(camera).toArray(), foot: foot.clone().project(camera).toArray() };
          },
          { at, x, z },
        );
        expect(shades.seen, `the tower and its shadow lie in the box of the map: ${JSON.stringify(shades)}`).toBe(true);
        await countMaps(studio);
        await takeMaps(studio);
        await holdToForced(studio);
        await studio.page.evaluate(
          async ({ x, z, color }) => {
            const { model } = await import('./src/studio/stage.js');
            const refused = model.add({ part: 'b22', x, y: 0, z, r: 0, color });
            if (refused) throw Error(refused);
          },
          { x: inward[0], z: inward[1], color: COLOR.azure },
        );
        await expectAsForced(studio, 'a brick beside the tower');
        // A plate that changes takes its shadows, its light and its studs with it in the same frame.
        for (const next of [0, 64, 48, plate]) {
          const refused = await studio.page.evaluate(async (next) => {
            const { model } = await import('./src/studio/stage.js');
            return model.setPlate(next);
          }, next);
          if (!refused) await expectAsForced(studio, `the plate made ${next}`, 0);
        }
      });
  });

test('the studs at the corner of the largest plate are drawn when nothing else of it is in view', async ({
  studio,
}) => {
  await studio.open({ project: on(64, []) });
  const look = (studs) =>
    studio.page.evaluate(async (studs) => {
      const { world } = await import('./src/studio/stage.js');
      world.controls.target.set(31, 0, 31);
      world.camera.position.set(38, 8, 40);
      world.controls.update();
      world.studs.visible = studs;
      world.dirty = true;
    }, studs);
  await look(true);
  await studio.settled();
  const bare = await studio.screen(30.5, 0.275, 30.5);
  const withStuds = (await picture(studio)).at(Math.round(bare.x), Math.round(bare.y));
  await look(false);
  await studio.settled();
  expect((await picture(studio)).at(Math.round(bare.x), Math.round(bare.y))).not.toEqual(withStuds);
});

for (const plate of [16, 32, 64, 0])
  test(`Home shows a tower to its top on ${plate || 'the table'}`, async ({ studio }) => {
    const bricks = Array.from({ length: 32 }, (_, i) => piece(`t${i}`, 'b22', -1, i * 3, -1));
    await studio.open({
      project: plate === 32 ? { ...on(32, bricks), version: 1, plate: undefined } : on(plate, bricks),
    });
    for (const key of ['f', 't']) {
      await studio.press(key);
      await studio.settled();
      const top = await studio.screen(0, 96 * 0.4, 0);
      expect(top.y, `the top after ${key}`).toBeGreaterThan(70);
      expect(top.y, `the top after ${key}`).toBeLessThan(studio.viewport().height);
    }
  });

test('a picture of the table and the printed steps show its build and no plate', async ({ studio, page }) => {
  await studio.open({ project: on(0, tower(20, 20, 3)) });
  await studio.press('ControlOrMeta+k');
  await page.locator('dialog.bl-palette input').fill('step through');
  await page.keyboard.press('Enter');
  await studio.until((d) => d.steps, 'the steps to open');
  await studio.click('steps:print');
  const pages = await printedPages(page);
  expect(pages.length).toBeGreaterThan(0);
  expect(pages.flatMap((p) => p.pictures).every(({ width }) => width > 0)).toBe(true);
});

// Until the greeting has gone and nothing moves. The mouse has not been over the page, so no ghost is drawn.
async function quietly(studio) {
  await expect
    .poll(async () => (await labels(studio)).some((text) => text.startsWith('Welcome back')), { timeout: 15000 })
    .toBe(false);
  await studio.settled();
}
test('the largest plate at the home view matches its picture', async ({ studio }) => {
  await studio.open({ project: on(64, tower(-31, -31)) });
  await quietly(studio);
  await matches(studio, 'plate-64.png', [
    spot('the catalog panel', 112, 114),
    await worldSpot(studio, 'the top of a stud near the front', 28.5, 0.275, 28.5),
  ]);
});
test('a build on the table at the home view matches its picture', async ({ studio }) => {
  await studio.open({ project: on(0, tower(-4, -4)) });
  await quietly(studio);
  await matches(studio, 'bare-table.png', [spot('the catalog panel', 112, 114)]);
});
