// The history bar: a mark for each undo step of the build, which a press goes to.
import { expect, COLOR } from './support/studio.js';
import { test, textShown } from './support/panels.js';
import { build, clickGround, clickPiece, hold, piece, release, arrowDrag } from './support/move.js';
import { openWheel, pickSlot } from './support/wheel.js';
import { smallTargets } from './support/phone.js';
import { call, listenForTools } from './support/tools.js';

const ROW = build([piece('a', 'b22', -10, 0, 0, COLOR.coral), piece('b', 'b22', 2, 0, 0, COLOR.azure)]);
const xs = (d) => d.project.bricks.map((b) => b.x);
const marks = (d) => d.zones.filter((zone) => zone.id.startsWith('history:go:'));
const seen = (d) => marks(d).map((zone) => Number(zone.id.slice(11)));

// Steps made by the assistant's tool, since a hundred of them by hand would take minutes.
async function open(studio, steps, project = ROW) {
  await listenForTools(studio.page);
  await studio.open({ project });
  for (let i = 1; i <= steps; i++)
    await call(studio, 'edit_brick_build', { label: `Move ${i}`, update: [{ id: 'a', patch: { z: (i % 9) + 1 } }] });
}
const opened = (studio) => studio.until((d) => d.timeline, 'the history bar to open');

test('K opens a mark for each step, a press goes there as one change, and later steps stay', async ({ studio }) => {
  await studio.open({ project: ROW });
  await studio.press('w');
  await clickPiece(studio, ROW.bricks[1]);
  for (let i = 0; i < 2; i++) {
    await studio.click('xf:rotate');
    await studio.press('Shift+ArrowRight');
  }
  await studio.click('edit:lock');
  const end = await studio.diag();
  await studio.press('k');
  let d = await opened(studio);
  const { n } = d.timeline;
  expect(d.timeline).toMatchObject({ at: n, label: 'Lock 1 piece' });
  expect(d.history.undo).toBe(n);
  expect(seen(d)).toEqual(Array.from({ length: n + 1 }, (_, i) => i));
  expect(await textShown(studio)).toContain(`${n} of ${n} · Lock 1 piece`);
  const { revision } = d;
  await studio.click('history:go:1');
  d = await studio.diag();
  expect(d.revision, 'one change').toBe(revision + 1);
  expect(d.timeline).toEqual({ at: 1, n, label: 'Rotate 1 piece' });
  expect(d.history).toEqual({ undo: 1, redo: n - 1 });
  expect(await textShown(studio)).toContain(`Editing here drops ${n - 1} later steps`);
  await studio.click(`history:go:${n}`);
  expect((await studio.diag()).project).toEqual(end.project);
  await studio.click('history:go:0');
  d = await studio.diag();
  expect(d.project).toEqual(ROW);
  expect(await textShown(studio)).toContain(`0 of ${n} · The start`);
  await studio.click('history:go:2');
  await studio.click('history:close');
  d = await studio.diag();
  expect(d.timeline).toBeNull();
  expect(d.history, 'leaving keeps the step').toEqual({ undo: 2, redo: n - 2 });
});

test('the label of the mark under the pointer is shown before it is pressed', async ({ studio }) => {
  await open(studio, 5);
  await studio.press('k');
  await opened(studio);
  const at = await studio.pointOn('history:go:3');
  await studio.page.mouse.move(at.x, at.y);
  await expect.poll(() => textShown(studio)).toContain('3 of 5 · Move 3');
  expect((await studio.diag()).timeline.at).toBe(5);
});

test('arrows, Home and End walk the steps, and Esc leaves with the selection as it was', async ({ studio }) => {
  await studio.open({ project: ROW });
  await studio.press('w');
  await clickPiece(studio, ROW.bricks[1]);
  for (let i = 0; i < 3; i++) await studio.click('xf:nudge:z:1');
  await studio.click('xf:rotate');
  await studio.press('k');
  const { n } = (await opened(studio)).timeline;
  const at = async (key) => {
    await studio.press(key);
    return (await studio.diag()).timeline.at;
  };
  expect(await at('ArrowLeft')).toBe(n - 1);
  expect(await at('Home')).toBe(0);
  expect(await at('ArrowLeft'), 'no further than the start').toBe(0);
  expect(await at('ArrowRight')).toBe(1);
  expect(await at('End')).toBe(n);
  expect(await at('ArrowDown')).toBe(n);
  expect(await at('ArrowUp')).toBe(n - 1);
  await studio.press('Escape');
  let d = await studio.diag();
  expect([d.timeline, d.sel]).toEqual([null, ['b']]);
  expect(d.history, 'no arrow moved the selection').toEqual({ undo: n - 1, redo: 1 });
  // By Tab and Enter as well.
  await studio.press('k');
  for (let i = 0; i < 60 && (await studio.diag()).focus !== 'history:go:0'; i++) await studio.press('Shift+Tab');
  expect((await studio.diag()).focus).toBe('history:go:0');
  await studio.press('Enter');
  d = await studio.diag();
  expect(d.timeline.at).toBe(0);
});

test('an edit made at an earlier step drops the later ones, whoever makes it', async ({ studio }) => {
  await open(studio, 6);
  await studio.press('k');
  await opened(studio);
  await studio.click('history:go:2');
  await clickGround(studio, 8, 8);
  let d = await studio.until((d) => d.pieces === 3, 'a piece to be placed');
  expect(d.timeline).toEqual({ at: 3, n: 3, label: 'Place Brick 2 × 4' });
  await studio.click('history:go:1');
  await call(studio, 'edit_brick_build', { label: 'Theirs', remove: ['b'] });
  d = await studio.diag();
  expect(d.timeline).toEqual({ at: 2, n: 2, label: 'Theirs' });
  await studio.press('ControlOrMeta+z');
  expect((await studio.diag()).timeline.at, 'and the bar follows undo').toBe(1);
});

test('with nothing to undo it says so, and the steps of another build are not in it', async ({ studio }) => {
  await open(studio, 0);
  await studio.press('k');
  let d = await studio.until((d) => d.toast === 'Nothing to undo yet', 'to be told that there is nothing');
  expect(d.timeline).toBeNull();
  await clickGround(studio, 8, 8);
  await studio.press('k');
  await opened(studio);
  await studio.press('ControlOrMeta+k');
  await studio.page.keyboard.type('New Build');
  await studio.press('Enter');
  d = await studio.until((d) => d.pieces === 0 && !d.modal, 'an empty plate');
  expect(d.timeline, 'the bar was about the build before').toBeNull();
  await studio.press('k');
  // Undo is lit: it brings back the build before this one.
  await studio.until(
    (d) => d.toast === 'No steps in this build yet. Undo goes back to the one before.',
    'to be told that this one has none',
  );
});

test('one bar at a time: Steps, the View panel and another tool take its place', async ({ studio }) => {
  await open(studio, 3);
  for (const id of ['steps:open', 'view', 'tool:select', 'turntable']) {
    if ((await studio.diag()).steps) await studio.press('Escape');
    await studio.press('k');
    await opened(studio);
    if (id === 'turntable') {
      await studio.press('ControlOrMeta+k');
      await studio.page.keyboard.type('Turntable');
      await studio.press('Enter');
    } else await studio.click(id);
    expect((await studio.diag()).timeline, id).toBeNull();
  }
});

test('eighty steps scroll with the wheel and with a drag, and a drag goes nowhere', async ({ studio }) => {
  await open(studio, 85);
  await studio.click('edit:history');
  let d = await opened(studio);
  expect(d.timeline).toMatchObject({ at: 80, n: 80 });
  const shown = seen(d);
  expect(shown.at(-1)).toBe(80);
  expect(shown.length).toBeGreaterThan(6);
  const at = await studio.pointOn(`history:go:${shown[1]}`);
  await studio.page.mouse.move(at.x, at.y);
  await studio.page.mouse.wheel(0, -4000);
  d = await studio.until((d) => seen(d)[0] === 0, 'the oldest steps');
  await studio.page.mouse.wheel(4000, 0);
  await studio.until((d) => seen(d).at(-1) === 80, 'the newest steps');
  await studio.drag(at, { x: at.x + 200, y: at.y });
  d = await studio.diag();
  expect(seen(d)[0]).toBeLessThan(shown[0]);
  expect(d.timeline.at).toBe(80);
  await studio.click(`history:go:${seen(d)[0]}`);
  expect((await studio.diag()).timeline.at).toBe(seen(d)[0]);
});

test('a step gone to in the middle of a drag puts the pieces back first', async ({ studio }) => {
  await studio.open({ project: ROW });
  await studio.press('w');
  await clickPiece(studio, ROW.bricks[1]);
  await studio.click('xf:nudge:z:1');
  await studio.click('xf:rotate');
  await studio.press('k');
  await opened(studio);
  const [from, to] = await arrowDrag(studio, 'x', 3);
  await hold(studio, [from, to]);
  await studio.press('Home');
  await release(studio);
  const d = await studio.diag();
  expect(xs(d)).toEqual(xs({ project: ROW }));
  expect(d.timeline.at).toBe(0);
  expect(d.history.redo).toBe(d.timeline.n);
});

test('Esc is for the waiting tool, the wheel and a piece in hand before it is for the bar', async ({ studio }) => {
  await open(studio, 2);
  await studio.press('k');
  await opened(studio);
  await studio.press('i');
  await studio.press('Escape');
  let d = await studio.diag();
  expect([d.sticky, d.timeline?.at]).toEqual([null, 2]);
  await openWheel(studio, 'b', { button: 'right' });
  await studio.press('Escape');
  d = await studio.diag();
  expect([d.wheel, d.timeline?.at]).toEqual([null, 2]);
  await openWheel(studio, 'b', { button: 'right' });
  await pickSlot(studio, 'move');
  await studio.until((d) => d.carry, 'the piece to be in hand');
  await studio.press('Escape');
  d = await studio.diag();
  expect([d.carry, d.timeline?.at]).toEqual([null, 2]);
});

test('a piece in hand goes back when the bar opens, and when a step is gone to', async ({ studio }) => {
  await open(studio, 2);
  const take = async () => {
    await openWheel(studio, 'b', { button: 'right' });
    await pickSlot(studio, 'move');
    await studio.until((d) => d.carry, 'the piece to be in hand');
  };
  await studio.press('v');
  await take();
  await studio.press('k');
  await opened(studio);
  expect((await studio.diag()).carry).toBeNull();
  await take();
  await studio.click('history:go:1');
  const d = await studio.diag();
  expect([d.carry, d.timeline.at]).toEqual([null, 1]);
});

test('once the oldest steps are dropped, the first mark is not called the start', async ({ studio }) => {
  await open(studio, 3);
  await studio.press('k');
  await studio.press('Home');
  expect(await textShown(studio)).toContain('0 of 3 · The start');
  await studio.press('End');
  for (let i = 0; i < 80; i++)
    await call(studio, 'edit_brick_build', { label: `Go ${i}`, update: [{ id: 'a', patch: { z: (i % 9) + 1 } }] });
  await studio.press('Home');
  expect(await textShown(studio)).toContain('0 of 80 · The oldest step kept');
});

test('keys pressed faster than frames each go one step', async ({ studio }) => {
  await open(studio, 30);
  await studio.press('k');
  await opened(studio);
  await Promise.all(Array.from({ length: 12 }, () => studio.page.keyboard.press('ArrowLeft')));
  await studio.until((d) => d.timeline.at === 18, 'twelve steps back');
});

for (const [w, h] of [
  [390, 844],
  [320, 568],
  [844, 390],
])
  test.describe(`with a finger at ${w} x ${h}`, () => {
    test.use({ hasTouch: true, viewport: { width: w, height: h } });
    test('the menu opens the bar, a finger scrolls it, and a tap goes to a step', async ({ studio }) => {
      await open(studio, 80);
      await studio.tap('menu:toggle');
      await studio.tap('menu:edit:history');
      let d = await opened(studio);
      expect(
        d.zones.map((zone) => zone.id),
        'the first tip waits until the bar has gone',
      ).not.toContain('coach:dismiss');
      const shown = seen(d);
      expect(shown.at(-1)).toBe(80);
      expect(shown.length).toBeGreaterThanOrEqual(5);
      expect(smallTargets(d.zones)).toEqual([]);
      const zone = marks(d)[1],
        x = zone.x + zone.w / 2,
        y = zone.y + zone.h / 2,
        client = await studio.page.context().newCDPSession(studio.page),
        touch = (type, points) => client.send('Input.dispatchTouchEvent', { type, touchPoints: points });
      await touch('touchStart', [{ x, y }]);
      for (let i = 1; i <= 6; i++) await touch('touchMove', [{ x: x + i * 25, y }]);
      await touch('touchEnd', []);
      d = await studio.until((d) => seen(d)[0] < shown[0], 'the marks to scroll');
      expect(d.timeline.at).toBe(80);
      const goal = seen(d)[1];
      await studio.tap(`history:go:${goal}`);
      d = await studio.diag();
      expect(d.timeline).toEqual({ at: goal, n: 80, label: `Move ${goal}` });
      await studio.tap('history:close');
      expect((await studio.diag()).timeline).toBeNull();
    });
  });
