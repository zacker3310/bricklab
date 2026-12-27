// Copies of pieces and the groups they are in, with no renderer in it. What was a whole group among the pieces that are
// copied is a group in each copy, with the groups in it and a name of its own. Everything else is copied loose. Copies
// that stay linked have none: a pattern makes them anew from its sources, and a group holds only pieces of its own.
//
// Model.batch() takes no group for a new piece, so the pieces and their groups go in here, as one step of undo.
import { imageOf, partnerOf, boxIndex, standing } from './cad.js';

// The groups of which every piece is among `ids`, by id. A group is only whole with all that is in the groups in it.
export function wholeGroups({ bricks, assemblies }, ids) {
  const on = new Set(ids),
    parent = new Map(assemblies.map((a) => [a.id, a.parent])),
    holding = new Set(),
    missing = new Set();
  for (const b of bricks) {
    const way = new Set();
    for (let g = b.assembly; parent.has(g) && !way.has(g); g = parent.get(g)) way.add(g);
    for (const g of way) (on.has(b.id) ? holding : missing).add(g);
  }
  return new Set([...holding].filter((g) => !missing.has(g)));
}
const LONGEST = 60;
// The name of a copy: "Wing 2" for "Wing", and "Wing 3" for "Wing 2", or the next number that is free.
export function nextName(name, taken) {
  const [, stem, n] = /^(.*\S)\s+(\d{1,6})$/.exec(name) ?? [null, name, 1];
  for (let k = +n + 1; ; k++) {
    const letters = [...stem];
    while (letters.join('').length + ` ${k}`.length > LONGEST) letters.pop();
    const called = `${letters.join('').trimEnd()} ${k}`;
    if (!taken.has(called)) return called;
  }
}
// The groups for copies: { assemblies, place } with the new groups and the group of each new piece, by its id. `made` says
// of each piece which one of the build it copies, by the id of that one's `group`, and in which `copy` it is. `there` are the
// groups of the build that they go into where that is another one: a name that is free in it stays.
export function copyGroups({ assemblies }, whole, made, there = null) {
  const byId = new Map(assemblies.map((a) => [a.id, a])),
    taken = new Set((there ?? assemblies).map((a) => a.name)),
    news = new Map(),
    place = new Map();
  const copyOf = (id, copy) => {
    if (!whole.has(id)) return null;
    const key = JSON.stringify([copy, id]);
    if (news.has(key)) return news.get(key).id;
    const old = byId.get(id),
      // What it is in comes first, so the copies are listed as the groups are.
      up = copyOf(old.parent, copy),
      { parent: _parent, ...rest } = old,
      name = there && !taken.has(old.name) ? old.name : nextName(old.name, taken);
    taken.add(name);
    news.set(key, Object.freeze({ ...rest, id: crypto.randomUUID(), name, ...(up && { parent: up }) }));
    return news.get(key).id;
  };
  for (const { id, group, copy } of made) {
    const to = copyOf(group, copy);
    if (to) place.set(id, to);
  }
  return { assemblies: [...news.values()], place };
}
// The topmost whole group that each group is in, by id.
function topWhole({ assemblies }, whole) {
  const parent = new Map(assemblies.map((a) => [a.id, a.parent]));
  return (id) => {
    if (!whole.has(id)) return null;
    let at = id;
    while (whole.has(parent.get(at)) && parent.get(at) !== id) at = parent.get(at);
    return at;
  };
}
// Which piece each new one copies, as copyGroups() takes it. The first `asked` of the pieces `added` are the copies of
// `list`, one round after another. The rest are the mirror images of these across `sym`, and `all` are the pieces that were
// to be copied, of which `list` may be one side. The image of a copy whose own piece has its partner among them is a copy of
// that partner. So a group that reaches over the plane is one group again, and one beside it has a copy on each side.
export function copiedFrom(model, whole, { list, all = list, sym = null, asked }, added) {
  const made = added
    .slice(0, asked)
    .map((b, i) => ({ id: b.id, group: list[i % list.length].assembly, copy: Math.floor(i / list.length) }));
  if (added.length === asked) return made;
  const index = boxIndex(model.bricks),
    on = new Map(all.map((b) => [b.id, b])),
    partner = (b) => on.get(partnerOf(model.bricks, b, sym, index)?.id),
    top = topWhole(model, whole),
    over = new Set(
      all.filter((b) => partner(b) && top(b.assembly) === top(partner(b).assembly)).map((b) => top(b.assembly)),
    ),
    source = new Map(added.slice(0, asked).map((b, i) => [standing(imageOf(b, sym)), i]));
  for (const b of added.slice(asked)) {
    const i = source.get(standing(b)),
      from = list[i % list.length],
      copy = Math.floor(i / list.length),
      other = partner(from);
    if (other) made.push({ id: b.id, group: other.assembly, copy });
    else made.push({ id: b.id, group: from.assembly, copy: over.has(top(from.assembly)) ? copy : `${copy}, mirrored` });
  }
  return made;
}
// Adds copies of `about.list` with their groups, as one step of undo, or changes nothing and says why not. `ops` only adds,
// and `about` is as copiedFrom() takes it, with the document the pieces come `from` where they were remembered: see clip.js.
// All else is as in Model.batch().
export function copyInto(model, ops, label, about) {
  const from = about.from ?? model,
    whole = wholeGroups(
      from,
      (about.all ?? about.list).map((b) => b.id),
    );
  if (!whole.size) return model.batch(ops, label);
  const plan = model.plan(ops);
  if (plan.error) return plan.error;
  const { assemblies, place } = copyGroups(
      from,
      whole,
      copiedFrom(from, whole, about, plan.added),
      about.from && model.assemblies,
    ),
    bricks = plan.after.map((b) => (place.has(b.id) ? Object.freeze({ ...b, assembly: place.get(b.id) }) : b));
  const refused = model.guarded(
    () => {
      model.bricks = bricks;
      model.features = plan.features;
      model.assemblies = [...model.assemblies, ...assemblies];
      if (plan.rests) model.resting = [...bricks];
    },
    label,
    null,
    // Pieces that are added take no support from any other, so nothing falls that was held. What was found of an open hinge
    // is of the copies without their groups, so that is asked again.
    plan.found && !plan.found.open ? { ...plan.found, loose: new Set() } : null,
  );
  if (refused) return refused;
  model.lastAdded = plan.added.map((b) => b.id);
  return null;
}
