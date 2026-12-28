// The rows of the hierarchy panel.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Model, COLORS, PARTS } from '../dist/src/model.js';
import { tree } from '../dist/src/cad.js';
const c = COLORS[0][1],
  piece = (id, assembly, more = {}) => ({
    id,
    part: 'b11',
    x: 0,
    y: 0,
    z: 0,
    r: 0,
    color: c,
    ...(assembly && { assembly }),
    ...more,
  }),
  doc = (bricks, assemblies = [], features = []) => ({ bricks, assemblies, features });
const HOUSE = doc(
  [piece('a', 'walls'), piece('b'), piece('d', 'door'), piece('e', 'house'), piece('f', 'walls'), piece('g', 'car')],
  [
    { id: 'door', name: 'Door', parent: 'walls' },
    { id: 'house', name: 'House' },
    { id: 'walls', name: 'Walls', parent: 'house' },
    { id: 'car', name: 'Car' },
  ],
);
const brief = (rows) => rows.map((r) => `${'  '.repeat(r.depth)}${r.kind} ${r.name}: ${r.ids.join(' ')}`);
test('closed groups are one row each with every piece beneath them, and one row holds the loose pieces', () => {
  assert.deepEqual(tree(HOUSE), [
    {
      id: 'house',
      kind: 'group',
      name: 'House',
      depth: 0,
      ids: ['a', 'd', 'e', 'f'],
      open: false,
      locked: 'none',
      hidden: 'none',
    },
    { id: 'car', kind: 'group', name: 'Car', depth: 0, ids: ['g'], open: false, locked: 'none', hidden: 'none' },
    {
      id: null,
      kind: 'loose',
      name: 'Loose pieces',
      depth: 0,
      ids: ['b'],
      open: false,
      locked: 'none',
      hidden: 'none',
    },
  ]);
});
test('the loose pieces open to one row each, one deeper, and stay a row for all of them', () => {
  const rows = tree(HOUSE, { open: new Set([null]) });
  assert.deepEqual(brief(rows).slice(-2), ['loose Loose pieces: b', '  piece Brick 1 × 1: b']);
  assert.deepEqual(
    rows.map((r) => r.open),
    [false, false, true, false],
  );
});
test('an open group shows its groups and then its own pieces, one deeper', () => {
  assert.deepEqual(brief(tree(HOUSE, { open: new Set(['house', 'walls']) })), [
    'group House: a d e f',
    '  group Walls: a d f',
    '    group Door: d',
    '    piece Brick 1 × 1: a',
    '    piece Brick 1 × 1: f',
    '  piece Brick 1 × 1: e',
    'group Car: g',
    'loose Loose pieces: b',
  ]);
  const rows = tree(HOUSE, { open: new Set(['house', 'walls']) });
  assert.deepEqual(
    rows.filter((r) => r.open).map((r) => r.id),
    ['house', 'walls'],
  );
  assert.equal(rows.find((r) => r.kind === 'piece').id, 'a');
  assert.deepEqual(
    brief(tree(HOUSE, { open: new Set(['walls']) })).length,
    3,
    'open inside a closed group shows nothing',
  );
});
test('only a group is ever open', () => {
  const build = doc([piece('a', 'g')], [{ id: 'g', name: 'G' }], [{ id: 'f', name: 'F', sources: ['a'] }]);
  assert.deepEqual(
    tree(build, { open: new Set(['g', 'a', 'f']) }).map((r) => [r.kind, r.open]),
    [
      ['group', true],
      ['piece', false],
      ['pattern', false],
    ],
  );
});
test('groups are nested as deep as they go', () => {
  const chain = Array.from({ length: 8 }, (_, i) => ({ id: 'g' + i, name: 'G', ...(i && { parent: 'g' + (i - 1) }) }));
  assert.deepEqual(
    tree(doc([piece('a', 'g7')], chain), { open: new Set(chain.map((a) => a.id)) }).map((r) => r.depth),
    [0, 1, 2, 3, 4, 5, 6, 7, 8],
  );
});
test('locked and hidden are none, some or all of the pieces a row stands for', () => {
  const rows = tree(HOUSE, {
      hidden: new Set(['d', 'g']),
      locked: new Set(['a', 'd', 'e', 'f', 'b']),
      open: new Set(['house', 'walls']),
    }),
    of = (id) => rows.find((r) => r.id === id);
  assert.deepEqual(
    [of('house').hidden, of('walls').hidden, of('door').hidden, of('car').hidden],
    ['some', 'some', 'all', 'all'],
  );
  assert.deepEqual([of('house').locked, of('car').locked, of(null).locked], ['all', 'none', 'all']);
  assert.deepEqual([of('a').hidden, of('a').locked, of('e').hidden], ['none', 'all', 'none']);
});
test('without a set of locked pieces, a piece is locked when its field is exactly true', () => {
  const bricks = [
    piece('t', 'g', { locked: true }),
    piece('one', 'g', { locked: 1 }),
    piece('text', 'g', { locked: 'true' }),
    piece('no', 'g', { locked: false }),
  ];
  const state = (list) => tree(doc(list, [{ id: 'g', name: 'G' }]))[0].locked;
  assert.equal(state(bricks), 'some');
  assert.equal(state(bricks.slice(1)), 'none');
  assert.equal(state(bricks.slice(0, 1)), 'all');
});
test('a pattern is a row with its sources and copies, after the groups, and its copies are not loose', () => {
  const m = new Model();
  m.addMany([
    { part: 'b22', x: 0, y: 0, z: 0, r: 0, color: c },
    { part: 'b22', x: 0, y: 0, z: 4, r: 0, color: c },
    { part: 'b22', x: 0, y: 0, z: 8, r: 0, color: c },
  ]);
  const [s, g1, g2] = m.lastAdded;
  m.addPattern({ sources: [s], count: 3, x: 3, y: 0, z: 0, name: 'Row' });
  m.group([g1, g2], 'Pair');
  const copies = m.bricks.filter((b) => b.feature).map((b) => b.id),
    rows = tree(m, { hidden: new Set([copies[0]]) });
  assert.equal(copies.length, 2);
  assert.deepEqual(
    rows.map((r) => [r.kind, r.name, r.depth, r.ids]),
    [
      ['group', 'Pair', 0, [g1, g2]],
      ['pattern', 'Row', 0, [s, ...copies]],
      ['loose', 'Loose pieces', 0, [s]],
    ],
  );
  assert.equal(rows[1].id, m.features[0].id);
  assert.equal(rows[1].hidden, 'some');
});
test('a source a pattern names twice is in its row once', () => {
  const rows = tree(doc([piece('a')], [], [{ id: 'f', name: 'F', sources: ['a', 'a'] }]));
  assert.deepEqual(rows[0].ids, ['a']);
});
test('over random builds with patterns a pattern row is its sources and copies, and every other piece is in one top row', () => {
  let seed = 11,
    copies = 0;
  const rand = (n) => (seed = (seed * 48271) % 2147483647) % n;
  for (let round = 0; round < 40; round++) {
    const m = new Model();
    for (let i = 0; i < 25; i++)
      m.add({ part: 'b11', x: rand(28) - 14, y: rand(3) * 3, z: rand(28) - 14, r: rand(4), color: c });
    for (let i = 0; i < 3; i++) {
      const sources = m.bricks.filter((b) => !b.feature && rand(8) === 0).map((b) => b.id);
      if (sources.length) m.addPattern({ sources, count: 2 + rand(2), x: rand(5) - 2, y: 0, z: 1 + rand(3) });
      const ids = m.bricks.filter((b) => !b.feature && !b.assembly && rand(5) === 0).map((b) => b.id);
      if (ids.length) m.group(ids, 'G' + i);
    }
    const rows = tree(m),
      made = m.bricks.filter((b) => b.feature);
    copies += made.length;
    assert.deepEqual(
      rows
        .filter((r) => r.kind !== 'pattern')
        .flatMap((r) => r.ids)
        .sort(),
      m.bricks
        .filter((b) => !b.feature)
        .map((b) => b.id)
        .sort(),
    );
    for (const f of m.features)
      assert.deepEqual(
        [...rows.find((r) => r.id === f.id).ids].sort(),
        [...f.sources, ...made.filter((b) => b.feature === f.id).map((b) => b.id)].sort(),
      );
  }
  assert.ok(copies > 100, String(copies));
});
test('a group with nothing in it keeps its row, and is neither locked nor hidden', () => {
  const [row] = tree(doc([], [{ id: 'e', name: 'Empty' }]), { open: new Set(['e']) });
  assert.deepEqual(row, {
    id: 'e',
    kind: 'group',
    name: 'Empty',
    depth: 0,
    ids: [],
    open: true,
    locked: 'none',
    hidden: 'none',
  });
});
test('a build with nothing in it has no rows', () => assert.deepEqual(tree(doc([])), []));
test('a group whose parent is missing stands at the top, and a piece whose group is missing is loose', () => {
  assert.deepEqual(brief(tree(doc([piece('a', 'g'), piece('b', 'lost')], [{ id: 'g', name: 'G', parent: 'lost' }]))), [
    'group G: a',
    'loose Loose pieces: b',
  ]);
});
test('groups whose parents form a loop still end, with every piece in a row', () => {
  const loop = doc(
    [piece('a', 'x'), piece('b', 'y'), piece('d', 'under')],
    [
      { id: 'under', name: 'Under', parent: 'y' },
      { id: 'x', name: 'X', parent: 'y' },
      { id: 'y', name: 'Y', parent: 'x' },
      { id: 'self', name: 'Self', parent: 'self' },
    ],
  );
  const rows = tree(loop, { open: new Set(['x', 'y', 'under', 'self']) });
  assert.deepEqual(
    new Set(rows.filter((r) => r.kind === 'group').map((r) => r.id)),
    new Set(['x', 'y', 'under', 'self']),
  );
  assert.equal(rows.filter((r) => r.kind === 'group').length, 4);
  assert.deepEqual(new Set(tree(loop).flatMap((r) => r.ids)), new Set(['a', 'b', 'd']));
});
test('a chain of ten thousand groups is walked, open or closed', () => {
  const n = 10000,
    chain = Array.from({ length: n }, (_, i) => ({ id: 'g' + i, name: 'G', ...(i && { parent: 'g' + (i - 1) }) })),
    build = doc([piece('a', 'g' + (n - 1))], chain);
  assert.deepEqual(brief(tree(build)), ['group G: a']);
  assert.equal(tree(build, { open: new Set(chain.map((a) => a.id)) }).length, n + 1);
});
test('a deep closed group is walked once, however many pieces are at the bottom of it', () => {
  let looks = 0;
  const n = 1000,
    chain = Array.from({ length: n }, (_, i) => ({
      id: 'g' + i,
      name: 'G',
      get parent() {
        looks++;
        return i ? 'g' + (i - 1) : undefined;
      },
    })),
    bricks = Array.from({ length: n }, (_, i) => piece('p' + i, 'g' + (n - 1)));
  assert.equal(tree(doc(bricks, chain))[0].ids.length, n);
  assert.ok(looks < 10 * n, `${looks} looks at a parent`);
});
test('over random builds the rows hold every piece once and agree with what the model groups', () => {
  let seed = 7;
  const rand = (n) => (seed = (seed * 48271) % 2147483647) % n;
  for (let round = 0; round < 60; round++) {
    const m = new Model();
    for (let i = 0; i < 40; i++)
      m.add({
        part: PARTS[rand(PARTS.length)].id,
        x: rand(28) - 14,
        y: rand(6) * 3,
        z: rand(28) - 14,
        r: rand(4),
        color: c,
      });
    for (let i = 0; i < 6; i++) {
      const ids = m.bricks.filter(() => rand(6) === 0).map((b) => b.id);
      m.group([...new Set(ids.flatMap((id) => m.members(id)))], 'G' + i);
    }
    const before = JSON.stringify(m.serialize()),
      open = new Set(m.assemblies.filter(() => rand(2)).map((a) => a.id)),
      rows = tree(m, { open });
    assert.equal(JSON.stringify(m.serialize()), before);
    const top = rows.filter((r) => r.depth === 0);
    assert.deepEqual(top.flatMap((r) => r.ids).sort(), m.bricks.map((b) => b.id).sort());
    for (const r of top) if (r.kind === 'group') assert.deepEqual(r.ids, m.members(r.ids[0]));
    for (const r of rows.filter((o) => o.kind === 'group' && o.open)) {
      const at = rows.indexOf(r),
        end = rows.findIndex((o, i) => i > at && o.depth <= r.depth),
        inside = rows.slice(at + 1, end < 0 ? undefined : end).filter((o) => o.depth === r.depth + 1);
      assert.deepEqual(inside.flatMap((o) => o.ids).sort(), [...r.ids].sort(), 'what is inside adds up to the row');
    }
  }
});
