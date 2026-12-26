# Claims

Node tests: `tests/repair.test.js` (R), `tests/symmetry-edits.test.js` (YE).
Browser tests: `e2e/ghosts.spec.js` (G), `e2e/fixes.spec.js` (F), `e2e/phone-fixes.spec.js` (PF), `e2e/symmetry.spec.js` (S),
`e2e/phone-symmetry.spec.js` (PS).

## Several ghosts

- One ghost is the mesh that was always there, and more are made when they are first asked for, on both renderers: G "one ghost costs
  what it did, ..." (twice). The counters of `e2e/render-cost.spec.js` hold unchanged.
- No ghost is in a picture of the build: G "no ghost is in a picture ...".

## Fixes

- Floating pieces drop, tiles under loose pieces become plates, a long overhang gets a support, a pattern that cannot regenerate is
  dissolved: R, one test or more for each.
- A repair that is offered puts right what it says, makes no new error, and is held with gravity on: R "over random builds ...",
  "gravity on: ...". A finding that no longer holds has none: R "a finding that no longer holds ...".
- It is seen on the build before it is made, changes nothing until then, is one step, and the finding is gone: F "Fix shows what would
  fall where, ...", "a tile is drawn as the plate it would be, ...".
- Weak, separate and parameter findings have no Fix, and one with no safe repair says what to do by hand: F "a finding with no safe fix ...".
- An edit, an undo or anything else that is asked for ends it: F "a fix is let go of when ...", "a press on Fix after the build has
  changed ...". Two presses make one fix: F "Apply pressed twice ...". Ctrl and Alt edit nothing under it: F "a key with Ctrl or Alt ...".
- Hidden pieces and the section plane make way: F "hidden pieces and the section plane ...".
- `check_brick_build` with `repairs` gives the operations `edit_brick_build` takes: F "an assistant is told the repair ...".
- 44 px on every phone: PF (two).
- A drop may bring warnings, and then the bar says for how many pieces before Apply, and the tool gives it as `brings`: R "a drop that
  brings warnings ...", "over random builds ..."; F "the bar says before Apply ...". A fix for a warning brings none: R.
- The number in the label is that of the pieces that are moved, swapped or added, copies among them, in the bar, the message, the undo
  label and the tool: R in every repair, "the number in the label ..."; F "the bar, the message, Undo ...".
- Cancel and Esc give back the hidden pieces, the section plane, the tool, the selection and the step that was shown: F "Cancel and Esc
  give back ...", "Cancel goes back to the step ...". Apply, an edit or another command does not. The camera stays, and an exploded view,
  a wheel or a piece in hand is not taken up again.
- What a repair looks at, one small build for each: R "a repair looks at locks, copies, ...", "of two broken patterns ...".
- Enter held down makes no fix, and what a fix added is selected: F "Enter held down ...".

## Live symmetry

- Copy, then nudge: the half picked first leads, repeated arrows are one step: YE "copy, then nudge: ..."; S "copy, then nudge: ...".
  In a group the clicked piece leads, and typed places are those of its side: S "a group across the plane ...".
- After every edit the build is its own mirror image where it was before, or it is said which piece was left and why: YE "through 500
  random edits ..." with a checker of its own (`tests/support/mirror.js`), which also checks the number or the name in the message; S "a long random session with every tool ..."; YE "a piece that
  ends up alone is named, ...", "linked copies and what falls ...", "an image that is so already ..."; S "what is left alone is told ...",
  "gravity and undo say ...".
- Who has an image is settled when a run of moves begins: the presses of an arrow key that are one step, or presses on the wheel less than
  1.2 s apart. A piece that passes the mirror spot of another goes on alone, and ends as one typed move does: YE "a nudged trip past ...",
  "a pair stays one ..."; S "nudged past the mirror spot ...", "the wheel raises and lowers ...". A drag is one edit.
- A stop on the mirror spot of a piece that was no partner before is told: YE "a move that ends on the mirror spot ..."; S "nudged past ...".
- A delete leaves an image that a pattern is made from, with its copies, and says so, on the wheel, by key and through the tool: YE "a
  delete leaves an image ..."; S "a deleted piece leaves an image ...". Asked for by name it goes, as without symmetry.
- With both halves selected, Turn turns the half picked first, by button, key and ring: S "with both halves picked ...".
- On the desktop the Symmetry button is there with every tool, but not in Steps and the exploded view: S "there is one Symmetry button ...".
- The plane stays put in a drag, stays on the plate and ends Steps, and ghosts are judged again after an edit or a move of the plane: S "the
  plane stays put ...", "a ghost is judged ...", "a move of the plane is no edit ..."; PS "a piece that is aimed ...".
- A piece across the plane may stand only where it is its own image: YE "a spot is refused for the image ..."; S "Build shows a ghost on
  each side ...".
- Place, move, turn, nudge, paint, delete, replace, copy, array, drag, typed place and lock reach both sides as one step: S "the wheel
  raises, ...", "a drag is drawn on both sides ...", "paint, finish, replace and the lock ...".
- A locked image refuses the whole edit and nothing changes: S "what is left alone ..."; YE "the wheel dims what its image could not do".
- The cap refuses a pair of which only the image is too many: YE "a pair is refused whole ...".
- An image that an edit puts behind the section plane is told, and its group is let go whole: S "an image that goes behind the section
  plane ...", "what is left alone is told together with ...".
- Off for another build, in no file and in no picture: S "Y goes from off to X ...", "the plane is drawn while ...".
- `edit_brick_build` takes `mirror`, with a dry run, and refuses a wrong one: S "an assistant mirrors an edit ...".
- 44 px on every phone, and a tap aims and places on both sides: PS "the chip and the edit tools ...", "a tap aims ...".
