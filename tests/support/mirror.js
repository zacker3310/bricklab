// A look at a build and its mirror image that owes nothing to dist/src/cad.js: every piece is told by the plastic, studs and
// openings of its row, laid out by where its faces go, and by where its side studs and holes face.
import { bounds, part, sideFaces, turn } from '../../dist/src/model.js';

const DIRECTION = { 'x+': [1, 0], 'x-': [-1, 0], 'z+': [0, 1], 'z-': [0, -1] };
const other = (f, axis) => (f[0] === axis ? axis + (f[1] === '+' ? '-' : '+') : f);
const box = (b) => {
  const a = bounds(b);
  return { x: a.X / 2, x2: a.X2 / 2, y: a.y, y2: a.y2, z: a.Z / 2, z2: a.Z2 / 2 };
};
// What stands somewhere, as text, or with `sym` what its image would be. The part's own name goes by its pair, since a left
// wing is the image of a right one.
export function seen(b, sym = null, { looks = true } = {}) {
  const p = part(b.part),
    at = box(b),
    [ux, uz] = DIRECTION[turn('x+', b.r)],
    [vx, vz] = DIRECTION[turn('z+', b.r)],
    middle = { x: (at.x + at.x2) / 2, z: (at.z + at.z2) / 2 },
    across = (v) => 2 * sym.at - v,
    cells = [];
  for (let j = 0; j < 2 * p.d; j++)
    for (let i = 0; i < 2 * p.w; i++) {
      const n = (j >> 1) * p.w + (i >> 1),
        [u, v] = [(i + 0.5) / 2 - p.w / 2, (j + 0.5) / 2 - p.d / 2],
        spot = { x: middle.x + u * ux + v * vx, z: middle.z + u * uz + v * vz },
        of = (all) => (all ? (all.length === p.w * p.d ? all[n] : all[j * 2 * p.w + i]) : '');
      if (sym) spot[sym.axis] = across(spot[sym.axis]);
      cells.push([spot.x, spot.z, of(p.vol), of(p.top), of(p.bot)].join(' '));
    }
  const span = (axis) => (sym?.axis === axis ? [across(at[axis + '2']), across(at[axis])] : [at[axis], at[axis + '2']]),
    { studs, holes } = sideFaces(b),
    face = (f) => (sym ? other(f, sym.axis) : f);
  return JSON.stringify([
    [b.part, p.mirror ?? b.part].sort(),
    span('x'),
    at.y,
    at.y2,
    span('z'),
    cells.sort(),
    [...studs].map(face).sort(),
    [...holes].map(face).sort(),
    p.slope ? face(turn('z+', b.r)) : '',
    ...(looks ? [b.color, b.finish ?? '', b.locked === true] : []),
  ]);
}
// The pieces whose mirror image does not stand in the build.
export function odd(bricks, sym, how) {
  const there = new Set(bricks.map((b) => seen(b, null, how)));
  return bricks.filter((b) => !there.has(seen(b, sym, how)));
}
