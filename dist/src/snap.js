import {
  part,
  shapeOf,
  fullName,
  anchor,
  bounds,
  isHalf,
  neighbours,
  overlap,
  cell,
  groundName,
  halfOn,
  offsetsOf,
  reach,
  unheld,
  UNIT,
} from './model.js';
import { edgesOf } from './connect.js';
import { HINGE } from './hinge.js';
// The snap solver: given where the pointer lands, find where the piece should go and say why. A spot that already works is
// kept exactly, so snapping never argues with a clear placement. Only a refused spot (or a side-feature piece that could be
// gripping and isn't) searches nearby: slid, lifted onto what's in the way, or turned, ranked by distance and connection.
const SLIDE = 2,
  TURN_SLIDE = 1,
  LIFTS = 4;
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const grips = (edges) => edges.reduce((t, e) => t + (e.type === 'rest' ? 0 : e.count), 0);
function explain(c, edges, { bricks, plate }) {
  const studs = edges.filter((e) => !['rest', 'side', 'rail', 'hinge'].includes(e.type)),
    onto = new Set(studs.map((e) => e.id)).size,
    sides = edges.filter((e) => e.type === 'side'),
    rails = edges.filter((e) => e.type === 'rail'),
    named = (e) => fullName(part(bricks.find((b) => b.id === e.id).part)),
    out = [];
  if (studs.length) {
    const n = studs.reduce((t, e) => t + e.count, 0);
    out.push(`Locks ${plural(n, 'stud')} onto ${onto > 1 ? plural(onto, 'piece') : named(studs[0])}`);
  }
  if (sides.length)
    out.push(
      `${plural(
        sides.reduce((t, e) => t + e.count, 0),
        'side stud',
      )} in holes`,
    );
  for (const e of rails) out.push(`${e.dir === 'below' ? 'Stands in' : 'Takes'} ${named(e)}`);
  for (const e of edges) if (e.type === 'hinge') out.push(`Turns on ${named(e)}`);
  if (out.length) return out.join(', ');
  if (edges.some((e) => e.type === 'rest'))
    return `Rests on ${bounds(c).s.footing ? 'a smooth top' : 'it'}, with nothing gripping it`;
  return c.y === 0 ? `On the ${groundName(plate)}` : 'Floating: nothing holds it';
}
// Where the ray that hit a part at `point`, going along `dir`, says the piece should go. On a part that fills its box that is
// what anchor() says. In another the ray may have gone into the box and hit what is inside it, a sill or the underside of an
// arch. So it is followed back a little way, to the first place with no plastic: outside the box it is anchor() again, and
// inside it the piece goes there, at the foot of the opening. Beside a pier that place can be half a stud wide, and then it
// is followed on to the first where the piece goes in beside the target.
const BACK = 0.04,
  STEPS = 64;
export function anchorIn(target, point, dir, p, r) {
  const a = target && bounds(target);
  if (!a || a.s.full) return anchor(target, point, p, r);
  let first = null;
  for (let n = 1; n <= STEPS; n++) {
    const x = point.x - n * BACK * dir.x,
      z = point.z - n * BACK * dir.z,
      X = Math.floor(2 * x) - a.X,
      Z = Math.floor(2 * z) - a.Z;
    let y = Math.floor(point.y / UNIT - (n * BACK * dir.y) / UNIT) - a.y;
    if (X < 0 || Z < 0 || y < 0 || X >= 2 * a.w || Z >= 2 * a.d || y >= a.h) break;
    const column = a.s.vol[Z * 2 * a.w + X];
    if ((column >> y) & 1) continue;
    while (y > 0 && !((column >> (y - 1)) & 1)) y--;
    const [w, d] = r % 2 ? [p.d, p.w] : [p.w, p.d];
    const spot = { x: Math.floor(x - w / 2 + 0.5), y: a.y + y, z: Math.floor(z - d / 2 + 0.5) };
    if (!overlap(bounds({ part: p.id, r, ...spot }), a)) return spot;
    first ??= spot;
  }
  return first ?? anchor(target, point, p, r);
}
// The nearest corner to v of something `size` studs long that is no further than `far` from the middle.
const within = (v, size, far) => Math.max(-far, Math.min(far - size, v));
// The corner of the box that the pointer asks for, before anything is judged. `dir` is the direction of the ray that hit the
// target, for whoever knows it. The table goes on to the horizon, and a pointer near it means a place dozens of studs away.
// So on the table it goes no further than the ground that is laid out, which grows with the build.
export function askedSpot({ plate, width }, { part: id, r, target = null, point, dir = null, at = null }) {
  const p = part(id),
    spot = at ?? (dir ? anchorIn(target, point, dir, p, r) : anchor(target, point, p, r));
  if (plate || target) return spot;
  const a = bounds({ part: id, r, ...spot });
  return { ...spot, x: within(spot.x, a.x2 - a.x, width / 2), z: within(spot.z, a.z2 - a.z, width / 2) };
}
// The frames that a pane or a leaf may be meant for, the likeliest first: the one that is pointed at, then those the
// pointer looks through on its way from the `eye` to `point`, as it comes to them, and then those close by. Whoever points at the
// opening of a window points at what is behind it. Only a frame with an opening `high` plates high is meant: over a sheet
// that fills it are the lintel and under it the sill, a plate each.
function framesFor(bricks, high, { target, point, dir, eye, unseen }) {
  const far = dir && eye ? Math.hypot(point.x - eye.x, point.y - eye.y, point.z - eye.z) : Infinity,
    found = [];
  for (const o of bricks) {
    if (!shapeOf(o).rails.length || part(o.part).h !== high + 2 || unseen?.has(o.id)) continue;
    const a = bounds(o),
      box = [
        [a.X / 2, a.X2 / 2, point.x, dir?.x],
        [a.y * UNIT, a.y2 * UNIT, point.y, dir?.y],
        [a.Z / 2, a.Z2 / 2, point.z, dir?.z],
      ];
    // The stretch of the way back that is in the box of the frame.
    let from = 0,
      to = dir ? far : -1;
    for (const [low, high, p, d] of box) {
      if (Math.abs(d) < 1e-9) {
        if (p < low || p > high) to = -1;
        continue;
      }
      from = Math.max(from, Math.min((p - low) / d, (p - high) / d));
      to = Math.min(to, Math.max((p - low) / d, (p - high) / d));
    }
    const [x, y, z] = box.map(([low, high, p]) => Math.max(low - p, 0, p - high));
    if (o === target) found.push({ o, order: 0, away: 0 });
    else if (from <= to) found.push({ o, order: 1, away: -from });
    else if (y < UNIT && Math.max(x, z) <= SLIDE)
      found.push({ o, order: 2, away: Math.hypot((a.X + a.X2) / 4 - point.x, (a.Z + a.Z2) / 4 - point.z) });
  }
  return found.sort((a, b) => a.order - b.order || a.away - b.away).map(({ o }) => o);
}
// How high above the foot of a part its lowest sockets are, where none are at the foot itself: a bracket that hangs over an
// edge goes down by that much, beside what it is put on.
const hangs = ({ footing, sockets }) => (footing || !sockets.length ? 0 : Math.min(...sockets.map(([, , y]) => y)));
// Whether a piece may hold another one half a stud off: it stands so itself, or has a stud between the cells.
export const betweenStuds = (b) => {
  const { studs, solid } = bounds(b).s;
  return isHalf(b) || studs.length > solid;
};
// The eight ways off a spot by half a stud, in half studs along x and z.
const AROUND = [-1, 0, 1].flatMap((X) => [-1, 0, 1].map((Z) => [X, Z])).filter(([X, Z]) => X || Z);
// Where a piece goes. The place on whole studs comes first. The eight half a stud from it are looked at where that one is
// refused and a piece there may hold one so; with `half`, the workshop's half steps, they always are, and the nearest to the
// pointer that fits is taken. `at` is the corner of the box for whoever knows it, in place of the pointer's. `eye` is where
// the ray along `dir` comes from. A pane or a leaf goes into a frame before anywhere else, unless that is one of the `unseen`.
// With `frameOnly` it goes there or nowhere, and then the answer is null.
export function solve(
  model,
  {
    part: id,
    r,
    color,
    target = null,
    point,
    dir = null,
    eye = null,
    ignore = null,
    offset = 0,
    raw = false,
    half = false,
    at = null,
    unseen = null,
    frameOnly = false,
  },
) {
  const p = part(id),
    space = model.space(ignore),
    spotAt = askedSpot(model, { part: id, r, target, point, dir, at }),
    base = { ...spotAt, y: Math.max(0, spotAt.y + offset), r },
    turned = model.turned ?? null;
  const judge = (spot) => {
    const c = { part: id, color, ...spot };
    let err = model.fits(c, ignore, []);
    if (err) return { c, err };
    err = model.fits(c, ignore, nearby(c));
    if (err) return { c, err };
    // What is turned away is not there to stand on or to hold.
    if (turned && model.inSwing(c)) return { c, err: HINGE.way };
    const edges = turned ? edgesOf(c, space.index).filter((e) => !turned.has(e.id)) : edgesOf(c, space.index);
    if (model.gravity && c.y !== 0 && !edges.some((e) => holds(e) && space.holding.has(brick(e.id))))
      return { c, err: unheld(model.plate), edges };
    return { c, err: null, edges };
  };
  const brick = (id) => byId().get(id);
  let map = null;
  const byId = () => (map ??= new Map(model.bricks.map((b) => [b.id, b])));
  const nearby = (c) => neighbours(c, space.index);
  // A resting contact holds from below, and a grip from any side; only a studded piece can hang from what's above it.
  const holds = (e) => e.type !== 'rest' || e.dir === 'below';
  const done = (found, why, snapped, turned) => ({
    spot: { x: found.c.x, y: found.c.y, z: found.c.z, r: found.c.r, ...offsetsOf(found.c) },
    ok: !found.err,
    why,
    snapped,
    turned,
    marks: found.edges ? found.edges.filter((e) => e.type !== 'rest').flatMap((e) => e.at) : [],
  });
  const centre = (c) => {
    const a = bounds(c);
    return { x: (a.X + a.X2) / 4, z: (a.Z + a.Z2) / 4 };
  };
  const far = ({ c }) => {
    const mid = centre(c);
    return Math.hypot(mid.x - point.x, mid.z - point.z);
  };
  if (turned && (turned.has(target?.id) || turned.has(ignore)))
    return done({ c: { part: id, color, ...base }, err: HINGE.build }, HINGE.build, false, false);
  let first = judge(base);
  if (half) {
    const free = [first, ...AROUND.map(([X, Z]) => judge({ ...base, ...halfOn(base, X, Z) }))].filter((j) => !j.err);
    if (!first.err || raw || offset)
      first = free.reduce((best, j) => (far(j) < far(best) - 1e-9 ? j : best), free[0] ?? first);
  }
  const sided = p.sideStuds || p.sideHoles;
  if (frameOnly && (raw || offset)) return null;
  if (raw || offset) {
    const final = first.err ? first : { ...first, err: model.valid(first.c, ignore) };
    return done(final, final.err || explain(final.c, final.edges, model), false, false);
  }
  if (shapeOf({ part: id, r }).grooves.length)
    for (const o of framesFor(model.bricks, p.h, { target, point, dir, eye, unseen })) {
      const { w, d, rails } = shapeOf(o),
        turn = [r, (r + 1) % 4].find((t) => {
          const s = shapeOf({ part: id, r: t });
          return s.w === w && s.d === d;
        });
      if (turn === undefined) continue;
      const j = judge({ x: o.x, y: o.y + rails[0][2], z: o.z, r: turn, ...offsetsOf(o) });
      if (!j.err && !model.valid(j.c, ignore)) return done(j, explain(j.c, j.edges, model), true, turn !== r);
    }
  if (frameOnly) return null;
  const drop = hangs(shapeOf({ part: id, r }));
  if (drop && target && !grips(first.edges ?? [])) {
    // Half a stud on as well, where the target may hold it so. Whole studs come first on a tie.
    const near = [],
      step = betweenStuds(target) ? 1 : 2,
      heights = new Set(shapeOf(target).studs.map(([, , up]) => target.y + up - drop));
    for (const y of heights)
      for (let X = -2 * SLIDE; X <= 2 * SLIDE; X += step)
        for (let Z = -2 * SLIDE; Z <= 2 * SLIDE; Z += step) {
          const j = judge({ ...halfOn({ x: base.x, z: base.z }, X, Z), y, r });
          if (!j.err && grips(j.edges)) near.push(j);
        }
    for (const j of near.sort((a, b) => far(a) - far(b) || isHalf(a.c) - isHalf(b.c)))
      if (!model.valid(j.c, ignore)) return done(j, explain(j.c, j.edges, model), true, false);
  }
  if (!first.err && (isHalf(first.c) || !(sided && target && grips(first.edges) === 0)))
    return done(first, explain(first.c, first.edges, model), false, false);
  const found = [],
    seen = new Set();
  const consider = (x, y, z, turn, off = {}) => {
    const key = `${x},${y},${z},${turn},${off.dx},${off.dz}`;
    if (seen.has(key)) return;
    seen.add(key);
    const j = judge({ x, y, z, r: turn, ...off });
    if (j.err) return;
    const n = grips(j.edges),
      side = j.edges.some((e) => e.type === 'side'),
      floating = j.c.y > 0 && !n && !j.edges.length;
    found.push({
      ...j,
      turned: turn !== r,
      score:
        far(j) +
        Math.abs(j.c.y - base.y) * 0.2 +
        (turn !== r ? 1.2 : 0) +
        (floating ? 3 : 0) -
        Math.min(n, 8) * 0.15 -
        (side ? 1.5 : 0),
    });
  };
  const clamp = (v, size) => within(v, size, reach(model.plate)),
    w = r % 2 ? p.d : p.w,
    d = r % 2 ? p.w : p.d,
    x0 = clamp(base.x, w),
    z0 = clamp(base.z, d);
  const heights = new Set([base.y]);
  if (target) heights.add(target.y + part(target.part).h);
  const tops = [];
  let halves = half || (!!target && betweenStuds(target));
  for (let x = x0; x < x0 + w; x++)
    for (let z = z0; z < z0 + d; z++)
      for (const o of space.index.get(cell(x, z)) || []) {
        // The top of each stretch of plastic in this cell of the piece: of a box its top, of a window the sill as well.
        const a = bounds(o);
        for (let Z = Math.max(2 * z, a.Z); Z < Math.min(2 * z + 2, a.Z2); Z++)
          for (let X = Math.max(2 * x, a.X); X < Math.min(2 * x + 2, a.X2); X++)
            for (const [, end] of a.s.runs[(Z - a.Z) * 2 * a.w + X - a.X]) {
              const t = o.y + end;
              if (t >= base.y && !tops.includes(t)) tops.push(t);
            }
        halves ||= betweenStuds(o);
      }
  tops
    .sort((a, b) => a - b)
    .slice(0, LIFTS)
    .forEach((t) => heights.add(t));
  if (first.err)
    for (const y of heights)
      for (let dx = -SLIDE; dx <= SLIDE; dx++)
        for (let dz = -SLIDE; dz <= SLIDE; dz++) consider(x0 + dx, y, z0 + dz, r);
  if (first.err && halves)
    for (const y of heights)
      for (const [X, Z] of AROUND) {
        const { x, z, ...off } = halfOn({ x: x0, z: z0 }, X, Z);
        consider(x, y, z, r, off);
      }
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
      return done(better, explain(better.c, better.edges, model), true, true);
    return done(first, explain(first.c, first.edges, model), false, false);
  }
  for (const f of found.sort((a, b) => a.score - b.score))
    if (!model.valid(f.c, ignore)) return done(f, explain(f.c, f.edges, model), true, f.turned);
  return done(first, first.err, false, false);
}
