// One hinge under a finger, upright and on its side: the strip that turns it, the form for its angle, and the arm picked
// where it is drawn.
import { expect } from './support/studio.js';
import { applyForm, fillForm, formError } from './support/panels.js';
import { angleOf, armTop, expectPosed, gate } from './support/hinge.js';
import { SCREENS, smallTargets, test, turnTo, view, viewWhen } from './support/phone.js';

const KEYS = ['field:hinge', 'hinge:close', 'hinge:less', 'hinge:more'];
const keys = (d) => d.zones.filter((z) => KEYS.includes(z.id));
async function pick(studio, angle = 0) {
  if ((await studio.diag()).tool !== 'transform') await studio.tap('tool:transform');
  const { x, y, z } = armTop(angle, 3.5);
  await studio.tapWorld(x, y, z);
  return viewWhen(studio, (d) => d.sel.join() === 'arm' && keys(d).length === 4, 'the strip of the hinge');
}

test('a finger sets 30, 90 and 180 degrees, picks the arm where it is drawn, and closes it', async ({ studio }) => {
  await studio.open({ project: gate() });
  const before = await pick(studio);
  for (const angle of [300, 900, 1800]) {
    await studio.tap('field:hinge');
    await fillForm(studio.page, { angle: `${angle / 10}` });
    await applyForm(studio.page);
    expectPosed(await viewWhen(studio, (d) => angleOf(d) === angle, 'the turn'), angle);
  }
  await studio.tap('hinge:less');
  expectPosed(await viewWhen(studio, (d) => angleOf(d) === 1650, 'the step'), 1650);
  await studio.tap('field:hinge');
  await fillForm(studio.page, { angle: '181' });
  await applyForm(studio.page);
  await expect(formError(studio.page)).toHaveText('This hinge turns from 0 to 180 degrees');
  await studio.page.keyboard.press('Escape');
  await studio.tap('hinge:close');
  const d = await viewWhen(studio, (now) => !angleOf(now), 'the hinge to close');
  expect(d.project).toEqual(before.project);
});

test('the arm is picked where it is drawn', async ({ studio }) => {
  await studio.open({ project: gate({ angle: 900 }) });
  await pick(studio, 900);
});

test('the strip is large enough for a finger on every screen', async ({ studio }) => {
  await studio.open({ project: gate({ angle: 450 }) });
  await pick(studio, 450);
  for (const screen of SCREENS) {
    await turnTo(studio, screen);
    const d = await view(studio),
      own = keys(d);
    expect(own, `${screen}`).toHaveLength(4);
    expect(smallTargets(own), `${screen}`).toEqual([]);
    for (const { id } of own) await studio.pointOn(id);
  }
});
