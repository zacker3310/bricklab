// Which piece is under the pointer. Every click, hover, drag and tap on the build asks it, so the answer may never
// change, and it has to stay cheap however large the build is.
//
// Both are held here against the slow way of finding out, Three's own ray test on every piece that is drawn, which is
// how the studio did it before it had a grid (dist/src/pick-grid.js). The two are asked at every point of a lattice over
// the view (support/pick.js) and have to give the same piece and the same point, to the last bit, in each state the
// studio can be in. What the studio's answer cost is counted and not timed: how many pieces it put through Three's exact
// test.
import { test, expect, COLOR } from './support/studio.js';
import { wall } from './support/render.js';
import { chooseFile } from './support/files.js';
import { build, piece, clickPiece, squareDrag, hold, release } from './support/move.js';
import { palette, paletteInput, highlighted } from './support/panels.js';
import { openOn, compare, areaOf, everyPart, lookedAt, shuffle } from './support/pick.js';
import { scene } from '../tools/perf-scene.mjs';

// CI draws in software and takes about 2.5 seconds for one frame of 2,000 pieces, and picking draws none. The tests with
// that many pieces ask for few frames, sixteen at most on a machine that slow, and give each of them this long.
const SLOWLY = { timeout: 60_000 };
// The most pieces one pick may put through the exact test, however many are drawn. It takes five at most: a pick that
// went on past the nearest piece, through everything the ray comes near, would take 36 in the town.
const FEW = 16;

// Where the top centre of a seeded 2 x 4 brick is, as the driver's world coordinates: x and z in studs, y in plates.
const top = (brick) => [brick.x + 2, brick.y + 3, brick.z + 1];
// The same brick's box, for areaOf.
const boxOf = (brick) => ({ x: brick.x, x2: brick.x + 4, y: brick.y, y2: brick.y + 3, z: brick.z, z2: brick.z + 2 });

// Asks at every point of the lattice. `what` names the state in a failure.
async function picks(studio, what, options) {
  const found = await compare(studio, options);
  expect(found.wrong, what).toEqual([]);
  expect(found.most, `${what}: the most pieces tested for one pick`).toBeLessThanOrEqual(FEW);
  return found;
}

// Runs a command by typing its name into the palette.
async function command(studio, name) {
  await studio.press('ControlOrMeta+K');
  await expect(paletteInput(studio.page)).toBeFocused();
  await studio.page.keyboard.type(name);
  await expect(highlighted(studio.page)).toHaveText([name]);
  await studio.page.keyboard.press('Enter');
  await expect(palette(studio.page)).toHaveCount(0);
  await studio.frames();
}

// Opens the wheel on a brick, whatever the tool in hand, and picks a slot of it.
async function useWheel(studio, brick, slot) {
  await studio.clickWorld(...top(brick), { button: 'right' });
  await studio.until((d) => d.wheel?.id === brick.id, 'the wheel to open on the brick');
  await studio.clickSlot(slot);
}

for (const [renderer, name] of [
  ['webgl', 'WebGL 2'],
  ['webgpu', 'WebGPU'],
]) {
  test.describe(`on ${name}`, () => {
    test('a town of 2,000 pieces: as it opens, from the top, turned and low, and closer', async ({ studio, page }) => {
      await openOn(studio, renderer, { project: scene(2000) });
      const opened = await picks(studio, 'the first view');
      expect(opened.points).toBeGreaterThanOrEqual(400);
      expect(opened.drawn).toBe(2000);
      expect(opened.ids.length, 'pieces under the lattice').toBeGreaterThan(100);
      expect(opened.ground).toBeGreaterThan(100);

      // The studio picks with the camera of the last frame it drew, so each new view has to be drawn once. None of them
      // has to come to rest: every point is asked about with the camera where it is.
      await studio.press('t');
      // The town is taller than the view from the top shows from its usual 52 studs up, so it is seen from further up.
      const { position } = (await studio.diag()).camera;
      expect([position[0], position[1] > 52 && position[1] < 90]).toEqual([0, true]);
      expect((await picks(studio, 'from the top')).ids.length).toBeGreaterThan(100);
      await studio.press('f');

      // The right button turns the camera. It goes down on the ground beside the plate, where there is no piece to open
      // a wheel on, and one long pull takes the camera round and down until the top of the view looks over the horizon.
      const from = await studio.worldPoint(24, 0, 0);
      await page.mouse.move(from.x, from.y);
      await page.mouse.down({ button: 'right' });
      await page.mouse.move(from.x - 260, from.y - 420);
      await page.mouse.up({ button: 'right' });
      await studio.frames();
      const low = await picks(studio, 'turned and low');
      expect(low.nothing, 'points over the horizon').toBeGreaterThan(100);
      expect(low.ids.length).toBeGreaterThan(50);
      const reach = async () => {
        const { position, target } = (await studio.diag()).camera;
        return Math.hypot(...position.map((v, i) => v - target[i]));
      };
      const far = await reach();
      await page.mouse.wheel(0, -400);
      await studio.frames();
      expect(await reach()).toBeLessThan(far);
      expect((await picks(studio, 'closer')).ids.length).toBeGreaterThan(50);
    });

    // The same points asked about through the flat camera, whose rays are all one way and start far behind the build.
    test('a town of 2,000 pieces through the flat camera: Home, Top, level, turned and closer', async ({
      studio,
      page,
    }) => {
      await openOn(studio, renderer, { project: scene(2000) });
      await studio.press('o');
      expect((await studio.diag()).camera.projection).toBe('orthographic');
      const flat = await picks(studio, 'Home, flat');
      expect(flat.ids.length).toBeGreaterThan(100);
      expect(flat.ground).toBeGreaterThan(100);
      await studio.press('t');
      expect((await picks(studio, 'Top, flat')).ids.length).toBeGreaterThan(100);
      await command(studio, 'Front view');
      const level = await picks(studio, 'Front, flat');
      expect(level.ids.length).toBeGreaterThan(30);
      expect(level.nothing, 'points where nothing is behind the build').toBeGreaterThan(100);
      expect(level.ground, 'the ground seen edge on').toBe(0);
      await studio.press('f');
      const from = await studio.worldPoint(24, 0, 0);
      await page.mouse.move(from.x, from.y);
      await page.mouse.down({ button: 'right' });
      await page.mouse.move(from.x - 260, from.y - 160);
      await page.mouse.up({ button: 'right' });
      await studio.frames();
      expect((await picks(studio, 'turned, flat')).ids.length).toBeGreaterThan(50);
      await page.mouse.wheel(0, -400);
      await studio.frames();
      expect((await picks(studio, 'closer, flat')).ids.length).toBeGreaterThan(50);
    });

    test('a town of 2,000 pieces, half of it not built yet in Steps, and all of it again after', async ({ studio }) => {
      await openOn(studio, renderer, { project: scene(2000) });
      await studio.click('steps:open');
      const { steps } = await studio.until((d) => d.steps, 'the steps to open', SLOWLY);
      // The keys go in all at once, in the page, because every step that is shown is a frame to draw.
      const next = Array(Math.round(steps.n / 2)).fill({ key: 'ArrowRight' });
      const half = await picks(studio, 'half way through the steps', { press: next });
      expect(half.drawn).toBeGreaterThan(800);
      expect(half.drawn).toBeLessThan(1200);
      expect(half.ids.length).toBeGreaterThan(50);
      const all = await picks(studio, 'the steps left again', { press: [{ key: 'Escape' }] });
      expect(all.drawn).toBe(2000);
    });

    test('pieces hidden by hand: one of them, then every one, then none', async ({ studio }) => {
      const seed = wall(64),
        target = seed.bricks[27];
      await openOn(studio, renderer, { project: seed });
      expect((await picks(studio, 'nothing hidden')).ids).toContain(target.id);
      await studio.click('tool:transform');
      await studio.clickWorld(...top(target));
      await command(studio, 'Hide selection');
      await studio.until((d) => d.visOff === 1, 'the brick to be hidden');
      const one = await picks(studio, 'one brick hidden');
      expect(one.drawn).toBe(63);
      expect(one.ids).not.toContain(target.id);

      await studio.press('ControlOrMeta+a');
      await command(studio, 'Hide selection');
      await studio.until((d) => d.visOff === 64, 'every brick to be hidden');
      const none = await picks(studio, 'every brick hidden');
      expect(none).toMatchObject({ drawn: 0, ids: [], ground: none.points });

      await command(studio, 'Show all pieces');
      await studio.until((d) => d.visOff === 0, 'the bricks to come back');
      expect((await picks(studio, 'everything shown again')).ids).toContain(target.id);
    });

    test('a piece in hand is not under the pointer, and is again once it is put back', async ({ studio }) => {
      const seed = wall(64),
        target = seed.bricks[27];
      await openOn(studio, renderer, { project: seed });
      await useWheel(studio, target, 'move');
      await studio.until((d) => d.carry?.mode === 'move', 'the brick to be in hand');
      const carried = await picks(studio, 'a brick in hand');
      expect(carried.drawn).toBe(63);
      expect(carried.ids).not.toContain(target.id);

      await studio.press('Escape');
      await studio.until((d) => !d.carry, 'the brick to be put back');
      expect((await picks(studio, 'the brick put back')).ids).toContain(target.id);
    });

    test('five pieces in the middle of a drag, put down, undone and done again', async ({ studio, page }) => {
      const seed = wall(64),
        five = [27, 9, 13, 49, 53].map((i) => seed.bricks[i]);
      await openOn(studio, renderer, { project: seed });
      await studio.click('tool:transform');
      for (const brick of five) await clickPiece(studio, brick, { modifiers: ['Shift'] });
      await studio.until((d) => d.sel.length === 5, 'the five bricks to be selected');

      // One brick over, each of them is drawn exactly where an equal one stands, so the ray meets both at the same point
      // and only their order in the mesh says which was hit: the one drawn earlier. That is the one dragged when they are
      // held over the next bricks, and the one standing there when they are held over the bricks before. The document
      // refuses both places, but the drag shows them.
      const [grip, next] = await squareDrag(studio, 4, 0),
        [, previous] = await squareDrag(studio, -4, 0),
        [, clear] = await squareDrag(studio, 0, 16);
      await hold(studio, [grip, next]);
      let d = await studio.diag();
      expect(d.history.undo, 'the document while the button is down').toBe(0);
      await picks(studio, 'held over the next five bricks');
      await page.mouse.move(previous.x, previous.y);
      await studio.frames();
      await picks(studio, 'held over the five before');

      await page.mouse.move(clear.x, clear.y);
      await studio.frames();
      const held = await picks(studio, 'held over the open plate');
      for (const brick of five) {
        const area = await areaOf(studio, boxOf({ ...brick, z: brick.z + 16 })),
          close = await picks(studio, `close to ${brick.id}`, { area, across: 8, down: 8 });
        expect(close.ids).toContain(brick.id);
      }

      await release(studio);
      d = await studio.until((now) => now.history.undo === 1, 'the bricks to land');
      expect(d.project.bricks[27].z).toBe(five[0].z + 16);
      const landed = await picks(studio, 'put down');
      expect(landed.ids).toEqual(held.ids);
      await studio.press('ControlOrMeta+z');
      await studio.until((now) => now.history.redo === 1, 'the undo');
      await picks(studio, 'undone');
      await studio.press('ControlOrMeta+Shift+z');
      await studio.until((now) => now.history.redo === 0, 'the redo');
      expect((await picks(studio, 'done again')).ids).toEqual(landed.ids);
    });

    test('a piece held in the very place of one of another part', async ({ studio }) => {
      // Where the two have a face in common the ray meets both at the same distance, and the order of the parts says which
      // was hit. The piece in hand is of the earlier part first and of the later one then. The document refuses both
      // places, and the piece goes back.
      const seed = build([
        piece('brick', 'b22', -4, 0, -6, COLOR.coral),
        piece('studs', 'n22a', 6, 0, -6, COLOR.azure),
        piece('slope', 's22', -4, 0, 6, COLOR.coral),
        piece('other', 'b22', 6, 0, 6, COLOR.azure),
      ]);
      await openOn(studio, renderer, { project: seed });
      await studio.click('tool:transform');
      for (const [held, still] of [seed.bricks.slice(0, 2), seed.bricks.slice(2)]) {
        const what = `${held.part} held over ${still.part}`;
        await clickPiece(studio, held);
        await studio.until((d) => d.sel[0] === held.id, `${held.id} to be selected`);
        await hold(studio, await squareDrag(studio, still.x - held.x, 0));
        const area = await areaOf(studio, { ...boxOf(still), x2: still.x + 2 }),
          over = await picks(studio, what, { area, across: 30, down: 30 });
        expect(over.tied, `${what}: points where both are met at one distance`).toBeGreaterThan(10);
        await release(studio);
        expect(await picks(studio, `${what}, let go`)).toMatchObject({ drawn: 4, tied: 0 });
      }
    });

    // The document takes a patch that gives a piece the id of another (tests/model-oracle.test.js holds it to that), and
    // the pieces with one id are drawn as one: the last of them in the list.
    test('two pieces an edit gave one id, and that edit undone and done again', async ({ studio, page }) => {
      const first = piece('first', 'b24', -8, 0, 0, COLOR.coral),
        last = piece('last', 'b24', 4, 0, 0, COLOR.azure),
        aside = piece('aside', 'b22', -2, 0, 8, COLOR.leaf);
      await openOn(studio, renderer, { project: build([first, last, aside]) });
      const places = [await areaOf(studio, boxOf(first)), await areaOf(studio, boxOf(last))],
        under = async (what) => {
          const ids = [];
          for (const area of places) ids.push((await picks(studio, what, { area, across: 12, down: 12 })).ids);
          return ids;
        },
        edit = (ops) => page.evaluate(async (ops) => (await import('./src/studio/stage.js')).model.batch(ops), ops);
      expect(await under('as opened')).toEqual([['first'], ['last']]);

      expect(await edit({ update: [{ id: 'first', patch: { id: 'last' } }] })).toBe(null);
      expect(await under('one id for both')).toEqual([[], ['last']]);
      expect(await edit({ update: [{ id: 'aside', patch: { x: 0 } }] })).toBe(null);
      expect(await under('another piece moved')).toEqual([[], ['last']]);
      await studio.click('undo');
      await studio.click('undo');
      expect((await studio.diag()).history.redo).toBe(2);
      expect(await under('undone')).toEqual([['first'], ['last']]);
      await studio.click('redo');
      expect(await under('done again')).toEqual([[], ['last']]);
      expect(await edit({ remove: ['last'] })).toBe(null);
      expect(await under('both deleted')).toEqual([[], []]);
      await studio.click('undo');
      expect(await under('both brought back')).toEqual([[], ['last']]);
      await studio.click('undo');
      expect(await under('two ids again')).toEqual([['first'], ['last']]);
      // Finding the last of them takes the whole list, and an edit after that costs what it changes again.
      const move = () => edit({ update: [{ id: 'aside', patch: { x: 0 } }] });
      expect(await lookedAt(studio, move), 'pieces looked at').toBe(1);
    });

    test('a file opened over the build', async ({ studio }) => {
      await openOn(studio, renderer, { project: wall(64) });
      expect((await picks(studio, 'the first build')).ids[0]).toMatch(/^brick/);
      const file = {
        name: 'tower.bricklab',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(scene(200))),
      };
      await chooseFile(studio, file);
      await studio.until((d) => d.pieces === 200 && !d.modal, 'the file to open');
      const opened = await picks(studio, 'the file');
      expect(opened.drawn).toBe(200);
      expect(opened.ids.length).toBeGreaterThan(30);
      expect(opened.ids.filter((id) => !id.startsWith('perf-'))).toEqual([]);
    });

    test('a part with no room left: one piece more, and one out of the middle', async ({ studio }) => {
      // A part starts with room for 64 pieces, so the next one gets it a new mesh.
      const seed = wall(64),
        target = seed.bricks[27];
      await openOn(studio, renderer, { project: seed });
      await studio.clickWorld(2, 0, 5);
      const d = await studio.until((now) => now.pieces === 65, 'the 65th brick');
      const grown = await picks(studio, 'one brick more than there was room for');
      expect(grown.ids).toContain(d.project.bricks[64].id);
      await studio.click('undo');
      await studio.until((now) => now.pieces === 64, 'undo to take it back');
      await picks(studio, 'the brick taken back');

      // The brick drawn last takes the place in the mesh of the one that goes.
      await useWheel(studio, target, 'delete');
      await studio.until((now) => now.pieces === 63, 'the brick to go');
      const gone = await picks(studio, 'a brick gone from the middle');
      expect(gone.ids).not.toContain(target.id);
      expect(gone.ids).toContain(seed.bricks[63].id);
      // Undo again, with the points asked about in the same breath: nothing has been drawn since the edit.
      const back = await picks(studio, 'the brick brought back', { press: [{ key: 'z', ctrlKey: true }] });
      expect(back.drawn).toBe(64);
      expect(back.ids).toContain(target.id);
    });

    test('every piece of the catalog, every way round', async ({ studio, page }) => {
      const seed = everyPart();
      await openOn(studio, renderer, { project: seed, settings: { gravity: false, sound: false } });
      const all = await picks(studio, 'every piece');
      expect(all.drawn).toBe(seed.bricks.length);
      expect(all.ids.length).toBeGreaterThan(100);
      // Studs on the sides of a piece reach out of the cells it stands in, and from the top a ray can meet one there and
      // nothing else of the piece. Close up on four of the pieces that have them, a point every pixel or two.
      await page.keyboard.press('t');
      await studio.settled();
      for (const [id, flat] of [
        ['n11a-3', false],
        ['n14o-3', false],
        ['l12e-3', false],
        ['l22g-3', false],
        ['n11a-3', true],
        ['l22g-3', true],
      ]) {
        if (flat !== ((await studio.diag()).camera.projection === 'orthographic')) await studio.press('o');
        const { x, y, z, w, d } = seed.bricks.find((brick) => brick.id === id),
          box = { x, x2: x + w, y, y2: y + 3, z, z2: z + d },
          what = `close to ${id}${flat ? ', flat' : ''}`,
          close = await picks(studio, what, { area: await areaOf(studio, box, 8) });
        expect(close.ids).toContain(id);
        expect(close.ids.length + close.ground, `what is around ${id}`).toBeGreaterThan(1);
      }
    });

    // The scene is brought up to date on every step of a drag and by every edit. That is meant to cost what changed, so
    // the pieces it looks at are counted here, in a build of 64.
    test('an edit has the scene look at the pieces it changed and at no others', async ({ studio, page }) => {
      const seed = wall(64),
        target = seed.bricks[27];
      await openOn(studio, renderer, { project: seed });
      await studio.click('tool:transform');
      await clickPiece(studio, target);
      await studio.until((d) => d.sel.length === 1, 'the brick to be selected');
      const [grip, near] = await squareDrag(studio, 0, 14),
        [, far] = await squareDrag(studio, 0, 16);
      await hold(studio, [grip, near]);
      const step = () => page.mouse.move(far.x, far.y).then(() => studio.frames());
      expect(await lookedAt(studio, step), 'one step of a drag').toBe(1);
      expect(await lookedAt(studio, () => release(studio)), 'letting go').toBe(1);
      const { history, project } = await studio.diag();
      expect([history.undo, project.bricks[27].z]).toEqual([1, target.z + 16]);

      expect(await lookedAt(studio, () => studio.press('ControlOrMeta+z')), 'undo').toBe(1);
      expect((await studio.diag()).history).toMatchObject({ undo: 0, redo: 1 });
      await studio.click('tool:build');
      const place = () => studio.clickWorld(2, 0, 5);
      expect(await lookedAt(studio, place), 'placing').toBe(1);
      expect((await studio.diag()).pieces).toBe(65);
      expect(await lookedAt(studio, () => useWheel(studio, target, 'delete')), 'deleting').toBe(0);
      expect((await studio.diag()).pieces).toBe(64);
    });

    for (const gravity of [true, false])
      test(`five hundred random edits in one go, with gravity ${gravity ? 'on' : 'off'}`, async ({ studio }) => {
        await openOn(studio, renderer, { project: wall(64), settings: { gravity, sound: false } });
        const { wrong, made, most } = await shuffle(studio, { seed: 1501, turns: 500 });
        expect(wrong).toEqual([]);
        expect(
          Object.values(made).filter((n) => n > 1),
          JSON.stringify(made),
        ).toHaveLength(15);
        expect(most).toBeGreaterThan(100);
      });

    test('an empty plate, and points outside the window', async ({ studio }) => {
      await openOn(studio, renderer);
      const { width, height } = studio.viewport(),
        around = { x: -width, y: -height, w: width * 3, h: height * 3 };
      const bare = await picks(studio, 'an empty plate', { area: around });
      expect(bare).toMatchObject({ drawn: 0, ids: [], most: 0 });
      expect(bare.nothing, 'points over the horizon').toBeGreaterThan(100);
      await studio.clickWorld(2, 0, 1);
      await studio.until((d) => d.pieces === 1, 'the first brick');
      expect((await picks(studio, 'the first brick', { area: around })).ids).toHaveLength(1);
    });
  });
}
