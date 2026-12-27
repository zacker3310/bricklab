// How a part looks: its geometry, worked out from its row of the parts table.
//
// Nothing of Three is imported here. The caller hands it over as the first argument, together with the two functions of
// Three's add-ons that are used (`{ ...T, mergeGeometries, RoundedBoxGeometry }`), so plain Node can draw a part as well
// as the page can, and a test can hold the drawing against the row it was made from.
import { UNIT, topStuds } from './model.js';
// Turns a geometry inside out (reversed winding, inward normals) so a tube reads as the wall of a hole.
function inward(g) {
  g = g.index ? g.toNonIndexed() : g;
  for (const attr of Object.values(g.attributes)) {
    const n = attr.itemSize,
      arr = attr.array;
    for (let i = 0; i < attr.count; i += 3)
      for (let j = 0; j < n; j++) {
        const t = arr[(i + 1) * n + j];
        arr[(i + 1) * n + j] = arr[(i + 2) * n + j];
        arr[(i + 2) * n + j] = t;
      }
  }
  const nor = g.attributes.normal.array;
  for (let i = 0; i < nor.length; i++) nor[i] = -nor[i];
  return g;
}
// One merged, non-indexed geometry per part, shared by every colour. A vertex colour of 1 lets the instance colour show;
// hole interiors use a dark vertex colour so they read as openings whatever colour the brick is.
export function geometry(T, p) {
  const { mergeGeometries, RoundedBoxGeometry } = T;
  const h = p.h * UNIT,
    hw = (p.w - 0.045) / 2,
    hd = (p.d - 0.045) / 2,
    parts = [];
  const add = (g, shade = 1) => {
    g = g.index ? g.toNonIndexed() : g;
    g.setAttribute(
      'color',
      new T.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(shade), 3),
    );
    parts.push(g);
  };
  let body;
  if (p.cone) {
    body = new T.CylinderGeometry(0.2, p.w / 2 - 0.04, h - 0.035, 24);
    body.translate(0, h / 2, 0);
  } else if (p.dome) {
    const r = p.w / 2 - 0.04,
      base = h * 0.3;
    body = mergeGeometries([
      new T.CylinderGeometry(r, r, base, 32).translate(0, base / 2, 0).toNonIndexed(),
      new T.SphereGeometry(r, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2)
        .scale(1, (h - 0.035 - base) / r, 1)
        .translate(0, base, 0)
        .toNonIndexed(),
    ]);
  } else if (p.round) {
    body = new T.CylinderGeometry(p.w / 2 - 0.04, p.w / 2 - 0.04, h - 0.035, 24);
    body.translate(0, h / 2, 0);
  } else if (p.slope) {
    body = new T.BoxGeometry(p.w - 0.045, h - 0.035, p.d - 0.045);
    const pos = body.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      if (pos.getY(i) > 0 && pos.getZ(i) > 0) pos.setY(i, -h / 2 + 0.16);
    }
    body.computeVertexNormals();
    body.translate(0, h / 2, 0);
  } else if (!p.sideHoles) {
    body = new RoundedBoxGeometry(p.w - 0.045, h - 0.035, p.d - 0.045, 2, 0.035);
    body.translate(0, h / 2, 0);
  }
  if (body) add(body);
  if (topStuds(p)) {
    const r = p.cone ? 0.15 : 0.285;
    for (let x = 0; x < p.w; x++)
      for (let z = 0; z < p.d; z++) {
        const g = new T.CylinderGeometry(r, r + 0.01, 0.15, 12);
        g.translate(x - (p.w - 1) / 2, h + 0.055, z - (p.d - 1) / 2);
        add(g);
      }
  }
  // Side features sit at mid-height, one per stud cell along each face. Each face: outward offset, cells along it, and the turn that points +z outward.
  const faces = {
      'x+': [hw, p.d, Math.PI / 2],
      'x-': [-hw, p.d, -Math.PI / 2],
      'z+': [hd, p.w, 0],
      'z-': [-hd, p.w, Math.PI],
    },
    R = 0.27,
    mid = (h - 0.035) / 2;
  const cells = (face) => Array.from({ length: faces[face][1] }, (_, k) => k - (faces[face][1] - 1) / 2);
  // Moves a feature built around the origin (facing +z) onto a face cell, `out` units outside the face.
  const place = (g, face, along, out, shade = 1) => {
    const [edge, , turn] = faces[face],
      isX = face[0] === 'x',
      sign = edge < 0 ? -1 : 1;
    g.rotateY(turn);
    g.translate(isX ? edge + sign * out : along, mid, isX ? along : edge + sign * out);
    add(g, shade);
  };
  for (const face of p.sideStuds || [])
    for (const along of cells(face))
      place(new T.CylinderGeometry(0.25, 0.25, 0.15, 20).rotateX(Math.PI / 2), face, along, 0.075);
  if (p.sideHoles) {
    const holes = new Set(p.sideHoles),
      W = p.w - 0.045,
      D = p.d - 0.045,
      Ht = h - 0.035;
    // Top and bottom, then each side as a flat face with a round cut-out wherever it has holes.
    add(new T.PlaneGeometry(W, D).rotateX(-Math.PI / 2).translate(0, Ht, 0));
    add(new T.PlaneGeometry(W, D).rotateX(Math.PI / 2));
    for (const face of Object.keys(faces)) {
      const width = face[0] === 'x' ? D : W,
        shape = new T.Shape()
          .moveTo(-width / 2, -Ht / 2)
          .lineTo(width / 2, -Ht / 2)
          .lineTo(width / 2, Ht / 2)
          .lineTo(-width / 2, Ht / 2)
          .closePath();
      if (holes.has(face))
        for (const along of cells(face))
          shape.holes.push(new T.Path().absarc(face[0] === 'x' ? -along : along, 0, R, 0, Math.PI * 2, true));
      place(new T.ShapeGeometry(shape, 24), face, 0, 0);
    }
    // Holes on both faces of one axis, and nowhere else, run straight through; any other hole is a recess with a dark back.
    const through = (axis) => holes.has(axis + '-') && holes.has(axis + '+') && ![...holes].some((f) => f[0] !== axis);
    for (const axis of ['x', 'z'])
      if (through(axis))
        for (const along of cells(axis + '+')) {
          const g = inward(new T.CylinderGeometry(R, R, axis === 'x' ? W : D, 24, 1, true));
          g.rotateX(Math.PI / 2);
          place(g, axis + '+', along, -(axis === 'x' ? hw : hd), 0.55);
        }
    for (const face of holes)
      if (!through(face[0]))
        for (const along of cells(face)) {
          const depth = 0.28,
            g = inward(new T.CylinderGeometry(R, R, depth, 24, 1, true));
          g.rotateX(Math.PI / 2);
          place(g, face, along, -depth / 2, 0.5);
          place(new T.CircleGeometry(R, 24), face, along, -depth, 0.22);
        }
  }
  const out = mergeGeometries(parts);
  parts.forEach((g) => g.dispose());
  return out;
}

// ---- Parts with a mould of their own --------------------------------------------------------------------------------
//
// A row with a drawing flag is a part that does not fill its box: a corner is cut off, or there is a way through. Its
// shape is worked out in twentieths of a stud, in which every such shape comes out in whole numbers (20 to a stud, 8 to
// a plate), from the part's corner at x- and z-. It is given as a plan, as a profile seen from one side or as a list of
// boxes, and the body is made from exactly that. tests/mould.test.js holds the same numbers against what the row claims.
const STUD = 20,
  PLATE = 8;

// The plan of a part cut out of a plate or a brick, corner after corner as [x, z]. Null for any other part.
export function outline(p) {
  const w = STUD * p.w,
    d = STUD * p.d;
  if (p.corner)
    return [
      [0, 0],
      [w, 0],
      [w, d - STUD],
      [w - STUD, d - STUD],
      [w - STUD, d],
      [0, d],
    ];
  // Wings, right and left: the cut runs from one end of the back edge to a stud along the other end.
  if (p.wedge === 'r')
    return [
      [0, STUD],
      [w, 0],
      [w, d],
      [0, d],
    ];
  if (p.wedge === 'l')
    return [
      [0, 0],
      [w, STUD],
      [w, d],
      [0, d],
    ];
  // One corner cut off, all but a stud from each end.
  if (p.wedge === 'c')
    return [
      [0, 0],
      [w, 0],
      [w, STUD],
      [STUD, d],
      [0, d],
    ];
  return null;
}
// The openings of the arches, by the part's width in studs and height in plates: how high the middle of the round lies,
// how far the round reaches to each side of it and above it, and the height the round springs from. Below that the
// opening goes straight down.
const OPENINGS = {
  '4 x 3': [-4, 20, 20, 0],
  '6 x 3': [-42, 58, 58, 0],
  '4 x 6': [20, 20, 20, 20],
  '6 x 6': [0, 40, 36, 0],
};
// How many straight pieces a round is drawn in.
const ROUND_IN = 24;

// The profile of a part that is the same all along one axis, seen from the end of it: { axis, profile }, corner after
// corner as [across, up]. Across is z for a part that runs along x, and x for one that runs along z. Null for any other.
export function elevation(p) {
  const w = STUD * p.w,
    d = STUD * p.d,
    h = PLATE * p.h;
  if (p.arch) {
    const [middle, across, above, spring] = OPENINGS[`${p.w} x ${p.h}`],
      foot = Math.asin((spring - middle) / above),
      round = [];
    for (let k = 0; k <= ROUND_IN; k++) {
      const t = Math.PI - foot - (k / ROUND_IN) * (Math.PI - 2 * foot);
      round.push([w / 2 + across * Math.cos(t), k % ROUND_IN ? middle + above * Math.sin(t) : spring]);
    }
    if (spring) {
      round.unshift([round[0][0], 0]);
      round.push([round.at(-1)[0], 0]);
    }
    return { axis: 'z', profile: [[0, 0], ...round, [w, 0], [w, h], [0, h]] };
  }
  if (p.inv) {
    // The underside rises from the edge of the root to the lip that is left of the front: at 45 degrees where it hangs
    // out by a stud, at 28 where it hangs out by two.
    const lip = p.d === 2 ? 4 : 3;
    return {
      axis: 'x',
      profile: [
        [0, 0],
        [STUD, 0],
        [d, h - lip],
        [d, h],
        [0, h],
      ],
    };
  }
  return null;
}
// A part put together from boxes, [x0, y0, z0, x1, y1, z1] each. Where they touch or overlap they are one piece. Null for
// any other part.
export function boxes(p) {
  const w = STUD * p.w,
    d = STUD * p.d,
    h = PLATE * p.h;
  if (p.panel) {
    // A thin wall along z- on a floor, and a roof for the studs to stand on where the row has any.
    const list = [
      [0, 0, 0, w, PLATE, d],
      [0, 0, 0, w, h, 3],
    ];
    if (studs(p).length) list.push([0, h - 4, 0, w, h, d]);
    return list;
  }
  // Two posts between a sill and a lintel, a plate high each. Posts are thin, but half a stud thick where there is a rail
  // for a pane or a leaf to stand on.
  if (p.frame) {
    const post = p.rail ? STUD / 2 : 4;
    return [
      [0, 0, 0, w, PLATE, d],
      [0, h - PLATE, 0, w, h, d],
      [0, 0, 0, post, h, d],
      [w - post, 0, 0, w, h, d],
    ];
  }
  // A window pane or a door leaf reaches from post to post of its frame, halfway through the depth.
  if (p.sheet) return [[STUD / 2, 0, 8, w - STUD / 2, h, 12]];
  // The plate of a bracket lies along z+. Its wall stands against the plate from outside, 4 thick, and goes a stud up
  // from the foot of the plate or a stud down from the top of it.
  if (p.bracket === 'up')
    return [
      [0, 0, STUD, w, PLATE, d],
      [0, 0, STUD - 4, w, STUD, STUD],
    ];
  if (p.bracket === 'down')
    return [
      [0, h - PLATE, STUD, w, h, d],
      [0, h - STUD, STUD - 4, w, h, STUD],
    ];
  // A jumper is a smooth plate. What is different about it is its stud.
  if (p.jumper) return [[0, 0, 0, w, h, d]];
  return null;
}

// The rounding of an edge and the clearance of a face are those of a brick (`p.w - 0.045`, `h - 0.035`, and 0.035 round
// the edges in geometry()), in twentieths: in x, up, and in z. They leave the hairline between two parts that touch. A
// face that stands inside a half cell or a plate, where no neighbour comes up to it, needs none, and a thin wall keeps
// its thickness that way.
const ROUND = 0.7,
  GAP = [0.45, 0.35, 0.45],
  GRID = [10, 8, 10],
  // The quarter turn round an edge is drawn in this many steps, as RoundedBoxGeometry draws a brick's.
  STEPS = 4,
  STEP = Math.PI / 2 / STEPS;
// Which of x, y and z a flat shape's two directions are when it is drawn out along an axis, and then the axis itself.
const LIE = { x: [2, 1, 0], y: [0, 2, 1], z: [0, 1, 2] };

// A solid with soft edges: a flat shape drawn out along an axis, from one place on it to another. `loops` holds the
// outside of the shape and then any holes in it, each with the plastic on the left as its corners are followed.
//
// A corner of the shape is a point of the core, which lies ROUND inside every face, and the columns of the skin around
// it: which way each stands off from the core (`reach`) and which way it faces (`out`). A corner that sticks out is
// rounded, so it has several columns. One that points into the solid stays sharp and has two in one place, facing
// apart. A corner of an arc is hardly one at all: it has a single column, and the light runs on over it.
function prism(T, p, axis, loops, from, to) {
  const lie = LIE[axis],
    position = [],
    normal = [];
  // How far a face is drawn inside its place, from one of its points and the way it faces.
  const clearance = (at, out) => {
    for (const k of [0, 1]) if (out[1 - k] === 0) return at[k] % GRID[lie[k]] ? 0 : GAP[lie[k]];
    return Math.hypot(out[0] * GAP[lie[0]], out[1] * GAP[lie[1]]);
  };
  const corner = (one, two) => {
    const [a, b] = [one.out, two.out],
      sine = a[0] * b[1] - a[1] * b[0],
      cosine = a[0] * b[0] + a[1] * b[1],
      turn = Math.atan2(sine, cosine),
      core = [(one.depth * b[1] - two.depth * a[1]) / sine, (two.depth * a[0] - one.depth * b[0]) / sine],
      reach = [(a[0] + b[0]) / (1 + cosine), (a[1] + b[1]) / (1 + cosine)],
      columns = [];
    if (turn > 0.25) {
      const steps = Math.ceil(turn / STEP - 1e-6);
      for (let k = 0; k <= steps; k++) {
        const t = (turn * k) / steps,
          out = k === steps ? b : [a[0] * Math.cos(t) - a[1] * Math.sin(t), a[0] * Math.sin(t) + a[1] * Math.cos(t)];
        columns.push({ core, reach: out, out });
      }
    } else if (turn < -0.25) columns.push({ core, reach, out: a }, { core, reach, out: b });
    else columns.push({ core, reach, out: reach.map((c) => c / Math.hypot(...reach)) });
    return { core, columns };
  };
  const skins = loops.map((loop) => {
    const faces = loop.map((a, i) => {
      const b = loop[(i + 1) % loop.length],
        long = Math.hypot(b[0] - a[0], b[1] - a[1]),
        out = [(b[1] - a[1]) / long, (a[0] - b[0]) / long];
      return { out, depth: a[0] * out[0] + a[1] * out[1] - clearance(a, out) - ROUND };
    });
    return faces.map((face, i) => corner(faces.at(i - 1), face));
  });
  // The skin goes up in rings: round the edge at the bottom, up the side, and round the edge at the top. Both ends lie where
  // a neighbour can come up to them.
  const rings = [];
  for (let k = 0; k <= STEPS; k++) {
    const out = Math.sin(k * STEP),
      up = Math.cos(k * STEP),
      low = GAP[lie[2]] + ROUND * (1 - up);
    rings.splice(k, 0, { at: from + low, out, up: -up }, { at: to - low, out, up });
  }
  const point = ({ core, reach, out }, ring) => [
    [core[0] + ROUND * ring.out * reach[0], core[1] + ROUND * ring.out * reach[1], ring.at],
    [out[0] * ring.out, out[1] * ring.out, ring.up],
  ];
  const same = ([a], [b]) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
  // One triangle, its corners anticlockwise as seen from outside when the shape's directions and the axis are
  // right-handed. Along x and y they are not, and the corners change places.
  const add = (a, b, c) => {
    if (same(a, b) || same(b, c) || same(c, a)) return;
    for (const [at, out] of axis === 'z' ? [a, b, c] : [a, c, b]) {
      const where = [],
        faces = [];
      lie.forEach((k, n) => {
        where[k] = at[n] / STUD;
        faces[k] = out[n];
      });
      position.push(where[0] - p.w / 2, where[1], where[2] - p.d / 2);
      normal.push(...faces);
    }
  };
  for (const skin of skins) {
    const columns = skin.flatMap((c) => c.columns);
    columns.forEach((left, i) => {
      const right = columns[(i + 1) % columns.length];
      for (let k = 0; k + 1 < rings.length; k++) {
        const [a, b, c, d] = [
          point(left, rings[k]),
          point(right, rings[k]),
          point(right, rings[k + 1]),
          point(left, rings[k + 1]),
        ];
        add(a, b, c);
        add(a, c, d);
      }
    });
  }
  // Both ends, which are flat.
  const cores = skins.map((skin) => skin.map((c) => c.core)),
    flat = cores.flat(),
    vectors = cores.map((loop) => loop.map(([x, y]) => new T.Vector2(x, y)));
  for (const face of T.ShapeUtils.triangulateShape(vectors[0], vectors.slice(1))) {
    let [a, b, c] = face.map((i) => flat[i]);
    if ((b[0] - a[0]) * (c[1] - a[1]) < (b[1] - a[1]) * (c[0] - a[0])) [b, c] = [c, b];
    const at = ([x, y], ring) => [
      [x, y, ring.at],
      [0, 0, ring.up],
    ];
    add(at(a, rings[0]), at(c, rings[0]), at(b, rings[0]));
    add(at(a, rings.at(-1)), at(b, rings.at(-1)), at(c, rings.at(-1)));
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array((position.length / 3) * 2), 2));
  return g;
}

// What is left of the edges of several rectangles, [a0, b0, a1, b1] each, when they are one piece: the loops prism() asks
// for. No two of them may meet in a corner only.
function joined(rectangles) {
  const lines = (k) => [...new Set(rectangles.flatMap((r) => [r[k], r[k + 2]]))].sort((m, n) => m - n),
    [across, up] = [lines(0), lines(1)],
    full = (i, j) =>
      rectangles.some(([a0, b0, a1, b1]) => a0 <= across[i] && across[i + 1] <= a1 && b0 <= up[j] && up[j + 1] <= b1),
    next = new Map();
  // The lines cut the plane into tiles. Each side of a full one with nothing beyond it is a piece of the edge.
  const side = (from, to) => next.set(`${from}`, [from, to]);
  for (let i = 0; i + 1 < across.length; i++)
    for (let j = 0; j + 1 < up.length; j++) {
      if (!full(i, j)) continue;
      const [a, b, c, d] = [
        [across[i], up[j]],
        [across[i + 1], up[j]],
        [across[i + 1], up[j + 1]],
        [across[i], up[j + 1]],
      ];
      if (!full(i - 1, j)) side(d, a);
      if (!full(i, j - 1)) side(a, b);
      if (!full(i + 1, j)) side(b, c);
      if (!full(i, j + 1)) side(c, d);
    }
  // The first tile lies at the outside, so the outside comes first. Points in the middle of a straight side go.
  const loops = [];
  while (next.size) {
    const loop = [];
    for (let at = next.values().next().value; at; at = next.get(`${at[1]}`)) {
      next.delete(`${at[0]}`);
      loop.push(at[0]);
    }
    loops.push(
      loop.filter(([a, b], i) => {
        const before = loop.at(i - 1),
          after = loop[(i + 1) % loop.length];
        return !((before[0] === a && a === after[0]) || (before[1] === b && b === after[1]));
      }),
    );
  }
  return loops;
}

// The body of a part with a mould of its own. Null for any other part.
export function familyBody(T, p) {
  const plan = outline(p);
  if (plan) return prism(T, p, 'y', [plan], 0, PLATE * p.h);
  const side = elevation(p);
  if (side) return prism(T, p, side.axis, [side.profile], 0, STUD * (side.axis === 'x' ? p.w : p.d));
  const list = boxes(p);
  if (!list) return null;
  // The boxes of a part all reach from the same x to the same x, or from the same z to the same z.
  const along = list.every((box) => box[0] === list[0][0] && box[3] === list[0][3]) ? 'x' : 'z',
    [a, b, c] = LIE[along],
    flat = list.map((box) => [box[a], box[b], box[a + 3], box[b + 3]]);
  return prism(T, p, along, joined(flat), list[0][c], list[0][c + 3]);
}

// A part of a hinge: a brick whose edge on the line is cut into three knuckles, of a plate each. The post has the lower and
// the upper one and the arm has the one between, and where a knuckle is left out the pin shows. The line is a corner of the
// part, so nothing goes round it but what is on its own side, and the drawing keeps to the part's box however far it turns.
const NOTCH = 6,
  PIN = 3,
  PIN_IN = 8;
function hinge(T, p) {
  const [w, d] = [STUD * p.w, STUD * p.d],
    [{ gender, at }] = p.joints,
    right = at[0] > 0,
    whole = [
      [0, 0],
      [w, 0],
      [w, d],
      [0, d],
    ],
    cut = right
      ? [[0, 0], [w - NOTCH, 0], [w - NOTCH, NOTCH], [w, NOTCH], ...whole.slice(2)]
      : [[NOTCH, 0], ...whole.slice(1), [0, NOTCH], [NOTCH, NOTCH]],
    // A quarter of a round pin, which is what lies on this side of the line, as far inside its place as the faces are.
    [px, pz] = [at[0] + (right ? -GAP[0] : GAP[0]), at[2] + GAP[2]],
    round = Array.from({ length: PIN_IN + 1 }, (_, i) => {
      const t = (Math.PI / 2) * (i / PIN_IN) + (right ? Math.PI / 2 : 0);
      return [px + PIN * Math.cos(t), pz + PIN * Math.sin(t)];
    }),
    pin = new T.Shape([[px, pz], ...round].map(([x, z]) => new T.Vector2(x / STUD - p.w / 2, p.d / 2 - z / STUD))),
    high = p.h * UNIT - 0.1;
  return {
    body: Array.from({ length: p.h }, (_, i) =>
      prism(T, p, 'y', [(i % 2 === 1) === (gender === 'm') ? whole : cut], PLATE * i, PLATE * (i + 1)),
    ),
    pin: new T.ExtrudeGeometry(pin, { depth: high, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, 0.05, 0),
  };
}

// The plates that hold plastic somewhere in a cell, as bits. A row says it by the cell, or by the half cell in a list
// four times as long.
function plates(p, i, j) {
  if (!p.vol) return 2 ** p.h - 1;
  if (p.vol.length === p.w * p.d) return p.vol[j * p.w + i];
  const at = 2 * (2 * j * p.w + i),
    row = 2 * p.w;
  return p.vol[at] | p.vol[at + 1] | p.vol[at + row] | p.vol[at + row + 1];
}
// The studs on top of a part, each [X, Z, level]: half studs from its corner at x- and z-, and the plate it stands on.
// The ones in the middle of their cells come first, in the order geometry() goes.
export function studs(p) {
  const list = [];
  for (let i = 0; i < p.w; i++)
    for (let j = 0; j < p.d; j++) {
      const bits = plates(p, i, j);
      if (bits && (p.top ? p.top[j * p.w + i] : topStuds(p))) list.push([2 * i + 1, 2 * j + 1, 32 - Math.clz32(bits)]);
    }
  for (const [X, Z] of p.jump || []) list.push([X, Z, p.h]);
  return list;
}

// Any part there is: from its own mould if it has one, and as geometry() draws it if not.
export function mould(T, p) {
  const turns = p.joints && hinge(T, p),
    body = turns ? T.mergeGeometries(turns.body) : familyBody(T, p);
  if (!body) return geometry(T, p);
  const parts = [];
  const add = (g, shade = 1) => {
    g = g.index ? g.toNonIndexed() : g;
    const color = new Float32Array(g.attributes.position.count * 3).fill(shade);
    parts.push(g.setAttribute('color', new T.Float32BufferAttribute(color, 3)));
  };
  add(body);
  if (turns) add(turns.pin, 0.4);
  for (const [X, Z, level] of studs(p)) {
    const stand = (g, up) => g.translate((X - p.w) / 2, level * UNIT + up, (Z - p.d) / 2);
    if (X % 2 && Z % 2) add(stand(new T.CylinderGeometry(0.285, 0.295, 0.15, 12), 0.055));
    else {
      // One off the middle of a cell is open: the same stud with a bore, as dark inside as the recesses above.
      add(stand(new T.CylinderGeometry(0.285, 0.295, 0.15, 12, 1, true), 0.055));
      add(stand(new T.CircleGeometry(0.295, 12).rotateX(Math.PI / 2), -0.02));
      add(stand(new T.RingGeometry(0.19, 0.285, 12).rotateX(-Math.PI / 2), 0.13));
      add(stand(inward(new T.CylinderGeometry(0.19, 0.19, 0.13, 12, 1, true)), 0.065), 0.5);
      add(stand(new T.CircleGeometry(0.19, 12).rotateX(-Math.PI / 2), 0), 0.22);
    }
  }
  // The studs on the wall of a bracket are side studs like any other, halfway up the wall.
  if (p.bracket) {
    const [, y0, z0, , y1] = boxes(p)[1];
    for (let i = 0; i < p.w; i++)
      add(
        new T.CylinderGeometry(0.25, 0.25, 0.15, 20)
          .rotateX(Math.PI / 2)
          .translate(i + 0.5 - p.w / 2, (y0 + y1) / 2 / STUD, z0 / STUD - p.d / 2 - 0.075),
      );
  }
  const out = T.mergeGeometries(parts);
  parts.forEach((g) => g.dispose());
  return out;
}

// How a piece is turned in a picture of it: seen from above and in front, turned 45° so two side faces show, like the
// bricks on the plate.
export const PICTURED = [Math.PI * 0.21, -Math.PI / 4, 0];
const stands = new WeakMap();
// Where a piece goes that is `s` times its size and stands on a tile whose face is at `base`: what its middle is off by, how
// high it is put so that all of it is over the tile, and how high it ends.
export function standing(T, geometry, s, base) {
  if (!stands.has(geometry)) {
    const turn = new T.Euler(...PICTURED);
    geometry.computeBoundingSphere();
    const { x, y } = geometry.boundingSphere.center.clone().applyEuler(turn),
      place = geometry.attributes.position,
      at = new T.Vector3();
    let least = Infinity,
      most = -Infinity;
    for (let i = 0; i < place.count; i++) {
      const { z } = at.fromBufferAttribute(place, i).applyEuler(turn);
      least = Math.min(least, z);
      most = Math.max(most, z);
    }
    stands.set(geometry, { x, y, least, most });
  }
  const { x, y, least, most } = stands.get(geometry),
    z = base + 0.5 - least * s;
  return { x: x * s, y: y * s, z, top: z + most * s };
}
