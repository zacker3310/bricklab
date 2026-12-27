// Steps and its editor under a finger, on every phone and tablet, upright and on its side.
import { COLOR, expect } from './support/studio.js';
import {
  test,
  SCREENS,
  build,
  isLandscape,
  menu,
  outsideSafeArea,
  piece,
  setSafeAreas,
  shortScreens,
  turnTo,
} from './support/phone.js';
import { applyForm, fillForm, form } from './support/panels.js';
import { labels } from './support/visual.js';
import { KIT, ON, at, expectFits, quantities, stair, stored } from './support/steps.js';

const screens = (studio) => [null, ...SCREENS, ...shortScreens(studio)];
async function openSteps(studio, project) {
  await studio.open({ project });
  await menu(studio, 'steps:open');
  await studio.until((d) => d.steps, 'Steps to open');
}

test('More brings up every part of a step on every screen, one page after the other', async ({ studio }) => {
  test.slow();
  await openSteps(studio, KIT);
  for (const size of screens(studio)) {
    if (size) await turnTo(studio, size);
    const at = size?.join(' by ') ?? 'this phone',
      seen = quantities(await labels(studio));
    // The next step has one part. Coming back from it begins at the first page.
    if ((await studio.diag()).zones.some((zone) => zone.id === 'steps:cards')) {
      await expectFits(studio, 'the tab');
      for (let turns = 0; turns < 6; turns++) {
        await studio.tap('steps:cards');
        const more = quantities(await labels(studio));
        if (!more.length || seen.includes(more[0])) break;
        seen.push(...more);
      }
    }
    expect(seen, at).toEqual([1, 2, 3, 4, 5]);
    await studio.tap('steps:next');
    await studio.tap('steps:prev');
  }
});

test('the tab over the Steps bar keeps inside the safe areas', async ({ studio }) => {
  const insets = isLandscape(studio)
    ? { left: 59, right: 59, bottom: 21, top: 0 }
    : { top: 59, bottom: 34, left: 0, right: 0 };
  await setSafeAreas(studio, insets);
  await openSteps(studio, KIT);
  const steps = (await studio.diag()).zones.filter((zone) => zone.id.startsWith('steps:'));
  expect(steps.map((zone) => zone.id)).toContain('steps:cards');
  expect(outsideSafeArea(steps, studio.viewport(), insets)).toEqual([]);
  await expectFits(studio, 'with an island');
});

test('the strip fits every screen, a fingertip to each button and none over another', async ({ studio }) => {
  test.slow();
  await openSteps(studio, KIT);
  await studio.tap('steps:edit');
  for (const size of screens(studio)) {
    if (size) await turnTo(studio, size);
    await expectFits(studio, 'the strip');
    await studio.tap('steps:next');
    await expectFits(studio, 'the last step');
    await studio.tap('steps:prev');
  }
});

test('the strip keeps inside the safe areas', async ({ studio }) => {
  const insets = isLandscape(studio)
    ? { left: 59, right: 59, bottom: 21, top: 0 }
    : { top: 59, bottom: 34, left: 0, right: 0 };
  await setSafeAreas(studio, insets);
  await openSteps(studio, KIT);
  await studio.tap('steps:edit');
  const steps = (await studio.diag()).zones.filter((zone) => zone.id.startsWith('steps:'));
  expect(steps.map((zone) => zone.id)).toContain('steps:split');
  expect(outsideSafeArea(steps, studio.viewport(), insets)).toEqual([]);
  await expectFits(studio, 'with an island');
});

test('a tap picks a piece and a second one lets it go, and Later moves it', async ({ studio }) => {
  await openSteps(studio, stair());
  await studio.tap('steps:edit');
  const tap = (id) => studio.tapWorld(...ON[id]);
  await tap('base-left');
  await tap('base-right');
  expect((await at(studio))[0]).toEqual(['base-left', 'base-right']);
  await tap('base-left');
  expect((await at(studio))[0]).toEqual(['base-right']);
  await studio.tap('steps:shift:1');
  expect(await stored(studio)).toEqual([['base-left'], ['middle', 'base-right'], ['cap']]);
  expect(await at(studio)).toEqual([['base-right'], 1, 3]);
  // A tap on a piece of an earlier step adds it without going there.
  await tap('base-left');
  expect(await at(studio)).toEqual([['base-right', 'base-left'], 1, 3]);
  await studio.tap('undo');
  expect(await stored(studio)).toBeNull();
  expect((await studio.diag()).stepsView.edit).toBe(true);
});

test('a sub-build is made, named and put back with a finger', async ({ studio }) => {
  await openSteps(studio, stair());
  await studio.tap('steps:edit');
  await studio.tap('steps:next');
  await studio.tap('steps:sub');
  let d = await studio.settled();
  expect(d.stepsView).toMatchObject({ kind: 'sub', name: 'Sub-build 1', lowered: 1 });
  await studio.tap('steps:name');
  await expect(form(studio.page)).toHaveCount(1);
  await fillForm(studio.page, { name: 'Roof' });
  await applyForm(studio.page);
  await expect.poll(async () => (await studio.diag()).stepsView.name).toBe('Roof');
  await studio.tap('steps:sub');
  d = await studio.diag();
  expect([d.stepsView.kind, d.steps, d.history.undo]).toEqual(['step', { i: 1, n: 3 }, 3]);
});

test('a sub-build is whole in what the bars leave free, on every screen and as the phone turns', async ({ studio }) => {
  test.slow();
  const wing = Array.from({ length: 6 }, (_, i) => piece(`w${i}`, 'p26', -14 + 2 * i, 20 + i, 6 - i, COLOR.azure));
  await openSteps(
    studio,
    build('Wing', [piece('foot', 'b22', 8, 0, 8, COLOR.coral), ...wing], {
      instructions: {
        steps: [
          { ids: ['foot'] },
          { ids: ['w0', 'w1', 'w2'], sub: 'a' },
          { ids: ['w3', 'w4', 'w5'], sub: 'a' },
          { attach: 'a', name: 'Wing' },
        ],
      },
    }),
  );
  await studio.tap('steps:next');
  const free = async (where) => {
    const { zones } = await studio.settled(),
      top = Math.min(...zones.filter((zone) => /^steps:(edit|prev)$/.test(zone.id)).map((zone) => zone.y));
    for (const x of [-14, 2])
      for (const y of [0, 6])
        for (const z of [1, 8]) {
          const spot = await studio.screen(x, y, z);
          expect.soft(spot.x, where).toBeGreaterThan(0);
          expect.soft(spot.x, where).toBeLessThan(studio.viewport().width);
          expect.soft(spot.y, where).toBeGreaterThan(0);
          expect.soft(spot.y, where).toBeLessThan(top);
        }
  };
  for (const size of screens(studio)) {
    if (size) await turnTo(studio, size);
    await free(`${size}, playing`);
    await studio.tap('steps:edit');
    await expectFits(studio, 'on a sub-build');
    await free(`${size}, editing`);
    await studio.tap('steps:edit');
  }
});

// The lines of a note as it is on screen, in the box that is reported of it.
const LONG = 'W'.repeat(140);
for (const [kind, note] of [
  ['of 140 characters without a space', LONG],
  [
    'in Arabic',
    'ضع هذه القطعة فوق القطعة الحمراء ثم اضغط عليها حتى تسمع صوت الالتصاق في كل مكان. '.repeat(2).slice(0, 140).trim(),
  ],
])
  test(`a note ${kind} is whole on every screen, off the controls and off its piece`, async ({ studio }) => {
    test.slow();
    await openSteps(
      studio,
      stair([{ ids: ['base-left', 'base-right'], note, at: 'base-left' }, { ids: ['middle', 'cap'] }]),
    );
    for (const size of screens(studio)) {
      if (size) await turnTo(studio, size);
      for (const edit of [false, true]) {
        const { stepsView, zones } = await studio.settled(),
          { tile, spot, words } = stepsView,
          { width, height } = studio.viewport(),
          where = `${size}, ${edit ? 'editing' : 'playing'}`,
          over = zones.filter(
            (z) =>
              z.id !== 'steps:note:text' &&
              z.x < tile.x + tile.w &&
              tile.x < z.x + z.w &&
              z.y < tile.y + tile.h &&
              tile.y < z.y + z.h,
          );
        expect
          .soft(
            over.map((z) => z.id),
            where,
          )
          .toEqual([]);
        expect
          .soft(tile.x >= 0 && tile.y >= 0 && tile.x + tile.w <= width && tile.y + tile.h <= height, where)
          .toBe(true);
        expect
          .soft(spot.x > tile.x && spot.x < tile.x + tile.w && spot.y > tile.y && spot.y < tile.y + tile.h, where)
          .toBe(false);
        // Only where there is no room for it is it cut, and there a press opens all of it.
        const bare = (text) => text.replace(/\s/g, '');
        if (kind === 'in Arabic' && !edit && (!size || SCREENS.includes(size)))
          expect.soft(bare(words), where).toBe(bare(note));
        else if (bare(words) !== bare(note)) {
          expect.soft(words, where).toMatch(/…$/);
          expect
            .soft(
              zones.map((z) => z.id),
              where,
            )
            .toContain('steps:note:text');
        }
        if (edit) await expectFits(studio, where);
        await studio.tap('steps:edit');
      }
    }
  });

test('a note that a very small screen cuts is read whole with a tap', async ({ studio }) => {
  await openSteps(
    studio,
    stair([{ ids: ['base-left', 'base-right'], note: LONG, at: 'base-left' }, { ids: ['middle', 'cap'] }]),
  );
  await turnTo(studio, isLandscape(studio) ? [264, 568] : [320, 454]);
  const { stepsView } = await studio.settled();
  expect(stepsView.words).toMatch(/…$/);
  await studio.tap('steps:note:text');
  await expect(form(studio.page).locator('p').first()).toHaveText(LONG);
  await form(studio.page).locator('button[type=submit]').click();
  expect((await studio.diag()).stepsView.edit).toBe(false);
});

test('a view is kept and let go with a tap, and one from a wide window shows what is new on every screen', async ({
  studio,
}) => {
  test.slow();
  // In a wide window the new brick is near the right edge.
  const view = { position: [0, 26, 44], target: [0, 2.2, 0] },
    far = [piece('first', 'b22', -1, 0, -1, COLOR.coral), piece('far', 'b22', 13, 0, -1, COLOR.leaf)];
  await openSteps(
    studio,
    build('Far', far, { instructions: { steps: [{ ids: ['first'] }, { ids: ['far'], camera: view }] } }),
  );
  for (const size of screens(studio)) {
    if (size) await turnTo(studio, size);
    await studio.tap('steps:next');
    const { stepsView, camera } = await studio.settled(),
      { width } = studio.viewport(),
      ends = [await studio.screen(13, 0, 1), await studio.screen(15, 3, 1), await studio.screen(15, 0, -1)];
    expect.soft(stepsView.kept, `${size}`).toBe(true);
    for (const end of ends) expect.soft(end.x > 0 && end.x < width, `${size}: ${end.x} of ${width}`).toBe(true);
    // Where nothing is cut off it is the view itself.
    if (isLandscape(studio)) camera.position.forEach((v, i) => expect.soft(v).toBeCloseTo(view.position[i], 2));
    await studio.tap('steps:prev');
  }
  await studio.tap('steps:edit');
  await studio.tap('steps:view');
  expect((await studio.diag()).project.instructions.steps[0].camera).toBeDefined();
  expect((await studio.diag()).stepsView.kept).toBe(true);
  await studio.tap('steps:view');
  expect((await studio.diag()).project.instructions.steps[0].camera).toBeUndefined();
});

test('on a low screen the editor keeps to one row, and every control of it is a tap or two away', async ({
  studio,
}) => {
  test.skip(!isLandscape(studio), 'Upright there is room for two rows');
  await openSteps(studio, stair());
  for (const size of [
    [320, 568],
    [375, 667],
    [264, 568],
  ]) {
    await turnTo(studio, size);
    await studio.tap('steps:edit');
    const strip = async () =>
        (await studio.diag()).zones.filter(
          (z) =>
            /^steps:(edit|shift|split|join|sub|note|view|auto|cards|tools)/.test(z.id) && z.id !== 'steps:note:text',
        ),
      found = new Set();
    for (let k = 0; k < 4; k++) {
      const zones = await strip();
      expect(new Set(zones.map((z) => z.y)).size, `${size}`).toBe(1);
      expect(zones.map((z) => z.id)).toContain('steps:edit');
      await expectFits(studio, `${size}`);
      for (const { id } of zones) found.add(id);
      if (!zones.some((z) => z.id === 'steps:tools')) break;
      await studio.tap('steps:tools');
    }
    found.delete('steps:tools');
    expect([...found].sort(), `${size}`).toEqual(
      ['auto', 'cards', 'edit', 'join', 'note', 'shift:-1', 'shift:1', 'split', 'sub', 'view'].map(
        (id) => `steps:${id}`,
      ),
    );
    await studio.tap('steps:edit');
  }
});
