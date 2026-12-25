// The browser tests add up to eighty minutes, so CI deals them out to many machines. Playwright's own --shard gives
// every machine the same number of tests, and the slow ones sit together: one machine took fourteen minutes while five
// took two. This deals them out by how long each test took on CI the last time it was recorded.
//
//   node tools/shards.mjs plan <total>          ask Playwright for every test, deal them to <total> shards by the
//                                               times in e2e/durations.json, and write one list file a shard to
//                                               e2e/.shards/, for playwright test --test-list
//   node tools/shards.mjs check <k> <total>     after shard <k> ran: exit 1 unless the tests in its report,
//                                               e2e/.results/results.json, are exactly the planned ones, each once
//   node tools/shards.mjs record <folder>...    rewrite e2e/durations.json from the reports of a finished CI run:
//                                               gh run download <run> --dir e2e/.ci/<run> --pattern 'browser-results-*'
//                                               node tools/shards.mjs record e2e/.ci/<run>/browser-results-*
//
// A test that no shard runs fails nothing, so neither half of this is taken on trust. plan refuses a suite that a list
// file could not name, and proves on the text it is about to write that every test is in exactly one list. check
// refuses a shard whose report differs from its list: given a list that names a test it cannot find, Playwright runs
// the rest and exits 0. Every CI job makes the plan for itself, which is safe only because the plan depends on
// nothing but the checked-out tree.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = new URL('../', import.meta.url).pathname;
const TIMES = 'e2e/durations.json';
const REPORT = 'e2e/.results/results.json';
const listFile = (k, total) => `e2e/.shards/${k}-of-${total}.txt`;

const key = (project, file, titles) => [`[${project}]`, file, ...titles].join(' › ');

// Every test in Playwright's JSON list of a suite, or in the JSON report of a run, which is the same shape with
// results in it. A file is a suite, a describe block is a suite inside it, and a spec holds one test for each project
// that runs it. A test's key is the line that names it in a list file: its project, its file as a path from e2e/, the
// titles of the describe blocks around it, and its own title. `declared` is the file that called test(), which is
// another one when a spec calls a function that declares tests for it.
export function tests(report) {
  const found = [];
  const visit = (suite, file, blocks) => {
    for (const spec of suite.specs || [])
      for (const { projectName: project, expectedStatus, results } of spec.tests) {
        const titles = [...blocks, spec.title];
        const name = key(project, file, titles);
        found.push({ key: name, project, file, declared: spec.file, titles, expectedStatus, results });
      }
    // A describe block with no title is not part of the path Playwright matches a list file against.
    for (const block of suite.suites || []) visit(block, file, block.title ? [...blocks, block.title] : blocks);
  };
  for (const suite of report.suites) visit(suite, suite.file, []);
  return found;
}

// Why a list file could not name every test of a suite, one line a reason. Playwright reads a list its own way: a line
// at a time, each line cut at every › and the pieces trimmed, and a line with fewer titles than a test has means every
// test under those titles. A name that does not survive that selects nothing, or another test, or too many, and
// Playwright runs what it found and says nothing. And it loads a file by the name of the spec but picks a test by the
// name of the file that declared it, so when those are two files no line selects the test.
function refusals(suite) {
  const problems = [];
  const count = new Map();
  const blocks = new Set();
  for (const test of suite) {
    const shown = `${test.project} ${test.file} ${JSON.stringify(test.titles)}`;
    count.set(test.key, (count.get(test.key) || 0) + 1);
    for (let depth = 1; depth < test.titles.length; depth++)
      blocks.add(key(test.project, test.file, test.titles.slice(0, depth)));
    if (test.declared !== test.file) problems.push(`a test is declared in another file, ${test.declared}: ${shown}`);
    if (test.titles.some((title) => title.includes('›'))) problems.push(`a title has › in it: ${shown}`);
    if (test.titles.some((title) => title.trim().includes('\n')))
      problems.push(`a title has a line break in it: ${shown}`);
    if (test.titles.some((title) => title !== title.trim()))
      problems.push(`a title starts or ends with white space: ${shown}`);
  }
  for (const [name, times] of count) if (times > 1) problems.push(`two tests share a key: ${name}`);
  for (const name of count.keys())
    if (blocks.has(name)) problems.push(`a test has the name of a describe block: ${name}`);
  return problems;
}

// Deals the tests to `total` shards, as [{ keys, seconds }]: the longest test first, each to the shard that is lightest
// so far, and to the first of them when several are. Tests that took the same time go in the order of their keys
// compared as plain strings, so every machine makes the same plan whatever order it met the tests in. `seconds` is
// e2e/durations.json. A test it does not know counts as the median of those it does, and a time for a test that no
// longer exists is never looked at.
export function assign(suite, seconds, total) {
  const known = suite
    .map((test) => seconds[test.key])
    .filter((time) => time !== undefined)
    .sort((a, b) => a - b);
  const middle = known.length >> 1;
  // With nothing recorded every test counts the same, and the shards fill by count.
  const median = !known.length ? 1 : known.length % 2 ? known[middle] : (known[middle - 1] + known[middle]) / 2;
  const longestFirst = suite
    .map((test) => ({ key: test.key, seconds: seconds[test.key] ?? median }))
    .sort((a, b) => b.seconds - a.seconds || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  const shards = Array.from({ length: total }, () => ({ keys: [], seconds: 0 }));
  for (const test of longestFirst) {
    const lightest = shards.reduce((least, shard) => (shard.seconds < least.seconds ? shard : least));
    lightest.keys.push(test.key);
    lightest.seconds += test.seconds;
  }
  return shards;
}

// The tests a list file names, one a line. Blank lines and # comments are not names, to Playwright or to this.
const named = (text) => text.split('\n').filter((line) => line && !line.startsWith('#'));

// How the tests that were found differ from the tests that were wanted, each once.
function difference(wanted, found) {
  const times = new Map();
  for (const name of found) times.set(name, (times.get(name) || 0) + 1);
  const want = new Set(wanted);
  return {
    missing: wanted.filter((name) => !times.has(name)),
    extra: [...times.keys()].filter((name) => !want.has(name)),
    twice: [...times].filter(([, count]) => count > 1).map(([name]) => name),
  };
}

// What keeps a set of list files from being a plan for a suite: every test has to be named once, in one file.
export function holes(keys, texts) {
  const { missing, extra, twice } = difference(keys, texts.flatMap(named));
  return [
    ...missing.map((name) => `in no list: ${name}`),
    ...twice.map((name) => `in a list more than once: ${name}`),
    ...extra.map((name) => `not a test of the suite: ${name}`),
  ];
}

// The plan for `total` shards, as [{ keys, seconds, text }] where text is the shard's list file. `list` is what
// playwright test --list --reporter=json printed. It throws rather than hand back lists that leave a test out.
export function plan(list, seconds, total) {
  const suite = tests(list);
  // A spec file that fails to load empties the whole list, and a plan made from it would run nothing and stay green.
  const problems = list.errors.map((error) => `Playwright could not list the suite: ${error.message}`);
  if (!suite.length && !problems.length) problems.push('Playwright listed no tests');
  problems.push(...refusals(suite));
  if (problems.length) throw new Error(`No plan was made:\n  ${problems.join('\n  ')}`);
  const shards = assign(suite, seconds, total).map((shard, index) => {
    const says = `# Shard ${index + 1} of ${total}. Tests: ${shard.keys.length}. Planned: ${shard.seconds.toFixed(1)} s.`;
    return { ...shard, text: [`${says} Written by tools/shards.mjs.`, ...[...shard.keys].sort()].join('\n') + '\n' };
  });
  // The proof is made on the text about to be written, not on the dealing that led to it.
  const wrong = holes(
    suite.map((test) => test.key),
    shards.map((shard) => shard.text),
  );
  if (wrong.length) throw new Error(`The lists would not hold the suite:\n  ${wrong.join('\n  ')}`);
  return shards;
}

// What a shard ran against the list file it was given, as { missing, extra, twice }. `report` is the JSON report of
// its run. A test ran once for every result the report holds for it, so a retry is a second time. One that test.skip or
// test.fixme switches off counts: Playwright reports it as skipped and expects it to be. One it expected to pass and
// reports as skipped was never reached, and one that was interrupted never finished, so those do not. One that failed
// counts: Playwright's own exit says that it failed, and this only says what ran.
export function compare(text, report) {
  const ran = tests(report).flatMap((test) =>
    test.results
      .filter(({ status }) => status !== 'interrupted' && (status !== 'skipped' || test.expectedStatus === 'skipped'))
      .map(() => test.key),
  );
  return difference(named(text), ran);
}

// The text of e2e/durations.json from the JSON reports of one CI run, a report a shard: one line a test, sorted by
// key, in seconds to one decimal, so that a new recording reads in a diff as the tests whose time moved. A test a
// report holds no result for has no time to write.
export function durations(reports) {
  const seconds = new Map();
  for (const report of reports)
    for (const test of tests(report))
      if (test.results.length)
        seconds.set(test.key, test.results.reduce((sum, result) => sum + result.duration, 0) / 1000);
  const lines = [...seconds]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([name, time]) => `  ${JSON.stringify(name)}: ${time.toFixed(1)}`);
  return `{\n${lines.join(',\n')}\n}\n`;
}

// Playwright's own list of the suite, which starts no browser and no server. It is told to write the list to a file,
// because what a spec file prints while it loads would land on stdout in front of it. The file of an earlier plan is
// removed first, so that a list is never read that this call did not make. When a spec file fails to load, the list
// still comes, with the reason in it, and plan() refuses it for that reason.
function listSuite() {
  const args = ['test', '--list', '--reporter=json'];
  const json = join(ROOT, 'e2e/.shards/list.json');
  rmSync(json, { force: true });
  const env = { ...process.env, PLAYWRIGHT_JSON_OUTPUT_FILE: json };
  const asked = spawnSync(join(ROOT, 'node_modules/.bin/playwright'), args, { cwd: ROOT, encoding: 'utf8', env });
  if (asked.error) throw asked.error;
  if (!existsSync(json)) throw new Error(`playwright ${args.join(' ')} wrote no list:\n${asked.stdout}${asked.stderr}`);
  const list = JSON.parse(readFileSync(json, 'utf8'));
  if (asked.status !== 0 && !list.errors.length) throw new Error(`playwright ${args.join(' ')} exited ${asked.status}`);
  return list;
}

function writePlan(total) {
  mkdirSync(join(ROOT, 'e2e/.shards'), { recursive: true });
  const list = listSuite();
  const seconds = JSON.parse(readFileSync(join(ROOT, TIMES), 'utf8'));
  const shards = plan(list, seconds, total);
  shards.forEach((shard, index) => writeFileSync(join(ROOT, listFile(index + 1, total)), shard.text));
  const row = (...cells) => console.log(cells.map((cell) => String(cell).padStart(9)).join(''));
  row('shard', 'tests', 'seconds');
  shards.forEach((shard, index) => row(index + 1, shard.keys.length, shard.seconds.toFixed(1)));
  const count = shards.reduce((sum, shard) => sum + shard.keys.length, 0);
  const planned = shards.reduce((sum, shard) => sum + shard.seconds, 0);
  const heaviest = Math.max(...shards.map((shard) => shard.seconds));
  console.log(
    `${count} tests, ${planned.toFixed(1)} s planned: ${(planned / total).toFixed(1)} s a shard on average, ` +
      `${heaviest.toFixed(1)} s the heaviest. The lists are in e2e/.shards/.`,
  );
  const untimed = tests(list).filter((test) => seconds[test.key] === undefined).length;
  if (untimed) console.log(`${untimed} of them have no recorded time and count as the median of the others.`);
}

function checkShard(k, total) {
  if (!existsSync(join(ROOT, REPORT)))
    throw new Error(`Shard ${k} of ${total} left no report at ${REPORT}, so nothing shows that its tests ran.`);
  const text = readFileSync(join(ROOT, listFile(k, total)), 'utf8');
  const { missing, extra, twice } = compare(text, JSON.parse(readFileSync(join(ROOT, REPORT), 'utf8')));
  const wrong = [
    ...missing.map((name) => `planned and not run: ${name}`),
    ...extra.map((name) => `run and not planned: ${name}`),
    ...twice.map((name) => `run more than once: ${name}`),
  ];
  if (wrong.length) throw new Error(`Shard ${k} of ${total} did not run its plan:\n  ${wrong.join('\n  ')}`);
  console.log(`Shard ${k} of ${total} ran the ${named(text).length} tests planned for it, each once.`);
}

function writeTimes(folders) {
  const reports = folders.map((folder) => {
    const json = join(folder, '.results/results.json');
    if (!existsSync(json))
      throw new Error(
        `${folder} holds no .results/results.json. Give the browser-results-* folders of one run, as gh run download unpacks them.`,
      );
    return JSON.parse(readFileSync(json, 'utf8'));
  });
  const text = durations(reports);
  writeFileSync(join(ROOT, TIMES), text);
  const times = Object.values(JSON.parse(text));
  const sum = times.reduce((total, time) => total + time, 0);
  console.log(`${TIMES}: ${times.length} tests, ${sum.toFixed(1)} s, from ${reports.length} reports.`);
}

function main() {
  const [command, ...args] = process.argv.slice(2);
  const [k, total] = args.map((arg) => (/^[1-9]\d*$/.test(arg) ? Number(arg) : NaN));
  if (command === 'plan' && args.length === 1 && k) writePlan(k);
  else if (command === 'check' && args.length === 2 && k <= total) checkShard(k, total);
  else if (command === 'record' && args.length) writeTimes(args);
  else {
    console.error('usage: node tools/shards.mjs plan <total> | check <k> <total> | record <folder>...');
    process.exit(2);
  }
}

// Node knows this file by its real path. Asked for through a link, it would otherwise take itself for an import, do
// nothing and exit 0, which for a check is the worst answer there is.
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
