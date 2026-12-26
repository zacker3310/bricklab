// The exploded view under a finger, upright and on its side.
import { COLOR } from './support/studio.js';
import { expect } from './support/files.js';
import { test, piece, build, viewWhen, smallTargets, topZone, turnTo, offScreen, swipe } from './support/phone.js';

const STACK = build('Stack', [piece('a', 'b22', 0, 0, 0, COLOR.snow), piece('b', 'b22', 0, 3, 0, COLOR.coral)]);
const own = (d) => d.zones.filter((zone) => /^(explode:|turntable$)/.test(zone.id));

test('Explode in the View panel pulls the build apart, a finger turns it, and Done puts it back', async ({
  studio,
}) => {
  await studio.open({ project: STACK });
  await studio.tap('view');
  await studio.tap('explode');
  const open = await viewWhen(studio, (d) => own(d).length === 4, 'the bar');
  expect(open.view.explode).toEqual({ spread: 0.5 });
  expect(smallTargets(own(open))).toEqual([]);
  await studio.tap('explode:more');
  await studio.tap('explode:less');
  await studio.tap('explode:less');
  expect((await studio.diag()).view.explode.spread).toBe(0.25);
  // A tap places nothing, and a finger that slides turns the camera.
  await studio.tapWorld(6, 0, -4);
  expect((await studio.diag()).aim).toBeNull();
  const { camera } = await studio.settled(),
    at = await studio.worldPoint(6, 0, -4);
  await swipe(studio, at, { x: at.x - 60, y: at.y });
  expect((await studio.settled()).camera.position).not.toEqual(camera.position);
  await studio.tap('turntable');
  await viewWhen(studio, (d) => d.view.turntable, 'the turntable');
  await studio.page.waitForTimeout(450);
  await studio.tap('turntable');
  await viewWhen(studio, (d) => !d.view.turntable && own(d).length === 4, 'the bar again');
  await studio.page.waitForTimeout(450);
  await studio.tap('explode:done');
  const d = await studio.diag();
  expect(d.view.explode).toBeNull();
  expect(d.project.bricks).toEqual(STACK.bricks);
});

test('on the smallest phone every control of the bar can be reached', async ({ studio }) => {
  await studio.open({ project: STACK });
  await turnTo(studio, [320, 568]);
  await studio.tap('view');
  await studio.tap('explode');
  const d = await viewWhen(studio, (now) => own(now).length === 4, 'the bar');
  expect(smallTargets(own(d))).toEqual([]);
  expect(offScreen(own(d), studio.viewport())).toEqual([]);
  for (const zone of own(d)) expect(topZone(d.zones, zone.x + zone.w / 2, zone.y + zone.h / 2).id).toBe(zone.id);
});
