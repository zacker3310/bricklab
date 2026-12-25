// With gravity on, what an edit leaves without support is found by asking the pieces it can have touched, not by walking
// the whole build. heldSet() is that walk, and it is right by being simple: it starts from the plate and goes wherever
// one piece holds another. So everything the search says is held against it here, on builds made to be awkward and on
// thousands made from seeds.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  COLORS,
  bounds,
  columns,
  contacts,
  heldSet,
  loosened,
  neighbours,
  overlap,
  part,
  settle,
  sideFaces,
} from '../dist/src/model.js';
import { mirrored, moved, rotated } from '../dist/src/cad.js';
import { oracle, live, owned, ids, clock } from './identical/sides.js';
import { differ, outcome, show } from './identical/compare.js';
import { makers } from './identical/builds.js';
import { random } from './identical/random.js';

const HEX = COLORS.map((c) => c[1]);
const at = (part, x, y, z, more = {}) => ({ part, x, y, z, r: 0, color: HEX[0], ...more });
// A build written as { id: [part, x, y, z] }.
const laid = (list) => Object.entries(list).map(([id, [...where]]) => Object.freeze({ id, ...at(...where) }));
const inside = (b) => {
  const a = bounds(b);
  return a.x >= -16 && a.z >= -16 && a.x2 <= 16 && a.z2 <= 16 && a.y >= 0 && a.y2 <= 96;
};
// The pieces of a build that nothing holds, found by walking all of it.
function unheld(bricks) {
  const holding = heldSet(bricks, columns(bricks));
  return bricks.filter((b) => !holding.has(b));
}
// What comes loose when `taken` are taken from a build at rest and `put` are put in it: the answer of the search, after
// it has been found to be the one the walk of the whole build gives. `what` says which case it is, if it is not.
function ask(what, bricks, taken, put) {
  const gone = new Set(taken),
    after = [...bricks.filter((b) => !gone.has(b)), ...put],
    index = columns(after),
    { loose, asked } = loosened({ taken, put }, after, index),
    want = unheld(after),
    names = (list) => list.map((b) => b.id).sort();
  if (loose.size !== want.length || want.some((b) => !loose.has(b)))
    assert.deepEqual(names([...loose]), names(want), what());
  // A walk of the whole build looks at every piece once. The search never looks at a quarter more than that.
  if (asked > 1.25 * after.length + 1) assert.fail(`${what()}: ${asked} asked of ${after.length}`);
  return { loose, after, index };
}

// By hand. Each case is a build, the ids of the pieces taken from it, the pieces put in it, and the ids that come loose.
const RING = {
  // Eight links around a gap, each gripping the next by its side, on one post.
  ...{ post: ['b11', 0, 0, 0], a: ['l11g', 0, 3, 0], b: ['l11g', 1, 3, 0], c: ['l11g', 2, 3, 0], d: ['l11g', 2, 3, 1] },
  ...{ e: ['l11g', 2, 3, 2], f: ['l11g', 1, 3, 2], g: ['l11g', 0, 3, 2], h: ['l11g', 0, 3, 1] },
};
const LINKS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const BRIDGE = {
  ...{ near: ['b11', 0, 0, 0], near2: ['b11', 0, 3, 0], far: ['b11', 5, 0, 0], far2: ['b11', 5, 3, 0] },
  ...{ beam: ['b16', 0, 6, 0], load: ['b11', 3, 9, 0], hung: ['p11', 2, 5, 0], under: ['b11', 2, 2, 0] },
};
const CASES = [
  ['a loop of side grips, and the only piece under it', RING, ['post'], [], LINKS],
  [
    'the same loop on a second post as well',
    { ...RING, other: ['b11', 2, 0, 2] },
    ['post'],
    [],
    [], // Every link still leans on the other post, round one side of the loop or the other.
  ],
  ['the loop, and both posts', { ...RING, other: ['b11', 2, 0, 2] }, ['post', 'other'], [], LINKS],
  ['a link out of the loop, which leaves a chain', RING, ['c'], [], []],
  ['two links out of the loop, which cut it in two', RING, ['b', 'g'], [], ['c', 'd', 'e', 'f']],
  // Links in a row from the post, and a loop at the end of the row.
  [
    'a loop at the end of a row, and the row cut',
    { ...RING, x: ['l11g', 3, 3, 0], y: ['l11g', 4, 3, 0], z: ['l11g', 4, 3, 1], w: ['l11g', 3, 3, 1] },
    ['c', 'd'],
    [],
    ['w', 'x', 'y', 'z'],
  ],
  [
    'a piece held only from above, and what it hangs from',
    { post: ['b11', 0, 0, 0], arm: ['b14', 0, 3, 0], hung: ['b11', 3, 0, 0] },
    ['arm'],
    [],
    [], // It stands on the plate as well.
  ],
  [
    'a piece in the air held only from above, and what it hangs from',
    {
      post: ['b11', 0, 0, 0],
      post2: ['b11', 0, 3, 0],
      arm: ['b14', 0, 6, 0],
      hung: ['p11', 3, 5, 0],
      below: ['p11', 3, 4, 0],
    },
    ['arm'],
    [],
    ['below', 'hung'],
  ],
  [
    'the foot of the post that carries the arm they hang from',
    {
      post: ['b11', 0, 0, 0],
      post2: ['b11', 0, 3, 0],
      arm: ['b14', 0, 6, 0],
      hung: ['p11', 3, 5, 0],
      below: ['p11', 3, 4, 0],
    },
    ['post'],
    [],
    ['arm', 'below', 'hung', 'post2'],
  ],
  [
    'a piece held only from the side, and the piece it grips',
    { post: ['b11', 0, 0, 0], socket: ['h11a', 0, 3, 0], pin: ['n11a', 1, 3, 0], cap: ['t11', 1, 6, 0] },
    ['socket'],
    [],
    ['cap', 'pin'],
  ],
  ['two towers under one beam, and the foot of one', BRIDGE, ['near'], [], []],
  [
    'two towers under one beam, and the feet of both',
    BRIDGE,
    ['near', 'far'],
    [],
    ['beam', 'far2', 'hung', 'load', 'near2', 'under'],
  ],
  // Without its foot the upper brick of a tower hangs from the beam by its studs, which a tile has none of.
  [
    'the foot under a tile that only touched the beam',
    {
      ...BRIDGE,
      near2: ['b11', 0, 3, 0],
      beam: ['b16', 0, 7, 0],
      lid: ['t11', 0, 6, 0],
      far3: ['p11', 5, 6, 0],
      load: ['b11', 3, 10, 0],
      hung: ['p11', 2, 6, 0],
      under: ['b11', 2, 3, 0],
    },
    ['near2'],
    [],
    ['lid'],
  ],
  [
    'a taken piece whose place is filled in the same edit',
    BRIDGE,
    ['near', 'far'],
    [at('b11', 0, 0, 0, { id: 'new' }), at('b11', 5, 0, 0, { id: 'new2' })],
    [],
  ],
  [
    'a taken piece whose place is filled by one nothing can hang from',
    { post: ['b11', 0, 0, 0], arm: ['p14', 0, 3, 0], hung: ['p11', 3, 2, 0] },
    ['arm'],
    [at('t14', 0, 3, 0, { id: 'smooth' })],
    [], // A tile has a smooth top and grips what is under it by its own underside: what hangs is held by its own studs.
  ],
  [
    'a piece something hangs under turned smooth itself',
    { post: ['b11', 0, 0, 0], arm: ['p14', 0, 3, 0], hung: ['p11', 3, 2, 0], tail: ['p11', 3, 1, 0] },
    ['hung'],
    [at('t11', 3, 2, 0, { id: 'smooth' })],
    ['smooth', 'tail'],
  ],
  [
    'a selection that lands under what it held',
    BRIDGE,
    ['near', 'near2', 'far', 'far2'],
    [at('b11', 1, 0, 0, { id: 'n' }), at('b11', 1, 3, 0, { id: 'n2' })],
    [],
  ],
  [
    'a selection that lands beside what it held',
    BRIDGE,
    ['near', 'near2', 'far', 'far2'],
    [at('b11', 7, 0, 0, { id: 'n' }), at('b11', 7, 3, 0, { id: 'n2' })],
    ['beam', 'hung', 'load', 'under'],
  ],
  [
    'pieces put in the air, one on the other',
    { a: ['b11', 0, 0, 0] },
    [],
    [at('b11', 5, 9, 5, { id: 'one' }), at('b11', 5, 12, 5, { id: 'two' })],
    ['one', 'two'],
  ],
  [
    'pieces put on each other and on the build, top first',
    { a: ['b11', 0, 0, 0] },
    [],
    [at('b11', 0, 6, 0, { id: 'one' }), at('b11', 0, 3, 0, { id: 'two' })],
    [],
  ],
  ['everything taken', BRIDGE, Object.keys(BRIDGE), [], []],
  ['nothing taken', BRIDGE, [], [], []],
];
test('what comes loose, case by case', () => {
  for (const [what, build, taken, put, want] of CASES) {
    const bricks = laid(build);
    assert.deepEqual(unheld(bricks), [], `${what}: the build is at rest to begin with`);
    const { loose } = ask(
      () => what,
      bricks,
      bricks.filter((b) => taken.includes(b.id)),
      put.map(Object.freeze),
    );
    assert.deepEqual([...loose].map((b) => b.id).sort(), want, what);
  }
});

// Builds from seeds. Every other one comes from the families of the identity test: courses, heaps, towers, trees of side
// grips, spans and arms with chains hanging under them. The rest are made here.
const tools = makers(oracle);
const yard = () => {
  const out = [];
  return { out, lay: (...where) => out.push({ id: `y${out.length}`, ...at(...where) }) };
};
const families = [
  // Loops of side grips on a few posts: outlines and full squares of links, joined by rows.
  function rings(r) {
    const { out, lay } = yard(),
      taken = new Set(),
      y = 3 * r.between(1, 3),
      link = (x, z) => {
        if (!taken.has(x * 100 + z) && x >= -16 && z >= -16 && x < 16 && z < 16) lay('l11g', x, y, z);
        taken.add(x * 100 + z);
      };
    let x = r.between(-14, 0),
      z = r.between(-14, 6);
    for (let i = r.between(1, 5); i > 0; i--) {
      const [w, d, full] = [r.between(2, 5), r.between(2, 5), r.chance(0.3)];
      for (let i = 0; i < w; i++)
        for (let j = 0; j < d; j++) if (full || !i || !j || i === w - 1 || j === d - 1) link(x + i, z + j);
      const on = r.between(1, 4);
      if (i > 1) for (let i = 0; i < on; i++) link(x + w + i, z);
      x += w + on;
    }
    const links = [...out];
    for (const b of r.several(links, r.between(1, 4))) for (let i = 0; i < y; i += 3) lay('b11', b.x, i, b.z);
    for (const b of r.several(links, r.between(0, 6))) lay(r.pick(['p11', 'b11', 't11', 'b14']), b.x, y + 3, b.z);
    return out;
  },
  // Storeys of posts and long beams, those of one storey across those of the one below.
  function frames(r) {
    const { out, lay } = yard(),
      [x, z] = [r.between(-16, 8), r.between(-16, 8)],
      long = r.pick(['b18', 'b16', 'p16']),
      far = { b18: 7, b16: 5, p16: 5 }[long];
    let y = 0;
    for (let storey = r.between(1, 4); storey > 0; storey--) {
      for (let i = r.between(1, 3); i > 0; i--, y += 3)
        for (const [dx, dz] of [
          [0, 0],
          [far, 0],
          [0, far],
          [far, far],
        ])
          if (i > 1 || r.chance(0.8)) lay('b11', x + dx, y, z + dz);
      const { h } = part(long);
      for (let i = 0; i <= far; i += r.pick([far, far, 2, 3])) lay(long, x, y, z + i);
      y += h;
      for (let i = 0; i <= far; i += r.pick([far, far, 1, 2])) lay(long, x + i, y, z, { r: 1 });
      y += h;
    }
    return out;
  },
  // Walls one or two studs thick in running bond, with openings, and a corner where two of them meet.
  function walls(r) {
    const { out, lay } = yard(),
      tall = r.between(2, 9),
      [x, z] = [r.between(-16, 0), r.between(-16, 0)],
      wide = r.between(3, 7);
    for (let course = 0; course < tall; course++)
      for (let i = 0; i < wide; i++) {
        const off = course % 2;
        if (r.chance(0.88)) lay('b12', x + 2 * i + off, 3 * course, z);
        if (r.chance(0.88)) lay('b12', x, 3 * course, z + 1 + 2 * i + off, { r: 1 });
      }
    return out;
  },
  // Up to a few hundred pieces over much of the plate, laid in courses or dropped.
  function wide(r) {
    const n = r.pick([20, 40, 60, 400]),
      half = r.pick([5, 8, 12, 16]);
    return r.chance(0.5) ? tools.courses(r, n, { half, gaps: r.pick([0, 0.1, 0.3]) }) : tools.heap(r, n, { half });
  },
];
// A build of a seed at rest, its pieces frozen as the model's are. Those of the identity test are mostly cut down to a
// few dozen pieces: what is taken from under a small build shows as much, and the walk it is held against costs less.
function made(seed) {
  const r = random(seed),
    most = r.pick([r.between(1, 12), r.between(5, 25), r.between(20, 50), 400]),
    all = seed % 2 ? tools.build(seed).bricks.slice(0, most) : families[(seed / 2) % families.length](r),
    index = new Map(),
    clear = all.slice(0, 400).filter((b) => inside(b) && stands(index, b));
  return { r, bricks: settle(clear.map(Object.freeze)).bricks };
}
// Puts a piece in an index, unless it would overlap one that is there.
function stands(index, b) {
  const a = bounds(b);
  if (neighbours(b, index).some((o) => overlap(a, bounds(o)))) return false;
  for (const [k, list] of columns([b])) index.set(k, [...(index.get(k) || []), ...list]);
  return true;
}
// One of the pieces near the foot of a build, which more of it leans on, and those that stand together in one place.
const low = (r, bricks) => r.pick([...bricks].sort((a, b) => a.y - b.y).slice(0, Math.ceil(bricks.length / 6)));
function around(r, bricks) {
  const a = bounds(r.pick(bricks)),
    wide = r.between(0, 4),
    near = (from, to, from2, to2) => from <= to2 + wide && from2 <= to + wide;
  return bricks.filter((b) => {
    const o = bounds(b);
    return near(a.x, a.x2, o.x, o.x2) && near(a.z, a.z2, o.z, o.z2) && near(a.y, a.y2, o.y, o.y2);
  });
}
// An edit of that build: which pieces it takes, and which it puts in.
function invent(r, bricks) {
  const taken = r.weighted([
      [8, () => [r.pick(bricks)]],
      [8, () => [low(r, bricks)]],
      [5, () => r.several(bricks, r.between(2, 6))],
      [4, () => around(r, bricks)],
      [2, () => bricks.filter(() => r.chance(0.5))],
      [1, () => [...bricks]],
      [2, () => []],
    ])(),
    by = { x: r.between(-3, 3), y: r.pick([0, 0, 0, -3, -1, 1, 3]), z: r.between(-3, 3) },
    again = (b, more) => ({ ...b, id: `${b.id}+`, ...more }),
    put = r.weighted([
      [6, () => []],
      [5, () => taken.map((b) => again(b, { x: b.x + by.x, y: b.y + by.y, z: b.z + by.z }))],
      // Some of them back where they stood, as they were or turned or as another part.
      [3, () => taken.filter(() => r.chance(0.7)).map((b) => again(b))],
      [2, () => taken.map((b) => again(b, { r: (b.r + 1) % 4 }))],
      [2, () => taken.map((b) => again(b, { part: r.pick(['b11', 't11', 'p12', 'n11a', 'h11a', 'l11g', 't22']) }))],
      [2, () => taken.map((b) => again(b, tools.candidate(r, bricks)))],
    ])();
  for (let i = r.pick([0, 0, 0, 1, 2, 5]); i > 0; i--) put.push({ ...tools.candidate(r, bricks), id: `new${i}` });
  return { taken, put };
}
const SIDED = /^[nhl]\d/;
// SUPPORT_CASES asks for more of them.
const WANTED = Number(process.env.SUPPORT_CASES) || 20000,
  SEEDS = Number(process.env.SUPPORT_SEED) || 1;
test(`${WANTED} edits of builds at rest: what comes loose is what a walk of the whole build finds unheld`, (t) => {
  const count = { edits: 0, builds: 0, pieces: 0, most: 0, loose: 0, held: 0, sideways: 0, filled: 0, all: 0 };
  for (let seed = SEEDS; count.edits < WANTED; seed++) {
    const { r, bricks } = made(seed);
    if (!bricks.length) continue;
    assert.deepEqual(unheld(bricks), [], `seed ${seed}: the build is at rest`);
    count.builds++;
    count.pieces += bricks.length;
    count.most = Math.max(count.most, bricks.length);
    for (let i = 0; i < 20; i++) {
      const { taken, put } = invent(r, bricks),
        gone = new Set(taken),
        left = bricks.filter((b) => !gone.has(b)),
        index = columns(left),
        // A few edits put pieces through one another. No edit of the studio does, and nothing here depends on it.
        fine = put
          .filter((b) => part(b.part) && Number.isInteger(b.x) && Number.isInteger(b.r) && b.r >= 0 && b.r < 4)
          .filter((b) => inside(b) && (r.chance(0.03) || stands(index, b)))
          .map(Object.freeze),
        {
          loose,
          after,
          index: now,
        } = ask(
          () => `seed ${seed}, edit ${i}: ${taken.map((b) => b.id)} taken, ${JSON.stringify(fine)} put`,
          bricks,
          taken,
          fine,
        );
      count.edits++;
      if (loose.size) count.loose++;
      else if (left.length && taken.length) count.held++;
      if ([...loose].some((b) => SIDED.test(b.part) && contacts(b, now).beside.size)) count.sideways++;
      if (loose.size && loose.size === after.length) count.all++;
      if (!loose.size && fine.some((b) => taken.some((o) => o.x === b.x && o.y === b.y && o.z === b.z))) count.filled++;
    }
  }
  t.diagnostic(JSON.stringify(count));
  // What the edits have to have come to, or the comparison was about less than it says.
  const least = { loose: 0.3, held: 0.3, sideways: 0.05, filled: 0.05, all: 0.01 };
  for (const [what, share] of Object.entries(least))
    assert.ok(count[what] >= share * count.edits, `${what}: ${count[what]} of ${count.edits} edits`);
  assert.ok(count.most >= 300, `the largest build had ${count.most} pieces`);
});

// Whole editing sessions: the model next to the copy of it in tests/oracle-1, which settled the whole build at every
// edit. Both start from the same build at rest and do the same things, and after every step they hold the same and have
// said the same. The copy's count of the walks its edits made is put back by sides.js.
const LISTS = ['bricks', 'assemblies', 'parameters', 'features'];
const says = (m) => ({
  file: m.serialize(),
  edit: [m.gravity, m.revision, m.fallen, m.dissolved, [...m.lastAdded]],
  steps: [m.past.length, m.future.length, m.undoLabel, m.redoLabel],
});
function side({ model }) {
  const m = new model.Model({ gravity: true }),
    s = { m, heard: [], then: null };
  m.onChange(() => {
    s.heard.push(says(m));
    // Whoever is told of an edit may make another there and then.
    const { then } = s;
    s.then = null;
    then?.(m);
  });
  return s;
}
// Does one thing on both sides, which draw the same ids for it, and says what is different afterwards, if anything is.
function both(pair, stem, fn, walks = true) {
  const [want, got] = pair.map((s) => {
    const before = new Set(LISTS.flatMap((k) => s.m[k]));
    ids(stem);
    s.heard = [];
    const did = outcome(() => fn(s.m, s));
    s.then = null;
    return {
      ...{ did, ...says(s.m), heard: s.heard, walks: walks && s.m.supportPasses },
      same: LISTS.map((k) => s.m[k].map((o) => before.has(o))),
      frozen: s.m.bricks.every(Object.isFrozen),
    };
  });
  return { did: want.did, unlike: differ(want, got) };
}
// Another build on the plate, put there without the loader.
function opened(r) {
  let bricks = [];
  while (bricks.length < 4) ({ bricks } = made(r.int(1e6)));
  bricks = bricks.slice(0, 120);
  const parameters = [Object.freeze({ name: 'n', expr: '2' })],
    put = (m) => () => Object.assign(m, { bricks: [...bricks], assemblies: [], features: [], parameters });
  return ['another build', (m) => m.transaction(put(m), 'Another build')];
}
const fill = (m, bricks) => m.transaction(() => (m.bricks = [...bricks]), 'Fill');
// For each copy of a pattern, what it stands on. Not the pieces the patterns are made from, which take their copies along.
function footings(bricks, features) {
  const sources = new Set(features.flatMap((f) => f.sources)),
    copies = bricks.filter((b) => b.feature && b.y > 0),
    index = copies.length && columns(bricks);
  return copies
    .map((b) => [...contacts(b, index).below].filter((o) => !o.feature && !sources.has(o.id)).map((o) => o.id))
    .filter((ids) => ids.length);
}
// The next thing a session does: what it is called, and how it is done to a model. `odd` sessions have a caller of their
// own, who puts pieces in the list that no edit of the studio and no file can, and takes their ids from them.
function invented(r, m, odd) {
  const { bricks, features } = m,
    one = r.chance(0.5) ? r.pick(bricks) : low(r, bricks),
    some = r.chance(0.5) ? around(r, bricks) : r.several(bricks, r.between(2, 8)),
    names = some.map((b) => b.id),
    by = { x: r.between(-2, 2), y: r.pick([0, 0, 0, 0, -3, -1, 1, 3]), z: r.between(-2, 2) },
    [{ patch }] = moved([one], by),
    added = tools.candidate(r, bricks),
    list = [tools.candidate(r, bricks), added, tools.candidate(r, bricks)].slice(r.int(3)),
    another = { part: r.pick(['b11', 'b12', 'b14', 'p11', 'p22', 't11', 't22', 'n11a', 'h11a', 'l11g', 's22']) },
    color = r.pick(HEX),
    taken = { remove: names },
    changed = { update: r.pick([moved(some, by), rotated(some), mirrored(some, r.pick(['x', 'z']))]) },
    mixed = { remove: names.slice(1), add: list, update: names[0] === one.id ? [{ id: one.id, patch }] : [] },
    ops = r.pick([taken, changed, mixed]),
    pattern = features.length ? r.pick(features).id : 'none',
    feet = r.pick(footings(bricks, features)),
    // Beside the piece it is made from or on top of it, where a copy has a chance to stand.
    source = r.pick(bricks),
    { x, x2, z, z2, h } = bounds(source),
    [ax, ay, az] = r.pick([
      [x2 - x, 0, 0],
      [x - x2, 0, 0],
      [0, 0, z2 - z],
      [0, 0, z - z2],
      [0, h, 0],
      [0, h, 0],
    ]),
    along = { count: r.pick(['2', '3', 'n', 'n + 1']), x: `${ax}`, y: `${ay}`, z: `${az}` },
    [on, times] = [!m.gravity, r.between(1, 4)],
    renamed = { ...patch, id: r.pick([r.pick(bricks).id, 'new', undefined]) },
    again = (fn) => Array.from({ length: times }, fn),
    mine = byHand(r, m, added, odd);
  // With gravity off a session does a few things, and then switches it on again.
  if (on && r.chance(0.4)) return ['gravity on', (x) => x.setGravity(true)];
  return r.weighted([
    [14, ['one taken', (x) => x.remove(one.id)]],
    [12, ['one moved', (x) => x.update(one.id, patch)]],
    [5, ['one turned', (x) => x.update(one.id, { r: (one.r + 1) % 4 })]],
    [6, ['one made another part', (x) => x.update(one.id, another)]],
    [3, ['one painted', (x) => x.update(one.id, { color })]],
    [8, ['some taken', (x) => x.batch(taken, 'Cut')]],
    [14, ['some moved, turned or mirrored', (x) => x.batch(changed, 'Move', 'nudge')]],
    [5, ['some taken, one moved and some added', (x) => x.batch(mixed, 'Mixed')]],
    [8, ['one added', (x) => x.add(added)]],
    [4, ['some added', (x) => x.addMany(list)]],
    [features.length ? 6 : 14, ['a pattern', (x) => x.addPattern({ sources: [source.id], ...along })]],
    [4, ['a pattern changed', (x) => x.editPattern(pattern, along)]],
    [feet ? 25 : 0, ['what a copy stands on taken', (x) => x.batch({ remove: feet }, 'Cut')]],
    [2, ['what patterns count with', (x) => x.setParameters([{ name: 'n', expr: String(times) }])]],
    [1, ['a pattern let go', (x) => x.dissolvePattern(pattern)]],
    [3, ['some grouped', (x) => x.group(names, 'Some')]],
    [1, ['a group let go', (x) => x.ungroup(x.assemblies[0]?.id)]],
    [8, ['undo', (x) => again(() => x.undo())]],
    [5, ['redo', (x) => again(() => x.redo())]],
    [3, ['gravity', (x) => x.setGravity(on)]],
    [
      6,
      [
        'questions',
        (x) => [x.check(ops), x.valid(added), x.valid(added, one.id), x.valid({ ...one, ...patch }, one.id)],
      ],
    ],
    [3, ['two edits in one', (x) => x.transaction(() => void (x.remove(one.id), x.batch(changed, 'Move')), 'Both')]],
    [
      3,
      [
        'an edit that breaks off half way',
        (x) =>
          x.transaction(() => {
            x.remove(one.id);
            x.batch(changed, 'Move');
            throw Error('half way');
          }, 'Broken'),
      ],
    ],
    [
      4,
      [
        'an edit, and another by whoever is told of it',
        (x, s) => {
          s.then = (told) => told.batch(taken, 'Told');
          return x.update(one.id, patch);
        },
      ],
    ],
    [odd ? 4 : 0, ['one moved and given the id of another, a new one or none', (x) => x.update(one.id, renamed)]],
    // What a caller's own function does is not known beforehand, so the build is walked after it.
    [odd ? 12 : 2, ['pieces put in by hand', (x) => x.transaction(() => void x.bricks.push(...mine(x)), 'By hand')]],
  ]);
}
// Pieces a caller puts in a model's list itself. An odd one puts in what no edit would: a piece where another one is, a
// second piece with the id of one that is there, a piece that is there already, and a post beyond the plate that holds a
// piece on its edge by the side.
function byHand(r, m, added, odd) {
  const sound = part(added.part) && [added.x, added.y, added.z, added.r].every(Number.isInteger) && inside(added),
    clear = sound && !m.bricks.some((b) => overlap(bounds(b), bounds(added))),
    [{ id }, along, x, { revision }] = [r.pick(m.bricks), r.between(-16, 15), r.pick(['x', 'z']), m],
    b = Object.freeze({ ...added, r: added.r & 3, id: `hand${revision}` }),
    one = () => (clear ? [b] : []);
  if (!odd) return one;
  return r.pick([
    one,
    () => (sound ? [b] : []),
    () => (clear ? [Object.freeze({ ...b, id })] : []),
    (m) => [m.piece(id)],
    () => beyond(`edge${revision}`, along, x),
  ]);
}
// A post and a pin just outside the plate, and a socket just inside it that nothing but the pin holds.
function beyond(id, along, x = 'x') {
  const z = x === 'x' ? 'z' : 'x',
    turnedTo = (part, kind, face) => [0, 1, 2, 3].find((r) => sideFaces(at(part, 0, 0, 0, { r }))[kind].has(face)),
    one = (n, part, out, y, r = 0) => Object.freeze({ id: id + n, ...at(part, 0, y, 0, { [x]: out, [z]: along, r }) });
  return [
    one('post', 'b11', 16, 0),
    one('pin', 'n11a', 16, 3, turnedTo('n11a', 'studs', `${x}-`)),
    one('socket', 'h11a', 15, 3, turnedTo('h11a', 'holes', `${x}+`)),
  ];
}
// Whether an index has the same pieces in the same cells as one made afresh. In which order a cell lists them may differ.
function sameCells(kept, list, what, model = live.model) {
  const fresh = model.columns(list);
  assert.equal(kept.size, fresh.size, `${what}: how many cells the kept index has`);
  for (const [k, want] of fresh) {
    const got = new Set(kept.get(k));
    assert.ok(got.size === kept.get(k)?.length && got.size === want.length, `${what}: how many pieces cell ${k} has`);
    assert.ok(
      want.every((b) => got.has(b)),
      `${what}: which pieces cell ${k} has`,
    );
  }
}
function session(seed, steps, count, odd) {
  const r = random(seed),
    look = random(seed + 1e6),
    pair = [oracle, live].map(side),
    [old, m] = pair.map((s) => s.m);
  let time = 0,
    index = null;
  for (let i = 0; i < steps; i++) {
    const [what, fn] = !i || old.bricks.length < 4 ? opened(r) : invented(r, old, odd),
      where = `seed ${seed}, step ${i}, ${what}`,
      { dissolved } = m;
    clock((time += r.pick([40, 40, 2000])));
    const { did, unlike } = both(pair, `${seed}.${i}.`, fn, !odd);
    assert.ok(!unlike, `${where}: ${unlike && show(unlike, 2000)}`);
    if (m.gravity) assert.deepEqual(unheld(m.bricks), [], `${where}: something is left in the air`);
    // Every edit asks for the index before it changes anything, so what is kept is one edit behind, or more.
    if (m.cellIndex) sameCells(m.cellIndex.map, m.cellIndex.list, where);
    const cells = look.chance(0.2) && m.restingCells();
    if (cells) sameCells(cells, m.bricks, where);
    count.steps++;
    if (typeof did.returned === 'string') count.refused++;
    if (did.threw) count.broken++;
    if (m.fallen) count.fell++;
    if (m.dissolved && !dissolved) count.dissolved++;
    if (!m.gravity) count.floating++;
    if (index && m.cellIndex?.map === index) count.kept++;
    index = m.cellIndex?.map;
  }
}
// SUPPORT_SESSIONS and SUPPORT_STEPS make them more and longer.
const SESSIONS = Number(process.env.SUPPORT_SESSIONS) || 40,
  STEPS = Number(process.env.SUPPORT_STEPS) || 60;
for (const odd of [false, true])
  test(`${SESSIONS} sessions of ${STEPS} steps${odd ? ' on builds no edit can make' : ''} go as they did when every edit settled the whole build`, (t) => {
    const count = { steps: 0, refused: 0, broken: 0, fell: 0, dissolved: 0, floating: 0, kept: 0 };
    owned(() => {
      for (let i = 0; i < SESSIONS; i++) session(SEEDS + i + (odd ? 5e5 : 0), STEPS, count, odd);
    });
    t.diagnostic(JSON.stringify(count));
    const least = { refused: 0.1, broken: 0.01, fell: 0.1, dissolved: 0.0002, floating: 0.02, kept: odd ? 0.1 : 0.7 };
    for (const [what, share] of Object.entries(least))
      assert.ok(count[what] >= share * count.steps, `${what}: ${count[what]} of ${count.steps} steps`);
  });

// By hand, on both sides: a build, one thing done to it, and where the pieces that fell end up.
//
// PINNED stands on a post and has a pin to the side. ARMED is as low as it and has an arm on its lid and a socket the pin
// fits into. When the post goes, the one that comes first in the list has its turn to fall first. If that is ARMED, it
// cannot fall yet, and then the pin comes down beside its socket and holds it. In STUCK the pinned one lies on a plug as
// well, which has to go down before either of them can, so all this happens a step later.
const PINNED = {
  ...{ post: ['b11', 0, 0, 0], stand: ['b11', 0, 3, 0], stand2: ['p11', 0, 6, 0], pin: ['n11a', 0, 7, 0, { r: 2 }] },
  ...{ lid: ['t11', 0, 10, 0] },
};
const STUCK = {
  ...{ ...PINNED, stand2: ['p12', -1, 6, 0], plug: ['t11', -1, 5, 0], under: ['p11', -1, 4, 0] },
  ...{ under2: ['p11', -1, 3, 0], under3: ['b11', -1, 0, 0] },
};
const ARMED = {
  ...{ arm: ['p13', 0, 11, 0], top: ['p11', 2, 10, 0], leg: ['b11', 2, 7, 0], leg2: ['b11', 2, 4, 0] },
  ...{ sole: ['p12', 1, 3, 0], socket: ['h11a', 1, 4, 0, { r: 2 }] },
};
const LOWERED = { stand: 0, stand2: 3, pin: 4, lid: 7 };
const FOLLOWED = { arm: 8, top: 7, leg: 4, leg2: 1, sole: 0, socket: 1 };
const EDITS = [
  [
    'a stack lands where the piece taken from under it stood',
    { a: ['b22', 0, 0, 0], b: ['b22', 0, 3, 0], c: ['b22', 0, 6, 0], d: ['b11', 0, 9, 0], far: ['b22', 9, 0, 9] },
    (m) => m.remove('b'),
    { c: 3, d: 6 },
  ],
  [
    'a stack falls past the place of the taken one, on another piece',
    { a: ['p11', 0, 0, 0], b: ['b11', 0, 1, 0], c: ['b14', 0, 4, 0], d: ['b11', 3, 0, 0], e: ['t11', 3, 7, 0] },
    (m) => m.batch({ remove: ['a', 'b'] }),
    { c: 3, e: 6 },
  ],
  ['a loop of side grips falls as one', RING, (m) => m.remove('post'), Object.fromEntries(LINKS.map((id) => [id, 0]))],
  [
    // The table is caught by the low post, and what is left of the leg under it goes on to the plate.
    'one group is caught on the way and another falls on',
    {
      ...{ leg: ['b11', 0, 0, 0], shin: ['t11', 0, 3, 0], table: ['b14', 0, 4, 0], post: ['p11', 3, 0, 0] },
      ...{ on: ['p11', 3, 1, 0], cup: ['b11', 1, 7, 0] },
    },
    (m) => m.remove('leg'),
    { shin: 0, table: 2, cup: 5 },
  ],
  [
    // The arm rests on the lid and cannot fall before it. By then the pin has come down beside the socket and holds it.
    'a group that nothing holds is caught by the side before it has moved',
    {
      ...{
        post: ['b11', 0, 0, 0],
        stand: ['b11', 0, 3, 0],
        stand2: ['p11', 0, 6, 0],
        pin: ['n11a', 0, 7, 0, { r: 2 }],
      },
      ...{ lid: ['t11', 0, 10, 0], arm: ['p13', 0, 11, 0], top: ['p11', 2, 10, 0], leg: ['b11', 2, 7, 0] },
      ...{ foot: ['p12', 1, 6, 0], socket: ['h11a', 1, 3, 0, { r: 2 }] },
    },
    (m) => m.batch({ remove: ['stand', 'stand2'] }),
    { pin: 3, lid: 6 },
  ],
  [
    'of two groups of one height the first in the list has its turn first, and is caught',
    { ...ARMED, ...PINNED },
    (m) => m.remove('post'),
    LOWERED,
  ],
  [
    'of two groups of one height the first in the list has its turn first, and makes room for the other',
    { ...PINNED, ...ARMED },
    (m) => m.remove('post'),
    { ...LOWERED, ...FOLLOWED },
  ],
  [
    'the same a step later, and the first is caught',
    { ...ARMED, ...STUCK },
    (m) => m.batch({ remove: ['post', 'under', 'under2', 'under3'] }),
    { plug: 0, ...LOWERED },
  ],
  [
    'the same a step later, and the first makes room for the other',
    { ...STUCK, ...ARMED },
    (m) => m.batch({ remove: ['post', 'under', 'under2', 'under3'] }),
    { plug: 0, ...LOWERED, ...FOLLOWED },
  ],
  [
    'a piece moved away and what it held',
    { a: ['b22', 0, 0, 0], b: ['b22', 0, 3, 0] },
    (m) => m.update('a', { x: 8 }),
    { b: 0 },
  ],
  [
    'a piece moved to where what it held is held again',
    { a: ['b11', 0, 0, 0], b: ['b14', 0, 3, 0] },
    (m) => m.update('a', { x: 3 }),
    {},
  ],
  [
    'a piece made lower than the gap it filled',
    { a: ['b22', 0, 0, 0], b: ['b22', 0, 3, 0] },
    (m) => m.update('a', { part: 'p22' }),
    { b: 1 },
  ],
  [
    'both feet of a bridge swapped in one step',
    BRIDGE,
    (m) => m.batch({ update: [{ id: 'near', patch: { x: 5 } }, { id: 'far', patch: { x: 0 } }] }), // prettier-ignore
    {},
  ],
  [
    'a selection turned smooth, and what hung from it',
    {
      post: ['b11', 0, 0, 0],
      arm: ['p14', 0, 3, 0],
      hung: ['p11', 3, 2, 0],
      tail: ['p11', 3, 1, 0],
      cup: ['b11', 1, 4, 0],
    },
    (m) => m.remove('arm'),
    { cup: 0, hung: 1, tail: 0 },
  ],
];
test('what falls when a piece goes, how far, and which pieces stay the objects they were', () => {
  for (const [what, build, edit, want] of EDITS) {
    const bricks = laid(build),
      [then, now] = [oracle, live].map(({ model }) => {
        const m = new model.Model({ gravity: true });
        fill(m, bricks);
        assert.equal(m.fallen, 0, `${what}: the build is at rest to begin with`);
        edit(m);
        return m;
      }),
      fell = (m) => {
        const was = new Map(bricks.map((b) => [b.id, b]));
        return m.bricks.filter((b) => was.get(b.id).x === b.x && b.y < was.get(b.id).y).map((b) => [b.id, b.y]);
      };
    assert.deepEqual(Object.fromEntries(fell(now)), want, what);
    assert.equal(now.fallen, Object.keys(want).length, what);
    assert.deepEqual([now.bricks, now.fallen], [then.bricks, then.fallen], what);
    for (const b of now.bricks)
      assert.equal(
        bricks.includes(b),
        then.bricks[now.bricks.indexOf(b)] === b,
        `${what}: ${b.id} is the object it was`,
      );
  }
});

// Lists that only a caller can hand over: pieces beyond the plate's edge, in one another, twice in the list, two under
// one id. A piece beyond the edge grips one on the edge by the side, and the one on the edge knows nothing of it.
const ROUGH = [
  { tile: ['t22', 14, 0, 12], socket: ['h11a', 15, 3, 13], pin: ['n11a', 16, 3, 13] },
  { tile: ['t22', 6, 0, 14], socket: ['h11a', 7, 3, 15], pin: ['n11a', 7, 3, 16] },
];
function rough(r) {
  const [low, high, x, z] = r.pick([
    [-18, -14, 'x', 'z'],
    [13, 17, 'x', 'z'],
    [-18, -14, 'z', 'x'],
    [13, 17, 'z', 'x'],
  ]);
  return Array.from({ length: r.between(2, 12) }, (_, i) =>
    Object.freeze({
      id: `p${r.chance(0.95) ? i : 0}`,
      ...at(r.pick(['l11g', 'l11g', 'n11a', 'h11a', 'b11', 'p11', 't11', 'b12', 'p22']), 0, r.between(0, 7), 0),
      ...{ [x]: r.between(low, high), [z]: r.between(0, 3), r: r.int(4) },
    }),
  ).flatMap((b) => (r.chance(0.03) ? [b, b] : [b]));
}
test('what falls lands where it did, in lists no edit can make as well', () => {
  let fell = 0;
  const same = (what, bricks) => {
    const [then, now] = [oracle, live].map(({ model }) => model.settle([...bricks])),
      unlike = differ(then, now);
    assert.ok(!unlike, `${what}: ${unlike && show(unlike)}`);
    assert.ok(
      then.bricks.every((b, i) => (b === bricks[i]) === (now.bricks[i] === bricks[i])),
      `${what}: which pieces stay the objects they were`,
    );
    fell += now.fallen > 0;
  };
  // The socket is caught by the tile, and the pin, which nothing holds, goes on to the ground.
  for (const [i, build] of ROUGH.entries()) {
    same(`by hand, ${i}`, laid(build));
    assert.deepEqual(
      settle(laid(build)).bricks.map((b) => b.y),
      [0, 1, 0],
    );
  }
  for (let seed = SEEDS; seed < SEEDS + 5000; seed++) same(`seed ${seed}`, rough(random(seed)));
  assert.ok(fell > 4000, `${fell} of 5000 fell`);
});

// A patch can give a piece the id of another one. Nothing in the studio does that, and what it leaves is as it was, down
// to the number that fell, which goes by the ids: of two pieces that share one, the later in the list speaks for both.
test('an edit that gives a piece the id of another one counts what fell as it did', () => {
  const build = laid({
    ...{ first: ['b11', 9, 0, 9], a: ['b11', 0, 0, 0], b: ['b11', 0, 3, 0], c: ['b11', 0, 6, 0] },
    ...{ last: ['b11', 5, 0, 5] },
  });
  for (const [what, edit, fallen] of [
    ['a later one', (m) => m.batch({ remove: ['a'], update: [{ id: 'last', patch: { id: 'b' } }] }), 1],
    ['an earlier one', (m) => m.batch({ remove: ['a'], update: [{ id: 'first', patch: { id: 'b' } }] }), 3],
    ['the one that moves away', (m) => m.update('a', { x: 3, id: 'c' }), 3],
    ['the same in a batch', (m) => m.batch({ update: [{ id: 'a', patch: { x: 3, id: 'c' } }] }), 3],
    ['an id nobody has', (m) => m.update('a', { x: 3, id: 'new' }), 2],
  ]) {
    const [then, now] = [oracle, live].map(({ model }) => {
      const m = new model.Model({ gravity: true });
      fill(m, build);
      assert.equal(edit(m), null, what);
      return says(m);
    });
    assert.deepEqual(now, then, what);
    assert.equal(now.edit[2], fallen, what);
  }
});

// What an edit costs is counted, because a count is the same on every machine: how many pieces were looked up to see what
// holds them or what they hold. The plate and the limit hold a build to 4,000 pieces, so how the work grows with the build is
// asked of a copy of the model with both lifted, as tools/bench-model.mjs lifts them, and with a tally of how often a piece
// is looked up, how often a search goes on to what holds one, how often a cell index is made from a list, and how many
// pieces of a list are sorted into the same and the changed. `left` is how often it may still ask where a piece lies
// before that fails.
async function roomy() {
  const file = new URL('../dist/src/model.js', import.meta.url);
  let source = readFileSync(file, 'utf8');
  for (const [from, to, times] of [
    ['LIMIT = 4000', 'LIMIT = 1e9', 1],
    ['SIZE = 32', 'SIZE = 256', 1],
    ['LOW = -SIZE / 2', 'LOW = -128', 1],
    ['HIGH = SIZE / 2', 'HIGH = 128', 1],
    ...['params', 'parts', 'shape', 'instructions'].map((name) => [
      `'./${name}.js'`,
      JSON.stringify(new URL(`./${name}.js`, file).href),
      1,
    ]),
    [
      'export function contacts(b, index) {',
      'export const tally = { looks: 0, meets: 0, made: 0, sorted: 0, left: Infinity };\n$&\n  tally.looks++;',
      1,
    ],
    ['export function bounds(b) {', "$&\n  if (!tally.left--) throw Error('cut off');", 1],
    ['  return { gone: [...gone], come };', '  tally.sorted += from.length - end - start;\n$&', 1],
    ['export function columns(bricks, look = null) {', '$&\n  tally.made++;', 1],
    ['const holdersAmong = ({ below, gripAbove, beside }) =>', '$& (tally.meets++, 0) ||', 1],
  ]) {
    assert.equal(source.split(from).length - 1, times, `"${from}" in model.js`);
    source = source.split(from).join(to.replace('$&', from));
  }
  return import(`data:text/javascript,${encodeURIComponent(source)}`);
}
// Layers of 2 x 2 bricks, every other one a stud across, on a field `half` studs to each side of the middle.
function layers(n, half) {
  const out = [];
  for (let y = 0; out.length < n; y += 3)
    for (let x = -half + (y % 2); x + 2 <= half; x += 2)
      for (let z = -half + (y % 2); z + 2 <= half && out.length < n; z += 2)
        out.push(Object.freeze({ id: `${x},${y},${z}`, ...at('b22', x, y, z) }));
  return out;
}
const lib = await roomy();
const resting = (bricks) => {
  const m = new lib.Model({ gravity: true });
  fill(m, bricks);
  assert.equal(m.fallen, 0, 'the build is at rest to begin with');
  return m;
};
// How many pieces an edit asked about, after a look at the tally: the model says all of them, walks no build, and goes past
// no piece twice, or a tall tower with many pieces on it would cost far more than the number says.
function price(m, edit) {
  const [asked, walks, { looks, meets }] = [m.supportAsked, m.supportPasses, { ...lib.tally }],
    refused = edit(m) ?? null;
  assert.equal(refused, null);
  assert.equal(m.supportPasses, walks, 'the whole build was walked');
  assert.equal(m.supportAsked - asked, lib.tally.looks - looks, 'supportAsked is not how many were looked up');
  assert.ok(lib.tally.meets - meets <= lib.tally.looks - looks, 'a search went by a piece again');
  return m.supportAsked - asked;
}

// Two builds whose search can go a long way round. `slab` is eight layers of links that grip each other by the side, 256
// to a layer, all on one post. `posts` is 64 posts a few studs apart, each of up to 32 bricks, 2,000 in all.
const slab = () => [
  Object.freeze({ id: 'post', ...at('b11', 0, 0, 0) }),
  ...layers(256, 16).flatMap((b, i) =>
    Array.from({ length: 8 }, (_, k) => Object.freeze({ ...b, id: `l${k}.${i}`, part: 'l22g', y: 3 + 3 * k })),
  ),
];
const posts = () =>
  Array.from({ length: 2000 }, (_, i) =>
    Object.freeze({
      id: `p${i}`,
      ...at('b11', -16 + 4 * (i % 8), 3 * Math.floor(i / 64), -16 + 4 * (Math.floor(i / 8) % 8)),
    }),
  );

test('an edit and a question take the kept cell index and make none from the whole list', () => {
  const tower = laid({ foot: ['b11', 14, 0, 14], on: ['b11', 14, 3, 14] }),
    m = resting([...tower, ...layers(1200, 16).filter((b) => b.x < 12)]),
    [low, high] = ['foot', m.bricks.at(-1).id],
    up = { x: 0, y: 30, z: 0 },
    away = { update: [{ id: high, patch: { x: 0, z: 0, y: 15 } }] },
    put = at('b22', 0, 15, 0);
  // The first one after an opening makes it.
  assert.ok(m.restingCells());
  assert.equal(m.valid({ ...put, y: 15 }), null);
  for (const [what, edit] of [
    ['a piece taken', (m) => m.remove(high)],
    ['a piece taken, and those on it fall', (m) => (m.remove(low), assert.ok(m.fallen), null)],
    ['a piece moved', (m) => m.update(high, away.update[0].patch)],
    ['a piece moved into the air', (m) => void assert.ok(m.update(high, up))],
    ['some taken', (m) => m.batch({ remove: [low, high] })],
    ['one moved as a selection', (m) => m.batch(away)],
    ['a dry run', (m) => m.check(away)],
    ['one added', (m) => m.add(put)],
    ['where a new piece may stand', (m) => m.valid(put)],
    ['where a piece may move', (m) => m.valid({ ...m.piece(high), ...away.update[0].patch }, high)],
    ['two edits, and one of them undone', (m) => (m.remove(low), m.remove(high), void m.undo())],
    ['a piece taken after that', (m) => m.remove(high)],
  ]) {
    const { made } = lib.tally,
      { revision } = m;
    price(m, edit);
    assert.equal(lib.tally.made, made, what);
    if (m.revision > revision) m.undo();
  }
  // What changed in the list is told by what is the same at its two ends, wherever in it that was.
  for (const id of [low, m.bricks[600].id, high]) {
    const { sorted } = lib.tally;
    assert.equal(m.check({ remove: [id] }), null);
    assert.equal(lib.tally.sorted - sorted, 1, id);
  }
  // Without gravity nothing asks for it, and it is let go.
  assert.ok(m.cellIndex);
  m.setGravity(false);
  assert.ok(m.cellIndex === null, 'the kept index outlives gravity');
});

test('a dry run asks only about the pieces it could be refused for', () => {
  const m = resting(slab()),
    top = 'l7.0';
  // Taking pieces away is never refused for what falls, so nothing needs to be known about that beforehand.
  assert.equal(
    price(m, (m) => m.check({ remove: ['post'] })),
    0,
  );
  assert.equal(
    price(m, (m) => m.check({ remove: ['l0.0', 'l3.7', top] })),
    0,
  );
  // A piece that is painted in the same step is refused if it comes loose, like one that is moved.
  const paint = [{ id: top, patch: { color: HEX[5] } }];
  assert.match(m.check({ remove: ['post'], update: paint }), /holding this up/);
  assert.match(m.batch({ remove: ['post'], update: paint }), /holding this up/);
  assert.equal(m.check({ remove: ['post'], add: [at('b11', 0, 0, 0)], update: paint }), null);
  // A dry run and then the edit ask what the edit asks by itself.
  const alone = price(m, (m) => m.batch({ remove: ['post'] }));
  assert.equal(m.fallen, 2048);
  m.undo();
  assert.equal(
    price(m, (m) => m.check({ remove: ['post'] }) ?? m.batch({ remove: ['post'] })),
    alone,
  );
});

test('where a piece may stand is found by the lowest way, and not by going up again through the build', () => {
  const m = resting(slab()),
    spare = m.piece('l0.1');
  // Down the eight layers, and then no further than through the lowest of them to the post.
  for (const [x, z] of [
    [-16, -16],
    [-16, 14],
    [14, 14],
    [0, 0],
  ]) {
    const asked = price(m, (m) => m.valid({ ...spare, x, y: 27, z }, spare.id));
    assert.ok(asked <= 1 + 8 + 256, `at ${x}, ${z}: ${asked} asked`);
  }
  // What nothing holds is found out by asking what it touches, each piece once.
  const air = m.supportAsked;
  assert.ok(m.valid({ ...spare, y: 40 }, spare.id));
  assert.equal(m.supportAsked - air, 1);
});

test('of what comes down in one piece only the lowest is asked again, and none if that lies on the plate', () => {
  const m = resting(posts()),
    foot = m.bricks.slice(0, 420).map((b) => b.id);
  // Each that stays is asked once, and then all of them are known to be held by the foot of their post.
  assert.equal(
    price(m, (m) => m.batch({ remove: foot })),
    1580,
  );
  assert.equal(m.fallen, 1580);
  // Every fifth brick out of every post: the pieces between two gaps come down on those below them, one step after another.
  m.undo();
  const fifth = m.bricks.filter((_, i) => i % 5 === 0 && i < 1900).map((b) => b.id);
  assert.ok(price(m, (m) => m.batch({ remove: fifth })) <= 1.25 * 2000);
  const few = resting(laid({ a: ['b11', 0, 0, 0], b: ['b11', 0, 3, 0], c: ['b11', 0, 6, 0] }));
  assert.equal(
    price(few, (m) => m.remove('a')),
    3,
  );
});

test('a taken piece does not put in question what has no studs to hang from it by', () => {
  const m = resting(laid({ a: ['b11', 0, 0, 0], b: ['b11', 0, 3, 0], lid: ['t11', 0, 6, 0], on: ['b11', 0, 7, 0] }));
  assert.equal(
    price(m, (m) => m.remove('on')),
    1,
  );
});

test('the longest ways round: a chain of side grips over the plate, and a comb of 200 beams on one post', () => {
  // One row of links after another, each joined to the next at its end, and one post under the first link.
  const links = [];
  for (let z = -16; z < 16; z += 2) {
    const row = Array.from({ length: 32 }, (_, i) => (z % 4 ? 15 - i : i - 16));
    for (const x of row) links.push(['l11g', x, 3, z]);
    if (z < 14) links.push(['l11g', row.at(-1), 3, z + 1]);
  }
  const last = links.length - 1,
    chain = resting(laid({ post: ['b11', -16, 0, -16], ...links })),
    n = chain.bricks.length;
  assert.equal(n, 528);
  assert.ok(price(chain, (m) => m.update(`${last}`, { x: 0, y: 0, z: -15 })) <= n);
  chain.undo();
  assert.ok(price(chain, (m) => m.remove('0')) <= n);
  assert.equal(chain.fallen, n - 2);
  const beams = Array.from({ length: 200 }, (_, i) => {
      const y = Math.floor(i / 8);
      return ['b18', y % 2 ? i % 8 : 0, 3 + 3 * y, y % 2 ? 0 : i % 8, { r: y % 2 }];
    }),
    comb = resting(laid({ post: ['b11', 0, 0, 0], ...beams }));
  assert.ok(price(comb, (m) => m.remove('post')) <= 1.25 * 201);
  assert.equal(comb.fallen, 200);
});

test('taking, moving or turning a piece asks about the few pieces near it, in a wall of 2,000 or of 8,000', () => {
  // The layout of the bench: at 2,000 pieces it is not one whole layer, at 8,000 it is almost four.
  for (const n of [2000, 8000]) {
    const m = resting(layers(n, 48)),
      away = { x: 60, y: 0, z: 60 },
      named = (i) => m.bricks.at(i).id;
    for (const i of [0, 700, 1999, -1])
      for (const [what, edit] of [
        ['taken', (m) => m.remove(named(i))],
        ['taken as a selection', (m) => m.batch({ remove: [named(i)] })],
        ['moved', (m) => m.update(named(i), away)],
        ['moved as a selection', (m) => m.batch({ update: [{ id: named(i), patch: away }] })],
        ['turned', (m) => m.update(named(i), { r: 1 })],
        ['asked whether it may move', (m) => m.check({ update: [{ id: named(i), patch: away }] })],
      ]) {
        const { revision } = m,
          asked = price(m, edit);
        assert.ok(asked <= 200, `${n} pieces, piece ${i} ${what}: ${asked} asked`);
        if (m.revision > revision) m.undo();
      }
  }
  // Two walls of four layers, one of them four times as wide: a piece in the same place asks the same number.
  const [small, large] = [resting(layers(2000, 24)), resting(layers(8000, 48))];
  for (const id of ['0,0,0', '1,3,1', '0,6,0', '1,9,1'])
    for (const [what, edit] of [
      ['taken', (m) => m.remove(id)],
      ['moved', (m) => m.update(id, { x: 60, y: 0, z: 60 })],
    ]) {
      const [few, many] = [small, large].map((m) => {
        assert.ok(m.piece(id), id);
        const asked = price(m, edit);
        m.undo();
        return asked;
      });
      assert.equal(many, few, `the piece at ${id} ${what}`);
    }
});

test('an edit of everything at once asks about each piece once, as a walk of the whole build would', () => {
  const m = resting(layers(1200, 16)),
    ids = m.bricks.map((b) => b.id),
    turned = (list) => ({ update: list.map((b) => ({ id: b.id, patch: { x: -b.x - 2, z: -b.z - 2, r: 2 } })) }),
    all = turned(m.bricks);
  // All but the 256 that then stand on the plate.
  assert.equal(
    price(m, (m) => m.check(all)),
    1200 - 256,
  );
  assert.equal(
    price(m, (m) => m.batch(all)),
    1200 - 256,
  );
  assert.equal(m.fallen, 0);
  m.undo();
  // Half of them swap places with their images, and nothing asks for more than a quarter above one walk.
  for (const share of [0.1, 0.2, 0.3, 0.5, 0.8]) {
    const some = turned(m.bricks.filter((b) => Math.abs(b.x + 1) < 16 * share));
    assert.ok(some.update.length > 50);
    const asked = price(m, (m) => m.check(some));
    assert.ok(asked <= 1.25 * 1200, `${some.update.length} of 1200 moved: ${asked} asked`);
  }
  assert.equal(
    price(m, (m) => m.check({ remove: ids })),
    0,
  );
});

test('taking the foot of a tower of 90 asks about the tower and about nothing else', () => {
  const tower = Array.from({ length: 90 }, (_, y) => Object.freeze({ id: `t${y}`, ...at('p11', 0, y, 0) })),
    [alone, among] = [tower, [...layers(1800, 16).filter((b) => b.x > 1 || b.x < -2), ...tower]].map((bricks) => {
      const m = resting(bricks);
      return [price(m, (m) => m.remove('t0')), m.fallen, m];
    });
  // The one taken, and each of the 89 left as they are found loose. They come down on the plate as one.
  assert.deepEqual(alone.slice(0, 2), [1 + 89, 89]);
  assert.deepEqual(among.slice(0, 2), [1 + 89, 89]);
  assert.ok(among[2].bricks.length > 1000);
});

test('a search goes down first: what carries a piece on a mast is found in as many steps as the mast is high', () => {
  // A mast of 30 bricks with a hole in the side, and in every third hole a pin with a stack of plates on it and under it.
  const mast = Array.from({ length: 30 }, (_, i) => ['h11a', 0, 3 * i, 0]),
    arms = [4, 7, 10, 13, 16, 19, 22, 25].flatMap((i) => [
      ['n11a', 1, 3 * i, 0],
      ...[-1, 3, 4].map((dy) => ['p11', 1, 3 * i + dy, 0]),
    ]),
    spares = { spare: ['b11', 9, 0, 9], pin: ['n11a', 11, 0, 11] },
    m = resting(laid({ ...mast, ...Object.fromEntries(arms.map((b, i) => [`arm${i}`, b])), ...spares }));
  // The spare one is taken from the plate, put on top, and found held by the 29 below it that do not stand on the plate.
  const up = (m) => m.update('spare', { x: 0, y: 90, z: 0 });
  assert.equal(price(m, up), 1 + 1 + 29);
  // The dry run does not ask what the taken one held, and the edit does not ask again what its own dry run has found.
  m.undo();
  const ops = { update: [{ id: 'spare', patch: { x: 0, y: 90, z: 0 } }] };
  assert.equal(
    price(m, (m) => m.check(ops)),
    1 + 29,
  );
  assert.equal(
    price(m, (m) => m.batch(ops)),
    1 + 1 + 29,
  );
  // A pin put in the side of the mast in the same edit finds a piece that is known by then to be held.
  m.undo();
  const both = { update: [...ops.update, { id: 'pin', patch: { x: 1, y: 87, z: 0 } }] };
  assert.equal(
    price(m, (m) => m.batch(both)),
    2 + 1 + 29 + 1,
  );
  // Nothing is taken away when pieces are added, so each needs only to lead to one that was there.
  assert.equal(
    price(m, (m) => m.add(at('p11', 0, 93, 0))),
    1,
  );
  assert.equal(
    price(m, (m) => m.addMany([at('p11', 0, 95, 0), at('p11', 0, 94, 0)])),
    2,
  );
});

test('painting and grouping ask about nothing', () => {
  // Pieces of the second layer. One on the plate needs nobody to hold it, and would not be asked about anyway.
  const m = resting(layers(400, 16)),
    ids = m.bricks.slice(-20).map((b) => b.id),
    paint = { update: ids.map((id) => ({ id, patch: { color: HEX[5] } })) };
  for (const [what, edit] of [
    ['one piece painted', (m) => m.update(ids[0], { color: HEX[4] })],
    ['twenty painted', (m) => m.batch(paint)],
    ['asked whether twenty may be painted', (m) => m.check(paint)],
    ['twenty grouped', (m) => void m.group(ids, 'Some')],
    ['moved to where it stands', (m) => m.update(ids[1], { x: m.piece(ids[1]).x })],
  ])
    assert.equal(price(m, edit), 0, what);
});

test('when the whole build is settled it is walked once, and after that only what falls is looked at', () => {
  const [, build] = EDITS.find(([what]) => what === 'one group is caught on the way and another falls on'),
    air = laid(build).filter((b) => b.id !== 'leg'),
    bricks = [...layers(1800, 16).filter((b) => b.x > 4 || b.x < -2), ...air],
    m = new lib.Model({ gravity: false });
  fill(m, bricks);
  const looks = lib.tally.looks;
  m.setGravity(true);
  assert.equal(m.fallen, 3);
  // Each of those that stand, once. Then the three in the air before they fall, and once more the table, which comes down
  // on the post with the cup on it.
  assert.equal(lib.tally.looks - looks, bricks.length - 3 + 3 + 1);
});

test('an edit cut off at any point changes nothing, and the next one goes as if it had not been tried', () => {
  const edits = {
      'a piece taken': (m) => m.remove('post'),
      'one moved': (m) => m.update('post', { x: 8 }),
      'some taken and some moved': (m) =>
        m.batch({ remove: ['under', 'under2', 'under3'], update: [{ id: 'post', patch: { x: 8 } }] }),
      'one added': (m) => m.add(at('b11', 2, 12, 0)),
      'a dry run': (m) =>
        m.check({
          remove: ['post'],
          update: [{ id: 'lid', patch: { x: 9, y: 3, z: 9 } }],
          add: [at('p11', 9, 4, 9), at('b11', 9, 5, 9)],
        }),
    },
    all = (m) => ({ ...says(m), bricks: [...m.bricks], kept: [...m.past, ...m.future].length });
  for (const [what, edit] of Object.entries(edits)) {
    let cuts = 0;
    for (let point = 0, cut = true; cut; point++, cuts++) {
      // The two edits before it leave the kept index something to catch up with, which is the first thing an edit does.
      const [tried, plain] = [0, 1].map(() => {
        const m = resting(laid({ ...ARMED, ...STUCK, spare: ['b11', 9, 0, 9], cap: ['b11', 9, 3, 9] }));
        m.update('cap', { r: 1 });
        m.remove('cap');
        return m;
      });
      const before = all(tried);
      lib.tally.left = point;
      const did = outcome(() => edit(tried));
      lib.tally.left = Infinity;
      cut = did.threw !== undefined;
      if (cut) {
        assert.deepEqual(all(tried), before, `${what}, cut off at ${point}`);
        assert.ok(tried.bricks.every((b, i) => b === before.bricks[i]));
        sameCells(tried.restingCells(), tried.bricks, `${what}, cut off at ${point}`, lib);
        owned(() => {
          for (const m of [tried, plain]) {
            ids('again');
            edit(m);
          }
        });
        assert.deepEqual(says(tried), says(plain), `${what}, tried again after it was cut off at ${point}`);
      }
    }
    assert.ok(cuts > 20, `${what}: ${cuts} points`);
  }
});

test('what else walks the whole build, and how often', () => {
  const m = resting(layers(400, 16)),
    walks = (edit) => {
      const before = [m.supportPasses, m.supportAsked];
      edit();
      return [m.supportPasses - before[0], m.supportAsked - before[1]];
    },
    n = m.bricks.length,
    file = m.serialize(),
    foot = () => m.bricks[0].id;
  assert.deepEqual(
    walks(() => m.replace(file)),
    [1, n],
    'opening a project',
  );
  assert.deepEqual(
    walks(() => m.setGravity(false)),
    [0, 0],
    'gravity switched off',
  );
  assert.deepEqual(
    walks(() => m.remove(foot())),
    [0, 0],
    'an edit with gravity off',
  );
  assert.deepEqual(
    walks(() => m.setGravity(true)),
    [1, n - 1],
    'gravity switched on',
  );
  // A caller's own function may do anything to the list, and so may anyone who has it in hand.
  const hand = (id) => Object.freeze({ id, ...at('b11', 15, 0, 15) });
  assert.deepEqual(
    walks(() => m.transaction(() => m.bricks.push(hand('one')))),
    [1, n],
    'a piece put in by a caller',
  );
  assert.deepEqual(
    walks(() => m.undo()),
    [0, 0],
    'undo',
  );
  // Two of one id cannot be told apart, so a build with such a pair is walked at every edit, and for its dry run.
  const twin = Object.freeze({ ...hand(foot()), y: 0 });
  assert.deepEqual(
    walks(() => m.transaction(() => m.bricks.push(twin))),
    [1, n],
    'a second piece of one id',
  );
  const away = { update: [{ id: '-15,3,-15', patch: { x: 13, z: 13 } }] };
  assert.deepEqual(
    walks(() => m.check(away)),
    [1, n],
    'a dry run with a second piece of one id',
  );
  m.undo();
  m.bricks.push(hand('two'));
  assert.equal(walks(() => m.remove(foot()))[0], 1, 'the first edit after a piece was put in the list');
  assert.equal(walks(() => m.remove(foot()))[0], 0, 'and the one after that');
});

// Lists no edit of the studio and no file can make, which a caller can put in place. Two pieces of one id cannot be told
// apart by it, one without an id cannot be named, and a piece beyond the plate can hold one that does not know it is held.
// Such a build is settled whole, as it was.
const ODD = {
  'two pieces of one id': () => [Object.freeze({ id: 'b', ...at('b11', 5, 0, 5) })],
  'one piece twice': (m) => [m.piece('b')],
  'a piece without an id': () => [Object.freeze({ ...at('b11', 8, 0, 0), id: undefined })],
  'a post beyond the plate, to the side': () => beyond('edge', 0, 'x'),
  'a post beyond the plate, in front': () => beyond('edge', 0, 'z'),
};
test('a build no edit can make is walked as often as it was, and left as it was', async () => {
  const before = await import('./oracle-1/model.js?as-it-was'),
    build = laid({
      ...{ a: ['b22', 0, 0, 0], b: ['b22', 0, 3, 0], c: ['b22', 0, 6, 0], d: ['b11', 5, 3, 5], e: ['b11', 5, 0, 5] },
      ...{ side: ['b11', 15, 0, 0], front: ['b11', 0, 0, 15], lid: ['b11', 5, 6, 5] },
    }),
    steps = {
      'a piece put on top': (m) => m.add(at('b11', 0, 9, 0)),
      paint: (m) => m.update('c', { color: HEX[3] }),
      'two put on top': (m) => m.addMany([at('b11', 1, 12, 1), at('b11', 1, 9, 1)]),
      'a dry run': (m) => m.check({ update: [{ id: 'e', patch: { x: 8 } }] }),
      'where it may stand': (m) => [m.valid(at('b11', 5, 9, 5), 'b'), m.valid(at('b11', 5, 6, 5), 'lid')],
      // Nothing is set aside for a piece that cannot be named, so it may lean on the place it leaves, and comes down again.
      'the one without an id, lifted off itself': (m) => m.update(undefined, { y: 3 }),
      'the one without an id, moved': (m) => m.update(undefined, { x: 9, y: 0 }),
      'the piece under the socket, to the side': (m) => m.remove('side'),
      'the piece under the socket, in front': (m) => m.batch({ remove: ['front'] }),
      'a piece moved away': (m) => m.update('e', { x: 8 }),
      'the foot turned': (m) => m.update('a', { r: 1 }),
      'another foot': (m) => m.remove('a'),
      // With them the build is like any other, and the undo after it brings them back.
      'the one there are two of': (m) => m.remove('b'),
      undo: (m) => [m.undo(), m.undo(), m.undo()],
      'a foot moved': (m) => m.batch({ update: [{ id: 'a', patch: { x: 6 } }] }),
    };
  for (const [what, odd] of Object.entries(ODD)) {
    const [was, is] = [before, live.model].map(({ Model }) => {
      const m = new Model({ gravity: true });
      fill(m, build);
      m.transaction(() => m.bricks.push(...odd(m)), 'By hand');
      return m;
    });
    for (const [step, fn] of Object.entries(steps)) {
      const done = owned(() =>
          [was, is].map((m) => {
            ids(`${step}.`);
            return { did: fn(m) ?? null, ...says(m), walks: m.supportPasses };
          }),
        ),
        unlike = differ(...done);
      assert.ok(!unlike, `${what}, ${step}: ${unlike && show(unlike)}`);
    }
  }
});
