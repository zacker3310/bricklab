// Live symmetry as the studio uses it, with no renderer in it: where the plane goes, an edit made on both sides of it, and
// what to say of a piece that ends up without its mirror image. The rule for the images themselves is symmetric() in
// cad.js. A plane is { axis: 'x' | 'z', at } in studs, on a whole or a half stud, and null for symmetry off.
import { finishOf, fullName, part } from './model.js';
import { exactBox, fresh, imageOf, partnerOf, boxIndex, putAt, sideOf, standing, symmetric } from './cad.js';

// The plane through the middle of some pieces, as near to it as a plane can be, or through the middle of the plate.
export function planeOf(list, axis) {
  if (!list.length) return { axis, at: 0 };
  const b = exactBox(list);
  return { axis, at: Math.round(b[axis] + b[axis + '2']) / 2 + 0 };
}
// A piece as its image across the plane.
export const across = (b, sym) => imageOf(b, sym);
// Whether a patch makes a piece another one. No offset, no lock and a solid finish are the same as none being named.
const plain = (v) => (v === 'solid' ? undefined : v || undefined),
  differs = (b, patch) => Object.keys(patch).some((k) => plain(b[k]) !== plain(patch[k]));
// The pieces that patterns are made from. A delete on the other side leaves them: with one the whole pattern would go, on a
// side that nobody touched.
export const sourcesOf = ({ features }) => new Set(features.flatMap((f) => f.sources));
// An edit made on both sides: { ops, also, pairs, kept } with `also` the number of pieces it reaches besides those that were
// asked for, or { error }. The others, and `how`, are those of symmetric().
export function bothSides(bricks, ops, sym, how = {}) {
  const both = symmetric(bricks, ops, sym, how);
  if (both.error) return both;
  const byId = new Map(bricks.map((b) => [b.id, b])),
    asked = new Set([...(ops.update ?? []).map((u) => u.id), ...(ops.remove ?? [])]),
    changed = both.ops.update.filter(({ id, patch }) => !asked.has(id) && differs(byId.get(id), patch)),
    gone = both.ops.remove.filter((id) => !asked.has(id));
  return {
    ops: both.ops,
    also: changed.length + gone.length + both.ops.add.length - (ops.add ?? []).length,
    pairs: both.pairs,
    kept: both.kept,
  };
}
// The pieces to copy when both halves of something are to be copied. The side of the first piece that has one leads, as it
// does for a move, and the copies on the other side are the images of its copies.
export function leading(bricks, list, sym) {
  const lead = list.map((b) => sideOf(b, sym)).find((side) => side !== 0),
    ids = new Set(list.map((b) => b.id)),
    index = boxIndex(bricks);
  return list.filter((b) => sideOf(b, sym) === lead || !ids.has(partnerOf(bricks, b, sym, index)?.id));
}
// Why a piece can't go to a spot, or null: the same as model.valid() with symmetry off, and with it on also for what its
// image would run into. `ignore` is the id of the piece that is to move there, and `held` its pairs in a run of moves.
export function refusal(model, b, ignore, sym, held = null) {
  if (!sym) return model.valid(b, ignore);
  const ops = ignore ? { update: [{ id: ignore, patch: putAt(model.piece(ignore), b) }] } : { add: [fresh(b)] },
    both = bothSides(model.bricks, ops, sym, { held });
  return both.error ?? (both.also ? model.check(both.ops) : model.valid(b, ignore));
}
// What a piece would do at a spot with symmetry on: { why, ghosts, gone }, with the reason it can't go there, or null, the
// pieces that would stand there afterwards, and the ids of those that would leave their places. A piece that is moved takes
// its partner along where it has one.
export function landing(model, b, ignore, sym) {
  const partner = ignore ? partnerOf(model.bricks, model.piece(ignore), sym) : null,
    alone = ignore && !partner,
    image = imageOf(b, sym);
  return {
    why: refusal(model, b, ignore, sym),
    ghosts: alone || standing(image) === standing(b) ? [b] : [b, image],
    gone: [ignore, partner?.id].filter(Boolean),
  };
}
export const UNLIKE = 'A mirror image has another colour or finish';
const looks = (b) => `${b.color}${finishOf(b) ?? ''}`;
// Which pieces of a build have no image in it, which are their own, standing on the plane, and which have one of another
// colour or finish.
export function pairing(bricks, sym) {
  const there = new Map(bricks.map((b) => [standing(b), looks(b)])),
    alone = new Set(),
    onPlane = new Set(),
    unlike = new Set();
  for (const b of bricks) {
    const image = standing(imageOf(b, sym));
    if (!there.has(image)) alone.add(b.id);
    else if (image === standing(b)) onPlane.add(b.id);
    else if (there.get(image) !== looks(b)) unlike.add(b.id);
  }
  return { alone, onPlane, unlike };
}
// What to say after an edit of the pieces that have no mirror image now, or null: those that had one before, new ones, and
// those that were `asked` for by id. `was` is the pairing before it, and `kept` how many a pattern kept from being removed.
export function leftAlone(was, { bricks, fallen }, sym, asked = new Set(), now = pairing(bricks, sym), kept = 0) {
  const list = bricks.filter((b) => now.alone.has(b.id) && (asked.has(b.id) || !was.alone.has(b.id)));
  if (!list.length) return [...now.unlike].some((id) => !was.unlike.has(id)) ? UNLIKE : null;
  const [b] = list,
    fell = fallen ? `${fallen} piece${fallen === 1 ? '' : 's'} fell. ` : '',
    copies = list.some((o) => o.feature !== undefined);
  if (list.length === 1 && !fell && !copies && !kept) {
    const name = fullName(part(b.part));
    if (was.onPlane.has(b.id)) return `${name} left the plane, so it has no mirror image`;
    if (was.alone.has(b.id)) return `${name} changed alone. It has no mirror image.`;
  }
  const words = `${fell}${list.length} ${list.length === 1 ? 'piece has' : 'pieces have'} no mirror image now`;
  if (kept)
    return `${words}. A pattern is made from ${list.length === 1 ? 'it' : kept < list.length ? 'some of them' : 'them'}.`;
  return copies ? `${words}. Linked copies follow their pattern.` : fell ? `${words}.` : words;
}
// What to say of the pieces that were moved to where another one is their image and had none before, or null. `pairs` is that
// of the edit.
export function joined(bricks, sym, pairs) {
  const ids = [...pairs].filter(([, image]) => image === null).map(([id]) => id);
  if (!ids.length) return null;
  const index = boxIndex(bricks),
    on = new Set(ids),
    met = bricks
      .filter((b) => on.has(b.id))
      .map((b) => [b, partnerOf(bricks, b, sym, index)])
      .filter(([, image]) => image);
  if (!met.length) return null;
  const [[b]] = met,
    unlike = met.some(([o, image]) => looks(o) !== looks(image)),
    words = `${met.length === 1 ? `${fullName(part(b.part))} has` : `${met.length} pieces have`} a mirror image now${unlike ? ', in another colour or finish' : ''}`;
  if (met.some(([, image]) => image.locked === true))
    return `${words}, and ${met.length === 1 ? 'it is locked' : 'a lock holds some of them'}.`;
  return `${words}. They move together.`;
}
