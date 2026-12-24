// The Linux screenshot baselines come from CI, because CI is where they are checked.
//
//   node tools/baselines.mjs <run>            fetch the pictures a CI run drew that differ from their baselines, or have
//                                             no baseline yet, into e2e/.ci/<run>/ and list them
//   node tools/baselines.mjs <run> --apply    copy them over the baselines
//
// <run> is the number of a CI run: gh run list --repo <this repository> --workflow CI
//
// The Playwright container on a Mac is linux/arm64 and CI's is linux/amd64, so a picture made locally is a first guess.
// Look at every fetched picture before --apply. A baseline is a claim about what the studio looks like, and this
// command records whatever CI drew, right or wrong.
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = new URL('../', import.meta.url).pathname;

// Every screenshot comparison that failed in a Playwright JSON report, as { baseline, actual }, both as paths from the
// top of the repository. A failed comparison attaches the baseline it used as "-expected" and what it drew as "-actual".
export function pairs(report) {
  const found = new Map();
  const inRepo = (path) => path.slice(path.lastIndexOf('/e2e/') + 1);
  const visit = (suite) => {
    for (const spec of suite.specs || [])
      for (const test of spec.tests || [])
        for (const result of test.results || []) {
          const attachments = (result.attachments || []).filter((a) => a.path);
          for (const actual of attachments.filter((a) => a.name.endsWith('-actual.png'))) {
            const name = actual.name.replace(/-actual\.png$/, '-expected.png');
            const expected = attachments.find((a) => a.name === name);
            if (!expected) throw new Error(`${actual.name} has no baseline beside it in the report`);
            const baseline = inRepo(expected.path);
            if (!/^e2e\/__screenshots__\/.+-linux\.png$/.test(baseline))
              throw new Error(`${baseline} is not a Linux baseline`);
            found.set(baseline, inRepo(actual.path));
          }
        }
    for (const child of suite.suites || []) visit(child);
  };
  visit(report);
  return [...found].sort(([a], [b]) => (a < b ? -1 : 1)).map(([baseline, actual]) => ({ baseline, actual }));
}

function main() {
  const [run, flag] = process.argv.slice(2);
  if (!/^\d+$/.test(run || '') || (flag && flag !== '--apply')) {
    console.error('usage: node tools/baselines.mjs <run> [--apply]');
    process.exit(2);
  }
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
  const repo = pkg.repository.url.match(/github\.com\/(.+?)(?:\.git)?$/)[1];
  const dir = join(ROOT, 'e2e/.ci', run);
  if (!existsSync(dir)) {
    const fetch = ['run', 'download', run, '--repo', repo, '--dir', dir, '--pattern', 'browser-results-*'];
    execFileSync('gh', fetch, { stdio: 'inherit' });
  }
  let reports = 0;
  let count = 0;
  for (const artifact of readdirSync(dir)) {
    const json = join(dir, artifact, '.results/results.json');
    if (!existsSync(json)) continue;
    reports++;
    for (const { baseline, actual } of pairs(JSON.parse(readFileSync(json, 'utf8')))) {
      const drawn = join(dirname(json), actual.slice('e2e/.results/'.length));
      count++;
      console.log(`${existsSync(join(ROOT, baseline)) ? 'differs' : 'new    '}  ${baseline}\n         ${drawn}`);
      if (!flag) continue;
      mkdirSync(dirname(join(ROOT, baseline)), { recursive: true });
      copyFileSync(drawn, join(ROOT, baseline));
    }
  }
  if (!reports) {
    console.error(`Run ${run} left no browser report in ${dir}.`);
    process.exit(1);
  }
  if (!count) console.log(`CI drew every picture as its baseline has it (${reports} reports read).`);
  else if (flag) console.log(`${count} baselines written. Commit them with the reason they changed.`);
  else console.log(`${count} pictures to look at. Then: node tools/baselines.mjs ${run} --apply`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
