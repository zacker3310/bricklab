// The 54 parts the studio had when slice 3 began behave today as they did then. The live modules in dist/src/ are held
// against the copies frozen in tests/oracle-1/, on inputs made of those 54 parts at whole positions and of nothing
// that came later. What is compared is the whole of what each function returns, in five parts:
//   A. every pair of shapes at every place where they meet        (identical/pairs.js)
//   B. whole builds, and everything the modules say about one     (identical/builds.js)
//   C. the snap solver, over a sweep of pointers                  (identical/solver.js)
//   D. editing sessions, step by step                             (identical/sessions.js)
//   E. project files, sound and broken                            (identical/files.js)
//
// `npm test` runs a sample that fits in a deploy. The full run asks every pair of shapes everything and goes through
// eight times as many seeds:       BRICKLAB_FULL=1 node --test tests/identical.test.js
// A failure in B, C or D names its seed, and that seed alone is run again with
//                                  BRICKLAB_SEED=7 node --test tests/identical.test.js
//
// A difference found here is a change in what an existing part does. If it is meant, the harness has to say so where
// it is compared; `node tools/oracle.mjs cut` refuses to make it go away.
import test from 'node:test';
import assert from 'node:assert/strict';
import { oracle, live, wrong } from './identical/sides.js';
import { EXISTING, HEX, GROUPS as FAMILIES } from './identical/frozen.js';
import { differ, meant, shared } from './identical/compare.js';
import { parts } from './identical/table.js';
import { pairs } from './identical/pairs.js';
import * as B from './identical/builds.js';
import * as C from './identical/solver.js';
import * as D from './identical/sessions.js';
import * as E from './identical/files.js';

const FULL = process.env.BRICKLAB_FULL === '1',
  ONE = process.env.BRICKLAB_SEED ? Number(process.env.BRICKLAB_SEED) : null;
const upTo = (n) => Array.from({ length: n }, (_, i) => i + 1),
  seeds = (n) => (ONE === null ? upTo(FULL ? n * 8 : n) : [ONE]);

function same(t, { findings, count }, reached = {}) {
  if (count) t.diagnostic(JSON.stringify(count));
  assert.equal(findings.count, 0, `the live modules differ from the oracle\n${findings.text}`);
  // What the inputs have to have reached, or the comparison was about less than it says.
  if (ONE === null)
    for (const [what, least] of Object.entries(reached))
      assert.ok(count[what] >= least, `${what}: reached ${count[what]} times, expected ${least}`);
}

test('the 54 parts: every row, turn, colour, connector and constant is what it was', (t) => {
  const found = parts(oracle, live);
  same(t, found);
  // The frozen lists are the oracle's own, all of them and in its order.
  const { PARTS, COLORS, GROUPS } = oracle.model;
  assert.deepEqual([EXISTING, HEX, FAMILIES], [PARTS.map((p) => p.id), COLORS.map(([, hex]) => hex), GROUPS]);
  assert.equal(EXISTING.length, 54);
});
test('A. every pair of shapes meets as it did, at every place', (t) => {
  const found = pairs(oracle, live, { full: FULL });
  same(t, found);
  assert.equal(found.count.shapes, 216);
  assert.equal(found.count.pairs, FULL ? 216 ** 2 : found.count.classes ** 2);
});
test('B. whole builds hold, fall, join, step and list as they did', (t) =>
  same(t, B.builds(oracle, live, seeds(36)), B.REACHED));
test('B. what falls lands where it did', (t) => same(t, B.falls(oracle, live, seeds(2000))));
test('B. no pieces, and a colour that is on no list, are answered as they were', () => {
  const strange = ['#012345', '#ABCdef', 'a;b', 'a "b", c'].map((color) => {
      return { id: color, part: 'b24', x: 0, y: 0, z: 0, r: 0, color };
    }),
    // Two pieces of one id, the first standing on a post and the last on the plate, and another that falls.
    twins = [
      ['post', 0, 0],
      ['twin', 0, 3],
      ['twin', 5, 0],
      ['air', 9, 9],
    ].map(([id, x, y]) => ({ id, part: 'b11', x, y, z: 0, r: 0, color: HEX[0] })),
    ask = ({ check, bom, connect, model }) => [
      check.diagnose([]),
      bom.partsCsv([]),
      bom.partsCsv(strange),
      bom.partsList(strange),
      connect.connectedTo('nope', strange),
      connect.components([]),
      model.settle([]),
      model.settle(twins),
    ];
  assert.equal(differ(ask(oracle), ask(live)), null);
});
test('B. long overhangs, long lists and hands that leave things out are answered as they were', () =>
  assert.equal(differ(B.laidOut(oracle), B.laidOut(live)), null));
test('C. the solver puts a piece where it did and says the same', (t) =>
  same(t, C.solver(oracle, live, seeds(27)), C.REACHED));
test('C. where several spots compete the same one wins', (t) => same(t, C.crowds(oracle, live, seeds(80))));
test('C. handles are picked, pulled and typed over as they were', () =>
  assert.equal(differ(C.pointing(oracle, upTo(200)), C.pointing(live, upTo(200))), null));
test('D. editing sessions go as they did, step for step', (t) =>
  same(t, D.sessions(oracle, live, seeds(24)), D.REACHED));
test('D. edits join into one undo step for as long as they did', (t) => {
  const { findings, kept } = D.moments(oracle, live);
  same(t, { findings });
  assert.deepEqual(kept, [1, 1, 1, 2, 3, 3, 3]);
});
test('D. at the piece limit edits are taken and refused as they were', (t) => {
  const { findings, said } = D.limit(oracle, live, { full: FULL });
  same(t, { findings });
  assert.ok(said.includes('The 4,000-piece limit is reached') && said.includes(null));
});
test('D. calls the studio does not make are answered as they were', (t) => {
  const { findings, said } = D.odd(oracle, live);
  same(t, { findings });
  assert.deepEqual(said.slice(-2), [oracle.model.UNHELD, null]);
  for (const text of ['Choose a brick first', 'That pattern is gone', 'That group is gone'])
    assert.ok(said.includes(text), text);
});
test('D. nothing asked of a build is remembered past an edit of it', (t) => same(t, D.remembered(oracle, live)));
test('D. what comes between two edits under one key parts them or does not, as it did', (t) => {
  const { findings, kept } = D.joins(oracle, live);
  same(t, { findings });
  // Undo and redo part them; an edit that throws, changes nothing or is refused does not.
  assert.deepEqual(kept.slice(0, 15), [1, 2, 1, 2, 2, 1, 2, 3, 3, 3, 3, 3, 3, 3, 3]);
});
test('D. an edit is called what it was, whatever it changes at once', (t) => same(t, D.called(oracle, live)));
test('D. patterns, groups, parameters and pieces changed together come out as they did', (t) =>
  same(t, D.together(oracle, live)));
test('D. sums, parameters and pattern copies come out as they did', () =>
  assert.equal(differ(D.sums(oracle), D.sums(live)), null));
test('E. project files open, save and are refused as they were', (t) => {
  const found = E.files(oracle, live);
  same(t, found, E.REACHED);
  assert.ok(found.count.files.includes('concorde-v1.bricklab') && found.count.files.length >= 13);
});

// The live side is the oracle until somebody changes it, so the tests above pass from the first day whether or not
// they look at anything. Here each part is given an oracle that is wrong on purpose, and has to say so.
test('each part reports an answer that is wrong', () => {
  const small = (s) => s.w * s.d === 1,
    model = (patch) => ({ ...oracle, model: { ...oracle.model, Model: patch(oracle.model.Model) } }),
    fails = (what, { findings }) => assert.ok(findings.count > 0 && findings.text, `${what} went unnoticed`);
  fails(
    'a row that changed',
    parts(
      oracle,
      wrong(oracle, 'model', 'part', (p) => p && { ...p, h: p.id === 'b13' ? 4 : p.h }),
    ),
  );
  fails(
    'A. a clash that is called a grip',
    pairs(
      oracle,
      wrong(oracle, 'model', 'side', (s) => (s === 'clash' ? 'grip' : s)),
      { among: small },
    ),
  );
  fails(
    'A. boxes that touch called an overlap',
    pairs(
      oracle,
      model(
        (Model) =>
          class extends Model {
            fits(b, ignore, others) {
              const [a, o] = [b, others[0]].map(oracle.model.bounds);
              return a.x <= o.x2 && a.x2 >= o.x && a.z < o.z2 && a.z2 > o.z && a.y < o.y2 && a.y2 > o.y
                ? 'Space is occupied'
                : super.fits(b, ignore, others);
            }
          },
      ),
      { among: small },
    ),
  );
  fails(
    'B. two findings in the other order',
    B.builds(
      oracle,
      wrong(oracle, 'check', 'diagnose', (list) => [...list].reverse()),
      [1],
    ),
  );
  fails(
    'C. a reason that is not the reason',
    C.solver(
      oracle,
      wrong(oracle, 'snap', 'solve', (s) => ({ ...s, why: s.why.replace('stud', 'studs') })),
      [1],
    ),
  );
  fails(
    'D and E. a file written as version 2',
    D.sessions(
      oracle,
      model(
        (Model) =>
          class extends Model {
            serialize() {
              return { ...super.serialize(), version: 2 };
            }
          },
      ),
      [3],
      2,
    ),
  );
  fails(
    'E. a starter by another name',
    E.files(
      oracle,
      wrong(oracle, 'model', 'starter', (d) => ({ ...d, name: 'Other' })),
      { changes: {}, folders: [], starters: ['blank'] },
    ),
  );
  fails(
    'B. a list sorted in place',
    B.builds(
      oracle,
      wrong(oracle, 'bom', 'partsList', (list, bricks) => (bricks.reverse(), list)),
      [1],
    ),
  );
  fails(
    'D. a listener told before the edit is there',
    D.joins(
      oracle,
      model(
        (Model) =>
          class extends Model {
            restore(state) {
              this.listeners.forEach((fn) => fn());
              super.restore(state);
            }
          },
      ),
    ),
  );
  const kept = new WeakMap();
  fails(
    'D. an answer remembered for the list it was about',
    D.remembered(
      oracle,
      wrong(oracle, 'check', 'diagnose', (found, bricks) => {
        if (!kept.has(bricks)) kept.set(bricks, found);
        return kept.get(bricks);
      }),
    ),
  );
});
test('the comparator sees a key, an order, a length, a type, a sign, a gap and what is frozen, and says where', () => {
  const at = (want, got) => differ(want, got)?.path.join('.');
  assert.equal(at({ a: [1, { b: 2 }] }, { a: [1, { b: 3 }] }), 'a.1.b');
  assert.equal(at({ a: 1 }, { a: 1, b: undefined }), '');
  assert.equal(at({ a: 1, b: 2 }, { b: 2, a: 1 }), '');
  assert.equal(at([1, 2], [1, 2, 3]), '');
  assert.equal(at([0], [-0]), '0');
  assert.equal(at([1], ['1']), '0');
  assert.equal(at([null], [undefined]), '0');
  assert.equal(at(new Set([1, 2]), new Set([2, 1])), 'in order.0');
  assert.equal(at(new Map([['k', { v: 1 }]]), new Map([['k', { v: 2 }]])), 'entries.0.1.v');
  assert.equal(at([undefined], new Array(1)), '0.there');
  assert.equal(at({ a: Object.freeze([1]) }, { a: [1] }), 'a.frozen');
  assert.equal(differ({ a: [NaN, new Set([{ x: 1 }])] }, { a: [NaN, new Set([{ x: 1 }])] }), null);
  // Two answers that read the same and are not both the caller's own.
  const given = { list: [{ x: 1 }] };
  assert.deepEqual(shared({ rows: [{ x: 1 }] }, given), []);
  assert.deepEqual(shared({ rows: given.list }, given), ['rows is list']);
  assert.deepEqual(shared([given.list[0]], given), ['0 is 0']);
});

test('only the answers that were changed on purpose may differ, and only in the words they were given', () => {
  const problem = 'Count (gap) needs gap, which has a problem',
    noName = 'A parameter needs a name';
  assert.ok(meant('gap is not defined', problem));
  assert.ok(meant(" can't be a parameter name", noName));
  for (const [want, got] of [
    [problem, 'gap is not defined'],
    ['pitch is not defined', problem],
    ['gap is not defined', 'gap is missing'],
    ['gap needs pitch, which has a problem', problem],
    [null, problem],
    ["2x can't be a parameter name", noName],
    [noName, " can't be a parameter name"],
  ]) {
    assert.ok(!meant(want, got), `${want} / ${got}`);
    assert.notEqual(differ({ why: want }, { why: got }), null);
  }
});
