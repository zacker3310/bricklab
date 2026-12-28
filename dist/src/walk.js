// Where a piece goes that is moved over the build with the arrow keys. A pointer says what it is on by the ray it looks
// along. The keys only say which studs, so the piece comes down on those from above, on whatever is in sight there, and the
// solver in snap.js judges and explains it as it does for a pointer.
import { UNIT, bounds, cell, halfOn } from './model.js';
import { solve } from './snap.js';

const NONE = new Set();
// The corner of a piece in half studs, and a corner in half studs as a piece has it.
export const cornerOf = ({ part, r, x, z, dx, dz }) => {
  const { X, Z } = bounds({ part, r, x, y: 0, z, dx, dz });
  return { X, Z };
};
const at = ({ X, Z }) => halfOn({ x: 0, z: 0 }, X, Z);
// The nearest corner at which all of the piece is over the ground that is laid out.
export function inside(model, { part, r }, { X, Z }) {
  const { w, d } = bounds({ part, r, x: 0, y: 0, z: 0 }),
    // `+ 0` makes one zero of the two that there are.
    clamp = (v, size) => Math.max(-model.width, Math.min(model.width - 2 * size, v)) + 0;
  return { X: clamp(X, w), Z: clamp(Z, d) };
}
// How high the piece stands when it comes down from above, and the piece that stops it, or null for the ground. An arch
// comes down over what fits under it. What is out of sight, turned away by a hinge or in hand does not stop it.
export function comesDown(model, { part, r }, corner, { ignore = null, unseen = NONE } = {}) {
  const own = bounds({ part, r, y: 0, ...at(corner) }),
    { index } = model.space(ignore);
  let y = 0,
    target = null;
  for (let x = Math.floor(own.X / 2); 2 * x < own.X2; x++)
    for (let z = Math.floor(own.Z / 2); 2 * z < own.Z2; z++)
      for (const o of index.get(cell(x, z)) ?? []) {
        if (unseen.has(o.id) || model.turned?.has(o.id)) continue;
        const a = bounds(o);
        for (let Z = Math.max(2 * z, a.Z, own.Z); Z < Math.min(2 * z + 2, a.Z2, own.Z2); Z++)
          for (let X = Math.max(2 * x, a.X, own.X); X < Math.min(2 * x + 2, a.X2, own.X2); X++) {
            const mine = own.s.runs[(Z - own.Z) * 2 * own.w + X - own.X],
              theirs = a.s.runs[(Z - a.Z) * 2 * a.w + X - a.X];
            if (!mine.length || !theirs.length) continue;
            const up = o.y + theirs.at(-1)[1] - mine[0][0];
            if (up > y || (up === y && !target)) [y, target] = [up, o];
          }
      }
  return { y, target };
}
// What the solver is asked for a piece over a corner, `lift` plates off where it would come down.
export function askedAt(model, piece, corner, { lift = 0, ignore = null, unseen = NONE, half = false } = {}) {
  const { part, r, color } = piece,
    { y, target } = comesDown(model, piece, corner, { ignore, unseen }),
    spot = { ...at(corner), y },
    a = bounds({ part, r, ...spot });
  return {
    part,
    r,
    color,
    target,
    point: { x: (a.X + a.X2) / 4, y: y * UNIT, z: (a.Z + a.Z2) / 4 },
    at: spot,
    unseen,
    ignore,
    offset: lift,
    half,
  };
}
export const landing = (model, piece, corner, how) => {
  const asked = askedAt(model, piece, corner, how);
  return { asked, ...solve(model, asked) };
};
// The corner beside a piece that has just been put down, for the next one like it, with the way that leads there. The first
// of `ways` is where the last ones went. A spot at the same height comes first, so that a row on a wall stays on the wall and
// goes round a corner, and `free` has the last word on each. With none beside it the next one stays over it. `next` is there
// when that is another piece.
export function nextTo(model, placed, ways, how, free = () => true, next = placed) {
  const { X, Z, X2, Z2 } = bounds(placed),
    { w, d } = bounds({ part: next.part, r: next.r, x: 0, y: 0, z: 0 }),
    beside = (way, from, to, size) => (way > 0 ? to : way < 0 ? from - 2 * size : from),
    open = [];
  for (const way of ways) {
    const corner = { X: beside(way.X, X, X2, w), Z: beside(way.Z, Z, Z2, d) },
      { ok, spot } = landing(model, next, corner, how),
      there = ok && cornerOf({ part: next.part, ...spot });
    if (!ok || there.X !== corner.X || there.Z !== corner.Z || !free(spot)) continue;
    if (spot.y === placed.y) return { ...corner, way };
    open.push({ ...corner, way });
  }
  return open[0] ?? { X, Z, way: ways[0] };
}
