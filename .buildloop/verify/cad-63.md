# Verification

- `npm test`: 2,352 of 2,353 pass. The one that fails is the file list of the service worker, for the six new files, which is the
  integrator's. `npm run check`: clean, 74 of 74.
- The new tests against the studio before the change, served beside it: 35 of 40 failed, each for what it is about. Five passed there:
  a piece picked out of a half hidden group moves alone, a click on a handle over the ground, one piece picked by its
  row on both phones (the place in the row is asserted on a desktop, and failed there), and a second finger on Undo on the phone on its
  side when that finger lifts first (the other three of these failed; in the first run, with other gestures, this one did too).
- Browser tests the changes can reach, on a Mac at loads of 11 to 20: 225, 251, 390, 231 and 487 passed. What failed: nine in
  `commands-settings.spec.js` for want of the new command in their lists, and one in `section.spec.js`, a fault of this change (Undo
  selected a piece behind the section plane). Both mended, and passed. The new specs ran again at the end: 42 passed.
- Not run again as a whole after the last three small changes: `chosen.js` (no selection out of sight), the lists in
  `commands-settings.spec.js`, and the wording of a list in `fields.js`. The tests of those passed on their own.
- The full browser suite was started and stopped after 255 tests of its first sixth, with no failure, as it was too long for this Mac.

## Attacked

Typing and Tab with no pause, a double press elsewhere, a drag on the build with a value open, a refused value and two presses, Undo in
a message pressed twice, hidden halves with symmetry, undo and redo right through copies of groups. Nothing was lost or done twice.

## Looked at

The panel of groups, the chip and its field, a refused value, the form, the messages: 1440x900, 390x844, 844x390, 320x568, 820x1180.

## The review, and what came of it

A reviewer who did not write this found four things, and all were so. Three had a test that failed first and were mended at once: a press
that closed a field spoiled the next click made by the keyboard, a click on a handle picked nothing when the mouse trembled, and a
redone delete lost its selection. The fourth, words about hidden pieces when nothing moved, was called "not so" here after a look at the
typed position only. It was so for Mirror in Place, and is mended with the findings below.

## The second review, of the joined code

Eight findings, all so. Each has a test in `true-edits`, `phone-true-edits` or `webmcp-truth` that failed first, but for one: that only
pieces out of sight go along. By hand that state cannot be reached any more, now that the selection keeps to whole groups. It was
checked with that second fix switched off, by the reviewer's script: only the selected piece was deleted.

1. A piece in plain sight that was not selected was deleted with its group. The selection was not brought back in step with its group.
2. A refused value could not be let go of on a phone.
3. A typed expression went to another parameter after a reorder. The forms for patterns, steps and views go by id already.
4. A click without a pointer stayed blocked after a press had closed a field.
5. Mirror in Place that changed nothing said that a hidden piece went along.
6. A step back in the history bar did not bring the selection back.
7. Linked Mirror Image and Copies Around a Point left the hidden pieces of a group out.
8. Two updates of one piece in one edit: the first was lost.

After these: `npm test` 2,353 of 2,353 and `npm run check` clean. The whole browser suite ran on a Mac on the joined code, 2,037 tests at
loads of 14 to 29: 2,034 passed, 1 is skipped as ever, 2 ran out of their minute (`true-cut.spec.js`, X-ray and the cut, on both
renderers). Alone, at a load of 15, both pass, in 51 seconds together, and on the code before these fixes as well.

## Old tests changed

- `move-tool.spec.js`, a click on a handle "does not reach the piece under it": it says the opposite of point 7, so it says "picks".
- `design.spec.js`, "Esc or a click elsewhere gives up": it says the opposite of point 4. Esc still gives up, a click takes it.
- `commands-settings.spec.js`: the new command is in the lists of the palette.

## Not tested

- Safari, Firefox, Linux, a real phone and its keyboard, the "done" button of that keyboard, a screen reader.
- Leaving the window with a field open: the script for it did not run, and only the code says that the field stays.

## First checks on GitHub

Red in one part of twenty, with two old tests that the lane had not run and that hold behaviour changed on purpose:

- `e2e/render-cost.spec.js` "undoing the removal of 2,000 pieces ..." expected nothing to be selected after an undo. It now expects the
  2,000 pieces that the removal took. Its counts of bytes are as they were and pass.
- `e2e/print.spec.js` "in the middle of a drag ..." took its picture through the palette. A dialog now ends a drag, so the test asks for the
  picture directly. Everything it checks about the picture and the drag is as it was.

## The second look of the reviewer

- Must be mended, and is: a piece taken out of a selection with Shift went along again once it was hidden, since its group then lacked
  nothing in sight. Such a group is no longer picked, until every piece taken out of it is back. B "a piece taken out of a selection ...",
  which failed first.
- The second half of a double click elsewhere reached the build, or Undo. B "a double click elsewhere is one press ...", which failed first.
- Left as they are: a refused value that has become right in the meantime is let go of by the second press, as its message says; and the
  field of a piece that an assistant puts into a group while the field is open moves that piece alone.

Run after it: 2,353 unit tests, `npm run check`, and the 14 specs that use rows of the panel, typed fields or double clicks (356 passed).
