import { part, bounds, topStuds, sideFaces, columns, contacts, studded, facing } from './model.js';
// Connections as data. A connector is a typed point on a piece; a graph edge says which pieces those points actually join.
// The model's grip rules stay the authority: the graph reads them, and tests hold connector matching to the same answer.
export const COMPATIBLE = { stud: ['antistud'], antistud: ['stud'], sideStud: ['sideHole'], sideHole: ['sideStud'] };
const meta = (type, pos, dir) => ({ type, pos, dir, dof: 0, confidence: 'nominal' });
// A piece's connectors in lattice coordinates (x and z in studs, y in plates). Every one is a rigid clutch today, so its
// degrees of freedom are 0; figures are nominal, not measured from physical parts.
export function worldConnectors(b) {
  const a = bounds(b),
    p = part(b.part),
    out = [];
  for (let x = a.x; x < a.x2; x++)
    for (let z = a.z; z < a.z2; z++) {
      if (topStuds(p)) out.push(meta('stud', [x + 0.5, a.y2, z + 0.5], 'y+'));
      out.push(meta('antistud', [x + 0.5, a.y, z + 0.5], 'y-'));
    }
  const { studs, holes } = sideFaces(b),
    mid = a.y + a.h / 2,
    face = (set, type) => {
      for (const f of set) {
        if (f[0] === 'x')
          for (let z = a.z; z < a.z2; z++) out.push(meta(type, [f[1] === '+' ? a.x2 : a.x, mid, z + 0.5], f));
        else for (let x = a.x; x < a.x2; x++) out.push(meta(type, [x + 0.5, mid, f[1] === '+' ? a.z2 : a.z], f));
      }
    };
  face(studs, 'sideStud');
  face(holes, 'sideHole');
  return out;
}
export const connectors = (p) => worldConnectors({ part: p.id, x: 0, y: 0, z: 0, r: 0 });
const overlapCells = (a, o, y) => {
  const out = [];
  for (let x = Math.max(a.x, o.x); x < Math.min(a.x2, o.x2); x++)
    for (let z = Math.max(a.z, o.z); z < Math.min(a.z2, o.z2); z++) out.push([x + 0.5, y, z + 0.5]);
  return out;
};
// How one piece joins its neighbours: `stud` is clutch power, `side` is side studs in holes, and `rest` is only weight on a
// smooth top. `at` lists where, in lattice coordinates.
export function edgesOf(b, index) {
  const a = bounds(b),
    out = [],
    { below, above, beside } = contacts(b, index),
    edge = (id, type, at) => out.push({ id, type, count: at.length, at });
  for (const o of below) edge(o.id, studded(o) ? 'stud' : 'rest', overlapCells(a, bounds(o), a.y));
  for (const o of above) edge(o.id, studded(b) ? 'stud' : 'rest', overlapCells(a, bounds(o), a.y2));
  for (const o of beside) {
    const B = bounds(o),
      f = facing(a, B),
      mid = a.y + a.h / 2,
      at = [];
    if (f[0] === 'x')
      for (let z = Math.max(a.z, B.z); z < Math.min(a.z2, B.z2); z++)
        at.push([f[1] === '+' ? a.x2 : a.x, mid, z + 0.5]);
    else
      for (let x = Math.max(a.x, B.x); x < Math.min(a.x2, B.x2); x++)
        at.push([x + 0.5, mid, f[1] === '+' ? a.z2 : a.z]);
    edge(o.id, 'side', at);
  }
  return out;
}
export function graph(bricks) {
  const index = columns(bricks);
  return new Map(bricks.map((b) => [b.id, edgesOf(b, index)]));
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
