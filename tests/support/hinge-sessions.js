// Editing sessions made up from a seed, for tests/joints-identity.test.js: whole builds of every part there is, on whole
// and half studs, on every plate and on the table, with groups, locks, finishes, parameters and all three kinds of
// pattern. A step is plain data made from what one model holds, so two models can be given the same one.
import { random } from '../identical/random.js';
import { outcome } from '../identical/compare.js';

// Five of the first twelve colours, and three that need a file of version 8.
const HEX = ['#f4c747', '#ef6454', '#2895a6', '#397bd6', '#65a45b', '#c31826', '#22407c', '#bcc7ce'];

// What a step does to a side, { lib, m }.
export const DO = {
  add: ({ m }, { piece }) => m.add(piece),
  update: ({ m }, { id, patch }) => m.update(id, patch),
  remove: ({ m }, { id }) => m.remove(id),
  batch: ({ m }, { ops }) => m.batch(ops, 'Several'),
  check: ({ m }, { ops }) => m.check(ops),
  hand({ m, lib: { cad } }, { ids, how, by }) {
    const some = m.bricks.filter((b) => ids.includes(b.id));
    if (how === 'array') return m.addMany(cad.arrayed(some, 3, by));
    if (how === 'circle') return m.addMany(cad.circled(some, 4, { x: by.x, z: by.z }));
    const update =
      how === 'move'
        ? cad.moved(some, by)
        : how === 'turn'
          ? cad.rotated(some)
          : cad.mirrored(some, how === 'x' ? 'x' : 'z');
    return m.batch({ update }, `Hand ${how}`, 'hand');
  },
  group: ({ m }, { ids }) => m.group(ids),
  ungroup: ({ m }, { id }) => m.ungroup(id),
  gravity: ({ m }, { on }) => m.setGravity(on),
  plate: ({ m }, { plate }) => m.setPlate(plate),
  parameters: ({ m }, { list }) => m.setParameters(list),
  addPattern: ({ m }, { pattern }) => m.addPattern(pattern),
  editPattern: ({ m }, { id, patch }) => m.editPattern(id, patch),
  dissolve: ({ m }, { id }) => m.dissolvePattern(id),
  rename: ({ m }, { name }) => m.transaction(() => (m.name = name), 'Rename'),
  undo: ({ m }) => m.undo(),
  redo: ({ m }) => m.redo(),
  reopen: ({ m }) => m.replace(JSON.parse(JSON.stringify(m.serialize()))),
  replace: ({ m }, { data }) => m.replace(data),
};

// A piece somewhere it may well fit: on top of another, beside one, or down on the ground.
export function candidate(r, lib, m, parts) {
  const { model, snap } = lib,
    part = r.pick(parts),
    turn = r.int(4),
    color = r.pick(HEX),
    on = m.bricks.length && r.chance(0.75) ? r.pick(m.bricks) : null,
    off = r.chance(0.12) ? r.pick([{ dx: 10 }, { dz: 10 }, { dx: 10, dz: 10 }]) : {};
  if (on && r.chance(0.35)) {
    const a = model.bounds(on),
      point = { x: a.X / 2 + r.int(a.X2 - a.X) / 2, y: a.y2 * model.UNIT, z: a.Z / 2 + r.int(a.Z2 - a.Z) / 2 },
      { spot } = snap.solve(m, { part, r: turn, color, target: on, point });
    return { part, color, ...spot };
  }
  const { w, d } = model.dims({ part, r: turn }),
    a = on && model.bounds(on),
    at = !on
      ? { x: r.between(-9, 7), y: 0, z: r.between(-9, 7) }
      : r.chance(0.7)
        ? { x: a.x + r.between(1 - w, a.w - 1), y: a.y2, z: a.z + r.between(1 - d, a.d - 1) }
        : r.pick([
            { x: a.x2, y: a.y, z: a.z },
            { x: a.x - w, y: a.y, z: a.z },
            { x: a.x, y: a.y, z: a.z2 },
            { x: a.x, y: a.y, z: a.z - d },
          ]);
  return { part, r: turn, color, ...at, ...off };
}

const PARAMETERS = [
  [{ name: 'n', expr: '2' }],
  [
    { name: 'n', expr: '3' },
    { name: 'gap', expr: 'n + 1' },
  ],
  [{ name: 'n', expr: '1 / 0' }],
  [],
];
// The next step of a session.
export function invent(r, lib, m, { parts, gravity = false, reopens = true }) {
  const { bricks, assemblies, features } = m,
    plain = bricks.filter((b) => !b.feature),
    fresh = () => candidate(r, lib, m, parts),
    one = (list) => (list.length ? r.pick(list).id : 'nope'),
    some = (n = 4) => {
      // As a hand picks them: now and then one is picked with the whole of its group.
      const list = r.several(plain, 1 + r.int(n)).map((b) => b.id);
      return r.chance(0.6) ? [...new Set(list.flatMap((id) => m.members(id)))] : list;
    },
    change = (b) =>
      r.pick([
        { x: b.x + r.pick([-2, -1, 1, 2]) },
        { z: b.z + r.pick([-2, -1, 1, 2]) },
        { y: Math.max(0, b.y + r.pick([-3, -1, 1, 3])) },
        { r: r.int(4) },
        { color: r.pick(HEX) },
        { finish: r.pick(['transparent', 'metallic', 'solid']) },
        { locked: r.chance(0.4) },
        { dx: r.pick([0, 10]), dz: r.pick([0, 10]) },
        { part: r.pick(parts) },
      ]),
    ops = () => ({
      add: r.chance(0.6) ? Array.from({ length: 1 + r.int(2) }, fresh) : [],
      update: r.chance(0.6) ? r.several(bricks, 1 + r.int(2)).map((b) => ({ id: b.id, patch: change(b) })) : [],
      remove: r.chance(0.3) ? r.several(plain, 1 + r.int(2)).map((b) => b.id) : [],
    }),
    pattern = () => ({
      sources: r.several(plain, 1 + r.int(2)).map((b) => b.id),
      ...r.pick([
        { count: r.pick(['2', '3', 'n']), x: r.pick(['2', '-3', '4', 'gap']), y: r.pick(['0', '0', '3']), z: '0' },
        { kind: 'circular', count: r.pick(['2', '4']), cx: `${r.between(-4, 4)}`, cz: `${r.between(-4, 4)}` },
        { kind: 'mirror', axis: r.pick(['x', 'z']), at: r.pick(['0', '2', '-3', '0.5']) },
      ]),
    });
  return r.weighted([
    [22, () => ({ op: 'add', piece: fresh() })],
    [bricks.length ? 12 : 0, () => ((b) => ({ op: 'update', id: b.id, patch: change(b) }))(r.pick(bricks))],
    [5, () => ({ op: 'remove', id: one(bricks) })],
    [8, () => ({ op: 'batch', ops: ops() })],
    [4, () => ({ op: 'check', ops: ops() })],
    [
      bricks.length ? 14 : 0,
      () => ({
        op: 'hand',
        ids: some(),
        how: r.pick(['move', 'move', 'move', 'turn', 'turn', 'x', 'z', 'array', 'circle']),
        by: { x: r.between(-3, 3), y: r.pick([0, 0, 1, 3]), z: r.between(-3, 3), X: r.pick([0, 0, 0, 1]) },
      }),
    ],
    [bricks.length > 1 ? 6 : 0, () => ({ op: 'group', ids: some() })],
    [assemblies.length ? 2 : 0, () => ({ op: 'ungroup', id: one(assemblies) })],
    [gravity ? 4 : 0, () => ({ op: 'gravity', on: !m.gravity })],
    [2, () => ({ op: 'plate', plate: r.pick([16, 32, 48, 64, 0]) })],
    [2, () => ({ op: 'parameters', list: r.pick(PARAMETERS) })],
    [plain.length ? 5 : 0, () => ({ op: 'addPattern', pattern: pattern() })],
    [
      features.length ? 3 : 0,
      () => ({ op: 'editPattern', id: one(features), patch: { count: r.pick(['2', '4', 'n']) } }),
    ],
    [features.length ? 2 : 0, () => ({ op: 'dissolve', id: one(features) })],
    [2, () => ({ op: 'rename', name: r.pick(['Tower', 'Gate']) })],
    [9, () => ({ op: 'undo' })],
    [6, () => ({ op: 'redo' })],
    [reopens ? 2 : 0, () => ({ op: 'reopen' })],
  ])();
}

// All that a model says of the build it holds, and of the edit it made last. `past` are the fields that speak of history.
export function state({ m }) {
  return {
    file: JSON.stringify(m.serialize()),
    bricks: m.bricks,
    lists: [m.assemblies, m.parameters, m.features, m.cameras, m.instructions],
    rest: [m.name, m.gravity, m.plate, m.width, m.extra],
    edit: [m.fallen, m.dissolved, m.lastAdded.length],
  };
}
export const history = ({ m }) => ({
  labels: [m.undoLabel, m.redoLabel],
  depth: [m.past.length, m.future.length],
  revision: m.revision,
  work: [m.supportPasses, m.supportAsked],
});
// What the modules answer about the build, the same questions of whoever is asked.
export function answers({ lib, m }, { pieces, id }) {
  const { model, connect, check, steps, bom, snap, alternatives } = lib,
    index = model.columns(m.bricks),
    held = model.heldSet(m.bricks, index),
    names = (list) => [...list].map((o) => o.id);
  return {
    contacts: m.bricks.map((b) => {
      const c = model.contacts(b, index);
      return [names(c.below), names(c.above), names(c.beside), [...c.gripBelow.values()], [...c.gripAbove.values()]];
    }),
    held: m.bricks.map((b) => held.has(b)),
    settled: outcome(() => model.settle(m.bricks)),
    graph: [...connect.graph(m.bricks)],
    findings: check.diagnose(m.bricks, m),
    steps: steps.buildSteps(m.bricks),
    list: bom.partsList(m.bricks),
    csv: bom.partsCsv(m.bricks),
    connectors: m.bricks.map(connect.worldConnectors),
    fits: pieces.flatMap((b) => [m.fits(b), m.fits(b, id), m.valid(b), m.valid(b, id)]),
    solved: pieces.map((b) => {
      const target = m.piece(id) ?? null,
        point = target
          ? { x: target.x + 0.5, y: model.bounds(target).y2 * model.UNIT, z: target.z + 0.5 }
          : { x: b.x, y: 0, z: b.z };
      return snap.solve(m, { part: b.part, r: b.r, color: b.color, target, point });
    }),
    others: pieces
      .slice(0, 1)
      .map((b) =>
        alternatives.alternatives(m, { part: b.part, r: b.r, color: b.color, point: { x: b.x, y: 0, z: b.z } }),
      ),
  };
}
export { random };
