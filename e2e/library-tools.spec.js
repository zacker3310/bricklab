// What an assistant can do with the builds in My builds: list them, read one, open, make, rename, copy, delete and bring
// back, and ask first what would happen. The contract is .buildloop/spec/cad-18e.md, and the numbers are its own.
import { test, expect } from './support/studio.js';
import { refuseLibrary, holdLibrary } from './support/library.js';
import { listenForTools, call, about } from './support/tools.js';
import { build, earlierBuilds, everything, recordOf, namesIn, trashedIn, until, fillDisk } from './support/shelf.js';

const HOUSE = build('House', 2),
  CASTLE = build('Castle', 4);
const edit = (studio, input) => call(studio, 'edit_brick_library', input);
const DONE = { ok: true, refused: null };
const TIME = expect.stringMatching(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/);

// Castle in the library, House on the plate, and Boat in the trash.
async function open(studio, page) {
  await listenForTools(page);
  const [boat, castle, house] = await earlierBuilds(page, [build('Boat', 3), CASTLE, HOUSE]);
  await studio.open();
  await studio.until((d) => d.library.project === house, 'House to open');
  expect(await edit(studio, { action: 'delete', id: boat })).toMatchObject(DONE);
  return { boat, castle, house };
}
// All there is to change: the library, this device, and the plate with its history.
async function all(studio, page) {
  const { project, history, revision } = await studio.diag();
  return JSON.stringify([await everything(page), project, history, revision]);
}

test('1: the list has the builds, newest change first, and the trash; one can be read and stays closed', async ({
  studio,
  page,
}) => {
  const { boat, castle, house } = await open(studio, page);
  const before = await all(studio, page);
  expect(await call(studio, 'list_brick_builds', {})).toEqual({
    library: 'ready',
    current: house,
    builds: [
      { id: house, name: 'House', pieces: 2, created: TIME, modified: TIME },
      { id: castle, name: 'Castle', pieces: 4, created: TIME, modified: TIME },
    ],
    trash: [{ id: boat, name: 'Boat', pieces: 3, deleted: TIME }],
  });
  expect(await call(studio, 'list_brick_builds')).toMatchObject({ current: house });
  expect(await call(studio, 'list_brick_builds', { id: castle })).toMatchObject({
    build: { id: castle, name: 'Castle', pieces: 4 },
    project: CASTLE,
  });
  expect(await call(studio, 'list_brick_builds', { id: 'nowhere' })).toEqual({
    refused: 'This build is no longer in your library.',
  });
  expect(await call(studio, 'inspect_brick_build', {})).toMatchObject({
    project: HOUSE,
    build: { id: house, name: 'House', library: 'ready' },
  });
  expect(await all(studio, page)).toBe(before);
});

test('1: open, make, rename, duplicate, delete and restore, each as in My builds', async ({ studio, page }) => {
  const { boat, castle, house } = await open(studio, page);
  expect(await edit(studio, { action: 'open', id: castle })).toEqual({
    ...DONE,
    build: { id: castle, name: 'Castle', pieces: 4 },
  });
  const opened = await studio.diag();
  expect([opened.project, opened.undoLabel]).toEqual([CASTLE, 'Open build']);

  const made = await edit(studio, { action: 'new', starter: 'tower', name: 'Lighthouse' });
  expect(made).toMatchObject({ ...DONE, build: { id: expect.any(String), name: 'Lighthouse', pieces: 109 } });
  expect((await studio.diag()).library.project).toBe(made.build.id);

  // Without an id it is the build on the plate.
  const copy = await edit(studio, { action: 'duplicate' });
  expect(copy).toMatchObject({ ...DONE, build: { name: 'Lighthouse copy', pieces: 109 } });
  expect((await studio.diag()).library.project, 'the studio stays where it was').toBe(made.build.id);
  expect(await edit(studio, { action: 'rename', id: castle, name: ' Fort ' })).toEqual({
    ...DONE,
    build: { id: castle, name: 'Fort', pieces: 4 },
  });
  expect(await edit(studio, { action: 'restore', id: boat })).toMatchObject({ ...DONE, build: { id: boat } });
  expect(await edit(studio, { action: 'delete' })).toMatchObject({ ...DONE, build: { id: made.build.id } });
  expect((await studio.diag()).pieces).toBe(0);
  const held = await everything(page);
  expect(namesIn(held)).toEqual(['Boat', 'Fort', 'House', 'Lighthouse copy']);
  expect(trashedIn(held)).toEqual(['Lighthouse']);

  expect(await edit(studio, { action: 'new' })).toEqual({
    ...DONE,
    build: { id: null, name: 'Untitled build', pieces: 0 },
  });
  expect(recordOf(await everything(page), house)[1].doc).toEqual(HOUSE);
});

test('2: a dry run gives the same answer as the edit and writes nothing at all', async ({ studio, page }) => {
  const { boat, castle, house } = await open(studio, page);
  // An edit that waits for its autosave would write by itself.
  await studio.page.waitForTimeout(600);
  const before = await all(studio, page);
  const allowed = [
    { action: 'open', id: castle },
    { action: 'open' },
    { action: 'new', starter: 'studio' },
    { action: 'rename', name: 'Fort' },
    { action: 'rename', id: castle, name: 'Fort' },
    { action: 'duplicate' },
    { action: 'delete' },
    { action: 'delete', id: castle },
    { action: 'restore', id: boat },
  ];
  for (const input of allowed) {
    expect(await edit(studio, { ...input, dry_run: true }), JSON.stringify(input)).toEqual(DONE);
    expect(await all(studio, page), JSON.stringify(input)).toBe(before);
  }
  expect((await studio.diag()).library.project).toBe(house);
});

test('3: every refusal has a reason, dry run or not, and changes nothing', async ({ studio, page }) => {
  const { boat, castle } = await open(studio, page);
  await studio.page.waitForTimeout(600);
  const before = await all(studio, page);
  const GONE = 'This build is no longer in your library.',
    ID = 'Give the id of a build as text, as list_brick_builds has it.',
    NAME = 'Give the build a name, as text.',
    WHICH = 'A name does not say which build is meant. Give its id, and a name only to rename or new.',
    ACTION = 'Supply an action: open, new, rename, duplicate, delete, restore, save_version, restore_version.';
  const refusals = [
    [undefined, ACTION],
    [null, ACTION],
    ['open', ACTION],
    [{}, ACTION],
    [{ action: 'empty_trash' }, ACTION],
    [{ action: 'constructor' }, ACTION],
    // A name does not say which build is meant: without an id it is the one on the plate.
    [{ action: 'delete', name: 'Castle' }, WHICH],
    [{ action: 'open', name: 'Castle' }, WHICH],
    [{ action: 'duplicate', id: castle, name: 'Fort' }, WHICH],
    [{ action: 'open', id: castle, starter: 'tower' }, 'Only a new build takes a starter.'],
    [{ action: 'open', id: 'nowhere' }, GONE],
    [{ action: 'open', id: 'x'.repeat(10_000) }, GONE],
    [{ action: 'open', id: 7 }, ID],
    [{ action: 'open', id: null }, ID],
    [{ action: 'open', id: '' }, ID],
    [{ action: 'open', id: boat }, GONE],
    [{ action: 'delete', id: boat }, GONE],
    [{ action: 'duplicate', id: 'nowhere' }, GONE],
    [{ action: 'rename', id: 'nowhere', name: 'Fort' }, GONE],
    [{ action: 'rename', id: castle }, NAME],
    [{ action: 'rename', id: castle, name: 7 }, NAME],
    [{ action: 'rename', id: castle, name: ' \n ' }, NAME],
    [{ action: 'rename', name: 'n'.repeat(10_000) }, 'A name has 60 characters at most.'],
    [{ action: 'new', name: { toString: 'x' } }, NAME],
    [{ action: 'new', starter: 'castle' }, 'Supply a starter: blank, studio, tower.'],
    [{ action: 'restore' }, 'Give the id of a build in the trash.'],
    [{ action: 'restore', id: castle }, 'This build is no longer in the trash.'],
    [
      { action: 'open', id: castle, force: true },
      'Supply action, id, name, starter, version, label, dry_run, not force',
    ],
  ];
  for (const [input, refused] of refusals) {
    const what = JSON.stringify(input)?.slice(0, 80);
    expect(await edit(studio, input), what).toEqual({ ok: false, refused });
    if (input && typeof input === 'object')
      expect(await edit(studio, { ...input, dry_run: true }), what).toEqual({ ok: false, refused });
    expect(await all(studio, page), what).toBe(before);
  }
  for (const input of [null, 7, { id: 7 }, { id: '' }, { id: castle, extra: 1 }])
    expect(await call(studio, 'list_brick_builds', input), JSON.stringify(input)).toEqual(
      input && typeof input === 'object'
        ? { refused: expect.any(String) }
        : expect.objectContaining({ library: 'ready' }),
    );
  expect(await all(studio, page)).toBe(before);
});

test('3: calls made together are answered one after the other, and the second delete is told that the build is gone', async ({
  studio,
  page,
}) => {
  const { castle, house } = await open(studio, page);
  const answers = await page.evaluate(
    (inputs) => Promise.all(inputs.map((input) => window.e2eTools.edit_brick_library.execute(input))),
    [
      { action: 'open', id: castle },
      { action: 'open', id: house },
      { action: 'delete', id: castle },
      { action: 'delete', id: castle },
    ],
  );
  expect(answers.map(({ ok }) => ok)).toEqual([true, true, true, false]);
  expect(answers[3].refused).toBe('This build is no longer in your library.');
  expect((await studio.diag()).project).toEqual(HOUSE);
  expect(trashedIn(await everything(page))).toEqual(['Boat', 'Castle']);
});

test('3: a library that does not answer, one that is full and a browser without one: answered with the reason', async ({
  studio,
  page,
}) => {
  const { castle, house } = await open(studio, page);
  const before = await all(studio, page);
  const release = await holdLibrary(page.context());
  expect(await edit(studio, { action: 'open', id: castle })).toEqual({
    ok: false,
    refused: 'Your library is not answering. Try again in a moment.',
  });
  await release();
  await until(async () => (await call(studio, 'list_brick_builds', {})).current).toBe(house);
  await fillDisk(page);
  expect(await edit(studio, { action: 'duplicate', id: castle })).toEqual({
    ok: false,
    refused: 'This device is out of room, so that was not done. Emptying the trash makes room.',
  });
  expect(await all(studio, page)).toBe(before);

  await refuseLibrary(page);
  await studio.reload();
  await studio.until((d) => d.library.state === 'unavailable', 'the library to be refused');
  const none = 'This window cannot keep a library, so only the build on the plate is saved.';
  expect(await call(studio, 'list_brick_builds', {})).toEqual({
    library: 'unavailable',
    current: null,
    builds: [],
    trash: [],
    refused: none,
  });
  for (const action of ['duplicate', 'delete'])
    expect(await edit(studio, { action, id: castle })).toEqual({ ok: false, refused: none });
  // What is on the plate can still get a name, and a new one can take its place.
  expect(await edit(studio, { action: 'rename', name: 'Hut' })).toMatchObject(DONE);
  expect(await edit(studio, { action: 'new', starter: 'tower' })).toMatchObject(DONE);
  expect((await studio.diag()).pieces).toBe(109);
});

test('4: a new name for the build on the plate is one step, which Undo takes back in the library too', async ({
  studio,
  page,
}) => {
  await open(studio, page);
  const { history } = await studio.diag();
  expect(await edit(studio, { action: 'rename', name: 'Townhouse' })).toMatchObject(DONE);
  const renamed = await studio.diag();
  expect([renamed.project.name, renamed.undoLabel]).toEqual(['Townhouse', 'Rename build']);
  expect(renamed.history.undo).toBe(history.undo + 1);
  await until(async () => namesIn(await everything(page))).toEqual(['Castle', 'Townhouse']);
  await studio.press('ControlOrMeta+z');
  expect((await studio.diag()).project.name).toBe('House');
  await until(async () => namesIn(await everything(page))).toEqual(['Castle', 'House']);
});

test('5: nothing is deleted for good, and the tools say what they take', async ({ studio, page }) => {
  await open(studio, page);
  const list = await about(studio, 'list_brick_builds'),
    change = await about(studio, 'edit_brick_library');
  expect(list.annotations).toEqual({ readOnlyHint: true });
  expect(list.inputSchema.additionalProperties).toBe(false);
  expect(change.annotations).toBeUndefined();
  expect(change.inputSchema).toMatchObject({ required: ['action'], additionalProperties: false });
  expect(change.inputSchema.properties.action.enum).toEqual([
    'open',
    'new',
    'rename',
    'duplicate',
    'delete',
    'restore',
    'save_version',
    'restore_version',
  ]);
});
