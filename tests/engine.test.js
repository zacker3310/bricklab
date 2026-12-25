// The engine on parts that are no boxes: the pieces with openings, hollows and rails that a later version ships, and a few
// rows made up for one situation, in the studio's own model, graph, solver, steps and checks (support/with-rows.js).
// What two shapes do to each other is held in predicates.test.js; here it is that the engine asks them, and what follows.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ROWS } from './rows-pending.js';
import { dice } from './support/slow-shape.js';
import { withRows } from './support/with-rows.js';

const row = (id, w, d, h, more) => ({ id, name: id, group: 'Bricks', w, d, h, ...more }),
  studio = await withRows([
    ...ROWS,
    // Two cells wide with a socket under the first and none under the second.
    row('half', 2, 1, 1, { bot: [1, 0] }),
    // As high as the opening of the window, and smooth.
    row('strut', 1, 1, 7, { tile: true }),
  ]),
  { model } = studio,
  { COLORS, Model, PARTS, SIDE_CLASH, STUD_CLASH, bounds, columns, contacts, heldSet, holders, overlap, settle } =
    model;
const at = (part, x, y, z = 0, r = 0, id = `${part} ${x} ${y} ${z}`) => {
  return Object.freeze({ id, part, x, y, z, r, color: COLORS[0][1] });
};
const OCCUPIED = 'Space is occupied',
  fits = (b, ...others) => new Model().fits(b, null, others);

// ---- Where a piece fits

test('a piece fits in the opening of another, and nowhere in its plastic', () => {
  const arch = at('a162', 0, 0);
  assert.equal(fits(at('b12', 2, 0), arch), null, 'under the crown');
  assert.equal(fits(at('b12', 1, 0), arch), OCCUPIED, 'half a cell into a pier');
  assert.equal(fits(at('b12', 2, 1), arch), OCCUPIED, 'a plate into the crown');
  assert.equal(fits(at('wp43', 0, 1), at('wf43', 0, 0)), null, 'a pane in its frame');
  assert.equal(fits(at('wp43', 0, 0), at('wf43', 0, 0)), OCCUPIED, 'a pane in the sill');
  assert.equal(fits(at('b11', 1, 1), at('cb22', 0, 0)), OCCUPIED, 'beside the notch of a corner');
  assert.equal(fits(at('b11', 1, 0, 1), at('cb22', 0, 0)), null, 'in the notch of a corner');
  assert.equal(fits(at('b11', 0, 0, 1), at('cb22', 0, 0, 0, 2)), OCCUPIED, 'where the notch was before the turn');
});
test('side studs are free before an opening and press on plastic', () => {
  const frame = at('wf43', 0, 0);
  assert.equal(fits(at('n11a', 1, 1, 1), frame), null, 'a plate up, between sill and lintel');
  assert.equal(fits(at('n11a', 1, 0, 1), frame), SIDE_CLASH, 'at the sill');
  assert.equal(fits(at('n11a', 1, 6, 1), frame), SIDE_CLASH, 'at the lintel');
  assert.equal(fits(frame, at('n11a', 1, 6, 1)), SIDE_CLASH, 'asked of the frame');
});
test('a stud under an underside that has no room for it is refused, and so is a foot the plate cannot hold', () => {
  const words = 'Studs need a matching socket or open space.';
  assert.equal(STUD_CLASH, words);
  assert.equal(fits(at('half', 0, 3), at('b12', 0, 0)), words);
  assert.equal(fits(at('b12', 0, 0), at('half', 0, 3)), words, 'asked of the one beneath');
  assert.equal(fits(at('half', 0, 3), at('b11', 0, 0)), null, 'the stud is in the socket');
  assert.equal(fits(at('half', 0, 1), at('t12', 0, 0)), null, 'a smooth top');
  assert.equal(fits(at('half', 0, 0)), words, 'the plate has a stud under every cell');
  assert.equal(fits(at('kd12', 0, 0)), words, 'no socket at its foot');
  assert.equal(fits(at('kd12', 0, 1)), null);
  // What is said first stays first: the space, then the side studs, then the studs.
  assert.equal(fits(at('half', 0, 0), at('b11', 0, 0)), OCCUPIED);
  assert.equal(fits(at('half', 0, 0), at('n11a', 2, 0)), SIDE_CLASH);
});

// ---- What touches, what grips, what holds

// What a piece touches among others, by id, and how many studs grip where they do.
function said(b, ...others) {
  const { below, above, beside, gripBelow, gripAbove } = contacts(b, columns([b, ...others])),
    ids = (set) => [...set].map((o) => o.id),
    counts = (map) => Object.fromEntries([...map].map(([o, n]) => [o.id, n]));
  return [ids(below), ids(above), ids(beside), counts(gripBelow), counts(gripAbove)];
}
const holds = (b, ...others) => holders(b, columns([b, ...others])).map((o) => o.id);

test('what stands on a sill and reaches the lintel touches the frame both ways, and nothing grips it', () => {
  const frame = at('wf43', 0, 0, 0, 0, 'frame'),
    strut = at('strut', 2, 1, 0, 0, 'strut');
  assert.deepEqual(said(strut, frame), [['frame'], ['frame'], [], {}, {}]);
  assert.deepEqual(said(frame, strut), [['strut'], ['strut'], [], {}, {}]);
  assert.deepEqual(holds(strut, frame), ['frame'], 'the sill carries it');
  const low = at('b11', 2, 1, 0, 0, 'low');
  assert.deepEqual(said(low, frame), [['frame'], [], [], {}, {}], 'short of the lintel');
});
test('a groove grips the rail it stands on, both ways, and rests on anything else', () => {
  const frame = at('wf43', 0, 0, 0, 0, 'frame'),
    pane = at('wp43', 0, 1, 0, 0, 'pane');
  assert.deepEqual(said(pane, frame), [['frame'], ['frame'], [], { frame: 2 }, {}]);
  assert.deepEqual(said(frame, pane), [['pane'], ['pane'], [], {}, { pane: 2 }]);
  assert.deepEqual(holds(frame, pane), ['pane', 'pane'], 'what holds it is named once for each way');
  assert.deepEqual(said(pane, at('t14', 0, 0, 0, 0, 'tile')), [['tile'], [], [], {}, {}]);
});
test('a stud in a hollow carries and does not grip, so nothing hangs from there', () => {
  const slope = at('i12', 0, 3, 0, 0, 'slope'),
    root = at('b11', 0, 0, 0, 0, 'root'),
    tip = at('b11', 0, 0, 1, 0, 'tip');
  assert.deepEqual(said(slope, root, tip), [['root', 'tip'], [], [], { root: 1 }, {}]);
  assert.deepEqual([holds(root, slope), holds(tip, slope)], [['slope'], []]);
  // Up on a wall, the piece under the root hangs from the slope and the one under its tip falls.
  const wall = [0, 3, 6].map((y) => at('b11', 0, y, 0, 0, `wall ${y}`)),
    held = heldSet([...wall, { ...slope, y: 9 }, { ...tip, y: 6 }], columns([...wall, { ...slope, y: 9 }, tip]));
  assert.deepEqual([...held].map((b) => b.id).sort(), ['slope', 'wall 0', 'wall 3', 'wall 6']);
});
test('sockets high up in a part grip the studs that come up into them', () => {
  const bracket = at('kd12', 0, 1, 0, 0, 'bracket'),
    brick = at('b12', 0, 0, 1, 0, 'brick');
  assert.equal(fits(bracket, brick), null);
  assert.deepEqual(said(bracket, brick), [['brick'], [], [], { brick: 2 }, {}]);
  assert.deepEqual(said(brick, bracket), [[], ['bracket'], [], {}, { bracket: 2 }]);
});
test('an open stud grips in a tube and in a pin, one stud each', () => {
  const jumper = at('j22', 0, 0, 0, 0, 'jumper'),
    row = at('j12', 0, 0, 0, 0, 'jumper');
  assert.deepEqual(said(at('b22', 0, 1), jumper)[3], { jumper: 1 });
  assert.deepEqual(said(at('b12', 0, 1), row)[3], { jumper: 1 });
});

// ---- What falls

const down = (...bricks) => Object.fromEntries(settle(bricks).bricks.map((b) => [b.id, b.y]));
test('a piece falls through an opening, and lands on a lintel and not on the sill beneath it', () => {
  const frame = at('wf43', 0, 0, 0, 0, 'frame');
  assert.equal(down(frame, at('b11', 2, 20, 0, 0, 'b')).b, 9);
  assert.equal(down(frame, at('b11', 2, 4, 0, 0, 'b')).b, 1, 'from between the two');
  assert.equal(down(at('a162', 0, 0), at('t12', 2, 1, 0, 0, 'b')).b, 0, 'under an arch');
  assert.equal(down(at('cb22', 0, 0), at('b11', 1, 9, 1, 0, 'b')).b, 0, 'down the notch of a corner');
  assert.deepEqual(down(at('wf43', 0, 5, 0, 0, 'frame'), at('wp43', 0, 6, 0, 0, 'pane')), { frame: 0, pane: 1 });
});

// Builds of every part there is, the 54 and the ones to come, with nothing in one place twice.
const EVERY = PARTS.map((p) => p.id);
function scatter(rng, pieces, first = []) {
  const out = [...first],
    [wide, high] = [6, 24];
  for (let tries = 0; tries < 6 * pieces && out.length < pieces; tries++) {
    const [x, y, z] = [rng.int(wide) - 3, rng.int(high), rng.int(wide) - 3],
      b = at(rng.pick(EVERY), x, y, z, rng.int(4), `p${out.length}`),
      a = bounds(b);
    if (!out.some((o) => overlap(a, bounds(o)))) out.push(b);
  }
  return out;
}
const apart = (bricks) => {
  const all = bricks.map(bounds);
  return all.every((a, i) => all.slice(i + 1).every((o) => !overlap(a, o)));
};
test('random builds of every part: a fall ends, with every piece held and none in another', () => {
  const rng = dice(27),
    seen = { fallen: 0, masked: 0, both: 0, bare: 0 };
  for (let seed = 0; seed < 400; seed++) {
    // A frame in the air with a pane or a strut in it to begin with, now and then: by chance nothing ever stands so.
    const y = rng.int(9),
      filled = [
        at('wf43', -2, y, 0, 0, 'frame'),
        at(rng.pick(['wp43', 'strut']), seed % 8 ? -1 : -2, y + 1, 0, 0, 'in'),
      ],
      first = seed % 4 || !apart(filled) ? [] : filled,
      bricks = scatter(rng, 4 + rng.int(24), first),
      { bricks: now, fallen } = settle(bricks),
      index = columns(now);
    assert.equal(heldSet(now, index).size, now.length, `build ${seed}: held`);
    assert.ok(apart(now), `build ${seed}: one piece in another`);
    assert.equal(settle(now).bricks, now, `build ${seed}: at rest`);
    seen.fallen += fallen;
    for (const b of now) {
      const { below, above, gripBelow, gripAbove } = contacts(b, index);
      for (const [o, n] of gripBelow) assert.ok(n > 0 && below.has(o));
      for (const [o, n] of gripAbove) assert.ok(n > 0 && above.has(o) && contacts(o, index).gripBelow.get(b) === n);
      seen.masked += !bounds(b).s.full;
      seen.both += [...below].some((o) => above.has(o));
      seen.bare += [...above].some((o) => !gripAbove.has(o) && model.studded(b));
      // Nothing under it means it has further to fall, unless something holds it from above or from beside.
      assert.ok(b.y === 0 || below.size || holders(b, index).length, `build ${seed}: ${b.id} in the air`);
    }
  }
  for (const [what, n] of Object.entries(seen)) assert.ok(n > 3, `${what}: ${JSON.stringify(seen)}`);
});
test('random edits of every part with gravity on leave what settling the whole build leaves', () => {
  const rng = dice(270);
  let fell = 0,
    edits = 0;
  for (let seed = 0; seed < 60; seed++) {
    const m = new Model({ gravity: true });
    m.transaction(() => (m.bricks = scatter(rng, 26)));
    for (let step = 0; step < 12 && m.bricks.length > 2; step++) {
      const b = rng.pick(m.bricks),
        list = m.bricks,
        patch = { x: b.x + rng.int(3) - 1, y: Math.max(0, b.y + rng.int(3) - 1), r: rng.int(4) },
        remove = rng.chance(0.6);
      const { supportPasses } = m,
        refused = remove ? m.remove(b.id) : m.update(b.id, patch);
      if (refused) {
        assert.equal(m.bricks, list);
        continue;
      }
      const after = remove ? list.filter((o) => o !== b) : list.map((o) => (o === b ? { ...o, ...patch } : o)),
        spots = (l) => l.map((o) => [o.id, o.x, o.y, o.z, o.r]);
      assert.deepEqual(spots(m.bricks), spots(settle(after).bricks), `build ${seed}, step ${step}`);
      assert.equal(m.supportPasses, supportPasses, 'the whole build was walked');
      fell += m.fallen;
      edits++;
    }
  }
  assert.ok(fell > 60 && edits > 300, `${edits} edits, ${fell} fell`);
});
