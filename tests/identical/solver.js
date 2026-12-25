// Part C of the identity test: where a piece goes when the pointer lands somewhere, and why.
//
// The points are taken on a grid of quarter studs, so that spots at the same distance from the pointer are common:
// which of them wins is part of the answer. `explain` is not exported by snap.js; its text is the `why` of a result.
import { EXISTING, HEX } from './frozen.js';
import { Findings, outcome, untouched } from './compare.js';
import { random } from './random.js';
import { makers } from './builds.js';

const SIDED = EXISTING.filter((id) => /^[nhl]\d/.test(id));

// A pointer that lands on one of the six faces of a piece, a little out from it or in, or on the plate, or past it.
function pointer(r, { model }, bricks) {
  const target = bricks.length && r.chance(0.85) ? r.pick(bricks) : null;
  if (!target) return { target, point: { x: r.between(-70, 70) / 4, y: 0, z: r.between(-70, 70) / 4 } };
  const a = model.bounds(target),
    off = r.pick([0, 0, 0.02, 0.1, 0.25, -0.02]),
    along = (from, to) => from + r.int((to - from) * 4 + 1) / 4,
    point = { x: along(a.x, a.x2), y: along(a.y, a.y2) * model.UNIT, z: along(a.z, a.z2) };
  r.pick([
    () => (point.y = a.y2 * model.UNIT + off),
    () => (point.y = a.y * model.UNIT - off),
    () => (point.x = a.x - off),
    () => (point.x = a.x2 + off),
    () => (point.z = a.z - off),
    () => (point.z = a.z2 + off),
  ])();
  return { target, point };
}
function request(r, lib, bricks) {
  const { target, point } = pointer(r, lib, bricks),
    sided = target && SIDED.includes(target.part);
  return {
    part: r.chance(sided ? 0.7 : 0.15) ? r.pick(SIDED) : r.pick(EXISTING),
    r: r.int(4),
    color: r.pick(HEX),
    target,
    point,
    // The piece in the hand, when one is being moved: the solver looks past it.
    ignore: bricks.length > 1 && r.chance(0.3) ? r.pick(bricks.filter((b) => b !== target)).id : null,
    offset: r.pick([0, 0, 0, 0, 0, 0, 1, 3, -1, -4]),
    raw: r.chance(0.1),
  };
}

// Asks one side, with a request of its own. The target is that side's own piece, as it now stands. With the answer comes
// whether the build and the request are as they were: a pointer that only moves may not change the document.
function answered({ model, snap }, m, ask) {
  const before = [...m.bricks],
    given = structuredClone({ ...ask, target: null });
  given.target = (ask.target && m.piece(ask.target.id)) || null;
  const answer = snap.solve(m, given),
    spot = { part: ask.part, color: ask.color, ...answer.spot };
  return {
    anchor: model.anchor(given.target, given.point, model.part(ask.part), ask.r),
    answer,
    valid: m.valid(spot, given.ignore),
    fits: m.fits(spot, given.ignore),
    given,
    left: [untouched(before, m.bricks), m.revision, m.supportPasses, m.past.length],
  };
}
// One edit to the build in the middle of the asking. What was asked last is then asked once more.
function edit(r, list) {
  const b = r.pick(list),
    x = b.x + r.pick([-1, 1]);
  return r.pick([(m) => m.remove(b.id), (m) => m.update(b.id, { x }), (m) => m.undo(), (m) => m.redo()]);
}

export const REACHED = {
  'as pointed': 180,
  slid: 180,
  'turned to grip': 8,
  refused: 180,
  'one stud': 80,
  'several pieces': 35,
  'in holes': 30,
  'smooth top': 20,
  'On the plate': 80,
  'Floating:': 60,
  'Nothing is holding this up.': 45,
};
export function solver(oracle, live, seeds, each = 40) {
  const findings = new Findings(),
    tools = makers(oracle),
    count = Object.fromEntries(Object.keys(REACHED).map((k) => [k, 0]));
  for (const seed of seeds) {
    if (findings.enough) break;
    const gravity = seed % 2 === 0,
      { family, bricks } = tools.build(seed * 31),
      r = random(seed),
      // The build goes in the way the studio's own edits do, so that with gravity on it is known to rest.
      models = [oracle, live].map(({ model }) => {
        const m = new model.Model({ gravity });
        m.transaction(() => (m.bricks = [...bricks]));
        return m;
      });
    let list = models[0].bricks,
      ask = null;
    findings.check(`  C. seed ${seed}, the build the solver is asked about`, list, models[1].bricks);
    for (let i = 0; i < each; i++) {
      if (i % 8 === 7 && list.length) {
        const change = edit(r, list),
          did = models.map((m) => outcome(() => change(m)));
        findings.check(`  C. seed ${seed}, the edit before ask ${i}`, ...did);
        list = models[0].bricks;
      } else ask = request(r, oracle, list);
      const [want, got] = [oracle, live].map((lib, k) => outcome(() => answered(lib, models[k], ask)));
      findings.check(
        () => `  C. seed ${seed}, ${family}, gravity ${gravity ? 'on' : 'off'}, ask ${i}: ${JSON.stringify(ask)}`,
        want,
        got,
      );
      if (want.returned) tally(count, want.returned.answer);
    }
  }
  byHand(findings, [oracle, live]);
  return { findings, count };
}
// Large parts put down on a floor of studs and tiles with posts in the way, and side pieces among others of their
// kind: the spots that compete differ by a stud or two of grip, or by a turn, and nothing else.
const LARGE = ['p66', 'p44', 'b26', 'p26', 'b24', 'p24', 'b18', 't24', 's24'],
  FLOOR = ['p22', 'p22', 'p44', 'p24', 't22', 't24', 'tr22', 'p12', 't12', 'p11'];
function crowd(r, tools) {
  const sided = r.chance(0.5),
    floor = tools.courses(r, 12 + r.int(20), { half: 4, gaps: 0.05, parts: FLOOR, high: 1 }),
    out = sided ? [] : [...floor];
  for (let tries = 0; tries < 60 && out.length < floor.length + 5; tries++) {
    const b = { ...tools.candidate(r, []), part: r.pick(sided ? SIDED : ['b11', 'b22', 'p12', 't11']) };
    Object.assign(b, { id: `q${tries}`, x: r.between(-4, 3), z: r.between(-4, 3), y: sided ? 0 : 1, r: r.int(4) });
    if (tools.fits(b, out)) out.push(Object.freeze(b));
  }
  return { sided, bricks: out };
}
// Seeds of crowds where a piece with side holes grips only once it is turned, which is one in four hundred.
const TURNED = [168, 189];
export function crowds(oracle, live, seeds, each = 12) {
  const findings = new Findings(),
    tools = makers(oracle);
  for (const seed of new Set([...TURNED, ...seeds])) {
    if (findings.enough) break;
    const r = random(seed),
      { sided, bricks } = crowd(r, tools),
      gravity = r.chance(0.3),
      models = [oracle, live].map(({ model }) => {
        const m = new model.Model({ gravity });
        m.transaction(() => (m.bricks = [...bricks]));
        return m;
      });
    for (let i = 0; i < each; i++) {
      const { target, point } = pointer(r, oracle, models[0].bricks),
        ask = { part: r.pick(sided ? SIDED : LARGE), r: r.int(4), color: HEX[0], target, point },
        [want, got] = [oracle, live].map((lib, k) => outcome(() => answered(lib, models[k], ask)));
      findings.check(() => `  C. crowd ${seed}, ask ${i}: ${JSON.stringify(ask)}`, want, got);
    }
  }
  return { findings };
}
// Builds laid out by hand, for choices that points taken at random do not come to.
function byHand(findings, libs) {
  const piece = (id, part, x, y, z) => Object.freeze({ id, part, x, y, z, r: 0, color: HEX[0] }),
    ask = (what, bricks, gravity, wants) => {
      const models = libs.map(({ model }) => {
        const m = new model.Model({ gravity });
        m.transaction(() => (m.bricks = [...bricks]));
        return m;
      });
      for (const { target, ...want } of wants) {
        const [w, g] = libs.map((lib, k) =>
          outcome(() => answered(lib, models[k], { color: HEX[1], target: models[k].piece(target), ...want })),
        );
        findings.check(`  C. ${what}: ${JSON.stringify(want)}`, w, g);
      }
    },
    walls = [
      { x: 0, y: 1.8, z: 0.5 },
      { x: 1, y: 2.3, z: 0.5 },
      { x: 0.5, y: 1.8, z: 0 },
      { x: 0.5, y: 2.3, z: 1 },
    ];
  // Every part, straight and turned, pushed against the walls of a post that carries a shelf: what fits under the
  // shelf hangs from it, or is smooth and would fall.
  ask(
    'under a shelf',
    [piece('foot', 'b11', 0, 0, 0), piece('post', 'h11a', 0, 3, 0), piece('shelf', 'p66', -2, 6, -2)],
    true,
    EXISTING.flatMap((part) => [0, 1].flatMap((r) => walls.map((point) => ({ part, r, point, target: 'post' })))),
  );
  // Beside a wall, with the spot pointed at taken and every lift above it blocked: what is left is a spot in the air a
  // stud away and one on a stud three times as far, and what it costs to float decides between them by a hair.
  ask(
    'in the air or on a far stud',
    [
      ...[0, 3, 6, 9].map((y) => piece(`wall${y}`, 'b11', 0, y, 0)),
      piece('taken', 'b11', -1, 6, 0),
      ...[10, 12, 14, 16].map((y) => piece(`lid${y}`, 'p11', -1, y, 0)),
      piece('stud', 'p11', -3, 8, 2),
    ],
    false,
    [0.25, 0.75].map((z) => ({ part: 'b11', r: 0, point: { x: 0, y: 3, z }, target: 'wall6' })),
  );
  // Put on top of a piece that stands on the one in the hand: nothing holds it any more, and the studs it would lock
  // onto are marked all the same.
  ask(
    'on what the piece in the hand holds up',
    [piece('hand', 'b22', 0, 0, 0), piece('rider', 'b22', 0, 3, 0), piece('beside', 'b22', 2, 0, 0)],
    true,
    ['b22', 'p11', 't12'].flatMap((part) =>
      [false, true].map((raw) => ({
        ...{ part, r: 0, point: { x: 1, y: 2.4, z: 1 }, target: 'rider', ignore: 'hand' },
        raw,
      })),
    ),
  );
  // Pointed at past the rim of the plate on every side, where the spot at the rim is taken: the solver comes back to
  // the rim before it looks around, so it finds the top of what stands there.
  const past = [-17.75, -16.5, 0.5, 16.25, 17.5, 19.5];
  ask(
    'past the rim',
    [
      ...[-15, -6, 0, 6, 15].flatMap((at, i) => [
        ...[piece(`left${i}`, 'b11', -16, 0, at), piece(`right${i}`, 'b11', 15, 0, at)],
        ...(Math.abs(at) < 15 ? [piece(`back${i}`, 'b11', at, 0, -16), piece(`front${i}`, 'b11', at, 0, 15)] : []),
      ]),
      ...[piece('corner0', 'b11', -16, 0, -16), piece('corner1', 'b11', 15, 0, -16)],
    ],
    false,
    ['b11', 'p12', 'n12o'].flatMap((part) =>
      past.flatMap((x) => past.map((z) => ({ part, r: 1, point: { x, y: 0, z } }))),
    ),
  );
}
function tally(count, { ok, why, snapped, turned }) {
  count[!ok ? 'refused' : turned ? 'turned to grip' : snapped ? 'slid' : 'as pointed']++;
  if (/ 1 stud /.test(why)) count['one stud']++;
  if (/ pieces/.test(why)) count['several pieces']++;
  for (const text of ['in holes', 'smooth top', 'On the plate', 'Floating:', 'Nothing is holding this up.'])
    if (why.includes(text)) count[text]++;
}

// The arithmetic around the pointer that no build comes into: the handle nearest to it, how far it has pulled one, and
// a position typed instead.
const TYPED = [
  ...['7', '-2', '+3', '~-1', ' 4 ', '24mm', '2 studs', '1 stud', '5 plates', '+16 mm', '3.2mm', '1.5', '.5', '6.4 mm'],
  ...[
    '',
    'x',
    '2 bricks',
    '1e3',
    '--1',
    '0',
    '-0',
    '+2 PLATES',
    '12.8MM',
    '8.4mm',
    '3.1 mm',
    '2.95',
    '4.0001',
    '4.000005',
    '4.0000005',
    '3.99999',
    '-7.6mm',
    '~ 8mm',
    '2 studs 1',
    '1.0000001',
  ],
];
export function pointing({ cad }, seeds) {
  const handles = [
    { id: 'x', points: [0, 40, 80].map((x) => ({ x, y: 0 })) },
    { id: 'y', points: [0, 60].map((y) => ({ x: 0, y })) },
    {
      id: 'ring',
      points: [0, 1, 2, 3, 4].map((i) => ({ x: 30 + 20 * [1, 0, -1, 0, 1][i], y: 30 + 20 * [0, 1, 0, -1, 0][i] })),
    },
    { id: 'dot', points: [0, 0].map(() => ({ x: 70, y: 70 })) },
    { id: 'none', points: [] },
  ];
  // A ray turned from along the axis to well away from it, in steps close enough together to tell from which angle on
  // the answer is taken to mean something: about a hundredth of the ray's length off the axis.
  const off = [
      ...[0, 1e-6, 1e-4, 1e-3, 0.003, 0.005, 0.007, 0.009, 0.0099, 0.00995, 0.01, 0.01005],
      ...[0.0101, 0.011, 0.013, 0.02, 0.03, 0.05, 0.08, 0.1, 0.15, 0.3],
    ],
    near = off.flatMap((y) =>
      [1, -1, 40].map((x) =>
        cad.axisParam({ x: 0, y: 1, z: 2 }, { x, y: y * x, z: 0 }, { x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }),
      ),
    );
  return {
    near,
    handles,
    typed: TYPED.map((text) =>
      ['stud', 'plate'].map((unit) => [0, 5].map((now) => outcome(() => cad.parseNumber(text, now, unit)))),
    ),
    asked: seeds.map((seed) => {
      const r = random(seed),
        v = () => ({ x: r.between(-4, 4) / 2, y: r.between(-4, 4) / 2, z: r.between(-4, 4) / 2 }),
        [from, along, origin] = [v(), v(), v()];
      return [
        ...[{ x: 1, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }, { x: 0, y: 0, z: 2 }, along].map((axis) =>
          cad.axisParam(from, along, origin, axis),
        ),
        [6, 12, 40].map((near) => cad.pickHandle(handles, { x: r.between(-10, 90), y: r.between(-10, 90) }, near)),
        outcome(() => cad.circled([], seed % 6, {})),
      ];
    }),
  };
}
