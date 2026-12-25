// Guards on the test tooling itself. The browser tests need Playwright, and Vercel runs `npm test` during a deploy with
// dependency installation switched off, so anything under `npm test` has to run on plain Node.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const pkg = JSON.parse(read('package.json'));

test('npm test stays on plain Node, because the deploy runs it without installing dependencies', () => {
  assert.equal(pkg.scripts.test, 'node --test tests/*.test.js');
  assert.equal(JSON.parse(read('vercel.json')).installCommand, '');
  for (const file of readdirSync(new URL('.', import.meta.url))) {
    if (!file.endsWith('.js')) continue;
    const imports = [...read('tests/' + file).matchAll(/from\s+['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g)];
    for (const [, a, b] of imports) {
      const name = a || b;
      assert.ok(
        name.startsWith('node:') || name.startsWith('.'),
        `${file} imports ${name}, which a deploy cannot load`,
      );
    }
  }
});

test('the studio ships with no runtime dependencies', () => {
  assert.deepEqual(Object.keys(pkg.dependencies || {}), []);
});

test('the CI browser container matches the installed Playwright, so Linux baselines and CI agree', () => {
  const installed = pkg.devDependencies['@playwright/test'];
  assert.match(installed, /^\d+\.\d+\.\d+$/, 'pin an exact version');
  const image = read('.github/workflows/ci.yml').match(/mcr\.microsoft\.com\/playwright:v([\d.]+)-/);
  assert.ok(image, 'the browser job runs in the Playwright container');
  assert.equal(image[1], installed);
});

test('a picture CI drew is matched to the Linux baseline it belongs to', async () => {
  const { pairs } = await import('../tools/baselines.mjs');
  const at = '/__w/bricklab/bricklab/e2e/';
  const shot = (arg, dir) => [
    { name: `${arg}-expected.png`, path: `${at}__screenshots__/visual.spec.js/${arg}-desktop-linux.png` },
    { name: `${arg}-actual.png`, path: `${at}.results/${dir}/${arg}-actual.png` },
    { name: `${arg}-diff.png`, path: `${at}.results/${dir}/${arg}-diff.png` },
  ];
  const result = (attachments) => ({ tests: [{ results: [{ attachments }] }] });
  const report = {
    suites: [
      {
        specs: [
          result([...shot('empty-plate', 'visual-empty-desktop'), { name: 'trace', path: `${at}.results/t.zip` }]),
        ],
        // A second run of the same test (repeat-each): the later picture is the one to keep.
        suites: [
          {
            specs: [
              result(shot('wheel', 'visual-wheel-desktop')),
              result(shot('wheel', 'visual-wheel-desktop-repeat1')),
            ],
          },
        ],
      },
      { specs: [result([{ name: 'screenshot', path: `${at}.results/x/test-failed-1.png` }])] },
    ],
  };
  assert.deepEqual(pairs(report), [
    {
      baseline: 'e2e/__screenshots__/visual.spec.js/empty-plate-desktop-linux.png',
      actual: 'e2e/.results/visual-empty-desktop/empty-plate-actual.png',
    },
    {
      baseline: 'e2e/__screenshots__/visual.spec.js/wheel-desktop-linux.png',
      actual: 'e2e/.results/visual-wheel-desktop-repeat1/wheel-actual.png',
    },
  ]);
  // Only Linux baselines are CI's to decide: a Mac picture in a CI report means the report is not what it seems.
  const mac = [{ name: 'a-expected.png', path: `${at}__screenshots__/v.spec.js/a-desktop-darwin.png` }];
  mac.push({ name: 'a-actual.png', path: `${at}.results/v/a-actual.png` });
  assert.throws(() => pairs({ suites: [{ specs: [result(mac)] }] }), /not a Linux baseline/);
});

test('CI keeps what a failed browser run leaves behind', () => {
  const ci = read('.github/workflows/ci.yml');
  // The results live in dot-directories, which the upload step leaves out unless told otherwise, and says nothing.
  assert.match(ci, /include-hidden-files: true/);
  assert.match(ci, /if-no-files-found: error/);
  assert.match(read('playwright.config.js'), /\['json', \{ outputFile: 'e2e\/\.results\/results\.json' \}\]/);
});

test('CI runs for every pull request, once for each tree, and on request against a deployed studio', () => {
  const ci = read('.github/workflows/ci.yml').replace(/^ *#.*\n/gm, '');
  const block = (name) => ci.match(new RegExp(`^${name}:\\n((?: .*\\n)*)`, 'm'))?.[1];
  // Main gets the tree its pull request was tested as (tools/ship.mjs refuses a branch that is behind), so a push to
  // main is not a reason to test it again.
  const on = block('on').match(/^ {2}\w+/gm);
  assert.deepEqual(on, ['  pull_request', '  workflow_dispatch']);
  assert.match(block('on'), /^ {2}pull_request:$/m, 'no branch or path is left out');
  // The address is a value the tests read. In a command it would be code that whoever starts the run could write.
  assert.match(ci, /^ {4}env:\n {6}BASE_URL: \$\{\{ inputs\.address \}\}$/m);
  assert.equal(ci.match(/inputs\./g).length, 1);
  assert.match(block('concurrency'), /^ {2}group: ci-\$\{\{ github\.event_name \}\}-\$\{\{ github\.ref \}\}$/m);
});

test('a merge needs every CI job that guards the code', () => {
  const ci = read('.github/workflows/ci.yml');
  const required = read('tools/ship.mjs').match(/const REQUIRED = \[([^\]]+)\]/)[1];
  for (const job of ['test', 'lint', 'browser']) {
    assert.match(ci, new RegExp(`^  ${job}:$`, 'm'), `CI has a ${job} job`);
    assert.ok(required.includes(`'${job}'`), `the merge gate waits for ${job}`);
  }
  assert.equal(pkg.scripts.check, 'npm run lint && npm run format:check && node --test tools/*.test.mjs');
});
