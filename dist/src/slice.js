// A shape cut by a plane: what is on one side of it, with a flat face where it was cut. A part's shape is one or more
// closed skins, its body and its studs, that may reach into each other. Each skin is cut and closed by itself, so what is
// left is closed too, and it is a shape like any other: drawn, lit and hit by the same means, whatever draws it.
//
// Three is handed over (`T`), so plain Node can cut a part as well as the studio can.

// The plane is taken this much further out, so that no corner of a shape lies in it: those are all on round numbers.
const OUT = 1.37e-4;
// The cut face of a stud stands out this far. The stud of one piece is inside the next, and is what is seen there.
const PROUD = 0.012,
  STUD = 0.16;

const lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

// The part of `geometry`, which has no index, where normal . p + constant is above 0. `normal` is along an axis.
export function slice(T, geometry, normal, constant) {
  const names = Object.keys(geometry.attributes),
    sizes = names.map((name) => geometry.attributes[name].itemSize),
    arrays = names.map((name) => geometry.attributes[name].array),
    out = names.map(() => []),
    k = normal.findIndex((v) => v),
    way = normal[k],
    from = constant + OUT,
    // The plane's own two directions, so that a turn from u to v goes round the way that the cut face looks.
    [u, v] = way < 0 ? [(k + 1) % 3, (k + 2) % 3] : [(k + 2) % 3, (k + 1) % 3],
    at = names.indexOf('position'),
    corner = (i) => sizes.map((size, n) => [...arrays[n].subarray(i * size, i * size + size)]),
    put = (...corners) => {
      for (const c of corners) c.forEach((values, n) => out[n].push(...values));
    },
    // The edges of the hole that the cut leaves, each from where it begins to where it ends.
    edges = [];
  for (let i = 0; i < geometry.attributes.position.count; i += 3) {
    const three = [corner(i), corner(i + 1), corner(i + 2)],
      deep = three.map((c) => way * c[at][k] + from),
      kept = deep.filter((d) => d > 0).length;
    if (kept === 3) put(...three);
    if (kept === 0 || kept === 3) continue;
    const left = [];
    let begin, end;
    for (let j = 0; j < 3; j++) {
      const [a, b, da, db] = [three[j], three[(j + 1) % 3], deep[j], deep[(j + 1) % 3]];
      if (da > 0) left.push(a);
      if (da > 0 === db > 0) continue;
      const met = a.map((values, n) => lerp(values, b[n], da / (da - db)));
      left.push(met);
      if (da > 0) end = met[at];
      else begin = met[at];
    }
    put(left[0], left[1], left[2]);
    if (left.length === 4) put(left[0], left[2], left[3]);
    edges.push([begin, end]);
  }
  const face = (point, more = 0) =>
    names.map((name, n) => {
      if (n === at) return point.map((value, i) => (i === k ? -way * (from + more) : value));
      if (name === 'normal') return normal.map((value) => -value);
      // As light as the piece itself, and no picture on it.
      return Array(sizes[n]).fill(name === 'color' ? 1 : 0);
    });
  for (const { rim, holes } of faces(T, loops(edges), u, v)) {
    const across = (i) => Math.max(...rim.map((p) => p[i])) - Math.min(...rim.map((p) => p[i])),
      more = Math.min(across(u), across(v)) < STUD ? PROUD : 0,
      points = [rim, ...holes].flat(),
      flat = (list) => list.map((p) => new T.Vector2(p[u], p[v]));
    for (const [a, b, c] of T.ShapeUtils.triangulateShape(flat(rim), holes.map(flat))) {
      const [p, q, r] = [points[a], points[b], points[c]],
        turn = (q[u] - p[u]) * (r[v] - p[v]) - (q[v] - p[v]) * (r[u] - p[u]);
      put(...(turn > 0 ? [p, q, r] : [p, r, q]).map((point) => face(point, more)));
    }
    if (!more) continue;
    for (const loop of [rim, ...holes])
      loop.forEach((p, i) => {
        const q = loop[(i + 1) % loop.length];
        put(face(p), face(q), face(q, more), face(p), face(q, more), face(p, more));
      });
  }
  const cut = new T.BufferGeometry();
  names.forEach((name, n) => cut.setAttribute(name, new T.Float32BufferAttribute(out[n], sizes[n])));
  return cut;
}
// Edges put end to end into closed loops of points. Two edges that meet were cut from the same edge of the shape, but not
// always worked out from the same end of it, and a round hole and the bore behind it may have their corners elsewhere, so the nearest within `NEAR` goes on from there. A skin may be open where
// another hides it, as the round top of a dome is underneath: the two ends of its line are joined straight across.
const NEAR = 0.01;
function loops(edges) {
  const left = [...edges],
    out = [];
  // Takes the edge that has its beginning (0) or its end (1) at a point.
  const take = (which, point) => {
    let next = -1,
      least = NEAR;
    left.forEach((edge, i) => {
      const d = Math.hypot(...edge[which].map((value, j) => value - point[j]));
      if (d < least) [next, least] = [i, d];
    });
    return next < 0 ? null : left.splice(next, 1)[0];
  };
  while (left.length) {
    const loop = left.pop();
    for (let edge; (edge = take(0, loop.at(-1)));) loop.push(edge[1]);
    for (let edge; (edge = take(1, loop[0]));) loop.unshift(edge[0]);
    // A point that is there already would only make a triangle of nothing.
    const plain = loop.filter((p, i) => {
      const q = loop[(i + 1) % loop.length];
      return Math.hypot(...p.map((value, j) => value - q[j])) > 1e-6;
    });
    if (plain.length > 2) out.push(plain);
  }
  return out;
}
const area = (loop, u, v) =>
  loop.reduce((sum, p, i) => {
    const q = loop[(i + 1) % loop.length];
    return sum + (p[u] * q[v] - q[u] * p[v]) / 2;
  }, 0);
function around(loop, point, u, v) {
  let inside = false;
  loop.forEach((p, i) => {
    const q = loop[(i + 1) % loop.length];
    if (p[v] > point[v] !== q[v] > point[v] && point[u] < p[u] + ((q[u] - p[u]) * (point[v] - p[v])) / (q[v] - p[v]))
      inside = !inside;
  });
  return inside;
}
// The loops as faces, { rim, holes }. A loop that goes round the other way is a hole, in the smallest face round it.
function faces(T, all, u, v) {
  const sized = all.map((loop) => ({ loop, size: area(loop, u, v) })),
    out = sized
      .filter(({ size }) => size > 0)
      .sort((a, b) => a.size - b.size)
      .map(({ loop }) => ({ rim: loop, holes: [] }));
  for (const { loop, size } of sized) if (size < 0) out.find(({ rim }) => around(rim, loop[0], u, v))?.holes.push(loop);
  return out;
}
