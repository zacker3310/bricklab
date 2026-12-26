// Notes on steps: written in the editor, shown beside the piece they point at, printed, and read out. Whatever is typed is
// a text and never markup.
import { expect } from './support/studio.js';
import {
  test,
  applyForm,
  fillForm,
  form,
  formValues,
  picture,
  printedPages,
  printFrame,
  shows,
  textSeen,
  textShown,
  zoneIds,
} from './support/panels.js';
import { call, listenForTools } from './support/tools.js';
import { ON, run, stair } from './support/steps.js';

const [LEFT, RIGHT, MIDDLE, CAP] = ['base-left', 'base-right', 'middle', 'cap'];
const PLAIN = [{ ids: [LEFT, RIGHT] }, { ids: [MIDDLE] }, { ids: [CAP] }];
const noted = (note, at) => stair([{ ids: [LEFT, RIGHT], note, ...(at && { at }) }, ...PLAIN.slice(1)]);
const steps = async (studio) => (await studio.diag()).project.instructions?.steps ?? null;
const said = (studio) => studio.page.locator('#a11y').textContent();
async function play(studio, project, { edit = false, ...options } = {}) {
  await studio.open({ project, ...options });
  await studio.click('steps:open');
  await studio.until((d) => d.steps, 'Steps to open');
  if (edit) await studio.click('steps:edit');
}

test('a note is written on a step, points at the piece that is picked, and is changed and taken off', async ({
  studio,
}) => {
  await play(studio, stair(), { edit: true });
  await studio.clickWorld(...ON[RIGHT]);
  await studio.click('steps:note');
  expect(await formValues(studio.page)).toEqual({ note: '', at: true });
  await fillForm(studio.page, { note: '  Start with   this one ' });
  await applyForm(studio.page);
  await expect
    .poll(() => steps(studio))
    .toEqual([{ ids: [LEFT, RIGHT], note: 'Start with this one', at: RIGHT }, ...PLAIN.slice(1)]);
  let d = await studio.diag();
  expect([d.history.undo, d.undoLabel]).toEqual([1, 'Note on step 1']);
  expect(d.stepsView).toMatchObject({ note: 'Start with this one', at: RIGHT });
  expect(await textShown(studio)).toContain('Start with this one');

  // A press on the note opens it again, and without a pick it goes on pointing where it did.
  await studio.press('Escape');
  await studio.click('steps:note:text');
  expect(await formValues(studio.page)).toEqual({ note: 'Start with this one', at: true });
  await fillForm(studio.page, { note: 'Both of them', at: false });
  await applyForm(studio.page);
  await expect.poll(async () => (await steps(studio))[0]).toEqual({ ids: [LEFT, RIGHT], note: 'Both of them' });
  await run(studio, 'Note on this step');
  await fillForm(studio.page, { note: '' });
  await applyForm(studio.page);
  await expect.poll(() => steps(studio)).toEqual(PLAIN);
  d = await studio.diag();
  expect(d.undoLabel).toBe('Remove note from step 1');
  expect(await textShown(studio)).not.toContain('Both of them');
  for (let k = 0; k < 3; k++) await studio.press('ControlOrMeta+Z');
  expect((await studio.diag()).project).toEqual(stair());
});

for (const renderer of ['webgl', 'webgpu'])
  test(`the note stands by its piece, with a dot on it that follows the camera (${renderer})`, async ({ studio }) => {
    await play(studio, noted('Mind this brick', RIGHT), { renderer });
    const spot = async () => {
      const { stepsView } = await studio.settled();
      return stepsView.spot;
    };
    const first = await spot(),
      top = await studio.screen(1, 3, 0);
    expect(Math.hypot(first.x - top.x, first.y - top.y)).toBeLessThan(2);
    await expect.poll(async () => shows((await picture(studio.page)).at(first.x, first.y), '#f4c747')).toBe(true);
    await studio.drag({ x: 1100, y: 200 }, { x: 900, y: 230 });
    const second = await spot();
    expect(Math.hypot(first.x - second.x, first.y - second.y)).toBeGreaterThan(5);
    // Nothing to press while the steps are only played.
    expect(zoneIds(await studio.diag())).not.toContain('steps:note:text');
    // The next step has no note.
    await studio.press('ArrowRight');
    expect(await spot()).toBeNull();
    expect(await textShown(studio)).not.toContain('Mind this brick');
  });

test('a note whose piece is hidden is still shown, without its dot', async ({ studio }) => {
  await studio.open({ project: noted('Mind this brick', RIGHT) });
  await studio.click('tool:transform');
  await studio.clickWorld(...ON[LEFT]);
  await run(studio, 'Isolate selection');
  expect((await studio.diag()).visOff).toBe(3);
  await studio.click('steps:open');
  expect((await studio.settled()).stepsView).toMatchObject({ at: RIGHT, spot: null });
  expect(await textShown(studio)).toContain('Mind this brick');
});

test('markup in a note is the text it is, on screen, on paper and read out', async ({ studio }) => {
  await studio.page.addInitScript(() => {
    window.print = () => {};
    window.ran = 0;
  });
  const NASTY = '<img src=x onerror="top.ran++"></aside><script>top.ran++</script>&lt;b';
  await play(studio, noted(NASTY));
  expect((await textSeen(studio)).join(' ')).toContain('<img');
  expect(await said(studio)).toContain(NASTY);
  await studio.click('steps:print');
  await printedPages(studio.page);
  const body = printFrame(studio.page).locator('body');
  await expect(body.locator('.note')).toHaveText([NASTY]);
  await expect(body.locator('.note *')).toHaveCount(0);
  await expect(body.locator('script')).toHaveCount(0);
  await expect(body.locator('img')).toHaveCount(3);
  expect(await studio.page.evaluate(() => window.ran)).toBe(0);
  await expect(studio.page.locator('#a11y *')).toHaveCount(0);
});

test('an Arabic note is set from right to left on screen and on paper', async ({ studio }) => {
  await studio.page.addInitScript(() => {
    window.print = () => {};
    window.painted = [];
    const { fillText } = CanvasRenderingContext2D.prototype;
    CanvasRenderingContext2D.prototype.fillText = function (text, ...rest) {
      window.painted.push([text, this.direction]);
      return fillText.call(this, text, ...rest);
    };
  });
  const ARABIC = 'ضع القطعة 2 × 4 هنا.';
  await play(studio, noted(ARABIC, LEFT), { edit: true });
  await expect.poll(() => studio.page.evaluate(() => window.painted)).toContainEqual([ARABIC, 'rtl']);
  await studio.click('steps:note');
  await expect(form(studio.page).locator('[name=note]')).toHaveCSS('direction', 'rtl');
  await studio.page.keyboard.press('Escape');
  await studio.click('steps:print');
  await expect(printFrame(studio.page).locator('.note')).toHaveCSS('direction', 'rtl');
});

test('a screen reader hears each step as it comes, with its note, and nothing once Steps is left', async ({
  studio,
}) => {
  const region = studio.page.locator('#a11y');
  await play(
    studio,
    stair([
      { ids: [LEFT, RIGHT], note: 'Two of these' },
      { ids: [MIDDLE], sub: 'a' },
      { attach: 'a', name: 'Post' },
      { ids: [CAP] },
    ]),
  );
  await expect(region).toHaveAttribute('role', 'status');
  await expect(region).toHaveText('Step 1 of 4. 2 pieces. Note: Two of these');
  await studio.press('ArrowRight');
  await expect(region).toHaveText('Step 2 of 4. 1 piece. Build Post on its own.');
  await studio.press('ArrowRight');
  await expect(region).toHaveText('Step 3 of 4. Add Post.');
  await studio.press('Escape');
  await expect(region).toHaveText('');
});

test('an assistant writes and removes a note, and is told why one does not fit', async ({ studio }) => {
  await listenForTools(studio.page);
  await studio.open({ project: stair() });
  const ask = (input) => call(studio, 'edit_brick_steps', { op: 'note', ...input });
  expect(await ask({ step: 2, text: 'Here', piece: MIDDLE, dry_run: true })).toMatchObject({ ok: true, step: 2 });
  expect((await studio.diag()).project).toEqual(stair());
  expect(await ask({ step: 2, text: 'Here', piece: MIDDLE })).toMatchObject({ ok: true });
  expect((await call(studio, 'list_brick_steps', {})).steps[1]).toMatchObject({ note: 'Here', at: MIDDLE });
  expect((await ask({ step: 2, text: 'Here', piece: CAP })).threw).toBe('That piece is not placed in this step');
  expect((await ask({ step: 2, text: 'x'.repeat(141) })).threw).toBe('Supply text of at most 140 characters');
  expect((await ask({ step: 2 })).threw).toBe('Supply text of at most 140 characters');
  expect(await ask({ step: 2, text: '' })).toMatchObject({ ok: true });
  expect(await steps(studio)).toEqual(PLAIN);
});
