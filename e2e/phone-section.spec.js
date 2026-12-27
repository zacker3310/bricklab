// The section plane under a finger, upright and on its side.
import { COLOR } from './support/studio.js';
import { expect } from './support/files.js';
import { listenForText, textSeen } from './support/panels.js';
import {
  test,
  piece,
  build,
  view,
  viewWhen,
  swipe,
  smallTargets,
  topZone,
  turnTo,
  offScreen,
} from './support/phone.js';

const ids = (d) => d.zones.map((zone) => zone.id);
const own = (d) => d.zones.filter((zone) => zone.id.startsWith('section:'));
const PAIR = build('Pair', [piece('a', 'b22', -4, 0, 0, COLOR.coral), piece('b', 'b22', 4, 0, 0, COLOR.azure)]);

test('Section in the View panel cuts the build, the track moves the plane, and Done keeps it', async ({ studio }) => {
  await studio.open({ project: PAIR });
  await studio.tap('view');
  await viewWhen(studio, (d) => d.view.panel, 'the View panel');
  await studio.tap('section');
  const open = await viewWhen(studio, (d) => own(d).length > 0, 'the bar');
  expect(open.view).toMatchObject({ section: { axis: 'x', at: 1, flip: false }, cut: 1, panel: false });
  expect(ids(open), 'the tip makes room').not.toContain('coach:dismiss');
  expect(smallTargets(own(open))).toEqual([]);
  expect(offScreen(own(open), studio.viewport())).toEqual([]);
  const track = await studio.zone('section:track'),
    y = track.y + track.h / 2,
    { camera } = await studio.diag();
  await swipe(studio, { x: track.x + track.w / 2, y }, { x: track.x + track.w - 2, y });
  const moved = await studio.diag();
  expect(moved.view).toMatchObject({ section: { at: 6 }, cut: 0 });
  expect(moved.camera, 'a finger on the track leaves the camera alone').toEqual(camera);
  await studio.tap('section:less');
  await studio.tap('section:less');
  await studio.tap('section:y');
  await studio.tap('section:flip');
  expect((await studio.diag()).view.section).toEqual({ axis: 'y', at: 2, flip: true });
  await studio.tap('section:x');
  await studio.tap('section:done');
  const done = await view(studio);
  expect(done.view).toMatchObject({ cut: 1, bar: null });
  expect(own(done)).toEqual([]);
});

test('a brick aimed and placed behind the plane says so, and the bubble keeps off the bar', async ({ studio }) => {
  await studio.page.addInitScript(listenForText);
  await studio.open({ project: PAIR });
  await studio.tap('view');
  await studio.tap('section');
  await viewWhen(studio, (d) => own(d).length > 0, 'the bar');
  await studio.tapWorld(5, 0, -5);
  const aimed = await viewWhen(studio, (d) => d.aim && ids(d).includes('aim:place'), 'the tap to aim');
  for (const a of aimed.zones.filter((z) => z.id.startsWith('aim:')))
    expect(topZone(aimed.zones, a.x + a.w / 2, a.y + a.h / 2).id).toBe(a.id);
  for (const a of own(aimed)) expect(topZone(aimed.zones, a.x + a.w / 2, a.y + a.h / 2).id).toBe(a.id);
  await studio.tap('aim:place');
  const d = await studio.until((now) => now.pieces === 3, 'the brick to land');
  expect((await textSeen(studio)).join(' ')).toContain('Placed behind the section plane');
  expect(d.view.cut).toBe(2);
  // Where a piece is cut away the finger finds nothing.
  await studio.tap('tool:select');
  await studio.tapWorld(5, 1.5, 2);
  expect((await studio.diag()).wheel).toBeNull();
});

test('taking up another tool gives the bar its place, and the cut stays', async ({ studio }) => {
  await studio.open({ project: PAIR });
  await studio.tap('view');
  await studio.tap('section');
  await studio.tap('tool:transform');
  expect((await studio.diag()).view).toMatchObject({ bar: null, cut: 1 });
  await studio.tapWorld(-3, 1.5, 2);
  const d = await viewWhen(studio, (now) => now.sel.length === 1, 'the piece to be selected');
  expect(ids(d)).toContain('xf:nudge:x:1');
  await studio.tap('view');
  await studio.tap('section');
  const again = await viewWhen(studio, (now) => own(now).length > 0, 'the bar');
  expect(ids(again)).not.toContain('xf:nudge:x:1');
  expect(again.sel).toEqual(['a']);
});

test('on the smallest phone every control of the bar can be reached', async ({ studio }) => {
  await studio.open({ project: PAIR });
  await turnTo(studio, [320, 568]);
  await studio.tap('view');
  await studio.tap('section');
  const d = await viewWhen(studio, (now) => own(now).length > 0, 'the bar');
  expect(smallTargets(own(d))).toEqual([]);
  expect(offScreen(own(d), studio.viewport())).toEqual([]);
  for (const zone of own(d)) expect(topZone(d.zones, zone.x + zone.w / 2, zone.y + zone.h / 2).id).toBe(zone.id);
});
