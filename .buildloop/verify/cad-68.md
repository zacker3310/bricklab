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
