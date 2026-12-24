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
