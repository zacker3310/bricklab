// The frames round the pieces that a step adds: on every colour of piece, on both renderers, through what is in front of
// them, on paper, and gone when Steps is left.
import { COLOR, expect, project } from './support/studio.js';
import { PAPER, test, onPaper, picture, pressPrint, printedPages } from './support/panels.js';
import { ON, run, stair } from './support/steps.js';
import { build, piece } from './support/phone.js';

const [LEFT, RIGHT, MIDDLE] = ['base-left', 'base-right', 'middle'];
const framed = async (studio) => (await studio.diag()).stepsView.framed;
const light = ([r, g, b]) => (r * 299 + g * 587 + b * 114) / 1000;
// The lightest and the darkest of the pixels in a square round a point of the scene.
async function round(studio, x, y, z, reach = 5) {
  const at = await studio.screen(x, y, z),
    side = 2 * reach + 1,
    all = (await picture(studio.page)).box({ x: at.x - reach, y: at.y - reach, w: side, h: side }).flat();
  all.sort((a, b) => light(a) - light(b));
  return { dark: light(all[0]), bright: light(all.at(-1)), all };
}
const amber = ([r, g, b]) => r > 190 && g > 140 && g < 225 && b < 130;
const white = ([r, g, b]) => r > 225 && g > 225 && b > 215;

for (const renderer of ['webgl', 'webgpu']) {
  // Its front top edge, half way: next to it in the picture are the piece itself and its neighbours.
  const EDGE = (x) => [x, 3.5, 1.05];
  test(`new pieces of every colour stand out by their frames (${renderer})`, async ({ studio }) => {
    const colours = [COLOR.sunflower, COLOR.snow, COLOR.ink, COLOR.coral],
      bricks = colours.map((color, i) => piece(`p${i}`, 'b22', -8 + 4 * i, 0, -1, color));
    await studio.open({ project: build('Colours', bricks), renderer });
    const plain = [];
    for (let i = 0; i < colours.length; i++) plain.push(await round(studio, ...EDGE(-7 + 4 * i)));
    await studio.click('steps:open');
    expect(await framed(studio)).toEqual({ step: 4, pick: 0, join: 0 });
    for (let i = 0; i < colours.length; i++) {
      const { dark, bright, all } = await round(studio, ...EDGE(-7 + 4 * i));
      expect(all.some(amber), `amber round ${colours[i]}`).toBe(true);
      // Light against dark at every one, whatever the piece is.
      expect(bright - dark, `the frame of ${colours[i]}`).toBeGreaterThan(110);
    }
    await studio.press('Escape');
    for (let i = 0; i < colours.length; i++) {
      const after = await round(studio, ...EDGE(-7 + 4 * i));
      expect(Math.abs(after.dark - plain[i].dark)).toBeLessThan(6);
      expect(Math.abs(after.bright - plain[i].bright)).toBeLessThan(6);
    }
  });

  test(`a new piece is found behind what is in front of it (${renderer})`, async ({ studio }) => {
    // A brick with a wall before it, seen from the front.
    const wall = [0, 3, 6, 9].map((y) => piece(`wall-${y}`, 'b18', -4, y, 4, COLOR.ink));
    const project = build(
      'Hidden',
      [...wall, piece('aside', 'b11', 10, 0, 8, COLOR.leaf), piece('behind', 'b22', -1, 0, -2, COLOR.coral)],
      {
        instructions: { steps: [{ ids: wall.map((b) => b.id) }, { ids: ['aside'] }, { ids: ['behind'] }] },
      },
    );
    await studio.open({ project, renderer });
    await run(studio, 'Front View');
    await studio.settled();
    await studio.click('steps:open');
    await studio.press('ArrowRight');
    const before = await round(studio, -1.05, 1.5, 0.05);
    await studio.press('ArrowRight');
    const through = await round(studio, -1.05, 1.5, 0.05);
    expect(through.bright - before.bright).toBeGreaterThan(25);
  });

  test(`a piece that is picked has a white frame (${renderer})`, async ({ studio }) => {
    await studio.open({ project: stair(), renderer });
    await studio.click('steps:open');
    await studio.press('ArrowRight');
    await studio.click('steps:edit');
    expect((await round(studio, -1, 6.5, 1.05)).all.some(amber)).toBe(true);
    await studio.clickWorld(...ON[MIDDLE]);
    expect(await framed(studio)).toEqual({ step: 0, pick: 1, join: 0 });
    await expect.poll(async () => (await round(studio, -1, 6.5, 1.05)).all.some(white)).toBe(true);
  });
}

test('a sub-build that joins has one frame, and a piece hidden by hand none', async ({ studio }) => {
  await studio.open({
    project: stair([
      { ids: [LEFT, RIGHT] },
      { ids: [MIDDLE], sub: 'a' },
      { ids: ['cap'], sub: 'a' },
      { attach: 'a', name: 'Post' },
    ]),
  });
  await studio.click('steps:open');
  expect(await framed(studio)).toEqual({ step: 2, pick: 0, join: 0 });
  for (let i = 0; i < 3; i++) await studio.press('ArrowRight');
  expect(await framed(studio)).toEqual({ step: 0, pick: 0, join: 1 });
  await studio.press('Escape');
  await studio.click('tool:transform');
  await studio.clickWorld(...ON[LEFT]);
  await run(studio, 'Isolate Selection');
  await studio.click('steps:open');
  expect(await framed(studio)).toEqual({ step: 1, pick: 0, join: 0 });
});

test('the frames cost two draws however many they are, and none outside Steps', async ({ studio }) => {
  const many = Array.from({ length: 200 }, (_, i) =>
    piece(`m${i}`, 'b11', -14 + (i % 20), 3 * Math.floor(i / 100), -5 + 2 * (Math.floor(i / 20) % 5), COLOR.coral),
  );
  const draws = async () => {
    await studio.open({
      project: build('Many', many, {
        instructions: { steps: [{ ids: many.slice(0, 2).map((b) => b.id) }, { ids: many.slice(2).map((b) => b.id) }] },
      }),
    });
    const calls = () =>
      studio.page.evaluate(async () => {
        const { world } = await import('./src/studio/stage.js');
        // With the frames and without them.
        const count = () => {
          world.anotherFrame();
          const before = world.renderer.info.render.drawCalls;
          world.render(false);
          return world.renderer.info.render.drawCalls - before;
        };
        // The first may draw the shadows anew.
        count();
        const all = count(),
          over = world.frameMeshes;
        for (const o of over) o.visible = false;
        const bare = count();
        for (const o of over) o.visible = true;
        world.dirty = true;
        return all - bare;
      });
    const outside = await calls();
    await studio.click('steps:open');
    const few = await calls();
    await studio.press('ArrowRight');
    expect(await framed(studio)).toEqual({ step: 198, pick: 0, join: 0 });
    const most = await calls();
    await studio.press('Escape');
    return { outside, few, many: most, after: await calls() };
  };
  expect(await draws()).toEqual({ outside: 0, few: 2, many: 2, after: 0 });
});

test('the frames are on paper and in no photo', async ({ studio }) => {
  await studio.page.addInitScript(() => (window.print = () => {}));
  await studio.open({ project: stair() });
  const photo = () =>
    studio.page.evaluate(async () => {
      const { world } = await import('./src/studio/stage.js');
      const blob = await world.capture();
      const image = await createImageBitmap(blob),
        c = new OffscreenCanvas(image.width, image.height).getContext('2d');
      c.drawImage(image, 0, 0);
      const { data } = c.getImageData(0, 0, image.width, image.height);
      let n = 0;
      for (let i = 0; i < data.length; i += 4)
        if (data[i] > 225 && data[i + 1] > 170 && data[i + 1] < 215 && data[i + 2] < 110) n++;
      return n;
    });
  await studio.click('steps:open');
  // The step that is showing has no yellow piece, so all the yellow there is would be the frames'.
  expect(await photo()).toBeLessThan(5);
  await studio.click('steps:print');
  await pressPrint(studio.page);
  const { views } = (await studio.diag()).booklet,
    edge = project(views[0], PAPER, onPaper(1, 3.5, 1.05)),
    near = Array.from({ length: 31 }, (_, i) => ({ x: edge.x, y: edge.y + i - 15 }));
  const [, first, second] = await printedPages(studio.page, near);
  // Averages of nine pixels, so the thin bar is a shade lighter there than on screen.
  const warm = ([r, g, b]) => r > 150 && g > 105 && g > b + 30 && r - g < 90;
  expect(first.pictures[0].colours.some(warm)).toBe(true);
  // The next step frames another piece, and this one no more.
  expect(second.pictures[0].colours.some(warm)).toBe(false);
});

for (const renderer of ['webgl', 'webgpu'])
  test(`going through the steps leaves nothing behind on the graphics card (${renderer})`, async ({ studio }) => {
    await studio.open({ project: stair(), renderer });
    await studio.click('steps:open');
    const held = () =>
      studio.page.evaluate(async () => {
        const { world } = await import('./src/studio/stage.js');
        return world.renderer.info.memory.attributes;
      });
    const there = async () => {
      await studio.press('ArrowRight');
      await studio.press('ArrowLeft');
      await studio.frames(3);
    };
    for (let i = 0; i < 3; i++) await there();
    const before = await held();
    for (let i = 0; i < 10; i++) await there();
    expect(await held()).toBe(before);
    await studio.press('Escape');
    await studio.frames(3);
    expect(await held()).toBeLessThan(before);
  });

test('the turntable shows the build and no frame', async ({ studio }) => {
  await studio.open({ project: stair() });
  await studio.click('steps:open');
  expect(await framed(studio)).toEqual({ step: 2, pick: 0, join: 0 });
  await run(studio, 'Turntable');
  expect((await studio.diag()).view.turntable).toBe(true);
  expect(await framed(studio)).toEqual({ step: 0, pick: 0, join: 0 });
});

test('pieces of a sub-build have their frames where the section plane cuts away the place they go to', async ({
  studio,
}) => {
  await studio.open({
    project: stair([{ ids: [LEFT, RIGHT] }, { ids: [MIDDLE, 'cap'], sub: 'a' }, { attach: 'a', name: 'Post' }]),
  });
  await run(studio, 'Section Plane');
  await studio.click('section:y');
  while (!(await studio.zone('section:less')).disabled) await studio.click('section:less');
  await studio.click('section:done');
  await studio.click('steps:open');
  await studio.press('ArrowRight');
  expect((await studio.diag()).stepsView.lowered).toBe(2);
  expect(await framed(studio)).toEqual({ step: 2, pick: 0, join: 0 });
});

for (const renderer of ['webgl', 'webgpu'])
  test(`two hundred new pieces that are clear are framed in one step, and leave nothing (${renderer})`, async ({
    studio,
  }) => {
    const bricks = Array.from({ length: 200 }, (_, i) => ({
      ...piece(
        `c${i}`,
        'b11',
        -15 + 3 * (i % 10),
        3 * Math.floor(i / 100),
        -15 + 3 * (Math.floor(i / 10) % 10),
        COLOR.azure,
      ),
      finish: 'transparent',
    }));
    const project = { ...build('Clear', bricks, { instructions: { steps: [{ ids: bricks.map((b) => b.id) }] } }) };
    await studio.open({ project, renderer });
    const before = await studio.settled(),
      // The front top edge of one at the front.
      plain = await round(studio, -14.5, 6.5, 13.05, 8);
    await studio.click('steps:open');
    expect(await framed(studio)).toEqual({ step: 200, pick: 0, join: 0 });
    expect((await round(studio, -14.5, 6.5, 13.05, 8)).all.some(amber)).toBe(true);
    expect(plain.all.some(amber)).toBe(false);
    await studio.press('Escape');
    const after = await studio.settled();
    expect(after.camera).toEqual(before.camera);
    expect((await round(studio, -14.5, 6.5, 13.05, 8)).all.some(amber)).toBe(false);
  });
