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
    expect(ids(open).slice(before.length, before.length + 6)).toEqual(NAMED);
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
      expect(total(await takeUploads(page), 'vertex'), 'vertex bytes for X-ray off').toBe(0);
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
