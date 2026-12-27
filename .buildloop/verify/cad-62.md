# VERIFY cad-62

Self-check by the author. The first part is of the lane by itself; the review of the joined code is below.

- `npm test`: 2356 pass, 1 fails: the service worker's file list, which wants `src/hud/help.js` and `src/refusals.js`.
- `npm run check`: clean.
- The whole browser suite but `offline.spec.js` on a Mac, Chromium, 3 workers, port 4474, on the last code commit: 2050
  passed, 1 skipped, 0 failed (38.6 minutes, load 8 to 20).
- The same suite on Linux (GitHub's machines, 16 lists) ran on the first commit `d495c3a`: it failed in the same classes
  of tests as the Mac did, and in `12.`, whose measure took in the soft edge of the letters. The later commits have not run
  on Linux.
- Seen failing on the old studio with the tests as they are now: 51 of 58 desktop tests and 20 of 22 phone runs. What
  passes there guards what was right already: aiming close to the edge, a drag that ends on a bar, bars with Select and
  Measure, Undo Steps and messages, clicks at different spots or after Undo, and the lit Done of the exploded view.
  The Node file cannot load on the old studio (two new modules), so it was not seen failing test by
  test, except `13.`, which found two overlaps in the new layout.
- Offline (`offline.spec.js`, 7 pass) and `pwa.test.js` in a throwaway copy whose `sw.js` lists the two new files.
- Attacked by script on the desktop with each tool: three mouse buttons on bars, drags from bars, 12 fast clicks off the
  plate, a double, a triple, two spots at once; on a phone: a finger on a bar with one on the build, pinch, and Undo with a
  tap at once where Place was. Found by the old tests in between: a click after Undo was taken for the second of a double
  one. Mended, with a test.
- Dark words were pale because half covered pixels are mixed in linear light, which favours the light ground, and because
  words began between two pixels. Of the pixels round "Build" 6 in 100 had 7 to 1 before and 21 in 100 after.

## The review of the joined code, and what came of it

A reviewer who did not write this found six things, and all were so. Each has a test in `e2e/first-hour.spec.js` that failed first on
the joined code, but for the panels: that was seen in the reviewer's script, and the browser test for it passed before the change too.
The new Node tests import functions that did not exist, so they were not seen failing one by one.

1. Quick clicks on neighbouring studs from far away were taken for double ones, and 400 ms ate every second click of a brisk stacker.
   "Swallow only what would stand over the first piece" alone is not enough: measured with `b11`, a second click at the very same
   pixel goes beside the first piece in 9 of 10 places, since the pointer is then on its side. So a click less than half a stud from
   the first on screen is swallowed as well. With both rules 0 of 330 double clicks, with 0 to 2 px between, placed a second piece.
2. The hint blocked presses and grew under the pointer. It lets them pass. The case "on the hint places nothing" was dropped for it.
3. Panels were told to go into a window frame. All patterns go by the whole name now. Also found: off the edge of the bare table a file
   was said to have a piece off a plate.
4. "Space is occupied by" named mirror partners and pattern copies that would have moved away.
5. The menu let Tab out to what is behind it, and stayed open behind the commands.
6. Cmd+A did nothing with Select and nothing selected.

Changed old tests: the double click tests give each click its time, so a slow machine cannot stretch it. `expectFocusMarked` in
`e2e/support/visual.js` pressed Tab through what lies behind the open menu, where Tab does not go any more. It begins at the menu now and
checks that each Tab stays in it.

Runs, on a Mac with 2 workers: the whole browser suite on the first merge of cad-63 (`eeca7b0`): 2134 passed, 1 skipped, 2 failed, both
that Tab test on the two phones. After mending it and merging cad-63 again: true-edits, phone-true-edits, tree, tree-view, edit-press,
lock, phone-edit, first-hour, phone-first-hour, phone, phone-explode and phone-tools: 549 passed. `npm test`: 2368 pass, 0 fail.

## Not tested

A real phone or tablet, a pen, Safari and Firefox, a screen reader, and the last commits on Linux.

## The second look of the reviewer

- Had to be mended, and is: while a message lay over the name of the build, the focus slipped by one with every draw, so Tab left the open
  "..." menu and never came on. "keeps Tab while a message lies over the name ..." (two sizes), which failed first.
- Mended as well, each with a test that failed first: a refusal named the wrong piece when copies of a pattern were turned with their source
  (72 of 20,000 random builds, now none), and a click after R, another height or another piece within 300 ms was taken for the second of a
  double click.
- Left as it is: a double click whose second click drifts 3 to 5 px, seen from far away, may place two, since that is as far as the next stud.

Run after it: 2,368 unit tests, `npm run check`, and `first-hour`, `phone-first-hour`, `titles`, `build`, `commands-settings`, `phone`,
`visual`, `phone-visual`, `wheel`, `tree`, `move-tool` and `lock`: all pass, one of them after a mistake in the last mend was put right.

On CI "wherever a ghost shows, a click there places a piece" ran out of its three minutes: 97 spots one after the other, 27 s on this Mac.
It is six tests now, with the same spots and together a higher least number of ghosts (61 became 69). `clear-order.spec.js` "the order holds
in Steps, ..." took 2.9 of its three minutes on a slow machine and has the longer limit that such tests have.
