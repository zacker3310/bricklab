# CLAIMS cad-6b

Nothing under `dist/` changes and the version stays. Tests named here are in `tools/shards.test.mjs` unless said
otherwise; `npm run check` runs them.

- CI runs the browser tests in twenty jobs named `browser (K/20)`. Each plans, runs its own list with `--test-list` and
  then checks its report. The plan, the matrix, the list names and the check use one total, and the check is an
  unconditional step straight after the tests. Nothing in the job is `continue-on-error`, and the matrix excludes
  nothing. "CI runs every shard of one plan".
- A shard whose tests started uploads its report; one stopped before them does not try. "CI keeps the report of every
  shard whose tests started".
- The job the merge gate waits for is still named `browser`, is not changed, and is green only when every shard is.
  `git diff origin/main...HEAD -- .github`, "the check that a merge waits for".
- Tests are dealt longest first, each to the shard that is lightest so far, ties by key as plain strings. "the longest
  test is dealt first", "tests that took the same time are dealt in the order of their keys".
- With the committed times the heaviest of twenty shards is planned within 10 percent of the mean (241.4 s against
  240.8 s). "with the recorded times, the heaviest of twenty shards is within 10 percent of the mean".
- A test with no recorded time counts as the median of the others; a time for a test that is gone is ignored. "a test
  with no recorded time counts as the median", "a recorded time for a test that no longer exists is ignored".
- The plan depends on the tree only: the same suite and times in another order give the same files. "the same suite and
  times met in another order give the same lists".
- Every test is in exactly one list, for 300 made-up suites and for the real one. "every test is in exactly one shard",
  "on the real suite, the twenty lists together hold exactly the tests Playwright lists".
- `plan` proves that on the text it is about to write, and throws if it does not hold. "lists that leave a test out",
  "plan makes that proof on its own lists".
- Playwright reads three of the real lists (1, 10 and 20) as exactly the tests they name. "on the real suite,
  Playwright's own reading of a list file".
- `plan` refuses, naming the tests: two tests with one key; `›` in a title; white space at either end of a title; a
  line break in a title; a test named as the describe block beside it; a test declared by a function in another file.
  Six tests named "plan refuses ...", and "plan names the tests that a function in another file declares" on the
  installed Playwright.
- `plan` refuses a suite Playwright could not load, a suite with no tests, a list left over from an earlier plan and a
  Playwright that exited other than 0. "plan refuses a list that Playwright could not finish", "plan refuses a list with
  no tests in it", "plan stops and says why", "plan trusts no list but the one Playwright has just written".
- `check` exits 1, with the names, for a planned test that did not run, a test that was not planned and a test that ran
  twice, by a repeat or by a retry, and exits 1 when there is no report. A test the run never reached or cut short did
  not run; one that failed did, and the red for it is Playwright's. Five tests named "check ...", from the functions to the command line.
- `record` rewrites `e2e/durations.json`, one line a test, sorted, seconds to one decimal, and the file comes back as the
  times `plan` looks up. "record writes one line a test", "a recorded run comes back from the file".
- `npm test` passes with nothing installed. `tests/tooling.test.js`.
- Not claimed: how long CI takes with this. That is for the pull request's own run.
