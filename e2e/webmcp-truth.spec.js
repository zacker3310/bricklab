// The assistant's tools say the truth: what they cannot do is refused in words, and nothing they were told is ignored.
import { test, expect, COLOR } from './support/studio.js';
import { call, listenForTools } from './support/tools.js';

const piece = (id, x, more = {}) => ({ id, part: 'b22', x, y: 0, z: 0, r: 0, color: COLOR.coral, ...more }),
  brick = { part: 'b22', x: 8, y: 0, z: 0, r: 0, color: COLOR.coral },
  DOC = {
    format: 'bricklab',
    version: 2,
    name: 'Truth',
    bricks: [piece('a', -8, { assembly: 'wing' }), piece('b', -4, { assembly: 'wing' }), piece('c', 0)],
    assemblies: [{ id: 'wing', name: 'Wing' }],
    parameters: [{ name: 'gap', expr: '2' }],
  };
async function open(studio) {
  await listenForTools(studio.page);
  await studio.open({ project: DOC });
}
async function untouched(studio, act) {
  const before = await studio.diag(),
    answer = await act(),
    after = await studio.diag();
  expect([after.project, after.history, after.revision]).toEqual([before.project, before.history, before.revision]);
  return answer;
}
// Refused for real and in a dry run, in the same words.
async function refused(studio, tool, input, words) {
  const { threw } = await untouched(studio, () => call(studio, tool, input));
  expect(threw, JSON.stringify(input)).toContain(words);
  const dry = await untouched(studio, () => call(studio, tool, { ...input, dry_run: true }));
  expect(dry, JSON.stringify(input)).toEqual({ ok: false, refused: threw });
}

test('an edit of the build that names what is not there, or in the wrong shape, is refused in words', async ({
  studio,
}) => {
  await open(studio);
  const patch = { x: 4 };
  for (const [input, words] of [
    [{ update: [{ id: 'c', x: 99 }] }, 'Supply id and patch in update, not x'],
    [{ update: [{ id: 'nobody', patch }] }, 'There is no piece nobody'],
    [{ update: [{ id: 'c' }] }, 'Supply patch in update as the fields to change'],
    [{ update: [{ id: 'c', patch: 'x' }] }, 'Supply patch in update as the fields to change'],
    [{ update: [{ patch }] }, 'Supply the id of a piece in update as text'],
    [{ update: [null] }, 'Supply update as a list of {id, patch}'],
    [{ update: 'c' }, 'Supply update as a list of {id, patch}'],
    [{ update: { id: 'c', patch } }, 'Supply update as a list of {id, patch}'],
    [
      {
        update: [
          { id: 'c', patch },
          { id: 'c', patch: { y: 3 } },
        ],
      },
      'The piece c is in update twice',
    ],
    [{ remove: 'c' }, 'Supply remove as a list of the ids of pieces'],
    [{ remove: [null] }, 'Supply remove as a list of the ids of pieces'],
    [{ remove: ['c', 'nobody'] }, 'There is no piece nobody'],
    [{ add: 'b22' }, 'Supply add as a list of pieces'],
    [{ add: [null] }, 'Supply add as a list of pieces'],
    [{ add: [brick, 'b22'] }, 'Supply add as a list of pieces'],
    [{ remove: ['nobody'], mirror: { axis: 'x', at: 0 } }, 'There is no piece nobody'],
    [{ rename: [null] }, 'Supply rename and regroup as lists'],
    [{ patterns: [null] }, 'Supply patterns as a list'],
    [{ what: 1 }, 'not what'],
  ])
    await refused(studio, 'edit_brick_build', input, words);
  for (const bricks of [[null], 'b22', [brick, 7]]) await refused(studio, 'add_build_bricks', { bricks }, 'Supply');
  // What was taken before still is.
  expect(await call(studio, 'edit_brick_build', { add: null, update: [{ id: 'c', patch }], remove: [] })).toMatchObject(
    {
      ok: true,
    },
  );
  expect((await studio.bricks()).find((b) => b.id === 'c').x).toBe(4);
});

test('a dry run is refused where a tool has none, and parameters are judged before they are taken', async ({
  studio,
}) => {
  await open(studio);
  const { sawDryRun, tools } = await studio.page.evaluate(() => ({
    tools: Object.keys(window.e2eTools),
    sawDryRun: Object.values(window.e2eTools)
      .filter((t) => 'dry_run' in t.inputSchema.properties)
      .map((t) => t.name),
  }));
  expect(tools.length).toBeGreaterThan(10);
  for (const tool of tools.filter((name) => !sawDryRun.includes(name))) {
    const input = {
      set_brick_parameters: { parameters: [{ name: 'gap', expr: '9' }] },
      export_brick_build: { format: 'ldraw' },
    }[tool];
    const answer = await untouched(studio, () => call(studio, tool, { ...input, dry_run: true }));
    expect(Object.keys(answer), tool).toHaveLength(1);
    expect(answer.threw ?? answer.refused, tool).toMatch(/dry_run|takes no input/);
  }
  const wrong = async (input, words) =>
    expect((await untouched(studio, () => call(studio, 'set_brick_parameters', input))).threw).toContain(words);
  await wrong({}, 'Supply parameters as a list of {name, expr, unit}');
  await wrong({ parameters: 'gap' }, 'Supply parameters as a list of {name, expr, unit}');
  await wrong({ parameters: [null] }, 'Supply parameters as a list of {name, expr, unit}');
  await wrong({ parameters: [{ name: 'gap', expr: '2', value: 2 }] }, 'not value');
  await wrong({ parameters: [{ name: 'gap' }] }, 'Supply expr');
  await wrong({ parameters: [{ expr: '2' }] }, 'Supply name');
  expect(await call(studio, 'set_brick_parameters', { parameters: [{ name: 'gap', expr: '9' }] })).toMatchObject({
    values: { gap: 9 },
  });
});

test('no tool lets out an error of JavaScript, whatever it is given', async ({ studio }) => {
  await open(studio);
  const odd = [null, 5, 'x', [], [null], {}, { id: null }];
  const tools = await studio.page.evaluate(() =>
    Object.values(window.e2eTools).map((t) => [t.name, Object.keys(t.inputSchema.properties)]),
  );
  for (const [tool, fields] of tools) {
    const inputs = [
      ...odd,
      undefined,
      ...fields.flatMap((field) => odd.map((value) => ({ [field]: value }))),
      ...(tool === 'edit_brick_steps'
        ? ['move', 'split', 'sub', 'note', 'view', 'replace'].flatMap((op) =>
            fields.flatMap((field) => odd.map((value) => ({ op, dry_run: true, [field]: value }))),
          )
        : []),
    ].filter((input) => !(tool === 'edit_brick_library' && input?.action));
    const said = await studio.page.evaluate(
      async ([tool, inputs]) => {
        const out = [];
        for (const input of inputs) {
          let words = null;
          try {
            words = (await window.e2eTools[tool].execute(input))?.refused;
          } catch (error) {
            words = `${error.constructor === Error ? '' : 'RAW '}${error.message}`;
          }
          if (words) out.push([JSON.stringify(input), words]);
        }
        return out;
      },
      [tool, inputs],
    );
    expect(
      said.filter(([, words]) => /^RAW|is not a function|is not iterable|Cannot |properties of|\[object/.test(words)),
      tool,
    ).toEqual([]);
  }
});

test('an assistant copies a group in rows and across a plane, and each copy is a group', async ({ studio }) => {
  await open(studio);
  const ids = ['a', 'b', 'c'],
    row = { copy: { ids, count: 3, y: 3 } };
  expect(await untouched(studio, () => call(studio, 'edit_brick_build', { ...row, dry_run: true }))).toEqual({
    ok: true,
    refused: null,
  });
  const done = await call(studio, 'edit_brick_build', { ...row, label: 'Three floors' });
  expect(done).toMatchObject({ ok: true, pieces: 9 });
  expect(done.added).toHaveLength(6);
  let d = await studio.diag();
  expect([d.history.undo, d.undoLabel]).toEqual([1, 'Three floors']);
  expect(d.project.assemblies.map((g) => g.name)).toEqual(['Wing', 'Wing 2', 'Wing 3']);
  expect(done.groups).toEqual(d.project.assemblies.slice(1).map((g) => g.id));
  await studio.press('ControlOrMeta+z');
  expect(await call(studio, 'edit_brick_build', { copy: { ids: ['a', 'b'], axis: 'x', at: 3 } })).toMatchObject({
    ok: true,
  });
  d = await studio.diag();
  expect(d.project.bricks.slice(3).map((b) => [b.x, b.assembly === d.project.assemblies[1].id])).toEqual([
    [12, true],
    [8, true],
  ]);
  await studio.press('ControlOrMeta+z');
  for (const [copy, words] of [
    [{ ids: ['nobody'], x: 4 }, 'There is no piece nobody'],
    [{ ids: 'a', x: 4 }, 'Supply ids as a list of pieces'],
    [{ ids, x: 1.5 }, 'Supply x as a whole number'],
    [{ ids, count: 1, x: 4 }, 'Supply count as a whole number from 2'],
    [{ ids, x: 4, axis: 'x', at: 0 }, 'not both'],
    [{ ids, axis: 'q', at: 0 }, 'The axis of copy is x or z'],
    [{ ids, axis: 'x', at: 0.3 }, 'at of copy is a whole or half number'],
    [{ ids, by: 3 }, 'not by'],
    [{ ids, count: 2 }, 'Space is occupied'],
    [null, 'copy is { ids, count, x, y, z }'],
  ])
    await refused(studio, 'edit_brick_build', { copy }, words);
  await refused(studio, 'edit_brick_build', { copy: { ids, y: 3 }, remove: ['c'] }, 'edit of its own');
});
