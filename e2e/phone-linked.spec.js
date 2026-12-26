// Patterns around a point and across a plane under a finger: the way to their forms, and that these fit every screen.
import { expect, COLOR } from './support/studio.js';
import {
  test,
  build,
  piece,
  viewWhen,
  tapClearOfGizmo,
  typeOver,
  domBox,
  offScreen,
  smallControls,
  shortScreens,
  turnTo,
  SCREENS,
} from './support/phone.js';

const ONE = build('One', [piece('one', 'b22', 2, 0, 4, COLOR.coral)]);
const DIALOG = 'dialog.bl-dialog';

test('Around and Mirror stand in the edit tools, and each makes its pattern', async ({ studio }) => {
  await studio.open({ project: ONE });
  await studio.tap('tool:transform');
  await tapClearOfGizmo(studio, 3, 3, 5);
  await studio.until((d) => d.sel.length === 1, 'the piece to be selected');
  const form = studio.page.locator(DIALOG);
  await studio.tap('edit:more');
  await studio.tap('xf:around');
  await expect(form.locator('h2')).toHaveText('Copies around a point');
  await typeOver(studio, `${DIALOG} input[name=count]`, '2');
  await form.locator('button[type=submit]').tap();
  let d = await viewWhen(studio, (now) => now.pieces === 2, 'the copy to be made');
  expect(d.project.bricks[1]).toMatchObject({ x: -4, z: -6, r: 2 });
  await studio.tap('undo');
  await viewWhen(studio, (now) => now.pieces === 1, 'the copy to go');
  await studio.tap('xf:reflect');
  await form.locator('select[name=axis]').selectOption('z');
  await expect(form.locator('input[name=at]')).toHaveValue('6');
  await form.locator('button[type=submit]').tap();
  d = await viewWhen(studio, (now) => now.pieces === 2, 'the image to be made');
  expect(d.project.bricks[1]).toMatchObject({ x: 2, z: 6 });
  expect(d.project.features[0]).toMatchObject({ kind: 'mirror', axis: 'z', at: '6' });
});

test('both forms fit every screen, with nothing smaller than a fingertip', async ({ studio }) => {
  await studio.open({ project: ONE });
  await studio.tap('tool:transform');
  await tapClearOfGizmo(studio, 3, 3, 5);
  await studio.until((d) => d.sel.length === 1, 'the piece to be selected');
  await studio.tap('edit:more');
  const wrong = [];
  for (const screen of [...SCREENS, ...shortScreens(studio)]) {
    await turnTo(studio, screen);
    for (const id of ['xf:around', 'xf:reflect']) {
      await studio.tap(id);
      await expect(studio.page.locator(DIALOG)).toBeVisible();
      const size = studio.viewport(),
        bad = [...(await smallControls(studio, DIALOG)), ...offScreen([await domBox(studio, DIALOG)], size)];
      if (bad.length) wrong.push(`${id} at ${size.width} x ${size.height}: ${bad}`);
      await studio.page.locator(`${DIALOG} button[type=button]`).tap();
      await expect(studio.page.locator(DIALOG)).toHaveCount(0);
    }
  }
  expect(wrong).toEqual([]);
});
