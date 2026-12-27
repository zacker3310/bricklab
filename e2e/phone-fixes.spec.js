// Fix under a finger: the two buttons of a finding, and the bar with the words of the fix over its buttons.
import { expect, COLOR } from './support/studio.js';
import {
  SCREENS,
  TARGET,
  build,
  offScreen,
  piece,
  shortScreens,
  smallTargets,
  test,
  turnTo,
  view,
} from './support/phone.js';

const TROUBLED = build('Troubled', [
  piece('post', 'b11', 0, 0, 8, COLOR.sunflower),
  piece('arm', 'b18', 0, 3, 8, COLOR.sunflower),
  piece('floating', 'b11', 12, 9, 12, COLOR.azure),
  piece('tile', 't22', -12, 0, -12, COLOR.stone),
  piece('resting', 'b22', -12, 1, -12, COLOR.coral),
]);
const open = async (studio) => {
  // On a small phone Check is in the menu.
  if (await studio.hasZone('check')) await studio.tap('check');
  else {
    await studio.tap('menu:toggle');
    await studio.tap('menu:check');
  }
  await studio.until((d) => d.modal === 'check', 'Check to open');
};
const crossing = (zones) =>
  zones.flatMap((a, i) =>
    zones
      .slice(i + 1)
      .filter((b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h)
      .map((b) => `${a.id} on ${b.id}`),
  );

test('Fix and Show are a finger high and lie on nothing, on every phone', async ({ studio }) => {
  await studio.open({ project: TROUBLED });
  await open(studio);
  for (const screen of [null, ...SCREENS, ...shortScreens(studio)]) {
    if (screen) await turnTo(studio, screen);
    const d = await view(studio),
      own = d.zones.filter((z) => /^check:/.test(z.id));
    expect(
      own.some((z) => z.id.startsWith('check:fix:')),
      String(screen),
    ).toBe(true);
    expect(smallTargets(own), String(screen)).toEqual([]);
    expect(crossing(d.zones.filter((z) => z.id !== 'still')), String(screen)).toEqual([]);
  }
});

test('the bar of a fix has its buttons in reach on every phone, and a tap makes it or lets it go', async ({
  studio,
}) => {
  await studio.open({ project: TROUBLED });
  const { width, height } = studio.viewport(),
    own = [Math.min(width, height), Math.max(width, height)];
  await open(studio);
  await studio.tap('check:fix:0');
  let d = await studio.until((now) => now.fix, 'the fix');
  expect(d.fix.label).toBe('Drop 1 piece');
  for (const screen of [null, ...SCREENS, ...shortScreens(studio)]) {
    if (screen) await turnTo(studio, screen);
    d = await view(studio);
    const bar = d.zones.filter((z) => z.id.startsWith('fix:'));
    expect(bar.map((z) => z.id)).toEqual(['fix:cancel', 'fix:apply']);
    expect(bar.every((z) => z.h >= TARGET && z.w >= TARGET)).toBe(true);
    expect(offScreen(bar, studio.viewport())).toEqual([]);
    expect(
      crossing(d.zones).filter((s) => s.includes('fix:')),
      String(screen),
    ).toEqual([]);
  }
  // A tap on the build does nothing meanwhile. On the last of those screens the build's name lies over the plate.
  await turnTo(studio, own);
  await studio.tapWorld(0, 0, 0);
  d = await studio.diag();
  expect([d.aim ?? null, d.fix?.code, d.pieces]).toEqual([null, 'floating', 5]);
  await studio.tap('fix:cancel');
  d = await studio.until((now) => !now.fix, 'the fix to go');
  expect([d.history.undo, d.preview]).toEqual([0, []]);
  await open(studio);
  await studio.tap('check:fix:0');
  await studio.tap('fix:apply');
  d = await studio.until((now) => now.history.undo === 1, 'the fix');
  expect(d.project.bricks.find((b) => b.id === 'floating').y).toBe(0);
  await studio.tap('undo');
  expect((await studio.until((now) => now.history.undo === 0, 'the undo')).project).toEqual(TROUBLED);
});
