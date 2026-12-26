// Generates the Concorde marquee build (dist/builds/concorde.bricklab): `node tools/concorde.mjs`.
// A stud is a metre of the aeroplane, so it is 62 long and 25 across and takes the 64 plate from edge to edge. It flies
// toward +x and is mirrored about the middle of the cells at z = 0. It has no airline, no mark and no maker's name.
// Heights are in plates: wheels 0, engines 5 to 9, wing 9 to 12, body 9 to 17, fin to 32.
import { writeFileSync } from 'node:fs';
import { bounds } from '../dist/src/model.js';
const SNOW = '#f6f7f8',
  INK = '#29333d',
  STONE = '#8c9ba6';
// Sizes to lay a course with, largest first.
const PLATES = ['66', '44', '26', '24', '23', '22', '16', '14', '13', '12', '11'],
  TILES = ['24', '22', '14', '12', '11'];
// The leading edge from the nose backward: the first x of each part and how many studs it goes out. In front it hugs the
// body, in the middle it sweeps out, and near the tip it turns to run along the flight again.
const EDGE = [
    [10, 'wr24', 1],
    [6, 'wr24', 1],
    [2, 'wr24', 1],
    [-1, 'wr23', 1],
    [-4, 'wr23', 1],
    [-7, 'wc33', 2],
    [-10, 'wc33', 2],
    [-13, 'wr23', 1],
    [-17, 'wr24', 1],
  ],
  // The first x of the wing, of the body and of its smooth roof, and the x the body ends before.
  WING = -21,
  BODY = -21,
  ROOF = -13,
  NOSE = 23;
// Half a stud toward +z, which puts two studs on the centre line of a body three wide.
const MIDDLE = { dz: 10 },
  CLEAR = { finish: 'transparent' };

const cells = (x0, x1, z0, z1) => {
  const out = [];
  for (let x = x0; x < x1; x++) for (let z = z0; z < z1; z++) out.push([x, z]);
  return out;
};
const beside = ([x, z]) => [
  [x - 1, z],
  [x + 1, z],
  [x, z - 1],
  [x, z + 1],
];
// A piece as it is on the other side of the centre line: wedges change hands, and a cut corner looks the other way.
function mirrored({ id, ...b }) {
  const z = 1 - b.z - bounds(b).d;
  if (b.part.startsWith('wr')) return { ...b, z, part: b.part.replace('wr', 'wl'), r: (b.r + 2) % 4 };
  if (b.part.startsWith('wc')) return { ...b, z, r: [1, 0, 3, 2][b.r] };
  if (b.part.startsWith('pn')) return { ...b, z, r: 2 - b.r };
  return { ...b, z };
}

export function concorde() {
  const bricks = [];
  const put = (b) => bricks.push({ id: `concorde-${String(bricks.length + 1).padStart(3, '0')}`, ...b });
  const add = (part, x, y, z, color, r = 0, more = {}) => put({ part, x, y, z, r, color, ...more });
  // Builds the side at +z and puts the same on the other.
  const both = (build) => {
    const from = bricks.length;
    build();
    bricks.slice(from).forEach((b) => put(mirrored(b)));
  };
  // The pieces whose studs or sockets a course at height y would meet, by the cell.
  const meets = (y) => {
    const out = new Map();
    for (const b of bricks) {
      const { s, y2 } = bounds(b),
        joints = y2 === y ? s.studs.filter((p) => p[2] === s.h) : b.y === y + 1 ? s.sockets.filter((p) => !p[2]) : [];
      for (const [X, Z] of joints) {
        const cell = `${b.x + (X >> 1)},${b.z + (Z >> 1)}`;
        out.set(cell, [...(out.get(cell) ?? []), b.id]);
      }
    }
    return out;
  };
  // Lays one course over cells. At each cell in turn it takes the piece that covers most, that ties most pieces above and
  // below together, and that leaves no single cell behind. `along` is the axis a long side prefers. The course starts at
  // the tail, or `aft` at the nose, and at the side of -z, or `inward` at the wing tip.
  const lay = (list, y, prefix, sizes, color, along, { inward = false, aft = false } = {}) => {
    const left = new Set(list.map(String)),
      met = meets(y);
    for (const [x, z] of [...list].sort(
      (a, b) => (aft ? b[0] - a[0] : a[0] - b[0]) || (inward ? b[1] - a[1] : a[1] - b[1]),
    )) {
      if (!left.has(`${x},${z}`)) continue;
      let best = null;
      for (const size of sizes)
        for (const r of along === 'z' ? [1, 0] : [0, 1]) {
          const [w, d] = r ? size : [size[1], size[0]],
            x0 = aft ? x - w + 1 : x,
            z0 = inward ? z - d + 1 : z,
            spots = cells(x0, x0 + +w, z0, z0 + +d),
            here = new Set(spots.map(String));
          if (![...here].every((c) => left.has(c))) continue;
          const open = (c) => left.has(String(c)) && !here.has(String(c)),
            alone = new Set(
              spots
                .flatMap(beside)
                .filter((c) => open(c) && !beside(c).some(open))
                .map(String),
            ),
            ties = new Set([...here].flatMap((c) => met.get(c) ?? [])),
            score = spots.length + 4 * Math.min(ties.size, 3) - 12 * alone.size;
          if (!best || score > best.score) best = { score, here, part: prefix + size, x: x0, z: z0, r };
        }
      best.here.forEach((c) => left.delete(c));
      add(best.part, best.x, y, best.z, color, best.part[1] === best.part[2] ? 0 : best.r);
    }
  };
  // One row of pieces a stud wide along the body, by their lengths.
  const row = (prefix, x, y, z, color, lengths) => {
    for (const long of lengths) {
      add(`${prefix}1${long}`, x, y, z, color);
      x += long;
    }
  };

  // ---- Landing gear: one wheel under the nose, and four on each side ahead of the engines
  const leg = (x, z) => {
    add('b12', x, 4, z, STONE);
    add('p12', x, 7, z, STONE);
    add('p12', x, 8, z, SNOW);
  };
  add('n12o', 14, 0, 0, INK);
  add('p12', 14, 3, 0, STONE);
  leg(14, 0);
  both(() => {
    for (const z of [3, 5]) add('n12o', -4, 0, z, INK);
    add('p23', -4, 3, 3, INK, 1);
    leg(-4, 4);
  });

  // ---- Wing: a course of plates, a course with the wedges along its edge, and the same edge again round a smooth skin
  // `half` has the whole cells of the wing to one side at each x. Those that the edge cuts are not in it.
  const half = new Map(),
    wedges = [];
  let out = 2;
  for (const [x, part, more] of EDGE) {
    wedges.push([part, x, out - 1]);
    const cut = part === 'wc33';
    for (let i = 0; i < (cut ? 3 : +part[3]); i++) half.set(x + i, cut ? out + 2 - i : out);
    out += more;
  }
  for (let x = WING; x < EDGE.at(-1)[0]; x++) half.set(x, out);
  const plan = [...half].flatMap(([x, to]) => cells(x, x + 1, 1 - to, to)),
    edged = new Set();
  for (const y of [10, 11])
    both(() => {
      for (const [part, x, z] of wedges) {
        // The foremost has its studs under the body, whose bricks begin at 11.
        if (y === 11 && z === 1) continue;
        add(part, x, y, z, SNOW, part === 'wc33' ? 0 : 2);
        const a = bounds(bricks.at(-1));
        for (const [i, j] of cells(a.x, a.x2, a.z, a.z2)) edged.add(`${i},${j}`).add(`${i},${-j}`);
      }
    });
  const inner = plan.filter((c) => !edged.has(String(c))),
    wing = plan.filter(([, z]) => z > 1);
  both(() => {
    lay(
      wing.filter(([x]) => x < WING + 2),
      9,
      'p',
      PLATES,
      SNOW,
      'z',
      { inward: true },
    );
    lay(
      wing.filter(([x]) => x >= WING + 2),
      9,
      'p',
      PLATES,
      SNOW,
      'x',
      { inward: true, aft: true },
    );
  });
  lay(cells(WING, 20, -1, 2), 9, 'p', PLATES, SNOW, 'x', { aft: true });
  // This one ties the wings to the body, and then runs out along them.
  lay([...inner.filter(([, z]) => Math.abs(z) < 4), ...cells(14, NOSE, -1, 2)], 10, 'p', PLATES, SNOW, 'z');
  both(() =>
    lay(
      inner.filter(([, z]) => z > 3),
      10,
      'p',
      PLATES,
      SNOW,
      'x',
      { inward: true },
    ),
  );
  both(() => {
    const skin = inner.filter(([, z]) => z > 1);
    lay(
      skin.filter(([x]) => x > WING + 1),
      11,
      't',
      TILES,
      SNOW,
      'x',
      { inward: true },
    );
    lay(
      skin.filter(([x]) => x <= WING + 1),
      11,
      't',
      TILES,
      STONE,
      'z',
    );
  });

  // ---- Four engines in two pairs: open intakes with thin walls, and round nozzles behind the wing
  both(() => {
    for (const z of [4, 6]) {
      add('pn14', -11, 6, z, STONE);
      add('pn14', -11, 6, z + 1, STONE, 2);
      add('b22', -13, 6, z, INK);
      add('b24', -17, 6, z, STONE);
      add('b23', -20, 6, z, STONE);
      add('p26', -13, 5, z, STONE);
      add('p26', -19, 5, z, STONE);
      add('p12', -20, 5, z, STONE, 1);
      add('r22', -22, 6, z, INK);
    }
  });

  // ---- Body: brick courses, the windows, and a jumper course for the crown, which is half a stud in from each side
  row('p', -20, 8, 0, SNOW, [6, 6, 6, 6, 6, 4]);
  row('p', 16, 8, 0, SNOW, [4, 3]);
  for (const z of [-1, 1]) row('b', BODY, 11, z, SNOW, [6, 8, 8, 8, 8, 6]);
  row('b', BODY, 11, 0, SNOW, [8, 8, 8, 8, 8, 4]);
  row('p', BODY, 14, 0, INK, [4, 6, 6, 6, 6, 6, 6, 4]);
  for (const z of [-1, 1])
    for (let x = BODY; x < NOSE; x += 2) {
      const window = x > ROOF && (x - BODY) % 4;
      add('p12', x, 14, z, window ? INK : SNOW, 0, window ? CLEAR : {});
    }
  for (let x = ROOF; x < NOSE; x += 2) {
    const left = (x - ROOF) % 4;
    add('j22', x, 15, left ? 0 : -1, SNOW);
    add('t12', x, 15, left ? -1 : 1, SNOW);
  }
  for (let x = ROOF - 1; x < NOSE - 4; x += 4) add('t24', x, 16, -1, SNOW, 0, { dx: 10, dz: 10 });

  // ---- Nose: three wide below the windscreen, then two, then one, and lower with each
  add('p23', 20, 9, -1, SNOW, 1);
  add('p23', 22, 9, -1, SNOW);
  add('p13', 22, 9, 1, SNOW);
  for (const x of [23, 24]) add('j12', x, 10, -1, SNOW, 1);
  add('t12', 23, 10, 1, SNOW);
  add('p26', 23, 11, -1, SNOW, 0, MIDDLE);
  add('p23', 23, 12, -1, SNOW, 0, MIDDLE);
  add('p23', 23, 13, -1, INK, 0, MIDDLE);
  add('s23', 23, 14, -1, INK, 1, { ...CLEAR, ...MIDDLE });
  add('s23', 26, 12, -1, SNOW, 1, MIDDLE);
  add('p14', 24, 8, 0, SNOW);
  add('p16', 25, 9, 0, SNOW);
  add('t14', 25, 10, 0, SNOW);
  add('s13', 29, 10, 0, SNOW, 1);

  // ---- Tail: the belly sweeps up and the top runs out to a point
  for (const z of [-1, 0, 1]) {
    add('i13', -24, 9, z, SNOW, 3);
    add('b13', -24, 12, z, SNOW);
    if (z) add('i12', -26, 12, z, SNOW, 3);
    else add('i13', -27, 12, z, SNOW, 3);
    if (z) row('t', -26, 15, z, SNOW, [1, 2, 4, 4, 2]);
    else row('p', -30, 15, z, SNOW, [3, 6, 6]);
  }
  add('t12', -15, 15, 0, SNOW);
  add('s12', -30, 16, 0, SNOW, 3);

  // ---- Fin: a stud thick, its leading edge steeper with each course
  [
    [[8, 3], 's13'],
    [[4, 4], 's13'],
    [[6], 's12'],
    [[4], 's12'],
    [[2], 's12'],
  ].forEach(([lengths, edge], i) => {
    const y = 16 + 3 * i;
    row('b', -28, y, 0, SNOW, lengths);
    add(edge, -28 + lengths.reduce((a, b) => a + b), y, 0, SNOW, 1);
  });
  add('t12', -28, 31, 0, SNOW);
  return { format: 'bricklab', version: 5, name: 'Concorde', bricks, plate: 64 };
}
if (process.argv[1] === new URL(import.meta.url).pathname) {
  const out = new URL('../dist/builds/concorde.bricklab', import.meta.url);
  writeFileSync(out, JSON.stringify(concorde()) + '\n');
  console.log(`${concorde().bricks.length} pieces`);
}
