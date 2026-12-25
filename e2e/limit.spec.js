// The studio with a build as large as a build may be: it opens, is saved and comes back, goes out as a file and in
// again, is taken a piece further and back, and shows and prints its steps. And one piece more is refused.
import { test, expect, says, download, chooseFile, fillDeviceStorage } from './support/files.js';
import { shape, COLOR } from './support/studio.js';
import { printedPages } from './support/panels.js';

const LIMIT = 4000;
const COLOURS = [COLOR.stone, COLOR.sunflower, COLOR.coral];
// Plates of one by two, 512 to a layer, each layer in one colour and layer on layer. The rows nearest the camera stay
// bare from the second layer up, and the plates that are missing there go on top at the back.
const build = (count) => {
  const bricks = [];
  for (let y = 0; bricks.length < count; y++)
    for (let z = -16; z < 8 && bricks.length < count; z++)
      for (let x = -16; x < 16 && bricks.length < count; x += 2)
        bricks.push({ id: `piece-${bricks.length}`, part: 'p12', x, y, z, r: 0, color: COLOURS[y % 3] });
  return { format: 'bricklab', version: 1, name: 'Full build', bricks };
};
const json = (file) => JSON.parse(file.bytes.toString('utf8'));
const REACHED = 'The 4,000-piece limit is reached';

// Software drawing takes seconds for a frame of so many pieces.
test.describe.configure({ timeout: 240_000 });

for (const gravity of [false, true])
  test(`a full build opens, takes its last piece, is saved, comes back, goes out and in, gravity ${gravity ? 'on' : 'off'}`, async ({
    studio,
  }) => {
    const data = build(LIMIT - 1);
    await studio.open({ project: data, settings: { gravity } });
    expect((await studio.diag()).project).toEqual(data);

    await studio.clickWorld(8, 0, 12);
    const full = await studio.until((d) => d.pieces === LIMIT, 'the last piece to go in');
    expect(full.project.bricks.slice(0, -1)).toEqual(data.bricks);
    expect(shape(full.project.bricks.at(-1)).part).toBe('b24');
    // One more is refused, and is no step of undo.
    await studio.clickWorld(-8, 0, 12);
    await says(studio, REACHED);
    expect((await studio.diag()).history).toEqual(full.history);

    await studio.autosaved();
    expect(await studio.saved()).toEqual(full.project);
    await studio.reload();
    expect((await studio.diag()).project).toEqual(full.project);

    const file = await download(studio, () => studio.press('ControlOrMeta+s'));
    expect(json(file)).toEqual(full.project);
    // An edit, then the file over it, then back by two steps of undo.
    await studio.click('tool:transform');
    await studio.press('Control+a');
    await studio.until((d) => d.sel.length === LIMIT, 'every piece to be selected');
    await studio.press('Delete');
    await studio.until((d) => d.pieces === 0, 'the plate to be empty');
    await chooseFile(studio, { name: file.name, mimeType: 'application/json', buffer: file.bytes });
    expect((await studio.until((d) => d.pieces === LIMIT, 'the file to open')).project).toEqual(full.project);
    await studio.press('Control+z');
    await studio.until((d) => d.pieces === 0, 'undo to take the file back');
    await studio.press('Control+z');
    expect((await studio.until((d) => d.pieces === LIMIT, 'undo to bring all back')).project).toEqual(full.project);
  });

test('a full build shows its first steps and prints them', async ({ studio, page }) => {
  await page.addInitScript(() => (window.print = () => {}));
  await studio.open({ project: build(LIMIT) });
  await studio.click('steps:open');
  const { steps } = await studio.until((d) => d.steps, 'Steps to open');
  expect(steps).toEqual({ i: 0, n: LIMIT / 8 });
  await studio.click('steps:next');
  await studio.click('steps:next');
  // Every page is a drawing of the build, and software drawing would take an hour over all of them.
  await page.evaluate(async () => {
    const { state } = await import('./src/studio/stage.js');
    state.steps.list = state.steps.list.slice(0, 3);
  });
  await studio.click('steps:print');
  const pages = await printedPages(page);
  expect(pages).toHaveLength(4);
  expect(pages[0]).toMatchObject({ heading: 'Full build', summary: '4000 pieces in 3 steps' });
  for (const [i, sheet] of pages.slice(1).entries()) {
    expect(sheet.heading).toMatch(new RegExp(`^Step ${i + 1} of `));
    expect(sheet.pictures).toHaveLength(1);
    expect(sheet.pictures[0].width).toBeGreaterThan(100);
  }
  expect(new Set(pages.slice(1).map((sheet) => sheet.pictures[0].digest)).size).toBe(3);
});

test('the assistant may ask for as many changes as a build has pieces, and not for a piece more than it holds', async ({
  studio,
  page,
}) => {
  await page.addInitScript(() => {
    window.e2eTools = {};
    Object.defineProperty(document, 'modelContext', {
      value: { registerTool: (tool) => (window.e2eTools[tool.name] = tool) },
    });
  });
  const data = build(LIMIT);
  await studio.open({ project: data });
  const said = await page.evaluate(async () => {
    const tool = window.e2eTools.edit_brick_build,
      { update, remove } = tool.inputSchema.properties,
      piece = { part: 'p11', x: 0, y: 60, z: 0, r: 0, color: '#f4c747' },
      out = { most: [update.maxItems, remove.maxItems] };
    out.dry = await tool.execute({ dry_run: true, add: [piece] });
    try {
      await tool.execute({ add: [piece] });
    } catch (error) {
      out.threw = error.message;
    }
    return out;
  });
  expect(said).toEqual({ most: [LIMIT, LIMIT], dry: { ok: false, refused: REACHED }, threw: REACHED });
  expect((await studio.diag()).project).toEqual(data);
});

test('a full build that no longer fits on the device says so, and the copy from before stays', async ({
  studio,
  page,
}) => {
  const data = build(LIMIT - 1);
  await fillDeviceStorage(page, { holding: data });
  await studio.open();
  expect((await studio.diag()).project).toEqual(data);
  await studio.clickWorld(8, 0, 12);
  await studio.until((d) => d.pieces === LIMIT, 'the last piece to go in');
  // The message about it is gone in a few seconds, which can be less than software drawing takes for one frame of this
  // build. This line stays.
  await says(studio, 'Save failed. Export your work.');
  expect(await studio.saved()).toEqual(data);
  const file = await download(studio, () => studio.press('ControlOrMeta+s'));
  expect(json(file).bricks).toHaveLength(LIMIT);
});

test('a message is up for its time from when it is first seen, however long the machine took to draw it', async ({
  studio,
  page,
}) => {
  await studio.open();
  const waited = await page.evaluate(async () => {
    const { toast } = await import('./src/studio/feedback.js'),
      start = performance.now();
    toast('Said on a slow machine');
    // Nothing is drawn while a page is this busy.
    while (performance.now() - start < 3600);
    return performance.now() - start;
  });
  expect(waited).toBeGreaterThan(3500);
  await says(studio, 'Said on a slow machine');
  expect((await studio.diag()).toast).toBe('Said on a slow machine');
  await studio.until((d) => d.toast === null, 'the message to go');
});
