// The oracle cutter may follow a change the identity test cannot see and must refuse every other one. Each test here
// is one of those cases, run on a small tree of its own: eight one-line modules, their copies, the real pin test with
// pins for them, and an identity test that compares one answer. The real identity test takes too long to run from here.
// Run with `npm run check`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { MODULES, cut, withPins } from './oracle.mjs';

const REPO = fileURLToPath(new URL('../', import.meta.url));
const sha = (text) => createHash('sha256').update(text).digest('hex');
const source = (file, answer = 2) =>
  `// ${file}\nexport const name = '${file}';\nexport const twice = (n) => n * ${answer};\n`;
const IDENTITY = `import test from 'node:test';
import assert from 'node:assert/strict';
import * as oracle from './oracle-1/model.js';
import * as live from '../dist/src/model.js';
test('the live model answers as the oracle does', () => assert.equal(live.twice(21), oracle.twice(21)));
`;

// A tree fit to cut from: the copies are the live modules and the pins are theirs.
function tree(t) {
  const root = mkdtempSync(join(tmpdir(), 'oracle-cut-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const dir of ['dist/src', 'tests/oracle-1', 'tools']) mkdirSync(join(root, dir), { recursive: true });
  writeFileSync(join(root, 'package.json'), '{ "type": "module" }\n');
  for (const file of MODULES)
    for (const dir of ['dist/src', 'tests/oracle-1']) writeFileSync(join(root, dir, file), source(file));
  const pins = Object.fromEntries(MODULES.map((file) => [file, sha(source(file))]));
  writeFileSync(
    join(root, 'tests/oracle-1.test.js'),
    withPins(readFileSync(join(REPO, 'tests/oracle-1.test.js'), 'utf8'), pins),
  );
  writeFileSync(join(root, 'tests/identical.test.js'), IDENTITY);
  cpSync(join(REPO, 'tools/oracle.mjs'), join(root, 'tools/oracle.mjs'));
  return root;
}
// Every file of the tree with its bytes, to tell whether anything was written.
const files = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? files(join(dir, entry.name)) : [join(dir, entry.name)],
  );
const snapshot = (root) => Object.fromEntries(files(root).map((file) => [file, readFileSync(file, 'utf8')]));
const pinTestPasses = (root) => {
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  return spawnSync(process.execPath, ['--test', 'tests/oracle-1.test.js'], { cwd: root, env }).status === 0;
};

test('the pin test in this repository holds a pin for each of the eight modules between the two marks', () => {
  const text = readFileSync(join(REPO, 'tests/oracle-1.test.js'), 'utf8');
  const pins = Object.fromEntries(
    MODULES.map((file) => [file, sha(readFileSync(join(REPO, 'tests/oracle-1', file), 'utf8'))]),
  );
  // Writing the pins it already has changes nothing, so the cutter and the file agree on how they are laid out.
  assert.equal(withPins(text, pins), text);
  assert.deepEqual(readdirSync(join(REPO, 'tests/oracle-1')).sort(), MODULES);
});

test('where the copies are the live modules, cut writes nothing', (t) => {
  const root = tree(t),
    before = snapshot(root),
    said = [];
  assert.deepEqual(
    cut(root, (line) => said.push(line)),
    [],
  );
  assert.deepEqual(snapshot(root), before);
  assert.match(said.join('\n'), /Nothing to cut/);
});

test('a live module that behaves differently is refused, and nothing is written', (t) => {
  const root = tree(t);
  writeFileSync(join(root, 'dist/src/model.js'), source('model.js', 3));
  const before = snapshot(root);
  assert.throws(() => cut(root), /Refused: tests\/identical\.test\.js fails/);
  assert.deepEqual(snapshot(root), before);
});

test('a variable that has the identity test look at less does not get a difference through', (t) => {
  const root = tree(t),
    test = join(root, 'tests/identical.test.js');
  // Like the real one, this identity test looks at one seed when it is told to, and that seed shows nothing.
  writeFileSync(test, IDENTITY.replace('() => assert', '() => process.env.BRICKLAB_SEED || assert'));
  writeFileSync(join(root, 'dist/src/model.js'), source('model.js', 3));
  const before = snapshot(root);
  for (const [name, value] of [
    ['BRICKLAB_SEED', '1'],
    ['NODE_OPTIONS', '--test-skip-pattern=answers'],
  ]) {
    const env = { ...process.env, [name]: value };
    delete env.NODE_TEST_CONTEXT;
    // By itself the variable does make the test pass over the difference.
    const alone = spawnSync(process.execPath, ['--test', 'tests/identical.test.js'], { cwd: root, env });
    assert.equal(alone.status, 0, name);
    const run = spawnSync(process.execPath, ['tools/oracle.mjs', 'cut'], { cwd: root, env, encoding: 'utf8' });
    assert.equal(run.status, 1, name);
    assert.match(run.stderr, /Refused: tests\/identical\.test\.js fails/);
    assert.deepEqual(snapshot(root), before);
  }
});

test('a change the identity test cannot see is cut: that module is copied and its pin rewritten', (t) => {
  const root = tree(t),
    before = snapshot(root),
    quicker = source('model.js') + '// the same answers, sooner\n';
  writeFileSync(join(root, 'dist/src/model.js'), quicker);
  assert.deepEqual(cut(root), ['model.js']);
  const after = snapshot(root),
    pinTest = join(root, 'tests/oracle-1.test.js');
  assert.equal(after[join(root, 'tests/oracle-1/model.js')], quicker);
  assert.ok(after[pinTest].includes(`'model.js': '${sha(quicker)}'`));
  assert.ok(!after[pinTest].includes(sha(source('model.js'))));
  // Nothing else moved: the other seven copies, their pins and the rest of the pin test are as they were.
  for (const file of Object.keys(before))
    if (file !== pinTest && !file.endsWith('/model.js')) assert.equal(after[file], before[file], file);
  assert.equal(after[pinTest].replace(sha(quicker), sha(source('model.js'))), before[pinTest]);
  assert.ok(pinTestPasses(root));
  // And a second cut finds nothing left to do.
  assert.deepEqual(cut(root), []);
});

test('a copy edited by hand is refused, even when it was edited to agree with the live module', (t) => {
  const root = tree(t);
  for (const dir of ['dist/src', 'tests/oracle-1']) writeFileSync(join(root, dir, 'model.js'), source('model.js', 3));
  const before = snapshot(root);
  assert.ok(!pinTestPasses(root));
  assert.throws(() => cut(root), /Refused: tests\/oracle-1\.test\.js fails/);
  assert.deepEqual(snapshot(root), before);
});

test('a pin test that has lost its marks is refused before anything is copied', (t) => {
  const root = tree(t),
    pinTest = join(root, 'tests/oracle-1.test.js');
  writeFileSync(pinTest, readFileSync(pinTest, 'utf8').replace('// pins:end\n', ''));
  writeFileSync(join(root, 'dist/src/model.js'), source('model.js') + '// a comment\n');
  const before = snapshot(root);
  assert.throws(() => cut(root), /pins:start/);
  assert.deepEqual(snapshot(root), before);
});

test('from the command line: cut says what it did, a refusal exits 1, anything else prints the usage', (t) => {
  const root = tree(t),
    env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  const run = (...args) =>
    spawnSync(process.execPath, ['tools/oracle.mjs', ...args], { cwd: root, env, encoding: 'utf8' });
  const idle = run('cut');
  assert.equal(idle.status, 0);
  assert.match(idle.stdout, /Nothing to cut/);
  writeFileSync(join(root, 'dist/src/steps.js'), source('steps.js') + '// a comment\n');
  const done = run('cut');
  assert.equal(done.status, 0, done.stderr);
  assert.match(done.stdout, /tests\/oracle-1\/steps\.js cut from dist\/src\/steps\.js, pinned at [0-9a-f]{64}/);
  writeFileSync(join(root, 'dist/src/model.js'), source('model.js', 3));
  const refused = run('cut');
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /Refused/);
  for (const args of [[], ['status'], ['cut', 'again']]) {
    const usage = run(...args);
    assert.equal(usage.status, 2);
    assert.match(usage.stderr, /Usage: node tools\/oracle\.mjs cut/);
  }
});
