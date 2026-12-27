# Verification

- `npm test`: 2,586 of 2,586 pass, with Mac and with Linux key names. `npm run check`: clean.
- The new tests were seen to fail first. For the steps of frames that was done afterwards, by putting the old `steps.js` under them: the
  house and the random pairs fail there, and the five about what stays the same pass.
- The import against the old one, over 6,000 random files: 2,891 fit 32 studs and come out byte for byte the same, and of the 3,109 wider ones
  2,996 keep more pieces. That none keeps fewer was wrong: a review found 20 of 103,376 that did. Those are mended. The import from before
  the mending placed fewer in 36 of 184,957 random files that are wide or half a stud off, and now it is 0 of 159,752.
- Tab at about 4,000 pieces, median ms before and after: on a floor 1.4 to 2.4 and 2.6 to 4.3, on a block 4.4 to 14.0 and 4.2 to 12.0, on walls
  1.5 to 3.4 and 1.8 to 3.5. The worst single one is 16.8. At most 10 offers. After the review: no old offer lost in
  30,660 random questions, and at 4,000 pieces the medians are 1.8 to 5.3 ms, the worst 8.5.
- The browser suite in 18 parts. Parts 1 to 12 on Linux: what failed is stored Linux pictures and one test in `offsets.spec.js`, which read the
  hint with the mouse on a button; it now moves the mouse off first. Parts 13 to 18 on a Mac: 767 passed, 1 skipped.
- On a Mac also the 571 tests of the specs these changes reach, and the pictures: all pass.
- After the review, on a Mac: 793 tests of the specs that the mends reach. 791 pass, 1 is skipped, and 1 was the stored `steps-third`.

## Pictures

After the review `steps-third` was drawn anew on a Mac: its line has the words of Steps again and nothing else differs. Its Linux twin is to be
drawn anew too. What follows is from before that.

18 on a Mac were drawn anew. Each was compared with the one before it: they differ in the 18 by 18 pixels of the grid's button, but for
`piece-wheel` (the slots stand level), and `brought-back` and `steps-third` (the mouse rests on a button, and the line names it).
On Linux the same 18 are to be drawn anew; those are not touched here.

## Tests that changed

- `ldraw.test.js`: two tests about a file too large for 32 studs now name that plate in the file, and the report may have `steps`.
- `joints.test.js`: grouping both sides of an open hinge has its new words.
- `history-bar.spec.js`: the second message, where Undo is lit. `offsets.spec.js`: the mouse leaves the button.
- `steps-edit.spec.js`: the editor that goes to the step of the pieces is opened by Edit itself.
- `second-look.test.js`: the arrows of Steps and of Undo Steps have no name in the line any more, and the words of the section bar are shorter.
- `flush.test.js`: up to ten offers. `second-look-files.spec.js`: Edit at step 3 of 5 picks three pieces and not five.

## Looked at

1440x900, 1280x720, 1000x560 with the section bar, the names, the report and the wide wall; 390x844, 844x390, 320x568, 568x320, 820x1180 and
1180x820 with the report; the Move bar at 320x568 and 568x320.

## Not checked

A real phone, a real screen reader, Safari and Firefox. At 568x320 the import report has no room for its notes, as before; they are in the
text that Copy Report gives.

## Found by the third newcomer pass, before the pull request

The last round of mends broke panes and leaves: `places()` got the question whether the section plane hides a place under the name `unseen`, which
is the solver's name for the ids of hidden pieces. With a frame in the build, a tap with a pane or a leaf in hand threw, and so did Tab with a
mouse. Two looks of the review and 793 tests of a chosen list missed it. `phone-windows.spec.js` holds it and was not in that list; the
whole suite of the pull request would have. The question is called `cutAway` now, and `second-look.spec.js` presses Tab with both in hand.
