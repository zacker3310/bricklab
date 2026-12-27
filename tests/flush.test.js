// Tab finds the spot where a wide piece ends where the walls under it end, and it is the first of the other spots. Where
// a click without Tab puts the piece is what solve() says, as ever.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Model, COLORS, PARTS, UNIT, bounds } from '../dist/src/model.js';
import { solve } from '../dist/src/snap.js';
import { alternatives, places } from '../dist/src/alternatives.js';

const color = COLORS[0][1],
  at = (part, x, y, z, r = 0, more = {}) => ({ part, x, y, z, r, color, ...more });
// A ring of walls 16 by 6 studs and so many bricks high, with its corner at x0, z0.
function house(high, { x0 = -8, z0 = -3, half = {}, open = false } = {}) {
  const m = new Model(),
    list = [];
  // The table takes a piece half a stud off, and the plate does not.
  if (half.dx) m.setPlate(0);
  for (let i = 0; i < high; i++) {
    const y = 3 * i;
    for (const z of open ? [0] : [0, 5]) for (const x of [0, 8]) list.push(at('b18', x0 + x, y, z0 + z, 0, half));
    for (const x of [0, 15]) list.push(at('b14', x0 + x, y, z0 + 1, 1, half));
  }
  assert.equal(m.addMany(list), null);
  return m;
}
const boxOf = (part, r, spot) => {
  const { X, X2, Z, Z2 } = bounds({ part, r, ...spot });
  return [X / 2, X2 / 2, Z / 2, Z2 / 2];
};
// What is asked when the pointer is at a place on the build: the piece whose top or side is there.
function pointed(m, part, r, x, y, z) {
  const target = m.bricks.find((b) => {
    const a = bounds(b);
    return a.y * UNIT <= y && a.y2 * UNIT >= y && a.X / 2 <= x && a.X2 / 2 >= x && a.Z / 2 <= z && a.Z2 / 2 >= z;
  });
  assert.ok(target, `something at ${x} ${y} ${z}`);
  const over = m.bricks.filter((b) => {
    const a = bounds(b);
    return a.y2 * UNIT === y && a.X / 2 <= x && a.X2 / 2 >= x && a.Z / 2 <= z && a.Z2 / 2 >= z;
  })[0];
  return { part, r, color, target: over ?? target, point: { x, y, z } };
}
const inside = ([x, x2, z, z2], x0 = -8, z0 = -3) => x >= x0 && x2 <= x0 + 16 && z >= z0 && z2 <= z0 + 6;
// The first spot that ends where the walls end is the plain one or the one after it.
function flushAt(m, asked, y, name, corner) {
  const list = places(m, asked),
    own = solve(m, asked);
  if (own.ok) assert.deepEqual(list[0], own, `${name}: a click without Tab stays as it was`);
  assert.ok(list.length <= 10, name);
  const spots = list.map((f) => JSON.stringify(f.spot));
  assert.equal(new Set(spots).size, spots.length, `${name}: ${spots}`);
  for (const f of list) assert.equal(m.valid({ part: asked.part, color, ...f.spot }), null);
  const fits = ({ spot }) => spot.y === y && inside(boxOf(asked.part, spot.r, spot), ...(corner ?? [])),
    i = list.findIndex(fits);
  assert.ok(i === 0 || i === (own.ok ? 1 : 0), `${name}: number ${i} of ${JSON.stringify(list.map((f) => f.spot))}`);
  return list[i].spot;
}

test('a 6 x 6 plate on walls 16 x 6 comes to lie with its edges on theirs, wherever on them it is pointed', () => {
  for (const high of [1, 6]) {
    const m = house(high),
      top = 3 * high;
    for (let x = -7.8; x < 8; x += 0.7)
      for (const z of [-2.8, -2.2, 2.2, 2.8]) {
        const spot = flushAt(m, pointed(m, 'p66', 0, x, top * UNIT, z), top, `top ${high} ${x} ${z}`);
        assert.equal(spot.z, -3);
        // No further along the wall than it has to be.
        assert.ok(Math.abs(Math.max(-5, Math.min(5, x)) - (spot.x + 3)) <= 0.51, `${x}: ${spot.x}`);
      }
    // The front of the wall, at any height.
    for (const y of [0.3, 0.9, top * UNIT - 0.2])
      assert.equal(flushAt(m, pointed(m, 'p66', 0, 1.3, y, 3), top, `side ${high} ${y}`).z, -3);
  }
});
test('a slope on a wall of the house keeps within it, on each of the four sides', () => {
  const m = house(1);
  for (const r of [0, 1, 2, 3])
    for (const [x, z] of [
      [0.4, -2.5],
      [0.4, 2.5],
      [-7.5, 0.4],
      [7.5, 0.4],
      [-7.5, -2.5],
      [7.5, 2.5],
    ])
      flushAt(m, pointed(m, 's23', r, x, 3 * UNIT, z), 3, `slope ${r} at ${x} ${z}`);
});
test('the next plate goes beside the one that lies there, and a full roof offers no spot that is taken', () => {
  const m = house(2);
  assert.equal(m.add(at('p66', -8, 6, -3)), null);
  const asked = pointed(m, 'p66', 0, -1.6, 6 * UNIT, 2.6);
  assert.deepEqual([flushAt(m, asked, 6, 'next')].map(({ x, z }) => [x, z])[0], [-2, -3]);
  // On top of the plate it lines up with the plate.
  const over = places(m, { ...asked, target: m.bricks.at(-1), point: { x: -7.4, y: 7 * UNIT, z: -2.6 } });
  assert.deepEqual([over[1].spot.x, over[1].spot.y, over[1].spot.z], [-8, 7, -3]);
});
test('a house with a side open, a house with a corner cut out of it and one half a stud off', () => {
  const open = house(1, { open: true });
  assert.equal(flushAt(open, pointed(open, 's23', 0, 0.4, 3 * UNIT, -2.5), 3, 'open').z, -3);
  const off = house(1, { half: { dx: 10, dz: 10 } }),
    asked = pointed(off, 'p66', 0, 1.2, 3 * UNIT, -2.1),
    [, second] = places(off, asked),
    own = solve(off, asked).spot,
    there = [own, second.spot].find((s) => s.dz === 10 && s.z === -3);
  assert.ok(there, JSON.stringify([own, second.spot]));
  // An L of walls: 8 by 8 without the 4 by 4 at the far corner.
  const m = new Model(),
    walls = [
      at('b18', 0, 0, 0),
      at('b16', 0, 0, 1, 1),
      at('b14', 0, 0, 7),
      at('b13', 3, 0, 4, 1),
      at('b14', 4, 0, 4),
      at('b13', 7, 0, 1, 1),
    ];
  assert.equal(m.addMany(walls), null);
  // The wall at the inner corner runs along z from 4 to 7 and the house lies at its x- side.
  const list = places(m, pointed(m, 's23', 1, 3.5, 3 * UNIT, 5.5)),
    good = list.slice(0, 2).some(({ spot }) => {
      const [x, x2] = boxOf('s23', spot.r, spot);
      return spot.y === 3 && x >= 0 && x2 <= 4;
    });
  assert.ok(good, JSON.stringify(list.map((f) => f.spot)));
});
test('on a wall by itself a piece that is deeper than it lines up with one face and then with the other', () => {
  const m = new Model();
  m.add(at('b18', -4, 0, 0));
  const list = places(m, pointed(m, 's23', 0, 0.4, 3 * UNIT, 0.4)).map((f) => f.spot);
  assert.equal(list[0].z, -1);
  assert.deepEqual(
    list
      .slice(1, 3)
      .map((s) => [s.y, s.z])
      .sort(),
    [
      [3, -2],
      [3, 0],
    ],
  );
  // With another wall to reach, that side comes first.
  m.add(at('b18', -4, 0, 2));
  const [, first] = places(m, pointed(m, 's23', 0, 0.4, 3 * UNIT, 0.2)).map((f) => f.spot);
  assert.deepEqual([first.y, first.z], [3, 0]);
});
test('a piece that lies within what it is on has no other spot put before the nearest, nor one on the plate', () => {
  const m = new Model();
  m.add(at('b24', 0, 0, 0));
  for (const asked of [
    { part: 'b12', r: 0, color, target: m.bricks[0], point: { x: 1.2, y: 3 * UNIT, z: 0.6 } },
    { part: 'b12', r: 0, color, target: null, point: { x: 9, y: 0, z: 9 } },
  ])
    assert.deepEqual(places(m, asked), alternatives(m, asked));
  const asked = { part: 'p66', r: 0, color, target: m.bricks[0], point: { x: 0.2, y: 3 * UNIT, z: 0.2 } };
  assert.deepEqual(places(m, { ...asked, raw: true }), [solve(m, { ...asked, raw: true })]);
  assert.deepEqual(places(m, { ...asked, offset: 1 }), [solve(m, { ...asked, offset: 1 })]);
});
test('it only looks, and with gravity on it finds the same roof', () => {
  const m = house(1);
  m.setGravity(true);
  const before = JSON.stringify(m.serialize());
  assert.equal(flushAt(m, pointed(m, 'p66', 0, 0.3, 3 * UNIT, 2.6), 3, 'gravity').z, -3);
  assert.equal(JSON.stringify(m.serialize()), before);
});
test('in random builds it is the plain spot, at most two flush ones, and then what there was, in its order', () => {
  let seed = 5,
    longer = 0,
    more = 0;
  const rand = (n) => (seed = (seed * 48271) % 2147483647) % n,
    key = ({ spot: { x, y, z, r, dx = 0, dz = 0 } }) => `${x} ${y} ${z} ${r} ${dx} ${dz}`;
  for (let round = 0; round < 400; round++) {
    const m = new Model({ gravity: round % 3 === 0 });
    if (round % 2) m.setPlate(0);
    for (let i = 0; i < 16; i++) {
      const half = m.plate ? {} : { ...(rand(3) || { dx: 10 }), ...(rand(3) || { dz: 10 }) };
      m.add(
        at(
          i ? PARTS[rand(PARTS.length)].id : 'p44',
          rand(9) - 5,
          i && rand(4) * 3,
          rand(9) - 5,
          rand(4),
          i ? half : {},
        ),
      );
    }
    const target = m.bricks[rand(m.bricks.length)],
      a = bounds(target),
      point = { x: a.X / 2 + rand(20 * a.w) / 20, y: a.y2 * UNIT, z: a.Z / 2 + rand(20 * a.d) / 20 },
      asked = { part: PARTS[rand(PARTS.length)].id, r: rand(4), color, target, point },
      own = solve(m, asked),
      old = alternatives(m, asked, Infinity),
      list = places(m, asked, Infinity),
      where = `round ${round}`;
    if (own.ok) assert.deepEqual(list[0], own, where);
    for (const f of list) assert.equal(m.valid({ part: asked.part, color, ...f.spot }), null, where);
    assert.equal(new Set(list.map(key)).size, list.length, where);
    const was = old.map(key),
      from = own.ok ? 1 : 0;
    // Without the ones that were put first it is the old list without them.
    const n = [0, 1, 2].find((n) => {
      const first = list.slice(from, from + n).map(key);
      return JSON.stringify(list.toSpliced(from, n).map(key)) === JSON.stringify(was.filter((k) => !first.includes(k)));
    });
    assert.ok(n !== undefined, `${where}: ${list.map(key)} | ${was}`);
    if (n) more++;
    // None of the eight that Tab went round before is lost for a flush one.
    const short = places(m, asked),
      eight = alternatives(m, asked).map(key);
    assert.deepEqual(
      eight.filter((k) => !short.some((f) => key(f) === k)),
      [],
      where,
    );
    assert.ok(short.length <= eight.length + n, where);
    if (short.length > 8) longer++;
  }
  assert.ok(more > 60, `${more} with a flush one`);
  assert.ok(longer > 10, `${longer} with more than eight`);
});
test('a flush spot that would not be seen comes after every spot that is', () => {
  const m = house(6),
    key = ({ spot }) => JSON.stringify(spot);
  // As under a level cut at two bricks, with the pointer on the front of the wall below it.
  for (const [part, x] of [
    ['p44', 0.2],
    ['p66', 1.3],
  ]) {
    const asked = pointed(m, part, 0, x, 1.1, 3),
      plain = places(m, asked),
      from = solve(m, asked).ok ? 1 : 0;
    assert.equal(plain[from].spot.y, 18, `${part}: the top of the wall is first`);
    const list = places(m, { ...asked, cutAway: (b) => b.y >= 6 });
    assert.deepEqual(list.map(key).sort(), plain.map(key).sort(), `${part}: none is lost`);
    assert.ok(list[from].spot.y < 6, `${part}: ${list.map(key)}`);
    const first = list.findIndex((f) => key(f) === key(plain[from]));
    assert.ok(
      list.slice(first).every((f) => f.spot.y >= 6),
      part,
    );
    // A cut that hides nothing of it changes nothing.
    assert.deepEqual(places(m, { ...asked, cutAway: () => false }), plain);
  }
});
