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
  });
}
