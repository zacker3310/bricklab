// Two models run the same sessions side by side: the one 0.12.0 shipped, kept byte for byte in tests/oracle/, and the
// one the studio ships now. After every step they must agree on what the call returned and on everything a caller can
// read. Sessions are random but seeded, so a failure names its seed and its step and can be run again:
//   MODEL_ORACLE_SEED=7 node --test tests/model-oracle.test.js
// MODEL_ORACLE_SESSIONS and MODEL_ORACLE_STEPS ask for a longer run than the default.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { raised } from './identical/raised.js';
import * as shipped from '../dist/src/model.js';

// 0.12.0 with today's piece limit in it: raised.js says what that changes.
const { model: oracle } = await raised('oracle', ['params.js', 'model.js']),
  { LIMIT } = shipped;
const SESSIONS = Number(process.env.MODEL_ORACLE_SESSIONS || 24),
  STEPS = Number(process.env.MODEL_ORACLE_STEPS || 120),
  ONLY = process.env.MODEL_ORACLE_SEED === undefined ? null : Number(process.env.MODEL_ORACLE_SEED),
  MODES = ['off', 'on', 'switching'];

test('the oracle is 0.12.0, byte for byte: nobody repairs it', () => {
  const sha = (file) =>
    createHash('sha256')
      .update(readFileSync(new URL(file, import.meta.url)))
      .digest('hex');
  assert.equal(sha('oracle/model.js'), 'b00d973d44a7c9f79e2ed494065146e0b492610a65eae05cf52a4a5e04ba5368');
  assert.equal(sha('oracle/params.js'), 'f2f22f33a17164a8304699df99e46714f8f1238fc74d8b3a2aceb244a3f8e467');
});

function random(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (n) => Math.floor(next() * n);
  return { next, int, pick: (list) => list[int(list.length)], chance: (p) => next() < p };
}

// Both models read the clock to decide whether two edits are one undo step, so the sessions own the clock.
let clock = 0;
function withClock(fn) {
  Object.defineProperty(performance, 'now', { value: () => clock, configurable: true, writable: true });
  try {
    return fn();
  } finally {
    delete performance.now;
  }
}

function side(lib, gravity) {
  const s = { lib, m: new lib.Model({ gravity }), fired: 0, names: new Map(), reals: new Map() };
  s.m.onChange(() => s.fired++);
  return s;
}
// Each model draws its own ids, so the two are matched by the order in which ids first show up. A pattern's copies are
// named after their pattern, as their real ids are.
function learn(s) {
  const name = (real, as) => {
    if (s.names.has(real)) return;
    s.names.set(real, as);
    s.reals.set(as, real);
  };
  for (const f of s.m.features) name(f.id, 'F' + s.names.size);
  for (const a of s.m.assemblies) name(a.id, 'A' + s.names.size);
  for (const b of s.m.bricks) {
    const pattern = s.names.get(b.feature);
    if (pattern !== undefined && typeof b.id === 'string' && b.id.startsWith(b.feature + '/'))
      name(b.id, pattern + b.id.slice(b.feature.length));
    else name(b.id, 'P' + s.names.size);
  }
}
const named = (s, id) => (s.names.has(id) ? s.names.get(id) : id);
const real = (s, name) => (s.reals.has(name) ? s.reals.get(name) : name);
// A document with every id replaced by its name. Keys keep their order, because the order is part of the file.
function canon(s, doc) {
  const n = (id) => named(s, id),
    out = { ...doc };
  out.bricks = doc.bricks.map((b) => {
    const c = { ...b, id: n(b.id) };
    if ('assembly' in c) c.assembly = n(c.assembly);
    if ('feature' in c) c.feature = n(c.feature);
    return c;
  });
  if (doc.assemblies)
    out.assemblies = doc.assemblies.map((a) => {
      const c = { ...a, id: n(a.id) };
      if ('parent' in c) c.parent = n(c.parent);
      return c;
    });
  if (doc.features) out.features = doc.features.map((f) => ({ ...f, id: n(f.id), sources: f.sources.map(n) }));
  return out;
}
// What JSON hides is written out (a field set to undefined, the sign of zero, numbers that are not finite), so two
// documents with the same text are the same to the last detail, key order included.
const strict = (value) =>
  JSON.stringify(value, (k, v) =>
    v === undefined
      ? '<undefined>'
      : Object.is(v, -0)
        ? '<-0>'
        : typeof v === 'number' && !Number.isFinite(v)
          ? `<${v}>`
          : v,
  );
const fields = (o) => ({
  name: o.name,
  gravity: o.gravity,
  bricks: o.bricks,
  assemblies: o.assemblies,
  parameters: o.parameters,
  features: o.features,
  extra: o.extra,
});
// A step's lists and patches are copied for each model, so nothing one model does to them reaches the other.
function patched(s, patch) {
  const c = structuredClone(patch);
  for (const k of ['id', 'assembly', 'feature']) if (k in c) c[k] = real(s, c[k]);
  return c;
}
function translated(s, ops) {
  const id = (name) => real(s, name),
    out = {};
  if (ops.add) out.add = ops.add.map((p) => ({ ...p }));
  if (ops.update) out.update = ops.update.map((u) => ({ id: id(u.id), patch: patched(s, u.patch) }));
  if (ops.remove) out.remove = ops.remove.map(id);
  if (ops.parameters) out.parameters = ops.parameters === 'own' ? s.m.parameters : structuredClone(ops.parameters);
  if (ops.features)
    out.features =
      ops.features === 'own'
        ? s.m.features
        : ops.features.map((f) => ({ ...f, id: id(f.id), sources: f.sources.map(id) }));
  if (ops.assemblies)
    out.assemblies = ops.assemblies.map((a) => {
      const c = { ...a, id: id(a.id) };
      if ('parent' in c) c.parent = id(c.parent);
      return c;
    });
  return out;
}
function run(s, step) {
  const { m, lib } = s,
    id = (name) => real(s, name);
  switch (step.op) {
    case 'add':
      return m.add({ ...step.piece });
    case 'addMany':
      return m.addMany(step.list.map((p) => ({ ...p })));
    case 'update':
      return m.update(id(step.id), patched(s, step.patch));
    case 'remove':
      return m.remove(id(step.id));
    case 'batch':
      return m.batch(translated(s, step.ops), step.label, step.key);
    case 'check':
      return m.check(translated(s, step.ops));
    case 'group':
      return m.group(step.ids.map(id), step.name);
    case 'ungroup':
      return m.ungroup(id(step.id));
    case 'gravity':
      return m.setGravity(step.on);
    case 'parameters':
      return m.setParameters(structuredClone(step.list), step.label);
    case 'addPattern':
      return m.addPattern({ ...step.pattern, sources: step.pattern.sources.map(id) });
    case 'editPattern': {
      const patch = { ...step.patch };
      if (patch.sources) patch.sources = patch.sources.map(id);
      return m.editPattern(id(step.id), patch);
    }
    case 'dissolve':
      return m.dissolvePattern(id(step.id));
    case 'undo':
      return m.undo();
    case 'redo':
      return m.redo();
    case 'replace': {
      // 0.12.0 answered nothing here. The model now says whether anything changed, which 0.12.0 shows by its revision.
      const { revision } = m,
        answer = m.replace(step.own ? m.serialize() : structuredClone(step.data));
      return lib === oracle ? m.revision !== revision : answer;
    }
    case 'transaction':
      return m.transaction(
        {
          rename: () => (m.name = step.name),
          nothing: () => {},
          reverse: () => (m.bricks = [...m.bricks].reverse()),
          trim: () => m.bricks.pop(),
          // Every piece replaced by one that reads the same, by one with its fields in another order, and by one
          // with a field a file would not show.
          copy: () => (m.bricks = m.bricks.map((b) => ({ ...b }))),
          rekey: () => (m.bricks = m.bricks.map((b) => Object.fromEntries(Object.entries(b).reverse()))),
          hollow: () => (m.bricks = m.bricks.map((b) => ({ ...b, hollow: undefined }))),
          drop: () => {
            m.name = 'gone';
            m.bricks = m.bricks.slice(1);
            m.assemblies = [];
            throw Error('boom');
          },
          pop: () => {
            m.bricks.pop();
            m.features = [];
            m.parameters = [{ name: 'lost', expr: '1' }];
            throw Error('boom');
          },
          // A caller writing to something it put in a list itself: as an edit, and as one that fails half-way.
          write: () => write(m, step),
          writeThrow: () => {
            write(m, step);
            throw Error('boom');
          },
        }[step.what],
        step.label,
        step.key,
      );
    // What the studio and the older tests do without asking the model: set gravity, load a saved project at boot, put
    // a piece straight into the list. And what only a test would do: put a group, a parameter or a pattern there, and
    // write to any of them afterwards.
    case 'direct':
      if (step.what === 'gravity') m.gravity = step.on;
      if (step.what === 'load')
        Object.assign(m, lib.validateProject(structuredClone(step.data), { gravity: m.gravity }));
      if (step.what === 'push') m.bricks.push({ ...step.piece });
      if (step.what === 'put') m[step.list].push(structuredClone(step.entry));
      if (step.what === 'write') write(m, step);
      if (step.what === 'source') m.features[step.at].sources.push(step.id);
      if (step.what === 'drop') m.bricks = m.bricks.slice(0, -1);
      if (step.what === 'emit') m.emit();
      return undefined;
  }
  throw Error('unknown step ' + step.op);
}
// Writes to an object that is in one of the model's lists, in place. Each model gets its own copy of the patch.
function write(m, step) {
  Object.assign(m[step.list || 'bricks'][step.at], structuredClone(step.patch));
}
// Where the model under test holds a piece that somebody else can still write to: one a caller put there itself.
// 0.12.0 never froze anything, so there the same piece can be written to as well.
const writable = (s) => s.m.bricks.flatMap((b, i) => (Object.isFrozen(b) ? [] : [i]));
function probe(s, p) {
  const { m } = s;
  if (p.ask === 'valid') return [m.valid({ ...p.piece }, real(s, p.ignore)), m.fits({ ...p.piece }, real(s, p.ignore))];
  if (p.ask === 'members') return m.members(real(s, p.id)).map((id) => named(s, id));
  if (p.ask === 'held')
    return [...m.space(p.ignore === undefined ? null : real(s, p.ignore)).holding].map((b) => named(s, b.id)).sort();
  return m.check(translated(s, p.ops));
}
// Everything a caller can read after a step.
function look(s, probes) {
  const { m } = s;
  return {
    file: JSON.stringify(canon(s, m.serialize())),
    state: strict(canon(s, fields(m))),
    undoLabel: m.undoLabel,
    redoLabel: m.redoLabel,
    past: m.past.length,
    future: m.future.length,
    fallen: m.fallen,
    dissolved: m.dissolved,
    lastAdded: m.lastAdded.map((id) => named(s, id)),
    revision: m.revision,
    fired: s.fired,
    probes: probes.map((p) => {
      try {
        return probe(s, p);
      } catch (err) {
        return `threw ${err.message}`;
      }
    }),
  };
}
// Every step still kept for undo and redo, label and document.
const history = (s) =>
  ['past', 'future'].map((k) => s.m[k].map(({ label, state }) => [label, strict(canon(s, fields(state)))]));
// 0.12.0 had no piece(id). Where the model under test has one, it answers as a walk of the list would: for every piece
// of a small build, and for a spread of them in a large one.
function lookups(s) {
  if (typeof s.m.piece !== 'function') return '';
  const every = Math.ceil(s.m.bricks.length / 80);
  for (const { id } of [...s.m.bricks.filter((b, i) => i % every === 0), ...s.m.bricks.slice(-2), { id: 'nope' }])
    if (s.m.piece(id) !== s.m.bricks.find((o) => o.id === id))
      return `  piece(${JSON.stringify(named(s, id))}) is not the piece the list holds under that id`;
  return '';
}
// Where two views of the same moment differ, said so that it can be read: which field, and what each model has there.
function differences(got, want) {
  const lines = [];
  for (const key of new Set([...Object.keys(want), ...Object.keys(got)])) {
    const a = strict(want[key]),
      b = strict(got[key]);
    if (a === b) continue;
    let at = 0;
    while (a[at] === b[at]) at++;
    const from = Math.max(0, at - 80);
    lines.push(`  ${key}\n    0.12.0: ${a.slice(from, at + 160)}\n    now:    ${b.slice(from, at + 160)}`);
  }
  return lines.join('\n');
}

const PARTS = [
  ...['b11', 'b12', 'b22', 'b24', 'p11', 'p12', 'p22', 'p44', 't12', 't22', 's22', 'r11', 'rp22', 'd22'],
  ...['n11a', 'n12o', 'h11a', 'h12o', 'l11r', 'l12e'],
];
const HEX = oracle.COLORS.map((c) => c[1]);
const BROKEN = [
  (b) => ({ ...b, part: 'zzz' }),
  (b) => ({ ...b, color: '#000000' }),
  (b) => ({ ...b, r: 4 }),
  (b) => ({ ...b, part: 'b24', r: 0, x: 14 }),
  (b) => ({ ...b, y: 96 }),
  (b) => ({ ...b, y: -1 }),
  (b) => ({ ...b, z: 1.5 }),
  (b) => ({ ...b, note: 'mine' }),
];
const ODD = [
  () => ({ note: 'kept' }),
  () => ({ note: undefined }),
  (b) => ({ x: b.x === 0 ? -0 : b.x }),
  () => ({ tag: 7 }),
  () => ({ meta: { a: [1, 2] } }),
  () => ({ color: 'red' }),
  () => ({ r: 7 }),
  () => ({ x: 0.5 }),
  () => ({ part: 'zzz' }),
  () => ({ y: -1 }),
  () => ({ x: 40 }),
  () => ({ y: 200 }),
  () => ({ x: NaN }),
];
const PARAMETERS = [
  [{ name: 'n', expr: '2' }],
  [{ name: 'n', expr: '3' }],
  [
    { name: 'n', expr: '2' },
    { name: 'gap', expr: 'n' },
    { name: 'rise', expr: '3' },
  ],
  [
    { name: 'n', expr: '4' },
    { name: 'gap', expr: '1' },
    { name: 'rise', expr: '1' },
  ],
  [
    { name: 'n', expr: '3' },
    { name: 'gap', expr: 'n - 1' },
  ],
  [
    { name: 'n', expr: '2' },
    { name: 'gap', expr: '2' },
    { name: 'rise', expr: 'max(3, n)', unit: 'plates' },
  ],
  [],
  [{ name: 'n', expr: '1 / 0' }],
  [
    { name: 'n', expr: 'gap' },
    { name: 'gap', expr: 'n' },
  ],
  [{ name: 'min', expr: '1' }],
  [{ name: 'n', expr: '2 +' }],
  [
    { name: 'n', expr: '2' },
    { name: 'n', expr: '3' },
  ],
  [{ name: 'n', expr: '2.5' }],
];
const COUNTS = ['2', '2', '3', '3', 'n', 'n', 'n + 1', '0', '1.5', 'ghost', String(LIMIT), String(LIMIT + 2)],
  ALONG = ['0', '1', '2', '2', '3', '-2', 'gap', 'n'],
  UP = ['0', '0', '0', '3', '1', 'rise'];
// A saved project small enough to read: a group, a parameter, a pattern, and one plate that floats.
const SMALL = {
  format: 'bricklab',
  version: 2,
  name: 'Small',
  bricks: [
    { id: 'a', part: 'b22', x: 0, y: 0, z: 0, r: 0, color: HEX[0] },
    { id: 'b', part: 'b22', x: 0, y: 3, z: 0, r: 0, color: HEX[1], assembly: 'g' },
    { id: 'c', part: 'p22', x: 0, y: 6, z: 0, r: 0, color: HEX[2], assembly: 'g' },
    { id: 'd', part: 'b11', x: 3, y: 0, z: 3, r: 0, color: HEX[3] },
    { id: 'row/1/0', part: 'b11', x: 5, y: 0, z: 3, r: 0, color: HEX[3], feature: 'row' },
    { id: 'e', part: 'p11', x: -3, y: 5, z: -3, r: 0, color: HEX[0] },
  ],
  assemblies: [{ id: 'g', name: 'Top' }],
  parameters: [{ name: 'n', expr: '2' }],
  features: [{ id: 'row', name: 'Row', sources: ['d'], count: 'n', x: '2', y: '0', z: '0' }],
};
const onPlate = new oracle.Model();

// The next steps of a session, chosen from what the 0.12.0 model holds, and what to ask both models afterwards. `own`
// lists the places of the pieces a caller can still write to, in the sessions where a caller does that.
function invent(r, view, mode, own = null) {
  const { int, pick, chance } = r,
    pieces = view.bricks,
    plain = pieces.filter((b) => b.feature === undefined),
    copies = pieces.filter((b) => b.feature !== undefined),
    groups = view.assemblies || [],
    patterns = view.features || [],
    several = (list, n) => [...new Set(Array.from({ length: n }, () => pick(list)))],
    someone = (list) => (list.length && chance(0.94) ? pick(list).id : 'nope');
  const where = () => {
    const t = pieces.length && chance(0.75) ? pick(pieces) : null;
    if (!t) return { x: int(9) - 4, y: chance(0.8) ? 0 : int(8), z: int(9) - 4 };
    const h = oracle.part(t.part).h,
      roll = r.next();
    if (roll < 0.6) return { x: t.x + int(3) - 1, y: t.y + h, z: t.z + int(3) - 1 };
    if (roll < 0.85) return { x: t.x + pick([-2, -1, 1, 2]), y: t.y, z: t.z + int(3) - 1 };
    return { x: t.x + int(2), y: t.y - pick([1, 3]), z: t.z + int(2) };
  };
  const sound = () => ({ part: pick(PARTS), ...where(), r: int(4), color: pick(HEX) });
  const fresh = () => {
    const b = sound();
    if (chance(0.05)) return pick(BROKEN)(b);
    return chance(0.2) ? { color: b.color, r: b.r, z: b.z, y: b.y, x: b.x, part: b.part } : b;
  };
  // A piece that is on the plate and well formed, whatever it touches: what a file or an older test could hold.
  const loose = () => {
    for (;;) {
      const b = sound();
      if (!onPlate.fits(b)) return { ...b, id: 'x' + int(1e9) };
    }
  };
  const tower = () => {
    const base = sound(),
      h = oracle.part(base.part).h,
      list = [base, { ...sound(), x: base.x, y: base.y + h, z: base.z }];
    if (chance(0.4)) list.push(fresh());
    return chance(0.5) ? list.reverse() : list;
  };
  const change = (b) => {
    const h = oracle.part(b.part)?.h || 3;
    return pick([
      () => ({ x: b.x + pick([-2, -1, 1, 2]) }),
      () => ({ z: b.z + pick([-2, -1, 1, 2]) }),
      () => ({ x: b.x + pick([-1, 1]), z: b.z + pick([-1, 1]) }),
      () => ({ r: (b.r + 1 + int(3)) % 4 }),
      () => ({ y: b.y + pick([1, 3, h]) }),
      () => ({ y: b.y - pick([1, 3, h]) }),
      () => ({ color: pick(HEX) }),
      () => ({ color: pick(HEX) }),
      () => ({ x: b.x }),
      () => ({ color: b.color, r: b.r }),
      () => ({}),
      () => ({ part: pick(PARTS) }),
      () => ({ x: b.x + 1, color: pick(HEX) }),
      () => pick(ODD)(b),
    ])();
  };
  const target = () =>
    copies.length && chance(0.1) ? pick(copies) : plain.length && chance(0.97) ? pick(plain) : null;
  const mixed = () => {
    const o = {};
    if (chance(0.55)) o.add = Array.from({ length: 1 + int(3) }, fresh);
    if (pieces.length && chance(0.7))
      o.update = several(pieces, 1 + int(3)).map((b) => ({ id: b.id, patch: change(b) }));
    if (pieces.length && chance(0.35)) o.remove = several(pieces, 1 + int(2)).map((b) => b.id);
    if (chance(0.03)) o.update = [...(o.update || []), { id: 'nope', patch: { x: 1 } }];
    return o;
  };
  const pattern = () => ({
    sources:
      plain.length && chance(0.9)
        ? several(plain, 1 + int(2)).map((b) => b.id)
        : [copies.length ? pick(copies).id : 'nope'],
    count: pick(COUNTS),
    x: pick(ALONG),
    y: pick(UP),
    z: pick(['0', '0', '2', '-3', 'gap']),
    name: pick([undefined, 'Row', 'Stairs', '']),
  });
  // The caller's write to the piece at one place in the list, which reads like `b`.
  const written = (at, b) => {
    const patch = pick([
        { x: b.x + pick([-1, 1]) },
        { y: b.y + pick([1, 3]) },
        { y: 0 },
        { r: (b.r + 1) % 4 },
        { color: pick(HEX) },
        { note: 'mine' },
        { x: b.x },
      ]),
      how = pick([
        { op: 'direct', what: 'write' },
        { op: 'direct', what: 'write' },
        { op: 'transaction', what: 'write', label: 'Write' },
        { op: 'transaction', what: 'writeThrow' },
      ]);
    return { ...how, at, patch, own: true };
  };
  const saved = () => {
    const { gravity, ...doc } = structuredClone(view);
    return pick([
      () => doc,
      () => ({ ...doc, name: 'Second draft', note: { kept: [1, 2] } }),
      () => {
        if (doc.bricks.length) doc.bricks[int(doc.bricks.length)].y += 3;
        return doc;
      },
      () => {
        doc.bricks.splice(int(doc.bricks.length + 1), 1);
        return doc;
      },
      () => {
        if (doc.bricks.length > 1) doc.bricks[0].id = doc.bricks[1].id;
        return doc;
      },
      () => ({ ...doc, version: 99 }),
      () => ({ ...doc, format: 'lego' }),
      () => ({ ...doc, bricks: 'none' }),
      () => ({ ...doc, assemblies: 'none' }),
      () => ({ ...doc, parameters: [{ name: 'n' }] }),
      () => ({ ...doc, features: [{ id: 'f', sources: [], count: 2, x: '1', y: '0', z: '0' }] }),
      () => ({ ...doc, bricks: doc.bricks.map((b) => ({ ...b, assembly: 'ghost' })) }),
      () => SMALL,
      () => null,
    ])();
  };
  const table = [
    [18, () => [{ op: 'add', piece: fresh() }]],
    [6, () => [{ op: 'addMany', list: tower() }]],
    [
      16,
      () => {
        const b = target();
        return [{ op: 'update', id: b ? b.id : 'nope', patch: change(b || sound()) }];
      },
    ],
    [4, () => [{ op: 'remove', id: someone(pieces) }]],
    [7, () => [{ op: 'batch', ops: mixed(), label: pick([undefined, 'Edit several']) }]],
    // Nudges: the same key within a moment of the last one is the same undo step.
    [
      6,
      () => {
        const list = plain.length ? several(plain, 1 + int(3)) : [],
          dx = pick([-1, 0, 1]),
          dz = pick([-1, 0, 1]),
          update = list.map((b) => ({ id: b.id, patch: { x: b.x + dx, z: b.z + dz } }));
        return [
          {
            op: 'batch',
            ops: { update },
            label: `Move ${list.length} pieces`,
            key: pick(['nudge', 'nudge', 'drag']),
            wait: pick([10, 300, 1100, 1300, 5000]),
          },
        ];
      },
    ],
    [3, () => [{ op: 'check', ops: mixed() }]],
    [
      5,
      () => {
        const ids = pieces.length ? several(pieces, 1 + int(4)).map((b) => b.id) : ['nope'];
        return [{ op: 'group', ids, name: pick([undefined, 'Wall', 'N'.repeat(70)]) }];
      },
    ],
    [
      1,
      () => {
        const g = groups.length ? pick(groups) : null,
          ids = g ? pieces.filter((b) => b.assembly === g.id).map((b) => b.id) : [];
        return [{ op: 'group', ids, name: 'Again' }];
      },
    ],
    [3, () => [{ op: 'ungroup', id: someone(groups) }]],
    [mode === 'switching' ? 4 : 0, () => [{ op: 'gravity', on: chance(0.9) ? !view.gravity : view.gravity }]],
    [5, () => [{ op: 'parameters', list: pick(PARAMETERS), label: pick([undefined, 'Set n']) }]],
    [8, () => [{ op: 'addPattern', pattern: pattern() }]],
    [
      patterns.length ? 7 : 1,
      () => {
        const patch = pick([
          { count: pick(COUNTS) },
          { x: pick(ALONG) },
          { y: pick(UP) },
          { name: 'Renamed' },
          {},
          { count: '2', z: '2' },
          { sources: plain.length ? several(plain, 1 + int(2)).map((b) => b.id) : ['nope'] },
        ]);
        return [{ op: 'editPattern', id: someone(patterns), patch }];
      },
    ],
    [patterns.length ? 2 : 1, () => [{ op: 'dissolve', id: someone(patterns) }]],
    [7, () => Array.from({ length: 1 + int(4) }, () => ({ op: 'undo' }))],
    [5, () => Array.from({ length: 1 + int(4) }, () => ({ op: 'redo' }))],
    [2, () => [{ op: 'replace', data: saved() }]],
    [1, () => [{ op: 'replace', own: true }]],
    [
      3,
      () => {
        const what = pick(['rename', 'rename', 'nothing', 'reverse', 'trim', 'drop', 'pop', 'copy', 'rekey', 'hollow']);
        return [
          {
            op: 'transaction',
            what,
            name: pick(['Tower', 'Bridge', view.name]),
            label: pick([undefined, 'Rename']),
            key: pick([undefined, 'name']),
            wait: pick([10, 2000]),
          },
        ];
      },
    ],
    // Lists handed to batch as they are: the model's own (nothing to regenerate) or a caller's.
    [
      2,
      () => {
        const ops = pick([
          { parameters: 'own' },
          { features: 'own' },
          { parameters: pick(PARAMETERS) },
          { features: patterns.map((f) => ({ ...f, count: pick(COUNTS) })) },
          { assemblies: groups.map((g, i) => (i ? g : { ...g, name: 'Renamed' })) },
          { assemblies: groups.slice(1) },
          { ...mixed(), parameters: pick(PARAMETERS) },
        ]);
        return [{ op: 'batch', ops, label: 'Lists' }];
      },
    ],
    // Patches no part of the studio sends, which the model accepts all the same.
    [
      1,
      () => {
        const b = plain.length ? pick(plain) : null,
          other = pieces.length ? pick(pieces) : null,
          patch = pick([
            { id: other ? other.id : 'twin' },
            { id: 'twin' },
            { assembly: groups.length ? pick(groups).id : 'ghost' },
            { feature: patterns.length ? pick(patterns).id : 'ghost' },
          ]);
        return [{ op: 'update', id: b ? b.id : 'nope', patch }];
      },
    ],
    [
      2,
      () => {
        const what = pick(['gravity', 'push', 'push', 'drop', 'emit']);
        if (what === 'gravity' && mode !== 'switching') return [{ op: 'direct', what: 'emit' }];
        return [{ op: 'direct', what, on: !view.gravity, piece: loose() }];
      },
    ],
    // A caller that puts a piece in the list itself and writes to it: outside any edit, as an edit of its own, and as
    // one that fails half-way. An edit or two may come between, so that a step kept for undo holds the piece by then.
    [
      own ? 16 : 0,
      () => {
        const piece = loose(),
          paint = plain.length ? [{ op: 'update', id: pick(plain).id, patch: { color: pick(HEX) } }] : [],
          between = pick([[], [], [{ op: 'add', piece: fresh() }], paint, [{ op: 'add', piece: fresh() }, ...paint]]);
        return [{ op: 'direct', what: 'push', piece }, ...between, written(pieces.length, piece)];
      },
    ],
    [
      own?.length ? 8 : 0,
      () => {
        const at = pick(own);
        return [written(at, pieces[at])];
      },
    ],
  ];
  // A build that has grown large is thinned, so sessions stay quick.
  const steps =
    pieces.length > 60 && chance(0.6)
      ? [{ op: 'remove', id: pick(pieces).id }]
      : (() => {
          let at = r.next() * table.reduce((n, [w]) => n + w, 0);
          for (const [w, make] of table) if ((at -= w) < 0) return make();
          return [{ op: 'undo' }];
        })();
  const probes = [
    { ask: 'valid', piece: fresh() },
    { ask: 'valid', piece: fresh(), ignore: someone(pieces) },
  ];
  if (pieces.length) {
    const b = pick(pieces);
    probes.push({ ask: 'valid', piece: { ...sound(), part: b.part, x: b.x, y: b.y, z: b.z, r: b.r }, ignore: b.id });
    probes.push({ ask: 'members', id: b.id });
  }
  if (chance(0.3)) probes.push({ ask: 'held', ignore: chance(0.5) ? someone(pieces) : undefined });
  if (chance(0.15)) probes.push({ ask: 'check', ops: mixed() });
  return { steps, probes };
}

// MODEL_ORACLE_STATS=1 prints what the sessions did: how each kind of step ended, and how far the builds went.
const STATS = Boolean(process.env.MODEL_ORACLE_STATS),
  tally = new Map(),
  most = { pieces: 0, groups: 0, patterns: 0, parameters: 0, kept: 0 },
  took = [];
const bump = (key) => tally.set(key, (tally.get(key) || 0) + 1);
function count(step, seen, m) {
  const how =
    'threw' in seen
      ? `threw ${seen.threw}`
      : typeof seen.returned === 'string'
        ? seen.returned
        : seen.returned === false
          ? 'nothing to do'
          : 'done';
  bump(`${step.op}${step.what ? ' ' + step.what : ''}: ${how}`);
  if (!random.running) return;
  if (seen.fallen) bump('steps after which pieces had fallen');
  if (seen.dissolved) bump('steps after which a pattern had dissolved');
  if (m.gravity) bump('steps with gravity on');
  if (m.features.length) bump('steps with a pattern in the build');
  if (m.past.length === 80) bump('steps with all 80 undo steps in use');
  if (m.bricks.length >= 20) bump('steps with 20 pieces or more');
  most.pieces = Math.max(most.pieces, m.bricks.length);
  most.groups = Math.max(most.groups, m.assemblies.length);
  most.patterns = Math.max(most.patterns, m.features.length);
  most.parameters = Math.max(most.parameters, m.parameters.length);
  most.kept = Math.max(most.kept, m.past.length);
}
if (STATS)
  process.on('exit', () => {
    for (const [key, n] of [...tally].sort()) console.log(String(n).padStart(7), key);
    console.log('most at once in a random session:', JSON.stringify(most));
    console.log('slowest sessions (seed, ms):', JSON.stringify(took.sort((a, b) => b[1] - a[1]).slice(0, 5)));
  });

// One step on both models, then everything compared. `where` says how to get back here.
function advance(pair, step, probes, where) {
  // A random session writes only to a piece that is still the caller's own object in the model under test. Where an
  // undo or a fall has put one of the model's own there, 0.12.0 would take the write and the model now refuses it,
  // which tests/model-values.test.js holds it to, so there is nothing to compare.
  if (step.own && Object.isFrozen(pair[1].m.bricks[step.at])) return;
  clock += step.wait ?? 40;
  const [want, got] = pair.map((s) => {
    let outcome;
    try {
      outcome = { returned: run(s, step) };
    } catch (err) {
      outcome = { threw: `${err.constructor.name}: ${err.message}` };
    }
    learn(s);
    return { ...outcome, ...look(s, probes) };
  });
  const wrong = differences(got, want) || lookups(pair[1]);
  if (wrong) assert.fail(`${where}: ${JSON.stringify(step).slice(0, 400)}\n${wrong}`);
  if (STATS) count(step, want, pair[0].m);
}
function compareHistory(pair, where) {
  const [want, got] = pair.map(history);
  ['undo', 'redo'].forEach((kind, k) => {
    for (let n = 0; n < Math.max(want[k].length, got[k].length); n++) {
      const [label, state] = want[k][n] || [],
        wrong = differences({ label: got[k][n]?.[0], state: got[k][n]?.[1] }, { label, state });
      if (wrong) assert.fail(`${where}: what is kept for ${kind} differs at entry ${n}\n${wrong}`);
    }
  });
}
const seen = (s) => ({ ...canon(s, s.m.serialize()), gravity: s.m.gravity });

// `writing` sessions add a caller that writes to pieces it put in the list itself.
function session(seed, steps, writing = false) {
  const mode = MODES[seed % MODES.length],
    // Every eighth session runs long enough to fill the 80 undo steps and push the oldest out. The three gravity
    // settings take turns by seed, so each of them gets one of those in every 24 sessions.
    count = seed % 8 === 0 ? steps * 5 : steps,
    r = random(seed),
    pair = [side(oracle, mode === 'on'), side(shipped, mode === 'on')],
    kind = writing ? ', a caller writing to its own pieces' : '',
    where = (i) =>
      `seed ${seed}, gravity ${mode}${kind}, step ${i} (MODEL_ORACLE_SEED=${seed} runs this session alone)`;
  clock = 1000;
  let i = 0;
  // Some sessions start the way the studio boots: the saved setting and the saved project are put in place directly.
  if (r.chance(0.3)) {
    advance(
      pair,
      { op: 'direct', what: 'gravity', on: mode === 'on' || (mode === 'switching' && r.chance(0.5)) },
      [],
      where(i++),
    );
    advance(pair, { op: 'direct', what: 'load', data: SMALL }, [], where(i++));
  }
  if (r.chance(0.5)) advance(pair, { op: 'parameters', list: PARAMETERS[2] }, [], where(i++));
  random.running = true;
  while (i < count) {
    const { steps, probes } = invent(r, seen(pair[0]), mode, writing ? writable(pair[1]) : null);
    for (const step of steps) advance(pair, step, probes, where(i++));
    if (i % 25 < steps.length) compareHistory(pair, where(i));
  }
  random.running = false;
  // Everything is undone and then redone, so every kept step is put back at least once.
  compareHistory(pair, where(i));
  for (const op of ['undo', 'redo']) for (let n = 0; n < 82; n++) advance(pair, { op }, [], where(i++));
  return pair;
}

for (const mode of MODES)
  test(`random sessions agree with 0.12.0 after every step, gravity ${mode}`, () => {
    withClock(() => {
      if (ONLY !== null) {
        if (MODES[ONLY % MODES.length] === mode) session(ONLY, STEPS);
        return;
      }
      for (let seed = 1; seed <= SESSIONS; seed++) {
        if (MODES[seed % MODES.length] !== mode) continue;
        const start = process.hrtime.bigint();
        session(seed, STEPS);
        took.push([seed, Math.round(Number(process.hrtime.bigint() - start) / 1e6)]);
      }
    });
  });

// 0.12.0 copied every piece into every step it kept, so a caller could write to a piece it had put in the list and
// history never knew. The steps now share the pieces, and these sessions hold the model to what 0.12.0 did for a
// caller like that. One session for every three of the others, the gravity settings taking turns.
test('random sessions agree with 0.12.0 when a caller writes to the pieces it put in the list itself', () => {
  withClock(() => {
    if (ONLY !== null) return void session(ONLY, STEPS, true);
    for (let seed = 1; seed <= Math.ceil(SESSIONS / 3); seed++) session(seed, STEPS, true);
  });
});

// A scripted session: each entry is a step, or a function of what the 0.12.0 model holds that gives one.
function script(gravity, entries) {
  const pair = [side(oracle, gravity), side(shipped, gravity)];
  withClock(() => {
    clock = 1000;
    entries.forEach((entry, i) => {
      const step = typeof entry === 'function' ? entry(seen(pair[0])) : entry;
      advance(pair, step, [], `scripted step ${i}`);
    });
    compareHistory(pair, 'at the end of the script');
  });
  return pair;
}
const brick = (x, y, z, more = {}) => ({ part: 'b11', x, y, z, r: 0, color: HEX[0], ...more });

test('at the piece limit the two refuse and accept the same edits', () => {
  const full = {
    format: 'bricklab',
    version: 1,
    name: 'Full',
    bricks: Array.from({ length: LIMIT - 2 }, (_, i) => ({
      id: 'p' + i,
      part: 'p11',
      x: (i % 32) - 16,
      y: Math.floor(i / 1024),
      z: (Math.floor(i / 32) % 32) - 16,
      r: 0,
      color: HEX[i % HEX.length],
    })),
  };
  // The first plate layer that is free above the full ones.
  const top = Math.ceil(LIMIT / 1024);
  for (const gravity of [false, true])
    script(gravity, [
      { op: 'replace', data: full },
      { op: 'add', piece: brick(0, top, 0) },
      { op: 'addMany', list: [brick(1, top, 0), brick(2, top, 0)] },
      { op: 'add', piece: brick(1, top, 0) },
      { op: 'add', piece: brick(2, top, 0) },
      { op: 'addMany', list: [brick(3, top, 0)] },
      { op: 'batch', ops: { add: [brick(3, top, 0)], remove: ['nope'] } },
      (v) => ({ op: 'batch', ops: { add: [brick(3, top, 0)], remove: [v.bricks[LIMIT - 1].id] }, label: 'Swap' }),
      (v) => ({ op: 'addPattern', pattern: { sources: [v.bricks[LIMIT - 1].id], count: '2', x: '1', y: '0', z: '0' } }),
      (v) => ({ op: 'remove', id: v.bricks[0].id }),
      (v) => ({ op: 'addPattern', pattern: { sources: [v.bricks[LIMIT - 2].id], count: '3', x: '1', y: '0', z: '0' } }),
      (v) => ({ op: 'addPattern', pattern: { sources: [v.bricks[LIMIT - 2].id], count: '2', x: '1', y: '0', z: '0' } }),
      { op: 'add', piece: brick(6, top, 0) },
      (v) => ({ op: 'update', id: v.bricks[5].id, patch: { color: HEX[3] } }),
      { op: 'undo' },
      { op: 'undo' },
      { op: 'undo' },
      { op: 'redo' },
      {
        op: 'replace',
        data: { ...full, bricks: [...full.bricks, ...full.bricks, ...full.bricks].slice(0, LIMIT + 1) },
      },
    ]);
});

test('two pieces given the same id by a patch are handled as 0.12.0 handled them', () => {
  for (const gravity of [false, true])
    script(gravity, [
      { op: 'add', piece: brick(0, 0, 0) },
      { op: 'add', piece: brick(2, 0, 0) },
      { op: 'add', piece: brick(4, 0, 0) },
      // The first piece takes the third one's id.
      (v) => ({ op: 'update', id: v.bricks[0].id, patch: { id: v.bricks[2].id } }),
      (v) => ({ op: 'update', id: v.bricks[2].id, patch: { color: HEX[2] } }),
      (v) => ({ op: 'batch', ops: { update: [{ id: v.bricks[2].id, patch: { color: HEX[4] } }] } }),
      (v) => ({ op: 'addPattern', pattern: { sources: [v.bricks[1].id], count: '2', x: '0', y: '0', z: '2' } }),
      (v) => ({ op: 'update', id: v.bricks[2].id, patch: { color: HEX[5] } }),
      (v) => ({ op: 'update', id: v.bricks[3].id, patch: { color: HEX[5] } }),
      // The pattern's source takes its copy's id, which leaves the pattern without a source.
      (v) => ({ op: 'update', id: v.bricks[1].id, patch: { id: v.bricks[3].id } }),
      (v) => ({ op: 'update', id: v.bricks[1].id, patch: { color: HEX[6] } }),
      (v) => ({ op: 'batch', ops: { update: [{ id: v.bricks[1].id, patch: { x: 7 } }] } }),
      (v) => ({ op: 'group', ids: [v.bricks[2].id, v.bricks[1].id] }),
      (v) => ({ op: 'remove', id: v.bricks[0].id }),
      { op: 'undo' },
      { op: 'undo' },
      { op: 'redo' },
    ]);
});

test('an edit that looks a piece up and then puts another in its place is followed by what followed in 0.12.0', () => {
  const run = (lib, gravity, nested) => {
    const m = new lib.Model({ gravity }),
      said = [];
    for (const x of [0, 2, 4]) m.add(brick(x, 0, 0));
    const id = m.bricks[1].id,
      turn = () => said.push(m.update(id, { r: 1 }));
    m.transaction(() => {
      said.push(m.members(id).length, m.check({ update: [{ id, patch: { x: 0 } }] }));
      m.bricks[1] = { ...m.bricks[1], color: HEX[3] };
      if (nested) turn();
    });
    if (!nested) turn();
    said.push(m.batch({ update: [{ id, patch: { z: 2 } }] }), m.past.length, m.revision, Object.keys(m.bricks));
    m.remove(id);
    m.undo();
    return [said, m.bricks.map(({ id: own, ...rest }) => ({ ...rest, chosen: own === id }))];
  };
  for (const gravity of [false, true])
    for (const nested of [false, true]) assert.deepEqual(run(shipped, gravity, nested), run(oracle, gravity, nested));
});

test('what counts as an edit, and what as none, is the same in both', () => {
  const whole = (what) => ({ op: 'transaction', what, name: 'Untitled build' }),
    // Each patch twice, once through update and once through batch: the second time it sets what is already there.
    twice = (n, patches) =>
      patches.flatMap((patch) => [
        (v) => ({ op: 'update', id: v.bricks[n].id, patch }),
        (v) => ({ op: 'batch', ops: { update: [{ id: v.bricks[n].id, patch }] } }),
      ]);
  for (const gravity of [false, true]) {
    const [, s] = script(gravity, [
      { op: 'add', piece: brick(0, 0, 0) },
      { op: 'add', piece: brick(2, 0, 0) },
      // The first piece never holds undefined, so two of its objects are compared field by field.
      ...twice(0, [{ x: -0 }, { x: 0 }, { tag: 7 }, { tag: '7' }, { tag: true }, { tag: 'true' }, { tag: 0 }]),
      ...twice(0, [{ tag: -0 }, { tag: null }, { tag: NaN }]),
      whole('copy'),
      ...twice(0, [{ tag: Infinity }, { tag: -Infinity }, { meta: { a: [1, 2] } }, { meta: { a: [1, 2] } }]),
      ...twice(0, [{ meta: { a: [1, 3] } }, { meta: { a: [1, undefined] } }, { meta: { a: [1, null] } }]),
      ...twice(0, [{ meta: {} }, { meta: [] }, { meta: '' }, { color: HEX[0], r: 0 }, {}]),
      ...twice(1, [{ note: 'kept' }, { note: 'kept' }, { note: undefined }, { note: undefined }]),
      ...['copy', 'hollow', 'hollow', 'rekey', 'rekey', 'reverse', 'copy', 'nothing'].map(whole),
      { op: 'undo' },
      { op: 'undo' },
      { op: 'redo' },
    ]);
    // Of all those steps 19 are edits: the two pieces, twelve of the first piece's patches and two of the second's
    // the first time round, both changes of field order, and the reversed list.
    assert.equal(s.m.past.length + s.m.future.length, 19);
  }
});

test('a caller that writes to what it put in the lists itself gets what 0.12.0 gave it', () => {
  const mine = (id, x, y = 0) => ({ op: 'direct', what: 'push', piece: { ...brick(x, y, 0), id } });
  for (const gravity of [false, true]) {
    const [, s] = script(gravity, [
      mine('m1', 0),
      { op: 'add', piece: brick(4, 0, 4) },
      // The add kept a step with the piece in it. Writing to the piece now does not reach that step.
      { op: 'direct', what: 'write', at: 0, patch: { x: 2 } },
      { op: 'undo' },
      { op: 'redo' },
      // An edit that fails half-way goes back to the piece as it was.
      mine('m2', -4),
      { op: 'transaction', what: 'writeThrow', at: 2, patch: { x: -6, note: 'lost' } },
      // One that goes through is an edit like any other, and one that sets what is there is none.
      mine('m3', -8),
      { op: 'transaction', what: 'write', at: 3, patch: { x: -10 }, label: 'Shift' },
      { op: 'transaction', what: 'write', at: 3, patch: { x: -10 }, label: 'Shift' },
      { op: 'undo' },
      { op: 'redo' },
      // A piece written into the air: with gravity on, the next edit brings it down.
      mine('m4', 8),
      { op: 'direct', what: 'write', at: 4, patch: { y: 5 } },
      { op: 'add', piece: brick(-12, 0, 6) },
      { op: 'undo' },
      { op: 'redo' },
      // A group, a parameter and a pattern put in the lists directly, with a piece of the caller's in the group.
      { op: 'direct', what: 'put', list: 'assemblies', entry: { id: 'G', name: 'Mine' } },
      { op: 'direct', what: 'push', piece: { ...brick(0, 0, 8), id: 'm5', assembly: 'G' } },
      { op: 'direct', what: 'put', list: 'parameters', entry: { name: 'k', expr: '2' } },
      {
        op: 'direct',
        what: 'put',
        list: 'features',
        entry: { id: 'row', name: 'Row', sources: ['m5'], count: 'k', x: '2', y: '0', z: '0' },
      },
      { op: 'add', piece: brick(-12, 0, -6) },
      { op: 'direct', what: 'write', list: 'assemblies', at: 0, patch: { name: 'Renamed' } },
      { op: 'direct', what: 'write', list: 'parameters', at: 0, patch: { expr: '3' } },
      { op: 'direct', what: 'write', list: 'features', at: 0, patch: { count: '4', name: 'Longer' } },
      { op: 'direct', what: 'source', at: 0, id: 'm1' },
      {
        op: 'transaction',
        what: 'writeThrow',
        list: 'parameters',
        at: 0,
        patch: { expr: '9', unit: 'studs' },
      },
      { op: 'undo' },
      { op: 'redo' },
      // The first edit that regenerates makes the pattern's copies, in both.
      (v) => ({ op: 'update', id: v.bricks[1].id, patch: { color: HEX[5] } }),
      { op: 'undo' },
      { op: 'undo' },
      { op: 'undo' },
    ]);
    assert.equal(s.m.future.length, 3);
  }
});

test('edits that share a key within a moment are one undo step, in both', () => {
  const nudge =
    (dx, wait, key = 'nudge') =>
    (v) => ({
      op: 'batch',
      ops: { update: [{ id: v.bricks[0].id, patch: { x: v.bricks[0].x + dx } }] },
      label: 'Nudge',
      key,
      wait,
    });
  const [, s] = script(false, [
    { op: 'add', piece: brick(0, 0, 0) },
    nudge(1, 5000),
    nudge(1, 100),
    nudge(1, 1199),
    nudge(1, 1200),
    nudge(1, 100, 'drag'),
    nudge(0, 100, 'drag'),
    nudge(1, 100, 'drag'),
    { op: 'undo' },
    nudge(1, 100, 'drag'),
  ]);
  assert.deepEqual(
    s.m.past.map((p) => p.label),
    ['Place Brick 1 × 1', 'Nudge', 'Nudge', 'Nudge'],
  );
});
