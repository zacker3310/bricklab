// The steps that are shown: the builder's stored order where there is one, the automatic order where there is not, and
// every piece in exactly one step whatever is stored and however the build has changed since.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Session } from 'node:inspector';
import { readFileSync } from 'node:fs';
import { finishOf, starter } from '../dist/src/model.js';
import { buildSteps, tally } from '../dist/src/steps.js';
import { validInstructions } from '../dist/src/instructions.js';
import { planOf, resolveSteps, shownAt } from '../dist/src/step-plan.js';
import { VALID, dataOf } from './fixtures/index.js';
import { scene } from '../tools/perf-scene.mjs';

const CORAL = '#ef6454',
  SUNFLOWER = '#f4c747',
  LEAF = '#65a45b',
  VIEW = { position: [30, 26, 34], target: [0, 2.2, 0] };
const piece = (id, part, x, y, z, color = CORAL) => ({ id, part, x, y, z, r: 0, color });
// Two bricks side by side, one on the left of them and a plate on that. In automatic order it is three steps.
const STAIR = [
  piece('base-left', 'b22', -2, 0, -1),
  piece('base-right', 'b22', 0, 0, -1),
  piece('middle', 'b22', -2, 3, -1, SUNFLOWER),
  piece('cap', 'p22', -2, 6, -1, LEAF),
];
// Six bricks on top of each other, a at the bottom and f at the top, so in automatic order every step is one letter.
const TOWER = [...'abcdef'].map((id, i) => piece(id, 'b11', 0, 3 * i, 0));
// The builds that ship with the studio and its tests, and a small town.
const BUILDS = [
  ...VALID.map(({ file }) => [file, dataOf(file).bricks]),
  ['the Sunshine starter', starter('studio').bricks],
  ['the tower starter', starter('tower').bricks],
  ['Concorde', JSON.parse(readFileSync(new URL('../dist/builds/concorde.bricklab', import.meta.url), 'utf8')).bricks],
  ['a town of 200', scene(200).bricks],
];
// Frozen all the way down, so that writing to it throws.
function frozen(value) {
  if (value && typeof value === 'object') Object.values(Object.freeze(value)).forEach(frozen);
  return value;
}
const shown = (steps, bricks = TOWER, options) => resolveSteps(frozen(bricks), frozen({ steps }), options);
// A list in short: the pieces of each step, after `s:` where they are a step of sub-build s and after `+s` where it
// joins.
const brief = (list) =>
  list.map((s) => (s.attach ? `+${s.attach} ` : s.sub ? `${s.sub}: ` : '') + s.ids.join(' ') + (s.auto ? ' auto' : ''));
const plain = (list) => list.map(({ ids, y, parts }) => ({ ids, y, parts }));

// Mulberry32, as in tests/steps-oracle.test.js: the same numbers from a seed on every machine.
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

const KEYS = 'ids y parts sub attach name note at camera auto extra ahead behind'.split(' ');
// What is true of every list of steps, whatever is stored.
function sound(bricks, list, where) {
  const byId = new Map(bricks.map((b) => [b.id, b])),
    placed = [],
    joins = new Map(list.flatMap((s, i) => (s.attach ? [[s.attach, i]] : [])));
  list.forEach((s, i) => {
    const here = `${where}, step ${i + 1}`,
      pieces = s.ids.map((id) => byId.get(id)),
      parts = [];
    assert.deepEqual(Object.keys(s), KEYS, here);
    assert.ok(s.ids.length, `${here} is empty`);
    assert.ok(pieces.every(Boolean), `${here} names a piece that is not in the build`);
    assert.equal(s.y, Math.min(...pieces.map((b) => b.y)), `${here}: its height`);
    if (s.at !== null) assert.ok(s.note && s.ids.includes(s.at), `${here}: its pointer`);
    if (s.behind) assert.equal(i, list.length - 1, `${here}: only the last step has records behind it`);
    if (s.attach) {
      const mine = list.slice(0, i).filter((o) => o.sub === s.attach);
      assert.deepEqual(
        s.ids,
        mine.flatMap((o) => o.ids),
        `${here}: a join brings the pieces of its sub-build`,
      );
      assert.equal(joins.get(s.attach), i, `${here}: ${s.attach} joins twice`);
      assert.deepEqual([s.parts, s.sub, s.auto], [[], null, false], here);
      assert.ok(typeof s.name === 'string' && s.name, `${here}: a sub-build has a name`);
      return;
    }
    for (const b of pieces) {
      const finish = finishOf(b),
        same = parts.find((p) => p.part === b.part && p.color === b.color && p.finish === finish);
      if (same) same.qty++;
      else parts.push({ part: b.part, color: b.color, ...(finish && { finish }), qty: 1 });
    }
    assert.deepEqual(s.parts, parts, `${here}: its parts`);
    placed.push(...s.ids);
    if (s.sub) assert.ok(joins.get(s.sub) > i, `${here}: ${s.sub} joins the build after its last step`);
    assert.equal(s.name, s.sub ? list[joins.get(s.sub)].name : null, `${here}: its name`);
    if (s.auto) assert.deepEqual([s.sub, s.note, s.camera, s.extra], [null, null, null, null], here);
  });
  assert.equal(placed.length, bricks.length, `${where}: a piece is in no step or in two`);
  assert.deepEqual(new Set(placed), new Set(byId.keys()), where);
  const tail = list.findIndex((s) => s.auto);
  if (tail >= 0)
    assert.ok(
      list.slice(tail).every((s) => s.auto),
      `${where}: automatic steps come last`,
    );
}

test('the parts of a step are counted by part and colour, in the order they come', () => {
  assert.deepEqual(tally([]), []);
  assert.deepEqual(tally([STAIR[2], STAIR[0], STAIR[3], STAIR[1]]), [
    { part: 'b22', color: SUNFLOWER, qty: 1 },
    { part: 'b22', color: CORAL, qty: 2 },
    { part: 'p22', color: LEAF, qty: 1 },
  ]);
  for (const [name, bricks] of BUILDS) {
    const byId = new Map(bricks.map((b) => [b.id, b]));
    for (const s of buildSteps(bricks)) assert.deepEqual(tally(s.ids.map((id) => byId.get(id))), s.parts, name);
  }
});

// tests/steps-growth.test.js counts how often everything in steps.js runs and wants the same count every time. A short
// function that is called once a step drops out of that count when the engine builds it into its caller, at a moment
// that changes from run to run. So making the steps does not go through tally.
//
// V8 puts exact counters into a function when it first compiles it, and only while it is told to count. The functions of
// steps.js have run already by now, so the counting is done in a copy of the module that is loaded after it is turned on.
test('making the automatic steps does not call the function that counts parts for others', async () => {
  const session = new Session();
  session.connect();
  const ask = (command, params) => {
    let answer;
    // These commands are answered before post returns.
    session.post(`Profiler.${command}`, params, (error, result) => {
      assert.equal(error, null);
      answer = result;
    });
    return answer;
  };
  ask('enable');
  ask('startPreciseCoverage', { callCount: true, detailed: true });
  const STEPS = new URL('../dist/src/steps.js?counted', import.meta.url).href,
    calls = (work) => {
      ask('takePreciseCoverage');
      work();
      const script = ask('takePreciseCoverage').result.find((s) => s.url === STEPS);
      const found = script.functions.find((f) => f.functionName === 'tally');
      if (found) assert.ok(found.isBlockCoverage, 'counted by its own counters');
      return found?.ranges[0].count ?? 0;
    };
  try {
    const counted = await import(STEPS);
    assert.equal(
      calls(() => counted.tally(TOWER)),
      1,
      'a call is seen',
    );
    assert.equal(
      calls(() => counted.buildSteps(TOWER)),
      0,
    );
  } finally {
    ask('stopPreciseCoverage');
    session.disconnect();
  }
});

test('with nothing stored the steps are the automatic ones, each marked', () => {
  const none = [undefined, null, { steps: [] }, 'Glue it', { steps: ['one', 'two'] }, { steps: [{ ids: ['gone'] }] }];
  for (const [name, bricks] of [...BUILDS, ['nothing', []]])
    for (const instructions of none)
      for (const options of [undefined, { perStep: 3 }]) {
        const list = resolveSteps(frozen(bricks), frozen(instructions), options);
        assert.deepEqual(plain(list), buildSteps(bricks, options), name);
        assert.ok(
          list.every((s) => s.auto),
          name,
        );
        sound(bricks, list, name);
      }
  assert.deepEqual(resolveSteps(STAIR)[0], {
    ids: ['base-left', 'base-right'],
    y: 0,
    parts: [{ part: 'b22', color: CORAL, qty: 2 }],
    sub: null,
    attach: null,
    name: null,
    note: null,
    at: null,
    camera: null,
    auto: true,
    extra: null,
    ahead: null,
    behind: null,
  });
});

test('stored steps come in their order, without the pieces that are gone or in an earlier step', () => {
  const list = shown([
    { ids: ['c', 'gone', 'a', 'c', 7] },
    { ids: ['a'] },
    { ids: ['gone'], note: 'Press down' },
    { ids: ['b', 'a', 'f', 'e', 'd'] },
  ]);
  assert.deepEqual(brief(list), ['c a', 'b f e d']);
  sound(TOWER, list, 'four steps');
  // A piece that is taken out and put back is in its step again, as undo has it.
  const steps = [{ ids: ['a', 'b'] }, { ids: ['c'], note: 'Here', at: 'c' }, { ids: ['f', 'd', 'e'] }],
    without = TOWER.filter((b) => b.id !== 'c' && b.id !== 'd');
  assert.deepEqual(brief(shown(steps, without)), ['a b', 'f e']);
  assert.deepEqual(shown(steps), resolveSteps(TOWER, { steps }));
  assert.equal(shown(steps)[1].at, 'c');
});

test('a step belongs to its sub-build until that joins the build, and is a plain step after it', () => {
  const list = shown([
    { ids: ['a'], sub: 's' },
    { attach: 's', name: 'Wing' },
    { ids: ['b'], sub: 's' },
    { ids: ['c'], sub: 't' },
    { attach: 't' },
    { ids: ['d', 'e', 'f'] },
  ]);
  assert.deepEqual(brief(list), ['s: a', '+s a', 'b', 't: c', '+t c', 'd e f']);
  assert.deepEqual(
    list.map((s) => s.name),
    ['Wing', 'Wing', null, 'Sub-build', 'Sub-build', null],
  );
  sound(TOWER, list, 'two sub-builds');
  // Stored as shown, the plain step no longer names the sub-build, so no later move can put it in there.
  assert.deepEqual(planOf(list).steps[2], { ids: ['b'] });
  // What is no key names no sub-build, however many steps have it.
  for (const sub of [null, '', 0, 3, [], { key: 's' }]) {
    const steps = [
      { ids: ['a', 'b'], sub },
      { ids: ['c', 'd', 'e', 'f'], sub },
    ];
    assert.deepEqual(brief(shown(steps)), ['a b', 'c d e f'], JSON.stringify(sub));
    assert.deepEqual(planOf(shown(steps)), { steps });
  }
});

test('a join is kept once, after a step of its sub-build, and brings all its pieces', () => {
  const list = shown([
    { ids: ['b', 'a'], sub: 's' },
    { attach: 'none' },
    { ids: ['c'] },
    { ids: ['d'], sub: 's' },
    { attach: 's', name: 'Wing', note: 'Click it on', at: 'a', camera: VIEW },
    { attach: 's', name: 'Again' },
    { ids: ['e', 'f'] },
  ]);
  assert.deepEqual(brief(list), ['s: b a', 'c', 's: d', '+s b a d', 'e f']);
  assert.deepEqual(list[3], {
    ids: ['b', 'a', 'd'],
    y: 0,
    parts: [],
    sub: null,
    attach: 's',
    name: 'Wing',
    note: 'Click it on',
    at: 'a',
    camera: VIEW,
    auto: false,
    extra: null,
    ahead: null,
    behind: null,
  });
  sound(TOWER, list, 'one join');
  // Without a, the lowest piece it brings is b.
  assert.equal(shown([{ ids: ['b', 'd'], sub: 's' }, { attach: 's' }])[1].y, 3);
});

test('a sub-build that never joins does so straight after its last step', () => {
  const list = shown([
    { ids: ['a'], sub: 's' },
    { ids: ['b'], sub: 't' },
    { ids: ['c'], sub: 's' },
    'Now the other one',
    { ids: ['d'], sub: 't' },
    { ids: ['e', 'f'] },
  ]);
  assert.deepEqual(brief(list), ['s: a', 't: b', 's: c', '+s a c', 't: d', '+t b d', 'e f']);
  assert.deepEqual(list[4].ahead, ['Now the other one']);
  sound(TOWER, list, 'two that never join');
  // One that is joined before it is built joins there too, and keeps what its join says.
  const early = shown([
    { attach: 's', name: 'Wing', note: 'Click it on', at: 'c', camera: VIEW, glue: true },
    { ids: ['a'], sub: 's' },
    { ids: ['b'] },
    { ids: ['c'], sub: 's' },
    { ids: ['d', 'e', 'f'] },
  ]);
  assert.deepEqual(brief(early), ['s: a', 'b', 's: c', '+s a c', 'd e f']);
  assert.deepEqual(planOf(early).steps[3], {
    attach: 's',
    name: 'Wing',
    note: 'Click it on',
    at: 'c',
    camera: VIEW,
    glue: true,
  });
  assert.equal(early[0].name, 'Wing');
  sound(TOWER, early, 'joined before it is built');
});

test('a sub-build inside itself or inside another one is built and joins like any other', () => {
  const list = shown([
    { ids: ['a'], sub: 's' },
    { attach: 't', sub: 's' },
    { ids: ['b'], sub: 't' },
    { attach: 's', sub: 's' },
    { ids: ['c', 'd', 'e', 'f'], attach: 's' },
  ]);
  assert.deepEqual(brief(list), ['s: a', 't: b', '+t b', '+s a', 'c d e f']);
  sound(TOWER, list, 'nested');
  // The studio that nests them finds what it wrote.
  assert.deepEqual(planOf(list).steps, [
    { ids: ['a'], sub: 's' },
    { ids: ['b'], sub: 't' },
    { attach: 't', sub: 's' },
    { attach: 's', sub: 's' },
    { ids: ['c', 'd', 'e', 'f'], attach: 's' },
  ]);
});

test('pieces no step names follow at the end, as the automatic order has them', () => {
  assert.deepEqual(brief(shown([{ ids: ['d'] }, { ids: ['b'] }])), ['d', 'b', 'a auto', 'c auto', 'e auto', 'f auto']);
  // Ten tiles in a row in two colours, which the automatic order lays eight and two. Three of them have a step.
  const row = Array.from({ length: 10 }, (_, i) => piece(`t${i}`, 't11', i, 0, 0, i % 5 ? CORAL : LEAF)),
    list = shown([{ ids: ['t0', 't1', 't2'] }], row);
  assert.deepEqual(
    buildSteps(row).map((s) => s.ids.length),
    [8, 2],
  );
  assert.deepEqual(
    list.slice(1).map((s) => s.ids),
    buildSteps(row).map((s) => s.ids.filter((id) => !['t0', 't1', 't2'].includes(id))),
  );
  sound(row, list, 'three tiles of ten');
  assert.deepEqual(
    shown([{ ids: ['t0', 't1', 't2'] }], row, { perStep: 2 }).map((s) => s.ids.length),
    [3, ...buildSteps(row, { perStep: 2 }).flatMap((s) => s.ids.filter((id) => !/t[012]/.test(id)).length || [])],
  );
  for (const [name, bricks] of BUILDS) {
    const stored = planOf(resolveSteps(bricks)),
      half = { steps: stored.steps.slice(0, Math.ceil(stored.steps.length / 2)) },
      rest = resolveSteps(bricks, half);
    sound(bricks, rest, `${name} with half its steps`);
    assert.deepEqual(plain(rest), buildSteps(bricks), name);
    assert.deepEqual(
      rest.map((s) => s.auto),
      stored.steps.map((_, i) => i >= half.steps.length),
      name,
    );
  }
});

test('the automatic order is worked out only when some piece has no stored step', () => {
  const asked = {
    get perStep() {
      throw Error('worked out');
    },
  };
  assert.deepEqual(brief(shown([{ ids: ['a', 'b', 'c'] }, { ids: ['f', 'e', 'd'] }], TOWER, asked)), [
    'a b c',
    'f e d',
  ]);
  assert.throws(() => shown([{ ids: ['a', 'b', 'c'] }, { ids: ['f', 'e'] }], TOWER, asked), /worked out/);
});

test('a list stored as it is shown reads back as the same list, and stores the same again', () => {
  for (const [name, bricks] of BUILDS) {
    const list = resolveSteps(bricks),
      stored = planOf(list),
      again = resolveSteps(bricks, stored);
    assert.deepEqual(stored, { steps: buildSteps(bricks).map(({ ids }) => ({ ids })) }, name);
    assert.deepEqual(
      again,
      list.map((s) => ({ ...s, auto: false })),
      name,
    );
    assert.deepEqual(planOf(again), stored, name);
    assert.deepEqual(validInstructions(stored, bricks), stored, `${name}: and there is nothing to tidy`);
  }
  // One of everything there is to say.
  const steps = [
    { ids: ['a'], note: 'Mind the gap', at: 'a', camera: { ...VIEW, projection: 'orthographic', lens: 50 } },
    { ids: ['c', 'b'], sub: 's', note: 'Off to the side' },
    { attach: 's', name: 'Wing', note: 'Click it on', at: 'b', camera: VIEW },
    { ids: ['e'], sub: 'sub-1', camera: VIEW },
    { attach: 'sub-1' },
    { ids: ['d', 'f'] },
  ];
  assert.equal(JSON.stringify(planOf(shown(steps)).steps), JSON.stringify(steps));
});

test('what this studio does not read comes back out of a plan where it stood', () => {
  const steps = [
      'Wash your hands',
      { ids: ['a'], later: { n: 1 }, name: 'Base', constructor: 'x' },
      { turn: 'over' },
      null,
      { ids: ['b'], note: { text: 'Here', style: 'loud' }, at: 'b', camera: 'front' },
      { ids: ['c'], sub: 's', at: 5, note: 'Here', camera: { position: [5000, 0, 0], target: [0, 0, 0] } },
      { attach: 's', name: 7, ids: 'none', sub: 'outer' },
      { ids: ['d', 'e', 'f'], sub: '', note: '' },
      { text: 'Done' },
      ['x'],
    ],
    list = shown(steps);
  assert.deepEqual(planOf(list).steps, steps);
  assert.deepEqual(
    list.map((s) => [s.ahead, s.behind]),
    [
      [['Wash your hands'], null],
      [[{ turn: 'over' }, null], null],
      [null, null],
      [null, null],
      [null, [{ text: 'Done' }, ['x']]],
    ],
  );
  assert.deepEqual(
    list.map((s) => s.extra),
    [
      { later: { n: 1 }, name: 'Base', constructor: 'x' },
      { note: { text: 'Here', style: 'loud' }, at: 'b', camera: 'front' },
      { at: 5, camera: { position: [5000, 0, 0], target: [0, 0, 0] } },
      { name: 7, ids: 'none', sub: 'outer' },
      { sub: '', note: '' },
    ],
  );
  // None of it is shown for what it is not.
  assert.deepEqual(
    list.map((s) => [s.sub || s.attach, s.name, s.note, s.at, s.camera]),
    [
      [null, null, null, null, null],
      [null, null, null, null, null],
      ['s', 'Sub-build', 'Here', null, null],
      ['s', 'Sub-build', null, null, null],
      [null, null, null, null, null],
    ],
  );
  sound(TOWER, list, 'strangers');
  // A record whose next step is gone goes on to the one after it, and past the last step it stands before the new
  // pieces.
  const fewer = shown(['x', { ids: ['gone'] }, 'y', { ids: ['a'] }, 'z', { ids: ['gone'] }]);
  assert.deepEqual(brief(fewer), ['a', 'b auto', 'c auto', 'd auto', 'e auto', 'f auto']);
  assert.deepEqual([fewer[0].ahead, fewer[1].ahead, fewer[5].behind], [['x', 'y'], ['z'], null]);
  assert.deepEqual(planOf(fewer).steps.slice(0, 5), ['x', 'y', { ids: ['a'] }, 'z', { ids: ['b'] }]);
});

test('a key called __proto__ comes back out as a key, and gives a step nothing it does not have', () => {
  const text = '{"steps":[{"ids":["a"],"__proto__":{"sub":"s","note":"Here"}}]}',
    [step] = resolveSteps(TOWER.slice(0, 1), JSON.parse(text));
  assert.deepEqual([step.sub, step.note], [null, null]);
  assert.equal(JSON.stringify(planOf([step])), text);
});

test('a note or a name that is longer than an edit may store is shown whole, as the file has it', () => {
  const long = 'Mind the gap. '.repeat(40),
    [step, join] = shown([
      { ids: ['a'], note: long, sub: long },
      { attach: long, name: long },
    ]);
  assert.deepEqual([step.note, step.sub, step.name, join.attach], [long, long, long, long]);
});

// A plan nobody would write: names that are gone, taken or no names, joins anywhere, values of the wrong type.
function junk(rng, ids) {
  const some = (most, make) => Array.from({ length: rng.int(most + 1) }, make),
    // Pointers go mostly to a piece the step names itself, or few of them would ever count.
    said = (own) => ({
      ...(rng.chance(0.5) && { note: rng.pick(['Mind the gap', 'Here', 'x'.repeat(400), '', 12, { rich: true }]) }),
      ...(rng.chance(0.5) && {
        at: rng.chance(0.7) && own.length ? rng.pick(own) : rng.pick([...ids, 'gone', 5, null]),
      }),
      ...(rng.chance(0.2) && {
        camera: rng.pick([VIEW, { ...VIEW, lens: 50 }, { position: [1, 2], target: 'x' }, 'x', null]),
      }),
      ...(rng.chance(0.2) && { later: rng.pick([1, [{ n: 2 }], null]) }),
    });
  const steps = some(12, () => {
    if (rng.chance(0.1)) return rng.pick([null, 7, 'x', {}, [], { ids: 'no' }, { attach: 9 }, { turn: 'over' }]);
    if (rng.chance(0.2))
      return { attach: rng.pick('stu'), ...(rng.chance(0.5) && { name: rng.pick(['Wing', 5]) }), ...said(ids) };
    const own = some(5, () => (rng.chance(0.85) ? rng.pick(ids) : rng.pick(['gone', 1, null, {}])));
    return { ids: own, ...(rng.chance(0.5) && { sub: rng.pick(['s', 't', 'u', 3, '', null]) }), ...said(own) };
  });
  return { ...(rng.chance(0.2) && { paper: 'a4' }), steps };
}

test('plans that make no sense never throw and never lose a piece, and saving them changes nothing that is shown', () => {
  let joins = 0,
    strangers = 0,
    notes = 0;
  for (const [name, bricks] of BUILDS) {
    // A few of the pieces over and over, so that sub-builds and pointers find theirs.
    const ids = bricks.slice(0, 12).map((b) => b.id);
    for (let seed = 1; seed <= 60; seed++) {
      const where = `${name}, seed ${seed}`,
        raw = frozen(junk(dice(seed), ids)),
        list = resolveSteps(bricks, raw);
      sound(bricks, list, where);
      const stored = planOf(list),
        again = resolveSteps(bricks, stored);
      assert.deepEqual(
        again,
        list.map((s) => ({ ...s, auto: false })),
        `${where}: stored as shown`,
      );
      assert.deepEqual(planOf(again), stored, `${where}: stored twice`);
      assert.deepEqual(resolveSteps(bricks, validInstructions(raw, bricks)), list, `${where}: saved and opened`);
      joins += list.filter((s) => s.attach).length;
      strangers += list.filter((s) => s.ahead || s.behind).length;
      notes += list.filter((s) => s.at).length;
    }
  }
  assert.ok(joins > 300 && strangers > 200 && notes > 50, `${joins} joins, ${strangers} strangers, ${notes} pointers`);
});

test('what is drawn at a step is the build so far, or the sub-build so far while one is being built', () => {
  const list = shown([
      { ids: ['a'] },
      { ids: ['b'], sub: 's' },
      { ids: ['c'], sub: 't' },
      { ids: ['d'], sub: 's' },
      { attach: 's' },
      { ids: ['e'] },
      { attach: 't' },
      { ids: ['f'] },
    ]),
    drawn = list.map((_, i) => [...shownAt(list, i)].join(''));
  assert.deepEqual(drawn, ['a', 'b', 'c', 'bd', 'abd', 'abde', 'abdec', 'abdecf']);
  // No step, no pieces: a list may have grown shorter under whoever asks.
  for (const i of [-1, 8, 99, NaN, undefined]) assert.equal(shownAt(list, i).size, 0);
  assert.equal(shownAt([], 0).size, 0);
  // With no sub-build it is every piece placed up to there, which is what Steps drew before there were any.
  for (const [name, bricks] of BUILDS) {
    const all = resolveSteps(bricks);
    for (const i of all.keys())
      assert.deepEqual(shownAt(all, i), new Set(all.slice(0, i + 1).flatMap((s) => s.ids)), name);
  }
});

test('nothing that comes back is shared with what was stored, or with the list a plan was made from', () => {
  const objects = (value, found = new Set()) => {
      if (value === null || typeof value !== 'object') return found;
      found.add(value);
      for (const v of Object.values(value)) objects(v, found);
      return found;
    },
    apart = (one, other) => {
      const mine = objects(one);
      for (const object of objects(other)) assert.ok(!mine.has(object), JSON.stringify(object));
    };
  const steps = [
      { turn: ['over'] },
      { ids: ['a'], note: 'Here', at: 'a', camera: { ...VIEW, lens: { mm: [50] } }, later: [{ n: 1 }] },
      { ids: ['b', 'c'], sub: 's', note: { rich: [] } },
      { attach: 's', camera: VIEW },
      ['x', ['y']],
      { ids: ['d'], sub: 't' },
      { attach: 't' },
    ],
    list = shown(steps),
    stored = planOf(list);
  assert.deepEqual(planOf(list).steps.slice(0, 7), steps);
  apart(steps, list);
  apart(list, stored);
  apart(steps, stored);
  apart(TOWER, list);
  apart(list, shown(steps));
  apart(resolveSteps(TOWER), resolveSteps(TOWER));
  // Nor do two steps of a list share an object, so changing one step changes no other.
  list.forEach((s, i) => list.slice(i + 1).forEach((o) => apart(s, o)));
});
