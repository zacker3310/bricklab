// Making the booklet: that the studio goes on under it and is as it was afterwards, however it ends, that the screen shows
// none of its pictures, and that it goes to print on a press of its own. What the pages say is held to in
// tests/booklet.test.js.
import { COLOR, expect, project } from './support/studio.js';
import { clickPiece } from './support/wheel.js';
import { PAPER, test, onPaper, printFrame, pressPrint, printedPages, progress, textSeen } from './support/panels.js';
import { bookletHtml, bookletPages } from '../dist/src/booklet.js';
import { PARTS } from '../dist/src/model.js';
import { resolveSteps } from '../dist/src/step-plan.js';
import { ON, run, stair } from './support/steps.js';
import { call, listenForTools } from './support/tools.js';
import { build, piece } from './support/phone.js';

const BOTH = ['webgl', 'webgpu'];
const ASIDE = [
  { ids: ['base-left', 'base-right'], note: 'Press down', at: 'base-left' },
  { ids: ['middle'], sub: 'a' },
  { ids: ['cap'], sub: 'a', camera: { position: [9, 14, 20], target: [0, 1, 0], projection: 'orthographic' } },
  { attach: 'a', name: 'Roof' },
];
const EACH = Array.from({ length: 201 }, (_, i) =>
  piece(`p${i}`, 'b11', (i % 32) - 16, 0, Math.floor(i / 32), COLOR.coral),
);
const LONG = build('Long', EACH, { instructions: { steps: EACH.map(({ id }) => ({ ids: [id] })) } });
// Counts what is asked of the printer.
const counted = (page) =>
  page.addInitScript(() => {
    if (window.top === window) window.asked = 0;
    window.print = () => window.top.asked++;
  });
const asked = (page) => page.evaluate(() => window.asked);
// Everything about the scene and the studio that printing must leave alone.
const everything = (page) =>
  page.evaluate(async () => {
    const { model, state, world } = await import('./src/studio/stage.js'),
      { camera, controls, renderer, scene } = world,
      canvas = document.querySelector('#world');
    return JSON.parse(
      JSON.stringify({
        size: [canvas.width, canvas.height, renderer.getPixelRatio()],
        camera: [camera.position, camera.quaternion.toArray(), camera.near, camera.far, camera.aspect, controls.target],
        flat: world.flat,
        seen: world.seen,
        fog: [scene.fog.near, scene.fog.far, scene.background.getHex()],
        light: [world.lit.name, world.sun.position],
        hidden: [...world.hiddenSet].sort(),
        inHand: world.hidden ?? null,
        lowered: [...world.lowered],
        cut: world.cut,
        spread: world.spread,
        xray: [world.seeThrough, world.material.opacity],
        shown: scene.children.map((o) => o.visible),
        framed: world.framed,
        slots: [...world.batches].map(([name, mesh]) => [name, mesh.count]).filter(([, n]) => n),
        steps: state.steps && [state.steps.i, state.steps.list.length, state.steps.edit, state.steps.pick],
        sel: state.sel,
        view: { ...state.view },
        history: [model.past.length, model.future.length, model.revision],
        doc: model.serialize(),
      }),
    );
  });
// Has every picture of a page wait until the test lets it through, and no other picture, such as that of the build's card.
const gate = (page) =>
  page.evaluate(async () => {
    const { world } = await import('./src/studio/stage.js'),
      { topDown } = world;
    window.letThrough = 0;
    window.arrived = 0;
    world.topDown = async function (...args) {
      const [pixels, , , white] = args;
      if (!white) return topDown.apply(this, args);
      // It may fail while it is held here, where nobody has asked for it yet.
      Promise.resolve(pixels).catch(() => {});
      const mine = ++window.arrived;
      while (window.letThrough < mine) await new Promise((resolve) => setTimeout(resolve, 5));
      return topDown.apply(this, args);
    };
  });
const letThrough = (page, n) => page.evaluate((n) => (window.letThrough = n), n);
const arrives = (page, n) => expect.poll(() => page.evaluate(() => window.arrived)).toBe(n);
const cancel = (page) => progress(page).getByRole('button', { name: 'Cancel' }).click();
// Until no message is on the screen any more. The report calls one over by the clock, before the screen has let go of it.
const silent = async (studio) => {
  const said = () => studio.page.evaluate(async () => (await import('./src/studio/stage.js')).state.toast);
  await expect.poll(said, { timeout: 15_000 }).toBeFalsy();
  await studio.settled();
};
const skipWithout = async (studio, renderer) =>
  test.skip(renderer === 'webgpu' && (await studio.diag()).backend !== 'WebGPU', 'This machine has no WebGPU.');

for (const renderer of BOTH)
  for (const looking of ['as it opens', 'every way of looking'])
    test(`the screen shows no page and the studio is as it was, ${looking} (${renderer})`, async ({ studio, page }) => {
      await counted(page);
      await studio.open({ project: stair(ASIDE), renderer });
      await skipWithout(studio, renderer);
      if (looking !== 'as it opens') {
        for (const key of ['x', 'o']) await studio.press(key);
        await run(studio, 'Section Plane');
        await studio.click('section:done');
        await run(studio, 'Lighting');
        await studio.click('light:next');
        await studio.press('Escape');
      }
      await studio.click('steps:open');
      await studio.press('ArrowRight');
      const rest = [700, 100];
      await page.mouse.move(...rest);
      await silent(studio);
      const before = await everything(page),
        shot = await page.screenshot();
      expect(before.light[0] === 'Workshop', 'the light that pages are drawn in').toBe(looking === 'as it opens');
      await page.evaluate(() => {
        // Whatever goes to the screen's canvas: on WebGL a drawing or a wiping while no target is bound, on WebGPU its
        // texture, which has to be asked for in every frame that shows anything.
        const canvas = document.querySelector('#world'),
          gl = window.WebGL2RenderingContext.prototype,
          gpu = window.GPUCanvasContext?.prototype;
        window.onScreen = 0;
        window.inFrame = false;
        for (const call of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'clear']) {
          const real = gl[call];
          gl[call] = function (...args) {
            if (!window.inFrame && this.canvas === canvas && this.getParameter(this.DRAW_FRAMEBUFFER_BINDING) === null)
              window.onScreen++;
            return real.apply(this, args);
          };
        }
        if (gpu) {
          const real = gpu.getCurrentTexture;
          gpu.getCurrentTexture = function (...args) {
            if (!window.inFrame && this.canvas === canvas) window.onScreen++;
            return real.apply(this, args);
          };
        }
      });
      // The studio's own frames, which may come in between, show all of it with its controls.
      await page.evaluate(async () => {
        const { world } = await import('./src/studio/stage.js'),
          { tick } = world;
        window.frames = 0;
        world.tick = function (time) {
          window.inFrame = true;
          tick.call(world, time);
          window.inFrame = false;
        };
      });
      await studio.click('steps:print');
      const pages = await printedPages(page);
      expect(pages).toHaveLength(5);
      expect(await page.evaluate(() => window.onScreen)).toBe(0);
      expect(await everything(page)).toEqual(before);
      // The pointer is where the dialog's button was.
      await page.mouse.move(...rest);
      await silent(studio);
      await page.evaluate(async () => {
        const { world } = await import('./src/studio/stage.js');
        world.dirty = true;
      });
      await studio.frames(3);
      expect(await everything(page)).toEqual(before);
      expect((await page.screenshot()).equals(shot), 'the screen after it').toBe(true);
    });

test('Cancel at every page stops at once, prints nothing and leaves everything as it was', async ({ studio, page }) => {
  await counted(page);
  await studio.open({ project: stair(ASIDE) });
  await studio.click('steps:open');
  await studio.press('ArrowRight');
  await studio.settled();
  await gate(page);
  const before = await everything(page);
  let come = 0;
  // The cover and four steps.
  for (let at = 0; at < 5; at++) {
    await letThrough(page, come + at);
    await studio.click('steps:print');
    await arrives(page, come + at + 1);
    expect((await studio.diag()).booklet).toMatchObject({ state: 'drawing', done: at, of: 4 });
    if (at % 2) await page.keyboard.press('Escape');
    else await cancel(page);
    await expect(progress(page)).toHaveCount(0);
    await letThrough(page, 1000);
    expect((await studio.diag()).booklet).toBeNull();
    come += at + 1;
    await studio.frames(4);
    // No other page is drawn after it.
    await arrives(page, come);
    await expect(page.locator('iframe')).toHaveCount(0);
    expect(await everything(page)).toEqual(before);
  }
  // And when it is ready.
  await studio.click('steps:print');
  await expect(progress(page).getByRole('button', { name: 'Print' })).toBeFocused();
  expect((await studio.diag()).booklet.state).toBe('ready');
  await cancel(page);
  await expect(page.locator('iframe')).toHaveCount(0);
  expect(await asked(page)).toBe(0);
  expect(await everything(page)).toEqual(before);
});

for (const [width, height] of [
  [1440, 900],
  [820, 1180],
])
  test(`Cancel stays where it is as the last picture comes in, at ${width} by ${height}`, async ({ studio, page }) => {
    await counted(page);
    await page.setViewportSize({ width, height });
    await studio.open({ project: stair() });
    const button = progress(page).getByRole('button', { name: 'Cancel' });
    await gate(page);
    await run(studio, 'Print Instructions');
    await arrives(page, 1);
    // With no picture, with one, and when it is ready.
    const places = [await button.boundingBox()];
    await expect(progress(page).getByRole('button', { name: 'Print' })).toHaveCount(0);
    await letThrough(page, 1);
    await arrives(page, 2);
    places.push(await button.boundingBox());
    await letThrough(page, 1000);
    await expect(progress(page).getByRole('button', { name: 'Print' })).toBeVisible();
    places.push(await button.boundingBox());
    expect(places).toEqual([places[0], places[0], places[0]]);
    await page.mouse.click(places[0].x + places[0].width / 2, places[0].y + places[0].height / 2);
    await expect(progress(page)).toHaveCount(0);
    expect(await asked(page)).toBe(0);
  });

test('it goes to print on a press of its own, once, and again after that', async ({ studio, page }) => {
  await counted(page);
  await studio.open({ project: stair() });
  await studio.click('steps:open');
  await studio.click('steps:print');
  const go = progress(page).getByRole('button', { name: 'Print' });
  await expect(go).toBeVisible();
  await expect(progress(page)).toContainText('The Booklet Is Ready');
  await expect(printFrame(page).locator('section')).toHaveCount(4);
  expect(await asked(page)).toBe(0);
  // With the keyboard: the button has the focus.
  await page.keyboard.press('Enter');
  expect(await asked(page)).toBe(1);
  await studio.click('steps:print');
  await pressPrint(page);
  expect(await asked(page)).toBe(2);
  await expect(page.locator('iframe')).toHaveCount(1);
});

for (const renderer of BOTH)
  test(`the pictures are the pieces on white paper, all as large, and the cover has the whole build (${renderer})`, async ({
    studio,
    page,
  }) => {
    await counted(page);
    await studio.open({ project: stair(ASIDE), renderer });
    await skipWithout(studio, renderer);
    // Hidden by hand, and in the pictures all the same.
    await studio.press('w');
    await clickPiece(studio, 'cap');
    await run(studio, 'Hide');
    await studio.until((d) => d.hiddenByHand === 1, 'the cap to be hidden');
    await studio.click('steps:open');
    await studio.click('steps:print');
    await pressPrint(page);
    expect((await studio.diag()).booklet.size).toEqual([1600, 1200]);
    const corners = [
      { x: 3, y: 3 },
      { x: 1597, y: 3 },
      { x: 3, y: 1197 },
      { x: 1597, y: 1197 },
      { x: 800, y: 1180 },
    ];
    const pages = await printedPages(page, [...corners, onPaper(...ON.cap)]);
    expect(pages).toHaveLength(5);
    for (const { heading, pictures } of pages) {
      expect(pictures, heading).toHaveLength(1);
      expect([pictures[0].width, pictures[0].height], heading).toEqual([1600, 1200]);
      for (const colour of pictures[0].colours.slice(0, 5)) expect(Math.min(...colour), heading).toBeGreaterThan(250);
    }
    const [cover, one, , , last] = pages,
      // Of its own green, or that with the frame of the join over it. Paper is white.
      there = ({ pictures }) => pictures[0].colours[5][2] < 150;
    expect(cover.pictures[0].alt).toBe('Stair');
    expect([cover, one, last].map(there), 'the cap on the cover, in the first step and in the last').toEqual([
      true,
      false,
      true,
    ]);
    // The frames round what is new are in every step and not on the cover, whose yellow is that of a piece.
    const amber = await printFrame(page)
      .locator('img')
      .evaluateAll((all) =>
        all.map((image) => {
          const ink = new OffscreenCanvas(1600, 1200).getContext('2d');
          ink.drawImage(image, 0, 0);
          const { data } = ink.getImageData(0, 0, 1600, 1200);
          let n = 0;
          for (let i = 0; i < data.length; i += 4)
            if (Math.abs(data[i] - 244) < 12 && Math.abs(data[i + 1] - 199) < 14 && Math.abs(data[i + 2] - 71) < 30)
              n++;
          return n;
        }),
      );
    expect(amber[0], 'on the cover').toBeLessThan(amber[1] / 2);
    for (const n of amber.slice(1)) expect(n).toBeGreaterThan(500);
  });

// What the margins of 12 mm leave of each paper, in millimetres, upright and on its side.
const PAPERS = [
  ['A4', 186, 273],
  ['Letter', 191.9, 255.4],
].flatMap(([format, width, height]) => [
  { format, landscape: false, width, height },
  { format, landscape: true, width: height, height: width },
]);
const DRAWN = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1200"/>')}`;
// As many kinds of parts, those with the longest names first.
const kindsOf = (n) =>
  [...PARTS]
    .sort((a, b) => b.name.length - a.name.length)
    .slice(0, n)
    .map(({ id }, i) => piece(`p${i}`, id, 0, i * 9, 0, COLOR.azure));
const laidOut = (name, bricks, steps) => {
  const list = resolveSteps(bricks, { steps });
  return bookletHtml(bookletPages({ name, bricks }, list), { cover: DRAWN, steps: list.map(() => DRAWN) });
};

for (const { format, landscape, width, height } of PAPERS) {
  const paper = `${format}${landscape ? ' on its side' : ''}`;

  test(`no step and no cover is taller than a page of ${paper}, with everything in it at its longest`, async ({
    page,
  }) => {
    const wide = 'W'.repeat(60),
      mm = (n) => Math.floor((n * 96) / 25.4);
    await page.emulateMedia({ media: 'print' });
    await page.setViewportSize({ width: mm(width), height: mm(height) });
    for (const kinds of [1, 14, 15, 30, 45]) {
      const bricks = kindsOf(kinds),
        steps = [
          { ids: bricks.map(({ id }) => id), sub: 'a', note: 'W'.repeat(140) },
          { attach: 'a', name: wide },
        ];
      await page.setContent(laidOut(wide, bricks, steps));
      for (const what of ['.front', '.sub']) {
        const box = await page.locator(what).boundingBox();
        expect((box.height * 25.4) / 96, `${what} with ${kinds} kinds`).toBeLessThan(height);
      }
    }
  });

  test(`the cover, the parts and a step are a page each on ${paper}`, async ({ page }) => {
    const name = 'A lighthouse on a rock, with a keeper’s cottage and a boat';
    for (const kinds of [1, 14, 45]) {
      const bricks = kindsOf(kinds);
      await page.setContent(laidOut(name, bricks, [{ ids: bricks.map(({ id }) => id), note: 'Press down firmly' }]));
      const file = (await page.pdf({ format, landscape })).toString('latin1');
      expect(file.match(/\/Type \/Page\b/g), `${kinds} kinds`).toHaveLength(3);
    }
  });
}

test('a ring stands on the piece that a note is about, and on no other page', async ({ studio, page }) => {
  await counted(page);
  await studio.open({ project: stair(ASIDE) });
  await studio.click('steps:open');
  await studio.click('steps:print');
  await pressPrint(page);
  const { views } = (await studio.diag()).booklet,
    // The middle of the top of the piece, and from there out to both sides.
    { x, y } = project(views[0], PAPER, onPaper(-1, 3, 0)),
    line = Array.from({ length: 101 }, (_, i) => ({ x: x + i - 50, y }));
  const dark = (step) => {
    const at = line.flatMap((_, i) => (Math.max(...step.pictures[0].colours[i]) < 60 ? [i - 50] : []));
    return [-42, -26, 26, 42].filter((edge) => at.some((v) => Math.abs(v - edge) < 5)).length;
  };
  const [, first, , , last] = await printedPages(page, line);
  // The inner and the outer edge of the ring, on both sides.
  expect([dark(first), dark(last) < 4]).toEqual([4, true]);
});

test('where a kept view cuts a piece off there is no line', async ({ studio, page }) => {
  await counted(page);
  const camera = { position: [-4, 1, 20], target: [-4, 1, 0] },
    row = [0, 4, 8].map((at) => piece(`r${at}`, 'b24', at, 0, 0, COLOR.coral)),
    // What the step adds is out of the picture, and so are its frames.
    steps = [{ ids: row.map(({ id }) => id) }, { ids: ['far'], camera }];
  await studio.open({
    project: build('Row', [...row, piece('far', 'b22', -16, 0, -14, COLOR.leaf)], { instructions: { steps } }),
  });
  await studio.click('steps:open');
  await studio.click('steps:print');
  await pressPrint(page);
  // How many of the last pixels of the rows are of the piece, and how many are grey.
  const edge = await printFrame(page)
    .locator('img')
    .last()
    .evaluate((image) => {
      const ink = new OffscreenCanvas(1600, 1200).getContext('2d');
      ink.drawImage(image, 0, 0);
      const { data } = ink.getImageData(1599, 0, 1, 1200);
      let red = 0,
        grey = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i] > data[i + 1] + 60) red++;
        else if (data[i] < 200) grey++;
      }
      return { red, grey };
    });
  expect(edge.red).toBeGreaterThan(50);
  // The line above the piece and that below it end there.
  expect(edge.grey).toBeLessThan(30);
});

test('a white piece has a line round it on white paper', async ({ studio, page }) => {
  await counted(page);
  await studio.open({ project: build('White', [piece('a', 'b24', 0, 0, 0, COLOR.snow)]) });
  await studio.click('steps:open');
  await studio.click('steps:print');
  await pressPrint(page);
  // On the cover, which has no frames: how dark the first thing is that is met from each side, along the middle row.
  const met = await printFrame(page)
    .locator('img')
    .first()
    .evaluate((image) => {
      const ink = new OffscreenCanvas(1600, 1200).getContext('2d');
      ink.drawImage(image, 0, 0);
      const { data } = ink.getImageData(0, 600, 1600, 1),
        row = Array.from({ length: 1600 }, (_, x) => data[x * 4]),
        first = row.findIndex((v) => v < 235),
        last = row.findLastIndex((v) => v < 235);
      return [Math.min(...row.slice(first, first + 6)), Math.min(...row.slice(last - 5, last + 1))];
    });
  for (const v of met) expect(v).toBeLessThan(150);
});

test('two presses at once make one booklet', async ({ studio, page }) => {
  await counted(page);
  await studio.open({ project: stair() });
  await studio.click('steps:open');
  await studio.clickInTurn('steps:print', 'steps:print');
  await expect(progress(page)).toHaveCount(1);
  await pressPrint(page);
  await expect(page.locator('iframe')).toHaveCount(1);
  expect(await asked(page)).toBe(1);
});

test('the palette prints without Steps, and says when there is nothing to print', async ({ studio, page }) => {
  await counted(page);
  await studio.open({ project: stair() });
  await run(studio, 'Print Instructions');
  expect((await printedPages(page)).map(({ heading }) => heading)).toEqual([
    'Stair',
    'Step 1 of 3',
    'Step 2 of 3',
    'Step 3 of 3',
  ]);
  expect((await studio.diag()).steps).toBeNull();
  await run(studio, 'New Build');
  await studio.until((d) => d.pieces === 0, 'an empty plate');
  await run(studio, 'Print Instructions');
  expect(await textSeen(studio)).toContain('There is nothing to build yet');
  await expect(progress(page)).toHaveCount(0);
});

for (const [what, change] of [
  ['an edit by an assistant', (studio) => call(studio, 'edit_brick_build', { remove: ['cap'] })],
  ['an undo', ({ page }) => page.evaluate(async () => (await import('./src/studio/stage.js')).model.undo())],
  [
    'another build',
    ({ page }) =>
      page.evaluate(async () => {
        const { openNew } = await import('./src/studio/builds.js');
        await openNew({ format: 'bricklab', version: 1, name: 'Other', bricks: [] });
      }),
  ],
])
  test(`${what} while it is made ends it, and says so`, async ({ studio, page }) => {
    await counted(page);
    await listenForTools(page);
    await studio.open({ project: stair() });
    await call(studio, 'add_build_bricks', { bricks: [{ part: 'b22', x: 6, y: 0, z: 6, r: 0, color: COLOR.azure }] });
    await studio.click('steps:open');
    await gate(page);
    await studio.click('steps:print');
    await arrives(page, 1);
    await change(studio);
    await expect(progress(page)).toHaveCount(0);
    await letThrough(page, 1000);
    await studio.frames(4);
    expect(await textSeen(studio)).toContain('The build changed. Print again.');
    await arrives(page, 1);
    await expect(page.locator('iframe')).toHaveCount(0);
    expect(await asked(page)).toBe(0);
  });

test('a window that changes its size while it is made keeps the new one', async ({ studio, page }) => {
  await counted(page);
  await studio.open({ project: stair() });
  await studio.click('steps:open');
  await gate(page);
  await studio.click('steps:print');
  await arrives(page, 1);
  await page.setViewportSize({ width: 900, height: 700 });
  await letThrough(page, 1000);
  await printedPages(page);
  expect(
    await page.evaluate(() => [document.querySelector('#world').width, document.querySelector('#world').height]),
  ).toEqual([900, 700]);
  const { camera } = await everything(page);
  expect(camera[4]).toBeCloseTo(9 / 7, 6);
});

test('the tab may go out of sight while it is made', async ({ studio, page }) => {
  await counted(page);
  await studio.open({ project: stair() });
  await studio.click('steps:open');
  await gate(page);
  // No frame comes from now on, and the first picture is waited for with frames.
  await page.evaluate(async () => {
    const { renderer } = (await import('./src/studio/stage.js')).world,
      read = renderer.readRenderTargetPixelsAsync;
    window.readings = 0;
    window.realFrame = window.requestAnimationFrame;
    renderer.readRenderTargetPixelsAsync = function (...args) {
      window.readings++;
      window.requestAnimationFrame = () => 0;
      return read.apply(this, args);
    };
  });
  // Not with studio.click(), which waits for a frame afterwards.
  const { x, y, w, h } = (await studio.diag()).zones.find(({ id }) => id === 'steps:print');
  await page.mouse.click(x + w / 2, y + h / 2);
  await arrives(page, 1);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await letThrough(page, 1000);
  await expect(progress(page).getByRole('button', { name: 'Print' })).toBeVisible();
  expect(await page.evaluate(() => window.readings), 'the first one waited for a frame').toBeGreaterThan(0);
  await page.evaluate(() => {
    delete document.hidden;
    window.requestAnimationFrame = window.realFrame;
  });
});

test('a graphics card that goes between two pages ends it with a word', async ({ studio, page }) => {
  await counted(page);
  studio.allowErrors(/context|WebGL|GL_/i);
  await studio.open({ project: stair() });
  await studio.click('steps:open');
  await gate(page);
  await studio.click('steps:print');
  await letThrough(page, 1);
  await arrives(page, 2);
  await page.evaluate(async () => {
    const { world } = await import('./src/studio/stage.js');
    world.renderer.backend.gl.getExtension('WEBGL_lose_context').loseContext();
  });
  // What became of the screen is said over the dialog.
  await expect(page.locator('#splash:popover-open')).toContainText('graphics');
  await letThrough(page, 1000);
  await expect(progress(page)).toHaveCount(0);
  await expect(page.locator('iframe')).toHaveCount(0);
  const { state, booklet } = await page.evaluate(async () => {
    const { state } = await import('./src/studio/stage.js'),
      { bookletReport } = await import('./src/studio/print.js');
    return { state: state.toast, booklet: bookletReport() };
  });
  expect([state, booklet]).toEqual(['The booklet could not be drawn. Please try again.', null]);
  expect(await asked(page)).toBe(0);
});

test('an edit while a long booklet is asked about ends it, and says so', async ({ studio, page }) => {
  await studio.open({ project: LONG });
  await studio.click('steps:open');
  await studio.click('steps:print');
  await expect(page.locator('dialog.bl-dialog')).toContainText('It has 201 steps');
  await page.evaluate(async () => (await import('./src/studio/stage.js')).model.remove('p200'));
  await page.locator('dialog.bl-dialog').getByRole('button', { name: 'Make It' }).click();
  await expect(progress(page)).toHaveCount(0);
  expect(await textSeen(studio)).toContain('The build changed. Print again.');
});

test('a long booklet is asked about first', async ({ studio, page }) => {
  await counted(page);
  await studio.open({ project: LONG });
  await studio.click('steps:open');
  await studio.click('steps:print');
  const question = page.locator('dialog.bl-dialog');
  await expect(question).toContainText('It has 201 steps');
  await question.getByRole('button', { name: 'Cancel' }).click();
  await expect(question).toHaveCount(0);
  expect((await studio.diag()).booklet).toBeNull();
  await studio.click('steps:print');
  await question.getByRole('button', { name: 'Make It' }).click();
  await expect(progress(page)).toContainText(/Step \d+ of 201/);
  await cancel(page);
  await expect(progress(page)).toHaveCount(0);
});

test('printing from the palette leaves a build that is pulled apart as it is', async ({ studio, page }) => {
  await counted(page);
  await studio.open({ project: stair() });
  await studio.press('o');
  await run(studio, 'Exploded View');
  await studio.settled();
  const before = await everything(page);
  expect(before.view.explode).toBeTruthy();
  await run(studio, 'Print Instructions');
  await expect(progress(page).getByRole('button', { name: 'Print' })).toBeVisible();
  await cancel(page);
  await studio.settled();
  expect(await everything(page)).toEqual(before);
  await run(studio, 'Print Instructions');
  await pressPrint(page);
  await studio.settled();
  expect(await everything(page)).toEqual(before);
  expect(await asked(page)).toBe(1);
});

// The middle of a button of the dialog that is open.
const middleOf = async (button) => {
  const { x, y, width, height } = await button.boundingBox();
  return [x + width / 2, y + height / 2];
};
const pieces = async (studio) => (await studio.diag()).pieces;

test('a double click on a button that closes a dialog builds nothing, and the next press does', async ({
  studio,
  page,
}) => {
  await counted(page);
  // A piece is in hand, and the plate is under the dialogs.
  await studio.open({ project: stair() });
  const dialog = page.locator('dialog.bl-dialog');
  let at;
  for (const [command, name] of [
    ['Print Instructions', 'Cancel'],
    ['Print Instructions', 'Print'],
    ['Rename Build', 'Cancel'],
    ['Rename Build', 'Apply'],
  ]) {
    await run(studio, command);
    const button = dialog.getByRole('button', { name, exact: true });
    await expect(button).toBeVisible();
    if (command.startsWith('Print')) await expect(progress(page)).toContainText('The Booklet Is Ready');
    at = await middleOf(button);
    await page.mouse.dblclick(...at);
    await expect(dialog).toHaveCount(0);
    await studio.frames(3);
    expect(await pieces(studio), `after ${name} of ${command}`).toBe(4);
  }
  // A command of the palette, whose second click is over the plate.
  await studio.press('ControlOrMeta+K');
  await page.locator('dialog.bl-palette input').fill('Toggle Grid');
  const item = dialog.locator('li').first();
  await page.mouse.dblclick(...(await middleOf(item)));
  await expect(dialog).toHaveCount(0);
  await studio.frames(3);
  expect(await pieces(studio), 'after a command').toBe(4);
  // A press somewhere else right after a dialog is one of its own.
  await run(studio, 'Rename Build');
  const button = dialog.getByRole('button', { name: 'Cancel' });
  at = await middleOf(button);
  const { x, y } = await studio.screen(8, 0, 8);
  await page.mouse.click(...at);
  await page.mouse.click(x, y);
  await studio.until((d) => d.pieces === 5, 'a piece where it was pressed');
});

test('two presses in one turn ask about a long booklet once', async ({ studio, page }) => {
  await counted(page);
  await studio.open({ project: LONG });
  const twice = () =>
    page.evaluate(async () => {
      const { action } = await import('./src/studio/actions.js');
      action('steps:print');
      action('steps:print');
    });
  const question = page.locator('dialog.bl-dialog');
  for (let i = 0; i < 2; i++) {
    await twice();
    await expect(question).toHaveCount(1);
    await page.keyboard.press('Escape');
    await expect(question).toHaveCount(0);
  }
});

test('an edit while the booklet waits for the press ends it, and says so', async ({ studio, page }) => {
  await counted(page);
  await listenForTools(page);
  await studio.open({ project: stair() });
  await studio.click('steps:open');
  await studio.click('steps:print');
  await expect(progress(page).getByRole('button', { name: 'Print' })).toBeVisible();
  await call(studio, 'edit_brick_build', { remove: ['cap'] });
  await expect(progress(page)).toHaveCount(0);
  await expect(page.locator('iframe')).toHaveCount(0);
  expect(await textSeen(studio)).toContain('The build changed. Print again.');
  expect(await asked(page)).toBe(0);
});

test('a sub-build is drawn where it is built, on the plate, and not where it goes', async ({ studio, page }) => {
  await counted(page);
  const bricks = [
      ...Array.from({ length: 6 }, (_, i) => piece(`t${i}`, 'b22', 0, i * 3, 0, COLOR.coral)),
      piece('top', 'b22', 0, 18, 0, COLOR.sunflower),
    ],
    steps = [{ ids: bricks.slice(0, 6).map(({ id }) => id) }, { ids: ['top'], sub: 'a' }, { attach: 'a', name: 'Top' }];
  await studio.open({ project: build('Tower', bricks, { instructions: { steps } }) });
  await studio.click('steps:open');
  await studio.click('steps:print');
  const pages = await printedPages(page, [{ x: 800, y: 640 }]),
    [red, , blue] = pages[2].pictures[0].colours[0];
  expect(red - blue, 'the middle of its picture is yellow').toBeGreaterThan(60);
});

// The build has it until it is put down somewhere else, so the parts and the steps count it.
test('a piece that is in hand is on paper where it was taken from, and in hand afterwards', async ({
  studio,
  page,
}) => {
  await counted(page);
  await studio.open({ project: stair() });
  await studio.click('tool:select');
  await clickPiece(studio, 'cap');
  await studio.until((d) => d.wheel, 'the wheel on it');
  await studio.press('m');
  await studio.until((d) => d.carry?.mode === 'move', 'the cap to be picked up');
  const before = await everything(page);
  expect(before.inHand).toBe('cap');
  await run(studio, 'Print Instructions');
  const pages = await printedPages(page, [onPaper(...ON.cap)]);
  for (const { pictures } of [pages[0], pages.at(-1)]) {
    const [red, green] = pictures[0].colours[0];
    expect(green - red).toBeGreaterThan(20);
  }
  expect((await everything(page)).inHand).toBe('cap');
  expect((await studio.diag()).carry).toEqual({ mode: 'move' });
});

test('the pictures and what they were drawn on are given back', async ({ studio, page }) => {
  await counted(page);
  await page.addInitScript(() => {
    if (window.top !== window) return;
    const { createObjectURL, revokeObjectURL } = URL,
      gl = WebGL2RenderingContext.prototype,
      { texStorage2D, deleteTexture } = gl;
    window.addresses = new Set();
    window.sheets = new Set();
    window.made = 0;
    URL.createObjectURL = (what) => {
      const url = createObjectURL.call(URL, what);
      if (what.type === 'image/jpeg') window.addresses.add(url);
      return url;
    };
    URL.revokeObjectURL = (url) => {
      window.addresses.delete(url);
      revokeObjectURL.call(URL, url);
    };
    gl.texStorage2D = function (target, levels, format, width, height) {
      if (width === 1600 && height === 1200) {
        window.sheets.add(this.getParameter(this.TEXTURE_BINDING_2D));
        window.made++;
      }
      return texStorage2D.call(this, target, levels, format, width, height);
    };
    gl.deleteTexture = function (texture) {
      window.sheets.delete(texture);
      return deleteTexture.call(this, texture);
    };
  });
  await studio.open({ project: stair() });
  await studio.click('steps:open');
  const held = () => page.evaluate(() => [window.addresses.size, window.sheets.size]),
    ready = () => expect(progress(page).getByRole('button', { name: 'Print' })).toBeVisible();
  // The cover and three steps, for as long as they may be read.
  await studio.click('steps:print');
  await ready();
  expect(await page.evaluate(() => window.made), 'targets for the pages').toBeGreaterThan(0);
  expect(await held()).toEqual([4, 0]);
  await cancel(page);
  await expect.poll(held).toEqual([0, 0]);
  // Those that went to print are let go of as the next ones are made.
  await studio.click('steps:print');
  await pressPrint(page);
  expect(await held()).toEqual([4, 0]);
  await studio.click('steps:print');
  await ready();
  expect(await held()).toEqual([4, 0]);
  // Cancelled in the middle.
  await cancel(page);
  await gate(page);
  await studio.click('steps:print');
  await letThrough(page, 1);
  await arrives(page, 2);
  await cancel(page);
  await letThrough(page, 1000);
  await expect.poll(held).toEqual([0, 0]);
});
