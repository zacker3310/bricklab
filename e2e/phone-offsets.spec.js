// Pieces half a stud off with a finger, on a phone upright and on its side: the snap to a jumper, half steps on the Move
// bar, the form that moves by a typed way, and the settings that fit every screen.
import { COLOR } from './support/studio.js';
import { test, expect } from './support/files.js';
import { spoken } from './support/catalog.js';
import {
  SCREENS,
  TARGET,
  build,
  menu,
  offScreen,
  piece,
  savedSettings,
  shortScreens,
  smallTargets,
  tapClearOfGizmo,
  turnTo,
  view,
} from './support/phone.js';

const JUMPER = build('Jumper', [piece('j', 'j12', 0, 0, 0, COLOR.snow)], { version: 3 });
const TABLE = build('Table', [piece('a', 'b22', 0, 0, 0, COLOR.sunflower)], { version: 4, plate: 0 });
const place = (b) => [b.x, b.y, b.z, b.dx ?? 0, b.dz ?? 0];
const last = async (studio) => place((await studio.bricks()).at(-1));

test('a tap on a jumper aims a 1 x 1 at its stud, and a second tap places it there', async ({ studio }) => {
  await studio.open({ project: JUMPER });
  await studio.tap('sheet:toggle');
  await studio.tap('part:b11');
  await studio.tapWorld(0.8, 1, 0.4);
  const { aim } = await studio.until((d) => d.aim, 'the ghost');
  expect(aim).toMatchObject({ x: 0, y: 1, z: 0, dx: 10, ok: true });
  await studio.tapWorld(1, 2.5, 0.5);
  await studio.until((d) => d.pieces === 2, 'the piece to be placed');
  expect(await last(studio)).toEqual([0, 1, 0, 10, 0]);
  await studio.reload();
  expect(await last(studio)).toEqual([0, 1, 0, 10, 0]);
});
test('half steps are a switch in the settings, and the Move bar then says and goes a half', async ({ studio }) => {
  await studio.open({ project: TABLE });
  await menu(studio, 'settings');
  await studio.tap('half');
  expect(await savedSettings(studio)).toMatchObject({ half: true });
  await studio.tap('close');
  await studio.tap('tool:transform');
  await tapClearOfGizmo(studio, 1, 3, 1);
  await studio.until((d) => d.sel.length === 1, 'the selection');
  await studio.tap('xf:nudge:x:1');
  expect(await last(studio)).toEqual([0, 0, 0, 10, 0]);
  await studio.tap('xf:nudge:z:-1');
  expect(await last(studio)).toEqual([0, 0, -1, 10, 10]);
  await studio.tap('xf:nudge:y:1');
  expect(await last(studio)).toEqual([0, 1, -1, 10, 10]);
  expect(smallTargets((await view(studio)).zones)).toEqual([]);
});
test('the settings fit every screen, with switches a finger can hit and no card over another', async ({ studio }) => {
  await studio.open({ project: TABLE });
  await menu(studio, 'settings');
  for (const screen of [null, ...SCREENS, ...shortScreens(studio)]) {
    if (screen) await turnTo(studio, screen);
    const { zones } = await view(studio),
      switches = ['gravity', 'sound', 'half'].map((id) => zones.find((zone) => zone.id === id));
    expect(offScreen(zones, studio.viewport())).toEqual([]);
    for (const [i, a] of switches.entries()) {
      expect(a.h, `${screen}`).toBeGreaterThanOrEqual(TARGET);
      expect(a.w).toBeGreaterThanOrEqual(TARGET);
      for (const b of switches.slice(i + 1)) expect(a.x + a.w <= b.x || a.y + a.h <= b.y).toBe(true);
    }
  }
});

test('the button for the next spot counts the spots half a stud off as well', async ({ studio }) => {
  const pair = build('Pair', [piece('a', 't11', 0, 0, 0, COLOR.sunflower), piece('b', 't11', 1, 0, 0, COLOR.coral)], {
    version: 4,
    plate: 0,
  });
  await studio.open({ project: pair });
  await menu(studio, 'settings');
  await studio.tap('half');
  await studio.tap('close');
  await studio.tap('sheet:toggle');
  await studio.tap('part:b11');
  await studio.tapWorld(1, 0.4, 0.5);
  await studio.until((d) => d.aim, 'the ghost');
  const which = async () =>
      (await spoken(studio.page, 'aim:next'))
        .match(/This is (\d+) of (\d+)/)
        .slice(1)
        .map(Number),
    [, n] = await which(),
    seen = [],
    ghosts = [];
  expect(n).toBeGreaterThan(2);
  for (let i = 0; i < n; i++) {
    seen.push((await which())[0]);
    const { aim } = await studio.diag();
    expect(aim.ok, JSON.stringify(aim)).toBe(true);
    ghosts.push(place(aim).join());
    await studio.tap('aim:next');
  }
  expect(new Set(seen).size, `${seen}`).toBe(n);
  // Each is a place of its own, and nothing of the last half stays with the next.
  expect(new Set(ghosts).size, `${ghosts.join(' ')}`).toBe(n);
});
test('a tap on a ghost half a stud off is on it where it is drawn, and just beside it is not', async ({ studio }) => {
  await studio.open({ project: JUMPER });
  await studio.tap('sheet:toggle');
  await studio.tap('part:b11');
  const aimed = async () => {
    await studio.tapWorld(0.8, 1, 0.4);
    const { aim } = await studio.until((d) => d.aim, 'the ghost');
    expect(aim).toMatchObject({ x: 0, dx: 10, ok: true });
  };
  await aimed();
  // The ghost goes from 0.5 to 1.5. The plate behind its far side is seen past it.
  await studio.tapWorld(0.3, 4, 0.2);
  expect((await studio.diag()).pieces).toBe(1);
  await aimed();
  await studio.tapWorld(1.4, 4, 0.8);
  await studio.until((d) => d.pieces === 2, 'the piece to be placed');
  expect(await last(studio)).toEqual([0, 1, 0, 10, 0]);
});
