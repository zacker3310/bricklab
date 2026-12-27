// One hinge under a finger, upright and on its side: the strip that turns it, the form for its angle, and the arm picked
// where it is drawn.
import { expect } from './support/studio.js';
import { applyForm, fillForm, formError } from './support/panels.js';
import { angleOf, armTop, expectPosed, gate } from './support/hinge.js';
import { recordText, says } from './support/files.js';
import { SCREENS, atRest, smallTargets, tapUndo, test, turnTo, view, viewWhen } from './support/phone.js';
import { picture } from './support/visual.js';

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

test('the arm is picked where it is drawn and not where it was, and undo gives every pixel back', async ({
  studio,
}) => {
  await studio.open({ project: gate() });
  await pick(studio);
  await atRest(studio);
  const { width, height } = studio.viewport(),
    // The build, clear of the bars and of where messages come up.
    area = width < height ? { x: 0, y: 190, w: width, h: 380 } : { x: 90, y: 130, w: width - 170, h: 190 },
    unlike = (a, b) => {
      let off = 0;
      for (let y = area.y; y < area.y + area.h; y++)
        for (let x = area.x; x < area.x + area.w; x++) if (a.at(x, y).some((v, i) => v !== b.at(x, y)[i])) off++;
      return off;
    },
    before = await picture(studio);
  for (const angle of [900, 1800]) {
    await studio.tap('field:hinge');
    await fillForm(studio.page, { angle: `${angle / 10}` });
    await applyForm(studio.page);
    await viewWhen(studio, (d) => angleOf(d) === angle, 'the turn');
    expect(unlike(before, await picture(studio))).toBeGreaterThan(100);
    await studio.tap('xf:clear');
    await viewWhen(studio, (d) => !d.sel.length, 'nothing to be selected');
    const { x, y, z } = armTop(0, 3.5);
    await studio.tapWorld(x, y, z);
    expect((await studio.diag()).sel).toEqual([]);
    await pick(studio, angle);
    await tapUndo(studio);
    await viewWhen(studio, (d) => !angleOf(d), 'the hinge to close');
    // A message may still be up for a few seconds.
    await expect.poll(async () => unlike(before, await picture(studio)), { timeout: 20_000 }).toBe(0);
  }
});

test('on its side the keys that move the hinge are behind More, and they move it', async ({ studio }) => {
  await recordText(studio.page);
  await studio.open({ project: gate({ angle: 450 }) });
  for (const [width, height] of [
    [844, 390],
    [568, 320],
  ]) {
    await studio.page.setViewportSize({ width, height });
    await studio.frames(2);
    if (!(await studio.diag()).sel.length) await pick(studio, 450);
    await viewWhen(studio, (now) => keys(now).length === 4, 'the strip of the hinge');
    let d = await view(studio);
    expect(d.zones.some((z) => z.id === 'xf:nudge:y:1')).toBe(false);
    await studio.tap('edit:more');
    d = await viewWhen(studio, (now) => now.zones.some((z) => z.id === 'xf:nudge:y:1'), 'the keys that nudge');
    const six = d.zones.filter((z) => z.id.startsWith('xf:nudge:'));
    expect(six).toHaveLength(6);
    expect(smallTargets(six)).toEqual([]);
    for (const { id } of six) await studio.pointOn(id);
    // The turned side cannot go alone, and with its hinge closed it can.
    await studio.tap('xf:nudge:y:1');
    await says(studio, /This would pull/);
    await studio.tap('edit:more');
    await studio.tap('hinge:close');
    await viewWhen(studio, (now) => !angleOf(now), 'the hinge to close');
    await studio.tap('edit:more');
    await studio.tap('xf:nudge:x:1');
    await viewWhen(studio, (now) => now.project.bricks.find((b) => b.id === 'arm').x === 2, 'the nudge');
    for (let i = 0; i < 2; i++) await tapUndo(studio);
    await viewWhen(studio, (now) => angleOf(now) === 450, 'both to be undone');
    if (await studio.hasZone('xf:nudge:y:1')) await studio.tap('edit:more');
  }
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
