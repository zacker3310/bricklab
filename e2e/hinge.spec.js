// One hinge, on the desktop: placing it, turning it by the buttons, the field, the palette and an assistant's edit, what is
// drawn and picked where it stands, what stops it, and what undoes it.
import { expect } from './support/studio.js';
import {
  test,
  applyForm,
  fillForm,
  formError,
  inline,
  inlineError,
  palette,
  paletteInput,
  textSeen,
} from './support/panels.js';
import { ARM, POST, angleOf, armTop, block, expectPosed, gate } from './support/hinge.js';
import { arrowDrag, clickGround, clickPiece, hold, release } from './support/move.js';
import { call, listenForTools } from './support/tools.js';
import { picture } from './support/visual.js';
import { chooseFile } from './support/files.js';
import { openShelf } from './support/shelf.js';
import { meets } from '../dist/src/pose.js';

const said = (studio, words) => expect.poll(async () => (await textSeen(studio)).join(' ')).toContain(words);
async function command(studio, words) {
  await studio.press('Control+k');
  await paletteInput(studio.page).fill(words);
  await studio.page.keyboard.press('Enter');
  await expect(palette(studio.page)).toHaveCount(0);
  await studio.frames();
}
// Clicks the arm where it is drawn, with the Move tool in hand.
async function pick(studio, angle = 0) {
  await studio.click('tool:transform');
  const { x, y, z } = armTop(angle, 3.5);
  await studio.clickWorld(x, y, z);
  return studio.until((d) => d.sel.join() === 'arm', 'the arm to be selected');
}
async function type(studio, text) {
  await studio.click('field:hinge');
  await inline(studio.page).fill(text);
  await studio.page.keyboard.press('Enter');
  await studio.frames();
}
// How many pixels differ of the build and the inspector.
const unlike = (a, b) => {
  let off = 0;
  for (let y = 130; y < 740; y++)
    for (let x = 270; x < 1370; x++) if (a.at(x, y).some((v, i) => v !== b.at(x, y)[i])) off++;
  return off;
};

test('a post and an arm are placed from the catalog and turned to 30, 90 and 180 degrees', async ({ studio }) => {
  await studio.open({
    project: { ...gate(), bricks: gate().bricks.slice(0, 1) },
    settings: { gravity: true },
  });
  await command(studio, 'hinge parts');
  expect((await studio.diag()).zones.filter((z) => z.id.startsWith('part:')).map((z) => z.id)).toEqual([
    'part:hp11',
    'part:ha14',
  ]);
  await studio.click('part:hp11');
  await studio.clickWorld(0.5, 3, 0.5);
  await studio.click('part:ha14');
  // The side of the post that the arm goes to.
  await studio.clickWorld(1, 4.5, 0.5);
  const placed = await studio.until((d) => d.project.bricks.length === 3, 'both parts to be on the build');
  expect(placed.project.bricks.slice(1)).toMatchObject([
    { part: 'hp11', x: POST.x, y: POST.y, z: POST.z, r: 0 },
    { part: 'ha14', x: ARM.x, y: ARM.y, z: ARM.z, r: 0 },
  ]);
  const { id } = placed.project.bricks[2];
  await studio.click('tool:transform');
  await studio.clickWorld(4.5, 6, 0.5);
  for (const degrees of [30, 90, 180]) {
    await type(studio, `${degrees}`);
    const d = await studio.until((now) => angleOf(now) === degrees * 10, `the hinge to stand at ${degrees}`);
    expectPosed(d, degrees * 10, id);
    expect(d.project.bricks).toEqual(placed.project.bricks);
  }
});

test('a click reaches the arm where it is drawn and not where it was, and undo gives every pixel back', async ({
  studio,
}) => {
  await studio.open({ project: gate() });
  // From above the arm is not in front of the place it had. From the side it is, a little.
  await studio.press('t');
  await studio.settled();
  await pick(studio);
  await studio.page.mouse.move(700, 880);
  await studio.pointerAway();
  await studio.settled();
  const before = await picture(studio);
  for (const angle of [300, 900, 1800]) {
    await type(studio, `${angle / 10}`);
    expectPosed(await studio.until((d) => angleOf(d) === angle, 'the turn'), angle);
    // The handles go with the selection, and a press on one of them is not a click on the build.
    await clickGround(studio, -8.5, 8.5);
    await studio.until((d) => !d.sel.length, 'nothing to be selected');
    const { x, y, z } = armTop(0, 3.5);
    await studio.clickWorld(x, y, z);
    expect((await studio.diag()).sel).toEqual([]);
    await pick(studio, angle);
    await studio.press('Control+z');
    const d = await studio.until((now) => !angleOf(now), 'the hinge to close');
    expect(d.sel).toEqual(['arm']);
    expectPosed(d, 0);
    await studio.page.mouse.move(700, 880);
    await studio.pointerAway();
    await studio.settled();
    // The box round the build, the inspector and its row: everything but the messages, the status line and Redo.
    const now = await picture(studio);
    expect(unlike(before, now)).toBe(0);
  }
});

test('the buttons go by fifteen degrees, a run of them is one step, and Close and undo take it back', async ({
  studio,
}) => {
  await studio.open({ project: gate({ angle: 200 }) });
  await pick(studio, 200);
  const undo = (await studio.diag()).history.undo;
  // Presses within 1.2 seconds are a run. A machine that draws in software takes longer for each, so its clock goes slowly.
  await studio.page.evaluate(() => {
    const real = performance.now.bind(performance),
      from = real();
    performance.now = () => from + (real() - from) / 50;
  });
  for (const angle of [300, 450]) {
    await studio.click('hinge:more');
    expect(angleOf(await studio.diag())).toBe(angle);
  }
  await studio.click('hinge:less');
  let d = await studio.diag();
  expect([angleOf(d), d.history.undo]).toEqual([300, undo + 1]);
  await studio.page.evaluate(() => delete performance.now);
  await studio.press('Control+z');
  expect(angleOf(await studio.diag())).toBe(200);
  await studio.press('Control+Shift+z');
  expect(angleOf(await studio.diag())).toBe(300);
  await command(studio, 'close hinge');
  d = await studio.diag();
  expect(d.project.joints).toBeUndefined();
  expect(d.zones.find((z) => z.id === 'hinge:less').disabled).toBe(true);
  await studio.press('Control+z');
  await studio.autosaved();
  await studio.reload();
  expectPosed(await studio.until((now) => now.posed.length, 'the open hinge to be drawn again'), 300);
});

test('the field says what is wrong with an angle and stays open, and the palette has a form for it', async ({
  studio,
}) => {
  await studio.open({ project: gate() });
  await pick(studio);
  await studio.click('field:hinge');
  for (const [text, wrong] of [
    ['wide', 'Enter an angle in degrees, like 45 or +15'],
    ['12.34', 'Angles go to a tenth of a degree'],
    ['181', 'This hinge turns from 0 to 180 degrees'],
  ]) {
    await inline(studio.page).fill(text);
    await studio.page.keyboard.press('Enter');
    expect(await inlineError(studio.page)).toContain(wrong);
  }
  await inline(studio.page).fill('45.5');
  await studio.page.keyboard.press('Enter');
  expect(angleOf(await studio.until(angleOf, 'the turn'))).toBe(455);
  await command(studio, 'set hinge angle');
  await fillForm(studio.page, { angle: '200' });
  await applyForm(studio.page);
  await expect(formError(studio.page)).toHaveText('This hinge turns from 0 to 180 degrees');
  await fillForm(studio.page, { angle: '+15' });
  await applyForm(studio.page);
  expect(angleOf(await studio.until((d) => angleOf(d) !== 455, 'the second turn'))).toBe(605);
});

test('the field keeps what is typed as the others do: a press elsewhere and Tab apply it, and Esc drops it', async ({
  studio,
}) => {
  const box = inline(studio.page),
    open = async (text) => {
      await studio.click('field:hinge');
      await box.fill(text);
    };
  await studio.open({ project: gate() });
  const before = await pick(studio);
  await open('30');
  // On the build, where a press would let go of the arm.
  await studio.page.mouse.click(500, 700);
  await expect(box).toHaveCount(0);
  let d = await studio.until((now) => angleOf(now) === 300, 'the press to apply it');
  expect(d.sel).toEqual(['arm']);
  await open('45');
  await studio.page.keyboard.press('Escape');
  await expect(box).toHaveCount(0);
  await studio.frames();
  expect(angleOf(await studio.diag())).toBe(300);
  // Tab goes on to X and comes round to the angle again from Z.
  await open('+15');
  await studio.page.keyboard.press('Tab');
  await studio.until((now) => angleOf(now) === 450, 'Tab to apply it');
  await expect(box).toHaveAttribute('aria-label', /^Position/);
  await studio.page.keyboard.press('Shift+Tab');
  await expect(box).toHaveAttribute('aria-label', /^Hinge angle/);
  // An angle that is refused keeps the box open.
  await box.fill('200');
  await studio.page.keyboard.press('Tab');
  expect(await inlineError(studio.page)).toContain('This hinge turns from 0 to 180 degrees');
  await studio.page.keyboard.press('Escape');
  d = await studio.diag();
  expect([angleOf(d), d.history.undo]).toEqual([450, before.history.undo + 2]);
});

test('the field closes, and says so, when an assistant takes the hinge away under it', async ({ studio }) => {
  await listenForTools(studio.page);
  await studio.open({ project: gate() });
  await pick(studio);
  await studio.click('field:hinge');
  await inline(studio.page).fill('30');
  await call(studio, 'edit_brick_build', { remove: ['arm'] });
  const { history } = await studio.diag();
  await studio.page.mouse.click(500, 700);
  await expect(inline(studio.page)).toHaveCount(0);
  await said(studio, 'This hinge is not selected any more');
  expect((await studio.diag()).history).toEqual(history);
});

test('a side of a hinge that is selected with Select has the same controls, and they work', async ({ studio }) => {
  await studio.open({ project: gate() });
  await studio.click('tool:select');
  const { x, y, z } = armTop(0, 3.5);
  const at = await studio.worldPoint(x, y, z);
  await studio.page.keyboard.down('Shift');
  await studio.mouseClick(at.x, at.y);
  await studio.page.keyboard.up('Shift');
  let d = await studio.until((now) => now.sel.join() === 'arm', 'the arm to be selected');
  await studio.click('hinge:more');
  await type(studio, '+30');
  await command(studio, 'turn hinge');
  await fillForm(studio.page, { angle: '90' });
  await applyForm(studio.page);
  d = await studio.until((now) => angleOf(now) === 900, 'the form to turn it');
  expect([d.tool, d.sel]).toEqual(['select', ['arm']]);
});

test('a file whose hinge cannot be is not opened, and the studio says that it is the hinge', async ({ studio }) => {
  await studio.open({ project: gate() });
  const { project } = await studio.diag();
  await chooseFile(studio, {
    name: 'gate.bricklab',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ ...project, version: 9, joints: [{ a: 'post', b: 'none', angle: 300 }] })),
  });
  await said(studio, 'What this file says of a turned hinge cannot be, so it was not opened.');
  expect((await studio.diag()).project).toEqual(project);
});

test('what stands on the arm and is not grouped with it stays behind, and the studio says why', async ({ studio }) => {
  const why = 'Only pieces grouped with the turning part turn with it.';
  await studio.open({ project: gate({ more: [block('load', 3, 6, 0)] }), settings: { gravity: true } });
  await studio.click('tool:transform');
  const { x, y, z } = armTop(0, 1.5);
  await studio.clickWorld(x, y, z);
  await studio.until((d) => d.sel.join() === 'arm', 'the arm to be selected');
  await studio.click('hinge:more');
  await said(studio, `Blocked by Brick 1 × 1. ${why}`);
  await type(studio, '90');
  await said(studio, `1 piece fell. ${why}`);
  await studio.press('Control+z');
  const d = await studio.until((now) => !angleOf(now), 'Undo to take it back');
  expect(d.project.bricks.find((b) => b.id === 'load').y).toBe(6);
  // Without gravity it stays in the air.
  await studio.click('settings');
  await studio.click('gravity');
  await studio.click('close');
  await type(studio, '90');
  await expect.poll(() => textSeen(studio)).toContainEqual(why);
  // The form says it before anything is turned.
  await command(studio, 'turn hinge');
  await expect(studio.page.locator('dialog')).toContainText(why);
});

test('a door with a piece of it hidden turns as one, and the studio says that a hidden piece went along', async ({
  studio,
}) => {
  const doc = gate({ more: [block('load', 3, 6, 0)] });
  doc.assemblies = [{ id: 'leaf', name: 'Leaf' }];
  doc.bricks = doc.bricks.map((b) => (['arm', 'load'].includes(b.id) ? { ...b, assembly: 'leaf' } : b));
  await studio.open({ project: doc });
  await studio.press('g');
  await studio.click('tree:fold:leaf');
  await studio.click('tree:eye:piece:load');
  await studio.press('g');
  await studio.click('tool:transform');
  const { x, y, z } = armTop(0, 1.5);
  await studio.clickWorld(x, y, z);
  await studio.until((d) => d.sel.join() === 'arm', 'the arm to be selected');
  await type(studio, '90');
  await said(studio, '1 hidden piece went along.');
  expect(angleOf(await studio.diag())).toBe(900);
});

test('Tab reaches the row and Enter works it', async ({ studio }) => {
  await studio.open({ project: gate() });
  await pick(studio);
  await studio.page.evaluate(() => document.querySelector('#hud').focus());
  for (let i = 0; i < 120 && (await studio.diag()).focus !== 'hinge:more'; i++) await studio.press('Tab');
  expect((await studio.diag()).focus).toBe('hinge:more');
  await studio.press('Enter');
  await studio.press('Enter');
  expect(angleOf(await studio.diag())).toBe(300);
});

test('a brick in the swing refuses the angles at which the two meet, and nothing changes', async ({ studio }) => {
  test.slow();
  const stop = block('stop', 3, 3, -3),
    under = block('under', 3, 0, -3);
  await studio.open({ project: gate({ more: [under, stop] }) });
  await pick(studio);
  const { project: before } = await studio.diag(),
    arm = { x: 20, z: 0, x2: 100, z2: 20 },
    brick = { x: 60, z: -60, x2: 80, z2: -40 };
  let refused = 0;
  // Round both ends of what the brick takes, to the tenth, and coarsely over the rest.
  const angles = [150, 300, 330, 335, 336, 337, 338, 339, 450, 600, 720, 722, 723, 724, 725, 730, 900, 1350, 1800];
  for (const angle of angles) {
    const hits = meets(arm, brick, 20, 0, angle),
      { history } = await studio.diag();
    await studio.click('field:hinge');
    await inline(studio.page).fill(`${angle / 10}`);
    await studio.page.keyboard.press('Enter');
    await studio.frames();
    if (hits) {
      refused++;
      expect(await inlineError(studio.page), `${angle}`).toContain('Blocked by Brick 1 × 1.');
      await studio.page.keyboard.press('Escape');
      const d = await studio.diag();
      expect([d.project, d.history], `${angle}`).toEqual([before, history]);
    } else {
      expect(angleOf(await studio.diag()), `${angle}`).toBe(angle);
      await studio.press('Control+z');
      expect((await studio.diag()).project).toEqual(before);
    }
  }
  expect(refused).toBeGreaterThan(4);
  expect(refused).toBeLessThan(angles.length - 4);
});

test('while a turned pair is dragged it is drawn where it will be when it is let go', async ({ studio }) => {
  await studio.open({ project: gate({ angle: 900 }) });
  await studio.click('tool:transform');
  await studio.press('Control+a');
  const [from, to] = await arrowDrag(studio, 'x', 3);
  await hold(studio, [from, to]);
  const during = await studio.diag();
  expect(during.project.bricks.map((b) => b.x)).toEqual([0, 0, 1]);
  await release(studio);
  const after = await studio.until((d) => d.project.bricks[0].x === 3, 'the build to be let go');
  expect(during.posed).toHaveLength(1);
  for (const key of ['x', 'z', 'turn']) expect(during.posed[0][key]).toBeCloseTo(after.posed[0][key], 5);
  expect(after.posed[0].x).toBeCloseTo(1.5 + 3, 5);
  expect(angleOf(after)).toBe(900);
});

test('without a hinge in hand the commands say what to select', async ({ studio }) => {
  await studio.open({ project: gate() });
  await studio.click('tool:transform');
  await clickPiece(studio, POST);
  const before = await studio.diag();
  await studio.press('Escape');
  await command(studio, 'set hinge angle');
  await said(studio, 'Select');
  expect((await studio.diag()).project).toEqual(before.project);
});

test('a group that a turned hinge needs, and gravity that would pull it down, say why they stay', async ({
  studio,
}) => {
  const leaf = { ...gate({ angle: 900 }), assemblies: [{ id: 'leaf', name: 'Leaf' }] };
  leaf.bricks[2] = { ...leaf.bricks[2], assembly: 'leaf' };
  leaf.bricks.push({ ...block('load', 2, 6, 0), assembly: 'leaf' });
  await studio.open({ project: leaf });
  await studio.click('tool:transform');
  const { x, y, z } = armTop(900, 3.5);
  await studio.clickWorld(x, y, z);
  const before = await studio.until((d) => d.sel.length === 2, 'the group to be selected');
  await studio.click('xf:ungroup');
  await said(studio, 'This would pull a turned hinge apart. Set the hinge to 0 first.');
  const d = await studio.diag();
  expect([d.project, d.history]).toEqual([before.project, before.history]);
  expect((await textSeen(studio)).join(' ')).not.toContain('Leaf ungrouped');
});

test('gravity that cannot come on over an open hinge says so and stays off', async ({ studio }) => {
  const floating = gate({ angle: 900 });
  await studio.open({
    project: { ...floating, bricks: floating.bricks.slice(1) },
    settings: { gravity: false },
  });
  const before = await studio.diag();
  await command(studio, 'workshop settings');
  await studio.click('gravity');
  await said(studio, 'to turn gravity on');
  expect((await studio.diag()).project).toEqual(before.project);
});

test('an assistant turns a hinge, tries it first, and is told of what is in the way', async ({ studio }) => {
  await listenForTools(studio.page);
  await studio.open({ project: gate({ more: [block('under', 3, 0, -3), block('stop', 3, 3, -3)] }) });
  const edit = (joints, dry_run) => call(studio, 'edit_brick_build', { joints, dry_run }),
    turn = (angle) => [{ a: 'post', b: 'arm', angle }],
    before = await studio.diag();
  expect((await call(studio, 'inspect_brick_build', {})).joints).toBeUndefined();
  expect(await edit(turn(100.5), true)).toMatchObject({ ok: true, refused: null });
  expect((await studio.diag()).project).toEqual(before.project);
  expect(await edit(turn(100.5))).toMatchObject({ ok: true });
  let d = await studio.diag();
  expect([angleOf(d), d.history.undo]).toEqual([1005, before.history.undo + 1]);
  expect((await call(studio, 'inspect_brick_build', {})).joints).toEqual(turn(100.5));
  for (const [joints, words] of [
    [turn(45), 'Blocked by Brick 1 × 1.'],
    [turn(45.25), 'An angle is a number of degrees with at most one decimal'],
    [turn(200), 'This hinge turns from 0 to 180 degrees'],
    [[{ a: 'arm', b: 'post', angle: 20 }], 'This hinge turns its other side. Set it to 0 first.'],
    [[{ a: 'base', b: 'arm', angle: 20 }], 'These two pieces are not a hinge'],
    [[{ a: 'base', b: 'arm', angle: 0 }], 'These two pieces are not a hinge'],
    [[...turn(20), ...turn(30)], 'Name a hinge once'],
    [[{ ...turn(20)[0], speed: 3 }], 'speed'],
    [[], 'Supply joints as a list'],
  ]) {
    expect(await edit(joints, true)).toMatchObject({ ok: false, refused: expect.stringContaining(words) });
    expect(await edit(joints)).toEqual({ threw: expect.stringContaining(words) });
    expect((await studio.diag()).project).toEqual(d.project);
  }
  expect(await edit(turn(0))).toMatchObject({ ok: true });
  d = await studio.diag();
  expect(d.project).toEqual(before.project);
});

test('an assistant is told that a piece cannot leave the turned side, tried or for real, and may once it is closed', async ({
  studio,
}) => {
  await listenForTools(studio.page);
  await studio.open({
    project: {
      ...gate({ angle: 900, more: [{ ...block('t1', 3, 6, 0), assembly: 'leaf' }] }),
      assemblies: [{ id: 'leaf', name: 'Leaf' }],
      bricks: gate({ more: [block('t1', 3, 6, 0)] }).bricks.map((b) =>
        ['arm', 't1'].includes(b.id) ? { ...b, assembly: 'leaf' } : b,
      ),
    },
  });
  const before = await studio.diag(),
    out = { regroup: [{ pieces: ['t1'], to: null }] },
    why = 'This would pull a turned hinge apart. Set the hinge to 0 first.';
  expect(angleOf(before)).toBe(900);
  expect(await call(studio, 'edit_brick_build', { ...out, dry_run: true })).toEqual({ ok: false, refused: why });
  expect(await call(studio, 'edit_brick_build', out)).toEqual({ threw: expect.stringContaining(why) });
  let d = await studio.diag();
  expect([d.project, d.history.undo]).toEqual([before.project, before.history.undo]);
  const name = { rename: [{ id: 'leaf', name: 'Door' }] };
  expect(await call(studio, 'edit_brick_build', { ...name, dry_run: true })).toEqual({ ok: true, refused: null });
  expect(await call(studio, 'edit_brick_build', name)).toMatchObject({ ok: true });
  d = await studio.diag();
  expect([d.project.assemblies[0].name, d.history.undo]).toEqual(['Door', before.history.undo + 1]);
  await call(studio, 'edit_brick_build', { joints: [{ a: 'post', b: 'arm', angle: 0 }] });
  expect(await call(studio, 'edit_brick_build', { ...out, dry_run: true })).toEqual({ ok: true, refused: null });
  expect(await call(studio, 'edit_brick_build', out)).toMatchObject({ ok: true });
  d = await studio.diag();
  expect(d.project.bricks.find((b) => b.id === 't1').assembly).toBeUndefined();
});

test('an assistant copies a turned door as a closed one with its group, and not in the edit that turns it', async ({
  studio,
}) => {
  const doc = gate({ angle: 900, more: [block('t1', 3, 6, 0)] });
  doc.assemblies = [{ id: 'leaf', name: 'Leaf' }];
  doc.bricks = doc.bricks.map((b) => (['arm', 't1'].includes(b.id) ? { ...b, assembly: 'leaf' } : b));
  await listenForTools(studio.page);
  await studio.open({ project: doc });
  const before = await studio.diag(),
    copy = { ids: ['base', 'post', 'arm', 't1'], z: 6 },
    joints = [{ a: 'post', b: 'arm', angle: 45 }],
    why = 'Copying is an edit of its own. Supply joints in another.';
  expect(await call(studio, 'edit_brick_build', { copy, joints, dry_run: true })).toEqual({ ok: false, refused: why });
  expect(await call(studio, 'edit_brick_build', { copy, joints })).toEqual({ threw: expect.stringContaining(why) });
  expect((await studio.diag()).project).toEqual(before.project);
  expect(await call(studio, 'edit_brick_build', { copy, dry_run: true })).toEqual({ ok: true, refused: null });
  const { added, groups } = await call(studio, 'edit_brick_build', { copy });
  const { project } = await studio.diag();
  expect(project.joints).toEqual(before.project.joints);
  expect(project.assemblies.map((g) => g.name)).toEqual(['Leaf', 'Leaf 2']);
  expect(project.bricks.filter((b) => b.assembly === groups[0]).map((b) => b.id)).toEqual(added.slice(2));
});

test('the card in My Builds gets another picture when the hinge is turned', async ({ studio }) => {
  await studio.open({ project: gate() });
  await pick(studio);
  const shelf = async (count) => {
    await openShelf(studio);
    await studio.until((d) => d.pictures.stored >= count, `${count} pictures to be stored`);
    await studio.click('close');
    await studio.until((d) => d.modal === null, 'My Builds to close');
  };
  await shelf(1);
  await type(studio, '90');
  await shelf(2);
  await type(studio, '100');
  await shelf(3);
});

test('with symmetry on the hinge in hand turns alone and says so', async ({ studio }) => {
  await studio.open({ project: gate() });
  await pick(studio);
  await command(studio, 'symmetry across x');
  expect((await studio.diag()).symmetry).not.toBeNull();
  await pick(studio);
  await studio.click('hinge:more');
  expect(angleOf(await studio.diag())).toBe(150);
  await said(studio, 'Symmetry does not turn its mirror image.');
});

test('taking away what holds an open hinge is refused in words, and the build tool says why nothing goes on it', async ({
  studio,
}) => {
  await studio.open({ project: gate({ angle: 900 }), settings: { gravity: true } });
  const { x, y, z } = armTop(900, 2.5);
  await studio.hoverWorld(x, y, z);
  await studio.until((d) => d.snapWhy === 'Set the hinge to 0 to build on this piece.', 'the reason in the hint');
  const { project } = await studio.diag();
  await studio.clickWorld(x, y, z);
  expect((await studio.diag()).project).toEqual(project);
  await studio.click('tool:transform');
  await studio.clickWorld(0, 1.5, 0.5);
  expect((await studio.diag()).sel).toEqual(['base']);
  await studio.press('Delete');
  await said(studio, 'Not all of the turned hinge would be held. Set the hinge to 0 first.');
  expect((await studio.diag()).project).toEqual(project);
});

test('a build whose open hinge nothing holds is opened with the hinge closed, and the studio says so', async ({
  studio,
}) => {
  const words = 'The hinge was closed, because nothing held its turning side.',
    // The leg is under the arm while the hinge is closed, and under nothing once it is open.
    loose = gate({ angle: 900 });
  loose.bricks[0] = block('leg', 1, 0, 0);
  await studio.open({ project: loose, settings: { gravity: true } });
  await said(studio, words);
  expect(angleOf(await studio.diag())).toBe(0);
  await studio.press('Control+z');
  await chooseFile(studio, {
    name: 'gate.bricklab',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(loose)),
  });
  await said(studio, `Project opened: 3 pieces. ${words}`);
});
