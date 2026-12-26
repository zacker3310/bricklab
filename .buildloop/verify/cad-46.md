# Verification

- `npm test`: 2,281 pass, and the 74 of the tools. `e2e/offline.spec.js` passes with the service worker's list of this release.
- `npm run check`: clean.
- The new tests of repairs, symmetry and both in the browser were seen to fail before the code they are about.
- Nine mistakes planted one at a time in a copy, in `symmetry.js`, `wheel.js` and `cad.js`: all seen by the Node tests. None was planted
  in `repair.js` or in the studio's own files.

## Attacks

- Symmetry on, then every tool at random, with a checker that shares no code with the studio (`tests/support/mirror.js`) after each step.
  In Node: 20 sessions of 500 edits on Linux, 6 in the suite. In the browser, on macOS: 500 steps with seed 77, 384 made and 116
  refused, and on the code with 0.12.46 merged 500 more with seed 4242, 387 made and 113 refused. Both passed. The suite runs 15.
- The same 500 steps on Linux did not come to their end: the time of the test, 22 minutes, ran out. No step before that failed. A step
  takes some 5 s there, evenly, by a run that wrote down the time of each of 30 (run 51998512053, passed): it is slow drawing and not a stall.
- An undo that makes a fix needless, two fixes at once, a pattern, a group, a locked and a hidden piece, the cap reached by the image
  only, and a piece across the plane: each has a test, see the claims.
- A reviewer who had not seen the work read the diff and ran it: some 103,000 random builds, 77,800 repairs offered, every one a single
  step that did what it said and was undone exactly. Mended, each with a test seen failing first where it could be tested: a group was led
  by the wrong side; a typed place counted both halves; keys with Ctrl or Alt edited under a fix; an open wheel stayed under a fix; the fix
  took F5 and F12 from the browser; more than 64 pieces were not said to be cut short; gravity's message hid what was left alone; another
  colour across the plane was not told of; "and its mirror image" was said when nothing had changed there.
- That review came before 0.12.46 was merged. The second review, below, read the release as a whole.

## The second review, of the whole release

Its scripts and logs are in `.claude/cad6/review-46/`. It said to ship after mending one finding, and named eight smaller ones.

- Its random sessions in the browser on WebGPU, with a section plane and gravity (seed 31: 669 steps, 251 made, 302 refused) and on a plate
  of 16 (seed 32: 648 steps, 254 made, 292 refused), had an empty list of problems. The log has one line more,
  "78 gravity step for nothing", which was not looked into here.
- Its timing in the browser, at load 3.0 to 4.1: frames of 16.7 ms while hovering, orbiting and nudging, before this release and now, with
  symmetry on and off, at 2,000 and 3,800 pieces. The preview under the pointer takes 1.3 ms at 2,000 and 2.0 at 3,800 with symmetry on,
  and 0.2 to 0.3 without. With 64 ghosts at 3,800 pieces a frame is 16.7 ms too. One long task, 86 ms, in all of it.
- 1,440 of 3,559 drops in crowded random builds brought a new warning that nobody mentioned. They still do, and say so now.
- Of the mistakes it planted, one at a time, many went unseen by the tests: 15 of 18 in `repair.js`, one each in `symmetry.js` and
  `wheel.js`, and 17 of the 24 that its logs have in the studio's files. This record had said that every mistake was seen, which was true only of the nine planted in
  `symmetry.js`, `wheel.js` and `cad.js`.
- A piece that was nudged past the mirror spot of another took that along in silence. This is the finding that had to be mended.

What was mended, each with a test seen failing first: pairs settled for a run of moves, with a word on landing; the source of a pattern
spared in a delete; the warnings of a drop; Turn with both halves; Cancel; the Symmetry button for every tool; the 500 random edits, which
took any message as an excuse, and now fail with a wrong turn planted for images.

Planted again in a copy, on the code as it is now: every mistake on its list fails a test, but for these, for which no build or press was
found that shows a difference: in `repair.js` half a support, a neighbour made wrong by the unit and an added piece that is wrong (none in
85,000 random builds); in `wheel.js` what is remembered without the revision (the list of pieces is another after each edit); in
`studio/commit.js` the count of a change that was none (it is 0 already); in `studio/fixes.js` the aimed ghost (the change of tool drops it).

The number in a label was that of the pieces mended, and in 140 of 1,328 drops of `r3.mjs` not that of the pieces moved. It is that of the
pieces moved now: 0 of 1,328, and 0 of 2,726 with other seeds. The same script has a check of its own that the number is the one
mended ("label"), which speaks up in those cases instead. Afterwards `fixes`, `phone-fixes` and `check-parts` passed, 41 of 41, and
`npm test`, 2,282.

## Browser tests after the second review, on macOS

2 workers, load 3 to 6, 796 tests, none failed:

- 229: `symmetry`, `fixes`, `ghosts`, `check-parts`, `wheel`, `linked`, `section`, `steps`, `commands-settings`, `phone-symmetry`, `phone-fixes`.
- 264: `phone`.
- 303: `move-tool`, `webmcp`, `webmcp-fields`, `offsets`, `replace`, `history-bar`, `explode`, `lasso-pivot`, `lock`, `view-press`, `visual`,
  `plate`, `render-growth`, `offline`, `phone-edit`, `design`, `smoke`.

The other files were not run again.

- `e2e/visual.spec.js` has "Sym" in the words of the desktop, a new control. `e2e/fixes.spec.js` "Esc and Cancel let go ..." begins with the
  Move tool now: Cancel goes back to the tool there was, and Build shows its own ghost.
- 15 macOS pictures were made anew. They differ from those before in the box of the Symmetry button, 42 by 34, and nowhere else.
- No run on Linux was made of these changes. The same 15 pictures change there.

The sections from here on are of the code before the second review.

## Browser tests on macOS, WebGL 2 and WebGPU

On the code with 0.12.46 merged, every file was run once, in parts with 2 workers, and small changes were made between the parts. Three
things failed, and each part that a change touched was run again:

- The 5 of `e2e/offline.spec.js` that need the seven new files in the service worker's list. They pass in the copy.
- "a copy cannot be the source of another pattern ..." looked for the linked mirror image by the word "symmetry", which now finds live
  symmetry too. It asks for "reflection" now. Live symmetry stands first in the palette for "symmetry".
- "every dialog from the menu keeps clear of the island ...": a real fault. Check with a Fix on its cards had grown under the island. It
  is mended in `dist/src/hud/dialogs.js`.

One picture changed: `render-growth.spec.js/one-thirty`, on the desktop. The row of the Move tool has one more button, "Symmetry".

## Browser tests on Linux, WebGL 2 only

All 1,809 planned tests in twenty parts: 1,716 pass, 84 are skipped for want of WebGPU or for another shape of screen, 9 fail. Six parts
ran on 17d9eca (run 51983949073, whose other machines were cut off after 45 minutes) and fourteen on the code after it (runs 51991046813
and 51991046661), by the same lists. The nine:

- The 5 of `e2e/offline.spec.js`, as on macOS.
- `render-growth.spec.js/one-thirty`, whose Linux picture has to be made anew. No other picture changed.
- Three of `e2e/symmetry.spec.js` that counted on a fast machine: two on nudges less than 1.2 s apart, and the random session on 3.5 s a
  step. They no longer do, and the whole file passes there with
  2 workers, 15 of 15 (run 51999033302). This lane's other files, with `phone`, `linked` and `commands-settings`, passed in run
  51995095243, but for the tests about messages and the catalog, which were left out of it.

## Looked at

- The preview of a fix, its bar and Check with Fix on 390 by 844, 844 by 390, 320 by 568, 568 by 320 and 1440 by 900.
- Symmetry while editing and while aiming, with its line and its chip, on the same five sizes.

## Cost

Node on a Mac, median ms (`lane-46/sym-time.mjs`), at load 5.8. A build that is its own mirror image.

|                                             | 2,000 pieces | 4,000 pieces |
| ------------------------------------------- | ------------ | ------------ |
| Painting one piece, symmetry off            | 0.1          | 0.2          |
| Painting one piece, symmetry on, and paired | 3.7 to 4.0   | 7.9 to 8.2   |
| Judging a spot, symmetry off                | 0.1          | 0.1          |
| Judging a spot, symmetry on                 | 1.1 to 1.3   | 2.0 to 2.1   |

- Symmetry off, before this release and now, at load 2.1 with 0.12.46 merged: an edit 0.071 and 0.073 at 2,000, 0.143 and 0.140 at 4,000;
  the wheel 0.164 and 0.164, 0.350 and 0.347; judging a spot 0.059 and 0.062, 0.122 and 0.120. The same within the noise.
- One ghost costs what it did: the counters of `e2e/render-cost.spec.js` hold, and `e2e/ghosts.spec.js` checks it on both renderers.
- Finding a repair at 2,000 pieces, load 3.6 to 5.2: floating 44 to 49, loose 26 to 34, overhang 14. The reviewer had 262 for 1,001
  floating pieces of 2,501. It runs on the page and not in the worker.

## Not tested

- A real phone or tablet, Safari and Firefox.
- By the reviewer only, and not again since: frame times, and the random session on WebGPU, with gravity and with a section plane.
- The time of an edit with symmetry on after the second review. It looks for a partner once more where a piece had none.
- The 500 steps to their end on Linux.

## Second look by the same reviewer

Verdict: ship. The capture of a lone piece is gone: 8,000 runs of moves in Node against the reviewer's own checker and four sessions by real input,
no wrong move, word or undo step. An edit with symmetry on takes as long as before. Two gaps were found and mended here, with a test that failed before:
the palette and Help over a fix lost what Cancel gives back. At 760x560 the symmetry chip covers the name in the inspector; that stays.

The 15 Linux pictures with the new button were drawn again and differ only in its box, 42 by 34 pixels.
