// Clear and metallic pieces on the plate, on both renderers: that light comes through a clear one and off a metal one, that
// everything done with a solid piece works with them, and that a build without one costs what it always did.
import { test, expect, COLOR, project as onScreen, UNIT } from './support/studio.js';
import { holdPictures, quiet, screenColours, shows, still, takeUploads, watchUploads } from './support/render.js';
import { call, listenForTools } from './support/tools.js';

const BOTH = [
  ['webgl', 'WebGL 2'],
  ['webgpu', 'WebGPU'],
];
const brick = (id, x, y, z, color, finish) => ({
  id,
  part: 'b24',
  x,
  y,
  z,
  r: 0,
  color,
  ...(finish && { finish }),
});
const build = (bricks, more) => ({ format: 'bricklab', version: 3, name: 'Finishes', bricks, ...more });
// Three coral bricks in a row, one in each finish, each on an azure one.
const ROW = [undefined, 'transparent', 'metallic'].flatMap((finish, i) => [
  brick(`under-${i}`, -8 + 6 * i, 0, 0, COLOR.azure),
  brick(`over-${i}`, -8 + 6 * i, 3, 0, COLOR.coral, finish),
]);
// The colour in the middle of the long side of the brick on top in each place.
async function faces(studio) {
  const { camera } = await studio.diag();
  return screenColours(
    studio.page,
    [0, 1, 2].map((i) => onScreen(camera, studio.viewport(), [-8 + 6 * i + 2, 4.5 * UNIT, 2])),
  );
}
const apart = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
const world = (page, work) =>
  page.evaluate(async (work) => {
    const { world } = await import('./src/studio/stage.js');
    return new Function('world', `return (${work})(world)`)(world);
  }, work.toString());
const drawnIn = (page) =>
  world(page, (world) =>
    [...world.batches].filter(([k, m]) => k.includes('|') && m.visible).map(([k, m]) => [k, m.count]),
  );
const open = async (studio, renderer, name, options) => {
  await studio.open({ renderer, ...options });
  test.skip((await studio.diag()).backend !== name, 'This machine has no WebGPU.');
};

for (const [renderer, name] of BOTH) {
  test(`a clear piece shows what is behind it and metal does not look like plastic, on ${name}`, async ({
    studio,
    page,
  }) => {
    await open(studio, renderer, name, { project: build(ROW) });
    await still(studio);
    const [solid, clear, metal] = await faces(studio);
    expect(shows(solid, COLOR.coral), `solid ${solid}`).toBe(true);
    expect(shows(metal, COLOR.coral), `metal ${metal}`).toBe(true);
    expect(apart(solid, clear), `${solid} and ${clear}`).toBeGreaterThan(25);
    expect(apart(solid, metal), `${solid} and ${metal}`).toBeGreaterThan(25);
    expect(await drawnIn(page)).toEqual([
      ['b24|transparent', 1],
      ['b24|metallic', 1],
    ]);
  });

  test(`X-ray, hiding and the flat camera do to them what they do to others, and are undone, on ${name}`, async ({
    studio,
    page,
  }) => {
    await open(studio, renderer, name, { project: build(ROW) });
    await still(studio);
    const before = await faces(studio);
    await studio.press('x');
    await still(studio);
    const thin = await faces(studio);
    for (const i of [0, 1, 2]) expect(apart(before[i], thin[i]), `X-ray, ${i}`).toBeGreaterThan(10);
    await studio.press('x');
    await still(studio);
    expect(await faces(studio)).toEqual(before);
    // The flat camera has them in other places, and gives back what there was.
    await studio.press('o');
    await still(studio);
    expect((await studio.diag()).camera.projection).toBe('orthographic');
    await studio.press('o');
    await still(studio);
    expect(await faces(studio)).toEqual(before);
  });

  // Looking every shadow up on every clear face costs a build that is all clear a third of its frames.
  test(`a clear piece takes no shadow, before X-ray and after, and a solid one does, on ${name}`, async ({
    studio,
  }) => {
    const rows = [
        ['transparent', true],
        ['transparent', false],
        [undefined, true],
        [undefined, false],
      ],
      bricks = rows.flatMap(([finish, tower], i) => [
        brick(`row-${i}`, -4, 0, -13 + 8 * i, COLOR.coral, finish),
        ...(tower ? [0, 1, 2, 3, 4] : []).map((n) => ({
          ...brick(`tower-${i}-${n}`, -6, 3 * n, -13 + 8 * i, COLOR.snow),
          part: 'b22',
        })),
      ]);
    await open(studio, renderer, name, { project: build(bricks) });
    // Between the studs next to the tower.
    const tops = async () => {
      await still(studio);
      const { camera } = await studio.diag();
      return screenColours(
        studio.page,
        rows.map((_, i) => onScreen(camera, studio.viewport(), [-3, 3 * UNIT, -12 + 8 * i])),
      );
    };
    for (const when of ['at first', 'after X-ray']) {
      const [clear, clearAlone, solid, solidAlone] = await tops();
      expect(apart(solid, solidAlone), `solid in the shade ${when}`).toBeGreaterThan(20);
      // The plate that is seen through it is in the shade still. With a shadow on the piece as well it is over 40.
      expect(apart(clear, clearAlone), `clear in the shade ${when}`).toBeLessThan(30);
      await studio.press('x');
      await quiet(studio);
      await studio.press('x');
    }
  });
}

// A card may give up in the middle of drawing the room, with the drawing turned away from the screen.
for (const [what, step, reflects] of [
  ['has a painted room to reflect where the drawn one', '_sceneToCubeUV', true],
  ['is still metal of its colour where no room at all', '_applyPMREM', false],
])
  test(`metal ${what} can be made, and the screen goes on`, async ({ studio, page }) => {
    await listenForTools(page);
    await studio.open({ project: build(ROW.map(({ finish, ...b }) => b)) });
    await page.evaluate(async (name) => {
      const { prototype } = (await import('three')).PMREMGenerator,
        real = prototype[name];
      prototype[name] = function (...args) {
        real.apply(this, args);
        this._renderer.autoClear = false;
        throw new Error('No room');
      };
    }, step);
    await still(studio);
    const plastic = (await faces(studio))[2];
    await call(studio, 'edit_brick_build', { update: [{ id: 'over-2', patch: { finish: 'metallic' } }] });
    await still(studio);
    const metal = (await faces(studio))[2];
    expect(shows(metal, COLOR.coral), `metal ${metal}`).toBe(true);
    expect(apart(plastic, metal), `${plastic} and ${metal}`).toBeGreaterThan(reflects ? 15 : 5);
    expect(await world(page, ({ room, renderer }) => [!!room, renderer.getRenderTarget(), renderer.autoClear])).toEqual(
      [reflects, null, true],
    );
    // What is drawn next is seen.
    await studio.press('Control+z');
    await still(studio);
    expect(apart((await faces(studio))[2], plastic)).toBeLessThan(3);
  });

test('a click meets a clear or a metal piece as it does a solid one', async ({ studio }) => {
  await studio.open({ project: build(ROW) });
  await studio.click('tool:transform');
  for (const i of [1, 2, 0]) {
    await studio.clickWorld(-8 + 6 * i + 2, 6, 1);
    await studio.until((d) => d.sel.join() === `over-${i}`, `the brick in place ${i} to be picked`);
    // The arrows of the one that is picked would be in the way of the next.
    await studio.press('Escape');
  }
});

test('Steps shows a clear and a metal piece from its step on', async ({ studio, page }) => {
  await studio.open({ project: build(ROW) });
  const seen = [];
  await studio.click('steps:open');
  const { n } = (await studio.until((d) => d.steps, 'Steps')).steps;
  while ((await studio.diag()).steps.i > 0) await studio.press('ArrowLeft');
  for (let i = 0; i < n; i++) {
    seen.push((await drawnIn(page)).map(([name]) => name).join());
    await studio.press('ArrowRight');
  }
  expect(seen[0]).toBe('');
  expect(seen.at(-1)).toBe('b24|transparent,b24|metallic');
});

test('a build without a finish makes and draws nothing new, and neither does one that has none any more', async ({
  studio,
  page,
}) => {
  await listenForTools(page);
  await watchUploads(page);
  await studio.open({ project: build(ROW.map(({ finish, ...b }) => b)) });
  await holdPictures(page);
  // What a turn of the camera costs: the drawings and the bytes of its dearest frame.
  const turn = async () => {
    await still(studio);
    await takeUploads(page);
    await studio.click('plus');
    await quiet(studio);
    const frames = await takeUploads(page);
    await studio.click('home');
    await still(studio);
    return {
      uniform: Math.max(...frames.map((f) => f.uniform)),
      vertex: Math.max(...frames.map((f) => f.vertex)),
      calls: await world(page, (world) => world.renderer.info.render.drawCalls),
    };
  };
  const made = () => world(page, (world) => [world.batches.size, world.brickMaterials.size, !!world.room]);
  const parts = (await made())[0],
    plain = await turn();
  expect(await made()).toEqual([parts, 1, false]);
  const answer = await call(studio, 'edit_brick_build', {
    update: [
      { id: 'over-1', patch: { finish: 'transparent' } },
      { id: 'over-2', patch: { finish: 'metallic' } },
    ],
  });
  expect(answer.threw).toBeUndefined();
  await studio.until((d) => d.project.bricks.some((b) => b.finish), 'the finishes');
  await still(studio);
  expect(await made()).toEqual([parts + 2, 3, true]);
  await studio.press('Control+z');
  await studio.until((d) => !d.project.bricks.some((b) => b.finish), 'the finishes to go');
  expect(await turn()).toEqual(plain);
  expect(await drawnIn(page)).toEqual([]);
});
