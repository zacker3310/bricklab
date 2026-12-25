// The hierarchy panel, the lasso and the turning point beside the View panel and the turntable.
import { test, expect, COLOR } from './support/studio.js';
import { piece } from './support/move.js';

const project = {
  format: 'bricklab',
  version: 2,
  name: 'Pair',
  bricks: [
    { ...piece('one', 'b22', -4, 0, 0, COLOR.coral), assembly: 'a' },
    { ...piece('two', 'b22', 4, 0, 0, COLOR.azure), assembly: 'a' },
  ],
  assemblies: [{ id: 'a', name: 'Both' }],
};
const has = (d, id) => d.zones.some((zone) => zone.id === id);

test('on the desktop both panels can be open, and Esc closes one at a time', async ({ studio }) => {
  await studio.open({ project });
  await studio.press('w');
  await studio.press('g');
  await studio.click('view');
  let d = await studio.until((now) => has(now, 'tree:close') && has(now, 'viewpanel:close'), 'both panels');
  expect(has(d, 'edit:lasso'), 'the row of edit tools makes way for the View panel').toBe(false);
  await studio.click('light:next');
  await studio.click('tree:pick:group:a');
  expect(has(await studio.diag(), 'viewpanel:close'), 'a press in one leaves the other').toBe(true);
  await studio.press('Escape');
  d = await studio.until((now) => !has(now, 'viewpanel:close'), 'the View panel to close');
  expect(has(d, 'tree:close')).toBe(true);
  expect(has(d, 'xf:ungroup'), 'the group is selected, and its inspector has its place back').toBe(true);
  await studio.click('tree:close');
  await studio.until((now) => !has(now, 'tree:close'), 'the hierarchy panel to close');
});

test('a loop drawn with the View panel open has the inspector take its place', async ({ studio, page }) => {
  await studio.open({ project });
  await studio.press('j');
  await studio.click('view');
  const at = await studio.screen(-3, 3, 1),
    round = [
      [-70, -60],
      [70, -60],
      [70, 60],
      [-70, 60],
      [-70, -60],
    ].map(([x, y]) => [at.x + x, at.y + y]);
  await page.mouse.move(...round[0]);
  await page.mouse.down();
  for (const point of round.slice(1)) await page.mouse.move(...point, { steps: 5 });
  await page.mouse.up();
  const d = await studio.until((now) => has(now, 'xf:delete'), 'the inspector');
  expect(has(d, 'viewpanel:close')).toBe(false);
});

for (const [key, name] of [
  ['j', 'the lasso'],
  ['n', 'the turning point'],
])
  test(`the turntable ends ${name} that waits for a press, and brings the panel back`, async ({ studio, page }) => {
    await studio.open({ project });
    await studio.press('w');
    await studio.press('g');
    // The turning point is that of a selection.
    await studio.click('tree:pick:group:a');
    await studio.press(key);
    await studio.until((now) => now.sticky, `${name} to wait`);
    await studio.press('ControlOrMeta+k');
    await page.keyboard.type('turntable');
    await page.keyboard.press('Enter');
    let d = await studio.until((now) => has(now, 'turntable'), 'the turntable');
    expect(d.sticky ?? null).toBeNull();
    expect(d.zones.map((zone) => zone.id)).toEqual(['turntable']);
    await studio.press('Escape');
    d = await studio.until((now) => has(now, 'tree:close'), 'the panel to be back');
    expect([d.sticky ?? null, d.pieces]).toEqual([null, 2]);
  });
