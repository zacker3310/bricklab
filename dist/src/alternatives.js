// The other places a piece could go near the pointer, for Tab to go round. The solver in snap.js picks one spot and is
// not asked to do anything else: this looks for the rest by itself, and has each one judged and explained by the solver.
import { UNIT, anchor, bounds, dims, neighbours, part } from './model.js';
import { edgesOf } from './connect.js';
import { anchorIn, askedSpot, solve } from './snap.js';

// How far from the pointer a place is looked for, in studs.
const REACH = 2;
const base = ({ part: id, r, target = null, point, dir = null }) =>
  dir ? anchorIn(target, point, dir, part(id), r) : anchor(target, point, part(id), r);
// Where the plastic of a piece begins and where it ends above its foot, each stretch once: for a box its foot and its top.
const stretches = (b) => [...new Set(bounds(b).s.runs)].flat();
// How far a spot is from the one that was pointed at. Height and a turn count as they do for the solver.
export function distanceOf(spot, asked) {
  const { w, d } = dims(spot);
  return (
    Math.hypot(spot.x + w / 2 - asked.point.x, spot.z + d / 2 - asked.point.z) +
    Math.abs(spot.y - base(asked).y) * 0.2 +
    (spot.r !== asked.r ? 1.2 : 0)
  );
}
// The answers of the solver for every place near the pointer: its own first, and then the others, nearest first, at most
// `limit` in all. Spots that touch the same pieces at the same height and turn are one place, and the nearest stands for
// them. A place where nothing would touch the piece is left out, and so is the solver's own answer when it is a refusal.
// With `raw` or an `offset` the spot is exactly the one asked for, so there are no others.
export function alternatives(model, asked, limit = 8) {
  const first = solve(model, asked),
    { part: id, r, color, ignore = null, offset = 0, raw = false } = asked,
    out = first.ok ? [first] : [];
  if (raw || offset) return [first];
  const p = part(id),
    { index } = model.space(ignore),
    from = askedSpot(model, asked),
    sided = p.sideStuds || p.sideHoles,
    spots = [];
  for (const turn of sided ? [0, 1, 2, 3] : [r])
    for (let x = from.x - REACH; x <= from.x + REACH; x++)
      for (let z = from.z - REACH; z <= from.z + REACH; z++) {
        // On the plate, on top of any of a piece or hanging under it; and where a side stud could meet a hole, level with it.
        const heights = new Set([0]),
          here = { part: id, color, x, y: 0, z, r: turn },
          own = stretches(here);
        for (const o of neighbours(here, index)) {
          const { h } = part(o.part);
          for (const [foot, top] of stretches(o))
            for (const [from, to] of own) heights.add(o.y + top - from).add(o.y + foot - to);
          if (sided) for (let y = o.y - p.h + 1; y < o.y + h; y++) heights.add(y);
        }
        for (const y of heights) {
          const b = { ...here, y };
          if (y >= 0 && !model.fits(b, ignore, neighbours(b, index))) spots.push({ b, far: distanceOf(b, asked) });
        }
      }
  const kind = (b, edges) => `${b.y}|${b.r}|${edges.map((e) => e.id).sort()}`,
    own = first.ok && { part: id, color, ...first.spot },
    seen = new Set(own ? [kind(own, edgesOf(own, index))] : []);
  for (const { b } of spots.sort((a, b) => a.far - b.far)) {
    if (out.length >= limit) break;
    const edges = edgesOf(b, index),
      key = kind(b, edges);
    if (seen.has(key) || (b.y && !edges.length)) continue;
    const { w, d } = dims(b),
      // The middle of the spot is a point that the solver puts the piece at exactly.
      point = { x: b.x + w / 2, y: b.y * UNIT, z: b.z + d / 2 },
      found = solve(model, { part: id, r: b.r, color, target: null, point, ignore, offset: b.y, raw: true });
    if (!found.ok) continue;
    seen.add(key);
    out.push({ ...found, snapped: true, turned: b.r !== r });
  }
  return out;
}
