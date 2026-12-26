# Claims

Tests are in `tests/offsets.test.js` where no file is named.

- A piece may stand half a stud on along x, z or both, written `dx: 10` and `dz: 10`. Every rule sees it where it is: "10 in dx
  or dz moves a piece half a stud, and it covers every whole cell it reaches into", "a piece half a stud off is found by
  whatever could touch it, and nothing else is", "the connectors of a piece stand where the piece does".
- Zero is never stored and any other offset is refused: "zero is no offset: no way into the document stores one", "any other
  offset is refused and changes nothing".
- A build with an offset is a file of version 5, and one without is not: "a build with an offset is written as version 5, says
  its plate, and comes back as it was", "the version follows the pieces: ...". In versions 1 and 2 the two fields stay nobody's,
  a 10 included, and in 3 and 4 they are refused as before: "in a file of version 1 or 2 the two fields are nobody's: ...",
  "version 5 takes 10 and 0 for an offset and nothing else; versions 3 and 4 take none".
- Half a stud off, a piece cannot stand on the plate, and is told so. It can on the table and on another piece: "no part stands
  half a stud off on a plate, one that stands on another piece does, and a table takes them all". One that is there already
  (it fell) moves by whole studs: "a piece that fell half a stud off onto the plate stays so, ...". A table build with one is not
  put on a plate: "a build with a piece between the studs is not put on a plate, and the reason says so", and through the
  screen `e2e/offsets.spec.js`, "a build with a piece half a stud off on the table does not go back to a plate with studs".
- A build without offsets behaves, saves and is solved as before: `tests/identical.test.js` with `BRICKLAB_FULL=1`.
- Turns, mirrors, moves, copies, arrays, circles, twins, symmetry and patterns are exact: "four turns bring a group with halves
  home, ...", "a mirror is exact and undoes itself, ...", "a move by halves is exact, ...", "copies, arrays and circles carry the
  half", "symmetry puts the image of a half where a mirror would, ...", "the copies of a pattern stand off as their source does,
  ...", "a pivot that went half a stud along with its pieces turns them as it did before", "a twin made at the exact side ...".
- Two jumper plates, `j12` and `j22`, and what is pointed at one snaps to its stud: "a 1 x 1 dragged onto a jumper snaps to its
  stud, ...", by mouse `e2e/offsets.spec.js`, "a 1 x 1 pointed at a jumper goes onto its stud, is saved as version 5 and is there
  after a reload", by finger `e2e/phone-offsets.spec.js`, "a tap on a jumper aims a 1 x 1 at its stud, ...".
- Whole studs come first, and no half is looked at where nothing is off the cells: "a place on whole studs that is free is taken,
  ...", "no half is tried where nothing is off the cells: ...". Tab goes round the halves too: "Tab goes round the places ...",
  held to a slow search in `tests/alternatives.test.js`.
- Half steps, a workshop setting that is off at first, makes arrows, steppers, handles, the piece in hand and the Move bar of a
  phone go by half a stud, and the hint says so: `e2e/offsets.spec.js`, "the switch turns half steps on, ...", "the handles go by
  halves ...", "with half steps on a piece in hand goes to the nearest half on the table"; `e2e/phone-offsets.spec.js`, "half
  steps are a switch in the settings, ...", "the settings fit every screen, ...".
- X and Z are shown and typed with halves, height is not: "the fields show and take a half, and height does not". All three at
  once: "Move selection by takes all three at once: ...". Measure: "Measure counts halves", in both files.
- The scene shows a piece where it stands: `e2e/offsets.spec.js`, "the outline, the handles and the wheel are where the piece
  stands"; `e2e/files.spec.js` with the two new fixtures.
- Assistants can add, move and take back a half, and get the reason: "an assistant adds, moves and takes back a half, ...".
- Links, LDraw and glTF carry it: "a link carries halves in few characters, ...", "LDraw: a half is ten units, written and read
  exactly, for every part it knows at every turn", "LDraw: a piece that fell half a stud off onto the plate comes back where it lies, alone
  or not", "glTF: a piece stands half a stud on"; `tests/share.test.js`, form 3.
