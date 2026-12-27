// A window and a door with a finger: the pane goes into the frame that is tapped through, and the help says of brackets
// what they cannot do yet, on every screen.
import { COLOR, expect } from './support/studio.js';
import { SCREENS, TARGET, build, menu, offScreen, piece, shortScreens, turnTo, view } from './support/phone.js';
import { test, textShown } from './support/panels.js';

const HOUSE = build('House', [piece('w', 'wf43', -2, 0, 0, COLOR.snow)], { version: 7, plate: 32 });

test('a tap through the opening of a window aims the pane into it, and a second tap places it', async ({ studio }) => {
  await studio.open({ project: HOUSE });
  await studio.tap('sheet:toggle');
  await studio.tap('category:Walls');
  await studio.tap('part:wp43');
  await studio.tapWorld(0, 4.5, 0.5);
  const { aim } = await studio.until((d) => d.aim, 'the ghost');
  expect(aim).toMatchObject({ x: -2, y: 1, z: 0, ok: true });
  await studio.tapWorld(0, 4.5, 0.5);
  await studio.until((d) => d.pieces === 2, 'the pane to be placed');
  expect((await studio.bricks()).at(-1)).toMatchObject({ part: 'wp43', x: -2, y: 1, z: 0 });
});
test('every piece of the walls and the studs can be reached with a finger on every screen', async ({ studio }) => {
  await studio.open({ project: HOUSE });
  await studio.tap('sheet:toggle');
  for (const [tab, ids] of [
    ['Walls', ['wf22', 'wf43', 'wp43', 'df46', 'dl46']],
    ['Studs', ['ku12', 'kd12']],
  ]) {
    await studio.tap(`category:${tab}`);
    for (const screen of [null, ...SCREENS, ...shortScreens(studio)]) {
      if (screen) await turnTo(studio, screen);
      const seen = new Set();
      for (let page = 0; page < 6; page++) {
        const { zones } = await view(studio);
        expect(offScreen(zones, studio.viewport())).toEqual([]);
        for (const z of zones.filter((o) => o.id.startsWith('part:'))) {
          expect(Math.min(z.w, z.h), `${z.id} on ${screen}`).toBeGreaterThanOrEqual(TARGET);
          seen.add(z.id.slice(5));
        }
        const next = zones.find((o) => o.id === 'catalog:more');
        if (!next || next.disabled) break;
        await studio.tap('catalog:more');
      }
      for (const id of ids) expect([...seen], `${screen}`).toContain(id);
      while ((await view(studio)).zones.some((o) => o.id === 'catalog:back' && !o.disabled))
        await studio.tap('catalog:back');
    }
  }
});
test('the help says that nobody builds sideways yet, on every screen', async ({ studio }) => {
  await studio.open({ project: HOUSE });
  await menu(studio, 'help');
  for (const screen of [null, ...SCREENS, ...shortScreens(studio)]) {
    if (screen) await turnTo(studio, screen);
    // Where it has pages, on one of them.
    let said = (await textShown(studio)).join(' ');
    while ((await studio.diag()).zones.some((z) => z.id === 'page:next' && !z.disabled)) {
      await studio.tap('page:next');
      said += ` ${(await textShown(studio)).join(' ')}`;
    }
    expect(said).toContain('Building sideways on them is not in the studio yet');
    while ((await studio.diag()).zones.some((z) => z.id === 'page:prev' && !z.disabled)) await studio.tap('page:prev');
  }
});
