// The other places a piece could go near the pointer, for Tab to go round. The solver in snap.js picks one spot and is
// not asked to do anything else: this looks for the rest by itself, and has each one judged and explained by the solver.
import { HALF, anchor, bounds, isHalf, neighbours, offsetsOf, part } from './model.js';
import { edgesOf } from './connect.js';
import { anchorIn, askedSpot, betweenStuds, solve } from './snap.js';

// How far from the pointer a place is looked for, in studs.
const REACH = 2;
// On whole studs, and half a stud on along x, along z and along both.
const WHOLE = [{}],
  HALVES = [{}, { dx: HALF }, { dz: HALF }, { dx: HALF, dz: HALF }];
const base = ({ part: id, r, target = null, point, dir = null }) =>
  dir ? anchorIn(target, point, dir, part(id), r) : anchor(target, point, part(id), r);
// Where the plastic of a piece begins and where it ends above its foot, each stretch once: for a box its foot and its top.
const stretches = (b) => [...new Set(bounds(b).s.runs)].flat();
// How far a spot is from the one that was pointed at. Height and a turn count as they do for the solver.
export function distanceOf(spot, asked) {
  const a = bounds(spot);
  return (
    Math.hypot((a.X + a.X2) / 4 - asked.point.x, (a.Z + a.Z2) / 4 - asked.point.z) +
    Math.abs(spot.y - base(asked).y) * 0.2 +
    (spot.r !== asked.r ? 1.2 : 0)
  );
}
// The answers of the solver for every place near the pointer: its own first, and then the others, nearest first, at most
// `limit` in all. Spots that touch the same pieces at the same height and turn are one place, and the nearest stands for
// them. A place where nothing would touch the piece is left out, and so is the solver's own answer when it is a refusal.
// The places half a stud off are among them where the piece would touch one that may hold it so, or with `half` everywhere.
// With `raw` or an `offset` the spot is exactly the one asked for, so there are no others.
export function alternatives(model, asked, limit = 8) {
  const first = solve(model, asked),
    { part: id, r, color, ignore = null, offset = 0, raw = false, half = false } = asked,
    out = first.ok ? [first] : [];
  if (raw || offset) return [first];
  const p = part(id),
    { index } = model.space(ignore),
    from = askedSpot(model, asked),
    sided = p.sideStuds || p.sideHoles,
    spots = [];
  const look = (here) => {
    // On the plate, on top of any of a piece or hanging under it; and where a side stud could meet a hole, level with it.
    const heights = new Set([0]),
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
  };
  for (const turn of sided ? [0, 1, 2, 3] : [r])
    for (let x = from.x - REACH; x <= from.x + REACH; x++)
      for (let z = from.z - REACH; z <= from.z + REACH; z++) {
        const here = { part: id, color, x, y: 0, z, r: turn },
          wide = half || neighbours({ ...here, ...HALVES[3] }, index).some(betweenStuds);
        for (const off of wide ? HALVES : WHOLE) look({ ...here, ...off });
      }
  const kind = (b, edges) => `${b.y}|${b.r}|${edges.map((e) => e.id).sort()}`,
    own = first.ok && { part: id, color, ...first.spot },
    seen = new Set(own ? [kind(own, edgesOf(own, index))] : []);
  for (const { b } of spots.sort((a, b) => a.far - b.far || isHalf(a.b) - isHalf(b.b))) {
    if (out.length >= limit) break;
    const edges = edgesOf(b, index),
      key = kind(b, edges);
    if (seen.has(key) || (b.y && !edges.length)) continue;
    if (isHalf(b) && !half && !edges.some((e) => betweenStuds(model.piece(e.id)))) continue;
    const { x, y, z } = b,
      spot = { x, y, z, ...offsetsOf(b) },
      found = solve(model, { part: id, r: b.r, color, point: asked.point, ignore, raw: true, at: spot });
    if (!found.ok) continue;
    seen.add(key);
    out.push({ ...found, snapped: true, turned: b.r !== r });
  }
  return out;
}
