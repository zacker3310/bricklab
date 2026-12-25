// The tools the studio offers an assistant through WebMCP. No browser here has document.modelContext, so a stand-in takes
// down the tools as they are registered, and the tests call them as a browser would, without its check of the input.
import { test, expect, COLOR } from './support/studio.js';

const piece = (id, x) => ({ id, part: 'b24', x, y: 0, z: 0, r: 0, color: COLOR.sunflower });
const TWO = { format: 'bricklab', version: 1, name: 'Two', bricks: [piece('a', -8), piece('b', 4)] };

async function open(studio, project) {
  await studio.page.addInitScript(() => {
    window.e2eTools = {};
    Object.defineProperty(document, 'modelContext', {
      value: { registerTool: (tool) => (window.e2eTools[tool.name] = tool) },
    });
  });
  await studio.open({ project });
}
// What a tool answers, or the words it refuses with.
const call = (studio, name, input) =>
  studio.page.evaluate(
    async ([name, input]) => {
      try {
        return await window.e2eTools[name].execute(input);
      } catch (error) {
        return { threw: error.message };
      }
    },
    [name, input],
  );

test('an edit by the assistant is one step of undo, and a dry run changes nothing', async ({ studio }) => {
  await open(studio, TWO);
  const edit = { label: 'Shift', update: [{ id: 'a', patch: { x: -9 } }], remove: ['b'] };
  expect(await call(studio, 'edit_brick_build', { ...edit, dry_run: true })).toEqual({ ok: true, refused: null });
  expect(await studio.bricks()).toEqual(TWO.bricks);
  expect(await call(studio, 'edit_brick_build', edit)).toMatchObject({ ok: true, pieces: 1 });
  expect(await studio.bricks()).toEqual([{ ...TWO.bricks[0], x: -9 }]);
  await studio.press('Control+z');
  expect(await studio.bricks()).toEqual(TWO.bricks);
});

for (const [what, edit, words] of [
  ['a patch that gives a piece the id of another', { update: [{ id: 'a', patch: { id: 'b' } }] }, 'id'],
  ['a patch that puts a piece in a pattern', { update: [{ id: 'a', patch: { x: -9, feature: 'f' } }] }, 'feature'],
  [
    'a new piece that brings an id',
    { add: [{ id: 'a', part: 'b11', color: COLOR.coral, x: 0, y: 0, z: 8, r: 0 }] },
    'id',
  ],
])
  test(`${what} is refused, dry run or not, and nothing changes`, async ({ studio }) => {
    await open(studio, TWO);
    const dry = await call(studio, 'edit_brick_build', { ...edit, dry_run: true });
    expect(dry.ok).toBe(false);
    expect(dry.refused).toContain(`not ${words}`);
    expect(await call(studio, 'edit_brick_build', edit)).toEqual({ threw: dry.refused });
    const d = await studio.diag();
    expect(d.project.bricks).toEqual(TWO.bricks);
    expect(d.history).toEqual({ undo: 0, redo: 0 });
    // What is saved opens again.
    await studio.reload();
    expect(await studio.bricks()).toEqual(TWO.bricks);
  });

test('pieces to place that bring more than a place, a part and a colour are refused', async ({ studio }) => {
  await open(studio, TWO);
  const brick = { part: 'b11', color: COLOR.coral, x: 0, y: 0, z: 8, r: 0 };
  expect((await call(studio, 'add_build_bricks', { bricks: [{ ...brick, id: 'a' }] })).threw).toContain('not id');
  expect(await studio.bricks()).toEqual(TWO.bricks);
  expect(await call(studio, 'add_build_bricks', { bricks: [brick] })).toEqual({ pieces: 3 });
});
