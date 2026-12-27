// What the hierarchy panel does with the groups of a build, with no renderer in it: which pieces select together, what a
// selection stands for when it is moved to another group or its group is dissolved, new names, and which rows of a long
// list are in sight. The rows themselves come from tree() in cad.js. `doc` is a Model, or anything with its lists.
import { COPY_LOCKED } from './model.js';
import { components } from './connect.js';
import { buildName } from './shelf.js';

// The topmost group over each group, by id. Parents that form a loop, which a file cannot hold, count as one group.
function tops(assemblies) {
  const parent = new Map(assemblies.map((a) => [a.id, a.parent])),
    top = new Map();
  for (const start of parent.keys()) {
    const way = new Set();
    let at = start;
    while (!top.has(at) && !way.has(at)) {
      way.add(at);
      if (!parent.has(parent.get(at))) break;
      at = parent.get(at);
    }
    const found = top.get(at) ?? at;
    for (const id of way) top.set(id, found);
  }
  return top;
}
// The ids that select together with `ids`: whole topmost groups, and loose pieces by themselves. A Set in the order of
// `ids`, with a group's pieces, in build order, where the first of them is named.
export function withGroups(bricks, assemblies, ids) {
  const top = tops(assemblies),
    root = new Map(bricks.map((b) => [b.id, top.get(b.assembly)])),
    inside = new Map(),
    out = new Set(),
    done = new Set();
  for (const [id, group] of root)
    if (group !== undefined) inside.has(group) ? inside.get(group).push(id) : inside.set(group, [id]);
  for (const id of ids) {
    const group = root.get(id);
    if (group === undefined) {
      if (root.has(id)) out.add(id);
    } else if (!done.has(group)) {
      done.add(group);
      for (const o of inside.get(group)) out.add(o);
    }
  }
  return out;
}
// The ids of every piece that grips one of `ids`, or grips a piece that does, themselves among them. The connections of
// the build are worked out once, however many ids there are.
export function joinedTo(bricks, ids) {
  const on = new Set(ids),
    out = new Set();
  for (const joined of components(bricks))
    if ([...joined].some((id) => on.has(id))) for (const id of joined) out.add(id);
  return out;
}
// The groups from a group up to the top, nearest first.
function lineage(byId, id) {
  const way = new Set();
  for (let a = byId.get(id); a && !way.has(a.id); a = byId.get(a.parent)) way.add(a.id);
  return [...way];
}
// What a selection stands for: { groups, pieces, copies }, all ids. A selection made on the build (`exact` false) holds
// whole topmost groups. One made in the panel holds the groups `picked` there, as long as no piece of theirs was taken
// out of it again, and every other piece for itself. Copies of a pattern outside those groups go where their source goes.
export function unitsOf({ bricks, assemblies }, { sel, exact = false, picked = [], hidden = new Set() }) {
  const on = new Set(sel),
    byId = new Map(assemblies.map((a) => [a.id, a]));
  let whole;
  if (exact) {
    const missing = new Set(),
      holding = new Set();
    for (const b of bricks) {
      if (!byId.has(b.assembly)) continue;
      const into = on.has(b.id) ? holding : hidden.has(b.id) ? null : missing;
      if (into) for (const id of lineage(byId, b.assembly)) into.add(id);
    }
    whole = new Set([...picked].filter((id) => holding.has(id) && !missing.has(id)));
    for (const id of [...whole])
      if (
        lineage(byId, id)
          .slice(1)
          .some((up) => whole.has(up))
      )
        whole.delete(id);
  } else {
    const top = tops(assemblies);
    whole = new Set(bricks.filter((b) => on.has(b.id) && top.has(b.assembly)).map((b) => top.get(b.assembly)));
  }
  const alone = bricks.filter((b) => on.has(b.id) && !lineage(byId, b.assembly).some((id) => whole.has(id)));
  return {
    groups: assemblies.filter((a) => whole.has(a.id)).map((a) => a.id),
    pieces: alone.filter((b) => b.feature === undefined).map((b) => b.id),
    copies: alone.filter((b) => b.feature !== undefined).map((b) => b.id),
  };
}
// The pieces out of sight that belong to a selection of pieces in sight: those of the groups that are selected whole.
export function unseenOf(doc, about) {
  if (!about.sel.length || !about.hidden.size || !doc.assemblies.length) return [];
  const on = new Set(about.sel);
  return piecesIn(doc, unitsOf(doc, about).groups).filter((id) => about.hidden.has(id) && !on.has(id));
}
// The group that Ungroup dissolves, or null. On the build that is the topmost one, when it holds the whole selection. In
// the panel it is the one group picked, or else the nearest one round every piece picked.
export function sharedGroup(doc, about) {
  const { groups, pieces, copies } = unitsOf(doc, about),
    byId = new Map(doc.assemblies.map((a) => [a.id, a]));
  if (groups.length === 1 && !pieces.length && !copies.length) return byId.get(groups[0]);
  if (!about.exact) return null;
  const on = new Set(about.sel);
  let shared = null;
  const seen = new Set();
  for (const b of doc.bricks) {
    if (!on.has(b.id) || (shared && seen.has(b.assembly))) continue;
    seen.add(b.assembly);
    const way = lineage(byId, b.assembly);
    shared = shared ? shared.filter((id) => way.includes(id)) : way;
    if (!shared.length) return null;
  }
  return shared ? byId.get(shared[0]) : null;
}

// The ids of every piece in some groups, however deep.
export function piecesIn({ bricks, assemblies }, groups) {
  const byId = new Map(assemblies.map((a) => [a.id, a])),
    whole = new Set(groups);
  return bricks.filter((b) => lineage(byId, b.assembly).some((id) => whole.has(id))).map((b) => b.id);
}

const INSIDE_ITSELF = 'A group cannot go inside itself',
  GROUP_GONE = 'That group is gone';
// Works out new names and places in the tree without touching the build: { assemblies, features, place } with `place` the
// group of each piece that moves (null for none), or { error }. `rename` is a list of { id, name } for groups and
// patterns, and `regroup` one of { pieces, groups, to }, where `to` is a group's id, or null for the top.
export function arranged({ bricks, assemblies, features = [] }, { rename = [], regroup = [] }) {
  const groups = new Map(assemblies.map((a) => [a.id, { ...a }])),
    patterns = new Map(features.map((f) => [f.id, f])),
    pieces = new Map(bricks.map((b) => [b.id, b])),
    place = new Map();
  for (const { id, name } of rename) {
    const kind = groups.has(id) ? 'group' : 'pattern',
      called = buildName(name);
    if (!groups.has(id) && !patterns.has(id)) return { error: GROUP_GONE };
    if (!called) return { error: `A ${kind} needs a name` };
    if (kind === 'group') groups.get(id).name = called;
    else patterns.set(id, { ...patterns.get(id), name: called });
  }
  for (const { pieces: some = [], groups: whole = [], to } of regroup) {
    if (!some.length && !whole.length) return { error: 'Say which pieces or groups to move' };
    if (to === undefined) return { error: 'Say which group they go to, or null for none' };
    if (to !== null && !groups.has(to)) return { error: GROUP_GONE };
    for (const id of some) {
      if (!pieces.has(id)) return { error: 'That piece is gone' };
      if (pieces.get(id).feature !== undefined) return { error: COPY_LOCKED };
      place.set(id, to);
    }
    for (const id of whole) {
      if (!groups.has(id)) return { error: GROUP_GONE };
      if (to !== null && (id === to || lineage(groups, to).includes(id))) return { error: INSIDE_ITSELF };
      if (to === null) delete groups.get(id).parent;
      else groups.get(id).parent = to;
    }
  }
  return { assemblies: [...groups.values()], features: [...patterns.values()], place };
}
// Does it as one step of undo, or changes nothing and says why not. With `dry` it only says so.
export function arrange(model, asked, label, dry = false) {
  const { error, assemblies, features, place } = arranged(model, asked);
  if (error) return error;
  // What reads as it did stays the object it was, and the rest is the document's from here on.
  const kept = (list, before) => {
    const old = new Map(before.map((o) => [o.id, o]));
    return list.map((o) => {
      const was = old.get(o.id);
      return was.name === o.name && was.parent === o.parent ? was : Object.freeze(o);
    });
  };
  const edit = () => {
    model.assemblies = kept(assemblies, model.assemblies);
    model.features = kept(features, model.features);
    model.bricks = model.bricks.map((b) => {
      const to = place.get(b.id);
      if (to === undefined || to === (b.assembly ?? null)) return b;
      const { assembly, ...rest } = b;
      return Object.freeze(to === null ? rest : { ...b, assembly: to });
    });
  };
  return dry ? model.refusal(edit) : model.guarded(edit, label);
}

// Which rows of a list are in sight: from `first` up to `last`, with the list scrolled `at` rows down, at most `most`.
// `high` is the height of the list and `row` that of a row, in pixels.
export function listWindow({ rows, high, row, at }) {
  const fits = high / row,
    most = Math.max(0, rows - fits),
    top = Math.max(0, Math.min(most, at));
  return { at: top, most, first: Math.floor(top), last: Math.min(rows, Math.ceil(top + fits)) };
}
