// Pictures with nothing behind the build: what is empty has no colour and no weight, edges carry nothing of the studio's
// background, a clear piece lets what is behind the picture through, and nothing of it stays in the studio. The contract is
// .buildloop/spec/cad-44.md.
import { test, expect, says } from './support/files.js';
import { BOTH, KIT, build, choose, piece, scene, shoot } from './support/print.js';
import { COLOR } from './support/studio.js';
import { run as command } from './support/steps.js';
import { quiet } from './support/render.js';

const SHOTS = process.env.PRINT_SHOTS;
const skipWithout = async (studio, renderer) =>
  test.skip(renderer === 'webgpu' && (await studio.diag()).backend !== 'WebGPU', 'This machine has no WebGPU.');
const spot = (image, { x, y }) => [Math.round(x), Math.round(y)];
const levels = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));

for (const [renderer, name] of BOTH)
  for (const flat of [false, true])
    test(`only the pieces are in it, as they are on the plate, in the ${flat ? 'flat' : 'usual'} camera, on ${name}`, async ({
      studio,
      page,
    }) => {
      await studio.open({ project: KIT, renderer });
      await skipWithout(studio, renderer);
      if (flat) await studio.press('o');
      await quiet(studio);
      const before = await scene(page),
        opaque = await shoot(studio);
      await choose(studio, ['png:clear']);
      await says(studio, '1440 × 900 pixels, only the pieces, with nothing behind them.');
      const clear = await shoot(studio);
      await says(studio, 'Snapshot downloaded: 1440 × 900, transparent');
      expect(await scene(page)).toEqual({ ...before, view: { ...before.view, clear: true } });

      for (const [x, y] of [
        [0, 0],
        [1439, 0],
        [0, 899],
        [1439, 899],
      ])
        expect([...clear.at(x, y), clear.weight(x, y)], `the corner at ${x}, ${y}`).toEqual([0, 0, 0, 0]);
      // The bare plate, its studs and the grid.
      const { camera } = await studio.diag();
      expect(camera.projection).toBe(flat ? 'orthographic' : 'perspective');
      for (const [x, z] of [
        [10, 10],
        [-12, 9],
        [0.5, 12.5],
      ])
        expect(clear.weight(...spot(clear, await studio.screen(x, 0, z))), `the plate at ${x}, ${z}`).toBe(0);
      // Between the studs on top of two solid pieces and a metal one.
      for (const at of [
        [-6, 6, -1],
        [-1, 3, 1],
      ]) {
        const p = spot(clear, await studio.screen(...at));
        expect(clear.weight(...p), `piece at ${at}`).toBe(255);
      }
      const solid = spot(clear, await studio.screen(-6, 6, -1));
      expect(levels(clear.at(...solid), opaque.at(...solid))).toBeLessThanOrEqual(2);
    });

for (const [renderer, name] of BOTH)
  test(`an edge has the colour of its piece and carries none of the background, on ${name}`, async ({
    studio,
    page,
  }) => {
    // A light one and a strong one, before a background that is dark.
    await studio.open({
      renderer,
      project: build([piece('a', 'b24', -6, 0, 0, COLOR.snow), piece('b', 'b24', 2, 0, 0, COLOR.coral)]),
    });
    await skipWithout(studio, renderer);
    await choose(studio, ['png:2', 'png:clear']);
    const before = await shoot(studio);
    if (SHOTS) (await import('node:fs')).writeFileSync(`${SHOTS}/edges-${renderer}.png`, before.bytes);
    // Whatever is behind the build in the studio, the picture is the same one.
    await page.evaluate(async () => {
      const { world } = await import('./src/studio/stage.js');
      world.scene.background.set('#ff0000');
      world.scene.fog.color.set('#ff0000');
    });
    expect((await shoot(studio)).bytes.equals(before.bytes)).toBe(true);
    // In a light that is the same from all sides the bevels have the colour of the faces, and what else an edge has is a halo.
    await page.evaluate(async () => {
      const { world } = await import('./src/studio/stage.js');
      world.sky.color.set('#ffffff');
      world.sky.groundColor.set('#ffffff');
      world.sun.intensity = world.fill.intensity = 0;
    });
    const image = await shoot(studio);
    const edges = [];
    for (let y = 3; y < image.height - 3; y++)
      for (let x = 3; x < image.width - 3; x++) {
        const weight = image.weight(x, y);
        // In a thin one the eight bits a colour has are too few to say what it was.
        if (weight < 60 || weight > 200) continue;
        const off = [];
        for (let dy = -3; dy <= 3; dy++)
          for (let dx = -3; dx <= 3; dx++)
            if (image.weight(x + dx, y + dy) === 255) off.push(levels(image.at(x, y), image.at(x + dx, y + dy)));
        if (!off.length) continue;
        edges.push(Math.min(...off));
      }
    // A quarter of a pixel has its colour in steps of four, a bevel has some gloss, and a card that draws in software gets the
    // odd one of them darker. A dark fringe would have most of them off, by about a hundred.
    expect(edges.length).toBeGreaterThan(300);
    const far = edges.filter((levels) => levels >= 20);
    expect(far.length / edges.length, 'the share of edges that is off').toBeLessThan(0.03);
    expect(Math.max(...edges), 'levels between an edge and the piece beside it').toBeLessThan(60);
  });

for (const [renderer, name] of BOTH)
  test(`what is behind the picture shows through a clear piece with the weight it has, and not through metal, on ${name}`, async ({
    studio,
  }) => {
    const sides = [undefined, 'transparent', 'metallic'].map((finish, i) =>
      piece(`p${i}`, 'b24', -9 + 7 * i, 0, 0, COLOR.coral, finish && { finish }),
    );
    // One behind a clear brick shows through it, and there nothing else does.
    await studio.open({ renderer, project: build([...sides, piece('back', 'b24', -2, 0, -2, COLOR.azure)]) });
    await skipWithout(studio, renderer);
    const opaque = await shoot(studio);
    await choose(studio, ['png:clear']);
    const clear = await shoot(studio),
      face = async (x, y = 1.5, z = 2) => spot(clear, await studio.screen(x, y, z)),
      [solid, glass, metal] = [await face(-7), await face(1.6, 0.6), await face(7)];
    expect(clear.weight(...solid)).toBe(255);
    expect(clear.weight(...metal)).toBe(255);
    expect(levels(clear.at(...metal), opaque.at(...metal)), 'metal keeps what it reflects').toBeLessThanOrEqual(2);
    // Its near side alone would have 0.55, and its near and its far one 0.8.
    const weight = clear.weight(...glass) / 255;
    expect(weight).toBeGreaterThan(0.5);
    expect(weight).toBeLessThan(0.97);
    // Coral, not a coral that is mixed with the dark of the studio.
    const [r, g, b] = clear.at(...glass);
    expect(r, `${[r, g, b]}`).toBeGreaterThan(g + 60);
    expect(r).toBeGreaterThan(b + 60);
    expect(r).toBeGreaterThan(opaque.at(...glass)[0]);
    // Through its top, onto the azure one behind: that is all there.
    const both = spot(clear, await studio.screen(0, 2.2, 0));
    expect(clear.weight(...both)).toBe(255);
  });

test('X-ray lets it through as well, and the shadows of the studio are as before though they were due', async ({
  studio,
  page,
}) => {
  await studio.open({ project: KIT });
  await choose(studio, ['png:clear']);
  await studio.press('Escape');
  await studio.press('x');
  const seen = await shoot(studio),
    [x, y] = spot(seen, await studio.screen(-6, 6, -1));
  expect(seen.weight(x, y)).toBeGreaterThan(60);
  expect(seen.weight(x, y)).toBeLessThan(250);
  await says(studio, 'Snapshot downloaded: 1440 × 900, transparent, X-ray on');
  await studio.press('x');
  // An edit and the picture in one task: the sun's map is drawn while the plate is away.
  const view = { x: 0, y: 200, width: 1440, height: 700 },
    coming = page.waitForEvent('download');
  await page.evaluate(async () => {
    const { model } = await import('./src/studio/stage.js'),
      { photo } = await import('./src/studio/files.js');
    await new Promise(requestAnimationFrame);
    model.add({ part: 'b24', x: -6, y: 0, z: 8, r: 0, color: '#ef6454' });
    photo();
  });
  await coming;
  await studio.pointerAway();
  await quiet(studio);
  const after = await page.screenshot({ clip: view });
  await page.evaluate(async () => {
    const { world } = await import('./src/studio/stage.js');
    world.recast();
    world.dirty = true;
  });
  await quiet(studio);
  expect(after.equals(await page.screenshot({ clip: view }))).toBe(true);
});

test('it is kept for the next visit, goes off again, and an empty plate gives an empty picture', async ({
  studio,
  page,
}) => {
  const prefs = () => page.evaluate(() => JSON.parse(localStorage.getItem('bricklab.view.v1')));
  await studio.open();
  await choose(studio, ['png:clear']);
  expect(await prefs()).toEqual({ light: 'workshop', clear: true });
  await studio.reload();
  const { weight } = await shoot(studio, () => command(studio, 'png'));
  for (const [x, y] of [
    [720, 450],
    [100, 800],
  ])
    expect(weight(x, y)).toBe(0);
  await choose(studio, ['png:clear']);
  expect(await prefs()).toEqual({ light: 'workshop' });
  expect((await shoot(studio)).weight(720, 450)).toBe(255);
});
