# Claims

Node tests: `tests/steps-sub.test.js` (NS), `tests/steps-note.test.js` (NN), `tests/steps-frames.test.js` (NF),
`tests/steps-camera.test.js` (NC), `tests/steps-view.test.js` (NV), `tests/steps-strip.test.js` (NL).
Browser tests: `e2e/steps-sub.spec.js` (S), `e2e/steps-note.spec.js` (N), `e2e/steps-frames.spec.js` (F),
`e2e/steps-views.spec.js` (V), `e2e/steps-mixed.spec.js` (M), `e2e/phone-steps.spec.js` (P).

## Sub-builds (I8)

- A step, or picked pieces of any steps, are built on their own and join after the last of them: NS "a step is switched to a build of
  its own ...", "picked pieces become a sub-build ...", "whole steps go into a sub-build ..."; S "Sub builds a step on its own ...",
  "picked pieces become a sub-build ...".
- Its pieces stand on the plate while it is built, and in the middle of what the bars leave free: NS "the pieces of a sub-build are
  drawn ..."; NV; S "a sub-build stands on the plate ..." on both renderers; P "a sub-build is whole in what the bars leave free ...".
- They are picked where they are drawn: S "pieces of a sub-build are picked where they are drawn, also behind a section plane".
- One is never inside another: NS "each thing that cannot be done has its own words". One of everything: NS and S "a sub-build of
  everything ...".
- Through random edits every piece is in one step and every sub-build joins once, last: NS "through random edits ...".
- Named in a form, by its group, and on paper: S "the name is asked for ...", "a group that is picked whole ...", "paper shows ...".

## Notes (I9)

- One line of at most 140 characters, on a step or a join, that may point at one of its pieces: NN (five); N "a note is written ...".
- It is the text it is, on screen, on paper and read out: N "markup in a note is the text it is ...". Right to left: N "an Arabic
  note ...".
- It stands by its piece with a dot that follows the camera: N "the note stands by its piece ..." on both renderers. Without its dot
  when the piece is hidden: N "a note whose piece is hidden ...".
- Whole, off the controls and off its piece on every screen, or cut with an ellipsis and read whole with a tap: P "a note ... is whole on
  every screen ..." (140 characters without a space, and Arabic), "a note that a very small screen cuts ...".
- A form whose step has gone, or whose build is another one now, writes nothing: N "a form whose step has gone ...", "a note that was
  asked for one build ...", "a name that was ...".
- A longer note from a file is kept, shown to its first 140 characters and read whole with a press: N "a note of any length ...".
- A screen reader is told each step, its sub-build and its note: N "a screen reader hears each step ...".

## Frames (I10)

- Every piece a step adds has one, a sub-build that joins one round all of it, picked pieces a white one, and hidden or cut away pieces
  none: NF (five); F "a sub-build that joins has one frame ...", "a piece that is picked has a white frame".
- They stand out on Sunflower, Snow, Ink and Coral, on both renderers, and are gone after Steps: F "new pieces of every colour ...".
- Seen through what is in front: F "a new piece is found behind ..." on both renderers.
- Two draws for 2 pieces and for 198, and none outside Steps: F "the frames cost two draws ...".
- They leave nothing on the graphics card, on both renderers, and the turntable shows none: F "going through the steps ...", "the
  turntable ...".
- On paper and in no photo: F "the frames are on paper ...".

## Kept views (I11)

- Kept to four places with its projection, replaced, let go, and refused when it is none: NC (four); V "a view is kept ...", "the same
  button lets a view go ...", "a flat view is kept as one ..." on both renderers.
- The camera lands on it at once and goes back to the builder's own after it, and after Steps: V "a view is kept ...". Until 0.12.48 that
  was false once the view had been let go and the editor closed or the window changed. It holds then too, flat and in perspective: V "the
  builder's camera comes back after a view was let go, ..." (twice), "Cancel on a fix over a step that let go ...".
- One kept in a narrow window stays where it is when only the strip comes and goes: V "a view that is kept in a narrow window ...".
- Another plate from its dialog: V "another plate chosen in its dialog ...".
- It goes with its step when the order changes, and goes when its step is emptied: NC "a view goes with its step ...".
- One kept in a wide window shows what is new on every phone: NC "on a narrow screen ..."; P "a view is kept and let go with a tap ...".
- A step is printed from it, and the camera stays: V "a step with a view of its own is printed ...".

- A sub-build is seen from the builder's own side, whatever the step before it showed: V "a sub-build is seen from the side ...".
- Opened again while open, after a view was let go and after another plate, the builder's camera comes back: V "Steps opened again
  ...", "another plate chosen ...". A view kept in a glide stays: V "a view that is kept while the camera still glides ...".
- The command from outside Steps lets go of no view that nobody has seen: V "the command does nothing ...".

## What happens to the pieces

`e2e/steps-life.spec.js` (L): they fall, are replaced and painted, copied, grouped, come from a pattern that is dissolved, or go into a link
that is made and opened by hand. Each piece stays in one step and each sub-build joins once (six).

## All four

- Left in the middle by Escape, by Done, and after a piece was taken away and brought back, everything is as it was: M (three).
- Every edit is one undo step, and undo and redo in Steps go through them: M "every edit is one undo step ...".
- With symmetry on, and with their pieces deleted: M (two).
- Cancel on a fix brings the step back with its view, note and sub-build: M "Cancel on a fix ...".
- `edit_brick_steps` takes `sub`, `sub_build`, `name`, `note` and `view`, each with a dry run: S, N and V "an assistant ...".
- The strip of ten buttons gives each 44 px: NL; P "the strip fits every screen ...".
- On a screen lower than 480 the strip keeps to one row, with "…" for the rest: P "on a low screen the editor keeps to one row ...".
- Where the bars leave next to nothing free a sub-build is still seen from near enough: NV "where the bars leave little or nothing free ...".
- The tool refuses a wrong projection, another key in a view and a name of more than 60 characters, in every operation:
  `e2e/webmcp-fields.spec.js` "an edit of the steps that names what is not there ...". A file is read as forgivingly as before.
- The live region is one from the start: N "the place where a screen reader hears the steps ...".
- The picture of the build is whole while a sub-build stands on the plate: S "the picture of the build ...".
