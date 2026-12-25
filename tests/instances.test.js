import test from 'node:test';
import assert from 'node:assert/strict';
import { InstanceTable } from '../dist/src/instances.js';

const piece = (id, batch = 'a', at = {}) => ({ id, batch, x: 0, y: 0, z: 0, r: 0, color: '#f4c747', ...at });
// One sync, with every write it asked for and what it reported, as plain data.
function sync(table, wanted) {
  const writes = [];
  const changed = table.sync(wanted, (batch, slot, p) => writes.push({ batch, slot, id: p.id }));
  return { writes, changed: Object.fromEntries(changed) };
}
// The piece drawn in each slot of a batch, read back the way picking reads it.
const layout = (table, batch) => Array.from({ length: table.count(batch) }, (_, slot) => table.idAt(batch, slot));
const row = (count, batch = 'a') => Array.from({ length: count }, (_, i) => piece(`${batch}${i}`, batch, { x: i }));

test('after a sync every wanted piece has one slot in its batch, and the slots in use are 0 to count - 1', () => {
  const table = new InstanceTable();
  const { writes, changed } = sync(table, [piece('one'), piece('two', 'b'), piece('three'), piece('four', 'b')]);
  assert.deepEqual(layout(table, 'a'), ['one', 'three']);
  assert.deepEqual(layout(table, 'b'), ['two', 'four']);
  assert.equal(table.idAt('a', 2), undefined);
  assert.equal(table.count('never seen'), 0);
  assert.equal(table.idAt('never seen', 0), undefined);
  assert.deepEqual(writes, [
    { batch: 'a', slot: 0, id: 'one' },
    { batch: 'a', slot: 1, id: 'three' },
    { batch: 'b', slot: 0, id: 'two' },
    { batch: 'b', slot: 1, id: 'four' },
  ]);
  assert.deepEqual(changed.a, {
    count: 2,
    capacity: 64,
    grew: false,
    ranges: [{ start: 0, count: 2 }],
    ids: ['one', 'three'],
  });
  assert.deepEqual(changed.b, {
    count: 2,
    capacity: 64,
    grew: false,
    ranges: [{ start: 0, count: 2 }],
    ids: ['two', 'four'],
  });
});

test('a piece that did not change keeps its slot and is not written, even when it comes as a new object', () => {
  const table = new InstanceTable();
  sync(table, row(5));
  const again = sync(table, row(5));
  assert.deepEqual(again, { writes: [], changed: {} });
  assert.deepEqual(layout(table, 'a'), ['a0', 'a1', 'a2', 'a3', 'a4']);
  // The model changes a piece in place, so the table must not take "the same object" to mean "the same values": a
  // piece it first met as this very object still counts as changed.
  const fresh = new InstanceTable(),
    kept = row(5);
  sync(fresh, kept);
  kept[3].x = 9;
  assert.deepEqual(sync(fresh, kept).writes, [{ batch: 'a', slot: 3, id: 'a3' }]);
});

test('a piece that changed within its batch is written in place: one slot', () => {
  for (const change of [{ x: 7 }, { y: 3 }, { z: -2 }, { r: 1 }, { color: '#ef6454' }]) {
    const table = new InstanceTable();
    sync(table, row(5));
    const wanted = row(5);
    Object.assign(wanted[2], change);
    const { writes, changed } = sync(table, wanted);
    assert.deepEqual(writes, [{ batch: 'a', slot: 2, id: 'a2' }], JSON.stringify(change));
    assert.deepEqual(changed.a.ranges, [{ start: 2, count: 1 }]);
    assert.deepEqual(layout(table, 'a'), ['a0', 'a1', 'a2', 'a3', 'a4']);
  }
});

test('a piece that left gives its slot to the last piece of its batch, so at most one other slot is written', () => {
  // Deleted, or hidden: either way it is no longer wanted.
  let table = new InstanceTable();
  sync(table, row(5));
  let step = sync(
    table,
    row(5).filter((p) => p.id !== 'a1'),
  );
  assert.deepEqual(step.writes, [{ batch: 'a', slot: 1, id: 'a4' }]);
  assert.deepEqual(layout(table, 'a'), ['a0', 'a4', 'a2', 'a3']);
  assert.deepEqual(step.changed.a, {
    count: 4,
    capacity: 64,
    grew: false,
    ranges: [{ start: 1, count: 1 }],
    ids: ['a0', 'a4', 'a2', 'a3'],
  });

  // The last piece of a batch leaves without anything being written.
  step = sync(
    table,
    row(5).filter((p) => p.id !== 'a1' && p.id !== 'a3'),
  );
  assert.deepEqual(step.writes, []);
  assert.deepEqual(step.changed.a, { count: 3, capacity: 64, grew: false, ranges: [], ids: ['a0', 'a4', 'a2'] });

  // Moved to another batch: its old batch closes the gap and its new batch takes it at the end.
  table = new InstanceTable();
  sync(table, [...row(4), ...row(2, 'b')]);
  const moved = [...row(4), ...row(2, 'b')];
  moved[1].batch = 'b';
  step = sync(table, moved);
  assert.deepEqual(step.writes, [
    { batch: 'a', slot: 1, id: 'a3' },
    { batch: 'b', slot: 2, id: 'a1' },
  ]);
  assert.deepEqual(layout(table, 'a'), ['a0', 'a3', 'a2']);
  assert.deepEqual(layout(table, 'b'), ['b0', 'b1', 'a1']);

  // Several leave at once: never more writes than pieces that left, and none at all when the batch empties.
  table = new InstanceTable();
  sync(table, row(10));
  step = sync(
    table,
    row(10).filter((p) => !['a1', 'a4', 'a8', 'a9'].includes(p.id)),
  );
  assert.deepEqual(layout(table, 'a').sort(), ['a0', 'a2', 'a3', 'a5', 'a6', 'a7']);
  assert.ok(step.writes.length <= 4);
  for (const p of ['a0', 'a2', 'a3'])
    assert.equal(table.idAt('a', Number(p[1])), p, 'pieces ahead of the gaps stay put');
  step = sync(table, []);
  assert.deepEqual(step, { writes: [], changed: { a: { count: 0, capacity: 64, grew: false, ranges: [], ids: [] } } });
});

test('a full batch doubles its room and says so, all of it is then written, and room is never given back', () => {
  const table = new InstanceTable({ capacity: 4 });
  assert.equal(table.capacity('a'), 4);
  let step = sync(table, row(4));
  assert.deepEqual([step.changed.a.capacity, step.changed.a.grew], [4, false]);

  // One piece changes in the same sync as the one that overflows: the whole batch is written, each slot once.
  const five = row(5);
  five[1].color = '#2895a6';
  step = sync(table, five);
  assert.deepEqual(step.changed.a, {
    count: 5,
    capacity: 8,
    grew: true,
    ranges: [{ start: 0, count: 5 }],
    ids: ['a0', 'a1', 'a2', 'a3', 'a4'],
  });
  assert.deepEqual(
    step.writes,
    [0, 1, 2, 3, 4].map((slot) => ({ batch: 'a', slot, id: `a${slot}` })),
  );
  assert.equal(table.capacity('a'), 8);

  // Growing is reported once, in the sync it happened.
  step = sync(table, [...five, piece('a5', 'a', { x: 5 })]);
  assert.deepEqual([step.changed.a.capacity, step.changed.a.grew], [8, false]);
  assert.deepEqual(step.writes, [{ batch: 'a', slot: 5, id: 'a5' }]);

  step = sync(table, []);
  assert.equal(step.changed.a.capacity, 8);
  assert.equal(table.capacity('a'), 8);

  // A build that arrives all at once doubles as often as it needs to, and the caller hears the final size.
  const big = new InstanceTable({ capacity: 4 });
  const seen = [];
  const changed = big.sync(row(21), (batch) => seen.push(big.capacity(batch)));
  assert.deepEqual([changed.get('a').capacity, changed.get('a').grew, changed.get('a').count], [32, true, 21]);
  assert.deepEqual(new Set(seen), new Set([32]), 'room is settled before the first write');
  assert.equal(new InstanceTable().capacity('a'), 64);
});

test('ranges cover exactly the written slots, merged where they touch, and become one span past a handful', () => {
  const table = new InstanceTable();
  sync(table, row(40));
  const change = (slots) => {
    const wanted = row(40);
    table.sync(wanted, () => {});
    for (const slot of slots) wanted[slot].y = 5;
    return sync(table, wanted);
  };
  let step = change([7, 1, 3, 2]);
  assert.deepEqual(
    step.writes.map((w) => w.slot),
    [1, 2, 3, 7],
  );
  assert.deepEqual(step.changed.a.ranges, [
    { start: 1, count: 3 },
    { start: 7, count: 1 },
  ]);
  // Eight separate runs are sent as eight.
  step = change([0, 2, 4, 6, 8, 10, 12, 14]);
  assert.deepEqual(
    step.changed.a.ranges,
    [0, 2, 4, 6, 8, 10, 12, 14].map((start) => ({ start, count: 1 })),
  );
  // Nine are sent as one span from the first to the last, which costs fewer calls than it wastes bytes.
  step = change([3, 5, 7, 9, 11, 13, 15, 17, 30]);
  assert.deepEqual(step.changed.a.ranges, [{ start: 3, count: 28 }]);
  assert.deepEqual(
    step.writes.map((w) => w.slot),
    [3, 5, 7, 9, 11, 13, 15, 17, 30],
  );
});

test('a batch that did not change is not in the result', () => {
  const table = new InstanceTable();
  sync(table, [...row(3), ...row(3, 'b'), ...row(3, 'c')]);
  const wanted = [...row(3), ...row(3, 'b'), ...row(3, 'c')];
  wanted[4].r = 2;
  assert.deepEqual(Object.keys(sync(table, wanted).changed), ['b']);
  assert.deepEqual(Object.keys(sync(table, wanted).changed), []);
  assert.deepEqual(Object.keys(sync(table, wanted.slice(0, 8)).changed), ['c']);
});

// A small random number generator with a seed, so a failure can be replayed.
function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const PAINTS = ['#f4c747', '#ef6454', '#2895a6', '#397bd6'];
// A build that changes the way a session changes it: pieces are added, moved, repainted, hidden, shown and deleted, one
// at a time or many at once. `step` makes the next change and returns every piece that should be drawn after it.
function session(seed) {
  const next = random(seed),
    pick = (n) => Math.floor(next() * n),
    pieces = [];
  let made = 0;
  const add = () =>
    pieces.push({
      id: `p${made++}`,
      batch: 'abc'[pick(3)],
      x: pick(32) - 16,
      y: pick(12),
      z: pick(32) - 16,
      r: pick(4),
      color: PAINTS[pick(4)],
      hidden: false,
    });
  const one = () => {
    const kind = pick(10),
      p = pieces[pick(pieces.length)];
    if (kind < 3 || !p) add();
    else if (kind < 5)
      Object.assign(p, [{ x: pick(32) - 16 }, { y: pick(12) }, { z: pick(32) - 16 }, { r: pick(4) }][pick(4)]);
    else if (kind < 6) p.color = PAINTS[pick(4)];
    else if (kind < 8) p.hidden = !p.hidden;
    else if (kind < 9) pieces.splice(pieces.indexOf(p), 1);
    else p.batch = 'abc'[pick(3)];
  };
  return {
    step() {
      const kind = pick(40);
      if (kind === 0) pieces.forEach((p) => (p.hidden = true));
      else if (kind === 1) pieces.forEach((p) => (p.hidden = false));
      else if (kind === 2) pieces.forEach((p) => p.x++);
      else if (kind === 3) pieces.splice(0, pieces.length);
      else if (kind === 4) for (let i = 0; i < 30; i++) add();
      else if (kind !== 5) for (let i = pick(3); i >= 0; i--) one();
      return pieces
        .filter((p) => !p.hidden)
        .map(({ id, batch, x, y, z, r, color }) => ({ id, batch, x, y, z, r, color }));
    },
  };
}
const values = ({ batch, x, y, z, r, color }) => [batch, x, y, z, r, color].join();
// The slot every drawn piece is in, by id.
const slots = (table) => new Map([...'abc'].flatMap((name) => layout(table, name).map((id, slot) => [id, slot])));
// The runs of consecutive slots in a sorted list, as { start, count }.
function runs(slots) {
  const out = [];
  for (const slot of slots) {
    const last = out[out.length - 1];
    if (last && last.start + last.count === slot) last.count++;
    else out.push({ start: slot, count: 1 });
  }
  return out;
}

test('a long random session: every sync leaves the slots holding what is wanted, written no more than needed', () => {
  const table = new InstanceTable({ capacity: 4 }),
    build = session(20261224),
    // What a renderer's buffers would hold: only `write` ever changes them, and growing a batch empties them.
    buffers = { a: [], b: [], c: [] };
  let before = new Map();
  for (let turn = 0; turn < 4000; turn++) {
    const wanted = build.step(),
      slotBefore = slots(table),
      countBefore = { a: table.count('a'), b: table.count('b'), c: table.count('c') },
      capacityBefore = { a: table.capacity('a'), b: table.capacity('b'), c: table.capacity('c') },
      writes = [];
    const changed = table.sync(wanted, (batch, slot, p) => writes.push({ batch, slot, p }));
    const at = `turn ${turn}`;

    for (const name of 'abc') {
      const mine = wanted.filter((p) => p.batch === name),
        report = changed.get(name),
        written = writes.filter((w) => w.batch === name).map((w) => w.slot),
        grew = table.capacity(name) !== capacityBefore[name];
      // Dense, and every wanted piece exactly once.
      assert.equal(table.count(name), mine.length, at);
      assert.deepEqual(layout(table, name).sort(), mine.map((p) => p.id).sort(), at);
      assert.equal(table.idAt(name, mine.length), undefined, at);
      // Room only ever doubles, and only when it has to.
      assert.ok(table.capacity(name) >= mine.length && table.capacity(name) >= capacityBefore[name], at);
      assert.ok(Number.isInteger(Math.log2(table.capacity(name) / 4)), at);
      if (grew) assert.ok(mine.length > capacityBefore[name], at);
      // Each slot is written at most once, in order, and only slots in use.
      assert.deepEqual(
        written,
        [...new Set(written)].sort((x, y) => x - y),
        at,
      );
      assert.ok(
        written.every((slot) => slot < mine.length),
        at,
      );
      if (grew) {
        buffers[name] = [];
        assert.deepEqual(
          written,
          mine.map((_, slot) => slot),
          at,
        );
      }
      // The report is there exactly when something changed, and says what the table says.
      assert.equal(!!report, written.length > 0 || mine.length !== countBefore[name] || grew, at);
      if (report) {
        assert.deepEqual([report.count, report.capacity, report.grew], [mine.length, table.capacity(name), grew], at);
        assert.deepEqual(report.ids, layout(table, name), at);
        const exact = runs(written);
        const span = exact.length ? [{ start: written[0], count: written[written.length - 1] - written[0] + 1 }] : [];
        assert.deepEqual(report.ranges, exact.length > 8 ? span : exact, at);
      }
    }
    for (const { batch, slot, p } of writes) {
      assert.equal(table.idAt(batch, slot), p.id, at);
      assert.equal(
        p,
        wanted.find((w) => w.id === p.id),
        `${at}: the piece handed to write is the caller's own`,
      );
      buffers[batch][slot] = values(p);
    }
    // The buffers now show every wanted piece, in the slot picking will look it up in.
    const slotNow = slots(table);
    for (const p of wanted) assert.equal(buffers[p.batch][slotNow.get(p.id)], values(p), `${at} ${p.id}`);

    // A piece that did not change is not written while it stays in its slot, and only leaves it to close a gap.
    const left = { a: 0, b: 0, c: 0 },
      shifted = { a: 0, b: 0, c: 0 };
    const now = new Map(wanted.map((p) => [p.id, p]));
    for (const [id, old] of before) if (now.get(id)?.batch !== old.batch) left[old.batch]++;
    for (const p of wanted) {
      const old = before.get(p.id);
      if (!old || values(old) !== values(p)) continue;
      const grew = table.capacity(p.batch) !== capacityBefore[p.batch];
      if (slotNow.get(p.id) !== slotBefore.get(p.id)) shifted[p.batch]++;
      else if (!grew)
        assert.ok(!writes.some((w) => w.p.id === p.id), `${at}: ${p.id} was written though nothing changed`);
    }
    for (const name of 'abc') assert.ok(shifted[name] <= left[name], `${at}: more pieces shifted than left ${name}`);
    before = now;
  }
});

test('the same sequence of calls always produces the same layout', () => {
  const play = () => {
    const table = new InstanceTable({ capacity: 4 }),
      build = session(7),
      log = [];
    for (let turn = 0; turn < 500; turn++) {
      const writes = [];
      const changed = table.sync(build.step(), (batch, slot, p) => writes.push([batch, slot, p.id]));
      log.push({ writes, changed: [...changed], a: layout(table, 'a'), b: layout(table, 'b'), c: layout(table, 'c') });
    }
    return log;
  };
  assert.deepEqual(play(), play());
});
