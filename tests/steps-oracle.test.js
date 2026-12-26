// buildSteps against the function it replaced. tests/oracle/steps.js is 0.12.0's steps.js, and on every build below
// the two must return the same steps. The builds come from seeds, in families that between them reach every branch of
// the old function. Each family counts the branches its builds took, in a copy of the oracle laid out for counting, so
// it cannot quietly stop reaching them. A failure names the family, the seed and the perStep that reproduce it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { inspect, isDeepStrictEqual } from 'node:util';
import { COLORS, PARTS, bounds, columns, contacts, overlap, side, starter, studded } from '../dist/src/model.js';
import { buildSteps } from '../dist/src/steps.js';
import { buildSteps as oracle } from './oracle/steps.js';
import { scene } from '../tools/perf-scene.mjs';
import { EXISTING } from './identical/frozen.js';
import { dataOf } from './fixtures/index.js';

// Seeds per family are multiplied by this, for a longer run: STEPS_RUNS=20 node --test tests/steps-oracle.test.js
const RUNS = Number(process.env.STEPS_RUNS || 1);
const PER_STEP = [1, 3, 8, 50];

test('the oracle is 0.12.0 steps.js byte for byte, but for where it imports the model from', () => {
  const kept = readFileSync(new URL('./oracle/steps.js', import.meta.url), 'utf8'),
    there = "from '../../dist/src/model.js';",
    here = "from './model.js';";
  assert.equal(kept.split(there).length, 2, 'the import line appears once');
  assert.equal(
    createHash('sha256').update(kept.replace(there, here)).digest('hex'),
    '9d02d06e314169767f87a04ba5319d3ece20c4c091f48b7de66f798daff36f64',
  );
});

// The oracle, statement for statement, noting in `seen` which branch each step took and how its pieces were held.
const rank = (a, b) =>
  a.y - b.y ||
  a.part.localeCompare(b.part) ||
  a.color.localeCompare(b.color) ||
  a.x - b.x ||
  a.z - b.z ||
  a.id.localeCompare(b.id);
function counted(bricks, { perStep = 8 } = {}, seen = {}) {
  const note = (what) => (seen[what] = (seen[what] || 0) + 1);
  const index = columns(bricks),
    links = new Map(bricks.map((b) => [b, contacts(b, index)])),
    down = new Set(),
    sorted = [...bricks].sort(rank),
    left = new Set(sorted),
    steps = [];
  if (sorted.some((b, i) => i && b !== sorted[i - 1] && rank(sorted[i - 1], b) === 0)) note('builds with equal ranks');
  const held = (b) => {
    const { below, above, beside } = links.get(b);
    return b.y === 0 || [...below, ...beside, ...(studded(b) ? above : [])].some((o) => down.has(o));
  };
  const settled = (b) => [...links.get(b).below].every((o) => down.has(o));
  const placed = (set) => [...set].some((o) => down.has(o));
  let before = null;
  while (left.size) {
    const list = [...left];
    let ready = list.filter((b) => held(b) && settled(b)),
      rule = 'held and settled';
    if (!ready.length) {
      ready = list.filter(held);
      rule = 'held only';
    }
    if (!ready.length) {
      ready = list.slice(0, 1);
      rule = 'first left';
    }
    const y = ready[0].y,
      course = ready.filter((b) => b.y === y),
      lead = course[0],
      alike = course.filter((b) => b.part === lead.part && b.color === lead.color),
      rest = course.filter((b) => !alike.includes(b)),
      chosen = [...alike, ...rest].slice(0, perStep),
      parts = new Map();
    note(rule);
    if (course.length > perStep) note(`${rule}, course larger than the step`);
    if (alike.length > perStep) note('like pieces larger than the step');
    if (chosen.length > alike.length) note('unlike pieces in one step');
    if (alike.some((b, i) => b !== course[i])) note('like pieces taken past others that rank with them');
    if (ready.length > course.length) note('higher pieces left waiting');
    if (before !== null && y < before) note('a lower course after a higher one');
    before = y;
    for (const b of chosen) {
      const { below, above, beside } = links.get(b),
        under = placed(below);
      if (b.y !== 0 && !under && placed(beside)) note('held by a side grip alone');
      if (b.y !== 0 && !under && !placed(beside) && rule !== 'first left') note('hanging from the piece above');
      if ([...below].some((o) => down.has(o) && !studded(o))) note('carried by a smooth top');
      if (rule === 'first left' && !studded(b) && placed(above)) note('smooth, so it cannot hang');
      if (rule === 'first left' && b.y !== 0) note('placed in mid-air');
    }
    for (const b of chosen) {
      const k = b.part + b.color;
      if (!parts.has(k)) parts.set(k, { part: b.part, color: b.color, qty: 0 });
      parts.get(k).qty++;
      left.delete(b);
    }
    for (const b of chosen) down.add(b);
    steps.push({ ids: chosen.map((b) => b.id), y, parts: [...parts.values()] });
  }
  return steps;
}

// Old and new on one build.
function agree(bricks, perStep, where) {
  const options = perStep === undefined ? undefined : { perStep },
    old = oracle(bricks, options),
    now = buildSteps(bricks, options);
  if (isDeepStrictEqual(now, old)) return old;
  const i = old.findIndex((step, k) => !isDeepStrictEqual(step, now[k])),
    at = i < 0 ? old.length : i;
  assert.fail(
    `${where}, perStep ${perStep}, ${bricks.length} pieces: ${now.length} steps where the oracle makes ` +
      `${old.length}, and step ${at + 1} differs.\n` +
      `oracle: ${JSON.stringify(old[at])}\n   new: ${JSON.stringify(now[at])}`,
  );
}
// A family: `make(rng, seed)` builds from each seed, and every build is stepped at each perStep and at the default.
// One of those runs per build is repeated in the counting copy, which has to agree with the oracle or its counts are
// about something else.
function family(name, seeds, make, perSteps = [undefined, ...PER_STEP]) {
  const seen = {};
  for (let seed = 1; seed <= seeds * RUNS; seed++) {
    const bricks = make(dice(seed), seed),
      where = `${name}, seed ${seed}`;
    perSteps.forEach((perStep, i) => {
      const old = agree(bricks, perStep, where);
      if (i !== seed % perSteps.length) return;
      const options = perStep === undefined ? undefined : { perStep };
      assert.ok(isDeepStrictEqual(counted(bricks, options, seen), old), `${where}: the counting copy left the oracle`);
    });
  }
  return seen;
}
// What a family has to have reached, at least this often for each multiple of its seeds.
function reached(t, seen, least) {
  t.diagnostic(
    Object.entries(seen)
      .map(([what, n]) => `${what}: ${n}`)
      .join('; '),
  );
  for (const [what, n] of Object.entries(least))
    assert.ok((seen[what] || 0) >= n * RUNS, `${what}: reached ${seen[what] || 0} times, expected ${n * RUNS}`);
}

const HEX = COLORS.map((c) => c[1]);
// Colours spelt differently that rank as equal: a letter with its accent in one character or in two, and a letter with
// a character after it that collation passes over. Rank cannot tell them apart, so pieces of one stand among pieces of
// the other, and the old function still took the ones spelt like the first piece of a step ahead of the rest.
const SPELT = ['\u00e9', 'e\u0301', 'a', 'a\u200b', 'a\u200b\u200b', 'a\u00ad', 'b'];
// A runtime with no collation data tells every spelling apart, and then no build can reach that.
const RANKED_EQUAL = 'a'.localeCompare('a\u200b') === 0 && '\u00e9'.localeCompare('e\u0301') === 0;
// The parts as they stood when slice 3 began, which are all that 0.12.0's rules can speak for.
const ids = (keep = () => true) => PARTS.filter((p) => EXISTING.includes(p.id) && keep(p)).map((p) => p.id);
const ALL = ids(),
  SMOOTH = ids((p) => p.tile || p.slope || p.dome),
  SIDED = ids((p) => p.sideStuds || p.sideHoles),
  SINGLE = ids((p) => p.w === 1 && p.d === 1),
  PLAIN = ids((p) => p.group === 'Bricks' || p.group === 'Plates');
const size = (part, r = 0) => bounds({ part, r, x: 0, y: 0, z: 0 });
const piece = (id, part, x, y, z, color = HEX[0], r = 0) => ({ id, part, x, y, z, r, color });

// Mulberry32, as in tools/perf-scene.mjs: the same whole-number arithmetic on every machine.
function dice(seed) {
  let a = seed | 0;
  const rnd = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (below) => Math.floor(rnd() * below);
  return { int, pick: (list) => list[int(list.length)], chance: (p) => rnd() < p };
}
function shuffled(rng, list) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
// A few colours, so that pieces alike in part and colour are common.
const few = (rng, n = 1 + rng.int(3)) => Array.from({ length: n }, () => rng.pick(HEX));

// Pieces dropped one after another onto whatever is beneath them, within `half` studs of the middle of the plate.
function dropped(rng, n, { parts = ALL, colours = HEX, half = 16, tag = 'p' } = {}) {
  const top = new Map(),
    bricks = [];
  for (let i = 0; i < n; i++) {
    const part = rng.pick(parts),
      r = rng.int(4),
      s = size(part, r),
      x = rng.int(2 * half - s.w + 1) - half,
      z = rng.int(2 * half - s.d + 1) - half,
      cells = [];
    for (let cx = x; cx < x + s.w; cx++) for (let cz = z; cz < z + s.d; cz++) cells.push(`${cx},${cz}`);
    const y = Math.max(...cells.map((k) => top.get(k) || 0));
    for (const k of cells) top.set(k, y + s.h);
    bricks.push(piece(`${tag}${i}`, part, x, y, z, rng.pick(colours), r));
  }
  return bricks;
}
const moved = (bricks, { x = 0, y = 0, z = 0 }) => bricks.map((b) => ({ ...b, x: b.x + x, y: b.y + y, z: b.z + z }));

// One part laid edge to edge at one height over a rectangle of the plate.
function course(rng, part, y, colours, { x0 = -16, x1 = 16, z0 = -16, z1 = 16, gaps = 0, tag = 'c' } = {}) {
  const s = size(part),
    bricks = [];
  for (let x = x0; x + s.w <= x1; x += s.w)
    for (let z = z0; z + s.d <= z1; z += s.d)
      if (!rng.chance(gaps)) bricks.push(piece(`${tag}${y}.${x}.${z}`, part, x, y, z, rng.pick(colours)));
  return bricks;
}

// Two posts with a long brick across them and, under the span, pieces with nothing beneath them. A studded one hangs
// from the brick it also carries; a chain of them hangs each from the next; a smooth one cannot hang at all.
function span(rng, x, z, tag, under) {
  const length = rng.pick([4, 6, 8]),
    tall = 2 + rng.int(3),
    colour = rng.pick(HEX),
    bricks = [];
  for (const px of [x, x + length - 1])
    for (let i = 0; i < tall; i++) bricks.push(piece(`${tag}post${px}.${i}`, 'b11', px, 3 * i, z, colour));
  bricks.push(piece(`${tag}span`, `b1${length}`, x, 3 * tall, z, rng.pick(HEX)));
  for (let hx = x + 1; hx < x + length - 1; hx++) {
    if (rng.chance(0.3)) continue;
    let top = 3 * tall;
    for (let links = 1 + rng.int(3); links > 0; links--) {
      const part = rng.pick(under),
        y = top - size(part).h;
      if (y < 1) break;
      bricks.push(piece(`${tag}hung${hx}.${y}`, part, hx, y, z, rng.pick([colour, rng.pick(HEX)])));
      top = y;
    }
  }
  return bricks;
}
function spans(rng, count, under) {
  const rows = shuffled(
    rng,
    Array.from({ length: 32 }, (_, i) => i - 16),
  ).slice(0, count);
  return rows.flatMap((z, i) => span(rng, rng.int(24) - 16, z, `s${i}`, under));
}

// A post, and from the piece on its top a tree of side-stud and side-hole pieces grown outwards in mid-air. A piece
// joins only where the model calls its joint with one already there a grip, and where it overlaps nothing.
function gripped(rng, n, tag = 'g') {
  const tall = 1 + rng.int(3),
    bricks = [],
    tree = [];
  for (let i = 0; i < tall; i++) bricks.push(piece(`${tag}post${i}`, 'b11', 0, 3 * i, 0, HEX[3]));
  tree.push(piece(`${tag}0`, rng.pick(['n11a', 'h11a', 'n22a', 'h22a', 'l22g']), 0, 3 * tall, 0, rng.pick(HEX)));
  for (let tries = 0; tries < 40 * n && tree.length < n; tries++) {
    const to = bounds(rng.pick(tree)),
      part = rng.pick(SIDED),
      r = rng.int(4),
      s = size(part, r),
      along = rng.int(2),
      far = rng.int(2),
      x = along ? to.x - s.w + 1 + rng.int(to.w + s.w - 1) : far ? to.x2 : to.x - s.w,
      z = along ? (far ? to.z2 : to.z - s.d) : to.z - s.d + 1 + rng.int(to.d + s.d - 1),
      b = piece(`${tag}${tree.length}`, part, x, to.y, z, rng.pick(HEX), r),
      box = bounds(b);
    if (box.x < -16 || box.x2 > 16 || box.z < -16 || box.z2 > 16) continue;
    if ([...bricks, ...tree].some((o) => overlap(box, bounds(o)))) continue;
    if (tree.some((o) => side(b, o) === 'grip')) tree.push(b);
  }
  return [...bricks, ...tree];
}

// A build the studio ships or measures, with its ids made the same on every run.
const named = (tag, bricks) => bricks.map((b, i) => ({ ...b, id: `${tag}${i}` }));
const SHIPPED = [
  named('studio', starter('studio').bricks),
  named('tower', starter('tower').bricks),
  // The Concorde that shipped when the copy was made. It has none of the parts and finishes the copy does not know.
  dataOf('concorde-v1.bricklab').bricks,
  scene(200).bricks,
  scene(260, 2).bricks,
];
// The same build after an accident: pieces gone from under others, pieces knocked up, down or sideways into the air
// or into each other, a few colours over everything, and the list in another order.
function knocked(rng, base) {
  const gone = rng.pick([0, 0.02, 0.1, 0.3]),
    paint = rng.chance(0.5) ? few(rng) : null,
    bricks = base.filter(() => !rng.chance(gone)).map((b) => ({ ...b }));
  for (const b of bricks) {
    if (rng.chance(0.04)) b.y += rng.int(7) - 3;
    if (rng.chance(0.02)) b.x += rng.int(3) - 1;
    if (paint) b.color = rng.pick(paint);
  }
  return shuffled(rng, bricks);
}

test('stacked builds of mixed parts and colours step as they did', (t) => {
  const seen = family('stacked', 40, (rng) =>
    shuffled(
      rng,
      dropped(rng, 1 + rng.int(120), {
        parts: rng.pick([ALL, ALL, PLAIN, ['b22', 'b24', 'p22'], ['b11']]),
        colours: rng.pick([HEX, few(rng)]),
        half: rng.pick([3, 4, 6, 10, 16]),
      }),
    ),
  );
  reached(t, seen, {
    'held and settled': 300,
    'held and settled, course larger than the step': 100,
    'like pieces larger than the step': 30,
    'unlike pieces in one step': 100,
    'higher pieces left waiting': 200,
    'carried by a smooth top': 30,
  });
});

test('wide flat courses, hundreds of pieces to a course, step as they did', (t) => {
  const makes = [
    // 500 pieces alike in everything but where they are.
    (rng) => course(rng, 'p11', 0, [HEX[2]]).slice(0, 500),
    // 500 pieces that are each the only one of their part and colour.
    (rng) =>
      course(rng, 'p11', 0, [HEX[0]])
        .slice(0, 500)
        .map((b, i) => ({ ...b, part: SINGLE[i % SINGLE.length], color: `#${String(i).padStart(6, '0')}` })),
    // 500 pieces in 250 colours that are all spelt differently and all rank as equal, each colour on two pieces half
    // the course apart.
    (rng) =>
      course(rng, 'p11', 0, [HEX[0]])
        .slice(0, 500)
        .map((b, i) => ({ ...b, color: `a${'\u200b'.repeat(i % 250)}` })),
    (rng) => [...course(rng, 'b22', 0, few(rng)), ...course(rng, 'b22', 3, few(rng))],
    (rng) => [...course(rng, 'p12', 0, few(rng, 2)), ...course(rng, 't22', 1, few(rng), { gaps: 0.2 })],
    (rng) => {
      const parts = [rng.pick(['p22', 'b22', 'p24', 'b24', 'b12']), rng.pick(['p22', 't22', 's22', 'b12'])],
        first = course(rng, parts[0], 0, few(rng), { gaps: rng.pick([0.1, 0.5]) }),
        second = course(rng, parts[1], size(parts[0]).h, few(rng), { gaps: rng.pick([0, 0.3]) });
      return shuffled(rng, [...first, ...second]);
    },
  ];
  const seen = family('wide', makes.length, (rng, seed) => makes[(seed - 1) % makes.length](rng), [undefined, 3, 50]);
  reached(t, seen, {
    'held and settled, course larger than the step': 100,
    'like pieces larger than the step': 50,
    'unlike pieces in one step': 10,
    ...(RANKED_EQUAL ? { 'like pieces taken past others that rank with them': 30 } : {}),
  });
});

test('floating pieces and floating groups step as they did', (t) => {
  const makes = [
    // Every piece alone in the air: nothing is ever held.
    (rng) =>
      shuffled(rng, course(rng, 'p11', 0, HEX))
        .filter((b) => b.x % 2 === 0 && b.z % 2 === 0)
        .slice(0, 1 + rng.int(70))
        .map((b) => ({ ...b, part: rng.pick(SINGLE), y: 1 + rng.int(rng.pick([1, 4, 40])) })),
    // A whole stack in the air.
    (rng) => moved(dropped(rng, 1 + rng.int(80), { half: rng.pick([3, 5, 8]) }), { y: 1 + rng.int(9) }),
    // One stack on the plate and one beside it in the air.
    (rng) =>
      shuffled(rng, [
        ...moved(dropped(rng, rng.int(50), { half: 4, colours: few(rng), tag: 'a' }), { x: -8 }),
        ...moved(dropped(rng, 1 + rng.int(50), { half: 4, colours: few(rng), tag: 'b' }), { x: 8, y: 1 + rng.int(5) }),
      ]),
    // A stack with most of its lowest pieces taken away.
    (rng) => dropped(rng, 20 + rng.int(100), { half: rng.pick([4, 8]) }).filter((b) => b.y > 0 || rng.chance(0.2)),
  ];
  const seen = family('floating', 40, (rng, seed) => makes[(seed - 1) % makes.length](rng));
  reached(t, seen, {
    'first left': 300,
    'placed in mid-air': 300,
    'held only': 10,
    'held and settled': 200,
    'a lower course after a higher one': 30,
    'hanging from the piece above': 10,
  });
});

test('pieces hanging under others, and the cycles of support they make, step as they did', (t) => {
  const hangers = ['b11', 'p11', 'r11', 'rp11', 'c11', 'b11', 'p11'];
  const seen = family('hanging', 40, (rng) =>
    shuffled(rng, [
      ...spans(rng, 1 + rng.int(8), hangers),
      ...(rng.chance(0.3) ? moved(dropped(rng, rng.int(30), { half: 3 }), { x: 12, z: 12 }) : []),
    ]),
  );
  reached(t, seen, {
    'held only': 150,
    'held only, course larger than the step': 10,
    'hanging from the piece above': 300,
    'a lower course after a higher one': 150,
    'held and settled': 300,
  });
});

test('side studs gripping sideways step as they did', (t) => {
  const seen = family('sideways', 40, (rng) => {
    const tree = gripped(rng, 2 + rng.int(30)),
      on = tree.filter((b) => b.y > 0 && rng.chance(0.2)),
      caps = on.map((b, i) => piece(`cap${i}`, rng.pick(['p11', 'b11', 't11']), b.x, b.y + size(b.part).h, b.z));
    return shuffled(rng, [...tree, ...caps]);
  });
  reached(t, seen, { 'held by a side grip alone': 200, 'held and settled': 150 });
});

test('tiles and slopes that carry without gripping step as they did', (t) => {
  const seen = family('smooth', 40, (rng) =>
    shuffled(rng, [
      ...moved(dropped(rng, 5 + rng.int(60), { parts: [...SMOOTH, 'b22', 'p22', 'b11'], half: rng.pick([3, 5]) }), {
        x: -10,
        z: -10,
      }),
      ...spans(rng, 1 + rng.int(5), ['t11', 't11', 'p11', 'b11']).map((b) => ({ ...b, z: Math.abs(b.z) % 16 })),
    ]),
  );
  reached(t, seen, {
    'carried by a smooth top': 300,
    'smooth, so it cannot hang': 30,
    'held only': 50,
    'first left': 30,
  });
});

test('the starters, the marquee build and the measured scenes step as they did, whole and knocked about', (t) => {
  SHIPPED.forEach((bricks, i) => {
    for (const perStep of [undefined, ...PER_STEP]) agree(bricks, perStep, `shipped build ${i}`);
    agree([...bricks].reverse(), undefined, `shipped build ${i} reversed`);
  });
  agree(scene(2000).bricks, undefined, 'the 2,000 piece scene');
  const base = (seed) => SHIPPED[(seed - 1) % SHIPPED.length],
    seen = family('knocked', 25, (rng, seed) => knocked(rng, base(seed)), [undefined, 1]);
  reached(t, seen, {
    'held and settled': 300,
    'held only': 30,
    'first left': 30,
    'a lower course after a higher one': 30,
    'held by a side grip alone': 3,
  });
});

// How many pairs of pieces in a build share space, and how many of its pieces reach past the plate.
const clashes = (bricks) =>
  bricks.reduce((n, a, i) => n + bricks.slice(i + 1).filter((b) => overlap(bounds(a), bounds(b))).length, 0);
const astray = (bricks) =>
  bricks.map(bounds).filter((a) => a.x < -16 || a.x2 > 16 || a.z < -16 || a.z2 > 16 || a.y < 0).length;

test('builds no studio would hold step as they did: collisions, shared ids, pieces off the plate', (t) => {
  const odd = ['', 'a', 'A', 'á', 'a2', 'a10', 'ß', 'z', 'Z'];
  const makes = [
    // Copies: the same piece listed again, a twin with the same id, a twin under another id, the id again elsewhere.
    (rng) => {
      const bricks = dropped(rng, 5 + rng.int(60), { half: rng.pick([3, 8]), colours: few(rng) }),
        extra = [];
      for (const b of bricks) {
        if (rng.chance(0.15)) extra.push(b);
        if (rng.chance(0.15)) extra.push({ ...b });
        if (rng.chance(0.15)) extra.push({ ...b, id: rng.pick(odd) });
        if (rng.chance(0.1)) extra.push({ ...b, x: b.x + rng.int(3) - 1, y: b.y + rng.int(3) - 1 });
      }
      return shuffled(rng, [...bricks, ...extra]);
    },
    // Off the plate, where the model's cell index folds far-apart cells into one.
    (rng) => shuffled(rng, dropped(rng, 5 + rng.int(80), { half: rng.pick([20, 40, 70]), colours: few(rng) })),
    // Heights no course of the studio has: below the plate, between plates, far above it.
    (rng) => {
      const lift = rng.pick([-7, -1, 0.5, 300]);
      return dropped(rng, 5 + rng.int(60), { half: 4 }).map((b) => (rng.chance(0.7) ? { ...b, y: b.y + lift } : b));
    },
    // Pieces thrown anywhere, through each other, in colours the palette does not have and ids that sort oddly.
    (rng) => {
      const colours = [rng.pick(HEX), 'red', 'Red', '', '#ABCDEF'];
      return Array.from({ length: 1 + rng.int(90) }, () =>
        piece(rng.pick(odd), rng.pick(ALL), rng.int(9) - 4, rng.int(8), rng.int(9) - 4, rng.pick(colours), rng.int(4)),
      );
    },
  ];
  const seen = {},
    all = family('odd', 40, (rng, seed) => {
      const bricks = makes[(seed - 1) % makes.length](rng);
      if (clashes(bricks))
        seen['builds with pieces sharing space'] = (seen['builds with pieces sharing space'] || 0) + 1;
      if (astray(bricks))
        seen['builds with pieces off the plate'] = (seen['builds with pieces off the plate'] || 0) + 1;
      if (new Set(bricks).size < bricks.length)
        seen['builds listing a piece twice'] = (seen['builds listing a piece twice'] || 0) + 1;
      if (new Set(bricks.map((b) => b.id)).size < new Set(bricks).size)
        seen['builds with a shared id'] = (seen['builds with a shared id'] || 0) + 1;
      return bricks;
    });
  reached(
    t,
    { ...all, ...seen },
    {
      'builds with equal ranks': 5,
      'builds with pieces sharing space': 15,
      'builds with pieces off the plate': 15,
      'builds listing a piece twice': 8,
      'builds with a shared id': 15,
      'first left': 100,
      'held only': 10,
    },
  );
});

test('colours spelt differently that rank as equal step as they did', (t) => {
  // A few of those spellings, or dozens of the letter a with more and more after it that collation passes over.
  const spelt = (rng) => {
    const colours = rng.chance(0.7)
      ? shuffled(rng, SPELT).slice(0, 2 + rng.int(4))
      : Array.from({ length: 6 + rng.int(40) }, (_, k) => `a${'\u200b'.repeat(k)}`);
    return (b) => ({ ...b, color: rng.pick(colours) });
  };
  const makes = [
    (rng) => shuffled(rng, course(rng, rng.pick(['p11', 'b12', 'b22']), 0, HEX, { gaps: rng.pick([0, 0.4]) })),
    (rng) => dropped(rng, 5 + rng.int(100), { parts: rng.pick([ALL, PLAIN, ['b22', 'p22'], ['b11']]), half: 4 }),
    (rng) => shuffled(rng, spans(rng, 1 + rng.int(6), ['b11', 'p11', 't11'])),
    (rng) => moved(dropped(rng, 5 + rng.int(60), { parts: ['b11', 'b12', 'p11'], half: 3 }), { y: rng.int(4) }),
    (rng) => knocked(rng, SHIPPED[rng.int(SHIPPED.length)]),
  ];
  const seen = family('spelt', 30, (rng, seed) => makes[(seed - 1) % makes.length](rng).map(spelt(rng)));
  reached(t, seen, RANKED_EQUAL ? { 'like pieces taken past others that rank with them': 100 } : {});
});

// What a call came to: its steps, or the error it threw.
const SHOWN = { depth: 5, breakLength: Infinity, maxArrayLength: 12 };
const outcome = (fn) => {
  try {
    return { steps: fn() };
  } catch (err) {
    return { threw: err.constructor.name, message: err.message };
  }
};
function same(bricks, options, where) {
  const old = outcome(() => oracle(bricks, options)),
    now = outcome(() => buildSteps(bricks, options));
  if (!isDeepStrictEqual(now, old))
    assert.fail(`${where}\noracle: ${inspect(old, SHOWN)}\n   new: ${inspect(now, SHOWN)}`);
  return old;
}

test('the cases picked to break it step as they did', () => {
  const row = (n, part = 'b11') => Array.from({ length: n }, (_, i) => piece(`row${i}`, part, i - 16, 0, 0));
  for (const perStep of [undefined, ...PER_STEP, 0, Infinity])
    same([], perStep === undefined ? undefined : { perStep }, `no pieces, perStep ${perStep}`);
  assert.deepEqual(same([], undefined, 'no pieces').steps, []);
  assert.equal(same([piece('one', 'b11', 0, 0, 0)], undefined, 'one piece on the plate').steps.length, 1);
  assert.equal(same([piece('one', 't11', 3, 7, 3)], undefined, 'one piece in the air').steps.length, 1);

  // One tall tower, far higher than the studio lets a build go.
  const tower = Array.from({ length: 300 }, (_, i) => piece(`t${i}`, i % 7 ? 'b11' : 'p11', 0, 0, 0, HEX[i % 2]));
  tower.forEach((b, i) => (b.y = i ? tower[i - 1].y + size(tower[i - 1].part).h : 0));
  for (const perStep of [undefined, 1, 50])
    assert.equal(same(tower.toReversed(), { perStep }, 'tower').steps.length, 300);

  // A ring of links in mid-air that grip each other and touch nothing else, and a pair where each holds the other.
  const ring = [
    ['l11g', 0, 0, 0],
    ['l11r', 1, 0, 0],
    ['l11g', 2, 0, 0],
    ['l11r', 2, 1, 3],
    ['l11g', 2, 2, 0],
    ['l11r', 1, 2, 0],
    ['l11g', 0, 2, 0],
    ['l11r', 0, 1, 3],
  ].map(([part, x, z, r], i) => piece(`ring${i}`, part, x, 6, z, HEX[i % 3], r));
  const index = columns(ring);
  for (const b of ring) assert.equal(contacts(b, index).beside.size, 2, `${b.id} grips the link on either side`);
  const pair = [piece('upper', 'b22', 8, 12, 8), piece('lower', 'b22', 8, 9, 8)];
  for (const perStep of [undefined, ...PER_STEP]) {
    assert.equal(same(ring, { perStep }, 'ring').steps[0].ids.length, 1, 'only the first goes on unheld');
    assert.deepEqual(
      same(pair, { perStep }, 'pair').steps.map((s) => s.ids),
      [['lower'], ['upper']],
    );
    same([...ring, ...pair, ...row(5)].reverse(), { perStep }, 'ring, pair and a row');
  }

  // A step larger than the build, a step of one, and perStep values read the way slice read them.
  assert.equal(same(row(10), { perStep: 1000 }, 'perStep 1000').steps.length, 1);
  assert.equal(same(row(10), { perStep: Infinity }, 'perStep Infinity').steps.length, 1);
  assert.equal(same(row(10), { perStep: 1 }, 'perStep 1').steps.length, 10);
  assert.deepEqual(
    same(row(10), { perStep: 2.5 }, 'perStep 2.5').steps.map((s) => s.ids.length),
    [2, 2, 2, 2, 2],
  );
  assert.deepEqual(
    same(row(10), { perStep: '4' }, 'perStep "4"').steps.map((s) => s.ids.length),
    [4, 4, 2],
  );
  assert.equal(same(row(3), { perStep: true }, 'perStep true').steps.length, 3);
  assert.equal(same(row(10), {}, 'no perStep').steps.length, 2);

  // Two pieces with one id: apart, and in the same place. The same piece listed twice is stepped once.
  const twins = [piece('twin', 'b11', 4, 0, 0), piece('twin', 'b11', 2, 0, 0)];
  assert.deepEqual(same(twins, undefined, 'one id on two pieces').steps[0].ids, ['twin', 'twin']);
  const one = piece('same', 'b22', 0, 0, 0, HEX[1]),
    other = { ...one, color: HEX[1] };
  assert.equal(same([one, other, one], undefined, 'twins').steps[0].ids.length, 2);
  assert.equal(same([other, one, other, one, one], { perStep: 1 }, 'twins').steps.length, 2);

  // A part the catalog does not have stops both in the model's own index, before either has done anything.
  const stray = (r) => [...row(4), piece('stray', 'b99', 0, 3, 0, HEX[0], r), ...row(4, 'p11')];
  assert.match(same(stray(0), undefined, 'unknown part').message, /reading 'w'/);
  assert.match(same(stray(1), { perStep: 1 }, 'unknown part, turned').message, /reading 'd'/);
  assert.equal(same([piece('stray', 'b99', 0, 0, 0)], undefined, 'unknown part alone').threw, 'TypeError');
  assert.equal(same([...row(3), null], undefined, 'a hole in the list').threw, 'TypeError');
  assert.equal(same([...row(3), undefined], undefined, 'a hole in the list').threw, 'TypeError');
  // A piece with no colour stops both in the sort, when it meets another of its height and part.
  const bare = ({ color, ...b }) => b;
  assert.match(same(row(4).map(bare), undefined, 'no colour').message, /localeCompare/);
  const lone = [bare(piece('a', 'b11', 0, 0, 0)), piece('b', 'b11', 0, 3, 0)];
  assert.equal(same(lone, undefined, 'no colour, and no other piece at its height').steps.length, 2);
  // The sort gets past a missing colour when it is the coloured piece that is asked to compare itself.
  for (const colour of ['violet', 'aaa', 'undefined']) {
    const mixed = [bare(piece('bare', 'b11', 0, 0, 0)), piece('painted', 'b11', 1, 0, 0, colour)];
    assert.equal(same(mixed, undefined, `no colour beside ${colour}`).steps.length, 1);
    same(mixed.toReversed(), undefined, `${colour} beside no colour`);
  }

  // A colour that is not equal to itself makes a piece unlike every piece, itself included, so a step it starts is its
  // course in rank order. Two of them at one height and of one part stop the sort when it asks one to compare itself
  // with the other.
  const unequal = (id, part, x, y) => piece(id, part, x, y, 0, NaN);
  const lowest = [unequal('n', 'b11', 0, 0), piece('on', 'b11', 0, 3, 0)],
    leading = [unequal('n2', 't11', 9, 0), ...row(3, 'p11'), unequal('n1', 'b11', 8, 0)],
    twice = [unequal('n1', 'b11', 0, 0), unequal('n2', 'b11', 2, 0)];
  assert.equal(same(lowest, undefined, 'NaN colour').steps.length, 2);
  assert.deepEqual(same(leading, undefined, 'NaN colours').steps[0].ids, ['n1', 'row0', 'row1', 'row2', 'n2']);
  assert.equal(same(twice, undefined, 'NaN colour twice').threw, 'TypeError');
  // A list long enough for the sort to merge runs gets two of them through. Each stays among pieces of another part
  // until the runs are merged, and the one piece of their own part that they meet there is asked to compare itself
  // with them, in a colour that is the text NaN. The two are still unlike each other, so the three go on in rank
  // order.
  const long = shuffled(
    dice(1),
    Array.from({ length: 128 }, (_, i) => piece(`t${i}`, 't11', (i % 32) - 16, 0, 1 + (i >> 5))),
  );
  long[5] = unequal('B', 'p11', 0, 0);
  long[70] = unequal('A', 'p11', 2, 0);
  long[100] = piece('C', 'p11', 1, 0, 0, 'NaN');
  assert.deepEqual(same(long, undefined, 'NaN colours in a long list').steps[0].ids.slice(0, 3), ['B', 'C', 'A']);
  for (const perStep of PER_STEP) same(long, { perStep }, `NaN colours in a long list, perStep ${perStep}`);
  // No colour at all is equal to itself, so two such pieces that get through the same way are alike and go on
  // together.
  const colourless = long.map((b) =>
    b.color === 'NaN' ? { ...b, color: 'undefined' } : Number.isNaN(b.color) ? bare(b) : b,
  );
  assert.deepEqual(same(colourless, undefined, 'no colour in a long list').steps[0].ids.slice(0, 3), ['B', 'A', 'C']);
  for (const perStep of PER_STEP) same(colourless, { perStep }, `no colour in a long list, perStep ${perStep}`);

  // A piece whose place is not a number the model can count from is in no column, so it touches nothing. On the plate
  // it is held, and anywhere else it goes on when nothing else can.
  const nowhere = [
    piece('east', 'b22', Infinity, 0, 0),
    piece('west', 'b22', -Infinity, 3, 0),
    piece('lost', 'b11', NaN, 0, 4),
    piece('back', 'p11', 2, 5, -Infinity),
    piece('none', 't11', NaN, 2, NaN),
  ];
  for (const b of nowhere) assert.equal(columns([b]).size, 0, `${b.id} is in no column`);
  for (const perStep of [undefined, ...PER_STEP]) {
    same(nowhere, { perStep }, `pieces in no column, perStep ${perStep}`);
    same([...row(6), ...nowhere].reverse(), { perStep }, `a row and pieces in no column, perStep ${perStep}`);
  }

  // Three pieces in a row, the middle one in a colour that ranks with the others' and is spelt another way.
  const row3 = ['a', 'a\u200b', 'a'].map((colour, i) => piece('ABC'[i], 'b11', i, 0, 0, colour));
  if (RANKED_EQUAL) {
    assert.deepEqual(same(row3, undefined, 'a colour spelt two ways').steps[0].ids, ['A', 'C', 'B']);
    assert.deepEqual(
      same(row3, { perStep: 2 }, 'a colour spelt two ways, perStep 2').steps.map((step) => step.ids),
      [['A', 'C'], ['B']],
    );
  }
  // The same among pieces that are held but cannot settle. Each top brick lies across a post and the stud beside it,
  // and all but S have a brick hanging under that free half, which has to wait for the brick it hangs from. S goes on
  // first, and is still listed among the held pieces when P, T and L go on unsettled: P and L, which are alike, and
  // then T.
  const bridge = (id, x, colour, hung) => [
    piece(`${id}.post0`, 'b11', x, 0, 0),
    piece(`${id}.post1`, 'b11', x, 3, 0),
    piece(id, 'b12', x, 6, 0, colour),
    ...(hung ? [piece(`${id}.hung`, 'b11', x + 1, 3, 0)] : []),
  ];
  const bridges = [
    ...bridge('P', 0, 'a', true),
    ...bridge('S', 3, 'a', false),
    ...bridge('T', 6, 'a\u200b', true),
    ...bridge('L', 9, 'a', true),
  ];
  const tops = (steps) => steps.map((step) => step.ids).filter((list) => list.every((id) => id.length === 1));
  if (RANKED_EQUAL) {
    assert.deepEqual(tops(same(bridges, { perStep: 2 }, 'bridges, perStep 2').steps), [['S'], ['P', 'L'], ['T']]);
    assert.deepEqual(tops(same(bridges, undefined, 'bridges').steps), [['S'], ['P', 'L', 'T']]);
  }
  for (const perStep of PER_STEP) same(bridges.toReversed(), { perStep }, `bridges, perStep ${perStep}`);
  assert.equal(same(row(3), null, 'no options object').threw, 'TypeError');
  assert.equal(same(new Set(row(3)), undefined, 'not a list').threw, 'TypeError');
  // A perStep that cannot be read as a number stops both at the first step, so a build with no pieces never meets it.
  for (const [perStep, said] of [
    [3n, /BigInt/],
    [Symbol('eight'), /Symbol/],
  ]) {
    assert.deepEqual(same([], { perStep }, `no pieces, perStep ${inspect(perStep)}`).steps, []);
    assert.match(same(row(3), { perStep }, `perStep ${inspect(perStep)}`).message, said);
  }

  // At a height without bound a piece ends where it starts, so pieces sharing a stud there each sit on the others.
  // The first goes on unheld, and the other two go in one step while each is still under the other.
  for (const high of [Infinity, -Infinity]) {
    const pile = ['one', 'two', 'three'].map((id) => piece(id, 'b22', 0, high, 0)),
      apart = piece('apart', 'b22', 9, high, 9),
      found = columns(pile);
    for (const b of pile) assert.equal(contacts(b, found).below.size, 2, `${b.id} sits on the other two`);
    assert.deepEqual(
      same([apart, ...pile], undefined, `a pile at ${high}`).steps.map((s) => s.ids),
      [['one'], ['three', 'two'], ['apart']],
    );
    for (const perStep of PER_STEP)
      same([apart, ...pile, ...row(3)], { perStep }, `a pile at ${high}, perStep ${perStep}`);
  }
});

test('where the old function never returns, the new one does not return either', () => {
  // A piece that gives up once its height has been read far more often than stepping four pieces takes.
  const fused = (b) => {
    let reads = 0;
    const y = b.y;
    return Object.defineProperty({ ...b }, 'y', {
      enumerable: true,
      get() {
        if (++reads > 4000) throw new Error('still going');
        return y;
      },
    });
  };
  const trio = () => [piece('a', 'b11', 0, 0, 0), piece('b', 'b11', 0, 3, 0), piece('c', 'p11', 5, 2, 5)].map(fused);
  for (const fn of [oracle, buildSteps]) {
    assert.equal(fn(trio()).length, 3, 'the fuse does not stop an ordinary run');
    // A step that slice read as holding no piece at all.
    for (const perStep of [0, -1, -3, 0.5, NaN, null, 'eight'])
      assert.throws(() => fn(trio(), { perStep }), /still going/, `perStep ${perStep}`);
    // A height that is not a number: the piece is never in the course it starts.
    assert.throws(() => fn([...trio(), fused(piece('n', 'b11', 9, NaN, 9))]), /still going/);
  }
});
