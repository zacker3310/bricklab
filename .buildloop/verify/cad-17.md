# VERIFY cad-17

Node v24.22.3, 24 and 25 December, on a Mac shared with other agents (load average 7 to 195) and on GitHub's machines (four
cores, no graphics card). These are the author's own checks.

**One test of `npm test` is red until the integrator lists `src/keep.js` in `dist/sw.js`** (`tests/pwa.test.js`, "the service
worker precaches every file..."). Without it four tests of `e2e/offline.spec.js` are red as well: a studio with no network
lacks that module. With the one line added in a throwaway checkout, `tests/pwa.test.js` passed 5 of 5 and
`e2e/offline.spec.js` 6 of 6.

## Commands

```
$ npm test                          (before the work)  tests 623, pass 623, fail 0
$ npm test                          (after)            tests 821, pass 820, fail 1 (the service worker's list)
$ npm run check                     (after)            lint and format clean, tool tests 66, pass 66, fail 0
$ npx playwright test e2e/library-wiring.spec.js e2e/files.spec.js e2e/starters.spec.js e2e/smoke.spec.js \
    --project=desktop --workers=2   (on the Mac, the final code)   80 passed (2.0m)
  the same and e2e/offline.spec.js on GitHub, before the model of 9555563 was taken in:   82 passed, 4 failed
  (the four of offline.spec.js named above)
```

The browser tests there were by then, 21 of the 24 in `library-wiring.spec.js` and the three in `files.spec.js`, were also
run on the studio of `ef96f68`, before this step: 23 failed. The one that passed says that a palette without a kept text has
no command for one. The three written later were not run there. Several
fail there because diagnostics has no `library` yet, which proves little, so mistakes were planted in the wiring as well.

## Mistakes planted

- In the wiring, eight, each caught by a browser test: saving registered after the scene; a starter or a file opened as the
  same build; the command always in the palette; a start that does not wait for the library; messages said before the
  renderer is up; no welcome for a build that came from the library; the two seconds counted at a stretch. Two were missed
  at first. One was planted in the wrong place. For the other the test "a build that only the library has..." was written.
- In `keep.js`, one operator, value or line at a time (`tests/keep.test.js` run on each, in a process group of its own, 90
  seconds at most): 514 planted, 417 noticed. Of the 97 others 51 changed a
  starting value or a line of the log. The 46 left were gone through by hand: seven are noticed now, by the tests at the end
  of `keep.test.js` (one of them would have dropped what other tabs keep, and the random sessions caught it too), and one
  was a line that could never run, which is gone. The rest is double cover or changes the bookkeeping only, as far as
  reading and 900 random sessions on each of the likeliest could show. The whole list was not run again after that.
- The mistake amendment 25 names, a left build not asked for: 12 tests fail.

## Random sessions

A throwaway driver plays several tabs of this studio and of 0.12 in one browser: edits, undo, starters, tabs closed at any
call to the store, a storage that is full at times, a library that refuses, hangs, loses its answers or is closed, a clock
set back, projects deleted and renamed. After every step each build that was said to be saved has to be somewhere, and at the
end all of them in the library. The code as it was before these runs failed 33 of 4,500; about ten defects were found this
way, each fixed after a unit test that failed. The last long run was 96,000 sessions: 4 failed.

- In three of them 0.12 wrote over the only copy of a build (below, "not covered").
- In one a second tab had emptied a build that never was a project, and the first tab still had it on the plate.
- In 351 more an undo was itself undone by another tab. No piece was lost.

## Seen by eye

Every message on 1440 x 900, 390 x 844 and 844 x 390, from screenshots.

- Desktop: all fit on one line, cover no control and read well, as does the longest status line.
- 844 x 390: they fit, but the longer ones reach under Undo, and the one about a newer version under Build and Redo.
- 390 x 844: every new message is cut off at both ends and runs under the Home button, and "Not saving over a build that
  could not be read" runs under Undo. The toast has one line today. With the interface files of the branch `cad-23/fix-phone`
  laid over a copy, every message wraps, is whole and covers no control. **So cad-23 should be merged with or before this.**

## Times

On the Mac, WebGL 2, median of 15, two runs each, before and after by turns.

|                               | before         | after            |
| ----------------------------- | -------------- | ---------------- |
| autosave, 2,000 pieces        | 0.5 ms, 0.5 ms | 1.0 ms, 1.3 ms   |
| autosave, a text of 3.9 MB    | 6.9 ms, 4.5 ms | 21.7 ms, 19.0 ms |
| first frame, 2,000 pieces     | 528 ms, 483 ms | 495 ms, 532 ms   |
| first frame, a text of 3.9 MB | 511 ms, 482 ms | 531 ms, 509 ms   |

An edit itself does no more than it did: all of this is in the autosave a quarter of a second later. The hash of the text is
what a large one costs.

## Found by the browser runs

On a slow machine the page was busy drawing for longer than two seconds, the time ran out before the browser could say that
the database was open, and the visit went without its library: 8 of 64 tests failed, all on one machine. The two seconds are
now ten waits of 200 ms, so a busy stretch costs one of them. A database that never answers therefore holds an empty first
visit for longer than two seconds on a machine that is that busy.

## The model

As amendment 28 asks, `dist/src/model.js` and `tests/open.test.js` are those of 9555563, unedited, in a commit of their own.
One test of `keep.test.js` wrote into a build that was left, which that model refuses. It says now that it is refused.

## Not covered

- Nothing was run in Safari or Firefox, in a real private window or on a real phone.
- 0.12 open beside this studio writes the old key without looking. If it writes over a text the library does not have yet,
  and the tab that wrote that text is gone, the text is lost. Two processes can also cross within the few milliseconds a
  browser takes to show one tab's write to another.
- The whole browser suite was not run here, as asked. CI runs it on the pull request.

## After the review that tried to lose a build (25 December)

The review lost a build in four ways. Each has a test in K and one in W that failed first, and the review's own scripts were
run on the mended code before the rulings 29 to 34 of the spec were built in: none lost a build, or the studio said so.

- **No library, a small storage full of builds that wait.** Four files of 1.9 MB and 45 files of 1,900 pieces: the one on the
  plate is saved every time. At most three builds wait. The mark, then the oldest of them, then the build in the mirror give
  way, and for a setting only the waiting ones (`saveSettings` asks the keeper for room). One test of K
  had stated the defect as right ("...the studio says that it cannot save"). It is replaced by its opposite.
- **A full device, another build opened.** The mark names the project the plate went on to. Where it has no room the library
  keeps the mark in a record of its own (`mark` in `meta`), written through the store that library-idb.js gives.
- **A damaged text that cannot be copied.** The same mark: the build beside it opens at every visit. The spec has the mark
  not written in such a visit; it is written now, or the build could not be found again. One assertion of K ("nothing is
  written") allows the mark for that reason, and still nothing else.
- **A library that made good and then hangs.** After five seconds "Save failed" and the storage message.
- Row 7 opens the current project of the library beside the text (ruling 31). Five lines of the table in K said "empty" and
  say "current" now. The test of 0.12 by turns that let four builds wait expects three where there is no library.
- An empty text in the old key is nothing saved. It stood in a list of damaged texts in K and has a test of its own instead.
- Found on the way: a damaged text that turned up in the middle of a visit was kept without a word, and the palette did not
  get its command.

What the review called unable to fail: the Concorde, a failure seen for one frame, messages one after another and the palette
in the middle of a visit were each planted again as mistakes in the wiring, and each is caught in W. The ten-part wait has a
unit test on a clock that jumps.

Mistakes planted in the lines of `keep.js` this round changed (each run in a process group of its own, 60 seconds at most):
199 planted in the last run, 8 not noticed. Two of them have a test now. Of the other six two change only the log, two only
note the old key once more than needed, one is double cover (the mark the library keeps), and one is a filter for a build
that is left twice, which no test reaches.

Random sessions, a new throwaway driver against the helpers of K:

- One tab after another on devices that are nearly full, with the library always, never and at times: the code as it was
  failed 659 of 3,000. The mended code: 0 of 28,000 before the rulings were built in, and 0 of 6,000 on the final code.
- Up to three tabs at once: 9 of the first 3,000 on the code before and after, in the same sessions, and about as many later.
  In the ones looked at a tab took back pieces another had been closed with, which is no loss by the rules above.

Known and left:

- While a library is open and hangs, builds that wait do not give way. With a full storage the plate is then not saved, and
  the studio says so.
- On a device with no room for a mark, a page closed within milliseconds of an Undo to the build in the mirror opens the
  build it came from. Both are in the library.

```
$ npm test                                             tests 865, pass 864, fail 1 (the service worker's list, as above)
$ npm run check                                        clean
$ npx playwright test (library-wiring, files, starters, smoke, offline) --project=desktop --workers=2
                                                       93 passed, 4 failed (the four of offline.spec.js named above)
  offline.spec.js with src/keep.js listed in a throwaway copy   6 passed, and tests/pwa.test.js 5 of 5
  library-wiring.spec.js on the code the review read            27 passed, 8 failed (8 of the new tests)
```

## Landing

- Merged with 0.12.21: five conflicts. "Save failed. Export your work." is main's wording since 0.12.17. The fixture of 0.12.0 has its
  own `index.html` now, because today's differs; its list of checksums noticed.
- **Second review**, of the merged version, by a reader who had not seen the first. Five findings, none with a working library and
  room on the device. Mended, each with a test that failed first: an open tab's build pushed off the device by other tabs without a
  library; "Saved in your library" beside another tab's text; the same words after Undo before the mark was written. Left and written
  down: both stores refusing at once; the older build shown without a word when only the library has the mark.
- The reviewer's own random sessions, 3,000 of each kind, before and after the mending: wrong build on return 4 and 2; lost with
  several tabs 5 and 6; lost with plenty of room 3 and 3. Every loss had a tab without a library in it, and was a build beyond the
  three that wait, or one that a full device had no room for. The sixth: a tab that saves its build again on leaving pushes out
  another waiting one.
- The mending of the second review was read by nobody but the integrator.
