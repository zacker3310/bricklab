# Claims

- A build stands on a plate of 16, 32, 48 or 64 studs, or on a bare table of 128: `tests/space.test.js`, "a plate goes as far
  as its size with its middle at zero, the table 64 studs, and a build is 96 plates high".
- Changing the plate is one undo step: `tests/plate.test.js`, "another plate is one undo step, and choosing the one there is
  changes nothing", and through the screen `e2e/plate.spec.js`, "the chip opens the plates, one press changes the plate, and
  one undo brings it back".
- A plate that pieces would be off is refused, changes nothing and names them: "a change that would leave pieces off the plate
  is refused, names them and gives their ids", "a refusal names three kinds of piece at most", "a pattern whose copies reach
  past a smaller plate holds the plate, though its source would fit", "locked pieces stay where they are ...". The dialog
  shows them: "a plate that is too small says which pieces are off it, changes nothing, and shows them".
- Pieces and the plate they need can go in one step: "pieces and the plate they need go in one step, and are judged by the
  plate that is to be".
- What has no room for a stud under it stands on the table and not on a plate, and is named when a plate is put under it:
  "what has no room for a stud under it stands on the table, and not on a plate".
- Edits far out go as they do in the middle: "edits far out on a large plate and on the table go as they do in the middle".
- A build on the 32 plate with nothing newer is written byte for byte as before, one on another as version 4 with `plate`
  always there: "a build on the default plate is written as ever, and one on another says so in a file of version 4", and
  every file of `tests/fixtures.test.js`. A `plate` that an older file had is kept as somebody else's: "a field called plate
  in a file of an earlier version is somebody else's, and is kept".
- An empty build on another plate is a build: "an empty build on another plate is not empty, and one on the default plate is".
- Plates travel in LDraw files and in links: "LDraw brings a build back on its plate, ..." and `e2e/plate.spec.js`, "a link
  carries the plate, and an empty build on another plate is worth one". Versions too: "a version from another plate is
  restored with its plate, in one step".
- No size of the plate is spelled outside the model: `tests/space.test.js`, "no file of the studio spells the size of the
  plate, its edges or the height limit but the model, once" (it lists what is allowed) and "nothing in the interface spells
  the size of a plate".
- On 32 the scene has the numbers it always had: `tests/stage.test.js`, "on 32 studs every number is the one the scene always
  had" and "the builds there are keep the views of their plate, to the last bit"; the pictures of `e2e/parts.spec.js`.
- Shadows reach the far corner of the largest plate and the edge of the table, on both renderers, and are drawn anew when the
  plate changes: `e2e/plate.spec.js`, "a build at the far corner of the largest plate has its shadow, and an edit draws it
  anew" and its two sisters; `tests/stage.test.js`, "at every width each view is inside the limits, ...".
- Home shows a tall build to its top on every plate: "a build too tall for a view is framed whole from the same side, on every
  plate" and `e2e/plate.spec.js`, "Home shows a tower to its top on ...".
- It can be chosen with the mouse, the keyboard and a finger: "the plate can be chosen without a mouse: from the palette, with
  Tab and Enter", and `e2e/phone-plate.spec.js`, "a tap in the menu and one on a card change the plate, ..." and "the menu and
  the plates fit every screen, with controls a finger can hit".
- An assistant reads the plate, tries another and changes it: "an assistant reads the plate, tries another and changes it in
  one step".
- An undo in the middle of a drag, many changes in one frame, a full device: the tests of those names in `e2e/plate.spec.js`.
