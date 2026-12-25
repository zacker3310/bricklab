// What two parts do to each other when each is a shape and not a box: overlap, touch, grip, clash and fall.
//
// Three models answer. dist/src/shape.js is the one on trial. For the 54 parts of the studio it has to say what the
// model and the graph said before they asked it, which is what the copies in tests/oracle-1/ say ("today" below), at
// every place where the two pieces meet or touch. For every
// other shape it is held to tests/support/slow-shape.js, a second model that moves cubes and points about and was
// written first; that one is itself tried on cases worked out by hand. Both answer the situations of the design and
// of its red team, by name.
//
// `npm test` takes a sample. BRICKLAB_FULL=1 takes every pair of the 54 parts at every turn and place, and a hundred
// thousand random pairs, some four minutes of work. BRICKLAB_SHARD=2/16 takes the second of sixteen shares of that; more
// than sixteen are too many, because each has to hold parts with side studs. BRICKLAB_SEED=n draws other random pairs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';
import { PARTS } from '../dist/src/model.js';
import * as model from './oracle-1/model.js';
import { edgesOf } from './oracle-1/connect.js';
import * as shape from '../dist/src/shape.js';
import * as slow from './support/slow-shape.js';

const FULL = process.env.BRICKLAB_FULL === '1',
  SEED = Number(process.env.BRICKLAB_SEED) || 20261225,
  [SHARE, SHARES] = (process.env.BRICKLAB_SHARD || '1/1').split('/').map(Number);
const ROWS = new Map([...PARTS, ...slow.LATER].map((row) => [row.id, row]));
// A part by its id, or a row made up for one situation.
const row = (part) => (typeof part === 'object' ? part : ROWS.get(part) || assert.fail(`no part ${part}`));
const COMPILED = new Map([...ROWS].map(([id, row]) => [id, shape.compile(row, [...ROWS.values()])]));
const compiled = (part) => (typeof part === 'object' ? shape.compile(part) : COMPILED.get(row(part).id));
// Each model with `piece`, which puts a brick of the document into the world as that model has it.
const MODELS = {
  'the slow model': {
    ...slow,
    piece: ({ part, x, y, z, r, dx, dz }) =>
      slow.stand(slow.part(row(part), r), 2 * x + (dx === 10 ? 1 : 0), y, 2 * z + (dz === 10 ? 1 : 0)),
  },
  'dist/src/shape.js': {
    ...shape,
    piece: (b) => shape.placed(b, compiled(b.part)[b.r]),
  },
};
// The questions the studio asks, answered by one model. `off` is the brick's dx and dz.
function studio(m) {
  const at = (part, x, y, z, r = 0, off = {}) => m.piece({ part, x, y, z, r, ...off });
  return {
    ...m,
    at,
    // What the studio will say of a piece put among others (design 3.2): room first, then side studs, then studs.
    fits(b, ...others) {
      if (others.some((o) => m.overlap(b, o))) return 'occupied';
      if (others.some((o) => m.side(b, o) === 'clash')) return 'side studs clash';
      if (m.ground(b) === 'clash' || others.some((o) => m.studClash(b, o) || m.studClash(o, b))) return 'studs clash';
      return 'fits';
    },
    // How two pieces hold each other, one above the other: studs taken either way, or only weight, or no contact.
    meets(a, o) {
      const t = m.touch(a, o),
        n = (t & 1 ? m.grips(o, a) : 0) + (t & 2 ? m.grips(a, o) : 0);
      return !t ? 'apart' : n ? `grips ${n}` : 'rests';
    },
  };
}
const HALF_X = { dx: 10 },
  HALF_Z = { dz: 10 },
  HALF_BOTH = { dx: 10, dz: 10 };
// A situation with answers worked out from the documents, asked of every model there is.
function situation(name, body) {
  test(name, () => {
    for (const [who, m] of Object.entries(MODELS))
      body(studio(m), (got, want, what) => assert.deepEqual(got, want, `${who}: ${what}`));
  });
}

// ---- The slow model, by itself

const cubes = (id, r = 0) => slow.part(row(id), r).cubes;
const points = (list) => list.map(({ x, z, y }) => [x, z, y]);
test('the slow model: a part is the cubes its row says', () => {
  // Three cells of four, four half cells each, three plates high.
  assert.equal(cubes('cb22').length, 3 * 4 * 3);
  // Six and six plates in the pier, four and two in the span cell beside it, and the same mirrored, in both half rows.
  assert.equal(cubes('a142').length, 2 * 2 * (6 + 6 + 4 + 2));
  // A wall of three plates over the half at z-, a floor of one over the half at z+.
  assert.equal(cubes('pn12').length, 4 * 3 + 4 * 1);
  assert.deepEqual(
    cubes('pn12')
      .filter((c) => c.x === 1)
      .map((c) => [c.z, c.y]),
    [
      [0, 0],
      [0, 1],
      [0, 2],
      [1, 0],
    ],
  );
  // Two posts of eighteen plates, half a stud thick, and between them a threshold and a lintel three studs long.
  assert.equal(cubes('df46').length, 2 * 2 * 18 + 2 * 6 * 2);
  assert.equal(cubes('b24').length, 8 * 4 * 3);
});
test('the slow model: what a part has on it, under it and between its sockets', () => {
  const brick = slow.part(row('b13'));
  assert.deepEqual(points(brick.studs), [
    [1, 1, 3],
    [3, 1, 3],
    [5, 1, 3],
  ]);
  // Three sockets in a row one wide, and a pin halfway between each two.
  assert.deepEqual(
    brick.seats.map((s) => [s.kind, s.x, s.z, s.y]),
    [
      ['socket', 1, 1, 0],
      ['pin', 2, 1, 0],
      ['socket', 3, 1, 0],
      ['pin', 4, 1, 0],
      ['socket', 5, 1, 0],
    ],
  );
  const kinds = (id, kind) => points(slow.part(row(id)).seats.filter((s) => s.kind === kind));
  // Two rows of three: two tubes where four sockets meet, and no pins beside them.
  assert.deepEqual(kinds('b23', 'tube'), [
    [2, 2, 0],
    [4, 2, 0],
  ]);
  assert.deepEqual(kinds('b23', 'pin'), []);
  // A corner is two rows one wide, so each arm has its pin and there is no tube.
  assert.deepEqual(kinds('cb22', 'pin'), [
    [1, 2, 0],
    [2, 1, 0],
  ]);
  assert.deepEqual(kinds('cb22', 'tube'), []);
  // The tube the row lists for the wide end of a wing. A part that lists tubes has no pins.
  assert.deepEqual(kinds('wr24', 'tube'), [[6, 2, 0]]);
  assert.deepEqual(kinds('wr24', 'pin'), []);
  // The down bracket has its sockets two plates up, and a pin between them: its wall has no sockets.
  assert.deepEqual(kinds('kd12', 'socket'), [
    [1, 3, 2],
    [3, 3, 2],
  ]);
  assert.deepEqual(kinds('kd12', 'pin'), [[2, 3, 2]]);
  // A window: two studs on the lintel, two rails on the sill beneath them.
  const window = slow.part(row('wf43'));
  assert.deepEqual(points(window.studs), [
    [3, 1, 9],
    [5, 1, 9],
  ]);
  assert.deepEqual(points(window.rails), [
    [3, 1, 1],
    [5, 1, 1],
  ]);
  assert.deepEqual(points(slow.part(row('wp43')).grooves), [
    [3, 1, 0],
    [5, 1, 0],
  ]);
});
test('the slow model: a quarter turn takes x+ to z- and z+ to x+', () => {
  // The notch of a corner brick, the cell with no cubes: from the corner x+ z+ round to x+ z-, x- z-, x- z+.
  const notch = (r) => {
    const full = new Set(cubes('cb22', r).map((c) => `${c.x >> 1},${c.z >> 1}`));
    return ['0,0', '1,0', '0,1', '1,1'].filter((c) => !full.has(c));
  };
  assert.deepEqual([0, 1, 2, 3].map(notch), [['1,1'], ['1,0'], ['0,0'], ['0,1']]);
  // The one stud of a jumper stays in its middle.
  assert.deepEqual(
    [0, 1, 2, 3].map((r) => points(slow.part(row('j12'), r).studs)),
    [[[2, 1, 1]], [[1, 2, 1]], [[2, 1, 1]], [[1, 2, 1]]],
  );
  // The straight row of a wing goes from the z+ side to the x+ side, and the tube at its x+ end to the z- end.
  const wing = slow.part(row('wr24'), 1);
  assert.deepEqual([wing.w, wing.d], [2, 4]);
  assert.deepEqual(points(wing.studs), [
    [3, 1, 1],
    [3, 3, 1],
    [3, 5, 1],
    [3, 7, 1],
  ]);
  assert.deepEqual(points(wing.seats.filter((s) => s.kind === 'tube')), [[2, 2, 0]]);
  // The stud and the hole at the two ends of a link.
  const link = slow.part(row('l12e'), 1);
  assert.deepEqual(link.knobs, [{ x: 1, z: 4, face: 'z+' }]);
  assert.deepEqual(link.bores, [{ x: 1, z: 0, face: 'z-' }]);
});
test('the slow model: a random row is a part it can build, and the same seed makes the same row', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const made = slow.randomRow(slow.dice(seed), 'any');
    assert.deepEqual(slow.randomRow(slow.dice(seed), 'any'), made);
    const p = slow.part(made);
    assert.ok(p.cubes.length, JSON.stringify(made));
    for (const list of [p.studs, p.seats, p.rails, p.grooves])
      for (const q of list) assert.ok([q.x, q.y, q.z].every(Number.isInteger), JSON.stringify(made));
  }
});

// ---- Questions put to two models at once

// What the models said differently, question by question, and how often each was asked. A question that throws has an
// answer too: what it threw.
class Trial {
  constructor(questions) {
    this.questions = questions;
    this.asked = 0;
    this.seen = {};
    this.wrong = Object.fromEntries(Object.keys(questions).map((name) => [name, { count: 0, first: '' }]));
  }
  // Puts every question to both, and returns what the first said to each. `where` tells about the place when they differ.
  ask(where, given) {
    this.asked++;
    const said = {},
      answer = (fn) => {
        try {
          return fn(given);
        } catch (error) {
          return `threw ${error.message}`;
        }
      };
    for (const [name, [first, second]] of Object.entries(this.questions)) {
      const want = answer(first),
        got = answer(second);
      said[name] = want;
      if (Object.is(want, got) || isDeepStrictEqual(want, got)) continue;
      const wrong = this.wrong[name],
        text = (value) => (value === undefined ? 'nothing' : value === Infinity ? 'no end' : JSON.stringify(value));
      if (!wrong.count++) wrong.first = `${where()}\n  should be ${text(want)}\n  but it is ${text(got)}`;
    }
    return said;
  }
  saw(what, really = true) {
    if (really) this.seen[what] = (this.seen[what] || 0) + 1;
  }
}
// A test for each question, over one run that the first of them makes, and one that the run reached what it is for.
function trial(title, run, questions, least) {
  let made;
  const once = () => (made ??= run(new Trial(questions)));
  for (const name of Object.keys(questions))
    test(`${title}: ${name}`, () => {
      const { asked, wrong } = once();
      assert.equal(
        wrong[name].count,
        0,
        `${wrong[name].count} of ${asked} places differ. The first:\n${wrong[name].first}`,
      );
    });
  test(`${title}: the places reach everything there is to ask about`, (t) => {
    const { asked, seen } = once();
    t.diagnostic(`${asked} places: ${JSON.stringify(seen)}`);
    for (const [what, n] of Object.entries(least)) assert.ok(seen[what] >= n, `${what}: ${seen[what] || 0} of ${n}`);
  });
}

// ---- The 54 parts, against the studio as it stands

// Every part at every turn, and the same in classes that today's rules cannot tell apart: one size as turned, one kind
// of top, studs and holes on the same sides.
const TURNED = PARTS.filter((p) => !p.since).flatMap(({ id }) =>
    [0, 1, 2, 3].map((r) => {
      const b = { part: id, r },
        faces = model.sideFaces(b),
        { w, d, h } = model.dims(b),
        kind = [w, d, h, model.studded(b), ...[faces.studs, faces.holes].map((set) => [...set].sort().join())].join(
          ' ',
        );
      return { id, r, w, d, h, kind };
    }),
  ),
  CLASSES = [...new Set(TURNED.map((t) => t.kind))].map((kind) => TURNED.filter((t) => t.kind === kind));
// One piece stands here with room on the plate for the largest part on every side of it and beneath, and the other goes
// round it.
const AT = { x: -4, y: 8, z: -4 };
const brick = (id, t, x, y, z) => ({ id, part: t.id, color: '#ffffff', x: AT.x + x, y: AT.y + y, z: AT.z + z, r: t.r });
const share = (a, b) => a.x < b.x2 && b.x < a.x2 && a.z < b.z2 && b.z < a.z2;
const bare = (edges) => edges.map(({ type, count, at }) => [type, count, at]);
// What the studio makes of piece `b` and piece `c`, which is alone in `index`, and what the shapes `s` and `t` of the two
// make of each other. An edge of today has no direction; whether the shapes name the right one is asked further down.
const TODAY = {
  'whether they overlap': [
    ({ b, c }) => model.overlap(model.bounds(b), model.bounds(c)),
    ({ s, t }) => shape.overlap(s, t),
  ],
  'which stands on which': [
    ({ b, c, index }) => {
      const { below, above } = model.contacts(b, index);
      return (below.has(c) ? 1 : 0) + (above.has(c) ? 2 : 0);
    },
    ({ s, t }) => shape.touch(s, t),
  ],
  'the side they share': [
    ({ b, c }) => model.facing(model.bounds(b), model.bounds(c)),
    ({ s, t }) => shape.facing(s, t),
  ],
  'what side studs do': [({ b, c }) => model.side(b, c), ({ s, t }) => shape.side(s, t)],
  'which holds which': [
    ({ b, c, index }) => [model.holders(b, index).includes(c), model.contacts(b, index).beside.has(c)],
    ({ s, t }) => {
      const on = shape.touch(s, t),
        beside = shape.side(s, t) === 'grip';
      return [!!(on & 1) || (!!(on & 2) && shape.grips(s, t) > 0) || beside, beside];
    },
  ],
  'how many studs hold, and that none is in the way': [
    ({ b, c, index }) => {
      const count = (e) => (e && e.type === 'stud' ? e.count : 0),
        { below, above } = model.contacts(b, index),
        [edge] = edgesOf(b, index);
      return [below.has(c) ? count(edge) : 0, above.has(c) ? count(edge) : 0, false, false];
    },
    ({ s, t }) => [shape.grips(t, s), shape.grips(s, t), shape.studClash(t, s), shape.studClash(s, t)],
  ],
  'the edges between them, with their places': [
    ({ b, index }) => bare(edgesOf(b, index)),
    ({ s, t }) => bare(['below', 'above', 'side'].flatMap((dir) => shape.joins(s, t, dir))),
  ],
  // The line of clearance() in dist/src/model.js. That it is what a piece does is asked of settle() below.
  'how far one falls before it meets the other': [
    ({ b, c }) => {
      const a = model.bounds(b),
        o = model.bounds(c);
      return share(a, o) && o.y2 <= a.y ? a.y - o.y2 : Infinity;
    },
    ({ s, t }) => shape.fall(s, t),
  ],
};
function identity(trial) {
  const rng = slow.dice(SEED),
    { int, pick, chance } = rng,
    kinds = new Set();
  // Asks everything about A at a place around B, which is B's corner and so many studs and plates from it.
  const look = (A, B, c, index, t, [x, y, z]) => {
    const b = brick('a', A, x, y, z),
      s = shape.placed(b, COMPILED.get(A.id)[A.r]);
    const said = trial.ask(() => `${JSON.stringify(b)} at ${JSON.stringify(c)}`, { b, c, index, s, t });
    trial.saw(
      said['whether they overlap'] ? 'overlapping' : ['apart', 'on it', 'under it'][said['which stands on which']],
    );
    trial.saw(`side ${said['what side studs do']}`);
  };
  const middle = (B) => {
    const c = brick('o', B, 0, 0, 0);
    return [c, model.columns([c]), shape.placed(c, COMPILED.get(B.id)[B.r])];
  };
  if (FULL) {
    // Every place where the two meet or touch, and a step past that on every side, where a rule that reaches too far
    // would show.
    TURNED.forEach((B, n) => {
      if (n % SHARES !== SHARE - 1) return;
      const around = middle(B);
      for (const A of TURNED)
        for (let x = -A.w - 1; x <= B.w + 1; x++)
          for (let y = -A.h - 1; y <= B.h + 1; y++)
            for (let z = -A.d - 1; z <= B.d + 1; z++) look(A, B, ...around, [x, y, z]);
    });
    return trial;
  }
  // Every class around every class: anywhere within a step of touching, on or under it, and beside it twice.
  const from = (low, high) => low + int(high - low + 1);
  for (const KB of CLASSES)
    for (const KA of CLASSES) {
      const A = pick(KA),
        B = pick(KB),
        around = middle(B),
        beside = () => (chance(0.7) ? 0 : from(-A.h, B.h));
      kinds.add(`${KA[0].kind}/${KB[0].kind}`);
      look(A, B, ...around, [from(-A.w - 1, B.w + 1), from(-A.h - 1, B.h + 1), from(-A.d - 1, B.d + 1)]);
      look(A, B, ...around, [from(1 - A.w, B.w - 1), pick([-A.h, B.h]), from(1 - A.d, B.d - 1)]);
      look(A, B, ...around, [pick([-A.w, B.w]), beside(), from(1 - A.d, B.d - 1)]);
      look(A, B, ...around, [from(1 - A.w, B.w - 1), beside(), pick([-A.d, B.d])]);
    }
  assert.deepEqual([TURNED.length, CLASSES.length, kinds.size], [216, 93, 93 * 93]);
  return trial;
}
trial('the 54 parts as they are today', identity, TODAY, {
  ...{ overlapping: 200, apart: 200, 'on it': 200, 'under it': 200 },
  ...{ 'side null': 200, 'side grip': 200, 'side clash': 200 },
});
test('the 54 parts as they are today: a piece let go of ends where settle() lets it end', () => {
  const { int, pick, chance } = slow.dice(SEED + 1);
  let landed = 0;
  for (const KB of CLASSES)
    for (const KA of CLASSES) {
      const [A, B] = [pick(KA), pick(KB)],
        // Over it, or now and then flush with one of its walls and so past it.
        edge = chance(0.8) ? 1 : 0,
        x = int(A.w + B.w + 1 - 2 * edge) - A.w + edge,
        z = int(A.d + B.d + 1 - 2 * edge) - A.d + edge,
        o = { ...brick('o', B, 0, 0, 0), y: 0 },
        a = { ...brick('a', A, x, 0, z), y: B.h + int(4) },
        [s, t] = [a, o].map((b) => shape.placed(b, COMPILED.get(b.part)[b.r])),
        end = model.settle([o, a]).bricks.find((b) => b.id === 'a').y;
      assert.equal(a.y - Math.min(a.y, shape.fall(s, t)), end, `${JSON.stringify(a)} over ${JSON.stringify(o)}`);
      if (end) landed++;
    }
  assert.ok(landed > 4000, `only ${landed} came down on the other piece`);
});

// ---- Every other shape, against the slow model

// A question to both models about the first piece of a pair and the second, and a law that holds of every pair.
const both = (ask) => [({ slow: p }) => ask(slow, p.a, p.o), ({ fast: p }) => ask(shape, p.a, p.o)];
const law = (holds) => [() => true, ({ fast: p }) => holds(p.a, p.o, p.put)];
const RANDOM = {
  'whether they overlap': both((m, a, o) => m.overlap(a, o)),
  'which stands on which': both((m, a, o) => m.touch(a, o)),
  'the side they share': both((m, a, o) => m.facing(a, o)),
  'what side studs do': both((m, a, o) => m.side(a, o)),
  'how many studs hold': both((m, a, o) => m.grips(a, o)),
  'whether a stud is in the way': both((m, a, o) => m.studClash(a, o)),
  'how far one falls before it meets the other': both((m, a, o) => m.fall(a, o)),
  'what the plate makes of a piece': both((m, a) => m.ground(a)),
  'the joins below': both((m, a, o) => m.joins(a, o, 'below')),
  'the joins above': both((m, a, o) => m.joins(a, o, 'above')),
  'the joins at the side': both((m, a, o) => m.joins(a, o, 'side')),
  'law: each piece says of the other what the other says of it': law((a, o) => {
    const there = shape.touch(o, a),
      above = shape.joins(o, a, 'above').map((e) => ({ ...e, dir: 'below' }));
    return (
      shape.overlap(a, o) === shape.overlap(o, a) &&
      shape.touch(a, o) === [0, 2, 1, 3][there] &&
      shape.side(a, o) === shape.side(o, a) &&
      isDeepStrictEqual(shape.joins(a, o, 'side'), shape.joins(o, a, 'side')) &&
      isDeepStrictEqual(shape.joins(a, o, 'below'), above)
    );
  }),
  'law: a piece has nowhere to fall just when it stands on the other': law(
    (a, o) => (shape.fall(a, o) === 0) === !!(shape.touch(a, o) & 1),
  ),
  'law: what is held touches, and the joins count what holds': law((a, o) => {
    const held = shape.grips(o, a),
      list = shape.joins(a, o, 'below'),
      counted = list.reduce((n, e) => n + (e.type === 'rest' ? 0 : e.count), 0);
    return (
      held === counted && (!held || !!(shape.touch(a, o) & 1)) && list.every((e) => e.count && e.count === e.at.length)
    );
  }),
  'law: a piece that has fallen stands on the other, and went through nothing on its way': law((a, o, put) => {
    const room = shape.fall(a, o);
    if (shape.overlap(a, o) || room === Infinity) return true;
    for (let down = 1; down <= room; down++) if (shape.overlap(put({ down }).a, o)) return false;
    return !!(shape.touch(put({ down: room }).a, o) & 1);
  }),
  'law: a pair is the same elsewhere on the plate, higher up, and turned as a whole': law((a, o, put) => {
    const said = (p) =>
        ['overlap', 'touch', 'grips', 'studClash', 'side', 'fall'].map((question) => shape[question](p.a, p.o)),
      here = said({ a, o });
    return [{ along: 7, up: 3 }, { turn: 1 }, { turn: 2 }, { turn: 3 }].every((change) =>
      isDeepStrictEqual(said(put(change)), here),
    );
  }),
};
const document = ({ X, y, Z }) => ({ x: Math.floor(X / 2), dx: X & 1 && 10, y, z: Math.floor(Z / 2), dz: Z & 1 && 10 });
// Two pieces, each a part with its `slow` and `fast` turns, the turn `r` it has and the `spot` of its corner, in both
// models. `put` gives the pair again: moved, turned as a whole, or with the first piece some plates lower.
function pair(first, second) {
  const stood = ({ slow: turns, r, spot }) => slow.stand(turns[r], spot.X, spot.y, spot.Z);
  const put = ({ along = 0, up = 0, down = 0, turn = 0 } = {}) => {
    const place = ({ slow: turns, fast, r, spot }, lower) => {
      let { X, Z } = spot,
        [W, D] = [2 * turns[r].w, 2 * turns[r].d];
      for (let i = 0; i < turn; i++) [X, Z, W, D] = [Z, -X - W, D, W];
      const at = { X: X + 2 * along, y: spot.y + up - lower, Z: Z - 2 * along };
      return shape.placed(document(at), fast[(r + turn) % 4]);
    };
    return { a: place(first, down), o: place(second, 0) };
  };
  return { slow: { a: stood(first), o: stood(second) }, fast: { ...put(), put } };
}
// Anywhere at which the boxes of two pieces share some of their plans, and most of the time some of their heights.
const near = ({ int }, p, q) => {
  const from = (low, high) => low + int(high - low + 1);
  return { X: from(1 - 2 * p.w, 2 * q.w - 1), y: from(-p.h - 1, q.h + 1), Z: from(1 - 2 * p.d, 2 * q.d - 1) };
};
// Where the first of two pieces goes, from the corner of the second: with something of one level with something of the
// other, with a stud or a rail of one at a place of the other that is made for it, some way above it, side by side, or
// anywhere at all inside its box.
function meeting(rng, first, second) {
  const { int, pick, chance } = rng,
    [p, q] = [first.slow[first.r], second.slow[second.r]],
    spot = near(rng, p, q),
    heights = (piece, key) =>
      Array.from({ length: 31 }, (_, y) => y).filter((y) => piece.fast[piece.r][key].some((mask) => (mask >> y) & 1)),
    way = int(10);
  if (chance(0.5)) [spot.X, spot.Z] = [spot.X - (spot.X & 1), spot.Z - (spot.Z & 1)];
  if (way < 3) {
    const gaps = (tops, feet) => heights(second, tops).flatMap((y) => heights(first, feet).map((own) => y - own)),
      on = gaps('ends', 'starts'),
      under = gaps('starts', 'ends'),
      // Where the first stands on something of the second and right under something else of it.
      between = on.filter((y) => under.includes(y));
    spot.y = pick(between.length && chance(0.5) ? between : chance(0.5) ? on : under);
    // Now and then a height from there at which a mask of thirty-two bits comes round to the same place again.
    if (chance(0.1)) spot.y += pick([-64, -32, 32, 64]);
  } else if (way < 7) {
    const up = chance(0.5),
      [low, high] = up ? [q, p] : [p, q],
      seats = (kind) => high.seats.filter((seat) => seat.kind === kind),
      made = [
        [low.studs, seats('socket')],
        [low.studs, seats('tube')],
        [low.studs.filter((stud) => stud.open), seats('pin')],
        [low.rails, high.grooves],
      ].filter(([studs, places]) => studs.length && places.length);
    if (made.length) {
      const [stud, place] = pick(made).map(pick),
        gap = (axis) => (up ? stud[axis] - place[axis] : place[axis] - stud[axis]);
      return { X: gap('x'), y: gap('y'), Z: gap('z') };
    }
  } else if (way === 7) spot.y = q.h + int(6);
  else if (way === 8) {
    if (chance(0.6)) spot.y = 0;
    if (chance(0.5)) spot.X = pick([-2 * p.w, 2 * q.w]);
    else spot.Z = pick([-2 * p.d, 2 * q.d]);
  } else spot.y = 1 - p.h + int(p.h + q.h - 1);
  return spot;
}
// A piece with side studs and one with holes to match, and where the first goes from the corner of the second to have a
// stud of it in a hole, which pieces taken at random hardly ever do. One time in five it is half a stud beside the hole.
function slotted({ int, pick, chance }, pieces) {
  const first = { ...pick(pieces.filter(({ row }) => row.sideStuds?.length)), r: int(4) },
    knob = pick(first.slow[first.r].knobs),
    faces = (bore) => bore.face[0] === knob.face[0] && bore.face !== knob.face,
    fitting = pieces
      .filter(({ row }) => row.h === first.row.h && row.sideHoles?.length)
      .flatMap((piece) => [0, 1, 2, 3].map((r) => ({ ...piece, r })))
      .filter((piece) => piece.slow[piece.r].bores.some(faces)),
    second = pick(fitting);
  if (!second) return null;
  const bore = pick(second.slow[second.r].bores.filter(faces)),
    beside = chance(0.2) ? pick([-1, 1]) : 0,
    along = knob.face[0] === 'x' ? { X: 0, Z: beside } : { X: beside, Z: 0 };
  return [first, second, { X: bore.x - knob.x + along.X, y: 0, Z: bore.z - knob.z + along.Z }];
}
// A piece with side studs, and one that is open somewhere, with the first inside the box of the second where there is room.
function nested(rng, pieces) {
  const { int, pick } = rng,
    first = { ...pick(pieces.filter(({ row }) => row.sideStuds?.length)), r: int(4) },
    second = { ...pick(pieces.filter(({ fast: [s] }) => !s.full)), r: int(4) },
    [p, q] = [first.slow[first.r], second.slow[second.r]],
    there = slow.stand(q, 0, 0, 0);
  for (let tries = 0; tries < 30; tries++) {
    const spot = near(rng, p, q);
    if (spot.y > -p.h && spot.y < q.h && !slow.overlap(slow.stand(p, spot.X, spot.y, spot.Z), there))
      return [first, second, spot];
  }
  return null;
}
// Two open pieces of which each stands on the other, as two hooks do. Taken at random there are too few of them to count on.
function hooked(rng, pieces) {
  const open = pieces.filter(({ fast: [s] }) => !s.full);
  for (let tries = 0; tries < 400; tries++) {
    const [first, second] = [0, 1].map(() => ({ ...rng.pick(open), r: rng.int(4) })),
      [p, q] = [first.slow[first.r], second.slow[second.r]],
      spot = near(rng, p, q);
    if (slow.touch(slow.stand(p, spot.X, spot.y, spot.Z), slow.stand(q, 0, 0, 0)) === 3) return [first, second, spot];
  }
  return null;
}
function random(trial) {
  const pairs = FULL ? Math.ceil(100000 / SHARES) : 3000,
    seed = SEED + 1000003 * SHARE,
    rng = slow.dice(seed),
    { int, pick, chance } = rng,
    member = (row) => ({ row, slow: [0, 1, 2, 3].map((r) => slow.part(row, r)), fast: shape.compile(row) }),
    // Random rows for two pieces of every three, and for the others the parts of the studio and of this slice.
    known = [...ROWS.values()].map(member),
    made = Array.from({ length: Math.min(2000, Math.ceil(pairs / 6)) }, (_, i) =>
      member(slow.randomRow(rng, `random-${i}`)),
    ),
    anyone = () => ({ ...pick(chance(0.67) ? made : known), r: int(4) }),
    one = (having) => ({ ...pick([...made, ...known].filter(({ slow: [p] }) => having(p))), r: int(4) }),
    // Of every twenty pairs, five that are seldom drawn: side studs and holes, a rail and a groove, an open stud and a
    // pin, side studs inside the box of something else. And of every hundred, one of two pieces that stand on each other.
    rare = (n) =>
      n % 10 === 0
        ? slotted(rng, [...made, ...known])
        : n % 20 === 1
          ? [one((p) => p.rails.length), one((p) => p.grooves.length)]
          : n % 20 === 2
            ? [one((p) => p.studs.some((s) => s.open)), one((p) => p.seats.some((s) => s.kind === 'pin'))]
            : n % 20 === 3
              ? nested(rng, [...made, ...known])
              : n % 100 === 4
                ? hooked(rng, [...made, ...known])
                : null;
  for (let n = 0; n < pairs; n++) {
    const [first, second, step] = rare(n) || [anyone(), anyone()];
    // The second stands on the plate half of the time, and half a stud off a whole place now and then.
    second.spot = { X: int(14) - 6, y: chance(0.5) ? 0 : int(5), Z: int(14) - 6 };
    if (chance(0.6)) [second.spot.X, second.spot.Z] = [2 * (second.spot.X >> 1), 2 * (second.spot.Z >> 1)];
    const { X, y, Z } = step || meeting(rng, first, second);
    first.spot = { X: second.spot.X + X, y: second.spot.y + y, Z: second.spot.Z + Z };
    const there = pair(first, second),
      tell = ({ row, r, spot }) => `\n  ${JSON.stringify({ ...document(spot), r, row })}`,
      { a, o } = there.slow;
    trial.ask(() => `seed ${seed}, pair ${n}${tell(first)}${tell(second)}`, there);
    trial.ask(() => `seed ${seed}, pair ${n} the other way round${tell(second)}${tell(first)}`, pair(second, first));

    const touch = slow.touch(a, o),
      apart = [(a.X ^ o.X) & 1, (a.Z ^ o.Z) & 1],
      boxes = a.X < o.X2 && o.X < a.X2 && a.Z < o.Z2 && o.Z < a.Z2 && a.y < o.y2 && o.y < a.y2,
      side = slow.side(a, o);
    trial.saw('overlapping', slow.overlap(a, o));
    trial.saw('boxes that meet where no plastic does', boxes && !slow.overlap(a, o));
    trial.saw('one on the other', touch === 1 || touch === 2);
    trial.saw('each on the other', touch === 3);
    for (const dir of ['below', 'above', 'side']) {
      const list = slow.joins(a, o, dir);
      for (const { type } of list) trial.saw(`${type} joins`);
      trial.saw('two kinds of join in one direction', list.length > 1);
    }
    trial.saw('studs in the way', slow.studClash(o, a));
    trial.saw('studs in the way beside others that hold', slow.studClash(o, a) && slow.grips(o, a) > 0);
    trial.saw('side clashes', side === 'clash');
    trial.saw('side clashes inside the box of the other', side === 'clash' && boxes);
    for (const axis of ['x', 'z']) {
      const step = axis === 'x' ? apart[1] : apart[0],
        level = a.y === o.y && a.h === o.h && slow.facing(a, o)?.[0] === axis;
      trial.saw(`side studs half a step beside holes along ${axis}`, side === 'clash' && level && !!step);
    }
    trial.saw('over one another and more than thirty plates apart', touch === 0 && Math.abs(a.y - o.y) > 30);
    trial.saw('falls onto the other', slow.fall(a, o) > 0 && slow.fall(a, o) < Infinity);
    trial.saw('falls past the other', boxes && slow.fall(a, o) === Infinity);
    trial.saw(`the plate says ${slow.ground(o)}`);
    trial.saw(`half a stud apart ${['no way', 'one way', 'both ways'][apart[0] + apart[1]]}`);
  }
  return trial;
}
trial('random shapes', random, RANDOM, {
  ...{
    overlapping: 300,
    'boxes that meet where no plastic does': 60,
    'one on the other': 300,
    'each on the other': 10,
  },
  ...{ 'stud joins': 100, 'tube joins': 40, 'pin joins': 10, 'rail joins': 20, 'rest joins': 100, 'side joins': 100 },
  ...{ 'two kinds of join in one direction': 5 },
  ...{ 'studs in the way': 100, 'studs in the way beside others that hold': 20 },
  ...{ 'side clashes': 30, 'side clashes inside the box of the other': 10 },
  ...{ 'side studs half a step beside holes along x': 10, 'side studs half a step beside holes along z': 10 },
  ...{ 'over one another and more than thirty plates apart': 30 },
  ...{ 'falls onto the other': 200, 'falls past the other': 20 },
  ...{ 'the plate says grip': 100, 'the plate says clash': 100, 'the plate says null': 100 },
  ...{ 'half a stud apart no way': 500, 'half a stud apart one way': 200, 'half a stud apart both ways': 100 },
});

// ---- Where things meet, and how far a piece falls

situation('two bricks grip by every stud they share, at the places of the studs', ({ at, meets, joins }, is) => {
  const low = at('b24', 0, 0, 0),
    up = at('b22', 3, 3, 1);
  is(meets(up, low), 'grips 1', 'one cell shared');
  is(joins(up, low, 'below'), [{ type: 'stud', count: 1, at: [[3.5, 3, 1.5]], dir: 'below' }], 'seen from above');
  is(joins(low, up, 'above'), [{ type: 'stud', count: 1, at: [[3.5, 3, 1.5]], dir: 'above' }], 'seen from below');
  is([joins(up, low, 'above'), joins(low, up, 'below'), joins(up, low, 'side')], [[], [], []], 'the other directions');
  is(meets(at('b22', 1, 3, 0), low), 'grips 4', 'four cells shared');
  is(meets(at('b22', 1, 4, 0), low), 'apart', 'a plate too high');
  is(meets(at('b22', 4, 3, 0), low), 'apart', 'past the end');
});
situation('pieces that only rest are listed by the cells that carry them', ({ at, joins }, is) => {
  const tile = at('t24', 0, 0, 0),
    rests = (list) => [{ type: 'rest', count: list.length, at: list, dir: 'below' }];
  is(joins(at('b22', -1, 1, 1), tile, 'below'), rests([[0.5, 1, 1.5]]), 'one cell at a corner');
  const half = at('b11', 0, 1, 0, 0, HALF_X);
  is(
    joins(half, tile, 'below'),
    rests([
      [0.75, 1, 0.5],
      [1.25, 1, 0.5],
    ]),
    'half a stud off it lies on two cells, and the middle of each half is named',
  );
  is(
    joins(tile, half, 'above').map((e) => e.at),
    joins(half, tile, 'below').map((e) => e.at),
    'both name the same places',
  );
});
situation('a piece falls to the highest thing beneath it, through what is open', ({ at, fall }, is) => {
  const window = at('wf43', 0, 0, 0);
  is(fall(at('t12', 1, 12, 0), window), 3, 'onto the lintel');
  is(fall(at('t12', 1, 9, 0), window), 0, 'it lies on the lintel already');
  is(fall(at('t12', 1, 5, 0), window), 4, 'inside the opening onto the sill');
  is(fall(at('t12', 4, 5, 0), window), Infinity, 'beside the frame');
  is(fall(at('t12', 2, 2, 0), at('a162', 0, 0, 0)), Infinity, 'under the crown of an arch, past nothing');
  is(fall(at('t12', 0, 9, 0), at('a162', 0, 0, 0)), 3, 'onto its pier');
  // The bracket's raised plate is two plates above its foot, and the foot hangs beside the brick.
  is(fall(at('kd12', 0, 5, 0), at('b12', 0, 0, 1)), 4, 'a raised underside onto a brick');
  is(fall(at('b12', 0, 0, 1), at('kd12', 0, 5, 0)), Infinity, 'the brick beneath it is not held up by it');
  is(fall(at('b11', 0, 7, 0, 0, HALF_X), at('b11', 1, 0, 0)), 4, 'half over it is over it');
  is(fall(at('b11', 0, 7, 0, 0, HALF_X), at('b11', 2, 0, 0)), Infinity, 'beside it');
});

// ---- The worked examples of the design (section 1.5), as the rulings corrected them

situation('design 1.5: a wedge plate on a brick', ({ at, fits, meets }, is) => {
  const base = at('b24', 0, 0, 0),
    wing = at('wr24', 0, 3, 0);
  is([fits(wing, base), meets(wing, base)], ['fits', 'grips 4'], 'held by the studs of its straight row');
  is([fits(at('b11', 1, 4, 0), base, wing), meets(at('b11', 1, 4, 0), wing)], ['fits', 'rests'], 'on a cut cell');
  is(meets(at('b11', 1, 4, 1), wing), 'grips 1', 'on the straight row');
  is(fits(at('wr23', 4, 0, 4)), 'fits', 'its hollow cells pass over the studs of the plate');
});
situation('design 1.5: a cut corner and a corner brick', ({ at, fits, meets }, is) => {
  const cut = at('wc44', 0, 0, 0),
    corner = at('cb22', 8, 0, 0);
  is(fits(at('b11', 3, 0, 3), cut), 'fits', 'a brick in an empty cell of the cut');
  is(fits(at('b11', 3, 0, 1), cut), 'occupied', 'a brick in a cell the cut runs through');
  is(fits(at('b11', 9, 0, 1), corner), 'fits', 'a brick in the notch');
  is(meets(at('b22', 8, 3, 0), corner), 'grips 3', 'a 2 x 2 on the corner');
});
situation('design 1.5: arches', ({ at, fits, meets }, is) => {
  const four = at('b14', 0, 0, 0),
    a14 = at('a14', 0, 3, 0),
    six = at('b16', 0, 0, 4),
    a16 = at('a16', 0, 3, 4);
  is([fits(a14, four), meets(a14, four)], ['fits', 'grips 2'], 'a 1 x 4 arch on a 1 x 4 brick');
  is(fits(at('t12', 1, 3, 0), four, a14), 'occupied', 'a 1 x 2 tile under it');
  is([fits(a16, six), meets(a16, six)], ['fits', 'grips 2'], 'a 1 x 6 arch on a 1 x 6 brick');
  is(fits(at('t12', 2, 3, 4), six, a16), 'fits', 'a tile under its crown');
  is(fits(at('p12', 2, 3, 4), six, a16), 'fits', 'a studded plate under its crown');
  is(meets(a16, at('p12', 2, 3, 4)), 'rests', 'which the arch only rests on');
  is(fits(at('p14', 1, 3, 4), six, a16), 'occupied', 'a 1 x 4 plate under it');
  is(fits(at('p12', 2, 4, 4), six, a16), 'occupied', 'a second plate under its crown');
  const a142 = at('a142', 0, 0, 8),
    a162 = at('a162', 0, 0, 12);
  is(
    [0, 1].map((y) => fits(at('p12', 1, y, 8), a142)),
    ['fits', 'fits'],
    'two plates under a 1 x 4 x 2 arch',
  );
  is(fits(at('b12', 1, 0, 8), a142), 'occupied', 'a brick of two under it');
  is(fits(at('b12', 2, 0, 12), a162), 'fits', 'a brick under the crown of a 1 x 6 x 2 arch');
  is(fits(at('b14', 1, 0, 12), a162), 'occupied', 'a longer one');
  is(fits(at('p12', 2, 3, 12), a162), 'occupied', 'a plate above the brick');
  is(
    ['a14', 'a16', 'a142', 'a162'].map((id) => fits(at(id, -10, 0, -10))),
    ['fits', 'fits', 'fits', 'fits'],
    'every arch stands on the plate',
  );
});
situation('design 1.5: inverted slopes', ({ at, fits, meets }, is) => {
  const two = at('b12', 0, 0, 0, 1),
    low = at('i12', 0, 3, 0),
    long = at('i13', 4, 3, 0);
  is([fits(low, two), meets(low, two)], ['fits', 'grips 1'], 'over two studs, held by the one at its root');
  is(fits(at('t11', 4, 3, 2), long), 'fits', 'a tile under the far cell of a 1 x 3');
  is(fits(at('p11', 4, 3, 2), long), 'fits', 'a studded plate there');
  is(fits(at('t11', 4, 3, 1), long), 'occupied', 'a tile under its middle cell');
  is(fits(at('p11', 4, 4, 2), long), 'occupied', 'a second plate under the far cell');
});
situation('design 1.5: window, door and panels', ({ at, fits, meets }, is) => {
  const window = at('wf43', 0, 0, 0),
    pile = [at('b12', 1, 1, 0), at('b12', 1, 4, 0)];
  is([fits(pile[0], window), meets(pile[0], window)], ['fits', 'rests'], 'a brick on the sill');
  is(fits(at('b11', 0, 1, 0), window), 'occupied', 'a brick in a post');
  is(fits(at('p12', 1, 7, 0), window, ...pile), 'studs clash', 'a studded plate up against the lintel');
  is(fits(at('t12', 1, 7, 0), window, ...pile), 'fits', 'a tile up against it');
  is(meets(at('b14', 0, 9, 0), window), 'grips 2', 'a brick on top is held by the two middle studs');
  const door = at('df46', 0, 0, 4),
    raised = at('df46', 0, 1, 8),
    under = at('p14', 0, 0, 8);
  is(fits(door), 'fits', 'a door frame on the plate');
  is([fits(raised, under), meets(raised, under)], ['fits', 'grips 4'], 'a door frame on four studs');
  is([fits(at('b12', 1, 1, 4), door), meets(at('b12', 1, 1, 4), door)], ['fits', 'rests'], 'a brick on the threshold');
  is(
    [16, 17].map((y) => fits(at('t12', 1, y, 4), door)),
    ['fits', 'occupied'],
    'a tile at the top of the doorway',
  );
  is(meets(at('b12', 0, 3, 12), at('pn12', 0, 0, 12)), 'rests', 'a brick on a low panel');
  is(meets(at('b12', 0, 6, 12), at('pn122', 0, 0, 12)), 'grips 2', 'a brick on a high one');
});
situation('design 1.5: brackets', ({ at, fits, meets }, is) => {
  const plate = at('p22', 0, 0, 0),
    up = at('ku12', 0, 1, 0);
  is([fits(up, plate), meets(up, plate)], ['fits', 'grips 2'], 'an up bracket on a 2 x 2 plate');
  is([fits(at('b12', 0, 2, 1), plate, up), meets(at('b12', 0, 2, 1), up)], ['fits', 'grips 2'], 'a brick on it');
  is(
    [2, 3].map((y) => fits(at('p12', 0, y, 0), plate, up)),
    ['occupied', 'occupied'],
    'its wall row, plate by plate',
  );
  const post = at('b12', 0, 0, 5),
    down = at('kd12', 0, 1, 4);
  is([fits(down, post), meets(down, post)], ['fits', 'grips 2'], 'a down bracket hung on a brick');
  is(meets(at('b12', 0, 4, 5), down), 'grips 2', 'a brick on that');
});
situation('design 1.5: jumpers, and studs in tubes', ({ at, fits, meets }, is) => {
  const jumper = at('j12', 0, 0, 0),
    middle = at('b11', 0, 1, 0, 0, HALF_X),
    wide = at('j22', 4, 0, 0),
    lone = at('b11', 9, 0, 0);
  is(fits(at('b11', 0, 1, 0), jumper), 'studs clash', 'a 1 x 1 on a jumper at a whole position');
  is([fits(middle, jumper), meets(middle, jumper)], ['fits', 'grips 1'], 'half a stud along');
  is(meets(at('b12', 0, 1, 0, 0, HALF_X), jumper), 'grips 1', 'a 1 x 2 half a stud along');
  is(
    [fits(at('b22', 4, 1, 0), wide), meets(at('b22', 4, 1, 0), wide)],
    ['fits', 'grips 1'],
    'a 2 x 2 on a 2 x 2 jumper',
  );
  const cap = at('b22', 8, 3, -1, 0, HALF_BOTH);
  is([fits(cap, lone), meets(cap, lone)], ['fits', 'grips 1'], 'a 2 x 2 centred on a lone stud');
  is(fits(at('b22', 8, 3, -1, 0, HALF_X), lone), 'studs clash', 'half a stud along one way only');
  is(
    [8, 10, 11].map((x) => fits(at('b11', x, 3, 0), lone, cap)),
    ['occupied', 'occupied', 'fits'],
    'it takes both cells it straddles',
  );
  is(fits(at('b22', 0, 0, 8, 0, HALF_BOTH)), 'studs clash', 'a piece half a stud off on the plate');
});

// ---- The red team's situations, by its numbers

situation('red team 2: a 1 x N square on a jumper sits on its pin', ({ at, fits, meets, joins }, is) => {
  const jumper = at('j12', 0, 0, 0),
    beside = at('p11', 2, 0, 0),
    two = at('b12', 0, 1, 0),
    three = at('b13', 0, 1, 0);
  is([fits(two, jumper), meets(two, jumper)], ['fits', 'grips 1'], 'a 1 x 2 square on a 1 x 2 jumper');
  is(joins(two, jumper, 'below'), [{ type: 'pin', count: 1, at: [[1, 1, 0.5]], dir: 'below' }], 'by its pin');
  is(fits(three, jumper, beside), 'fits', 'a 1 x 3 over the jumper and an ordinary stud');
  is([meets(three, jumper), meets(three, beside)], ['grips 1', 'grips 1'], 'held by both');
  is(
    [fits(at('b11', 0, 1, 0), jumper), fits(at('b11', 1, 1, 0), jumper), fits(at('p12', 1, 1, 0), jumper, beside)],
    ['studs clash', 'studs clash', 'studs clash'],
    'a 1 x 1 on either cell and a 1 x 2 over the end are still refused',
  );
  is(fits(at('b13', 0, 1, 0, 0, HALF_X), jumper, beside), 'studs clash', 'a solid stud at a pin is refused');
});
situation(
  'a pin stands in each arm of a corner, in the row of a panel, a slope or a bracket, and in no wing',
  (m, is) => {
    // By the ruling after the reviews. The one open stud is under the middle between two sockets each time.
    const { at, fits, meets } = m,
      jumper = at('j12', 0, 2, 0),
      on = (...where) => [fits(at(...where), jumper), meets(at(...where), jumper)];
    for (const where of [
      ['cp22', 0, 3, 0],
      ['cb22', 0, 3, 0],
      ['cp22', 0, 3, -1, 1],
      ['pn12', 0, 3, 0],
      ['i22', 0, 3, 0],
      ['ku12', 0, 3, -1],
      ['kd12', 0, 1, -1],
    ])
      is(on(...where), ['fits', 'grips 1'], `one wide: ${where}`);
    for (const where of [
      ['wr23', 0, 3, -1],
      ['wl24', -2, 3, -1],
    ])
      is(on(...where)[0], 'studs clash', `a wing: ${where}`);
  },
);
situation('red team 3: a jumper stacks square on a jumper', ({ at, fits, meets }, is) => {
  const low = at('j12', 0, 0, 0),
    middle = at('b11', 0, 1, 0, 0, HALF_X);
  is([fits(at('j12', 0, 1, 0), low), meets(at('j12', 0, 1, 0), low)], ['fits', 'grips 1'], 'one on the other');
  is(fits(at('j12', 0, 4, 0, 0, HALF_X), low, middle), 'fits', 'half a stud along, on a brick on a jumper');
  is(meets(at('j12', 0, 4, 0, 0, HALF_X), middle), 'grips 1', 'held by that brick');
});
situation('red team 4: a cut corner and the wide end of a wing take a centred stud', ({ at, fits, meets }, is) => {
  const wide = at('j22', 6, 0, 0),
    plate = at('p22', 8, 0, 0);
  is([fits(at('wc22', 6, 1, 0), wide), meets(at('wc22', 6, 1, 0), wide)], ['fits', 'grips 1'], 'a 2 x 2 cut corner');
  is(fits(at('cp22', 6, 1, 0), wide), 'studs clash', 'a corner plate has nothing there');
  // The left wing is wide at x-, the right one at x+, and so is where the jumper has to be.
  is(fits(at('wl24', 6, 1, 0), wide, plate), 'fits', 'a left wing with the jumper under its wide end');
  is([meets(at('wl24', 6, 1, 0), wide), meets(at('wl24', 6, 1, 0), plate)], ['grips 1', 'grips 2'], 'held by both');
  is(fits(at('wr24', 6, 1, 0), wide, plate), 'studs clash', 'a right wing has its narrow end there');
  is(fits(at('wr24', 4, 1, 0), wide, at('p22', 4, 0, 0)), 'fits', 'and fits with the jumper under the other end');
});
situation('red team 5: a piece held only by a tube is held, and the edge says so', ({ at, joins, grips }, is) => {
  const low = at('j22', 4, 0, 0),
    up = at('b22', 4, 1, 0);
  is(grips(low, up), 1, 'one stud holds');
  is(joins(up, low, 'below'), [{ type: 'tube', count: 1, at: [[5, 1, 1]], dir: 'below' }], 'in a tube');
});
situation('red team 6: a piece centred under an arch passes', ({ at, fits }, is) => {
  // On a tile, because half a stud off nothing stands on the plate.
  const table = at('t14', 0, 0, 0);
  is(fits(at('b11', 1, 1, 0, 0, HALF_X), table, at('a142', 0, 1, 0)), 'fits', 'a brick under a 1 x 4 x 2 arch');
  is(fits(at('p11', 1, 1, 0, 0, HALF_X), table, at('a14', 0, 1, 0)), 'fits', 'a studded plate under a 1 x 4 arch');
  is(fits(at('b11', 1, 1, 0), table, at('a142', 0, 1, 0)), 'occupied', 'the same brick at a whole position');
  is(fits(at('p11', 0, 1, 0, 0, HALF_X), table, at('a14', 0, 1, 0)), 'occupied', 'the plate against a pier');
});
situation('red team 7: the open half of a panel is open, down to its floor', ({ at, fits, meets }, is) => {
  // The wall of the panel is at z- unturned and at z+ after two quarter turns.
  const front = at('t22', 0, 0, 1),
    back = at('t22', 0, 0, -2),
    from = (z, r) => fits(at('t12', 0, 1, z, 0, HALF_Z), at('pn12', 0, 0, 0, r), z < 0 ? back : front);
  is([from(0, 0), from(-1, 0)], ['fits', 'occupied'], 'a tile a plate up, half into the panel');
  is([from(0, 2), from(-1, 2)], ['occupied', 'fits'], 'the same with the panel turned round');
  is(meets(at('t12', 0, 1, 0, 0, HALF_Z), at('pn12', 0, 0, 0)), 'rests', 'it lies on the floor of the panel');
  is(fits(at('t12', 0, 1, 0), at('pn12', 0, 0, 0)), 'occupied', 'a tile all the way in is in the wall');
  const studs = (y, z) => fits(at('n11a', 0, y, z), at('pn12', 0, 0, 0));
  is(studs(1, 1), 'fits', 'a brick with side studs, a plate up at the open side');
  is([studs(0, -1), studs(1, -1)], ['side studs clash', 'side studs clash'], 'the same at the wall');
  // The floor is a plate high, and beside a side stud a plate is in the way today.
  is(studs(0, 1), 'side studs clash', 'at the level of the floor, the floor is in the way');
  is(fits(at('n11a', 0, 0, 1), at('p12', 0, 0, 0)), 'side studs clash', 'as a plain plate is');
});
situation('red team 8: wedge plates meet along straight edges and do not nest', ({ at, fits }, is) => {
  const wing = at('wr24', 0, 0, 0),
    cut = at('wc44', 8, 0, 0);
  is(fits(at('wl24', 0, 0, 2, 2), wing), 'fits', 'a mirrored pair, straight edge to straight edge');
  is(
    fits(at('wr24', 0, 0, -1, 2), wing),
    'occupied',
    'one hand, one of the two turned half way round, sharing the cut row',
  );
  is(fits(at('wc44', 9, 0, 1, 2), cut), 'occupied', 'two cut corners sharing the cells the cuts run through');
  is(fits(at('wc44', 10, 0, 2, 2), cut), 'fits', 'the same a cell further apart');
});
situation('red team 9: a pane stands in its frame and is held by it', ({ at, fits, meets, joins, touch }, is) => {
  const window = at('wf43', 0, 0, 0),
    pane = at('wp43', 0, 1, 0),
    door = at('df46', 0, 0, 6),
    leaf = at('dl46', 0, 1, 6);
  is([fits(pane, window), meets(pane, window)], ['fits', 'grips 2'], 'the pane');
  is([fits(leaf, door), meets(leaf, door)], ['fits', 'grips 2'], 'the door leaf');
  is(touch(pane, window), 3, 'it fills the opening from sill to lintel');
  is(
    joins(pane, window, 'below'),
    [
      {
        type: 'rail',
        count: 2,
        at: [
          [1.5, 1, 0.5],
          [2.5, 1, 0.5],
        ],
        dir: 'below',
      },
    ],
    'its groove is on the rail of the sill',
  );
  is(joins(pane, window, 'above')[0].type, 'rest', 'and it only touches the lintel');
  is([fits(pane, at('t14', 0, 0, 0)), meets(pane, at('t14', 0, 0, 0))], ['fits', 'rests'], 'a pane on a tile rests');
  is(fits(pane, at('p14', 0, 0, 0)), 'studs clash', 'a pane has no room for studs');
  is(fits(at('wp43', 0, 0, 0)), 'studs clash', 'nor on the plate');
  is(fits(at('wp43', 0, 1, 0, 2), window), 'fits', 'turned half way round it goes in as well');
  is(fits(at('wp43', 1, 1, 0), window), 'occupied', 'a stud further along it is in the post');
  is(meets(at('b12', 1, 1, 0), window), 'rests', 'a brick on the sill still rests');
  is(
    [fits(at('b14', 1, 1, -1, 1), window), fits(at('b24', 1, 1, -1, 1), window)],
    ['fits', 'fits'],
    'bricks pass through',
  );
  is(
    [0, 1].map((x) => fits(at('b23', x, 1, -1, 0, HALF_X), window)),
    ['fits', 'occupied'],
    'one three studs wide does too, half a stud along',
  );
  is(
    [13, 16, 17].map((y) => fits(at('p12', 1, y, 6), door)),
    ['fits', 'studs clash', 'occupied'],
    'up the doorway',
  );
});
situation('red team 12: a down bracket does not stand on the plate', ({ at, fits, ground, joins }, is) => {
  const down = at('kd12', 0, 0, 0),
    plates = [at('p12', 0, 0, 1), at('p12', 0, 1, 1)];
  is([fits(down), ground(down)], ['studs clash', 'clash'], 'it has no socket at its foot');
  is(ground(at('kd12', 0, 1, 0)), null, 'a plate up it is not on the plate at all');
  is(ground(at('ku12', 0, 0, 0)), 'grip', 'the up bracket stands');
  is([fits(plates[0], down), fits(plates[1], down, plates[0])], ['fits', 'fits'], 'two plates under its raised row');
  // The bracket's own foot is lower than the plate it stands on, so only the direction says which is beneath.
  is(
    joins(down, plates[1], 'below').map((e) => [e.type, e.count, e.dir]),
    [['stud', 2, 'below']],
    'the upper carries it',
  );
  is(
    joins(plates[1], down, 'above').map((e) => [e.type, e.count, e.dir]),
    [['stud', 2, 'above']],
    'seen from the plate',
  );
});
situation('red team 14: side studs in holes, both pieces half a stud off', ({ at, fits, side, joins }, is) => {
  const pair = (off) => [at('n11a', 0, 3, 0, 0, off), at('h11a', 1, 3, 0, 0, off)],
    one = (place) => [{ type: 'side', count: 1, at: [place], dir: 'side' }];
  for (const [off, place] of [
    [{}, [1, 4.5, 0.5]],
    [HALF_Z, [1, 4.5, 1]],
    [HALF_X, [1.5, 4.5, 0.5]],
  ]) {
    const [stud, hole] = pair(off);
    is([side(stud, hole), side(hole, stud)], ['grip', 'grip'], `off by ${JSON.stringify(off)}`);
    is(
      [joins(stud, hole, 'side'), joins(hole, stud, 'side')],
      [one(place), one(place)],
      'one stud, at the shared face',
    );
  }
  is(fits(at('n11a', 0, 3, 0, 0, HALF_Z), at('h11a', 1, 3, 0)), 'side studs clash', 'a stud half a stud off its hole');
});
situation('red team 17: a side stud beside a shape that is open there', ({ at, fits }, is) => {
  const beside = (part, x, y, z) => fits(at('n11a', x, y, z), at(part, 0, 0, 0));
  is(
    [beside('a142', 1, 0, 1), beside('a142', 1, 0, -1)],
    ['side studs clash', 'side studs clash'],
    'the sliver at a pier',
  );
  is(beside('a162', 2, 0, 1), 'fits', 'the crown of a 1 x 6 x 2 arch');
  is(beside('cb22', 2, 0, 1), 'fits', 'the notch of a corner brick, from outside');
  is([beside('wf43', 1, 1, 1), beside('df46', 1, 1, 1)], ['fits', 'fits'], 'an opening, a plate up');
  is(
    [
      beside('wf43', 1, 0, 1),
      beside('wf43', 0, 0, 1),
      beside('wr24', 3, 0, -1),
      beside('ku12', 0, 0, -1),
      beside('ku12', 0, 0, 2),
      beside('p12', 0, 0, 1),
    ],
    Array(6).fill('side studs clash'),
    'a sill, a post, a wedge plate, both rows of a bracket and a plain plate are in the way',
  );
});
situation('side studs half a stud out of step with the holes press on the wall, whichever way they face', (m, is) => {
  // The brick with the holes goes where the stud points: unturned at x+, then at z-, x- and z+.
  const { at, side, joins } = m,
    towards = [
      [1, 0],
      [0, -1],
      [-1, 0],
      [0, 1],
    ];
  towards.forEach(([x, z], r) => {
    const studs = (off) => at('n11a', 0, 0, 0, r, off),
      holes = at('h11a', x, 0, z, r),
      along = x ? HALF_Z : HALF_X;
    is([side(studs(), holes), joins(studs(), holes, 'side').length], ['grip', 1], `turned ${r}, in step`);
    is([side(studs(along), holes), side(holes, studs(along))], ['clash', 'clash'], `turned ${r}, half a stud beside`);
    is(joins(studs(along), holes, 'side'), [], `turned ${r}, nothing is joined`);
  });
});
situation('pieces a long way over one another have nothing to do with each other', (m, is) => {
  // A mask holds the plates of one part and comes round to its first after thirty-two.
  const { at, overlap, touch, grips, studClash, side, fall, joins } = m,
    parts = ['b14', 'wf43', 'a142', 'pn122', 'kd12', 'j12'];
  for (const low of parts)
    for (const up of parts)
      for (const apart of [31, 32, 33, 38, 41, 64, 73]) {
        const [a, o] = [at(up, 0, 20 + apart, 0), at(low, 0, 20, 0)],
          both = (ask) => [ask(a, o), ask(o, a)];
        is(
          [both(overlap), both(touch), both(grips), both(studClash), both(side)],
          [
            [false, false],
            [0, 0],
            [0, 0],
            [false, false],
            [null, null],
          ],
          `${up} ${apart} plates above ${low}`,
        );
        is(
          ['below', 'above', 'side'].flatMap((dir) => joins(a, o, dir)),
          [],
          `${up} above ${low}: no joins`,
        );
        is(fall(o, a), Infinity, `${low} has nothing under it`);
      }
  is(fall(at('b14', 0, 52, 0), at('wf43', 0, 20, 0)), 23, 'a long fall onto a lintel');
  is(fall(at('b14', 1, 200, 0, 1), at('wf43', 0, 20, 0)), 171, 'and a longer one');
});
situation('a brick with side studs does not fit where it would press them into a wall', ({ at, fits, side }, is) => {
  // Inside the box of a shape with an opening there are walls too, which no box of today ever had.
  const corner = at('cb22', 0, 0, 0);
  is(fits(at('b11', 1, 0, 1), corner), 'fits', 'a plain brick in the notch of a corner');
  is(fits(at('n11a', 1, 0, 1), corner), 'side studs clash', 'its studs would be in both walls of the notch');
  is(side(corner, at('n11a', 1, 0, 1)), 'clash', 'said by either');
  // The post of a doorway is half a stud thick, so a brick a whole stud in is clear of it.
  const door = at('df46', 0, 0, 0);
  is(fits(at('n11o', 0, 1, 0, 0, HALF_X), door), 'side studs clash', 'right beside the post of a doorway');
  is(fits(at('n11o', 0, 1, 0, 1, HALF_X), door), 'fits', 'with its studs turned to the way through');
  is(fits(at('n11o', 1, 1, 0), door), 'fits', 'half a stud clear of the post');
  is(
    [0, 1, 8, 14, 15, 17, 18].map((y) => fits(at('n11a', 1, y, 1), door)),
    ['side studs clash', 'fits', 'fits', 'fits', 'side studs clash', 'side studs clash', 'fits'],
    'in front of a doorway: at the sill, all the way up, at the lintel and above it',
  );
});
situation(
  'holes take side studs of a brick as high as their own and level with it, and no other',
  ({ at, side, joins }, is) => {
    const stud = at('n11a', 0, 3, 0),
      holes = (y, h) => at({ id: 'holes', w: 1, d: 1, h, sideHoles: ['x-'] }, 1, y, 0);
    is([side(stud, holes(3, 3)), side(holes(3, 3), stud)], ['grip', 'grip'], 'as high and level');
    for (const [y, h] of [
      [3, 6],
      [3, 2],
      [2, 3],
      [4, 3],
      [0, 6],
    ])
      is(
        [side(stud, holes(y, h)), side(holes(y, h), stud), joins(stud, holes(y, h), 'side')],
        ['clash', 'clash', []],
        `${h} plates high from plate ${y}`,
      );
  },
);
situation('side studs beside a wall that stands inside the box with the holes press on that wall', (m, is) => {
  // Two blocks a stud apart and holes in the outer wall of one of them. The side stud stands between the two and points
  // at the other, which faces the same way as the wall with the holes and has none.
  const { at, side, joins, overlap } = m,
    blocks = at({ id: 'gap', w: 3, d: 1, h: 3, vol: [7, 0, 7], sideHoles: ['x-'] }, 0, 0, 0),
    knob = { id: 'knob', w: 1, d: 1, h: 3, sideStuds: ['x+'] },
    between = at(knob, 1, 0, 0),
    outside = at(knob, -1, 0, 0);
  is([overlap(between, blocks), side(between, blocks), side(blocks, between)], [false, 'clash', 'clash'], 'in the gap');
  is(joins(between, blocks, 'side'), [], 'nothing is joined there');
  is([side(outside, blocks), joins(outside, blocks, 'side').length], ['grip', 1], 'at the holes');
});
situation(
  'a stud below the foot of a tall part, or level with its highest plate, is judged at its own plate',
  (m, is) => {
    const { at, touch, grips, studClash } = m,
      // Plastic from the foot to the top in one cell, a single plate at the foot of the other, and its stud there.
      tall = at({ id: 'tall', w: 2, d: 1, h: 20, vol: [2 ** 20 - 1, 1] }, 0, 0, 0),
      raised = at({ id: 'raised', w: 1, d: 1, h: 18, vol: [1 + 2 ** 17], bot: [2] }, 1, 16, 0);
    // That stud is fifteen plates below the foot of the raised part, and a mask read thirty-two bits on has its top there.
    is([studClash(tall, raised), touch(tall, raised), grips(tall, raised)], [false, 0, 0], 'far below it');
    // The highest part there may be, and all of it in its last plate.
    const crown = at({ id: 'crown', w: 1, d: 1, h: 30, vol: [2 ** 29], bot: [1] }, 0, 0, 0),
      low = at({ id: 'low', w: 1, d: 1, h: 1 }, 0, 28, 0);
    is([grips(low, crown), touch(crown, low), studClash(low, crown)], [1, 1, false], 'held in the thirtieth plate');
  },
);
situation('the plate holds a piece that is down on it and on its studs, and no other', ({ at, ground }, is) => {
  const said = (y) => [{}, HALF_X, HALF_Z, HALF_BOTH].map((off) => ground(at('b24', 1, y, 2, 1, off)));
  is(said(0), ['grip', 'clash', 'clash', 'clash'], 'half a stud off either way it has no business there');
  is(said(1), [null, null, null, null], 'a plate up it is not on it');
  const half = { id: 'half', w: 2, d: 1, h: 1, bot: [1, 0] };
  is(ground(at(half, 0, 0, 0)), 'clash', 'a socket under one cell and no room for a stud under the other');
});
situation('a stud that holds does not make up for one that is in the way', ({ at, grips, studClash }, is) => {
  const low = at('b12', 0, 0, 0),
    up = at({ id: 'half', w: 2, d: 1, h: 1, bot: [1, 0] }, 0, 3, 0);
  is([grips(low, up), studClash(low, up)], [1, true], 'one stud in the socket and one under the blocked cell');
});

// ---- What asking costs

// Every two of some shapes of which the side studs of the first go into the holes of the second, by the face they go
// through. Pieces taken at random hardly ever stand so.
const plugs = (shapes) =>
  shapes.flatMap((s) =>
    s.sideStuds.flatMap((face) => {
      const holes = face[0] + (face[1] === '+' ? '-' : '+');
      return shapes.filter((t) => t.h === s.h && t.sideHoles.includes(holes)).map((t) => [s, t, face]);
    }),
  );
// Where the first of them stands to be held, from the corner of the second.
const plugged = ({ int }, [s, t, face]) => ({
  x: face === 'x+' ? -s.w : face === 'x-' ? t.w : int(s.w + t.w - 1) - s.w + 1,
  y: 0,
  z: face === 'z+' ? -s.d : face === 'z-' ? t.d : int(s.d + t.d - 1) - s.d + 1,
});
// Asks every question of two pieces of some shapes, thousands of times over, and watches the memory: for each answer
// there is with a hundred pairs that get it, so that an object made for a rare one shows as well. `known` is a pair whose
// answer no pieces taken at random ever get.
function makesNothing(shapes, offsets, answers, known) {
  const rng = slow.dice(SEED + 2),
    { int, pick, chance } = rng,
    held = plugs(shapes),
    groups = new Map(answers.map((answer) => [answer, []])),
    within = (size, far) => int(size + far - 1) - size + 1,
    beside = (size, far) => (chance(0.2) ? pick([-size, far]) : within(size, far)),
    off = () => ({ dx: pick(offsets), dz: pick(offsets) });
  for (let n = 0; n < 200000 && [...groups.values()].some((pairs) => pairs.length < 100); n++) {
    // Now and then two that side studs hold, both moved alike.
    const plug = n % 20 === 0 && pick(held),
      [s, t] = plug || [pick(shapes), pick(shapes)],
      first = off(),
      spot = plug
        ? plugged(rng, plug)
        : { x: beside(s.w, t.w), y: chance(0.5) ? pick([-s.h, t.h]) : within(s.h, t.h), z: beside(s.d, t.d) },
      drawn = [
        shape.placed({ ...spot, ...first }, s),
        shape.placed({ x: 0, y: 0, z: 0, ...(plug ? first : off()) }, t),
      ],
      [a, o] = known && n % 20 === 1 ? known : drawn;
    for (const answer of [
      `overlap ${shape.overlap(a, o)}`,
      `touch ${shape.touch(a, o)}`,
      `side ${shape.side(a, o)}`,
      `grips ${shape.grips(a, o) > 0}`,
      `studClash ${shape.studClash(a, o)}`,
      `fall ${shape.fall(a, o) < Infinity}`,
    ]) {
      const pairs = groups.get(answer) || assert.fail(`nobody expected ${answer}`);
      if (pairs.length < 100) pairs.push([a, o]);
    }
  }
  const ask = (pairs, times) => {
    let sum = 0;
    for (let n = 0; n < times; n++)
      for (let i = 0; i < pairs.length; i++) {
        const a = pairs[i][0],
          o = pairs[i][1];
        if (shape.overlap(a, o)) sum++;
        if (shape.side(a, o)) sum++;
        if (shape.studClash(a, o)) sum++;
        sum += shape.touch(a, o) + shape.grips(a, o) + (shape.fall(a, o) === Infinity ? 1 : 0);
      }
    return sum;
  };
  for (const pairs of groups.values()) ask(pairs, 200);
  for (const [answer, pairs] of groups) {
    assert.equal(pairs.length, 100, `pairs with the answer ${answer}`);
    // The smallest object for one question of each pair would be 160,000 bytes a round. The middle one of the rounds,
    // because now and then the memory is swept, or something else in the process takes a little.
    const rounds = Array.from({ length: 15 }, () => {
      const before = process.memoryUsage().heapUsed;
      ask(pairs, 50);
      return process.memoryUsage().heapUsed - before;
    }).sort((p, q) => p - q);
    assert.ok(Math.abs(rounds[7]) < 50000, `${answer}: 30,000 questions took ${rounds[7]} bytes: ${rounds.join(', ')}`);
  }
}
const ANSWERS = [
  ...['overlap true', 'overlap false', 'touch 0', 'touch 1', 'touch 2', 'side null', 'side grip', 'side clash'],
  ...['grips true', 'grips false', 'studClash false', 'fall true', 'fall false'],
];
test('asking about two boxes makes no object, whatever they do to each other', () => {
  const boxes = TURNED.map(({ id, r }) => COMPILED.get(id)[r]);
  makesNothing(boxes, [0], ANSWERS);
});
test('nor does asking about two pieces of any other shape', () => {
  // Each on the other: a pane in its frame.
  const { piece } = MODELS['dist/src/shape.js'],
    pane = ['wp43', 'wf43'].map((part, n) => piece({ part, x: 0, y: 1 - n, z: 0, r: 0 }));
  makesNothing([...COMPILED.values()].flat(), [0, 0, 10], [...ANSWERS, 'touch 3', 'studClash true'], pane);
});

// The same shape, but whoever reads one of these fields is told so.
const closed = (s, keys) =>
    Object.defineProperties(
      { ...s },
      Object.fromEntries(
        keys.map((key) => {
          const get = () => assert.fail(`${key} was read`);
          return [key, { get }];
        }),
      ),
    ),
  PLATES = ['vol', 'starts', 'ends', 'lo', 'hi', 'runs'],
  POINTS = ['studs', 'rails', 'sockets', 'tubes', 'pins', 'grooves', 'takes', 'pinned', 'jams', 'grooved'];
test('pieces that fill their boxes are compared as boxes, and nothing inside them is looked at', () => {
  const rng = slow.dice(SEED + 3),
    { int, pick } = rng,
    filled = [...COMPILED.values()].flat().filter((s) => s.full),
    held = plugs(filled),
    shut = new Map(filled.map((s) => [s, closed(s, s.plain ? [...PLATES, ...POINTS] : PLATES)])),
    seen = {};
  const same = (question, [a, o], [b, c]) => {
    const said = shape[question](a, o);
    assert.equal(shape[question](b, c), said, question);
    seen[`${question} ${said === Infinity || typeof said !== 'number' ? said : said > 0}`] = true;
  };
  for (let n = 0; n < 6000; n++) {
    // Now and then two of which one has its side studs in the other.
    const plug = n % 30 === 1 && pick(held),
      [s, t] = plug || [pick(filled), pick(filled)],
      // Half a stud off both of them, or neither, two pieces are whole studs apart.
      whole = n % 3 > 0,
      off = () => ({ dx: pick([0, 10]), dz: pick([0, 10]) }),
      first = off(),
      beside = (size, far) => pick([-size, far, int(size + far) - size]),
      spots = [
        {
          ...(plug
            ? plugged(rng, plug)
            : { x: beside(s.w, t.w), y: pick([-s.h, 0, t.h, t.h + 2]), z: beside(s.d, t.d) }),
          ...first,
        },
        { x: 0, y: 0, z: 0, ...(whole ? first : off()) },
      ],
      [open, sealed] = [(s) => s, (s) => shut.get(s)].map((as) => [s, t].map((s, i) => shape.placed(spots[i], as(s))));
    for (const question of ['overlap', 'touch', 'facing', 'side', 'fall']) same(question, open, sealed);
    if (whole && s.plain && t.plain) for (const question of ['grips', 'studClash']) same(question, open, sealed);
  }
  assert.ok(
    filled.some((s) => !s.plain),
    'a jumper fills its box and is not plain',
  );
  for (const answer of [
    'overlap true',
    'overlap false',
    'touch true',
    'touch false',
    'side grip',
    'side clash',
    'side null',
    'fall true',
    'fall false',
    'fall Infinity',
    'grips true',
    'grips false',
    'studClash false',
  ])
    // prettier-ignore
    assert.ok(seen[answer], `${answer} was never the answer`);
});
test('pieces with a plate of air between their boxes are told apart by their heights, and nothing inside them is looked at', () => {
  const { int, pick } = slow.dice(SEED + 4),
    shut = [...COMPILED.values()].flat().map((s) => closed(s, [...PLATES, ...POINTS]));
  for (let n = 0; n < 2000; n++) {
    const [s, t] = [pick(shut), pick(shut)],
      off = () => ({ dx: pick([0, 10]), dz: pick([0, 10]) }),
      // Over one another by half a stud at least.
      over = { x: int(s.w + t.w - 1) - s.w + 1, y: t.h + 1 + int(4), z: int(s.d + t.d - 1) - s.d + 1 },
      high = shape.placed({ ...over, ...off() }, s),
      low = shape.placed({ x: 0, y: 0, z: 0, ...off() }, t);
    for (const [a, o] of [
      [high, low],
      [low, high],
    ])
      assert.deepEqual(
        ['overlap', 'touch', 'side', 'grips', 'studClash'].map((question) => shape[question](a, o)),
        [false, 0, null, 0, false],
      );
  }
});
