// The shard plan decides which CI machine runs which browser test, so a mistake here is a test that no machine runs
// while every check stays green. Each test is one way that could happen, or one way two machines could disagree.
// Run with `npm run check`, not `npm test`: the last tests ask the installed Playwright what it makes of the lists.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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
// Playwright says of every test which file it was declared in. Unless the test here says otherwise, that is this one.
const declaredIn = (name, within) => ({
  ...within,
  specs: within.specs.map((one) => ({ file: name, ...one })),
  ...(within.suites && { suites: within.suites.map((inner) => declaredIn(name, inner)) }),
});
const file = (name, specs, suites) => ({ ...declaredIn(name, block(name, specs, suites)), file: name });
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

test('plan refuses a test declared by a function in another file, which no line of a list file selects', () => {
  // Playwright loads a file by the name of the spec and picks a test by the name of the file that called test().
  const shared = { ...spec('shared', 'desktop'), file: 'support/shared.js' };
  const message = refused(file('a.spec.js', [spec('own', 'desktop'), shared], [block('group', [shared])]));
  assert.match(message, /a test is declared in another file, support\/shared\.js: desktop a\.spec\.js \["shared"\]$/m);
  assert.match(message, /support\/shared\.js: desktop a\.spec\.js \["group","shared"\]$/m);
  assert.doesNotMatch(message, /own/);
});

test('plan refuses a list that Playwright could not finish, which holds no tests at all', () => {
  // What the list is when one spec file has a mistake in it: every file is left out, not only that one.
  const broken = {
    suites: [],
    errors: [{ message: 'Error: duplicate test title "twin", first declared in bad.spec.js:3' }],
  };
  assert.throws(() => plan(broken, {}, 2), /Playwright could not list the suite: Error: duplicate test title "twin"/);
});

test('plan refuses a list with no tests in it, which would be twenty green shards that ran nothing', () => {
  assert.throws(() => plan(list(), {}, 20), /Playwright listed no tests/);
  assert.throws(() => plan(list(file('a.spec.js', [])), {}, 20), /Playwright listed no tests/);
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
  if (!keys.length) {
    files[0].specs.push({ ...spec('the only test', 'desktop'), file: files[0].file });
    keys.push(`[desktop] › ${files[0].file} › the only test`);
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

test('plan makes that proof on its own lists, and catches what the refusals do not look for', () => {
  // The refusals read titles. A line break in a file's name gets past them and splits the test's line in two.
  assert.throws(
    () => plan(list(file('a\nb.spec.js', [spec('a', 'desktop')])), {}, 2),
    /The lists would not hold the suite:\n {2}in no list: \[desktop\] › a\nb\.spec\.js › a\n/,
  );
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
  // Nor did one the run was cut short in the middle of, nor one that was meant to pass and came out skipped, which is
  // how 1.66.1 reports the tests after a failure in a serial block and the test a global time limit stops. A test that
  // failed did run: the red is Playwright's to give.
  const stopped = (status) =>
    list(file('a.spec.js', [reported('a', { ...ran('desktop', 8335, status), expectedStatus: 'passed' })]));
  assert.deepEqual(compare(listFile(k('a')), stopped('interrupted')), { missing: [k('a')], extra: [], twice: [] });
  assert.deepEqual(compare(listFile(k('a')), stopped('skipped')), { missing: [k('a')], extra: [], twice: [] });
  assert.deepEqual(compare(listFile(k('a')), stopped('failed')), { missing: [], extra: [], twice: [] });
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
  // How a retry is reported: one test with two results. Playwright calls it flaky and exits 0, and this repository has
  // no retries, whatever one spec may ask for.
  const flaky = { ...ran('desktop', 8335), status: 'flaky' };
  flaky.results = [
    { ...flaky.results[0], status: 'failed' },
    { ...flaky.results[0], retry: 1 },
  ];
  const retried = list(file('a.spec.js', [reported('a', flaky), reported('b', ran('desktop', 10893))]));
  assert.deepEqual(compare(listFile(k('a'), k('b')), retried), { missing: [], extra: [], twice: [k('a')] });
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

const ROOT = new URL('../', import.meta.url).pathname;

test('with the recorded times, the heaviest of twenty shards is within 10 percent of the mean', () => {
  const recorded = JSON.parse(readFileSync(join(ROOT, 'e2e/durations.json'), 'utf8'));
  // The suite as it was when it was recorded: one test a line of the file.
  const shards = assign(
    Object.keys(recorded).map((name) => ({ key: name })),
    recorded,
    20,
  );
  const mean = Object.values(recorded).reduce((total, time) => total + time, 0) / 20;
  const heaviest = Math.max(...shards.map((shard) => shard.seconds));
  assert.ok(mean > 60, `a mean of ${mean} s is no record of this suite`);
  assert.ok(heaviest <= mean * 1.1, `the heaviest shard is planned at ${heaviest} s against a mean of ${mean} s`);
});

// The command line, run for real on a copy of the tool in a scratch tree: it looks for e2e/ beside its own folder,
// so nothing here touches the results of a real run.
function scratchTree(t) {
  const root = mkdtempSync(join(tmpdir(), 'shards-'));
  t.after(() => rmSync(root, { recursive: true }));
  for (const folder of ['tools', 'e2e/.shards', 'e2e/.results', 'run/browser-results-1/.results', 'run/empty'])
    mkdirSync(join(root, folder), { recursive: true });
  copyFileSync(join(ROOT, 'tools/shards.mjs'), join(root, 'tools/shards.mjs'));
  const run = (...args) => spawnSync(process.execPath, [join(root, 'tools/shards.mjs'), ...args], { encoding: 'utf8' });
  const write = (path, content) => writeFileSync(join(root, path), content);
  return { root, run, write };
}

test('check exits 0 for a shard that ran its list, and 1 with the names when it did not', (t) => {
  const { run, write } = scratchTree(t);
  write('e2e/.shards/2-of-3.txt', listFile(k('a'), k('b')));
  const both = [reported('a', ran('desktop', 8335)), reported('b', ran('desktop', 10893))];
  write('e2e/.results/results.json', JSON.stringify(list(file('a.spec.js', both))));
  const fine = run('check', '2', '3');
  assert.equal(fine.status, 0, fine.stderr);
  assert.match(fine.stdout, /Shard 2 of 3 ran the 2 tests planned for it, each once\./);

  write(
    'e2e/.results/results.json',
    JSON.stringify(list(file('a.spec.js', [both[0], reported('c', ran('desktop', 5))]))),
  );
  const wrong = run('check', '2', '3');
  assert.equal(wrong.status, 1);
  assert.match(wrong.stderr, /Shard 2 of 3 did not run its plan/);
  assert.match(wrong.stderr, /planned and not run: \[desktop\] › a\.spec\.js › b$/m);
  assert.match(wrong.stderr, /run and not planned: \[desktop\] › a\.spec\.js › c$/m);

  write('e2e/.results/results.json', JSON.stringify(list(file('a.spec.js', [...both, both[0]]))));
  const twice = run('check', '2', '3');
  assert.equal(twice.status, 1);
  assert.match(twice.stderr, /run more than once: \[desktop\] › a\.spec\.js › a$/m);
});

test('check fails a shard that left no report, and one that was never planned', (t) => {
  const { run, write } = scratchTree(t);
  write('e2e/.shards/1-of-3.txt', listFile(k('a')));
  const silent = run('check', '1', '3');
  assert.equal(silent.status, 1);
  assert.match(silent.stderr, /Shard 1 of 3 left no report at e2e\/\.results\/results\.json/);
  // An empty list and an empty report are a shard with nothing to do, which is not a failure.
  write('e2e/.shards/3-of-3.txt', '# Shard 3 of 3. Tests: 0. Planned: 0.0 s.\n');
  write('e2e/.results/results.json', JSON.stringify(list()));
  assert.equal(run('check', '3', '3').status, 0);
  const unplanned = run('check', '2', '3');
  assert.equal(unplanned.status, 1);
  assert.match(unplanned.stderr, /2-of-3\.txt/);
});

test('record rewrites e2e/durations.json from the folders of a run, and refuses a folder with no report', (t) => {
  const { root, run, write } = scratchTree(t);
  const report = list(file('a.spec.js', [reported('b', ran('desktop', 10893)), reported('a', ran('desktop', 8335))]));
  write('run/browser-results-1/.results/results.json', JSON.stringify(report));
  const done = run('record', join(root, 'run/browser-results-1'));
  assert.equal(done.status, 0, done.stderr);
  assert.match(done.stdout, /2 tests, 19\.2 s/);
  assert.equal(
    readFileSync(join(root, 'e2e/durations.json'), 'utf8'),
    `{\n  "${k('a')}": 8.3,\n  "${k('b')}": 10.9\n}\n`,
  );
  const refused = run('record', join(root, 'run/browser-results-1'), join(root, 'run/empty'));
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /run\/empty holds no \.results\/results\.json/);
  assert.match(readFileSync(join(root, 'e2e/durations.json'), 'utf8'), /8\.3/, 'the file is left as it was');
});

test('the command line says how it is called when it is called wrongly', (t) => {
  const { run } = scratchTree(t);
  for (const args of [
    [],
    ['plan'],
    ['plan', '0'],
    ['plan', 'x'],
    ['check', '3'],
    ['check', '4', '3'],
    ['check', '0', '3'],
    ['record'],
    ['shuffle', '3'],
  ]) {
    const said = run(...args);
    assert.equal(said.status, 2, args.join(' '));
    assert.match(
      said.stderr,
      /usage: node tools\/shards\.mjs plan <total> \| check <k> <total> \| record <folder>\.\.\./,
    );
  }
});

// A throwaway Playwright project around a copy of the tool, for what only the installed Playwright can say of a suite
// this repository must never hold. It is listed and nothing more: no test in it runs.
function scratchSuite(t, specs) {
  const tree = scratchTree(t);
  symlinkSync(join(ROOT, 'node_modules'), join(tree.root, 'node_modules'));
  tree.write('playwright.config.js', "export default { testDir: 'e2e', projects: [{ name: 'desktop' }] };\n");
  tree.write('e2e/durations.json', '{}\n');
  for (const [name, body] of Object.entries(specs))
    tree.write(`e2e/${name}`, `import { test } from '@playwright/test';\n\n${body}\n`);
  return tree;
}

test('plan reads the list whatever a spec file prints while it loads', (t) => {
  const { root, run } = scratchSuite(t, {
    'loud.spec.js': "console.log('loading');\ntest('a', () => {});\ntest('b', () => {});",
  });
  const said = run('plan', '2');
  assert.equal(said.status, 0, said.stderr.slice(0, 300));
  const texts = [1, 2].map((shard) => readFileSync(join(root, `e2e/.shards/${shard}-of-2.txt`), 'utf8'));
  assert.deepEqual(texts.flatMap(lines), ['[desktop] › loud.spec.js › a', '[desktop] › loud.spec.js › b']);
});

test('plan stops and says why when a spec file does not load, though the other files are fine', (t) => {
  const { run } = scratchSuite(t, {
    'fine.spec.js': "test('a', () => {});",
    'twins.spec.js': "test('twin', () => {});\ntest('twin', () => {});",
  });
  const said = run('plan', '2');
  assert.equal(said.status, 1);
  assert.match(
    said.stderr,
    /^No plan was made:\n {2}Playwright could not list the suite: Error: duplicate test title "twin"/,
  );
});

test('plan names the tests that a function in another file declares, as the installed Playwright lists them', (t) => {
  const { root, run, write } = scratchSuite(t, {
    'a.spec.js': "import { shared } from './support/shared.js';\n\nshared();\ntest('own', () => {});",
  });
  mkdirSync(join(root, 'e2e/support'));
  const body = "export const shared = () => test('shared', () => {});";
  write('e2e/support/shared.js', `import { test } from '@playwright/test';\n\n${body}\n`);
  const said = run('plan', '2');
  assert.equal(said.status, 1);
  assert.match(said.stderr, /^No plan was made:\n {2}a test is declared in another file, support\/shared\.js: .*\n$/);
});

test('plan trusts no list but the one Playwright has just written, and no exit but 0', (t) => {
  const { root, run, write } = scratchTree(t);
  write('e2e/durations.json', '{}\n');
  mkdirSync(join(root, 'node_modules/.bin'), { recursive: true });
  // What stands in for Playwright here does as this says and nothing else.
  const playwright = (script) =>
    writeFileSync(join(root, 'node_modules/.bin/playwright'), `#!/bin/sh\n${script}\n`, { mode: 0o755 });
  const earlier = JSON.stringify(list(file('a.spec.js', [spec('a', 'desktop'), spec('b', 'desktop')])));
  const writes = `printf '%s' '${earlier}' > "$PLAYWRIGHT_JSON_OUTPUT_FILE"`;

  playwright(writes);
  assert.equal(run('plan', '2').status, 0, 'the stand-in is good enough to plan from');
  // It writes nothing this time: the list of the plan before is still there, and it is not this suite.
  playwright('exit 0');
  const none = run('plan', '2');
  assert.equal(none.status, 1);
  assert.match(none.stderr, /playwright test --list --reporter=json wrote no list/);
  // It writes a list and fails without a reason in it.
  playwright(`${writes}; exit 3`);
  const failed = run('plan', '2');
  assert.equal(failed.status, 1);
  assert.match(failed.stderr, /playwright test --list --reporter=json exited 3/);
});

// The real suite, asked of the installed Playwright. `--list` starts no browser and no server. Its plain list names
// each test on a line as a list file may: [project] › file:line:column › titles. The reporter is named because on CI
// the configured ones would leave a report of the listing where the report of a run belongs.
const listedBy = (...args) => {
  const bin = join(ROOT, 'node_modules/.bin/playwright');
  const out = execFileSync(bin, ['test', '--list', '--reporter=list', ...args], { cwd: ROOT, encoding: 'utf8' });
  const found = out
    .split('\n')
    .filter((line) => line.startsWith('  ['))
    .map((line) => {
      const [project, at, ...titles] = line.trim().split(' › ');
      return [project, at.replace(/:\d+:\d+$/, ''), ...titles].join(' › ');
    });
  assert.equal(found.length, Number(out.match(/^Total: (\d+) tests? in/m)[1]), 'every line of the list was read');
  return found;
};
let planned;
const realPlan = () => {
  if (planned) return planned;
  const said = execFileSync(process.execPath, ['tools/shards.mjs', 'plan', '20'], { cwd: ROOT, encoding: 'utf8' });
  const texts = Array.from({ length: 20 }, (_, index) =>
    readFileSync(join(ROOT, `e2e/.shards/${index + 1}-of-20.txt`), 'utf8'),
  );
  return (planned = { said, texts });
};

test('on the real suite, the twenty lists together hold exactly the tests Playwright lists', () => {
  const every = listedBy();
  const { said, texts } = realPlan();
  assert.ok(every.length >= 450, `${every.length} tests`);
  assert.deepEqual(texts.flatMap(lines).sort(), [...every].sort());
  assert.equal(said.match(/^ *\d+ +\d+ +[\d.]+$/gm).length, 20, 'a row of the table for each shard');
});

test("on the real suite, Playwright's own reading of a list file selects exactly the tests it names", () => {
  const { texts } = realPlan();
  const projects = new Set();
  for (const shard of [1, 10, 20]) {
    const names = lines(texts[shard - 1]);
    assert.ok(names.length > 0, `shard ${shard} has tests`);
    assert.deepEqual(
      listedBy('--test-list', `e2e/.shards/${shard}-of-20.txt`).sort(),
      [...names].sort(),
      `shard ${shard}`,
    );
    for (const name of names) projects.add(name.slice(0, name.indexOf(']') + 1));
  }
  // Between them the three lists reach every project, a describe block and a file of top-level tests.
  assert.deepEqual([...projects].sort(), ['[desktop]', '[phone-landscape]', '[phone-portrait]']);
});

// One job of the workflow as text, without its comments, and the steps of it.
const job = (ci, name) => {
  const [, text] = ci.replace(/^ *#.*\n/gm, '').match(new RegExp(`^  ${name}:\\n((?: {4}.*\\n|\\n)*)`, 'm'));
  const steps = text.split(/^ {6}- /m).slice(1);
  return { text: text.trimEnd(), steps: steps.map((step) => step.trimEnd()) };
};

test('CI runs every shard of one plan: plan, then the tests of its list, then the check, with one total', () => {
  const ci = readFileSync(join(ROOT, '.github/workflows/ci.yml'), 'utf8');
  const { text, steps } = job(ci, 'browser-shard');
  const total = Number(text.match(/node tools\/shards\.mjs plan (\d+)/)?.[1]);
  assert.ok(total > 1, 'the browser job plans its shards');
  // A shard with no job is a list of tests that nothing runs, and every job that exists would be green. The numbers are
  // all the matrix holds: an exclude under them would take a job away.
  const matrix = text.match(/^ {6}matrix:\n((?: {8}.*\n)*)/m)[1];
  const numbers = Array.from({ length: total }, (_, index) => index + 1);
  assert.equal(matrix, `        shard: [${numbers.join(', ')}]\n`);
  assert.ok(
    text.includes(`    name: browser (\${{ matrix.shard }}/${total})\n`),
    'the jobs are named browser (K/total)',
  );
  // The three are whole steps, one straight after the other, so none has a condition that could skip it, and the upload
  // may fail without taking the check with it.
  const at = steps.findIndex((step) => step.includes('shards.mjs plan'));
  assert.deepEqual(steps.slice(at, at + 3), [
    `run: node tools/shards.mjs plan ${total}`,
    `id: tests\n        run: npm run test:e2e -- --test-list e2e/.shards/\${{ matrix.shard }}-of-${total}.txt`,
    `run: node tools/shards.mjs check \${{ matrix.shard }} ${total}`,
  ]);
  // On a step or on the whole job, this would let a red one pass.
  assert.doesNotMatch(text, /continue-on-error/);
  assert.doesNotMatch(ci, /--shard[= ]/, 'nothing still fills a shard by count');
});

test('CI keeps the report of every shard whose tests started, and does not look for one when they did not', () => {
  // When plan refuses the suite its reason is the last thing the job says, not that an upload found no report. Any other
  // outcome of the tests uploads, a cancelled run aside, and so does a misspelt id.
  const { steps } = job(readFileSync(join(ROOT, '.github/workflows/ci.yml'), 'utf8'), 'browser-shard');
  const upload = steps.find((step) => step.startsWith('uses: actions/upload-artifact'));
  assert.match(upload, /^ {8}if: \$\{\{ !cancelled\(\) && steps\.tests\.outcome != 'skipped' \}\}$/m);
});

test('the check that a merge waits for is green only when every shard is', () => {
  // The whole job: always run, because a job skipped after a red shard would not be red itself, and one command.
  const { text } = job(readFileSync(join(ROOT, '.github/workflows/ci.yml'), 'utf8'), 'browser');
  assert.equal(
    text,
    [
      '    needs: browser-shard',
      '    if: ${{ always() }}',
      '    runs-on: ubuntu-latest',
      '    steps:',
      '      - run: test "${{ needs.browser-shard.result }}" = "success"',
    ].join('\n'),
  );
});
