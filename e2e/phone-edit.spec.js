// The edit tools on a phone, upright and on its side: the hierarchy panel as a sheet, and the way to it.
import { expect, COLOR } from './support/studio.js';
import { gesture } from './support/move.js';
import {
  test,
  build,
  piece,
  view,
  viewWhen,
  swipe,
  smallTargets,
  offScreen,
  shortScreens,
  turnTo,
  SCREENS,
} from './support/phone.js';

const HOUSE = {
  ...build('House', [
    { ...piece('door', 'b22', -8, 0, 0, COLOR.coral), assembly: 'inner' },
    { ...piece('knob', 'b22', -4, 0, 0, COLOR.coral), assembly: 'inner' },
    { ...piece('wall', 'b22', 0, 0, 0, COLOR.azure), assembly: 'outer' },
    { ...piece('wheel', 'b22', 4, 0, 8, COLOR.ink), assembly: 'car' },
    { ...piece('axle', 'b22', 8, 0, 8, COLOR.ink), assembly: 'car' },
    piece('loose', 'b22', 8, 0, -4, COLOR.leaf),
  ]),
  version: 2,
  assemblies: [
    { id: 'inner', name: 'Inner', parent: 'outer' },
    { id: 'outer', name: 'Outer' },
    { id: 'car', name: 'Car' },
  ],
};
const LONG = {
  ...build(
    'Long',
    Array.from({ length: 200 }, (_, i) => ({
      ...piece(`p${i}`, 'b11', (i % 20) - 10, 0, Math.floor(i / 20) - 5, COLOR.stone),
      assembly: `g${i % 100}`,
    })),
  ),
  version: 2,
  assemblies: Array.from({ length: 100 }, (_, i) => ({ id: `g${i}`, name: `Group ${i + 1}` })),
};
const rows = (d) => d.tree.rows.map((row) => row.name);
const controls = (d) => d.zones.filter((zone) => !['sheet:close', 'tree:panel', 'tree:list'].includes(zone.id));

// One finger along a path, from its first point to its last.
const draw = (studio, path) => gesture(studio, [...path.flatMap((p, i) => [[i * 60, p]]), [path.length * 60]]);

// Opens the panel the way a thumb does: the Move tool, Edit tools, Groups.
async function openGroups(studio) {
  await studio.tap('tool:transform');
  await studio.tap('edit:more');
  await studio.tap('edit:tree');
  return viewWhen(studio, (d) => d.tree, 'the list of groups to open');
}

test('the list of groups and the View panel take each other’s place', async ({ studio }) => {
  await studio.open({ project: HOUSE });
  const has = (d, id) => d.zones.some((zone) => zone.id === id);
  await openGroups(studio);
  await studio.tap('sheet:handle');
  await studio.tap('view');
  let d = await viewWhen(studio, (now) => has(now, 'viewpanel:close'), 'the View panel to open');
  expect([d.tree, has(d, 'edit:more'), has(d, 'edit:tree')]).toEqual([null, false, false]);
  await studio.tap('viewpanel:close');
  d = await viewWhen(studio, (now) => has(now, 'edit:tree'), 'the edit tools to be back');
  await studio.tap('edit:tree');
  d = await viewWhen(studio, (now) => now.tree, 'the list of groups to open again');
  expect(has(d, 'viewpanel:close')).toBe(false);
  // Asked for from the keyboard of a tablet, while the View panel is open.
  await studio.tap('sheet:handle');
  await studio.tap('view');
  await studio.press('g');
  d = await viewWhen(studio, (now) => now.tree, 'the list of groups over the View panel');
  expect(has(d, 'viewpanel:close')).toBe(false);
});

test('Edit tools open the groups, and a tapped group is selected, moved and ungrouped', async ({ studio }) => {
  await studio.open({ project: HOUSE });
  let d = await openGroups(studio);
  expect(rows(d)).toEqual(['Outer', 'Car', 'Loose pieces']);
  await studio.tap('tree:fold:outer');
  await studio.tap('tree:pick:group:inner');
  d = await view(studio);
  expect(d.sel).toEqual(['door', 'knob']);
  // A second row joins the first, and a second tap takes it out again.
  await studio.tap('tree:pick:loose:');
  expect((await view(studio)).sel).toEqual(['door', 'knob', 'loose']);
  await studio.tap('tree:pick:loose:');
  await studio.tap('sheet:handle');
  d = await viewWhen(studio, (d) => !d.tree, 'the list to close');
  expect(d.sel).toEqual(['door', 'knob']);
  await studio.tap('edit:more');
  await studio.tap('xf:nudge:z:1');
  await studio.tap('edit:more');
  await studio.tap('xf:ungroup');
  d = await view(studio);
  expect(d.project.assemblies.map((a) => a.id)).toEqual(['outer', 'car']);
  expect(d.project.bricks.map((b) => b.z)).toEqual([1, 1, 0, 8, 8, -4]);
  expect(d.history.undo).toBe(2);
});

test('Rename and Move to work under a finger', async ({ studio, page }) => {
  await studio.open({ project: HOUSE });
  await openGroups(studio);
  await studio.tap('tree:pick:group:car');
  await studio.tap('tree:rename');
  await page.locator('dialog.bl-dialog input').fill('Truck');
  await page.locator('dialog.bl-dialog button[type=submit]').tap();
  await viewWhen(studio, (d) => rows(d).includes('Truck'), 'the new name');
  await studio.tap('tree:regroup');
  await studio.tap('tree:pick:group:outer');
  const d = await view(studio);
  expect(d.project.assemblies.find((a) => a.id === 'car')).toEqual({ id: 'car', name: 'Truck', parent: 'outer' });
  expect(d.undoLabel).toBe('Move 2 pieces to Outer');
  expect(d.sticky).toBeNull();
});

test('a finger drags the list, a flick glides on, and it rests on whole rows', async ({ studio }) => {
  await studio.open({ project: LONG });
  let d = await openGroups(studio);
  expect(d.tree.total).toBe(100);
  const { camera } = d,
    list = d.zones.find((zone) => zone.id === 'tree:list'),
    x = list.x + list.w / 2;
  await swipe(studio, { x, y: list.y + list.h - 8 }, { x, y: list.y + 8 });
  d = await viewWhen(studio, (d) => d.tree.at >= 2 && Number.isInteger(d.tree.at), 'the list to come to rest');
  expect(d.sel, 'a drag picks nothing').toEqual([]);
  expect(d.camera).toEqual(camera);
  expect(smallTargets(controls(d))).toEqual([]);
});

test('a finger draws a loop, two fingers move the view meanwhile, and each loop adds', async ({ studio }) => {
  await studio.open({ project: HOUSE });
  await studio.tap('tool:transform');
  await studio.tap('edit:more');
  await studio.tap('edit:lasso');
  let d = await view(studio);
  expect(d.lasso).toBe('armed');
  expect(smallTargets(controls(d))).toEqual([]);
  const { camera } = d;
  const middle = (x, z) => studio.screen(x, 1.5, z);
  const loop = async (x, z, r = 22) => {
    const { x: cx, y: cy } = await middle(x, z);
    return [
      { x: cx - r, y: cy - r },
      { x: cx + r, y: cy - r },
      { x: cx + r, y: cy + r },
      { x: cx - r, y: cy + r },
      { x: cx - r, y: cy - r + 5 },
    ];
  };
  await draw(studio, await loop(9, -3));
  d = await viewWhen(studio, (d) => d.sel.length, 'the loop to take the loose piece');
  expect(d.sel).toEqual(['loose']);
  expect(d.camera, 'one finger draws and does not turn the view').toEqual(camera);
  await draw(studio, await loop(5, 9));
  d = await viewWhen(studio, (d) => d.sel.length > 1, 'the second loop to add the car');
  expect(d.sel.toSorted()).toEqual(['axle', 'loose', 'wheel']);
  // A tap is no loop.
  const at = await middle(5, 9);
  await studio.page.touchscreen.tap(at.x, at.y);
  expect((await view(studio)).sel).toHaveLength(3);
  // Two fingers pinch, and a loop that the first had begun is given up.
  const { width, height } = studio.viewport(),
    c = { x: width / 2, y: height * 0.45 };
  await gesture(studio, [
    [0, { x: c.x - 40, y: c.y }],
    [60, { x: c.x - 40, y: c.y + 30 }],
    [120, { x: c.x - 40, y: c.y + 30 }, { x: c.x + 40, y: c.y }],
    ...[1, 2, 3, 4].map((i) => [120 + i * 60, { x: c.x - 40 - i * 10, y: c.y + 30 }, { x: c.x + 40 + i * 10, y: c.y }]),
    [500],
  ]);
  await studio.settled();
  d = await view(studio);
  expect(d.camera).not.toEqual(camera);
  expect(d.sel).toHaveLength(3);
  expect(d.lasso).toBe('armed');
  await studio.tap('sticky:stop');
  d = await view(studio);
  expect(d.lasso).toBeNull();
  // One finger turns the view again.
  const before = d.camera;
  await swipe(studio, { x: c.x, y: c.y - 60 }, { x: c.x + 60, y: c.y - 60 });
  await studio.settled();
  d = await view(studio);
  expect(d.camera.position).not.toEqual(before.position);
  d.camera.target.forEach((v, i) => expect(v).toBeCloseTo(before.target[i], 5));
});

test('a tap sets the pivot, Turn goes about it, and its button clears it', async ({ studio }) => {
  await studio.open({ project: HOUSE });
  await openGroups(studio);
  await studio.tap('tree:pick:loose:');
  await studio.tap('sheet:handle');
  await studio.tap('edit:pivot');
  let d = await view(studio);
  expect(d.sticky).toEqual({ id: 'pivot' });
  await studio.tapWorld(6, 0, -2);
  d = await viewWhen(studio, (d) => d.pivot, 'the tap to set the pivot');
  expect(d.pivot).toEqual({ x: 6, z: -2 });
  await studio.tap('rotate');
  d = await view(studio);
  // (8, -4) to (10, -2) about (6, -2).
  expect(d.project.bricks.find((b) => b.id === 'loose')).toMatchObject({ x: 4, z: -6, r: 1 });
  await studio.tap('edit:pivot');
  expect((await view(studio)).pivot).toBeNull();
});

test('the list and the edit tools fit every screen, with nothing smaller than a fingertip', async ({ studio }) => {
  await studio.open({ project: LONG });
  const wrong = [];
  const look = async (what) => {
    const d = await studio.diag(),
      size = studio.viewport(),
      at = `${what} at ${size.width} x ${size.height}`;
    const front = d.tree ? controls(d).slice(controls(d).findIndex((z) => z.id.startsWith('tree:'))) : controls(d);
    for (const bad of [...smallTargets(front), ...offScreen(d.zones, size)]) wrong.push(`${at}: ${bad}`);
    if (d.tree && d.tree.rows.length < 2) wrong.push(`${at}: only ${d.tree.rows.length} rows`);
    return d;
  };
  await studio.tap('tool:transform');
  for (const screen of [...SCREENS, ...shortScreens(studio)]) {
    await turnTo(studio, screen);
    await look('nothing selected');
    await studio.tap('edit:more');
    await look('edit tools');
    await studio.tap('edit:lasso');
    await look('the lasso');
    await studio.tap('sticky:stop');
    await studio.tap('edit:tree');
    await look('groups');
    await studio.tap('tree:pick:group:g0');
    await studio.tap('tree:regroup');
    await look('moving to a group');
    await studio.tap('sticky:stop');
    await studio.tap('tree:pick:group:g0');
    await studio.tap('sheet:handle');
    await studio.tap('edit:more');
  }
  expect(wrong).toEqual([]);
});

test('the button beside Place goes round the spots, and Place takes the one that is shown', async ({ studio }) => {
  await studio.open({
    project: build('Bridge', [
      piece('left', 'b22', -4, 0, 0, COLOR.coral),
      piece('right', 'b22', 2, 0, 0, COLOR.coral),
      piece('deck', 'b24', -4, 3, 0, COLOR.azure),
      piece('end', 'b24', 0, 3, 0, COLOR.azure),
    ]),
  });
  await studio.tapWorld(1, 6, 1);
  let d = await viewWhen(studio, (d) => d.aim, 'the tap to aim');
  const { n } = d.snap,
    first = d.aim;
  expect(d.snap.i).toBe(1);
  expect(n).toBeGreaterThan(2);
  await studio.tap('aim:next');
  d = await view(studio);
  expect(d.snap).toEqual({ i: 2, n });
  expect(d.aim.ok).toBe(true);
  const { x, y, z } = d.aim;
  expect([x, y, z]).not.toEqual([first.x, first.y, first.z]);
  await studio.tap('aim:place');
  d = await view(studio);
  expect(d.project.bricks.at(-1)).toMatchObject({ x, y, z });
  expect(d.history.undo).toBe(1);
});
test('the bubble fits every screen with the button for the next spot in it', async ({ studio }) => {
  await studio.open({ project: HOUSE });
  for (const screen of [...SCREENS, ...shortScreens(studio)]) {
    await turnTo(studio, screen);
    await studio.tapWorld(0, 0, 6);
    const d = await viewWhen(studio, (d) => d.aim, 'the tap to aim'),
      aims = d.zones.filter((zone) => zone.id.startsWith('aim:'));
    expect(aims.map((zone) => zone.id)).toContain('aim:next');
    expect(smallTargets(aims), screen.join(' x ')).toEqual([]);
    await studio.tap('aim:cancel');
  }
});
