// Fix, beside Show in Check: the repair is shown on the build before it is made, made as one step, and can be let go of.
import { expect, COLOR } from './support/studio.js';
import { build, piece } from './support/phone.js';
import { test, textSeen, textShown, zoneIds } from './support/panels.js';
import { about, call, listenForTools } from './support/tools.js';

// All that the studio has said since it opened. A long message is written on more than one line.
const said = async (studio) => (await textSeen(studio)).join(' ');
const FLOATING = build('Floating', [
  piece('base', 'b24', 0, 0, 0, COLOR.coral),
  piece('air-low', 'b22', 6, 6, 6, COLOR.azure),
  piece('air-high', 'b22', 6, 9, 6, COLOR.azure),
]);
const ARM = build('Arm', [
  piece('post', 'b11', 0, 0, 8, COLOR.sunflower),
  piece('arm', 'b18', 0, 3, 8, COLOR.sunflower),
]);
const TILED = build('Tiled', [
  piece('tile', 't22', 0, 0, 0, COLOR.stone),
  piece('on', 'b22', 0, 1, 0, COLOR.coral),
  piece('shut', 't22', 8, 0, 0, COLOR.stone),
  piece('top', 'b22', 8, 1, 0, COLOR.coral),
]);
TILED.bricks[2].locked = true;

const check = async (studio) => {
  await studio.click('check');
  return studio.until((d) => d.modal === 'check', 'Check to open');
};
const askFix = async (studio, i = 0) => {
  await check(studio);
  await studio.click(`check:fix:${i}`);
  return studio.until((d) => d.fix, 'the fix to be shown');
};

test('Fix shows what would fall where, changes nothing, and Apply makes it one step', async ({ studio }) => {
  await studio.open({ project: FLOATING });
  const before = await studio.diag();
  let d = await check(studio);
  expect(zoneIds(d)).toEqual(['close', 'check:show:0', 'check:fix:0', 'check:show:1']);
  await studio.click('check:fix:0');
  d = await studio.until((now) => now.fix, 'the fix to be shown');
  expect([d.modal, d.fix]).toEqual([null, { code: 'floating', label: 'Drop 2 pieces' }]);
  expect([d.revision, d.history.undo, d.project]).toEqual([before.revision, 0, before.project]);
  expect(d.preview).toEqual([
    { id: 'air-low', part: 'b22', x: 6, y: 0, z: 6 },
    { id: 'air-high', part: 'b22', x: 6, y: 3, z: 6 },
  ]);
  expect(await textShown(studio)).toEqual(expect.arrayContaining(['Drop 2 Pieces', 'Cancel', 'Apply']));
  // It is seen in the scene: the pieces are drawn where they would be.
  const drawn = await studio.page.evaluate(async () => {
    const { world } = await import('./src/studio/stage.js');
    return [...world.overrides].map(([id, b]) => [id, b.y]);
  });
  expect(drawn).toEqual([
    ['air-low', 0],
    ['air-high', 3],
  ]);
  await studio.click('fix:apply');
  d = await studio.until((now) => !now.fix, 'the fix to be made');
  expect(d.project.bricks.map((b) => b.y)).toEqual([0, 0, 3]);
  expect([d.history.undo, d.undoLabel, d.preview, d.findings]).toEqual([1, 'Drop 2 pieces', [], ['separate']]);
  expect(await said(studio)).toContain('Dropped 2 pieces');
  await studio.press('ControlOrMeta+z');
  d = await studio.until((now) => now.history.undo === 0, 'the undo');
  expect(d.project).toEqual(before.project);
});

test('Esc and Cancel let go of a fix, Enter makes it, and no press or key gets past the bar', async ({ studio }) => {
  await studio.open({ project: ARM });
  // Cancel goes back to the tool there was, and Build would show its own ghost under the pointer.
  await studio.press('w');
  const before = await studio.diag();
  let d = await askFix(studio);
  expect(d.fix).toEqual({ code: 'cantilever', label: 'Add 1 piece under 1 long overhang' });
  expect(d.ghosts).toEqual([{ part: 'b12', x: 6, y: 0, z: 8, r: 0 }]);
  // Nothing is built, moved or picked meanwhile.
  await studio.clickWorld(-8, 0, -8);
  await studio.press('ArrowRight');
  await studio.press('Delete');
  await studio.press(']');
  d = await studio.diag();
  expect([d.fix?.code, d.revision]).toEqual(['cantilever', before.revision]);
  // It can be looked at from elsewhere.
  await studio.press('t');
  expect((await studio.settled()).fix?.code).toBe('cantilever');
  await studio.press('Escape');
  d = await studio.until((now) => !now.fix, 'Esc to let go');
  expect([d.revision, d.project, d.ghosts, d.preview]).toEqual([before.revision, before.project, [], []]);
  await askFix(studio);
  await studio.click('fix:cancel');
  expect((await studio.until((now) => !now.fix, 'Cancel to let go')).revision).toBe(before.revision);
  await askFix(studio);
  await studio.press('Enter');
  d = await studio.until((now) => !now.fix, 'Enter to make it');
  expect([d.pieces, d.history.undo, d.findings]).toEqual([3, 1, []]);
  // A second Enter does nothing.
  await studio.press('Enter');
  expect((await studio.diag()).pieces).toBe(3);
});

test('a tile is drawn as the plate it would be, and the bar says how many the fix is for', async ({ studio }) => {
  await studio.open({ project: TILED });
  const d = await askFix(studio);
  expect(d.fix.label).toBe('Swap 1 tile for a plate');
  expect(d.preview).toEqual([{ id: 'tile', part: 'p22', x: 0, y: 0, z: 0 }]);
  expect(await textShown(studio)).toContain('Fixes 1 of 2');
  await studio.click('fix:apply');
  const after = await studio.until((now) => !now.fix, 'the swap');
  expect(after.project.bricks.map((b) => b.part)).toEqual(['p22', 'b22', 't22', 'b22']);
  expect(after.findings).toContain('loose');
});

test('the bar, the message, Undo and an assistant count the copies that go with a source', async ({ studio }) => {
  await listenForTools(studio.page);
  await studio.open({
    project: build(
      'Row',
      [
        piece('tile', 't22', 0, 0, 0, COLOR.stone),
        { ...piece('row/1/0', 't22', 6, 0, 0, COLOR.stone), feature: 'row' },
        piece('on', 'b22', 0, 1, 0, COLOR.coral),
      ],
      { features: [{ id: 'row', name: 'Pattern', sources: ['tile'], count: '2', x: '6', y: '0', z: '0' }] },
    ),
  });
  const label = 'Swap 2 tiles for plates',
    { findings } = await call(studio, 'check_brick_build', { repairs: true });
  expect(findings[0].repair.label).toBe(label);
  expect((await askFix(studio)).preview.map((b) => b.part)).toEqual(['p22', 'p22']);
  expect(await textShown(studio)).toContain('Swap 2 Tiles for Plates');
  await studio.click('fix:apply');
  const d = await studio.until((now) => !now.fix, 'the swap');
  expect([d.undoLabel, d.project.bricks.map((b) => b.part)]).toEqual([label, ['p22', 'p22', 'b22']]);
  expect(await said(studio)).toContain('Swapped 2 tiles for plates');
});

test('the bar says before Apply that a drop brings a warning, and an assistant is told as well', async ({ studio }) => {
  await listenForTools(studio.page);
  await studio.open({
    project: build('Onto', [
      piece('tile', 't22', 0, 0, 0, COLOR.stone),
      piece('over', 'b22', 0, 9, 0, COLOR.coral),
      { ...piece('shut', 'b22', 8, 9, 0, COLOR.coral), locked: true },
    ]),
  });
  const { findings } = await call(studio, 'check_brick_build', { repairs: true });
  expect(findings[0].repair).toMatchObject({ fixed: 1, of: 2, brings: 1 });
  const d = await askFix(studio);
  expect(d.fix.label).toBe('Drop 1 piece');
  expect(await textShown(studio)).toContain('Fixes 1 of 2, but 1 piece gets a warning');
  await studio.click('fix:apply');
  expect((await studio.until((now) => !now.fix, 'the drop')).findings).toContain('loose');
});

test('a finding with no safe fix says what to do by hand, and one that never has any offers none', async ({
  studio,
}) => {
  const shut = build('Shut', TILED.bricks.slice(2));
  await studio.open({ project: shut });
  let d = await check(studio);
  await studio.click('check:fix:0');
  d = await studio.diag();
  expect([d.modal, d.fix]).toEqual(['check', null]);
  expect(await said(studio)).toContain(
    'No safe fix found. Swap the piece beneath for one with studs, or join them to something gripped.',
  );
});

test('a fix is let go of when the build changes under it, or something else is asked for', async ({ studio }) => {
  await listenForTools(studio.page);
  await studio.open({ project: FLOATING });
  await askFix(studio);
  // An edit that makes the fix needless.
  await call(studio, 'edit_brick_build', {
    update: [
      { id: 'air-low', patch: { y: 0 } },
      { id: 'air-high', patch: { y: 3 } },
    ],
  });
  let d = await studio.until((now) => !now.fix, 'the fix to go');
  expect([d.preview, d.history.undo]).toEqual([[], 1]);
  await studio.press('ControlOrMeta+z');
  await studio.until((now) => now.history.undo === 0, 'the undo');
  await askFix(studio);
  // Undo and Redo change the build as well.
  await studio.press('ControlOrMeta+Shift+z');
  d = await studio.until((now) => !now.fix, 'the fix to go');
  expect(d.project.bricks.map((b) => b.y)).toEqual([0, 0, 3]);
  expect(d.preview).toEqual([]);
  await studio.press('ControlOrMeta+z');
  await studio.until((now) => now.history.undo === 0, 'the undo');
  for (const id of ['tool:build', 'check', 'steps:open']) {
    await askFix(studio);
    await studio.click(id);
    d = await studio.until((now) => !now.fix, `${id} to end the preview`);
    expect([d.preview, d.history.undo]).toEqual([[], 0]);
    await studio.press('Escape');
  }
});

test('a press on Fix after the build has changed behind the dialog looks again first', async ({ studio }) => {
  await listenForTools(studio.page);
  await studio.open({ project: FLOATING });
  await check(studio);
  const { x, y } = await studio.pointOn('check:fix:0');
  await call(studio, 'edit_brick_build', { remove: ['air-low', 'air-high'] });
  await studio.page.mouse.click(x, y);
  const d = await studio.diag();
  expect(d.fix).toBeNull();
  expect(await said(studio)).toContain('The build has changed. Check again.');
  expect(d.findings).toEqual([]);
});

test('hidden pieces and the section plane make way for a fix, and the palette finds the first one', async ({
  studio,
}) => {
  await studio.open({ project: FLOATING });
  await studio.press('w');
  await studio.clickWorld(1, 3, 1);
  await studio.click('xf:isolate');
  await studio.until((d) => d.visOff === 2, 'the floating ones to be hidden');
  await studio.press('Escape');
  await studio.click('view');
  await studio.click('section');
  await studio.until((d) => d.view.section, 'the section plane');
  await studio.press('ControlOrMeta+k');
  await studio.page.keyboard.type('fix what');
  await studio.page.keyboard.press('Enter');
  const d = await studio.until((now) => now.fix, 'the fix');
  expect([d.fix.code, d.visOff, d.view.section]).toEqual(['floating', 0, null]);
});

const command = async (studio, words) => {
  await studio.press('ControlOrMeta+k');
  await studio.page.keyboard.type(words);
  await studio.page.keyboard.press('Enter');
};
test('Cancel and Esc give back what was hidden, the section plane, the tool and what was selected', async ({
  studio,
}) => {
  await studio.open({ project: FLOATING });
  await studio.press('w');
  await studio.clickWorld(1, 3, 1);
  await studio.click('xf:isolate');
  await studio.until((d) => d.visOff === 2, 'the floating ones to be hidden');
  await command(studio, 'Section Plane');
  await studio.until((d) => d.view.section, 'the section plane');
  await studio.click('section:done');
  const looks = (d) => [d.tool, d.sel, d.visOff, d.hiddenByHand, d.view.section, d.view.cut, d.view.bar],
    before = looks(await studio.diag());
  expect(before.slice(0, 4)).toEqual(['transform', ['base'], 2, 2]);
  for (const end of ['Escape', 'fix:cancel']) {
    await command(studio, 'fix what');
    let d = await studio.until((now) => now.fix, 'the fix');
    expect([d.sel, d.visOff, d.view.section]).toEqual([['air-low', 'air-high'], 0, null]);
    if (end === 'Escape') await studio.press(end);
    else await studio.click(end);
    d = await studio.until((now) => !now.fix, `${end} to let go`);
    expect(looks(d), end).toEqual(before);
    // The pieces are drawn where they are again.
    expect(
      await studio.page.evaluate(async () => {
        const { world } = await import('./src/studio/stage.js');
        return world.synced.overrides.size;
      }),
    ).toBe(0);
  }
  // Applied, or ended by something else, the view stays on the pieces.
  await command(studio, 'fix what');
  await studio.until((now) => now.fix, 'the fix');
  await studio.click('fix:apply');
  let d = await studio.until((now) => !now.fix, 'the drop');
  expect([d.visOff, d.view.section, d.sel]).toEqual([0, null, ['air-low', 'air-high']]);
  await studio.press('ControlOrMeta+z');
  await studio.press('b');
  await command(studio, 'fix what');
  await studio.until((now) => now.fix, 'the fix');
  await studio.press('Escape');
  d = await studio.until((now) => !now.fix, 'Esc to let go');
  expect(d.tool).toBe('build');
});

test('the palette and Help over a fix give back what it took, as Cancel does', async ({ studio }) => {
  await studio.open({ project: FLOATING });
  await studio.press('w');
  await studio.clickWorld(1, 3, 1);
  await studio.click('xf:isolate');
  const looks = (d) => [d.tool, d.sel, d.visOff, d.hiddenByHand],
    before = looks(await studio.until((d) => d.visOff === 2, 'the floating ones to be hidden'));
  await command(studio, 'fix what');
  await studio.until((now) => now.fix, 'the fix');
  await studio.press('h');
  let d = await studio.until((now) => !now.fix, 'Help to let go');
  expect(d.modal).toBe('help');
  expect(looks(d)).toEqual(before);
  await studio.press('Escape');
  // Asked for twice, it is still the view before the first that comes back.
  await command(studio, 'fix what');
  await studio.until((now) => now.fix, 'the fix');
  await command(studio, 'fix what');
  await studio.until((now) => now.fix, 'the fix again');
  await studio.press('Escape');
  d = await studio.until((now) => !now.fix, 'Esc to let go');
  expect(looks(d)).toEqual(before);
});

test('Cancel goes back to the step that was shown', async ({ studio }) => {
  await studio.open({ project: FLOATING });
  await studio.click('steps:open');
  await studio.click('steps:next');
  const at = (d) => [d.steps?.i, d.visOff, d.sel, d.tool],
    before = await studio.diag();
  expect(before.steps).toBeTruthy();
  await command(studio, 'fix what');
  expect((await studio.until((now) => now.fix, 'the fix')).steps).toBeFalsy();
  await studio.press('Escape');
  const d = await studio.until((now) => !now.fix, 'Esc to let go');
  expect(at(d)).toEqual(at(before));
  expect(d.steps).toEqual(before.steps);
});

test('an assistant is told the repair with each finding, ready to be tried and made', async ({ studio }) => {
  await listenForTools(studio.page);
  await studio.open({ project: FLOATING });
  const plain = await call(studio, 'check_brick_build', {});
  expect(plain.findings.every((f) => !('repair' in f))).toBe(true);
  const { findings } = await call(studio, 'check_brick_build', { repairs: true });
  expect(findings.map((f) => f.repair?.label ?? f.repair)).toEqual(['Drop 2 pieces', null]);
  const { label, ops, fixed, of } = findings[0].repair;
  expect([fixed, of]).toEqual([2, 2]);
  expect(await call(studio, 'edit_brick_build', { label, ...ops, dry_run: true })).toMatchObject({ ok: true });
  expect(await call(studio, 'edit_brick_build', { label, ...ops })).toMatchObject({ ok: true });
  expect((await studio.diag()).undoLabel).toBe('Drop 2 pieces');
  expect(await call(studio, 'check_brick_build', { repair: true })).toMatchObject({
    threw: expect.stringMatching(/repair/),
  });
  expect((await about(studio, 'check_brick_build')).inputSchema.properties).toHaveProperty('repairs');
});

test('a pattern that cannot regenerate is dissolved from Check', async ({ studio }) => {
  const project = build(
    'Fence',
    [
      piece('post', 'b11', -8, 0, 0, COLOR.coral),
      { ...piece('row/1/0', 'b11', -6, 0, 0, COLOR.coral), feature: 'row' },
    ],
    { features: [{ id: 'row', name: 'Pattern', sources: ['post'], count: '2', x: 'pitch', y: '0', z: '0' }] },
  );
  await studio.open({ project });
  expect((await askFix(studio)).fix).toEqual({ code: 'pattern', label: 'Dissolve Pattern' });
  expect(await textShown(studio)).toContain('Its pieces stay where they are');
  await studio.click('fix:apply');
  const d = await studio.until((now) => !now.fix, 'the pattern to go');
  expect([d.project.features, d.pieces]).toEqual([undefined, 2]);
  expect(await said(studio)).toContain('Dissolved Pattern');
});

test('a key with Ctrl or Alt edits nothing under a fix, and an open wheel makes way for it', async ({ studio }) => {
  await studio.open({ project: FLOATING });
  const before = await studio.diag();
  await askFix(studio);
  for (const key of ['ControlOrMeta+d', 'ControlOrMeta+ArrowRight', 'Alt+Delete', 'ControlOrMeta+a', 'ControlOrMeta+g'])
    await studio.press(key);
  let d = await studio.diag();
  expect([d.fix?.label, d.revision, d.sel]).toEqual(['Drop 2 pieces', before.revision, ['air-low', 'air-high']]);
  await studio.press('Escape');
  await studio.press('v');
  await studio.clickWorld(2, 3, 1);
  await studio.until((now) => now.wheel, 'the wheel');
  await studio.press('ControlOrMeta+k');
  await studio.page.keyboard.type('Fix what');
  await studio.page.keyboard.press('Enter');
  d = await studio.until((now) => now.fix, 'the fix');
  expect(d.wheel).toBeNull();
});

test('Enter held down from the palette only shows the fix, and what it added is selected', async ({ studio }) => {
  await studio.open({ project: ARM });
  await studio.press('ControlOrMeta+k');
  await studio.page.keyboard.type('fix what');
  // Down three times without letting go: the second and the third are repeats.
  for (let i = 0; i < 3; i++) await studio.page.keyboard.down('Enter');
  await studio.page.keyboard.up('Enter');
  let d = await studio.until((now) => now.fix, 'the fix');
  expect([d.pieces, d.history.undo]).toEqual([2, 0]);
  await studio.press('Enter');
  d = await studio.until((now) => !now.fix, 'the fix to be made');
  expect(d.pieces).toBe(3);
  expect([d.tool, d.sel]).toEqual(['transform', [d.project.bricks[2].id]]);
});

test('with the Move tool a wheel and a piece in hand make way for a fix as well', async ({ studio }) => {
  await studio.open({ project: FLOATING });
  await studio.press('w');
  const { x, y } = await studio.screen(2, 3, 1),
    wheel = async () => {
      await studio.page.mouse.click(x, y, { button: 'right' });
      return studio.until((d) => d.wheel, 'the wheel');
    };
  await wheel();
  await command(studio, 'fix what');
  let d = await studio.until((now) => now.fix, 'the fix');
  expect([d.wheel, d.carry]).toEqual([null, null]);
  await studio.press('Escape');
  await wheel();
  await studio.press('m');
  await studio.until((now) => now.carry, 'the piece in hand');
  await command(studio, 'fix what');
  d = await studio.until((now) => now.fix, 'the fix');
  expect([d.tool, d.wheel, d.carry]).toEqual(['transform', null, null]);
});

test('Apply pressed twice in a row, and Enter with it, makes one fix and one step', async ({ studio }) => {
  await studio.open({ project: FLOATING });
  await askFix(studio);
  await studio.clickInTurn('fix:apply', 'fix:apply');
  await studio.press('Enter');
  const d = await studio.until((now) => !now.fix, 'the fix to be made');
  expect([d.history.undo, d.pieces, d.project.bricks.map((b) => b.y)]).toEqual([1, 3, [0, 0, 3]]);
});
