// The other places a piece could go near the pointer, for Tab to go round. The solver in snap.js picks one spot and is
// not asked to do anything else: this looks for the rest by itself, and has each one judged and explained by the solver.
import { HALF, anchor, bounds, cell, isHalf, neighbours, offsetsOf, part } from './model.js';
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

// ---- Flush with what it stands on

// How many spots are judged before the search for one of them is given up. Those that overlap something cost little.
const MOST = 40;
// Whether the plastic of `a` has a top in the cell that is `x`, `z` from its corner, at the height `y`.
const topped = (a, x, z, y) => {
  if (x >= a.w || z >= a.d) return false;
  const { runs } = a.s;
  for (const i of [0, 1, 2 * a.w, 2 * a.w + 1])
    for (const [, end] of runs[4 * z * a.w + 2 * x + i]) if (a.y + end === y) return true;
  return false;
};
// The level tops at the height `y` that go on from the cells `from`, side by side, of pieces that stand on the lattice as
// `off` does: { x, z, w, d, full }, a box of cells and which of them are among the tops or closed in by them. A room is
// closed in by its walls, so it is part of the house.
function levelOf(index, from, y, off) {
  const seen = new Map(),
    queue = [],
    visit = (x, z) => {
      const k = cell(x, z);
      if (seen.has(k)) return;
      for (const o of index.get(k) ?? []) {
        const a = bounds(o);
        if (a.y2 < y || a.y >= y || a.X - 2 * a.x !== off.X || a.Z - 2 * a.z !== off.Z) continue;
        if (!topped(a, x - a.x, z - a.z, y)) continue;
        seen.set(k, [x, z]);
        queue.push([x, z]);
        return;
      }
    };
  for (const [x, z] of from) visit(x, z);
  for (let i = 0; i < queue.length; i++) {
    const [x, z] = queue[i];
    visit(x - 1, z);
    visit(x + 1, z);
    visit(x, z - 1);
    visit(x, z + 1);
  }
  if (!queue.length) return null;
  let [x0, z0, x1, z1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, z] of queue) {
    x0 = Math.min(x0, x);
    z0 = Math.min(z0, z);
    x1 = Math.max(x1, x + 1);
    z1 = Math.max(z1, z + 1);
  }
  // Whatever can be reached from outside without crossing them is not closed in. `out` has a cell more on each side.
  const [w, d] = [x1 - x0, z1 - z0],
    W = w + 2,
    out = new Uint8Array(W * (d + 2)),
    tops = new Uint8Array(out.length),
    way = [0];
  for (const [x, z] of queue) tops[(z - z0 + 1) * W + x - x0 + 1] = 1;
  out[0] = 1;
  for (let i = 0; i < way.length; i++) {
    const at = way[i],
      X = at % W;
    for (const [next, there] of [
      [at - 1, X > 0],
      [at + 1, X < W - 1],
      [at - W, at >= W],
      [at + W, at + W < out.length],
    ])
      if (there && !out[next] && !tops[next]) {
        out[next] = 1;
        way.push(next);
      }
  }
  return { x: x0, z: z0, w, d, full: (x, z) => !out[(z - z0 + 1) * W + x - x0 + 1] };
}
// The height of the wall that is pointed at, where the pointer is: the top of the last piece of the stack on the target.
function wallTop(index, target, point) {
  const a = bounds(target),
    within = (v, from, to) => Math.max(from, Math.min(to - 1, Math.floor(v))),
    here = [within(point.x, a.x, a.x2), within(point.z, a.z, a.z2)],
    column = index.get(cell(...here)) ?? [];
  let y = a.y2;
  for (let up = target; up;) {
    up = column.find((o) => o.y === y);
    if (up) y = bounds(up).y2;
  }
  return { y, here };
}
// The spots near the pointer where the piece ends where what it stands on ends: within the walls of a room, or within the box
// round them where they close in nothing it fits in. That is one spot, the nearest. On something narrower than itself the
// piece lines up with one side of it or the other: those are two, the one that holds more first. None where the piece lies
// so already.
function flush(model, asked, own) {
  const { part: id, color, ignore = null, target = null, point } = asked,
    { index } = model.space(ignore),
    r = own?.r ?? asked.r,
    heights = [];
  if (target && index.get(cell(bounds(target).x, bounds(target).z))?.includes(target)) {
    const { y, here } = wallTop(index, target, point);
    heights.push({ y, from: [here], like: target });
  }
  if (own) {
    const edges = edgesOf({ part: id, color, ...own }, index),
      under = edges.filter((e) => e.dir === 'below').map((e) => model.piece(e.id));
    // Held at its side it is where it was meant to be.
    if (!under.length && edges.length) return [];
    if (under.length && own.y !== heights[0]?.y) {
      const a = bounds({ part: id, ...own }),
        from = [];
      for (let x = a.x; x < a.x2; x++) for (let z = a.z; z < a.z2; z++) from.push([x, z]);
      heights.push({ y: own.y, from, like: under[0] });
    }
  }
  for (const { y, from, like } of heights) {
    const b = bounds(like),
      off = { X: b.X - 2 * b.x, Z: b.Z - 2 * b.z },
      level = levelOf(index, from, y, off);
    if (!level) continue;
    const found = lined(level, y, off);
    if (found) return found;
  }
  return [];

  function lined(level, y, off) {
    const { w, d } = bounds({ part: id, x: 0, y: 0, z: 0, r }),
      more = { ...(off.X && { dx: HALF }), ...(off.Z && { dz: HALF }) },
      // The corner that puts the middle of the piece at the pointer, as a fraction.
      [px, pz] = [point.x - off.X / 2 - w / 2, point.z - off.Z / 2 - d / 2],
      far = ({ x, z }) => Math.hypot(x - px, z - pz),
      reach = Math.max(w, d),
      [cx, cz] = [Math.round(px), Math.round(pz)],
      ownHere = own && own.y === y && (own.dx ?? 0) === (more.dx ?? 0) && (own.dz ?? 0) === (more.dz ?? 0),
      judged = ({ x, z }) => {
        const b = { part: id, color, x, y, z, r, ...more };
        if (model.fits(b, ignore, neighbours(b, index))) return null;
        const edges = edgesOf(b, index).filter((e) => e.dir === 'below');
        if (!edges.length) return null;
        const at = { x, y, z, ...more },
          answer = solve(model, { part: id, r, color, point, ignore, raw: true, at });
        return answer.ok
          ? {
              found: { ...answer, snapped: true, turned: r !== asked.r },
              held: edges.reduce((n, e) => n + (e.type === 'rest' ? 0 : e.count), 0),
            }
          : null;
      },
      narrow = [w > level.w, d > level.d];
    if (narrow[0] || narrow[1]) {
      // Along a side that it covers there are the two ends, and along the other the places within.
      const along = (size, from, long, near) =>
          size > long ? [from, from + long - size] : [Math.max(from, Math.min(from + long - size, near))],
        corners = along(w, level.x, level.w, cx).flatMap((x) => along(d, level.z, level.d, cz).map((z) => ({ x, z })));
      if (ownHere && corners.some(({ x, z }) => x === own.x && z === own.z)) return [];
      return corners
        .map((spot) => ({ ...judged(spot), far: far(spot) }))
        .filter((j) => j.found)
        .sort((a, b) => b.held - a.held || a.far - b.far)
        .slice(0, 2)
        .map((j) => j.found);
    }
    const covered = (x, z) => {
        if (x < level.x || z < level.z || x + w > level.x + level.w || z + d > level.z + level.d) return false;
        for (let i = x; i < x + w; i++) for (let j = z; j < z + d; j++) if (!level.full(i, j)) return false;
        return true;
      },
      boxed = (x, z) => x >= level.x && z >= level.z && x + w <= level.x + level.w && z + d <= level.z + level.d;
    for (const fits of [covered, boxed]) {
      if (ownHere && fits(own.x, own.z)) return [];
      const near = [];
      for (let x = cx - reach; x <= cx + reach; x++)
        for (let z = cz - reach; z <= cz + reach; z++) if (fits(x, z)) near.push({ x, z });
      if (!near.length) continue;
      near.sort((a, b) => far(a) - far(b));
      let tried = 0;
      for (const spot of near) {
        const j = judged(spot);
        if (j) return [j.found];
        if (++tried >= MOST) break;
      }
    }
    return null;
  }
}
// What Tab goes round: the answer of the solver, then the spots that are flush, and then the others, with none of the
// `limit` that there are without the flush ones lost for them. `asked.cutAway` says of a piece whether the section plane
// would hide it: a flush spot that is hidden comes last.
export function places(model, asked, limit = 8) {
  const list = alternatives(model, asked, limit);
  if (asked.raw || asked.offset) return list;
  const own = solve(model, asked),
    lined = flush(model, asked, own.ok ? own.spot : null),
    key = ({ spot }) => JSON.stringify([spot.x, spot.y, spot.z, spot.r, spot.dx ?? 0, spot.dz ?? 0]),
    taken = new Set(lined.map(key)),
    first = own.ok ? [own] : [],
    hidden = ({ spot }) => !!asked.cutAway?.({ part: asked.part, ...spot });
  return [
    ...first,
    ...lined.filter((f) => !hidden(f)),
    ...list.slice(first.length).filter((f) => !taken.has(key(f))),
    ...lined.filter(hidden),
  ];
}
