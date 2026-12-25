// The builds the performance harness measures (e2e/perf): `scene(n, seed)` is a small town of exactly n pieces.
//
// A tower of ten coloured courses stands in the middle of the plate, with tiles and four lamp posts around its foot and
// a gatehouse in front. Buildings then go up around them lot by lot, nearest the tower first: a plate foundation, brick
// courses with bands of plates, and a roof that is either tiled flat or sloped all round. Everything is laid course on
// course, so every piece rests on the one below and any number of pieces from the start is a build that stands. A
// smaller scene is therefore the start of a larger one.
//
// What the harness relies on, and tests/perf-scene.test.js proves:
// - up to PLATE_PIECES pieces stand on the studio's own 32 x 32 plate. A larger town goes on past it to the left, the
//   right and the back, up to FIELD studs across, and needs a studio with a plate that large (e2e/perf/serve.mjs);
// - the rows nearest the camera (z >= APRON_Z) stay empty, so there is always open plate to place a piece on;
// - the tower is TOWER_PIECES linked pieces and its dome is the highest piece in the scene, with nothing else as high
//   as its middle, so a click on the dome always lands on it. The tower can be lifted LIFT plates and the dome slid
//   REACH studs along x without touching anything.
//
// The generator keeps its own copy of the catalog and never reads the studio's, so a scene stays byte for byte the same
// while the studio changes. Print one with `node tools/perf-scene.mjs 2000 > scene.bricklab`.

export const APRON_Z = 8;
export const TOWER_PIECES = 100;
// How far the harness drags: the tower LIFT plates straight up, the dome REACH studs along x.
export const LIFT = 12;
export const REACH = 12;
// The town stays below the top of the tower's turret, 37 plates up. The dome above it stands clear of everything, and
// is still low enough for the opening view to show it under the studio's top bar and its messages.
const CEILING = 36;
const MIN = 200;
export const PLATE_PIECES = 2000;
export const FIELD = 128;
const MAX = 10000;

const COLOR = {
  sunflower: '#f4c747',
  coral: '#ef6454',
  ocean: '#2895a6',
  azure: '#397bd6',
  leaf: '#65a45b',
  cream: '#eee7d3',
  snow: '#f6f7f8',
  ink: '#29333d',
  stone: '#8c9ba6',
  cocoa: '#85593f',
  lilac: '#ac83d0',
  rose: '#ed9db5',
};
const COLORS = Object.values(COLOR);

// Every part with its group and its size at r = 0: w studs along x, d along z, h plates. Rectangular families are
// named depth then width, as in dist/src/model.js.
const family = (prefix, group, h, sizes) => sizes.map(([d, w]) => [`${prefix}${d}${w}`, { group, w, d, h }]);
const one = (id, group, w, d, h) => [id, { group, w, d, h }];
export const CATALOG = new Map([
  ...family('b', 'Bricks', 3, [
    [1, 1],
    [1, 2],
    [1, 3],
    [1, 4],
    [1, 6],
    [1, 8],
    [2, 2],
    [2, 3],
    [2, 4],
    [2, 6],
  ]),
  ...family('p', 'Plates', 1, [
    [1, 1],
    [1, 2],
    [1, 3],
    [1, 4],
    [1, 6],
    [2, 2],
    [2, 3],
    [2, 4],
    [2, 6],
    [4, 4],
    [6, 6],
  ]),
  ...family('t', 'Tiles', 1, [
    [1, 1],
    [1, 2],
    [1, 4],
    [2, 2],
    [2, 4],
  ]),
  one('tr22', 'Tiles', 2, 2, 1),
  one('s12', 'Slopes', 1, 2, 3),
  one('s13', 'Slopes', 1, 3, 3),
  one('s22', 'Slopes', 2, 2, 3),
  one('s23', 'Slopes', 2, 3, 3),
  one('s24', 'Slopes', 4, 2, 3),
  one('r11', 'Round', 1, 1, 3),
  one('r22', 'Round', 2, 2, 3),
  one('rp11', 'Round', 1, 1, 1),
  one('rp22', 'Round', 2, 2, 1),
  one('c11', 'Round', 1, 1, 3),
  one('d22', 'Round', 2, 2, 3),
  one('n11o', 'Studs', 1, 1, 3),
  one('n11a', 'Studs', 1, 1, 3),
  one('n12o', 'Studs', 2, 1, 3),
  one('n14o', 'Studs', 4, 1, 3),
  one('n22a', 'Studs', 2, 2, 3),
  one('h11o', 'Holes', 1, 1, 3),
  one('h11a', 'Holes', 1, 1, 3),
  one('h12o', 'Holes', 2, 1, 3),
  one('h14o', 'Holes', 4, 1, 3),
  one('h22a', 'Holes', 2, 2, 3),
  one('l11r', 'Links', 1, 1, 3),
  one('l11g', 'Links', 1, 1, 3),
  one('l12e', 'Links', 2, 1, 3),
  one('l12s', 'Links', 2, 1, 3),
  one('l14s', 'Links', 4, 1, 3),
  one('l22g', 'Links', 2, 2, 3),
]);

// A piece's size as it lies: a quarter turn swaps width and depth.
export function size(brick) {
  const p = CATALOG.get(brick.part);
  return brick.r % 2 ? { w: p.d, d: p.w, h: p.h } : { w: p.w, d: p.d, h: p.h };
}

// Corners of the open spots in the clear rows, each with room for a 2 x 4 brick lying along x.
export function spots() {
  const out = [];
  for (let z = APRON_Z; z + 2 <= 16; z += 2) for (let x = -16; x + 4 <= 16; x += 4) out.push({ x, z });
  return out;
}

// The highest piece of a build. In a scene that is the tower's dome.
export function summit(bricks) {
  const top = (b) => b.y + size(b).h;
  return bricks.reduce((best, b) => (top(b) > top(best) ? b : best));
}

// What a course is laid from, largest first, each with how often it is picked. When the pick does not fit the space
// that is left, the largest part that does goes in its place.
const BRICKS = [
  ['b26', 1],
  ['b24', 5],
  ['b18', 1],
  ['b23', 2],
  ['b16', 2],
  ['b22', 5],
  ['r22', 1],
  ['b14', 4],
  ['b13', 3],
  ['b12', 7],
  ['b11', 2],
  ['r11', 1],
];
const PLATES = [
  ['p66', 1],
  ['p44', 1],
  ['p26', 2],
  ['p24', 4],
  ['p23', 2],
  ['p16', 2],
  ['p22', 5],
  ['rp22', 1],
  ['p14', 3],
  ['p13', 2],
  ['p12', 5],
  ['p11', 2],
  ['rp11', 1],
];
// A flat roof: tiles, with a dome, a chimney (a round brick under a cone) or a round plate here and there.
const TILES = [
  ['t24', 2],
  ['t22', 4],
  ['tr22', 2],
  ['d22', 1],
  ['rp22', 1],
  ['t14', 3],
  ['t12', 5],
  ['t11', 2],
  ['r11', 1],
  ['rp11', 1],
];
// Slopes by how deep the eave is, as width along the eave to part.
const SLOPES = {
  2: [
    [4, 's24'],
    [2, 's22'],
    [1, 's12'],
  ],
  3: [
    [2, 's23'],
    [1, 's13'],
  ],
};

// Pieces with side studs only go in as sets in which every stud sits in a hole of the same set, so no stud ever faces
// a neighbour and nothing the studio calls a side clash can happen. Each entry is part, x, z, r from the set's corner.
const SETS = {
  studs2: [
    ['h12o', 0, 0, 0],
    ['n12o', 0, 1, 0],
    ['h12o', 0, 2, 0],
  ],
  studs2x2: [
    ['h12o', 0, 0, 0],
    ['n12o', 0, 1, 0],
    ['h12o', 0, 2, 0],
    ['n12o', 0, 3, 0],
    ['h12o', 0, 4, 0],
  ],
  studs4: [
    ['h14o', 0, 0, 0],
    ['n14o', 0, 1, 0],
    ['h14o', 0, 2, 0],
  ],
  studs1: [
    ['h11o', 0, 0, 0],
    ['n11o', 1, 0, 0],
    ['h11o', 2, 0, 0],
  ],
  studs1x2: [
    ['h11o', 0, 0, 0],
    ['n11o', 1, 0, 0],
    ['h11o', 2, 0, 0],
    ['n11o', 3, 0, 0],
    ['h11o', 4, 0, 0],
  ],
  cross1: [
    ['h11a', 1, 0, 0],
    ['h11a', 0, 1, 0],
    ['n11a', 1, 1, 0],
    ['h11a', 2, 1, 0],
    ['h11a', 1, 2, 0],
  ],
  cross2: [
    ['h12o', 1, 0, 0],
    ['h12o', 0, 1, 1],
    ['n22a', 1, 1, 0],
    ['h12o', 3, 1, 1],
    ['h12o', 1, 3, 0],
  ],
  ends: [
    ['h11o', 0, 0, 0],
    ['l12e', 1, 0, 0],
    ['l12e', 3, 0, 0],
  ],
  sides2: [
    ['h12o', 0, 0, 0],
    ['l12s', 0, 1, 0],
    ['l12s', 0, 2, 0],
  ],
  sides4: [
    ['h14o', 0, 0, 0],
    ['l14s', 0, 1, 0],
    ['l14s', 0, 2, 0],
  ],
  row: [
    ['h11o', 0, 0, 0],
    ['l11r', 1, 0, 0],
    ['l11r', 2, 0, 0],
    ['l11r', 3, 0, 0],
  ],
  grid1: [
    ['h11a', 1, 0, 0],
    ['h11a', 0, 1, 0],
    ['l11g', 1, 1, 0],
  ],
  grid2: [
    ['h22a', 2, 0, 0],
    ['h22a', 0, 2, 0],
    ['l22g', 2, 2, 0],
  ],
};
// Sets with plain side studs are tried twice as often as sets of links: they hold fewer of the parts they are named
// for.
const STUD_SETS = [SETS.studs2, SETS.studs2x2, SETS.studs4, SETS.studs1, SETS.studs1x2, SETS.cross1, SETS.cross2];
const ANY_SET = [...Object.values(SETS), ...STUD_SETS];
// How often a free spot in a brick course starts one of those sets, when there is room for it.
const SET_CHANCE = 0.18;

// Mulberry32: the same whole-number arithmetic on every machine.
function random(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The cells of a square ring from lo to hi, walked once around from its low corner.
function ring(lo, hi) {
  const out = [];
  for (let x = lo; x <= hi; x++) out.push([x, lo]);
  for (let z = lo + 1; z <= hi; z++) out.push([hi, z]);
  for (let x = hi - 1; x >= lo; x--) out.push([x, hi]);
  for (let z = hi - 1; z > lo; z--) out.push([lo, z]);
  return out;
}

const FULL = Symbol('the scene has all its pieces');

function generate(n, seed) {
  const rnd = random(seed);
  const int = (below) => Math.floor(rnd() * below);
  const pick = (table) => {
    let at = rnd() * table.reduce((sum, [, weight]) => sum + weight, 0);
    for (const [id, weight] of table) if ((at -= weight) < 0) return id;
    return table[table.length - 1][0];
  };
  const bricks = [];
  const add = (part, x, y, z, color, r = 0) => {
    bricks.push({ id: `perf-${String(bricks.length + 1).padStart(4, '0')}`, part, x, y, z, r, color });
    if (bricks.length === n) throw FULL;
  };

  // One 1 x n piece per run of cells along a ring; a run that goes along z lies turned.
  const course = (prefix, cells, start, runs, y, color) => {
    let i = start;
    for (const length of runs) {
      const run = Array.from({ length }, (_, k) => cells[(i + k) % cells.length]);
      const x = Math.min(...run.map((c) => c[0]));
      const z = Math.min(...run.map((c) => c[1]));
      add(`${prefix}1${length}`, x, y, z, color, run.every((c) => c[1] === z) ? 0 : 1);
      i += length;
    }
  };

  // The tower: 6 x 6 and hollow. Two storeys of five courses, each course its own colour and the fifth with a round
  // column at every corner, a band of plates over each storey, then a deck with corner posts, a turret and a dome.
  const tower = () => {
    const wall = ring(-3, 2);
    // Four ways round the ring that end their bricks at the corners, so no brick has to bend.
    const bonds = [
      [0, [2, 3, 2, 3, 2, 3, 2, 3]],
      [1, [4, 6, 4, 6]],
      [0, [3, 2, 3, 2, 3, 2, 3, 2]],
      [1, [4, 2, 4, 4, 2, 4]],
    ];
    let y = 0;
    let colour = 0;
    const storey = () => {
      for (const [start, runs] of bonds) {
        course('b', wall, start, runs, y, COLORS[colour++]);
        y += 3;
      }
      for (let corner = 0; corner < wall.length; corner += 5) {
        add('r11', wall[corner][0], y, wall[corner][1], COLORS[colour]);
        course('b', wall, corner + 1, [4], y, COLORS[colour]);
      }
      colour++;
      y += 3;
    };
    add('p66', -3, y++, -3, COLOR.stone);
    storey();
    course('p', wall, 1, [4, 6, 4, 6], y++, COLOR.snow);
    storey();
    course('p', wall, 1, Array(10).fill(2), y++, COLOR.snow);
    add('p66', -3, y++, -3, COLOR.ink);
    for (const [x, z] of [
      [-3, -3],
      [2, -3],
      [2, 2],
      [-3, 2],
    ]) {
      add('r11', x, y, z, COLOR.lilac);
      add('rp11', x, y + 3, z, COLOR.lilac);
    }
    course('b', ring(-2, 1), 0, Array(6).fill(2), y, COLOR.rose);
    add('p44', -2, y + 3, -2, COLOR.rose);
    add('d22', -1, y + 4, -1, COLOR.sunflower);
  };

  // A ring of tiles on the plate around the tower's foot, with a lamp post at each corner.
  const plinth = () => {
    const cells = ring(-4, 3);
    for (let corner = 0; corner < cells.length; corner += 7) {
      const [x, z] = cells[corner];
      add('r11', x, 0, z, COLOR.ink);
      add('c11', x, 3, z, COLOR.sunflower);
      course('t', cells, corner + 1, [4, 2], 0, COLOR.snow);
    }
  };

  // Fills a rectangle of cells at one height from a table of parts. `sets` are laid first, at given corners.
  const layer = (lot, y, table, color, { accent = color, chance = 0, sets = [] } = {}) => {
    const wide = lot.x1 - lot.x0;
    const deep = lot.z1 - lot.z0;
    const used = new Uint8Array(wide * deep);
    const free = (x, z, w, d) => {
      if (x < lot.x0 || z < lot.z0 || x + w > lot.x1 || z + d > lot.z1) return false;
      for (let i = x; i < x + w; i++) {
        for (let j = z; j < z + d; j++) if (used[(j - lot.z0) * wide + i - lot.x0]) return false;
      }
      return true;
    };
    const take = (x, z, w, d) => {
      for (let i = x; i < x + w; i++) for (let j = z; j < z + d; j++) used[(j - lot.z0) * wide + i - lot.x0] = 1;
    };
    const set = (pieces, x, z) => {
      const placed = pieces.map(([part, dx, dz, r]) => ({ part, x: x + dx, z: z + dz, r, ...size({ part, r }) }));
      if (!placed.every((p) => free(p.x, p.z, p.w, p.d))) return;
      for (const p of placed) {
        take(p.x, p.z, p.w, p.d);
        add(p.part, p.x, y, p.z, accent, p.r);
      }
    };
    // The part picked, lying either way, or failing that the largest part in the table that fits here.
    const fit = (x, z) => {
      const turn = int(2);
      for (const id of [pick(table), ...table.map(([part]) => part)]) {
        const p = CATALOG.get(id);
        if (y + p.h > CEILING) continue;
        for (const r of p.w === p.d ? [0] : [turn, 1 - turn]) {
          const s = size({ part: id, r });
          if (free(x, z, s.w, s.d)) return { id, r, ...s };
        }
      }
      return null;
    };
    for (const [pieces, x, z] of sets) set(pieces, x, z);
    for (let z = lot.z0; z < lot.z1; z++) {
      for (let x = lot.x0; x < lot.x1; x++) {
        if (!free(x, z, 1, 1)) continue;
        if (rnd() < chance) set(ANY_SET[int(ANY_SET.length)], x, z);
        if (!free(x, z, 1, 1)) continue;
        const p = fit(x, z);
        if (!p) continue;
        take(x, z, p.w, p.d);
        add(p.id, x, y, z, rnd() < 0.1 ? accent : color, p.r);
        if (table === TILES && p.id === 'r11' && y + 6 <= CEILING) add('c11', x, y + 3, z, accent);
      }
    }
  };

  // Slopes along one edge of a roof, their low side facing out: r is 0 for +z, 1 for +x, 2 for -z and 3 for -x.
  const eaves = (x, z, length, depth, r, y, color) => {
    for (let done = 0; done < length;) {
      const [width, part] = SLOPES[depth].filter(([w]) => w <= length - done)[int(2)] || SLOPES[depth].at(-1);
      add(part, r % 2 ? x : x + done, y, r % 2 ? z + done : z, color, r);
      done += width;
    }
  };

  // A plate foundation, brick courses with a band of plates every few, then a roof: flat and tiled, or slopes all
  // round with a raised, tiled middle where the lot is wide enough to have one.
  const building = (lot, { sets = [], sloped = rnd() < 0.55 } = {}) => {
    const wide = lot.x1 - lot.x0;
    const deep = lot.z1 - lot.z0;
    const [ground, wall, trim, tiles] = [0, 0, 0, 0].map(() => COLORS[int(COLORS.length)]);
    const eave = Math.min(wide, deep) >= 6 && rnd() < 0.4 ? 3 : 2;
    const middle = { x0: lot.x0 + eave, x1: lot.x1 - eave, z0: lot.z0 + eave, z1: lot.z1 - eave };
    const raised = sloped && middle.x1 > middle.x0 && middle.z1 > middle.z0;
    const roofing = raised ? 4 : sloped ? 3 : 1;
    const band = 1 + int(3);
    let y = 0;
    layer(lot, y, PLATES, ground);
    y += 1;
    for (let courses = 0; y + 3 + roofing <= lot.height; courses++) {
      layer(lot, y, BRICKS, wall, { accent: trim, chance: SET_CHANCE, sets: sets[courses] });
      y += 3;
      if (courses % band === band - 1 && y + 4 + roofing <= lot.height) {
        layer(lot, y, PLATES, trim);
        y += 1;
      }
    }
    if (!sloped) {
      layer(lot, y, TILES, tiles, { accent: trim });
      return;
    }
    eaves(lot.x0, lot.z0, wide, eave, 2, y, tiles);
    eaves(lot.x0, lot.z1 - eave, wide, eave, 0, y, tiles);
    if (deep > 2 * eave) {
      eaves(lot.x0, lot.z0 + eave, deep - 2 * eave, eave, 3, y, tiles);
      eaves(lot.x1 - eave, lot.z0 + eave, deep - 2 * eave, eave, 1, y, tiles);
    }
    if (raised) {
      layer(middle, y, BRICKS, wall);
      layer(middle, y + 3, TILES, tiles, { accent: trim });
    }
  };

  // Cuts the ground around the tower into lots 4 to 8 studs a side.
  const lots = [];
  const divide = (lot) => {
    const alongX = lot.x1 - lot.x0 >= lot.z1 - lot.z0;
    const length = alongX ? lot.x1 - lot.x0 : lot.z1 - lot.z0;
    if (length < 8 || (length === 8 && rnd() < 0.5)) {
      lots.push(lot);
      return;
    }
    const cut = 4 + int(length - 7);
    divide(alongX ? { ...lot, x1: lot.x0 + cut } : { ...lot, z1: lot.z0 + cut });
    divide(alongX ? { ...lot, x0: lot.x0 + cut } : { ...lot, z0: lot.z0 + cut });
  };

  try {
    tower();
    plinth();
    // The gatehouse is given a sloped roof and sets of each kind, so even the smallest scene holds parts from every
    // group.
    const gatehouse = { x0: -4, x1: 4, z0: 4, z1: APRON_Z, height: 14 };
    building(gatehouse, {
      sloped: true,
      sets: [
        [
          [SETS.studs2, -4, 4],
          [SETS.sides2, 2, 4],
          [SETS.studs1x2, -2, 7],
        ],
        [
          [SETS.studs4, -2, 4],
          [SETS.row, -4, 7],
        ],
      ],
    });
    for (const ground of [
      { x0: -16, x1: 16, z0: -16, z1: -4 },
      { x0: -16, x1: -4, z0: -4, z1: 4 },
      { x0: 4, x1: 16, z0: -4, z1: 4 },
      { x0: -16, x1: -4, z0: 4, z1: APRON_Z },
      { x0: 4, x1: 16, z0: 4, z1: APRON_Z },
    ]) {
      divide(ground);
    }
    // Lots are built nearest the tower first. Buildings rise toward the corner of the plate farthest from the opening
    // view, like seats in a theatre, so that view sees the whole town.
    const far = (lot) => Math.max(Math.abs(lot.x0 + lot.x1), Math.abs(lot.z0 + lot.z1)) / 2;
    const back = (lot) => 32 - (lot.x0 + lot.x1 + lot.z0 + lot.z1) / 2;
    const build = () => {
      lots.sort((a, b) => far(a) - far(b) || a.x0 - b.x0 || a.z0 - b.z0);
      for (const lot of lots.splice(0)) {
        building({ ...lot, height: Math.max(8, Math.min(CEILING, 14 + Math.round(back(lot) * 0.4) + int(6))) });
      }
    };
    build();
    // Past the plate it goes on in half rings of eight studs, open to the front.
    for (let edge = 16; edge < FIELD / 2; edge += 8) {
      const out = edge + 8;
      divide({ x0: -out, x1: -edge, z0: -out, z1: APRON_Z });
      divide({ x0: edge, x1: out, z0: -out, z1: APRON_Z });
      divide({ x0: -edge, x1: edge, z0: -out, z1: -edge });
      build();
    }
  } catch (stop) {
    if (stop !== FULL) throw stop;
    return bricks;
  }
  throw new RangeError(`Seed ${seed} makes a town of ${bricks.length} pieces, short of ${n}`);
}

export function scene(n, seed = 1) {
  if (!Number.isInteger(n) || n < MIN || n > MAX) {
    throw new RangeError(`A scene has ${MIN} to ${MAX} pieces, not ${n}`);
  }
  return { format: 'bricklab', version: 1, name: `Performance scene, ${n} pieces`, bricks: generate(n, seed) };
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  process.stdout.write(
    JSON.stringify(scene(Number(process.argv[2] || PLATE_PIECES), Number(process.argv[3] || 1))) + '\n',
  );
}
