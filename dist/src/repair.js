// What Check can put right by itself, with no renderer in it. A repair is worked out for one finding, tried on the build,
// and offered only where it helps: pieces the finding named are named no longer, and there is no new error. One for a warning
// brings no other warning either. A drop may, since a piece that lies loose is better than one in the air, and says for how
// many pieces. What needs the builder's own idea of the build (a load on one stud, parts that stand apart, a parameter) has
// none.
import { PARTS, bounds, columns, contacts, dims, finishOf, neighbours, offsetsOf, settle } from './model.js';
import { components, graph } from './connect.js';
import { diagnose, reaches, tooFar } from './check.js';
import { problems } from './params.js';

const WAYS = { floating: drop, loose: grip, cantilever: support };
export const repairable = ({ code }) => code === 'pattern' || Object.hasOwn(WAYS, code);

const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const free = (b) => b.locked !== true && b.feature === undefined;

// Each way gives the finding's pieces in units that can be mended one without the other: { ids, add, update }.

// What floats falls to what is below it. Pieces that hold on to each other go together, and one that is locked keeps those
// with it. A pattern's copies go where their source goes.
function drop({ bricks }, ids) {
  const on = new Set(ids),
    floating = bricks.filter((b) => on.has(b.id)),
    byId = new Map(floating.map((b) => [b.id, b])),
    units = components(floating)
      .map((s) => [...s].map((id) => byId.get(id)))
      .filter((list) => !list.some((b) => b.locked === true)),
    stay = new Set(floating);
  for (const b of units.flat()) stay.delete(b);
  const down = new Map(settle(bricks.filter((b) => !stay.has(b))).bricks.map((b) => [b.id, b.y]));
  return units.map((list) => ({
    ids: list.map((b) => b.id),
    update: list.filter(free).map((b) => ({ id: b.id, patch: { y: down.get(b.id) } })),
  }));
}
// The plate that takes a tile's place: as large, and round where the tile is.
const plateFor = new Map(
  PARTS.filter((p) => p.tile).map((t) => [
    t.id,
    PARTS.find(
      (p) => p.h === 1 && p.w === t.w && p.d === t.d && !p.round === !t.round && !p.tile && !p.vol && !p.top && !p.bot,
    )?.id,
  ]),
);
// What only lies on a tile is held by the studs of a plate in the tile's place.
function grip(model, ids) {
  const { bricks } = model,
    on = new Set(ids),
    index = columns(bricks),
    byId = new Map(bricks.map((b) => [b.id, b]));
  return components(bricks.filter((b) => on.has(b.id))).map((s) => {
    const swaps = new Map();
    for (const id of s) {
      const b = byId.get(id);
      for (const tile of contacts(b, index).below) {
        const to = plateFor.get(tile.part);
        if (!to || !free(tile)) continue;
        const plate = { ...tile, part: to };
        if (!contacts(plate, columns([plate, b])).gripAbove.has(b)) continue;
        if (!model.fits(plate, tile.id, neighbours(tile, index)))
          swaps.set(tile.id, { id: tile.id, patch: { part: to } });
      }
    }
    return { ids: [...s], update: [...swaps.values()] };
  });
}
// A stack two studs long under the far end of what reaches out, in its colour and finish.
function support({ bricks }, ids) {
  const g = graph(bricks),
    index = columns(bricks),
    byId = new Map(bricks.map((b) => [b.id, b]));
  return ids.map((id) => {
    const b = byId.get(id),
      add = (reaches(b, g.get(id)) ?? []).map((far, side) => (tooFar(far) ? stack(b, side, index) : []));
    return { ids: [id], add: add.every(Boolean) ? add.flat() : [] };
  });
}
// `side` as reaches() has them. Null where the two studs under that end are not on one level, or there is no room.
function stack(b, side, index) {
  const { w, d } = dims(b),
    alongX = side < 2,
    [long, wide] = alongX ? [w, d] : [d, w],
    // Across the end where that is two studs wide, and along the piece where it is one.
    across = wide > 1,
    end = side % 2 ? long - (across ? 1 : 2) : 0,
    middle = across ? Math.floor((wide - 2) / 2) : 0,
    [x, z] = alongX ? [b.x + end, b.z + middle] : [b.x + middle, b.z + end],
    // The 1 by 2 parts lie along x unturned.
    r = alongX === across ? 1 : 0,
    foot = { x, z, r, color: b.color, ...(finishOf(b) && { finish: b.finish }), ...offsetsOf(b) },
    at = (part, y) => ({ part, y, ...foot }),
    box = bounds(at('p12', 0)),
    tops = [];
  for (let i = box.x; i < box.x2; i++)
    for (let j = box.z; j < box.z2; j++)
      tops.push(
        neighbours(at('p12', b.y), index)
          .map((o) => bounds(o))
          .filter((o) => o.y2 <= b.y && o.x <= i && o.x2 > i && o.z <= j && o.z2 > j)
          .reduce((top, o) => Math.max(top, o.y2), 0),
      );
  const [y] = tops,
    high = b.y - y;
  if (high <= 0 || tops.some((top) => top !== y)) return null;
  const out = [];
  let up = y;
  while (up + 3 <= b.y) {
    out.push(at('b12', up));
    up += 3;
  }
  while (up < b.y) out.push(at('p12', up++));
  return out;
}

// Whether a piece stands where it stood, as the part it was.
export const same = (a, b) => ['part', 'x', 'y', 'z', 'r', 'dx', 'dz'].every((k) => a[k] === b[k]);
// How many pieces are moved, swapped, added or removed. That can be more than an edit names, since copies go with their
// source, and fewer than a repair mends, since a piece can be held by one that comes to it.
function touched(before, after) {
  const now = new Map(after.map((b) => [b.id, b])),
    stay = before.filter((b) => now.has(b.id));
  return before.length + after.length - 2 * stay.length + stay.filter((b) => !same(b, now.get(b.id))).length;
}
const LABELS = {
  floating: ({ n }) => `Drop ${count(n, 'piece')}`,
  loose: ({ n }) => (n === 1 ? 'Swap 1 tile for a plate' : `Swap ${n} tiles for plates`),
  cantilever: ({ n, fixed }) => `Add ${count(n, 'piece')} under ${count(fixed, 'long overhang')}`,
};
// The units together as an edit for Model.batch(), with the unit each added piece is of.
function together(units) {
  const update = new Map(units.flatMap((u) => u.update ?? []).map((u) => [u.id, u])),
    add = units.flatMap((u) => u.add ?? []);
  return {
    ops: { ...(add.length && { add }), ...(update.size && { update: [...update.values()] }) },
    from: units.flatMap((u) => (u.add ?? []).map(() => u)),
  };
}
const key = (code, id) => `${code} ${id}`;
// The repair of a finding: { label, ops, fixed, of, brings, bricks }, or null. `ops` is what makeRepair() takes, `fixed` how many of
// the `of` pieces that the finding names it mends, `brings` how many pieces get a warning that they did not have, and
// `bricks` the pieces as they would be. The build is not touched.
export function repair(model, finding) {
  if (!repairable(finding)) return null;
  const { bricks, features } = model,
    findings = diagnose(bricks, model),
    { code, ids } = finding,
    now = findings.filter((f) => f.code === code);
  if (code === 'pattern') return dissolving(model, finding);
  if (!ids.length || !now.some((f) => ids.every((id) => f.ids.includes(id)))) return null;
  const named = new Set(findings.flatMap((f) => f.ids.map((id) => key(f.code, id)))),
    judge = (f) => f.severity === 'error' || (f.severity === 'warning' && finding.severity === 'warning');
  let units = WAYS[code](model, ids).filter((u) => u.add?.length || u.update?.length);
  while (units.length) {
    const { ops, from } = together(units),
      plan = model.plan(ops, true);
    if (plan.error) {
      // Something in it cannot be done. Whatever can be done alone is tried again without that.
      const alone = units.length > 1 ? units.filter((u) => !model.check(together([u]).ops)) : [];
      if (alone.length === units.length) return null;
      units = alone;
      continue;
    }
    const after = diagnose(plan.after, { ...model, features: plan.features ?? features }),
      still = new Set(after.filter((f) => f.code === code).flatMap((f) => f.ids)),
      fresh = (which) => new Set(after.filter(which).flatMap((f) => f.ids.filter((id) => !named.has(key(f.code, id))))),
      wrong = fresh(judge),
      made = new Map(plan.added.map((b, i) => [b.id, from[i]])),
      bad = new Set([...wrong].map((id) => made.get(id))),
      good = units.filter(
        (u) =>
          !bad.has(u) &&
          !u.ids.some((id) => still.has(id) || wrong.has(id)) &&
          !(u.update ?? []).some(({ id }) => still.has(id) || wrong.has(id)),
      );
    if (good.length < units.length) {
      units = good;
      continue;
    }
    // A piece that is wrong now and that no unit speaks for, as a neighbour can be.
    if (wrong.size) return null;
    const fixed = ids.filter((id) => !still.has(id)).length;
    const brings = fresh((f) => f.severity === 'warning').size;
    const label = LABELS[code]({ n: touched(bricks, plan.after), fixed });
    return { label, ops, fixed, of: ids.length, brings, bricks: plan.after };
  }
  return null;
}
// The copies of a pattern that cannot follow its source any more become pieces like any other.
function dissolving(model, { message, ids }) {
  const broken = problems(model).features,
    gone = model.features.filter(
      (f) =>
        broken.has(f.id) &&
        message === `${f.name} can't regenerate` &&
        f.sources.length === ids.length &&
        f.sources.every((id, i) => id === ids[i]),
    );
  if (!gone.length) return null;
  return {
    label: `Dissolve ${gone.length === 1 ? gone[0].name : `${gone.length} patterns`}`,
    ops: { patterns: gone.map(({ id }) => ({ id, dissolve: true })) },
    fixed: ids.length,
    of: ids.length,
    brings: 0,
    bricks: model.bricks,
  };
}
// Makes a repair, as one step. Answers why not where the build refuses it.
export const makeRepair = (model, { ops, label }) =>
  ops.patterns
    ? model.dissolvePattern(
        ops.patterns.map(({ id }) => id),
        label,
      )
    : model.batch(ops, label);
