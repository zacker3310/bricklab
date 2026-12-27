// The pictures on the cards of My builds: that taking one is not to be seen on screen and changes nothing, when one is
// taken, what the cards show, and that a picture never stands in the way of a build. What is kept of a picture, and when it
// is thrown away, is held to in tests/pictures.test.js, and what a full device does to a save in tests/keep.test.js. The
// contract is .buildloop/spec/cad-18d.md.
import { test, expect, says, placeBrick } from './support/files.js';
import { fillForm, applyForm } from './support/panels.js';
import { offScreen, smallTargets } from './support/phone.js';
import { build, earlierBuilds, everything, recordOf, openShelf, press, until, zone } from './support/shelf.js';
import { run } from './support/steps.js';
import { hide, quiet, still } from './support/render.js';

const SHOTS = process.env.PICTURE_SHOTS;
const BOTH = [
  ['webgl', 'WebGL 2'],
  ['webgpu', 'WebGPU'],
];
const phone = { hasTouch: true, isMobile: true };
const DEVICES = [
  { name: 'desktop', use: { viewport: { width: 1440, height: 900 } } },
  { name: 'phone upright', use: { ...phone, viewport: { width: 390, height: 844 } } },
  { name: 'phone on its side', use: { ...phone, viewport: { width: 844, height: 390 } } },
  { name: 'small phone', use: { ...phone, viewport: { width: 320, height: 568 } } },
  { name: 'tablet', use: { ...phone, viewport: { width: 820, height: 1180 } } },
];
const HOUSE = build('House', 2),
  CASTLE = build('Castle', 9);
// Longer than nothing has to be built for before a picture is taken.
const PAUSE = 2500;

// Castle in the library and House on the plate, where it was the last build of an earlier visit.
async function twoBuilds(studio, page, options) {
  const [castle, house] = await earlierBuilds(page, [CASTLE, HOUSE]);
  await studio.open(options);
  await studio.until((d) => d.library.state === 'ready' && d.library.project === house, 'House to open');
  return { castle, house };
}
// The pictures that are kept, by project: what each says it shows, how large it is, and the colour of every pixel, in
// words that compare.
const kept = (page) =>
  page.evaluate(async () => {
    const { openPictures } = await import('./src/pictures-files.js'),
      store = await openPictures(),
      out = {};
    for (const key of await store.keys()) {
      const record = await store.get(key);
      if (!record) continue;
      const { id, look, time, jpeg } = record;
      const image = await createImageBitmap(new Blob([jpeg])).catch(() => null);
      let sum = 0;
      for (const byte of new Uint8Array(jpeg)) sum = (sum * 31 + byte) >>> 0;
      out[id] = { look, time, size: image && [image.width, image.height], bytes: jpeg.byteLength, sum };
    }
    return out;
  });
// Writes into the files of the pictures from outside, as another tab would.
const into = (page, work, given) =>
  page.evaluate(
    async ([work, given]) => {
      const { openPictures } = await import('./src/pictures-files.js');
      return new Function('store', 'given', `return (${work})(store, given)`)(await openPictures(), given);
    },
    [String(work), given],
  );
const taken = async (studio) => (await studio.diag()).pictures.taken;
const stored = (studio, count) => studio.until((d) => d.pictures.stored >= count, `${count} pictures to be stored`);
// The pictures the interface draws, by where they are.
const drawn = (page) =>
  page.evaluate(async () => {
    const { hud } = await import('./src/studio/stage.js');
    return hud.items
      .filter((item) => item.kind === 'picture')
      .map(({ key, x, y, w, h }) => ({ id: key.split(' ')[0], key, x, y, w, h }));
  });
// Another piece, put there without the pointer.
const piece = (page, x, z = 8) =>
  page.evaluate(
    async ([x, z]) => {
      const { model } = await import('./src/studio/stage.js');
      model.add({ part: 'b24', x, y: 0, z, r: 0, color: '#ef6454' });
    },
    [x, z],
  );
const inLibrary = (page, id, pieces) =>
  until(async () => recordOf(await everything(page), id)[1]?.doc.bricks.length, 'the library to have it').toBe(pieces);
// Not every machine starts WebGPU, and the studio draws on WebGL 2 there, which has a test of its own.
const skipWithout = async (studio, renderer) =>
  test.skip(renderer === 'webgpu' && (await studio.diag()).backend !== 'WebGPU', 'This machine has no WebGPU.');
async function closeShelf(studio) {
  await press(studio, 'close');
  await studio.until((d) => d.modal === null, 'My builds to close');
}

// --- One picture ---

for (const [renderer, name] of BOTH)
  test(`taking a picture draws nothing on the screen and leaves everything as it was, on ${name}`, async ({
    studio,
    page,
  }) => {
    await studio.open({ renderer });
    await skipWithout(studio, renderer);
    const seen = await page.evaluate(async () => {
      const { model, world } = await import('./src/studio/stage.js'),
        frame = () => new Promise(requestAnimationFrame),
        canvas = document.querySelector('#world'),
        sun = world.sun.shadow,
        out = { backend: world.backend, grounds: [] };
      // Whatever goes to the screen: on WebGL a drawing or a wiping while no target is bound, on WebGPU the canvas's
      // texture, which has to be asked for in every frame that shows anything.
      let shown = 0;
      const gl = window.WebGL2RenderingContext.prototype;
      for (const call of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'clear']) {
        const real = gl[call];
        gl[call] = function () {
          if (this.canvas === canvas && this.getParameter(this.DRAW_FRAMEBUFFER_BINDING) === null) shown++;
          return real.apply(this, arguments);
        };
      }
      const gpu = window.GPUCanvasContext?.prototype;
      if (gpu) {
        const real = gpu.getCurrentTexture;
        gpu.getCurrentTexture = function () {
          if (this.canvas === canvas) shown++;
          return real.apply(this, arguments);
        };
      }
      const copy = new OffscreenCanvas(canvas.width, canvas.height).getContext('2d', { willReadFrequently: true });
      const screen = () => {
        world.render(false);
        copy.drawImage(canvas, 0, 0);
        return new Uint32Array(copy.getImageData(0, 0, canvas.width, canvas.height).data.buffer);
      };
      const state = () => [
        JSON.stringify([
          world.camera.toJSON().object,
          world.camera.near,
          world.scene.fog.near,
          world.scene.fog.far,
          world.controls.target,
          world.hidden,
          [...world.hiddenSet],
          [...world.overrides],
          Object.keys(world.lit),
          world.lit.name,
          world.frames,
          world.scene.children.map((o) => [o.uuid, o.visible]),
        ]),
        // Whether a frame, and the sun's map, are waiting to be drawn.
        `${world.dirty} ${sun.needsUpdate}`,
      ];
      const differing = (a, b) => a.reduce((n, v, i) => n + (v !== b[i]), 0);
      const colours = ['#ef6454', '#397bd6', '#f4c747', '#65a45b'],
        bricks = Array.from({ length: 12 }, (_, i) => ({
          id: `p${i}`,
          part: 'b24',
          x: (i % 3) * 4 - 6,
          y: 3 * Math.floor(i / 6),
          z: Math.floor((i % 6) / 3) * 2 - 2,
          r: 0,
          color: colours[i % 4],
        }));
      const settle = async () => {
        for (let i = 0; i < 6; i++) await frame();
      };
      for (const plate of [16, 32, 48, 64, 0]) {
        model.replace({ format: 'bricklab', version: 4, plate, name: 'T', bricks }, { build: {} });
        world.home();
        const ground = { plate };
        let whole;
        for (const [how, hidden] of [
          ['whole', []],
          ['hidden', ['p0', 'p1', 'p7']],
        ]) {
          world.setHidden(new Set(hidden));
          await settle();
          const before = screen();
          await frame();
          // Not before that frame: on a slow machine the studio may draw one of its own in it.
          const was = state();
          shown = 0;
          const coming = world.picture(),
            during = shown,
            is = state();
          // With pieces hidden the scene was changed and changed back, so a frame may follow.
          const same = is[0] === was[0] && (hidden.length > 0 || is[1] === was[1]);
          const { width, height, data } = await coming;
          await settle();
          const after = screen();
          ground[how] = { during, same, off: differing(before, after), size: [width, height, data.length] };
          if (!whole) whole = data;
          else ground.alike = data.reduce((n, v, i) => n + (Math.abs(v - whole[i]) > 2), 0);
          // Not one flat colour.
          ground[how].hues = new Set(new Uint32Array(data.buffer)).size > 200;
        }
        world.setHidden(new Set());
        out.grounds.push(ground);
      }
      shown = 0;
      world.render(false);
      out.watched = shown > 0;
      return out;
    });
    expect(seen.backend).toBe(renderer === 'webgpu' ? 'WebGPU' : 'WebGL 2');
    expect(seen.watched, 'the watch sees a frame that is shown').toBe(true);
    const fine = { during: 0, same: true, off: 0, size: [320, 240, 320 * 240 * 4], hues: true };
    expect(seen.grounds).toEqual([16, 32, 48, 64, 0].map((plate) => ({ plate, whole: fine, hidden: fine, alike: 0 })));
  });

for (const [renderer, name] of BOTH)
  test(`a picture taken in the same moment as an edit has the shadow of it, and so has the screen, on ${name}`, async ({
    studio,
    page,
  }) => {
    await studio.open({ renderer });
    await skipWithout(studio, renderer);
    const off = await page.evaluate(async () => {
      const { model, world } = await import('./src/studio/stage.js'),
        canvas = document.querySelector('#world'),
        copy = new OffscreenCanvas(canvas.width, canvas.height).getContext('2d', { willReadFrequently: true }),
        frame = () => new Promise(requestAnimationFrame),
        screen = () => {
          world.render(false);
          copy.drawImage(canvas, 0, 0);
          return copy.getImageData(0, 0, canvas.width, canvas.height).data;
        },
        differing = (a, b) => a.reduce((n, v, i) => n + (Math.abs(v - b[i]) > 2), 0),
        settle = async () => {
          for (let i = 0; i < 6; i++) await frame();
        };
      model.add({ part: 'b24', x: 0, y: 0, z: 0, r: 0, color: '#ef6454' });
      await settle();
      // The map of this frame has been drawn when the edit comes.
      screen();
      model.add({ part: 'b24', x: 0, y: 3, z: 0, r: 0, color: '#ef6454' });
      const { data: first } = await world.picture(),
        shown = screen();
      await settle();
      world.recast();
      await settle();
      return [differing(first, (await world.picture()).data), differing(shown, screen())];
    });
    expect(off).toEqual([0, 0]);
  });

// --- When one is taken ---

test('a build without a picture gets one once nothing was built for a moment, and none while it looks as that does', async ({
  studio,
  page,
}) => {
  const { house } = await twoBuilds(studio, page);
  await stored(studio, 1);
  const first = (await kept(page))[house];
  expect(first.size).toEqual([320, 240]);
  expect(first.bytes).toBeGreaterThan(3000);
  // The next visit finds the picture there and takes none, also when the page is hidden.
  await studio.reload();
  await page.waitForTimeout(PAUSE);
  await hide(page);
  expect(await taken(studio)).toBe(0);
  expect((await kept(page))[house]).toEqual(first);
  await placeBrick(studio, 0, 8);
  await hide(page);
  await stored(studio, 1);
  const second = (await kept(page))[house];
  expect(second.look).not.toBe(first.look);
  expect(second.sum).not.toBe(first.sum);
  // Undone, it looks as before, and gets a picture of that.
  await press(studio, 'undo');
  await hide(page);
  await stored(studio, 2);
  expect((await kept(page))[house].look).toBe(first.look);
  // With nothing to do the studio goes on drawing nothing.
  const { frames } = await still(studio);
  await page.waitForTimeout(PAUSE);
  const later = await studio.diag();
  expect([later.frames, later.pictures.taken]).toEqual([frames, 2]);
});

test('a long stretch of building takes a picture every five minutes and no more', async ({ studio, page }) => {
  await twoBuilds(studio, page);
  await stored(studio, 1);
  // The loop asks in every frame whether one is due. This asks as it would that many seconds later.
  const later = (seconds) =>
    page.evaluate(async (seconds) => {
      const { tendPictures } = await import('./src/studio/pictures.js'),
        { world } = await import('./src/studio/stage.js');
      while (world.dirty) await new Promise(requestAnimationFrame);
      tendPictures(performance.now() + seconds * 1000);
      return window.bricklabDiagnostics().pictures.taken;
    }, seconds);
  for (let i = 0; i < 4; i++) {
    await piece(page, i * 4 - 8);
    await page.waitForTimeout(1700);
    expect(await later(200)).toBe(1);
  }
  expect(await later(301)).toBe(2);
  await stored(studio, 2);
  await piece(page, 8);
  await page.waitForTimeout(1700);
  expect(await later(200)).toBe(2);
});

test('opening My builds has the picture of the build on the plate taken, so that its card shows it as it is', async ({
  studio,
  page,
}) => {
  const { house } = await twoBuilds(studio, page);
  await stored(studio, 1);
  const { look } = (await kept(page))[house];
  await placeBrick(studio, 0, 8);
  await openShelf(studio);
  await until(async () => (await kept(page))[house].look, 'a picture of the edit').not.toBe(look);
  const now = (await kept(page))[house].look;
  await until(async () => (await drawn(page))[0]?.key, 'it on the card').toContain(now);
});

test('a build that is left has its picture at once, with the last edit on it', async ({ studio, page }) => {
  const { castle, house } = await twoBuilds(studio, page);
  await stored(studio, 1);
  const before = (await kept(page))[house];
  await openShelf(studio);
  // An assistant builds on while My builds is open.
  await piece(page, 0);
  await press(studio, `lib:open:${castle}`);
  await studio.until((d) => d.project.name === 'Castle', 'Castle to open');
  await until(async () => (await kept(page))[house].look, 'a picture of the edit').not.toBe(before.look);
  await inLibrary(page, house, 3);
  // And the one that came has its own, a moment later.
  await until(async () => !!(await kept(page))[castle], 'a picture of Castle').toBe(true);
  expect((await kept(page))[castle].sum).not.toBe((await kept(page))[house].sum);
});

test('no picture is taken while a mouse button is down, and one can be as soon as it is let go', async ({
  studio,
  page,
}) => {
  await twoBuilds(studio, page);
  await stored(studio, 1);
  const { x, y } = await studio.screen(12, 0, 12);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await piece(page, 0);
  expect(await hide(page)).toBe(0);
  await page.mouse.up();
  expect(await hide(page)).toBe(1);
});

test('a drag, a selection box, a lasso and a piece in hand are a hand at work too', async ({ studio, page }) => {
  await twoBuilds(studio, page);
  await stored(studio, 1);
  // Each of them can go on without a press: the arrows drag, and what is picked up follows the mouse.
  const taken = await page.evaluate(async () => {
    const { model, state } = await import('./src/studio/stage.js'),
      { pictureNow } = await import('./src/studio/pictures.js'),
      count = () => window.bricklabDiagnostics().pictures.taken,
      out = {},
      was = count();
    model.add({ part: 'b24', x: 0, y: 0, z: 8, r: 0, color: '#ef6454' });
    for (const what of ['drag', 'box', 'lasso', 'carry']) {
      const before = state[what];
      state[what] = {};
      pictureNow();
      state[what] = before;
      out[what] = count() - was;
    }
    pictureNow();
    out.none = count() - was;
    return out;
  });
  expect(taken).toEqual({ drag: 0, box: 0, lasso: 0, carry: 0, none: 1 });
});

test.describe('two fingers', () => {
  test.use({ ...phone, viewport: { width: 820, height: 1180 } });
  test('no picture is taken while one of two fingers is still down', async ({ studio, page }) => {
    await twoBuilds(studio, page);
    await stored(studio, 1);
    const at = await studio.screen(8, 0, 8),
      one = { x: Math.round(at.x), y: Math.round(at.y), id: 1 },
      two = { ...one, x: one.x + 80, id: 2 },
      cdp = await page.context().newCDPSession(page),
      touch = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
    await touch('touchStart', [one]);
    await touch('touchStart', [one, two]);
    await touch('touchEnd', [two]);
    await piece(page, 0);
    expect(await hide(page), 'with the second finger down').toBe(0);
    await touch('touchEnd', []);
    expect(await hide(page), 'with none').toBe(1);
  });
});

test('none is taken in Steps, in X-ray or on the turntable, and one can be after that', async ({ studio, page }) => {
  await twoBuilds(studio, page);
  await stored(studio, 1);
  for (const [on, off] of [
    ['steps:open', () => press(studio, 'steps:close')],
    ['xray', () => run(studio, 'X-ray')],
    ['turntable', () => press(studio, 'turntable')],
  ]) {
    // Built on and gone into in one go, because on a slow machine the pause can be over between two steps of a test.
    await page.evaluate(async (on) => {
      const { model } = await import('./src/studio/stage.js'),
        { action } = await import('./src/studio/actions.js');
      model.add({ part: 'b24', x: (model.bricks.length % 4) * 4 - 8, y: 0, z: 8, r: 0, color: '#ef6454' });
      action(on);
    }, on);
    const { pictures } = await studio.diag();
    // The pause is over once one was due and put off.
    const later = await studio.until((d) => d.pictures.skipped > pictures.skipped, `a picture to be put off, ${on}`);
    expect(later.pictures.taken).toBe(pictures.taken);
    expect(await hide(page)).toBe(0);
    await off();
    expect(await hide(page)).toBe(1);
    await stored(studio, pictures.stored + 1);
  }
});

for (const [renderer, name] of BOTH)
  test(`the picture of a page that is hidden is kept though the page gets no more frames, on ${name}`, async ({
    studio,
    page,
  }) => {
    const { house } = await twoBuilds(studio, page, { renderer });
    await skipWithout(studio, renderer);
    await stored(studio, 1);
    const { look } = (await kept(page))[house];
    await placeBrick(studio, 0, 8);
    await page.evaluate(() => {
      window.e2eFrame = window.requestAnimationFrame;
      window.requestAnimationFrame = () => 0;
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect
      .poll(async () => (await kept(page))[house].look, { message: 'the picture of the edit' })
      .not.toBe(look);
    expect((await kept(page))[house].size).toEqual([320, 240]);
    // It is the picture that a page in sight gets: only the readback differs.
    const off = await page.evaluate(async () => {
      const { world } = await import('./src/studio/stage.js'),
        { data: hidden } = await world.picture({ now: true });
      delete document.visibilityState;
      window.requestAnimationFrame = window.e2eFrame;
      const { data } = await world.picture();
      return data.reduce((n, v, i) => n + (v !== hidden[i]), 0);
    });
    expect(off).toBe(0);
  });

for (const [renderer, name] of BOTH)
  test(`a graphics card that is lost leaves the picture there was, also when it goes while one is read, on ${name}`, async ({
    studio,
    page,
  }) => {
    studio.allowErrors(/Device Lost/);
    const { house } = await twoBuilds(studio, page, { renderer });
    await skipWithout(studio, renderer);
    await stored(studio, 1);
    const before = (await kept(page))[house];
    const late = await page.evaluate(async () => {
      const { world } = await import('./src/studio/stage.js'),
        { backend } = world.renderer,
        { readNow } = world;
      window.e2eLose = () =>
        backend.gl ? backend.gl.getExtension('WEBGL_lose_context').loseContext() : backend.device.destroy();
      // Right after the pixels were read, which on WebGPU nobody can do in that moment.
      world.readNow = function (...args) {
        const pixels = readNow.apply(this, args);
        window.e2eLose();
        return pixels;
      };
      const coming = world.picture({ now: true });
      if (!backend.gl) window.e2eLose();
      const how = await coming.then(
        () => 'a picture',
        () => 'none',
      );
      world.readNow = readNow;
      return how;
    });
    expect(late).toBe('none');
    // And now that it is gone, with an edit that nobody can draw.
    await piece(page, 0);
    await hide(page);
    await inLibrary(page, house, 3);
    await page.waitForTimeout(PAUSE);
    expect((await kept(page))[house]).toEqual(before);
  });

test('a version that is saved by hand has its picture taken without the wait', async ({ studio, page }) => {
  const { house } = await twoBuilds(studio, page);
  await stored(studio, 1);
  const { look } = (await kept(page))[house];
  await openShelf(studio);
  await press(studio, 'lib:more:plate');
  await press(studio, 'lib:versions:plate');
  // Built on after My builds was opened, which takes one too.
  await piece(page, 0);
  await press(studio, 'lib:keep');
  await fillForm(page, { label: 'Two' });
  await applyForm(page);
  await until(async () => (await kept(page))[house].look, 'the picture').not.toBe(look);
});

test('a picture has nothing in it that is laid over the build, and the light of a new studio', async ({
  studio,
  page,
}) => {
  await twoBuilds(studio, page);
  const off = await page.evaluate(async () => {
    const { model, state, world } = await import('./src/studio/stage.js'),
      { setSel } = await import('./src/studio/selection.js'),
      { LIGHTS } = await import('./src/view.js'),
      frame = () => new Promise(requestAnimationFrame),
      differing = (a, b) => a.reduce((n, v, i) => n + (Math.abs(v - b[i]) > 2), 0),
      out = {};
    const { data: plain } = await world.picture();
    // Another light, and its fog with it.
    const other = Object.values(LIGHTS).find((light) => light !== LIGHTS.workshop);
    world.light(other);
    out.light = differing(plain, (await world.picture()).data);
    out.lightKept = world.lit === other;
    world.light(LIGHTS.workshop);
    // Fog that would hide the build.
    const { near, far } = world.scene.fog;
    Object.assign(world.scene.fog, { near: 1, far: 5 });
    out.fog = differing(plain, (await world.picture()).data);
    Object.assign(world.scene.fog, { near, far });
    // Outlines and the gizmo of a selection with the Move tool.
    state.tool = 'transform';
    setSel(model.bricks.map(({ id }) => id));
    for (let i = 0; i < 4; i++) await frame();
    out.laidOver = world.scene.children.filter((o) => o.visible).length;
    out.selected = differing(plain, (await world.picture()).data);
    setSel([]);
    for (let i = 0; i < 4; i++) await frame();
    out.laidOver -= world.scene.children.filter((o) => o.visible).length;
    return out;
  });
  expect(off).toMatchObject({ light: 0, lightKept: true, fog: 0, selected: 0 });
  expect(off.laidOver, 'there was something to leave out').toBeGreaterThan(0);
});

test('an ink build is to be made out on the dark table', async ({ studio, page }) => {
  await studio.open();
  await studio.until((d) => d.library.state === 'ready', 'the library');
  const id = await page.evaluate(async () => {
    const { keeper } = await import('./src/studio/persist.js');
    const bricks = [0, 3, 6, 9].flatMap((y) =>
      [-4, 0].map((x) => ({ id: `${x} ${y}`, part: 'b24', x, y, z: 0, r: 0, color: '#29333d' })),
    );
    return (await keeper.openNew({ format: 'bricklab', version: 4, plate: 0, name: 'Ink', bricks })).id;
  });
  await until(async () => !!(await kept(page))[id], 'its picture').toBe(true);
  // How light the middle of the picture is, where the build is, and a corner of the ground.
  const [build, ground] = await page.evaluate(async (id) => {
    const { openPictures } = await import('./src/pictures-files.js'),
      { jpeg } = await (await openPictures()).get(id),
      image = await createImageBitmap(new Blob([jpeg])),
      copy = new OffscreenCanvas(320, 240).getContext('2d');
    copy.drawImage(image, 0, 0);
    return [
      [150, 110],
      [20, 215],
    ].map(([x, y]) => {
      const { data } = copy.getImageData(x, y, 20, 20);
      const line = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
      let sum = 0;
      for (let i = 0; i < data.length; i++) sum += [0.2126, 0.7152, 0.0722, 0][i % 4] * line(data[i] / 255);
      return sum / 400;
    });
  }, id);
  expect((ground + 0.05) / (build + 0.05)).toBeGreaterThan(1.4);
});

test('a late answer about the stored picture does not come over a newer one', async ({ studio, page }) => {
  const { castle } = await twoBuilds(studio, page);
  await stored(studio, 1);
  // Another build is opened, so that it is asked what its stored picture shows. The answer comes only after another one was
  // taken.
  const looks = await page.evaluate(async (castle) => {
    const { keeper, pictures } = await import('./src/studio/persist.js'),
      { tendPictures, pictureNow } = await import('./src/studio/pictures.js'),
      { model, world } = await import('./src/studio/stage.js'),
      count = () => window.bricklabDiagnostics().pictures.taken,
      frame = () => new Promise(requestAnimationFrame);
    let answer;
    pictures.look = () => {
      delete pictures.look;
      return new Promise((resolve) => (answer = () => resolve('an old look')));
    };
    await keeper.openProject(castle);
    const was = count();
    while (!answer) {
      await frame();
      if (!world.dirty) tendPictures(performance.now() + 5000);
    }
    model.add({ part: 'b24', x: 0, y: 0, z: 8, r: 0, color: '#ef6454' });
    pictureNow();
    const newer = count() - was;
    answer();
    await frame();
    // It is known what the build looks like, so none is taken after an edit that is undone.
    model.add({ part: 'b24', x: -8, y: 0, z: 8, r: 0, color: '#ef6454' });
    model.undo();
    pictureNow();
    return [newer, count() - was];
  }, castle);
  expect(looks).toEqual([1, 1]);
});

test('undoing an edit and then the opening leaves the build with a picture that has not got the edit', async ({
  studio,
  page,
}) => {
  const { castle } = await twoBuilds(studio, page);
  await stored(studio, 1);
  await openShelf(studio);
  await press(studio, `lib:open:${castle}`);
  await studio.until((d) => d.project.name === 'Castle', 'Castle to open');
  await stored(studio, 2);
  const { look } = (await kept(page))[castle];
  await placeBrick(studio, 0, 8);
  await hide(page);
  await stored(studio, 3);
  expect((await kept(page))[castle].look).not.toBe(look);
  // Both in one go, long before the pause is over.
  await page.keyboard.press('ControlOrMeta+z');
  await page.keyboard.press('ControlOrMeta+z');
  await studio.until((d) => d.project.name === 'House', 'House to come back');
  await until(async () => (await kept(page))[castle].look, 'a picture without the brick').toBe(look);
});

test('a build that is saved by hand, and a page that is hidden, need not wait for the pause', async ({
  studio,
  page,
}) => {
  await twoBuilds(studio, page);
  await stored(studio, 1);
  // All in one go, because on a slow machine the pause can be over between two steps of a test. The page hears that it is
  // hidden: a browser that is driven never hides one.
  const [before, after] = await page.evaluate(async () => {
    const { model } = await import('./src/studio/stage.js'),
      taken = () => window.bricklabDiagnostics().pictures.taken;
    model.add({ part: 'b24', x: 0, y: 0, z: 8, r: 0, color: '#ef6454' });
    const was = taken();
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
    delete document.visibilityState;
    return [was, taken()];
  });
  expect(after).toBe(before + 1);
  const download = page.waitForEvent('download');
  const took = await page.evaluate(async () => {
    const { model, world } = await import('./src/studio/stage.js'),
      { tendPictures } = await import('./src/studio/pictures.js'),
      taken = () => window.bricklabDiagnostics().pictures.taken,
      out = [];
    // The loop as it asks in the first frame after this that has nothing to draw, long before the pause is over: it is
    // told the time of the edit.
    const ask = () => {
      const was = taken(),
        { dirty } = world;
      world.dirty = false;
      tendPictures(edited);
      world.dirty = dirty;
      return taken() - was;
    };
    model.add({ part: 'b24', x: -8, y: 0, z: 8, r: 0, color: '#ef6454' });
    const edited = performance.now();
    out.push(ask());
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 's', code: 'KeyS', ctrlKey: true, bubbles: true }));
    out.push(ask());
    return out;
  });
  await (await download).cancel();
  expect(took, 'after the edit, and after the save').toEqual([0, 1]);
});

test('a picture that could not be taken is taken the next time, though nothing was built meanwhile', async ({
  studio,
  page,
}) => {
  const { house } = await twoBuilds(studio, page);
  await stored(studio, 1);
  const { look } = (await kept(page))[house];
  await page.evaluate(async () => {
    const { world } = await import('./src/studio/stage.js');
    world.picture = async () => {
      delete world.picture;
      throw new Error('Not now.');
    };
  });
  await piece(page, 0);
  expect(await hide(page)).toBe(1);
  await until(async () => (await hide(page)) || (await taken(studio)) > 2, 'another one').toBeTruthy();
  await stored(studio, 2);
  expect((await kept(page))[house].look).not.toBe(look);
});

test('a new name takes no new picture', async ({ studio, page }) => {
  const { house } = await twoBuilds(studio, page);
  await stored(studio, 1);
  const before = (await kept(page))[house];
  await page.evaluate(async () => {
    const { model } = await import('./src/studio/stage.js');
    model.transaction(() => (model.name = 'Cottage'), 'Rename build');
  });
  await page.waitForTimeout(PAUSE);
  expect(await taken(studio)).toBe(1);
  expect((await kept(page))[house]).toEqual(before);
});

// --- The cards ---

for (const { name, use } of DEVICES)
  test.describe(name, () => {
    test.use(use);

    test('a card shows the picture of its build or the brick, and nothing is held once My builds is closed', async ({
      studio,
      page,
    }, info) => {
      const { castle, house } = await twoBuilds(studio, page);
      await stored(studio, 1);
      await openShelf(studio);
      const grid = await studio.until((d) => d.library.state === 'ready' && d.modal === 'projects', 'My Builds');
      const has = await page.evaluate(async () => {
        const { hud } = await import('./src/studio/stage.js'),
          { pageOf } = await import('./src/hud/builds.js');
        return !!pageOf(hud).at.cards[0].picture;
      });
      if (has) {
        await studio.until((d) => d.pictures.held === 1 && d.pictures.textures === 1, 'the picture of House');
        const [picture, ...others] = await drawn(page);
        expect(others).toEqual([]);
        expect(picture.id).toBe(house);
        expect(picture.w / picture.h).toBeCloseTo(4 / 3, 5);
        const card = await zone(studio, 'lib:open:plate');
        expect(picture.x).toBeGreaterThanOrEqual(card.x);
        expect(picture.y).toBeGreaterThanOrEqual(card.y);
        expect(picture.x + picture.w).toBeLessThanOrEqual(card.x + card.w);
        expect(picture.y + picture.h).toBeLessThanOrEqual(card.y + card.h);
      }
      const large = grid.zones.filter(({ id }) => id !== 'palette');
      expect(offScreen(large, studio.viewport())).toEqual([]);
      expect(smallTargets(large)).toEqual([]);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/${info.project.name}-${name}-one.png` });
      await press(studio, `lib:open:${castle}`);
      await studio.until((d) => d.project.name === 'Castle', 'Castle to open');
      await until(async () => (await studio.diag()).pictures, 'nothing to be held').toMatchObject({
        held: 0,
        textures: 0,
      });
      await stored(studio, 2);
      await openShelf(studio);
      if (has) await studio.until((d) => d.pictures.textures === 2, 'both pictures');
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/${info.project.name}-${name}-two.png` });
      // The page of one build has its picture too, where there is room for one, and only that one.
      await press(studio, `lib:more:${house}`);
      await studio.frames(20);
      const { pictures } = await studio.diag(),
        shown = await drawn(page);
      expect(shown.map(({ id }) => id)).toEqual(shown.length ? [house] : []);
      expect(pictures.textures).toBe(shown.length);
      // It fills its place, with no bands beside it.
      if (shown.length) {
        const place = await page.evaluate(async () => {
          const { hud } = await import('./src/studio/stage.js'),
            at = hud.items.findIndex((item) => item.kind === 'picture'),
            { x, y, w, h } = hud.items.slice(0, at).findLast((item) => item.role === 'card');
          return { x, y, w, h };
        });
        for (const side of ['x', 'y', 'w', 'h']) expect(shown[0][side]).toBeCloseTo(place[side], 5);
      }
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/${info.project.name}-${name}-page.png` });
      await closeShelf(studio);
      await until(async () => (await studio.diag()).pictures, 'nothing to be held').toMatchObject({
        held: 0,
        textures: 0,
      });
    });
  });

test('every new picture has a key of its own, and the textures of those before are let go', async ({
  studio,
  page,
}) => {
  await twoBuilds(studio, page);
  await stored(studio, 1);
  const keys = new Set(),
    memory = [];
  for (let i = 0; i < 4; i++) {
    await openShelf(studio);
    await studio.until((d) => d.pictures.textures === 1, 'the picture');
    keys.add((await drawn(page))[0].key);
    await closeShelf(studio);
    await quiet(studio);
    memory.push(
      await page.evaluate(async () => {
        const { world } = await import('./src/studio/stage.js');
        // The interface's own note of them, and how many the renderer has beside those the interface knows of: one that is
        // forgotten and not disposed is among them. Words that were shown stay in both.
        return [
          [...world.ui.cache.texture.keys()].filter((key) => key.startsWith('picture|')).length,
          world.renderer.info.memory.textures - world.ui.cache.texture.size,
        ];
      }),
    );
    await placeBrick(studio, i * 4 - 8, 8);
    await hide(page);
    await stored(studio, i + 2);
  }
  expect(keys.size).toBe(4);
  expect(memory.map(([own]) => own)).toEqual([0, 0, 0, 0]);
  expect(new Set(memory.map(([, all]) => all)).size, JSON.stringify(memory)).toBe(1);
});

test('a picture that takes long to be made ready does not come over a newer one', async ({ studio, page }) => {
  const { house } = await twoBuilds(studio, page);
  await stored(studio, 1);
  const old = (await kept(page))[house];
  await page.evaluate(() => {
    const real = window.createImageBitmap;
    let first = true;
    window.e2eImages = { made: 0, closed: 0 };
    const { close } = ImageBitmap.prototype;
    ImageBitmap.prototype.close = function () {
      window.e2eImages.closed++;
      close.call(this);
    };
    window.createImageBitmap = async (...args) => {
      const slow = first;
      first = false;
      const image = await real.apply(window, args);
      window.e2eImages.made++;
      if (slow) await new Promise((resolve) => (window.e2eReady = resolve));
      return image;
    };
  });
  await openShelf(studio);
  await until(() => page.evaluate(() => !!window.e2eReady), 'the first to be on its way').toBe(true);
  await piece(page, 0);
  await hide(page);
  await stored(studio, 2);
  const shown = async () => (await drawn(page))[0]?.key ?? old.look;
  await until(shown, 'the newer one').not.toContain(old.look);
  await page.evaluate(() => window.e2eReady());
  await studio.frames(5);
  expect(await shown()).not.toContain(old.look);
  // What is held no more is let go of, the late one too.
  await closeShelf(studio);
  await studio.until((d) => d.pictures.held === 0, 'nothing to be held');
  const { made, closed } = await page.evaluate(() => window.e2eImages);
  expect(made).toBeGreaterThan(1);
  expect(closed).toBe(made);
});

test('what is stored but is no image shows the brick, and the build gets another picture', async ({ studio, page }) => {
  const { castle, house } = await twoBuilds(studio, page);
  await stored(studio, 1);
  await into(
    page,
    async (store, [castle, house]) => {
      const jpeg = new TextEncoder().encode('This is no image.').buffer;
      await store.put({ id: castle, look: 'one', time: '1', jpeg });
      await store.put({ ...(await store.get(house)), time: '2', jpeg });
    },
    [castle, house],
  );
  await openShelf(studio);
  await until(async () => Object.keys(await kept(page)), 'neither to be kept').not.toContain(castle);
  await says(studio, 'Castle');
  expect((await drawn(page)).filter(({ id }) => id === castle)).toEqual([]);
  await stored(studio, 2);
  await studio.until((d) => d.pictures.held === 1, 'the new picture of House');
  expect((await kept(page))[house].size).toEqual([320, 240]);
});

test('a picture that is no image is taken again where the device is slow to drop it', async ({ studio, page }) => {
  const { castle, house } = await twoBuilds(studio, page);
  await stored(studio, 1);
  await page.evaluate(async () => {
    const { pictures } = await import('./src/studio/persist.js'),
      drop = pictures.drop.bind(pictures);
    pictures.drop = async (...what) => {
      await new Promise((done) => setTimeout(done, 400));
      return drop(...what);
    };
  });
  await into(
    page,
    async (store, [castle, house]) => {
      const jpeg = new TextEncoder().encode('This is no image.').buffer;
      await store.put({ id: castle, look: 'one', time: '1', jpeg });
      await store.put({ ...(await store.get(house)), time: '2', jpeg });
    },
    [castle, house],
  );
  await openShelf(studio);
  await stored(studio, 2);
  await studio.until((d) => d.pictures.held === 1, 'the new picture of House');
  expect((await kept(page))[house].size).toEqual([320, 240]);
});

test('a card shows the picture there is of a build that another tab went on with, until it is on the plate again', async ({
  studio,
  page,
}) => {
  const { castle } = await twoBuilds(studio, page);
  await stored(studio, 1);
  await openShelf(studio);
  await press(studio, `lib:open:${castle}`);
  await stored(studio, 2);
  await openShelf(studio);
  const { zones } = await studio.diag();
  const house = zones.find(({ id }) => /^lib:open:(?!plate)/.test(id)).id.slice(9);
  await press(studio, `lib:open:${house}`);
  await studio.until((d) => d.project.name === 'House', 'House to open');
  const old = (await kept(page))[castle];
  // An older studio, which knows of no pictures, builds on it.
  await page.evaluate(
    async ([id, doc]) => {
      const { Library } = await import('./src/library.js'),
        { openStore } = await import('./src/library-idb.js');
      await new Library(await openStore()).save(id, doc);
    },
    [castle, build('Castle', 12)],
  );
  await openShelf(studio);
  await studio.until((d) => d.pictures.held === 2, 'both pictures');
  expect((await kept(page))[castle]).toEqual(old);
  await press(studio, `lib:open:${castle}`);
  await studio.until((d) => d.pieces === 12, 'Castle to open');
  await until(async () => (await kept(page))[castle].look, 'a picture of it as it is now').not.toBe(old.look);
});

// --- Copies, the trash and what is gone ---

test('a copy has the picture from the start, the trash keeps it, and what is deleted for good takes it along', async ({
  studio,
  page,
}) => {
  const { castle, house } = await twoBuilds(studio, page);
  await stored(studio, 1);
  await openShelf(studio);
  await press(studio, 'lib:more:plate');
  await press(studio, 'lib:duplicate:plate');
  await says(studio, 'Duplicated as House copy');
  await until(async () => Object.keys(await kept(page)).length, 'the copy to have one').toBe(2);
  const both = await kept(page),
    copy = Object.keys(both).find((id) => id !== house);
  expect([castle, house]).not.toContain(copy);
  expect(both[copy].sum).toBe(both[house].sum);
  // Deleted, the one on the plate comes back with its own picture.
  await press(studio, 'lib:more:plate');
  await press(studio, 'lib:delete:plate');
  await says(studio, 'Deleted House');
  await press(studio, 'lib:undelete');
  await says(studio, 'Restored House');
  expect((await kept(page))[house].sum).toBe(both[house].sum);
  // The copy goes to the trash, back, and there again.
  for (const back of [true, false]) {
    await studio.until((d) => d.zones.some(({ id }) => id === `lib:more:${copy}`), 'the copy in the grid');
    await press(studio, `lib:more:${copy}`);
    await press(studio, `lib:delete:${copy}`);
    await says(studio, 'Deleted House copy');
    await press(studio, 'lib:tab:trash');
    await studio.until((d) => d.pictures.held === 1, 'its picture in the trash');
    expect((await drawn(page)).map(({ id }) => id)).toEqual([copy]);
    if (!back) break;
    await press(studio, `lib:restore:${copy}`);
    await says(studio, 'Restored House copy');
    expect((await kept(page))[copy].sum).toBe(both[copy].sum);
    await press(studio, 'lib:tab:builds');
  }
  await press(studio, 'lib:empty');
  await press(studio, 'lib:empty:yes');
  await says(studio, '1 build deleted for good');
  await until(async () => Object.keys(await kept(page)), 'only the picture of House').toEqual([house]);
});

test('a copy of a build that its picture does not show has none, and one made in the moment of an edit has the new one', async ({
  studio,
  page,
}) => {
  const { house } = await twoBuilds(studio, page);
  await stored(studio, 1);
  const { look } = (await kept(page))[house];
  // In X-ray no picture is taken of what is built.
  await run(studio, 'X-ray');
  await placeBrick(studio, 0, 8);
  const duplicate = async (name) => {
    await openShelf(studio);
    await press(studio, 'lib:more:plate');
    await press(studio, 'lib:duplicate:plate');
    await says(studio, `Duplicated as ${name}`);
  };
  await duplicate('House copy');
  await page.waitForTimeout(600);
  const pictures = await kept(page);
  expect(Object.keys(pictures)).toEqual([house]);
  expect(pictures[house].look).toBe(look);
  await closeShelf(studio);
  await run(studio, 'X-ray');
  await placeBrick(studio, -8, 8);
  await duplicate('House copy 2');
  // Both cards show it without My builds being opened again.
  await studio.until((d) => d.pictures.textures === 2, 'the pictures of the build and its copy');
  const looks = Object.values(await kept(page)).map((picture) => picture.look);
  expect(looks.length).toBe(2);
  expect(looks[0]).toBe(looks[1]);
  expect(looks[0]).not.toBe(look);
});

test('a version that is put back ends with a picture of that state', async ({ studio, page }) => {
  const { house } = await twoBuilds(studio, page);
  await stored(studio, 1);
  const { look } = (await kept(page))[house];
  await openShelf(studio);
  await press(studio, 'lib:more:plate');
  await press(studio, 'lib:versions:plate');
  await press(studio, 'lib:keep');
  await fillForm(page, { label: 'Before' });
  await applyForm(page);
  const saved = (d) => d.zones.find(({ id }) => id.startsWith('lib:version:'));
  const { id } = saved(await studio.until(saved, 'the version')),
    version = id.slice('lib:version:'.length);
  await closeShelf(studio);
  await placeBrick(studio, 0, 8);
  await hide(page);
  await until(async () => (await kept(page))[house].look, 'a picture of the edit').not.toBe(look);
  await openShelf(studio);
  await press(studio, 'lib:more:plate');
  await press(studio, 'lib:versions:plate');
  await press(studio, `lib:version:${version}`);
  await press(studio, `lib:revert:${version}`);
  await until(async () => (await kept(page))[house].look, 'a picture of the version').toBe(look);
});

test('pictures of builds that an older studio threw away are swept, and none while the library cannot be read', async ({
  studio,
  page,
}) => {
  const { house } = await twoBuilds(studio, page);
  await stored(studio, 1);
  const orphan = async (store, house) => store.put({ ...(await store.get(house)), id: 'gone' });
  await into(page, orphan, house);
  // A visit in which only the library is refused.
  const other = await page.context().newPage();
  await other.addInitScript(() => {
    const { open } = IDBFactory.prototype;
    IDBFactory.prototype.open = function (name, ...rest) {
      if (name === 'bricklab') throw new DOMException('No databases here.', 'SecurityError');
      return open.call(this, name, ...rest);
    };
  });
  await other.goto('./?renderer=webgl');
  await other.waitForFunction(() => window.bricklabDiagnostics?.().library.state === 'unavailable');
  await other.waitForTimeout(PAUSE);
  await other.close();
  expect(Object.keys(await kept(page)).sort()).toEqual(['gone', house].sort());
  await studio.reload();
  await until(async () => Object.keys(await kept(page)), 'the picture to be swept').toEqual([house]);
});

test('what has been in the trash for 30 days goes with its picture, and what was put there yesterday keeps it', async ({
  studio,
  page,
}) => {
  const { castle, house } = await twoBuilds(studio, page);
  await stored(studio, 1);
  const fresh = await page.evaluate(
    async ([castle, house]) => {
      const { Library } = await import('./src/library.js'),
        { openStore } = await import('./src/library-idb.js'),
        { openPictures } = await import('./src/pictures-files.js');
      const store = await openStore(),
        pictures = await openPictures(),
        library = new Library(store),
        { id } = await library.duplicate(castle);
      for (const to of [castle, id]) await pictures.put({ ...(await pictures.get(house)), id: to });
      for (const [project, days] of [
        [castle, 31],
        [id, 1],
      ]) {
        await library.remove(project);
        const record = (await store.all('trash')).find((entry) => entry.project.id === project);
        await store.batch([{ put: 'trash', value: { ...record, deleted: Date.now() - days * 86_400_000 } }]);
      }
      return id;
    },
    [castle, house],
  );
  expect(Object.keys(await kept(page)).length).toBe(3);
  await studio.reload();
  await until(async () => Object.keys(await kept(page)).sort(), 'one picture to go').toEqual([fresh, house].sort());
  expect((await everything(page)).trash.length).toBe(1);
});

// --- Never in the way ---

for (const how of ['refused', 'missing', 'read only'])
  test(`with files that are ${how} everything goes on as before, and nobody is told`, async ({ studio, page }) => {
    await page.addInitScript((how) => {
      if (how === 'refused')
        StorageManager.prototype.getDirectory = async () => {
          throw new DOMException('No files here.', 'SecurityError');
        };
      else if (how === 'missing') delete StorageManager.prototype.getDirectory;
      else delete FileSystemFileHandle.prototype.createWritable;
    }, how);
    const { castle, house } = await twoBuilds(studio, page);
    await placeBrick(studio, 0, 8);
    await inLibrary(page, house, 3);
    await page.waitForTimeout(PAUSE);
    await openShelf(studio);
    await press(studio, `lib:open:${castle}`);
    const d = await studio.until((d) => d.project.name === 'Castle', 'Castle to open');
    expect(d.library.failures).toBe(0);
    expect(d.pictures).toMatchObject({ stored: 0, held: 0 });
  });

// Lets the library's database refuse as Chromium does on a device without room, for as long as there is a picture. The real
// thing, a volume that is filled to the last byte, is in .buildloop/verify/cad-18d.md.
const fillUp = (page) =>
  page.evaluate(async () => {
    const store = await (await import('./src/pictures-files.js')).openPictures(),
      { transaction } = IDBDatabase.prototype;
    window.e2eRefused = 0;
    let left = (await store.keys()).length;
    const { removeEntry } = FileSystemDirectoryHandle.prototype;
    FileSystemDirectoryHandle.prototype.removeEntry = async function (...args) {
      await removeEntry.apply(this, args);
      left--;
    };
    IDBDatabase.prototype.transaction = function (names, mode) {
      if (left && mode === 'readwrite') {
        window.e2eRefused++;
        throw new DOMException('Connection is closing because of: IO error: NO_SPACE', 'UnknownError');
      }
      return transaction.apply(this, arguments);
    };
  });

test('a full device loses the pictures and not the build, and the library then takes it', async ({ studio, page }) => {
  const { house } = await twoBuilds(studio, page);
  await stored(studio, 1);
  await fillUp(page);
  await placeBrick(studio, 0, 8);
  await until(async () => await kept(page), 'the pictures to go').toEqual({});
  expect(await page.evaluate(() => window.e2eRefused)).toBeGreaterThan(0);
  // Nobody has to build on for the library to have it.
  await inLibrary(page, house, 3);
  await placeBrick(studio, -8, 8);
  await inLibrary(page, house, 4);
  const { library, pieces } = await studio.diag();
  expect([library.state, library.failures, pieces]).toEqual(['ready', 0, 4]);
  // None is taken in the rest of the visit, or the room would be gone again.
  await hide(page);
  await page.waitForTimeout(PAUSE);
  expect(await kept(page)).toEqual({});
});

test('a library that goes on refusing is given up after three edits, also when the first of them cost the pictures', async ({
  studio,
  page,
}) => {
  await twoBuilds(studio, page);
  await stored(studio, 1);
  await page.evaluate(() => {
    IDBObjectStore.prototype.put = () => {
      throw new DOMException('Not now.', 'UnknownError');
    };
  });
  const seen = [];
  for (const x of [0, -4, -8]) {
    await piece(page, x);
    await studio.until((d) => d.library.failures > seen.length, 'the save to be refused');
    await until(async () => await kept(page), 'the pictures to go').toEqual({});
    // Whatever is still asked of the library is over when a round after it is.
    const { library } = await page.evaluate(async () => {
      const { keeper } = await import('./src/studio/persist.js');
      await new Promise((resolve) => setTimeout(resolve, 200));
      await keeper.shelf().catch(() => {});
      return window.bricklabDiagnostics();
    });
    seen.push([library.failures, library.state]);
  }
  expect(seen).toEqual([
    [1, 'ready'],
    [2, 'ready'],
    [3, 'unavailable'],
  ]);
});

test('whoever looks for a picture while it is written anew finds the old one or the new one, and always one', async ({
  studio,
  page,
}) => {
  const { house } = await twoBuilds(studio, page);
  await stored(studio, 1);
  const seen = await page.evaluate(async (id) => {
    const store = await (await import('./src/pictures-files.js')).openPictures(),
      jpeg = (await store.get(id)).jpeg,
      out = { looks: 0, wrong: [] };
    let writing = true;
    const look = async () => {
      while (writing) {
        const record = await store.get(id).catch((err) => err.name);
        out.looks++;
        if (record?.jpeg?.byteLength !== jpeg.byteLength) out.wrong.push(typeof record === 'string' ? record : 'none');
      }
    };
    const eyes = [look(), look(), look()];
    for (let i = 0; i < 200; i++) await store.put({ id, look: `look ${i}`, time: `${i}`, jpeg });
    writing = false;
    await Promise.all(eyes);
    out.wrong = [...new Set(out.wrong)];
    return out;
  }, house);
  expect(seen.wrong).toEqual([]);
  expect(seen.looks).toBeGreaterThan(20);
});

test('a library that is slow costs a build that is left no picture', async ({ studio, page }) => {
  const { castle, house } = await twoBuilds(studio, page);
  await stored(studio, 1);
  const { look } = (await kept(page))[house];
  // Twice there is no answer in the time that whoever saves waits for one.
  await page.evaluate(async (castle) => {
    const { model } = await import('./src/studio/stage.js'),
      { keeper } = await import('./src/studio/persist.js'),
      { flush } = keeper;
    let late = 2;
    keeper.flush = () => (late-- > 0 ? Promise.resolve(false) : flush.call(keeper));
    model.add({ part: 'b24', x: 0, y: 0, z: 8, r: 0, color: '#ef6454' });
    await keeper.openProject(castle);
  }, castle);
  await until(async () => (await kept(page))[house].look, 'the picture of House').not.toBe(look);
});

test('files that never answer hold up no save, not even one that is refused', async ({ studio, page }) => {
  const { castle, house } = await twoBuilds(studio, page);
  await stored(studio, 1);
  await page.evaluate(() => {
    const { transaction } = IDBDatabase.prototype;
    window.e2eRefuse = true;
    IDBDatabase.prototype.transaction = function (names, mode) {
      if (window.e2eRefuse && mode === 'readwrite')
        throw new DOMException('Connection is closing because of: IO error: NO_SPACE', 'UnknownError');
      return transaction.apply(this, arguments);
    };
    FileSystemDirectoryHandle.prototype.removeEntry = () => new Promise(() => {});
    FileSystemDirectoryHandle.prototype.getFileHandle = () => new Promise(() => {});
  });
  await placeBrick(studio, 0, 8);
  await studio.until((d) => d.library.failures === 1, 'the save to be refused');
  // The next turn of the library comes and is refused though no timer runs out any more, so nothing waits with patience
  // either.
  const saved = await page.evaluate(async () => {
    const { keeper } = await import('./src/studio/persist.js'),
      { setTimeout } = window;
    window.setTimeout = (work, wait, ...rest) => (wait >= 500 ? 0 : setTimeout(work, wait, ...rest));
    keeper.autosave();
    const saved = await keeper.flush();
    window.setTimeout = setTimeout;
    window.e2eRefuse = false;
    return saved;
  });
  expect(saved).toBe(false);
  await placeBrick(studio, -8, 8);
  await inLibrary(page, house, 4);
  await openShelf(studio);
  await press(studio, `lib:open:${castle}`);
  await studio.until((d) => d.project.name === 'Castle', 'Castle to open');
});

test('no picture is written before the library has the build, and none where it does not take it', async ({
  studio,
  page,
}) => {
  const { house } = await twoBuilds(studio, page);
  await stored(studio, 1);
  const before = (await kept(page))[house];
  await page.evaluate(() => {
    const { transaction } = IDBDatabase.prototype;
    IDBDatabase.prototype.transaction = function (names, mode) {
      if (mode === 'readwrite') throw new Error('Broken.');
      return transaction.apply(this, arguments);
    };
  });
  await piece(page, 0);
  expect(await hide(page)).toBe(1);
  await studio.until((d) => d.library.failures > 0, 'the save to fail');
  await page.waitForTimeout(PAUSE);
  expect((await kept(page))[house]).toEqual(before);
});

test('a picture asks no library that has just refused, so two refused edits count as two', async ({ studio, page }) => {
  const { house } = await twoBuilds(studio, page);
  await stored(studio, 1);
  // A refusal that has nothing to do with room.
  await page.evaluate(() => {
    const { transaction } = IDBDatabase.prototype;
    window.e2eBroken = true;
    IDBDatabase.prototype.transaction = function (names, mode) {
      if (window.e2eBroken && mode === 'readwrite') throw new DOMException('Broken.', 'DataError');
      return transaction.apply(this, arguments);
    };
  });
  const seen = [];
  for (const x of [0, -4]) {
    await piece(page, x);
    await studio.until((d) => d.library.failures > seen.length, 'the save to be refused');
    await hide(page);
    await page.waitForTimeout(PAUSE);
    const { library } = await studio.diag();
    seen.push([library.failures, library.state]);
  }
  expect(seen).toEqual([
    [1, 'ready'],
    [2, 'ready'],
  ]);
  await page.evaluate(() => (window.e2eBroken = false));
  await piece(page, -8);
  await inLibrary(page, house, 5);
  expect((await studio.diag()).library.state).toBe('ready');
});

test('another tab can throw the pictures away or be writing one, and neither waits', async ({ studio, page }) => {
  const { house } = await twoBuilds(studio, page);
  await stored(studio, 1);
  const other = await page.context().newPage();
  await other.goto('./src/model.js');
  await other.evaluate(async () => {
    await (await navigator.storage.getDirectory()).removeEntry('pictures of builds', { recursive: true });
  });
  expect(await kept(page)).toEqual({});
  await piece(page, 0);
  await hide(page);
  await stored(studio, 2);
  // The other tab has begun to write this one's picture, and does not end.
  await other.evaluate(async (id) => {
    const folder = await (await navigator.storage.getDirectory()).getDirectoryHandle('pictures of builds');
    window.e2eWriter = await (await folder.getFileHandle(id)).createWritable();
    await window.e2eWriter.write('half');
  }, house);
  const { look } = (await kept(page))[house];
  await piece(page, -8);
  await hide(page);
  await stored(studio, 3);
  const now = (await kept(page))[house];
  expect(now.look).not.toBe(look);
  expect(now.size).toEqual([320, 240]);
  // A tab that is closed over it leaves the picture as it is.
  await other.close();
  expect((await kept(page))[house]).toEqual(now);
  await inLibrary(page, house, 4);
  const { library } = await studio.diag();
  expect([library.state, library.failures]).toEqual(['ready', 0]);
});

test('the library is as an older studio knows it: the same version, and no field that has to do with pictures', async ({
  studio,
  page,
}) => {
  const { house } = await twoBuilds(studio, page);
  await stored(studio, 1);
  await placeBrick(studio, 0, 8);
  await hide(page);
  await stored(studio, 2);
  await inLibrary(page, house, 3);
  expect(await page.evaluate(async () => (await indexedDB.databases()).map(({ name }) => name))).toEqual(['bricklab']);
  const { version, fields } = await page.evaluate(
    () =>
      new Promise((resolve) => {
        const request = indexedDB.open('bricklab');
        request.onsuccess = () => {
          const db = request.result,
            all = db.transaction('projects').objectStore('projects').getAll();
          all.onsuccess = () => {
            resolve({ version: db.version, fields: all.result.map((r) => [r.id, r.thumb ?? null]) });
            db.close();
          };
        };
      }),
  );
  expect(version).toBe(1);
  expect(fields.every(([, thumb]) => thumb === null)).toBe(true);
});
