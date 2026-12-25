// Versions of a build as a person meets them: the ones that are kept by themselves, one saved by hand, the list, going back
// to one, and two tabs on one build. When one is kept and what a refusal leaves behind is held to in tests/versions.test.js.
// The contract is .buildloop/spec/cad-19.md, and the numbers are those of its list.
import { Studio } from './support/studio.js';
import { test, expect, says, placeBrick } from './support/files.js';
import { refuseLibrary, holdLibrary } from './support/library.js';
import { listenForTools, call } from './support/tools.js';
import { form, fillForm, applyForm, palette } from './support/panels.js';
import { offScreen, smallTargets } from './support/phone.js';
import { build, earlierBuilds, everything, recordOf, namesIn } from './support/shelf.js';
import { fillDisk, makeRoom, press, openShelf, until } from './support/shelf.js';
import { SHOTS, clockToPutOn, earlierVersions, noRoomForVersions, putClockOn, versionsIn } from './support/versions.js';

const phone = { hasTouch: true, isMobile: true };
const DEVICES = [
  { name: 'desktop', use: { viewport: { width: 1440, height: 900 } } },
  { name: 'phone upright', use: { ...phone, viewport: { width: 390, height: 844 } } },
  { name: 'phone on its side', use: { ...phone, viewport: { width: 844, height: 390 } } },
  { name: 'small phone', use: { ...phone, viewport: { width: 320, height: 568 } } },
  { name: 'tablet', use: { ...phone, viewport: { width: 820, height: 1180 } } },
];
const HOUSE = build('House', 2),
  CASTLE = build('Castle', 4);

// Castle in the library and House on the plate, where it was the last build of an earlier visit.
async function twoBuilds(studio, page) {
  const [castle, house] = await earlierBuilds(page, [CASTLE, HOUSE]);
  await studio.open();
  await studio.until((d) => d.library.state === 'ready' && d.library.project === house, 'House to open');
  return { castle, house };
}
async function edit(studio) {
  const { pieces } = await studio.diag();
  if (await studio.hasZone('menu:toggle')) {
    await studio.tapWorld(1, 0, 9);
    await studio.until((d) => d.aim?.ok, 'the tap to aim a brick');
    await studio.tap('aim:place');
  } else await placeBrick(studio, (pieces % 5) * 4, 8);
  return (await studio.until((d) => d.pieces === pieces + 1, 'the piece to be placed')).project;
}
// Until the library has the build on the plate as it is.
const inLibrary = (studio, page, id, doc) =>
  until(async () => recordOf(await everything(page), id)[1]?.doc, 'the library to have it').toEqual(doc);
const versionZones = async (studio) =>
  (await studio.diag()).zones.filter(({ id }) => id.startsWith('lib:version:')).map(({ id }) => id.slice(12));
async function openVersions(studio, id = 'plate') {
  await openShelf(studio);
  await press(studio, `lib:more:${id}`);
  await press(studio, `lib:versions:${id}`);
}
// The studio's own Undo button. The one in a message has the same id and can be gone before it is pressed.
async function undo(studio) {
  await studio.until((d) => d.zones.filter(({ id }) => id === 'undo').length === 1, 'the message to go');
  await press(studio, 'undo');
}
const reasons = (versions) => versions.map(({ reason }) => reason);
async function fits(studio, page, name) {
  const { zones } = await studio.diag();
  expect(offScreen(zones, studio.viewport())).toEqual([]);
  expect(smallTargets(zones.filter(({ id }) => id !== 'palette'))).toEqual([]);
  if (SHOTS) {
    const { width, height } = studio.viewport();
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${SHOTS}/${name}-${width}x${height}.png` });
  }
}

for (const { name, use } of DEVICES)
  test.describe(name, () => {
    test.use(use);

    test('1, 3, 4: the hour comes back: a build that was made worse is put back, and Undo has it as it was', async ({
      studio,
      page,
    }) => {
      const { house } = await twoBuilds(studio, page);
      const worse = await edit(studio);
      await inLibrary(studio, page, house, worse);
      await openVersions(studio);
      const [start] = versionsIn(await everything(page), house);
      await until(() => versionZones(studio)).toEqual([start.id]);
      expect([start.reason, start.doc]).toEqual(['opened', HOUSE]);
      await says(studio, 'Before you started');
      await says(studio, /^today \d\d:\d\d · 2 pieces$/);
      await press(studio, `lib:version:${start.id}`);
      await fits(studio, page, 'version');
      await press(studio, `lib:revert:${start.id}`);
      const back = await studio.until((d) => d.modal === null, 'the version to be on the plate');
      expect([back.project, back.undoLabel]).toEqual([HOUSE, 'Restore version']);
      expect(back.toast).toMatch(/^House is as it was today \d\d:\d\d$/);
      await inLibrary(studio, page, house, HOUSE);
      const [kept] = versionsIn(await everything(page), house).filter(({ reason }) => reason === 'before-restore');
      expect(kept.doc).toEqual(worse);
      await undo(studio);
      expect((await studio.diag()).project).toEqual(worse);
      await inLibrary(studio, page, house, worse);
      expect(namesIn(await everything(page))).toEqual(['Castle', 'House']);
    });

    test('2, 3: a version is saved with a name, and stands in the list with its name, its time and its pieces', async ({
      studio,
      page,
    }) => {
      const { house } = await twoBuilds(studio, page);
      const doc = await edit(studio);
      // The autosave may not have come round to it.
      await openVersions(studio);
      await press(studio, 'lib:keep');
      await expect(form(page)).toBeVisible();
      await fillForm(page, { label: 'Before the roof' });
      await applyForm(page);
      await says(studio, 'Version saved as Before the roof');
      const { width, height } = studio.viewport();
      // What is kept is said in full on every screen, over the list or, on a low one, at its foot until there is news.
      if (width < height || height > 600) await says(studio, /others\.$/);
      const kept = versionsIn(await everything(page), house).find(({ label }) => label);
      expect([kept.label, kept.reason, kept.doc]).toEqual(['Before the roof', 'manual', doc]);
      expect(recordOf(await everything(page), house)[1].doc).toEqual(doc);
      await until(() => versionZones(studio)).toContain(kept.id);
      await says(studio, 'Before the roof');
      await says(studio, /^today \d\d:\d\d · 3 pieces$/);
      await fits(studio, page, 'saved');
      await press(studio, `lib:version:${kept.id}`);
      await says(studio, 'Saved by you');
      // It is what is on the plate, so there is nothing to restore.
      await press(studio, `lib:revert:${kept.id}`);
      // A narrow screen has it on two lines.
      await says(studio, /^This version is the same as/);
      await fits(studio, page, 'same');
      await press(studio, 'lib:back');
      await until(() => versionZones(studio)).toContain(kept.id);
    });

    test('3: many versions are on pages, each on one of them once, and the versions of another build open nothing', async ({
      studio,
      page,
    }) => {
      const [castle, house] = await earlierBuilds(page, [CASTLE, HOUSE]);
      const list = Array.from({ length: 24 }, (_, i) => ({
        doc: build('Castle', 1 + (i % 9)),
        ago: 1400 - i * 11,
        ...(i % 6 === 5
          ? {
              label: i === 11 ? 'A name that is as long as the box for it lets it be, 60 signs' : `Mark ${i}`,
              reason: 'manual',
            }
          : { reason: ['auto', 'opened', 'before-restore', 'elsewhere'][i % 4] }),
      }));
      const ids = await earlierVersions(page, castle, list);
      await studio.open();
      await studio.until((d) => d.library.project === house, 'House to open');
      const before = await everything(page),
        { revision } = await studio.diag();
      await openVersions(studio, castle);
      await until(async () => (await versionZones(studio)).length).toBeGreaterThan(1);
      await fits(studio, page, 'list');
      expect(await studio.hasZone('lib:keep'), 'only the build on the plate can be saved as it is').toBe(false);
      const seen = await versionZones(studio);
      while (!(await studio.diag()).zones.find(({ id }) => id === 'lib:page:next').disabled) {
        await press(studio, 'lib:page:next');
        seen.push(...(await versionZones(studio)));
      }
      expect(seen).toEqual([...ids].reverse());
      await press(studio, `lib:version:${seen.at(-1)}`);
      await fits(studio, page, 'other');
      for (let i = 0; i < 3; i++) await press(studio, 'lib:back');
      await press(studio, 'close');
      expect(await everything(page)).toEqual(before);
      expect(await studio.diag()).toMatchObject({ revision, project: HOUSE });
    });
  });

test('1: ten minutes of work keep the build as it was before the edit that comes then', async ({ studio, page }) => {
  await clockToPutOn(page);
  const { house } = await twoBuilds(studio, page);
  const good = await edit(studio);
  await inLibrary(studio, page, house, good);
  await putClockOn(page, 11);
  const next = await edit(studio);
  await inLibrary(studio, page, house, next);
  const versions = versionsIn(await everything(page), house);
  expect(reasons(versions)).toEqual(['auto', 'opened']);
  expect(versions[0].doc).toEqual(good);
});

test('4: restoring a version of another build opens it, and one opened as a copy is a build of its own', async ({
  studio,
  page,
}) => {
  const [castle, house] = await earlierBuilds(page, [CASTLE, HOUSE]);
  const [old] = await earlierVersions(page, castle, [{ doc: build('Castle', 3), ago: 60, label: 'Small' }]);
  await studio.open();
  await studio.until((d) => d.library.project === house, 'House to open');
  await openVersions(studio, castle);
  await studio.click(`lib:version:${old}`);
  await studio.click(`lib:revert:${old}`);
  const restored = await studio.until((d) => d.modal === null && d.project.name === 'Castle', 'Castle to be there');
  expect(restored.project).toEqual(build('Castle', 3));
  await inLibrary(studio, page, castle, build('Castle', 3));
  await undo(studio);
  expect((await studio.diag()).project).toEqual(CASTLE);
  await undo(studio);
  expect((await studio.diag()).project).toEqual(HOUSE);
  await inLibrary(studio, page, castle, CASTLE);

  await openVersions(studio, castle);
  await studio.click(`lib:version:${old}`);
  await studio.click(`lib:variant:${old}`);
  const copy = await studio.until((d) => d.modal === null && d.project.name === 'Castle copy', 'the copy to be there');
  expect(copy.project.bricks).toEqual(build('Castle', 3).bricks);
  const held = await everything(page);
  expect(namesIn(held)).toEqual(['Castle', 'Castle copy', 'House']);
  expect(recordOf(held, castle)[1].doc).toEqual(CASTLE);
});

test('5: two tabs on one build: the second one to save keeps the copy of the first, and says where it is', async ({
  studio,
  page,
}) => {
  const { house } = await twoBuilds(studio, page);
  const other = new Studio(await page.context().newPage());
  await other.open();
  await other.until((d) => d.library.project === house, 'House in the other tab');
  // Both have it on the plate and build, without either being told of the other: no focus moves between them here.
  const theirs = await call2(other, 0);
  await inLibrary(other, other.page, house, theirs);
  const mine = await call2(studio, 4);
  await inLibrary(studio, page, house, mine);
  await says(studio, 'This build was also changed in another tab. That copy is in Versions.');
  const versions = versionsIn(await everything(page), house);
  expect(versions[0]).toMatchObject({ reason: 'elsewhere', doc: theirs });
  expect(namesIn(await everything(page))).toEqual(['Castle', 'House']);
  await openVersions(studio);
  await says(studio, 'Changed in another tab');
  await studio.click(`lib:version:${versions[0].id}`);
  await studio.click(`lib:revert:${versions[0].id}`);
  expect((await studio.until((d) => d.modal === null, 'it to be restored')).project).toEqual(theirs);
});
async function call2(studio, x) {
  const { pieces } = await studio.diag();
  await studio.clickWorld(x + 2, 0, 9);
  return (await studio.until((d) => d.pieces === pieces + 1, 'the piece to be placed')).project;
}

test('1: with no room for versions the build is saved all the same, and the studio says so once', async ({
  studio,
  page,
}) => {
  const { house } = await twoBuilds(studio, page);
  await noRoomForVersions(page);
  const doc = await edit(studio);
  await inLibrary(studio, page, house, doc);
  await says(studio, 'This device is out of room, so no version was kept just now. Your build is saved.');
  expect(versionsIn(await everything(page), house)).toEqual([]);
  await undo(studio);
  await inLibrary(studio, page, house, HOUSE);
});

test('2, 4: on a full device saving a version and restoring one are refused, and nothing changes', async ({
  studio,
  page,
}) => {
  const [, house] = await earlierBuilds(page, [CASTLE, HOUSE]);
  const [old] = await earlierVersions(page, house, [{ doc: build('House', 1), ago: 60 }]);
  await studio.open();
  await studio.until((d) => d.library.project === house, 'House to open');
  await studio.page.waitForTimeout(600);
  await fillDisk(page);
  const before = [await everything(page), (await studio.diag()).history, (await studio.diag()).project];
  await openVersions(studio);
  await studio.click('lib:keep');
  await applyForm(page);
  await says(studio, /This device is out of room, so that was not done/);
  await studio.click('lib:back');
  await studio.click(`lib:version:${old}`);
  await studio.click(`lib:revert:${old}`);
  await studio.zone('lib:trash');
  const { history, project } = await studio.diag();
  expect([await everything(page), history, project]).toEqual(before);
  await makeRoom(page);
  await studio.click('lib:back');
  await studio.click(`lib:version:${old}`);
  await studio.click(`lib:revert:${old}`);
  expect((await studio.until((d) => d.modal === null, 'it to be restored')).project).toEqual(build('House', 1));
});

test('4: My builds closed while a version is on its way: nothing changes, also once the library answers', async ({
  studio,
  page,
}) => {
  const [, house] = await earlierBuilds(page, [CASTLE, HOUSE]);
  const [old] = await earlierVersions(page, house, [{ doc: build('House', 1), ago: 60 }]);
  await studio.open();
  await studio.until((d) => d.library.project === house, 'House to open');
  await openVersions(studio);
  await studio.click(`lib:version:${old}`);
  const before = await everything(page),
    release = await holdLibrary(page.context());
  await studio.click(`lib:revert:${old}`);
  await studio.click('close');
  await release();
  await studio.page.waitForTimeout(800);
  expect((await studio.diag()).project).toEqual(HOUSE);
  expect(await everything(page)).toEqual(before);
});

test('4: the page closed in the middle of a restore: the build is there, before it or after it', async ({
  studio,
  page,
}) => {
  const [, house] = await earlierBuilds(page, [CASTLE, HOUSE]);
  const [old] = await earlierVersions(page, house, [{ doc: build('House', 1), ago: 60 }]);
  await studio.open();
  await studio.until((d) => d.library.project === house, 'House to open');
  const worse = await edit(studio);
  await inLibrary(studio, page, house, worse);
  await openVersions(studio);
  await studio.click(`lib:version:${old}`);
  await studio.click(`lib:revert:${old}`);
  await studio.reload();
  await studio.until((d) => d.library.state === 'ready' && d.library.project === house, 'House to open again');
  const { project } = await studio.diag();
  expect([JSON.stringify(worse), JSON.stringify(build('House', 1))]).toContain(JSON.stringify(project));
  const held = await everything(page),
    all = [recordOf(held, house)[1].doc, ...versionsIn(held, house).map(({ doc }) => doc)].map((doc) =>
      JSON.stringify(doc),
    );
  for (const doc of [HOUSE, worse, build('House', 1)]) expect(all).toContain(JSON.stringify(doc));
});

test('7: both commands are in the palette, and with the keyboard alone one gets to a version and back out', async ({
  studio,
  page,
}) => {
  const { house } = await twoBuilds(studio, page);
  const run = async (name) => {
    await studio.press('ControlOrMeta+k');
    await palette(page).getByRole('combobox').fill(name);
    await studio.press('Enter');
  };
  await run('Save a version');
  await applyForm(page);
  await until(async () => (await studio.diag()).toast).toBe('Version saved');
  await run('Versions');
  const [kept] = versionsIn(await everything(page), house);
  await studio.zone(`lib:version:${kept.id}`);
  for (let i = 0; i < 12 && (await studio.diag()).focus !== `lib:version:${kept.id}`; i++) await studio.press('Tab');
  await studio.press('Enter');
  await studio.zone(`lib:revert:${kept.id}`);
  expect((await studio.diag()).focus).toBe('lib:back');
  await studio.press('Escape');
  await studio.zone(`lib:version:${kept.id}`);
  await studio.press('Escape');
  await studio.zone('lib:versions:plate');
  await studio.press('Escape');
  await studio.zone('lib:tab:builds');
  await studio.press('Escape');
  await studio.until((d) => d.modal === null, 'My builds to close');
});

test('7: without a library, and with nothing on the plate, the commands say why there is no version', async ({
  studio,
  page,
}) => {
  await studio.open();
  const run = async (name) => {
    await studio.press('ControlOrMeta+k');
    await palette(page).getByRole('combobox').fill(name);
    await studio.press('Enter');
  };
  await studio.until((d) => d.library.state === 'ready', 'the library');
  await run('Versions');
  await until(async () => (await studio.diag()).toast).toBe('There is nothing here to keep yet.');
  await refuseLibrary(page);
  await studio.reload();
  await studio.until((d) => d.library.state === 'unavailable', 'the library to be refused');
  await placeBrick(studio, 0, 0);
  for (const name of ['Versions', 'Save a version']) {
    await run(name);
    await until(async () => (await studio.diag()).toast).toMatch(/^This window cannot keep a library/);
    await studio.page.waitForTimeout(3600);
  }
});

test('6: an assistant saves a version, lists them and restores one, and is told first what would happen', async ({
  studio,
  page,
}) => {
  await listenForTools(page);
  const { castle, house } = await twoBuilds(studio, page);
  const tool = (input) => call(studio, 'edit_brick_library', input),
    all = async () => {
      const { project, history } = await studio.diag();
      return JSON.stringify([await everything(page), project, history]);
    };
  const doc = await edit(studio);
  await inLibrary(studio, page, house, doc);
  await studio.page.waitForTimeout(600);
  let before = await all();
  expect(await tool({ action: 'save_version', label: 'Roof', dry_run: true })).toEqual({ ok: true, refused: null });
  expect(await all()).toBe(before);
  const saved = await tool({ action: 'save_version', label: ' Roof ' });
  expect(saved).toEqual({
    ok: true,
    refused: null,
    build: { id: house, name: 'House', pieces: 3 },
    version: expect.any(String),
  });
  const { versions } = await call(studio, 'list_brick_builds', { versions_of: house });
  expect(versions.map(({ label, reason, pieces }) => [label, reason, pieces])).toEqual([
    ['Roof', 'manual', 3],
    [null, 'opened', 2],
  ]);
  expect(versions[0].time).toMatch(/^\d{4}-\d\d-\d\dT/);
  expect(await call(studio, 'list_brick_builds', { versions_of: castle })).toEqual({ versions: [] });
  before = await all();
  const start = versions[1].id;
  expect(await tool({ action: 'restore_version', version: start, dry_run: true })).toEqual({ ok: true, refused: null });
  const refusals = [
    [{ action: 'restore_version' }, /^Give the id of a version/],
    [{ action: 'restore_version', version: 7 }, /^Give the id of a version/],
    [{ action: 'restore_version', version: 'nowhere' }, 'This version is no longer in your library.'],
    [{ action: 'restore_version', version: start, id: house }, /Leave the id out/],
    [{ action: 'restore_version', version: versions[0].id }, /^This version is the same/],
    [{ action: 'save_version', id: castle }, /Open the other one first/],
    [{ action: 'save_version', label: ' ' }, /^Give the version a label/],
    [{ action: 'save_version', label: 'x'.repeat(61) }, /60 characters/],
    [{ action: 'save_version', name: 'Roof' }, /^A name does not say/],
    [{ action: 'open', id: castle, version: start }, 'Only restore_version takes a version.'],
    [{ action: 'rename', name: 'Hut', label: 'Roof' }, 'Only save_version takes a label.'],
  ];
  for (const [input, why] of refusals)
    for (const dry_run of [true, false])
      expect(await tool({ ...input, dry_run }), JSON.stringify(input)).toEqual({
        ok: false,
        refused: typeof why === 'string' ? why : expect.stringMatching(why),
      });
  expect(await call(studio, 'list_brick_builds', { versions_of: 'nowhere' })).toEqual({
    refused: 'This build is no longer in your library.',
  });
  for (const input of [{ versions_of: 7 }, { versions_of: house, id: house }])
    expect(await call(studio, 'list_brick_builds', input)).toEqual({ refused: expect.any(String) });
  expect(await all()).toBe(before);
  expect(await tool({ action: 'restore_version', version: start })).toEqual({
    ok: true,
    refused: null,
    build: { id: house, name: 'House', pieces: 2 },
  });
  const back = await studio.diag();
  expect([back.project, back.undoLabel]).toEqual([HOUSE, 'Restore version']);
  await fillDisk(page);
  expect(await tool({ action: 'save_version' })).toEqual({ ok: false, refused: expect.any(String) });
});
