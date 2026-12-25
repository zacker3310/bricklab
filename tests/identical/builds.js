// Part B of the identity test: whole builds, and everything the modules say about one.
//
// A build is made from its seed by one of nine families. Each family is there for code the others seldom reach, and
// the test asserts how often its builds got there (REACHED, below), so that a family cannot go quiet unnoticed.
import { EXISTING, HEX } from './frozen.js';
import { Findings, outcome, shared, untouched } from './compare.js';
import { random } from './random.js';

const HALF = 16,
  TOP = 96,
  BRICKS = EXISTING.filter((id) => /^b\d/.test(id)),
  PLATES = EXISTING.filter((id) => /^p\d/.test(id)),
  FLAT = EXISTING.filter((id) => /^(p|t|rp)/.test(id)),
  TALL = EXISTING.filter((id) => !FLAT.includes(id)),
  SIDED = EXISTING.filter((id) => /^[nhl]\d/.test(id)),
  SMALL = ['b11', 'p11', 't11', 'r11', 'rp11', 'c11', 'b12', 'p12', 't12', 's12', 'b22', 'p22'];

// The makers know the parts only through the oracle, so what they build does not depend on the side under test.
export function makers({ model }) {
  const size = (part, r) => model.dims({ part, r }),
    piece = (r, id, part, x, y, z, turn = r.int(4), color = r.pick(HEX)) => ({ id, part, x, y, z, r: turn, color });
  // Pieces dropped one after another onto whatever is beneath them, inside a square of the plate. None overlap.
  function heap(r, n, { half = 4, x: cx = 0, z: cz = 0, parts = EXISTING, colours = HEX, floor = 0, tag = 'p' } = {}) {
    const top = new Map(),
      out = [];
    for (let i = 0; i < n; i++) {
      const part = r.pick(parts),
        turn = r.int(4),
        s = size(part, turn);
      if (s.w > 2 * half || s.d > 2 * half) continue;
      const x = cx - half + r.int(2 * half - s.w + 1),
        z = cz - half + r.int(2 * half - s.d + 1),
        cells = [];
      if (x < -HALF || z < -HALF || x + s.w > HALF || z + s.d > HALF) continue;
      for (let i = x; i < x + s.w; i++) for (let k = z; k < z + s.d; k++) cells.push(i * 100 + k);
      const y = Math.max(...cells.map((k) => top.get(k) ?? floor));
      if (y + s.h > TOP) continue;
      for (const k of cells) top.set(k, y + s.h);
      out.push(piece(r, `${tag}${i}`, part, x, y, z, turn, r.pick(colours)));
    }
    return out;
  }
  // Courses laid close, each of parts of one height, so that a piece lies across several and carries several.
  function courses(
    r,
    n,
    { half = 3, x: cx = 0, z: cz = 0, colours = HEX, gaps = 0.1, parts: only = null, high = TOP } = {},
  ) {
    const out = [];
    for (let y = 0; out.length < n && y < high && y + 3 <= TOP;) {
      const h = only ? 1 : r.pick([3, 3, 1]),
        parts = only || r.pick([h === 3 ? TALL : FLAT, h === 3 ? TALL : FLAT, h === 3 ? BRICKS : PLATES]),
        full = new Set();
      for (let x = cx - half; x < cx + half; x++)
        for (let z = cz - half; z < cz + half; z++) {
          if (full.has(x * 100 + z) || r.chance(gaps)) continue;
          for (let tries = 0; tries < 6; tries++) {
            const part = r.pick(parts),
              turn = r.int(4),
              { w, d } = size(part, turn),
              cells = [];
            for (let i = x; i < x + w; i++) for (let k = z; k < z + d; k++) cells.push(i * 100 + k);
            if (x + w > cx + half || z + d > cz + half || cells.some((k) => full.has(k))) continue;
            for (const k of cells) full.add(k);
            out.push(piece(r, `c${out.length}`, part, x, y, z, turn, r.pick(colours)));
            break;
          }
        }
      y += h;
    }
    return out;
  }
  // A post, and on its top a tree of pieces that hold each other by their sides and by nothing else.
  function tree(r, n, { x = 0, z = 0, tag = 'g' } = {}) {
    const tall = 1 + r.int(3),
      out = Array.from({ length: tall }, (_, i) => piece(r, `${tag}post${i}`, 'b11', x, 3 * i, z)),
      grown = [piece(r, `${tag}0`, r.pick(['n11a', 'h11a', 'n22a', 'h22a', 'l22g', 'l11g']), x, 3 * tall, z)];
    for (let tries = 0; tries < 30 * n && grown.length < n; tries++) {
      const to = model.bounds(r.pick(grown)),
        part = r.pick(SIDED),
        turn = r.int(4),
        s = size(part, turn),
        along = r.chance(0.5),
        far = r.chance(0.5),
        px = along ? to.x - s.w + 1 + r.int(to.w + s.w - 1) : far ? to.x2 : to.x - s.w,
        pz = along ? (far ? to.z2 : to.z - s.d) : to.z - s.d + 1 + r.int(to.d + s.d - 1),
        b = piece(r, `${tag}${grown.length}`, part, px, to.y, pz, turn),
        a = model.bounds(b);
      if (a.x < -HALF || a.z < -HALF || a.x2 > HALF || a.z2 > HALF) continue;
      if ([...out, ...grown].some((o) => model.overlap(a, model.bounds(o)))) continue;
      if (grown.some((o) => model.side(b, o) === 'grip')) grown.push(b);
    }
    for (const b of grown.filter(() => r.chance(0.25)))
      out.push(piece(r, `${tag}cap${b.id}`, r.pick(['p11', 'b11', 't11']), b.x, b.y + 3, b.z));
    return [...out, ...grown];
  }
  // Two posts with a long brick across them, and pieces hanging in chains under the span. A smooth one cannot hang.
  function span(r, x, z, tag) {
    const length = r.pick([4, 6, 8]),
      tall = 2 + r.int(3),
      out = [];
    for (const px of [x, x + length - 1])
      for (let i = 0; i < tall; i++) out.push(piece(r, `${tag}post${px}.${i}`, 'b11', px, 3 * i, z));
    out.push(piece(r, `${tag}span`, `b1${length}`, x, 3 * tall, z, r.pick([0, 2])));
    for (let hx = x + 1; hx < x + length - 1; hx++)
      for (let links = r.int(4), y = 3 * tall; links > 0; links--) {
        const part = r.pick(['b11', 'p11', 'r11', 'rp11', 'c11', 't11', 'n11a', 'h11a']);
        y -= size(part, 0).h;
        if (y < 1) break;
        out.push(piece(r, `${tag}hung${hx}.${y}`, part, hx, y, z));
      }
    return out;
  }
  // A long piece reaching out from a post, by three studs to seven, sometimes held down by a piece on its near end.
  function arm(r, x, z, tag) {
    const part = r.pick(['b14', 'p14', 'b16', 'p16', 'b16', 'b18', 't14']),
      back = r.pick([0, 0, 1, 2]),
      out = [piece(r, `${tag}foot`, r.pick(['b11', 'b12', 't11']), x + 2, 0, z, 0)],
      y = size(out[0].part, 0).h;
    out.push(piece(r, `${tag}arm`, part, x + 2 - back, y, z, r.pick([0, 2])));
    if (r.chance(0.3)) out.push(piece(r, `${tag}load`, r.pick(['b11', 't11']), x + 2, y + size(part, 0).h, z));
    return out;
  }
  // Two groups in the air that each rest on a tile of the other, so that neither can fall by itself.
  function hooks(r, x, z, y, tag) {
    const at = (name, part, dx, dy) => piece(r, tag + name, part, x + dx, y + dy, z, 0);
    return [
      ...[at('a0', 'p13', 0, 0), at('a1', 'b11', 0, 1), at('a2', 'b11', 0, 4), at('a3', 'p14', 0, 7)],
      ...[at('a4', 't11', 2, 1), at('b0', 'p13', 2, 2), at('b1', 'b11', 3, 3), at('b2', 't11', 3, 6)],
    ];
  }
  // Heights pulled apart, more so the higher a piece stands, which leaves layers of it in the air and overlaps none.
  function apart(r, bricks) {
    const cuts = r.several([1, 2, 3, 4, 5, 6, 7, 9, 10, 12, 15], 1 + r.int(4)).map((y) => [y, 1 + r.int(6)]),
      lift = (y) => cuts.reduce((sum, [from, by]) => sum + (y >= from ? by : 0), 0),
      out = bricks.map((b) => ({ ...b, y: b.y + lift(b.y) }));
    return out.every((b) => b.y + size(b.part, b.r).h <= TOP) ? out : bricks;
  }
  const some = (r, list) => r.several(list, 1 + r.int(4)),
    without = (r, bricks, p) => bricks.filter(() => !r.chance(p));
  const families = {
    // A small square filled high in close courses: most pieces lie across several others and carry several.
    laid: (r) =>
      courses(r, 40 + r.int(60), { half: r.pick([2, 3, 4]), colours: some(r, HEX), gaps: r.pick([0, 0.1, 0.4]) }),
    // The same square filled piece upon piece, as it comes.
    dense: (r) => heap(r, 30 + r.int(70), { half: r.pick([2, 3, 4]), colours: some(r, HEX) }),
    // Up to the height limit, and then a piece or two pulled out from under it.
    tower(r) {
      const bricks = heap(r, 90, { half: r.pick([1, 2]), parts: SMALL, x: r.pick([-14, 0, 14]), z: r.pick([-14, 3]) });
      for (let i = 1 + r.int(3); i > 0; i--) bricks.splice(r.int(Math.min(bricks.length, 20)), 1);
      return bricks;
    },
    sideways: (r) => [
      ...tree(r, 4 + r.int(24), { x: r.pick([0, -8, 13]), z: r.pick([0, 9, -15]) }),
      ...(r.chance(0.4) ? heap(r, 12, { half: 2, x: 5, z: -12, tag: 'q' }) : []),
    ],
    hanging: (r) =>
      without(
        r,
        r.several([-15, -12, -9, -6, -4, -3, 0, 1, 5, 9, 15], 3 + r.int(6)).flatMap((z, i) => {
          return r.chance(0.5) ? span(r, r.int(25) - 16, z, `s${i}`) : arm(r, r.int(23) - 16, z, `a${i}`);
        }),
        r.pick([0, 0, 0.1]),
      ),
    // Layers and groups in the air, over a build that has lost pieces.
    broken: (r) =>
      apart(
        r,
        without(r, heap(r, 20 + r.int(40), { half: r.pick([3, 5, 8]) }), r.pick([0.05, 0.2, 0.4])).concat(
          tree(r, 5, { x: 12, z: 12 }),
        ),
      ),
    // Falling groups that hold each other up, with loose pieces above them and beneath.
    locked: (r) => [
      ...[-12, -4, 4].flatMap((z, i) => (r.chance(0.7) ? hooks(r, r.int(12) - 12, z, 5 + r.int(9), `k${i}`) : [])),
      ...heap(r, r.int(6), { half: 8, x: -8, z: 0, parts: ['p11', 't11'], tag: 'under' }),
      ...heap(r, r.int(12), { half: 8, x: -8, z: 0, floor: 30, tag: 'over' }),
    ],
    // Against the rim of the plate on two sides at once, sometimes with the topmost piece at the height limit.
    rim(r) {
      const bricks = heap(r, 10 + r.int(30), { half: 3, x: r.pick([-13, 13]), z: r.pick([-13, 13]) }),
        high = Math.max(...bricks.map((b) => b.y + size(b.part, b.r).h));
      return r.chance(0.5) ? bricks.map((b) => ({ ...b, y: b.y + (b.y > 2 ? TOP - high : 0) })) : bricks;
    },
    // A few hundred pieces over the whole plate, laid in courses or dropped.
    wide: (r) =>
      without(
        r,
        r.chance(0.5) ? courses(r, 200 + r.int(150), { half: HALF }) : heap(r, 200 + r.int(200), { half: HALF }),
        r.pick([0, 0.03]),
      ),
  };
  // The build a seed makes. Pieces are frozen, as they are in the model, some belong to a group or a pattern, and a
  // few carry a field no studio knows. The list is not in the order they were stacked in.
  function build(seed) {
    const r = random(seed),
      names = Object.keys(families),
      // The largest builds take a turn in three, so that the small ones, which cost less, are more of the total.
      family = names[seed % names.length] === 'wide' && seed % 3 ? 'laid' : names[seed % names.length],
      bricks = families[family](r).map((b) => {
        const group = r.chance(0.2) ? { assembly: r.pick(['g1', 'g2']) } : {},
          note = r.chance(0.03) ? { note: 'mine' } : {};
        return Object.freeze({ ...b, ...group, ...note });
      });
    for (let i = bricks.length - 1; i > 0; i--) {
      const j = r.int(i + 1);
      [bricks[i], bricks[j]] = [bricks[j], bricks[i]];
    }
    return { family, bricks, r };
  }
  // A piece to try in a build: most stand on, under or beside one of its pieces, some are out of bounds or unsound.
  function candidate(r, bricks) {
    const near = bricks.length && r.chance(0.9) ? r.pick(bricks) : { part: 'b11', x: r.int(33) - 17, y: 0, z: 0, r: 0 },
      a = model.bounds(near),
      part = r.chance(0.4) && SIDED.includes(near.part) ? r.pick(SIDED) : r.pick(EXISTING),
      turn = r.int(4),
      s = size(part, turn),
      x = a.x - s.w + r.int(a.w + s.w + 1),
      z = a.z - s.d + r.int(a.d + s.d + 1),
      y = r.pick([a.y2, a.y2, a.y, a.y, a.y - s.h, a.y + 1, a.y2 - s.h, 0]),
      b = { part, x, y, z, r: turn, color: r.pick(HEX) };
    if (!r.chance(0.05)) return b;
    return r.pick([
      { ...b, part: 'zzz' },
      { ...b, color: '#012345' },
      { ...b, r: 4 },
      { ...b, r: -1 },
      { ...b, r: 1.5 },
      { ...b, id: 'mine', note: 'mine' },
      { ...b, x: x + 0.5 },
      { ...b, y: 96 },
      { ...b, y: 97 - s.h },
      { ...b, y: -1 },
      { ...b, x: 17 - s.w },
      { ...b, z: -17 },
    ]);
  }
  // Whether one box stands over the other, whatever is between them.
  const meet = (a, b) => a.x < b.x2 && b.x < a.x2 && a.z < b.z2 && b.z < a.z2;
  // A few pieces close beside each other, some on the plate and some high above it, which pass, catch and land on one another as they fall.
  function clutter(r) {
    const out = [],
      wide = r.between(1, 3),
      high = r.pick([0, 0, 24, 70]),
      parts = [...SMALL, 'p13', 'p14', 't14', 'b13'];
    for (let i = 3 + r.int(7); i > 0; i--) {
      const y = r.chance(0.2) ? r.int(3) : 1 + r.int(12) + (r.chance(0.7) ? high : 0),
        at = [r.int(wide + 1), y, r.int(wide)],
        b = Object.freeze(piece(r, `p${i}`, r.pick(r.chance(0.5) ? SIDED : parts), ...at)),
        a = model.bounds(b);
      if (!out.some((o) => model.overlap(a, model.bounds(o)) || model.side(b, o) === 'clash')) out.push(b);
    }
    return out;
  }
  // Whether a piece may stand among these.
  const judge = new model.Model(),
    fits = (b, others) => !judge.fits(b, null, others);
  return { build, clutter, candidate, heap, tree, courses, size, box: model.bounds, meet, fits };
}

const PARAMETERS = [
    [],
    [{ name: 'n', expr: '3' }],
    [
      { name: 'late', expr: 'n * 2' },
      { name: 'n', expr: '2' },
      { name: 'n', expr: '1' },
      { name: 'min', expr: '1' },
      { name: 'loop', expr: 'pool' },
      { name: 'pool', expr: 'loop + 1' },
    ],
  ],
  FEATURE = { id: 'row', name: 'Row', count: 'n', x: '2', y: '0', z: '0' };

// Everything a side says about a list of pieces. `asks` holds what to try in it, made once for both sides.
export function questions(lib, bricks, asks) {
  const { model, connect, check, steps, cad, bom } = lib,
    index = model.columns(bricks),
    held = model.heldSet(bricks, index),
    edges = connect.graph(bricks),
    settled = model.settle(bricks),
    fitter = new model.Model();
  fitter.bricks = bricks;
  return {
    index,
    each: bricks.map((b) => ({
      bounds: model.bounds(b),
      faces: model.sideFaces(b),
      contacts: model.contacts(b, index),
      holders: model.holders(b, index),
      neighbours: model.neighbours(b, index),
      connectors: connect.worldConnectors(b),
    })),
    // The order this set was filled in shows nowhere (its callers ask only what is in it), so it is read in the order
    // of the list.
    held: [held.size, bricks.map((b) => held.has(b))],
    edges,
    joined: connect.components(bricks, edges),
    touching: connect.components(bricks, edges, () => true),
    connected: asks.some.map((b) => connect.connectedTo(b.id, bricks)),
    // A piece that did not fall is the object it was, one that did is new and frozen, and where nothing falls the very
    // list handed in comes back.
    settled,
    kept: [settled.bricks === bricks, settled.bricks.map((b, i) => b === bricks[i])],
    frozen: settled.bricks.map(Object.isFrozen),
    after: check.diagnose(settled.bricks),
    fits: asks.candidates.map(([b, ignore]) => [fitter.fits(b), fitter.fits(b, ignore)]),
    diagnosed: asks.designs.map((design) => check.diagnose(bricks, design)),
    steps: [
      steps.buildSteps(bricks),
      steps.buildSteps(bricks, { perStep: 1 + (bricks.length % 5) }),
      steps.buildSteps(settled.bricks),
    ],
    list: bom.partsList(bricks),
    csv: bom.partsCsv(bricks),
    box: cad.boxOf(bricks),
    // The groups a hand moves, turns, mirrors and repeats.
    transforms: asks.groups.map((list) => [
      cad.boxOf(list),
      cad.moved(list, { x: 2, y: 1, z: -3 }),
      cad.moved(list, { z: 1 }),
      cad.rotated(list),
      cad.mirrored(list, 'x'),
      cad.mirrored(list, 'z'),
      cad.mirrored(list, 'x', { plane: 2 }),
      cad.mirrored(list, 'z', { plane: -1.5 }),
      cad.arrayed(list, 3, { x: 4, y: 1, z: -2 }),
      cad.circled(list, 2, { x: 1, z: -1 }),
      cad.circled(list, 4, {}),
    ]),
    measured: asks.pairs.map(([a, b]) => cad.measure(a, b)),
  };
}
// Asks both sides everything about one list of pieces. The pieces are frozen, and the list and the questions are held
// afterwards to what they were: a module may not sort, freeze or fill in what it was given, nor hand it out as its own.
export function askBoth(findings, libs, where, bricks, asks) {
  const before = [...bricks],
    [want, got] = libs.map((lib) => {
      const given = structuredClone(asks),
        said = questions(lib, bricks, given);
      return { said, given, shares: shared([said.diagnosed, said.transforms], given) };
    });
  findings.check(where, want.said, got.said);
  findings.check(`${where}, what became of the questions`, [want.given, want.shares], [got.given, got.shares]);
  findings.check(`${where}, whether the list is what it was`, true, untouched(before, bricks));
  return want.said;
}
export function asksOf(r, { candidate }, bricks, candidates = 24) {
  const some = r.several(bricks, 3);
  return {
    some,
    candidates: Array.from({ length: candidates }, () => [
      candidate(r, bricks),
      bricks.length ? r.pick(bricks).id : null,
    ]),
    designs: [
      undefined,
      {
        parameters: r.pick(PARAMETERS),
        features: [
          { ...FEATURE, sources: some.map((b) => b.id) },
          { ...FEATURE, id: 'far', name: 'Far', count: 'late', x: '1.5', sources: ['gone'] },
          // Nothing is wrong with this one but that its pieces are gone, which is not held against it.
          { ...FEATURE, id: 'lost', name: 'Lost', count: '2', sources: ['gone', ...some.map((b) => b.id), 'gone'] },
        ],
      },
    ],
    groups: [some, r.several(bricks, 8), bricks.slice(0, 1)].filter((list) => list.length),
    pairs: some.map((a) => [a, r.pick(bricks)]),
  };
}
// The build as a project file, with a pattern some of whose copies are in it, and what opening it gives.
export function documentOf(r, { model, params }, bricks) {
  const m = new model.Model(),
    sound = [],
    index = new Map();
  // The pieces that a file may hold together. A pair whose side studs clash is allowed in a list but not in a file.
  for (const b of bricks) {
    if (m.fits(b, null, model.neighbours(b, index))) continue;
    sound.push(b);
    for (const [k, list] of model.columns([b])) index.set(k, [...(index.get(k) || []), ...list]);
  }
  const doc = {
    format: 'bricklab',
    version: 2,
    name: 'From a seed',
    bricks: sound,
    assemblies: [{ id: 'g0', name: 'Outer' }, { id: 'g1', name: 'Inner', parent: 'g0' }, { id: 'g2' }],
    note: 'unknown to every studio',
  };
  if (sound.length && r.chance(0.7)) {
    // Half the patterns stand on the plate, where a fall elsewhere leaves them be.
    const flat = r.chance(0.5) ? sound.filter((b) => b.y === 0) : [],
      source = r.pick(flat.length ? flat : sound),
      f = {
        ...FEATURE,
        sources: [source.id],
        x: r.pick(['0', '4', '-3']),
        y: flat.length ? '0' : r.pick(['3', '9']),
        z: r.pick(['4', '6']),
      },
      copies = params.patternCopies(f, [source], { n: 3 }).copies.map((c) => ({ ...c }));
    if (copies.every((c) => !m.fits(c, null, model.neighbours(c, index)))) {
      doc.parameters = [{ name: 'n', expr: '3', unit: 'copies' }];
      doc.features = [f];
      doc.bricks = [...sound, ...copies];
    }
  }
  return doc;
}

export const REACHED = {
  pieces: 1200,
  'on two pieces or more': 120,
  'beside a side grip': 100,
  'hanging from the piece above': 80,
  'builds where pieces fall': 15,
  'pieces that fall': 250,
  'groups that fall only together': 5,
  'files with a pattern': 10,
  'patterns a fall dissolves': 3,
  'patterns that stay after one': 3,
  'Space is occupied': 400,
  'Outside the build plate': 150,
  'Invalid brick': 20,
  'Side studs need a matching hole or open space.': 50,
  floating: 25,
  loose: 20,
  weak: 30,
  cantilever: 4,
  separate: 40,
  parameter: 30,
  pattern: 40,
};
export function builds(oracle, live, seeds) {
  const findings = new Findings(),
    tools = makers(oracle),
    count = Object.fromEntries(Object.keys(REACHED).map((k) => [k, 0]));
  for (const seed of seeds) {
    if (findings.enough) break;
    const { family, bricks, r } = tools.build(seed),
      where = `  B. seed ${seed}, ${family}, ${bricks.length} pieces`,
      want = askBoth(findings, [oracle, live], where, bricks, asksOf(r, tools, bricks));
    const doc = documentOf(r, oracle, bricks),
      opened = [false, true].map((gravity) => {
        const [w, g] = [oracle, live].map((lib) => outcome(() => lib.model.validateProject(doc, { gravity })));
        findings.check(`${where}, opened as a file with gravity ${gravity ? 'on' : 'off'}`, w, g);
        return w.returned;
      });
    tally(count, want, bricks);
    if (doc.features) count['files with a pattern']++;
    if (
      doc.features &&
      opened[1] &&
      opened[1].bricks.some((b, i) => b !== opened[0].bricks[i] && b.y !== opened[0].bricks[i].y)
    )
      count[opened[1].features ? 'patterns that stay after one' : 'patterns a fall dissolves']++;
    if (family === 'locked') {
      const kids = bricks.filter((b) => /^k\d(a0|b0)$/.test(b.id)),
        down = new Map(want.settled.bricks.map((b) => [b.id, b.y]));
      count['groups that fall only together'] += kids.filter((b) => down.get(b.id) < b.y).length / 2;
    }
  }
  return { findings, count };
}
function tally(count, said, bricks) {
  const add = (what, n = 1) => {
    if (what in count) count[what] += n;
  };
  add('pieces', bricks.length);
  said.each.forEach(({ contacts, holders }) => {
    if (contacts.below.size > 1) add('on two pieces or more');
    if (contacts.beside.size) add('beside a side grip');
    if (!contacts.below.size && holders.some((o) => contacts.above.has(o))) add('hanging from the piece above');
  });
  if (said.settled.fallen) add('builds where pieces fall');
  add('pieces that fall', said.settled.fallen);
  for (const answers of said.fits) for (const err of answers) add(err);
  for (const list of said.diagnosed) for (const f of list) add(f.code);
}

// What a build made at random seldom has, laid out: a long piece on one post or two, at every turn, with the post at
// every place under it, bare and with a piece on top to hold it down; more of one kind than a list has had to count;
// more or less to a step than it comes with; and hands that leave out what they do not use.
export function laidOut({ model, check, steps, bom, cad }) {
  const piece = (id, part, x, y, z, r = 0, color = HEX[0]) => Object.freeze({ id, part, x, y, z, r, color }),
    long = ['b16', 'b18', 'p16', 'b26', 'p66'].flatMap((part) =>
      [0, 1, 2, 3].flatMap((r) => {
        const { w, d, h } = model.dims({ part, r }),
          at = (i, y, id, of) => (w > d ? piece(id, of, i, y, 0) : piece(id, of, 0, y, i));
        return Array.from({ length: Math.max(w, d) }, (_, i) => [
          [at(i, 0, 'foot', 'b11'), piece('long', part, 0, 3, 0, r)],
          [at(i, 0, 'foot', 'b11'), at(i + 1, 0, 'next', 'b11'), piece('long', part, 0, 3, 0, r)],
          [at(i, 0, 'foot', 'b11'), piece('long', part, 0, 3, 0, r), at(i, 3 + h, 'pin', 'p11')],
        ]).flat();
      }),
    ),
    row = [0, 3, 6, 9, 12].flatMap((y) =>
      Array.from({ length: 10 }, (_, x) => piece(`${y}.${x}`, 'b11', x, y, 0, 0, HEX[x < 9 ? 0 : 1])),
    ),
    many = Array.from({ length: 1234 }, (_, i) => piece(`m${i}`, 'p11', 0, i, 0)),
    some = [piece('a', 'b24', 3, 0, -5, 1), piece('b', 's12', 5, 3, -5)];
  return {
    long: long.map((bricks) => check.diagnose(bricks)),
    steps: [undefined, 1, 2.5, 7.9, 8, 9, 10, 12, Infinity].map((perStep) => steps.buildSteps(row, { perStep })),
    many: [bom.partsList(many), bom.partsCsv(many)],
    hands: [
      ...[{}, { x: 3 }, { y: 1 }, { z: -2 }].flatMap((by) => [cad.moved(some, by), cad.arrayed(some, 3, by)]),
      ...['x', 'z'].flatMap((axis) => [0, null, undefined, 1].map((plane) => cad.mirrored(some, axis, { plane }))),
      ...[{}, { x: 1 }, { z: 1 }].map((centre) => cad.circled(some, 4, centre)),
    ],
  };
}

// Small falls, many of them, asked only where everything comes to rest. Which pieces fall as one, and in what order,
// shows only when a piece meets something half way down, such as a side hole it passes on the way. That is rare in
// builds made at random, about one in nine thousand, so four that a search turned up are always among them.
const CAUGHT = [
  [
    ['t22', 2, 6, 1, 2],
    ['n12o', 3, 11, 0, 1],
    ['n12o', 1, 2, 2, 3],
    ['h22a', 1, 7, 1, 0],
    ['b11', 1, 1, 0, 3],
  ],
  [
    ['p14', 1, 2, 1, 0],
    ['p14', 2, 11, 0, 3],
    ['p14', 2, 1, 1, 1],
    ['p13', 1, 6, 0, 1],
    ['t22', 0, 1, 1, 0],
    ['l11r', 2, 5, 0, 2],
  ],
  [
    ['s12', 2, 2, 1, 1],
    ['b22', 0, 4, 0, 2],
    ['t14', 0, 3, 0, 3],
    ['n12o', 1, 11, 0, 0],
    ['p13', 1, 3, 0, 2],
    ['t12', 1, 7, 1, 1],
    ['b22', 2, 5, 0, 1],
  ],
  [
    ['p12', 1, 3, 1, 2],
    ['t22', 2, 2, 1, 1],
    ['l12e', 1, 9, 1, 0],
    ['p22', 2, 8, 1, 2],
    ['t11', 2, 12, 0, 3],
    ['h11o', 0, 3, 0, 0],
    ['p12', 1, 2, 0, 1],
    ['l12e', 0, 10, 0, 0],
  ],
];
export function falls(oracle, live, seeds) {
  const findings = new Findings(),
    { clutter } = makers(oracle),
    compare = (where, bricks) =>
      findings.check(
        () => `  B. ${where}: ${JSON.stringify(bricks)}`,
        oracle.model.settle(bricks),
        live.model.settle(bricks),
      );
  CAUGHT.forEach((list, i) =>
    compare(
      `the fall of case ${i}`,
      list.map(([part, x, y, z, r], k) => Object.freeze({ id: `p${k}`, part, x, y, z, r, color: HEX[0] })),
    ),
  );
  for (const seed of seeds) if (!findings.enough) compare(`the fall of clutter ${seed}`, clutter(random(seed)));
  return { findings };
}
