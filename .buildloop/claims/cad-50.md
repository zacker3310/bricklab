# CLAIMS cad-50

One hinge: in the document, drawn, and turned by hand. Tests are in `tests/joints.test.js` unless another file is named.

- A build without a hinge does what main did: `I-1.` (four tests), `tests/joints-identity.test.js`, against the files that
  `tests/oracle-2.test.js` pins.
- A build that was turned is its closed twin in all but `joints` and `version`, and closed again it is the twin: `I-2 to I-5.`,
  `tests/joints-identity.test.js`.
- Whether two turned pieces meet is decided in whole numbers: `tests/pose.test.js`, and `no floating point is asked for where an
  open hinge is judged`.
- The range of an arm is where it is clear of its post, at every turn of the post: `at every turn of the post an arm mates and has
  the range in which it is clear of it, by whole degrees`.
- A turned part is its plastic and not its box, with `shape.js` unchanged: `the boxes a turned piece is made of are its plastic,
  half cell by half cell, for every part and quarter turn`, and the three tests with frames, arches and brackets.
- A refused edit changes nothing, and one turn is one undo step: `refused()` in every test that names a refusal, `an angle is stored
  as one record, and 0 leaves none`, `turns under one key soon after each other are one undo step`.
- No piece changes sides and neither side moves alone: `one side does not move, turn or go alone`, `no piece changes sides: not by
  grouping, ungrouping or the panel of groups`.
- Nothing is put, copied or dropped into the swing, and the closed place stays free: `nothing is put in the swing, and nothing in
  the closed place, each with its own reason`, `a pattern that would come up in the swing is refused, ...`, `a fall into the swing,
  or that takes the standing side along, is refused; one beside it is not`, `what falls is asked about on all of its way down, and
  not only where it lands`.
- One hinge is open at a time, and no edit leaves a second one on the turning side: `one hinge is open at a time`, `a post that a
  turned arm would hinge on as well is refused, however it is put down`, `a post that would fall to where a turned arm hinges on it
  as well is not let fall`.
- Opening a file never refuses for gravity: `opening never refuses for gravity: a hinge that is not held is closed, the build
  settles, and it is said`. The model says it in `closed`, and the studio in a message.
- Somebody else's `joints` in an older file is kept: `below its version a field called joints is somebody else's: carried, and no
  hinge turns beside it`.
- The work of a turn does not grow with the height of the turning side, and an edit that moves and joins nothing asks nothing about
  collision: `a turn asks for collision once for each cell a piece fills, however high and dense the turning side is`. The times of
  ruling 10 are measured, not a test. See the verify record.
- The faster walk of an open build finds what the plain one finds: `the walk of an open build finds held what a walk without its
  index by height finds`.
- A pattern's copy does not turn, by hand or by file: `a copy of a pattern does not turn, and none turns on one`, `an arm of its own on
  a post that is a copy does not turn, nor one whose side has a copy in it`.
- No hinge is parted in silence by an id or a mirror image: `a hinge is not closed by giving its arm another id`, `a closed hinge whose
  mirror image is none is not mirrored, and the reason is given`, `a second pair is not mirrored apart while the first is open, and
  the reason is the one it has closed`. Halves can still be moved apart: `two halves that are moved apart in one edit go apart, as
  they always could`.
- No piece changes its id while a hinge is open, and a broken batch entry is refused or does nothing: `while a hinge is open no piece is
  given another id, or none`, `an entry without a patch changes nothing, and hides no mirrored pair`, `a half that is no sound piece
  after the edit is an invalid brick, whatever else the edit patches`.
- Both walks stay near the pieces they ask about: `no more pieces are looked at than are near, counted from outside in both walks`.
- What is in the way has one name, whatever the order of the list: `the piece in the way is named by where it stands and not by its
  place in the list`.
- Unknown fields of a joint are kept, and a list that is none is refused: `what a record of a hinge holds beside its own fields is
  carried`, `a list of joints that is none is refused with a reason and throws nothing`.
- `closed` speaks of the last step only: `how many hinges an opening closed is said of that step only`.
- A hinge holds both ways: `a hinge holds both ways: an arm on a leg of its own holds a post in the air`.
- No piece in the way is overlooked by the lookups: `no piece is overlooked for standing in cells the turned one does not come to`.
- Patterns whose copies fall as a hinge opens dissolve, in an edit and in a file: `a pattern whose copies fall when the hinge opens
  dissolves, and what is left opens again`, `a pattern in a turned file whose copies fall as it opens dissolves`.
- A hinge beside every newer thing writes the hinge's number and opens again: `a hinge with all that came later beside it writes the
  number of the hinge, open and closed, and opens again`.
- pins, axles, clips and wheels are designed as the same kind of record and are not proven by this prototype.

Drawn and turned (J4 and J6). Tests are in `e2e/hinge.spec.js` (desktop) unless another file is named.

- A post and an arm are placed from the catalog and turned to 30, 90 and 180 degrees, and the mesh stands where `pose.js` says to
  1e-5: `a post and an arm are placed from the catalog ...`; under a finger, upright and on its side, `a finger sets 30, 90 and 180
  degrees, ...`, `e2e/phone-hinge.spec.js`.
- A click reaches the arm where it is drawn and not where it was, and undo gives every pixel of the build back: `a click reaches the
  arm where it is drawn ...`; `the arm is picked where it is drawn and not where it was, ...`, `e2e/phone-hinge.spec.js`.
- A dragged pair is drawn where it will be when it is let go: `while a turned pair is dragged ...`.
- A brick in the swing refuses the angles at which `meets()` says they meet, and nothing changes: `a brick in the swing refuses ...`.
- The buttons go by fifteen degrees, a run is one undo step, Close and undo take it back, a reload keeps it: `the buttons go by ...`.
- The field and the palette's form say what is wrong and stay open: `the field says what is wrong with an angle ...`.
- The keyboard reaches the row: `Tab reaches the row and Enter works it`.
- Every control of the touch strip is 44 px or more, on the screen and off every other: `on a touch screen every control ...`,
  `tests/hinge-panel.test.js`; `the strip is large enough for a finger on every screen`, `e2e/phone-hinge.spec.js`.
- An assistant turns a hinge, with a dry run that gives the same words: `an assistant turns a hinge, ...`.
- What is refused is said, and changes nothing: `a group that a turned hinge needs ...`, `gravity that cannot come on ...`, `taking away
  what holds an open hinge ...`.
- A 3D model has the hinge as it is drawn, an LDraw file has it closed and says so, a link keeps it, and the booklet looks at it where
  it is: `tests/hinge-out.test.js`.
- Sections, frames, boxes and views go by the drawn place: `tests/turned.test.js`.

- After the review and joined with 0.12.53: a refused move between groups is told in a dry run and for real; a turn gives the card another
  picture; the open hinge comes first; X, Y and Z are behind More on a phone on its side; the studio says that only grouped pieces turn;
  files are version 9 (`hinge-v9.bricklab`). Tests and evidence in `.buildloop/verify/cad-50.md`, first part.

For the integrator: the version number, the times on a quiet Mac, and Linux pictures. `dist/sw.js` lists the six files, and
`HINGE_VERSION` is 9.
