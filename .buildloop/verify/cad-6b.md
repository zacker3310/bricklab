# VERIFY cad-6b

The author ran no browser test and no CI. Every number of seconds below is from CI run 51679187076 or planned from it.

## What was run

On this Mac, at `3014cee` (the last commit that changes code), Playwright 1.66.1:

- `npm run check`: exit 0. ESLint and Prettier clean, 65 tests pass, 42 of them in `tools/shards.test.mjs`.
- `npm test`: 226 pass. At `f916797` 226 also passed in a copy of the tree with no `node_modules`.
- `git diff origin/main...HEAD -- dist`: prints nothing.
- `node tools/shards.mjs record` on the sixteen downloaded reports: `450 tests, 4815.6 s, from 16 reports`, the same bytes
  as the committed `e2e/durations.json`. (The reports add up to 4,815.0 s; the rest is rounding to a tenth.)

`node tools/shards.mjs plan 20`:

```
    shard    tests  seconds
        1       16    241.3
        2       20    240.1
        3       20    240.0
        4       22    241.3
        5       22    241.1
        6       22    241.0
        7       22    240.0
        8       23    241.4
        9       23    241.3
       10       23    240.1
       11       23    240.0
       12       23    240.0
       13       23    239.2
       14       24    241.2
       15       24    241.3
       16       24    241.3
       17       24    241.3
       18       24    241.3
       19       24    241.3
       20       24    241.1
450 tests, 4815.6 s planned: 240.8 s a shard on average, 241.4 s the heaviest. The lists are in e2e/.shards/.
```

The same run's sixteen shards by count held 28 or 29 tests each and took from 89.0 to 788.7 s of tests. Planned seconds
are test time only: starting the container, `npm ci` and the plan itself come on top in every job.

## Rules broken on purpose

26 changes that break a rule were made one at a time to a copy of the tool or of `ci.yml`, and three more after them. All
but one failed a test, among them the ones below. The 26 were made twice: the first copy sat in a scratch folder that
another agent wrote its own tree into half way through, so they were made again at `f916797` in a folder of their own,
where the unbroken copy passes all 38 tests. The counts are from the second time, and all 26 failed a test.

| Broken | Failed |
|---|---|
| dealing leaves the last test out | `plan` throws `in no list`, 17 tests |
| the same, and the proof in `plan` taken out | "every test is in exactly one shard", "the twenty lists together", 9 more |
| the comparison never reports a missing test | "lists that leave a test out", "check catches a planned test", 3 more |
| shards filled by count | the 10 percent test: 359.9 s against 240.8 s |
| no order between equal times | "ties", "the same lists in another order" |
| each of the five refusals, one at a time | its own test and no other |
| `check` silent on missing, on extra, on twice | "check exits 0 ... and 1 with the names", each time |
| a missing report passes | "check fails a shard that left no report" |
| nineteen jobs; `continue-on-error` on the check; no check step | "CI runs every shard of one plan", each time |

The one that got past: the proof taken out of `plan` while the dealing was right. "plan makes that proof on its own
lists" was written for it (a file whose name holds a line break gets past the refusals) and fails without the proof.

## After the review

The review found no way for a test to go unrun with every shard green. What it did find, each shown by a failing test
before it was mended (the last CI row by planting it, since the job itself was right):

| Found | Mended |
|---|---|
| a test declared by a function in another file is planned, and no line selects it | `plan` refuses it, naming that file |
| a retry passes `check`, "each once" | `check` counts results, not tests |
| `check` passes a test that was interrupted | it does not count as run |
| after `plan` refuses, the upload fails too | it is skipped when the tests never started |
| the CI test missed `continue-on-error` on the job, an `exclude`, and a gate step of `true` | it reads both jobs whole |

Running Playwright for the third row showed a second case: 1.66.1 reports the test a global time limit stops, and the
tests after a failure in a serial block, as skipped though expected to pass. `check` takes those as not run, by the rule
Playwright's own summary uses for "did not run".

Seen on throwaway suites that use no browser: a flaky test, run exit 0, `check` exit 1; a global time limit and
`--max-failures`, run exit 1, `check` exit 1 with the name; skip, fixme and an expected failure, both exit 0.

18 changes that undo these, or that CI must not have, were made one at a time to a private copy, and all failed a test.
The project left out of the key failed both real-suite tests, which the reviewer had not seen fail.

Not acted on:

- `check` still passes a shard whose test failed, or whose report has an error at the top. It says what ran; Playwright
  exits 1 for both, and CI does not reach `check` then. Failing on them would report one red twice.
- Twenty shards with `test` and `lint` are 22 jobs. If the account may run only 20 at a time, two wait for the first to
  end. The spec fixes twenty. Eighteen would be planned at 269.0 s the heaviest against 241.4 s.

## Awkward names, asked of Playwright

A throwaway project in the shape of the real config, whose tests use no browser, planned over twenty shards. Each list
was read back with `--test-list --list`, then run, then checked. All 35 tests ran once and every check exited 0: a
describe three deep; one title in two blocks and in two files; one test in two projects; a file in a folder; skip and
fixme, on a test, on a block and from inside a running test; an expected failure; a tag; a block with no title and a
test with no title; a block written twice; `a > b`; `>` at the end; `[brackets]` first; `at 12:30`; `#` first; two
spaces, a tab and a carriage return in the middle; quotes and a backslash.

What `plan` refuses, given to Playwright by hand, exits 0 every time:

```
[desktop] › hostile.spec.js › a › b                    0 tests
[desktop] › hostile.spec.js ›  leading space           0 tests
[desktop] › hostile.spec.js › line one\nline two       0 tests (over two lines, as the file would hold it)
[desktop] › hostile.spec.js › group                    2 tests: "group", and "inside" in the block "group"
```

A list naming one real test and one that does not exist: Playwright passes 1 test and exits 0; `check` prints
`planned and not run: [desktop] › one.spec.js › gone` and exits 1. With the report removed, `check` exits 1.

Five tests over twenty shards: fifteen lists hold only their comment. Playwright runs nothing, exits 0 and still writes
a report, and `check` passes with `ran the 0 tests planned for it`. That is right: `plan` has proved that all the tests
are in the other lists, and it refuses a suite of none.

## Decisions

- Three refusals the spec does not name: a line break in a title, a test named as the describe block beside it, and a
  test declared in another file.
- `plan` also refuses when a spec file does not load, because Playwright's list is then empty.
- Playwright writes its list to a file, not to stdout, where anything a spec file prints would land in front of it.
- After a red test step the check is skipped: the job is red already. The upload comes after the check and runs unless
  the run was cancelled or the tests never started, so a failed upload cannot take the check with it.
- A skipped test counts as run, since the report holds a skipped result for it. One with no result does not, nor one
  reported as skipped that was expected to pass.
- No script entry in `package.json`: CI and the docs call `node tools/shards.mjs`.
- A `›` in a file's name is not refused. Playwright would not find that test and `check` would fail the shard.

## Not tested

No browser test was run and no CI job: that the twenty jobs are green, run 450 tests in all, and how long the slowest
takes is for the pull request's run. The workflow was read by a test as text, not by GitHub. The plan's sameness across
machines is tested by shuffling, not on Linux. The times are of one run, so how much they vary from run to run is not
known. Only the names above were tried on Playwright, on 1.66.1; an upgrade could read a list file another way, and
then the real-suite tests or `check` would go red.

## On GitHub

The first run (pull request 8, before the review's fixes) had every job green: 450 tests, each planned and run once, the
slowest of the twenty jobs 6 min 25 s and the fastest 3 min 23 s, setup included. The sixteen machines filled by count
took up to 13 min 30 s. Five minutes, as the spec hoped, was not reached.
