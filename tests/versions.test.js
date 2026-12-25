// Versions of a build: when one is kept, what is in it, how many stay, what restoring one does, and that no build pays for
// a version that could not be written. The contract is .buildloop/spec/cad-19.md. How it looks is in e2e/versions.spec.js,
// and a random session over all of it in tests/versions-random.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Library, memoryStore } from '../dist/src/library.js';
import { versionDue } from '../dist/src/keep.js';
import {
  MINUTE,
  build,
  browser,
  tab,
  add,
  edit,
  stored,
  versionsOf,
  turns,
  refusedAs,
  FULL_DISK,
  BROKEN,
} from './support/tabs.js';

const reasons = (versions) => versions.map(({ reason }) => reason);
const text = JSON.stringify;
const OTHER_TAB = ' (from another tab)',
  CHANGED = 'This build was also changed in another tab. That copy is in Versions.',
  APART = 'Another tab is still changing this build, so what is on your plate goes on as a build of its own.',
  NO_ROOM = 'This device is out of room, so no version was kept just now. Your build is saved.';
const writesVersion = (ops) => ops.some((op) => op.put === 'versions');
const fullForVersions = (ops) => (writesVersion(ops) ? FULL_DISK : null);

// House in the library and on the plate, as an earlier visit left it.
async function house(shared = browser(), pieces = 2) {
  const { id } = await shared.library.create({ doc: build('House', pieces) });
  await shared.library.open(id);
  return { shared, id, studio: await tab(shared) };
}

// --- The library ---

function shelf() {
  let time = 0,
    ids = 0;
  const store = memoryStore();
  return { store, library: new Library(store, { now: () => (time += 1000), id: () => `v${++ids}` }) };
}

test('a save can keep what it writes over as a version, in one batch and as made before it', async () => {
  const { library, store } = shelf(),
    { id } = await library.create({ doc: build('House', 2) }),
    batches = [],
    { batch } = store;
  store.batch = (ops) => (batches.push(ops), batch(ops));
  let seen;
  const keep = (doc) => {
    seen = doc;
    return [
      { doc: build('House', 1), reason: 'opened' },
      { doc, reason: 'elsewhere' },
    ];
  };
  const saved = await library.save(id, build('House', 3), { keep });
  assert.equal(batches.length, 1);
  assert.deepEqual(seen, build('House', 2));
  const [newer, older] = await library.versions(id);
  assert.deepEqual([newer.reason, newer.pieces, older.reason, older.pieces], ['elsewhere', 2, 'opened', 1]);
  assert.ok(older.time < newer.time && newer.time < saved.modified);
  assert.deepEqual((await library.version(newer.id)).doc, build('House', 2));
  assert.deepEqual((await library.version(older.id)).doc, build('House', 1));
  assert.deepEqual((await library.read(id)).doc, build('House', 3));
  // The clock goes on from there.
  assert.ok((await library.save(id, build('House', 4))).modified > saved.modified);
});

test('with a clock that stands still, versions of a save still come after the change before them and before the save', async () => {
  let ids = 0;
  const library = new Library(memoryStore(), { now: () => 5000, id: () => `v${++ids}` }),
    { id } = await library.create({ doc: build('House', 2) }),
    { modified: before } = await library.read(id),
    entries = (doc) => ['opened', 'elsewhere'].map((reason) => ({ doc, reason })),
    { modified: after } = await library.save(id, build('House', 3), { keep: entries }),
    times = (await library.versions(id)).map(({ time }) => time).reverse();
  assert.deepEqual([before, ...times, after], [before, before + 1, before + 2, before + 3]);
});

test('a save that keeps nothing, or whose build is missing, is a save like any other', async () => {
  const { library, store } = shelf(),
    { id } = await library.create({ doc: build('House', 2) });
  await library.save(id, build('House', 3), { keep: () => [] });
  await store.batch([{ delete: 'meta', key: `project:${id}` }]);
  await library.save(id, build('House', 4), { keep: () => assert.fail('there is nothing to keep') });
  assert.deepEqual(await library.versions(id), []);
  assert.equal((await library.read(id)).pieces, 4);
});

test('versions kept by a save count among the twenty, and the start of the sitting stays outside them', async () => {
  const { library, store } = shelf(),
    { id } = await library.create({ doc: build('House', 1) }),
    named = await library.snapshot(id, { label: 'Mine', reason: 'manual' });
  await library.save(id, build('House', 2), { keep: (doc) => [{ doc, reason: 'opened' }] });
  for (let i = 0; i < 25; i++) await library.save(id, build('House', 3), { keep: (doc) => [{ doc, reason: 'auto' }] });
  const versions = await library.versions(id);
  assert.equal(versions.length, 22);
  assert.equal(versions.at(-1).id, named.id);
  assert.equal(versions.at(-2).reason, 'opened');
  assert.equal(versions.filter(({ reason }) => reason === 'auto').length, 20);
  // Nothing of the dropped ones is left behind.
  assert.equal((await store.all('meta')).filter((record) => record.id.startsWith('doc:')).length, 22);
});

test('a version of the doc that is given has that and its pieces, and one that may be taken back drops none', async () => {
  const { library, store } = shelf(),
    { id } = await library.create({ doc: build('House', 1) });
  for (let i = 0; i < 20; i++) await library.snapshot(id, { reason: 'auto' });
  const before = await library.versions(id),
    kept = await library.snapshot(id, { reason: 'before-restore', doc: build('House', 7), trim: false });
  assert.equal(kept.pieces, 7);
  assert.deepEqual((await library.version(kept.id)).doc, build('House', 7));
  assert.deepEqual((await library.versions(id)).slice(1), before);
  await library.dropVersion(kept.id);
  await library.dropVersion(kept.id);
  assert.deepEqual(await library.versions(id), before);
  assert.equal((await store.all('meta')).filter((record) => record.id.startsWith('doc:')).length, 20);
  await library.snapshot(id, { reason: 'before-restore', trim: false });
  await library.trim(id);
  await library.trim(id);
  assert.equal((await library.versions(id)).length, 20);
  await assert.rejects(library.snapshot('nobody', { doc: build() }), refusedAs('gone'));
});

// --- When one is due ---

test('a version is due at the first change of a sitting and after every ten minutes of work', () => {
  const now = 100 * MINUTE,
    fresh = { start: 'as it was', begun: false, last: null, text: 'changed', now };
  assert.equal(versionDue(fresh), 'opened');
  assert.equal(versionDue({ ...fresh, text: 'as it was' }), null, 'nothing has changed yet');
  assert.equal(versionDue({ ...fresh, start: null }), null, 'it started as an empty plate');
  const at = (minutes) => versionDue({ ...fresh, begun: true, last: now - minutes * MINUTE });
  assert.equal(at(0), null);
  assert.equal(at(9.99), null);
  assert.equal(at(10), 'auto');
  assert.equal(at(500), 'auto');
  assert.equal(at(-9), null, 'a clock that was set back');
  assert.equal(at(-10), 'auto', 'and one that was set back far does not stop them for long');
  // One that could not be written is tried again, and not with every save.
  assert.equal(versionDue({ ...fresh, last: now - 9 * MINUTE }), null);
  assert.equal(versionDue({ ...fresh, last: now - 10 * MINUTE }), 'opened');
});

test('the first change of a sitting keeps the build as it was opened, once', async () => {
  const { shared, id, studio } = await house();
  assert.deepEqual(await versionsOf(shared, id), [], 'looking keeps nothing');
  await edit(studio);
  await edit(studio);
  const versions = await versionsOf(shared, id);
  assert.deepEqual(reasons(versions), ['opened']);
  assert.deepEqual(versions[0].doc, build('House', 2));
  assert.equal(versions[0].pieces, 2);
  // The next sitting begins with what this one left.
  const last = studio.doc();
  studio.close();
  const next = await tab(shared);
  await edit(next);
  const [newest, ...others] = await versionsOf(shared, id);
  assert.deepEqual([newest.reason, newest.doc], ['opened', last]);
  assert.equal(others.length, 1);
});

test('every ten minutes of work keeps the build as it was before the edit that comes then', async () => {
  const { shared, id, studio } = await house();
  await edit(studio);
  shared.time += 9 * MINUTE;
  const good = await edit(studio);
  assert.equal((await versionsOf(shared, id)).length, 1);
  shared.time += 2 * MINUTE;
  // The edit that spoils it is not in it.
  for (const { id } of studio.doc().bricks) studio.model.remove(id);
  await studio.keeper.flush();
  const versions = await versionsOf(shared, id);
  assert.deepEqual(reasons(versions), ['auto', 'opened']);
  assert.deepEqual(versions[0].doc, good);
  // An empty build is not worth a version.
  shared.time += 11 * MINUTE;
  await edit(studio);
  assert.equal((await versionsOf(shared, id)).length, 2);
});

test('a build from a file is kept as it came at its first change, and one from an empty plate has no such version', async () => {
  const shared = browser(),
    studio = await tab(shared);
  await edit(studio);
  await edit(studio);
  assert.deepEqual(await versionsOf(shared, studio.keeper.project), []);
  await studio.keeper.openNew(build('Boat', 3));
  await edit(studio);
  const versions = await versionsOf(shared, studio.keeper.project);
  assert.deepEqual([reasons(versions), versions[0].doc], [['opened'], build('Boat', 3)]);
});

test('an edit the last visit still owed is given to the library first, and is how this sitting begins', async () => {
  const { shared, id, studio } = await house();
  studio.doors.refuse = () => BROKEN;
  const owed = add(studio);
  studio.close();
  const next = await tab(shared);
  assert.deepEqual((await shared.library.read(id)).doc, owed);
  assert.deepEqual(await versionsOf(shared, id), []);
  await edit(next);
  const versions = await versionsOf(shared, id);
  assert.deepEqual([reasons(versions), versions[0].doc], [['opened'], owed]);
});

test('a build opened again in the same visit goes on with its sitting', async () => {
  const { shared, id, studio } = await house();
  await edit(studio);
  await studio.keeper.openNew(build('Boat', 3));
  await studio.keeper.openProject(id);
  await edit(studio);
  assert.deepEqual(reasons(await versionsOf(shared, id)), ['opened']);
});

// --- A device with no room, and a library that fails ---

test('a version that has no room never keeps the build from being saved, and is said once', async () => {
  const { shared, id, studio } = await house();
  studio.doors.refuse = fullForVersions;
  const doc = await edit(studio);
  assert.deepEqual((await shared.library.read(id)).doc, doc);
  assert.deepEqual(await versionsOf(shared, id), []);
  assert.deepEqual(studio.said, [NO_ROOM]);
  assert.equal(studio.keeper.failures, 0);
  assert.equal(
    studio.status.findLast((line) => line !== null),
    'Saved on this device',
  );
  // It is not tried again with every save, and once there is room the start of the sitting is kept after all.
  const asked = studio.doors.batches.length;
  await edit(studio);
  studio.doors.refuse = () => null;
  await edit(studio);
  assert.deepEqual(await versionsOf(shared, id), []);
  assert.ok(studio.doors.batches.length > asked);
  shared.time += 10 * MINUTE;
  await edit(studio);
  const versions = await versionsOf(shared, id);
  assert.deepEqual([reasons(versions), versions[0].doc], [['opened'], build('House', 2)]);
  assert.deepEqual(studio.said, [NO_ROOM]);
});

test('where the build has no room either, nothing is said of versions, and the build is saved once there is some', async () => {
  const { shared, id, studio } = await house();
  studio.doors.refuse = () => FULL_DISK;
  const doc = await edit(studio);
  assert.ok(!studio.said.includes(NO_ROOM));
  assert.deepEqual((await shared.library.read(id)).doc, build('House', 2));
  studio.doors.refuse = () => null;
  studio.keeper.autosave();
  await studio.keeper.flush();
  assert.deepEqual((await shared.library.read(id)).doc, doc);
});

test('a version refused for whatever reason costs the build nothing, and only want of room is called that', async () => {
  const { shared, id, studio } = await house();
  studio.doors.refuse = (ops) => (writesVersion(ops) ? BROKEN : null);
  const doc = await edit(studio);
  assert.deepEqual((await shared.library.read(id)).doc, doc);
  assert.deepEqual(studio.said, []);
});

test('a save with a version whose answer is lost is found, and not made twice', async () => {
  const { shared, id, studio } = await house();
  studio.doors.lose = BROKEN;
  const doc = await edit(studio);
  assert.deepEqual((await shared.library.read(id)).doc, doc);
  assert.deepEqual(reasons(await versionsOf(shared, id)), ['opened']);
  assert.equal((await shared.library.list()).length, 1);
  assert.deepEqual(studio.said, []);
});

// --- Two tabs ---

test('two tabs: the one that writes second keeps the other’s copy as a version, and says where it is', async () => {
  const { shared, id, studio: one } = await house(),
    two = await tab(shared);
  const theirs = await edit(one),
    mine = await edit(two);
  assert.equal(two.keeper.project, id);
  assert.deepEqual((await shared.library.read(id)).doc, mine);
  const versions = await versionsOf(shared, id);
  assert.deepEqual(reasons(versions), ['elsewhere', 'opened', 'opened']);
  assert.deepEqual(versions[0].doc, theirs);
  assert.deepEqual([one.said, two.said], [[], [CHANGED]]);
  assert.equal((await shared.library.list()).length, 1);
  // The first tab is shown the other’s work, and Undo has its own.
  assert.equal(await one.keeper.lookAgain(), 'updated');
  assert.deepEqual(one.doc(), mine);
  one.model.undo();
  assert.deepEqual(one.doc(), theirs);
});

test('two tabs that both go on without looking: each has its copy kept once, and then they part', async () => {
  const { shared, id, studio: one } = await house(),
    two = await tab(shared);
  for (let i = 0; i < 15; i++) {
    await edit(one);
    await edit(two);
  }
  const all = await shared.library.list();
  assert.equal(all.length, 2);
  assert.equal(all.find((project) => project.id !== id).name, 'House' + OTHER_TAB);
  const docs = await Promise.all(all.map(async (project) => text((await shared.library.read(project.id)).doc)));
  assert.deepEqual(new Set(docs), new Set([text(one.doc()), text(two.doc())]));
  assert.equal(reasons(await versionsOf(shared, id)).filter((reason) => reason === 'elsewhere').length, 2);
  assert.deepEqual([one.said, two.said].flat().sort(), [APART, CHANGED, CHANGED].sort());
});

test('two tabs with no room for the other’s copy: nothing is written over, and this build goes beside it', async () => {
  const { shared, id, studio: one } = await house(),
    two = await tab(shared);
  const theirs = await edit(one);
  two.doors.refuse = fullForVersions;
  const mine = await edit(two);
  assert.deepEqual((await shared.library.read(id)).doc, theirs);
  const other = (await shared.library.list()).find((project) => project.id !== id);
  assert.deepEqual((await shared.library.read(other.id)).doc, { ...mine, name: 'House' + OTHER_TAB });
  assert.ok(!two.said.includes(CHANGED));
});

test('two tabs with no room for anything: the first one’s work stays, and the second’s is saved once there is', async () => {
  const { shared, id, studio: one } = await house(),
    two = await tab(shared);
  const theirs = await edit(one);
  two.doors.refuse = () => FULL_DISK;
  const mine = await edit(two);
  assert.deepEqual((await shared.library.read(id)).doc, theirs);
  assert.deepEqual(two.said, []);
  two.doors.refuse = () => null;
  two.keeper.autosave();
  await two.keeper.flush();
  const docs = await Promise.all(
    (await shared.library.list()).map(async ({ id }) => (await shared.library.read(id)).doc),
  );
  assert.ok(docs.some((doc) => text(doc) === text(theirs)));
  assert.ok(docs.some((doc) => text(doc.bricks) === text(mine.bricks)));
});

test('two tabs: a tab closed while it writes over the other’s copy has lost neither by the next visit', async () => {
  for (const arrives of [true, false]) {
    const { shared, studio: one } = await house(),
      two = await tab(shared);
    const theirs = await edit(one);
    if (arrives) two.doors.after = () => two.close();
    else two.doors.refuse = (ops) => (writesVersion(ops) ? (two.close(), BROKEN) : null);
    const mine = add(two);
    two.keeper.autosave();
    await turns(20);
    await tab(shared);
    const docs = [];
    for (const { id } of await shared.library.list()) {
      docs.push((await shared.library.read(id)).doc);
      docs.push(...(await versionsOf(shared, id)).map(({ doc }) => doc));
    }
    for (const doc of [theirs, mine]) assert.ok(docs.some(({ bricks }) => text(bricks) === text(doc.bricks)));
  }
});

test('a copy this studio cannot open is never written over', async () => {
  const { shared, id, studio } = await house(),
    newer = build('House', 5, { version: 99 });
  await shared.library.save(id, newer);
  await edit(studio);
  assert.deepEqual((await shared.library.read(id)).doc, newer);
  assert.equal((await shared.library.list()).length, 2);
});

// --- By hand ---

test('saving a version writes the plate first and keeps exactly that, with a name or without', async () => {
  const { shared, id, studio } = await house(),
    doc = add(studio);
  const named = await studio.keeper.saveVersion('  Before the roof ');
  assert.deepEqual([named.label, named.reason, named.pieces], ['Before the roof', 'manual', 3]);
  assert.deepEqual((await shared.library.read(id)).doc, doc);
  assert.deepEqual((await shared.library.version(named.id)).doc, doc);
  const plain = await studio.keeper.saveVersion('   ');
  assert.equal(plain.label, null);
  assert.deepEqual(reasons(await studio.keeper.versions(id)), ['manual', 'manual', 'opened']);
});

test('saving a version keeps what is on this plate, also where another tab has saved since', async () => {
  const { shared, studio } = await house(),
    other = await tab(shared);
  await edit(other);
  const kept = await studio.keeper.saveVersion(null);
  assert.deepEqual((await shared.library.version(kept.id)).doc, build('House', 2));
});

test('saving a version is refused where the plate cannot be saved, where there is no room and where there is nothing', async () => {
  const { shared, studio } = await house();
  add(studio);
  studio.doors.refuse = () => FULL_DISK;
  const before = await stored(shared);
  await assert.rejects(studio.keeper.saveVersion('Mine'), refusedAs('unsaved'));
  assert.deepEqual(await stored(shared), before);
  studio.doors.refuse = () => null;
  studio.keeper.autosave();
  await studio.keeper.flush();
  studio.doors.refuse = fullForVersions;
  const later = await stored(shared);
  await assert.rejects(studio.keeper.saveVersion('Mine'), refusedAs('full'));
  assert.deepEqual(await stored(shared), later);
  await assert.rejects((await tab(browser())).keeper.saveVersion('Mine'), refusedAs('nothing'));
  const alone = await tab(browser(), { openStore: () => Promise.reject(new Error('No.')) });
  add(alone);
  await assert.rejects(alone.keeper.saveVersion('Mine'), refusedAs('unavailable'));
});

// --- Restoring ---

// House with three pieces on the plate, and a version of it with two.
async function twoStates() {
  const made = await house(),
    doc = await edit(made.studio),
    [version] = await versionsOf(made.shared, made.id);
  return { ...made, doc, version };
}
const plate = ({ model, doc }) => ({ doc: doc(), past: model.past.length, future: model.future.length });

test('restoring puts the version on the plate as one step, under the build’s own name, and keeps what was there', async () => {
  const { shared, id, studio, version } = await twoStates();
  await studio.keeper.rename(id, 'Villa');
  const before = studio.doc(),
    steps = studio.model.past.length;
  assert.deepEqual(await studio.keeper.restoreVersion(version.id), { id, name: 'Villa', pieces: 2 });
  assert.deepEqual(studio.doc(), { ...build('House', 2), name: 'Villa' });
  assert.equal(studio.model.past.length, steps + 1);
  assert.equal(studio.model.undoLabel, 'Restore version');
  await studio.keeper.flush();
  assert.deepEqual((await shared.library.read(id)).doc, studio.doc());
  const versions = await versionsOf(shared, id);
  assert.equal(versions[0].reason, 'before-restore');
  assert.deepEqual(versions[0].doc, before);
  assert.ok(versions.some((other) => other.id === version.id));
  studio.model.undo();
  await studio.keeper.flush();
  assert.deepEqual(studio.doc(), before);
  assert.deepEqual((await shared.library.read(id)).doc, before);
  assert.equal(studio.keeper.project, id);
  assert.deepEqual(studio.said, []);
});

test('restoring a version of a build that is not on the plate opens it first, and Undo goes back through both', async () => {
  const { shared, id, studio, doc, version } = await twoStates();
  await studio.keeper.openNew(build('Boat', 4));
  await studio.keeper.flush();
  const boat = studio.keeper.project,
    before = await stored(shared);
  assert.equal((await studio.keeper.versions(id)).length, 1);
  assert.deepEqual((await studio.keeper.version(version.id)).doc, build('House', 2));
  assert.deepEqual(await stored(shared), before, 'looking opens nothing and writes nothing');
  await studio.keeper.restoreVersion(version.id);
  await studio.keeper.flush();
  assert.equal(studio.keeper.project, id);
  assert.deepEqual((await shared.library.read(id)).doc, build('House', 2));
  assert.deepEqual((await shared.library.read(boat)).doc, build('Boat', 4));
  assert.deepEqual((await versionsOf(shared, id))[0].doc, doc);
  studio.model.undo();
  await studio.keeper.flush();
  assert.deepEqual((await shared.library.read(id)).doc, doc);
  studio.model.undo();
  assert.deepEqual(studio.doc(), build('Boat', 4));
});

test('a refused restore changes nothing: not the plate, not its history, not the store', async () => {
  const cases = {
    full: ({ studio }) => (studio.doors.refuse = fullForVersions),
    storage: ({ studio }) => (studio.doors.refuse = (ops) => (writesVersion(ops) ? BROKEN : null)),
    'storage, though it was written': ({ studio }) => (studio.doors.lose = BROKEN),
    gone: ({ shared, version }) => shared.library.dropVersion(version.id),
    'gone with its build': ({ shared, id }) => shared.library.forget(id),
  };
  for (const [name, spoil] of Object.entries(cases))
    for (const there of [true, false]) {
      const states = await twoStates(),
        { shared, studio, version } = states;
      if (!there) await studio.keeper.openNew(build('Boat', 4));
      await studio.keeper.flush();
      // The oldest of a full twenty, which one more would push out.
      for (let i = 0; i < 20 && name !== 'gone with its build'; i++)
        await shared.library.snapshot(states.id, { reason: 'auto' });
      await spoil(states);
      const before = [await stored(shared), plate(studio)];
      await assert.rejects(studio.keeper.restoreVersion(version.id), refusedAs(name.split(/,| /)[0]), name);
      await turns(5);
      assert.deepEqual(
        [await stored(shared), plate(studio)],
        before,
        `${name}, ${there ? 'on the plate' : 'elsewhere'}`,
      );
    }
});

test('a version that does not open, a later studio’s, and the one that is on the plate already are refused', async () => {
  const { shared, id, studio } = await twoStates();
  const twice = build('House', 1);
  twice.bricks.push({ ...twice.bricks[0] });
  const versions = {
    'version-refused': await shared.library.snapshot(id, { doc: twice }),
    'version-newer': await shared.library.snapshot(id, { doc: build('House', 1, { version: 99 }) }),
    same: await shared.library.snapshot(id, { doc: { ...studio.doc(), name: 'An old name' } }),
  };
  const before = [await stored(shared), plate(studio)];
  for (const [code, version] of Object.entries(versions)) {
    await assert.rejects(studio.keeper.mayRestore(version.id), refusedAs(code));
    await assert.rejects(studio.keeper.restoreVersion(version.id), refusedAs(code));
  }
  for (const code of ['version-refused', 'version-newer'])
    await assert.rejects(studio.keeper.openVersion(versions[code].id), refusedAs(code));
  assert.deepEqual([await stored(shared), plate(studio)], before);
});

test('a restore the library does not answer in time is not done later either', async () => {
  const { shared, studio, version } = await twoStates(),
    before = [await stored(shared), plate(studio)];
  // While it is read, and while the copy of the plate is written.
  for (const writing of [false, true]) {
    let refused;
    if (writing) studio.doors.after = () => studio.later(5000);
    else studio.doors.shut();
    const restore = studio.keeper.restoreVersion(version.id).catch((err) => (refused = err.code));
    if (!writing) {
      await turns(5);
      studio.later(5000);
    }
    await restore;
    assert.equal(refused, 'late');
    studio.doors.open();
    await turns(20);
    assert.deepEqual([await stored(shared), plate(studio)], before);
  }
});

test('an edit made while a restore is under way is in the version that is kept, and in Undo', async () => {
  const { shared, id, studio, version } = await twoStates();
  let mine;
  studio.doors.after = () => (mine = add(studio));
  await studio.keeper.restoreVersion(version.id);
  await studio.keeper.flush();
  assert.deepEqual(studio.doc(), build('House', 2));
  const versions = await versionsOf(shared, id);
  assert.deepEqual(reasons(versions).filter((reason) => reason === 'before-restore').length, 1);
  assert.deepEqual(versions.find(({ reason }) => reason === 'before-restore').doc, mine);
  studio.model.undo();
  assert.deepEqual(studio.doc(), mine);
});

test('a restore nobody wants any more changes nothing, whenever that is', async () => {
  const { shared, studio, version } = await twoStates(),
    before = [await stored(shared), plate(studio)];
  assert.equal(await studio.keeper.restoreVersion(version.id, { wanted: () => false }), null);
  let wanted = true;
  studio.doors.after = () => (wanted = false);
  assert.equal(await studio.keeper.restoreVersion(version.id, { wanted: () => wanted }), null);
  await turns(5);
  assert.deepEqual([await stored(shared), plate(studio)], before);
});

test('restoring over what another tab saved meanwhile keeps that as a version too', async () => {
  const { shared, id, studio, version } = await twoStates(),
    other = await tab(shared),
    theirs = await edit(other);
  await studio.keeper.restoreVersion(version.id);
  await studio.keeper.flush();
  assert.deepEqual((await shared.library.read(id)).doc, build('House', 2));
  assert.ok((await versionsOf(shared, id)).some(({ doc }) => text(doc) === text(theirs)));
  assert.deepEqual(studio.said, [CHANGED]);
});

test('restoring again and again keeps no more than the twenty and the start of the sitting', async () => {
  const { shared, id, studio, version } = await twoStates();
  for (let i = 0; i < 26; i++) {
    const [newest] = await studio.keeper.versions(id);
    await studio.keeper.restoreVersion(i % 2 ? newest.id : version.id);
    await studio.keeper.flush();
    await turns();
  }
  assert.equal((await versionsOf(shared, id)).length, 21);
});

test('a version opens as a build of its own, and the one it is of stays as it is', async () => {
  const { shared, id, studio, doc, version } = await twoStates();
  await shared.library.create({ doc: build('House copy', 1) });
  const opened = await studio.keeper.openVersion(version.id);
  await studio.keeper.flush();
  assert.equal(opened.name, 'House copy 2');
  assert.notEqual(studio.keeper.project, id);
  assert.deepEqual(studio.doc(), { ...build('House', 2), name: 'House copy 2' });
  assert.deepEqual((await shared.library.read(id)).doc, doc);
  assert.equal((await versionsOf(shared, id)).length, 1);
  studio.model.undo();
  assert.deepEqual(studio.doc(), doc);
  // With no room for it nothing changes.
  studio.doors.refuse = () => FULL_DISK;
  const before = [await stored(shared), plate(studio)];
  await assert.rejects(studio.keeper.openVersion(version.id), refusedAs('full'));
  assert.deepEqual([await stored(shared), plate(studio)], before);
});
