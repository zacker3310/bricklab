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

const key = (project, file, titles) => [`[${project}]`, file, ...titles].join(' › ');

// Every test in Playwright's JSON list of a suite, or in the JSON report of a run, which is the same shape with
// results in it. A file is a suite, a describe block is a suite inside it, and a spec holds one test for each project
// that runs it. A test's key is the line that names it in a list file: its project, its file as a path from e2e/, the
// titles of the describe blocks around it, and its own title.
export function tests(report) {
  const found = [];
  const visit = (suite, file, blocks) => {
    for (const spec of suite.specs || [])
      for (const { projectName: project, results } of spec.tests) {
        const titles = [...blocks, spec.title];
        found.push({ key: key(project, file, titles), project, file, titles, results });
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
// Playwright runs what it found and says nothing.
function refusals(suite) {
  const problems = [];
  const count = new Map();
  const blocks = new Set();
  for (const test of suite) {
    const shown = `${test.project} ${test.file} ${JSON.stringify(test.titles)}`;
    count.set(test.key, (count.get(test.key) || 0) + 1);
    for (let depth = 1; depth < test.titles.length; depth++)
      blocks.add(key(test.project, test.file, test.titles.slice(0, depth)));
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
// its run. A test ran if the report holds a result for it. One that test.skip or test.fixme switches off counts,
// because Playwright reports it as skipped; one the run was cut short before does not.
export function compare(text, report) {
  const ran = tests(report).filter((test) => test.results.length);
  return difference(
    named(text),
    ran.map((test) => test.key),
  );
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
