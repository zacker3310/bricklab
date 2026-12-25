// Ways of looking at the build: the View panel and what is in it. Nothing here may touch the document.
import { test, expect, COLOR } from './support/studio.js';
import { HOME, TOP, FRONT, expectCamera, place, tab } from './support/build.js';
import { piece, build } from './support/phone.js';
import { clickPiece } from './support/wheel.js';
import { palette, paletteInput, highlighted } from './support/panels.js';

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
