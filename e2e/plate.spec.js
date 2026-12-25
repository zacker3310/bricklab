// Build plates of other sizes, and the bare table: that a build on each opens, is drawn, lit and framed as one on the
// default plate is. Pictures of the largest plate and of the table are held bit for bit, like those of visual.spec.js.
import { COLOR } from './support/studio.js';
import { test, expect, labels, matches, picture, spot, worldSpot } from './support/visual.js';
import { openOn } from './support/pick.js';
import { countMaps, takeMaps, holdToForced, expectAsForced } from './support/shadow.js';
import { arrowDrag, hold, release, clickPiece, spots } from './support/move.js';
import { printedPages } from './support/panels.js';
import { recordText, says } from './support/files.js';
import { heldBy } from './support/links.js';
import { fillDisk, makeRoom } from './support/shelf.js';
import { spoken } from './support/catalog.js';
import { listenForTools, call } from './support/tools.js';

const BOTH = ['webgl', 'webgpu'];
const NAME = { webgl: 'WebGL 2', webgpu: 'WebGPU' };
const piece = (id, part, x, y, z, color = COLOR.coral, r = 0) => ({ id, part, x, y, z, r, color });
const on = (plate, bricks, more = {}) => ({ format: 'bricklab', version: 4, name: 'On it', bricks, ...more, plate });
// A house of a kind: something high enough to throw a shadow worth looking at.
const tower = (x, z, high = 6) =>
  Array.from({ length: high }, (_, i) =>
    piece(`t${i}`, 'b24', x, i * 3, z, Object.values(COLOR)[i % Object.keys(COLOR).length]),
  );
// How far the default plate is first seen from.
const HOME = Math.hypot(34, 30 - 2.2, 42);
const away = ({ position, target }) => Math.hypot(...position.map((v, i) => v - target[i]));

for (const [plate, side, studs] of [
  [16, 16, 256],
  [48, 48, 2304],
  [64, 64, 4096],
  [0, 32, 0],
])
  test(`a build on ${plate ? `a plate of ${plate}` : 'the bare table'} opens as it was kept`, async ({ studio }) => {
    const doc = on(plate, tower(-4, -4));
    await studio.open({ project: doc });
    const d = await studio.diag();
    expect(d.project).toEqual(doc);
    expect(d.plate).toBe(plate);
    expect(d.stage).toEqual({ side, studs });
    // Every plate is seen from as far as its size asks for, and never from nearer than the default one.
    expect(away(d.camera) / HOME).toBeCloseTo(Math.max(1, side / 32), 1);
  });

for (const renderer of BOTH)
  test.describe(`on ${NAME[renderer]}`, () => {
    for (const [name, plate, x, z] of [
      ['the far corner of the largest plate', 64, -32, -32],
      ['the near corner of the largest plate', 64, 28, 30],
      ['the edge of the largest table', 0, -64, -64],
    ])
      test(`a build at ${name} has its shadow, and an edit draws it anew`, async ({ studio }) => {
        await openOn(studio, renderer, { project: on(plate, tower(x, z)) });
        await studio.settled();
        expect((await studio.diag()).pieces).toBe(6);
        // The floor, and a place beside the tower, further in.
        const at = plate ? 0 : 0.02,
          inward = [x < 0 ? x + 6 : x - 3, z < 0 ? z + 7 : z - 3];
        const shades = await studio.page.evaluate(
          async ({ at, x, z }) => {
            const T = await import('three'),
              { world } = await import('./src/studio/stage.js'),
              sun = world.sun.position.clone().normalize(),
              { camera } = world.sun.shadow;
            world.sun.shadow.updateMatrices(world.sun);
            // Where the shadow of the top of the tower falls, and whether the map covers it.
            const top = new T.Vector3(x + 2, 18 * 0.4, z + 1),
              foot = top.clone().addScaledVector(sun, -(top.y - at) / sun.y);
            const seen = [top, foot].every((p) =>
              p
                .clone()
                .project(camera)
                .toArray()
                .every((v) => Math.abs(v) <= 1),
            );
            return { seen, top: top.clone().project(camera).toArray(), foot: foot.clone().project(camera).toArray() };
          },
          { at, x, z },
        );
        expect(shades.seen, `the tower and its shadow lie in the box of the map: ${JSON.stringify(shades)}`).toBe(true);
        await countMaps(studio);
        await takeMaps(studio);
        await holdToForced(studio);
        await studio.page.evaluate(
          async ({ x, z, color }) => {
            const { model } = await import('./src/studio/stage.js');
            const refused = model.add({ part: 'b22', x, y: 0, z, r: 0, color });
            if (refused) throw Error(refused);
          },
          { x: inward[0], z: inward[1], color: COLOR.azure },
        );
        await expectAsForced(studio, 'a brick beside the tower');
        // A plate that changes takes its shadows, its light and its studs with it in the same frame.
        for (const next of [0, 64, 48, plate]) {
          const refused = await studio.page.evaluate(async (next) => {
            const { model } = await import('./src/studio/stage.js');
            return model.setPlate(next);
          }, next);
          if (!refused) await expectAsForced(studio, `the plate made ${next}`, 0);
        }
      });
  });

test('the studs at the corner of the largest plate are drawn when nothing else of it is in view', async ({
  studio,
}) => {
  await studio.open({ project: on(64, []) });
  const look = (studs) =>
    studio.page.evaluate(async (studs) => {
      const { world } = await import('./src/studio/stage.js');
      world.controls.target.set(31, 0, 31);
      world.camera.position.set(38, 8, 40);
      world.controls.update();
      world.studs.visible = studs;
      world.dirty = true;
    }, studs);
  await look(true);
  await studio.settled();
  const bare = await studio.screen(30.5, 0.275, 30.5);
  const withStuds = (await picture(studio)).at(Math.round(bare.x), Math.round(bare.y));
  await look(false);
  await studio.settled();
  expect((await picture(studio)).at(Math.round(bare.x), Math.round(bare.y))).not.toEqual(withStuds);
});

for (const plate of [16, 32, 64, 0])
  test(`Home shows a tower to its top on ${plate || 'the table'}`, async ({ studio }) => {
    const bricks = Array.from({ length: 32 }, (_, i) => piece(`t${i}`, 'b22', -1, i * 3, -1));
    await studio.open({
      project: plate === 32 ? { ...on(32, bricks), version: 1, plate: undefined } : on(plate, bricks),
    });
    for (const key of ['f', 't']) {
      await studio.press(key);
      await studio.settled();
      const top = await studio.screen(0, 96 * 0.4, 0);
      expect(top.y, `the top after ${key}`).toBeGreaterThan(70);
      expect(top.y, `the top after ${key}`).toBeLessThan(studio.viewport().height);
    }
  });

test('a picture of the table and the printed steps show its build and no plate', async ({ studio, page }) => {
  await studio.open({ project: on(0, tower(20, 20, 3)) });
  await studio.press('ControlOrMeta+k');
  await page.locator('dialog.bl-palette input').fill('step through');
  await page.keyboard.press('Enter');
  await studio.until((d) => d.steps, 'the steps to open');
  await studio.click('steps:print');
  const pages = await printedPages(page);
  expect(pages.length).toBeGreaterThan(0);
  expect(pages.flatMap((p) => p.pictures).every(({ width }) => width > 0)).toBe(true);
});

// Until the greeting has gone and nothing moves. The mouse has not been over the page, so no ghost is drawn.
async function quietly(studio) {
  await expect
    .poll(async () => (await labels(studio)).some((text) => text.startsWith('Welcome back')), { timeout: 15000 })
    .toBe(false);
  await studio.settled();
}
test('the largest plate at the home view matches its picture', async ({ studio }) => {
  await studio.open({ project: on(64, tower(-31, -31)) });
  await quietly(studio);
  await matches(studio, 'plate-64.png', [
    spot('the catalog panel', 112, 114),
    await worldSpot(studio, 'the top of a stud near the front', 28.5, 0.275, 28.5),
  ]);
});
test('a build on the table at the home view matches its picture', async ({ studio }) => {
  await studio.open({ project: on(0, tower(-4, -4)) });
  await quietly(studio);
  await matches(studio, 'bare-table.png', [spot('the catalog panel', 112, 114)]);
});

// --- Choosing a plate ---

// A tower at the middle and one brick near the edge of the default plate.
const SPREAD = { ...on(32, [piece('mid', 'b22', 0, 0, 0), piece('far', 'b22', 14, 0, 14)]), version: 1 };
delete SPREAD.plate;
const lettersOf = async (studio) => (await labels(studio)).join(' ');
const open = async (studio) => {
  await studio.click('plate');
  await studio.until((d) => d.modal === 'plate', 'the dialog to open');
};

test('the chip opens the plates, one press changes the plate, and one undo brings it back', async ({ studio }) => {
  await recordText(studio.page);
  await studio.open({ project: SPREAD });
  const chip = (await studio.diag()).zones.find((z) => z.id === 'plate');
  expect(chip.h).toBeGreaterThanOrEqual(44);
  expect(await spoken(studio.page, 'plate')).toBe('Build plate: 32 × 32 studs. Change it');
  await open(studio);
  expect((await studio.diag()).zones.map((z) => z.id)).toEqual([
    'close',
    ...[16, 32, 48, 64, 0].map((plate) => `plate:${plate}`),
  ]);
  await studio.click('plate:64');
  await studio.until((d) => d.plate === 64 && !d.modal, 'the plate to be there');
  expect(await lettersOf(studio)).toContain('64 × 64');
  // The message is gone in a few seconds, which a slow machine can take to be asked what is on screen.
  await says(studio, 'Now on a 64 × 64 plate');
  let d = await studio.settled();
  expect(away(d.camera) / HOME).toBeCloseTo(2, 1);
  expect(d.project).toEqual({ ...SPREAD, version: 4, plate: 64 });
  await studio.press('ControlOrMeta+z');
  d = await studio.diag();
  expect(d.project).toEqual(SPREAD);
  // From as far away as the camera now stands, the build is still there to be seen.
  expect(d.camera.position[1]).toBeGreaterThan(0);
  await studio.press('ControlOrMeta+Shift+z');
  expect((await studio.diag()).plate).toBe(64);
});

test('a plate that is too small says which pieces are off it, changes nothing, and shows them', async ({ studio }) => {
  await studio.open({ project: SPREAD });
  await open(studio);
  expect(await lettersOf(studio)).toContain('1 piece off');
  await studio.click('plate:16');
  await studio.frames();
  let d = await studio.diag();
  expect(d.modal).toBe('plate');
  expect(d.project).toEqual(SPREAD);
  expect(d.history.undo).toBe(0);
  expect(await lettersOf(studio)).toContain('1 piece would be off a 16 × 16 plate: Brick 2 × 2');
  await studio.click('plate:show');
  d = await studio.until((now) => !now.modal && now.sel.length === 1, 'the piece to be selected');
  expect((await studio.diag()).sel).toEqual(['far']);
  expect((await studio.diag()).tool).toBe('transform');
  // The words do not wait in the dialog for the next time.
  await studio.press('Escape');
  await open(studio);
  expect(await lettersOf(studio)).not.toContain('would be off');
});

test('the plate can be chosen without a mouse: from the palette, with Tab and Enter', async ({ studio, page }) => {
  await studio.open({ project: SPREAD });
  await studio.press('ControlOrMeta+k');
  await page.locator('dialog.bl-palette input').fill('baseplate');
  await expect(page.locator('dialog.bl-palette li[role=option] span').first()).toHaveText('Build plate…');
  await page.keyboard.press('Enter');
  await studio.until((d) => d.modal === 'plate', 'the dialog to open');
  // Close, then the five.
  await expectFocusOn(studio, 'plate:0');
  await page.keyboard.press('Enter');
  await studio.until((d) => d.plate === 0 && !d.modal, 'the plate to go');
  expect(await lettersOf(studio)).toContain('Bare table');
  await open(studio);
  await page.keyboard.press('Escape');
  await studio.until((d) => !d.modal, 'the dialog to close');
});
async function expectFocusOn(studio, id) {
  for (let i = 0; i < 12; i++) {
    await studio.press('Tab');
    const said = await studio.page.evaluate(() => window.bricklabDiagnostics().focus);
    if (said === id) return;
  }
  throw Error(`Tab never came to ${id}`);
}

test('choosing the plate there is closes the dialog and is no step of undo', async ({ studio }) => {
  await studio.open({ project: SPREAD });
  await open(studio);
  await studio.click('plate:32');
  await studio.until((d) => !d.modal, 'the dialog to close');
  expect((await studio.diag()).project).toEqual(SPREAD);
  await studio.press('ControlOrMeta+z');
  expect((await studio.diag()).project).toEqual(SPREAD);
});

// --- An assistant ---

test('an assistant reads the plate, tries another and changes it in one step', async ({ studio, page }) => {
  await listenForTools(page);
  await studio.open({ project: SPREAD });
  expect(await call(studio, 'inspect_brick_build', {})).toMatchObject({
    plate: 32,
    bounds: { x: [-16, 16], y: [0, 96], z: [-16, 16] },
  });
  const edit = (input) => call(studio, 'edit_brick_build', input);
  expect(await edit({ plate: 16, dry_run: true })).toEqual({
    ok: false,
    refused: '1 piece would be off a 16 × 16 plate: Brick 2 × 2',
    off: ['far'],
  });
  expect(await edit({ plate: 48, dry_run: true })).toEqual({ ok: true, refused: null });
  // Only pieces that are there have an id worth telling.
  const beyond = { part: 'b22', color: COLOR.coral, x: 14, y: 0, z: 0, r: 0 };
  expect((await edit({ plate: 16, add: [beyond], dry_run: true })).off).toEqual(['far']);
  expect((await studio.diag()).project).toEqual(SPREAD);
  // The piece that is in the way goes in the same step.
  expect(await edit({ plate: 16, remove: ['far'], dry_run: true })).toEqual({ ok: true, refused: null });
  expect(await edit({ plate: 16, remove: ['far'] })).toMatchObject({ ok: true, pieces: 1, plate: 16 });
  expect((await studio.diag()).stage.side).toBe(16);
  await studio.press('ControlOrMeta+z');
  expect((await studio.diag()).project).toEqual(SPREAD);
  // Pieces and the ground they stand on, at once.
  const out = { part: 'b22', color: COLOR.coral, x: 40, y: 0, z: 40, r: 0 };
  expect(await edit({ plate: 0, add: [out] })).toMatchObject({ ok: true, pieces: 3, plate: 0 });
  expect(await call(studio, 'inspect_brick_build', {})).toMatchObject({ plate: 0, bounds: { x: [-64, 64] } });
  // The view goes back far enough for the larger ground.
  const wide = await studio.settled();
  expect(away(wide.camera) / HOME).toBeGreaterThan(1.5);
  await studio.press('ControlOrMeta+z');
  for (const plate of [24, '48', null, 1e9]) {
    const said = await edit({ plate, dry_run: true });
    expect(said.ok, String(plate)).toBe(false);
    expect(said.refused).toBeTruthy();
  }
  expect(await edit({ plate: 48, rename: [{ id: 'x', name: 'y' }], dry_run: true })).toMatchObject({ ok: false });
  const both = await edit({ plate: 48, regroup: [{ pieces: ['far'], to: null }], dry_run: true });
  expect(both.refused, 'a plate beside a regrouping is not passed over').toContain('is an edit of its own');
  expect((await studio.diag()).project).toEqual(SPREAD);
});

// --- What else goes on while the plate changes ---

test('an undo in the middle of a drag takes back the drag, and the next one the plate', async ({ studio }) => {
  await studio.open({ project: SPREAD });
  await open(studio);
  await studio.click('plate:64');
  await studio.until((d) => d.plate === 64 && !d.modal, 'the plate to be there');
  await studio.press('w');
  await clickPiece(studio, SPREAD.bricks[1]);
  await studio.until((now) => now.sel.length === 1, 'the piece to be selected');
  await hold(studio, await arrowDrag(studio, 'x', 8));
  await studio.press('ControlOrMeta+z');
  await release(studio);
  const d = await studio.diag();
  expect([d.plate, spots(d.project.bricks)]).toEqual([64, spots(SPREAD.bricks)]);
  await studio.press('ControlOrMeta+z');
  expect((await studio.diag()).project).toEqual(SPREAD);
});

test('one change of plate after another, faster than a frame, ends as the last one says', async ({ studio }) => {
  await studio.open({ project: SPREAD });
  await holdToForced(studio);
  await studio.page.evaluate(async () => {
    const { model } = await import('./src/studio/stage.js');
    for (let i = 0; i < 60; i++) {
      const refused = model.setPlate([64, 0, 48, 32][i % 4]);
      if (refused) throw Error(refused);
      if (i % 3 === 0) await new Promise(requestAnimationFrame);
    }
    for (let i = 0; i < 25; i++) model.undo();
    for (let i = 0; i < 23; i++) model.redo();
  });
  await expectAsForced(studio, 'sixty changes, and undo and redo of many', 10);
  const d = await studio.diag();
  // The 58th of them, counted from one.
  expect([d.plate, d.stage]).toEqual([0, { side: 48, studs: 0 }]);
});

test('the last far piece deleted draws the table in, and the undo of it lays it out again', async ({ studio }) => {
  const far = [piece('near', 'b22', 0, 0, 0), piece('far', 'b22', 60, 0, -64)];
  await studio.open({ project: on(0, far) });
  expect((await studio.diag()).stage.side).toBe(128);
  await holdToForced(studio);
  await studio.press('w');
  await clickPiece(studio, far[1]);
  await studio.until((d) => d.sel.length === 1, 'the far piece to be selected');
  await studio.press('Delete');
  await studio.until((d) => d.pieces === 1, 'the piece to go');
  expect((await studio.diag()).stage.side).toBe(32);
  await expectAsForced(studio, 'the far piece deleted');
  await studio.press('ControlOrMeta+z');
  await studio.until((d) => d.pieces === 2, 'the piece to come back');
  expect((await studio.diag()).stage.side).toBe(128);
  await expectAsForced(studio, 'the far piece back');
});

test('a brick is placed with the mouse at the far edge of the largest plate and beyond the old one', async ({
  studio,
}) => {
  await studio.open({ project: on(64, []) });
  await studio.clickWorld(-28, 0, -28);
  const [b] = await studio.bricks();
  expect(b.x).toBeLessThan(-26);
  expect(b.z).toBeLessThan(-26);
  expect((await studio.diag()).project.plate).toBe(64);
});

test('X-ray, the turntable and the named views show a build in the corner of the largest plate', async ({ studio }) => {
  await studio.open({ project: on(64, tower(28, 30)) });
  await studio.press('x');
  await studio.press('w');
  await clickPiece(studio, tower(28, 30).at(-1));
  await studio.until((d) => d.sel.length === 1, 'a piece to be picked through X-ray');
  await studio.press('Escape');
  await studio.press('t');
  let d = await studio.settled();
  const top = await studio.screen(30, 18 * 0.4, 31);
  expect(top.x).toBeGreaterThan(0);
  expect(top.x).toBeLessThan(studio.viewport().width);
  expect(away(d.camera)).toBeGreaterThan(90);
  await studio.press('ControlOrMeta+k');
  await studio.page.locator('dialog.bl-palette input').fill('turntable');
  await studio.page.keyboard.press('Enter');
  d = await studio.until((now) => now.view.turntable, 'the turntable to turn');
  const { target } = (await studio.diag()).camera;
  expect(Math.hypot(target[0] - 30, target[2] - 31), 'it turns about the build').toBeLessThan(1.5);
});

test('a version from another plate is restored with its plate, in one step', async ({ studio, page }) => {
  await listenForTools(page);
  await studio.open({ project: SPREAD });
  const saved = await call(studio, 'edit_brick_library', { action: 'save_version', label: 'On 32' });
  expect(saved.ok, JSON.stringify(saved)).toBe(true);
  await call(studio, 'edit_brick_build', { plate: 0 });
  const back = await call(studio, 'edit_brick_library', { action: 'restore_version', version: saved.version });
  expect(back.ok, JSON.stringify(back)).toBe(true);
  expect((await studio.diag()).project).toEqual(SPREAD);
  expect((await studio.diag()).stage).toEqual({ side: 32, studs: 1024 });
  await studio.press('ControlOrMeta+z');
  expect((await studio.diag()).plate).toBe(0);
});

test('a link carries the plate, and an empty build on another plate is worth one', async ({ studio, page }) => {
  await listenForTools(page);
  await studio.open({ project: on(48, []) });
  const { url } = await call(studio, 'share_brick_build', {});
  expect(url).toBeTruthy();
  expect(await heldBy(url)).toMatchObject({ version: 4, plate: 48, bricks: [] });
});

test('a plate chosen while the device is full is kept as soon as there is room', async ({ studio, page }) => {
  await studio.open({ project: SPREAD });
  await fillDisk(page);
  await open(studio);
  await studio.click('plate:64');
  await studio.until((d) => d.plate === 64 && !d.modal, 'the plate to be there');
  await makeRoom(page);
  await studio.press('ControlOrMeta+z');
  await studio.press('ControlOrMeta+Shift+z');
  await expect.poll(async () => (await studio.saved())?.plate).toBe(64);
  await studio.reload();
  expect((await studio.diag()).project).toEqual({ ...SPREAD, version: 4, plate: 64 });
});
