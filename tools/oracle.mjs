// Cuts the slice 3 oracle: the frozen copies of the domain modules in tests/oracle-1/ that tests/identical.test.js
// holds the live modules to.
//
//   node tools/oracle.mjs cut
//
// `cut` copies the eight modules from dist/src/ over tests/oracle-1/ and rewrites their SHA-256 pins in
// tests/oracle-1.test.js. Before it writes anything it runs the pin test, and then the identity test in full, every pair
// of shapes included, on the tree as it stands. It refuses when either fails: a copy that was edited by hand, or a live
// module that no longer behaves as the copies do. Cutting a new oracle must never be the way a difference is made to go
// away, so there is no flag that forces it. What it does follow is a change the identity test cannot see, such as a
// comment, a layout or a faster way to the same answers. Where the copies already are the live modules it writes
// nothing.
//
// It is run by hand, once, when the branch that holds the oracle is moved onto the main it has to be cut from.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const MODULES = ['bom.js', 'cad.js', 'check.js', 'connect.js', 'model.js', 'params.js', 'snap.js', 'steps.js'];
const LIVE = 'dist/src',
  ORACLE = 'tests/oracle-1',
  PIN_TEST = 'tests/oracle-1.test.js',
  IDENTITY_TEST = 'tests/identical.test.js',
  START = '// pins:start\n',
  END = '// pins:end\n';

const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');

// The text of the pin test with the lines between its two marks written again for these pins.
export function withPins(text, pins) {
  const from = text.indexOf(START),
    to = text.indexOf(END);
  if (from < 0 || to < from || text.indexOf(START, from + 1) >= 0 || text.indexOf(END, to + 1) >= 0)
    throw new Error(`${PIN_TEST} has to hold one "// pins:start" line and, after it, one "// pins:end" line`);
  const lines = MODULES.map((file) => `  '${file}': '${pins[file]}',\n`).join('');
  return `${text.slice(0, from + START.length)}const PINS = {\n${lines}};\n${text.slice(to)}`;
}

// Runs test files in the tree and says whether they passed, with the end of what they printed. What would make them
// look at less is not handed on: a test runner that finds NODE_TEST_CONTEXT set takes itself to be inside another one
// and runs no files at all, BRICKLAB_SEED has the identity test run one seed and no other, and NODE_OPTIONS can name
// the tests to skip. Each may still be set in the shell of somebody who has just replayed a failure.
function passes(root, files, extra = {}) {
  const env = { ...process.env, ...extra };
  for (const name of ['NODE_TEST_CONTEXT', 'BRICKLAB_SEED', 'NODE_OPTIONS']) delete env[name];
  const run = spawnSync(process.execPath, ['--test', ...files], {
    cwd: root,
    env,
    encoding: 'utf8',
    maxBuffer: 1 << 26,
  });
  return { ok: run.status === 0, output: `${run.stdout}${run.stderr}`.trim().split('\n').slice(-40).join('\n') };
}

// Returns the modules it copied. Throws, having written nothing, when the tree is not fit to cut from.
export function cut(root, say = () => {}) {
  const pinTest = readFileSync(join(root, PIN_TEST), 'utf8'),
    live = Object.fromEntries(MODULES.map((file) => [file, readFileSync(join(root, LIVE, file))])),
    changed = MODULES.filter((file) => !live[file].equals(readFileSync(join(root, ORACLE, file)))),
    next = withPins(pinTest, Object.fromEntries(MODULES.map((file) => [file, sha(live[file])])));
  const pins = passes(root, [PIN_TEST]);
  if (!pins.ok)
    throw new Error(
      `Refused: ${PIN_TEST} fails, so a copy in ${ORACLE}/ is not the module that was cut. Put the copies back ` +
        `(git checkout -- ${ORACLE} ${PIN_TEST}) before cutting.\n${pins.output}`,
    );
  if (!changed.length) {
    say(`Nothing to cut: the ${MODULES.length} copies in ${ORACLE}/ are the live modules.`);
    return [];
  }
  say(`${changed.join(', ')} differ from the copies. Running ${IDENTITY_TEST} in full first.`);
  const identity = passes(root, [IDENTITY_TEST], { BRICKLAB_FULL: '1' });
  if (!identity.ok)
    throw new Error(
      `Refused: ${IDENTITY_TEST} fails, so the live modules do not behave as the oracle does. A new oracle is not ` +
        `the way to make a difference go away.\n${identity.output}`,
    );
  for (const file of changed) writeFileSync(join(root, ORACLE, file), live[file]);
  writeFileSync(join(root, PIN_TEST), next);
  const after = passes(root, [PIN_TEST]);
  if (!after.ok) throw new Error(`${PIN_TEST} fails on the oracle just cut.\n${after.output}`);
  for (const file of changed) say(`${ORACLE}/${file} cut from ${LIVE}/${file}, pinned at ${sha(live[file])}`);
  return changed;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv[2] !== 'cut' || process.argv.length > 3) {
    console.error('Usage: node tools/oracle.mjs cut');
    process.exit(2);
  }
  try {
    cut(fileURLToPath(new URL('../', import.meta.url)), console.log);
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
}
