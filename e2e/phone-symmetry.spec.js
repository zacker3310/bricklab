// Live symmetry under a finger: the way to it, its chip, and a piece that is aimed and placed on both sides.
import { expect, COLOR } from './support/studio.js';
import {
  SCREENS,
  build,
  offScreen,
  piece,
  shortScreens,
  smallTargets,
  test,
  turnTo,
  view,
  viewWhen,
} from './support/phone.js';
import { listenForText, textSeen } from './support/panels.js';
import { odd } from '../tests/support/mirror.js';

const PAIR = build('Pair', [piece('l', 'b22', -6, 0, 0, COLOR.coral), piece('r', 'b22', 4, 0, 0, COLOR.coral)]);
const turnOn = async (studio) => {
  await studio.tap('tool:transform');
  await studio.tap('edit:more');
  await studio.tap('edit:sym');
  return viewWhen(studio, (d) => d.symmetry, 'symmetry to be on');
};
const crossing = (zones) =>
  zones.flatMap((a, i) =>
    zones
      .slice(i + 1)
      .filter((b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h)
      .map((b) => `${a.id} on ${b.id}`),
  );

test('the chip and the edit tools are a finger wide, and the chip lies on nothing, on every phone', async ({
  studio,
}) => {
  await studio.open({ project: PAIR });
  await turnOn(studio);
  for (const screen of [null, ...SCREENS, ...shortScreens(studio)]) {
    if (screen) await turnTo(studio, screen);
    const d = await view(studio),
      own = d.zones.filter((z) => /^(sym|edit):/.test(z.id));
    expect(
      own.map((z) => z.id),
      String(screen),
    ).toEqual(expect.arrayContaining(['sym:chip', 'sym:less', 'sym:more', 'sym:off', 'edit:sym', 'edit:more']));
    expect(smallTargets(own), String(screen)).toEqual([]);
    expect(offScreen(own, studio.viewport()), String(screen)).toEqual([]);
    expect(
      crossing(d.zones.filter((z) => z.id !== 'sym:chip')).filter((words) => words.includes('sym')),
      String(screen),
    ).toEqual([]);
  }
});

test('a piece that is aimed is judged again when symmetry comes on', async ({ studio }) => {
  await studio.open({ project: PAIR });
  await studio.tap('tool:build');
  await studio.tapWorld(1, 0, -7);
  let d = await viewWhen(studio, (now) => now.aim, 'the aim');
  expect(d.aim.ok).toBe(true);
  await studio.press('y');
  d = await viewWhen(studio, (now) => now.symmetry, 'symmetry');
  expect([d.aim.ok, d.ghosts.length]).toEqual([false, 2]);
});

test('a tap aims on both sides, Place puts both down, and one Undo takes them back', async ({ studio }) => {
  await studio.page.addInitScript(listenForText);
  await studio.open({ project: PAIR });
  await turnOn(studio);
  await studio.tap('tool:build');
  await studio.tapWorld(5, 0, -7);
  let d = await studio.until((now) => now.aim, 'the ghost');
  expect([d.ghosts.length, d.aim.ok]).toEqual([2, true]);
  // Raising it takes the other one up as well.
  await studio.tap('aim:raise');
  d = await studio.diag();
  expect(d.ghosts.map((g) => g.y)).toEqual([1, 1]);
  await studio.tap('aim:lower');
  await studio.tap('aim:place');
  d = await studio.until((now) => now.pieces === 4, 'both to be placed');
  expect(odd(d.project.bricks, d.symmetry)).toEqual([]);
  expect(d.history.undo).toBe(1);
  expect((await textSeen(studio)).join(' ')).toContain('Placed, and its mirror image');
  await studio.tap('undo');
  expect((await studio.until((now) => now.pieces === 2, 'the undo')).symmetry).toEqual({ axis: 'x', at: 0 });
  await studio.tap('sym:off');
  expect((await studio.diag()).symmetry).toBeNull();
});
