// Ways of looking at the build: the View panel and what is in it. Nothing here may touch the document.
import { test, expect, COLOR } from './support/studio.js';
import { HOME, TOP, FRONT, expectCamera, place, tab } from './support/build.js';
import { piece, build, savedSettings } from './support/phone.js';
import { clickPiece } from './support/wheel.js';
import { palette, paletteInput, highlighted } from './support/panels.js';
import { wall, quiet, screenColours, watchUploads, takeUploads, total } from './support/render.js';
import { countMaps, takeMaps, holdToForced, expectAsForced } from './support/shadow.js';
import { openOn } from './support/pick.js';

const PAIR = build('Pair', [piece('a', 'b22', -4, 0, 0, COLOR.coral), piece('b', 'b22', 4, 0, 0, COLOR.azure)]);
const NAMED = ['home', 'topview', 'view:front', 'view:back', 'view:left', 'view:right'];
// A snow brick with a coral one behind it, seen from the front.
const SCREENED = build('Screened', [
  piece('snow', 'b22', 0, 0, 4, COLOR.snow),
  piece('coral', 'b22', 0, 0, 2, COLOR.coral),
]);
const ids = (d) => d.zones.map((zone) => zone.id);

// Runs a command by its whole name.
async function command(studio, name) {
  await studio.press('ControlOrMeta+K');
  await expect(paletteInput(studio.page)).toBeFocused();
  await studio.page.keyboard.type(name);
  await expect(highlighted(studio.page)).toHaveText([name]);
  await studio.page.keyboard.press('Enter');
  await expect(palette(studio.page)).toHaveCount(0);
  await studio.frames();
}

test.describe('the View panel', () => {
  test('the View button opens and closes it, and each named view in it lands', async ({ studio }) => {
    await studio.open({ project: PAIR });
    const before = ids(await studio.diag());
    await studio.click('view');
    const open = await studio.diag();
    expect(open.view.panel).toBe(true);
    // The panel stands where the size of the plate is otherwise.
    expect(ids(open)).not.toContain('plate');
    expect(ids(open).slice(before.length - 1, before.length + 5)).toEqual(NAMED);
    expect(ids(open).at(-1)).toBe('viewpanel:close');

    for (const [id, view] of [
      ['topview', TOP],
      ['view:front', FRONT],
      ['view:back', { position: [0, 16, -51], target: HOME.target }],
      ['view:left', { position: [-51, 16, 0], target: HOME.target }],
      ['view:right', { position: [51, 16, 0], target: HOME.target }],
      ['home', HOME],
    ]) {
      await studio.click(id);
      await expectCamera(studio, view);
      expect((await studio.diag()).view.panel, `still open after ${id}`).toBe(true);
    }
    await studio.click('view');
    const closed = await studio.diag();
    expect(closed.view.panel).toBe(false);
    expect(ids(closed)).toEqual(before);
    await studio.click('view');
    await studio.click('viewpanel:close');
    const done = await studio.diag();
    expect(ids(done)).toEqual(before);
    expect(done.project).toEqual(PAIR);
    expect(done.history).toEqual({ undo: 0, redo: 0 });
  });

  test('Esc closes it and does nothing else, and after a dialog, a wheel or a piece in hand', async ({ studio }) => {
    await studio.open({ project: PAIR });
    await studio.click('tool:transform');
    await clickPiece(studio, 'a');
    await studio.until((d) => d.sel.length === 1, 'the piece to be selected');
    await studio.click('view');
    await studio.press('Escape');
    let d = await studio.diag();
    expect(d.view.panel).toBe(false);
    expect(d.sel, 'the selection stays').toEqual(['a']);
    expect(ids(d), 'and its panel comes back').toContain('xf:delete');

    await studio.click('view');
    await studio.press('h');
    await studio.press('Escape');
    d = await studio.diag();
    expect([d.modal, d.view.panel]).toEqual([null, true]);

    await studio.press('v');
    await studio.click('view');
    await clickPiece(studio, 'a');
    await studio.until((now) => now.wheel, 'the wheel');
    expect(ids(await studio.diag()), 'the wheel takes its place').not.toContain('viewpanel:close');
    await studio.press('Escape');
    d = await studio.diag();
    expect([d.wheel, d.view.panel]).toEqual([null, true]);

    await clickPiece(studio, 'a');
    await studio.until((now) => now.wheel, 'the wheel');
    await studio.press('m');
    await studio.until((now) => now.carry?.mode === 'move', 'the piece in hand');
    await studio.press('Escape');
    d = await studio.diag();
    expect([d.carry, d.view.panel]).toEqual([null, true]);
    await studio.press('Escape');
    expect((await studio.diag()).view.panel).toBe(false);
  });

  test('choosing a tool closes it, by button and by key, and building goes on beside it', async ({ studio }) => {
    await studio.open();
    await studio.click('view');
    await place(studio, 2, 0, 1);
    expect((await studio.diag()).view.panel).toBe(true);
    await studio.click('tool:select');
    expect((await studio.diag()).view.panel).toBe(false);
    await studio.click('view');
    await studio.press('w');
    const d = await studio.diag();
    expect([d.view.panel, d.tool]).toEqual([false, 'transform']);
  });

  test('Steps has its place: the button is off, the command says why, and it is closed afterwards', async ({
    studio,
  }) => {
    await studio.open({ project: PAIR });
    await studio.click('view');
    await studio.click('steps:open');
    let d = await studio.diag();
    expect(d.view.panel).toBe(false);
    expect(d.zones.find((zone) => zone.id === 'view').disabled).toBe(true);
    await command(studio, 'View panel');
    d = await studio.diag();
    expect(d.toast).toBe('Leave Steps to open the View panel');
    expect(d.view.panel).toBe(false);
    expect(d.steps).not.toBeNull();
    await studio.press('Escape');
    await studio.click('view');
    expect((await studio.diag()).view.panel).toBe(true);
  });

  test('the keyboard opens it, works it and closes it, and so does the command', async ({ studio }) => {
    await studio.open();
    await tab(studio, 'view');
    await studio.press('Enter');
    expect((await studio.diag()).view.panel).toBe(true);
    await tab(studio, 'view:front', 'view');
    await studio.press('Enter');
    await expectCamera(studio, FRONT);
    await tab(studio, 'viewpanel:close', 'view:front');
    await studio.press('Space');
    const closed = await studio.diag();
    expect([closed.view.panel, closed.focus]).toEqual([false, null]);
    await command(studio, 'View panel');
    expect((await studio.diag()).view.panel).toBe(true);
  });

  test('it stays through opening another build', async ({ studio }) => {
    await studio.open({ project: PAIR });
    await studio.click('view');
    await command(studio, 'New build');
    const d = await studio.until((now) => now.pieces === 0, 'the empty plate');
    expect(d.view.panel).toBe(true);
  });
});

const VIEW_KEY = 'bricklab.view.v1';
const prefs = (studio) => studio.page.evaluate((key) => localStorage.getItem(key), VIEW_KEY);
const seedPrefs = (studio, text) =>
  studio.page.addInitScript(
    ([key, text]) => {
      if (sessionStorage.getItem('e2e.view')) return;
      sessionStorage.setItem('e2e.view', '1');
      localStorage.setItem(key, text);
    },
    [VIEW_KEY, text],
  );
const apart = (a, b) => Math.max(...a.map((value, i) => Math.abs(value - b[i])));
// The colour of the top of piece a, between its studs, from the default view.
async function topColour(studio) {
  await quiet(studio);
  const { x, y } = await studio.screen(-3, 3, 1);
  return (await screenColours(studio.page, [{ x, y }]))[0];
}

test.describe('lighting', () => {
  test('its button steps through the four, a reload keeps the light, and nothing else is kept with it', async ({
    studio,
  }) => {
    await studio.open({ project: PAIR, settings: { gravity: false, sound: false } });
    expect((await studio.diag()).view.light).toBe('workshop');
    const workshop = await topColour(studio);
    expect(await prefs(studio), 'nothing is written before a light is chosen').toBeNull();
    await studio.click('view');
    await studio.click('light:next');
    let d = await studio.diag();
    expect(d.view.light).toBe('daylight');
    expect(d.toast).toBe('Lighting: Daylight');
    expect(apart(await topColour(studio), workshop), 'levels between Daylight and Workshop').toBeGreaterThan(4);
    expect(JSON.parse(await prefs(studio))).toEqual({ light: 'daylight' });
    expect(await savedSettings(studio)).toEqual({ gravity: false, sound: false });

    const daylight = await topColour(studio);
    await studio.reload();
    d = await studio.diag();
    expect([d.view.light, d.view.panel]).toEqual(['daylight', false]);
    expect(apart(await topColour(studio), daylight), 'levels after the reload').toBeLessThanOrEqual(1);

    await studio.click('view');
    for (const light of ['evening', 'flat', 'workshop']) {
      await studio.click('light:next');
      expect((await studio.diag()).view.light).toBe(light);
    }
    expect(apart(await topColour(studio), workshop), 'levels back in Workshop').toBeLessThanOrEqual(1);
    d = await studio.diag();
    expect(d.project).toEqual(PAIR);
    expect(d.history).toEqual({ undo: 0, redo: 0 });
  });

  test('the command opens the panel with the keyboard on the light', async ({ studio }) => {
    await studio.open();
    await command(studio, 'Lighting');
    let d = await studio.diag();
    expect([d.view.panel, d.focus, d.view.light]).toEqual([true, 'light:next', 'workshop']);
    await studio.press('Enter');
    await studio.press('Enter');
    d = await studio.diag();
    expect([d.view.light, d.focus]).toEqual(['evening', 'light:next']);
  });

  test('a kept light that is none opens in Workshop', async ({ studio }) => {
    await seedPrefs(studio, '{"light":"toString"}');
    await studio.open();
    expect((await studio.diag()).view.light).toBe('workshop');
  });

  test('kept text that is no JSON opens in Workshop, and a light chosen then is kept', async ({ studio }) => {
    await seedPrefs(studio, '{"light":');
    await studio.open();
    expect((await studio.diag()).view.light).toBe('workshop');
    await studio.click('view');
    await studio.click('light:next');
    expect(JSON.parse(await prefs(studio))).toEqual({ light: 'daylight' });
  });

  test('with no room on the device the light still changes', async ({ studio, page }) => {
    await page.addInitScript((key) => {
      const { setItem } = Storage.prototype;
      Storage.prototype.setItem = function (name, value) {
        if (name === key) throw new DOMException('full', 'QuotaExceededError');
        return setItem.call(this, name, value);
      };
    }, VIEW_KEY);
    await studio.open();
    await studio.click('view');
    await studio.click('light:next');
    const d = await studio.diag();
    expect([d.view.light, d.toast]).toEqual(['daylight', 'Lighting: Daylight']);
    expect(await prefs(studio)).toBeNull();
  });
});

for (const [renderer, name] of [
  ['webgl', 'WebGL 2'],
  ['webgpu', 'WebGPU'],
]) {
  test.describe(`on ${name}`, () => {
    test('a light draws the shadow map once, sends no piece, and every frame is the forced one', async ({
      studio,
      page,
    }) => {
      await watchUploads(page);
      await openOn(studio, renderer, { project: wall(65) });
      await studio.click('view');
      await studio.press('f');
      await quiet(studio);
      await countMaps(studio);
      await takeMaps(studio);
      await takeUploads(page);
      await studio.click('light:next');
      await quiet(studio);
      expect((await takeMaps(studio)).maps, 'maps drawn for one light').toBe(1);
      // The interface has buffers of its own, so only bytes written into buffers that were there are counted.
      expect(total(await takeUploads(page), 'vertex'), 'vertex bytes').toBe(0);

      await holdToForced(studio);
      for (const light of ['evening', 'flat', 'workshop']) {
        await studio.click('light:next');
        await studio.until((d) => d.view.light === light, light);
        await expectAsForced(studio, light);
      }
    });

    test('X-ray shows what is behind a piece, a click still picks the piece in front, and off is as before', async ({
      studio,
    }) => {
      await openOn(studio, renderer, { project: SCREENED });
      await studio.press('v');
      await studio.press('f');
      await studio.click('view');
      await studio.click('view:front');
      await quiet(studio);
      const at = await studio.screen(1, 2.4, 6),
        colour = async () => {
          await studio.pointerAway();
          await quiet(studio);
          return (await screenColours(studio.page, [at]))[0];
        };
      const solid = await colour();
      expect(solid[0] - solid[1], 'the snow face is not red').toBeLessThan(20);
      await studio.click('xray');
      expect((await studio.diag()).view.xray).toBe(true);
      expect((await studio.diag()).toast).toBe('X-ray on');
      const through = await colour();
      // The coral moves this face 10 levels toward red. The plate, if that was all behind it, moves it 17 toward green.
      expect(through[0] - through[1], 'the coral shows through').toBeGreaterThan(solid[0] - solid[1] + 5);
      await studio.page.mouse.click(at.x, at.y);
      const { wheel } = await studio.until((d) => d.wheel, 'the wheel');
      expect(wheel.id).toBe('snow');
      await studio.press('Escape');
      await studio.press('x');
      const d = await studio.diag();
      expect([d.view.xray, d.toast]).toEqual([false, 'X-ray off']);
      expect(apart(await colour(), solid), 'levels from the solid picture').toBeLessThanOrEqual(1);
      expect(d.project).toEqual(SCREENED);
      expect(d.history).toEqual({ undo: 0, redo: 0 });
    });

    test('X-ray sends no piece, turning in it sends none, and an edit in it sends the piece it made', async ({
      studio,
      page,
    }) => {
      await watchUploads(page);
      await openOn(studio, renderer, { project: wall(65) });
      // The first map a studio draws is drawn once more, in the next frame that moves the camera. That is not X-ray's.
      await studio.press('t');
      await quiet(studio);
      await countMaps(studio);
      await takeMaps(studio);
      await takeUploads(page);
      await studio.press('x');
      await quiet(studio);
      expect((await studio.diag()).view.xray).toBe(true);
      // The first time makes the mesh that draws what is seen through in order, with the shape of each part once.
      const first = await takeUploads(page);
      expect(total(first, 'vertex'), 'vertex bytes for the first X-ray').toBe(0);
      expect(total(first, 'made'), 'bytes of new vertex buffers for the first X-ray').toBeLessThan(3_000_000);
      expect((await takeMaps(studio)).maps, 'the first X-ray casts the shadows there were').toBe(0);
      await studio.press('x');
      await quiet(studio);
      await takeUploads(page);
      await studio.press('x');
      await quiet(studio);
      const on = await takeUploads(page);
      expect(total(on, 'vertex'), 'vertex bytes for X-ray on').toBe(0);
      // No new buffer for a part either: 65 pieces have a matrix and a colour each, and what is made is for the toast.
      expect(total(on, 'made'), 'bytes of new vertex buffers for X-ray on').toBeLessThan(65 * 76);
      expect((await takeMaps(studio)).maps, 'X-ray casts the shadows it cast').toBe(0);
      await studio.press('f');
      await quiet(studio);
      expect(total(await takeUploads(page), 'vertex'), 'vertex bytes for a turn of the view').toBe(0);
      await place(studio, 2, 0, 9);
      await studio.pointerAway();
      await quiet(studio);
      const edit = total(await takeUploads(page), 'vertex');
      expect(edit).toBeGreaterThan(0);
      expect(edit, 'vertex bytes for one piece').toBeLessThan(4096);
      await studio.press('x');
      await quiet(studio);
      // The camera has not drawn the part that was edited since, so its matrices go over once more, 128 of 64 bytes.
      const off = total(await takeUploads(page), 'vertex');
      expect(off, 'vertex bytes for X-ray off after an edit').toBeLessThanOrEqual(128 * 64);
      for (const what of ['on', 'off']) {
        await studio.press('x');
        await quiet(studio);
        expect(total(await takeUploads(page), 'vertex'), `vertex bytes for X-ray ${what} without one`).toBe(0);
      }
    });

    test('an edit and X right after a frame was drawn have the shadows they should too', async ({ studio }) => {
      await openOn(studio, renderer, { project: SCREENED });
      await studio.press('t');
      await quiet(studio);
      await holdToForced(studio);
      await studio.press('w');
      await studio.press('ControlOrMeta+A');
      for (const what of ['on', 'off']) {
        await studio.page.evaluate(async () => {
          const { world } = await import('./src/studio/stage.js');
          world.render();
          for (const key of ['ArrowRight', 'x'])
            window.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key }));
        });
        await studio.until((d) => d.view.xray === (what === 'on'), `X-ray ${what}`);
        await expectAsForced(studio, `a move and X-ray ${what}`);
      }
    });

    test('an edit and X in one breath both arrive, and every frame has the shadows it should', async ({ studio }) => {
      await openOn(studio, renderer, { project: SCREENED });
      await studio.press('t');
      await quiet(studio);
      await holdToForced(studio);
      await studio.press('w');
      await studio.press('ControlOrMeta+A');
      expect((await studio.diag()).sel).toHaveLength(2);
      const press = (keys) =>
        studio.page.evaluate((list) => {
          for (const init of list) window.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, ...init }));
        }, keys);
      await press([{ key: 'ArrowRight' }, { key: 'x' }]);
      await studio.until((d) => d.view.xray, 'X-ray');
      await expectAsForced(studio, 'a move and X-ray on');
      await press([{ key: 'ArrowRight' }, { key: 'x' }]);
      await studio.until((d) => !d.view.xray, 'X-ray off');
      await expectAsForced(studio, 'a move and X-ray off');
      const { project } = await studio.diag();
      expect(project.bricks.map((b) => b.x)).toEqual([2, 2]);
      // What is on screen is what a studio opened with that build shows.
      await studio.press('Escape');
      await studio.press('b');
      await studio.pointerAway();
      await quiet(studio);
      const spots = [await studio.screen(3, 3, 5), await studio.screen(3, 3, 3), await studio.screen(0.6, 0, 5)],
        here = await screenColours(studio.page, spots);
      await openOn(studio, renderer, { project });
      await studio.press('t');
      await studio.pointerAway();
      await quiet(studio);
      const fresh = await screenColours(studio.page, spots);
      here.forEach((colour, i) => expect(apart(colour, fresh[i]), `spot ${i}`).toBeLessThanOrEqual(1));
    });
  });
}

test('X with the wheel open still deletes, and the command turns X-ray on over Steps', async ({ studio }) => {
  await studio.open({ project: PAIR });
  await studio.press('v');
  await clickPiece(studio, 'a');
  await studio.until((d) => d.wheel, 'the wheel');
  await studio.press('x');
  let d = await studio.diag();
  expect([d.pieces, d.view.xray]).toEqual([1, false]);
  await studio.click('steps:open');
  await command(studio, 'Toggle X-ray');
  d = await studio.diag();
  expect(d.view.xray).toBe(true);
  expect(d.steps).not.toBeNull();
});

test('X-ray stays through opening another build and is gone after a reload', async ({ studio }) => {
  await studio.open({ project: PAIR });
  await studio.press('x');
  await command(studio, 'New build');
  await studio.until((d) => d.pieces === 0, 'the empty plate');
  expect((await studio.diag()).view.xray).toBe(true);
  await studio.reload();
  expect((await studio.diag()).view.xray).toBe(false);
});

// Where the camera stands round what it looks at, as an angle, a distance and a height.
const stand = ({ camera: { position: p, target: t } }) => ({
  angle: Math.atan2(p[0] - t[0], p[2] - t[2]),
  distance: Math.hypot(p[0] - t[0], p[1] - t[1], p[2] - t[2]),
  height: p[1] - t[1],
  target: t,
});
// Watches the camera for a few looks, and gives how far it turned between them. It has to keep looking at one point from
// one distance and height.
async function turns(studio, looks = 4) {
  const steps = [];
  let last = stand(await studio.diag());
  for (let i = 0; i < looks; i++) {
    await studio.frames(12);
    const now = stand(await studio.diag());
    expect(now.distance).toBeCloseTo(last.distance, 1);
    expect(now.height).toBeCloseTo(last.height, 1);
    now.target.forEach((value, axis) => expect(value).toBeCloseTo(last.target[axis], 3));
    const by = now.angle - last.angle;
    steps.push(Math.atan2(Math.sin(by), Math.cos(by)));
    last = now;
  }
  return steps;
}
const turning = (studio) => studio.until((d) => d.view.turntable, 'the turntable');
async function stopped(studio) {
  await studio.until((d) => !d.view.turntable, 'the turntable to stop');
  await studio.settled();
}

test.describe('the turntable', () => {
  test('it circles the build one way with only its own button on screen, and a click places nothing', async ({
    studio,
  }) => {
    // The build stands in a corner of the plate: the camera goes round it, not round the plate.
    const corner = build('Corner', [piece('a', 'b24', -14, 0, -12, COLOR.coral)]);
    await studio.open({ project: corner });
    const before = await studio.diag(),
      { angle, distance, height } = stand(before);
    await studio.click('view');
    await studio.click('turntable');
    const d = await turning(studio);
    expect(ids(d)).toEqual(['turntable']);
    const zone = d.zones[0];
    expect([zone.w, zone.h]).toEqual([168, 48]);
    const now = stand(d);
    expect(now.target).toEqual([-12, expect.closeTo(0.6, 3), -11]);
    expect(now.distance).toBeCloseTo(distance, 1);
    expect(now.height).toBeCloseTo(height, 1);
    expect(Math.abs(now.angle - angle), 'it starts from where the camera was').toBeLessThan(0.6);

    const steps = await turns(studio);
    const way = Math.sign(steps[0]);
    for (const step of steps) expect(step * way).toBeGreaterThan(0);

    const { width, height: tall } = studio.viewport();
    await studio.page.mouse.click(width / 2 + 90, tall / 2 + 60);
    await studio.page.mouse.click(width / 2 + 90, tall / 2 + 60, { button: 'right' });
    await studio.page.keyboard.press('r');
    await studio.page.keyboard.press('ControlOrMeta+Z');
    const after = await studio.diag();
    expect(after.project).toEqual(corner);
    expect([after.wheel, after.view.turntable, after.history]).toEqual([null, true, { undo: 0, redo: 0 }]);

    await studio.press('Escape');
    await stopped(studio);
    const rest = await studio.diag();
    expect(rest.view.panel, 'the panel comes back').toBe(true);
    expect(ids(rest)).toContain('viewpanel:close');
    expect(stand(rest).target, 'the view stays where it stopped').toEqual(now.target);
  });

  // Each way to start it with each way to stop it, on its own and over Steps.
  for (const over of [false, true])
    for (const start of ['a click', 'Tab and Enter', 'the command']) {
      // Steps has the panel's place, so only the command starts it there.
      if (over && start !== 'the command') continue;
      test(`started with ${start}${over ? ' over Steps' : ''}, every way to stop it does`, async ({ studio }) => {
        await studio.open({ project: PAIR });
        if (over) await studio.click('steps:open');
        else await studio.click('view');
        const had = await studio.diag();
        for (const stop of ['Escape', 'Space', 'Enter', 'Tab and Enter', 'the button', 'Ctrl+K']) {
          if (start === 'a click') await studio.click('turntable');
          else if (start === 'the command') await command(studio, 'Turntable');
          else {
            // The focus goes with what had it, so every round starts from the first control.
            await tab(studio, 'turntable');
            await studio.press('Enter');
          }
          const d = await turning(studio);
          expect(ids(d)).toEqual(['turntable']);
          expect(d.focus).toBeNull();
          if (stop === 'the button') await studio.click('turntable');
          else if (stop === 'Tab and Enter') {
            await studio.press('Tab');
            expect((await studio.diag()).focus).toBe('turntable');
            await studio.press('Enter');
          } else if (stop === 'Ctrl+K') {
            await studio.press('ControlOrMeta+K');
            await expect(paletteInput(studio.page)).toBeFocused();
            await studio.page.keyboard.press('Escape');
          } else await studio.press(stop);
          // How the camera comes to rest is the first test's, and without a graphics card it takes long.
          const back = await studio.until((now) => !now.view.turntable, `${stop} to stop it`);
          expect(ids(back), `after ${stop}`).toEqual(ids(had));
          expect([back.steps, back.focus, back.project], `after ${stop}`).toEqual([had.steps, null, had.project]);
        }
      });
    }

  test('the outline, the handles and the piece in hand go while it runs, and the selection comes back', async ({
    studio,
  }) => {
    const drawn = () =>
      studio.page.evaluate(async () => {
        const { world } = await import('./src/studio/stage.js');
        return { outline: world.outline.visible, ghost: world.ghost.visible };
      });
    await studio.open({ project: PAIR });
    await studio.click('tool:transform');
    await clickPiece(studio, 'a');
    await studio.until((d) => d.gizmo.length, 'the handles');
    expect((await drawn()).outline).toBe(true);
    await command(studio, 'Turntable');
    let d = await turning(studio);
    expect([d.gizmo, d.sel]).toEqual([[], ['a']]);
    expect(await drawn()).toEqual({ outline: false, ghost: false });
    await studio.press('Escape');
    await stopped(studio);
    d = await studio.diag();
    expect(d.gizmo).not.toEqual([]);
    expect((await drawn()).outline).toBe(true);
    expect(d.project).toEqual(PAIR);

    await studio.press('v');
    await clickPiece(studio, 'a');
    await studio.until((now) => now.wheel, 'the wheel');
    await studio.press('m');
    await studio.until((now) => now.carry?.mode === 'move', 'the piece in hand');
    await command(studio, 'Turntable');
    d = await turning(studio);
    expect([d.carry, d.wheel, d.project.bricks.length]).toEqual([null, null, 2]);
    expect(await drawn()).toEqual({ outline: false, ghost: false });
  });

  test('the marks of Measure and of a step go while it runs, and come back', async ({ studio }) => {
    const drawn = () =>
      studio.page.evaluate(async () => {
        const { world } = await import('./src/studio/stage.js');
        // The pieces of a step have frames, and those of Measure an outline.
        return [world.outline.visible || world.frameMeshes.length > 0, world.measureLine.visible];
      });
    await studio.open({ project: PAIR });
    await studio.press('m');
    await clickPiece(studio, 'a');
    await clickPiece(studio, 'b');
    await studio.until((d) => d.measure.length === 2, 'the two pieces');
    expect(await drawn()).toEqual([true, true]);
    await command(studio, 'Turntable');
    await turning(studio);
    expect(await drawn()).toEqual([false, false]);
    await studio.press('Escape');
    await stopped(studio);
    expect(await drawn()).toEqual([true, true]);

    await studio.press('b');
    await studio.click('steps:open');
    expect(await drawn()).toEqual([true, false]);
    await command(studio, 'Turntable');
    await turning(studio);
    expect(await drawn()).toEqual([false, false]);
    await studio.press('Escape');
    await stopped(studio);
    expect(await drawn()).toEqual([true, false]);
  });

  test('another command stops it first and then does what it does', async ({ studio }) => {
    await studio.open({ project: PAIR });
    await command(studio, 'Turntable');
    await turning(studio);
    await command(studio, 'Front view');
    await expectCamera(studio, FRONT);
    expect((await studio.diag()).view.turntable).toBe(false);
  });

  test('a drag turns the view by hand, and the circling goes on after it', async ({ studio }) => {
    await studio.open({ project: PAIR });
    await command(studio, 'Turntable');
    await turning(studio);
    const { height: before } = stand(await studio.diag()),
      { mouse } = studio.page;
    await mouse.move(700, 400);
    await mouse.down({ button: 'right' });
    await mouse.move(700, 340, { steps: 5 });
    await mouse.up({ button: 'right' });
    await studio.until((d) => Math.abs(stand(d).height - before) > 1, 'the view to tilt');
    // Damping lets the tilt run out.
    await studio.frames(90);
    const steps = await turns(studio, 3);
    for (const step of steps) expect(step * Math.sign(steps[0])).toBeGreaterThan(0);
    expect((await studio.diag()).wheel).toBeNull();
  });

  test('a wheel or a dialog that comes up by itself ends it', async ({ studio }) => {
    await studio.open({ project: PAIR });
    await studio.press('v');
    await studio.click('view');
    await tab(studio, 'turntable');
    // A press held on a piece opens its wheel after a moment, and the turntable starts within that moment.
    const { x, y } = await studio.screen(-3, 3, 1);
    await studio.page.mouse.move(x, y);
    await studio.page.mouse.down();
    await studio.page.keyboard.press('Enter');
    // The frame that would draw the wheel is the one that ends the turntable.
    await studio.until((now) => now.wheel && !now.view.turntable, 'the wheel, and the turntable to end');
    await studio.page.mouse.up();
    await studio.press('Escape');

    // The file is chosen before the turntable starts, and what was in it is said once it has been read.
    const chooser = studio.page.waitForEvent('filechooser');
    await command(studio, 'Open a file…');
    const file = await chooser;
    await command(studio, 'Turntable');
    await turning(studio);
    await studio.press('Tab');
    expect((await studio.diag()).focus).toBe('turntable');
    await file.setFiles({ name: 'broken.ldr', mimeType: 'text/plain', buffer: Buffer.from('1 nothing') });
    const after = await studio.until((now) => now.modal === 'report' || !now.view.turntable, 'the report');
    expect(after.view.turntable).toBe(false);
    expect(ids(after)).not.toContain('turntable');
    expect(after.focus, 'the focus goes with the button that had it').toBeNull();
  });

  test('a key held down starts it once', async ({ studio }) => {
    await studio.open({ project: PAIR });
    await studio.click('view');
    await tab(studio, 'turntable');
    await studio.page.keyboard.down('Enter');
    await studio.frames(2);
    for (let i = 0; i < 3; i++) await studio.page.keyboard.down('Enter');
    await studio.page.keyboard.up('Enter');
    await studio.frames(4);
    expect((await studio.diag()).view.turntable).toBe(true);
  });
});

for (const [renderer, name] of [
  ['webgl', 'WebGL 2'],
  ['webgpu', 'WebGPU'],
])
  test(`on ${name} the turntable draws no shadow map and sends no piece, with X-ray on as well`, async ({
    studio,
    page,
  }) => {
    await watchUploads(page);
    await openOn(studio, renderer, { project: wall(65) });
    await countMaps(studio);
    for (const xray of [false, true]) {
      if (xray) await studio.press('x');
      await command(studio, 'Turntable');
      expect((await turning(studio)).view.xray).toBe(xray);
      // The first map a studio draws is drawn once more when the camera first moves, which is now.
      await studio.frames(4);
      await takeMaps(studio);
      await takeUploads(page);
      // Without a graphics card a frame takes seconds, so not many.
      await studio.frames(8);
      const { maps, frames } = await takeMaps(studio);
      expect(frames, 'frames drawn').toBeGreaterThan(3);
      expect(maps, 'maps drawn').toBe(0);
      expect(total(await takeUploads(page), 'vertex'), 'vertex bytes').toBe(0);
      await studio.press('Escape');
      await studio.until((d) => !d.view.turntable, 'the turntable to stop');
    }
  });
