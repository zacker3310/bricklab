// The other places a piece in hand could go near the pointer, for Tab to go round: checked against a search of every
// spot there is.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Model, COLORS, PARTS, UNIT, anchor, bounds, columns, part } from '../dist/src/model.js';
import { edgesOf } from '../dist/src/connect.js';
import { solve } from '../dist/src/snap.js';
import { alternatives, distanceOf } from '../dist/src/alternatives.js';
const c = COLORS[0][1],
  at = (p, x, y, z, r = 0) => ({ part: p, x, y, z, r, color: c });

// Which pieces a spot touches, how high and how it is turned: spots alike in these are one place to a person.
const kind = (b, index) =>
  `${b.y}|${b.r}|${edgesOf(b, index)
    .map((e) => e.id)
    .sort()}`;
// Every spot within two studs, at every height and in every turn the piece has use for, judged by the model itself. Half a
// stud off counts where the piece then touches one that stands so itself or has a stud between the cells.
const jumps = (b) => !!b.dx || !!b.dz || !!part(b.part).jump;
function everySpot(m, o) {
  const p = part(o.part),
    base = anchor(o.target ?? null, o.point, p, o.r),
    index = columns(m.bricks.filter((b) => b.id !== o.ignore)),
    best = new Map();
  for (const r of p.sideStuds || p.sideHoles ? [0, 1, 2, 3] : [o.r])
    for (let dx = -2; dx <= 2; dx++)
      for (let dz = -2; dz <= 2; dz++)
        for (const off of [{}, { dx: 10 }, { dz: 10 }, { dx: 10, dz: 10 }])
          for (let y = 0; y <= 96; y++) {
            const b = { ...at(o.part, base.x + dx, y, base.z + dz, r), ...off };
            if (m.valid(b, o.ignore ?? null)) continue;
            const edges = edgesOf(b, index);
            if (y && !edges.length) continue;
            if ((off.dx || off.dz) && !edges.some((e) => jumps(m.piece(e.id)))) continue;
            const key = kind(b, index),
              far = distanceOf(b, o);
            if (!best.has(key) || far < best.get(key)) best.set(key, far);
          }
  return best;
}
const spotOf = (o, a) => ({ part: o.part, color: c, ...a.spot });

test('the first is what the solver says, and the rest are every other place near, nearest first', () => {
  let seed = 11,
    several = 0,
    halves = 0,
    checked = 0;
  const rand = (n) => (seed = (seed * 48271) % 2147483647) % n;
  for (let round = 0; round < 90; round++) {
    const m = new Model({ gravity: round % 3 === 0 }),
      wide = 6;
    for (let i = 0; i < 14; i++) {
      const p = rand(5) ? PARTS[rand(PARTS.length)] : part(rand(2) ? 'j12' : 'j22');
      m.add(at(p.id, rand(wide) - 3, rand(4) * 3, rand(wide) - 3, rand(4)));
    }
    const hand = PARTS[rand(PARTS.length)].id,
      target = rand(2) && m.bricks.length ? m.bricks[rand(m.bricks.length)] : null,
      box = target && bounds(target),
      point = target
        ? { x: box.x + 0.3, y: box.y2 * UNIT, z: box.z + 0.4 }
        : { x: rand(60) / 10 - 3, y: 0, z: rand(60) / 10 - 3 },
      ignore = rand(4) === 0 ? (m.bricks.find((b) => b !== target)?.id ?? null) : null,
      o = { part: hand, r: rand(4), color: c, target, point, ignore },
      first = solve(m, o),
      list = alternatives(m, o, Infinity),
      every = everySpot(m, o),
      index = columns(m.bricks.filter((b) => b.id !== ignore));
    if (first.ok) {
      assert.deepEqual(list[0], first);
      every.delete(kind(spotOf(o, first), index));
    }
    const others = first.ok ? list.slice(1) : list;
    for (const a of others) {
      assert.equal(m.valid(spotOf(o, a), ignore), null);
      assert.ok(a.ok && a.why);
    }
    const far = others.map((a) => distanceOf(spotOf(o, a), o));
    assert.deepEqual(
      far,
      far.toSorted((a, b) => a - b),
    );
    const found = new Map(others.map((a, i) => [kind(spotOf(o, a), index), far[i]]));
    assert.equal(found.size, others.length, 'each place comes once');
    assert.deepEqual([...found].sort(), [...every].sort(), `round ${round}, ${hand}`);
    halves += others.filter((a) => a.spot.dx || a.spot.dz).length;
    checked += others.length;
    if (others.length > 1) several++;
  }
  assert.ok(
    several > 60 && checked > 400 && halves > 100,
    `${several} with a choice, ${checked} places, ${halves} halves`,
  );
});
test('under a bridge there is the plate, the bridge from below and its top', () => {
  const m = new Model();
  m.add(at('b22', -4, 0, 0));
  m.add(at('b22', 2, 0, 0));
  m.add(at('b24', -4, 3, 0));
  m.add(at('b24', 0, 3, 0));
  const target = m.bricks[3],
    list = alternatives(m, { part: 'p22', r: 0, color: c, target, point: { x: 1, y: 6 * UNIT, z: 1 } });
  assert.equal(list[0].spot.y, 6);
  assert.ok(list.some((a) => a.spot.y === 0));
  assert.ok(list.some((a) => a.spot.y === 2));
  assert.match(list.find((a) => a.spot.y === 2).why, /Locks/);
});
test('at most eight, and just the one with Alt or a height typed with the brackets', () => {
  const m = new Model();
  for (let i = 0; i < 30; i++) m.add(at('b11', (i % 6) - 3, (i % 5) * 3, Math.floor(i / 6) - 2));
  const o = { part: 'b12', r: 0, color: c, target: null, point: { x: 0, y: 0, z: 0 } };
  assert.equal(alternatives(m, o).length, 8);
  assert.deepEqual(alternatives(m, { ...o, raw: true }), [solve(m, { ...o, raw: true })]);
  assert.deepEqual(alternatives(m, { ...o, offset: 2 }), [solve(m, { ...o, offset: 2 })]);
});
test('it only looks: the build and what the solver answers stay as they were', () => {
  const m = new Model();
  m.add(at('b24', 0, 0, 0));
  const o = { part: 'b22', r: 0, color: c, target: m.bricks[0], point: { x: 1, y: 3 * UNIT, z: 1 } },
    before = [JSON.stringify(m.serialize()), m.revision, JSON.stringify(solve(m, o))];
  alternatives(m, o);
  assert.deepEqual([JSON.stringify(m.serialize()), m.revision, JSON.stringify(solve(m, o))], before);
});
