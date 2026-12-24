import { part, fullName, anchor, neighbours, UNHELD, SIZE } from './model.js';
import { edgesOf } from './connect.js';
// The snap solver: given where the pointer lands, find where the piece should go and say why. A spot that already works is
// kept exactly, so snapping never argues with a clear placement. Only a refused spot (or a side-feature piece that could be
// gripping and isn't) searches nearby: slid, lifted onto what's in the way, or turned, ranked by distance and connection.
const SLIDE = 2,
  TURN_SLIDE = 1,
  LIFTS = 4;
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const grips = (edges) => edges.reduce((t, e) => t + (e.type === 'rest' ? 0 : e.count), 0);
function explain(c, edges, bricks) {
  const studs = edges.filter((e) => e.type === 'stud'),
    sides = edges.filter((e) => e.type === 'side'),
    out = [];
  if (studs.length) {
    const n = studs.reduce((t, e) => t + e.count, 0),
      first = bricks.find((b) => b.id === studs[0].id);
    out.push(
      `Locks ${plural(n, 'stud')} onto ${studs.length > 1 ? plural(studs.length, 'piece') : fullName(part(first.part))}`,
    );
  }
  if (sides.length)
    out.push(
      `${plural(
        sides.reduce((t, e) => t + e.count, 0),
        'side stud',
      )} in holes`,
    );
  if (out.length) return out.join(', ');
  if (edges.some((e) => e.type === 'rest')) return 'Rests on a smooth top, with nothing gripping it';
  return c.y === 0 ? 'On the plate' : 'Floating: nothing holds it';
}
export function solve(model, { part: id, r, color, target = null, point, ignore = null, offset = 0, raw = false }) {
  const p = part(id),
    space = model.space(ignore),
    spotAt = anchor(target, point, p, r),
    base = { ...spotAt, y: Math.max(0, spotAt.y + offset), r };
  const judge = (spot) => {
    const c = { part: id, color, ...spot };
    let err = model.fits(c, ignore, []);
    if (err) return { c, err };
    err = model.fits(c, ignore, nearby(c));
    if (err) return { c, err };
    const edges = edgesOf(c, space.index);
    if (model.gravity && c.y !== 0 && !edges.some((e) => holds(c, e) && space.holding.has(brick(e.id))))
      return { c, err: UNHELD, edges };
    return { c, err: null, edges };
  };
  const brick = (id) => byId().get(id);
  let map = null;
  const byId = () => (map ??= new Map(model.bricks.map((b) => [b.id, b])));
  const nearby = (c) => neighbours(c, space.index);
  // A resting contact holds from below, and a grip from any side; only a studded piece can hang from what's above it.
  const holds = (c, e) => e.type !== 'rest' || byId().get(e.id).y < c.y;
  const done = (found, why, snapped, turned) => ({
    spot: { x: found.c.x, y: found.c.y, z: found.c.z, r: found.c.r },
    ok: !found.err,
    why,
    snapped,
    turned,
    marks: found.edges ? found.edges.filter((e) => e.type !== 'rest').flatMap((e) => e.at) : [],
  });
  const first = judge(base),
    sided = p.sideStuds || p.sideHoles;
  if (raw || offset) {
    const final = first.err ? first : { ...first, err: model.valid(first.c, ignore) };
    return done(final, final.err || explain(final.c, final.edges, model.bricks), false, false);
  }
  if (!first.err && !(sided && target && grips(first.edges) === 0))
    return done(first, explain(first.c, first.edges, model.bricks), false, false);
  const centre = (c) => {
      const w = c.r % 2 ? p.d : p.w,
        d = c.r % 2 ? p.w : p.d;
      return { x: c.x + w / 2, z: c.z + d / 2 };
    },
    found = [],
    seen = new Set(),
    half = SIZE / 2;
  const consider = (x, y, z, turn) => {
    const key = `${x},${y},${z},${turn}`;
    if (seen.has(key)) return;
    seen.add(key);
    const j = judge({ x, y, z, r: turn });
    if (j.err) return;
    const mid = centre(j.c),
      n = grips(j.edges),
      side = j.edges.some((e) => e.type === 'side'),
      floating = j.c.y > 0 && !n && !j.edges.length;
    found.push({
      ...j,
      turned: turn !== r,
      score:
        Math.hypot(mid.x - point.x, mid.z - point.z) +
        Math.abs(j.c.y - base.y) * 0.2 +
        (turn !== r ? 1.2 : 0) +
        (floating ? 3 : 0) -
        Math.min(n, 8) * 0.15 -
        (side ? 1.5 : 0),
    });
  };
  const clamp = (v, size) => Math.max(-half, Math.min(half - size, v)),
    w = r % 2 ? p.d : p.w,
    d = r % 2 ? p.w : p.d,
    x0 = clamp(base.x, w),
    z0 = clamp(base.z, d);
  const heights = new Set([base.y]);
  if (target) heights.add(target.y + part(target.part).h);
  const tops = [];
  for (let x = x0; x < x0 + w; x++)
    for (let z = z0; z < z0 + d; z++)
      for (const o of space.index.get((x + half) * SIZE + z + half) || []) {
        const t = o.y + part(o.part).h;
        if (t >= base.y && !tops.includes(t)) tops.push(t);
      }
  tops
    .sort((a, b) => a - b)
    .slice(0, LIFTS)
    .forEach((t) => heights.add(t));
  if (first.err)
    for (const y of heights)
      for (let dx = -SLIDE; dx <= SLIDE; dx++)
        for (let dz = -SLIDE; dz <= SLIDE; dz++) consider(x0 + dx, y, z0 + dz, r);
  if (sided)
    for (let i = first.err ? 1 : 0; i < 4; i++) {
      const turn = (r + i) % 4;
      if (turn === r && first.err) continue;
      const tw = turn % 2 ? p.d : p.w,
        td = turn % 2 ? p.w : p.d,
        tx = clamp(base.x, tw),
        tz = clamp(base.z, td);
      if (!first.err) consider(tx, base.y, tz, turn);
      else
        for (const y of heights)
          for (let dx = -TURN_SLIDE; dx <= TURN_SLIDE; dx++)
            for (let dz = -TURN_SLIDE; dz <= TURN_SLIDE; dz++) consider(tx + dx, y, tz + dz, turn);
    }
  // A free spot that could grip by turning takes the turn only if the turn actually grips; otherwise the plain spot stands.
  if (!first.err) {
    const better = found
      .filter((f) => f.turned && f.edges.some((e) => e.type === 'side'))
      .sort((a, b) => a.score - b.score)[0];
    if (better && !model.valid(better.c, ignore))
      return done(better, explain(better.c, better.edges, model.bricks), true, true);
    return done(first, explain(first.c, first.edges, model.bricks), false, false);
  }
  for (const f of found.sort((a, b) => a.score - b.score))
    if (!model.valid(f.c, ignore)) return done(f, explain(f.c, f.edges, model.bricks), true, f.turned);
  return done(first, first.err, false, false);
}
