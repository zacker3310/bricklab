// The repairs Check offers: what each does to the build, that the finding is gone after it, and when there is none.
import test from 'node:test';
import assert from 'node:assert/strict';
import { COLORS, LIMIT, Model, PARTS, bounds, part } from '../dist/src/model.js';
import { diagnose } from '../dist/src/check.js';
import { makeRepair, repair, repairable } from '../dist/src/repair.js';

const C = COLORS.map((c) => c[1]);
const at = (id, part, x, y, z, more = {}) => ({ id, part, x, y, z, r: 0, color: C[0], ...more });
const open = (bricks, more = {}) => {
  const m = new Model({ gravity: false });
  m.replace({ format: 'bricklab', version: more.features ? 6 : 5, name: 'T', bricks, ...more });
  m.past.length = 0;
  return m;
};
const found = (m, code) => diagnose(m.bricks, m).find((f) => f.code === code);
const codes = (m) => diagnose(m.bricks, m).map((f) => f.code);
const spot = (m, id) => {
  const b = m.piece(id);
  return [b.part, b.x, b.y, b.z];
};
// How many pieces an edit moved, swapped, added or removed, by a look at the build before and after it.
const touched = (before, after) => {
  const stands = ({ id, part, x, y, z, r, dx = 0, dz = 0 }) => [id, [part, x, y, z, r, dx, dz].join()],
    was = new Map(before.map(stands)),
    now = new Map(after.map(stands));
  return [...new Set([...was.keys(), ...now.keys()])].filter((id) => was.get(id) !== now.get(id)).length;
};
// The number that a label begins with.
const told = ({ label }) => Number(/^\w+ (\d+) /.exec(label)?.[1]);
// Makes the repair of a finding as the studio does, and looks that it is one step that Undo takes back exactly.
function mend(m, code) {
  const before = JSON.stringify(m.serialize()),
    was = [...m.bricks],
    { revision } = m,
    fix = repair(m, found(m, code));
  assert.equal(JSON.stringify(m.serialize()), before, 'to work a repair out changes nothing');
  assert.equal(m.revision, revision);
  assert.ok(fix, `a repair of ${code}`);
  assert.equal(makeRepair(m, fix), null);
  assert.equal(m.undoLabel, fix.label);
  const after = m.serialize();
  if (code !== 'pattern') assert.equal(told(fix), touched(was, m.bricks), fix.label);
  m.undo();
  assert.equal(JSON.stringify(m.serialize()), before);
  assert.equal(m.undoLabel, null, 'one step');
  m.redo();
  assert.deepEqual(m.serialize(), after);
  return fix;
}

test('which findings may have a repair is told by their code alone', () => {
  const of = (code) => repairable({ code });
  assert.deepEqual(['floating', 'loose', 'cantilever', 'pattern'].map(of), [true, true, true, true]);
  assert.deepEqual(['weak', 'separate', 'parameter', 'pressed', 'toString'].map(of), Array(5).fill(false));
  const m = open([at('a', 'b24', 0, 0, 0), at('b', 'b24', 8, 0, 0)]);
  assert.equal(repair(m, found(m, 'separate')), null);
});

test('floating pieces drop to what is below them, and those that hold together stay so', () => {
  const m = open([
      at('base', 'b24', 0, 0, 0),
      at('a', 'b24', 0, 9, 0),
      at('on', 'b22', 1, 12, 0),
      at('far', 'p22', 10, 5, 0),
    ]),
    fix = mend(m, 'floating');
  assert.equal(fix.label, 'Drop 3 pieces');
  assert.deepEqual([fix.fixed, fix.of], [3, 3]);
  assert.deepEqual([spot(m, 'a')[2], spot(m, 'on')[2], spot(m, 'far')[2]], [3, 6, 0]);
  assert.equal(found(m, 'floating'), undefined);
});

test('a floating piece half a stud off has no place on a plate, and one on the bare table', () => {
  const pieces = [at('half', 'p22', 10, 5, 0, { dx: 10 }), at('whole', 'p22', 0, 5, 0)],
    m = open(pieces);
  assert.deepEqual([mend(m, 'floating').label, found(m, 'floating').ids], ['Drop 1 piece', ['half']]);
  const table = open(pieces, { plate: 0 });
  assert.equal(mend(table, 'floating').label, 'Drop 2 pieces');
});

test('a floating piece that is locked stays, and the others are still dropped', () => {
  const m = open([at('held', 'b24', 0, 9, 0, { locked: true }), at('free', 'b24', 8, 9, 0)]),
    fix = mend(m, 'floating');
  assert.deepEqual([fix.label, fix.fixed, fix.of], ['Drop 1 piece', 1, 2]);
  assert.deepEqual(found(m, 'floating').ids, ['held']);
  const only = open([at('held', 'b24', 0, 9, 0, { locked: true })]);
  assert.equal(repair(only, found(only, 'floating')), null);
});

test('the source of a linked pattern drops and its copies go with it, and copies alone cannot', () => {
  const { feature } = open([at('a', 'b22', 0, 6, 0)]).draftPattern({ sources: ['a'], count: 3, x: 4, y: 0, z: 0 });
  const n = open([at('a', 'b22', 0, 6, 0)]);
  assert.equal(n.batch({ features: [feature] }), null);
  n.past.length = 0;
  assert.equal(n.bricks.length, 3);
  const fix = mend(n, 'floating');
  assert.deepEqual([fix.fixed, fix.of], [3, 3]);
  assert.deepEqual(
    n.bricks.map((b) => b.y),
    [0, 0, 0],
  );
  // Stairs whose first step stands on the plate: the others follow the source, which is where it belongs.
  const up = open([at('a', 'b22', 0, 0, 0)]);
  assert.equal(up.batch({ features: [{ ...feature, y: '6' }] }), null);
  assert.equal(found(up, 'floating').ids.length, 2);
  assert.equal(repair(up, found(up, 'floating')), null);
});

test('loose pieces get plates in place of the tiles under them, of the same size and shape', () => {
  for (const [tile, plate] of Object.entries({
    t11: 'p11',
    t12: 'p12',
    t14: 'p14',
    t22: 'p22',
    t24: 'p24',
    tr22: 'rp22',
  })) {
    const m = open([
      at('tile', tile, 0, 0, 0, { r: 1, color: C[4], finish: 'transparent' }),
      at('on', 'b22', 0, 1, 0),
      at('other', tile, 9, 0, 9),
    ]);
    const fix = mend(m, 'loose');
    assert.equal(fix.label, 'Swap 1 tile for a plate');
    const now = m.piece('tile');
    assert.deepEqual([now.part, now.r, now.color, now.finish], [plate, 1, C[4], 'transparent']);
    assert.equal(m.piece('other').part, tile, 'a tile with nothing on it stays');
    assert.equal(found(m, 'loose'), undefined);
  }
  const two = open([at('l', 't22', 0, 0, 0), at('r', 't22', 2, 0, 0), at('on', 'b24', 0, 1, 0)]);
  assert.equal(mend(two, 'loose').label, 'Swap 2 tiles for plates');
});

test('a loose piece that no plate would hold is left, and it says how many are mended', () => {
  // One on a slope and one on a locked tile.
  const m = open([
      at('tile', 't22', 0, 0, 0),
      at('on', 'b22', 0, 1, 0),
      at('slope', 's22', 8, 0, 0),
      at('over', 'b22', 8, 3, 1),
      at('shut', 't22', -8, 0, 0, { locked: true }),
      at('top', 'b22', -8, 1, 0),
    ]),
    loose = found(m, 'loose').ids;
  assert.ok(loose.includes('on') && loose.includes('top'));
  const fix = mend(m, 'loose');
  assert.deepEqual([fix.label, fix.fixed, fix.of], ['Swap 1 tile for a plate', 1, loose.length]);
  assert.ok(!found(m, 'loose').ids.includes('on'));
  const shut = open([at('shut', 't22', -8, 0, 0, { locked: true }), at('top', 'b22', -8, 1, 0)]);
  assert.equal(repair(shut, found(shut, 'loose')), null);
});

// A post with a long piece on it that reaches out one way: along x for turn 0, along z for turn 1.
const reach = (r, back, y = 6, more = {}) => {
  const long = { r, color: C[3], ...more },
    end = back ? 5 : 0;
  return [
    ...Array.from({ length: y / 3 }, (_, i) => at(`post${i}`, 'b11', r ? 0 : end, i * 3, r ? end : 0)),
    at('beside', 'b11', r ? 1 : end, 0, r ? end : 1),
    at('long', 'b16', 0, y, 0, long),
  ];
};
test('a long overhang gets a support two studs long under its far end, whichever way it reaches', () => {
  for (const r of [0, 1])
    for (const back of [false, true])
      for (const y of [3, 6, 9]) {
        const m = open(reach(r, back, y)),
          before = codes(m);
        assert.ok(before.includes('cantilever'), `${r} ${back} ${y}`);
        const n = m.bricks.length,
          fix = mend(m, 'cantilever'),
          made = m.bricks.slice(n);
        assert.equal(made.length, y / 3);
        assert.equal(fix.label, `Add ${y / 3} piece${y === 3 ? '' : 's'} under 1 long overhang`);
        assert.ok(made.every((b) => b.color === C[3] && part(b.part).w * part(b.part).d === 2));
        // At the end away from the post.
        const ends = made.map((b) => (r ? bounds(b).z : bounds(b).x));
        assert.deepEqual(new Set(ends), new Set([back ? 0 : 4]));
        assert.equal(found(m, 'cantilever'), undefined);
        assert.deepEqual(
          codes(m).filter((c) => !before.includes(c)),
          [],
        );
      }
});

test('a support fills the odd plates, stands on what is there, and takes the finish of what it holds', () => {
  const m = open([
      at('post', 'b11', 0, 0, 0),
      at('cap', 'p11', 0, 3, 0),
      at('cap2', 'p11', 0, 4, 0),
      at('long', 'b16', 0, 5, 0, { finish: 'transparent' }),
    ]),
    fix = mend(m, 'cantilever');
  assert.deepEqual(
    fix.ops.add.map((b) => [b.part, b.y, b.finish]),
    [
      ['b12', 0, 'transparent'],
      ['p12', 3, 'transparent'],
      ['p12', 4, 'transparent'],
    ],
  );
  const on = open([
    at('post0', 'b11', 0, 0, 0),
    at('post', 'b11', 0, 3, 0),
    at('ground', 'b12', 4, 0, 0),
    at('long', 'b16', 0, 6, 0),
  ]);
  assert.deepEqual(
    mend(on, 'cantilever').ops.add.map((b) => [b.part, b.x, b.y]),
    [['b12', 4, 3]],
  );
});

test('there is no support where the ground is uneven, and none for a piece in a full build', () => {
  const uneven = open([
    at('post0', 'b11', 0, 0, 0),
    at('post', 'b11', 0, 3, 0),
    at('bump', 'b11', 5, 0, 0),
    at('long', 'b16', 0, 6, 0),
  ]);
  assert.equal(repair(uneven, found(uneven, 'cantilever')), null);
  const many = [];
  for (let i = 0; many.length < LIMIT - 2; i++)
    many.push(at(`f${i}`, 'p11', -24 + (i % 40), Math.floor(i / 800) * 1, 4 + (Math.floor(i / 40) % 20)));
  const full = open([at('post', 'b11', 0, 0, 0), at('long', 'b16', 0, 3, 0), ...many], { plate: 64, version: 4 });
  assert.equal(full.bricks.length, LIMIT);
  assert.equal(repair(full, found(full, 'cantilever')), null);
});

test('a pattern that cannot regenerate is dissolved, and its pieces stay where they are', () => {
  const m = open([at('a', 'b22', 0, 0, 0), at('row/1/0', 'b22', 4, 0, 0, { feature: 'row' })], {
      features: [{ id: 'row', name: 'Row', sources: ['a'], count: '2', x: 'pitch', y: '0', z: '0' }],
    }),
    places = m.bricks.map((b) => [b.x, b.y, b.z]),
    fix = mend(m, 'pattern');
  assert.equal(fix.label, 'Dissolve Row');
  assert.deepEqual(fix.ops, { patterns: [{ id: 'row', dissolve: true }] });
  assert.deepEqual(
    m.bricks.map((b) => [b.x, b.y, b.z]),
    places,
  );
  assert.equal(m.features.length, 0);
  assert.equal(found(m, 'pattern'), undefined);
});

test('the number in the label counts the copies that go with a source', () => {
  const m = open([at('tile', 't22', 0, 0, 0), at('on', 'b22', 0, 1, 0)]);
  assert.equal(
    m.batch({ features: [m.draftPattern({ sources: ['tile'], count: 3, x: 6, y: 0, z: 0 }).feature] }),
    null,
  );
  m.past.length = 0;
  assert.equal(mend(m, 'loose').label, 'Swap 3 tiles for plates');
});

test('a drop that brings warnings is offered and says for how many pieces', () => {
  // One lands on a tile, and one on the bare ground.
  const m = open([
      at('tile', 't22', 0, 0, 0),
      at('over', 'b22', 0, 9, 0),
      at('on', 'b22', 0, 12, 0),
      at('free', 'b22', 8, 9, 0),
    ]),
    was = diagnose(m.bricks, m).flatMap((f) => f.ids.map((id) => f.code + id)),
    fix = mend(m, 'floating'),
    warned = diagnose(m.bricks, m)
      .filter((f) => f.severity === 'warning')
      .flatMap((f) => f.ids.filter((id) => !was.includes(f.code + id)));
  assert.deepEqual([...new Set(warned)].sort(), ['on', 'over']);
  assert.equal(fix.brings, 2);
  const clean = open([at('a', 'b24', 0, 9, 0)]);
  assert.equal(mend(clean, 'floating').brings, 0);
});

// Small builds, each about one thing that a repair has to look at.
test('a repair looks at locks, copies, grip, half studs, uneven ground, the middle of a piece and new warnings', () => {
  const L = { locked: true },
    down = (id) => ({ id, patch: { y: 0 } }),
    swap = (id, part) => ({ id, patch: { part } }),
    cases = [
      [
        'what a locked piece holds stays with it',
        'floating',
        [at('held', 'b22', 0, 9, 0, L), at('under', 'b22', 0, 6, 0)],
        null,
      ],
      [
        'a locked piece is no floor that falls',
        'floating',
        [at('held', 't14', 1, 1, 1, L), at('free', 'p24', 2, 5, 0)],
        ['Drop 1 piece', { update: [down('free')] }],
      ],
      [
        'of a tile that is locked and one that is not, one is swapped',
        'loose',
        [at('shut', 't11', 3, 0, 0, L), at('tile', 't14', 2, 0, 1), at('on', 'p22', 3, 1, 0)],
        ['Swap 1 tile for a plate', { update: [swap('tile', 'p14')] }],
      ],
      [
        'a tile stays where a plate would run into a piece beside it',
        'loose',
        [
          at('a', 't24', 0, 0, 2),
          at('b', 't12', 0, 0, 0, { r: 1 }),
          at('half', 'b18', 3, 1, 2, { dx: 10, ...L }),
          at('on', 't24', 0, 1, 1, { r: 1 }),
        ],
        ['Swap 1 tile for a plate', { update: [swap('b', 'p12')] }],
      ],
      [
        'a swap that makes something else weak is none',
        'loose',
        [at('shut', 't14', 1, 1, 1, L), at('plate', 'p44', 2, 2, 1), at('tile', 't11', 1, 0, 1)],
        null,
      ],
      [
        'one unit is mended without another that would bring a warning',
        'loose',
        [
          at('low', 't22', 6, 0, 2),
          at('mid', 't22', 6, 1, 2),
          at('held', 'p24', 7, 2, 1, L),
          at('top', 't14', 6, 3, 1),
        ],
        ['Swap 1 tile for a plate', { update: [swap('low', 'p22')] }],
      ],
      [
        'a tile whose plate would hold nothing stays',
        'loose',
        [
          at('by', 't12', 3, 2, 2, { r: 1 }),
          at('mid', 't14', 1, 1, 1, { r: 1 }),
          at('arch', 'a16', 1, 2, 2, L),
          at('top', 't11', 1, 3, 0, L),
          at('far', 't14', 2, 0, 1),
          at('low', 't12', 1, 0, 2, { r: 1 }),
        ],
        ['Swap 2 tiles for plates', { update: [swap('low', 'p12'), swap('mid', 'p14')] }],
      ],
      [
        'a swap after which a piece that nobody named is held weakly is none',
        'loose',
        [
          at('a', 'p13', 2, 3, 1, { r: 1 }),
          at('b', 'n11a', 0, 2, 2, { r: 1, ...L }),
          at('wide', 'wc44', 2, 2, 0),
          at('tile', 't24', 4, 0, 1),
          at('c', 'p24', 4, 1, 2, { r: 1 }),
          at('d', 'p12', 4, 1, 0, { r: 1, ...L }),
        ],
        null,
      ],
      [
        'a support stands half a stud off with its piece',
        'cantilever',
        [at('long', 'b18', 2, 1, 1, { dx: 10 }), at('foot', 'j22', 1, 0, 1)],
        ['Add 1 piece under 1 long overhang', { add: [{ part: 'p12', y: 0, x: 8, z: 1, r: 0, color: C[0], dx: 10 }] }],
      ],
      [
        'no support where a tile makes the ground uneven',
        'cantilever',
        [
          at('long', 'b16', 0, 3, 2),
          at('tile', 't11', 4, 1, 2, L),
          at('foot', 'b24', 0, 0, 2, { r: 1 }),
          at('by', 't11', 0, 0, 0),
        ],
        null,
      ],
      [
        'a support stands under the middle of a wide end',
        'cantilever',
        [at('wide', 'p66', 3, 1, 2), at('cone', 'c11', 1, 2, 0), at('foot', 't12', 3, 0, 2, { r: 1 })],
        [
          'Add 2 pieces under 1 long overhang',
          {
            add: [
              { part: 'p12', y: 0, x: 8, z: 4, r: 1, color: C[0] },
              { part: 'p12', y: 0, x: 5, z: 7, r: 0, color: C[0] },
            ],
          },
        ],
      ],
    ];
  for (const [what, code, bricks, wanted] of cases) {
    const m = open(bricks, { plate: 0 }),
      fix = repair(m, found(m, code));
    assert.deepEqual(fix && [fix.label, fix.ops], wanted, what);
  }
  // A copy is not told where to go: it follows.
  const m = open([at('a', 'rp22', 3, 2, 2)], { plate: 0 });
  assert.equal(m.batch({ features: [m.draftPattern({ sources: ['a'], count: 2, x: 3, y: 0, z: 1 }).feature] }), null);
  assert.deepEqual(repair(m, found(m, 'floating')).ops, { update: [down('a')] });
});

test('of two broken patterns with one name, the one the finding is about is dissolved', () => {
  const row = (id, source) => ({ id, name: 'Row', sources: [source], count: '2', x: 'pitch', y: '0', z: '0' }),
    m = open(
      [
        at('a', 'b22', 0, 0, 0),
        at('one/1/0', 'b22', 4, 0, 0, { feature: 'one' }),
        at('b', 'b22', 0, 0, 8),
        at('two/1/0', 'b22', 4, 0, 8, { feature: 'two' }),
      ],
      { features: [row('one', 'a'), row('two', 'b')] },
    ),
    list = diagnose(m.bricks, m).filter((f) => f.code === 'pattern');
  assert.deepEqual(
    list.map((f) => repair(m, f).ops.patterns.map((p) => p.id)),
    [['one'], ['two']],
  );
});

test('a finding that no longer holds has no repair', () => {
  const m = open([at('a', 'b24', 0, 9, 0), at('b', 'b24', 8, 0, 0)]),
    was = found(m, 'floating');
  m.batch({ update: [{ id: 'a', patch: { y: 0 } }] });
  assert.equal(repair(m, was), null);
  m.batch({ remove: ['a'] });
  assert.equal(repair(m, was), null);
});

test('over random builds a repair that is offered works, names no piece it mended again and makes no new error', () => {
  let seed = 46;
  const rnd = (n) => (seed = (seed * 48271) % 2147483647) % n,
    offered = {},
    asked = {};
  let bringing = 0;
  for (let run = 0; run < 400; run++) {
    const m = open([], { plate: [0, 32, 48][run % 3], version: 4 });
    for (let i = 0; i < 14; i++) {
      // Every other build has tiles at its foot and long pieces over them.
      const some = run % 2 ? PARTS : PARTS.filter((p) => (i < 6 ? p.tile || p.h === 1 : p.w > 3 || p.d > 1)),
        p = some[rnd(some.length)];
      m.batch({
        add: [
          at('', p.id, rnd(12) - 6, run % 2 ? rnd(4) * (1 + rnd(3)) : i < 6 ? 0 : 1 + rnd(4), rnd(12) - 6, {
            id: undefined,
            r: rnd(4),
            color: C[rnd(C.length)],
            ...(rnd(6) === 0 && { locked: true }),
            ...(rnd(8) === 0 && { dx: 10 }),
          }),
        ].map(({ id, ...b }) => b),
      });
    }
    const all = diagnose(m.bricks, m),
      named = new Set(all.flatMap((f) => f.ids.map((id) => f.code + id)));
    for (const f of all) {
      asked[f.code] = (asked[f.code] || 0) + 1;
      const fix = repair(m, f);
      if (!fix) continue;
      assert.ok(repairable(f));
      offered[f.code] = (offered[f.code] || 0) + 1;
      const was = [...m.bricks];
      assert.equal(makeRepair(m, fix), null);
      assert.equal(told(fix), touched(was, m.bricks), `run ${run} ${fix.label}`);
      const now = diagnose(m.bricks, m),
        left = now.find((o) => o.code === f.code)?.ids.filter((id) => f.ids.includes(id)) ?? [];
      assert.equal(f.ids.length - left.length, fix.fixed, `run ${run} ${f.code}`);
      assert.ok(fix.fixed > 0);
      const worse = now
        .filter((o) => o.severity === 'error' || (o.severity === 'warning' && f.severity === 'warning'))
        .flatMap((o) => o.ids.filter((id) => !named.has(o.code + id)).map((id) => `${o.code} ${id}`));
      assert.deepEqual(worse, [], `run ${run} ${f.code}`);
      const warned = now
        .filter((o) => o.severity === 'warning')
        .flatMap((o) => o.ids.filter((id) => !named.has(o.code + id)));
      assert.equal(fix.brings, new Set(warned).size, `run ${run} ${f.code}`);
      if (fix.brings) bringing++;
      m.undo();
    }
  }
  assert.ok(bringing > 10, `${bringing} that bring a warning`);
  assert.ok(offered.floating > 50 && offered.loose > 10 && offered.cantilever > 5, JSON.stringify({ asked, offered }));
});

test('gravity on: what a repair moves or adds is held', () => {
  const m = open(reach(0, false));
  m.setGravity(true);
  m.past.length = 0;
  mend(m, 'cantilever');
  assert.equal(found(m, 'floating'), undefined);
});
