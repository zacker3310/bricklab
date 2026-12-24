// The shard plan decides which CI machine runs which browser test, so a mistake here is a test that no machine runs
// while every check stays green. Each test is one way that could happen, or one way two machines could disagree.
// Run with `npm run check`, not `npm test`: it needs dev dependencies, which a deploy does not install.
import test from 'node:test';
import assert from 'node:assert/strict';
import { assign, plan, tests } from './shards.mjs';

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
