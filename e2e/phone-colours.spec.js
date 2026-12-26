// The colours on a phone, upright and on its side: the places in the sheet and round the paint ring, and the page with
// all of them. In both phone projects.
import { expect, COLOR, EVERY_COLOR, LATER_COLOR } from './support/studio.js';
import {
  TARGET,
  build,
  holdWorld,
  longPress,
  offScreen,
  piece,
  smallTargets,
  test,
  turnTo,
  viewWhen,
} from './support/phone.js';

const pageOf = (d, prefix = 'color:') => {
  const at = d.zones.findIndex((zone) => zone.id === 'colours:panel');
  return d.zones.slice(at + 1).filter((zone) => zone.id.startsWith(prefix));
};
const SCREENS = [
  [320, 568],
  [568, 320],
  [375, 553],
  [820, 1180],
  [1180, 820],
];

test('the page has every colour a finger wide, and one that is picked is in hand with the pieces back', async ({
  studio,
}) => {
  await studio.open();
  const own = studio.viewport();
  await studio.tap('sheet:toggle');
  await viewWhen(studio, (d) => d.sheet, 'the catalog');
  await studio.tap('colours');
  await viewWhen(studio, (d) => d.palette, 'the page');
  for (const size of [...SCREENS, [own.width, own.height]]) {
    await turnTo(studio, size);
    const d = await studio.diag(),
      zones = pageOf(d);
    expect(
      zones.map((zone) => zone.id.slice(6)),
      size.join(),
    ).toEqual(EVERY_COLOR);
    expect(smallTargets(d.zones), size.join()).toEqual([]);
    expect(pageOf(d, 'finish:').map((zone) => zone.id.slice(7))).toEqual(['solid', 'transparent', 'metallic']);
    expect(offScreen(d.zones, studio.viewport()), size.join()).toEqual([]);
    expect(zones.every((zone) => zone.w >= TARGET && zone.h >= TARGET)).toBe(true);
  }
  await studio.tap('finish:transparent');
  expect((await studio.diag()).palette).toEqual({ wheel: false, page: 0 });
  await studio.tap(`color:${LATER_COLOR.forest}`);
  const d = await viewWhen(studio, (now) => !now.palette, 'the pieces again');
  expect(d.sheet).toBe(true);
  expect(d.zones.some((zone) => zone.id === `color:${LATER_COLOR.forest}`)).toBe(true);
  await studio.tap('colours');
  await viewWhen(studio, (now) => now.palette, 'the page again');
  await studio.tap('colours:back');
  expect((await viewWhen(studio, (now) => !now.palette, 'Back to the pieces')).sheet).toBe(true);
  await studio.tap('sheet:handle');
  await studio.tapWorld(1, 0, 1);
  await studio.until((now) => now.aim?.ok, 'a ghost');
  await studio.tap('aim:place');
  const placed = await studio.until((now) => now.pieces === 1, 'the piece');
  expect(placed.project.bricks[0]).toMatchObject({ color: LATER_COLOR.forest, finish: 'transparent' });
});

test('the page from the ring paints that piece, and a colour held there goes on to the next', async ({ studio }) => {
  const project = build('Two', [piece('a', 'b24', 0, 0, 0, COLOR.coral), piece('b', 'b24', 0, 0, 6, COLOR.azure)]);
  await studio.open({ project });
  await holdWorld(studio, 2, 3, 1);
  await studio.tapSlot('paint');
  await viewWhen(studio, (d) => d.wheel?.ring, 'the ring');
  await studio.tap('wheelcolor:all');
  const open = await viewWhen(studio, (d) => d.palette, 'the page');
  expect(pageOf(open, 'wheelcolor:').map((zone) => zone.id.slice(11))).toEqual(EVERY_COLOR);
  await studio.tap('colours:back');
  expect((await viewWhen(studio, (d) => !d.palette, 'the ring again')).wheel).toMatchObject({ id: 'a', ring: true });
  await studio.tap('wheelcolor:all');
  await viewWhen(studio, (d) => d.palette, 'the page again');
  await studio.tap('finish:metallic');
  const metal = await viewWhen(studio, (d) => d.history.undo === 1, 'the piece to be metal');
  expect(metal.project.bricks.map((b) => b.finish)).toEqual(['metallic', undefined]);
  expect(metal.palette.wheel).toBe(true);
  await longPress(studio, await studio.pointOn(`wheelcolor:${LATER_COLOR.sky}`));
  const painted = await viewWhen(studio, (d) => d.history.undo === 2, 'the held colour to paint the piece');
  expect(painted.sticky).toEqual({ id: 'paint', color: LATER_COLOR.sky });
  await studio.tapWorld(2, 3, 7);
  const both = await studio.until((d) => d.history.undo === 3, 'the next piece');
  expect(both.project.bricks.map((b) => b.color)).toEqual([LATER_COLOR.sky, LATER_COLOR.sky]);
});
