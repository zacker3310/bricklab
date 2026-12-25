// What a part is made of, and what two pieces do to each other when a part is not a box: an arch has an opening, a corner
// brick a notch, a jumper its stud half a stud off. compile() turns a row of the parts table into shapes and placed() puts
// one into the world. Everything here is arithmetic on whole numbers, and the rows come in from outside, so the model can
// read this file and this file reads nothing.
//
// Lengths along x and z are in half studs where a name has a capital letter and in studs where it has not; heights are in
// plates. A column of plastic is a mask: bit 0 is the part's lowest plate, and thirty plates are the most it holds.
//
// What a row may say of a shape, all of it left out for a box:
//   vol    a mask for each cell, or for each half cell
//   top    for each cell: 0 smooth, 1 a stud on its highest plate, 2 a rail on its lowest plastic (a sill)
//   rail   for each cell: 1 a rail on its sill, where `top` has the stud above it to speak of
//   bot    for each cell or half cell, what is underneath: 0 blocked, 1 a socket, 2 hollow, 3 a groove for a rail
//   jump   open studs [X, Z] that stand elsewhere than in the middle of a cell
//   tubes  places [X, Z] between sockets that take a stud and that four sockets do not already make
//   mirror the part that is this one's mirror image
// A list goes along x first and then along z, and what it says of a cell it says of all the plastic in its four half
// cells. A stud stands free under a hollow where every half cell it reaches into is hollow.
const HEIGHT = 30,
  FACES = ['x-', 'x+', 'z-', 'z+'],
  TURN = { 'x+': 'z-', 'z-': 'x-', 'x-': 'z+', 'z+': 'x+' },
  OPPOSITE = { 'x+': 'x-', 'x-': 'x+', 'z+': 'z-', 'z-': 'z+' };
const lowest = (mask) => 31 - Math.clz32(mask & -mask),
  highest = (mask) => 32 - Math.clz32(mask);
// Where the plastic at the foot of a column ends: the sill of a window, the whole height of a brick.
const sill = (mask) => lowest(~mask & (mask << 1));
// Where [x, z] of a plan goes in r quarter turns. `w` and `d` are the farthest x and z in it: the size of the plan for a
// point, and one less than that for a cell.
const turned = (r, w, d, x, z) => (r === 0 ? [x, z] : r === 1 ? [z, w - x] : r === 2 ? [w - x, d - z] : [d - z, x]);
const inOrder = (p, q) => p[0] - q[0] || p[1] - q[1];

// ---- A row, read and checked. A mistake in the parts table stops the studio here, before a build can be saved with it.

function read(row, rows) {
  if (!row || typeof row !== 'object' || Array.isArray(row)) throw new Error(`Not a row of the parts table: ${row}`);
  if (typeof row.id !== 'string' || !row.id) throw new Error(`The part named ${row.name} has no id`);
  const { w, d, h } = row,
    wrong = (what) => {
      throw new Error(`Part ${row.id}: ${what}`);
    };
  for (const key of ['w', 'd', 'h'])
    if (!Number.isInteger(row[key]) || row[key] < 1) wrong(`${key} is ${row[key]}, not a whole number from 1 up`);
  if (h > HEIGHT) wrong(`h is ${h}, and a part is at most ${HEIGHT} plates high`);
  const cells = w * d,
    listed = (key) => (Array.isArray(row[key]) ? row[key] : wrong(`${key} is not a list`));
  // A list of whole numbers up to `most`, one for every cell or, where the row may, one for every half cell.
  const numbers = (key, most, halves) => {
    const list = listed(key),
      sizes = halves ? [cells, 4 * cells] : [cells];
    if (!sizes.includes(list.length)) wrong(`${key} has ${list.length} entries and needs ${sizes.join(' or ')}`);
    for (const value of Array.from(list))
      if (!Number.isInteger(value) || value < 0 || value > most) wrong(`${key} holds ${value}, not 0 to ${most}`);
    return list;
  };
  // The value for each half cell of a list by the cell or by the half cell.
  const spread = (list) =>
    list.length === cells
      ? Array.from({ length: 4 * cells }, (_, n) => list[Math.floor(n / (4 * w)) * w + ((n >> 1) % w)])
      : [...list];
  const at = (X, Z) => Z * 2 * w + X,
    around = (X, Z) => [at(X - 1, Z - 1), at(X, Z - 1), at(X - 1, Z), at(X, Z)],
    vol = row.vol === undefined ? Array(4 * cells).fill(2 ** h - 1) : spread(numbers('vol', 2 ** h - 1, true));
  if (!vol.some(Boolean)) wrong('there is no plastic in it');
  // Whether the four half cells round a point all hold plastic, and all have its top, its sill or its foot at one height.
  const level = (X, Z, height) =>
    around(X, Z).every((i, _, [first]) => vol[i] && height(vol[i]) === height(vol[first]));

  const smooth = row.tile || row.slope || row.dome,
    studs = [],
    top =
      row.top === undefined
        ? Array.from({ length: cells }, (_, n) =>
            !smooth && around(2 * (n % w) + 1, 2 * Math.floor(n / w) + 1).some((i) => vol[i]) ? 1 : 0,
          )
        : [...numbers('top', 2)],
    given = row.bot === undefined ? vol.map((mask) => mask & 1) : numbers('bot', 3, true),
    bot = spread(given).map((kind, i) => (given.length === cells && !vol[i] ? 0 : kind));
  // From here on a cell can have both: 1 a stud, 2 a rail, 3 a stud on its lintel and a rail on its sill.
  if (row.rail !== undefined) numbers('rail', 1).forEach((rail, n) => (top[n] |= 2 * rail));
  for (let n = 0; n < cells; n++) {
    const i = n % w,
      j = Math.floor(n / w),
      X = 2 * i + 1,
      Z = 2 * j + 1,
      cell = `cell (${i}, ${j})`,
      kinds = around(X, Z).map((k) => bot[k]);
    if (top[n] & 1 && !level(X, Z, highest)) wrong(`the stud of ${cell} has no level top under all of it`);
    if (top[n] & 2 && !level(X, Z, sill)) wrong(`the rail of ${cell} has no level sill under all of it`);
    if (top[n] === 3 && sill(vol[at(X, Z)]) === highest(vol[at(X, Z)]))
      wrong(`the stud and the rail of ${cell} are in one place`);
    if (top[n] & 1) studs.push([X, Z]);
    for (const [kind, name] of [
      [1, 'socket'],
      [3, 'groove'],
    ])
      if (kinds.includes(kind) && !(kinds.every((k) => k === kind) && level(X, Z, lowest)))
        wrong(`the ${name} of ${cell} does not fill the cell at one height`);
    if (given.length === cells ? given[n] && kinds.every((k) => !k) : around(X, Z).some((k) => bot[k] && !vol[k]))
      wrong(`there is an underside and no plastic in ${cell}`);
  }

  // Points inside the part, in half studs from its corner.
  const points = (key) =>
    row[key] === undefined
      ? []
      : Array.from(listed(key), (point) => {
          const [X, Z] = Array.isArray(point) && point.length === 2 ? point : [];
          if (!Number.isInteger(X) || !Number.isInteger(Z)) wrong(`${key} holds ${JSON.stringify(point)}, not a point`);
          if (X < 1 || Z < 1 || X >= 2 * w || Z >= 2 * d) wrong(`${key} [${point}] is not inside the part`);
          return [X, Z];
        });
  const jump = points('jump');
  for (const [X, Z] of jump) {
    if (!level(X, Z, highest)) wrong(`jump [${X},${Z}] has no level top under all of it`);
    const near = studs.find(([P, Q]) => Math.abs(P - X) + Math.abs(Q - Z) < 2);
    if (near) wrong(`jump [${X},${Z}] stands in the stud at [${near}]`);
    const [i, j] = [X >> 1, Z >> 1];
    if (X & Z & 1 && top[j * w + i] & 2 && sill(vol[at(X, Z)]) === highest(vol[at(X, Z)]))
      wrong(`jump [${X},${Z}] and the rail of cell (${i}, ${j}) are in one place`);
    studs.push([X, Z]);
  }
  const tubes = points('tubes');
  for (const [X, Z] of tubes) {
    if (X & Z & 1) wrong(`tubes [${X},${Z}] is the middle of a cell, where a socket goes`);
    if (!around(X, Z).every((i) => vol[i] & 1)) wrong(`tubes [${X},${Z}] is not under plastic that starts at plate 0`);
  }

  const wall = (face) =>
    vol.every((mask, i) => {
      const X = i % (2 * w),
        Z = Math.floor(i / (2 * w)),
        there = { 'x-': X === 0, 'x+': X === 2 * w - 1, 'z-': Z === 0, 'z+': Z === 2 * d - 1 };
      return !there[face] || mask === 2 ** h - 1;
    });
  const faces = (key) => {
    const list = row[key] === undefined ? [] : [...listed(key)];
    list.forEach((face, i) => {
      if (!FACES.includes(face)) wrong(`${key} names ${face}, which is no side of a part`);
      if (list.indexOf(face) !== i) wrong(`${key} names ${face} twice`);
      if (!wall(face)) wrong(`${key} are on ${face}, which is not a whole wall`);
    });
    return list;
  };
  const sideStuds = faces('sideStuds'),
    sideHoles = faces('sideHoles'),
    twice = sideStuds.find((face) => sideHoles.includes(face));
  if (twice) wrong(`${twice} has side studs and side holes`);

  if (row.mirror !== undefined) {
    if (typeof row.mirror !== 'string') wrong(`mirror is ${row.mirror}, not the id of a part`);
    const twin = rows && Array.from(rows).find((other) => other.id === row.mirror);
    if (rows && !twin) wrong(`its mirror image ${row.mirror} is not a part`);
    if (twin && (twin.w !== w || twin.d !== d || twin.h !== h)) wrong(`its mirror image ${twin.id} has another size`);
    if (twin && twin.mirror !== row.id) wrong(`its mirror image ${twin.id} does not name it back`);
  }
  // A full part fills its box. A plain one has a socket under every cell besides, and a stud on every cell or on none.
  const full = vol.every((mask) => mask === 2 ** h - 1),
    plain = full && !jump.length && top.every((kind) => kind === (smooth ? 0 : 1)) && bot.every((kind) => kind === 1);
  return { w, d, h, vol, bot, top, jump, tubes, sideStuds, sideHoles, full, plain };
}

// ---- The four turns of a part

// The stretches of plastic in a column, each from its first plate to one past its last. Columns alike share one list.
const RUNS = new Map();
function runs(mask) {
  if (!RUNS.has(mask)) {
    const list = [];
    for (let y = 0; y < HEIGHT; y++) {
      if (!((mask >> y) & 1)) continue;
      const start = y;
      while ((mask >> y) & 1) y++;
      list.push(Object.freeze([start, y]));
    }
    RUNS.set(mask, Object.freeze(list));
  }
  return RUNS.get(mask);
}

// One turn of a part. Lists by the half cell run along x and then along z; points are [X, Z, plate] from the part's
// corner, along z first and then along x, as the studio has always listed studs.
function shape(p, r) {
  const [w, d] = r % 2 ? [p.d, p.w] : [p.w, p.d],
    [W, D] = [2 * w, 2 * d],
    vol = [],
    bot = [],
    top = [];
  p.vol.forEach((mask, n) => {
    const [X, Z] = turned(r, 2 * p.w - 1, 2 * p.d - 1, n % (2 * p.w), Math.floor(n / (2 * p.w)));
    vol[Z * W + X] = mask;
    bot[Z * W + X] = p.bot[n];
  });
  p.top.forEach((kind, n) => {
    const [x, z] = turned(r, p.w - 1, p.d - 1, n % p.w, Math.floor(n / p.w));
    top[z * w + x] = kind;
  });
  const starts = vol.map((mask) => mask & ~(mask << 1)),
    ends = vol.map((mask) => (mask << 1) & ~mask),
    lo = vol.map(lowest),
    hi = vol.map(highest),
    studs = [],
    sockets = [],
    rails = [],
    grooves = [];
  for (let X = 1; X < W; X += 2)
    for (let Z = 1; Z < D; Z += 2) {
      const i = Z * W + X,
        kind = top[(Z >> 1) * w + (X >> 1)];
      if (kind & 1) studs.push([X, Z, hi[i]]);
      if (kind & 2) rails.push([X, Z, sill(vol[i])]);
      if (bot[i] === 1) sockets.push([X, Z, lo[i]]);
      if (bot[i] === 3) grooves.push([X, Z, lo[i]]);
    }
  const solid = studs.length,
    points = (list) => list.map(([X, Z]) => turned(r, 2 * p.w, 2 * p.d, X, Z)).sort(inOrder);
  for (const [X, Z] of points(p.jump)) studs.push([X, Z, hi[Z * W + X]]);

  // From here on by the point: a mask for every half-stud point of the part, its edges with it, of plates where a stud
  // that stands there rises into something. `takes`: a socket or a tube has it. `pinned`: a pin has it, if it is open.
  // `jams`: it meets an underside that has no room for it. `grooved`: not for studs but for rails, where a groove is.
  const at = (X, Z) => Z * (W + 1) + X,
    masks = () => Array((W + 1) * (D + 1)).fill(0),
    [takes, pinned, jams, grooved, tube] = [masks(), masks(), masks(), masks(), masks()],
    tubes = [],
    pins = [];
  for (const [X, Z, y] of sockets) takes[at(X, Z)] = 1 << y;
  for (const [X, Z, y] of grooves) grooved[at(X, Z)] = 1 << y;
  // A tube stands where four sockets meet, and where the row lists one.
  for (let X = 2; X < W; X += 2)
    for (let Z = 2; Z < D; Z += 2)
      tube[at(X, Z)] =
        takes[at(X - 1, Z - 1)] & takes[at(X + 1, Z - 1)] & takes[at(X - 1, Z + 1)] & takes[at(X + 1, Z + 1)];
  for (const [X, Z] of p.tubes) tube[at(...turned(r, 2 * p.w, 2 * p.d, X, Z))] = 1;
  // A pin stands between two sockets of a row one stud wide: where on neither side of the two there are sockets beside
  // both, and so no tube. A part whose row lists tubes has those to hold a stud, and no pins.
  const socket = (X, Z) => (X < 0 || Z < 0 || X > W || Z > D ? 0 : takes[at(X, Z)]),
    beside = (X, Z, i, j) => socket(X - i, Z - j) & socket(X + i, Z + j),
    between = (X, Z, i, j) =>
      beside(X, Z, i, j) & ~(beside(X - 2 * j, Z - 2 * i, i, j) | beside(X + 2 * j, Z + 2 * i, i, j));
  for (let X = 1; X < W; X++)
    for (let Z = 1; Z < D; Z++) {
      if (!p.tubes.length) pinned[at(X, Z)] = between(X, Z, 1, 0) | between(X, Z, 0, 1);
      if (tube[at(X, Z)] & 1) tubes.push([X, Z, 0]);
      if (pinned[at(X, Z)]) pins.push([X, Z, lowest(pinned[at(X, Z)])]);
    }
  for (const [X, Z] of tubes) takes[at(X, Z)] = 1;
  // A stud is wide enough to reach into all four half cells round its point.
  for (let X = 0; X <= W; X++)
    for (let Z = 0; Z <= D; Z++) {
      for (let x = Math.max(X - 1, 0); x < Math.min(X + 1, W); x++)
        for (let z = Math.max(Z - 1, 0); z < Math.min(Z + 1, D); z++) {
          const i = z * W + x,
            room = bot[i] === 2 ? vol[i] & -vol[i] : 0;
          jams[at(X, Z)] |= starts[i] & ~room;
        }
      jams[at(X, Z)] &= ~takes[at(X, Z)];
    }

  const side = (face) => {
    for (let i = 0; i < r; i++) face = TURN[face];
    return face;
  };
  const out = {
    w,
    d,
    h: p.h,
    full: p.full,
    plain: p.plain,
    vol,
    starts,
    ends,
    lo,
    hi,
    runs: vol.map(runs),
    top,
    bot,
    studs,
    solid,
    rails,
    sockets,
    tubes,
    pins,
    grooves,
    takes,
    pinned,
    jams,
    grooved,
    sideStuds: p.sideStuds.map(side),
    sideHoles: p.sideHoles.map(side),
    // The plate has a stud under the middle of every cell: whether one meets an underside it cannot go into, and
    // whether one is held in a socket.
    blockedBase: top.some((_, n) => jams[at(2 * (n % w) + 1, 2 * Math.floor(n / w) + 1)] & 1),
    footing: sockets.some(([, , y]) => y === 0),
  };
  for (const list of Object.values(out)) if (Array.isArray(list)) list.forEach(Object.freeze);
  Object.values(out).forEach(Object.freeze);
  return Object.freeze(out);
}
// The four shapes of a row, one for each quarter turn. With all the rows beside it the row's mirror image is looked up.
export function compile(row, rows) {
  const p = read(row, rows);
  return Object.freeze([0, 1, 2, 3].map((r) => shape(p, r)));
}

// A shape in the world, with its corner at a stud or `hx` and `hz` half studs on from it: the box of whole cells the piece
// touches, and its exact box in half studs.
export function standing(s, x, y, z, hx = 0, hz = 0) {
  return {
    w: s.w,
    d: s.d,
    h: s.h,
    x,
    z,
    y,
    x2: x + s.w + hx,
    z2: z + s.d + hz,
    y2: y + s.h,
    X: 2 * x + hx,
    Z: 2 * z + hz,
    X2: 2 * (x + s.w) + hx,
    Z2: 2 * (z + s.d) + hz,
    s,
  };
}
// The same for a brick that may say it stands half a stud off. Only 10, half a stud in twentieths, moves a piece off the
// whole studs; anything else in dx or dz is left in the file and means nothing.
export const placed = (b, s) => standing(s, b.x, b.y, b.z, b.dx === 10 ? 1 : 0, b.dz === 10 ? 1 : 0);

// ---- Two pieces

// Two columns of plates, the second `up` plates higher than the first: the plates both have, counted from the higher foot.
const both = (mask, other, up) => (up >= 0 ? (mask >>> up) & other : mask & (other >>> -up));
// Whether two pieces are over one another anywhere, seen from above.
const over = (a, o) => a.X < o.X2 && o.X < a.X2 && a.Z < o.Z2 && o.Z < a.Z2;
// Whether `mine`, a list of masks of a, and `theirs`, one of o, have a plate at one height in any half cell of both.
function common(a, o, mine, theirs) {
  const X = Math.max(a.X, o.X),
    X2 = Math.min(a.X2, o.X2),
    Z2 = Math.min(a.Z2, o.Z2);
  for (let Z = Math.max(a.Z, o.Z); Z < Z2; Z++) {
    const i = (Z - a.Z) * 2 * a.w - a.X,
      j = (Z - o.Z) * 2 * o.w - o.X;
    for (let x = X; x < X2; x++) if (both(mine[i + x], theirs[j + x], o.y - a.y)) return true;
  }
  return false;
}
// Whether some plastic of one is where some plastic of the other is. Heights are asked first, here and below: pieces that
// are over one another are what a build is made of, and most of them are courses apart.
export function overlap(a, o) {
  return a.y < o.y2 && o.y < a.y2 && over(a, o) && ((a.s.full && o.s.full) || common(a, o, a.s.vol, o.s.vol));
}
// Which stands on which: 1 when plastic of a stands right on plastic of o, 2 when o stands on a, 3 when both do, as a
// brick in a window can, and 0 when neither does.
export function touch(a, o) {
  if (a.y > o.y2 || o.y > a.y2 || !over(a, o)) return 0;
  if (a.s.full && o.s.full) return a.y === o.y2 ? 1 : o.y === a.y2 ? 2 : 0;
  return (common(a, o, a.s.starts, o.s.ends) ? 1 : 0) + (common(a, o, a.s.ends, o.s.starts) ? 2 : 0);
}

// Two plain pieces a whole number of studs apart are two boxes of today, and every stud of one that is under the other
// is in a socket.
const boxes = (a, o) => a.s.plain && o.s.plain && !(((a.X ^ o.X) | (a.Z ^ o.Z)) & 1);
// Whether a stud of `low` can come up anywhere in the box of `up`.
const reach = (low, up) => up.y <= low.y2 && low.y < up.y2 && over(low, up);
// Whether a stud or a rail of `low` at [X, Z, plate] comes up in `up` at a point and a plate that a list of up's masks has.
function reaches(masks, up, low, p) {
  const X = low.X - up.X + p[0],
    Z = low.Z - up.Z + p[1],
    y = low.y - up.y + p[2];
  if (X < 0 || Z < 0 || X > 2 * up.w || Z > 2 * up.d || y < 0 || y >= HEIGHT) return 0;
  return (masks[Z * (2 * up.w + 1) + X] >> y) & 1;
}
// What becomes of stud n of `low` in `up`: a socket has it ('stud', the join of today), or a 'tube', or a 'pin', which
// can only hold an open one; it is in the 'way' of an underside that has no room for it; or it meets nothing.
function studIn(up, low, n) {
  const p = low.s.studs[n];
  if (reaches(up.s.takes, up, low, p)) return (low.X - up.X + p[0]) & (low.Z - up.Z + p[1]) & 1 ? 'stud' : 'tube';
  if (n >= low.s.solid && reaches(up.s.pinned, up, low, p)) return 'pin';
  return reaches(up.s.jams, up, low, p) ? 'way' : null;
}
// How many studs of `low` are held in `up`, and how many cells of a rail in a groove.
export function grips(low, up) {
  if (!reach(low, up)) return 0;
  if (boxes(low, up)) {
    if (!low.s.solid || low.y2 !== up.y) return 0;
    const wide = Math.min(low.X2, up.X2) - Math.max(low.X, up.X);
    return (wide * (Math.min(low.Z2, up.Z2) - Math.max(low.Z, up.Z))) / 4;
  }
  const { studs, rails } = low.s;
  let count = 0;
  for (let n = 0; n < studs.length; n++) {
    const met = studIn(up, low, n);
    if (met && met !== 'way') count++;
  }
  for (let n = 0; n < rails.length; n++) count += reaches(up.s.grooved, up, low, rails[n]);
  return count;
}
// Whether a stud of `low` is in the way of `up`. Between two boxes of today none ever is.
export function studClash(low, up) {
  if (boxes(low, up) || !reach(low, up)) return false;
  for (let n = 0; n < low.s.studs.length; n++) if (studIn(up, low, n) === 'way') return true;
  return false;
}

// The face of piece a that is flush with piece o over some shared height, or null.
export function facing(a, o) {
  if (a.y >= o.y2 || o.y >= a.y2) return null;
  const xs = a.X < o.X2 && o.X < a.X2,
    zs = a.Z < o.Z2 && o.Z < a.Z2;
  if (zs && a.X2 === o.X) return 'x+';
  if (zs && o.X2 === a.X) return 'x-';
  if (xs && a.Z2 === o.Z) return 'z+';
  if (xs && o.Z2 === a.Z) return 'z-';
  return null;
}
// Whether plastic of o stands right in front of a face of a, level with any of it. A face with side studs is a whole
// wall, so all of a's height counts, and the studs are a stud apart, so all of its length does.
function abuts(a, o, face) {
  const X = face === 'x+' ? a.X2 : face === 'x-' ? a.X - 1 : Math.max(a.X, o.X),
    X2 = face[0] === 'x' ? X + 1 : Math.min(a.X2, o.X2),
    Z = face === 'z+' ? a.Z2 : face === 'z-' ? a.Z - 1 : Math.max(a.Z, o.Z),
    Z2 = face[0] === 'z' ? Z + 1 : Math.min(a.Z2, o.Z2),
    y = Math.max(a.y, o.y) - o.y,
    y2 = Math.min(a.y2, o.y2) - o.y;
  if (y >= y2 || X >= X2 || Z >= Z2 || X < o.X || X2 > o.X2 || Z < o.Z || Z2 > o.Z2) return false;
  if (o.s.full) return true;
  for (let z = Z; z < Z2; z++)
    for (let x = X; x < X2; x++) if ((o.s.vol[(z - o.Z) * 2 * o.w + x - o.X] >> y) & ((1 << (y2 - y)) - 1)) return true;
  return false;
}
// What the side studs of a meet in o: 0 for nothing, 1 where holes take them, 2 where anything else is in front of them.
// Holes take them when the two bricks are level, equally high and in step along the wall.
function pressed(a, o) {
  let met = 0;
  for (let i = 0; i < a.s.sideStuds.length; i++) {
    const face = a.s.sideStuds[i];
    if (!abuts(a, o, face)) continue;
    const step = face[0] === 'x' ? a.Z ^ o.Z : a.X ^ o.X,
      holes = a.y === o.y && a.h === o.h && !(step & 1) && o.s.sideHoles.includes(OPPOSITE[face]);
    met |= holes && facing(a, o) === face ? 1 : 2;
  }
  return met;
}
// 'grip' when the side studs between two pieces are in holes, 'clash' when one presses on anything else, null when none
// is involved. Of two pieces in one place there is nothing to say.
export function side(a, o) {
  if (a.y >= o.y2 || o.y >= a.y2 || a.X > o.X2 || o.X > a.X2 || a.Z > o.Z2 || o.Z > a.Z2) return null;
  if ((!a.s.sideStuds.length && !o.s.sideStuds.length) || overlap(a, o)) return null;
  const met = pressed(a, o) | pressed(o, a);
  return met & 2 ? 'clash' : met ? 'grip' : null;
}

// How many plates a may fall before some of it lands on o, or Infinity when none of o is beneath any of it.
export function fall(a, o) {
  let room = Infinity;
  if (!over(a, o)) return room;
  if (a.s.full && o.s.full) return a.y >= o.y2 ? a.y - o.y2 : room;
  for (let Z = Math.max(a.Z, o.Z); Z < Math.min(a.Z2, o.Z2); Z++)
    for (let X = Math.max(a.X, o.X); X < Math.min(a.X2, o.X2); X++) {
      const mine = a.s.runs[(Z - a.Z) * 2 * a.w + X - a.X],
        theirs = o.s.runs[(Z - o.Z) * 2 * o.w + X - o.X];
      for (let i = 0; i < mine.length; i++)
        for (let j = 0; j < theirs.length; j++) {
          const gap = a.y + mine[i][0] - o.y - theirs[j][1];
          if (gap >= 0 && gap < room) room = gap;
        }
    }
  return room;
}
// What the build plate makes of a piece, a stud under the middle of every cell: null when the piece is not down on it,
// 'grip' when it stands there and is held, and 'clash' when it has no business there: half a stud off, over a stud it has
// no room for, or without a socket at its foot. A piece that is down on the plate has nowhere left to fall either way.
export function ground(a) {
  if (a.y !== 0) return null;
  return (a.X | a.Z) & 1 || a.s.blockedBase || !a.s.footing ? 'clash' : 'grip';
}

// Where `up` rests on `low`, as [x, y, z] in studs and plates: for every cell of the one that lies on a cell of the
// other, the middle of what the two cells share. Pieces a whole number of studs apart share whole cells.
function rests(up, low) {
  const at = [],
    [w, d] = [up.X ^ low.X, up.Z ^ low.Z].map((apart) => (apart & 1 ? 1 : 2));
  for (let X = Math.max(up.X, low.X); X < Math.min(up.X2, low.X2); X += w)
    for (let Z = Math.max(up.Z, low.Z); Z < Math.min(up.Z2, low.Z2); Z += d) {
      let met = 0;
      for (let x = X; x < X + w; x++)
        for (let z = Z; z < Z + d; z++)
          met |= both(
            up.s.starts[(z - up.Z) * 2 * up.w + x - up.X],
            low.s.ends[(z - low.Z) * 2 * low.w + x - low.X],
            low.y - up.y,
          );
      for (let y = Math.max(up.y, low.y); met; y++, met >>= 1)
        if (met & 1) at.push([(X + w / 2) / 2, y, (Z + d / 2) / 2]);
    }
  return at;
}
// How o joins a in one direction, 'below', 'above' or at the 'side', one entry for each kind of join with its places.
// `rest` is only weight, and is there only where nothing grips in that direction.
export function joins(a, o, dir) {
  const edge = (type, at) => ({ type, count: at.length, at, dir });
  if (dir === 'side') {
    if (side(a, o) !== 'grip') return [];
    const face = facing(a, o),
      y = a.y + a.h / 2,
      at = [];
    if (face[0] === 'x')
      for (let Z = Math.max(a.Z, o.Z) + 1; Z < Math.min(a.Z2, o.Z2); Z += 2)
        at.push([(face === 'x+' ? a.X2 : a.X) / 2, y, Z / 2]);
    else
      for (let X = Math.max(a.X, o.X) + 1; X < Math.min(a.X2, o.X2); X += 2)
        at.push([X / 2, y, (face === 'z+' ? a.Z2 : a.Z) / 2]);
    return [edge('side', at)];
  }
  const [low, up] = dir === 'below' ? [o, a] : [a, o],
    held = { stud: [], tube: [], pin: [], rail: [] },
    place = ([X, Z, y]) => [(low.X + X) / 2, low.y + y, (low.Z + Z) / 2];
  if (!reach(low, up)) return [];
  if (boxes(low, up)) {
    // Every cell the two share, at the height where they meet.
    if (low.y2 !== up.y) return [];
    const at = [];
    for (let X = Math.max(low.X, up.X) + 1; X < Math.min(low.X2, up.X2); X += 2)
      for (let Z = Math.max(low.Z, up.Z) + 1; Z < Math.min(low.Z2, up.Z2); Z += 2) at.push([X / 2, up.y, Z / 2]);
    return [edge(low.s.solid ? 'stud' : 'rest', at)];
  }
  low.s.studs.forEach((p, n) => held[studIn(up, low, n)]?.push(place(p)));
  for (const p of low.s.rails) if (reaches(up.s.grooved, up, low, p)) held.rail.push(place(p));
  const out = Object.entries(held)
    .filter(([, at]) => at.length)
    .map(([type, at]) => edge(type, at));
  if (out.length) return out;
  const at = rests(up, low);
  return at.length ? [edge('rest', at)] : [];
}
