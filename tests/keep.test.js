// Where the studio keeps its builds: the opening table, the steps of saving, the build nobody can open and the rules for
// two tabs, against a stand-in for localStorage with a quota, a library in memory and a store that fails on demand.
// The contract is .buildloop/spec/cad-17.md. e2e/library-wiring.spec.js has the same studio in a real browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Keeper, hashOf, isEmpty, keptTexts, markText, opening, readMark } from '../dist/src/keep.js';
import { verdict, withText } from '../dist/src/keep.js';
import { Library, LibraryError, memoryStore } from '../dist/src/library.js';
import { Model } from '../dist/src/model.js';

const build = (name = 'House', pieces = 2, extra = {}) => ({
  format: 'bricklab',
  version: 1,
  name,
  bricks: Array.from({ length: pieces }, (_, i) => ({
    id: `${name}-${i}`,
    part: 'b24',
    x: 0,
    y: i * 3,
    z: 0,
    r: 0,
    color: '#f4c747',
  })),
  ...extra,
});

// --- Small things the decisions stand on ---

test('a text and its smallest change have different hashes, and every hash is as long as every other', () => {
  const text = JSON.stringify(build('House', 40));
  const seen = new Set();
  for (let i = 0; i < text.length; i++)
    seen.add(hashOf(text.slice(0, i) + String.fromCharCode(0x2603) + text.slice(i + 1)));
  for (const other of ['', 'a', 'b', 'ab', 'ba', text, text + ' ', '\ud83e', '\udd16']) seen.add(hashOf(other));
  assert.equal(seen.size, text.length + 9);
  for (const hash of seen) assert.match(hash, /^[0-9a-f]{16}$/);
  assert.equal(hashOf(text), hashOf(JSON.stringify(build('House', 40))));
});

test('an empty build is one with no pieces, groups, parameters, patterns or fields this studio does not know', () => {
  assert.equal(isEmpty(build('Untitled build', 0)), true);
  assert.equal(isEmpty(build('A name is no work', 0)), true);
  assert.equal(isEmpty(build('House', 0, { assemblies: [], parameters: [], features: [] })), true);
  assert.equal(isEmpty(build('House', 1)), false);
  assert.equal(isEmpty(build('House', 0, { assemblies: [{ id: 'g', name: 'Group' }] })), false);
  assert.equal(isEmpty(build('House', 0, { parameters: [{ name: 'gap', expr: '2' }] })), false);
  assert.equal(isEmpty(build('House', 0, { features: [{ id: 'f' }] })), false);
  assert.equal(isEmpty(build('House', 0, { plate: '48' })), false);
});

test('a mark comes back as it was written, and every mark takes the same room', () => {
  const marks = [
    { project: null, hash: hashOf('a'), seen: null, owed: false, stale: false, sent: null, by: null },
    {
      project: '00000000-0000-4000-8000-000000000000',
      hash: hashOf('b'),
      seen: 8.64e15,
      owed: false,
      stale: false,
      sent: hashOf('c'),
      by: '00000000',
    },
    {
      project: '00000000-0000-4000-8000-000000000000',
      hash: hashOf('b'),
      seen: 8.64e15,
      owed: false,
      stale: false,
      sent: hashOf('c'),
      by: '00000000',
      next: '00000000-0000-4000-8000-000000000000',
    },
    { project: 'id-1', hash: hashOf('d'), seen: 0, owed: true, stale: true, sent: null, by: 'a tab' },
  ];
  for (const mark of marks) assert.deepEqual(readMark(markText(mark)), mark);
  assert.equal(new Set(marks.map((mark) => markText(mark).length)).size, 1);
});

test('a mark that is missing, damaged or something else altogether is no mark', () => {
  for (const text of [null, '', '{', 'null', '7', '[]', '{}', '{"hash":7}', '"mark"'])
    assert.equal(readMark(text), null);
});

test('of what a mark says only what it can mean is believed, and what it leaves out counts as not in the library', () => {
  const hash = hashOf('text');
  assert.deepEqual(readMark(JSON.stringify({ hash, project: 7, seen: 'yesterday', stale: 'yes', sent: {}, by: 8 })), {
    project: null,
    hash,
    seen: null,
    owed: true,
    stale: false,
    sent: null,
    by: null,
  });
});

test('the kept texts are read as they were written, and damage among them hides none of the others', () => {
  const list = [
    { at: 1, text: 'one' },
    { at: 2, text: 'two', owed: { project: null, seen: null, sent: null } },
  ];
  assert.deepEqual(keptTexts(JSON.stringify(list)), list);
  assert.deepEqual(keptTexts(JSON.stringify([null, 7, { at: 3 }, ...list, { text: 8 }])), list);
  for (const text of [null, '', '{', '{}', '7', 'null']) assert.deepEqual(keptTexts(text), []);
});

test('a text nobody can open is kept once, newest last, and the oldest beyond three is let go', () => {
  let list = [];
  for (const text of ['a', 'b', 'a', 'c']) list = withText(list, { at: list.length, text });
  assert.deepEqual(
    list.map((entry) => entry.text),
    ['a', 'b', 'c'],
  );
  list = withText(list, { at: 9, text: 'd' });
  assert.deepEqual(
    list.map((entry) => entry.text),
    ['b', 'c', 'd'],
  );
});

test('builds that wait among the kept texts for the library push none of the others out, and nothing pushes them out', () => {
  const owed = { project: 'p', seen: 1, sent: null };
  let list = ['a', 'b', 'c'].reduce((all, text, at) => withText(all, { at, text }), []);
  for (let i = 0; i < 5; i++) list = withText(list, { at: 10 + i, text: `build ${i}`, owed });
  assert.equal(list.length, 8);
  // The same build again, for the same project, is the same entry.
  assert.equal(withText(list, { at: 20, text: 'build 0', owed }), list);
  assert.equal(withText(list, { at: 20, text: 'build 0', owed: { ...owed, project: 'q' } }).length, 9);
  list = withText(list, { at: 30, text: 'd' });
  assert.deepEqual(
    list.map((entry) => entry.text),
    ['b', 'c', 'build 0', 'build 1', 'build 2', 'build 3', 'build 4', 'd'],
  );
});

// --- What becomes of a build this studio wrote ---

test('two tabs that wait with the same build have one entry between them, and it is neither one’s to take away', () => {
  const owed = { project: 'p', seen: 1, sent: null, stale: false };
  const one = withText([], { at: 1, text: 'a', owed: { ...owed, by: 'one' } });
  assert.equal(withText(one, { at: 2, text: 'a', owed: { ...owed, by: 'one' } }), one);
  const both = withText(one, { at: 2, text: 'a', owed: { ...owed, by: 'two' } });
  assert.deepEqual(both, [{ at: 1, text: 'a', owed: { ...owed, by: null } }]);
  assert.equal(withText(both, { at: 3, text: 'a', owed: { ...owed, by: 'one' } }), both);
});

const MARK = { project: 'p', hash: 'here', seen: 5, owed: false, stale: false, sent: null, by: 'before' };
const VERDICTS = [
  // what the mark says, what the library has, what becomes of the build
  ['the library lacks the project', {}, null, 'new'],
  ['the library lacks the project and the build is owed to it', { owed: true }, null, 'new'],
  ['nothing is owed and nobody touched the project', {}, { modified: 5, hash: 'here' }, 'there'],
  ['nothing is owed and the project was changed since', {}, { modified: 6, hash: 'other' }, 'library'],
  ['the build is owed and nobody touched the project', { owed: true }, { modified: 5, hash: 'older' }, 'save'],
  ['the build is owed and arrived all the same', { owed: true }, { modified: 6, hash: 'here' }, 'there'],
  [
    'the build is owed and the one sent before it arrived without the mark hearing of it',
    { owed: true, sent: 'before' },
    { modified: 6, hash: 'before' },
    'save',
  ],
  [
    'the build is owed and somebody else has worked on the project',
    { owed: true },
    { modified: 6, hash: 'other' },
    'fork',
  ],
  [
    'the build is owed and somebody else has worked on the project since another was sent',
    { owed: true, sent: 'before' },
    { modified: 6, hash: 'other' },
    'fork',
  ],
  ['the mirror fell behind', { stale: true }, { modified: 5, hash: 'later' }, 'library'],
  [
    'the mirror fell behind and the project was changed since',
    { stale: true },
    { modified: 7, hash: 'other' },
    'library',
  ],
  [
    'the mirror fell behind, and the later state never reached the library',
    { stale: true, owed: true, sent: 'later' },
    { modified: 5, hash: 'older' },
    'save',
  ],
  [
    'the mirror fell behind, and the later state did reach the library',
    { stale: true, owed: true, sent: 'later' },
    { modified: 6, hash: 'later' },
    'library',
  ],
  [
    'the mirror fell behind, and somebody else has worked on the project',
    { stale: true, owed: true, sent: 'later' },
    { modified: 6, hash: 'other' },
    'fork',
  ],
];
for (const [when, mark, held, becomes] of VERDICTS)
  test(`a build of this studio's own, when ${when}: ${becomes}`, () => {
    assert.equal(verdict({ ...MARK, ...mark }, held), becomes);
  });

// --- The opening table ---

const here = { modified: 5, hash: 'here', opens: true },
  // The project as another tab left it, and the same where the studio cannot open what was left there.
  newer = { modified: 6, hash: 'other', opens: true },
  shut = { ...newer, opens: false };
const ROWS = [
  // the row, what the mirror holds, its mark, what the library answers, what opens, what is written
  [1, 'none', null, 'unavailable', 'empty', null],
  [2, 'none', null, { named: null, current: here }, 'current', null],
  [3, 'none', null, { named: null, current: null }, 'empty', null],
  ['4a', 'build', {}, { named: here, current: here }, 'mirror', null],
  ['4a', 'build', { owed: true }, { named: here, current: here }, 'mirror', 'save'],
  ['4a', 'build', { owed: true }, { named: newer, current: null }, 'mirror', 'fork'],
  ['4a', 'build', {}, { named: newer, current: null }, 'named', null],
  ['4a', 'build', { stale: true }, { named: { ...here, hash: 'later' }, current: null }, 'named', null],
  ['4b', 'build', {}, { named: null, current: here }, 'mirror', 'new'],
  ['4b', 'build', { project: null, owed: true }, { named: null, current: here }, 'mirror', 'new'],
  ['4b', 'build', { stale: true }, { named: null, current: here }, 'mirror', 'new'],
  [5, 'build', null, { named: null, current: here }, 'mirror', 'adopt'],
  [6, 'build', {}, 'unavailable', 'mirror', null],
  [6, 'build', null, 'unavailable', 'mirror', null],
  [6, 'build', { stale: true }, 'unavailable', 'mirror', null],
  [7, 'refused', null, { named: null, current: here }, 'current', 'adopt'],
  [7, 'refused', null, { named: null, current: null }, 'empty', 'adopt'],
  [7, 'refused', {}, { named: shut, current: here }, 'current', null],
  [7, 'refused', { owed: true }, { named: here, current: here }, 'current', 'save'],
  [7, 'refused', { owed: true }, { named: newer, current: here }, 'current', 'fork'],
  [7, 'refused', { owed: true }, { named: null, current: here }, 'current', 'new'],
  [7, 'refused', {}, { named: newer, current: here }, 'named', null],
  [8, 'refused', null, 'unavailable', 'empty', 'keep'],
  [8, 'refused', {}, 'unavailable', 'empty', 'keep'],
  [9, 'none', null, { named: null, current: shut }, 'empty', null],
  // The mirror has an older state that does open, and that is better than an empty plate.
  [9, 'build', {}, { named: shut, current: shut }, 'mirror', null],
  [9, 'build', { stale: true }, { named: shut, current: shut }, 'mirror', null],
  [7, 'refused', {}, { named: shut, current: shut }, 'empty', null],
  // An empty build that this studio did not leave on the plate is no build: 0.12 writes one when it was only looked at.
  [1, 'empty', null, 'unavailable', 'empty', null],
  [2, 'empty', null, { named: null, current: here }, 'current', null],
  [3, 'empty', null, { named: null, current: null }, 'empty', null],
  [9, 'empty', null, { named: null, current: shut }, 'empty', null],
  // One that it did leave there stays, also where the library has a current project.
  ['4b', 'empty', { project: null }, { named: null, current: here }, 'mirror', null],
  ['4b', 'empty', {}, { named: null, current: here }, 'mirror', null],
  [6, 'empty', { project: null }, 'unavailable', 'mirror', null],
  // All its pieces were deleted: that is the build now.
  ['4a', 'empty', {}, { named: here, current: here }, 'mirror', null],
  ['4a', 'empty', { owed: true }, { named: here, current: here }, 'mirror', 'save'],
];
// The mirror could not be written when the plate went on to another project, and the mark says which.
const NEXT = [
  ['4a', 'build', {}, { named: here, current: here, next: here }, 'next', null],
  ['4a', 'build', { owed: true }, { named: here, current: here, next: here }, 'next', 'save'],
  ['4a', 'build', {}, { named: newer, current: null, next: here }, 'next', null],
  ['4a', 'build', {}, { named: here, current: here, next: shut }, 'mirror', null],
  ['4a', 'build', {}, { named: here, current: here, next: null }, 'mirror', null],
  [6, 'build', {}, 'unavailable', 'mirror', null],
  [7, 'refused', {}, { named: here, current: here, next: here }, 'next', null],
  [7, 'refused', {}, { named: here, current: here, next: shut }, 'current', null],
  [7, 'refused', {}, { named: here, current: shut, next: shut }, 'empty', null],
  [8, 'refused', {}, 'unavailable', 'empty', 'keep'],
];
for (const row of NEXT) ROWS.push(row.with(2, { ...row[2], next: 'q' }));
const says = (library) => (library === 'unavailable' ? 'no library' : JSON.stringify(library));
for (const [row, mirror, mark, library, show, write] of ROWS)
  test(`row ${row}: the mirror holds ${mirror}, the mark says ${JSON.stringify(mark)}, and there is ${says(library)}`, () => {
    assert.deepEqual(opening({ mirror, mark: mark && { ...MARK, ...mark }, library }), { row, show, write });
  });

test('while the library has not answered, a build that opens is shown at once and everything else waits', () => {
  const look = (mirror, mark = null) =>
    opening({ mirror, mark: mark && { ...MARK, ...mark }, library: 'opening' }).show;
  assert.equal(look('build'), 'mirror');
  assert.equal(look('build', {}), 'mirror');
  assert.equal(look('build', { owed: true }), 'mirror');
  assert.equal(look('empty', { project: null }), 'mirror');
  assert.equal(look('none'), 'wait');
  assert.equal(look('empty'), 'wait');
  assert.equal(look('refused'), 'wait');
  assert.equal(look('refused', {}), 'wait');
  // The mark knows that the library has a later state of this build than the mirror.
  assert.equal(look('build', { stale: true }), 'wait');
  // Or that the plate had gone on to another.
  assert.equal(look('build', { next: 'q' }), 'wait');
});

// --- One browser, and the tabs in it ---

const MIRROR = 'bricklab.project.v1',
  MARKED = 'bricklab.library.v1',
  KEPT = 'bricklab.kept.v1';
const NOT_OPENED = 'A saved build could not be opened here. It is kept in your library, unchanged.',
  NOT_READ = 'A saved build could not be read. Its text is kept on this device.';
const EARLIER = ' (from an earlier version)',
  OTHER_TAB = ' (from another tab)';

// A stand-in for localStorage. Its room is counted as browsers count it, by the characters of every key and value.
function smallStorage(room = 5_000_000) {
  const held = new Map();
  const used = () => [...held].reduce((sum, [key, value]) => sum + key.length + value.length, 0);
  return {
    room,
    written: [],
    getItem: (key) => held.get(key) ?? null,
    setItem(key, given) {
      // A browser makes a text of whatever it is given, of null as well.
      const value = String(given);
      const before = held.has(key) ? key.length + held.get(key).length : 0;
      if (used() - before + key.length + value.length > this.room)
        throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
      this.written.push(key);
      held.set(key, value);
    },
    // Not one character more fits.
    fill() {
      this.room = used();
    },
  };
}
// What every tab of one browser shares: the small storage, the library's store, a clock and a maker of ids.
function browser({ room, store = memoryStore() } = {}) {
  const shared = { storage: smallStorage(room), store, time: 1000, ids: 0 };
  shared.now = () => (shared.time += 10);
  shared.id = () => `id-${++shared.ids}`;
  shared.library = new Library(store, { now: shared.now, id: shared.id });
  return shared;
}
const text = (doc) => (typeof doc === 'string' ? doc : JSON.stringify(doc));
// What an earlier visit left: the text in the mirror, and the mark with whatever a test wants it to say.
function left(shared, doc, mark = null) {
  shared.storage.setItem(MIRROR, text(doc));
  if (mark) shared.storage.setItem(MARKED, markText({ ...MARK, hash: hashOf(text(doc)), ...mark }));
  shared.storage.written.length = 0;
}
const mirror = (shared) => JSON.parse(shared.storage.getItem(MIRROR));
// The mark, and what it says besides the tab that wrote it, which is another in every run.
const marked = (shared) => readMark(shared.storage.getItem(MARKED));
const markSays = (shared) => ({ ...marked(shared), by: undefined });
const keptList = (shared) => keptTexts(shared.storage.getItem(KEPT));
// Everything the store holds, in a form that compares.
async function stored(shared) {
  const out = {};
  for (const name of ['projects', 'versions', 'trash', 'meta'])
    out[name] = (await shared.store.all(name)).sort((a, b) => (a.id < b.id ? -1 : 1));
  return out;
}
// Every project with its doc, oldest first.
async function projects(shared) {
  const all = await shared.library.list();
  return Promise.all(all.reverse().map(({ id }) => shared.library.read(id)));
}

// A studio in a tab, from its first line on. `opened` settles when the start of the studio has nothing more to wait
// for. A test lets time go by with `later`: the studio only ever waits for the library, and never where it answers.
function tab(shared, { gravity = false, openStore = async () => shared.store, ...hooks } = {}) {
  const model = new Model({ gravity }),
    said = [],
    status = [],
    logged = [],
    waits = [];
  const keeper = new Keeper({
    model,
    storage: shared.storage,
    openStore,
    say: (message) => said.push(message),
    status: (message) => status.push(message),
    log: (...what) => logged.push(what),
    now: shared.now,
    id: shared.id,
    wait: (ms) => new Promise((resolve) => waits.push({ ms, resolve })),
    ...hooks,
  });
  const opened = keeper.open();
  const later = (ms) => {
    for (const wait of waits.splice(0))
      if (wait.ms <= ms) wait.resolve();
      else waits.push({ ...wait, ms: wait.ms - ms });
  };
  return { model, keeper, said, status, logged, opened, later, doc: () => model.serialize() };
}
// The same, once it has done everything it does by itself.
async function visit(shared, options) {
  const studio = tab(shared, options);
  await studio.opened;
  await studio.keeper.flush();
  return studio;
}
const refuse = async () => {
  throw new LibraryError('storage', 'No database here.');
};

const NO_LIBRARY = { openStore: refuse };

// --- What opens, row by row ---

test('row 1: with nothing saved and no library the plate is empty and nothing is written', async () => {
  const shared = browser();
  const studio = await visit(shared, { openStore: refuse });
  assert.deepEqual(studio.doc(), build('Untitled build', 0));
  assert.equal(studio.keeper.restored, false);
  assert.equal(studio.keeper.state, 'unavailable');
  assert.deepEqual(shared.storage.written, []);
  assert.deepEqual(studio.said, []);
});

test('row 2: with nothing in the mirror the current project opens, under the name the library has for it', async () => {
  const shared = browser();
  const { id } = await shared.library.create({ doc: build('House', 3, { note: { kept: [1, 2] } }) });
  await shared.library.open(id);
  await shared.library.rename(id, 'Townhouse');
  const before = await stored(shared);
  const studio = await visit(shared);
  assert.deepEqual(studio.doc(), { ...build('House', 3, { note: { kept: [1, 2] } }), name: 'Townhouse' });
  assert.equal(studio.keeper.restored, true);
  assert.equal(studio.keeper.project, id);
  assert.equal(studio.model.undoLabel, null, 'there is nothing to undo');
  assert.deepEqual(shared.storage.written, []);
  assert.deepEqual(await stored(shared), before);
  assert.deepEqual(studio.said, []);
});

test('row 3: with nothing in the mirror and an empty library the plate is empty, and stays unwritten until an edit', async () => {
  const shared = browser();
  const studio = await visit(shared);
  assert.deepEqual(studio.doc(), build('Untitled build', 0));
  assert.equal(studio.keeper.state, 'ready');
  assert.equal(studio.keeper.project, null);
  assert.deepEqual(shared.storage.written, []);
  assert.deepEqual(await stored(shared), { projects: [], versions: [], trash: [], meta: [] });
});

test('row 4a: the build of the last visit is on the plate at once, and looking at it writes nothing', async () => {
  const shared = browser();
  const { id, modified } = await shared.library.create({ doc: build('House', 3) });
  await shared.library.open(id);
  left(shared, build('House', 3), { project: id, seen: modified });
  const before = await stored(shared);
  const studio = tab(shared);
  // Not a turn of the event loop has gone by.
  assert.deepEqual(studio.doc(), build('House', 3));
  assert.equal(studio.keeper.restored, true);
  assert.equal(studio.keeper.state, 'opening');
  await studio.keeper.flush();
  assert.equal(studio.keeper.state, 'ready');
  assert.equal(studio.keeper.project, id);
  assert.deepEqual(shared.storage.written, []);
  assert.deepEqual(await stored(shared), before);
});

test('row 4a: a build the last visit did not get into the library is saved there now, as the project it is', async () => {
  const shared = browser();
  const { id, modified } = await shared.library.create({ doc: build('House', 2) });
  left(shared, build('House', 3), { project: id, seen: modified, owed: true });
  const studio = await visit(shared);
  assert.deepEqual(studio.doc(), build('House', 3));
  const all = await projects(shared);
  assert.deepEqual(
    all.map((project) => project.doc),
    [build('House', 3)],
  );
  assert.equal(all[0].id, id);
  assert.deepEqual(markSays(shared), {
    project: id,
    hash: hashOf(text(build('House', 3))),
    seen: all[0].modified,
    owed: false,
    stale: false,
    sent: null,
    by: undefined,
  });
  assert.equal(await shared.library.current(), id);
  assert.deepEqual(mirror(shared), build('House', 3));
});

test('row 4a: a save that arrived without the page hearing of it is found, not made again', async () => {
  const shared = browser();
  const { id, modified } = await shared.library.create({ doc: build('House', 1) });
  await shared.library.save(id, build('House', 3));
  left(shared, build('House', 3), { project: id, seen: modified, owed: true, sent: hashOf(text(build('House', 3))) });
  await visit(shared);
  const all = await projects(shared);
  assert.deepEqual(
    all.map((project) => [project.name, project.doc]),
    [['House', build('House', 3)]],
  );
  assert.equal(marked(shared).owed, false);
  assert.equal(marked(shared).seen, all[0].modified);
});

test('row 4a: where the save before the last arrived unheard, the last one is saved over it', async () => {
  const shared = browser();
  const { id, modified } = await shared.library.create({ doc: build('House', 1) });
  await shared.library.save(id, build('House', 2));
  left(shared, build('House', 3), { project: id, seen: modified, owed: true, sent: hashOf(text(build('House', 2))) });
  await visit(shared);
  assert.deepEqual(
    (await projects(shared)).map((project) => [project.name, project.doc]),
    [['House', build('House', 3)]],
  );
});

test('row 4a: where another tab has worked on the project too, its build stays and this one becomes its own', async () => {
  const shared = browser();
  const { id, modified } = await shared.library.create({ doc: build('House', 1) });
  await shared.library.save(id, build('House', 2));
  left(shared, build('House', 3), { project: id, seen: modified, owed: true });
  const studio = await visit(shared);
  const [first, second, ...more] = await projects(shared);
  assert.deepEqual(more, []);
  assert.deepEqual([first.id, first.name, first.doc], [id, 'House', build('House', 2)]);
  assert.deepEqual([second.name, second.doc.bricks], ['House' + OTHER_TAB, build('House', 3).bricks]);
  // The build on the plate goes by the new name, so that the next save does not take it back.
  assert.deepEqual(studio.doc(), { ...build('House', 3), name: 'House' + OTHER_TAB });
  assert.equal(studio.keeper.project, second.id);
  assert.equal(marked(shared).project, second.id);
  assert.equal(await shared.library.current(), second.id);
});

test('row 4a: where nothing is owed and the project was changed since, the later copy opens', async () => {
  const shared = browser();
  const { id, modified } = await shared.library.create({ doc: build('House', 2, { note: 'gone by then' }) });
  await shared.library.save(id, build('House', 3));
  await shared.library.rename(id, 'Townhouse');
  left(shared, build('House', 2, { note: 'gone by then' }), { project: id, seen: modified });
  const before = await stored(shared);
  const studio = await visit(shared);
  assert.deepEqual(studio.doc(), { ...build('House', 3), name: 'Townhouse' });
  assert.equal(studio.keeper.project, id);
  assert.equal(studio.model.undoLabel, null, 'opening it is not a step to undo');
  assert.deepEqual((await stored(shared)).projects, before.projects);
  assert.deepEqual(shared.storage.written, []);
});

test('row 4a: a mirror that is known to have fallen behind is not shown first', async () => {
  const shared = browser();
  const { id } = await shared.library.create({ doc: build('House', 2) });
  const { modified } = await shared.library.save(id, build('House', 3));
  left(shared, build('House', 2), { project: id, seen: modified, stale: true });
  const studio = tab(shared);
  assert.deepEqual(studio.doc().bricks, []);
  await studio.opened;
  assert.deepEqual(studio.doc(), build('House', 3));
  assert.equal(studio.keeper.restored, true);
  await studio.keeper.flush();
  assert.equal(studio.keeper.project, id);
  assert.equal((await projects(shared)).length, 1);
});

test('row 4a: a mirror that fell behind is still better than nothing, and what is built on it later costs neither', async () => {
  const shared = browser();
  const { id } = await shared.library.create({ doc: build('House', 2) });
  const { modified } = await shared.library.save(id, build('House', 5));
  left(shared, build('House', 2), { project: id, seen: modified, stale: true });
  const studio = await visit(shared, { openStore: refuse });
  assert.deepEqual(studio.doc(), build('House', 2));
  studio.model.add({ part: 'b11', x: 8, y: 0, z: 8, r: 0, color: '#ef6454' });
  studio.keeper.autosave();
  assert.equal(mirror(shared).bricks.length, 3);
  // The library is back for the next visit. It has five pieces of its own there.
  await visit(shared);
  assert.deepEqual(
    (await projects(shared)).map((project) => [project.name, project.doc.bricks.length]),
    [
      ['House', 5],
      ['House' + OTHER_TAB, 3],
    ],
  );
});

test('row 4b: a first save that never finished is finished', async () => {
  const shared = browser();
  left(shared, build('House', 3), { project: 'id-of-old', seen: null, owed: true });
  const studio = await visit(shared);
  const all = await projects(shared);
  assert.deepEqual(
    all.map((project) => [project.id, project.name, project.doc]),
    [['id-of-old', 'House', build('House', 3)]],
  );
  assert.equal(studio.keeper.project, 'id-of-old');
  assert.deepEqual(marked(shared).owed, false);
  assert.equal(await shared.library.current(), 'id-of-old');
  assert.deepEqual(studio.said, []);
});

test('row 4b: a first save that did arrive is found by the id it was given', async () => {
  const shared = browser();
  await new Library(shared.store, { now: shared.now, id: () => 'id-of-old' }).create({ doc: build('House', 2) });
  const sent = hashOf(text(build('House', 2)));
  left(shared, build('House', 3), { project: 'id-of-old', seen: null, owed: true, sent });
  await visit(shared);
  assert.deepEqual(
    (await projects(shared)).map((project) => [project.id, project.doc]),
    [['id-of-old', build('House', 3)]],
  );
});

test('row 4b: a build whose project was deleted elsewhere becomes a new project under its own name', async () => {
  const shared = browser();
  const { id, modified } = await shared.library.create({ doc: build('House', 3) });
  await shared.library.remove(id);
  for (const owed of [false, true]) {
    left(shared, build('House', 3), { project: id, seen: modified, owed });
    const studio = await visit(shared);
    const [only, ...more] = await projects(shared);
    assert.deepEqual(more, []);
    assert.notEqual(only.id, id);
    assert.deepEqual([only.name, only.doc], ['House', build('House', 3)]);
    assert.equal(studio.keeper.project, only.id);
    assert.equal(marked(shared).project, only.id);
    // Nobody pressed anything in this visit, so there is nothing to tell.
    assert.deepEqual(studio.said, []);
    await shared.library.forget(only.id);
  }
  assert.equal((await shared.library.trashed()).length, 1, 'the one in the trash is still there');
});

test('row 5: the build of 0.12 becomes the first project, and the old key keeps its text to the letter', async () => {
  const shared = browser();
  const old = JSON.stringify(build('House', 3, { note: 'mine' }), null, 1);
  left(shared, old);
  const studio = tab(shared);
  assert.deepEqual(studio.doc(), build('House', 3, { note: 'mine' }));
  await studio.keeper.flush();
  const [only, ...more] = await projects(shared);
  assert.deepEqual(more, []);
  assert.deepEqual([only.name, only.doc], ['House', build('House', 3, { note: 'mine' })]);
  assert.equal(await shared.library.current(), only.id);
  assert.equal(studio.keeper.project, only.id);
  assert.equal(shared.storage.getItem(MIRROR), old);
  assert.deepEqual(shared.storage.written, [MARKED]);
  assert.deepEqual(studio.doc(), build('House', 3, { note: 'mine' }));
  // From the second visit on nothing at all is written.
  const before = await stored(shared);
  shared.storage.written.length = 0;
  await visit(shared);
  assert.deepEqual(shared.storage.written, []);
  assert.deepEqual(await stored(shared), before);
});

test('row 5: what 0.12 wrote after this studio becomes a project that says so, beside the one it was', async () => {
  const shared = browser();
  const { id, modified } = await shared.library.create({ doc: build('House', 3) });
  await shared.library.noteLegacy(text(build('House', 3)));
  left(shared, build('House', 3), { project: id, seen: modified });
  left(shared, build('House', 2));
  const studio = await visit(shared);
  const all = await projects(shared);
  assert.deepEqual(
    all.map((project) => [project.name, project.doc]),
    [
      ['House', build('House', 3)],
      ['House' + EARLIER, build('House', 2)],
    ],
  );
  assert.deepEqual(studio.doc(), { ...build('House', 2), name: 'House' + EARLIER });
  assert.equal(studio.keeper.project, all[1].id);
  assert.equal(await shared.library.current(), all[1].id);
  assert.equal(marked(shared).project, all[1].id);
});

test('row 5: a text the library has met, without its mark, is the current project if that holds exactly this build', async () => {
  const shared = browser();
  left(shared, build('House', 3));
  const { project } = await shared.library.adoptLegacy(text(build('House', 3)));
  const studio = await visit(shared);
  assert.equal(studio.keeper.project, project.id);
  assert.equal((await projects(shared)).length, 1);
  assert.equal(marked(shared).project, project.id);
});

test('row 5: a text the library has met is another project if that one holds exactly this build', async () => {
  const shared = browser();
  left(shared, build('House', 3));
  const { project } = await shared.library.adoptLegacy(text(build('House', 3)));
  const other = await shared.library.create({ doc: build('Tower', 3) });
  await shared.library.open(other.id);
  const studio = await visit(shared);
  assert.equal(studio.keeper.project, project.id);
  assert.equal(await shared.library.current(), project.id);
  assert.equal((await projects(shared)).length, 2);
});

test('row 5: a text the library has met and no project holds becomes a project under its own name', async () => {
  const shared = browser();
  left(shared, build('House', 3));
  const { project } = await shared.library.adoptLegacy(text(build('House', 3)));
  await shared.library.forget(project.id);
  const other = await shared.library.create({ doc: build('Tower', 3) });
  await shared.library.open(other.id);
  const studio = await visit(shared);
  const all = await projects(shared);
  assert.deepEqual(
    all.map((one) => [one.name, one.doc]),
    [
      ['Tower', build('Tower', 3)],
      ['House', build('House', 3)],
    ],
  );
  assert.equal(studio.keeper.project, all[1].id);
});

test('row 5: a text the library has met opens as the later state of it that the current project holds', async () => {
  // A device with room for neither the mirror nor the mark: only the library has the last edits.
  const shared = browser();
  left(shared, build('House', 3));
  const { project } = await shared.library.adoptLegacy(text(build('House', 3)));
  await shared.library.save(project.id, build('House', 5));
  shared.storage.fill();
  const studio = await visit(shared);
  assert.deepEqual(studio.doc(), build('House', 5));
  assert.equal(studio.keeper.project, project.id);
  assert.equal((await projects(shared)).length, 1);
});

test('row 6: without the library the build in the mirror opens, and looking at it writes nothing', async () => {
  for (const mark of [null, { project: 'p' }, { project: 'p', owed: true }]) {
    const shared = browser();
    left(shared, build('House', 3), mark);
    const studio = await visit(shared, { openStore: refuse });
    assert.deepEqual(studio.doc(), build('House', 3));
    assert.equal(studio.keeper.state, 'unavailable');
    assert.equal(studio.keeper.project, null);
    assert.deepEqual(shared.storage.written, []);
    assert.deepEqual(studio.said, []);
  }
});

test('an empty build that 0.12 wrote is no project, and the current project opens instead', async () => {
  const shared = browser();
  left(shared, build('Untitled build', 0));
  const first = await visit(shared);
  assert.deepEqual(first.doc(), build('Untitled build', 0));
  assert.deepEqual(await stored(shared), { projects: [], versions: [], trash: [], meta: [] });
  assert.deepEqual(shared.storage.written, []);

  const { id } = await shared.library.create({ doc: build('House', 3) });
  await shared.library.open(id);
  const second = await visit(shared);
  assert.deepEqual(second.doc(), build('House', 3));
  assert.equal(second.keeper.project, id);
  assert.deepEqual(shared.storage.written, []);
  assert.equal((await projects(shared)).length, 1);
});

test('a plate with parameters and no pieces is a build like any other', async () => {
  const shared = browser();
  const plan = build('Plan', 0, { version: 2, parameters: [{ name: 'gap', expr: '2' }] });
  left(shared, plan);
  const studio = await visit(shared);
  assert.deepEqual(
    (await projects(shared)).map((project) => project.doc),
    [plan],
  );
  assert.deepEqual(studio.doc(), plan);
});

// --- Saving, step by step ---

const ONLY_HERE = 'Your library cannot be saved to. Only the copy on this device is being kept.';
const SAVED = 'Saved on this device',
  IN_LIBRARY = 'Saved in your library',
  FAILED = 'Save failed. Export your work.',
  FULL = 'Device storage is full. Export your project to keep it.';
// Puts one more piece on the plate, each in a place of its own.
let pieces = 0;
function add(studio) {
  const at = pieces++;
  studio.model.add({
    part: 'b11',
    x: (at % 30) - 15,
    y: 60 + 3 * Math.floor(at / 900),
    z: (Math.floor(at / 30) % 30) - 15,
    r: 0,
    color: '#ef6454',
  });
}
// What the status line says about saving. A null means that it says what it said before.
const line = (studio) => studio.status.findLast((said) => said !== null);
// An edit, and the autosave a moment later.
function edit(studio) {
  add(studio);
  studio.keeper.autosave();
  return studio.doc();
}
// The same store with doors: a test can hold back what goes through it, refuse it, let it through and refuse the answer,
// and close it for good. The last is what happens when a tab is closed: whatever it asks from then on is never done, and
// the browser gives its turn to the next one.
function gate(inner) {
  let open = Promise.resolve(),
    release = () => {},
    end;
  const ended = new Promise((resolve) => (end = resolve));
  const passed = { get: 0, all: 0, batch: 0 };
  const through =
    (name) =>
    async (...args) => {
      await open;
      if (doors.refuse) throw doors.refuse;
      const answer = await inner[name](...args);
      passed[name]++;
      if (name === 'batch' && doors.silent) return new Promise(() => {});
      if (name === 'batch' && doors.loseAnswer) {
        const lost = doors.loseAnswer;
        doors.loseAnswer = null;
        throw lost;
      }
      return answer;
    };
  const doors = {
    passed,
    refuse: null,
    loseAnswer: null,
    silent: false,
    shut: () => (open = new Promise((resolve) => (release = resolve))),
    unlock: () => release(),
    close: () => {
      doors.shut();
      end();
    },
    store: {
      get: through('get'),
      all: through('all'),
      batch: through('batch'),
      exclusive: (work) =>
        new Promise((resolve, reject) => {
          inner.exclusive(() => Promise.race([work().then(resolve, reject), ended]));
        }),
    },
  };
  return doors;
}
// Turns of the event loop until something is so, a second at most.
async function until(check) {
  for (let i = 0; i < 200; i++) {
    if (await check()) return;
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  assert.fail('it never came to be so');
}
const FULL_DISK = new DOMException('The disk is full.', 'QuotaExceededError');

test('saving: the old key gets the text 0.12 would write, at once and first, and then the mark', async () => {
  const shared = browser();
  const studio = await visit(shared);
  add(studio);
  studio.keeper.autosave();
  // Not a turn of the event loop has gone by.
  assert.equal(shared.storage.getItem(MIRROR), JSON.stringify(studio.model.serialize()));
  assert.deepEqual(shared.storage.written, [MIRROR, MARKED]);
  assert.equal(line(studio), SAVED);
  const { project, by, ...mark } = marked(shared);
  assert.equal(typeof project, 'string', 'the id the project will have');
  assert.match(by, /^[0-9a-z]{1,8}$/, 'the tab that wrote it');
  assert.deepEqual(mark, { hash: hashOf(text(studio.doc())), seen: null, owed: true, stale: false, sent: null });
  assert.equal((await shared.store.all('projects')).length, 0, 'the library comes after that');
});

test('saving: the first edit of a visit without a project makes one, and the next ones are saved into it', async () => {
  const shared = browser();
  const studio = await visit(shared);
  edit(studio);
  assert.equal(await studio.keeper.flush(), true);
  const [only] = await projects(shared);
  assert.deepEqual(only.doc, studio.doc());
  assert.equal(await shared.library.current(), only.id);
  assert.equal(studio.keeper.project, only.id);
  assert.equal(studio.keeper.saves, 1);
  for (let i = 0; i < 3; i++) {
    edit(studio);
    await studio.keeper.flush();
  }
  const all = await projects(shared);
  assert.deepEqual(
    all.map((project) => [project.id, project.doc]),
    [[only.id, studio.doc()]],
  );
  assert.equal(studio.keeper.saves, 4);
  assert.deepEqual(markSays(shared), {
    project: only.id,
    hash: hashOf(text(studio.doc())),
    seen: all[0].modified,
    owed: false,
    stale: false,
    sent: null,
    by: undefined,
  });
  assert.deepEqual(studio.said, []);
});

test('saving: the library notes the text, so that it is known without its mark', async () => {
  const shared = browser();
  const studio = await visit(shared);
  edit(studio);
  await studio.keeper.flush();
  assert.deepEqual(await shared.library.adoptLegacy(shared.storage.getItem(MIRROR)), { status: 'seen' });
});

test('saving: at most one save is under way and one waits, and that one takes the newest text', async () => {
  const shared = browser();
  const doors = gate(shared.store);
  const studio = await visit(shared, { openStore: async () => doors.store });
  edit(studio);
  await studio.keeper.flush();
  doors.shut();
  for (let i = 0; i < 6; i++) edit(studio);
  // Six saves are asked for and the first is held up at the door.
  await new Promise(setImmediate);
  for (let i = 0; i < 6; i++) edit(studio);
  assert.deepEqual(mirror(shared), studio.doc());
  doors.unlock();
  await studio.keeper.flush();
  assert.equal(studio.keeper.saves, 3);
  assert.deepEqual(
    (await projects(shared)).map((project) => project.doc),
    [studio.doc()],
  );
});

test('saving: an edit that is taken back while its save is under way is taken back in the library too', async () => {
  for (const full of [false, true]) {
    const shared = browser();
    const studio = await gated(shared);
    edit(studio);
    await studio.keeper.flush();
    const before = studio.doc();
    if (full) {
      shared.storage.fill();
      edit(studio);
      studio.model.undo();
      await studio.keeper.flush();
    }
    studio.doors.shut();
    edit(studio);
    await turns();
    studio.model.undo();
    studio.keeper.autosave();
    // The library has the build as it is now, and is about to have the other one.
    assert.equal(marked(shared).owed, true);
    if (full) assert.notEqual(studio.status.at(-1), IN_LIBRARY);
    // The first save gets through and the tab is closed before the second.
    const { batch } = shared.store;
    shared.store.batch = async (ops) => {
      await batch(ops);
      shared.store.batch = batch;
      studio.doors.shut();
      studio.doors.close();
    };
    studio.doors.unlock();
    await turns();
    if (!full) assert.deepEqual((await visit(shared)).doc(), before);
  }
});

test('saving: an edit made while the library is still opening is on this device at once and in the library later', async () => {
  const shared = browser();
  left(shared, build('House', 2));
  let open;
  const studio = tab(shared, { openStore: () => new Promise((resolve) => (open = resolve)) });
  edit(studio);
  assert.deepEqual(mirror(shared), studio.doc());
  assert.deepEqual(studio.status, [SAVED]);
  open(shared.store);
  assert.equal(await studio.keeper.flush(), true);
  const [only, ...more] = await projects(shared);
  assert.deepEqual(more, []);
  assert.deepEqual([only.name, only.doc], ['House', studio.doc()]);
});

test('saving: an autosave that finds nothing changed writes nothing anywhere', async () => {
  const shared = browser();
  const studio = await visit(shared);
  edit(studio);
  await studio.keeper.flush();
  const before = await stored(shared);
  shared.storage.written.length = 0;
  studio.status.length = 0;
  for (let i = 0; i < 3; i++) await studio.keeper.flush();
  // An edit and its reverse before the autosave came round.
  add(studio);
  studio.model.undo();
  await studio.keeper.flush();
  assert.deepEqual(shared.storage.written, []);
  assert.deepEqual(await stored(shared), before);
  // The status line goes back to what it said before the edit.
  assert.deepEqual(new Set(studio.status), new Set([null]));
});

test('saving: a project deleted in another tab becomes a new one, and the studio says so once', async () => {
  const shared = browser();
  const studio = await visit(shared);
  edit(studio);
  await studio.keeper.flush();
  const first = studio.keeper.project;
  for (let i = 0; i < 2; i++) {
    await shared.library.remove(studio.keeper.project);
    edit(studio);
    assert.equal(await studio.keeper.flush(), true);
  }
  const [only, ...more] = await projects(shared);
  assert.deepEqual(more, []);
  assert.notEqual(only.id, first);
  assert.deepEqual(only.doc, studio.doc());
  assert.equal(await shared.library.current(), only.id);
  assert.equal(marked(shared).project, only.id);
  assert.deepEqual(studio.said, ['This build was deleted from your library. It is saved there again, as a new one.']);
});

test('saving: a save that fails is logged, counted and made again with the next autosave', async () => {
  const shared = browser();
  const doors = gate(shared.store);
  const studio = await visit(shared, { openStore: async () => doors.store });
  edit(studio);
  await studio.keeper.flush();
  doors.refuse = FULL_DISK;
  studio.logged.length = 0;
  for (const failures of [1, 2]) {
    edit(studio);
    assert.equal(await studio.keeper.flush(), false);
    assert.equal(studio.keeper.failures, failures);
    assert.equal(studio.keeper.state, 'ready');
    assert.deepEqual(mirror(shared), studio.doc());
    assert.equal(marked(shared).owed, true);
  }
  assert.equal(studio.logged.length, 2);
  doors.refuse = null;
  // Leaving the page is an autosave too, though nothing has changed.
  assert.equal(await studio.keeper.flush(), true);
  assert.equal(studio.keeper.failures, 0);
  assert.deepEqual(
    (await projects(shared)).map((project) => project.doc),
    [studio.doc()],
  );
  assert.deepEqual(studio.said, []);
  assert.equal(
    studio.status.every((said) => said === SAVED || said === null),
    true,
  );
});

test('saving: after three failures in a row the visit goes on without the library, and says so once', async () => {
  const shared = browser();
  const doors = gate(shared.store);
  const studio = await visit(shared, { openStore: async () => doors.store });
  edit(studio);
  await studio.keeper.flush();
  doors.refuse = FULL_DISK;
  for (let i = 0; i < 3; i++) {
    assert.deepEqual(studio.said, []);
    edit(studio);
    await studio.keeper.flush();
  }
  assert.equal(studio.keeper.state, 'unavailable');
  assert.deepEqual(studio.said, ['Your library cannot be saved to. Only the copy on this device is being kept.']);
  doors.refuse = null;
  const { batch } = doors.passed;
  edit(studio);
  assert.equal(await studio.keeper.flush(), false);
  assert.equal(doors.passed.batch, batch, 'the library is left alone for the rest of the visit');
  assert.equal(studio.said.length, 1);
  // Nothing is lost by it: the next visit makes the library catch up.
  assert.deepEqual(mirror(shared), studio.doc());
  await visit(shared);
  assert.deepEqual(
    (await projects(shared)).map((project) => project.doc),
    [studio.doc()],
  );
});

test('saving: where the mirror is full and the library is not, the build is in the library and opens from there', async () => {
  const shared = browser();
  left(shared, build('House', 3));
  const studio = await visit(shared);
  shared.storage.fill();
  const old = shared.storage.getItem(MIRROR);
  add(studio);
  studio.keeper.autosave();
  // What is known at this moment is that this device has no room.
  assert.equal(line(studio), FAILED);
  assert.deepEqual(studio.said, [FULL]);
  assert.equal(await studio.keeper.flush(), true);
  assert.equal(line(studio), IN_LIBRARY);
  // The next edits say nothing alarming any more.
  studio.status.length = 0;
  for (let i = 0; i < 3; i++) {
    edit(studio);
    await studio.keeper.flush();
  }
  assert.deepEqual(new Set(studio.status), new Set([IN_LIBRARY]));
  assert.deepEqual(studio.said, [FULL]);
  assert.equal(shared.storage.getItem(MIRROR), old, 'the last good copy on this device is whole');

  const next = await visit(shared);
  assert.deepEqual(next.doc(), studio.doc());
  assert.equal((await projects(shared)).length, 1);
  assert.deepEqual(next.said, []);
});

// Without a mark the old key was last written by 0.12, and a device this full has no room for one.
for (const withMark of [true, false])
  test(`saving: a build opened on a full device is there on the next visit, ${withMark ? 'by the mark' : 'also where no mark has room'}`, async () => {
    const shared = browser();
    left(shared, build('House', 3));
    if (withMark) await visit(shared);
    shared.storage.fill();
    const studio = await visit(shared);
    openBuild(studio, build('Tower', 9));
    edit(studio);
    assert.equal(await studio.keeper.flush(), true);
    assert.equal(line(studio), IN_LIBRARY);
    assert.equal(shared.storage.getItem(MARKED) !== null, withMark);
    assert.deepEqual(mirror(shared), build('House', 3));

    // Looking changes nothing, however often.
    const before = await stored(shared);
    for (let i = 0; i < 2; i++) {
      const next = await visit(shared);
      assert.deepEqual(next.doc(), studio.doc());
      assert.equal(next.keeper.restored, true);
      assert.equal(await shared.library.current(), next.keeper.project);
      assert.deepEqual(next.said, []);
      assert.deepEqual(await stored(shared), before);
    }
    const both = (tower) =>
      new Map([
        ['House', build('House', 3)],
        ['Tower', tower],
      ]);
    assert.deepEqual(new Map(await named(shared)), both(studio.doc()));
    assert.equal((await projects(shared)).length, 2);
    // Nor is it another if there is room again by then.
    const { room } = shared.storage;
    shared.storage.room += 100_000;
    assert.deepEqual((await visit(shared)).doc(), studio.doc());
    shared.storage.room = room;
    // Without the library this device still has the house.
    const alone = await visit(shared, NO_LIBRARY);
    assert.deepEqual(alone.doc(), build('House', 3));
    // The mark knows that this is not where the last visit ended.
    assert.deepEqual(alone.said, withMark ? [ONLY_HERE] : []);

    // What is built next goes into the tower, and nothing of it into the house.
    const last = await visit(shared);
    edit(last);
    await last.keeper.flush();
    assert.deepEqual(new Map(await named(shared)), both(last.doc()));
    assert.equal((await projects(shared)).length, 2);
  });

for (const withMark of [true, false])
  test(`saving: Undo back to a build that has no room in the mirror either makes it the one that opens${withMark ? '' : ', also where no mark has room'}`, async () => {
    const shared = browser();
    left(shared, build('House', 3));
    if (withMark) await visit(shared);
    shared.storage.fill();
    const studio = await visit(shared);
    edit(studio);
    await studio.keeper.flush();
    const house = studio.doc();
    openBuild(studio, build('Tower', 9));
    studio.keeper.autosave();
    await studio.keeper.flush();
    assert.deepEqual((await visit(shared)).doc(), build('Tower', 9));
    studio.model.undo();
    studio.keeper.autosave();
    await studio.keeper.flush();
    assert.deepEqual((await visit(shared)).doc(), house);
  });

test('saving: with no room for a mark the library keeps it, and what the mirror has is not taken for the work of 0.12', async () => {
  const shared = browser();
  shared.storage.room = 260;
  const studio = await gated(shared);
  edit(studio);
  // The library takes only the later of the two states, which has no room on this device.
  studio.keeper.autosave();
  edit(studio);
  await studio.keeper.flush();
  assert.equal(shared.storage.getItem(MARKED), null);
  assert.equal(mirror(shared).bricks.length, 1);
  const next = await visit(shared);
  assert.deepEqual(next.doc(), studio.doc());
  assert.equal((await projects(shared)).length, 1);
});

for (const withMark of [true, false])
  test(`saving: a page that is closed as soon as the library has the build finds it again${withMark ? '' : ', also where no mark has room'}`, async () => {
    const shared = browser();
    left(shared, build('House', 3));
    if (withMark) await visit(shared);
    shared.storage.fill();
    // The library takes the tower, and never comes round to making it the current project.
    let stuck = false;
    const store = {
      ...shared.store,
      exclusive: (work) => (stuck ? new Promise(() => {}) : shared.store.exclusive(work)),
      batch: async (ops) => {
        await shared.store.batch(ops);
        stuck ||= ops.some(({ value }) => value?.name === 'Tower');
      },
    };
    const studio = await visit(shared, { openStore: async () => store });
    openBuild(studio, build('Tower', 9));
    studio.keeper.autosave();
    await until(() => stuck);
    await turns();
    assert.deepEqual((await visit(shared)).doc(), build('Tower', 9));
  });

test('saving: the build the plate went on from is given to the library, also where the library had to keep the mark', async () => {
  const shared = browser();
  const { id, modified } = await shared.library.create({ doc: build('House', 2) });
  const tower = await shared.library.create({ doc: build('Tower', 4) });
  left(shared, build('House', 3));
  const hash = hashOf(text(build('House', 3)));
  const mark = markText({ ...MARK, project: id, hash, seen: modified, owed: true, next: tower.id });
  await shared.store.batch([{ put: 'meta', value: { id: 'mark', mark } }]);
  shared.storage.fill();
  const studio = tab(shared);
  await until(async () => (await shared.library.read(id)).doc.bricks.length === 3);
  assert.deepEqual(studio.doc(), build('Tower', 4));
  assert.equal((await projects(shared)).length, 2);
});

test('saving: a library that does not take the mark is given it again, and the save counts all the same', async () => {
  const shared = browser();
  left(shared, build('House', 3));
  shared.storage.fill();
  let refused = 0;
  const store = {
    ...shared.store,
    batch: async (ops) => {
      if (ops[0].value?.id === 'mark' && readMark(ops[0].value.mark).next && refused++ < 1) throw FULL_DISK;
      return shared.store.batch(ops);
    },
  };
  const studio = await visit(shared, { openStore: async () => store });
  openBuild(studio, build('Tower', 9));
  studio.keeper.autosave();
  assert.equal(await studio.keeper.flush(), true);
  assert.equal(studio.keeper.failures, 0);
  assert.equal(refused, 2);
  assert.deepEqual((await visit(shared)).doc(), build('Tower', 9));
});

test('saving: where the mark has no room anywhere the studio does not say that the library has the build', async () => {
  const shared = browser();
  left(shared, build('House', 3));
  shared.storage.fill();
  let full = true;
  const store = {
    ...shared.store,
    batch: async (ops) => {
      if (full && ops[0].value?.id === 'mark') throw FULL_DISK;
      return shared.store.batch(ops);
    },
  };
  const studio = await visit(shared, { openStore: async () => store });
  edit(studio);
  assert.equal(await studio.keeper.flush(), true, 'it has it all the same');
  assert.equal(line(studio), FAILED);
  assert.deepEqual(studio.said, [FULL]);
  full = false;
  edit(studio);
  await studio.keeper.flush();
  assert.equal(line(studio), IN_LIBRARY);
});

test('saving: where the project the plate went on to is gone the current one opens', async () => {
  const shared = browser();
  const { id, modified } = await shared.library.create({ doc: build('House', 3) });
  const other = await shared.library.create({ doc: build('Tower', 4) });
  await shared.library.open(other.id);
  left(shared, build('House', 3), { project: id, seen: modified, next: 'gone' });
  assert.deepEqual((await visit(shared)).doc(), build('Tower', 4));
});

test('saving: on a full device Undo back to the build in the mirror makes it the one that opens', async () => {
  const shared = browser();
  left(shared, build('House', 3));
  await visit(shared);
  shared.storage.fill();
  const studio = await visit(shared);
  openBuild(studio, build('Tower', 9));
  studio.keeper.autosave();
  await studio.keeper.flush();
  const tower = studio.keeper.project;
  assert.equal(marked(shared).next, tower);
  studio.model.undo();
  await studio.keeper.flush();
  assert.equal(marked(shared).next, undefined);
  assert.deepEqual((await visit(shared)).doc(), build('House', 3));
  // And Redo makes it the tower again, though there is nothing of it to save.
  studio.model.redo();
  await studio.keeper.flush();
  assert.equal(marked(shared).next, tower);
  assert.deepEqual((await visit(shared)).doc(), build('Tower', 9));
});

test('saving: where the plate went on to a build that is gone or does not open, the mirror opens', async () => {
  for (const spoil of [(library, id) => library.forget(id), (library, id) => library.save(id, LATER)]) {
    const shared = browser();
    const { id, modified } = await shared.library.create({ doc: build('House', 3) });
    const tower = await shared.library.create({ doc: build('Tower', 4) });
    await spoil(shared.library, tower.id);
    left(shared, build('House', 3), { project: id, seen: modified, next: tower.id });
    const studio = await visit(shared);
    assert.deepEqual(studio.doc(), build('House', 3));
    assert.equal(studio.keeper.project, id);
  }
});

test('saving: a build the plate went on from is given to the library, if the last visit still owed it', async () => {
  const shared = browser();
  const { id, modified } = await shared.library.create({ doc: build('House', 2) });
  const tower = await shared.library.create({ doc: build('Tower', 4) });
  left(shared, build('House', 3), { project: id, seen: modified, owed: true, next: tower.id });
  const studio = tab(shared);
  assert.equal(studio.keeper.restored, false, 'the older build is not shown first');
  await studio.opened;
  assert.deepEqual(studio.doc(), build('Tower', 4));
  await studio.keeper.flush();
  assert.deepEqual(
    new Map(await named(shared)),
    new Map([
      ['House', build('House', 3)],
      ['Tower', build('Tower', 4)],
    ]),
  );
  assert.equal((await projects(shared)).length, 2);
  assert.deepEqual([marked(shared).project, marked(shared).owed, marked(shared).next], [id, false, tower.id]);
});

test('saving: a library that made good for a full device and then says no more is not relied on for ever', async () => {
  const shared = browser();
  left(shared, build('House', 3));
  const studio = await gated(shared);
  shared.storage.fill();
  edit(studio);
  await studio.keeper.flush();
  assert.equal(line(studio), IN_LIBRARY);
  studio.said.length = studio.status.length = 0;
  studio.doors.shut();
  for (let i = 0; i < 3; i++) edit(studio);
  await turns();
  studio.later(4999);
  await turns();
  assert.deepEqual([line(studio), studio.said], [undefined, []], 'it may still answer');
  studio.later(1);
  await turns();
  assert.deepEqual([line(studio), studio.said], [FAILED, [FULL]]);
  // From now on that is said at once, until the library has answered.
  studio.status.length = 0;
  edit(studio);
  assert.equal(line(studio), FAILED);
  studio.doors.unlock();
  await studio.keeper.flush();
  assert.equal(line(studio), IN_LIBRARY);
  assert.deepEqual((await projects(shared))[0].doc, studio.doc());
});

test('saving: an edit the library does not answer for is told, though it took the one before in good time', async () => {
  const shared = browser();
  left(shared, build('House', 3));
  const studio = await gated(shared);
  shared.storage.fill();
  edit(studio);
  await studio.keeper.flush();
  studio.later(5000);
  edit(studio);
  await studio.keeper.flush();
  studio.later(3000);
  studio.status.length = 0;
  studio.doors.shut();
  edit(studio);
  // Five seconds after the edit before, which the library has. This one has had two.
  studio.later(2000);
  await turns();
  assert.equal(line(studio), undefined);
  studio.later(3000);
  await turns();
  assert.equal(line(studio), FAILED);
});

test('saving: a mirror the library has gone past is never saved over what the library has, whatever fails later', async () => {
  const shared = browser();
  left(shared, build('House', 2));
  const studio = await gated(shared);
  // This device is full from here on. The library takes the next edit and refuses the one after it.
  shared.storage.fill();
  edit(studio);
  await studio.keeper.flush();
  const saved = studio.doc();
  studio.doors.refuse = FULL_DISK;
  edit(studio);
  await studio.keeper.flush();
  assert.deepEqual(mirror(shared), build('House', 2));
  studio.doors.close();
  const next = await visit(shared);
  assert.deepEqual(next.doc(), saved);
  assert.deepEqual(await named(shared), [['House', saved]]);
});

for (const [how, mark] of [
  ['known to be behind', { stale: true }],
  ['found to be behind', {}],
])
  test(`saving: a mirror ${how} when the studio opened is not saved over the library by the visit after`, async () => {
    const shared = browser();
    const { id, modified } = await shared.library.create({ doc: build('House', 2) });
    const { modified: later } = await shared.library.save(id, build('House', 3));
    left(shared, build('House', 2), { project: id, seen: mark.stale ? later : modified, ...mark });
    shared.storage.fill();
    const studio = await gated(shared);
    assert.deepEqual(studio.doc(), build('House', 3));
    studio.doors.refuse = FULL_DISK;
    edit(studio);
    await studio.keeper.flush();
    studio.doors.close();
    const next = await visit(shared);
    assert.deepEqual(next.doc(), build('House', 3));
    assert.deepEqual(await named(shared), [['House', build('House', 3)]]);
  });

for (const full of [false, true])
  test(`saving: an edit made and saved before the library shows a later copy stays${full ? ', on a full device too' : ''}`, async () => {
    const shared = browser();
    const { id, modified } = await shared.library.create({ doc: build('House', 2) });
    await shared.library.save(id, build('House', 3));
    left(shared, build('House', 2), { project: id, seen: modified });
    if (full) shared.storage.fill();
    const doors = gate(shared.store);
    doors.shut();
    const studio = tab(shared, { openStore: async () => doors.store });
    edit(studio);
    const { bricks } = studio.doc();
    doors.unlock();
    await studio.keeper.flush();
    assert.deepEqual(studio.doc().bricks, bricks, 'the plate is as it was built');
    assert.deepEqual(
      new Map(await named(shared)),
      new Map([
        ['House', build('House', 3)],
        [`House${OTHER_TAB}`, studio.doc()],
      ]),
    );
  });

test('saving: a save that comes through says nothing while the plate has a newer edit that is not saved yet', async () => {
  const shared = browser();
  left(shared, build('House', 2));
  const studio = await gated(shared);
  shared.storage.fill();
  edit(studio);
  await studio.keeper.flush();
  assert.equal(line(studio), IN_LIBRARY);
  studio.doors.shut();
  edit(studio);
  await turns();
  // The next edit comes while that save is under way, and its autosave is still to come.
  add(studio);
  const before = studio.status.length,
    { saves } = studio.keeper;
  studio.doors.unlock();
  await turns();
  assert.equal(studio.keeper.saves, saves + 1);
  assert.deepEqual(studio.status.slice(before), []);
  await studio.keeper.flush();
  assert.deepEqual(studio.status.slice(before), [IN_LIBRARY]);
  assert.deepEqual(await named(shared), [['House', studio.doc()]]);
});

test('saving: a save that was under way before the mirror was written does not count as later than it', async () => {
  const shared = browser();
  left(shared, build('House', 2));
  const studio = await gated(shared);
  // Somebody else goes on with the project, so the next save here keeps that as a version.
  await shared.library.save(studio.keeper.project, build('House', 5));
  studio.doors.shut();
  edit(studio);
  await turns();
  // The mirror gets the next edit meanwhile, and there is no room for the one after it.
  const { bricks } = edit(studio);
  shared.storage.fill();
  edit(studio);
  assert.deepEqual(mirror(shared).bricks, bricks);
  // The first edit arrives, and the tab is gone before it hears of that.
  studio.doors.silent = true;
  studio.doors.unlock();
  await until(async () => (await shared.store.all('versions')).some(({ reason }) => reason === 'elsewhere'));
  studio.doors.close();
  shared.storage.room = 5_000_000;
  const next = await visit(shared);
  assert.deepEqual(next.doc().bricks, bricks);
  const docs = (await projects(shared)).map((project) => text(project.doc.bricks));
  assert.ok(docs.includes(text(bricks)));
});

test('saving: where neither has room the studio says so every time, as it always did', async () => {
  const shared = browser();
  left(shared, build('House', 3));
  const studio = await visit(shared, { openStore: refuse });
  shared.storage.fill();
  for (let i = 1; i <= 2; i++) {
    edit(studio);
    assert.equal(await studio.keeper.flush(), false);
    assert.equal(line(studio), FAILED);
    assert.equal(studio.said.length >= i, true);
    assert.deepEqual(new Set(studio.said), new Set([FULL]));
  }
  assert.deepEqual(mirror(shared), build('House', 3));
});

test('saving: where the mark does not fit the build is saved all the same, and the next visit makes no copy of it', async () => {
  const shared = browser();
  const studio = await visit(shared);
  edit(studio);
  await studio.keeper.flush();
  const setItem = shared.storage.setItem;
  shared.storage.setItem = function (key, value) {
    if (key === MARKED) throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
    return setItem.call(this, key, value);
  };
  edit(studio);
  assert.equal(await studio.keeper.flush(), true);
  assert.equal(line(studio), SAVED);
  assert.deepEqual(mirror(shared), studio.doc());
  await visit(shared);
  assert.deepEqual(
    (await projects(shared)).map((project) => [project.name, project.doc]),
    [['Untitled build', studio.doc()]],
  );
});

test('saving: an empty plate is no project, and a build whose pieces were all deleted is saved as it is', async () => {
  const shared = browser();
  const studio = await visit(shared);
  // A piece that was there for a moment only.
  add(studio);
  studio.keeper.autosave();
  studio.model.undo();
  assert.equal(await studio.keeper.flush(), true);
  assert.deepEqual(mirror(shared), build('Untitled build', 0));
  assert.deepEqual(await projects(shared), []);
  assert.equal((await visit(shared)).keeper.project, null);

  edit(studio);
  await studio.keeper.flush();
  studio.model.undo();
  await studio.keeper.flush();
  assert.deepEqual(
    (await projects(shared)).map((project) => project.doc),
    [build('Untitled build', 0)],
  );
  const next = await visit(shared);
  assert.deepEqual(next.doc(), build('Untitled build', 0));
  assert.equal(next.keeper.project, studio.keeper.project);
});

test('saving: a build that was emptied while its first save was under way is saved as it is, too', async () => {
  const shared = browser();
  const doors = gate(shared.store);
  const studio = await visit(shared, { openStore: async () => doors.store });
  doors.shut();
  edit(studio);
  await new Promise(setImmediate);
  studio.model.undo();
  studio.keeper.autosave();
  doors.unlock();
  assert.equal(await studio.keeper.flush(), true);
  assert.deepEqual(
    (await projects(shared)).map((project) => project.doc),
    [build('Untitled build', 0)],
  );
});

test('flush answers no while the library does not answer, and says so after five seconds', async () => {
  const shared = browser();
  const doors = gate(shared.store);
  const studio = await visit(shared, { openStore: async () => doors.store });
  doors.shut();
  add(studio);
  const flushed = studio.keeper.flush();
  assert.deepEqual(mirror(shared), studio.doc());
  studio.later(4999);
  assert.equal(
    await Promise.race([flushed, new Promise((done) => setTimeout(done, 20, 'still waiting'))]),
    'still waiting',
  );
  studio.later(1);
  assert.equal(await flushed, false);
  doors.unlock();
  assert.equal(await studio.keeper.flush(), true);
});

test('flush answers yes where the library has the plate and this device has no room for it', async () => {
  const shared = browser();
  const studio = await visit(shared);
  edit(studio);
  await studio.keeper.flush();
  shared.storage.fill();
  add(studio);
  assert.equal(await studio.keeper.flush(), true);
  assert.deepEqual(
    (await projects(shared)).map((project) => project.doc),
    [studio.doc()],
  );
});

// --- The build that cannot be opened, or cannot be read ---

const NOT_OVER = 'Not saving over a build that could not be read',
  HELD = NOT_OVER + '. Export what you build here.';
// A build of a later version, which this studio refuses and the library keeps as it is.
const LATER = build('From the future', 2, { version: 99, moulds: [{ kind: 'curved' }] });
const DAMAGED = JSON.stringify(build('House', 3)).slice(0, 180);

test('row 7: a build the studio cannot open goes to the library as it is, and the studio opens an empty plate', async () => {
  const shared = browser();
  left(shared, LATER);
  const studio = await visit(shared);
  assert.deepEqual(studio.doc(), build('Untitled build', 0));
  assert.equal(studio.keeper.restored, false);
  assert.equal(studio.keeper.project, null, 'the plate is no project until it is edited');
  assert.deepEqual(studio.said, [NOT_OPENED]);
  const [only, ...more] = await projects(shared);
  assert.deepEqual(more, []);
  assert.deepEqual([only.name, only.doc], ['From the future', LATER]);
  assert.deepEqual(keptList(shared), []);
  // Looking at the empty plate and leaving writes over nothing. Nor does a second visit make a second project.
  assert.deepEqual(mirror(shared), LATER);
  const again = await visit(shared);
  assert.deepEqual(again.said, [NOT_OPENED]);
  assert.equal((await projects(shared)).length, 1);

  // What is built now is a project of its own, and the mirror is free for it.
  edit(again);
  assert.deepEqual(mirror(shared), again.doc());
  assert.equal(line(again), SAVED);
  await again.keeper.flush();
  assert.deepEqual(
    (await projects(shared)).map((project) => project.doc),
    [LATER, again.doc()],
  );
  assert.deepEqual(keptList(shared), []);
  assert.deepEqual((await visit(shared)).said, []);
});

test('row 7: the current project opens beside a text that does not, and stays the current one', async () => {
  for (const refused of [LATER, DAMAGED])
    for (const opens of [true, false]) {
      const shared = browser();
      const doc = opens ? build('House', 3) : { ...LATER, name: 'Another' };
      const { id } = await shared.library.create({ doc });
      await shared.library.open(id);
      left(shared, refused);
      const studio = tab(shared);
      await studio.opened;
      // This is so before anything else is done, so that a page closed here leaves it as it was.
      assert.equal(await shared.library.current(), id);
      await studio.keeper.flush();
      assert.deepEqual(studio.doc(), opens ? doc : build('Untitled build', 0));
      assert.equal(studio.keeper.restored, opens);
      assert.deepEqual(studio.said, [refused === LATER ? NOT_OPENED : NOT_READ]);
      assert.equal(await shared.library.current(), id);
      assert.equal((await projects(shared)).length, refused === LATER ? 2 : 1);
      assert.equal(shared.storage.getItem(MIRROR), text(refused));
    }
});

test('row 7: it is the current project that opens, and not the one the mark beside the text names', async () => {
  const shared = browser();
  const house = await shared.library.create({ doc: build('House', 3) });
  const tower = await shared.library.create({ doc: build('Tower', 4) });
  await shared.library.open(tower.id);
  left(shared, LATER, { project: house.id, seen: house.modified, owed: true });
  const studio = await visit(shared);
  assert.deepEqual(studio.doc(), build('Tower', 4));
  assert.equal(await shared.library.current(), tower.id);
  assert.equal(studio.keeper.failures, 0);
});

test('row 7: with no project at all the plate is empty, and nothing has failed', async () => {
  const shared = browser();
  left(shared, LATER);
  const studio = await visit(shared);
  assert.equal(studio.keeper.failures, 0);
  assert.equal(studio.doc().bricks.length, 0);
  assert.equal((await projects(shared)).length, 1);
});

test('row 7: a build the studio cannot open that its own mark explains is not taken for somebody else’s', async () => {
  // With gravity on, a fall can leave a build whose own file the studio refuses.
  const refused = { ...build('House', 3), bricks: [...build('House', 3).bricks, build('House', 3).bricks[0]] };
  for (const mark of [
    { owed: false },
    { owed: true },
    { owed: true, seen: null },
    { owed: true, sent: hashOf(text(refused)) },
  ]) {
    const shared = browser();
    const { id, modified } = await shared.library.create({ doc: mark.seen === null ? refused : build('House', 2) });
    let { seen = modified } = mark;
    if (!mark.owed) ({ modified: seen } = await shared.library.save(id, refused));
    if (mark.sent) await shared.library.save(id, refused);
    left(shared, refused, { project: id, ...mark, seen, sent: mark.seen === null ? hashOf(text(refused)) : mark.sent });
    const studio = await visit(shared);
    assert.deepEqual(studio.said, [NOT_OPENED]);
    assert.deepEqual(studio.doc().bricks, []);
    assert.deepEqual(
      (await projects(shared)).map((project) => [project.id, project.name, project.doc]),
      [[id, 'House', refused]],
      JSON.stringify(mark),
    );
    assert.equal(marked(shared).owed, false);
    await visit(shared);
    assert.equal((await projects(shared)).length, 1);
  }
});

test('row 7: where the library has a later state of it that does open, that opens', async () => {
  const shared = browser();
  const { id, modified } = await shared.library.create({ doc: LATER });
  await shared.library.save(id, build('Mended', 2));
  left(shared, LATER, { project: id, seen: modified });
  const studio = await visit(shared);
  assert.deepEqual(studio.doc(), build('Mended', 2));
  assert.deepEqual(studio.said, []);
  assert.equal((await projects(shared)).length, 1);
});

test('row 7: a text that is damaged or no build at all is kept as text', async () => {
  for (const damaged of [DAMAGED, 'null', '{"format":"something else","bricks":[]}']) {
    const shared = browser();
    left(shared, damaged);
    const studio = await visit(shared);
    assert.deepEqual(studio.doc(), build('Untitled build', 0));
    assert.deepEqual(studio.said, [NOT_READ]);
    assert.deepEqual(
      keptList(shared).map((entry) => entry.text),
      [damaged],
    );
    assert.equal(typeof keptList(shared)[0].at, 'number');
    assert.equal(studio.keeper.unopened, damaged);
    assert.equal(shared.storage.getItem(MIRROR), damaged);
    assert.deepEqual(await projects(shared), []);

    // Coming back without having built anything finds it as it was, once.
    const again = await visit(shared);
    assert.equal(keptList(shared).length, 1);
    edit(again);
    await again.keeper.flush();
    assert.deepEqual(mirror(shared), again.doc());
    assert.deepEqual(
      keptList(shared).map((entry) => entry.text),
      [damaged],
    );
    const last = await visit(shared);
    assert.deepEqual(last.said, []);
    assert.deepEqual(last.doc(), again.doc());
    assert.equal(last.keeper.unopened, damaged);
  }
});

test('an empty text in the old key is nothing saved, as it was for 0.12', async () => {
  for (const options of [{}, NO_LIBRARY]) {
    const shared = browser();
    left(shared, '');
    shared.storage.fill();
    const studio = await visit(shared, options);
    assert.deepEqual(studio.said, []);
    assert.equal(studio.keeper.unopened, null);
    assert.deepEqual(shared.storage.written, []);
    shared.storage.room += 1000;
    edit(studio);
    assert.deepEqual(mirror(shared), studio.doc());
    // Nor is it moved out of the way later in the visit.
    shared.storage.setItem(MIRROR, '');
    edit(studio);
    assert.deepEqual(mirror(shared), studio.doc());
    assert.deepEqual(keptList(shared), []);
    assert.deepEqual(studio.said, []);
  }
});

test('row 8: without the library a text that does not open is kept as text, a build of a later version too', async () => {
  for (const refused of [DAMAGED, text(LATER)]) {
    const shared = browser();
    left(shared, refused);
    const studio = await visit(shared, { openStore: refuse });
    assert.deepEqual(studio.said, [NOT_READ]);
    assert.deepEqual(studio.doc().bricks, []);
    assert.deepEqual(
      keptList(shared).map((entry) => entry.text),
      [refused],
    );
    edit(studio);
    assert.deepEqual(mirror(shared), studio.doc());
    assert.equal(line(studio), SAVED);
    assert.deepEqual(
      keptList(shared).map((entry) => entry.text),
      [refused],
    );
  }
});

test('the unreadable build: of four such texts the newest three are kept', async () => {
  const shared = browser();
  for (const damaged of ['one', 'two', 'three', 'four']) {
    left(shared, damaged);
    await visit(shared);
  }
  assert.deepEqual(
    keptList(shared).map((entry) => entry.text),
    ['two', 'three', 'four'],
  );
});

test('the unreadable build: where nothing can keep it, nothing is written over it, and the studio says so once', async () => {
  for (const openStore of [refuse, undefined]) {
    const shared = browser();
    left(shared, DAMAGED);
    shared.storage.fill();
    const studio = await visit(shared, openStore && { openStore });
    assert.deepEqual(studio.said, [HELD]);
    assert.equal(line(studio), NOT_OVER);
    // Room that comes up later in the visit changes nothing about it.
    shared.storage.room += 100_000;
    for (let i = 0; i < 2; i++) {
      add(studio);
      studio.keeper.autosave();
      if (openStore) assert.equal(line(studio), NOT_OVER);
      assert.equal(await studio.keeper.flush(), !openStore);
      assert.equal(line(studio), openStore ? NOT_OVER : IN_LIBRARY);
    }
    assert.equal(shared.storage.getItem(MIRROR), DAMAGED);
    // The mark beside it says which project the next visit is to open, once the library has one.
    assert.deepEqual(new Set(shared.storage.written), new Set(openStore ? [] : [MARKED]));
    assert.deepEqual(studio.said, [HELD]);
    assert.deepEqual(
      (await projects(shared)).map((project) => project.doc),
      openStore ? [] : [studio.doc()],
    );
  }
});

for (const markFits of [true, false])
  test(`the unreadable build: what was built beside it is there on the next visit${markFits ? '' : ', also where no mark has room'}`, async () => {
    const shared = browser();
    const junk = 'junk '.repeat(500);
    left(shared, junk);
    // Room for a mark or for nothing, and never for a copy of the text.
    shared.storage.fill();
    if (markFits) shared.storage.room += 1000;
    let studio = await visit(shared);
    for (let i = 0; i < 2; i++) {
      edit(studio);
      await studio.keeper.flush();
      assert.equal(line(studio), IN_LIBRARY);
      const next = await visit(shared);
      assert.deepEqual(next.doc(), studio.doc());
      assert.deepEqual(next.said, [HELD], 'nothing has changed about that');
      assert.equal(shared.storage.getItem(MIRROR), junk);
      studio = next;
    }
    assert.deepEqual(await named(shared), [['Untitled build', studio.doc()]]);

    // There is room again: the text gets its copy, and the build opens all the same.
    shared.storage.room += 100_000;
    const last = await visit(shared);
    assert.deepEqual(last.doc(), studio.doc());
    assert.deepEqual(last.said, [NOT_READ]);
    assert.equal(last.keeper.unopened, junk);
    edit(last);
    await last.keeper.flush();
    assert.deepEqual(mirror(shared), last.doc());
    assert.equal(line(last), SAVED);
    assert.equal(marked(shared).next, undefined);
    assert.deepEqual((await visit(shared)).said, []);
  });

for (const markFits of [true, false])
  test(`the unreadable build: on a full device what is built after a build of a later version opens${markFits ? '' : ', also where no mark has room'}`, async () => {
    const shared = browser();
    left(shared, LATER);
    if (markFits) await visit(shared);
    shared.storage.fill();
    const studio = await visit(shared);
    openBuild(studio, build('Tower', 9));
    edit(studio);
    await studio.keeper.flush();
    assert.equal(line(studio), IN_LIBRARY);
    const next = await visit(shared);
    assert.deepEqual(next.doc(), studio.doc());
    assert.deepEqual(next.said, [NOT_OPENED]);
    assert.deepEqual(mirror(shared), LATER);
    assert.deepEqual(await named(shared), [
      ['From the future', LATER],
      ['Tower', studio.doc()],
    ]);
  });

test('row 9: a current project that does not open is left as it is, and the plate is empty', async () => {
  const shared = browser();
  const { id } = await shared.library.create({ doc: LATER });
  await shared.library.open(id);
  const before = await stored(shared);
  const studio = await visit(shared);
  assert.deepEqual(studio.doc(), build('Untitled build', 0));
  assert.deepEqual(studio.said, [NOT_OPENED]);
  assert.equal(studio.keeper.project, null);
  assert.deepEqual(await stored(shared), before);
  assert.deepEqual(shared.storage.written, []);
  edit(studio);
  await studio.keeper.flush();
  assert.deepEqual(
    (await projects(shared)).map((project) => project.doc),
    [LATER, studio.doc()],
  );
});

test('row 9: a mirror that opens is on the plate though the project went on to something that does not', async () => {
  const shared = browser();
  const { id, modified } = await shared.library.create({ doc: build('House', 3) });
  await shared.library.save(id, LATER);
  left(shared, build('House', 3), { project: id, seen: modified });
  const studio = await visit(shared);
  assert.deepEqual(studio.doc(), build('House', 3));
  assert.deepEqual(studio.said, [NOT_OPENED]);
  assert.equal(studio.keeper.project, null);
  assert.deepEqual(
    (await projects(shared)).map((project) => project.doc),
    [LATER],
  );
  // Building on makes it a project of its own.
  edit(studio);
  await studio.keeper.flush();
  assert.deepEqual(
    (await projects(shared)).map((project) => project.doc),
    [LATER, studio.doc()],
  );
});

// --- A library that is slow, goes away or is of a later version ---

const never = new Promise(() => {});
const turns = () => new Promise((resolve) => setTimeout(resolve, 5));

test('the library: a build in the mirror is shown at once, and after two seconds of silence the visit does without', async () => {
  const shared = browser();
  left(shared, build('House', 3));
  let open;
  const studio = tab(shared, { openStore: () => new Promise((resolve) => (open = resolve)) });
  assert.deepEqual(studio.doc(), build('House', 3));
  await studio.opened;
  studio.later(1999);
  await turns();
  assert.equal(studio.keeper.state, 'opening');
  studio.later(1);
  await turns();
  assert.equal(studio.keeper.state, 'unavailable');
  // It does open in the end, and that changes nothing any more.
  open(shared.store);
  edit(studio);
  assert.equal(await studio.keeper.flush(), false);
  assert.equal(studio.keeper.state, 'unavailable');
  assert.deepEqual(mirror(shared), studio.doc());
  assert.deepEqual((await stored(shared)).projects, []);
  assert.deepEqual(studio.said, []);
});

test('the library: a visit with nothing to show waits for it, and two seconds at most', async () => {
  for (const [seeded, says] of [
    [null, []],
    [DAMAGED, [NOT_READ]],
    [text(LATER), [NOT_READ]],
  ]) {
    const shared = browser();
    if (seeded) left(shared, seeded);
    const studio = tab(shared, { openStore: () => never });
    let settled = false;
    studio.opened.then(() => (settled = true));
    studio.later(1999);
    await turns();
    assert.equal(settled, false);
    studio.later(1);
    await studio.opened;
    assert.deepEqual(studio.doc(), build('Untitled build', 0));
    assert.equal(studio.keeper.state, 'unavailable');
    assert.deepEqual(studio.said, says);
  }
});

test('the library: a page that is busy for longer than the two seconds has not used them up', async (t) => {
  // The studio's own clock this time. A tick is a stretch in which the page does nothing else, however long it is.
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const settled = () => new Promise((resolve) => setImmediate(resolve));
  for (const answers of [true, false]) {
    const shared = browser();
    left(shared, build('House', 2));
    let answer;
    const keeper = new Keeper({
      model: new Model(),
      storage: shared.storage,
      openStore: () => new Promise((resolve) => (answer = resolve)),
      say() {},
      status() {},
      log() {},
    });
    keeper.open();
    t.mock.timers.tick(10_000);
    await settled();
    assert.equal(keeper.state, 'opening');
    if (answers) answer(shared.store);
    for (let i = 0; i < 9; i++) {
      await settled();
      assert.equal(keeper.state, answers ? 'ready' : 'opening');
      t.mock.timers.tick(200);
    }
    await settled();
    assert.equal(keeper.state, answers ? 'ready' : 'unavailable');
  }
});

test('the library: one that opens after a second and a half is not too late', async () => {
  const shared = browser();
  const { id } = await shared.library.create({ doc: build('House', 3) });
  await shared.library.open(id);
  let open;
  const studio = tab(shared, { openStore: () => new Promise((resolve) => (open = resolve)) });
  studio.later(1500);
  open(shared.store);
  await studio.opened;
  assert.deepEqual(studio.doc(), build('House', 3));
  assert.equal(studio.keeper.state, 'ready');
  studio.later(500);
  await turns();
  assert.equal(studio.keeper.state, 'ready');
});

test('the library: one that opens and then says no more holds the start up for two seconds at most', async () => {
  for (const seeded of [null, text(LATER)]) {
    const shared = browser();
    await shared.library.open((await shared.library.create({ doc: build('House', 3) })).id);
    if (seeded) left(shared, seeded);
    const doors = gate(shared.store);
    doors.shut();
    const studio = tab(shared, { openStore: async () => doors.store });
    await turns();
    studio.later(2000);
    await studio.opened;
    assert.equal(studio.keeper.state, 'unavailable');
    assert.deepEqual(studio.doc(), build('Untitled build', 0));
    assert.deepEqual(studio.said, seeded ? [NOT_READ] : []);
    // What it says after that is not taken up halfway.
    doors.unlock();
    await turns();
    assert.deepEqual(studio.doc(), build('Untitled build', 0));
    edit(studio);
    assert.deepEqual(mirror(shared), studio.doc());
  }
});

const madeLater = () => {
  const words = 'A newer version of Bricklab made the projects in this browser. They are safe. Reload to update.';
  return new LibraryError('storage', words, { cause: new DOMException('Version 1 is less than 2.', 'VersionError') });
};
test('the library: one that a later version made is said to be so, and the studio works on the mirror', async () => {
  for (const seeded of [null, build('House', 3)]) {
    const shared = browser();
    if (seeded) left(shared, seeded);
    const studio = await visit(shared, { openStore: () => Promise.reject(madeLater()) });
    assert.deepEqual(studio.said, [madeLater().message]);
    assert.equal(studio.keeper.state, 'unavailable');
    edit(studio);
    assert.equal(await studio.keeper.flush(), false);
    assert.deepEqual(mirror(shared), studio.doc());
    assert.equal(line(studio), SAVED);
    assert.equal(studio.said.length, 1);
  }
});

// A database that was closed from outside: every call fails until the store is opened again.
function closing(shared) {
  const doors = gate(shared.store);
  let opened = 0;
  return {
    get opened() {
      return opened;
    },
    openStore: async () => {
      opened++;
      doors.refuse = null;
      if (doors.shutFor?.(opened)) throw doors.shutFor(opened);
      return doors.store;
    },
    // The library passes the browser's own error on as the cause, and the store can have wrapped it once more.
    close: () =>
      (doors.refuse = new LibraryError('storage', 'Closed.', {
        cause: new DOMException('The database connection is closing.', 'InvalidStateError'),
      })),
    doors,
  };
}
test('the library: a database that was closed from outside is opened again, once in a visit', async () => {
  const shared = browser();
  const database = closing(shared);
  const studio = await visit(shared, database);
  edit(studio);
  await studio.keeper.flush();
  database.close();
  edit(studio);
  assert.equal(await studio.keeper.flush(), true, 'the save goes through all the same');
  assert.equal(database.opened, 2);
  assert.equal(studio.keeper.state, 'ready');
  assert.equal(studio.keeper.failures, 0);
  assert.deepEqual(
    (await projects(shared)).map((project) => project.doc),
    [studio.doc()],
  );
  database.close();
  edit(studio);
  assert.equal(await studio.keeper.flush(), false);
  assert.equal(database.opened, 2);
  assert.equal(studio.keeper.state, 'unavailable');
  assert.deepEqual(studio.said, ['Your library cannot be saved to. Only the copy on this device is being kept.']);
  assert.deepEqual(mirror(shared), studio.doc());
});

test('the library: a database that cannot be opened again is unavailable from then on', async () => {
  for (const [why, says] of [
    [
      new LibraryError('storage', 'No.'),
      'Your library cannot be saved to. Only the copy on this device is being kept.',
    ],
    [madeLater(), madeLater().message],
  ]) {
    const shared = browser();
    const database = closing(shared);
    const studio = await visit(shared, database);
    edit(studio);
    await studio.keeper.flush();
    database.doors.shutFor = () => why;
    database.close();
    edit(studio);
    assert.equal(await studio.keeper.flush(), false);
    assert.equal(studio.keeper.state, 'unavailable');
    assert.deepEqual(studio.said, [says]);
    assert.deepEqual(mirror(shared), studio.doc());
  }
});

test('the library: one that hangs when it is opened again does not hold the visit up either', async () => {
  const shared = browser();
  const database = closing(shared);
  let opened = 0;
  const openStore = () => (opened++ ? never : database.openStore());
  const studio = await visit(shared, { openStore });
  edit(studio);
  await studio.keeper.flush();
  database.close();
  edit(studio);
  const flushed = studio.keeper.flush();
  await turns();
  studio.later(2000);
  assert.equal(await flushed, false);
  assert.equal(studio.keeper.state, 'unavailable');
});

test('the library: a call the browser cut off is one failure of three, and the store opens itself again', async () => {
  const shared = browser();
  const database = closing(shared);
  const studio = await visit(shared, database);
  edit(studio);
  await studio.keeper.flush();
  database.doors.refuse = new DOMException('The browser closed the database.', 'AbortError');
  edit(studio);
  assert.equal(await studio.keeper.flush(), false);
  assert.equal(studio.keeper.failures, 1);
  assert.equal(database.opened, 1);
  database.doors.refuse = null;
  assert.equal(await studio.keeper.flush(), true);
  assert.equal(studio.keeper.failures, 0);
});

test('the library: where its data was cleared while the studio is open, the build on the plate becomes a new project', async () => {
  const shared = browser();
  const database = closing(shared);
  const studio = await visit(shared, { openStore: async () => (await database.openStore()) && { ...shared.store } });
  edit(studio);
  await studio.keeper.flush();
  for (const { id } of await shared.library.list()) await shared.library.forget(id);
  edit(studio);
  assert.equal(await studio.keeper.flush(), true);
  assert.deepEqual(
    (await projects(shared)).map((project) => project.doc),
    [studio.doc()],
  );
  assert.deepEqual(studio.said, ['This build was deleted from your library. It is saved there again, as a new one.']);
});

// --- Builds that are left, and that Undo brings back ---

// Opens another build, as a starter, the Concorde or a file does.
const openBuild = (studio, doc) => studio.model.replace(doc, { build: {} });
const named = async (shared) => (await projects(shared)).map((project) => [project.name, project.doc]);
// A studio in a tab that can be closed at any moment, and whose library can be held up.
async function gated(shared, options) {
  const doors = gate(shared.store);
  const studio = await visit(shared, { openStore: async () => doors.store, ...options });
  return Object.assign(studio, { doors });
}

test('a build that is left: it stays in the library with its last edit, and the one that came is a project of its own', async () => {
  const shared = browser();
  left(shared, build('House', 2));
  const studio = await visit(shared);
  // The autosave has not come round to this edit.
  add(studio);
  const house = studio.doc();
  openBuild(studio, build('Boat', 4));
  studio.keeper.autosave();
  assert.deepEqual(mirror(shared), build('Boat', 4));
  assert.equal(await studio.keeper.flush(), true);
  assert.deepEqual(await named(shared), [
    ['House', house],
    ['Boat', build('Boat', 4)],
  ]);
  const [, boat] = await projects(shared);
  assert.equal(studio.keeper.project, boat.id);
  assert.equal(await shared.library.current(), boat.id);
  assert.deepEqual([marked(shared).project, marked(shared).owed], [boat.id, false]);
  assert.deepEqual(keptList(shared), []);
  assert.deepEqual(studio.said, []);

  // What is built on one never gets into the other.
  edit(studio);
  await studio.keeper.flush();
  assert.deepEqual(await named(shared), [
    ['House', house],
    ['Boat', studio.doc()],
  ]);
});

test('a build that is left: its last edit is on this device before another turn of the event loop', async () => {
  const shared = browser();
  left(shared, build('House', 2));
  const studio = await gated(shared);
  studio.doors.shut();
  add(studio);
  const house = studio.doc();
  openBuild(studio, build('Boat', 4));
  assert.deepEqual(mirror(shared), house);
  // The page goes away here.
  studio.doors.close();
  const next = await visit(shared);
  assert.deepEqual(next.doc(), house);
  assert.deepEqual(await named(shared), [['House', house]]);
});

test('a build that is left: while the library does not answer it waits beside the mirror, and the next visit has both', async () => {
  const shared = browser();
  left(shared, build('House', 2));
  const studio = await gated(shared);
  studio.doors.shut();
  add(studio);
  const house = studio.doc();
  openBuild(studio, build('Boat', 4));
  studio.keeper.autosave();
  add(studio);
  studio.keeper.autosave();
  const boat = studio.doc();
  assert.deepEqual(mirror(shared), boat);
  assert.deepEqual(
    keptList(shared).map((entry) => entry.text),
    [text(house)],
  );
  assert.equal(studio.keeper.kept, 0, 'it is none of the texts nobody can open');
  studio.doors.close();

  const next = await visit(shared);
  assert.deepEqual(next.doc(), boat);
  assert.deepEqual(
    new Map(await named(shared)),
    new Map([
      ['House', house],
      ['Boat', boat],
    ]),
  );
  assert.equal((await projects(shared)).length, 2);
  assert.deepEqual(keptList(shared), []);
  assert.deepEqual(next.said, []);
});

test('a build that is left: Undo brings it back as the project it is, and Redo the other one', async () => {
  const shared = browser();
  left(shared, build('House', 2));
  const studio = await visit(shared);
  edit(studio);
  openBuild(studio, build('Boat', 4));
  await studio.keeper.flush();
  const before = await named(shared),
    [house, boat] = await projects(shared);
  for (const [step, project] of [
    ['undo', house],
    ['redo', boat],
    ['undo', house],
  ]) {
    studio.model[step]();
    assert.equal(await studio.keeper.flush(), true);
    assert.equal(studio.keeper.project, project.id);
    assert.deepEqual(mirror(shared), project.doc);
    assert.equal(marked(shared).project, project.id);
    assert.equal(await shared.library.current(), project.id);
    assert.deepEqual(await named(shared), before, 'nothing was saved');
  }
  // One step further back is the edit, in the same project.
  studio.model.undo();
  await studio.keeper.flush();
  assert.deepEqual(await named(shared), [
    ['Boat', build('Boat', 4)],
    ['House', build('House', 2)],
  ]);
  assert.deepEqual(studio.said, []);
});

test('a build that is left: one that comes back after its project was deleted becomes a new project', async () => {
  const shared = browser();
  left(shared, build('House', 2));
  const studio = await visit(shared);
  const { project } = studio.keeper;
  openBuild(studio, build('Boat', 4));
  await studio.keeper.flush();
  await shared.library.remove(project);
  studio.model.undo();
  assert.equal(await studio.keeper.flush(), true);
  assert.notEqual(studio.keeper.project, project);
  assert.equal(await shared.library.current(), studio.keeper.project);
  assert.deepEqual(await named(shared), [
    ['Boat', build('Boat', 4)],
    ['House', build('House', 2)],
  ]);
  assert.deepEqual(studio.said, ['This build was deleted from your library. It is saved there again, as a new one.']);
});

test('a build that is left: one whose project was renamed meanwhile comes back with the new name, and keeps it', async () => {
  const shared = browser();
  left(shared, build('House', 2));
  const studio = await visit(shared);
  edit(studio);
  const { project } = studio.keeper;
  openBuild(studio, build('Boat', 4));
  await studio.keeper.flush();
  await shared.library.rename(project, 'Townhouse');
  studio.model.undo();
  await studio.keeper.flush();
  assert.equal(studio.model.name, 'Townhouse');
  // Undo goes back to a moment at which it had the old name.
  studio.model.undo();
  await studio.keeper.flush();
  edit(studio);
  await studio.keeper.flush();
  assert.equal(studio.model.name, 'Townhouse');
  assert.deepEqual(
    (await projects(shared)).map((one) => [one.id === project, one.name, one.doc.name]),
    [
      [false, 'Boat', 'Boat'],
      [true, 'Townhouse', 'Townhouse'],
    ],
  );
});

test('a build that is left: a change that leaves none writes nothing into the build that was left before', async () => {
  const shared = browser();
  left(shared, build('House', 2));
  const studio = await visit(shared);
  openBuild(studio, build('Boat', 4));
  for (let i = 0; i < 3; i++) add(studio);
  await studio.keeper.flush();
  openBuild(studio, build('Tower', 5));
  for (let i = 0; i < 3; i++) add(studio);
  await studio.keeper.flush();
  const docs = new Map(await named(shared));
  assert.deepEqual([...docs.keys()].sort(), ['Boat', 'House', 'Tower']);
  assert.deepEqual(docs.get('House'), build('House', 2));
  assert.deepEqual(docs.get('Boat').bricks.length, 7);
  assert.deepEqual(docs.get('Tower'), studio.doc());
});

test('a build that is left: it is kept as it was at that moment, and not as something changed it later', async () => {
  const shared = browser();
  left(shared, build('House', 2, { note: { lines: ['one'] } }));
  const studio = await gated(shared);
  add(studio);
  const house = structuredClone(studio.doc());
  const { note } = studio.model.extra;
  studio.doors.shut();
  openBuild(studio, build('Boat', 4));
  // The model lets nobody write into a build that was left.
  assert.throws(() => note.lines.push('two'), TypeError);
  studio.doors.unlock();
  await studio.keeper.flush();
  assert.deepEqual(new Map(await named(shared)).get('House'), house);
});

test('a build that is left: it is saved, and so is the next one, where another listener of the model throws', async () => {
  const shared = browser();
  left(shared, build('House', 2));
  const studio = await visit(shared);
  studio.model.onChange(() => {
    throw new Error('The scene could not be drawn.');
  });
  assert.throws(() => add(studio), /could not be drawn/);
  const house = studio.doc();
  assert.throws(() => openBuild(studio, build('Boat', 4)), /could not be drawn/);
  assert.equal(await studio.keeper.flush(), true);
  assert.deepEqual(
    new Map(await named(shared)),
    new Map([
      ['House', house],
      ['Boat', build('Boat', 4)],
    ]),
  );
});

test('a build that is left: whatever goes wrong, the model and its other listeners never hear of it', async () => {
  const shared = browser();
  left(shared, build('House', 2));
  const studio = await visit(shared);
  let heard = 0;
  studio.model.onChange(() => heard++);
  shared.storage.setItem = shared.storage.getItem = () => {
    throw new DOMException('Access is denied.', 'SecurityError');
  };
  studio.model.serialize = () => {
    throw new Error('This should not reach anybody.');
  };
  openBuild(studio, build('Boat', 4));
  assert.equal(heard, 1);
  assert.equal(studio.model.name, 'Boat');
});

test('a build that is left: an empty plate makes no project, and a build that was there for a moment does', async () => {
  const shared = browser();
  const studio = await visit(shared);
  openBuild(studio, build('Boat', 4));
  openBuild(studio, build('Tower', 5));
  await studio.keeper.flush();
  openBuild(studio, build('Untitled build', 0));
  assert.equal(await studio.keeper.flush(), true);
  assert.deepEqual(await named(shared), [
    ['Boat', build('Boat', 4)],
    ['Tower', build('Tower', 5)],
  ]);
  assert.deepEqual(mirror(shared), build('Untitled build', 0));
  // The plate was left empty, and that is how it is found.
  assert.deepEqual((await visit(shared)).doc(), build('Untitled build', 0));
  // All the way back to the empty plate the visit began with.
  for (let i = 0; i < 3; i++) studio.model.undo();
  await studio.keeper.flush();
  assert.deepEqual(studio.doc(), build('Untitled build', 0));
  assert.equal((await projects(shared)).length, 2);
});

test('a build that is left: without the library the newest three of them wait on this device until there is one', async () => {
  const shared = browser();
  left(shared, 'a damaged text');
  await visit(shared, { openStore: refuse });
  const studio = await visit(shared, { openStore: refuse });
  const docs = [];
  for (const name of ['Boat', 'Tower', 'House', 'Crane', 'Bridge']) {
    openBuild(studio, build(name, 2));
    docs.push(edit(studio));
    assert.deepEqual(mirror(shared), docs.at(-1));
    assert.equal(line(studio), SAVED);
  }
  assert.equal(studio.keeper.unopened, 'a damaged text', 'it is not pushed out');
  const next = await visit(shared);
  assert.deepEqual(next.doc(), docs.at(-1));
  // The one on the plate and the three before it. In 0.12 only the first of these was there.
  const there = docs.slice(-4);
  assert.deepEqual((await projects(shared)).map((project) => text(project.doc)).sort(), there.map(text).sort());
  assert.deepEqual(
    keptList(shared).map((entry) => entry.text),
    ['a damaged text'],
  );
  await visit(shared);
  assert.equal((await projects(shared)).length, 4);
});

test('a build that is left: the same starter opened again and again waits on this device once', async () => {
  const shared = browser();
  const studio = await visit(shared, { openStore: refuse });
  for (let i = 0; i < 5; i++)
    for (const name of ['Boat', 'Tower']) {
      openBuild(studio, build(name, 2));
      studio.keeper.autosave();
      assert.ok(keptList(shared).length <= 2);
    }
  await visit(shared);
  // The second tower is the one on the plate.
  assert.deepEqual((await named(shared)).map(([name]) => name).sort(), ['Boat', 'Tower', 'Tower']);
});

test('a build that is left: with no room beside the mirror it goes to the library first, and then the mirror is written', async () => {
  const shared = browser();
  left(shared, build('House', 9));
  const studio = await gated(shared);
  shared.storage.fill();
  studio.doors.shut();
  studio.model.undo();
  studio.model.remove(studio.model.bricks[8].id);
  const house = studio.doc();
  openBuild(studio, build('Boat', 4));
  studio.keeper.autosave();
  assert.deepEqual(mirror(shared), house, 'the only copy of it stays where it is');
  assert.equal(line(studio), FAILED);
  studio.doors.unlock();
  assert.equal(await studio.keeper.flush(), true);
  assert.deepEqual(mirror(shared), build('Boat', 4));
  assert.equal(line(studio), SAVED);
  assert.equal(marked(shared).owed, false);
  assert.deepEqual(
    new Map(await named(shared)),
    new Map([
      ['House', house],
      ['Boat', build('Boat', 4)],
    ]),
  );
});

test('a build that is left: with no room beside the mirror and no library it gives way to the one on the plate', async () => {
  const shared = browser();
  left(shared, build('House', 9));
  const studio = await visit(shared, NO_LIBRARY);
  shared.storage.fill();
  // Less than a mark takes, which the house was saved without.
  shared.storage.room += 100;
  openBuild(studio, build('Boat', 4));
  studio.keeper.autosave();
  // As 0.12 did it: what is on the plate is what is saved.
  assert.deepEqual(mirror(shared), build('Boat', 4));
  assert.equal(line(studio), SAVED);
  assert.deepEqual(studio.said, []);
  // Undo still has the house, and then it is the one that is saved.
  studio.model.undo();
  studio.keeper.autosave();
  assert.deepEqual(mirror(shared), build('House', 9));
  assert.equal(line(studio), SAVED);
});

test('saving: without a library the mark makes room for the build before any build does', async () => {
  const shared = browser();
  const studio = await visit(shared, NO_LIBRARY);
  const house = edit(studio);
  openBuild(studio, build('Boat', 4));
  studio.keeper.autosave();
  shared.storage.fill();
  assert.notEqual(marked(shared), null);
  edit(studio);
  assert.deepEqual(mirror(shared), studio.doc());
  assert.equal(line(studio), SAVED);
  assert.deepEqual(
    keptList(shared).map((entry) => entry.text),
    [text(house)],
  );
  assert.deepEqual(studio.said, []);
  // What it wrote there is still known for its own.
  edit(studio);
  assert.deepEqual(mirror(shared), studio.doc());
  assert.equal(keptList(shared).length, 1);
});

test('a build that is left: one that found a place among the kept texts gives it up again where the plate needs it', async () => {
  const shared = browser();
  const studio = await visit(shared, NO_LIBRARY);
  const sized = (name, size) => build(name, 1, { notes: 'x'.repeat(size) });
  openBuild(studio, sized('First', 1400));
  studio.keeper.autosave();
  openBuild(studio, sized('Second', 1000));
  studio.keeper.autosave();
  shared.storage.fill();
  // With the first one gone there is room to put the second one aside, and not for this one besides.
  openBuild(studio, sized('Third', 2200));
  studio.keeper.autosave();
  assert.deepEqual(mirror(shared), sized('Third', 2200));
  assert.deepEqual(keptList(shared), []);
  assert.equal(line(studio), SAVED);
});

test('a build that is left: without a library the oldest ones waiting give way, and the plate is always saved', async () => {
  const shared = browser({ room: 9000 });
  left(shared, 'a damaged text');
  let studio = await visit(shared, NO_LIBRARY);
  const docs = [];
  for (let i = 0; i < 12; i++) {
    openBuild(studio, build(`Build ${i}`, 12));
    docs.push(edit(studio));
    assert.deepEqual(mirror(shared), docs.at(-1), `build ${i}`);
    assert.equal(line(studio), SAVED);
    // A visit that finds the room taken up by earlier ones goes on in the same way.
    if (i === 7) studio = await visit(shared, NO_LIBRARY);
  }
  const waiting = keptList(shared).filter((entry) => entry.owed);
  assert.ok(waiting.length >= 1 && waiting.length <= 3, 'what has room beside the mirror is still there');
  assert.deepEqual(
    waiting.map((entry) => entry.text),
    docs.slice(-1 - waiting.length, -1).map(text),
    'the newest of them',
  );
  assert.equal(studio.keeper.unopened, 'a damaged text');
  assert.deepEqual(studio.said, []);
  assert.deepEqual((await visit(shared, NO_LIBRARY)).doc(), docs.at(-1));
});

test('a build that is left: where the plate has no room even so, nothing gives way for it', async () => {
  for (const others of [2, 0]) {
    const shared = browser();
    const studio = await visit(shared, NO_LIBRARY);
    for (let i = 0; i <= others; i++) {
      openBuild(studio, build(`Build ${i}`, 3));
      edit(studio);
    }
    shared.storage.fill();
    const before = [MIRROR, KEPT, MARKED].map((key) => shared.storage.getItem(key));
    for (let i = 0; i < 2; i++) {
      openBuild(studio, build('Crowd', 3, { notes: 'x'.repeat(5000 + i) }));
      studio.keeper.autosave();
      assert.deepEqual(
        [MIRROR, KEPT, MARKED].map((key) => shared.storage.getItem(key)),
        before,
      );
      assert.equal(line(studio), FAILED);
      studio.model.undo();
    }
    studio.keeper.autosave();
    assert.equal(line(studio), SAVED);
    // The one in the mirror still counts as one that needs a copy.
    const last = studio.doc();
    openBuild(studio, build('Crowd', 3, { notes: 'x'.repeat(5000) }));
    studio.keeper.autosave();
    shared.storage.room += 10_000;
    openBuild(studio, build('Raft', 1));
    studio.keeper.autosave();
    assert.deepEqual(mirror(shared), build('Raft', 1));
    assert.ok(keptList(shared).some((entry) => entry.text === text(last)));
  }
});

test('a build that is left: with a library that has yet to answer it keeps its place, and gives way when there is none', async () => {
  const shared = browser();
  left(shared, build('House', 9));
  shared.storage.fill();
  let refused;
  const studio = tab(shared, { openStore: () => new Promise((_, reject) => (refused = reject)) });
  openBuild(studio, build('Boat', 4));
  studio.keeper.autosave();
  assert.deepEqual(mirror(shared), build('House', 9));
  assert.equal(line(studio), FAILED);
  refused(new LibraryError('storage', 'No database here.'));
  await studio.keeper.flush();
  assert.deepEqual(mirror(shared), build('Boat', 4), 'no other edit was needed');
  assert.equal(line(studio), SAVED);
});

test('a setting that has no room gets it from the builds that wait, and only without a library', async () => {
  for (const openStore of [refuse, undefined]) {
    const shared = browser();
    const studio = await gated(shared, openStore && { openStore });
    if (!openStore) studio.doors.shut();
    for (const name of ['Boat', 'Tower', 'House']) {
      openBuild(studio, build(name, 2));
      edit(studio);
    }
    const house = studio.doc(),
      waiting = keptList(shared).map((entry) => JSON.parse(entry.text).name);
    assert.deepEqual(waiting, ['Boat', 'Tower']);
    shared.storage.fill();
    const mark = shared.storage.getItem(MARKED);
    const write = () => {
      try {
        shared.storage.setItem('settings', 'x'.repeat(50));
        return true;
      } catch {
        return false;
      }
    };
    assert.equal(studio.keeper.makeRoom(write), !!openStore);
    assert.deepEqual(
      keptList(shared).map((entry) => JSON.parse(entry.text).name),
      openStore ? ['Tower'] : waiting,
    );
    assert.deepEqual(mirror(shared), house);
    assert.equal(shared.storage.getItem(MARKED), mark);
    // One that is too long for the room there could be costs no build.
    const before = keptList(shared);
    assert.equal(
      studio.keeper.makeRoom(() => false),
      false,
    );
    assert.deepEqual(keptList(shared), before);
  }
});

test('a setting that has no room leaves the build in the mirror the copy it needs when it is left', async () => {
  const shared = browser();
  const studio = await visit(shared, NO_LIBRARY);
  const house = edit(studio);
  assert.equal(
    studio.keeper.makeRoom(() => false),
    false,
  );
  openBuild(studio, build('Boat', 4));
  studio.keeper.autosave();
  assert.deepEqual(
    keptList(shared).map((entry) => entry.text),
    [text(house)],
  );
});

test('the unreadable build: without a library a build that waits makes room for the text, and the plate is saved', async () => {
  const shared = browser();
  const waiting = { project: 'before', seen: null, sent: null, stale: false, by: 'before' };
  shared.storage.setItem(KEPT, JSON.stringify([{ at: 1, text: text(build('Before', 9)), owed: waiting }]));
  left(shared, DAMAGED);
  shared.storage.fill();
  const studio = await visit(shared, NO_LIBRARY);
  assert.deepEqual(studio.said, [NOT_READ]);
  assert.equal(studio.keeper.unopened, DAMAGED);
  edit(studio);
  assert.deepEqual(mirror(shared), studio.doc());
  assert.equal(line(studio), SAVED);
});

test('a build that is left: while it has no place at all the studio does not say that all is saved', async () => {
  for (const openStore of [undefined, refuse]) {
    const shared = browser();
    const studio = await gated(shared, openStore && { openStore });
    edit(studio);
    await studio.keeper.flush();
    studio.doors.shut();
    // Another tab has the mirror. The boat needs more room than there is, and the raft after it does not.
    left(shared, build('Shed', 1), { project: 'their-shed', seen: 5 });
    shared.storage.room = 1000;
    openBuild(studio, build('Boat', 20));
    add(studio);
    openBuild(studio, build('Raft', 1));
    studio.keeper.autosave();
    assert.deepEqual(mirror(shared), build('Raft', 1));
    assert.equal(line(studio), FAILED);
    assert.deepEqual(studio.said, [FULL]);
    studio.doors.unlock();
    await studio.keeper.flush();
    assert.equal(line(studio), openStore ? FAILED : SAVED);
    assert.equal(
      (await named(shared)).some(([name]) => name === 'Boat'),
      !openStore,
    );
    if (!openStore) continue;
    // As soon as there is room it has a place, and then all is saved.
    shared.storage.room += 10_000;
    edit(studio);
    assert.ok(keptList(shared).some((entry) => JSON.parse(entry.text).name === 'Boat'));
    assert.equal(line(studio), SAVED);
  }
});

// --- What another studio writes to the old key ---

// Version 0.12. It reads the old key when it starts, writes it after every edit and when it is left, and knows of
// nothing else.
function old(shared) {
  const doc = shared.storage.getItem(MIRROR) ? mirror(shared) : build('Untitled build', 0);
  const leave = () => shared.storage.setItem(MIRROR, JSON.stringify(doc));
  return {
    leave,
    doc: () => structuredClone(doc),
    add() {
      const at = pieces++;
      doc.bricks.push({ ...build('old').bricks[0], id: `old-${at}`, x: 8, y: at % 90 });
      leave();
      return structuredClone(doc);
    },
    deleteLast() {
      doc.bricks.pop();
      leave();
      return structuredClone(doc);
    },
  };
}

test('0.12 by turns: two pieces adopted, three added here and the last deleted there, and the build of four is kept', async () => {
  const shared = browser();
  left(shared, build('House', 2));
  const studio = await visit(shared);
  for (let i = 0; i < 3; i++) {
    edit(studio);
    await studio.keeper.flush();
  }
  const five = studio.doc();
  const four = old(shared).deleteLast();
  assert.equal(four.bricks.length, 4);
  const next = await visit(shared);
  assert.deepEqual(next.doc(), { ...four, name: `House${EARLIER}` });
  assert.deepEqual(await named(shared), [
    ['House', five],
    [`House${EARLIER}`, four],
  ]);
});

test('0.12 by turns: what it writes while the studio is open is moved out of the mirror’s way and into the library', async () => {
  const shared = browser();
  left(shared, build('House', 2));
  const studio = await visit(shared);
  edit(studio);
  await studio.keeper.flush();
  const theirs = old(shared).add();
  // The page of 0.12 is closed; this one has the older build on its plate.
  edit(studio);
  assert.deepEqual(mirror(shared), studio.doc());
  assert.deepEqual(
    keptList(shared).map((entry) => entry.text),
    [text(theirs)],
    'in the same turn',
  );
  assert.equal(await studio.keeper.flush(), true);
  assert.deepEqual(
    new Map(await named(shared)),
    new Map([
      ['House', studio.doc()],
      [`House${EARLIER}`, theirs],
    ]),
  );
  assert.deepEqual(keptList(shared), []);
  assert.equal(await shared.library.current(), studio.keeper.project);
  assert.equal(marked(shared).project, studio.keeper.project);
  assert.deepEqual((await visit(shared)).doc(), studio.doc());
  assert.equal((await projects(shared)).length, 2);
});

test('0.12 by turns: what it writes waits on this device while the library does not answer', async () => {
  for (const openStore of [undefined, refuse]) {
    const shared = browser();
    left(shared, build('House', 2));
    for (const damaged of ['one', 'two', 'three'])
      shared.storage.setItem(KEPT, JSON.stringify(withText(keptList(shared), { at: 1, text: damaged })));
    const studio = await gated(shared, openStore && { openStore });
    studio.doors.shut();
    const theirs = [];
    for (let i = 0; i < 4; i++) {
      edit(studio);
      theirs.push(old(shared).add());
    }
    edit(studio);
    studio.doors.close();
    const kept = keptList(shared).map((entry) => entry.text);
    // Where there is no library at all no more than three builds wait, and they push nothing else out.
    const waiting = openStore ? theirs.slice(-3) : theirs;
    assert.deepEqual(kept, ['one', 'two', 'three', ...waiting.map(text)], 'and pushes nothing out');
    const next = await visit(shared);
    assert.deepEqual(next.doc(), studio.doc());
    const docs = (await projects(shared)).map((project) => text(project.doc));
    for (const doc of [...waiting, studio.doc()]) assert.ok(docs.includes(text(doc)));
    assert.deepEqual(
      keptList(shared).map((entry) => entry.text),
      ['one', 'two', 'three'],
    );
  }
});

test('0.12 by turns: it comes to the text that is on the plate here, and the library is not believed to have it', async () => {
  const shared = browser();
  left(shared, build('House', 2));
  const one = await visit(shared),
    two = await visit(shared);
  const house = one.doc();
  // The project goes on in the second tab, 0.12 opens that and takes the piece away again.
  edit(two);
  await two.keeper.flush();
  old(shared).deleteLast();
  assert.deepEqual(mirror(shared), house);
  // The first tab has a build of its own by now and comes back to the same text.
  edit(one);
  one.model.undo();
  old({ storage: { ...shared.storage, getItem: () => text(house) } }).leave();
  one.keeper.autosave();
  openBuild(one, build('Boat', 4));
  assert.equal(await one.keeper.flush(), true);
  const docs = (await projects(shared)).map((project) => text(project.doc.bricks));
  assert.ok(docs.includes(text(house.bricks)), 'what 0.12 left is in the library');
  assert.ok(docs.includes(text(two.doc().bricks)));
});

test('0.12 by turns: the empty build it leaves behind when somebody only looked is not kept', async () => {
  const shared = browser();
  const studio = await visit(shared);
  old(shared).leave();
  assert.deepEqual(mirror(shared), build('Untitled build', 0));
  edit(studio);
  assert.deepEqual(keptList(shared), []);
  await studio.keeper.flush();
  assert.deepEqual(
    (await projects(shared)).map((project) => project.doc),
    [studio.doc()],
  );
});

test('a text in the old key that is no build is kept as text before it is written over, and is said to be there', async () => {
  const shared = browser();
  const studio = await visit(shared);
  shared.storage.setItem(MIRROR, DAMAGED);
  assert.equal(studio.keeper.kept, 0);
  edit(studio);
  assert.deepEqual(mirror(shared), studio.doc());
  assert.equal(studio.keeper.unopened, DAMAGED);
  assert.equal(studio.keeper.kept, 1);
  assert.deepEqual(studio.said, [NOT_READ]);
});

test('0.12 by turns: with no room beside the mirror its text goes straight to the library, and nowhere without one', async () => {
  const shared = browser();
  left(shared, build('House', 2));
  const studio = await gated(shared);
  edit(studio);
  await studio.keeper.flush();
  const theirs = old(shared).add();
  shared.storage.fill();
  studio.doors.shut();
  edit(studio);
  assert.deepEqual(mirror(shared), theirs, 'it is not written over');
  assert.equal(line(studio), FAILED);
  shared.storage.room += 200;
  studio.doors.unlock();
  assert.equal(await studio.keeper.flush(), true);
  assert.deepEqual(mirror(shared), studio.doc());
  assert.equal(line(studio), SAVED);
  assert.deepEqual(
    new Map(await named(shared)),
    new Map([
      ['House', studio.doc()],
      [`House${EARLIER}`, theirs],
    ]),
  );

  const alone = await visit(shared, { openStore: refuse });
  const again = old(shared).add();
  shared.storage.fill();
  edit(alone);
  assert.deepEqual(mirror(shared), again);
  assert.equal(line(alone), FAILED);
  assert.deepEqual(alone.said, [FULL]);
});

// --- Two tabs of this studio ---

// The copies of other tabs that were kept as versions of a project before they were written over, newest first.
async function elsewhere(shared, id) {
  const versions = (await shared.library.versions(id)).filter(({ reason }) => reason === 'elsewhere');
  return Promise.all(versions.map((version) => shared.library.version(version.id)));
}
test('two tabs: both save into one project, and the second to do so goes on in a project of its own', async () => {
  const shared = browser();
  left(shared, build('House', 2));
  const one = await visit(shared),
    two = await visit(shared);
  assert.equal(two.keeper.project, one.keeper.project);
  for (let i = 0; i < 3; i++) {
    edit(one);
    await one.keeper.flush();
    edit(two);
    await two.keeper.flush();
  }
  assert.deepEqual(
    new Map(await named(shared)),
    new Map([
      ['House', one.doc()],
      [`House${OTHER_TAB}`, two.doc()],
    ]),
  );
  assert.equal((await projects(shared)).length, 2, 'no third project');
  assert.equal(two.model.name, `House${OTHER_TAB}`);
  assert.deepEqual(keptList(shared), []);
  // The one that saved last is found on the plate.
  const next = await visit(shared);
  assert.deepEqual(next.doc(), two.doc());
  assert.equal((await projects(shared)).length, 2);
});

test('two tabs: the one nobody touched is closed last, and nothing is lost by it', async () => {
  const shared = browser();
  left(shared, build('House', 2));
  const one = await visit(shared),
    two = await visit(shared);
  edit(one);
  await one.keeper.flush();
  const before = await stored(shared);
  shared.storage.written.length = 0;
  await two.keeper.flush();
  assert.deepEqual(shared.storage.written, []);
  assert.deepEqual(await stored(shared), before);
  assert.deepEqual((await visit(shared)).doc(), one.doc());
});

test('two tabs: opened at the same moment on a build of 0.12 they make one project of it', async () => {
  const shared = browser();
  left(shared, build('House', 2));
  const tabs = [tab(shared), tab(shared), tab(shared)];
  await Promise.all(tabs.map((studio) => studio.keeper.flush()));
  assert.deepEqual(await named(shared), [['House', build('House', 2)]]);
  assert.equal(new Set(tabs.map((studio) => studio.keeper.project)).size, 1);
});

test('two tabs: saving at the same moment, neither writes over the other', async () => {
  const shared = browser();
  left(shared, build('House', 2));
  const one = await visit(shared),
    two = await visit(shared);
  edit(one);
  edit(two);
  await Promise.all([one.keeper.flush(), two.keeper.flush()]);
  // The one that came second has the project, and the one before it is a version of it.
  const docs = [...(await projects(shared)), ...(await elsewhere(shared, one.keeper.project))];
  for (const studio of [one, two]) assert.ok(docs.some(({ doc }) => text(doc) === text(studio.doc())));
});

test('two tabs: one opens a build that the other is just making a project of, and there is one project', async () => {
  const shared = browser();
  const one = await gated(shared);
  one.doors.shut();
  edit(one);
  const two = tab(shared);
  assert.deepEqual(two.doc(), one.doc());
  await turns();
  one.doors.unlock();
  await Promise.all([one.keeper.flush(), two.keeper.flush()]);
  assert.deepEqual(
    (await projects(shared)).map((project) => project.doc),
    [one.doc()],
  );
  assert.equal(one.keeper.project, two.keeper.project);
});

test('two tabs: what one had not saved yet when the other wrote the mirror waits until somebody saves it', async () => {
  const shared = browser();
  left(shared, build('House', 2));
  const one = await gated(shared),
    two = await visit(shared);
  one.doors.shut();
  edit(one);
  edit(two);
  assert.deepEqual(
    keptList(shared).map((entry) => entry.text),
    [text(one.doc())],
  );
  one.doors.close();
  await two.keeper.flush();
  // Whoever of the two came first has the project. The other build is there as well.
  const docs = (await projects(shared)).map((project) => project.doc.bricks.at(-1).id).sort();
  assert.deepEqual(docs, [one.doc().bricks.at(-1).id, two.doc().bricks.at(-1).id].sort());
  assert.deepEqual(keptList(shared), []);
});

test('two tabs: both come to the same text, and the one whose project does not have it yet is not passed over', async () => {
  const shared = browser();
  left(shared, build('House', 2));
  const one = await visit(shared);
  edit(one);
  await one.keeper.flush();
  // The second tab adds a piece and has it saved. Then it takes the piece away again, which nobody saves.
  const two = await gated(shared),
    theirs = edit(two);
  await two.keeper.flush();
  two.doors.shut();
  two.model.undo();
  two.keeper.autosave();
  assert.equal(shared.storage.getItem(MIRROR), text(one.doc()));
  two.doors.close();
  const { project } = two.keeper,
    taken = one.doc();
  edit(one);
  await one.keeper.flush();
  // What the project had is kept as a version and written over. The second tab's last word goes beside it.
  assert.deepEqual(
    new Map(await named(shared)),
    new Map([
      ['House', one.doc()],
      [`House${OTHER_TAB}`, { ...taken, name: `House${OTHER_TAB}` }],
    ]),
  );
  assert.deepEqual(
    (await elsewhere(shared, project)).map(({ doc }) => doc),
    [theirs],
  );
});

test('two tabs: what one took back stays taken back, though the other had moved it out of the mirror’s way', async () => {
  const shared = browser();
  left(shared, build('House', 2));
  const one = await gated(shared),
    two = await gated(shared);
  const house = two.doc();
  one.doors.shut();
  two.doors.shut();
  edit(two);
  // The first tab wants the mirror for a build of its own and keeps what the second had there.
  openBuild(one, build('Boat', 4));
  one.keeper.autosave();
  assert.deepEqual(
    keptList(shared).map((entry) => JSON.parse(entry.text).name),
    ['House'],
  );
  two.model.undo();
  two.keeper.autosave();
  assert.deepEqual(mirror(shared), house);
  assert.equal(marked(shared).owed, true, 'nobody knows what the library has by now');
  assert.deepEqual(
    keptList(shared).map((entry) => JSON.parse(entry.text).name),
    ['Boat'],
    'the state that was taken back does not wait any longer',
  );
  // The first tab still has it in hand and gives it to the library. The second is closed before it can answer that.
  two.doors.close();
  one.doors.unlock();
  await one.keeper.flush();
  await visit(shared);
  const docs = (await projects(shared)).map((project) => text(project.doc.bricks));
  assert.ok(docs.includes(text(house.bricks)));
  assert.ok(docs.includes(text(one.doc().bricks)));
});

test('two tabs: a piece that one takes away does not come back with the next save of the other', async () => {
  const shared = browser();
  left(shared, build('House', 2));
  const one = await visit(shared);
  const house = one.doc();
  edit(one);
  await one.keeper.flush();
  const two = await visit(shared);
  two.model.remove(two.doc().bricks.at(-1).id);
  two.keeper.autosave();
  await two.keeper.flush();
  // The build reads now as it did when the first tab opened it. It is the second tab's all the same.
  assert.deepEqual(two.doc(), house);
  edit(one);
  await one.keeper.flush();
  assert.deepEqual(await named(shared), [['House', one.doc()]]);
  assert.deepEqual(
    (await elsewhere(shared, one.keeper.project)).map(({ doc }) => doc),
    [house],
  );
});

test('two tabs: an edit the other tab made and took back again is no reason for a second project', async () => {
  const shared = browser();
  left(shared, build('House', 2));
  const one = await visit(shared),
    two = await visit(shared);
  edit(one);
  await one.keeper.flush();
  one.model.undo();
  one.keeper.autosave();
  await one.keeper.flush();
  edit(two);
  await two.keeper.flush();
  assert.deepEqual(await named(shared), [['House', two.doc()]]);
});

test('two tabs: what one took away and only this device has stays there when the other goes on', async () => {
  const shared = browser();
  const one = await visit(shared, { openStore: refuse });
  openBuild(one, build('House', 2));
  one.keeper.autosave();
  edit(one);
  const two = await visit(shared, { openStore: refuse });
  two.model.remove(two.doc().bricks.at(-1).id);
  two.keeper.autosave();
  assert.deepEqual(two.doc(), build('House', 2));
  edit(one);
  await visit(shared);
  const docs = (await projects(shared)).map((project) => text(project.doc.bricks));
  assert.deepEqual(docs.sort(), [text(one.doc().bricks), text(two.doc().bricks)].sort());
});

test('two tabs: what the library was once given of the other tab’s build is not taken for what it has now', async () => {
  const shared = browser();
  left(shared, build('House', 2));
  const one = await visit(shared),
    two = await gated(shared);
  openBuild(one, build('Boat', 4));
  await one.keeper.flush();
  two.doors.refuse = FULL_DISK;
  edit(two);
  await two.keeper.flush();
  const house = two.doc();
  edit(one);
  await one.keeper.flush();
  // The second tab goes on, has that saved, and takes it back again while the library refuses it.
  two.doors.refuse = null;
  edit(two);
  await two.keeper.flush();
  two.doors.refuse = FULL_DISK;
  two.model.undo();
  await two.keeper.flush();
  assert.deepEqual(mirror(shared), house);
  edit(one);
  await one.keeper.flush();
  const docs = (await projects(shared)).map((project) => text(project.doc.bricks));
  assert.ok(docs.includes(text(house.bricks)));
  assert.ok(docs.includes(text(one.doc().bricks)));
});

test('two tabs: moving the other’s text out of the way leaves what waits here of the same project', async () => {
  const shared = browser();
  left(shared, build('House', 2), { project: 'p', seen: 5 });
  const one = await visit(shared, { openStore: refuse }),
    two = await visit(shared, { openStore: refuse });
  edit(two);
  const house = two.doc();
  edit(one);
  // The second tab leaves its house, which waits by now, and takes the mirror from the first one's.
  openBuild(two, build('Boat', 4));
  two.keeper.autosave();
  const waiting = keptList(shared).map((entry) => text(JSON.parse(entry.text).bricks));
  assert.deepEqual(waiting.sort(), [text(house.bricks), text(one.doc().bricks)].sort());
  assert.deepEqual(mirror(shared).bricks, two.doc().bricks);
});

test('two tabs: that the library has the other’s text says nothing of what waits here of the same project', async () => {
  const shared = browser();
  const theirs = build('House', 3),
    { id, modified } = await shared.library.create({ doc: theirs });
  left(shared, build('House', 2), { project: id, seen: modified });
  // The library can be read in this tab and not written.
  const studio = await visit(shared, { openStore: async () => ({ ...shared.store, batch: refuse }) });
  edit(studio);
  const house = studio.doc();
  openBuild(studio, build('Boat', 4));
  studio.keeper.autosave();
  const owed = { project: id, seen: modified - 1, sent: null, stale: false, by: 'other' };
  shared.storage.setItem(KEPT, JSON.stringify([...keptList(shared), { at: 1, text: text(theirs), owed }]));
  await studio.keeper.flush();
  assert.deepEqual(
    keptList(shared).map((entry) => JSON.parse(entry.text).bricks),
    [house.bricks],
  );
});

test('two tabs: a build one of them emptied does not wait for ever once its project has gone on', async () => {
  const shared = browser();
  const { id, modified } = await shared.library.create({ doc: build('House', 3) });
  const owed = { project: id, seen: modified - 1, sent: null, stale: false, by: 'other' };
  shared.storage.setItem(KEPT, JSON.stringify([{ at: 1, text: text(build('House', 0)), owed }]));
  await visit(shared);
  assert.deepEqual(keptList(shared), []);
  assert.deepEqual(await named(shared), [['House', build('House', 3)]]);
});

test('a build that is left: Undo of the very first opening leaves an empty build in the mirror, as 0.12 would', async () => {
  const shared = browser();
  const studio = await visit(shared, { openStore: refuse });
  const empty = studio.doc();
  openBuild(studio, build('House', 2));
  studio.keeper.autosave();
  studio.model.undo();
  studio.keeper.autosave();
  assert.equal(shared.storage.getItem(MIRROR), text(empty));
  assert.equal(line(studio), SAVED);
  const next = await visit(shared, { openStore: refuse });
  assert.deepEqual(next.said, []);
  assert.equal(next.keeper.kept, 0);
});

test('two tabs: one does not put its own mark on the text the other wrote, though it reads like its own', async () => {
  const shared = browser();
  const one = await visit(shared);
  openBuild(one, build('House', 2));
  one.keeper.autosave();
  await one.keeper.flush();
  // The second tab adds a piece and takes it away again. The library does not hear of either.
  const two = await visit(shared, { openStore: refuse });
  edit(two);
  two.model.undo();
  two.keeper.autosave();
  assert.deepEqual(mirror(shared), one.doc());
  const theirs = marked(shared);
  assert.equal(theirs.owed, true);
  // The first goes on where only the library has room for it.
  shared.storage.fill();
  edit(one);
  await one.keeper.flush();
  assert.deepEqual(marked(shared), theirs);
  // The library has it, but the next visit goes by the other tab's text, so it is not said to be saved.
  assert.equal(
    (await projects(shared)).some((project) => project.name === 'House' && text(project.doc) === text(one.doc())),
    true,
  );
  assert.equal(line(one), FAILED);
  assert.notDeepEqual((await visit(shared)).doc(), one.doc());
});

test('two tabs: without a library a build that others pushed off this device is saved again when its tab is left', async () => {
  for (const others of [1, 3, 4, 7]) {
    const shared = browser();
    const one = await visit(shared, NO_LIBRARY);
    openBuild(one, build('Ship', 5));
    one.keeper.autosave();
    assert.equal(line(one), SAVED);
    const two = await visit(shared, NO_LIBRARY);
    for (let i = 1; i <= others; i++) {
      openBuild(two, build(`Other ${i}`, i));
      two.keeper.autosave();
    }
    // What the page does when it is left. Nothing was built here since.
    one.keeper.autosave();
    const texts = [shared.storage.getItem(MIRROR), ...keptList(shared).map((entry) => entry.text)];
    assert.ok(texts.includes(text(one.doc())), `${others} others`);
    // It writes over nothing where this device still has it.
    if (others < 4) assert.deepEqual(mirror(shared), two.doc());
    else assert.deepEqual((await visit(shared, NO_LIBRARY)).doc(), one.doc());
  }
});

test('saving: Undo back to a build the library has is not said to be saved before the mark names it', async () => {
  const shared = browser();
  const studio = await gated(shared);
  openBuild(studio, build('House', 9));
  await studio.keeper.flush();
  shared.storage.fill();
  openBuild(studio, build('Small', 2));
  await studio.keeper.flush();
  assert.deepEqual(mirror(shared), build('Small', 2));
  // Something else takes the room that this has set free.
  shared.storage.fill();
  const house = (await projects(shared)).find((project) => project.name === 'House').id;
  // The library is busy, and the page is closed before it answers.
  studio.doors.shut();
  studio.model.undo();
  studio.keeper.autosave();
  assert.equal(line(studio), IN_LIBRARY);
  assert.equal(marked(shared).next, house);
  studio.doors.close();
  assert.deepEqual((await visit(shared)).doc(), build('House', 9));
});

test('two tabs: a text moved out of the way is moved again when the other wrote it a second time', async () => {
  const shared = browser();
  left(shared, build('House', 2), { project: 'p', seen: 5 });
  const one = await visit(shared, { openStore: refuse }),
    two = await visit(shared, { openStore: refuse });
  edit(two);
  const house = two.doc();
  // There is room to move the house out of the way, and then none for the large build of the first tab.
  openBuild(one, build('Boat', 20));
  shared.storage.room =
    600 + [MIRROR, MARKED, KEPT].reduce((sum, key) => sum + (shared.storage.getItem(key)?.length ?? 0) + key.length, 0);
  one.keeper.autosave();
  assert.equal(keptList(shared).length, 1);
  assert.deepEqual(mirror(shared), house);
  // The second tab goes on, so its earlier state need not wait. Then it takes that back.
  shared.storage.room = 5_000_000;
  edit(two);
  two.model.undo();
  two.keeper.autosave();
  assert.deepEqual(mirror(shared), house);
  one.keeper.autosave();
  assert.deepEqual(mirror(shared), one.doc());
  assert.deepEqual(
    keptList(shared).map((entry) => JSON.parse(entry.text)),
    [house],
  );
});

test('two tabs: a build that has to become its own project waits as one, whatever comes on the plate next', async () => {
  const shared = browser();
  const { id, modified } = await shared.library.create({ doc: build('House', 2) });
  await shared.library.save(id, build('House', 4));
  left(shared, build('House', 3), { project: id, seen: modified, owed: true });
  // The library can be read and not written.
  const studio = await visit(shared, { openStore: async () => ({ ...shared.store, batch: refuse }) });
  assert.equal(typeof marked(shared).project, 'string');
  // An empty build has no project either.
  openBuild(studio, build('Nothing', 0));
  studio.keeper.autosave();
  await visit(shared);
  const docs = (await projects(shared)).map((project) => text(project.doc.bricks));
  assert.ok(docs.includes(text(build('House', 3).bricks)));
});

test('a build that is left: on a page that has no ids to give every one of them is kept as well', async () => {
  const shared = browser();
  // Such a page was not served securely. Its library refuses to open.
  Object.defineProperty(crypto, 'randomUUID', { value: undefined, configurable: true });
  try {
    const studio = await visit({ ...shared, id: undefined }, { openStore: refuse });
    for (const name of ['House', 'Boat', 'Tower']) {
      openBuild(studio, build(name, 2));
      studio.keeper.autosave();
    }
  } finally {
    delete crypto.randomUUID;
  }
  assert.deepEqual(
    keptList(shared).map((entry) => JSON.parse(entry.text).name),
    ['House', 'Boat'],
  );
  assert.equal(mirror(shared).name, 'Tower');
});

test('two tabs: writing the mirror by turns while the library hangs, each has one text waiting at most', async () => {
  const shared = browser();
  left(shared, build('House', 2));
  const one = await gated(shared),
    two = await gated(shared);
  one.doors.shut();
  two.doors.shut();
  for (let i = 0; i < 5; i++) {
    edit(one);
    edit(two);
    assert.ok(keptList(shared).length <= 2);
  }
  one.doors.close();
  two.doors.close();
  const next = await visit(shared);
  assert.deepEqual(next.doc().bricks, two.doc().bricks);
  const docs = (await projects(shared)).map((project) => text(project.doc.bricks));
  assert.deepEqual(docs.sort(), [text(one.doc().bricks), text(two.doc().bricks)].sort());
});

test('two tabs: a build that two of them find waiting is taken in once', async () => {
  const shared = browser();
  const one = await gated(shared);
  one.doors.shut();
  openBuild(one, build('Boat', 4));
  edit(one);
  openBuild(one, build('Tower', 5));
  one.keeper.autosave();
  one.doors.close();
  assert.equal(keptList(shared).length, 1);
  await Promise.all([tab(shared), tab(shared)].map((studio) => studio.keeper.flush()));
  assert.deepEqual((await named(shared)).map(([name]) => name).sort(), ['Boat', 'Tower']);
});

test('an answer that never came: a save or a first save that did its work is not made twice', async () => {
  for (const first of [true, false]) {
    const shared = browser();
    const studio = await gated(shared);
    if (!first) {
      edit(studio);
      await studio.keeper.flush();
    }
    studio.doors.loseAnswer = new DOMException('The browser closed the database.', 'AbortError');
    edit(studio);
    await studio.keeper.flush();
    edit(studio);
    assert.equal(await studio.keeper.flush(), true);
    assert.deepEqual(await named(shared), [['Untitled build', studio.doc()]]);
  }
});

test('an answer that never came: the next visit finds what the library was given last, and goes on from it', async () => {
  for (const first of [true, false]) {
    const shared = browser();
    const studio = await gated(shared);
    if (!first) {
      edit(studio);
      await studio.keeper.flush();
    }
    // The library has the first of two edits and this tab never hears of it.
    const { batch } = shared.store;
    shared.store.batch = async (ops) => {
      await batch(ops);
      studio.doors.shut();
      studio.doors.close();
      shared.store.batch = batch;
    };
    edit(studio);
    await turns();
    edit(studio);
    const next = await visit(shared);
    assert.deepEqual(next.doc(), studio.doc());
    assert.deepEqual(await named(shared), [['Untitled build', studio.doc()]]);
  }
});

test('the clock is set back: a save is still a later one, and is not taken for somebody else’s', async () => {
  const shared = browser();
  const studio = await visit(shared);
  edit(studio);
  await studio.keeper.flush();
  shared.time = -5_000_000;
  for (let i = 0; i < 3; i++) {
    edit(studio);
    await studio.keeper.flush();
  }
  assert.deepEqual(await named(shared), [['Untitled build', studio.doc()]]);
  assert.deepEqual((await visit(shared)).doc(), studio.doc());
  assert.equal((await projects(shared)).length, 1);
});

// --- Names ---

test('names: the ending stays whole and is not repeated, and no name is longer than sixty characters', async () => {
  for (const [name, becomes] of [
    ['House', `House${OTHER_TAB}`],
    [`House${OTHER_TAB}`, `House${OTHER_TAB}`],
    ['x'.repeat(60), 'x'.repeat(60 - OTHER_TAB.length) + OTHER_TAB],
    // A name is never cut in the middle of an emoji, which is two characters to a computer.
    ['x'.repeat(59 - OTHER_TAB.length) + '\u{1F9F1}\u{1F9F1}', 'x'.repeat(59 - OTHER_TAB.length) + OTHER_TAB],
  ]) {
    const shared = browser();
    left(shared, build(name, 2));
    const one = await visit(shared),
      two = await visit(shared);
    edit(one);
    await one.keeper.flush();
    edit(two);
    await two.keeper.flush();
    // They part where both go on without looking.
    edit(one);
    await one.keeper.flush();
    edit(two);
    await two.keeper.flush();
    edit(two);
    await two.keeper.flush();
    assert.deepEqual(
      (await projects(shared)).map((project) => [project.name, project.doc.name]),
      [
        [one.doc().name, one.doc().name],
        [becomes, becomes],
      ],
    );
    assert.equal(two.model.name, becomes);
    assert.ok(becomes.length <= 60);
  }
});

test('names: Undo does not take back the name a build got when it became a project of its own', async () => {
  const shared = browser();
  left(shared, build('House', 2));
  const one = await visit(shared),
    two = await visit(shared);
  edit(one);
  await one.keeper.flush();
  edit(two);
  await two.keeper.flush();
  edit(one);
  await one.keeper.flush();
  edit(two);
  await two.keeper.flush();
  two.model.undo();
  await two.keeper.flush();
  assert.equal(two.model.name, `House${OTHER_TAB}`);
  assert.deepEqual(
    (await projects(shared)).map((project) => project.name),
    ['House', `House${OTHER_TAB}`],
  );
});

// --- Gravity ---

const FLOATING = { ...build('House', 1), bricks: [{ ...build('House', 1).bricks[0], y: 30 }] };
test('gravity: a floating build that falls as it opens is left as it was in the library when nobody builds on it', async () => {
  const falls = new Model({ gravity: true });
  falls.replace(FLOATING);
  assert.equal(falls.bricks[0].y, 0, 'it does fall');
  for (const from of ['the mirror', 'the library', '0.12']) {
    const shared = browser();
    if (from !== '0.12') {
      const { id, modified } = await shared.library.create({ doc: FLOATING });
      await shared.library.open(id);
      if (from === 'the mirror') left(shared, FLOATING, { project: id, seen: modified });
    } else {
      left(shared, FLOATING);
      await visit(shared);
    }
    const before = await stored(shared);
    for (let i = 0; i < 2; i++) {
      const studio = await visit(shared, { gravity: true });
      assert.equal(studio.model.bricks[0].y, 0);
      assert.deepEqual(await stored(shared), before, from);
    }
    // The first edit saves what is on the plate, the fall included.
    const studio = await visit(shared, { gravity: true });
    studio.model.add({ part: 'b11', x: 9, y: 0, z: 9, r: 0, color: '#ef6454' });
    await studio.keeper.flush();
    assert.deepEqual(
      (await projects(shared)).map((project) => project.doc),
      [studio.doc()],
    );
  }
});

test('gravity: a fall undone right after the start leaves nothing to undo', async () => {
  const shared = browser();
  await shared.library.open((await shared.library.create({ doc: FLOATING })).id);
  const studio = await visit(shared, { gravity: true });
  assert.equal(studio.model.undoLabel, null);
});

// --- A mirror that fell behind, in a visit without the library ---

test('a mirror that fell behind while a save was under way: the later state is not written over by what is built on the earlier', async () => {
  for (const arrived of [true, false]) {
    const shared = browser();
    const { id, modified } = await shared.library.create({ doc: build('House', 2) });
    const later = build('House', 4);
    left(shared, build('House', 3), {
      project: id,
      seen: modified,
      owed: true,
      stale: true,
      sent: hashOf(text(later)),
    });
    if (arrived) await shared.library.save(id, later);
    const alone = await visit(shared, { openStore: refuse });
    edit(alone);
    const next = await visit(shared);
    const docs = (await projects(shared)).map((project) => project.doc.bricks.map((brick) => brick.id).join());
    assert.ok(
      docs.includes(
        alone
          .doc()
          .bricks.map((brick) => brick.id)
          .join(),
      ),
    );
    if (arrived) assert.ok(docs.includes(later.bricks.map((brick) => brick.id).join()));
    assert.equal(docs.length, arrived ? 2 : 1);
    assert.deepEqual(next.doc().bricks, alone.doc().bricks);
  }
});

// --- Mistakes that nothing above would have noticed ---

test('a visit in which nothing is touched still gives the library what the last one owed it', async () => {
  const shared = browser();
  left(shared, build('House', 3), { project: 'never-made', seen: null, owed: true });
  const studio = tab(shared);
  await studio.opened;
  await until(async () => (await projects(shared)).length === 1);
  assert.deepEqual(await named(shared), [['House', build('House', 3)]]);
});

test('a build that is left reaches the library, also where no autosave comes after it', async () => {
  const shared = browser();
  const studio = await visit(shared);
  add(studio);
  const { bricks } = studio.doc();
  openBuild(studio, build('Boat', 4));
  await until(async () => (await projects(shared)).length === 1);
  assert.deepEqual((await projects(shared))[0].doc.bricks, bricks);
});

test('what others keep beside the mirror stays there while a tab puts one build after the other aside', async () => {
  const shared = browser();
  const waiting = { project: 'theirs', seen: null, sent: null, stale: false, by: 'theirs' };
  const others = [
    { at: 1, text: '{"format":"brick' },
    { at: 2, text: text(build('Theirs', 2)), owed: waiting },
  ];
  shared.storage.setItem(KEPT, JSON.stringify(others));
  left(shared, build('House', 2));
  const studio = await visit(shared, NO_LIBRARY);
  for (let round = 0; round < 3; round++) {
    const house = edit(studio);
    openBuild(studio, build('Boat', 4));
    studio.keeper.autosave();
    assert.deepEqual(keptList(shared).slice(0, 2), others);
    assert.deepEqual(
      keptList(shared)
        .slice(2)
        .map((entry) => JSON.parse(entry.text))
        .filter((doc) => doc.name === 'House'),
      [house],
    );
    studio.model.undo();
    studio.keeper.autosave();
    assert.deepEqual(studio.doc(), house);
  }
});

test('a build that was put aside, taken back and left again as it was is put aside again', async () => {
  const shared = browser();
  left(shared, build('House', 2));
  const studio = await visit(shared, NO_LIBRARY);
  const house = edit(studio);
  for (let round = 0; round < 2; round++) {
    openBuild(studio, build(`Boat ${round}`, 0));
    studio.keeper.autosave();
    assert.ok(keptList(shared).some((entry) => entry.text === text(house)));
    studio.model.undo();
    studio.keeper.autosave();
    assert.deepEqual(mirror(shared), house);
    assert.ok(!keptList(shared).some((entry) => entry.text === text(house)));
  }
});

test('a project that was renamed is opened and closed again, and nothing is written', async () => {
  const shared = browser();
  left(shared, build('House', 2));
  const first = await visit(shared);
  await shared.library.rename(first.keeper.project, 'Cottage');
  const before = await projects(shared);
  shared.storage.written.length = 0;
  const studio = await visit(shared);
  studio.keeper.autosave();
  await studio.keeper.flush();
  assert.equal(studio.doc().name, 'Cottage');
  assert.deepEqual(await projects(shared), before);
  assert.ok(!shared.storage.written.includes(MIRROR));
});

test('a build this studio cannot open becomes one project, however often it is met', async () => {
  const shared = browser();
  left(shared, { ...build('Later', 2), version: 99 });
  for (let round = 0; round < 3; round++) {
    const studio = await visit(shared);
    assert.deepEqual(studio.said, [NOT_OPENED]);
    // The mark is lost, as when a studio before this one writes the text again.
    shared.storage.setItem(MARKED, '');
  }
  assert.equal((await projects(shared)).length, 1);
});

test('a text that is no build is kept once, however often it is met, and is never in the way of building', async () => {
  const shared = browser();
  left(shared, '{"format":"brick');
  for (let round = 0; round < 3; round++) {
    const studio = await visit(shared);
    assert.deepEqual(studio.said, [NOT_READ]);
  }
  assert.equal(keptList(shared).length, 1);
  const studio = await visit(shared);
  const doc = edit(studio);
  assert.deepEqual(mirror(shared), doc);
});

test('a save that arrived without an answer is known for one of this studio’s, and the edit after it goes on from it', async () => {
  const shared = browser();
  left(shared, build('House', 2));
  const studio = await gated(shared);
  studio.doors.shut();
  edit(studio);
  await turns();
  const last = edit(studio);
  studio.doors.silent = true;
  studio.doors.unlock();
  // The tab still has the library's turn, so the records are looked at as they are.
  await until(async () => (await shared.store.all('projects'))[0].pieces === 3);
  studio.doors.close();
  await visit(shared);
  assert.deepEqual(await named(shared), [['House', last]]);
});

test('a build that waits, whose mirror fell behind before the two came to read alike, is there', () => {
  const mark = { ...MARK, owed: true, stale: true, sent: 'later' };
  assert.equal(verdict(mark, { modified: 9, hash: 'here' }), 'there');
});

// --- My builds: opening, making, renaming, copying and deleting builds (cad-18c) ---

// What a refusal says of itself: its code, by which the studio finds the words.
const refusedAs = (code) => (err) => {
  assert.equal(err.code, code, err.stack);
  return true;
};
// A studio with House on the plate and Castle beside it in the library, both saved.
async function twoBuilds(shared, { castle = build('Castle', 4), ...options } = {}) {
  left(shared, build('House', 2));
  const studio = await gated(shared, options);
  const { id } = await shared.library.create({ doc: castle });
  return Object.assign(studio, { house: studio.keeper.project, castle: id });
}
const names = async (shared) => (await shared.library.list()).map(({ name }) => name).sort();
// Everything a refused call has to leave as it was: the plate and its history, what the library and this device hold.
const everything = async (studio, shared) => ({
  doc: studio.doc(),
  build: studio.model.build,
  history: [studio.model.past.length, studio.model.future.length, studio.model.revision],
  stored: await stored(shared),
  device: [MIRROR, MARKED, KEPT].map((key) => shared.storage.getItem(key)),
});

test('opening a build: it is on the plate as one step, the build before is saved first, and Undo goes back to it', async () => {
  const shared = browser(),
    studio = await twoBuilds(shared);
  // The autosave has not come round to this edit.
  add(studio);
  const house = studio.doc(),
    steps = studio.model.past.length;
  assert.deepEqual(await studio.keeper.openProject(studio.castle), { id: studio.castle, name: 'Castle', pieces: 4 });
  assert.deepEqual(studio.doc(), build('Castle', 4));
  assert.equal(studio.model.past.length, steps + 1);
  assert.equal(studio.model.undoLabel, 'Open build');
  await studio.keeper.flush();
  assert.equal(studio.keeper.project, studio.castle);
  assert.equal(await shared.library.current(), studio.castle);
  assert.deepEqual(mirror(shared), build('Castle', 4));
  assert.deepEqual((await shared.library.read(studio.house)).doc, house);
  studio.model.undo();
  await studio.keeper.flush();
  assert.deepEqual(studio.doc(), house);
  assert.equal(studio.keeper.project, studio.house);
  studio.model.redo();
  await studio.keeper.flush();
  assert.equal(studio.keeper.project, studio.castle);
  assert.deepEqual(await names(shared), ['Castle', 'House']);
});

for (const gravity of [false, true])
  test(`opening a build is no change to it${gravity ? ', also where its pieces fall as it opens' : ''}: its record is the same in every field after the next visit too`, async () => {
    const shared = browser(),
      floating = build('Castle', 2);
    floating.bricks[1] = { ...floating.bricks[1], y: 9 };
    const studio = await twoBuilds(shared, { castle: floating, gravity });
    await shared.library.rename(studio.castle, 'Fort');
    const record = async () => (await stored(shared)).projects.find(({ id }) => id === studio.castle),
      before = [await record(), (await shared.library.read(studio.castle)).doc];
    await studio.keeper.openProject(studio.castle);
    studio.keeper.autosave();
    await studio.keeper.flush();
    assert.equal(studio.model.name, 'Fort');
    assert.equal(studio.model.bricks[1].y, gravity ? 3 : 9);
    const next = await visit(shared, { gravity });
    next.keeper.autosave();
    await next.keeper.flush();
    assert.equal(next.model.name, 'Fort');
    assert.deepEqual([await record(), (await shared.library.read(studio.castle)).doc], before);
  });

test('opening a build: the one that is on the plate stays there, and nothing is written', async () => {
  const shared = browser(),
    studio = await twoBuilds(shared),
    before = await everything(studio, shared);
  assert.deepEqual(await studio.keeper.openProject(studio.house), {
    id: studio.house,
    name: 'House',
    pieces: 2,
    already: true,
  });
  assert.deepEqual(await everything(studio, shared), before);
});

test('opening a build: where the build on the plate cannot be saved it stays, and nothing changes', async () => {
  const shared = browser(),
    studio = await twoBuilds(shared);
  edit(studio);
  studio.doors.refuse = FULL_DISK;
  await turns();
  const doc = studio.doc(),
    steps = studio.model.past.length;
  await assert.rejects(studio.keeper.openProject(studio.castle), refusedAs('unsaved'));
  assert.deepEqual(studio.doc(), doc);
  assert.equal(studio.model.past.length, steps);
  assert.deepEqual(mirror(shared), doc);
  studio.doors.refuse = null;
  await studio.keeper.openProject(studio.castle);
  assert.deepEqual((await shared.library.read(studio.house)).doc, doc);
});

test('opening a build: a library that does not answer is given five seconds, and what it says later opens nothing', async () => {
  const shared = browser(),
    studio = await twoBuilds(shared);
  studio.doors.shut();
  const doc = studio.doc(),
    asked = studio.keeper.openProject(studio.castle);
  asked.catch(() => {});
  await turns();
  studio.later(5000);
  await assert.rejects(asked, refusedAs('late'));
  studio.doors.unlock();
  await studio.keeper.flush();
  assert.deepEqual(studio.doc(), doc);
  assert.equal(studio.keeper.project, studio.house);
});

test('opening a build: an edit made while the library is read is saved first, and Undo has it', async () => {
  const shared = browser(),
    studio = await twoBuilds(shared),
    { get } = studio.doors.store;
  let edited = null;
  studio.doors.store.get = async (name, key) => {
    const record = await get(name, key);
    // Undo and an assistant's tools work behind an open dialog.
    if (key === `project:${studio.castle}` && !edited) {
      add(studio);
      edited = studio.doc();
    }
    return record;
  };
  await studio.keeper.openProject(studio.castle);
  assert.equal(edited.bricks.length, 3);
  assert.deepEqual(studio.doc(), build('Castle', 4));
  assert.deepEqual((await shared.library.read(studio.house)).doc, edited);
  studio.model.undo();
  assert.deepEqual(studio.doc(), edited);
});

test('opening builds one straight after the other: they take turns, the last one stays, and each is as it was', async () => {
  const shared = browser(),
    studio = await twoBuilds(shared),
    before = await stored(shared);
  await Promise.all(
    [studio.castle, studio.house, studio.castle, studio.castle].map((id) => studio.keeper.openProject(id)),
  );
  await studio.keeper.flush();
  assert.equal(studio.keeper.project, studio.castle);
  assert.equal(studio.model.past.length, 3);
  assert.deepEqual((await stored(shared)).projects, before.projects);
});

test('opening a build again after its edits: both openings are one build, and an edit after Undo goes into it', async () => {
  const shared = browser(),
    studio = await twoBuilds(shared);
  await studio.keeper.openProject(studio.castle);
  edit(studio);
  await studio.keeper.openProject(studio.house);
  await studio.keeper.openProject(studio.castle);
  edit(studio);
  await studio.keeper.flush();
  // Back over both openings, to Castle as it was left the first time.
  studio.model.undo();
  studio.model.undo();
  studio.model.undo();
  const doc = edit(studio);
  await studio.keeper.flush();
  assert.equal(studio.keeper.project, studio.castle);
  assert.deepEqual((await shared.library.read(studio.castle)).doc, doc);
  assert.deepEqual(await names(shared), ['Castle', 'House']);
});

test('opening a build that is gone, or that this studio cannot open: the plate stays and the reason is told', async () => {
  const shared = browser(),
    studio = await twoBuilds(shared),
    later = await shared.library.create({ doc: { ...build('Later', 1), version: 9 } }),
    clash = build('Clash', 2);
  clash.bricks[1].y = 0;
  const broken = await shared.library.create({ doc: clash }),
    before = await everything(studio, shared);
  await assert.rejects(studio.keeper.openProject('nowhere'), refusedAs('gone'));
  await assert.rejects(studio.keeper.openProject(later.id), refusedAs('newer'));
  await assert.rejects(studio.keeper.openProject(broken.id), (err) => {
    assert.match(err.message, /occupied/i);
    return refusedAs('refused')(err);
  });
  for (const id of [7, {}, '', 'x'.repeat(10_000)])
    await assert.rejects(studio.keeper.openProject(id), refusedAs('gone'));
  assert.deepEqual(await everything(studio, shared), before);
});

test('opening a build that nobody wants any more, since the dialog was closed meanwhile, opens nothing', async () => {
  const shared = browser(),
    studio = await twoBuilds(shared),
    before = await everything(studio, shared);
  assert.equal(await studio.keeper.openProject(studio.castle, { wanted: () => false }), null);
  assert.equal(await studio.keeper.openNew(build('Boat', 3), { wanted: () => false }), null);
  assert.deepEqual((await everything(studio, shared)).doc, before.doc);
  assert.deepEqual(await names(shared), ['Castle', 'House']);
});

test('a new build: it is in the library before it is on the plate, and Undo brings back the one before', async () => {
  const shared = browser(),
    studio = await twoBuilds(shared);
  add(studio);
  const house = studio.doc();
  await studio.keeper.openNew(build('Boat', 3));
  assert.deepEqual(studio.doc(), build('Boat', 3));
  assert.equal(studio.model.undoLabel, 'Open project');
  assert.deepEqual(await names(shared), ['Boat', 'Castle', 'House']);
  assert.deepEqual((await shared.library.read(studio.keeper.project)).doc, build('Boat', 3));
  studio.model.undo();
  assert.deepEqual(studio.doc(), house);
  await studio.keeper.flush();
  assert.deepEqual((await shared.library.read(studio.house)).doc, house);
  assert.equal((await projects(shared)).length, 3);
});

test('a new build on a device where the library has no more room: nothing changes, and it is not tried three times over', async () => {
  const shared = browser(),
    studio = await twoBuilds(shared);
  studio.doors.refuse = FULL_DISK;
  const before = await everything(studio, shared);
  for (let i = 0; i < 4; i++) await assert.rejects(studio.keeper.openNew(build('Boat', 3)), refusedAs('full'));
  assert.deepEqual(await everything(studio, shared), before);
  assert.equal(studio.keeper.state, 'ready');
  studio.doors.refuse = null;
  await studio.keeper.openNew(build('Boat', 3));
  assert.deepEqual(await names(shared), ['Boat', 'Castle', 'House']);
});

test('a new build that is refused, or an empty one: no project is made of it', async () => {
  const shared = browser(),
    studio = await twoBuilds(shared),
    before = await everything(studio, shared);
  await assert.rejects(studio.keeper.openNew({ format: 'brick' }), /not a supported Bricklab project/);
  assert.deepEqual(await everything(studio, shared), before);
  await studio.keeper.openNew(build('Untitled build', 0));
  await studio.keeper.flush();
  assert.deepEqual(studio.doc(), build('Untitled build', 0));
  assert.equal(studio.keeper.project, null);
  assert.deepEqual(await names(shared), ['Castle', 'House']);
});

test('a new build while the library does not answer: it opens all the same, and both are there on the next visit', async () => {
  const shared = browser(),
    studio = await twoBuilds(shared);
  studio.doors.shut();
  add(studio);
  const house = studio.doc(),
    asked = studio.keeper.openNew(build('Boat', 3));
  await turns();
  studio.later(2000);
  await turns();
  studio.later(2000);
  await asked;
  studio.keeper.autosave();
  studio.doors.close();
  await visit(shared);
  const now = new Map(await named(shared));
  assert.deepEqual(now.get('House'), house);
  assert.deepEqual(now.get('Boat'), build('Boat', 3));
  assert.equal(now.size, 3);
});

test('a new build without a library takes the place of the old one as a step, as in 0.12', async () => {
  const shared = browser();
  left(shared, build('House', 2));
  const studio = await visit(shared, NO_LIBRARY);
  await studio.keeper.openNew(build('Boat', 3));
  assert.deepEqual(mirror(shared), build('Boat', 3));
  studio.model.undo();
  assert.deepEqual(studio.doc(), build('House', 2));
});

test('what is in the library: the builds and the trash, and without a library that there is none', async () => {
  const shared = browser(),
    studio = await twoBuilds(shared);
  await studio.keeper.remove(studio.castle);
  const { builds, trash } = await studio.keeper.shelf();
  assert.deepEqual(
    builds.map(({ id, name, pieces }) => [id, name, pieces]),
    [[studio.house, 'House', 2]],
  );
  assert.deepEqual(
    trash.map(({ id, name }) => [id, name]),
    [[studio.castle, 'Castle']],
  );
  assert.deepEqual((await studio.keeper.read(studio.house)).doc, build('House', 2));
  const without = await visit(browser(), NO_LIBRARY);
  await assert.rejects(without.keeper.shelf(), refusedAs('unavailable'));
  for (const verb of ['read', 'duplicate', 'remove', 'restore'])
    await assert.rejects(without.keeper[verb]('x'), refusedAs('unavailable'), verb);
});

test('renaming the build on the plate is one step in the document, and the library follows, back and forth', async () => {
  const shared = browser(),
    studio = await twoBuilds(shared),
    steps = studio.model.past.length;
  await studio.keeper.rename(studio.house, 'Townhouse');
  assert.equal(studio.model.name, 'Townhouse');
  assert.deepEqual([studio.model.past.length, studio.model.undoLabel], [steps + 1, 'Rename build']);
  await studio.keeper.flush();
  assert.deepEqual(await names(shared), ['Castle', 'Townhouse']);
  // Leaving and coming back must not take the name for one that somebody else changed.
  await studio.keeper.openProject(studio.castle);
  studio.model.undo();
  await studio.keeper.flush();
  studio.model.undo();
  await studio.keeper.flush();
  assert.equal(studio.model.name, 'House');
  assert.deepEqual(await names(shared), ['Castle', 'House']);
  studio.model.redo();
  await studio.keeper.flush();
  assert.deepEqual(await names(shared), ['Castle', 'Townhouse']);
});

test('renaming another build: its name holds through opening, editing and the next visit, and back to an old name too', async () => {
  const shared = browser(),
    studio = await twoBuilds(shared),
    steps = studio.model.past.length;
  await studio.keeper.rename(studio.castle, 'Fort');
  assert.equal(studio.model.past.length, steps, 'undo belongs to the plate');
  await studio.keeper.openProject(studio.castle);
  edit(studio);
  await studio.keeper.flush();
  assert.deepEqual(await names(shared), ['Fort', 'House']);
  // Now it is on the plate, and gets the name it had before.
  await studio.keeper.rename(studio.castle, 'Castle');
  studio.keeper.autosave();
  await studio.keeper.flush();
  assert.equal(studio.model.name, 'Castle');
  assert.equal((await visit(shared)).model.name, 'Castle');
  assert.deepEqual(await names(shared), ['Castle', 'House']);
});

test('copying a build: the copy has the last edit, opens under its own name, and is a build of its own', async () => {
  const shared = browser(),
    studio = await twoBuilds(shared);
  add(studio);
  const house = studio.doc(),
    copy = await studio.keeper.duplicate(studio.house);
  assert.equal(copy.name, 'House copy');
  assert.deepEqual(studio.doc(), house, 'the studio stays on the build it was on');
  await studio.keeper.openProject(copy.id);
  assert.deepEqual(studio.doc(), { ...house, name: 'House copy' });
  edit(studio);
  await studio.keeper.flush();
  assert.deepEqual((await shared.library.read(studio.house)).doc, house);
  assert.deepEqual(await names(shared), ['Castle', 'House', 'House copy']);
});

test('deleting another build moves it to the trash, and it comes back as it was', async () => {
  const shared = browser(),
    studio = await twoBuilds(shared),
    before = (await stored(shared)).projects,
    doc = studio.doc();
  await studio.keeper.remove(studio.castle);
  assert.deepEqual(await names(shared), ['House']);
  assert.deepEqual(studio.doc(), doc);
  await studio.keeper.restore(studio.castle);
  assert.deepEqual((await stored(shared)).projects, before);
  await assert.rejects(studio.keeper.restore('nowhere'), refusedAs('not-trashed'));
  await assert.rejects(studio.keeper.remove('nowhere'), refusedAs('gone'));
});

test('deleting the build on the plate opens an empty one that no visit makes a project of, and the trash has its last edit', async () => {
  const shared = browser(),
    studio = await twoBuilds(shared);
  add(studio);
  const house = studio.doc();
  await studio.keeper.remove(studio.house);
  assert.deepEqual(studio.doc(), build('Untitled build', 0));
  assert.equal(studio.model.undoLabel, 'Delete build');
  assert.deepEqual(mirror(shared), build('Untitled build', 0), 'at once, or the next visit would bring it back');
  await studio.keeper.flush();
  const next = await visit(shared);
  assert.deepEqual(next.doc(), build('Untitled build', 0));
  assert.deepEqual(await names(shared), ['Castle']);
  await shared.library.restore(studio.house);
  assert.deepEqual((await shared.library.read(studio.house)).doc, house);
});

test('deleting the build on the plate: Undo takes it out of the trash again, as the project it was, and edits go into it', async () => {
  const shared = browser(),
    studio = await twoBuilds(shared),
    before = (await stored(shared)).projects;
  await studio.keeper.remove(studio.house);
  await studio.keeper.flush();
  studio.model.undo();
  await studio.keeper.flush();
  assert.deepEqual((await stored(shared)).projects, before);
  assert.deepEqual((await stored(shared)).trash, []);
  assert.equal(studio.keeper.project, studio.house);
  assert.equal(await shared.library.current(), studio.house);
  // Once more, and this time the edit is there before the library was asked for anything.
  await studio.keeper.remove(studio.house);
  studio.model.undo();
  const doc = edit(studio);
  await studio.keeper.flush();
  assert.deepEqual((await shared.library.read(studio.house)).doc, doc);
  assert.deepEqual(await names(shared), ['Castle', 'House']);
  assert.deepEqual((await stored(shared)).trash, []);
  assert.deepEqual(studio.said, []);
});

test('deleting a build that was on the plate before: Undo across the builds takes it out of the trash', async () => {
  const shared = browser(),
    studio = await twoBuilds(shared);
  await studio.keeper.openProject(studio.castle);
  await studio.keeper.remove(studio.house);
  assert.deepEqual(await names(shared), ['Castle']);
  studio.model.undo();
  await studio.keeper.flush();
  assert.equal(studio.keeper.project, studio.house);
  assert.deepEqual(await names(shared), ['Castle', 'House']);
  // Where the trash was emptied meanwhile it becomes a new project, and is said to.
  studio.model.redo();
  await studio.keeper.remove(studio.house);
  await studio.keeper.emptyTrash(Infinity);
  studio.model.undo();
  await studio.keeper.flush();
  assert.deepEqual(studio.doc(), build('House', 2));
  assert.deepEqual(await names(shared), ['Castle', 'House']);
  assert.deepEqual(studio.said, ['This build was deleted from your library. It is saved there again, as a new one.']);
});

test('deleting the build on the plate where nothing can be written: it stays, and nothing changes', async () => {
  const shared = browser(),
    studio = await twoBuilds(shared),
    { batch } = studio.doors.store,
    before = await everything(studio, shared);
  studio.doors.store.batch = async () => {
    throw FULL_DISK;
  };
  await assert.rejects(studio.keeper.remove(studio.house), refusedAs('full'));
  assert.deepEqual(await everything(studio, shared), before);
  await assert.rejects(studio.keeper.duplicate(studio.castle), refusedAs('full'));
  await assert.rejects(studio.keeper.rename(studio.castle, 'Fort'), refusedAs('full'));
  assert.deepEqual(await everything(studio, shared), before);
  studio.doors.store.batch = batch;
});

test('deleting the build on the plate: an edit made while it is under way keeps the build, and the trash has it with the edit', async () => {
  const shared = browser(),
    studio = await twoBuilds(shared),
    { batch } = studio.doors.store;
  let edited = null;
  studio.doors.store.batch = async (ops) => {
    await batch(ops);
    if (!edited && ops.some((op) => op.put === 'trash')) {
      add(studio);
      edited = studio.doc();
    }
  };
  await studio.keeper.remove(studio.house);
  assert.equal(edited.bricks.length, 3);
  assert.deepEqual(studio.doc(), build('Untitled build', 0));
  await shared.library.restore(studio.house);
  assert.deepEqual((await shared.library.read(studio.house)).doc, edited);
  assert.deepEqual(await names(shared), ['Castle', 'House']);
});

test('emptying the trash forgets what was in it when it was looked at, and nothing that came after', async () => {
  const shared = browser(),
    studio = await twoBuilds(shared);
  await studio.keeper.remove(studio.castle);
  const { trash } = await studio.keeper.shelf(),
    { id } = await shared.library.create({ doc: build('Boat', 1) });
  await shared.library.remove(id);
  assert.equal(await studio.keeper.emptyTrash(trash[0].deleted + 1), 1);
  assert.deepEqual(
    (await studio.keeper.shelf()).trash.map(({ name }) => name),
    ['Boat'],
  );
});

test('a device that took no more saves: the library can still be looked at, and emptying the trash has it saved to again', async () => {
  const shared = browser(),
    studio = await twoBuilds(shared),
    { batch } = studio.doors.store;
  await studio.keeper.remove(studio.castle);
  // Whatever only deletes goes through, as it does on a full device.
  studio.doors.store.batch = async (ops) => {
    if (ops.some((op) => 'put' in op)) throw FULL_DISK;
    return batch(ops);
  };
  for (let i = 0; i < 3; i++) {
    edit(studio);
    await studio.keeper.flush();
  }
  assert.equal(studio.keeper.state, 'unavailable');
  assert.equal((await studio.keeper.shelf()).trash.length, 1);
  await assert.rejects(studio.keeper.openProject(studio.castle), refusedAs('unsaved'));
  await studio.keeper.emptyTrash(Infinity);
  studio.doors.store.batch = batch;
  assert.equal(await studio.keeper.flush(), true);
  assert.equal(studio.keeper.state, 'ready');
  assert.deepEqual((await shared.library.read(studio.house)).doc, studio.doc());
});

test('coming back to a tab: what another tab did to its build is shown, as one step that Undo takes back', async () => {
  const shared = browser();
  left(shared, build('House', 2));
  const one = await visit(shared),
    two = await visit(shared);
  assert.equal(await one.keeper.lookAgain(), null, 'nothing has happened yet');
  const doc = edit(two);
  await two.keeper.flush();
  assert.equal(await one.keeper.lookAgain(), 'updated');
  assert.deepEqual(one.doc(), doc);
  assert.equal(one.model.undoLabel, 'Update from another tab');
  assert.equal(await one.keeper.lookAgain(), null);
  // From here on both go on with one project.
  const later = edit(one);
  await one.keeper.flush();
  assert.deepEqual(await named(shared), [['House', later]]);
  assert.deepEqual(one.said, []);
});

test('coming back to a tab that has work of its own: nothing is replaced, and both builds are kept', async () => {
  const shared = browser();
  left(shared, build('House', 2));
  const one = await visit(shared),
    two = await visit(shared);
  const other = edit(two);
  await two.keeper.flush();
  // Its autosave has not come round to this yet.
  add(one);
  const mine = one.doc();
  assert.equal(await one.keeper.lookAgain(), null);
  await one.keeper.flush();
  assert.deepEqual(await named(shared), [['House', mine]]);
  assert.deepEqual(
    (await elsewhere(shared, one.keeper.project)).map(({ doc }) => doc),
    [other],
  );
});

test('coming back to a tab whose build was deleted in another: it stays on the plate, and is saved again once it is built on', async () => {
  const shared = browser(),
    studio = await twoBuilds(shared);
  await shared.library.remove(studio.house);
  assert.equal(await studio.keeper.lookAgain(), 'gone');
  assert.equal(await studio.keeper.lookAgain(), null);
  await studio.keeper.flush();
  assert.deepEqual(await names(shared), ['Castle']);
  assert.deepEqual(studio.doc(), build('House', 2));
  const doc = edit(studio);
  await studio.keeper.flush();
  assert.deepEqual(new Map(await named(shared)).get('House'), doc);
});

test('coming back to a tab whose build was renamed in another: it has the new name, and that is no step', async () => {
  const shared = browser(),
    studio = await twoBuilds(shared),
    steps = studio.model.past.length;
  await shared.library.rename(studio.house, 'Townhouse');
  await studio.keeper.lookAgain();
  assert.equal(studio.model.name, 'Townhouse');
  assert.equal(studio.model.past.length, steps);
  await studio.keeper.flush();
  assert.deepEqual(await names(shared), ['Castle', 'Townhouse']);
});

test('two tabs: a build deleted in one while the other opens it is in one place, and none is lost', async () => {
  const shared = browser(),
    one = await twoBuilds(shared),
    two = await visit(shared);
  await one.keeper.openProject(one.castle);
  await two.keeper.remove(one.castle);
  const doc = edit(one);
  await one.keeper.flush();
  assert.deepEqual(new Map(await named(shared)).get('Castle'), doc);
  assert.equal((await one.keeper.shelf()).trash.length, 1);
});

test('a new build without a library, from the empty plate of a first visit and with more than this device can put aside', async () => {
  const shared = browser(),
    studio = await visit(shared, NO_LIBRARY);
  for (const n of [1, 2, 3]) {
    await studio.keeper.openNew(build(`Big ${n}`, 2, { notes: String(n).repeat(1_900_000) }));
    assert.equal(studio.model.name, `Big ${n}`);
  }
  assert.equal(JSON.parse(shared.storage.getItem(MIRROR)).name, 'Big 3');
});

// --- What a second reader found in the builds of cad-18c ---

test('a new build without a library, on a device that could not save the one on the plate: refused, and nothing changes', async () => {
  const shared = browser();
  left(shared, build('House', 2));
  const studio = await visit(shared, NO_LIBRARY),
    { setItem } = shared.storage;
  shared.storage.setItem = () => {
    throw FULL_DISK;
  };
  const doc = edit(studio),
    steps = studio.model.past.length;
  await assert.rejects(studio.keeper.openNew(build('Boat', 3)), refusedAs('unsaved'));
  assert.deepEqual(studio.doc(), doc);
  assert.equal(studio.model.past.length, steps);
  shared.storage.setItem = setItem;
  await studio.keeper.openNew(build('Boat', 3));
  assert.equal(studio.model.name, 'Boat');
});

test('deleting a build says whether it was the one on the plate: not where Undo took it off meanwhile', async () => {
  const shared = browser(),
    studio = await twoBuilds(shared);
  assert.equal(await studio.keeper.remove(studio.house), true);
  studio.model.undo();
  await studio.keeper.flush();
  await studio.keeper.openProject(studio.castle);
  const { batch } = studio.doors.store;
  let undone = false;
  studio.doors.store.batch = async (ops) => {
    await batch(ops);
    if (!undone && ops.some((op) => op.put === 'trash')) undone = studio.model.undo();
  };
  assert.equal(await studio.keeper.remove(studio.castle), false);
  assert.deepEqual(studio.doc(), build('House', 2));
  assert.deepEqual(await names(shared), ['House']);
});

// A library that is given up after three saves that failed, with a build on the plate that it has all of.
async function tired(shared) {
  const studio = await twoBuilds(shared);
  studio.doors.refuse = FULL_DISK;
  for (let i = 0; i < 3; i++) {
    edit(studio);
    await studio.keeper.flush();
  }
  assert.equal(studio.keeper.state, 'unavailable');
  studio.doors.refuse = null;
  return studio;
}
test('a library that was given up: the build on the plate is still known for the one it is', async () => {
  const shared = browser(),
    studio = await tired(shared);
  assert.equal(studio.keeper.project, studio.house);
  // Its last edits are in no library, so a copy would be without them.
  await assert.rejects(studio.keeper.duplicate(studio.house), refusedAs('unsaved'));
  const steps = studio.model.past.length;
  await studio.keeper.rename(studio.house, 'Townhouse');
  assert.equal(studio.model.past.length, steps + 1);
  for (let i = 0; i < 4; i++) studio.model.undo();
  assert.deepEqual(studio.doc(), build('House', 2));
  // Whether the last save arrived is not known, so the build stays, and nothing is said to be deleted that is not.
  await assert.rejects(studio.keeper.remove(studio.house), refusedAs('unsaved'));
  assert.deepEqual(studio.doc(), build('House', 2));
  // Once something else goes through the library is saved to again.
  await studio.keeper.rename(studio.castle, 'Fort');
  assert.equal(studio.keeper.state, 'ready');
  assert.equal(await studio.keeper.remove(studio.house), true);
  await studio.keeper.flush();
  assert.deepEqual(studio.doc(), build('Untitled build', 0));
  assert.deepEqual(await names(shared), ['Fort']);
});

for (const verb of ['duplicate', 'remove', 'rename', 'restore', 'emptyTrash'])
  test(`${verb} on a library that does not answer: refused after five seconds, and it does not happen later either`, async () => {
    const shared = browser(),
      studio = await twoBuilds(shared),
      { id } = await shared.library.create({ doc: build('Boat', 1) });
    await shared.library.remove(id);
    const before = await everything(studio, shared);
    studio.doors.shut();
    const asked = {
      duplicate: () => studio.keeper.duplicate(studio.castle),
      remove: () => studio.keeper.remove(studio.castle),
      rename: () => studio.keeper.rename(studio.castle, 'Fort'),
      restore: () => studio.keeper.restore(id),
      emptyTrash: () => studio.keeper.emptyTrash(Infinity),
    }[verb]();
    asked.catch(() => {});
    await turns();
    studio.later(5000);
    await assert.rejects(asked, refusedAs('late'));
    studio.doors.unlock();
    await studio.keeper.flush();
    assert.deepEqual(await everything(studio, shared), before);
  });

test('a change that is already on its way to the library when the five seconds are over is said to be that', async () => {
  const shared = browser(),
    studio = await twoBuilds(shared),
    { batch } = studio.doors.store;
  let go;
  studio.doors.store.batch = (ops) => new Promise((resolve) => (go = () => resolve(batch(ops))));
  const asked = studio.keeper.remove(studio.castle);
  asked.catch(() => {});
  await until(() => go);
  studio.later(5000);
  await assert.rejects(asked, refusedAs('pending'));
  go();
  studio.doors.store.batch = batch;
  await studio.keeper.flush();
  assert.deepEqual(await names(shared), ['House']);
});

test('deleting the build on the plate, done by the library only after the five seconds: it stays on the plate and in the library', async () => {
  const shared = browser(),
    studio = await twoBuilds(shared),
    { batch } = studio.doors.store,
    { doc, build: plate, history } = await everything(studio, shared);
  let go;
  studio.doors.store.batch = (ops) => new Promise((resolve) => (go = () => resolve(batch(ops))));
  const asked = studio.keeper.remove(studio.house);
  asked.catch(() => {});
  await until(() => go);
  studio.later(5000);
  await assert.rejects(asked, refusedAs('pending'));
  studio.doors.store.batch = batch;
  go();
  await studio.keeper.flush();
  const after = await everything(studio, shared);
  assert.deepEqual([after.doc, after.build, after.history], [doc, plate, history]);
  assert.deepEqual(await names(shared), ['Castle', 'House']);
});

test('opening a build while an edit and its autosave come in: both edits are saved and the build opens', async () => {
  const shared = browser(),
    studio = await twoBuilds(shared);
  studio.doors.shut();
  add(studio);
  const asked = studio.keeper.openProject(studio.castle);
  asked.catch(() => {});
  await turns();
  const house = edit(studio);
  studio.doors.unlock();
  assert.equal((await asked).name, 'Castle');
  await studio.keeper.flush();
  assert.deepEqual((await shared.library.read(studio.house)).doc, house);
});

test('a new build that is dropped while the library does not answer is not in it later', async () => {
  const shared = browser(),
    studio = await twoBuilds(shared);
  let wanted = true;
  studio.doors.shut();
  const asked = studio.keeper.openNew(build('Boat', 3), { wanted: () => wanted });
  await turns();
  studio.later(2000);
  wanted = false;
  let answered = false;
  asked.finally(() => (answered = true));
  await until(() => (studio.later(2000), answered));
  assert.equal(await asked, null);
  studio.doors.unlock();
  await studio.keeper.flush();
  assert.deepEqual(await names(shared), ['Castle', 'House']);
  assert.deepEqual(studio.doc(), build('House', 2));
});

test('opened again after another tab has changed it: Undo to how it was here does not write over what that tab did', async () => {
  const shared = browser(),
    studio = await twoBuilds(shared);
  await studio.keeper.openProject(studio.castle);
  await studio.keeper.openProject(studio.house);
  const other = build('Castle', 5);
  await shared.library.save(studio.castle, other);
  await studio.keeper.openProject(studio.castle);
  assert.deepEqual(studio.doc(), other);
  studio.model.undo();
  studio.model.undo();
  assert.deepEqual(studio.doc(), build('Castle', 4));
  studio.keeper.autosave();
  await studio.keeper.flush();
  assert.deepEqual((await shared.library.read(studio.castle)).doc, other);
  const mine = edit(studio);
  await studio.keeper.flush();
  assert.deepEqual((await shared.library.read(studio.castle)).doc, other);
  assert.deepEqual(new Map(await named(shared)).get('Castle' + OTHER_TAB), { ...mine, name: 'Castle' + OTHER_TAB });
});

test('coming back to a tab: Undo of what another tab did, and an edit, are kept beside it and not over it', async () => {
  const shared = browser();
  left(shared, build('House', 2));
  const one = await visit(shared),
    two = await visit(shared),
    theirs = edit(two);
  await two.keeper.flush();
  assert.equal(await one.keeper.lookAgain(), 'updated');
  one.model.undo();
  assert.deepEqual(one.doc(), build('House', 2));
  const mine = edit(one);
  await one.keeper.flush();
  assert.deepEqual(
    new Map(await named(shared)),
    new Map([
      ['House', theirs],
      ['House' + OTHER_TAB, { ...mine, name: 'House' + OTHER_TAB }],
    ]),
  );
});

test('coming back to a tab with something in hand: nothing is replaced under it', async () => {
  const shared = browser();
  left(shared, build('House', 2));
  const one = await visit(shared),
    two = await visit(shared);
  edit(two);
  await two.keeper.flush();
  assert.equal(await one.keeper.lookAgain({ wanted: () => false }), null);
  assert.deepEqual(one.doc(), build('House', 2));
});

// Has something happen on the plate just as the library has read a project.
function duringRead(studio, id, happen) {
  const { get } = studio.doors.store;
  let done = false;
  studio.doors.store.get = async (name, key) => {
    const record = await get(name, key);
    if (key === `project:${id}` && !done) {
      done = true;
      happen();
    }
    return record;
  };
}
test('opening a build: an edit made while the library is read, and that cannot be saved, keeps the build on the plate', async () => {
  const shared = browser(),
    studio = await twoBuilds(shared);
  let edited;
  duringRead(studio, studio.castle, () => {
    add(studio);
    edited = studio.doc();
    studio.doors.refuse = FULL_DISK;
  });
  await assert.rejects(studio.keeper.openProject(studio.castle), refusedAs('unsaved'));
  assert.equal(edited.bricks.length, 3);
  assert.deepEqual(studio.doc(), edited);
});

test('coming back to a tab: an edit made while the library is read is not replaced by what the other tab did', async () => {
  const shared = browser();
  left(shared, build('House', 2));
  const one = await gated(shared),
    two = await visit(shared);
  edit(two);
  await two.keeper.flush();
  let mine;
  duringRead(one, one.keeper.project, () => {
    add(one);
    mine = one.doc();
  });
  assert.equal(await one.keeper.lookAgain(), null);
  assert.deepEqual(one.doc(), mine);
});

// --- Pictures give way, and a build that is left is told of ---

// A store that has no room for a project until `room` is given, and what every save tried to write.
function crowded(store = memoryStore()) {
  const disk = { full: false, tried: [] };
  return {
    disk,
    store: {
      ...store,
      batch: async (ops) => {
        if (ops.some((op) => op.put === 'projects')) {
          disk.tried.push(ops.find((op) => op.put === 'projects').value.pieces);
          if (disk.full) throw FULL_DISK;
        }
        return store.batch(ops);
      },
    },
  };
}

test('saving: where the device has no room the pictures go, and the very same save is tried once more', async () => {
  const { disk, store } = crowded(),
    shared = browser({ store });
  let asked = 0;
  const freeRoom = async () => {
    asked++;
    disk.full = false;
    return true;
  };
  const studio = await visit(shared, { freeRoom });
  edit(studio);
  assert.equal(await studio.keeper.flush(), true);
  assert.equal(asked, 0, 'nobody is asked while there is room');
  disk.full = true;
  disk.tried.length = 0;
  edit(studio);
  assert.equal(await studio.keeper.flush(), true);
  assert.equal(asked, 1);
  assert.deepEqual(disk.tried, [2, 2]);
  assert.deepEqual((await projects(shared))[0].doc, studio.doc());
  assert.equal(studio.keeper.failures, 0);
  assert.deepEqual(studio.said, []);
});

test('saving: where no picture is left to throw away, or that fails, the save fails as it always did', async () => {
  for (const freeRoom of [
    async () => false,
    async () => {
      throw new Error('No pictures.');
    },
    undefined,
  ]) {
    const { disk, store } = crowded(),
      shared = browser({ store }),
      studio = await visit(shared, { freeRoom });
    edit(studio);
    await studio.keeper.flush();
    disk.full = true;
    disk.tried.length = 0;
    edit(studio);
    assert.equal(await studio.keeper.flush(), false);
    assert.deepEqual(disk.tried, [2], 'it is tried once');
    assert.equal(studio.keeper.failures, 1);
    assert.equal((await projects(shared))[0].pieces, 1);
    assert.equal(mirror(shared).bricks.length, 2, 'the device has it all the same');
  }
});

test('saving: another failure than a full device costs no picture', async () => {
  const { disk, store } = crowded(),
    broken = { ...store, batch: (ops) => (disk.broken ? Promise.reject(new Error('Broken.')) : store.batch(ops)) },
    shared = browser({ store: broken });
  let asked = 0;
  const studio = await visit(shared, { freeRoom: async () => ++asked > 0 });
  disk.broken = true;
  edit(studio);
  assert.equal(await studio.keeper.flush(), false);
  assert.equal(asked, 0);
});

// The pictures take their time to go. What is built meanwhile here, and what another tab wants to save meanwhile, comes
// after the save that waits, so that one cannot write an older state over a newer one.
test('saving: nothing newer can be saved before the save that waits for room, by this tab or by another', async () => {
  const { disk, store } = crowded(),
    shared = browser({ store });
  let go, waiting;
  const asked = new Promise((resolve) => (waiting = resolve));
  const freeRoom = () =>
    new Promise((resolve) => {
      go = () => {
        disk.full = false;
        resolve(true);
      };
      waiting();
    });
  const studio = await visit(shared, { freeRoom });
  edit(studio);
  await studio.keeper.flush();
  const { id } = (await projects(shared))[0];
  disk.full = true;
  disk.tried.length = 0;
  edit(studio);
  const first = studio.keeper.flush();
  await asked;
  // A third piece here, and another tab that saves five pieces.
  edit(studio);
  const second = studio.keeper.flush(),
    other = new Library(store, { now: shared.now, id: shared.id }).save(id, build('Other', 5));
  for (let i = 0; i < 20; i++) await new Promise(setImmediate);
  assert.deepEqual(disk.tried, [2], 'both wait');
  go();
  await Promise.all([first, second, other]);
  assert.deepEqual(disk.tried.slice(0, 3), [2, 2, 5], 'the save that waited, and then the newer ones');
  await studio.keeper.flush();
  const all = await projects(shared);
  assert.deepEqual(all.find((project) => project.id === id).doc, studio.doc(), 'the newest of this tab is on top');
  const kept = await Promise.all(
    (await shared.library.versions(id)).map((version) => shared.library.version(version.id)),
  );
  assert.ok(
    kept.some(({ doc }) => doc.bricks.length === 5),
    'and what the other tab had is in Versions',
  );
});

test('whoever takes pictures hears of a build before it leaves the plate, and nothing that goes wrong there matters', async () => {
  const shared = browser(),
    left = [];
  const leaves = () => {
    left.push([studio.keeper.project, studio.model.bricks.length]);
    throw new Error('No picture.');
  };
  const studio = await visit(shared, { leaves });
  edit(studio);
  await studio.keeper.flush();
  const house = studio.keeper.project;
  await studio.keeper.openNew(build('Tower', 3));
  assert.deepEqual(left.splice(0), [[house, 1]]);
  const tower = studio.keeper.project;
  await studio.keeper.openProject(house);
  assert.deepEqual(left.splice(0), [[tower, 3]]);
  assert.equal(await studio.keeper.remove(house), true);
  assert.deepEqual(left.splice(0), [[house, 1]]);
  assert.equal(studio.model.bricks.length, 0);
  const version = (await studio.keeper.openProject(tower)) && (await studio.keeper.saveVersion('One'));
  left.length = 0;
  edit(studio);
  await studio.keeper.restoreVersion(version.id);
  assert.deepEqual(left, [], 'a version is a state of the same build');
});
