// Builds that have a lock, a finish, saved views and an order of the steps all at once, edited at random. After every edit
// the way back through history gives the first text again and the way forward the last, what is saved opens as it is, a
// refused edit has changed nothing, and nothing that this studio does not know has gone from what is still there.
// A failure names its seed:
//   FIELDS_SEED=7 node --test tests/document-fields.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { COLORS, LOCKED, Model, PARTS, lockedIds } from '../dist/src/model.js';
import { arrayed, circled, mirrored, moved, rotated, symmetric } from '../dist/src/cad.js';
import { partsList } from '../dist/src/bom.js';
import { decodeShare, encodeShare } from '../dist/src/share.js';
import { editSteps, resolveSteps } from '../dist/src/step-plan.js';

const SESSIONS = 500,
  EDITS = 40,
  ONLY = process.env.FIELDS_SEED === undefined ? null : Number(process.env.FIELDS_SEED);
function random(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (n) => Math.floor(next() * n);
  return { int, pick: (list) => list[int(list.length)], chance: (p) => next() < p };
}
// The colours there were before file version 8. A later one makes any file one of that version.
const HEX = COLORS.slice(0, 12).map((c) => c[1]),
  FINISHES = ['solid', 'transparent', 'metallic'],
  view = (id, n) => ({ id, name: `View ${n}`, position: [n, 20, 30], target: [0, n / 7, 0] });

// A part of file version 3 makes the file one of version 3, which has no place for a finish that no studio knows, so a build
// with one keeps to the parts there were before. tests/new-parts.test.js has what becomes of the two together.
const FIRST = PARTS.filter((p) => !p.since);
// A sound file with all four fields. In some of them a value under each name is one that no studio knows.
function file(r, odd) {
  const m = new Model();
  for (let i = 0; i < 60 && m.bricks.length < 9; i++)
    m.add({
      part: r.pick(odd ? FIRST : PARTS).id,
      x: r.int(28) - 16,
      y: 0,
      z: r.int(28) - 16,
      r: r.int(4),
      color: r.pick(HEX),
    });
  const bricks = m.serialize().bricks;
  bricks[0].locked = true;
  bricks[1].finish = 'transparent';
  Object.assign(bricks[2], { finish: 'metallic', locked: true });
  bricks[3].note = { mine: [1, null] };
  if (odd) Object.assign(bricks[4], { finish: 'chrome', locked: 'north' });
  const [a, b, c] = bricks.map((o) => o.id),
    { version, plate } = m.serialize();
  return {
    format: 'bricklab',
    version,
    name: 'Fields',
    bricks,
    cameras: odd === 2 ? { front: 1 } : [{ ...view('v1', 1), tag: { mine: 1 } }, view('v2', 2)],
    instructions:
      odd === 2
        ? 'by hand'
        : { steps: [{ ids: [c, a], note: 'N', at: a }, { pause: 1 }, { ids: [b], mine: 1 }], style: { page: 'A4' } },
    author: { name: 'someone' },
    // Every file from version 4 on says what it stands on.
    ...(plate !== undefined && { plate }),
  };
}
// Each makes one edit and gives what the model answered, or undefined where it answers nothing.
const DO = {
  move: (m, r, some) => m.batch({ update: moved(some, { x: r.int(5) - 2, y: r.int(3) * 3 - 3, z: r.int(5) - 2 }) }),
  turn: (m, r, some) => m.batch({ update: r.chance(0.5) ? rotated(some) : mirrored(some, r.pick(['x', 'z'])) }),
  paint: (m, r, some) => m.update(some[0].id, { color: r.pick(HEX) }),
  finish: (m, r, some) => {
    const finish = r.pick(FINISHES);
    return m.batch({ update: some.map((b) => ({ id: b.id, patch: { finish } })) });
  },
  lock: (m, r, some) => {
    const locked = r.chance(0.4);
    return m.batch({ update: some.map((b) => ({ id: b.id, patch: { locked } })) });
  },
  one: (m, r, some) =>
    m.update(some[0].id, r.pick([{ locked: true }, { locked: false }, { finish: 'metallic' }, { x: 3 }])),
  remove: (m, r, some) => (r.chance(0.5) ? m.batch({ remove: some.map((b) => b.id) }) : m.remove(some[0].id)),
  add: (m, r) =>
    m.addMany([
      {
        part: r.pick(FIRST).id,
        x: r.int(28) - 16,
        y: 0,
        z: r.int(28) - 16,
        r: r.int(4),
        color: r.pick(HEX),
        finish: r.pick(FINISHES),
        locked: r.chance(0.2),
        ...(r.chance(0.3) && { note: 'new' }),
      },
    ]),
  copies: (m, r, some) =>
    m.addMany(r.chance(0.5) ? arrayed(some, 2, { x: 0, y: 0, z: 5 }) : circled(some, 2, { x: 0, z: 0 })),
  mirror: (m, r, some) => {
    const { ops, error } = symmetric(
      m.bricks,
      { update: some.slice(0, 1).map((b) => ({ id: b.id, patch: { finish: r.pick(FINISHES) } })) },
      { axis: 'x', at: 0 },
    );
    return error || m.batch(ops);
  },
  pattern: (m, r, some) => m.addPattern({ sources: some.map((b) => b.id), count: 2, x: 0, y: r.pick([0, 3, 9]), z: 4 }),
  repattern: (m, r) =>
    m.features.length ? m.editPattern(m.features[0].id, { count: r.pick(['1', '2', '3']) }) : undefined,
  dissolve: (m) => (m.features.length ? m.dissolvePattern(m.features[0].id) : undefined),
  group: (m, r, some) => m.group(some.map((b) => b.id)),
  ungroup: (m) => (m.assemblies.length ? m.ungroup(m.assemblies[0].id) : undefined),
  gravity: (m) => m.setGravity(!m.gravity),
  name: (m, r) => m.transaction(() => (m.name = `Name ${r.int(4)}`), 'Rename') && undefined,
  views: (m, r) => {
    const list = m.cameras.map((c) => ({ ...c }));
    if (r.chance(0.5) || !list.length) {
      const { id, ...rest } = view('', r.int(9));
      list.push(rest);
    } else if (r.chance(0.5)) list.splice(r.int(list.length), 1);
    else list[0].name = `Named ${r.int(9)}`;
    return m.batch({ cameras: list }, 'Save view');
  },
  steps: (m, r, some) => {
    const list = resolveSteps(m.bricks, m.instructions),
      ids = some.map((b) => b.id),
      step = r.int(list.length),
      to = r.int(list.length),
      op = r.pick(['move', 'split', 'join', 'order', 'reset']),
      done = editSteps(list, m.bricks, { op, ids, step, to, before: to });
    return done.error || m.setInstructions(done.instructions, done.label);
  },
  open: (m, r) => (r.chance(0.3) ? m.replace(file(r, r.int(3))) && undefined : undefined),
};
const NAMES = Object.keys(DO);
const text = (m) => JSON.stringify(m.serialize());
// What a build holds that no studio knows, piece by piece and beside them.
const strange = (doc) => ({
  pieces: new Map(
    doc.bricks.map(({ finish, locked, note, id }) => [
      id,
      JSON.stringify([
        [undefined, ...FINISHES].includes(finish) ? 0 : finish,
        [undefined, true, false].includes(locked) ? 0 : locked,
        note,
      ]),
    ]),
  ),
  top: JSON.stringify([
    doc.author,
    Array.isArray(doc.cameras ?? []) ? 0 : doc.cameras,
    doc.instructions?.style ?? doc.instructions,
  ]),
});

test(`${SESSIONS * EDITS} random edits of builds with all four fields`, { timeout: 480_000 }, async () => {
  const did = Object.fromEntries(NAMES.map((name) => [name, [0, 0]]));
  let locked = 0;
  for (let seed = 1; seed <= SESSIONS; seed++) {
    if (ONLY !== null && seed !== ONLY) continue;
    const r = random(seed),
      doc = file(r, seed % 3),
      m = new Model();
    m.replace(structuredClone(doc));
    assert.equal(text(m), JSON.stringify(doc), `seed ${seed}: the file`);
    m.past = [];
    const first = text(m);
    for (let i = 0; i < EDITS; i++) {
      const name = r.pick(NAMES),
        where = `seed ${seed}, edit ${i} (${name})`,
        before = m.serialize(),
        was = JSON.stringify(before),
        [steps, revision] = [m.past.length, m.revision],
        held = lockedIds(m),
        some = Array.from({ length: 1 + r.int(3) }, () => r.pick(m.bricks)).filter(
          (b, k, all) => b && all.indexOf(b) === k,
        );
      if (!some.length && !['add', 'gravity', 'name', 'views', 'open'].includes(name)) continue;
      const answer = DO[name](m, r, some),
        after = m.serialize(),
        now = JSON.stringify(after);
      did[name][answer ? 1 : 0]++;
      if (answer)
        assert.deepEqual([now, m.past.length, m.revision], [was, steps, revision], `${where} refused: ${answer}`);
      if (answer === LOCKED) locked++;
      assert.ok(m.past.length <= steps + 1, `${where}: one undo step`);
      if (now !== was) assert.equal(m.past.length, steps + 1, `${where}: changed without an undo step`);
      // A locked piece is where it was and as it was, unless it fell, a build was opened or it was unlocked by name.
      if (!['open', 'gravity', 'lock', 'one'].includes(name))
        for (const b of before.bricks)
          if (held.has(b.id) && !b.feature) {
            const { assembly, y, ...is } = m.piece(b.id) ?? {},
              { assembly: group, y: high, ...old } = b;
            assert.deepEqual(is, old, `${where}: locked piece ${b.id}`);
            assert.ok(y === high || m.fallen, where);
          }
      if (name !== 'open') {
        const [old, is] = [before, after].map(strange);
        for (const [id, value] of is.pieces) if (old.pieces.has(id)) assert.equal(value, old.pieces.get(id), where);
        assert.equal(is.top, old.top, where);
      }
      // What is saved opens as it is, with gravity as it stands.
      const clean = new Model({ gravity: m.gravity });
      clean.replace(JSON.parse(now));
      assert.equal(text(clean), now, `${where}: opened again`);
      assert.equal(
        partsList(m.bricks).rows.reduce((n, row) => n + row.qty, 0),
        m.bricks.length,
      );
      if (i % 10 === 9) assert.deepEqual(await decodeShare(await encodeShare(after)), after, `${where}: in a link`);
      // The whole way back, and forward again.
      const n = m.past.length;
      assert.equal(m.go(-n) + n, 0, where);
      assert.equal(text(m), first, `${where}: undone to the start`);
      assert.equal(m.go(n), n, where);
      assert.equal(text(m), now, `${where}: redone to the end`);
    }
  }
  if (ONLY !== null) return;
  // The sessions did what they are for.
  for (const [name, [done, refused]] of Object.entries(did))
    assert.ok(done > 100, `${name}: ${done} done, ${refused} refused`);
  assert.ok(locked > 200, `${locked} edits refused for a lock`);
});
