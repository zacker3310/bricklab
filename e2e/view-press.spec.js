// Presses and keys that meet the View panel, X-ray and the turntable halfway, and what each light and X-ray set.
import { test, expect, COLOR } from './support/studio.js';
import { piece, build } from './support/phone.js';
import { clickPiece } from './support/wheel.js';
import { palette, highlighted, pressPrint } from './support/panels.js';

const PAIR = build('Pair', [piece('a', 'b22', -4, 0, 0, COLOR.coral), piece('b', 'b22', 4, 0, 0, COLOR.azure)]);
const ids = (d) => d.zones.map((zone) => zone.id);

async function command(studio, name) {
  await studio.press('ControlOrMeta+K');
  await studio.page.keyboard.type(name);
  await expect(highlighted(studio.page)).toHaveText([name]);
  await studio.page.keyboard.press('Enter');
  await expect(palette(studio.page)).toHaveCount(0);
  await studio.frames();
}
async function turntable(studio) {
  await command(studio, 'Turntable');
  return studio.until((d) => d.view.turntable, 'the turntable');
}
// Something the scene holds, read in the page.
const scene = (studio, read) =>
  studio.page.evaluate(async (text) => {
    const { world } = await import('./src/studio/stage.js');
    return new Function('world', `return (${text})(world)`)(world);
  }, String(read));

for (const [name, start, stop] of [
  ['the turntable', turntable, 'Escape'],
  ['Steps', (studio) => studio.click('steps:open'), 'Escape'],
  ['the editing of steps', (studio) => studio.click('steps:open').then(() => studio.click('steps:edit')), 'Escape'],
])
  test(`a press begun during ${name} places nothing when it is let go after it`, async ({ studio, page }) => {
    await studio.open({ project: PAIR });
    await start(studio);
    await page.mouse.move(720, 560);
    await page.mouse.down();
    // The editor takes the first Esc and Steps the second.
    await page.keyboard.press(stop);
    if ((await studio.diag()).steps) await page.keyboard.press(stop);
    await studio.until((d) => !d.view.turntable && !d.steps, `${name} to end`);
    await page.mouse.up();
    await studio.frames();
    const d = await studio.diag();
    expect([d.pieces, d.history.undo]).toEqual([2, 0]);
    // The next press is one of the Build tool again.
    await studio.settled();
    await page.mouse.click(720, 560);
    await studio.until((now) => now.pieces === 3, 'a brick to be placed');
  });

test('a second press on Stop does nothing to what comes up under it', async ({ studio, page }) => {
  await studio.open({ project: PAIR });
  const d = await turntable(studio),
    { x, y, w, h } = d.zones[0];
  await page.mouse.dblclick(x + w / 2, y + h / 2);
  await studio.until((now) => !now.view.turntable, 'the turntable to stop');
  const after = await studio.diag();
  expect([after.tool, after.pieces, after.sheet, after.modal]).toEqual(['build', 2, false, null]);
});

test('holding X turns X-ray on once', async ({ studio, page }) => {
  await studio.open({ project: PAIR });
  await page.keyboard.down('x');
  for (let i = 0; i < 5; i++) await page.keyboard.down('x');
  await page.keyboard.up('x');
  expect((await studio.diag()).view.xray).toBe(true);
});

test('nothing looks at the build another way in the middle of a drag', async ({ studio, page }) => {
  await studio.open({ project: PAIR });
  await studio.press('w');
  await page.mouse.move(400, 700);
  await page.keyboard.down('Shift');
  await page.mouse.down();
  await page.mouse.move(500, 760, { steps: 3 });
  await page.keyboard.up('Shift');
  await page.keyboard.press('x');
  await studio.frames();
  expect((await studio.diag()).view.xray).toBe(false);
  await page.mouse.up();
});

test('Measure and the Move tool take the View panel’s place once they have something to say', async ({ studio }) => {
  await studio.open({ project: PAIR });
  await studio.press('m');
  await studio.click('view');
  await clickPiece(studio, 'a');
  expect((await studio.diag()).view.panel, 'one piece is no answer yet').toBe(true);
  await clickPiece(studio, 'b');
  let d = await studio.until((now) => now.measure.length === 2, 'the two pieces');
  expect(d.view.panel).toBe(false);

  await studio.press('w');
  await studio.click('view');
  await clickPiece(studio, 'a');
  d = await studio.until((now) => now.sel.length === 1, 'the piece to be selected');
  expect(d.view.panel).toBe(false);
  expect(ids(d)).toContain('xf:delete');
});

test('the turntable starts from rest, goes round what is shown, once in 24 seconds', async ({ studio }) => {
  await studio.open({ project: PAIR });
  await studio.press('w');
  await clickPiece(studio, 'b');
  await studio.until((now) => now.sel.length === 1, 'the piece to be selected');
  await command(studio, 'Hide Selection');
  // A pan that is still gliding when the turntable starts.
  await scene(studio, (world) => {
    world.controls._panOffset.set(3, 0, 0);
  });
  await turntable(studio);
  await studio.frames(30);
  const d = await studio.diag();
  expect(d.camera.target, 'round the middle of a, which is the only piece drawn').toEqual([
    expect.closeTo(-3, 2),
    expect.closeTo(0.6, 2),
    expect.closeTo(1, 2),
  ]);
  // OrbitControls goes round once a minute at a speed of 1.
  expect(await scene(studio, (world) => 60 / world.controls.autoRotateSpeed)).toBeCloseTo(24, 5);
  expect(await scene(studio, (world) => world.ghost.visible)).toBe(false);
});

test('each light sets every lamp, and Evening makes room for the long shadows of a tall build', async ({ studio }) => {
  await studio.open({ project: PAIR });
  await studio.click('view');
  const lamps = () =>
    scene(studio, ({ sky, sun, fill }) => ({
      sky: `#${sky.color.getHexString()}`,
      ground: `#${sky.groundColor.getHexString()}`,
      hemi: sky.intensity,
      sun: `#${sun.color.getHexString()}`,
      sunPower: sun.intensity,
      sunAt: sun.position.toArray(),
      fill: `#${fill.color.getHexString()}`,
      fillPower: fill.intensity,
    }));
  const lights = await studio.page.evaluate(async () => (await import('./src/view.js')).LIGHTS);
  for (const id of ['daylight', 'evening', 'flat', 'workshop']) {
    await studio.click('light:next');
    const { name, shade, ...wanted } = lights[id];
    expect(await lamps(), name).toEqual(wanted);
    const box = await scene(studio, (world) => {
      const { top, bottom, projectionMatrix: m } = world.sun.shadow.camera;
      return { shade: [top, bottom], height: 2 / m.elements[5] };
    });
    expect(box.shade, name).toEqual(shade);
    expect(box.height, `${name}: the camera of the shadows knows of it`).toBeCloseTo(box.shade[0] - box.shade[1], 3);
  }
  // The top of a tower as tall as the build space, seen from the evening sun, is inside what that camera draws.
  await studio.click('light:next');
  await studio.click('light:next');
  const tower = await scene(studio, (world) => {
    world.render(false);
    const { matrixWorldInverse: v, projectionMatrix: p } = world.sun.shadow.camera,
      at = (x, y, z) => world.camera.position.clone().set(x, y, z).applyMatrix4(v).applyMatrix4(p).y;
    return [at(0, 38.4, 0), at(-16, 38.4, -16), at(16, 38.4, 16), at(16, 0, 16), at(-16, 0, -16)];
  });
  for (const y of tower) expect(Math.abs(y)).toBeLessThanOrEqual(1);
});

for (const renderer of ['webgl', 'webgpu'])
  test(`X-ray is light work and shows dark pieces, also of a part that comes new: ${renderer}`, async ({ studio }) => {
    await studio.open({ project: PAIR, renderer });
    const look = () =>
      scene(studio, (world) => {
        const { material } = world,
          meshes = [...world.batches.values(), ...world.standIns.values()];
        return {
          opacity: material.opacity,
          glow: `#${material.emissive.getHexString()}`,
          shaded: [...new Set(meshes.map((mesh) => mesh.receiveShadow))],
        };
      });
    const rest = await look();
    expect(rest).toEqual({ opacity: 1, glow: '#000000', shaded: [true] });
    await studio.press('x');
    const on = { opacity: 0.35, glow: '#33465a', shaded: [false] };
    expect(await look()).toEqual(on);
    // Room for more pieces of a part means a new mesh for it.
    await scene(studio, (world) => void world.remesh('b22', 64));
    expect(await look()).toEqual(on);
    await studio.press('x');
    expect(await look()).toEqual(rest);
  });

test('printed steps are solid with X-ray on, and X-ray is on again after them', async ({ studio, page }) => {
  await page.addInitScript(() => (window.print = () => {}));
  await studio.open({ project: PAIR });
  await studio.press('x');
  await studio.click('steps:open');
  await page.evaluate(async () => {
    const { world } = await import('./src/studio/stage.js'),
      { readSoon } = world;
    window.e2eOpacity = [];
    // How solid the pieces are when the picture of a page is taken.
    world.readSoon = function (...args) {
      window.e2eOpacity.push(world.material.opacity);
      return readSoon.apply(world, args);
    };
  });
  await studio.click('steps:print');
  await pressPrint(page);
  const drawn = await page.evaluate(() => window.e2eOpacity);
  expect(drawn.length).toBeGreaterThan(0);
  expect([...new Set(drawn)]).toEqual([1]);
  expect((await studio.diag()).view.xray).toBe(true);
  expect(await scene(studio, (world) => world.material.opacity)).toBeLessThan(1);
});
