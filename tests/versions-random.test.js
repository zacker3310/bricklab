// Random sessions over the real Keeper and the real Library: a few tabs in one browser that build, undo, save versions,
// restore them, open builds and go away, while the library is full, broken, slow or loses its answers. After every step no
// build and no version may be lost, changed or mixed with another, and a refused restore has changed nothing.
// VERSIONS_SEEDS says how many sessions to play and VERSIONS_FROM which one is the first.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MINUTE, build, browser, tab, add, stored, versionsOf, turns, FULL_DISK, BROKEN } from './support/tabs.js';

const SEEDS = Number(process.env.VERSIONS_SEEDS ?? 150),
  FROM = Number(process.env.VERSIONS_FROM ?? 1),
  STEPS = 45,
  LIMIT = 20,
  CODES = new Set(['unsaved', 'storage', 'full', 'late', 'pending', 'gone', 'same', 'nothing', 'unavailable']);

function random(seed) {
  let a = seed * 2654435761;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const read = (doc) => JSON.stringify(doc.bricks);

export async function session(seed, { steps = STEPS, counts = {} } = {}) {
  const next = random(seed),
    chance = (p) => next() < p,
    pick = (list) => list[Math.floor(next() * list.length)],
    count = (what) => (counts[what] = (counts[what] ?? 0) + 1),
    shared = browser(),
    trail = [],
    tabs = [];
  // Which build every piece was made for.
  const home = new Map(),
    // The same of a plate that was emptied, by its project or while it has none.
    homes = new Map(),
    plates = new WeakMap();
  // What came after each state on the plate it was on, by a hand that saw it.
  const after = new Map();
  const follows = (from, to) => {
    if (from === to) return;
    if (!after.has(from)) after.set(from, new Set());
    after.get(from).add(to);
  };
  // The versions that were ever there, and the states that were said to be saved.
  const versions = new Map(),
    promised = new Map(),
    // States that were in a version which made place for newer ones, as it may.
    retired = new Set();

  // An empty plate is no build, and nobody keeps one.
  const promise = (state, by) => state !== '[]' && promised.set(state, by);
  const fresh = (name) => {
    const doc = build(name, 1 + Math.floor(next() * 4));
    for (const brick of doc.bricks) home.set(brick.id, name);
    return doc;
  };
  const watch = (studio) => {
    let state = read(studio.doc()),
      build = studio.model.build;
    studio.model.onChange(() => {
      const now = read(studio.doc());
      if (studio.model.build === build) follows(state, now);
      state = now;
      build = studio.model.build;
    });
  };
  async function arrive() {
    // A new tab waits for the one that has the library's turn, and nobody lets time go by for it here.
    for (const other of tabs) if (other.fault === 'slow') mend(other);
    const studio = await tab(shared);
    watch(studio);
    tabs.push(studio);
    return studio;
  }

  const covers = (state, held) => {
    const seen = new Set([state]),
      queue = [state];
    while (queue.length) {
      const at = queue.pop();
      if (held.has(at) || retired.has(at)) return true;
      for (const to of after.get(at) ?? [])
        if (!seen.has(to)) {
          seen.add(to);
          queue.push(to);
        }
    }
    return false;
  };
  async function check(what) {
    const held = await stored(shared),
      say = (text) => `seed ${seed}, after ${what}: ${text}\n${trail.slice(-12).join('\n')}`,
      docs = new Map(held.meta.filter(({ doc }) => doc).map(({ id, doc }) => [id, doc])),
      live = new Set([...held.projects, ...held.trash].map(({ id }) => id));
    // Every record has its doc and every doc its record.
    const wanted = [...[...live].map((id) => `project:${id}`), ...held.versions.map(({ id }) => `doc:${id}`)];
    assert.deepEqual([...docs.keys()].sort(), wanted.sort(), say('records and docs do not go together'));
    // Every version is as it was, or had to make place.
    for (const [id, was] of versions) {
      const version = held.versions.find((other) => other.id === id);
      if (version) {
        assert.equal(JSON.stringify([version, docs.get(`doc:${id}`)]), was.text, say(`version ${id} changed`));
        continue;
      }
      const newer = held.versions.filter((v) => v.project === was.project && v.label === null && v.time > was.time);
      assert.ok(was.label === null && newer.length >= LIMIT, say(`version ${id} (${was.reason}) is gone`));
      retired.add(was.state);
      versions.delete(id);
    }
    const belongs = (project, doc, which) => {
      for (const { id } of doc.bricks) {
        const from = home.get(id);
        assert.ok(from, say(`${which} has a piece nobody made`));
        if (!homes.has(project)) homes.set(project, from);
        assert.equal(from, homes.get(project), say(`${which} has pieces of another build`));
      }
    };
    for (const id of live) belongs(id, docs.get(`project:${id}`), `project ${id}`);
    for (const version of held.versions) {
      const doc = docs.get(`doc:${version.id}`);
      belongs(version.project, doc, `version ${version.id}`);
      assert.equal(version.pieces, doc.bricks.length, say('a version counts its pieces wrong'));
      const text = JSON.stringify([version, doc]);
      if (!versions.has(version.id)) versions.set(version.id, { ...version, text, state: read(doc) });
    }
    // Beside a full twenty only the start of a sitting stays, and one that is about to be trimmed.
    for (const id of live) {
      const plain = held.versions.filter((v) => v.project === id && v.label === null).length;
      assert.ok(plain <= LIMIT + 1, say(`${plain} versions without a name`));
    }
    // What was said to be saved is there, or what became of it.
    const states = new Set([...docs.values()].map(read));
    for (const [state, by] of promised) {
      const pieces = (text) =>
        JSON.parse(text)
          .map(({ id }) => id.slice(0, 9))
          .join(' ');
      const there = () => [...docs].map(([id, doc]) => `${id}: ${pieces(read(doc))}`).join('\n');
      assert.ok(
        covers(state, states),
        `${say(`lost what was saved by ${by}`)}\n${pieces(state)}\nThere is\n${there()}`,
      );
    }
    return held;
  }

  const break_ = (studio) => {
    const kind = pick(['full', 'full', 'versions', 'versions', 'broken', 'lose', 'lose', 'slow', 'slow']);
    count(`fault ${kind}`);
    mend(studio);
    studio.fault = kind;
    const adds = (ops) => ops.some((op) => 'put' in op);
    if (kind === 'full') studio.doors.refuse = (ops) => (adds(ops) ? FULL_DISK : null);
    if (kind === 'versions')
      studio.doors.refuse = (ops) => (ops.some((op) => op.put === 'versions') ? FULL_DISK : null);
    if (kind === 'broken') studio.doors.refuse = () => BROKEN;
    if (kind === 'lose') studio.doors.lose = BROKEN;
    if (kind === 'slow') {
      // The answer comes when the time is over, before the library writes or right after.
      if (chance(0.5)) studio.doors.after = () => studio.later(5000);
      else studio.doors.shut();
    }
  };
  const mend = (studio) => {
    Object.assign(studio.doors, { refuse: () => null, lose: null, after: null });
    studio.doors.open();
    studio.fault = null;
  };
  // Waits for something that a library which says nothing would hold up for ever.
  const settle = async (studio, work) => {
    let done = false;
    const result = work.then(
      (value) => ((done = true), { value }),
      (error) => ((done = true), { error }),
    );
    for (let i = 0; !done && i < 2000; i++) {
      // The library works out a hash off this thread, which takes real time.
      await turns(i % 20 === 19 ? 1 : 0);
      const slow = tabs.filter(({ fault }) => fault === 'slow');
      if (slow.length && i > 15) studio.later(5000);
      if (i > 40) slow.forEach(mend);
    }
    assert.ok(done, `seed ${seed}: something never ended\n${trail.slice(-12).join('\n')}`);
    const answer = await result;
    if (answer.error && !CODES.has(answer.error.code)) throw answer.error;
    return answer;
  };
  const flush = async (studio) => {
    const { value } = await settle(studio, studio.keeper.flush());
    if (value) promise(read(studio.doc()), 'a flush');
    return value;
  };
  const anyVersion = async (studio) => {
    const list = (await stored(shared)).versions,
      own = list.filter((version) => version.project === studio.keeper.project);
    return pick(own.length && chance(0.75) ? own : list);
  };

  const acts = {
    build(studio) {
      const from = studio.model.bricks[0],
        { build } = studio.model,
        name = from
          ? home.get(from.id)
          : (homes.get(studio.keeper.project) ?? plates.get(build) ?? `Plate-${home.size}`),
        had = new Set(studio.model.bricks.map(({ id }) => id));
      plates.set(build, name);
      add(studio);
      for (const { id } of studio.model.bricks) if (!had.has(id)) home.set(id, name);
      studio.keeper.autosave();
    },
    spoil(studio) {
      const { bricks } = studio.model;
      if (bricks.length < 2) return;
      studio.model.remove(pick(bricks).id);
      studio.keeper.autosave();
    },
    undo(studio) {
      studio.model.undo();
      studio.keeper.autosave();
    },
    redo(studio) {
      studio.model.redo();
      studio.keeper.autosave();
    },
    time() {
      shared.time += pick([1, 5, 11, 60]) * MINUTE * (chance(0.1) ? -1 : 1);
    },
    flush,
    async mark(studio) {
      const state = read(studio.doc()),
        label = chance(0.4) ? `Mark ${trail.length}` : null,
        { value } = await settle(studio, studio.keeper.saveVersion(label));
      if (!value) return count('mark refused');
      count('mark');
      const kept = await shared.library.version(value.id);
      assert.equal(read(kept.doc), state, `seed ${seed}: a version by hand holds something else`);
    },
    async restore(studio) {
      // Now and then nobody has anything left to save, and then what a restore leaves behind is held to the letter.
      let quiet = chance(0.6) && tabs.every(({ fault }) => !fault);
      if (quiet) for (const each of tabs) quiet = (await flush(each)) && quiet;
      if (chance(0.5)) break_(studio);
      const version = await anyVersion(studio);
      if (!version) return;
      const wanted = chance(0.9),
        plate = () => [read(studio.doc()), studio.model.past.length, studio.model.future.length],
        was = plate(),
        here = version.project === studio.keeper.project,
        before = await stored(shared),
        target = before.meta.find(({ id }) => id === `doc:${version.id}`).doc,
        { value } = await settle(studio, studio.keeper.restoreVersion(version.id, { wanted: () => wanted }));
      if (!value) {
        count('restore refused');
        assert.deepEqual(
          plate(),
          was,
          `seed ${seed}: a refused restore changed the plate\n${trail.slice(-12).join('\n')}`,
        );
        mend(studio);
        for (let i = 0; i < 10; i++) await turns(0);
        if (quiet)
          assert.deepEqual(
            await stored(shared),
            before,
            `seed ${seed}: a refused restore changed the store\n${trail.slice(-12).join('\n')}`,
          );
        return;
      }
      count(here ? 'restore' : 'restore elsewhere');
      if (quiet) count('restore held to the letter');
      assert.equal(read(studio.doc()), read(target));
      // A tab with something still to save can part from another one first, and then the version is of a build that is not
      // on its plate any more.
      if (!quiet) return;
      assert.equal(studio.model.past.length, was[1] + (here ? 1 : 2));
      const state = here ? was[0] : read(before.meta.find(({ id }) => id === `project:${version.project}`).doc),
        kept = await versionsOf(shared, version.project);
      assert.ok(
        kept.some(({ doc }) => read(doc) === state),
        `seed ${seed}: no version has what the restore took off the plate`,
      );
      if (kept.length > before.versions.filter(({ project }) => project === version.project).length) count('kept anew');
      else count('had it already');
      promise(state, 'a restore');
    },
    async copy(studio) {
      const version = await anyVersion(studio);
      if (version) await settle(studio, studio.keeper.openVersion(version.id));
    },
    async open(studio) {
      const { projects } = await stored(shared);
      if (projects.length) await settle(studio, studio.keeper.openProject(pick(projects).id));
    },
    fresh: (studio) => settle(studio, studio.keeper.openNew(fresh(`Build-${home.size}`))),
    look: (studio) => settle(studio, studio.keeper.lookAgain()),
    remove(studio) {
      if (studio.keeper.project && chance(0.3)) return settle(studio, studio.keeper.remove(studio.keeper.project));
    },
    async close(studio) {
      studio.close();
      studio.doors.open();
      tabs.splice(tabs.indexOf(studio), 1);
      for (let i = 0; i < 10; i++) await turns(0);
      if (!tabs.length) await arrive();
    },
    fail: break_,
    mend,
  };
  const weights = {
    ...{ build: 10, spoil: 3, undo: 4, redo: 1, time: 6, flush: 5, mark: 4, restore: 8, copy: 1, open: 2 },
    ...{ fresh: 1, look: 3, remove: 1, close: 2, fail: 4, mend: 4 },
  };
  const bag = Object.entries(weights).flatMap(([name, weight]) => Array(weight).fill(name));

  await shared.library.open((await shared.library.create({ doc: fresh('House') })).id);
  await arrive();
  for (let step = 0; step < steps; step++) {
    if (tabs.length < 3 && chance(0.06)) await arrive();
    const studio = pick(tabs),
      name = pick(bag);
    trail.push(`${step}: tab ${tabs.indexOf(studio)} ${name}${studio.fault ? ` (${studio.fault})` : ''}`);
    // Another tab builds at the same moment now and then.
    const other = chance(0.15) ? pick(tabs) : null;
    const work = acts[name](studio);
    if (other && other !== studio && name !== 'restore') acts.build(other);
    await work;
    await turns(0);
    await check(name);
  }
  // Everything mended, every tab says its last word and goes, and the next visit finds all of it.
  // A tab whose library was given up leaves its build on this device, for the next visit to take in.
  const words = [];
  for (const studio of [...tabs]) {
    mend(studio);
    studio.keeper.autosave();
    await flush(studio);
    words.push(read(studio.doc()));
    studio.close();
    for (let i = 0; i < 10; i++) await turns(0);
    await check('a last word');
  }
  const last = await arrive();
  await flush(last);
  for (const state of words) promise(state, 'the last word');
  await check('the last visit');
  for (const version of (await stored(shared)).versions) {
    if (!(await shared.store.get('projects', version.project))) continue;
    await last.keeper.mayRestore(version.id).catch((err) => assert.equal(err.code, 'same'));
  }
  last.close();
}

test(`${SEEDS} random sessions with versions, restores, failures and late answers lose, change and mix nothing`, async () => {
  const counts = {};
  for (let seed = FROM; seed < FROM + SEEDS; seed++) await session(seed, { counts });
  // The sessions did what they are for.
  for (const what of ['mark', 'mark refused', 'restore', 'restore elsewhere', 'restore refused', 'kept anew'])
    assert.ok(counts[what] > SEEDS / 10, `${what}: ${counts[what]}`);
  if (process.env.VERSIONS_SEEDS) console.log(counts);
});
