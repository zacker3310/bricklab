// What a build file may hold under "instructions", and what is left of it when the build is saved again. Nothing goes
// for being long, out of range or unknown. What goes is what names pieces that are not there, and what is left empty by
// that.
import test from 'node:test';
import assert from 'node:assert/strict';
import { FOREIGN_STEPS, STEP_LIMITS, foreignSteps, validInstructions, withinLimits } from '../dist/src/instructions.js';

const build = (...ids) => ids.map((id) => ({ id })),
  ABCD = build('a', 'b', 'c', 'd'),
  VIEW = { position: [30, 26, 34], target: [0, 2.2, 0] };
// Frozen all the way down, so that writing to it throws.
function frozen(value) {
  if (value && typeof value === 'object') Object.values(Object.freeze(value)).forEach(frozen);
  return value;
}
const tidy = (steps, bricks = ABCD) => validInstructions(frozen({ steps }), bricks)?.steps;
// A file is text, so its keys have to come back in their order as well.
const untouched = (value, bricks = ABCD) =>
  assert.equal(JSON.stringify(validInstructions(frozen(value), bricks)), JSON.stringify(value));

test('records a later studio wrote come back as they were, and a list of nothing else is not ours to edit', () => {
  const stair = build('base-left', 'base-right', 'middle', 'cap');
  untouched({ steps: [{ turn: 'over' }, { ids: ['cap'] }, { repeat: 4, sub: 'sub-1' }] }, stair);
  for (const steps of [
    [{ text: 'Glue A to B' }, { text: 'Paint' }],
    ['one', 'two'],
  ]) {
    assert.equal(foreignSteps(frozen({ steps })), true);
    assert.equal(validInstructions(frozen({ steps }), stair), null);
  }
  assert.equal(
    FOREIGN_STEPS,
    'This file keeps something else under "instructions", so its steps cannot be edited here',
  );
});

test('a value that is not a list of steps is foreign and reads as none, whatever it is', () => {
  const values = [null, true, false, 0, 7, '', 'Glue it', [], ['a'], [{ ids: ['a'] }], {}, { step: [{ ids: ['a'] }] }],
    lists = [null, true, 3, 'ab', {}, { 0: { ids: ['a'] }, length: 1 }],
    records = [null, false, 5, 'ids', ['a'], [{ ids: ['a'] }], {}, { ids: 'a' }, { ids: { 0: 'a' } }, { ids: null }];
  records.push({ attach: '' }, { attach: 9 }, { attach: ['s'] }, { sub: 's' }, { note: 'Glue it', at: 'a' });
  for (const value of [...values, ...lists.map((steps) => ({ steps })), ...records.map((rec) => ({ steps: [rec] }))]) {
    const said = JSON.stringify(value);
    assert.equal(foreignSteps(frozen(value)), true, said);
    assert.equal(validInstructions(frozen(value), ABCD), null, said);
  }
  // A file without the field, one whose list is empty, and one with a single step or join among strangers.
  for (const steps of [[], [{ ids: [] }], [{ ids: ['gone'] }], [{ attach: 's' }], [null, 'x', { ids: ['a'] }, 4]])
    assert.equal(foreignSteps(frozen({ steps })), false, JSON.stringify(steps));
  assert.equal(foreignSteps(undefined), false);
  assert.equal(validInstructions(undefined, ABCD), null);
});

test('a record of a kind this studio does not know keeps its place among the steps', () => {
  untouched({
    steps: [
      'Wash your hands',
      { ids: ['a'] },
      null,
      { repeat: 4, sub: 's', at: 'gone', note: 9, camera: 'x' },
      { ids: ['b'], sub: 's' },
      ['c', 'c'],
      { ids: 'c' },
      { attach: 's' },
      { attach: '' },
      17,
      { ids: ['c', 'd'] },
      { text: 'Done', ids: null },
    ],
  });
  // The steps round them may go. They stay, in their order.
  assert.deepEqual(tidy([1, { ids: ['gone'] }, 2, { ids: ['a'] }, 3, { attach: 'none' }, 4]), [
    1,
    2,
    { ids: ['a'] },
    3,
    4,
  ]);
});

test('nothing is cut from a file for being long, out of range, unknown or of another type', () => {
  const long = 'Mind the gap. '.repeat(40);
  untouched({
    steps: [
      { ids: ['a'], note: long, at: 'a', camera: { position: [5000, 0, 0], target: [0, 0, 0], lens: { mm: 50 } } },
      { ids: ['b'], sub: long, camera: { position: [1, 1, 1], target: [1, 1, 1] } },
      { ids: ['c'], sub: '', note: '', camera: { position: [1.23456789, 2], target: 'up' }, name: 'Base', attach: 's' },
      { attach: long, name: long, note: { text: 'Later', style: 'loud' }, at: 'b', camera: null, sub: 'outer' },
      { ids: ['d'], sub: 3, note: 12, at: { x: 1 }, camera: [], glue: [{ on: ['a', { b: true }] }] },
    ],
  });
});

test('a step loses names that are gone, taken or no names, and goes when none is left', () => {
  assert.deepEqual(
    tidy([
      { ids: ['a', 'gone', 'a', null, 'b', 7, ['c'], { id: 'd' }], note: 'Two of them' },
      { ids: ['b', 'c'] },
      { ids: ['gone'], note: 'Press down', camera: VIEW },
      { ids: ['c', 'a'], glue: true },
      { ids: [] },
      { ids: ['d', 'constructor', '__proto__', ''] },
    ]),
    [{ ids: ['a', 'b'], note: 'Two of them' }, { ids: ['c'] }, { ids: ['d'] }],
  );
});

test('a sub-build whose pieces are gone goes with its join, and a sub-build joins the build once', () => {
  assert.deepEqual(tidy([{ ids: ['gone'], sub: 's' }, { attach: 's', name: 'Wing' }, { ids: ['a'] }]), [
    { ids: ['a'] },
  ]);
  assert.deepEqual(tidy([{ ids: ['a'] }, { attach: 'a' }, { attach: 'constructor' }]), [{ ids: ['a'] }]);
  const wing = { ids: ['b'], sub: 's' };
  assert.deepEqual(tidy([wing, { attach: 's', name: 'Wing' }, { ids: ['a'] }, { attach: 's', name: 'Again' }]), [
    wing,
    { attach: 's', name: 'Wing' },
    { ids: ['a'] },
  ]);
  // The join that counts stands after a step of its sub-build. One that comes too early is kept only when it is the one
  // there is, because its name and note are said nowhere else.
  assert.deepEqual(tidy([{ attach: 's', name: 'Early' }, wing, { attach: 's', name: 'Wing' }]), [
    wing,
    { attach: 's', name: 'Wing' },
  ]);
  assert.deepEqual(tidy([{ attach: 's', name: 'Early' }, { attach: 's', name: 'Earlier' }, wing]), [
    { attach: 's', name: 'Early' },
    wing,
  ]);
  // A step of the sub-build that is left empty does not make the join after it count.
  assert.deepEqual(tidy([{ ids: ['gone'], sub: 's' }, { attach: 's', name: 'Early' }, wing, { attach: 's' }]), [
    wing,
    { attach: 's' },
  ]);
  // Steps that name the sub-build again after its join are left as they are.
  untouched({ steps: [wing, { attach: 's' }, { ids: ['a'], sub: 's' }] });
});

test('a pointer needs a note to point from and a piece of its own step to point at', () => {
  untouched({ steps: [{ ids: ['a', 'b'], note: 'Here', at: 'b' }, { ids: ['c'] }] });
  for (const at of ['c', 'gone', '', 'constructor'])
    assert.deepEqual(tidy([{ ids: ['a', 'b'], note: 'Here', at }, { ids: ['c'] }]), [
      { ids: ['a', 'b'], note: 'Here' },
      { ids: ['c'] },
    ]);
  for (const note of [undefined, ''])
    assert.deepEqual(tidy([{ ids: ['a'], at: 'a', ...(note === '' && { note }) }]), [
      { ids: ['a'], ...(note === '' && { note }) },
    ]);
  // The piece is still in the build, but an earlier step has it.
  assert.deepEqual(tidy([{ ids: ['a'] }, { ids: ['a', 'b'], note: 'Here', at: 'a' }])[1], { ids: ['b'], note: 'Here' });
  // On a join it is any piece of the sub-build, and of no other step.
  const wing = [{ ids: ['a'], sub: 's' }, { ids: ['b'], sub: 's' }, { ids: ['c'] }];
  for (const at of ['a', 'b']) untouched({ steps: [...wing, { attach: 's', note: 'Click it on', at }] });
  untouched({ steps: [{ attach: 's', note: 'Click it on', at: 'b' }, ...wing] });
  for (const at of ['c', 'd', 'gone'])
    assert.deepEqual(tidy([...wing, { attach: 's', note: 'Click it on', at }])[3], {
      attach: 's',
      note: 'Click it on',
    });
  assert.deepEqual(tidy([wing[0], { attach: 's', note: 'On', at: 'b' }, wing[1]])[1], { attach: 's', note: 'On' });
});

test('what stands beside the steps stays, where it was', () => {
  const steps = [{ later: 1, ids: ['a'], glue: { on: ['a'] }, note: 'Here' }];
  untouched({ paper: 'a4', steps, by: { studio: '9.0.0', at: [1, 2] } });
  assert.equal(
    JSON.stringify(validInstructions(frozen({ paper: 'a4', steps: [{ ids: ['gone'] }], by: 7 }), ABCD)),
    '{"paper":"a4","steps":[],"by":7}',
  );
});

test('a list that is emptied is none, and one that was empty in the file stays as it was', () => {
  assert.equal(validInstructions(frozen({ steps: [{ ids: ['gone'] }, { ids: ['gone too'] }] }), ABCD), null);
  assert.equal(validInstructions(frozen({ steps: [{ attach: 's', name: 'Wing' }] }), ABCD), null);
  assert.equal(validInstructions(frozen({ steps: [{ ids: ['a'], note: 'Here' }] }), []), null);
  untouched({ steps: [] });
  untouched({ steps: [], paper: 'a4' });
});

test('saving a build never makes its steps read as foreign', () => {
  // Every step the studio knows is gone, and what it does not know is all that would be left. The first one stays, so
  // that the list can still be edited when the file is opened again.
  for (const [steps, left] of [
    [
      [{ turn: 'over' }, { ids: ['gone'], note: 'Here', at: 'gone' }, { ids: ['gone too'] }, 'Done'],
      [{ turn: 'over' }, { ids: [], note: 'Here' }, 'Done'],
    ],
    [
      [{ attach: 's', name: 'Wing' }, { turn: 'over' }, { attach: 's' }],
      [{ attach: 's', name: 'Wing' }, { turn: 'over' }],
    ],
  ]) {
    assert.deepEqual(tidy(steps), left);
    assert.equal(foreignSteps({ steps: left }), false);
    untouched({ steps: left });
  }
});

test('what comes back shares nothing with what was read', () => {
  const objects = (value, found = new Set()) => {
    if (value === null || typeof value !== 'object') return found;
    found.add(value);
    for (const v of Object.values(value)) objects(v, found);
    return found;
  };
  const raw = frozen({
      paper: { size: ['a4'] },
      steps: [
        { ids: ['a'], note: 'Here', camera: { ...VIEW, lens: { mm: [50] } }, glue: [{ on: ['a'] }] },
        { turn: { over: [1, 2] } },
        ['x', ['y']],
        { ids: ['b'], sub: 's', note: { rich: ['text'] } },
        { attach: 's', camera: VIEW },
      ],
    }),
    out = validInstructions(raw, frozen(build('a', 'b'))),
    mine = objects(raw);
  assert.deepEqual(out, raw);
  for (const object of objects(out)) assert.ok(!mine.has(object), JSON.stringify(object));
  assert.equal(objects(out).size, mine.size + 2, 'the two points that two views shared are copied for each');
});

test('a key called __proto__ is a key like any other', () => {
  const text =
      '{"steps":[{"__proto__":{"ids":["a"]}},{"ids":["b"],"__proto__":{"note":"Here"}}],"__proto__":{"x":[1]}}',
    out = validInstructions(JSON.parse(text), ABCD);
  assert.equal(JSON.stringify(out), text);
  assert.equal(out.steps[0].ids, undefined, 'and gives a record nothing it does not have');
});

test('a value nested a hundred thousand deep is carried like any other', () => {
  const deep = JSON.parse('['.repeat(1e5) + ']'.repeat(1e5)),
    out = validInstructions({ steps: [{ ids: ['a'], later: deep }, deep], more: deep }, ABCD);
  for (const copy of [out.steps[0].later, out.steps[1], out.more]) {
    let depth = 1;
    for (let v = copy; v.length; v = v[0]) depth++;
    assert.equal(depth, 1e5);
    assert.notEqual(copy, deep);
  }
});

// The rules once more, written to be read and not to be fast. Records are named by their place in the file's list.
function expected(raw, bricks) {
  const { steps } = raw,
    places = steps.map((_, i) => i),
    known = (rec) => !foreignSteps({ steps: [rec] }),
    isStep = (i) => known(steps[i]) && Array.isArray(steps[i].ids),
    isJoin = (i) => known(steps[i]) && !isStep(i),
    // The step that has a piece is the first to name it.
    owner = (id) =>
      bricks.some((b) => b.id === id) ? places.findIndex((i) => isStep(i) && steps[i].ids.includes(id)) : -1,
    has = (i) => [...new Set(steps[i].ids)].filter((id) => owner(id) === i),
    // The steps of a sub-build that have pieces, and the join that counts: the first after one of them, or the first.
    builds = (key) => places.filter((i) => isStep(i) && steps[i].sub === key && has(i).length),
    joinOf = (key) => {
      const joins = places.filter((i) => isJoin(i) && steps[i].attach === key);
      return joins.find((i) => i > builds(key)[0]) ?? joins[0];
    },
    stays = (i) => {
      if (isStep(i)) return has(i).length > 0;
      if (isJoin(i)) return builds(steps[i].attach).length > 0 && joinOf(steps[i].attach) === i;
      return true;
    },
    points = (i) => {
      const { note, at } = steps[i];
      if (typeof at !== 'string') return true;
      if (!note || owner(at) < 0) return false;
      if (isStep(i)) return owner(at) === i;
      const mine = builds(steps[i].attach);
      return mine.includes(owner(at)) && (owner(at) < i || mine[0] > i);
    };
  let kept = places.filter(stays);
  const strangers = places.filter((i) => !known(steps[i]));
  if (strangers.length && kept.length === strangers.length)
    kept = places.filter((i) => stays(i) || i === places.find((j) => known(steps[j])));
  if (!kept.length && steps.length && Object.keys(raw).length === 1) return null;
  return {
    ...raw,
    steps: kept.map((i) => {
      if (!known(steps[i])) return steps[i];
      const { at, ...rest } = steps[i];
      return { ...rest, ...(isStep(i) && { ids: has(i) }), ...('at' in steps[i] && points(i) && { at }) };
    }),
  };
}
function wellTidied(raw, bricks, where) {
  const out = validInstructions(frozen(raw), bricks);
  if (raw === undefined || foreignSteps(raw)) return assert.equal(out, null, where);
  assert.deepEqual(out, expected(raw, bricks), where);
  if (!out) return;
  assert.equal(foreignSteps(out), false, `${where}: it would not be read again`);
  assert.deepEqual(validInstructions(frozen(out), bricks), out, `${where}: tidied twice`);
}
const JUNK = [
  null,
  true,
  false,
  0,
  -1,
  1.5,
  1e300,
  '',
  'a',
  's',
  'gone',
  [],
  ['a'],
  [[]],
  {},
  { ids: ['a'] },
  { attach: 's' },
];
const GOOD = {
  paper: 'a4',
  steps: [
    { ids: ['a', 'b'], note: 'Mind the gap', at: 'b', camera: { ...VIEW, projection: 'orthographic' }, glue: 1 },
    { turn: 'over' },
    { ids: ['c'], sub: 's', note: 'Here', at: 'c' },
    { attach: 's', name: 'Wing', note: 'Click it on', at: 'c', camera: VIEW },
    { ids: ['d'] },
  ],
};

test('mangled at any one place by any JSON value, the rest is read as it was', () => {
  let tried = 0;
  // Every place in a good value: the value itself, each key and each entry of a list, however deep.
  const places = (value, path = []) => [
    path,
    ...(value && typeof value === 'object' ? Object.keys(value) : []).flatMap((k) => places(value[k], [...path, k])),
  ];
  const put = (value, [key, ...rest], junk) => {
    if (key === undefined) return junk;
    const out = Array.isArray(value) ? [...value] : { ...value };
    out[key] = put(value[key], rest, junk);
    return out;
  };
  for (const path of places(GOOD))
    for (const junk of [undefined, ...JUNK]) {
      wellTidied(
        JSON.parse(JSON.stringify([put(GOOD, path, junk)]))[0] ?? junk,
        ABCD,
        `${path.join('.')} = ${JSON.stringify(junk)}`,
      );
      tried++;
    }
  assert.ok(tried > 800, `${tried} places and values`);
});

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

test('lists mangled at every place at once are tidied by the same rules', () => {
  for (let seed = 1; seed <= 3000; seed++) {
    const rng = dice(seed),
      ids = ['a', 'b', 'c', 'd', 'e', 'gone', 'constructor'],
      some = (n, make) => Array.from({ length: rng.int(n) }, make),
      said = () => ({
        ...(rng.chance(0.4) && { note: rng.pick(['Here', 'Mind the gap', '', ...JUNK]) }),
        ...(rng.chance(0.5) && { at: rng.chance(0.8) ? rng.pick(ids) : rng.pick(JUNK) }),
        ...(rng.chance(0.2) && { camera: rng.pick([VIEW, { position: [1, 2, 3], target: [1, 2, 3] }, ...JUNK]) }),
        ...(rng.chance(0.2) && { [rng.pick(['later', 'name', 'attach', 'sub', 'ids'])]: rng.pick(JUNK) }),
      }),
      steps = some(9, () =>
        rng.chance(0.15)
          ? rng.pick(JUNK)
          : rng.chance(0.3)
            ? {
                attach: rng.pick(['s', 't', 'u']),
                ...(rng.chance(0.5) && { name: rng.pick(['Wing', 'Tail', 5]) }),
                ...said(),
              }
            : {
                ids: some(4, () => (rng.chance(0.9) ? rng.pick(ids) : rng.pick(JUNK))),
                ...(rng.chance(0.5) && { sub: rng.pick(['s', 't', 'u', 3, '']) }),
                ...said(),
              },
      );
    wellTidied({ ...(rng.chance(0.2) && { paper: 'a4' }), steps }, build('a', 'b', 'c', 'd', 'e'), `seed ${seed}`);
  }
});

test('what an edit stores is held to the limits: texts to their length, views to numbers a camera can use', () => {
  assert.deepEqual(STEP_LIMITS, { key: 40, name: 60, note: 140, camera: 1000 });
  assert.ok(Object.isFrozen(STEP_LIMITS), 'and nothing that reads the limits can change them');
  const held = (rec) => withinLimits(frozen([rec]))[0],
    step = (more) => held({ ids: ['a'], ...more }),
    x = (n) => 'x'.repeat(n);
  assert.deepEqual(step({ note: x(140) }), { ids: ['a'], note: x(140) });
  assert.deepEqual(step({ note: x(141) }), { ids: ['a'], note: x(140) });
  assert.deepEqual(held({ attach: 's', name: x(61), note: x(200) }), { attach: 's', name: x(60), note: x(140) });
  // A character that takes two units is left out whole rather than cut in half.
  assert.equal(step({ note: x(139) + '\u{1f9f1}\u{1f9f1}' }).note, x(139));
  assert.equal(step({ note: x(138) + '\u{1f9f1}\u{1f9f1}' }).note, x(138) + '\u{1f9f1}');
  // A text that is not too long is not touched, half a character at its end included.
  for (const n of [1, 139]) assert.equal(step({ note: x(n) + '\ud83e' }).note, x(n) + '\ud83e');

  const view = (position, target = [0, 0, 0], more) => step({ camera: { position, target, ...more } }).camera;
  assert.deepEqual(
    view([1.23456, -1000, 1000], [0.00004, -0.00004, 2.99996], { lens: 50, projection: 'orthographic' }),
    {
      position: [1.2346, -1000, 1000],
      target: [0, 0, 3],
      lens: 50,
      projection: 'orthographic',
    },
  );
  assert.ok(Object.is(view([-0.00001, 1, 1]).position[0], 0), 'no minus nought');
  for (const point of [[1000.1, 0, 0], [NaN, 1, 1], [Infinity, 1, 1], ['1', 1, 1], [1, 1], [1, 1, 1, 1], '111', null]) {
    assert.equal(view(point), undefined, `from ${point}`);
    assert.equal(view([2, 2, 2], point), undefined, `to ${point}`);
  }
  // Two points that are one, or are one once they are rounded.
  for (const position of [
    [0, 0, 0],
    [0, 0.001, 0],
    [0, 0.00104, 0],
  ])
    assert.equal(view(position), undefined);
  assert.equal(view([3, 4, 5], [3, 4, 5]), undefined);
  assert.deepEqual(view([0, 0.0011, 0]).position, [0, 0.0011, 0]);
});

test('what an edit stores is what is read: a value of another type goes, other keys and other kinds stay', () => {
  const other = [{ turn: 'over' }, 'one', null, 7, ['a'], { ids: 'a', note: 5 }];
  assert.deepEqual(withinLimits(frozen([...other])), other);
  for (const junk of JUNK.filter((v) => typeof v !== 'string' || !v))
    assert.deepEqual(
      withinLimits(
        frozen([
          { ids: ['a'], sub: junk, note: junk, at: junk, camera: junk, name: junk, later: junk },
          { attach: 's', name: junk, note: junk, at: junk, camera: junk, sub: junk, later: junk },
        ]),
      ),
      [
        { ids: ['a'], name: junk, later: junk },
        { attach: 's', sub: junk, later: junk },
      ],
      JSON.stringify(junk),
    );
  for (const none of [undefined, null, 'ab', 5, {}, { length: 1, 0: { ids: [] } }])
    assert.deepEqual(withinLimits(none), []);
});

test('a sub-build whose key is too long to store gets a short one of its own', () => {
  const same = 'k'.repeat(40);
  assert.deepEqual(withinLimits(frozen([{ ids: ['a'], sub: same + '1' }])), [{ ids: ['a'], sub: 'sub-1' }]);
  assert.deepEqual(
    withinLimits(
      frozen([
        { ids: ['a'], sub: same + '1' },
        { ids: ['b'], sub: same },
        { ids: ['c'], sub: 'sub-1' },
        { attach: same + '1' },
        { ids: ['d'], sub: same + '2' },
        { attach: same },
        { attach: same + '2', sub: same + '3' },
        // Joins of no step, which a new key must not wake up.
        { attach: 'sub-4' },
        { attach: same + '4' },
      ]),
    ),
    [
      { ids: ['a'], sub: 'sub-2' },
      { ids: ['b'], sub: same },
      { ids: ['c'], sub: 'sub-1' },
      { attach: 'sub-2' },
      { ids: ['d'], sub: 'sub-3' },
      { attach: same },
      { attach: 'sub-3', sub: same + '3' },
      { attach: 'sub-4' },
      { attach: 'sub-5' },
    ],
  );
});
