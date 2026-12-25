// The edit tools on a phone, upright and on its side: the hierarchy panel as a sheet, and the way to it.
import { expect, COLOR } from './support/studio.js';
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

// Opens the panel the way a thumb does: the Move tool, Edit tools, Groups.
async function openGroups(studio) {
  await studio.tap('tool:transform');
  await studio.tap('edit:more');
  await studio.tap('edit:tree');
  return viewWhen(studio, (d) => d.tree, 'the list of groups to open');
}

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
