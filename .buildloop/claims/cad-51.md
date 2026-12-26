# Claims

Tests are in `tests/windows-doors.test.js` where no file is named. "Each frame" means the window with its pane and the door
with its leaf.

- Seven parts more: `wf22`, `wf43` with its pane `wp43`, `df46` with its leaf `dl46`, and the brackets `ku12` and `kd12`; 83 in
  all. The two jumpers were there. "it stands on four sockets, has two studs, and takes what fits its opening", "the small window is
  one box, ...", "a bracket up stands as a plate does, ...", "a bracket down hangs over the edge of whatever has a stud on top, ...".
- What goes into a frame is held by its rail at each of four turns and by nothing else: "what goes into it is held by its rail
  at every turn, and by nothing else".
- Pointed at a frame, through its opening, or within two studs of it, a pane or a leaf stands in it at once, turned to fit: "what
  goes into it is put there from ...", "only an empty one in reach of the pointer is taken, and Alt or an offset takes the exact
  spot", "half a stud off, on a jumper, it is found as well, and Tab starts there", "a pane does not go into a door nor a leaf into a
  window: ...". By mouse `e2e/parts.spec.js`, "a pane and a leaf go into the frames that the pointer looks through, ..."; by finger
  `e2e/phone-windows.spec.js`.
- The two move, turn, mirror, copy, repeat, take patterns and symmetry, and fall as one when both are picked: "with what is in it,
  it moves, ...", "linked patterns and live symmetry carry the two, ...", "the two fall together, and what stood in it comes down when
  the frame goes", "gravity keeps it hung from a wall, with what is in it, over nothing".
- Steps, Check and Replace: "steps put it down before what goes into it ...", "replaced by a wall and back it stays in its place,
  and is refused while something is in it".
- A bracket in a mirror is the same bracket turned round, as it is drawn: "a bracket in the mirror is itself turned round, ...".
  A bracket under everything: "what stands on one is held by its two studs or by none".
- Pointed at the top or the side of what has studs, a bracket down goes over the edge: "pointed at the top of a brick or its side,
  ...", "a bracket down goes over the edge of what stands half a stud off, of a jumper, and of another bracket".
- The help says that building sideways on brackets is not in the studio yet (at 320x568 its two columns overlap and it cannot be read): `e2e/commands-settings.spec.js`,
  `e2e/phone-windows.spec.js`. "side" finds no bracket: `tests/catalog.test.js`.
- A jumper stacks on a jumper and a 1 x 2 stands square on a small one: "a tower of twenty jumpers ...", "a small brick stands
  square on the stud of a small jumper, ...".
- What the studio writes after a fall opens again: "what a fall leaves opens again, from every height, on studs, on smooth tops
  and on the plate", and `tests/identical.test.js`, which names that difference (M19) and no other.
- A build with one of the seven is a file of version 7. Every other is written as before, to the byte: "a build is written as
  version 7 while it has one of these parts, ...", `tests/identical.test.js`. A studio that does not know 7 calls it newer:
  "a link carries them, ...".
- LDraw has no counterpart for the seven and the report names each: "LDraw has no counterpart for them: ...". glTF has them at every
  turn: `tests/gltf.test.js`, "every part in every turn stands where the scene draws it, at its real size".
- An assistant can place them and is told why one does not fit: `e2e/webmcp-fields.spec.js`, "an assistant puts a pane into a window
  and hangs a bracket, ...".
- The small picture of a tall part is no higher than that of the panel, and every older one is as it was:
  `tests/catalog-drawing.test.js`.
- Every row is held to the slow model: `tests/predicates.test.js`, `tests/new-parts-random.test.js`, `tests/mould.test.js`.
  `tests/rows-pending.js` is gone.
- Of two windows in a row a pane goes into the one in front, into none that is hidden or behind the camera, and in with nothing
  at all behind the opening: `e2e/parts.spec.js`, "of two windows in a row ...", "a window at the back ...", "a pane goes into
  no window that is hidden".
- What is said of a bracket that only rests is true: "a bracket down that only rests is not said to be on a smooth top, ...".
