import test from 'node:test';
import assert from 'node:assert/strict';
import { Model, COLORS, UNIT, part, anchor } from '../dist/src/model.js';
import { solve } from '../dist/src/snap.js';
const c = COLORS[0][1],
  at = (p, x, y, z, r = 0) => ({ part: p, x, y, z, r, color: c }),
  pt = (x, y, z) => ({ x, y: y * UNIT, z });
const ask = (m, p, r, target, point, o = {}) => solve(m, { part: p, r, color: c, target, point, ...o });
test('a valid anchored spot is kept exactly, so snapping never fights a clear placement', () => {
  const m = new Model();
  m.add(at('b24', 0, 0, 0));
  const s = ask(m, 'b22', 0, m.bricks[0], pt(1, 3.2, 1));
  assert.equal(s.ok, true);
  assert.equal(s.snapped, false);
  const a = anchor(m.bricks[0], pt(1, 3.2, 1), part('b22'), 0);
  assert.deepEqual([s.spot.x, s.spot.y, s.spot.z], [a.x, a.y, a.z]);
  assert.match(s.why, /Locks 4 studs/);
});
test('on an empty plate it explains the plate', () => {
  const s = ask(new Model(), 'b22', 0, null, pt(0, 0, 0));
  assert.equal(s.ok, true);
  assert.match(s.why, /plate/i);
});
test('a plate hit inside an existing piece lifts onto it', () => {
  const m = new Model();
  m.add(at('b24', 0, 0, 0));
  const s = ask(m, 'b22', 0, null, pt(1, 0, 1));
  assert.equal(s.ok, true);
  assert.equal(s.snapped, true);
  assert.equal(s.spot.y, 3);
  assert.match(s.why, /studs/);
});
test('a piece hanging over the plate edge slides back on', () => {
  const s = ask(new Model(), 'b24', 0, null, pt(15.9, 0, 0));
  assert.equal(s.ok, true);
  assert.equal(s.snapped, true);
  assert.equal(s.spot.x, 12);
});
test('side studs against a plain wall find a turn or a spot that fits, not a refusal', () => {
  const m = new Model();
  m.add(at('b11', 0, 0, 0));
  const s = ask(m, 'n11o', 0, m.bricks[0], pt(0.9775, 1.5, 0.5));
  assert.equal(s.ok, true);
  assert.equal(m.valid({ part: 'n11o', color: c, ...s.spot }), null);
});
test('side studs prefer a matching hole over somewhere merely free', () => {
  const m = new Model();
  m.add(at('h11o', 0, 0, 0));
  const s = ask(m, 'n11o', 1, m.bricks[0], pt(0.9775, 1.5, 0.5));
  assert.equal(s.ok, true);
  assert.equal(s.spot.r % 2, 0);
  assert.deepEqual([s.spot.x, s.spot.y, s.spot.z], [1, 0, 0]);
  assert.match(s.why, /side stud/i);
  assert.ok(s.turned);
});
test('with gravity on it refuses to offer a floating spot', () => {
  const m = new Model({ gravity: true });
  m.add(at('b11', 0, 0, 0));
  const s = ask(m, 'b11', 0, null, pt(8, 0, 8), { offset: 6 });
  assert.equal(s.ok, false);
  assert.match(s.why, /holding/);
  assert.equal(s.spot.y, 6);
  const free = new Model();
  assert.equal(ask(free, 'b11', 0, null, pt(8, 0, 8), { offset: 6 }).ok, true);
});
test('a no-op or failed edit does not leave the solver reading replaced pieces', () => {
  const m = new Model({ gravity: true });
  m.add(at('b22', 0, 0, 0));
  const on = () => ask(m, 'b22', 0, m.bricks[0], pt(1, 3.2, 1));
  assert.equal(on().ok, true);
  const b = m.bricks[0];
  assert.equal(m.batch({ update: [{ id: b.id, patch: { x: b.x } }] }, 'Flip'), null);
  assert.equal(on().ok, true, 'after a no-op batch');
  assert.throws(() =>
    m.transaction(() => {
      m.bricks = m.bricks.map((o) => ({ ...o }));
      throw Error('boom');
    }),
  );
  assert.equal(on().ok, true, 'after a rollback');
});
test('whenever the solver says ok, the model agrees: exhaustive sweep', () => {
  for (const gravity of [false, true]) {
    const m = new Model({ gravity });
    m.add(at('b24', -2, 0, -2));
    m.add(at('h11a', 5, 0, 0));
    m.add(at('t22', -8, 0, 4));
    m.add(at('b22', -2, 3, -2));
    for (const p of ['b11', 'b24', 'n11a', 'l12e', 's22', 'p44'])
      for (let r = 0; r < 4; r++)
        for (let x = -16; x < 16; x += 3)
          for (let z = -16; z < 16; z += 3) {
            for (const target of [null, ...m.bricks]) {
              const s = ask(m, p, r, target, pt(x + 0.3, target ? target.y + 1 : 0, z + 0.4));
              if (s.ok) assert.equal(m.valid({ part: p, color: c, ...s.spot }), null, `${p} r${r} ${x},${z}`);
              else assert.ok(s.why);
            }
          }
  }
});
test('the raw override returns the plain anchor even when refused, and says why', () => {
  const m = new Model();
  m.add(at('b24', 0, 0, 0));
  const s = ask(m, 'b22', 0, null, pt(1, 0, 1), { raw: true });
  assert.equal(s.ok, false);
  assert.equal(s.snapped, false);
  assert.deepEqual([s.spot.x, s.spot.y, s.spot.z], [0, 0, 0]);
  assert.match(s.why, /occupied/);
});
test('an explicit height offset is honoured rather than re-solved', () => {
  const m = new Model();
  const s = ask(m, 'b11', 0, null, pt(0, 0, 0), { offset: 6 });
  assert.equal(s.spot.y, 6);
  assert.equal(s.snapped, false);
  assert.match(s.why, /float/i);
});
test('moving a piece ignores the piece itself', () => {
  const m = new Model();
  m.add(at('b24', 0, 0, 0));
  const id = m.bricks[0].id,
    s = ask(m, 'b24', 0, null, pt(2, 0, 1), { ignore: id });
  assert.equal(s.ok, true);
  assert.equal(s.spot.y, 0);
});
test('it stays fast on a full build: under 8 ms of CPU per solve, cached index included', () => {
  const m = new Model();
  for (let i = 0; i < 2000; i++)
    m.bricks.push({
      ...at('b11', (i % 32) - 16, Math.floor(i / 1024) * 3, (Math.floor(i / 32) % 32) - 16),
      id: String(i),
    });
  m.emit();
  const t = process.cpuUsage();
  for (let i = 0; i < 200; i++) ask(m, 'b24', 0, null, pt((i % 30) - 15, 0, (i % 17) - 8));
  const used = process.cpuUsage(t),
    ms = (used.user + used.system) / 1000 / 200;
  console.log('snap solve at 2000 pieces:', ms.toFixed(2), 'ms');
  assert.ok(ms < 8, ms);
});
