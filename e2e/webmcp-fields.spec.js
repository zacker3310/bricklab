// What an assistant may do with the optional fields of a build: locks, finishes, saved views and the order of the steps.
// Every edit has a dry run that gives the same answer and changes nothing, and is one step of undo.
import { test, expect, COLOR } from './support/studio.js';
import { about, call, listenForTools } from './support/tools.js';

const piece = (id, x, more = {}) => ({ id, part: 'b24', x, y: 0, z: 0, r: 0, color: COLOR.sunflower, ...more });
const doc = (more = {}) => ({
  format: 'bricklab',
  version: 1,
  name: 'Fields',
  bricks: [piece('a', -8), piece('b', -4), piece('c', 0)],
  ...more,
});
async function open(studio, project = doc()) {
  await listenForTools(studio.page);
  await studio.open({ project });
}
const project = async (studio) => (await studio.diag()).project;
// Asks for an edit in a dry run and then for real. Refused, both give the same words and nothing changes.
async function refused(studio, tool, edit, words) {
  const before = await studio.diag(),
    dry = await call(studio, tool, { ...edit, dry_run: true });
  expect(dry).toMatchObject({ ok: false, refused: expect.stringContaining(words) });
  expect(await call(studio, tool, edit)).toEqual({ threw: dry.refused });
  const after = await studio.diag();
  expect(after.project).toEqual(before.project);
  expect(after.history).toEqual(before.history);
}
async function edits(studio, tool, edit) {
  const before = await studio.diag();
  expect(await call(studio, tool, { ...edit, dry_run: true })).toMatchObject({ ok: true, refused: null });
  expect((await studio.diag()).project).toEqual(before.project);
  const done = await call(studio, tool, edit),
    after = await studio.diag();
  expect(done).toMatchObject({ ok: true });
  expect(after.history).toEqual({ undo: before.history.undo + 1, redo: 0 });
  await studio.press('Control+z');
  expect(await project(studio)).toEqual(before.project);
  await studio.press('Control+Shift+z');
  expect(await project(studio)).toEqual(after.project);
  return done;
}

test('an assistant locks and unlocks pieces, gives them a finish, and is told why a locked one stays', async ({
  studio,
}) => {
  await open(studio);
  await edits(studio, 'edit_brick_build', {
    update: [
      { id: 'a', patch: { locked: true } },
      { id: 'b', patch: { finish: 'transparent' } },
    ],
    add: [{ part: 'b11', color: COLOR.coral, x: 8, y: 0, z: 0, r: 0, finish: 'metallic', locked: true }],
  });
  const { bricks } = await project(studio);
  expect(bricks.slice(0, 3)).toEqual([
    piece('a', -8, { locked: true }),
    piece('b', -4, { finish: 'transparent' }),
    piece('c', 0),
  ]);
  expect(bricks[3]).toMatchObject({ part: 'b11', finish: 'metallic', locked: true });
  await refused(studio, 'edit_brick_build', { update: [{ id: 'a', patch: { x: -9 } }] }, 'Unlock it first');
  await refused(studio, 'edit_brick_build', { remove: ['c', 'a'] }, 'Unlock it first');
  await refused(studio, 'edit_brick_build', { update: [{ id: 'c', patch: { finish: 'chrome' } }] }, 'Invalid brick');
  await refused(studio, 'edit_brick_build', { update: [{ id: 'c', patch: { locked: 'yes' } }] }, 'Invalid brick');
  await edits(studio, 'edit_brick_build', {
    update: [
      { id: 'a', patch: { locked: false } },
      { id: 'b', patch: { finish: 'solid' } },
    ],
  });
  expect((await project(studio)).bricks.slice(0, 3)).toEqual(doc().bricks);
  const { rows } = await call(studio, 'list_brick_parts', {});
  expect(rows.map((r) => [r.part, r.finish, r.qty])).toEqual([
    ['b24', undefined, 3],
    ['b11', 'metallic', 1],
  ]);
});

test('pieces can be tried before they are placed, in a finish', async ({ studio }) => {
  await open(studio);
  const at = (x, more) => ({ part: 'b11', color: COLOR.coral, x, y: 0, z: 0, r: 0, ...more });
  const before = await studio.diag();
  expect(await call(studio, 'add_build_bricks', { bricks: [at(8)], dry_run: true })).toEqual({
    ok: true,
    refused: null,
  });
  expect(await call(studio, 'add_build_bricks', { bricks: [at(0)], dry_run: true })).toEqual({
    ok: false,
    refused: 'Space is occupied',
  });
  const wrong = await call(studio, 'add_build_bricks', { bricks: [at(8, { id: 'z' })], dry_run: true });
  expect(wrong).toMatchObject({ ok: false, refused: expect.stringContaining('not id') });
  expect((await studio.diag()).project).toEqual(before.project);
  expect(await call(studio, 'add_build_bricks', { bricks: [at(8, { finish: 'transparent' })] })).toEqual({ pieces: 4 });
  expect((await studio.bricks())[3]).toMatchObject({ finish: 'transparent' });
});

test('saved views are replaced as a list, and what a view holds that no tool offers stays with it', async ({
  studio,
}) => {
  const view = { id: 'v', name: 'Door', position: [34, 30, 42], target: [0, 2.2, 0] };
  await open(studio, doc({ cameras: [{ ...view, tag: 'mine' }] }));
  const plan = { name: 'Plan', position: [0, 52, 0.01], target: [0, 2.2, 0], projection: 'orthographic' };
  const done = await edits(studio, 'edit_brick_build', { cameras: [{ ...view, name: 'Front door' }, plan] });
  expect(done.views).toBe(2);
  expect((await project(studio)).cameras).toEqual([
    { ...view, name: 'Front door', tag: 'mine' },
    { ...plan, id: expect.any(String) },
  ]);
  await refused(studio, 'edit_brick_build', { cameras: [{ ...plan, name: '' }] }, 'needs a name');
  await refused(studio, 'edit_brick_build', { cameras: [{ ...plan, zoom: 2 }] }, 'not zoom');
  await refused(studio, 'edit_brick_build', { cameras: 'front' }, 'Invalid saved view list');
  // A refused edit of the pieces saves no view either.
  await refused(studio, 'edit_brick_build', { cameras: [], update: [{ id: 'a', patch: { x: -4 } }] }, 'occupied');
  await edits(studio, 'edit_brick_build', { cameras: [] });
  expect(await project(studio)).toEqual(doc());
});

test('views and steps of a file that keeps something else there are not written over', async ({ studio }) => {
  const odd = doc({ cameras: 'front', instructions: 'by hand' });
  await open(studio, odd);
  await refused(studio, 'edit_brick_build', { cameras: [] }, 'something else under "cameras"');
  await refused(studio, 'edit_brick_steps', { op: 'join', step: 2 }, 'something else under "instructions"');
  expect(await call(studio, 'list_brick_steps', {})).toMatchObject({ stored: false, editable: false });
  expect(await project(studio)).toEqual(odd);
});

test('an assistant reads the steps, puts them in its own order and goes back to the automatic one', async ({
  studio,
}) => {
  await open(studio);
  const listed = async () => (await call(studio, 'list_brick_steps', {})).steps.map((s) => s.ids);
  expect(await call(studio, 'list_brick_steps', {})).toEqual({
    stored: false,
    editable: true,
    steps: [{ step: 1, ids: ['a', 'b', 'c'], parts: [{ part: 'b24', color: COLOR.sunflower, qty: 3 }], auto: true }],
    unheld: [],
  });
  expect(await edits(studio, 'edit_brick_steps', { op: 'split', ids: ['c'], before: 1 })).toEqual({
    ok: true,
    steps: 2,
    step: 1,
    unheld: [],
  });
  expect(await listed()).toEqual([['c'], ['a', 'b']]);
  expect((await project(studio)).instructions).toEqual({ steps: [{ ids: ['c'] }, { ids: ['a', 'b'] }] });
  await edits(studio, 'edit_brick_steps', { op: 'move', ids: ['a'], to: 1 });
  expect(await listed()).toEqual([['c', 'a'], ['b']]);
  await edits(studio, 'edit_brick_steps', { op: 'order', step: 2, to: 1, label: 'B first' });
  expect((await studio.diag()).undoLabel).toBe('B first');
  expect(await listed()).toEqual([['b'], ['c', 'a']]);
  await edits(studio, 'edit_brick_steps', { op: 'split', ids: ['a'], before: 3 });
  expect(await listed()).toEqual([['b'], ['c'], ['a']]);
  await edits(studio, 'edit_brick_steps', { op: 'join', step: 2 });
  expect(await listed()).toEqual([['b', 'c'], ['a']]);
  const camera = { position: [10, 10, 10], target: [0, 0, 0] };
  await edits(studio, 'edit_brick_steps', {
    op: 'replace',
    steps: [
      { ids: ['a'], sub: 'wing', note: 'Start here', at: 'a', camera },
      { attach: 'wing', name: 'Wing' },
    ],
  });
  expect((await call(studio, 'list_brick_steps', {})).steps).toEqual([
    expect.objectContaining({ step: 1, ids: ['a'], sub: 'wing', name: 'Wing', note: 'Start here', at: 'a', camera }),
    expect.objectContaining({ step: 2, ids: ['a'], attach: 'wing', name: 'Wing', parts: [] }),
    { step: 3, ids: ['b', 'c'], parts: [{ part: 'b24', color: COLOR.sunflower, qty: 2 }] },
  ]);
  await edits(studio, 'edit_brick_steps', { op: 'reset' });
  expect(await project(studio)).toEqual(doc());
});

test('an edit of the steps that names what is not there is refused with the first such thing', async ({ studio }) => {
  await open(studio);
  const replace = (...steps) => ({ op: 'replace', steps }),
    VIEW = { position: [10, 10, 10], target: [0, 0, 0] };
  for (const [edit, words] of [
    [{}, 'Supply an op'],
    [{ op: 'shuffle' }, 'Supply an op'],
    [{ op: 'join', step: 2, ids: ['a'] }, 'not ids'],
    [{ op: 'join', step: 9 }, 'There is no step 9'],
    [{ op: 'join', step: 1 }, 'no step before this one'],
    [{ op: 'join', step: 1.5 }, 'no such step'],
    [{ op: 'move', ids: ['a', 'zz'], to: 1 }, 'no piece zz'],
    [{ op: 'move', ids: ['a', 'a'], to: 1 }, 'piece a is named twice'],
    [{ op: 'move', ids: 'a', to: 1 }, 'ids as a list'],
    [{ op: 'split', ids: [], before: 1 }, 'ids as a list'],
    [{ op: 'split', ids: ['a'], before: 5 }, 'There is no step 5'],
    [{ op: 'reset' }, 'already automatic'],
    [replace(), 'at least one step'],
    [{ op: 'replace', steps: 'all' }, 'at least one step'],
    [replace({ ids: ['a'] }, { pause: 1 }), 'Step 2 is no step'],
    [replace({ ids: ['a'] }, null), 'Step 2 is no step'],
    [replace({ ids: ['a'] }, { ids: ['b', 'zz'] }), 'no piece zz'],
    [replace({ ids: ['a'] }, { ids: ['b', 'a'] }), 'piece a is named twice'],
    [replace({ ids: ['a'] }, { ids: [] }), 'Step 2 is no step'],
    [replace({ ids: ['a'], colour: 'red' }), 'not colour'],
    [replace({ ids: ['a'], note: 'n'.repeat(141) }), 'Step 1 has a note'],
    [replace({ ids: ['a'], note: 'N', at: 'b' }), 'Step 1 points at'],
    [replace({ ids: ['a'], at: 'a' }), 'Step 1 points at'],
    [replace({ ids: ['a'], camera: 'top' }), 'Step 1 has a view'],
    [
      replace({ ids: ['a'], camera: { ...VIEW, projection: 'fisheye' } }),
      'A projection is perspective or orthographic',
    ],
    [replace({ ids: ['a'], camera: { ...VIEW, zoom: 2 } }), 'not zoom'],
    [
      { op: 'view', step: 1, camera: { ...VIEW, projection: 'fisheye' } },
      'A projection is perspective or orthographic',
    ],
    [{ op: 'view', step: 1, camera: { ...VIEW, zoom: 2 } }, 'not zoom'],
    [{ op: 'sub_build', ids: ['a', 'b'], name: 'n'.repeat(61) }, 'Supply name as a text of at most 60 characters'],
    [{ op: 'name', step: 1, name: 'n'.repeat(61) }, 'Supply name as a text of at most 60 characters'],
    [replace({ ids: ['a'], sub: 'w' }, { attach: 'w', name: 'n'.repeat(61) }), 'Step 2 has a name'],
    [replace({ ids: ['a'] }, { attach: 'wing' }), 'no step before step 2 that builds the sub-build wing'],
    [replace({ ids: ['a'], sub: 'w' }, { attach: 'w' }, { attach: 'w' }), 'sub-build w joins twice'],
  ])
    await refused(studio, 'edit_brick_steps', edit, words);
});

test('an order that builds a piece before anything holds it is taken, and says so', async ({ studio }) => {
  await open(studio, doc({ bricks: [piece('low', 0), piece('high', 0, { y: 3 })] }));
  const edit = { op: 'replace', steps: [{ ids: ['high'] }, { ids: ['low'] }] },
    unheld = [{ step: 1, id: 'high', to: 2 }];
  expect(await call(studio, 'edit_brick_steps', { ...edit, dry_run: true })).toMatchObject({ ok: true, unheld });
  expect(await call(studio, 'edit_brick_steps', edit)).toMatchObject({ ok: true, unheld });
  expect((await call(studio, 'list_brick_steps', {})).unheld).toEqual(unheld);
});

test('the catalog comes with the build when it is asked for', async ({ studio }) => {
  await open(studio);
  expect(await call(studio, 'inspect_brick_build', {})).not.toHaveProperty('catalog');
  const { catalog } = await call(studio, 'inspect_brick_build', { catalog: true });
  expect(catalog.parts).toContainEqual({ id: 'b24', name: 'Brick 2 × 4', group: 'Bricks', w: 4, d: 2, h: 3 });
  expect(catalog.colours).toContainEqual({ name: 'Sunflower', hex: COLOR.sunflower });
  expect(catalog.finishes).toEqual(['solid', 'transparent', 'metallic']);
  expect((await call(studio, 'inspect_brick_build', { colour: 1 })).threw).toContain('not colour');
});

test('a browser is told of every field the tools take', async ({ studio }) => {
  await open(studio);
  const { inputSchema } = await about(studio, 'edit_brick_build'),
    { add, update, cameras } = inputSchema.properties,
    finish = { type: 'string', enum: ['solid', 'transparent', 'metallic'] };
  for (const { properties } of [
    add.items,
    update.items.properties.patch,
    (await about(studio, 'add_build_bricks')).inputSchema.properties.bricks.items,
  ])
    expect(properties).toMatchObject({ finish, locked: { type: 'boolean' } });
  expect(cameras.maxItems).toBe(24);
  expect((await about(studio, 'list_brick_steps')).annotations).toEqual({ readOnlyHint: true });
  expect((await about(studio, 'edit_brick_steps')).inputSchema.properties.op.enum).toEqual([
    'move',
    'split',
    'join',
    'order',
    'sub',
    'sub_build',
    'name',
    'note',
    'view',
    'reset',
    'replace',
  ]);
});

test('an assistant puts a pane into a window and hangs a bracket, and is told why a leaf does not fit', async ({
  studio,
}) => {
  await open(studio);
  const at = (part, x, y, z) => ({ part, x, y, z, r: 0, color: COLOR.coral });
  await edits(studio, 'edit_brick_build', {
    add: [at('wf43', -8, 3, 0), at('wp43', -8, 4, 0), at('kd12', 0, 1, -1)],
  });
  expect((await project(studio)).version).toBe(7);
  await refused(studio, 'edit_brick_build', { add: [at('dl46', -8, 4, 0)] }, 'occupied');
  const { catalog } = await call(studio, 'inspect_brick_build', { catalog: true });
  expect(catalog.parts.filter((p) => ['wf43', 'wp43', 'kd12'].includes(p.id))).toEqual([
    { id: 'wf43', name: 'Window frame 1 × 4 × 3', group: 'Walls', w: 4, d: 1, h: 9 },
    { id: 'wp43', name: 'Window pane 1 × 4 × 3', group: 'Walls', w: 4, d: 1, h: 7 },
    { id: 'kd12', name: 'Bracket 1 × 2, down', group: 'Studs', w: 2, d: 2, h: 3 },
  ]);
});
