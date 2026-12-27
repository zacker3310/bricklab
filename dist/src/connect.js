import { bounds, columns, contacts } from './model.js';
import { joins as between } from './shape.js';
import { isHinge, linesOf } from './joints.js';
import { hingedTo } from './hinge.js';
import { PLATE, STUD } from './pose.js';
// Connections as data. A connector is a typed point on a piece; a graph edge says which pieces those points actually join.
// The model's grip rules stay the authority: the graph reads them, and tests hold connector matching to the same answer.
export const COMPATIBLE = {
  stud: ['antistud', 'tube'],
  openStud: ['antistud', 'tube', 'pin'],
  antistud: ['stud', 'openStud'],
  tube: ['stud', 'openStud'],
  pin: ['openStud'],
  rail: ['groove'],
  groove: ['rail'],
  sideStud: ['sideHole'],
  sideHole: ['sideStud'],
};
const meta = (type, pos, dir) => ({ type, pos, dir, dof: 0, confidence: 'nominal' });
// A piece's connectors in lattice coordinates (x and z in studs, y in plates): its studs and sockets cell by cell, its side
// studs and side holes, and then the open studs that stand off the middle of a cell, the tubes and the pins between its
// sockets, which hold any stud and an open one, and the rails and grooves of a frame and what goes in it.
// Every one is a rigid clutch today, so its degrees of freedom are 0; figures are nominal, not measured from physical parts.
export function worldConnectors(b) {
  const a = bounds(b),
    { s } = a,
    out = [],
    put = (type, [X, Z, y], dir) => out.push(meta(type, [(a.X + X) / 2, a.y + y, (a.Z + Z) / 2], dir));
  for (let x = 0; x < s.w; x++)
    for (let z = 0; z < s.d; z++) {
      const X = 2 * x + 1,
        Z = 2 * z + 1,
        i = Z * 2 * s.w + X;
      if (s.top[z * s.w + x] & 1) put('stud', [X, Z, s.hi[i]], 'y+');
      if (s.bot[i] === 1) put('antistud', [X, Z, s.lo[i]], 'y-');
    }
  const mid = a.y + a.h / 2,
    face = (list, type) => {
      for (const f of list) {
        if (f[0] === 'x')
          for (let Z = a.Z + 1; Z < a.Z2; Z += 2)
            out.push(meta(type, [(f[1] === '+' ? a.X2 : a.X) / 2, mid, Z / 2], f));
        else
          for (let X = a.X + 1; X < a.X2; X += 2)
            out.push(meta(type, [X / 2, mid, (f[1] === '+' ? a.Z2 : a.Z) / 2], f));
      }
    };
  face(s.sideStuds, 'sideStud');
  face(s.sideHoles, 'sideHole');
  for (const p of s.studs.slice(s.solid)) put('openStud', p, 'y+');
  for (const p of s.tubes) put('tube', p, 'y-');
  for (const p of s.pins) put('pin', p, 'y-');
  for (const p of s.rails) put('rail', p, 'y+');
  for (const p of s.grooves) put('groove', p, 'y-');
  // The line of a hinge turns, which none of the others does.
  if (isHinge(b))
    for (const { px, y, pz, gender } of linesOf(b, a))
      out.push({ ...meta(gender === 'f' ? 'hingePost' : 'hingeArm', [px / STUD, y / PLATE, pz / STUD], 'y+'), dof: 1 });
  return out;
}
export const connectors = (p) => worldConnectors({ part: p.id, x: 0, y: 0, z: 0, r: 0 });
// How one piece joins its neighbours: `stud` is clutch power, and so are a `tube`, a `pin` and a `rail`; `side` is side studs
// in holes, and `rest` is only weight on what does not grip. `at` lists where, in lattice coordinates, and `dir` says where
// the other piece is: `below`, `above` or at the `side`.
export function edgesOf(b, index) {
  const a = bounds(b),
    out = [],
    { below, above, beside } = contacts(b, index),
    join = (o, dir) => {
      for (const { type, count, at } of between(a, bounds(o), dir)) out.push({ id: o.id, type, count, at, dir });
    };
  for (const o of below) join(o, 'below');
  for (const o of above) join(o, 'above');
  for (const o of beside) join(o, 'side');
  if (isHinge(b)) {
    const [{ px, pz }] = linesOf(b, a);
    for (const o of hingedTo(b, index))
      out.push({ id: o.id, type: 'hinge', count: 1, at: [[px / STUD, a.y + a.h / 2, pz / STUD]], dir: 'side' });
  }
  return out;
}
// With the frame of an open hinge, as hinge.js has it, nothing but the hinge joins the side that turns to the rest.
export function graph(bricks, frame = null) {
  const index = columns(bricks),
    turned = frame && new Set([...frame.side].map((b) => b.id)),
    stays = (b) => (e) => e.type === 'hinge' || turned.has(e.id) === turned.has(b.id);
  return new Map(bricks.map((b) => [b.id, frame ? edgesOf(b, index).filter(stays(b)) : edgesOf(b, index)]));
}
// Sets of piece ids joined by real grips. Resting on a smooth top doesn't join anything.
export function components(bricks, g = graph(bricks), joins = (e) => e.type !== 'rest') {
  const seen = new Set(),
    out = [];
  for (const b of bricks) {
    if (seen.has(b.id)) continue;
    const group = new Set([b.id]),
      stack = [b.id];
    seen.add(b.id);
    while (stack.length)
      for (const e of g.get(stack.pop()))
        if (joins(e) && !seen.has(e.id)) {
          seen.add(e.id);
          group.add(e.id);
          stack.push(e.id);
        }
    out.push(group);
  }
  return out;
}
export function connectedTo(id, bricks) {
  return components(bricks).find((s) => s.has(id)) || new Set();
}
