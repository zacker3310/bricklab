# SPEC cad-6b: browser shards balanced by measured time

## What exists

`.github/workflows/ci.yml` runs `npm run test:e2e -- --shard=K/16` in sixteen jobs. `playwright.config.js` has
`fullyParallel: true`, so Playwright cuts the ordered list of tests into sixteen runs of equal count. The config
writes a JSON report to `e2e/.results/results.json` on CI. Playwright 1.66.1 has `--test-list <file>`: a text file
naming tests as `[project] › file › title path`, line numbers ignored.

## What is built

### `tools/shards.mjs`

- `plan <total>`: asks Playwright for every test (`playwright test --list --reporter=json`, which starts no
  browser and no server), reads `e2e/durations.json`, and gives each test to one of `total` shards: longest first,
  each to the shard that is lightest so far. Ties are broken by the test's key compared as plain strings, so the plan
  is the same on every machine and in every job. Writes one test-list file per shard under `e2e/.shards/` and prints
  a table of shard, tests and planned seconds. A test with no recorded time counts as the median of those that have
  one. A recorded time for a test that no longer exists is ignored.
- `check <k> <total>`: after shard `k` ran, reads `e2e/.results/results.json` and the plan, and exits 1 unless the
  tests that ran are exactly the planned ones, each once. It prints what is missing and what is extra.
- `record <folder>...`: reads the reports of a finished CI run (the `browser-results-*` artifacts as `gh run
  download` unpacks them) and rewrites `e2e/durations.json`: one line a test, sorted, seconds to one decimal.
- A test's key is its project, its file relative to `e2e/`, and its title path (describe titles, then the test's).
  `plan` REFUSES, naming the tests, when two tests share a key, when a title contains `›`, or when a title starts or
  ends with white space: in each case the list file could not name the test and a shard would run the wrong ones.
- The pure parts (reading Playwright's list into keys, the assignment, the comparison of a report with a plan, the
  rewrite of the durations) are exported functions with no file or process access, so their tests need nothing
  installed. The command line around them is thin.

### `e2e/durations.json`

Recorded from CI run 51679187076 (main at 0.12.1, 450 tests, 4,815 seconds). The reports are on this machine under
`/Volumes/silver/dev/bricklab/e2e/.ci/run-51679187076/browser-results-*/.results/results.json`.

### CI

`browser-shard` becomes twenty jobs named `browser (K/20)`. Each: `npm ci`, `node tools/shards.mjs plan 20`,
`npm run test:e2e -- --test-list e2e/.shards/<its file>`, `node tools/shards.mjs check K 20`. The `browser` job that
the merge gate waits for is unchanged. `e2e/.shards/` is ignored by git; `e2e/durations.json` keeps its bytes
(`.prettierignore`).

Every job plans for itself. That is safe only because the plan is a pure function of the checked-out tree; a test
pins that (the same input in another order gives the same files).

## Why no test can go unrun unnoticed

1. `plan` fails unless every listed test is in exactly one shard (asserted on what it is about to write, not on the
   algorithm's good intentions).
2. `check` fails a shard that ran anything other than its plan.
So twenty green shards ran every test once. A test of each half must be seen failing with that half broken.

## Acceptance

1. Unit tests in `tools/shards.test.mjs` (run by `npm run check`), each written before its code and seen failing:
   every test in exactly one shard for random suites; longest-first balance (with the committed durations the
   heaviest of twenty shards is within 10 percent of the mean); the median for unknown tests; determinism under
   shuffled input; each of the three refusals; `check` catching one missing test, one extra test and one test run
   twice; `record` round trip.
2. On the real suite: the twenty planned lists together hold exactly the tests `--list` reports; and for at least
   three of the lists, `playwright test --test-list <file> --list` reports exactly the planned tests (Playwright's own
   reading of the file agrees with ours). No browser starts for either.
3. `npm test` still passes with nothing installed: `tests/tooling.test.js` keeps holding that nothing under `tests/`
   needs a dev dependency.
4. `git diff origin/main -- dist` prints nothing.
5. `docs/ENGINEERING.md` says how the shards are filled, how to re-record the times, and what is not guaranteed.

Checked by the integrator on the pull request's own CI run, not by the author: twenty green shards, 450 tests in
all, and the slowest job's time.

## Not in scope

Changing any test, the browser configuration, retries (there are none), or the number of workers on CI (one).
