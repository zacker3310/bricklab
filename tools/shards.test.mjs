// The shard plan decides which CI machine runs which browser test, so a mistake here is a test that no machine runs
// while every check stays green. Each test is one way that could happen, or one way two machines could disagree.
// Run with `npm run check`, not `npm test`: it needs dev dependencies, which a deploy does not install.
import test from 'node:test';
import assert from 'node:assert/strict';
import { assign, compare, durations, holes, plan, tests } from './shards.mjs';

// What `playwright test --list --reporter=json` printed for this suite at 0.12.1, cut down to four specs. A file is a
// suite, a describe block is a suite inside it, and a spec holds one test for each project that runs it.
const listed = (projectName) => ({
  timeout: 60000,
  annotations: [],
  expectedStatus: 'passed',
  projectId: projectName,
  projectName,
  results: [],
  status: 'skipped',
});
const LIST = {
  config: { rootDir: '/__w/bricklab/bricklab/e2e', version: '1.66.1' },
  suites: [
    {
      title: 'build.spec.js',
      file: 'build.spec.js',
      column: 0,
      line: 0,
      specs: [
        {
          title: '] raises and [ lowers where the next piece goes, one plate at a time',
          ok: true,
          tags: [],
          tests: [listed('desktop')],
          id: '7279a733d924860ce10a-db41dcc2518ca5707fff',
          file: 'build.spec.js',
          line: 335,
          column: 1,
        },
        {
          title: 'undo reaches back 80 steps and no further',
          ok: true,
          tags: [],
          tests: [listed('desktop')],
          id: '7279a733d924860ce10a-25c30325cc78d0274ecf',
          file: 'build.spec.js',
          line: 469,
          column: 1,
        },
      ],
    },
    {
      title: 'files.spec.js',
      file: 'files.spec.js',
      column: 0,
      line: 0,
      specs: [],
      suites: [
        {
          title: 'the copy saved on this device',
          file: 'files.spec.js',
          column: 6,
          line: 41,
          specs: [
            {
              title: 'a reload brings the same build back and welcomes you back',
              ok: true,
              tags: [],
              tests: [listed('desktop')],
              id: '816464c1ccc62560b69b-8d29ea8278f177490991',
              file: 'files.spec.js',
              line: 59,
              column: 3,
            },
          ],
        },
      ],
    },
    {
      title: 'phone.spec.js',
      file: 'phone.spec.js',
      column: 0,
      line: 0,
      specs: [],
      suites: [
        {
          title: 'layout',
          file: 'phone.spec.js',
          column: 6,
          line: 138,
          specs: [
            {
              title: 'upright the controls are a top bar and a thumb dock, on its side a rail and corner buttons',
              ok: true,
              tags: [],
              tests: [listed('phone-portrait'), listed('phone-landscape')],
              id: 'ee7f6a4e5a7ac00640cb-73a937bba6f4603b9a6e',
              file: 'phone.spec.js',
              line: 139,
              column: 3,
            },
          ],
        },
      ],
    },
  ],
  errors: [],
  stats: {
    startTime: '2026-12-24T23:14:11.968Z',
    duration: 463.525,
    expected: 0,
    skipped: 450,
    unexpected: 0,
    flaky: 0,
  },
};

// The same shape, written short, for suites made up here.
const spec = (title, ...projects) => ({ title, tests: projects.map(listed) });
const block = (title, specs, suites) => ({ title, specs, ...(suites && { suites }) });
const file = (name, specs, suites) => ({ ...block(name, specs, suites), file: name });
const list = (...suites) => ({ suites, errors: [] });

test("a test's key is its project, its file and its title path, as a list file names it", () => {
  assert.deepEqual(
    tests(LIST).map((found) => found.key),
    [
      '[desktop] › build.spec.js › ] raises and [ lowers where the next piece goes, one plate at a time',
      '[desktop] › build.spec.js › undo reaches back 80 steps and no further',
      '[desktop] › files.spec.js › the copy saved on this device › a reload brings the same build back and welcomes you back',
      '[phone-portrait] › phone.spec.js › layout › upright the controls are a top bar and a thumb dock, on its side a rail and corner buttons',
      '[phone-landscape] › phone.spec.js › layout › upright the controls are a top bar and a thumb dock, on its side a rail and corner buttons',
    ],
  );
  const [, , saved] = tests(LIST);
  assert.equal(saved.project, 'desktop');
  assert.equal(saved.file, 'files.spec.js');
  assert.deepEqual(saved.titles, [
    'the copy saved on this device',
    'a reload brings the same build back and welcomes you back',
  ]);
});

test('describe blocks nest to any depth, and the same title in two blocks or two files is two tests', () => {
  const found = tests(
    list(
      file(
        'a.spec.js',
        [spec('same', 'desktop')],
        [
          block('outer', [spec('same', 'desktop')], [block('middle', [], [block('inner', [spec('deep', 'desktop')])])]),
          block('other', [spec('same', 'desktop')]),
        ],
      ),
      file('sub/b.spec.js', [spec('same', 'desktop')]),
    ),
  );
  assert.deepEqual(
    found.map((one) => one.key),
    [
      '[desktop] › a.spec.js › same',
      '[desktop] › a.spec.js › outer › same',
      '[desktop] › a.spec.js › outer › middle › inner › deep',
      '[desktop] › a.spec.js › other › same',
      '[desktop] › sub/b.spec.js › same',
    ],
  );
});

test('a describe block with no title adds nothing to the key, as it adds nothing to the path Playwright matches', () => {
  // test.describe(() => { ... }) is listed as a suite whose title is empty.
  const found = tests(list(file('a.spec.js', [], [block('', [spec('inside a block with no title', 'desktop')])])));
  assert.deepEqual(found[0].titles, ['inside a block with no title']);
  assert.equal(found[0].key, '[desktop] › a.spec.js › inside a block with no title');
});

// A list file names a test by a line of text, and Playwright reads that line its own way: it cuts it at every ›, trims
// each piece, and takes a line with fewer titles than a test has to mean every test under them. A test whose name does
// not survive that is run by no shard, or by the wrong one, and Playwright says nothing. So plan refuses to start.
const refused = (...suites) => {
  try {
    plan(list(...suites), {}, 2);
  } catch (error) {
    return error.message;
  }
  return '';
};

test('plan refuses two tests that share a key, naming them', () => {
  const message = refused(
    file('a.spec.js', [spec('twin', 'desktop'), spec('twin', 'desktop'), spec('only', 'desktop')]),
  );
  assert.match(message, /two tests share a key: \[desktop\] › a\.spec\.js › twin/);
  assert.doesNotMatch(message, /only/);
  // The same title in two projects is two tests with two keys.
  assert.equal(refused(file('phone.spec.js', [spec('twin', 'phone-portrait', 'phone-landscape')])), '');
});

test('plan refuses a title with › in it, which is where Playwright cuts the line', () => {
  assert.match(
    refused(file('a.spec.js', [spec('a › b', 'desktop')])),
    /a title has › in it: desktop a\.spec\.js \["a › b"\]/,
  );
  assert.match(
    refused(file('a.spec.js', [], [block('bad › block', [spec('fine', 'desktop')])])),
    /a title has › in it: desktop a\.spec\.js \["bad › block","fine"\]/,
  );
});

test('plan refuses a title that starts or ends with white space, which Playwright trims away', () => {
  for (const title of [' leading', 'trailing ', '\ttab', '\u00a0no-break space', 'ends the line\n'])
    assert.match(
      refused(file('a.spec.js', [spec(title, 'desktop'), spec('fine', 'desktop')])),
      /a title starts or ends with white space: desktop a\.spec\.js \[".*"\]$/,
      JSON.stringify(title),
    );
  assert.match(
    refused(file('a.spec.js', [], [block(' padded block', [spec('fine', 'desktop')])])),
    /a title starts or ends with white space: desktop a\.spec\.js \[" padded block","fine"\]/,
  );
});

test('plan refuses a title with a line break in it, because a list file names one test a line', () => {
  assert.match(
    refused(file('a.spec.js', [spec('line one\nline two', 'desktop')])),
    /a title has a line break in it: desktop a\.spec\.js \["line one\\nline two"\]/,
  );
});

test('plan refuses a test named as the describe block beside it, whose tests its line would select too', () => {
  const message = refused(
    file(
      'a.spec.js',
      [spec('group', 'desktop'), spec('alone', 'desktop')],
      [block('group', [spec('inside', 'desktop')])],
    ),
  );
  assert.match(message, /a test has the name of a describe block: \[desktop\] › a\.spec\.js › group$/);
  // In another project or another file the same words name something else.
  assert.equal(
    refused(
      file('phone.spec.js', [spec('group', 'phone-portrait')], [block('group', [spec('inside', 'phone-landscape')])]),
      file('b.spec.js', [], [block('group', [spec('inside', 'phone-portrait')])]),
    ),
    '',
  );
});

test('plan refuses a list that Playwright could not finish, which holds no tests at all', () => {
  // What the list is when one spec file has a mistake in it: every file is left out, not only that one.
  const broken = {
    suites: [],
    errors: [{ message: 'Error: duplicate test title "twin", first declared in bad.spec.js:3' }],
  };
  assert.throws(() => plan(broken, {}, 2), /Playwright could not list the suite: Error: duplicate test title "twin"/);
});

test('titles that look risky and are not: Playwright reads each of these lines as the one test', () => {
  const awkward = ['a > b is greater', '[brackets] at the start', 'lunch is at 12:30', '# not a comment'];
  awkward.push('two  spaces in the middle', '] raises and [ lowers', '');
  assert.equal(
    refused(
      file(
        'a.spec.js',
        awkward.map((title) => spec(title, 'desktop')),
        [block('outer', [spec('same', 'desktop')]), block('other', [spec('same', 'desktop')])],
      ),
    ),
    '',
  );
  assert.equal(refused(...LIST.suites), '');
});

// One file of desktop tests named by single words, and the times recorded for some of them.
const suiteOf = (...titles) =>
  tests(
    list(
      file(
        'a.spec.js',
        titles.map((title) => spec(title, 'desktop')),
      ),
    ),
  );
const k = (title) => `[desktop] › a.spec.js › ${title}`;
const times = (seconds) => Object.fromEntries(Object.entries(seconds).map(([title, time]) => [k(title), time]));

test('the longest test is dealt first, each test to the shard that is lightest so far', () => {
  const shards = assign(suiteOf('a', 'b', 'c', 'd', 'e'), times({ a: 4, b: 8, c: 6, d: 5, e: 7 }), 2);
  // 8 opens the first shard and 7 the second. 6 joins the 7, 5 joins the 8, and at 13 each the 4 goes to the first.
  assert.deepEqual(shards, [
    { keys: [k('b'), k('d'), k('a')], seconds: 17 },
    { keys: [k('e'), k('c')], seconds: 13 },
  ]);
});

test('tests that took the same time are dealt in the order of their keys, compared as plain strings', () => {
  // A dictionary would put apple before Zebra. A plain comparison does not, and is the same on every machine.
  for (const arriving of [
    ['apple', 'Zebra', 'mango'],
    ['mango', 'apple', 'Zebra'],
  ]) {
    const shards = assign(suiteOf(...arriving), times({ apple: 5, Zebra: 5, mango: 5 }), 3);
    assert.deepEqual(
      shards.map((shard) => shard.keys),
      [[k('Zebra')], [k('apple')], [k('mango')]],
    );
  }
});

test('a test with no recorded time counts as the median of those that have one', () => {
  // Between 3 and 5 the median is 4, far from the mean of 27.
  const [even] = assign(suiteOf('a', 'b', 'c', 'd', 'new'), times({ a: 1, b: 3, c: 5, d: 100 }), 1);
  assert.equal(even.seconds, 1 + 3 + 5 + 100 + 4);
  assert.deepEqual(even.keys, [k('d'), k('c'), k('new'), k('b'), k('a')]);
  const [odd] = assign(suiteOf('a', 'b', 'c', 'new', 'newer'), times({ a: 1, b: 3, c: 100 }), 1);
  assert.equal(odd.seconds, 1 + 3 + 100 + 3 + 3);
});

test('a recorded time for a test that no longer exists is ignored', () => {
  const recorded = times({ a: 1, b: 3, c: 5, gone: 1000, alsoGone: 2000 });
  const [only] = assign(suiteOf('a', 'b', 'c', 'new'), recorded, 1);
  assert.deepEqual(only, { keys: [k('c'), k('b'), k('new'), k('a')], seconds: 1 + 3 + 5 + 3 });
});

test('with no time recorded for any test, the shards fill by count', () => {
  const shards = assign(suiteOf('a', 'b', 'c', 'd', 'e', 'f', 'g'), {}, 3);
  assert.deepEqual(
    shards.map((shard) => shard.keys),
    [
      [k('a'), k('d'), k('g')],
      [k('b'), k('e')],
      [k('c'), k('f')],
    ],
  );
});

// A list file as Playwright reads one: a line at a time, trimmed, with blank lines and # comments left out.
const lines = (text) =>
  text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#'));

test('a list file says in a comment what it is, then names its tests one a line', () => {
  const suite = list(file('a.spec.js', [spec('quick', 'desktop'), spec('slow', 'desktop'), spec('slower', 'desktop')]));
  const [first, second, third] = plan(suite, times({ quick: 1.5, slow: 8, slower: 9.2 }), 3).map((shard) => shard.text);
  assert.match(first, /^# Shard 1 of 3\. Tests: 1\. Planned: 9\.2 s\..*\n\[desktop\] › a\.spec\.js › slower\n$/);
  assert.deepEqual(lines(second), [k('slow')]);
  assert.deepEqual(lines(third), [k('quick')]);
  // More shards than tests: the spare lists name nothing, and Playwright runs nothing for them.
  const spare = plan(suite, {}, 5).map((shard) => lines(shard.text).length);
  assert.deepEqual(spare, [1, 1, 1, 0, 0]);
});

// A small seeded generator (mulberry32), so a failure can be run again from the seed it names.
const dice = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

// A made-up suite in the shape Playwright lists one, and the keys it holds, worked out here and not by the tool.
// Titles repeat across blocks and files, blocks nest three deep, and a phone file runs in two projects.
function invent(roll) {
  const pick = (n) => Math.floor(roll() * n);
  const words = ['places a brick', 'undo', 'a > b', '[x] marks it', 'at 12:30', '# hash', 'two  spaces', '] and ['];
  const keys = [];
  const fill = (path, projects, depth) => {
    const specs = new Map();
    for (let n = pick(5) + (depth ? 1 : 0); n > 0; n--) {
      const title = `${words[pick(words.length)]} ${pick(6)}`;
      if (!specs.has(title)) for (const project of projects) keys.push([`[${project}]`, ...path, title].join(' › '));
      specs.set(title, spec(title, ...projects));
    }
    const blocks = new Map();
    for (let n = depth < 3 ? pick(3) : 0; n > 0; n--) {
      const title = `block ${pick(3)}`;
      if (!blocks.has(title)) blocks.set(title, block(title, ...fill([...path, title], projects, depth + 1)));
    }
    return [[...specs.values()], [...blocks.values()]];
  };
  const files = [];
  for (let n = pick(6) + 1; n > 0; n--) {
    const phone = roll() < 0.3;
    const name = `${phone ? 'phone-' : 'sub/'}${files.length}.spec.js`;
    files.push(file(name, ...fill([name], phone ? ['phone-portrait', 'phone-landscape'] : ['desktop'], 0)));
  }
  // Times for about two tests in three, many of them equal, so that ties and unknown tests are the usual case.
  const recorded = {};
  for (const name of keys) if (roll() < 0.66) recorded[name] = roll() < 0.5 ? pick(4) : Math.round(roll() * 1800) / 10;
  return { suite: list(...files), keys, recorded, total: 1 + pick(25) };
}

test('every test is in exactly one shard, for suites of any shape and for more shards than tests', () => {
  let most = 0;
  for (let seed = 1; seed <= 300; seed++) {
    const { suite, keys, recorded, total } = invent(dice(seed));
    const shards = plan(suite, recorded, total);
    assert.equal(shards.length, total, `seed ${seed}`);
    assert.deepEqual(shards.flatMap((shard) => lines(shard.text)).sort(), [...keys].sort(), `seed ${seed}`);
    for (const shard of shards) assert.deepEqual(lines(shard.text), [...shard.keys].sort(), `seed ${seed}`);
    most = Math.max(most, keys.length);
  }
  assert.ok(most > 100, 'the made-up suites are big enough to mean something');
});

const shuffle = (items, roll) => {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(roll() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};
const reorder = (within, roll) => ({
  ...within,
  specs: shuffle(within.specs, roll).map((one) => ({ ...one, tests: shuffle(one.tests, roll) })),
  ...(within.suites && { suites: shuffle(within.suites, roll).map((inner) => reorder(inner, roll)) }),
});

test('the same suite and times met in another order give the same lists, so every CI job plans alike', () => {
  let moved = 0;
  for (let seed = 1; seed <= 100; seed++) {
    const roll = dice(seed);
    const { suite, recorded, total } = invent(roll);
    const again = list(...shuffle(suite.suites, roll).map((one) => reorder(one, roll)));
    if (JSON.stringify(again) !== JSON.stringify(suite)) moved++;
    assert.deepEqual(
      plan(again, Object.fromEntries(shuffle(Object.entries(recorded), roll)), total).map((shard) => shard.text),
      plan(suite, recorded, total).map((shard) => shard.text),
      `seed ${seed}`,
    );
  }
  assert.ok(moved > 90, 'the shuffle changes the order nearly every time');
});

test('lists that leave a test out, hold one twice or hold a stranger are not a plan', () => {
  const keys = [k('a'), k('b'), k('c')];
  const text = (...names) => ['# Shard 1 of 2.', '', ...names].join('\n') + '\n';
  assert.deepEqual(holes(keys, [text(k('a'), k('b')), text(k('c'))]), []);
  assert.deepEqual(holes(keys, [text(k('a')), text(k('c'))]), [`in no list: ${k('b')}`]);
  assert.deepEqual(holes(keys, [text(k('a'), k('b')), text(k('c'), k('b'))]), [`in a list more than once: ${k('b')}`]);
  assert.deepEqual(holes(keys, [text(k('a'), k('a'), k('b')), text(k('c'))]), [`in a list more than once: ${k('a')}`]);
  assert.deepEqual(holes(keys, [text(k('a'), k('b')), text(k('c'), k('d'))]), [`not a test of the suite: ${k('d')}`]);
  assert.deepEqual(holes(keys, [text(), text()]).length, 3);
});

// The report of a run is the list with results in it. This is a test as CI run 51679187076 reported it, without the
// output and attachments. A test that test.skip or test.fixme switches off is reported too, with one skipped result:
// seen by running Playwright 1.66.1 on a throwaway suite.
const ran = (projectName, duration, status = 'passed') => ({
  timeout: 180000,
  annotations: [],
  expectedStatus: status,
  projectId: projectName,
  projectName,
  results: [{ workerIndex: 0, parallelIndex: 0, status, duration, retry: 0, startTime: '2026-12-24T22:35:17.604Z' }],
  status: status === 'passed' ? 'expected' : 'skipped',
});
const reported = (title, ...entries) => ({ title, tests: entries });
const listFile = (...names) => ['# Shard 1 of 2. Tests: 3. Planned: 19.2 s.', ...names].join('\n') + '\n';

test('check passes a shard that ran exactly its list, tests that are switched off included', () => {
  const report = list(
    file(
      'a.spec.js',
      [reported('a', ran('desktop', 8335)), reported('fixme', ran('desktop', 0, 'skipped'))],
      [block('outer', [reported('b', ran('desktop', 10893))])],
    ),
  );
  const shard = listFile(k('a'), k('fixme'), k('outer › b'));
  assert.deepEqual(compare(shard, report), { missing: [], extra: [], twice: [] });
});

test('check catches a planned test that did not run', () => {
  // Playwright runs what it can find of a list and exits 0 without a word about the rest.
  const report = list(file('a.spec.js', [reported('a', ran('desktop', 8335))]));
  assert.deepEqual(compare(listFile(k('a'), k('b')), report), { missing: [k('b')], extra: [], twice: [] });
  // A test the report names but holds no result for did not run either: the run was cut short before it.
  const cut = list(file('a.spec.js', [reported('a', ran('desktop', 8335)), spec('b', 'desktop')]));
  assert.deepEqual(compare(listFile(k('a'), k('b')), cut), { missing: [k('b')], extra: [], twice: [] });
  assert.deepEqual(compare(listFile(k('a'), k('b')), list()), { missing: [k('a'), k('b')], extra: [], twice: [] });
});

test('check catches a test that ran and was not planned', () => {
  const report = list(file('a.spec.js', [reported('a', ran('desktop', 8335)), reported('b', ran('desktop', 10893))]));
  assert.deepEqual(compare(listFile(k('a')), report), { missing: [], extra: [k('b')], twice: [] });
  // The right title in the wrong project is another test.
  const phone = list(file('a.spec.js', [reported('a', ran('phone-portrait', 2100))]));
  assert.deepEqual(compare(listFile(k('a')), phone), {
    missing: [k('a')],
    extra: ['[phone-portrait] › a.spec.js › a'],
    twice: [],
  });
});

test('check catches a test that ran twice', () => {
  // How --repeat-each=2 is reported: one spec holding two tests of the same project.
  const report = list(
    file('a.spec.js', [
      reported('a', ran('desktop', 8335), ran('desktop', 8112)),
      reported('b', ran('desktop', 10893)),
    ]),
  );
  assert.deepEqual(compare(listFile(k('a'), k('b')), report), { missing: [], extra: [], twice: [k('a')] });
});

test('record writes one line a test, sorted by key, in seconds to one decimal', () => {
  // Two shards of CI run 51679187076, with the times it reported in milliseconds, and a test that was switched off.
  const early = list(
    file(
      'phone.spec.js',
      [],
      [block('layout', [reported('upright the controls are a top bar', ran('phone-landscape', 1888))])],
    ),
    file('build.spec.js', [reported('undo reaches back 80 steps and no further', ran('desktop', 164864))]),
  );
  const late = list(
    file('build.spec.js', [
      reported('a click between studs', ran('desktop', 10893)),
      reported('not yet', ran('desktop', 0, 'skipped')),
      // Named by the report and never reached: no time is known for it, so none is written.
      spec('cut short', 'desktop'),
    ]),
  );
  assert.equal(
    durations([early, late]),
    [
      '{',
      '  "[desktop] › build.spec.js › a click between studs": 10.9,',
      '  "[desktop] › build.spec.js › not yet": 0.0,',
      '  "[desktop] › build.spec.js › undo reaches back 80 steps and no further": 164.9,',
      '  "[phone-landscape] › phone.spec.js › layout › upright the controls are a top bar": 1.9',
      '}',
      '',
    ].join('\n'),
  );
  assert.equal(durations([late, early]), durations([early, late]));
});

// The reports a run of a listed suite would leave, one a shard: the same suites, with a result for each test the
// shard ran. `shardOf` says which shard a key ran in and `ms` how long it took.
const reportsOf = (suite, shardOf, ms) =>
  [0, 1, 2].map((shard) => {
    const walk = (within, path) => ({
      ...within,
      specs: within.specs.map((one) => ({
        ...one,
        tests: one.tests
          .map((entry) => [entry.projectName, [`[${entry.projectName}]`, ...path, one.title].join(' › ')])
          .filter(([, name]) => shardOf[name] === shard)
          .map(([project, name]) => ran(project, ms[name])),
      })),
      ...(within.suites && { suites: within.suites.map((inner) => walk(inner, [...path, inner.title])) }),
    });
    return list(...suite.suites.map((one) => walk(one, [one.file])));
  });

test('a recorded run comes back from the file as the time of each test, under the key plan looks it up by', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const roll = dice(seed);
    const { suite, keys } = invent(roll);
    const ms = Object.fromEntries(keys.map((name) => [name, Math.floor(roll() * 180000)]));
    const shardOf = Object.fromEntries(keys.map((name) => [name, Math.floor(roll() * 3)]));
    const text = durations(reportsOf(suite, shardOf, ms));
    const back = JSON.parse(text);
    assert.deepEqual(Object.keys(back), [...keys].sort(), `seed ${seed}`);
    assert.equal(text.split('\n').length, keys.length + 3, 'one line a test between the braces');
    for (const name of keys) assert.ok(Math.abs(back[name] - ms[name] / 1000) <= 0.05 + 1e-9, `seed ${seed} ${name}`);
    // plan finds every test's own time: nothing falls back on the median, so one shard weighs the sum of the file.
    const sum = Object.values(back).reduce((total, time) => total + time, 0);
    const [whole] = assign(tests(suite), back, 1);
    assert.ok(Math.abs(whole.seconds - sum) < 1e-6, `seed ${seed}`);
    // A run that took exactly the recorded times is recorded as the same bytes.
    const same = Object.fromEntries(keys.map((name) => [name, back[name] * 1000]));
    assert.equal(durations(reportsOf(suite, shardOf, same)), text, `seed ${seed}`);
  }
});
