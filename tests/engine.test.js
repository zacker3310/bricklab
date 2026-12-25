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
    // High in one quarter of its cell only.
    row('lip', 1, 1, 3, { tile: true, vol: [1, 1, 1, 7] }),
    // A stud on one cell and another in the middle, which goes into a tube.
    row('both', 2, 2, 1, { top: [1, 0, 0, 0], jump: [[2, 2]] }),
  ]),
  { model, connect, snap, check, steps } = studio,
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

// ---- The graph, the steps and the checks

const edges = (b, ...others) => connect.edgesOf(b, columns([b, ...others]));
test('an edge says which way it goes and how it holds: studs, a tube, a rail, side studs or only weight', () => {
  const jumper = at('j22', 0, 0, 0, 0, 'j'),
    brick = at('b22', 0, 1, 0, 0, 'b');
  assert.deepEqual(edges(brick, jumper), [{ id: 'j', type: 'tube', count: 1, at: [[1, 1, 1]], dir: 'below' }]);
  assert.deepEqual(edges(jumper, brick), [{ id: 'b', type: 'tube', count: 1, at: [[1, 1, 1]], dir: 'above' }]);
  const frame = at('wf43', 0, 0, 0, 0, 'f'),
    kinds = (list) => list.map((e) => `${e.dir} ${e.type} ${e.count}`);
  assert.deepEqual(kinds(edges(at('wp43', 0, 1), frame)), ['below rail 2', 'above rest 4']);
  assert.deepEqual(kinds(edges(at('strut', 2, 1), frame)), ['below rest 1', 'above rest 1']);
  assert.deepEqual(kinds(edges(at('b22', 0, 0), at('b22', 1, 3))), ['above stud 2']);
  assert.deepEqual(kinds(edges(at('n11a', 0, 0), at('h11a', 1, 0))), ['side side 1']);
});
test('a part has a tube among its connectors wherever its shape has one, after the rest of them', () => {
  const tubes = (id) => connect.connectors(model.part(id)).filter((c) => c.type === 'tube');
  assert.deepEqual(
    tubes('b24').map((c) => c.pos),
    [
      [1, 0, 1],
      [2, 0, 1],
      [3, 0, 1],
    ],
  );
  assert.deepEqual([tubes('b14').length, tubes('p66').length, tubes('j12').length], [0, 25, 1]);
  assert.deepEqual(connect.COMPATIBLE.stud, ['antistud', 'tube']);
  const list = connect.connectors(model.part('kd12'));
  assert.deepEqual(
    list.filter((c) => c.type === 'antistud').map((c) => c.pos),
    [
      [0.5, 2, 1.5],
      [1.5, 2, 1.5],
    ],
    'sockets at their own plate',
  );
});
test('random builds of every part: the studs and sockets that meet are the edges of the graph', () => {
  const rng = dice(2700),
    jumper = [at('j22', 0, 0, 0, 0, 'jumper'), at('b22', 0, 1, 0, 0, 'on it')],
    count = { stud: 0, tube: 0, pin: 0, side: 0, rest: 0 };
  for (let build = 0; build < 150; build++) {
    const bricks = settle(scatter(rng, 24, build % 5 ? [] : jumper)).bricks,
      g = connect.graph(bricks),
      world = bricks.map((b) => connect.worldConnectors(b));
    bricks.forEach((a, i) =>
      bricks.forEach((b, j) => {
        if (i === j) return;
        const between = g.get(a.id).filter((e) => e.id === b.id),
          back = g.get(b.id).filter((e) => e.id === a.id);
        for (const type of ['antistud', 'tube']) {
          const there = new Set(world[j].filter((c) => c.type === type).map((c) => c.pos.join())),
            met = world[i].filter((c) => /^(stud|openStud)$/.test(c.type) && there.has(c.pos.join())).length,
            edge = between.find((e) => e.dir === 'above' && e.type === (type === 'tube' ? 'tube' : 'stud'));
          assert.equal(edge?.count || 0, met, `build ${build}: ${a.id} ${a.part} under ${b.id} ${b.part}, ${type}`);
        }
        for (const e of between) {
          count[e.type]++;
          const dir = { below: 'above', above: 'below', side: 'side' }[e.dir],
            other = back.find((o) => o.type === e.type && o.dir === dir);
          assert.deepEqual(other?.at, e.at, 'the same from the other end');
          assert.equal(e.at.length, e.count);
        }
      }),
    );
  }
  for (const [type, n] of Object.entries(count)) assert.ok(n > 0, `${type}: ${JSON.stringify(count)}`);
});
test('steps take every piece once, and a piece under a hollow is not held by it', () => {
  const frame = at('wf43', 0, 0, 0, 0, 'frame'),
    pane = at('wp43', 0, 1, 0, 0, 'pane'),
    ids = (bricks) => steps.buildSteps(bricks).map((s) => s.ids);
  assert.deepEqual(ids([frame, pane]), [['frame'], ['pane']]);
  // The post holds the slope by its root. The brick under its tip has a stud, but that is in a hollow, so nothing holds the
  // brick and it comes last.
  const wall = [0, 3, 6].map((y) => at('b11', 0, y, 0, 0, `w${y}`)),
    loose = [...wall, at('i12', 0, 9, 0, 0, 'slope'), at('b11', 0, 6, 1, 0, 'tip'), at('t11', 0, 12, 0, 0, 'cap')];
  assert.deepEqual(ids(loose), [['w0'], ['w3'], ['w6'], ['slope'], ['cap'], ['tip']]);
  const rng = dice(9);
  for (let build = 0; build < 60; build++) {
    const bricks = scatter(rng, 20),
      all = ids(bricks).flat();
    assert.deepEqual([...all].sort(), bricks.map((b) => b.id).sort());
  }
});
test('the check knows what is beneath a piece by its joins and not by how low it begins', () => {
  // The plate that carries the bracket begins a plate higher than the bracket does.
  const post = [0, 1, 2].map((y) => at('p11', 0, y, 1, 0, `post ${y}`)),
    bracket = at('kd12', 0, 1, 0, 0, 'bracket'),
    load = at('b11', 0, 4, 1, 0, 'load'),
    weak = (bricks) => check.diagnose(bricks).find((f) => f.code === 'weak')?.ids;
  assert.deepEqual(
    edges(bracket, ...post).map((e) => [e.id, e.dir, e.type]),
    [['post 2', 'below', 'stud']],
  );
  assert.ok(weak([...post, bracket, load]).includes('bracket'));
  // One stud in a tube is one stud as well.
  const on = [at('j22', 0, 0, 0, 0, 'j'), at('b22', 0, 1, 0, 0, 'b'), at('b22', 0, 4, 0, 0, 'top')];
  assert.deepEqual(weak(on), ['b']);
});

// ---- Where the solver puts a piece

function solve(bricks, request, gravity = false) {
  const m = new Model({ gravity });
  m.bricks = bricks;
  return snap.solve(m, { r: 0, color: COLORS[0][1], ...request });
}
test('the solver counts a stud in a tube as a grip and says so', () => {
  const jumper = at('j22', 0, 0),
    got = solve([jumper], { part: 'b22', target: jumper, point: { x: 1, y: 0.4, z: 1 } });
  assert.deepEqual(got.spot, { x: 0, y: 1, z: 0, r: 0 });
  assert.equal(got.why, 'Locks 1 stud onto Jumper plate 2 × 2');
  assert.deepEqual(got.marks, [[1, 1, 1]]);
});
test('a piece that is in the way is lifted onto the sill as well as onto the top', () => {
  const got = solve([at('wf43', 0, 0)], { part: 'b11', point: { x: 1.5, y: 0, z: 0.5 } });
  assert.deepEqual([got.ok, got.snapped, got.spot], [true, true, { x: 1, y: 1, z: 0, r: 0 }]);
});
test('a piece is lifted over the highest quarter of the cell that is in its way', () => {
  const got = solve([at('lip', 0, 0)], { part: 'b11', point: { x: 0.5, y: 0, z: 0.5 } });
  assert.deepEqual([got.ok, got.snapped, got.spot], [true, true, { x: 0, y: 3, z: 0, r: 0 }]);
});
test('a piece that is held by a stud in a socket and by one in a tube is held by one piece', () => {
  const low = at('both', 0, 0),
    got = solve([low], { part: 'b22', target: low, point: { x: 1, y: 0.4, z: 1 } });
  assert.deepEqual([got.spot.y, got.why], [1, 'Locks 2 studs onto Brick both']);
});
test('a smooth piece under a lintel is not held by it, however low the frame begins', () => {
  const frame = at('wf43', 0, 0),
    got = solve([frame], { part: 't11', raw: true, offset: 7, point: { x: 1.5, y: 0, z: 0.5 } }, true);
  assert.deepEqual([got.ok, got.why, got.spot.y], [false, model.UNHELD, 7]);
});
test('a pointer that lands inside the box of a part puts the piece in the opening it is in', () => {
  const { UNIT, part } = model,
    frame = at('wf43', 0, 3),
    aim = (target, [x, y, z], [i, j, k], id = 'b11', r = 0) => {
      const far = Math.hypot(i, j, k),
        dir = { x: i / far, y: j / far, z: k / far };
      return snap.anchorIn(target, { x, y: y * UNIT, z }, dir, part(id), r);
    };
  assert.deepEqual(aim(frame, [2.5, 4, 0.5], [0, -1, -1]), { x: 2, y: 4, z: 0 }, 'on the sill');
  assert.deepEqual(aim(frame, [1.5, 11, 0.5], [0, 1, -1]), { x: 1, y: 4, z: 0 }, 'on the soffit of the lintel');
  assert.deepEqual(
    aim(frame, [0.5, 8, 0.5], [-1, 0, -0.2]),
    { x: 1, y: 4, z: 0 },
    'on a post half a stud thick, from inside',
  );
  assert.deepEqual(aim(frame, [2.5, 3.5, 0.5], [0, -1, -0.1]), { x: 2, y: 4, z: 0 }, 'a good way into the sill');
  const { w, d } = part('b14'),
    long = Math.max(w, d);
  assert.deepEqual(
    aim(frame, [2.5, 4, 0.5], [0, -1, -1], 'b14', w > d ? 0 : 1),
    { x: 2.5 - long / 2 + 0.5 - ((2.5 - long / 2 + 0.5) % 1), y: 4, z: 0 },
    'a long piece along the sill',
  );
  assert.deepEqual(aim(frame, [2.5, 4, 0.5], [0, -1, -1], 'b14', w > d ? 1 : 0).x, 2, 'and across it');
  const lip = at('lip', 0, 0);
  assert.equal(aim(lip, [0.52, 3, 0.52], [1, -0.5, 0]).y, 3, 'on top, from over the low part beside it');
  const arch = at('a162', 0, 3);
  assert.deepEqual(aim(arch, [3, 7, 0.5], [0, 1, -0.5]), { x: 3, y: 3, z: 0 }, 'on the soffit of an arch');
  // From outside, and on every box, it is what it was.
  for (const [target, point, dir] of [
    [frame, [2.5, 12, 0.5], [0, -1, -1]],
    [frame, [2.5, 3.5, 1], [0, 0, -1]],
    [frame, [0, 6, 0.5], [1, 0, 0]],
    [frame, [2.5, 12.4, 0.5], [0, -1, 0]],
    [at('b24', 0, 0), [2, 3, 1], [0, -1, 0]],
    [at('b24', 0, 0), [2, 1, 2], [0, 0, -1]],
  ]) {
    const [x, y, z] = point;
    assert.deepEqual(aim(target, point, dir), model.anchor(target, { x, y: y * UNIT, z }, part('b11'), 0));
  }
  // The solver takes the direction when it is given one, and without it goes by the box.
  const point = { x: 2.5, y: 4 * UNIT, z: 0.5 },
    dir = { x: 0, y: -Math.SQRT1_2, z: -Math.SQRT1_2 };
  assert.equal(solve([frame], { part: 'b11', target: frame, point, dir }).spot.y, 4);
  assert.equal(solve([frame], { part: 'b11', target: frame, point }).spot.y, 12);
});

// ---- What asked by the box

test('Tab offers the opening under an arch and the spot on a sill, as well as the top', () => {
  const m = new Model(),
    spots = (bricks, point) => {
      m.bricks = bricks;
      m.revision++;
      const asked = { part: 'b11', r: 0, color: COLORS[0][1], target: bricks[0], point };
      return studio.alternatives.alternatives(m, asked, 40).map((f) => f.spot.y);
    };
  const under = spots([at('a162', 0, 3), at('p66', 0, 0)], { x: 3, y: 3.6, z: 0.5 });
  assert.ok(under.includes(1) && under.includes(9), `${under}`);
  const sill = spots([at('wf43', 0, 0)], { x: 2.5, y: 3.6, z: 0.5 });
  assert.ok(sill.includes(1), `${sill}`);
});
test('the places Tab goes to are looked for from where the ray says, when it is known', () => {
  const frame = at('wf43', 0, 0),
    m = new Model(),
    dir = { x: 0, y: -Math.SQRT1_2, z: -Math.SQRT1_2 },
    asked = { part: 'b11', r: 0, color: COLORS[0][1], target: frame, point: { x: 2.5, y: model.UNIT, z: 0.5 }, dir };
  m.bricks = [frame];
  const { distanceOf, alternatives } = studio.alternatives;
  assert.equal(distanceOf({ part: 'b11', x: 2, y: 1, z: 0, r: 0 }, asked), 0);
  assert.equal(alternatives(m, asked)[0].spot.y, 1);
});
test('a piece on a sill is held by its frame in the order of the steps, though the frame goes on above it', () => {
  const { resolveSteps, unheld } = studio['step-plan'],
    frame = at('wf43', 0, 0, 0, 0, 'frame'),
    strut = at('b11', 2, 1, 0, 0, 'strut'),
    cap = at('b11', 0, 9, 0, 0, 'cap'),
    build = [frame, strut, cap],
    told = (steps) => unheld(resolveSteps(build, { steps: steps.map((ids) => ({ ids })) }), build);
  assert.deepEqual(told([['frame'], ['strut'], ['cap']]).flat(), []);
  assert.deepEqual(told([['strut'], ['frame'], ['cap']])[0], [{ id: 'strut', to: 1 }]);
  // A post in the notch of a corner carries the cap. The corner is as high and beside it, and carries nothing there.
  const notch = [at('cb22', 0, 0, 0, 0, 'corner'), at('b11', 1, 0, 1, 0, 'post'), at('p11', 1, 3, 1, 0, 'cap')];
  assert.deepEqual(
    unheld(resolveSteps(notch, { steps: [{ ids: ['corner'] }, { ids: ['cap'] }, { ids: ['post'] }] }), notch)[1],
    [{ id: 'cap', to: 2 }],
  );
});

// The plastic of a piece in the world, its studs and what is under it, as text that says nothing of its part or its turn.
const facts = (b) => {
  const a = bounds(b),
    { s } = a,
    out = [];
  s.vol.forEach((mask, i) => {
    const [X, Z] = [a.X + (i % (2 * a.w)), a.Z + Math.floor(i / (2 * a.w))];
    if (mask) out.push([X, Z, mask, s.bot[i]].join());
  });
  for (const [kind, list] of Object.entries({ stud: s.studs, tube: s.tubes, rail: s.rails }))
    for (const [X, Z, y] of list) out.push([kind, a.X + X, a.Z + Z, y].join());
  return out.sort();
};
// The same of its mirror image in the plane x = 0 or z = 0, worked out from the piece and not from the image.
const flipped = (b, axis) => {
  const low = (v) => -1 - v,
    point = (v) => 0 - v;
  return facts(b)
    .map((line) => {
      const f = line.split(','),
        named = Number.isNaN(+f[0]),
        at = (named ? 1 : 0) + (axis === 'x' ? 0 : 1);
      f[at] = (named ? point : low)(+f[at]);
      return f.join();
    })
    .sort();
};
test('a mirrored piece is its own mirror image, of another part where that takes one, and twice is back', () => {
  const { mirrored } = studio.cad;
  for (const { id, w, d } of PARTS)
    for (const axis of ['x', 'z'])
      for (let r = 0; r < 4; r++) {
        if (id === 'half' || id === 'lip' || id === 'both') continue; // Made up, with no image in the table.
        const b = at(id, 1, 0, 2, r),
          [{ patch }] = mirrored([b], axis, { plane: 0 }),
          image = { ...b, ...patch },
          [{ patch: back }] = mirrored([image], axis, { plane: 0 }),
          what = `${id} ${w} x ${d} turned ${r} in ${axis}`;
        assert.deepEqual(facts(image), flipped(b, axis), what);
        assert.deepEqual(facts({ ...image, ...back }), facts(b), `${what}, twice`);
        assert.equal({ ...image, ...back }.part, id);
      }
});
test('live symmetry finds the other hand of a wing and gives it the image of an edit', () => {
  const { partnerOf, symmetric } = studio.cad,
    sym = { axis: 'x', at: 0 },
    right = at('wr24', 1, 0, 0, 0, 'right'),
    left = at('wl24', -5, 0, 0, 0, 'left'),
    list = [right, left];
  assert.equal(partnerOf(list, right, sym), left);
  assert.equal(partnerOf(list, left, sym), right);
  assert.equal(partnerOf([right, at('wr24', -5, 0, 0, 0, 'same hand')], right, sym), null);
  const { ops, mirrored: n } = symmetric(list, { update: [{ id: 'right', patch: { x: 3, r: 2 } }] }, sym),
    patch = ops.update.find((u) => u.id === 'left').patch,
    m = new Model();
  assert.equal(n, 1);
  m.bricks = list;
  assert.equal(m.batch(ops), null);
  assert.deepEqual(facts({ ...left, ...patch }), flipped({ ...right, x: 3, r: 2 }, 'x'));
  const add = symmetric([], { add: [{ ...right }] }, sym).ops.add;
  assert.deepEqual(
    add.map((b) => b.part),
    ['wr24', 'wl24'],
  );
});
test('LDraw: a piece in the opening of another is written and comes back where it was', () => {
  // The arch has no row of its own among the library parts here, so it is given the one of a brick as long.
  const rows = studio.ldraw.LDRAW_PARTS,
    build = [at('a162', 0, 0, 0, 0, 'arch'), at('b12', 2, 0, 0, 0, 'under'), at('p12', 2, 3, 0, 0, 'on it')],
    shop = studio.ldraw.workshop();
  assert.ok(rows.length);
  for (const b of build.slice(0, 2)) {
    assert.equal(shop.refusal(b), null, b.id);
    shop.add(b);
  }
  assert.equal(shop.refusal(build[2]), OCCUPIED, 'into the crown');
  assert.equal(shop.refusal(at('b12', 2, 0)), OCCUPIED, 'where the brick is');
  assert.equal(shop.refusal(at('b11', 0, 2)), OCCUPIED, 'in the pier');
  assert.equal(shop.refusal(at('b11', 0, 6)), null, 'on the arch');
});
