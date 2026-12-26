// The flat (orthographic) camera: that it shows what is looked at where and as large as it was, that every tool works in it,
// and that nothing but the picture on the screen knows of it. What is under a point is held to in pick.spec.js, and the
// sizes and the fog in tests/stage.test.js.
import { test, expect, COLOR, UNIT, project } from './support/studio.js';
import {
  build,
  piece,
  clickPiece,
  clickGround,
  handle,
  hold,
  release,
  arrowDrag,
  squareDrag,
  ringDrag,
} from './support/move.js';
import { spoken } from './support/catalog.js';
import { palette, paletteInput, highlighted, printedPages } from './support/panels.js';
import { download, decodePng, copyInHand } from './support/files.js';
import { quiet, screenColours, shows, takeUploads, total, wall, watchUploads } from './support/render.js';
import { countMaps, takeMaps, holdToForced, expectAsForced } from './support/shadow.js';
import { openOn } from './support/pick.js';

const PAIR = build([piece('a', 'b22', -4, 0, 0, COLOR.coral), piece('b', 'b22', 4, 0, 0, COLOR.azure)]);
const KIT = build([
  piece('coral', 'b22', -13, 0, -13, COLOR.coral),
  piece('azure', 'b22', 11, 0, -13, COLOR.azure),
  piece('leaf', 'b22', -9, 0, 3, COLOR.leaf),
  piece('high', 'b22', 3, 0, 3, COLOR.coral),
  piece('higher', 'b22', 3, 3, 3, COLOR.azure),
]);
const away = ({ position, target }) => Math.hypot(...position.map((v, i) => v - target[i]));
const spots = async (studio) =>
  Object.fromEntries((await studio.bricks()).map((b) => [b.id, [b.x, b.y, b.z, b.r].join()]));

async function command(studio, name) {
  await studio.press('ControlOrMeta+K');
  await expect(paletteInput(studio.page)).toBeFocused();
  await studio.page.keyboard.type(name);
  await expect(highlighted(studio.page)).toHaveText([name]);
  await studio.page.keyboard.press('Enter');
  await expect(palette(studio.page)).toHaveCount(0);
  await studio.frames();
}
async function flatten(studio, doc, options) {
  await studio.open({ project: doc, ...options });
  await studio.press('o');
  expect((await studio.diag()).camera.projection).toBe('orthographic');
}
// Turns the camera with the right button, from bare ground.
async function turn(studio, dx, dy) {
  const { page } = studio;
  await page.mouse.move(1150, 640);
  await page.mouse.down({ button: 'right' });
  await page.mouse.move(1150 + dx, 640 + dy, { steps: 4 });
  await page.mouse.up({ button: 'right' });
  return studio.settled();
}

test('O, the button and the command change it, the message says to what, and no edit is made', async ({ studio }) => {
  await studio.open({ project: PAIR });
  await studio.press('o');
  let d = await studio.diag();
  expect([d.camera.projection, d.toast]).toEqual(['orthographic', 'Orthographic camera']);
  await studio.click('view');
  expect(await spoken(studio.page, 'ortho')).toBe('Orthographic camera');
  await studio.click('ortho');
  d = await studio.diag();
  expect([d.camera.projection, d.toast]).toEqual(['perspective', 'Perspective camera']);
  await command(studio, 'Toggle orthographic camera');
  expect((await studio.diag()).camera.projection).toBe('orthographic');
  // Held down, the key repeats, and the build would jump to and fro.
  await studio.page.keyboard.down('o');
  for (let i = 0; i < 3; i++) await studio.page.keyboard.down('o');
  await studio.page.keyboard.up('o');
  await studio.frames();
  expect((await studio.diag()).camera.projection).toBe('perspective');
  await studio.click('steps:open');
  await studio.press('o');
  d = await studio.diag();
  expect([d.camera.projection, !!d.steps]).toEqual(['orthographic', true]);
  await studio.press('Escape');
  d = await studio.diag();
  expect([d.camera.projection, d.project, d.history]).toEqual(['orthographic', PAIR, { undo: 0, redo: 0 }]);
  await studio.reload();
  expect((await studio.diag()).camera.projection, 'a new visit').toBe('perspective');
});

for (const plate of [32, 0])
  test(`seen from almost level, the ground runs on under the build with no edge to it, in every light, on ${plate || 'the table'}`, async ({
    studio,
    page,
  }) => {
    const low = { id: 'low', name: 'Low', position: [0, 4, 55], target: [0, 2.2, 0], projection: 'orthographic' },
      higher = { ...low, id: 'higher', name: 'Higher', position: [0, 6, 55] };
    await studio.open({ project: { ...PAIR, version: 4, plate, cameras: [low, higher] } });
    await studio.press('v');
    const jumps = {};
    for (let light = 0; light < 4; light++) {
      for (const { name } of [low, higher]) {
        await command(studio, `View: ${name}`);
        await studio.pointerAway();
        await quiet(studio);
        const image = decodePng(await page.screenshot());
        let jump = 0;
        for (let y = 440; y < 745; y++)
          jump = Math.max(jump, ...image.at(1200, y).map((v, i) => Math.abs(v - image.at(1200, y - 4)[i])));
        // How many levels between points four pixels apart.
        if (jump > 8) jumps[`${(await studio.diag()).view.light}, ${name}`] = jump;
      }
      await studio.click('view');
      await studio.click('light:next');
      await studio.click('view');
    }
    expect(jumps).toEqual({});
  });

test('there and back leaves the camera where it was to the last digit, from any side', async ({ studio }) => {
  await studio.open({ project: PAIR });
  for (const [dx, dy] of [
    [137, -61],
    [-311, 90],
  ]) {
    // No glide is waited for: the controls go on from wherever the camera is.
    await studio.drag({ x: 1150, y: 640 }, { x: 1150 + dx, y: 640 + dy }, { button: 'right', steps: 3 });
    await studio.page.mouse.wheel(0, dx);
    await studio.frames();
    // In one breath, because the last bits of a camera at rest can go on flickering by themselves.
    const [before, flat, after] = await studio.page.evaluate(() => {
      const look = () => window.bricklabDiagnostics().camera,
        press = () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'o', bubbles: true })),
        seen = [look()];
      for (let i = 0; i < 2; i++) {
        press();
        seen.push(look());
      }
      return seen;
    });
    expect(flat).toEqual({ ...before, projection: 'orthographic' });
    expect(after).toEqual(before);
  }
  // And with frames drawn in between, from where the camera rests.
  const { camera } = await studio.settled();
  await studio.press('o');
  await studio.press('o');
  const after = (await studio.diag()).camera;
  expect(after.projection).toBe('perspective');
  for (const k of ['position', 'target'])
    camera[k].forEach((v, i) => expect(Math.abs(v - after[k][i])).toBeLessThan(1e-6));
});

for (const [renderer, name] of [
  ['webgl', 'WebGL 2'],
  ['webgpu', 'WebGPU'],
]) {
  test.describe(`on ${name}`, () => {
    test('every piece is drawn where a flat picture has it, and the middle stays as large', async ({ studio }) => {
      await openOn(studio, renderer, { project: KIT });
      await studio.press('o');
      await studio.press('v');
      await studio.pointerAway();
      await quiet(studio);
      // On the tops, close to the corners of the plate that they stand in, where a picture a little too large or too small
      // would be off the piece.
      const spots = [
        [COLOR.coral, [-12.85, 3, -12.85]],
        [COLOR.azure, [12.85, 3, -12.85]],
        [COLOR.leaf, [-8, 3, 4.85]],
        [COLOR.azure, [4.85, 6, 4.85]],
      ];
      const sample = async () => {
        const { camera } = await studio.settled(),
          points = spots.map(([, [x, y, z]]) => project(camera, studio.viewport(), [x, y * UNIT, z])),
          colours = await screenColours(studio.page, points);
        spots.forEach(([color, at], i) => expect(shows(colours[i], color), `${at}: ${colours[i]}`).toBe(true));
      };
      await sample();
      await studio.press('t');
      await studio.pointerAway();
      await quiet(studio);
      await sample();
    });

    // Three keeps shaders and buffers for each camera that draws a mesh. What one draws may not hang on whether the other
    // was there before it.
    test('a build is shaded the same whichever camera drew it first', async ({ studio, page }) => {
      const pixels = async () => {
        await studio.pointerAway();
        await quiet(studio);
        const png = decodePng(await page.screenshot({ clip: { x: 300, y: 200, width: 800, height: 450 } }));
        return png;
      };
      const drawn = async (first) => {
        await openOn(studio, renderer, { project: { ...KIT, bricks: [] } });
        if (first) await studio.press('o');
        await page.evaluate(
          async (bricks) => (await import('./src/studio/stage.js')).model.batch({ add: bricks }),
          KIT.bricks,
        );
        await studio.until((d) => d.pieces === KIT.bricks.length, 'the pieces');
        await studio.frames(4);
        if (first) await studio.press('o');
        await studio.until((d) => !d.toast, 'the message to go', { timeout: 15000 });
        return pixels();
      };
      const round = await drawn(false),
        after = await drawn(true);
      let off = 0;
      for (let y = 0; y < 450; y += 2)
        for (let x = 0; x < 800; x += 2) {
          const a = round.at(x, y),
            b = after.at(x, y);
          if (a.some((v, i) => Math.abs(v - b[i]) > 2)) off++;
        }
      expect(off, 'points that differ, of 90,000').toBeLessThan(20);
    });

    test('changing the camera draws no shadow again, and every frame has the shadows it should', async ({ studio }) => {
      await openOn(studio, renderer, { project: wall(40) });
      await studio.press('f');
      await quiet(studio);
      await countMaps(studio);
      await takeMaps(studio);
      await studio.press('o');
      await quiet(studio);
      await studio.press('o');
      await quiet(studio);
      const { maps, frames } = await takeMaps(studio);
      expect(maps).toBe(0);
      expect(frames).toBeGreaterThan(1);
      await holdToForced(studio);
      await studio.press('o');
      await studio.press('t');
      await expectAsForced(studio, 'flat');
    });

    // What was edited under one camera is there under the other, however the two take turns.
    test('edits and changes of the camera by turns: every frame shows the build as it is', async ({ studio, page }) => {
      await watchUploads(page);
      await openOn(studio, renderer, { project: wall(63) });
      await studio.press('w');
      await studio.press('o');
      await studio.press('o');
      await quiet(studio);
      await takeUploads(page);
      for (let i = 0; i < 6; i++) await studio.press('o');
      expect(total(await takeUploads(page), 'vertex'), 'changing the camera sends no piece').toBe(0);
      await holdToForced(studio);
      const [first] = await studio.bricks();
      await clickPiece(studio, first);
      for (const key of [
        'ArrowRight',
        'o',
        'ArrowRight',
        'ControlOrMeta+d',
        'o',
        'Delete',
        'o',
        'ControlOrMeta+z',
        'o',
      ])
        await studio.press(key);
      await expectAsForced(studio, 'taking turns');
      // The same build opened anew, seen the same way, looks as it does here.
      const seen = async () => {
        await studio.press('Escape');
        await studio.press('t');
        await studio.pointerAway();
        await studio.until((d) => !d.toast, 'the message to go', { timeout: 15000 });
        await quiet(studio);
        return page.screenshot({ clip: { x: 300, y: 120, width: 800, height: 560 } });
      };
      if ((await studio.diag()).camera.projection !== 'orthographic') await studio.press('o');
      const worked = decodePng(await seen());
      await studio.autosaved();
      await studio.reload();
      await studio.press('w');
      await studio.press('o');
      const fresh = decodePng(await seen());
      let off = 0;
      for (let y = 0; y < 560; y += 2)
        for (let x = 0; x < 800; x += 2) if (worked.at(x, y).some((v, i) => Math.abs(v - fresh.at(x, y)[i]) > 3)) off++;
      expect(off, 'points that differ, of 112,000').toBeLessThan(20);
    });
  });
}

test('in the flat camera Front, Back, Left and Right are level and Home and Top are as before', async ({ studio }) => {
  await flatten(studio, PAIR);
  await studio.click('view');
  const home = (await studio.settled()).camera;
  for (const [id, side, sign] of [
    ['view:front', 2, 1],
    ['view:back', 2, -1],
    ['view:left', 0, -1],
    ['view:right', 0, 1],
  ]) {
    await studio.click(id);
    const { camera } = await studio.settled();
    expect(Math.abs(camera.position[1] - 2.2), id).toBeLessThan(1e-9);
    expect(camera.position[side] * sign, id).toBeCloseTo(52.834, 2);
  }
  // Back to a camera that may not look level, which keeps to its lowest.
  await studio.press('o');
  const low = (await studio.settled()).camera;
  expect(low.position[1]).toBeGreaterThan(2.2 + 4);
  expect(away(low)).toBeCloseTo(52.834, 2);
  await studio.press('o');
  await studio.click('topview');
  expect((await studio.settled()).camera.position[1]).toBeCloseTo(52, 1);
  await studio.click('home');
  const { camera } = await studio.settled();
  for (const [i, v] of home.position.entries()) expect(camera.position[i]).toBeCloseTo(v, 6);
});

test('placing, stacking, the wheel, paint and undo work in it', async ({ studio }) => {
  await flatten(studio, PAIR);
  await studio.click('part:b22');
  await studio.hoverWorld(-3, 3, 9);
  await studio.clickWorld(2, 0, 9);
  let last = (await studio.bricks()).at(-1);
  expect([last.part, last.y]).toEqual(['b22', 0]);
  expect(Math.abs(last.x + 1 - 2) + Math.abs(last.z + 1 - 9)).toBeLessThanOrEqual(2);
  await studio.clickWorld(last.x + 1, 3, last.z + 1);
  const upper = (await studio.bricks()).at(-1);
  expect([upper.x, upper.y, upper.z]).toEqual([last.x, 3, last.z]);
  await studio.press('v');
  await clickPiece(studio, PAIR.bricks[0]);
  const { wheel, camera } = await studio.until((d) => d.wheel, 'the wheel');
  expect(wheel.id).toBe('a');
  // The wheel stands round the piece.
  const top = project(camera, studio.viewport(), [-3, 1.2, 1]);
  expect(Math.abs(wheel.x - top.x) + Math.abs(wheel.y - top.y)).toBeLessThan(3);
  await studio.clickSlot('rotate');
  await studio.press('Escape');
  await studio.press('ControlOrMeta+z');
  await studio.press('ControlOrMeta+z');
  await studio.press('ControlOrMeta+z');
  expect((await studio.diag()).project.bricks).toEqual(PAIR.bricks);
});

test('Tab finds the next spot for the piece in hand in it', async ({ studio }) => {
  await studio.open({ project: PAIR });
  const roundabout = async () => {
    await studio.hoverWorld(-3, 3, 1);
    const n = (await studio.diag()).spots;
    await studio.page.keyboard.press('Tab');
    await studio.frames();
    return [n, (await studio.diag()).spots];
  };
  const round = await roundabout();
  await studio.press('Escape');
  await studio.press('o');
  expect(await roundabout()).toEqual(round);
});

test('the arrows, the square and the ring of the gizmo move the selection in it', async ({ studio }) => {
  await flatten(studio, PAIR);
  await studio.press('w');
  await clickPiece(studio, PAIR.bricks[0]);
  await studio.until((d) => d.sel.length === 1 && d.gizmo.length, 'the gizmo');
  for (const [drag, wanted] of [
    [() => arrowDrag(studio, 'x', -3), '-7,0,0,0'],
    [() => arrowDrag(studio, 'z', 5), '-7,0,5,0'],
    [() => squareDrag(studio, 3, -2), '-4,0,3,0'],
    [() => ringDrag(studio, 1), '-4,0,3,1'],
  ]) {
    await hold(studio, await drag());
    await release(studio);
    expect((await spots(studio)).a).toBe(wanted);
  }
  const before = await spots(studio);
  await studio.press('ArrowRight');
  expect(await spots(studio)).not.toEqual(before);
  expect((await studio.diag()).history.undo).toBe(5);
});

test('seen level, only the handles that can be moved with are there, and they work', async ({ studio }) => {
  await flatten(studio, PAIR);
  await studio.press('w');
  await clickPiece(studio, PAIR.bricks[0]);
  await command(studio, 'Front view');
  const d = await studio.settled();
  expect(d.gizmo.map(({ id }) => id)).toEqual(['x', 'y']);
  await hold(studio, await arrowDrag(studio, 'x', -2));
  await release(studio);
  expect((await spots(studio)).a).toBe('-6,0,0,0');
  await command(studio, 'Left view');
  expect((await studio.settled()).gizmo.map(({ id }) => id)).toEqual(['y', 'z']);
  await studio.press('t');
  expect((await studio.settled()).gizmo.map(({ id }) => id)).toEqual(['x', 'z', 'xz', 'ring']);
  // The other camera has them all, from everywhere.
  await studio.press('o');
  expect((await studio.settled()).gizmo.map(({ id }) => id)).toEqual(['x', 'y', 'z', 'xz', 'ring']);
});

test('the gizmo is one size on screen, wherever in a flat picture it is', async ({ studio }) => {
  await flatten(studio, KIT);
  await studio.press('w');
  const sizes = [];
  for (const b of [KIT.bricks[1], KIT.bricks[2]]) {
    await studio.press('Escape');
    await clickPiece(studio, b);
    const { gizmo } = await studio.settled(),
      [from, to] = gizmo.find((h) => h.id === 'y').points;
    sizes.push(Math.hypot(to.x - from.x, to.y - from.y));
  }
  expect(sizes[0]).toBeCloseTo(sizes[1], 3);
  expect(sizes[0]).toBeGreaterThan(50);
});

test('the selection box and the lasso take what is inside them in it', async ({ studio, page }) => {
  await flatten(studio, KIT);
  await studio.press('w');
  const { camera } = await studio.settled(),
    at = (b) => project(camera, studio.viewport(), [b.x + 1, (b.y + 1.5) * UNIT, b.z + 1]),
    [, , leaf, high, higher] = KIT.bricks,
    points = [at(high), at(higher)],
    left = Math.min(...points.map((p) => p.x)) - 40,
    right = Math.max(...points.map((p) => p.x)) + 40,
    up = Math.min(...points.map((p) => p.y)) - 40,
    down = Math.max(...points.map((p) => p.y)) + 40;
  await page.keyboard.down('Shift');
  await hold(studio, [
    { x: left, y: up },
    { x: right, y: down },
  ]);
  await release(studio);
  await page.keyboard.up('Shift');
  expect((await studio.diag()).sel.toSorted()).toEqual(['high', 'higher']);
  await studio.press('j');
  const p = at(leaf);
  await hold(
    studio,
    [
      [-34, -34],
      [34, -34],
      [34, 34],
      [-34, 34],
      [-34, -28],
    ].map(([x, y]) => ({ x: p.x + x, y: p.y + y })),
    { steps: 2 },
  );
  await release(studio);
  expect((await studio.diag()).sel).toEqual(['leaf']);
});

// From close by, the camera that the controls move stands lower than the top of the tower, which the flat one still shows.
test('what is higher than the other camera stands is drawn and can be picked and looped', async ({ studio, page }) => {
  const tower = Array.from({ length: 30 }, (_, i) => piece(`t${i}`, 'b22', -1, i * 3, -1, COLOR.coral));
  await flatten(studio, build([...tower, piece('beside', 'b22', 3, 0, -1, COLOR.azure)]));
  await studio.press('w');
  await studio.press('t');
  await page.mouse.move(900, 300);
  for (let i = 0; i < 80; i++) await page.mouse.wheel(0, -600);
  const { camera } = await studio.settled();
  expect(camera.position[1]).toBeLessThan(88 * UNIT);
  const at = project(camera, studio.viewport(), [0, 0, 0]);
  await studio.page.mouse.click(at.x, at.y);
  await studio.frames();
  expect((await studio.diag()).sel).toEqual(['t29']);
  await studio.press('Escape');
  await studio.press('j');
  await hold(
    studio,
    [
      [-50, -50],
      [50, -50],
      [50, 50],
      [-50, 50],
      [-50, -44],
    ].map(([x, y]) => ({ x: at.x + x, y: at.y + y })),
    { steps: 2 },
  );
  await release(studio);
  expect((await studio.diag()).sel).toHaveLength(30);
});

test('Measure, a half stud and a piece in hand work in it', async ({ studio }) => {
  const jumper = build([piece('j', 'j12', 0, 0, 0, COLOR.snow), ...PAIR.bricks], { version: 5 });
  await flatten(studio, jumper);
  await studio.click('part:b11');
  await studio.clickWorld(0.8, 1, 0.3);
  const up = (await studio.bricks()).at(-1);
  expect([up.x, up.y, up.z, up.dx]).toEqual([0, 1, 0, 10]);
  await studio.press('m');
  await clickPiece(studio, PAIR.bricks[0]);
  await clickPiece(studio, PAIR.bricks[1]);
  expect((await studio.diag()).measure).toEqual(['a', 'b']);
  await studio.press('v');
  await clickPiece(studio, PAIR.bricks[1]);
  await studio.clickSlot('move');
  await studio.until((d) => d.carry?.mode === 'move', 'the piece in hand');
  await clickGround(studio, 5, 9);
  expect((await studio.bricks()).find((b) => b.id === 'b').z).toBeGreaterThan(5);
});

test('level with the ground nothing can be put down on it, and pointing there breaks nothing', async ({ studio }) => {
  await flatten(studio, PAIR);
  await command(studio, 'Front view');
  await studio.page.mouse.move(700, 560);
  await studio.page.mouse.click(700, 560);
  await studio.page.mouse.click(400, 250);
  await studio.frames();
  const d = await studio.diag();
  expect(d.project.bricks.slice(0, 2)).toEqual(PAIR.bricks);
  expect(d.pieces).toBe(2);
});

test('the wheel opens round a piece far from the middle, and a tower at the edge does not send Top further off', async ({
  studio,
}) => {
  const tower = Array.from({ length: 32 }, (_, i) => piece(`t${i}`, 'b22', 12, i * 3, -8, COLOR.coral));
  await flatten(studio, build([...tower, KIT.bricks[1]]));
  await studio.press('t');
  const { camera } = await studio.settled();
  expect(away(camera)).toBeCloseTo(49.8, 3);
  await studio.press('v');
  await clickPiece(studio, KIT.bricks[1]);
  const { wheel } = await studio.until((d) => d.wheel, 'the wheel'),
    top = project(camera, studio.viewport(), [12, 1.2, -12]);
  expect(Math.abs(wheel.x - top.x) + Math.abs(wheel.y - top.y)).toBeLessThan(3);
});

test('zoom, the wheel of the mouse and turning go by the same limits in it', async ({ studio, page }) => {
  await flatten(studio, PAIR);
  await page.mouse.move(900, 300);
  for (let i = 0; i < 30; i++) await page.mouse.wheel(0, 600);
  expect(away((await studio.settled()).camera)).toBeCloseTo(90, 3);
  for (let i = 0; i < 60; i++) await page.mouse.wheel(0, -600);
  expect(away((await studio.settled()).camera)).toBeCloseTo(13, 3);
  await studio.click('home');
  const before = away((await studio.settled()).camera);
  await studio.click('plus');
  expect(away((await studio.settled()).camera)).toBeLessThan(before);
  // As far down as it goes: level, and never under the ground.
  await turn(studio, 0, -500);
  await turn(studio, 0, -300);
  const { camera } = await studio.settled();
  expect(camera.position[1] - camera.target[1]).toBeGreaterThanOrEqual(-1e-9);
  expect(camera.position[1] - camera.target[1]).toBeLessThan(0.01);
});

for (const plate of [32, 64, 0])
  test(`a tower is framed to its top in it on ${plate || 'the table'}`, async ({ studio }) => {
    const bricks = Array.from({ length: 32 }, (_, i) => piece(`t${i}`, 'b22', -1, i * 3, -1, COLOR.coral));
    await flatten(studio, build(bricks, plate === 32 ? {} : { version: 4, plate }));
    for (const name of ['Reset view', 'Front view', 'Left view', 'Top view']) {
      await command(studio, name);
      for (const y of [0, 96]) {
        const at = await studio.screen(0, y, 0);
        expect(at.y, `${name}, ${y}`).toBeGreaterThan(0);
        expect(at.y, `${name}, ${y}`).toBeLessThan(studio.viewport().height);
      }
    }
    // From above, nothing leans out of a flat picture, so the camera need not go back for the tower.
    expect(away((await studio.settled()).camera)).toBeCloseTo((49.8 * Math.max(32, plate)) / 32, 0);
  });

test('the turntable goes round in it and X-ray shows through', async ({ studio }) => {
  await flatten(studio, KIT);
  await studio.click('view');
  await studio.click('xray');
  const before = (await studio.settled()).camera;
  await studio.click('turntable');
  await studio.until((d) => Math.abs(d.camera.position[0] - before.position[0]) > 2, 'the camera to go round');
  await studio.press('Escape');
  const d = await studio.settled();
  expect([d.view.turntable, d.view.xray, d.camera.projection]).toEqual([false, true, 'orthographic']);
  expect(away(d.camera)).toBeCloseTo(away(before), 6);
});

test('a Snapshot is as the screen shows the build, and the printed steps are as they always were', async ({
  studio,
  page,
}) => {
  await studio.open({ project: KIT });
  const shot = async () => (await download(studio, () => studio.click('photo'))).bytes,
    prints = async () => {
      await studio.click('steps:open');
      await studio.click('steps:print');
      const pages = await printedPages(page);
      await page.evaluate(() => document.querySelector('iframe').remove());
      await studio.press('Escape');
      return pages.flatMap((p) => p.pictures.map(({ digest }) => digest));
    };
  const round = await shot(),
    paper = await prints();
  expect(paper.length).toBeGreaterThan(1);
  await studio.press('o');
  const flat = await shot();
  expect(flat.equals(round)).toBe(false);
  expect(await prints()).toEqual(paper);
  expect((await studio.diag()).camera.projection).toBe('orthographic');
  await studio.press('o');
  expect((await shot()).equals(round)).toBe(true);
});

test('the picture on a card is the same whichever camera the builder has', async ({ studio, page }) => {
  await studio.open({ project: KIT });
  const card = () =>
    page.evaluate(async () => {
      const { world } = await import('./src/studio/stage.js'),
        { width, height, data } = await world.picture();
      return { width, height, sum: data.reduce((sum, v) => (Math.imul(sum, 31) + v) >>> 0, 7) };
    });
  const round = await card();
  expect(round.width).toBe(320);
  await studio.press('o');
  const before = (await studio.settled()).camera;
  expect(await card()).toEqual(round);
  const { camera } = await studio.diag();
  expect(camera).toEqual(before);
});

test('a copy in hand and a plate change keep the flat camera', async ({ studio }) => {
  await flatten(studio, PAIR);
  await copyInHand(studio);
  await studio.press('Escape');
  await studio.click('plate');
  await studio.click('plate:64');
  const d = await studio.until((now) => now.plate === 64, 'the plate');
  expect(d.camera.projection).toBe('orthographic');
  expect(away((await studio.settled()).camera)).toBeGreaterThan(110);
});

test('the ghost is where a click puts the piece, also when the camera changed under a mouse at rest', async ({
  studio,
  page,
}) => {
  await studio.open({ project: PAIR });
  await page.mouse.move(500, 650);
  await studio.frames();
  const ghost = () =>
    page.evaluate(async () => {
      const { session } = await import('./src/studio/stage.js'),
        { x, z } = session.candidate;
      return [x, z];
    });
  for (const key of ['o', 't', 'f', 'o']) {
    await studio.press(key);
    await studio.settled();
    const shown = await ghost();
    await page.mouse.down();
    await page.mouse.up();
    const put = (await studio.bricks()).at(-1);
    expect([put.x, put.z], `after ${key}`).toEqual(shown);
    await studio.press('ControlOrMeta+z');
    await page.mouse.move(500, 650);
  }
});

test('while a loop is drawn or a piece is dragged neither O nor a saved view moves the camera', async ({
  studio,
  page,
}) => {
  const door = { id: 'door', name: 'Door', position: [10, 6, 20], target: [1, 2, 3] };
  await studio.open({ project: { ...PAIR, cameras: [door] } });
  await studio.press('w');
  await studio.clickWorld(5, 3, 1);
  const { camera } = await studio.settled(),
    tryBoth = async (what) => {
      await studio.press('o');
      await page.evaluate(async () => (await import('./src/studio/actions.js')).action('cam:go:door'));
      expect((await studio.diag()).camera, what).toEqual(camera);
    },
    [grab] = handle(await studio.diag(), 'x');
  await page.mouse.move(grab.x, grab.y);
  await page.mouse.down();
  await page.mouse.move(grab.x + 30, grab.y + 8, { steps: 3 });
  await tryBoth('a drag');
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await studio.press('j');
  await page.mouse.move(400, 300);
  await page.mouse.down();
  await page.mouse.move(600, 340, { steps: 3 });
  await page.mouse.move(560, 500, { steps: 3 });
  await tryBoth('a loop');
  await page.mouse.up();
  await studio.press('o');
  expect((await studio.diag()).camera.projection).toBe('orthographic');
});
