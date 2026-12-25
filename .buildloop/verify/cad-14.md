# VERIFY cad-14

The build check that follows an edit moved from the page to a worker. Everything below was run on the commit that holds
the code and its tests, `152ca2e`, in the worktree on branch `cad-14-check-worker`, by the author. A second reviewer
then attacked it. The code stood and three holes in the browser tests did not: see "After the review", run on `94b53db`,
which also replaces what the sections before it say about the number and the line numbers of the browser tests.

Scripts named `scratch/...` were throwaway and lived outside the repository, and so did every copy of `dist` that was
changed to measure or to break something. A reader cannot rerun those from here. What they printed is quoted as it was
printed, and `...` marks lines left out. The machine is an Apple M4 with 10 cores and 16 GB, shared with other agents
that were driving browsers the whole time: Node 24.22.3, Playwright 1.66.1, Chromium 161.0.8219.4.

## Who reads the findings, and when it needs them

Every reader of `state.findings` and every caller of the check, found with
`grep -rn "runCheck\|diagnose(\|\.findings" dist/src tests e2e`.

| where | what it does | needs the answer | served by |
| --- | --- | --- | --- |
| `dist/src/studio/changes.js:38` | the timer, half a second after the last change | when it arrives: nothing reads it in that tick | `request`, through `checkSoon` |
| `dist/src/main.js:31` | `runCheck()` before the first frame | at once: the first frame draws the count, and `e2e/design.spec.js:345` reads the findings of a build that was loaded and not edited | `now`, through `runCheck` |
| `dist/src/studio/actions.js:47` | `runCheck()` when Check or Parts is opened, from the top bar, the phone menu or the palette | at once: the dialog is laid out from `state.findings` in the same frame, and `e2e/phone.spec.js:749` reads them as soon as it is open | `now`, through `runCheck` |
| `dist/src/studio/actions.js:53` | Show: `state.findings[N]` | at once, whatever is there | unchanged |
| `dist/src/hud/desktop.js:24`, `:33` | the Check button's count and its light | at every layout, whatever is there | unchanged; an answer marks the HUD dirty |
| `dist/src/hud/dialogs.js:162` | the list in the Check dialog | at every layout, whatever is there | unchanged |
| `dist/src/studio/diagnostics.js:17` | `findings` in diagnostics | when called, whatever is there | unchanged, with `check` beside it |
| `dist/src/studio/webmcp.js:74` | the WebMCP tool calls `diagnose` itself | at once, in its reply | unchanged |
| `tests/engineering.test.js`, `marquee.test.js`, `params.test.js` | 13 calls of `diagnose` | at once | unchanged |
| `e2e/check-parts.spec.js:78`, `:449`, `e2e/design.spec.js:365` | wait for findings after an edit with `studio.until` | when it arrives | unchanged |

Nothing that read at once now waits. That is why `runCheck` kept its name and its meaning (decision 1).

## The tests, written first

The commits are in the order the work happened:

```
$ git log --oneline --reverse 5d0d8cc..152ca2e
8ce0e9a test: the checker's rules, with a stand-in worker whose replies the test hands over [cad-14]
1b1fa67 perf: a checker that asks a worker and keeps only the newest answer, and the worker's entry [cad-14]
b9d9f01 test: the build check in its worker, in the browser [cad-14]
3784881 perf: the check after an edit runs in the worker; startup, Check and Parts still check at once [cad-14]
79a0893 test: names that fit the line, and a file whose Check count differs from the build before it [cad-14]
5e29d1b test: edits made while the worker is busy cost one more check [cad-14]
c565773 test: three gaps that breaking the checker on purpose showed, and the line no test could miss [cad-14]
1eddca8 test: the worker is the studio's own module, and a missing worker script costs no error on the page [cad-14]
83f27c7 test: the late-answer test no longer counts on Check being opened inside the half second [cad-14]
1c58705 test: the random builds alone raise every kind of finding, and the worker wrapper cannot throw [cad-14]
152ca2e test: a worker that replies with findings that are not a list is given up like any other that fails [cad-14]
```

### Unit tests, seen to fail

`tests/checker.test.js` as it is now, in a scratch copy of the tree without the two new modules, and then with a checker
that does nothing (`request() {}`, `now() {}`, `answer() {}`):

```
$ node --test tests/checker.test.js
Error [ERR_MODULE_NOT_FOUND]: Cannot find module '<scratch>/dist/src/checker.js' imported from <scratch>/tests/checker.test.js
✖ tests/checker.test.js
ℹ tests 1
ℹ pass 0
ℹ fail 1

$ node --test tests/checker.test.js      (the checker that does nothing)
✖ same findings: the worker finds what the check finds here, in every fixture, starter and random build
✖ what is posted: one message for a check, with the job, pieces, parameters and patterns and nothing else
✖ latest wins: only the newest request is answered, and an answer that comes after a newer one is dropped
...
ℹ tests 33
ℹ pass 0
ℹ fail 33
```

### Browser tests, seen to fail

`e2e/check-worker.spec.js` as it is now, against `dist` as it was at `5d0d8cc`, served from a scratch copy:

```
$ BASE_URL=http://127.0.0.1:4281/ PLAYWRIGHT_BROWSERS_PATH=/Volumes/silver/cache/ms-playwright E2E_PORT=4264 \
    npx playwright test e2e/check-worker.spec.js --project=desktop --workers=2
...
  1) [desktop] › e2e/check-worker.spec.js:61:1 › a brick left in mid-air is found by the worker, and it costs one message
    Error: expect(received).toEqual(expected) // deep equality
    Expected: {"mode": "inline", "revision": 0}
    Received: undefined
...
  10 failed
```

## Rule by rule

| rule | unit test | browser test |
| --- | --- | --- |
| 1 same findings | "same findings: the worker finds what the check finds here, in every fixture, starter and random build"; "same findings: the worker entry answers a build with its findings and anything else with an error" | "a brick left in mid-air is found by the worker, and it costs one message" |
| 2 what is posted | "what is posted: one message for a check, with the job, pieces, parameters and patterns and nothing else"; "what is posted: a build is let go as soon as its answer arrives or something newer overtakes it" | the field names and the piece count of every message counted |
| 3 latest wins | "latest wins: only the newest request is answered, and an answer that comes after a newer one is dropped"; "latest wins: replies in the wrong order, twice over or to no message at all deliver nothing"; "latest wins, one in flight: a hundred requests, replies handed over at random points, against a model" | "a project file opened while the worker is busy gets a check of its own" (the answer about the build before it is dropped) |
| 4 one in flight | "one in flight: a request made while the worker is busy waits, and a newer one takes its place" | "edits made while the worker is busy cost one more check, of the build as the last edit left it" |
| 5 never lost | the 19 tests named "never lost:" | "where the browser cannot make a worker, the check runs on the page and finds the same"; "where the worker's script cannot be fetched, the check runs on the page and finds the same" |
| 6 now means now | the 3 tests named "now means now:" | "Check opened straight after an edit has checked the build as it is now"; the same for Parts; "an answer about an older build that comes after Check was opened does not replace what Check found" |
| 7 `answer` | the 3 tests named "answer:" | none: the worker's entry is exercised by rule 1 |
| the studio | none: it is wiring | all 12. The half second: "the check is asked for half a second after the edit, no sooner and no later", and "ten edits inside the half second cost one check, of the build as the last edit left it" for one check however many edits. A dead worker: "Check still lists what is true when the worker has died without a word" |

What the same-findings test covers: 70 builds of 4,630 pieces. The 5 valid fixtures (40 pieces), the 3 starters (266), the
Concorde (205), one build of 8 pieces that raises all seven kinds of finding, and 60 seeded random builds (4,111 pieces,
241 findings, all seven kinds among them, every third build with parameters that cannot be worked out and every third
with a pattern that cannot regenerate). The message and the reply are each passed through
`structuredClone`, the reply is made by the real `dist/src/check-worker.js` with a stand-in for `self`, and the comparison
is `assert.deepEqual` from `node:assert/strict`, which also compares prototypes and `undefined` fields.

How a browser test sees the worker: `e2e/support/check.js` adds an init script that puts a subclass in place of
`window.Worker` before the studio loads. Every worker is still a real one. The subclass counts constructions and
messages, keeps a handle on each worker, can refuse to construct, and can keep answers back until a test hands them
over. Holding answers is what makes "at once" a matter of state and not of speed: while they are held, findings on
screen cannot have come from a worker however slow the machine is.

## The checks on the final commit

```
$ npm test
...
✖ the service worker precaches every file in the studio and nothing that is missing (4.374292ms)
...
ℹ tests 261
ℹ suites 0
ℹ pass 260
ℹ fail 1
...
test at tests/pwa.test.js:23:1
...
      'src/cad.js',
  -   'src/check-worker.js',
      'src/check.js',
  -   'src/checker.js',
      'src/commands.js',
...
$ echo $?
1

$ npm run check
...
> eslint .
...
> prettier --check dist/src e2e tests tools playwright.config.js eslint.config.js
Checking formatting...
All matched files use Prettier code style!
...
ℹ tests 23
ℹ suites 0
ℹ pass 23
ℹ fail 0
$ echo $?
0

$ PLAYWRIGHT_BROWSERS_PATH=/Volumes/silver/cache/ms-playwright E2E_PORT=4264 npx playwright test \
    e2e/check-worker.spec.js e2e/check-parts.spec.js e2e/smoke.spec.js --project=desktop --workers=2
Running 24 tests using 2 workers
  ✓   1 [desktop] › e2e/check-parts.spec.js:226:1 › Show closes Check, selects exactly the floating pieces with the Move tool and frames them (2.9s)
...
  ✓  14 [desktop] › e2e/check-worker.spec.js:61:1 › a brick left in mid-air is found by the worker, and it costs one message (2.5s)
  ✓  15 [desktop] › e2e/check-worker.spec.js:83:1 › ten edits inside the half second cost one check, of the build as the last edit left it (3.8s)
  ✓  16 [desktop] › e2e/check-worker.spec.js:105:1 › edits made while the worker is busy cost one more check, of the build as the last edit left it (4.0s)
  ✓  17 [desktop] › e2e/check-worker.spec.js:152:3 › where the browser cannot make a worker, the check runs on the page and finds the same (3.4s)
  ✓  18 [desktop] › e2e/check-worker.spec.js:152:3 › where the worker's script cannot be fetched, the check runs on the page and finds the same (3.9s)
  ✓  19 [desktop] › e2e/check-worker.spec.js:177:3 › Check opened straight after an edit has checked the build as it is now (2.5s)
  ✓  20 [desktop] › e2e/check-worker.spec.js:177:3 › Parts opened straight after an edit has checked the build as it is now (2.4s)
  ✓  21 [desktop] › e2e/check-worker.spec.js:191:1 › an answer about an older build that comes after Check was opened does not replace what Check found (3.0s)
  ✓  22 [desktop] › e2e/check-worker.spec.js:221:1 › a project file opened while the worker is busy gets a check of its own (3.5s)
  ✓  23 [desktop] › e2e/check-worker.spec.js:244:1 › Check still lists what is true when the worker has died without a word (3.9s)
  ✓  24 [desktop] › e2e/smoke.spec.js:9:1 › @smoke loads, places a brick, undoes it, saves and comes back after a reload (4.6s)
  24 passed (40.5s)
$ echo $?
0

$ git diff --stat 5d0d8cc 152ca2e
 dist/src/check-worker.js       |   6 +
 dist/src/checker.js            | 112 ++++++
 dist/src/studio/changes.js     |  27 +-
 dist/src/studio/diagnostics.js |   2 +
 e2e/check-worker.spec.js       | 265 +++++++++++++++
 e2e/support/check.js           | 103 ++++++
 tests/checker.test.js          | 753 +++++++++++++++++++++++++++++++++++++++++
 7 files changed, 1265 insertions(+), 3 deletions(-)
```

The one failing unit test is the expected one: only the integrator edits `dist/sw.js`. `e2e/check-parts.spec.js` and
`e2e/smoke.spec.js` are unchanged and pass 13 of 13 and 1 of 1.

More runs of the same tests:

- The new spec five times over (`--repeat-each=5`): `50 passed (1.6m)`.
- The new spec drawn in software on this Mac, with the three flags CI passes on Linux (`--use-angle=swiftshader
  --enable-unsafe-swiftshader --ignore-gpu-blocklist`) and CI's time limits, through a scratch config: `10 passed (5.9m)`,
  each test taking 27 seconds to 1.7 minutes while the load average rose from 31 to 117.
- The three tests of `e2e/check-parts.spec.js` that wait for findings after an edit (lines 297, 314 and 419), drawn in
  software the same way: `3 passed (21.9s)`.
- `tests/checker.test.js` under other Nodes with `npx node@N`: 33 of 33 with none skipped under 20.20.2, 22.24.0 (the
  version CI uses), 25.9.0 and 26.15.1. The whole of `tests/` under 22.24.0: 260 of 261, the same one failing.
- The test that asks the garbage collector ("what is posted: a build is let go ..."), on its own: 300 runs under Node
  24.22.3, 60 under 22.24.0 and 60 under 26.15.1, none failed. It skips itself where Node will not hand over its
  collector.

## Broken on purpose

`scratch/mutate.mjs` makes one small change at a time to `checker.js` or `check-worker.js` in a copy of the tree and
runs `tests/checker.test.js` against it. 60 changes: 56 to the checker (a reply taken whatever its job, a request posted
while the worker is busy, a failure that does not terminate, does not switch or does not answer what is owed, a check
made now that keeps or frees what is in flight, a label swapped, a field left out of the message or copied, and so on)
and 4 to the worker's entry.

```
$ node scratch/mutate.mjs
killed (2 tests): receive takes any reply while busy
          first: ✖ latest wins: replies in the wrong order, twice over or to no message at all deliver nothing
...
killed (3 tests): receive takes findings that are not a list
          first: ✖ never lost: a worker that replies with findings that are not a list is terminated, and the request it held is answered here
...
killed (2 tests): the worker checks the pieces without parameters or patterns
          first: ✖ same findings: the worker finds what the check finds here, in every fixture, starter and random build
...
60 of 60 mutants killed, 0 survived
```

The count in brackets is one too many: it includes the line "failing tests:". So the least any change failed is one test.
The first run of this had four survivors. Three were gaps in the tests, now closed (a stray reply numbered 0 while the
worker is free, a check made now that throws while the worker owes an answer, a build whose check threw still being
held). The fourth was a line of `checker.js` that nothing could observe, `busy = 0` when the worker is given up, and it
was removed. One more change got past the tests as they stood a commit before the last (a reply whose findings are not
a list, taken as findings: 31 of 31 passed). The last commit's two tests fail it.

The wiring, broken three ways in scratch copies of `dist` and served from there, against the tests as they are now:

| `dist/src/studio/changes.js` changed so that | new spec, of 10 | `e2e/check-parts.spec.js`, of 13 |
| --- | --- | --- |
| the timer checks on the page (`setTimeout(runCheck, 500)`), diagnostics field kept | 8 fail; the two "opened straight after an edit" pass, as they should | not run |
| startup and the buttons ask the worker (`runCheck` calls `checker.request`) | 8 fail; "ten edits" and "cannot make a worker" pass | 13 pass |
| an answer does not mark the HUD dirty | 6 fail | 2 fail (lines 297 and 314) |

The middle row matters: on this machine the worker answers before the existing tests look, so they would not notice
Check and Parts being made to wait. The new tests that hold the worker's answers back do.

## The numbers

`scratch/measure.mjs` drives headless Chromium (`channel: 'chromium'`, WebGL 2, 1440 x 900) at two scratch copies of
`dist`: one as it was at `5d0d8cc`, one with this branch's code. In both the cap was lifted to 50,000 pieces and the
plate widened to 96 x 96 studs (`LIMIT`, `SIZE` and the bounds in `fits`, `dist/src/model.js`), for the field the Node
benchmark behind this work uses (`.claude/cad6/bench-model.mjs` in the main checkout, which is not in the repository).
The build is that script's: layers of 2 x 2 bricks, alternate layers offset by a stud. It is put in storage before the
studio loads. An edit repaints one brick through the page's own model. Each size gets 13 edits, one at a time: the
first is reported apart, the other 12 as median (min, max). An init script times the half-second timer's callback with
`performance.now()` (0.1 ms steps), which is `runCheck` in the old build and `checkSoon`, that is `checker.request`, in
the new. It also times `postMessage` alone and the round trip. The time in the worker comes from a timing-only variant
of `check-worker.js` in the scratch copy, which reads the message and runs the check between two `performance.now()`
calls and sends the difference back.

```
17:30  up 29 days,  3:58, 6 users, load averages: 30.48 37.22 39.01

old 2000 pieces  (studio up in 867 ms, a frame 35.3 ms, findings ["separate"], check undefined)
  timer callback runCheck: first 7.20 ms, then median 9.70 (min 6.10, max 23.7) ms over 12

old 5000 pieces  (studio up in 1531 ms, a frame 33.2 ms, findings [], check undefined)
  timer callback runCheck: first 39.4 ms, then median 36.4 (min 28.4, max 43.0) ms over 12

old 10000 pieces  (studio up in 2806 ms, a frame 64.8 ms, findings ["weak"], check undefined)
  timer callback runCheck: first 107.7 ms, then median 81.0 (min 61.3, max 102.1) ms over 12
17:30  up 29 days,  3:59, 6 users, load averages: 34.97 37.66 39.10

new 2000 pieces  (studio up in 1095 ms, a frame 15.9 ms, findings ["separate"], check {"mode":"worker","revision":13})
  timer callback checkSoon: first 1.70 ms, then median 0.30 (min 0.20, max 0.70) ms over 12
  new Worker(): 0.70 ms
  postMessage alone: first 0.70 ms, then median 0.30 (min 0.20, max 0.60) ms
  check in the worker: first 15.7 ms, then median 11.5 (min 6.60, max 14.3) ms
  post to answer, seen from the page: first 43.1 ms, then median 11.9 (min 6.90, max 14.8) ms
  taking the answer on the page: median 0.00 (min 0.00, max 0.20) ms

new 5000 pieces  (studio up in 1115 ms, a frame 14.7 ms, findings [], check {"mode":"worker","revision":13})
  timer callback checkSoon: first 1.00 ms, then median 0.70 (min 0.60, max 1.50) ms over 12
  new Worker(): 0.20 ms
  postMessage alone: first 0.80 ms, then median 0.70 (min 0.60, max 1.50) ms
  check in the worker: first 53.4 ms, then median 34.4 (min 25.1, max 53.7) ms
  post to answer, seen from the page: first 104.4 ms, then median 35.2 (min 25.8, max 55.3) ms
  taking the answer on the page: median 0.00 (min 0.00, max 0.10) ms

new 10000 pieces  (studio up in 2364 ms, a frame 20.9 ms, findings ["weak"], check {"mode":"worker","revision":13})
  timer callback checkSoon: first 2.40 ms, then median 1.60 (min 1.30, max 2.70) ms over 12
  new Worker(): 0.10 ms
  postMessage alone: first 2.10 ms, then median 1.60 (min 1.30, max 2.70) ms
  check in the worker: first 149.4 ms, then median 114.5 (min 71.5, max 133.9) ms
  post to answer, seen from the page: first 206.9 ms, then median 116.7 (min 73.2, max 135.8) ms
  taking the answer on the page: median 0.00 (min 0.00, max 0.10) ms
17:31  up 29 days,  3:59, 6 users, load averages: 47.97 40.61 40.11
```

Two more runs of each. The second came straight after, with load averages of 50 to 64. The third came an hour later,
when the other agents had less going and the load average was about 11 (`18:29 up 29 days, 4:57, 6 users, load averages:
11.54 14.71 24.70` before it and `11.07 13.93 23.78` after). Medians of 12, with (min to max):

| pieces | run | the check on the page, before | `request` on the page, now | the check in the worker | post to answer |
| --- | --- | --- | --- | --- | --- |
| 2,000 | 2 | 11.4 (5.80 to 23.8) ms | 0.30 (0.20 to 0.50) ms, first 2.50 with `new Worker()` 1.10 | 10.0 (6.40 to 13.8) ms | 10.4 ms, first 48.3 |
| 2,000 | 3 | 5.60 (5.30 to 6.90) ms | 0.30 (0.20 to 0.60) ms, first 2.60 with `new Worker()` 1.00 | 7.30 (5.90 to 12.2) ms | 7.70 ms, first 30.1 |
| 5,000 | 2 | 24.9 (20.2 to 67.6) ms | 0.70 (0.60 to 0.80) ms, first 1.00 | 38.8 (22.3 to 55.1) ms | 39.7 ms, first 50.6 |
| 5,000 | 3 | 21.7 (19.2 to 33.5) ms | 0.70 (0.60 to 0.90) ms, first 0.90 | 25.8 (22.5 to 30.4) ms | 26.6 ms, first 58.2 |
| 10,000 | 2 | 56.1 (52.7 to 61.3) ms | 1.70 (1.40 to 3.00) ms, first 3.80 | 114.0 (86.4 to 135.0) ms | 115.4 ms, first 188.5 |
| 10,000 | 3 | 52.4 (48.9 to 61.3) ms | 1.40 (1.30 to 1.60) ms, first 1.70 | 67.1 (53.6 to 74.4) ms | 68.5 ms, first 83.3 |

What they say:

- The page is held for 0.3 ms at 2,000 pieces and 1.4 to 1.7 ms at 10,000, where it was held for 5.6 to 11.4 ms and for
  52 to 81 ms. Nearly all of what is left is `postMessage` cloning the pieces.
- The work has moved, not shrunk. At 10,000 pieces the worker took 67 ms on the quietest run where the page took 52, and
  114 ms on the busy ones: it reads a copy of the build first, and on a busy machine its thread does not get the turns
  the page's does. So the count on the Check button arrives that much later than the half second, and no frame waits
  for it.
- The first answer of a session also pays for starting the worker: 30 to 207 ms here.
- The machine was never quiet. The load average was 30 to 64 on 10 cores for the first two runs and about 11 for the
  third, from other agents' browsers. The third run and the minimums are the nearest thing to a quiet machine.
- The build is the shape the Node benchmark uses. The check ran faster in Chromium than the Node figures this work
  started from (13, 41 and 201 ms), most of all at 10,000 pieces, where that figure was a median of three runs on a busy
  machine.

## Attacks

Each was a throwaway Playwright test (`scratch/attack*.spec.js`) using the repository's driver and `e2e/support/check.js`
against this branch's `dist`, unless it names a scratch copy. Lines starting `>` are what the test printed. Lines that
name a test are shortened: the path of its file is left out.

1. **An edit while the worker is busy.** Kept as a test: "edits made while the worker is busy cost one more check ...".
   With the answer about the first build held back, three more edits post nothing. When the answer is handed over it is
   dropped, one more message goes out carrying the build as the last edit left it, and its answer is delivered.
2. **Undo and redo in a burst.** Kept as a test: "ten edits inside the half second cost one check ...". Ten undos and
   redos in one task move the revision by 10 and cost exactly one message, of the 2 pieces left at the end.
3. **Check opened while a request is in flight.** Kept as three tests. With the worker's answer held back, Check and
   Parts opened straight after an edit show `check: { mode: 'inline', revision }` for the build as it is. An answer
   about the build before an undo, handed over after Check has opened, changes neither the findings nor what the dialog
   lists.
4. **A project file opened while a request is in flight.** Kept as a test: the stale answer about the old build is
   dropped and the file gets a message of its own (9 pieces) and its own findings.
5. **The page hidden and shown.** Headless Chromium would not hide a page: `document.visibilityState` stayed `visible`
   behind another tab, with focus emulation off, and with the window minimised through `Browser.setWindowBounds`. Nothing
   in the studio reads the page's visibility (`grep -rn "visibilityState\|visibilitychange\|document.hidden" dist/src`
   prints nothing). What a hidden page loses is frames and timer precision, so three stand-ins were run instead:
   ```
   > after thaw {"mode":"worker","revision":1} [ 'floating', 'separate' ] {"made":1,"posted":[{"keys":["bricks","features","job","parameters"],"pieces":3}],"held":0}
   ✓ E1a frozen straight after an edit, then thawed
   > after thaw and release {"mode":"worker","revision":1} [ 'floating', 'separate' ]
   ✓ E1b frozen while the worker has the build, then thawed
   > checked with no frames after 890 ms: {"mode":"worker","revision":2} [] frames 8 -> 8 [3,2]
   > frames again: the button says ["Check"] frames 9 was 8
   ✓ E10 no animation frames for a while, edits made and checked meanwhile
   ```
   Frozen and thawed is `Page.setWebLifecycleState`. In E10 `requestAnimationFrame` is held back by an init script, an
   undo is made meanwhile, the answer reaches state with no frame drawn, and the first frame afterwards shows it.
6. **The worker killed from outside** (`worker.terminate()` through the handle the init script kept). Kept as a test:
   "Check still lists what is true when the worker has died without a word". And over several edits:
   ```
   > {"key":"undo","revision":2,"check":{"mode":"worker","revision":1},"findings":["floating","separate"],"posted":2}
   > {"key":"redo","revision":3,"check":{"mode":"worker","revision":1},"findings":["floating","separate"],"posted":2}
   > {"key":"undo","revision":4,"check":{"mode":"worker","revision":1},"findings":["floating","separate"],"posted":2}
   > Check opened: {"mode":"inline","revision":4} []
   > an edit after Check: {"mode":"inline","revision":4} [] revision 5
   ```
   The studio is not told, so the next edit's build is posted to a worker that never answers, and later edits wait
   behind it and post nothing. The count on the Check button stays what it was when the worker died. Check and Parts are
   right all the same, because they never ask the worker. After that the count goes stale again with the next edit. A
   reload cures it. There is no watchdog: see decision 14 for why that was left.
7. **2,000 pieces placed by a script, then one more edit.** 1,999 bricks added through the page's model, 50 a frame, then
   one left in mid-air:
   ```
   > placed {"pieces":1999,"errors":0} in 1898 ms
   > after the script: {"mode":"worker","revision":1999} [ 'weak' ] [1999]
   > findings in state against a check made on the page: {"same":true,"bytes":707,"n":1}
   > after one more edit: {"mode":"worker","revision":2000} [ 'floating', 'weak', 'separate' ] [{"keys":["bricks","features","job","parameters"],"pieces":2000}]
   > findings in state against a check made on the page: {"same":true,"bytes":1214,"n":3}
   > a 2,001st piece: The 2,000-piece limit is reached
   ```
   1,999 edits cost one message, the last edit one more, and the worker's findings in `state` are the same JSON, byte for
   byte, as `diagnose(model.bricks, model)` run on the page at that moment.
8. **One of the files the worker imports cannot be fetched** (the second request for `src/check.js` answered 404): the
   worker reports an error, the check runs on the page, and the page logs nothing.
   ```
   > check.js asked for 2 times; {"mode":"inline","revision":1} [ 'floating', 'separate' ] {"made":1,"posted":[{"keys":["bricks","features","job","parameters"],"pieces":3}],"held":0}
   > the page logged: []
   ```
9. **The worker's script missing**, once answered 404 by the test and once from a scratch copy of `dist` without the
   file: mode `inline`, the same findings, and no console error either time. That is why the kept test needs no allowance
   for errors.
10. **Offline, with the service worker.** A scratch copy of `dist` as it is on this branch, and one with the two new
    files added to the list in `sw.js`: a first visit, the network cut, a reload, then the Concorde opened.
    ```
    ✘ offline, with the service worker as it is on this branch › E7 the Concorde opened offline (1.1m)
        Error: page.waitForFunction: Test timeout of 60000ms exceeded.
    > offline: {"mode":"worker","revision":1} [] {"made":1,"posted":[{"keys":["bricks","features","job","parameters"],"pieces":205}],"held":0}
    ✓ offline, with the two new files listed in the service worker › E8 the Concorde opened offline (4.8s)
    ```
    As the branch stands the studio does not start offline at all: the page itself imports `src/checker.js`, which the
    service worker has never been asked for. With both files listed it opens, and the check runs in its worker offline,
    with no error on the page.

## After the review

The reviewer found no defect in the shipped code. No file under `dist/` has changed since `152ca2e`. Three holes in
`e2e/check-worker.spec.js` were proved by breaking the studio and seeing every test pass. All three are closed in
`94b53db`:

1. "edits made while the worker is busy cost one more check ..." handed the held answer over before the studio's timer
   had run, so the worker was usually free when the check was asked for. It now waits for that timer
   (`checkAskedFor`), then asserts that nothing more was posted, the answer is still held and nothing was checked on
   the page. "a project file opened while the worker is busy ..." had the same hole and got the same wait.
2. Nothing pinned the half second: the ten edits are made in one task, so any delay passed. New test: "the check is asked
   for half a second after the edit, no sooner and no later".
3. Nothing noticed an answer thrown away because the build had been edited since, with no newer check asked for yet. New
   test: "an answer that arrives after a newer edit but before its check is asked for is shown until that check is in".
   The edit and the answer are handed to the page in one task.

The waits do not depend on speed. A page runs its timers in the order they fall due, and those due together in the order
they were set. `checkAskedFor` sets a timer as long as the studio's, after it. The half-second test sets one of 499 ms
before the edit and one of 500 ms after it, so the studio's falls between them however long the edit takes to handle.
The reviewer proposed 400 and 600 ms, both set after the edit: there the first is only first if handling the edit takes
less than 100 ms.

Each break was made in a scratch copy of `dist`, served from outside the repository, and the whole spec run against it.
The reviewer ran the first six against the spec as it was; "a coin toss" means it failed once and then passed 4 of 4.

| break | the spec before, of 10 | the spec now, of 12 |
| --- | --- | --- |
| the timer is 0 ms | 10 pass | the half-second test fails |
| the timer is 5000 ms | 10 pass | the half-second test fails |
| a worker's answer is dropped when the build has moved on since | 10 pass | the third test above fails |
| a request is posted while the worker is busy | 10 pass | both "while the worker is busy" tests fail |
| the request that waited is forgotten | 10 pass | both "while the worker is busy" tests fail |
| a request made while the worker is busy is checked on the page | a coin toss | both "while the worker is busy" tests fail |
| the timer is 450 ms, or 550 ms | not run | the half-second test fails for each |
| none | 10 pass | 12 pass, and the four changed or new tests 20 of 20 with `--repeat-each=5` |
| none, but the page is held for 700 ms by every edit, after the timer is set | not run | those four tests pass |

The checks on `94b53db`, with load averages of 56 to 78:

```
$ npm test
ℹ tests 261
ℹ pass 260
ℹ fail 1            (tests/pwa.test.js, the two files missing from dist/sw.js, as expected)
$ npm run check     (exit 0; tooling tests 23 of 23)
$ PLAYWRIGHT_BROWSERS_PATH=/Volumes/silver/cache/ms-playwright E2E_PORT=4264 npx playwright test \
    e2e/check-worker.spec.js e2e/check-parts.spec.js e2e/smoke.spec.js --project=desktop --workers=2
  26 passed (1.1m)
```

Left as they are, for the owner:

- A worker that goes quiet without an error is still not noticed (decision 14). The reviewer saw the same: the count on
  the Check button is stale until Check or Parts is opened, and again after the next edit.
- If edits keep coming more than half a second apart and each check takes longer than the gap between them, every answer
  is overtaken and no findings arrive until the edits stop. That follows from rules 3 and 4. It cannot matter at 2,000
  pieces, where a check takes some tens of milliseconds. The reviewer measured up to 567 ms at 10,000 on a busy machine,
  so look at it again before the cap is raised.

## Decisions

1. `runCheck` keeps its name and still means "check here and now". It calls `checker.now`. The timer got a new private
   function, `checkSoon`, which calls `checker.request`. So `dist/src/studio/actions.js` and `dist/src/main.js` are not
   edited, and nothing that called `runCheck` can have started to wait. Rejected: making `runCheck` the background check
   and giving the buttons and startup a second export, which changes the meaning of a name three places use.
2. `check.mode` is how the findings on screen were worked out, per answer: `'inline'` after startup, Check, Parts and any
   fallback, `'worker'` after an answer from the worker. For that `deliver` takes a third argument, the mode. The checker's
   own `mode()` is the session's, as the spec has it: `'worker'` until the worker is given up.
3. The checker keeps one build at most: the newest that has no answer. It needs it to keep rule 5 (answer the newest
   request on the page when the worker fails). It lets go when that request is answered, overtaken, dropped by `now`, or
   checked after a failure. A test holds this with the garbage collector.
4. The build handed to the checker is the model itself, so a check on the page is literally `diagnose(model.bricks, model)`
   as before. The message is put together when it is posted, from the model as it is then. A request that waited is
   therefore posted with the build as it is when the worker comes free, which is at least as new as the revision it is
   labelled with, and never a mix of two states.
5. `const checker = createChecker({ ... })` stands at module level in `changes.js`. It is a declaration: making a checker
   starts nothing, reads nothing and makes no worker (unit test "never lost: the worker is made by the first request and
   never again"), like `export const model = new Model()` in `stage.js`.
6. Only the answer to the message the worker holds counts. Any other reply is ignored: late, repeated, to a job never
   posted, or not an object. A reply to the held job without a list of findings is a failure, whatever else it carries.
7. `now` checks first and drops what is in flight afterwards. If the check throws, nothing has been dropped.
8. A check that throws on the page throws to whoever asked: `now`, `request` in inline mode, or the worker's event when
   the fallback runs. That is what the timer's check did before. The request is forgotten first, so it is not retried.
9. Nothing is logged when the checker falls back. `check.mode` in diagnostics says it. The other fallbacks in the studio
   do log a `[Bricklab]` warning, so this is worth a second opinion.
10. Opening Check does not cancel the half-second timer. If it is still running, the worker is asked once more and
    delivers the same findings a moment later, as the timer's own check did before.
11. `lastCheck` is an exported `let` in `changes.js`, read by `diagnostics.js`. `state` is declared in `stage.js`, which
    is not in this slice.
12. The ten edits "inside the half second" are synthetic `keydown` events handed to the page in one task
    (`pressTogether`), handled by the studio's own keyboard code. The driver's real keyboard waits a frame after every
    key, so where a frame takes half a second it cannot promise ten inside one. Precedent: the driver's `pointerAway`.
    `docs/ENGINEERING.md` asks that tests act through input and never reach into the studio. These are still input, and
    the studio's keyboard code has to work for the test to pass. They are made by the page and not by the browser's
    keyboard, which is the part worth a second opinion.
13. The test of a late answer asserts only what holds whether or not the half second ran out before Check was opened.
    On a slow machine the undo's request is waiting when Check drops it, and no answer about the undo ever comes.
14. No watchdog. The spec has none, and the cases that would need one are narrow: nothing in the studio terminates the
    worker except the checker when it gives it up, a worker that fails to load or throws reports an error event, which
    is handled, and Check and Parts never depend on it. What is left is a worker that stops without a word or a script
    that never finishes loading. The cost then is a stale count on the Check button until Check or Parts is opened. A
    check that never returns used to hang the page and now would not. A time limit that gives the worker up would close
    the gap, but set too short it sends large builds back to the page. Left for a follow-up.
15. `busy = 0` in `giveUp` was removed: nothing reads `busy` once the worker has been given up.

## Where the spec was wrong or silent

1. Rule 2 says the checker keeps no reference to `doc` once it is posted. Rule 5 says the newest unanswered request is
   checked on the page when the worker fails, which needs the build. Decision 3.
2. `deliver(findings, revision)` cannot tell where findings came from, yet `check.mode` is defined as "how the last
   delivered findings were computed" and the acceptance wants it to be `'worker'` after an edit. Decision 2.
3. The file list has `actions.js` changing and says "`runCheck` goes through the checker". Taken as "`runCheck` becomes
   the background check", two more files change and a name changes meaning. Decision 1.
4. Rule 1 says the worker gets "a structured clone of exactly what `runCheck` passes today". That is the model, which
   cannot be cloned: it holds its listeners. The message carries the three things `diagnose` reads today. If `diagnose`
   comes to read anything else of the model, `post()` in `checker.js` must carry it too, and the same-findings test only
   notices if a fixture depends on it.
5. Rule 3's "never with a revision older than one it has already delivered" holds because requests are answered in the
   order they are made and a model's revisions only grow. The checker does not compare revisions.
6. "Ten edits inside the half second" cannot be made with real keys on a machine as slow as CI. Decision 12.
7. The spec says not editing `dist/sw.js` costs one failing unit test. It costs offline use as well: attack 10.
8. The spec is silent on a worker that stops answering without an error. Decision 14.
9. The spec is silent on logging a fallback. Decision 9.

## For the integrator

- Add `'src/check-worker.js'` and `'src/checker.js'` to `SHELL` in `dist/sw.js`. Until then `npm test` fails its one
  test, the studio does not start offline, and `e2e/offline.spec.js` can be expected to fail the way attack 10 did. It
  was not run here. `vercel.json` runs `npm test` in its build, so this branch does not deploy alone.
- The other specs were not run here. Those that wait for findings after an edit wait on state (`e2e/design.spec.js:365`,
  `e2e/check-parts.spec.js:78` and `:449`), and the screenshot tests wait seven seconds of the page's clock before a
  picture (`still` in `e2e/support/visual.js`), so the count on the Check button should be in by then.
- `docs/ENGINEERING.md:135` ("Diagnostics rerun in full half a second after an edit") is still true and does not say
  where. `README.md:53` lists the modules without the two new ones. Neither file is in this slice.
- "what is posted: a build is let go ..." is the first test in `tests/` that leans on the garbage collector. It ran 420
  times without failing and skips where it cannot get one. If `npm test` ever fails there for no reason, look at it first.

## Defects noticed in the studio, not fixed

Both were there before this branch.

1. Show reads `state.findings[N]` and then `f.ids` with no check (`dist/src/studio/actions.js:53`). Undo and redo work
   while the Check dialog is open (`dist/src/studio/keyboard.js:60`), so the list can get shorter under the dialog when
   the check after such an edit lands. A Show pressed in the frame between that and the next layout would throw. It was
   so with the timer's own check too. Not reproduced.
2. `dist/src/studio/persist.js:43` and `dist/src/studio/files.js:71` have an em-dash in text the studio shows.

## NOT tested

- Safari and Firefox. Only Chromium 161. A browser without module workers throws from `new Worker` or reports an error,
  and either takes the inline path, but that was only tried by making Chromium's `Worker` throw and by a 404.
- A phone, the phone projects, and touch. The new spec runs in the desktop project only.
- The WebGPU renderer. Everything ran with WebGL 2.
- Offline with the service worker, beyond attack 10 in scratch copies. `e2e/offline.spec.js` was not run.
- A page that is really hidden, a page restored from the back and forward cache, a device asleep.
- Linux and CI. Software drawing was tried on this Mac only.
- The rest of the browser suite and its screenshot baselines. Only the three specs above, by instruction.
- A worker that stops answering without an error, beyond showing what happens (attack 6). Nothing notices it.
- A worker script that hangs while loading on a slow network.
- Builds over 2,000 pieces in the studio as shipped. The cap is unchanged; the larger sizes ran in scratch copies only.
- Frame times. The numbers are how long the page was held by the check, not how frames were paced around it.
- A quiet machine. The numbers were taken under load averages of 30 to 64, and once of about 11, on 10 cores.
- Two tabs of the studio at once, and a reload while the worker is busy. Each page has its own worker and neither case
  shares anything, but neither was run.

### Added at integration

The checker now says when it gives the worker up: `gaveUp(reason)`, once, and the studio writes it as a `[Bricklab]`
warning like its other fallbacks. The test was written first and seen to fail (`never lost: giving the worker up is said
once, with the reason, and only then`). It covers a worker that cannot be made, a message that cannot be posted, both
error events and an answer without findings.
