// Part A of the identity test: two pieces, in every pair of shapes, at every placement where they meet.
//
// A shape is an existing part at one of its four turns, 216 in all. One piece of a pair stands in the middle and the
// other is put at every place around it where the two boxes intersect or touch. At each place both sides are asked
// what the piece in the middle makes of the other: whether it fits beside it and the reason if not, whether their side
// studs grip or clash, what it touches, what holds it, what is near it, and the edges of the graph between the two.
// Every ordered pair is taken, so each piece of a pair has its turn in the middle.
//
// A build for every place is most of the cost, so the copies of the other shape share builds. The places are dealt
// into as many builds as the copy has cells and plates, so that in each one the copies stand shoulder to shoulder and
// none overlaps another. What the piece in the middle touches in such a build is what it touches of each copy by
// itself, because a contact is a matter between two pieces. That is not taken on trust: see the full run below.
//
// Shapes that meet others alike are a class: the same size as turned, the same top (studs or smooth), the same sides
// carrying studs and the same sides carrying holes, which is everything the oracle's rules read of a part. The 216
// shapes fall into 93 classes, and the first shape of each in the frozen list stands for it.
//
// `npm test` asks every pair of those 93 whether they fit, at every place. The other questions it asks of the pairs
// where one of the two is a probe, or both carry side studs or holes, with each of the two in the middle in turn. A pair
// that is asked only whether it fits has one of them there and not the other, and where two boxes overlap or face each
// other is asked once for each pair of sizes. The probes are the small
// shapes of every kind (one stud across, or the 1 x 2 slope, the smallest smooth high shape): moved over every place
// around a shape, a probe reads it cell by cell and plate by plate.
//
// The full run (BRICKLAB_FULL=1, which CI runs) asks everything of all 46,656 ordered pairs, and goes one step past
// touching in every direction, where a rule that reaches too far would show. It also proves what the short run leans
// on. The classes are sound: the oracle says of every pair what it says of the pair of their representatives. And the
// shared builds lose nothing: for every pair of representatives the build of exactly two pieces is made at every
// place, and on each side it says what the shared build said.
import { EXISTING, HEX } from './frozen.js';
import { Findings } from './compare.js';

// The piece in the middle stands with its corner here, which leaves room on the plate for the largest part on every
// side and beneath.
const AT = { x: -4, y: 8, z: -4 },
  NAMES = Array.from({ length: 8000 }, (_, i) => `c${i}`);

// Every existing part at every turn, with what decides how it meets another piece.
export function shapes({ model }) {
  return EXISTING.flatMap((part) =>
    [0, 1, 2, 3].map((r) => {
      const b = { part, r, x: 0, y: 0, z: 0 },
        { w, d, h } = model.dims(b),
        faces = model.sideFaces(b),
        top = model.studded(b) ? 'studs on top' : 'smooth top',
        on = (set) => [...set].sort().join(' ') || 'none';
      return {
        part,
        r,
        w,
        d,
        h,
        sided: faces.studs.size + faces.holes.size > 0,
        probe: (w === 1 && d === 1) || part === 's12',
        kind: `${w} x ${d} x ${h}, ${top}, side studs ${on(faces.studs)}, side holes ${on(faces.holes)}`,
      };
    }),
  );
}
// The shapes sorted into classes, each a list with its representative first.
export function classes(list) {
  const kinds = new Map();
  for (const shape of list) {
    if (!kinds.has(shape.kind)) kinds.set(shape.kind, []);
    kinds.get(shape.kind).push(shape);
  }
  return [...kinds.values()];
}
const name = (shape) => `${shape.part} turned ${shape.r}`;
const piece = (shape, id, dx, dy, dz) =>
  Object.freeze({ id, part: shape.part, x: AT.x + dx, y: AT.y + dy, z: AT.z + dz, r: shape.r, color: HEX[0] });

// The pieces of one pair: `a` in the middle and a copy of the other shape at every place out to `margin` steps past
// touching. `meets` says of each copy whether its box intersects or touches a's. `shared` are the builds the copies
// share, and `build` says which one each copy is in: the one its steps name by what is left when they are divided by
// the size of the copy.
function layout(A, B, margin) {
  const a = piece(A, 'a', 0, 0, 0),
    copies = [],
    meets = [],
    build = [],
    shared = Array.from({ length: B.w * B.h * B.d }, () => [a]),
    x0 = -B.w - margin,
    y0 = -B.h - margin,
    z0 = -B.d - margin;
  for (let dx = x0; dx <= A.w + margin; dx++)
    for (let dy = y0; dy <= A.h + margin; dy++)
      for (let dz = z0; dz <= A.d + margin; dz++) {
        const b = piece(B, NAMES[copies.length], dx, dy, dz),
          at = ((dx - x0) % B.w) + B.w * (((dy - y0) % B.h) + B.h * ((dz - z0) % B.d));
        copies.push(b);
        meets.push(dx >= -B.w && dx <= A.w && dy >= -B.h && dy <= A.h && dz >= -B.d && dz <= A.d);
        build.push(at);
        shared[at].push(b);
      }
  return { a, copies, meets, build, shared };
}

// Whether the piece in the middle fits beside each copy, taken one at a time, and if not the reason.
function fitting(fitter, { a, copies }) {
  const one = [null];
  return copies.map((b) => {
    one[0] = b;
    return fitter.fits(a, null, one);
  });
}
// Everything a side says of the piece in the middle: against each copy by itself, and in each of the shared builds.
function around(lib, fitter, L, sizes) {
  const { side, facing, overlap, bounds, columns, contacts, holders, neighbours } = lib.model,
    { edgesOf } = lib.connect,
    a = bounds(L.a),
    boxes = L.copies.map(bounds);
  return {
    fits: fitting(fitter, L),
    boxes: sizes && boxes.map((b) => [overlap(a, b), facing(a, b)]),
    side: L.copies.map((b) => side(L.a, b)),
    shared: L.shared.map((build) => {
      const index = columns(build);
      return {
        contacts: contacts(L.a, index),
        holders: holders(L.a, index),
        neighbours: neighbours(L.a, index),
        edges: edgesOf(L.a, index),
      };
    }),
  };
}
// What the shared builds say about each copy in turn, with nothing in it that is the copy itself. So the answers for
// two pairs of different parts compare, and so does the answer of a build of two.
function each(said, { copies, build }) {
  const sets = said.shared.map((t) => ({ ...t, holders: new Set(t.holders), neighbours: new Set(t.neighbours) }));
  return copies.map((b, i) => {
    const t = sets[build[i]];
    return {
      fits: said.fits[i],
      side: said.side[i],
      below: t.contacts.below.has(b),
      above: t.contacts.above.has(b),
      beside: t.contacts.beside.has(b),
      holds: t.holders.has(b),
      near: t.neighbours.has(b),
      edges: t.edges.filter((e) => e.id === b.id),
    };
  });
}
// The whole of what a side says of the build that holds the two pieces and nothing else.
function alone(lib, fitter, a, b) {
  const index = lib.model.columns([a, b]);
  return {
    fits: fitter.fits(a, null, [b]),
    side: lib.model.side(a, b),
    contacts: lib.model.contacts(a, index),
    holders: lib.model.holders(a, index),
    neighbours: lib.model.neighbours(a, index),
    edges: lib.connect.edgesOf(a, index),
  };
}
// That answer in the form `each` gives, to hold against what a shared build said of the same two pieces.
const about = (said, b) => ({
  fits: said.fits,
  side: said.side,
  below: said.contacts.below.has(b),
  above: said.contacts.above.has(b),
  beside: said.contacts.beside.has(b),
  holds: said.holders.includes(b),
  near: said.neighbours.includes(b),
  edges: said.edges,
});

// Compares the two sides over the pairs of the shapes that `among` keeps (all of them when it is left out). Returns
// what it found and how much it looked at.
export function pairs(oracle, live, { full = false, among = () => true } = {}) {
  const all = shapes(oracle),
    kinds = classes(all.filter(among)),
    groups = full ? kinds : kinds.map((members) => [members[0]]),
    fitters = [new oracle.model.Model(), new live.model.Model()],
    findings = new Findings(),
    measured = new Set(),
    count = { shapes: all.length, classes: classes(all).length, pairs: 0, asked: 0, places: 0, shared: 0, two: 0 };
  // The place of an answer about one copy is that copy's number, by itself or after the name of the question.
  const pieces = (A, B, L, found) => {
    const [question, i = question] = found.path,
      other = question !== 'shared' && L.copies[i];
    return (
      `  A. ${name(A)} in the middle, ${name(B)} around it. The piece in the middle is ${JSON.stringify(L.a)}` +
      (other ? ` and the other is ${JSON.stringify(other)}` : '')
    );
  };
  for (const KA of groups)
    for (const KB of groups) {
      // What the oracle says of the pair of representatives, which it has to say of every pair of the two classes.
      let first = null;
      for (const A of KA)
        for (const B of KB) {
          if (findings.enough) return { findings, count };
          const every = full || A.probe || B.probe || (A.sided && B.sided);
          count.pairs++;
          if (!every && kinds.indexOf(KA) > kinds.indexOf(KB)) continue;
          const L = layout(A, B, full ? 1 : 0);
          count.places += L.copies.length;
          if (!every) {
            findings.check((found) => pieces(A, B, L, found), fitting(fitters[0], L), fitting(fitters[1], L));
            continue;
          }
          const size = `${A.w} ${A.d} ${A.h} ${B.w} ${B.d} ${B.h}`,
            sizes = full || !measured.has(size),
            want = around(oracle, fitters[0], L, sizes),
            got = around(live, fitters[1], L, sizes);
          measured.add(size);
          count.asked++;
          count.shared += L.shared.length;
          findings.check((found) => pieces(A, B, L, found), want, got);
          if (!full) continue;
          const wantEach = each(want, L);
          if (!first) first = wantEach;
          else {
            const like = `${name(KA[0])} with ${name(KB[0])}`;
            findings.check(
              () => `  A. the classes: the oracle answers ${name(A)} with ${name(B)} and ${like} differently`,
              first,
              wantEach,
              [like, 'this pair'],
            );
          }
          if (A !== KA[0] || B !== KB[0]) continue;
          const gotEach = each(got, L);
          L.copies.forEach((b, i) => {
            if (!L.meets[i]) return;
            const two = `a build of ${JSON.stringify(L.a)} and ${JSON.stringify(b)}`,
              w = alone(oracle, fitters[0], L.a, b),
              g = alone(live, fitters[1], L.a, b),
              columns = ['a build of two', 'a shared build'];
            count.two++;
            findings.check(`  A. ${two}`, w, g);
            findings.check(
              `  A. the oracle, of ${two} and of the same two in a shared build`,
              about(w, b),
              wantEach[i],
              columns,
            );
            findings.check(
              `  A. the live side, of ${two} and of the same two in a shared build`,
              about(g, b),
              gotEach[i],
              columns,
            );
          });
        }
    }
  return { findings, count };
}
