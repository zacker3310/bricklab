// The shard plan decides which CI machine runs which browser test, so a mistake here is a test that no machine runs
// while every check stays green. Each test is one way that could happen, or one way two machines could disagree.
// Run with `npm run check`, not `npm test`: it needs dev dependencies, which a deploy does not install.
import test from 'node:test';
import assert from 'node:assert/strict';
import { tests } from './shards.mjs';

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
const suite = (title, specs, suites) => ({ title, file: 'a.spec.js', specs, ...(suites && { suites }) });
const file = (name, specs, suites) => ({ title: name, file: name, specs, ...(suites && { suites }) });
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
          suite('outer', [spec('same', 'desktop')], [suite('middle', [], [suite('inner', [spec('deep', 'desktop')])])]),
          suite('other', [spec('same', 'desktop')]),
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
  const found = tests(list(file('a.spec.js', [], [suite('', [spec('inside a block with no title', 'desktop')])])));
  assert.deepEqual(found[0].titles, ['inside a block with no title']);
  assert.equal(found[0].key, '[desktop] › a.spec.js › inside a block with no title');
});
