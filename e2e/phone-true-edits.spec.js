// Edits that do what they say under a finger: a second finger on Undo, one piece of a group, typed values and the plane.
import { expect, COLOR } from './support/studio.js';
import { build, offScreen, piece, smallTargets, test, view, viewWhen, zonesWithId } from './support/phone.js';
import { handle } from './support/move.js';

const a = piece('a', 'b22', -4, 0, 0, COLOR.coral),
  b = piece('b', 'b22', 0, 0, 0, COLOR.coral),
  WING = build(
    'Wing',
    [a, b].map((o) => ({ ...o, assembly: 'wing' })),
    { version: 2, assemblies: [{ id: 'wing', name: 'Wing' }] },
  );
const box = (studio) => studio.page.locator('input.bl-inline');
const spots = (d) => d.project.bricks.map((o) => [o.id, o.x, o.y, o.z]);

// The Move tool with one brick picked, and an edit before it that an Undo by mistake would take back.
async function picked(studio) {
  await studio.open({ project: build('Two', [a, b]) });
  await studio.tap('tool:transform');
  await studio.press('ControlOrMeta+a');
  await studio.tap('xf:nudge:y:1');
  await studio.until((d) => d.history.undo === 1, 'the first edit');
  return studio.settled();
}
for (const [how, lifts] of [
  ['the second finger lifts first', ['second', 'first']],
  ['the first finger lifts first', ['first', 'second']],
])
  test(`a second finger on Undo ends a drag and commits nothing: ${how}`, async ({ studio }) => {
    const before = await picked(studio),
      [tail, tip] = handle(before, 'x'),
      from = { x: Math.round((tail.x + tip.x) / 2), y: Math.round((tail.y + tip.y) / 2) },
      undo = (await zonesWithId(studio, 'undo'))[0],
      client = await studio.page.context().newCDPSession(studio.page),
      touch = async (type, touchPoints) => {
        await client.send('Input.dispatchTouchEvent', { type, touchPoints });
        await studio.frames();
      },
      along = { x: tip.x - tail.x, y: tip.y - tail.y },
      at = (k) => ({ x: Math.round(from.x + along.x * k), y: Math.round(from.y + along.y * k), id: 1 }),
      second = { x: Math.round(undo.x + undo.w / 2), y: Math.round(undo.y + undo.h / 2), id: 2 };
    await touch('touchStart', [at(0)]);
    for (const k of [0.3, 0.6, 0.9, 1.2]) await touch('touchMove', [at(k)]);
    await touch('touchStart', [at(1.2), second]);
    // A finger that is not named any more has lifted.
    await touch('touchMove', lifts[0] === 'second' ? [at(1.6)] : [second]);
    await touch('touchEnd', []);
    const after = await studio.diag();
    expect(spots(after)).toEqual(spots(before));
    expect([after.history, after.sel]).toEqual([before.history, before.sel]);
    // The studio takes the next finger as ever.
    await studio.tap('xf:dup');
    expect((await studio.diag()).history.undo).toBe(2);
  });

test('a second finger beside the drag neither ends it nor pulls it along', async ({ studio }) => {
  const before = await picked(studio),
    [tail, tip] = handle(before, 'y'),
    client = await studio.page.context().newCDPSession(studio.page),
    touch = async (type, touchPoints) => {
      await client.send('Input.dispatchTouchEvent', { type, touchPoints });
      await studio.frames();
    },
    at = (dy) => ({ x: Math.round(tip.x), y: Math.round(tip.y - dy), id: 1 }),
    other = (x) => ({ x: 60 + x, y: Math.round(tail.y + 60), id: 2 });
  await touch('touchStart', [at(0)]);
  for (const dy of [10, 20, 30, 40]) await touch('touchMove', [at(dy)]);
  await touch('touchStart', [at(40), other(0)]);
  await touch('touchMove', [at(40), other(40)]);
  await touch('touchMove', [at(40)]);
  expect((await studio.diag()).history.undo).toBe(1);
  await touch('touchEnd', []);
  const after = await studio.diag();
  expect(after.history.undo).toBe(2);
  expect(after.project.bricks[0].y).toBeGreaterThan(1);
});

test('one piece of a group is picked by its row, which says where it stands', async ({ studio }) => {
  await studio.open({ project: WING });
  await studio.tap('tool:transform');
  await studio.tap('edit:more');
  await studio.tap('edit:tree');
  await studio.tap('tree:fold:wing');
  const d = await view(studio);
  expect(smallTargets(d.zones.filter((z) => /^tree:(pick|eye|lock|fold):/.test(z.id)))).toEqual([]);
  await studio.tap('tree:pick:piece:b');
  await studio.until((now) => now.sel.length === 1 && now.sel[0] === 'b', 'one piece to be picked');
});

test('a typed parameter is applied by a tap elsewhere, and its field turns with the phone', async ({ studio }) => {
  await studio.open({ project: build('Numbers', [a], { parameters: [{ name: 'gap', expr: '2' }] }) });
  await studio.tap('menu:toggle');
  await studio.tap('menu:design');
  await studio.tap('param:edit:0');
  await studio.page.keyboard.type('7');
  const { width, height } = studio.viewport();
  await studio.page.setViewportSize({ width: height, height: width });
  await studio.frames(4);
  const zone = await studio.zone('param:edit:0'),
    now = await box(studio).boundingBox();
  expect([now.x, now.y, now.width, now.height]).toEqual([zone.x, zone.y, zone.w, zone.h]);
  await studio.tap('param:add');
  await expect(box(studio)).toHaveCount(0);
  await expect(studio.page.locator('dialog.bl-dialog')).toHaveCount(0);
  const d = await studio.diag();
  expect([d.project.parameters[0].expr, d.modal, d.history.undo]).toEqual(['7', 'design', 1]);
});

test('a second tap elsewhere lets go of a value that is refused, and the words name no key', async ({ studio }) => {
  await studio.open({ project: build('Numbers', [a], { parameters: [{ name: 'gap', expr: '2' }] }) });
  await studio.tap('menu:toggle');
  await studio.tap('menu:design');
  await studio.tap('param:edit:0');
  await box(studio).fill('');
  await studio.tap('param:add');
  await expect(box(studio)).toHaveCount(1);
  const words = await box(studio).evaluate((input) => input.validationMessage);
  expect(words).toContain('Press elsewhere again to let go of it.');
  expect(words).not.toContain('Esc');
  await studio.page.waitForTimeout(600);
  await studio.tap('param:add');
  await expect(box(studio)).toHaveCount(0);
  await expect(studio.page.locator('dialog.bl-dialog')).toHaveCount(0);
  const d = await studio.diag();
  expect([d.project.parameters[0].expr, d.modal, d.history.undo]).toEqual(['2', 'design', 0]);
});

test('the plane is typed on its chip with a finger', async ({ studio }) => {
  await studio.open({ project: WING });
  await studio.press('y');
  const d = await viewWhen(studio, (now) => now.symmetry, 'symmetry to be on'),
    chip = d.zones.filter((z) => z.id.startsWith('sym:'));
  expect(smallTargets(chip.filter((z) => z.id !== 'sym:chip'))).toEqual([]);
  expect(offScreen(chip, studio.viewport())).toEqual([]);
  await studio.tap('sym:at');
  await studio.page.keyboard.type('-3.5');
  await studio.page.keyboard.press('Enter');
  expect((await studio.diag()).symmetry).toEqual({ axis: 'x', at: -3.5 });
});
