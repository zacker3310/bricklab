// Part D of the identity test: whole editing sessions, the same steps on both sides at once.
//
// Both models draw their ids from one counter and read one clock (see `owned` in sides.js), so nothing has to be
// matched up: what the two hold after every step is compared as it stands. A step is made up from what the oracle's
// model holds, which the live model holds too for as long as nothing has differed. A session ends at its first
// difference, because after that the two are no longer doing the same thing.
import { LIMIT } from '../../dist/src/model.js';
import { EXISTING, HEX } from './frozen.js';
import { Findings, outcome, shared, untouched } from './compare.js';
import { random } from './random.js';
import { owned, ids, clock } from './sides.js';
import { makers, documentOf } from './builds.js';

const PARAMETERS = [
    [{ name: 'n', expr: '2' }],
    [{ name: 'n', expr: '3' }],
    [
      { name: 'n', expr: '2' },
      { name: 'gap', expr: 'n' },
      { name: 'rise', expr: 'max(3, n)', unit: 'plates' },
    ],
    [
      { name: 'gap', expr: 'n - 1' },
      { name: 'n', expr: '4' },
      { name: 'rise', expr: '1' },
    ],
    [],
    [{ name: 'n', expr: '1 / 0' }],
    [
      { name: 'n', expr: 'gap' },
      { name: 'gap', expr: 'n' },
    ],
    [{ name: 'n', expr: '2 +' }],
    [{ name: 'n', expr: '2.5' }],
  ],
  COUNTS = ['2', '2', '3', '3', 'n', 'n', 'n + 1', '1', '0', '1.5', 'ghost', '2002'],
  ALONG = ['1', '2', '2', '3', '4', '-2', '-4', 'gap', 'n'],
  UP = ['0', '0', '0', '0', '3', '1', '5', 'rise'];

// The things a session does. Each takes what the step was given and does it to one side's model.
const DO = {
  add: ({ m }, { piece }) => m.add(piece),
  addMany: ({ m }, { list }) => m.addMany(list),
  update: ({ m }, { id, patch }) => m.update(id, patch),
  remove: ({ m }, { id }) => m.remove(id),
  batch: ({ m }, { ops, label, key }) => m.batch(ops, label, key),
  check: ({ m }, { ops }) => m.check(ops),
  group: ({ m }, { ids: list, name }) => m.group(list, name),
  ungroup: ({ m }, { id }) => m.ungroup(id),
  gravity: ({ m }, { on }) => m.setGravity(on),
  parameters: ({ m }, { list, label }) => m.setParameters(list, label),
  addPattern: ({ m }, { pattern }) => m.addPattern(pattern),
  editPattern: ({ m }, { id, patch }) => m.editPattern(id, patch),
  dissolve: ({ m }, { id }) => m.dissolvePattern(id),
  undo: ({ m }) => m.undo(),
  redo: ({ m }) => m.redo(),
  replace: ({ m }, { data }) => m.replace(data),
  reopen: ({ m }) => m.replace(JSON.parse(JSON.stringify(m.serialize()))),
  rename: ({ m }, { name, key }) => m.transaction(() => (m.name = name), 'Rename', key),
  // Puts a build in place without the loader, which compares every piece of it with every other.
  fill: ({ m }, { bricks, features = [] }) =>
    m.transaction(() => Object.assign(m, { bricks: bricks.map(Object.freeze), features })),
  same: ({ m }) => m.transaction(() => (m.bricks = m.bricks.map((b) => ({ ...b })))),
  reverse: ({ m }) => m.transaction(() => (m.bricks = [...m.bricks].reverse())),
  // A piece more, put in the list from outside with no edit around it.
  outside: ({ m }, { piece }) => (m.bricks = [...m.bricks, Object.freeze(piece)]),
  // An edit that breaks half way after it has asked about the build as it then stood.
  slip: ({ m }, { id }) =>
    m.transaction(() => {
      m.bricks = m.bricks.map((b) => ({ ...b, x: b.x + 1 }));
      m.space(id);
      throw Error('slip');
    }),
  // An edit that breaks half way, which has to leave the document as it was.
  boom: ({ m }) =>
    m.transaction(() => {
      m.name = 'gone';
      m.bricks = m.bricks.slice(1);
      m.assemblies = [];
      m.parameters = [{ name: 'lost', expr: '1' }];
      throw Error('boom');
    }),
  // What a hand does with several pieces: the group's own geometry works out the patches, and the model takes them.
  hand({ m, lib: { cad } }, { ids: list, how, by, key }) {
    const some = m.bricks.filter((b) => list.includes(b.id)),
      update = {
        move: () => cad.moved(some, by),
        turn: () => cad.rotated(some),
        x: () => cad.mirrored(some, 'x'),
        z: () => cad.mirrored(some, 'z'),
      }[how];
    if (update) return m.batch({ update: update() }, `Hand ${how}`, key);
    return m.addMany(how === 'array' ? cad.arrayed(some, 3, by) : cad.circled(some, 4, { x: by.x, z: by.z }));
  },
};

// What a session does next, made up from what the model holds.
function invent(r, tools, m, mode) {
  const { bricks, assemblies, features } = m,
    plain = bricks.filter((b) => !b.feature),
    one = (list) => (list.length && r.chance(0.95) ? r.pick(list).id : 'nope'),
    fresh = () => tools.candidate(r, bricks),
    low = () => ({ ...fresh(), y: 0 }),
    // The whole place of a piece, as the studio sends it, whatever part of it changed.
    whole = (b) => ({ x: b.x, y: b.y, z: b.z, r: b.r }),
    change = (b) =>
      r.pick([
        { ...whole(b), x: b.x + r.pick([-1, 1]), z: b.z + r.pick([0, 0, 2]) },
        { ...whole(b), y: b.y + r.pick([-3, 3]) },
        { ...whole(b), y: b.y + r.pick([0, 0, 3]), r: r.int(4) },
        { x: b.x + r.pick([-2, -1, 1, 2]) },
        { z: b.z + r.pick([-2, -1, 1, 2]) },
        { x: b.x + r.pick([-1, 1]), z: b.z + r.pick([-1, 1]) },
        { r: r.int(4) },
        { y: b.y + r.pick([-3, -1, 1, 3]) },
        { color: r.pick(HEX) },
        { color: r.pick(HEX) },
        { part: r.pick(EXISTING) },
        { note: 'mine' },
        { x: 40 },
        {},
      ]),
    mixed = () => ({
      add: r.chance(0.6) ? Array.from({ length: 1 + r.int(3) }, fresh) : [],
      update: r.chance(0.7) ? r.several(bricks, 1 + r.int(3)).map((b) => ({ id: b.id, patch: change(b) })) : [],
      remove: r.chance(0.3) ? r.several(bricks, 1 + r.int(2)).map((b) => b.id) : [],
      ...(r.chance(0.15) ? { parameters: r.pick(PARAMETERS) } : {}),
    }),
    stack = () => {
      const base = r.chance(0.5) ? low() : fresh(),
        h = EXISTING.includes(base.part) ? tools.size(base.part, 0).h : 3,
        list = [base, { ...fresh(), x: base.x, y: base.y + h, z: base.z }, ...(r.chance(0.4) ? [fresh()] : [])];
      return r.chance(0.5) ? list.reverse() : list;
    },
    pattern = () => ({
      sources: r.chance(0.95) ? r.several(plain, 1 + r.int(2)).map((b) => b.id) : [one(bricks)],
      count: r.pick(COUNTS),
      x: r.pick(ALONG),
      y: r.pick(UP),
      z: r.pick(['0', '0', '2', '-3', 'gap']),
      name: r.pick([undefined, 'Row', 'N'.repeat(70)]),
    }),
    // A piece with one of a pattern's pieces above it. Taking it away is what makes a pattern fall.
    under = () => {
      const over = (b) => {
        const a = tools.box(b);
        return bricks.some((o) => {
          const c = tools.box(o);
          return (o.feature || features.some((f) => f.sources.includes(o.id))) && a.y2 <= c.y && tools.meet(a, c);
        });
      };
      return plain.filter(over);
    },
    some = () => r.several(plain, 1 + r.int(4)).map((b) => b.id);
  const file = () => {
    const data = JSON.parse(JSON.stringify(m.serialize()));
    r.pick([
      () => (data.name = ''),
      () => (data.extra = { kept: [1, 2] }),
      () => data.bricks.length && (r.pick(data.bricks).y += 3),
      () => data.bricks.splice(r.int(data.bricks.length + 1), 1),
      () => data.bricks.push(...tools.heap(r, 6, { half: 3, x: 12, z: -12, tag: `f${r.int(1e6)}.` })),
      () => (data.format = 'other'),
      // Patterns that can no longer be worked out: the next edits leave their copies as they are.
      () => (data.parameters = []),
      () => (data.parameters = [{ name: 'n', expr: '1 / 0' }]),
    ])();
    return data;
  };
  const wait = r.pick([5, 200, 1199, 1200, 1201, 4000]);
  return r.weighted([
    [18, () => ({ op: 'add', piece: r.chance(0.3) ? low() : fresh() })],
    [10, () => ({ op: 'addMany', list: stack() })],
    // Pieces that come in together and hold each other by their sides.
    [3, () => ({ op: 'addMany', list: tools.tree(r, 3, { x: r.between(-12, 12), z: r.between(-12, 12) }) })],
    [12, () => ({ op: 'update', ...((b) => ({ id: b?.id || 'nope', patch: change(b || low()) }))(r.pick(bricks)) })],
    [5, () => ({ op: 'remove', id: one(bricks) })],
    [features.length && m.gravity ? 6 : 0, () => ({ op: 'remove', id: one(under()) })],
    [8, () => ({ op: 'batch', ops: mixed(), label: 'Several' })],
    [
      12,
      () => ({
        op: 'hand',
        ids: some(),
        how: r.pick(['move', 'move', 'move', 'turn', 'turn', 'x', 'z', 'array', 'circle']),
        by: { x: r.between(-3, 3), y: r.pick([0, 0, 0, 1, 3, -1]), z: r.between(-3, 3) },
        key: r.pick([undefined, 'nudge', 'nudge']),
        wait,
      }),
    ],
    [3, () => ({ op: 'check', ops: mixed() })],
    [
      6,
      () => ({
        op: 'group',
        ids: r.chance(0.7) ? some() : r.several(bricks, 4).map((b) => b.id),
        name: r.pick([undefined, 'Wall', 'W'.repeat(70)]),
      }),
    ],
    [3, () => ({ op: 'ungroup', id: one(assemblies) })],
    [mode === 'switching' ? 6 : 0, () => ({ op: 'gravity', on: r.chance(0.9) !== m.gravity })],
    [5, () => ({ op: 'parameters', list: r.pick(PARAMETERS), label: r.pick([undefined, 'Edit n']) })],
    [8, () => ({ op: 'addPattern', pattern: pattern() })],
    [
      features.length ? 6 : 1,
      () => ({
        op: 'editPattern',
        id: one(features),
        patch: r.pick([
          { count: r.pick(COUNTS) },
          { x: r.pick(ALONG), y: r.pick(UP) },
          { name: 'Renamed' },
          {},
          { sources: some() },
        ]),
      }),
    ],
    [features.length ? 2 : 0, () => ({ op: 'dissolve', id: one(features) })],
    [8, () => ({ op: 'undo', times: 1 + r.int(4) })],
    [6, () => ({ op: 'redo', times: 1 + r.int(4) })],
    [4, () => ({ op: 'replace', data: file() })],
    [1, () => ({ op: 'reopen' })],
    [2, () => ({ op: 'rename', name: r.pick(['Tower', m.name]), key: r.pick([undefined, 'name']), wait })],
    [2, () => ({ op: r.pick(['same', 'reverse', 'boom']) })],
  ])();
}

const HELD = ['bricks', 'assemblies', 'parameters', 'features'];
// What a listener can read while it is being told. The list of pieces is copied, because the model writes in it.
const seen = (m) => ({
  lists: HELD.map((k) => (k === 'bricks' ? [...m.bricks] : m[k])),
  rest: [m.revision, m.name, m.gravity, m.extra, m.past.length, m.future.length, m.undoLabel, m.redoLabel],
  edit: [m.fallen, m.dissolved, [...m.lastAdded]],
});
// All of what a model holds that a caller can read, and what an edit kept: which entries are the objects they were.
function state({ m, before, told }) {
  const file = m.serialize(),
    lists = HELD.map((k) => m[k]);
  return {
    file: JSON.stringify(file),
    // What is written out belongs to whoever asked for it, so none of it may be the document's own.
    apart: HELD.map((k) => file[k] && [file[k] === m[k], file[k].some((o, i) => o === m[k][i])]),
    sources: file.features?.some((f, i) => f.sources === m.features[i].sources),
    bricks: m.bricks,
    kept: lists.map((list) => list.map((o) => before.has(o))),
    assemblies: m.assemblies,
    parameters: m.parameters,
    features: m.features,
    extra: m.extra,
    name: m.name,
    gravity: m.gravity,
    past: m.past.length,
    future: m.future.length,
    labels: [m.undoLabel, m.redoLabel],
    fallen: m.fallen,
    dissolved: m.dissolved,
    lastAdded: m.lastAdded,
    revision: m.revision,
    // What the listener read each time it was told. Mostly the lists are the ones above, and then that is all it says.
    told: told.map((s) => ({
      ...s,
      lists: s.lists.map((list, i) => (untouched(lists[i], list) ? 'as it was left' : list)),
    })),
    // How often an edit walked the support of the whole build, which the end-to-end tests read.
    supportPasses: m.supportPasses,
  };
}
// Questions that change nothing, asked now and then.
function asked({ m }, { piece, id }) {
  const b = m.piece(id),
    held = m.space(id).holding;
  return {
    piece: b === m.bricks.find((o) => o.id === id),
    valid: [m.valid(piece), m.valid(piece, id), b ? m.valid({ ...b, color: piece.color }, id) : null],
    fits: m.fits(piece, id),
    members: m.members(id),
    root: m.rootOf(b),
    held: m.bricks.map((o) => held.has(o)),
  };
}

// What the studio asks between one edit and the next, of the model it goes on editing and of that model's own list. A
// module that remembers an answer has to notice the edit, and none of them may change the list it was given. The solver
// is most of the cost, and the random sessions ask it one thing where those written by hand ask it all of them.
function between({ m, lib }, { piece, id }, brief = false) {
  const { snap, check, connect, steps, bom, model } = lib,
    b = m.piece(id),
    before = [...m.bricks],
    // A piece that is of no part is asked about in asked(); here it stands for one that is.
    part = model.part(piece.part) ? piece.part : 'b11',
    { w, d } = model.part(part),
    // Pointed at the plate where the piece in hand stands, and at the piece asked about from above.
    points = [
      { target: null, point: { x: piece.x + w / 2, y: 0, z: piece.z + d / 2 } },
      ...(b ? [{ target: b, point: { x: b.x + 0.5, y: model.bounds(b).y2 * model.UNIT, z: b.z + 0.5 } }] : []),
    ],
    solve = (at, ignore) => outcome(() => snap.solve(m, { ...at, part, r: 0, color: HEX[0], ignore }));
  return {
    // The question asked last of all before the edit, so that nothing else has come between.
    again: solve(points[0], id),
    solved: brief ? null : [null, id].map((ignore) => points.map((at) => solve(at, ignore))),
    diagnosed: check.diagnose(m.bricks, { parameters: m.parameters, features: m.features }),
    connected: connect.connectedTo(id, m.bricks),
    graph: brief ? null : connect.graph(m.bricks),
    steps: steps.buildSteps(m.bricks),
    list: bom.partsList(m.bricks),
    csv: bom.partsCsv(m.bricks),
    fallen: brief ? null : model.settle(m.bricks).fallen,
    last: solve(points[0], id),
    untouched: untouched(before, m.bricks),
  };
}

export const REACHED = {
  'steps done': 1500,
  'steps refused': 800,
  'pieces that fell': 400,
  'patterns a fall dissolved': 5,
  'steps with a pattern in the build': 400,
  'steps with a group in the build': 1200,
  'steps with gravity on': 1200,
  'steps with 80 undo steps kept': 100,
  'edits joined into one undo step': 10,
};
export function sessions(oracle, live, seeds, steps = 90) {
  const findings = new Findings(),
    tools = makers(oracle),
    count = Object.fromEntries(Object.keys(REACHED).map((k) => [k, 0]));
  owned(() => {
    for (const seed of seeds) if (!findings.enough) session(findings, count, tools, [oracle, live], seed, steps);
  });
  return { findings, count };
}
function start(lib, gravity) {
  const m = new lib.model.Model({ gravity }),
    s = { lib, m, before: new Set(), told: [] };
  s.stop = m.onChange(() => s.told.push(seen(m)));
  return s;
}
// Runs one thing on both sides, each with a copy of its own of everything it is given and the same ids to draw. With
// what it did comes what became of that copy, and which of it the model now holds.
function both(pair, stem, step, fn) {
  return pair.map((s) => {
    const given = structuredClone(step),
      { m } = s;
    ids(stem);
    s.before = new Set(HELD.flatMap((k) => m[k]));
    s.told = [];
    const did = outcome(() => fn(s, given));
    if (!Object.values(given || {}).some((v) => typeof v === 'object')) return did;
    // The lists the model holds and their entries, and one level further what a pattern is made from.
    const held = [...HELD.map((k) => m[k]), m.features.map((f) => f.sources), m.extra];
    return { ...did, given, shares: shared(held, given, 2) };
  });
}
function session(findings, count, tools, libs, seed, steps) {
  const mode = ['off', 'on', 'switching'][seed % 3],
    r = random(seed),
    // One session in eight is long enough to push the oldest undo steps out.
    length = seed % 8 === 0 ? steps * 5 : steps,
    pair = libs.map((lib) => start(lib, mode === 'on')),
    [{ m }] = pair;
  // Every other session opens a build made by part B, and the rest start with an empty plate.
  const made = tools.build(seed),
    first = seed % 2 && made.bricks.length < 60 ? documentOf(made.r, libs[0], made.bricks) : null;
  let time = 1000,
    ask = null;
  for (let i = 0; i < length; i++) {
    const thin = m.bricks.length > 70 && r.chance(0.5),
      step =
        !i && first
          ? { op: 'replace', data: first }
          : thin
            ? { op: 'remove', id: r.pick(m.bricks).id }
            : invent(r, tools, m, mode),
      where = `  D. seed ${seed}, gravity ${mode}, step ${i}: ${JSON.stringify(step).slice(0, 500)}`,
      kept = m.past.length;
    clock((time += step.wait ?? 40));
    for (let n = step.times || 1; n > 0; n--) {
      const [want, got] = both(pair, `${seed}.${i}.`, step, DO[step.op]);
      if (!findings.check(`${where}, what it returned`, want, got)) return;
      if (!findings.check(where, state(pair[0]), state(pair[1]))) return;
      tally(count, m, want.returned, m.past.length === kept && kept > 0 && kept < 80 && step.key === 'nudge');
    }
    if (i % 4) continue;
    // Half the time what was asked before the last edits is asked again.
    if (!ask || r.chance(0.5))
      ask = { piece: tools.candidate(r, m.bricks), id: m.bricks.length ? r.pick(m.bricks).id : 'nope' };
    const [want, got] = both(pair, 'ask', ask, (s, given) => [
      asked(s, given),
      i % 16 ? null : between(s, given, true),
    ]);
    if (!findings.check(`${where}, asked about ${JSON.stringify(ask)}`, want, got)) return;
  }
  // Every step kept for undo and redo, and then the way back through all of them and forward again.
  findings.check(`  D. seed ${seed}, the history kept`, [m.past, m.future], [pair[1].m.past, pair[1].m.future]);
  for (const way of ['undo', 'redo'])
    for (let i = 0, more = true; more; i++) {
      const [want, got] = both(pair, 'back', null, (s) => [s.m[way](), state(s)]);
      if (!findings.check(`  D. seed ${seed}, ${way} number ${i} at the end`, want, got)) return;
      more = want.returned[0];
    }
  // Whoever stops listening is told nothing more.
  const quiet = pair.map((s) => {
    s.told = [];
    const left = [s.stop(), s.stop()];
    s.m.emit();
    return [left, s.told.length];
  });
  findings.check(`  D. seed ${seed}, after the listener left`, quiet[0], quiet[1]);
}
function tally(count, m, returned, joined) {
  count[typeof returned === 'string' ? 'steps refused' : 'steps done']++;
  if (joined && returned === null) count['edits joined into one undo step']++;
  count['pieces that fell'] += m.fallen;
  count['patterns a fall dissolved'] += m.dissolved || 0;
  if (m.features.length) count['steps with a pattern in the build']++;
  if (m.assemblies.length) count['steps with a group in the build']++;
  if (m.gravity) count['steps with gravity on']++;
  if (m.past.length === 80) count['steps with 80 undo steps kept']++;
}

// Edits under one key, each a set time after the one before: which of them are one undo step, to the millisecond.
export function moments(oracle, live) {
  const findings = new Findings(),
    kept = [];
  owned(() => {
    const pair = [oracle, live].map((lib) => start(lib, false));
    let time = 0;
    [0, 1199, 1, 1200, 1201, 1199.5, 0].forEach((wait, i) => {
      clock((time += wait));
      const step = { op: 'rename', name: `name ${i}`, key: 'name' },
        [want, got] = both(pair, `${i}.`, step, DO.rename);
      findings.check(`  D. an edit ${wait} ms after the last under the same key`, want, got);
      findings.check(`  D. an edit ${wait} ms after the last under the same key`, state(pair[0]), state(pair[1]));
      kept.push(pair[0].m.past.length);
    });
  });
  return { findings, kept };
}

// One session at the piece limit: all pieces but one, then the last that fits and the ones that do not.
export function limit(oracle, live, { full = false } = {}) {
  const piece = (x, y, z) => ({ part: 'p11', x, y, z, r: 0, color: HEX[0] }),
    bricks = Array.from({ length: LIMIT - 1 }, (_, i) => ({
      id: `b${i}`,
      ...piece((i % 32) - 16, Math.floor(i / 1024), (Math.floor(i / 32) % 32) - 16),
    })),
    data = { format: 'bricklab', version: 1, name: 'Full', bricks },
    row = { sources: ['b0'], count: '2', x: '0', y: '5', z: '0' },
    steps = [
      { op: 'fill', bricks },
      { op: 'addMany', list: [piece(0, 9, 0), piece(1, 9, 0)] },
      { op: 'addPattern', pattern: { ...row, count: '3' } },
      { op: 'addPattern', pattern: row },
      // A copy named beside its source is left to the pattern, whatever is asked of it.
      {
        op: 'batch',
        ops: {
          update: [
            { id: 'b0', patch: { color: HEX[5] } },
            { id: '3.0/1/0', patch: { feature: undefined, color: HEX[6] } },
          ],
        },
      },
      { op: 'undo' },
      { op: 'add', piece: piece(0, 9, 0) },
      { op: 'undo' },
      { op: 'add', piece: piece(0, 9, 0) },
      { op: 'add', piece: piece(1, 9, 0) },
      // No room and a place that is taken: which of the two is said.
      { op: 'add', piece: piece(0, 9, 0) },
      { op: 'addMany', list: [piece(0, 9, 0)] },
      { op: 'batch', ops: { add: [piece(1, 9, 0)], remove: ['b7'] } },
      { op: 'batch', ops: { add: [piece(2, 9, 0)] } },
      // A pattern whose copies are not there and that the build has no room for.
      { op: 'fill', bricks, features: [{ ...row, id: 'row', name: 'Row', count: '3' }] },
      { op: 'update', id: 'b9', patch: { color: HEX[3] } },
      { op: 'remove', id: 'b9' },
      // Two patterns that cannot be worked out again. The copies the first one keeps count towards the limit, and the
      // second would fit without them.
      {
        op: 'fill',
        bricks: [
          ...bricks.slice(0, LIMIT - 20),
          ...Array.from({ length: 15 }, (_, i) => ({ ...piece(i, 20, 0), id: `lost/${i + 1}/0`, feature: 'lost' })),
        ],
        features: [
          { ...row, id: 'lost', name: 'Lost', count: 'ghost' },
          { ...row, id: 'row', name: 'Row', count: '7' },
        ],
      },
      { op: 'update', id: 'b9', patch: { color: HEX[3] } },
      // A file of exactly as many pieces as fit is not too long. The full run opens one. Here the second piece has the first
      // one's id, so that this is why it is refused, long before all of them have been compared with each other.
      ...(full ? [{ op: 'replace', data: { ...data, bricks: [...bricks, { ...piece(1, 9, 0), id: 'c1' }] } }] : []),
      { op: 'replace', data: { ...data, bricks: [bricks[0], ...bricks] } },
      {
        op: 'replace',
        data: { ...data, bricks: [...bricks, ...[1, 2].map((i) => ({ ...piece(i, 9, 0), id: `c${i}` }))] },
      },
    ];
  return scripted([oracle, live], 'at the piece limit', steps);
}
// A session written out by hand, compared after every step. `said` is what the oracle returned, and `kept` how many
// steps its model then held for undo. `ask` is asked after every step that has no question of its own, along with what
// the studio asks between edits.
function scripted(libs, what, steps, ask = null) {
  const findings = new Findings(),
    said = [],
    kept = [];
  owned(() => {
    let time = 0;
    const pair = libs.map((lib) => start(lib, false));
    steps.forEach((step, i) => {
      clock((time += step.wait ?? 0));
      const [want, got] = both(pair, `${i}.`, step, DO[step.op]);
      findings.check(`  D. ${what}, step ${i} (${step.op}), what it returned`, want, got);
      findings.check(`  D. ${what}, step ${i} (${step.op})`, state(pair[0]), state(pair[1]));
      if (step.ask) {
        const answers = pair.map((s) => asked(s, step.ask));
        findings.check(`  D. ${what}, asked after step ${i}`, ...answers);
      }
      if (ask) {
        const answers = pair.map((s) => outcome(() => [asked(s, ask), between(s, ask)]));
        findings.check(`  D. ${what}, asked between step ${i} and the next`, ...answers);
      }
      said.push(want.threw || want.returned);
      kept.push(pair[0].m.past.length);
    });
  });
  return { findings, said, kept };
}
// What callers may send and the studio does not: names that are gone, lists of groups handed over whole, an id twice.
export function odd(oracle, live) {
  const piece = (id, x, more = {}) => ({ id, part: 'b11', x, y: 0, z: 0, r: 0, color: HEX[0], ...more }),
    row = { sources: ['a'], count: '3', x: '0', y: '0', z: '2' },
    ask = (id) => ({ id, piece: piece('new', 1) });
  return scripted([oracle, live], 'an odd call', [
    { op: 'fill', bricks: [piece('a', 0), piece('b', 2), piece('c', 4), piece('d', 6)] },
    { op: 'batch', ops: { update: [{ id: 'nope', patch: { x: 1 } }] } },
    { op: 'batch', ops: { remove: ['nope'] } },
    { op: 'batch', ops: {} },
    { op: 'group', ids: ['a', 'b'], name: 'Pair' },
    { op: 'group', ids: ['a', 'c'], name: '' },
    { op: 'group', ids: ['a', 'b'] },
    { op: 'group', ids: ['d'] },
    { op: 'batch', ops: { assemblies: [{ id: '4.0', name: 'Renamed' }], update: [{ id: 'd', patch: { x: 7 } }] } },
    { op: 'batch', ops: { assemblies: [{ id: 'other', name: 'Empty' }] } },
    { op: 'undo' },
    { op: 'addPattern', pattern: row },
    { op: 'addPattern', pattern: { ...row, sources: ['11.0/1/0'] } },
    { op: 'addPattern', pattern: { ...row, sources: ['nope'] } },
    { op: 'update', id: '11.0/1/0', patch: { x: 9 } },
    { op: 'remove', id: '11.0/1/0' },
    { op: 'editPattern', id: 'nope', patch: {} },
    { op: 'dissolve', id: 'nope' },
    { op: 'ungroup', id: 'nope' },
    { op: 'dissolve', id: '11.0' },
    { op: 'fill', bricks: [piece('twin', 0), piece('twin', 2, { r: 1 }), piece('b', 4)] },
    { op: 'check', ops: {}, ask: ask('twin') },
    { op: 'update', id: 'twin', patch: { color: HEX[2] }, ask: ask('twin') },
    { op: 'batch', ops: { update: [{ id: 'twin', patch: { z: 3 } }] }, ask: ask('b') },
    { op: 'remove', id: 'twin', ask: ask('twin') },
    { op: 'gravity', on: true },
    { op: 'gravity', on: true },
    // Two pieces at once, one under the far end of the other: with studs it hangs there, and a tile would fall.
    ...['t11', 'p11'].map((part) => ({
      op: 'addMany',
      list: [piece('', 4, { part: 'b14', y: 3 }), piece('', 7, { part, y: 2 })],
    })),
  ]);
}

// A small build edited in every way there is, and asked everything after each edit, the same questions every time: an
// answer remembered past an edit, an undo or a refusal is the wrong one here.
export function remembered(oracle, live) {
  const piece = (id, x, y, more = {}) => ({ id, part: 'b11', x, y, z: 0, r: 0, color: HEX[0], ...more }),
    ask = { id: 'b', piece: piece('new', 0, 3) },
    list = [
      piece('a', 0, 0),
      piece('b', 6, 0),
      piece('c', 0, 3),
      piece('d', 6, 3, { part: 'p12' }),
      piece('e', 0, 6, { part: 't12' }),
    ],
    n = (expr) => [{ name: 'n', expr }],
    edits = [
      { op: 'update', id: 'a', patch: { x: 3 } },
      { op: 'undo' },
      { op: 'redo' },
      { op: 'update', id: 'c', patch: { y: 9 } },
      { op: 'update', id: 'c', patch: { x: 6, y: 4 } },
      { op: 'add', piece: piece('', 0, 0) },
      { op: 'undo' },
      { op: 'undo' },
      { op: 'redo' },
      { op: 'update', id: 'b', patch: { color: HEX[4] } },
      { op: 'update', id: 'd', patch: { part: 't12' } },
      { op: 'update', id: 'b', patch: { x: 5 } },
      { op: 'remove', id: 'a' },
      { op: 'undo' },
      { op: 'batch', ops: { update: [{ id: 'a', patch: { x: 1 } }], remove: ['e'], add: [piece('', 9, 0)] } },
      { op: 'undo' },
      { op: 'slip', id: 'b' },
      { op: 'boom' },
      { op: 'outside', piece: piece('late', 0, 0, { z: 5 }) },
      { op: 'outside', piece: piece('later', 0, 12) },
      { op: 'add', piece: piece('', 3, 0, { z: 3 }) },
      { op: 'group', ids: ['a', 'b'] },
      { op: 'undo' },
      { op: 'reverse' },
    ];
  return scripted(
    [oracle, live],
    'a build asked about between edits',
    [
      { op: 'fill', bricks: list },
      ...edits,
      { op: 'fill', bricks: list },
      { op: 'gravity', on: true },
      ...edits,
      { op: 'parameters', list: n('2') },
      { op: 'addPattern', pattern: { sources: ['a'], count: 'n', x: '0', y: '0', z: '4' } },
      { op: 'parameters', list: n('3') },
      { op: 'undo' },
      { op: 'update', id: 'a', patch: { color: HEX[7] } },
      { op: 'reopen' },
    ],
    ask,
  );
}
// Which edits under one key are one undo step when something else comes between them.
export function joins(oracle, live) {
  const name = (text, key = 'k') => ({ op: 'rename', name: text, key, wait: 10 }),
    piece = (x) => ({ part: 'b11', x, y: 0, z: 0, r: 0, color: HEX[0] });
  return scripted([oracle, live], 'edits under one key', [
    { op: 'add', piece: piece(0) },
    ...[name('a'), { op: 'undo' }, name('b'), name('c')],
    ...[{ op: 'undo' }, { op: 'redo' }, name('d'), name('e')],
    // An edit that throws, one that changes nothing and one that is refused leave the two around them one step.
    ...[{ op: 'boom' }, name('f'), name('f'), name('g'), { op: 'add', piece: piece(0) }, name('h')],
    ...[name('i', 'other'), name('j'), name('k', null), name('l'), { op: 'add', piece: piece(3) }, name('m')],
    // The first of them has nothing before it to join.
    ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map(() => ({ op: 'undo' })),
    ...[name('n'), name('o'), { op: 'undo' }, name('p')],
  ]);
}
// One piece edited in every mixture of place, height, turn, colour and part, with all of them sent every time, as the
// studio does when a piece is moved: what the undo step is then called.
export function called(oracle, live) {
  const piece = { id: 'a', part: 'b12', x: 0, y: 3, z: 0, r: 0, color: HEX[0] },
    { id, ...at } = piece,
    changes = [{ x: 1 }, { z: 1 }, { y: 6 }, { y: 0 }, { r: 1 }, { color: HEX[1] }, { part: 'p12' }],
    mixtures = Array.from({ length: 1 << changes.length }, (_, bits) => changes.filter((_, i) => bits & (1 << i)));
  return scripted([oracle, live], 'what an edit is called', [
    { op: 'fill', bricks: [piece] },
    ...mixtures.flatMap((some) => {
      const patch = Object.assign({}, ...some),
        full = { op: 'update', id, patch: { ...at, ...patch } };
      return [full, ...(some.length ? [{ op: 'undo' }, { op: 'update', id, patch }, { op: 'undo' }] : [])];
    }),
  ]);
}
// Fields nobody knows, groups with copies of a pattern in them, and parameters that come in with pieces.
export function together(oracle, live) {
  const piece = (id, x, more = {}) => ({ id, part: 'b11', x, y: 0, z: 0, r: 0, color: HEX[0], ...more }),
    n = (expr) => [{ name: 'n', expr, unit: 'copies' }],
    paint = (color) => [{ id: 'a', patch: { color } }],
    row = { id: 'row', name: 'Row', sources: ['a'], count: 'n', x: '0', y: '0', z: '2', note: 'mine' };
  return scripted([oracle, live], 'edits that touch several things', [
    { op: 'fill', bricks: [piece('a', 0, { note: 'mine' }), piece('b', 3), piece('c', 6)] },
    // A piece brings its own fields along, and never its id.
    { op: 'add', piece: piece('mine', 9, { note: 'mine' }) },
    { op: 'addMany', list: [piece('mine', 12, { note: 'mine' })] },
    // A group with a field nobody knows, taken into another, and let go again.
    { op: 'batch', ops: { assemblies: [{ id: 'g', name: 'G', note: 'mine' }], update: [grouped('b', 'g')] } },
    { op: 'group', ids: ['b', 'c', 'gone'], name: 'Outer' },
    { op: 'ungroup', id: '4.0' },
    { op: 'ungroup', id: 'g' },
    // The copies of a pattern keep their group and what else is on them when they are made again.
    { op: 'parameters', list: n('3'), label: 'Add n' },
    { op: 'batch', ops: { features: [row] }, label: 'Row' },
    { op: 'group', ids: ['a', 'row/1/0', 'row/2/0'] },
    { op: 'update', id: 'a', patch: { color: HEX[2] } },
    { op: 'update', id: 'a', patch: { x: 1 } },
    { op: 'batch', ops: { update: [grouped('b', '9.0')] } },
    { op: 'editPattern', id: 'row', patch: { z: '3' } },
    // Parameters that come in with pieces count for the patterns in the same edit.
    { op: 'batch', ops: { parameters: n('4'), update: paint(HEX[3]) } },
    { op: 'batch', ops: { parameters: n('2'), add: [piece('', 1, { z: 6 })] } },
    { op: 'batch', ops: { parameters: n('1'), remove: ['c'] } },
    { op: 'batch', ops: { parameters: n('1 / 0'), update: paint(HEX[4]) } },
    { op: 'batch', ops: { parameters: n('4'), features: [{ ...row, z: '4' }], add: [piece('', 9, { z: 6 })] } },
    { op: 'check', ops: { parameters: n('5'), add: [piece('', 1, { z: 12 })] } },
    { op: 'undo' },
    { op: 'undo' },
    { op: 'redo' },
    { op: 'dissolve', id: 'row' },
    // Copies that were painted by hand are still where the pattern puts them, so a fall elsewhere leaves it be.
    {
      op: 'fill',
      bricks: [
        ...[piece('a', 0), piece('row/1/0', 0, { z: 2, feature: 'row', color: HEX[5], r: 1 })],
        piece('air', 9, { y: 5 }),
      ],
      features: [{ ...row, count: '2' }],
    },
    { op: 'gravity', on: true },
    { op: 'undo' },
  ]);
}
const grouped = (id, assembly) => ({ id, patch: { assembly } });

// The sums a parameter or a pattern may be given, read, worked out and refused, each by itself and as a list.
const SUMS = [
  ...['1', ' 2 ', '1.5', '.5', '2+3*4', '(2+3)*4', '7-2-1', '8/4/2', '-3', '--3', '-(1+2)*2', '2*-3', '1 - -1'],
  ...['min(3, 2)', 'max(1,2,n)', 'round(2.5)', 'floor(-1.5)', 'ceil(1.2)', 'round(1.2, 7)', 'n', 'n*gap', 'n + ghost'],
  ...['', ' ', '2 +', '* 2', '(1', '1)', 'min(', 'min()', 'min(1', 'sqrt(4)', 'n(2)', 'min', '1 2', '2 $ 3', '1..2'],
  ...[
    '1/0',
    '0/0',
    '__proto__',
    'constructor',
    'toString(1)',
    '_a1',
    'n,2',
    '1e3',
    '9'.repeat(501),
    '1'.padStart(500),
    `1${'+1'.repeat(249)}`,
  ],
];
const LISTS = [
  ...PARAMETERS,
  SUMS.slice(0, 30).map((expr, i) => ({ name: `p${i}`, expr })),
  SUMS.slice(30).map((expr, i) => ({ name: `p${i}`, expr })),
  [
    { name: 'a', expr: 'b' },
    { name: 'b', expr: 'c + a' },
    { name: 'c', expr: 'a * 2' },
    { name: 'd', expr: 'c' },
    { name: 'e', expr: 'd + 1' },
    { name: 'f', expr: 'f' },
    { name: 'g', expr: 'ghost' },
    { name: 'h', expr: 'g' },
    { name: 'i', expr: '3 / (2 - 2)' },
    { name: 'j', expr: '4' },
  ],
  [
    { name: 'a', expr: '1 / 0' },
    { name: 'b', expr: '2 +' },
    { name: 'c', expr: 'a + b' },
    { name: 'd', expr: 'b + a' },
    { name: 'b', expr: '1' },
  ],
  [
    ...['x', 'min', '__proto__', '2a', 'a b', '', 'x', 'constructor', 'toString'],
    ...['a$', '$', ' y', 'y ', 'y\n', 'a-b', 'a.b', '\u00e9', '_', '__', 'A1', 'a1_', 'Min'],
  ].map((name) => ({ name, expr: '1' })),
  [{ name: 'constructor', expr: 'toString' }],
];
export function sums({ params }) {
  const values = { n: 3, gap: 2.5, _a1: 1 },
    source = { id: 's', part: 'l12e', x: 1, y: 2, z: 3, r: 3, color: HEX[4], assembly: 'g', note: 'left behind' },
    second = { ...source, id: 't', part: 'p66', x: -9, y: 0 },
    pattern = (count, x, y, z) => ({ id: 'f', name: 'F', sources: [], count, x, y, z }),
    lists = structuredClone(LISTS);
  return {
    // The lists as resolve() leaves them, which the caller goes on using.
    lists,
    sums: SUMS.map((text) => outcome(() => params.parseExpression(text))),
    evaluated: SUMS.map((text) => outcome(() => params.evaluate(params.parseExpression(text), values))),
    needs: SUMS.map((text) => outcome(() => params.dependencies(params.parseExpression(text)))),
    resolved: lists.map((list) => outcome(() => params.resolve(list))),
    none: params.resolve(),
    copies: [
      ...SUMS.map((text) => pattern(text, 'n', '1', 'gap * 2')),
      ...SUMS.map((text) => pattern('3', text, '0', '-1')),
      ...SUMS.map((text) => pattern('3', '1', text, '0')),
      ...SUMS.map((text) => pattern('3', '1', '0', text)),
      ...['2.0000001', '2.000000002', '2.0000000005', '1.999999998', '1.9999999995'].flatMap((text) => [
        pattern(text, '1', '0', '0'),
        pattern('2', '1', text, '0'),
      ]),
      ...['0', '1.0000000001', '2.9999999999', '2.99', '1001', '1002'].map((text) =>
        pattern(text, '0', 'gap * 4', text),
      ),
    ].map((f) => params.patternCopies(f, [source, second], values)),
  };
}
