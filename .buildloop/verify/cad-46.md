# Verification

- `npm test`: 2,272 pass, 1 fails, which is expected here: "the service worker precaches every file ...", for `src/repair.js`,
  `src/symmetry.js`, `src/studio/fixes.js`, `src/studio/commit.js`, `src/studio/symmetry.js`, `src/hud/fix.js` and `src/hud/symmetry.js`.
- `npm run check`: clean.
- The new tests of repairs, symmetry and both in the browser were seen to fail before the code they are about.
- Nine mistakes planted one at a time in a copy, in `symmetry.js`, `wheel.js` and `cad.js`: all seen by the Node tests. None was planted
  in `repair.js` or in the studio's own files.

## Attacks

- Symmetry on, then every tool at random, with a checker that shares no code with the studio (`tests/support/mirror.js`) after each step.
  In Node: 20 sessions of 500 edits on Linux, 6 in the suite. In the browser: 500 steps in one session, seed 77, on macOS: 384 made, 116
  refused, 181 pieces at the end, passed. That was before 0.12.46 was merged. The suite runs a shorter one.
- The same 500 steps on Linux did not come to their end: the time of the test, 22 minutes, ran out. No step before that failed.
- An undo that makes a fix needless, two fixes at once, a pattern, a group, a locked and a hidden piece, the cap reached by the image
  only, and a piece across the plane: each has a test, see the claims.
- A reviewer who had not seen the work read the diff and ran it: some 103,000 random builds, 77,800 repairs offered, every one a single
  step that did what it said and was undone exactly. Mended, each with a test seen failing first where it could be tested: a group was led
  by the wrong side; a typed place counted both halves; keys with Ctrl or Alt edited under a fix; an open wheel stayed under a fix; the fix
  took F5 and F12 from the browser; more than 64 pieces were not said to be cut short; gravity's message hid what was left alone; another
  colour across the plane was not told of; "and its mirror image" was said when nothing had changed there.
- That review came before 0.12.46 was merged. What was changed after it, chiefly the words about the section plane, had no second reader.

