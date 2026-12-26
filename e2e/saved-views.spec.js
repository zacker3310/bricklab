// Views that a builder saves by name: the dialog, the commands, the undo step of each edit, and what a file or an assistant
// may do to them. The layout of the dialog is in tests/saved-views.test.js.
import { COLOR, expect } from './support/studio.js';
import { test, zoneIds, fillForm, applyForm, cancelForm, form, formError } from './support/panels.js';
import { palette, paletteInput, highlighted, commands, textShown } from './support/panels.js';
import { build, piece } from './support/move.js';
import { named } from './support/library.js';
import { everything, until } from './support/shelf.js';
import { spoken } from './support/catalog.js';
import { about, call, listenForTools } from './support/tools.js';

const PAIR = build([piece('a', 'b22', -4, 0, 0, COLOR.coral), piece('b', 'b22', 4, 0, 0, COLOR.azure)]);
const DOOR = { id: 'door', name: 'Door', position: [10, 6, 20], target: [1, 2, 3] },
  PLAN = { id: 'plan', name: 'Plan', position: [0.001, 60, 0.001], target: [0, 0, 0], projection: 'orthographic' };
const views = async (studio) => (await studio.diag()).project.cameras ?? null;
const near = (a, b, digits = 5) =>
  ['position', 'target'].forEach((k) => a[k].forEach((v, i) => expect(v, `${k} ${i}`).toBeCloseTo(b[k][i], digits)));

async function type(studio, name) {
  await studio.press('ControlOrMeta+K');
  await expect(paletteInput(studio.page)).toBeFocused();
  await studio.page.keyboard.type(name);
}
async function command(studio, name) {
  await type(studio, name);
  await expect(highlighted(studio.page)).toHaveText([name]);
  await studio.page.keyboard.press('Enter');
  await expect(palette(studio.page)).toHaveCount(0);
  await studio.frames();
}
async function openViews(studio) {
  if (!(await studio.diag()).view.panel) await studio.click('view');
  await studio.click('cams');
  return studio.until((d) => d.modal === 'cams', 'the saved views');
}

test('a view is saved, gone back to from anywhere in its own projection, and one undo takes it away', async ({
  studio,
}) => {
  await studio.open({ project: PAIR });
  await openViews(studio);
  expect((await textShown(studio)).join(' ')).toContain('No views yet.');
  await studio.click('cam:save');
  let d = await studio.diag();
  expect([d.toast, d.modal, d.undoLabel, d.history.undo]).toEqual(['Saved as View 1', 'cams', 'Save view', 1]);
  const [one] = d.project.cameras;
  expect(one).toEqual({ id: one.id, name: 'View 1', position: [34, 30, 42], target: [0, 2.2, 0] });
  await studio.press('Escape');
  await studio.press('o');
  await command(studio, 'Left view');
  await command(studio, 'Save this view');
  d = await studio.diag();
  expect(d.project.cameras.map(({ name, projection }) => [name, projection])).toEqual([
    ['View 1', undefined],
    ['View 2', 'orthographic'],
  ]);
  const flat = d.project.cameras[1];
  await openViews(studio);
  expect(await spoken(studio.page, `cam:go:${flat.id}`)).toBe('Look from View 2, orthographic');
  await studio.click(`cam:go:${one.id}`);
  d = await studio.settled();
  expect([d.modal, d.toast, d.camera.projection, d.view.ortho]).toEqual([null, 'View 1', 'perspective', false]);
  near(d.camera, one);
  await command(studio, 'View: View 2');
  d = await studio.settled();
  expect([d.camera.projection, d.view.ortho]).toEqual(['orthographic', true]);
  near(d.camera, flat);
  expect(d.history.undo, 'looking is no edit').toBe(2);
  await studio.press('ControlOrMeta+z');
  await studio.press('ControlOrMeta+z');
  d = await studio.diag();
  expect(d.project).toEqual(PAIR);
  expect(d.camera.projection, 'and undo leaves the camera').toBe('orthographic');
  await studio.press('ControlOrMeta+Shift+z');
  expect(await views(studio)).toEqual([one]);
});

test('a view is renamed, replaced and deleted on its page, each in one step, and Esc goes back one page', async ({
  studio,
  page,
}) => {
  await studio.open({ project: { ...PAIR, cameras: [DOOR, PLAN] } });
  await openViews(studio);
  await studio.click('cam:edit:door');
  expect(zoneIds(await studio.diag())).toEqual([
    'close',
    ...['go', 'replace', 'rename', 'delete'].map((what) => `cam:${what}:door`),
    'cams',
  ]);
  await studio.press('Escape');
  let d = await studio.diag();
  expect([d.modal, zoneIds(d).includes('cam:go:door')]).toEqual(['cams', true]);
  await studio.click('cam:edit:door');
  await studio.click('cam:rename:door');
  await expect(form(page)).toHaveCount(1);
  await fillForm(page, { name: '   ' });
  await applyForm(page);
  await expect(formError(page)).toHaveText('Give the view a name');
  await cancelForm(page);
  expect((await studio.diag()).history.undo).toBe(0);
  await studio.click('cam:rename:door');
  await fillForm(page, { name: '  Front door ' });
  await applyForm(page);
  d = await studio.until((now) => now.history.undo === 1, 'the new name');
  expect([d.undoLabel, d.toast]).toEqual(['Rename view', 'Renamed to Front door']);
  expect(d.project.cameras).toEqual([{ ...DOOR, name: 'Front door' }, PLAN]);
  await studio.click('cam:replace:door');
  d = await studio.diag();
  expect([d.undoLabel, d.toast]).toEqual(['Replace view', 'Front door replaced']);
  expect(d.project.cameras[0]).toEqual({ id: 'door', name: 'Front door', position: [34, 30, 42], target: [0, 2.2, 0] });
  // The same view again is no edit.
  await studio.click('cam:replace:door');
  d = await studio.diag();
  expect([d.toast, d.history.undo]).toEqual(['Nothing changed', 2]);
  await studio.click('cam:delete:door');
  d = await studio.diag();
  expect([d.undoLabel, d.toast, d.modal]).toEqual(['Delete view', 'Front door deleted', 'cams']);
  expect(d.project.cameras).toEqual([PLAN]);
  expect(zoneIds(d)).toContain('cam:go:plan');
  await studio.press('Escape');
  for (let i = 0; i < 3; i++) await studio.press('ControlOrMeta+z');
  expect(await views(studio)).toEqual([DOOR, PLAN]);
  // Each has the mark of a view on the history bar.
  expect((await studio.diag()).history).toEqual({ undo: 0, redo: 3 });
});

test('the keyboard reaches every control of the dialog, and a saved view from Steps', async ({ studio, page }) => {
  await studio.open({ project: { ...PAIR, cameras: [DOOR] } });
  await command(studio, 'Saved views');
  const reached = [];
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press('Tab');
    await studio.frames();
    reached.push((await studio.diag()).focus);
  }
  expect(reached).toEqual(['close', 'cam:go:door', 'cam:edit:door', 'cam:save']);
  await studio.press('Escape');
  await studio.click('steps:open');
  await command(studio, 'View: Door');
  const d = await studio.settled();
  near(d.camera, DOOR);
  expect(!!d.steps).toBe(true);
});

test('views survive a reload, a copy of the build and a version', async ({ studio, page }) => {
  await studio.open({ project: { ...PAIR, cameras: [DOOR, PLAN] } });
  await command(studio, 'Save this view');
  const kept = await views(studio);
  expect(kept).toHaveLength(3);
  await studio.autosaved();
  await studio.reload();
  expect(await views(studio)).toEqual(kept);
  await command(studio, 'Duplicate build');
  await until(async () => (await named(page)).map(([, doc]) => doc.cameras), 'the copy').toEqual([kept, kept]);
  await command(studio, 'Save a version');
  await applyForm(page);
  // Beside it there may be one that the library keeps by itself, of the build before its first change.
  const byHand = async () => (await everything(page)).versions.filter(({ reason }) => reason === 'manual');
  await until(async () => (await byHand()).length, 'the version').toBe(1);
  await command(studio, 'Saved views');
  await studio.click('cam:edit:door');
  await studio.click('cam:delete:door');
  expect(await views(studio)).toHaveLength(2);
  const [{ id }] = await byHand(),
    { meta } = await everything(page);
  expect(meta.find((record) => record.id === `doc:${id}`).doc.cameras).toEqual(kept);
});

test('a twenty-fifth view is refused with the reason, and the list has pages', async ({ studio }) => {
  const cameras = Array.from({ length: 24 }, (_, i) => ({ ...DOOR, id: `v${i}`, name: `Spot ${i}` }));
  await studio.open({ project: { ...PAIR, cameras } });
  await openViews(studio);
  const seen = new Set();
  for (let i = 0; i < 24; i++) {
    const d = await studio.diag();
    for (const id of zoneIds(d)) if (id.startsWith('cam:go:')) seen.add(id);
    if (d.zones.find((z) => z.id === 'page:next').disabled) break;
    await studio.click('page:next');
  }
  expect(seen.size).toBe(24);
  await studio.click('cam:save');
  const d = await studio.diag();
  expect([d.toast, d.history.undo]).toEqual(['A build keeps up to 24 saved views', 0]);
  expect(d.project.cameras).toEqual(cameras);
});

test('a file that keeps something else under the name says so and saves no view', async ({ studio }) => {
  const project = { ...PAIR, cameras: { mine: true } };
  await studio.open({ project });
  await openViews(studio);
  expect((await textShown(studio)).join(' ')).toContain('This file keeps something else');
  await studio.click('cam:save');
  const d = await studio.diag();
  expect(d.toast).toMatch(/^This file keeps something else/);
  expect(d.project).toEqual(project);
});

test('views with extreme numbers never break the camera, and Reset view gets back from them', async ({ studio }) => {
  const cameras = [
    ['far', [1000, 1000, 1000], [-1000, -1000, -1000]],
    ['close', [0, 0.0011, 0], [0, 0, 0]],
    ['under', [0, -900, 0], [0, 900, 0]],
    ['level', [-1000, 0, 0], [1000, 0, 0]],
    ['up', [3, 500, 3], [3, -2, 3]],
  ].flatMap(([id, position, target]) => [
    { id, name: id, position, target },
    { id: `${id}2`, name: `${id} flat`, position, target, projection: 'orthographic' },
  ]);
  await studio.open({ project: { ...PAIR, cameras } });
  for (const { id, name, target } of cameras) {
    await command(studio, `View: ${name}`);
    const d = await studio.settled();
    for (const v of [...d.camera.position, ...d.camera.target]) expect(Number.isFinite(v), id).toBe(true);
    const away = Math.hypot(...d.camera.position.map((v, i) => v - d.camera.target[i]));
    expect(away, id).toBeGreaterThan(12.9);
    target.forEach((v, i) => expect(d.camera.target[i], id).toBeCloseTo(v, 6));
    await studio.page.mouse.move(700 + 1, 400);
    await studio.frames();
    await command(studio, 'Reset view');
    near((await studio.settled()).camera, { position: [34, 30, 42], target: [0, 2.2, 0] });
  }
  expect((await studio.diag()).project.cameras).toEqual(cameras);
});

test('an assistant reads the view there is, and saves it by the same edit', async ({ studio, page }) => {
  await listenForTools(page);
  await studio.open({ project: PAIR });
  await studio.press('o');
  const { view } = await call(studio, 'inspect_brick_build', {});
  expect(view).toEqual((await studio.diag()).camera);
  expect((await about(studio, 'inspect_brick_build')).description).toContain('view');
  const cameras = [{ name: 'From here', ...view }];
  expect(await call(studio, 'edit_brick_build', { cameras, dry_run: true })).toMatchObject({ ok: true });
  expect(await views(studio)).toBeNull();
  await call(studio, 'edit_brick_build', { cameras, label: 'Save view' });
  const [saved] = await views(studio);
  expect(saved).toEqual({ id: saved.id, name: 'From here', ...view });
  await command(studio, 'View: From here');
  await expect(commands(page)).toHaveCount(0);
});

test('a view from far off is gone to in full, and the one after it zooms as far as ever', async ({ studio, page }) => {
  const far = { id: 'far', name: 'Far', position: [300, 250, 290], target: [0, 0, 0] };
  await studio.open({ project: { ...PAIR, cameras: [DOOR, far] } });
  const furthest = async () => {
    await page.mouse.move(700, 300);
    for (let i = 0; i < 40; i++) await page.mouse.wheel(0, 900);
    const { camera } = await studio.settled();
    return Math.hypot(...camera.position.map((v, i) => v - camera.target[i]));
  };
  await command(studio, 'View: Door');
  const usual = await furthest();
  await command(studio, 'View: Far');
  near((await studio.settled()).camera, far, 3);
  await command(studio, 'View: Door');
  near((await studio.settled()).camera, DOOR);
  expect(await furthest()).toBeCloseTo(usual, 3);
});

test('a camera that still glides stops at the view it is sent to', async ({ studio, page }) => {
  await studio.open({ project: { ...PAIR, cameras: [DOOR] } });
  await studio.settled();
  await page.mouse.move(1150, 640);
  await page.mouse.down({ button: 'right' });
  await page.mouse.move(950, 600, { steps: 3 });
  await page.mouse.up({ button: 'right' });
  await page.evaluate(async () => (await import('./src/studio/actions.js')).action('cam:go:door'));
  near((await studio.settled()).camera, DOOR);
});

test('Edit and Delete by keyboard hand the focus on', async ({ studio, page }) => {
  await studio.open({ project: { ...PAIR, cameras: [DOOR, PLAN] } });
  await command(studio, 'Saved views');
  for (let i = 0; i < 3; i++) await page.keyboard.press('Tab');
  expect((await studio.diag()).focus).toBe('cam:edit:door');
  await page.keyboard.press('Enter');
  await studio.frames();
  expect((await studio.diag()).focus).toBe('cam:go:door');
  for (let i = 0; i < 3; i++) await page.keyboard.press('Tab');
  expect((await studio.diag()).focus).toBe('cam:delete:door');
  await page.keyboard.press('Enter');
  await studio.frames();
  expect((await studio.diag()).focus).toBe('cam:save');
});
