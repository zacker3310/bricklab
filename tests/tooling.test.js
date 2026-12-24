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
      assert.ok(name.startsWith('node:') || name.startsWith('.'), `${file} imports ${name}, which a deploy cannot load`);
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
