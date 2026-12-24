// Generates the Concorde marquee build (dist/builds/concorde.bricklab): `node tools/concorde.mjs`.
// The plate is 32 studs, so the aeroplane is 31 long, 15 across, on a stand. It flies toward +x and is mirrored about z=0.
// Heights are in plates: engines 13, wing 16 to 18, cabin 17 to 21, fin to 32.
import { writeFileSync } from 'node:fs';
const SNOW = '#f6f7f8',
  INK = '#29333d',
  STONE = '#8c9ba6',
  AZURE = '#397bd6';
const PLATES = [
    [6, 6],
    [4, 4],
    [2, 6],
    [2, 4],
    [2, 3],
    [2, 2],
    [1, 6],
    [1, 4],
    [1, 3],
    [1, 2],
    [1, 1],
  ],
  TILES = [
    [2, 4],
    [2, 2],
    [1, 4],
    [1, 2],
    [1, 1],
  ];
// Half the wing's width at each station from the trailing edge forward: an ogee delta, broad behind and slender in front.
const WING = [7, 7, 7, 7, 6, 6, 5, 5, 4, 4, 4, 4, 3, 3, 3, 3, 2, 2, 2, 2],
  WING_BACK = -13;
export function concorde() {
  const bricks = [];
  let n = 0;
  const add = (part, x, y, z, color, r = 0) =>
    bricks.push({ id: `concorde-${String(++n).padStart(3, '0')}`, part, x, y, z, r, color });
  // Fills a set of cells with the largest pieces that fit. `along` is the axis a piece's long side prefers.
  const fill = (list, y, prefix, sizes, color, along) => {
    const left = new Set(list.map(String)),
      has = (x, z) => left.has(`${x},${z}`);
    for (const [x, z] of [...list].sort((a, b) => a[0] - b[0] || a[1] - b[1])) {
      if (!has(x, z)) continue;
      for (const [short, long] of sizes) {
        const turns = short === long ? [0] : along === 'z' ? [1, 0] : [0, 1],
          r = turns.find((r) => {
            const w = r ? short : long,
              d = r ? long : short;
            for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) if (!has(x + i, z + j)) return false;
            return true;
          });
        if (r === undefined) continue;
        const w = r ? short : long,
          d = r ? long : short;
        for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) left.delete(`${x + i},${z + j}`);
        add(`${prefix}${short}${long}`, x, y, z, color, r);
        break;
      }
    }
  };
  // Fills the +z side, then mirrors it onto the -z side.
  const fillBoth = (list, y, prefix, sizes, color, along) => {
    const from = bricks.length;
    fill(list, y, prefix, sizes, color, along);
    for (const b of bricks.slice(from)) {
      const span = b.r ? +b.part.slice(-1) : +b.part.slice(-2, -1);
      add(b.part, b.x, y, -(b.z + span - 1), color, b.r);
    }
  };
  const wing = [];
  WING.forEach((half, i) => {
    for (let z = -half; z <= half; z++) wing.push([WING_BACK + i, z]);
  });
  const outer = wing.filter(([, z]) => z >= 2);
  // Display stand: a dark base and two blades under the fuselage.
  const base = [];
  for (let x = -6; x < 6; x++) for (let z = -3; z <= 3; z++) base.push([x, z]);
  fill(base, 0, 'p', PLATES, INK, 'x');
  add('p66', -3, 1, -2, INK);
  fill(
    base.filter(([x, z]) => !(x >= -3 && x < 3 && z >= -2)),
    1,
    'p',
    PLATES,
    INK,
    'z',
  );
  for (const x of [-4, 4]) {
    for (const y of [2, 3]) add('p13', x, y, -1, INK, 1);
    for (let y = 4; y < 16; y += 3) add('b13', x, y, -1, STONE, 1);
  }
  // Lower wing and keel, one layer that ties everything across the fuselage.
  const keel = [];
  for (let x = -15; x <= 10; x++) for (let z = -1; z <= 1; z++) keel.push([x, z]);
  keel.push([-16, 0]);
  const lower = new Map([...wing, ...keel].map((c) => [String(c), c])),
    spine = (part, x, z, w, d) => {
      add(part, x, 16, z, SNOW, 1);
      for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) lower.delete(`${x + i},${z + j}`);
    };
  // The fuselage takes the whole upper layer, so only these spars join the wings: each crosses the body, alternating sides.
  for (let x = -10; x <= 1; x += 2)
    if (x <= -6) spine('p24', x, (x + 10) % 4 ? -1 : -2, 2, 4);
    else spine('p26', x, (x + 10) % 4 ? -2 : -3, 2, 6);
  spine('p24', 3, -2, 2, 4);
  spine('p24', 5, -1, 2, 4);
  // The tail runs on long plates that reach under the cabin, since nothing above can tie it in.
  for (const [x, z, part, w] of [
    [-15, -1, 'p14', 4],
    [-15, 1, 'p14', 4],
    [-16, 0, 'p16', 6],
  ]) {
    add(part, x, 16, z, SNOW);
    for (let i = 0; i < w; i++) lower.delete(`${x + i},${z}`);
  }
  // A plate over each engine, so every engine grips one piece by many studs; the last keel stud by the tail plates ties outward.
  for (const z of [3, -4]) {
    add('p26', -13, 16, z, SNOW);
    for (let x = -13; x < -7; x++) for (const k of [z, z + 1]) lower.delete(`${x},${k}`);
    spine('p22', -7, z, 2, 2);
  }
  for (const z of [1, -2]) spine('p12', -11, z, 1, 2);
  for (const z of [3, -4]) spine('p12', -5, z, 1, 2);
  const rest = [...lower.values()];
  fillBoth(
    rest.filter(([, z]) => z >= 4),
    16,
    'p',
    PLATES,
    SNOW,
    'x',
  );
  fill(
    rest.filter(([, z]) => Math.abs(z) < 4),
    16,
    'p',
    PLATES,
    SNOW,
    'x',
  );
  // Upper wing and its smooth skin, with the elevons along the trailing edge picked out in grey.
  fillBoth(outer, 17, 'p', PLATES, SNOW, 'z');
  fillBoth(
    outer.filter(([x]) => x > WING_BACK),
    18,
    't',
    TILES,
    SNOW,
    'x',
  );
  fillBoth(
    outer.filter(([x]) => x === WING_BACK),
    18,
    't',
    TILES,
    STONE,
    'z',
  );
  // Four engines in two pairs, hung from the wing, with dark intakes and exhausts.
  for (const z of [3, -4]) {
    add('b26', -12, 13, z, STONE);
    for (const x of [-13, -6]) add('b12', x, 13, z, INK, 1);
  }
  // Cabin: staggered bricks, a line of windows along each shoulder, and a crown down the middle.
  for (const z of [-1, 1]) {
    add('b18', -13, 17, z, SNOW);
    add('b18', -5, 17, z, SNOW);
    add('b16', 3, 17, z, SNOW);
    for (let x = -13; x <= 8; x++) add('t11', x, 20, z, x % 2 ? SNOW : STONE);
  }
  add('b16', -13, 17, 0, SNOW);
  add('b18', -7, 17, 0, SNOW);
  add('b18', 1, 17, 0, SNOW);
  add('p14', -13, 20, 0, SNOW);
  for (const x of [-9, -3, 3]) add('p16', x, 20, 0, SNOW);
  for (const x of [-4, 0, 4]) add('t14', x, 21, 0, SNOW);
  add('t11', 8, 21, 0, SNOW);
  // Tail cone: the middle runs one stud further back, to a point.
  for (const z of [-1, 1]) add('s12', -15, 17, z, SNOW, 3);
  add('s13', -16, 17, 0, SNOW, 3);
  // Nose: windscreen, then a drooped snout that narrows to a single stud.
  for (const y of [17, 18]) add('p23', 9, y, -1, SNOW, 1);
  for (const z of [-1, 0, 1]) add('s12', 9, 19, z, INK, 1);
  for (const z of [-1, 1]) {
    add('p14', 9, 15, z, SNOW);
    add('s12', 11, 16, z, SNOW, 1);
  }
  add('p16', 9, 15, 0, SNOW);
  add('s13', 11, 16, 0, SNOW, 1);
  add('t11', 14, 16, 0, SNOW);
  // Fin: one stud thick, its leading edge swept back course by course, with a coloured tip.
  add('b16', -13, 21, 0, SNOW);
  add('s13', -7, 21, 0, SNOW, 1);
  add('b14', -13, 24, 0, SNOW);
  add('s13', -9, 24, 0, SNOW, 1);
  add('b12', -13, 27, 0, AZURE);
  add('s13', -11, 27, 0, AZURE, 1);
  add('s13', -13, 30, 0, AZURE, 1);
  return { format: 'bricklab', version: 1, name: 'Concorde', bricks };
}
if (process.argv[1] === new URL(import.meta.url).pathname) {
  const out = new URL('../dist/builds/concorde.bricklab', import.meta.url);
  writeFileSync(out, JSON.stringify(concorde()) + '\n');
  console.log(`${concorde().bricks.length} pieces`);
}
