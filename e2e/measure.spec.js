// Measure (M): click two pieces and the studio reports what lies between them. Measuring only looks; it never edits.
import { test, expect, COLOR } from './support/studio.js';
import { piece, build, clickPiece, clickGround, recordWords, words } from './support/move.js';

const a = piece('a', 'b24', 0, 0, 0, COLOR.sunflower);
const b = piece('b', 'b22', 7, 0, 0, COLOR.coral);
const c = piece('c', 'p22', -6, 0, 6, COLOR.ocean);

// Opens the studio on a seeded build and takes the Measure tool.
async function openWithMeasure(studio, bricks) {
  await studio.open({ project: build(bricks) });
  await studio.press('m');
  await studio.until((d) => d.tool === 'measure', 'the Measure tool to be in hand');
}

// The pieces being measured, in the order they were picked.
const measured = async (studio) => (await studio.diag()).measure;

test('M takes the Measure tool, and clicking two pieces measures them in the order they were clicked', async ({
  studio,
}) => {
  await studio.open({ project: build([a, b, c]) });
  const start = await studio.diag();
  expect(start.tool).toBe('build');
  expect(start.measure).toEqual([]);
  await studio.press('m');
  await studio.until((d) => d.tool === 'measure', 'the Measure tool to be in hand');

  await clickPiece(studio, a);
  await expect.poll(() => measured(studio)).toEqual(['a']);
  await clickPiece(studio, b);
  await expect.poll(() => measured(studio)).toEqual(['a', 'b']);

  // Measuring is looking, not editing: nothing was placed, moved or selected for the Move tool.
  const after = await studio.diag();
  expect(after.project).toEqual(start.project);
  expect(after.history).toEqual({ undo: 0, redo: 0 });
  expect(after.revision).toBe(start.revision);
  expect(after.sel).toEqual([]);
});

test('the Measure button in the toolbar takes the Measure tool too', async ({ studio }) => {
  await studio.open({ project: build([a, b, c]) });
  await studio.click('tool:measure');
  await studio.until((d) => d.tool === 'measure', 'the Measure tool to be in hand');
  await clickPiece(studio, c);
  await clickPiece(studio, a);
  await expect.poll(() => measured(studio)).toEqual(['c', 'a']);
});

test('Esc clears the measurement and keeps the Measure tool in hand', async ({ studio }) => {
  await openWithMeasure(studio, [a, b, c]);
  await clickPiece(studio, a);
  await clickPiece(studio, b);
  await expect.poll(() => measured(studio)).toEqual(['a', 'b']);
  await studio.press('Escape');
  await expect.poll(() => measured(studio)).toEqual([]);
  expect((await studio.diag()).tool).toBe('measure');

  // A measurement that is only half picked clears the same way, and the next click starts afresh.
  await clickPiece(studio, c);
  await expect.poll(() => measured(studio)).toEqual(['c']);
  await studio.press('Escape');
  await expect.poll(() => measured(studio)).toEqual([]);
  expect((await studio.diag()).tool).toBe('measure');
  await clickPiece(studio, b);
  await clickPiece(studio, a);
  await expect.poll(() => measured(studio)).toEqual(['b', 'a']);
});

test('a second click on the same piece keeps waiting for another one', async ({ studio }) => {
  await openWithMeasure(studio, [a, b, c]);
  await clickPiece(studio, a);
  await clickPiece(studio, a);
  expect(await measured(studio)).toEqual(['a']);
  await clickPiece(studio, b);
  await expect.poll(() => measured(studio)).toEqual(['a', 'b']);
  // With two pieces measured, a click on one of them starts a new measurement as any piece does.
  await clickPiece(studio, b);
  await expect.poll(() => measured(studio)).toEqual(['b']);
});

test('a third click starts a new measurement from that piece', async ({ studio }) => {
  await openWithMeasure(studio, [a, b, c]);
  await clickPiece(studio, a);
  await clickPiece(studio, b);
  await expect.poll(() => measured(studio)).toEqual(['a', 'b']);
  await clickPiece(studio, c);
  await expect.poll(() => measured(studio)).toEqual(['c']);
  await clickPiece(studio, a);
  await expect.poll(() => measured(studio)).toEqual(['c', 'a']);
});

test('a click on open ground leaves the measurement as it is, and places nothing', async ({ studio }) => {
  await openWithMeasure(studio, [a, b, c]);
  const start = await studio.diag();
  await clickPiece(studio, a);
  await expect.poll(() => measured(studio)).toEqual(['a']);
  await clickGround(studio, 10, 8);
  // The click on the plate has been dealt with by the time the next one lands, so `a` is still the first piece.
  await clickPiece(studio, b);
  await expect.poll(() => measured(studio)).toEqual(['a', 'b']);
  await clickGround(studio, 10, 8);
  await studio.frames();
  const after = await studio.diag();
  expect(after.measure).toEqual(['a', 'b']);
  expect(after.project).toEqual(start.project);
  expect(after.history).toEqual({ undo: 0, redo: 0 });
});

test('taking another tool drops the measurement', async ({ studio }) => {
  await openWithMeasure(studio, [a, b, c]);
  await clickPiece(studio, a);
  await clickPiece(studio, b);
  await expect.poll(() => measured(studio)).toEqual(['a', 'b']);

  await studio.press('w');
  const moving = await studio.until((d) => d.tool === 'transform', 'the Move tool to be in hand');
  expect(moving.measure).toEqual([]);
  // The measured pieces did not turn into a Move selection.
  expect(moving.sel).toEqual([]);
  await studio.press('m');
  const back = await studio.until((d) => d.tool === 'measure', 'the Measure tool to be in hand');
  expect(back.measure).toEqual([]);
});

test('a measured piece that is undone away drops out of the measurement', async ({ studio }) => {
  await studio.open({ project: build([a, c]) });
  // Make a piece that Undo can take away again: a copy of `a`, which lands right beside it.
  await studio.press('w');
  await clickPiece(studio, a);
  await studio.press('ControlOrMeta+d');
  const copied = await studio.until((d) => d.pieces === 3, 'the copy to appear');
  const copy = copied.project.bricks.find((brick) => !['a', 'c'].includes(brick.id));
  expect([copy.x, copy.y, copy.z]).toEqual([4, 0, 0]);

  await studio.press('m');
  await studio.until((d) => d.tool === 'measure', 'the Measure tool to be in hand');
  await clickPiece(studio, a);
  await clickPiece(studio, copy);
  await expect.poll(() => measured(studio)).toEqual(['a', copy.id]);

  await studio.press('ControlOrMeta+z');
  const undone = await studio.until((d) => d.pieces === 2, 'undo to take the copy away');
  expect(undone.measure).toEqual(['a']);
  // The measurement carries on from the piece that is left.
  await clickPiece(studio, c);
  await expect.poll(() => measured(studio)).toEqual(['a', 'c']);
});

// ---- What the panel says ----
// The Measure panel is drawn rather than laid out in HTML, and diagnostics does not carry its text, so these tests note
// what the studio paints (recordWords in support/move.js).

const says = (studio, text) => expect.poll(() => words(studio), `the studio to say "${text}"`).toContain(text);

test('Measure shows the clear gap, the gap along each axis and the distance between centres', async ({ studio }) => {
  // A plate on a pillar two bricks tall. From `a` it is further along x, higher, and nearer along z, so the gaps run
  // both ways.
  const pillar = [piece('k1', 'b22', 7, 0, -6, COLOR.stone), piece('k2', 'b22', 7, 3, -6, COLOR.stone)];
  const top = piece('t', 'p22', 7, 6, -6, COLOR.coral);
  await recordWords(studio);
  await openWithMeasure(studio, [a, ...pillar, top]);
  await clickPiece(studio, a);
  await expect.poll(() => measured(studio)).toEqual(['a']);
  // One piece is not a measurement yet.
  // The heading says what the tool button always says, so the gap is what tells the panel is up.
  expect((await words(studio)).filter((text) => text.startsWith('Clear Gap'))).toEqual([]);

  await clickPiece(studio, top);
  // 3 studs, 3 plates and 4 studs of clear air are 24, 9.6 and 32 mm, which is 41.1 mm in a straight line.
  await says(studio, 'X 3 studs · Y 3 plates · Z 4 studs');
  await says(studio, 'Clear Gap 41.1 mm');
  // Centre to centre they are 6 studs, 5 plates and 6 studs apart: 48, 16 and 48 mm.
  await says(studio, 'Centres 69.7 mm apart');
});

test('Measure says when two pieces touch', async ({ studio }) => {
  const beside = piece('n', 'b12', 4, 0, 0, COLOR.coral);
  await recordWords(studio);
  await openWithMeasure(studio, [a, beside]);
  await clickPiece(studio, a);
  await clickPiece(studio, beside);
  await says(studio, 'Clear Gap 0 mm');
  await says(studio, 'X 0 studs · Y 0 plates · Z 0 studs');
  await says(studio, 'Touching or overlapping in every axis');
  // Touching pieces get that line in place of a distance between centres.
  expect((await words(studio)).filter((text) => text.startsWith('Centres'))).toEqual([]);
});
