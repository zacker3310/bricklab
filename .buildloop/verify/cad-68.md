# Verification

- `npm test`: 2,599 of 2,600 pass. The one that fails is the service worker's file list, which wants the two new files. With Linux key names the
  same one alone, run before the last three node tests and the lesson's mend. `npm run check`: clean.
- Browser, on a Mac with one worker: 110 of the 119 specs were listed, 2,328 tests. Nine of 16 parts were run, 1,314 tests: 1,313 pass. The rest
  was stopped, to be run with cad-67 on GitHub's machines. Part 10 was stopped at 137 of 145 with no
  failure. Not reached: everything from `steps-mixed.spec.js` on in the alphabet, but for `tree.spec.js`, which passes. The stored pictures of `visual.spec.js` are among those.
- The one that failed: `camera-keys.spec.js` "a dialog opens and closes with nothing focused ...". The ghost of the keys ticked off the phone's lesson
  about a tap, and that saved the settings. It leaves the lesson alone now, the test is as it was and passes, and so do the 57 others run
  with it. The nine parts were run before that mend, which is one condition in `setAim`.
- Seen failing first: 23 of the 25 first tests of the ghost, the row in Help, all of the panel's. `tests/walk.test.js` was written after its module:
  13 mistakes put into it one by one are caught, but for one that showed a needless check, which is gone. The lost screen's test passed at once.
- 3,900 pieces: an arrow takes 4.7 ms in the middle, 7.2 at worst.
- A house of 20 pieces is built with the keyboard alone, by a test through real key presses, and looked at.

## With cad-67

Merged in a scratch copy: one conflict, in `keyboard.js`, where both hunks stay. Its Undo ends a ghost that waits before it takes back an edit, and
after Enter one always waits, so a piece would take two presses. In `endHalfDone()`, `state.aim && !state.aim.keys` mends it: with that all of
`keyboard-build` and `half-done` pass, and without it the first test of `keyboard-build` fails.

## Tests that changed

`commands-settings.spec.js`: the new command in the palette's list and the new row of Help.

## Looked at

1440x900, 1000x560, 390x844, 844x390, 320x568, 820x1180: the ghost, a row with its frame, the wheel, Help. Not looked at: the red frame.

## Not checked

A real screen reader, Safari, Firefox, a real tablet with a keyboard.

## After the review of both lanes together

1. Words that nothing has shown for 60 redraws are let go with the material that holds them, as tiles are: `tests/words-let-go.test.js`, and
   `e2e/words-let-go.spec.js` with what the card keeps, on WebGL and WebGPU. The review's own count, 120 pieces by keys: the words were never let go
   before, and now they take 6.8 MB at most at 2x and 4.6 at the end. After its hundreds of hovers no pixel of four views differs, on either.
2. "Enter places it" is not said while the ghost is red, nor at 4,000 pieces.
3. `halfDone()` in `timeline.js` says what Undo ends first, for the button and for the action: `tests/half-done.test.js`. A drag, a box and a
   loop end by the key alone: the mouse is held down, and the stored `dragging` has the button grey.
4. At 320x568, 390x844 and 844x390 every corner of the piece of a row is beside the open sheet: `e2e/keyboard-pieces.spec.js`. At 568x320 the sheet
   takes nearly all of the width, so the piece can still be behind it there.
5. Undo has the ghost wait where the piece was, Redo beside it, one press to a piece, by key, by the button with Tab and by a tap:
   `e2e/keyboard-build.spec.js`. A mouse that goes to the button takes the ghost away on its way, as any move of it does.

All of these were seen failing first, but for icons and words in use that stay. Changed: "the hint says the keys on one line" expects no Enter on
a refused spot.

`npm test`: 2,613 of 2,613, with Mac and with Linux key names. `npm run check`: clean. Browser, on a Mac: 1,048 tests of 43 specs. One failed, the stored
`dragging` of `render-growth.spec.js`, for the lit button of point 3; mended, and the specs with Undo and the pictures were run again after it.
No stored picture changed. Left to the pull request: `answers`, `booklet`, `print`, `files`, `interchange`, `library*`, `move-tool`, `view`,
`shadow`, `design`, `steps`, `starters`, `check-*`, `phone-*` but for those of the aim, the panel and the tools, `webmcp*`.

## The second look

All five mends held but one: with the panel's sheet open and the build seen level (Front, Left), the search for a place for the camera went off by
hundreds of units, and the build was out of sight. It is no search any more: the camera looks right at the piece from as far as before and goes
along the screen from there. `keyboard-pieces.spec.js` "seen from the front, left and top the camera stays near ..." at three sizes, six of nine
failing before. The reviewer's own run, three builds at three sizes, usual and Front: no piece of 180 out of sight.
840 clicks and taps give what 0.12.58 gives; 8,560 random steps with 1,334 Undos and 296 Redos each took one edit.

A last look by somebody new, with 27 pieces built by keys: no fault worth another release. One was mended all the same: after a piece was placed the
ghost waits, and G, then Tab, as Help says, moved that ghost and not to the list. Opening the panel takes the ghost of the keys away
(`keyboard-pieces.spec.js` "G and then Tab go to the list straight after ..."). Left: choosing a colour takes 24 to 33 presses by keys alone, and
Commands knows no colours by name.
