// The parts that came with file versions 3 and 7, on screen: a build round each family (LATER in tests/fixtures/index.js) in the
// studio, held to its picture, and seen from four sides on both renderers. That each part can be taken from its tab and
// placed is in build.spec.js, and that it is picked by its own shape in pick.spec.js.
import { openOn } from './support/pick.js';
import { test, expect, labels, picture, letMessageGo, messageUp, stopClock } from './support/visual.js';
import { LATER, dataOf } from '../tests/fixtures/index.js';
import { COLORS, fullName, part as partOf } from '../dist/src/model.js';

// The middle of the window, clear of the panels, the bars and the toolbar.
const STAGE = { x: 290, y: 130, width: 850, height: 560 };
// Bit for bit on a Mac, and one level and a few pixels on CI's machines: see MATCH in support/visual.js.
const MATCH = process.platform === 'darwin' ? { threshold: 0 } : { threshold: 0.004, maxDiffPixels: 40 };
const WELCOME = 'Welcome back. Your build is right here.';

// Opens a family's build and takes the camera close to it, with nothing over the stage.
async function lookAt(studio, file, renderer) {
  const data = dataOf(file);
  await openOn(studio, renderer, { project: data });
  expect((await studio.diag()).project).toEqual(data);
  await studio.page.mouse.move(720, 420);
  for (let i = 0; i < 3; i++) {
    await studio.page.mouse.wheel(0, -240);
    await studio.frames();
  }
  await messageUp(studio, WELCOME);
  await letMessageGo(studio, WELCOME);
  await still(studio);
}
async function still(studio) {
  await studio.pointerAway();
  await studio.settled();
  await studio.frames(10);
  expect((await labels(studio)).join(' ')).not.toContain(WELCOME);
}
// A quarter turn round the build. A drag as long as the window is high is a whole turn.
async function quarter(studio) {
  await studio.drag({ x: 500, y: 640 }, { x: 500 + studio.viewport().height / 4, y: 640 }, { button: 'right' });
  await still(studio);
}

for (const { file } of LATER) {
  const family = file.split('-')[0];

  test(`the build of ${family} matches its picture`, async ({ studio }) => {
    await stopClock(studio);
    await lookAt(studio, file, 'webgl');
    await expect(studio.page).toHaveScreenshot(`${family}.png`, { ...MATCH, maxDiffPixelRatio: 0, clip: STAGE });
  });

  test(`${family} look the same from four sides on WebGPU as on WebGL`, async ({ studio }) => {
    test.slow();
    await stopClock(studio);
    const seen = {};
    for (const renderer of ['webgpu', 'webgl']) {
      await lookAt(studio, file, renderer);
      seen[renderer] = [];
      for (let side = 0; side < 4; side++) {
        if (side) await quarter(studio);
        seen[renderer].push(await picture(studio));
      }
    }
    for (const [side, one] of seen.webgpu.entries()) {
      const other = seen.webgl[side];
      let off = 0;
      for (let y = STAGE.y; y < STAGE.y + STAGE.height; y++)
        for (let x = STAGE.x; x < STAGE.x + STAGE.width; x++) {
          const is = other.at(x, y);
          if (one.at(x, y).some((level, channel) => Math.abs(level - is[channel]) > 24)) off++;
        }
      expect(off / (STAGE.width * STAGE.height), `how much differs from side ${side}`).toBeLessThan(0.01);
    }
  });
}

test('a click into a panel or an arch goes by the way the view looks, and puts the piece in the opening', async ({
  studio,
}) => {
  const color = COLORS[0][1],
    bricks = [0, 1, 2, 3].flatMap((r) => [
      { id: `panel${r}`, part: 'pn122', x: r * 5 - 9, y: 0, z: -4, r, color },
      { id: `arch${r}`, part: 'a162', x: r * 7 - 13, y: 0, z: 3, r, color },
    ]);
  await studio.open({
    project: { format: 'bricklab', version: 3, name: 'Openings', bricks },
    settings: { gravity: false },
  });
  await studio.click('part:b12');
  await studio.pointerAway();
  // Where the way the view looks makes a difference, by a ray worked out here from the camera.
  const { at, spot, hits } = await studio.page.evaluate(async () => {
    const { world, model, state } = await import('./src/studio/stage.js'),
      { solve } = await import('./src/snap.js'),
      T = await import('three'),
      ray = new T.Raycaster(),
      found = { hits: 0 };
    for (let y = 200; y < 700; y += 4)
      for (let x = 300; x < 1100; x += 4) {
        const hit = world.hit(x, y);
        if (!hit?.id) continue;
        found.hits++;
        ray.setFromCamera(new T.Vector2((x / innerWidth) * 2 - 1, (-y / innerHeight) * 2 + 1), world.camera);
        const { x: dx, y: dy, z: dz } = ray.ray.direction,
          asked = {
            part: state.part,
            r: state.rotation,
            color: state.color,
            target: model.piece(hit.id),
            point: hit.point,
            ignore: null,
            offset: 0,
            raw: false,
          },
          along = solve(model, { ...asked, dir: { x: dx, y: dy, z: dz } }),
          without = solve(model, { ...asked, dir: null }),
          back = solve(model, { ...asked, dir: { x: -dx, y: -dy, z: -dz } }),
          differs = (o) => ['x', 'y', 'z'].some((k) => o.spot[k] !== along.spot[k]);
        if (!found.at && along.ok && along.spot.y < 5 && differs(without) && differs(back))
          Object.assign(found, { at: { x, y }, spot: { ...along.spot } });
      }
    return found;
  });
  expect(hits).toBeGreaterThan(100);
  expect(at, 'a point where it matters').toBeTruthy();
  await studio.page.mouse.move(at.x, at.y);
  await studio.frames();
  await studio.page.mouse.click(at.x, at.y);
  const d = await studio.until((now) => now.pieces === bricks.length + 1, 'the piece to go in');
  expect(d.project.bricks.at(-1)).toMatchObject({ part: 'b12', ...spot });
});

test('a pane and a leaf go into the frames that the pointer looks through, turned to fit, and one undo takes each back', async ({
  studio,
}) => {
  const color = COLORS[0][1],
    project = {
      format: 'bricklab',
      version: 7,
      name: 'House',
      bricks: [
        { id: 'window', part: 'wf43', x: -6, y: 0, z: 0, r: 0, color },
        { id: 'door', part: 'df46', x: 3, y: 0, z: -2, r: 1, color },
      ],
      plate: 32,
    };
  await studio.open({ project, settings: { gravity: true } });
  await studio.click('category:Walls');
  for (const [part, frame, middle] of [
    ['wp43', 'window', [-4, 4.5, 0.5]],
    ['dl46', 'door', [3.5, 9, 0]],
  ]) {
    const before = await studio.bricks();
    await studio.click(`part:${part}`);
    // Through the middle of the opening the pointer is on the plate behind the frame.
    await studio.hoverWorld(...middle);
    await expect
      .poll(async () => (await labels(studio)).join(' '))
      .toContain(`Stands in ${fullName(partOf(project.bricks.find((b) => b.id === frame).part))}`);
    await studio.clickWorld(...middle);
    await studio.until((now) => now.pieces === before.length + 1, `${part} to go in`);
    const { x, z, r } = project.bricks.find((b) => b.id === frame);
    const placed = (await studio.bricks()).at(-1);
    expect(placed).toMatchObject({ part, x, y: 1, z });
    expect(placed.r % 2).toBe(r % 2);
    await studio.press('ControlOrMeta+z');
    await studio.until((now) => now.pieces === before.length, 'undo');
    await studio.press('ControlOrMeta+Shift+z');
    await studio.until((now) => now.pieces === before.length + 1, 'redo');
  }
});

// Windows with a pane in hand to click at them. `put` clicks at a place in the world and tells where the pane went, or
// null, and takes it back.
async function windows(studio, frames, cameras = []) {
  const { page } = studio,
    bricks = frames.map(([id, z]) => ({ id, part: 'wf43', x: -2, y: 0, z, r: 0, color: COLORS[0][1] })),
    views = cameras.map(([name, z]) => ({ id: name, name, position: [0.3, 2, z], target: [0.3, 1.8, 0] })),
    project = { format: 'bricklab', version: 7, name: 'House', plate: 32, bricks, cameras: views };
  await studio.open({ project, settings: { gravity: true } });
  await studio.click('category:Walls');
  await studio.click('part:wp43');
  return {
    async command(name) {
      await studio.press('ControlOrMeta+K');
      await page.keyboard.type(name);
      await page.keyboard.press('Enter');
      await studio.settled();
    },
    async put(...spot) {
      const { pieces } = await studio.diag();
      await studio.hoverWorld(...spot);
      await studio.clickWorld(...spot);
      await studio.frames(3);
      if ((await studio.diag()).pieces === pieces) return null;
      const { x, y, z } = (await studio.bricks()).at(-1);
      await studio.press('ControlOrMeta+z');
      return [x, y, z];
    },
  };
}
test('of two windows in a row a pane goes into the one in front, and with nothing behind it as well', async ({
  studio,
}) => {
  const { command, put } = await windows(
    studio,
    [
      ['front', 4],
      ['back', -4],
    ],
    [['Before', 30]],
  );
  await command('View: Before');
  for (const y of [2, 4.5, 7]) expect(await put(0.3, y, 4.5), `pointed ${y} plates up`).toEqual([-2, 1, 4]);
  // The flat camera looks level here, so its ray meets no ground.
  await studio.press('o');
  await command('Front view');
  expect(await put(0.3, 4.5, 4.5)).toEqual([-2, 1, 4]);
  expect(await put(9, 9, 4.5), 'beside the window there is nothing').toBeNull();
});
test('a window at the back of whoever looks is not meant', async ({ studio }) => {
  const { command, put } = await windows(
    studio,
    [
      ['back', -4],
      ['behind', 14],
    ],
    [['Between', 13.5]],
  );
  await command('View: Between');
  expect(await put(0.3, 4.5, -3.5)).toEqual([-2, 1, -4]);
});
test('a pane goes into no window that is hidden', async ({ studio }) => {
  const { command, put } = await windows(studio, [['front', 4]]);
  expect((await put(0.3, 0, 5.6))[1], 'close to it, while it is there').toBe(1);
  await studio.press('w');
  await studio.clickWorld(0, 9, 4.5);
  await command('Hide selection');
  expect((await studio.diag()).hiddenByHand).toBe(1);
  await studio.press('b');
  await studio.click('part:wp43');
  const lies = await put(0.3, 0, 5.6);
  expect(lies?.[1]).not.toBe(1);
});
