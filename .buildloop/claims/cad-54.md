# CLAIMS cad-54

Tests named here are in `tests/mould.test.js` unless `looks` is said, which is `tests/looks.test.js`.

## The parts of today

- `dist/src/mould.js` makes each of the 54 parts as 0.12.12's scene makes it, to the byte: positions, normals and
  colours, in order. It does so through `geometry()`, which is the moved code, and through `mould()`, which the scene
  will call. looks, "the module makes every one of those parts as the scene always has, by either of its ways in",
  "there is a hash for every part there was before the parts of file version 3".
- While the scene has its own copy, both copies give the same bytes in everything the renderer is handed, and it is that
  copy the scene keeps for its meshes. Once it has none, it has to import `mould` and make every geometry with it. This
  half is read from the scene's text, comments aside. looks, "the scene's own copy makes the same geometry to the byte, or the scene has no
  copy and uses the module".
- The module imports `./model.js` and nothing else. looks, "the module takes Three as an argument and imports nothing of
  it".
- No part of today is drawn by a new mould. "every row with a drawing flag has one mould, and no part from before has
  any".

## The rows that are waiting

- There are 29, one copy of each, and the lists of each have the lengths and values the parts table will ask for. This
  goes on holding once a row is in the parts table. "a row with a mould of its own has the shape the parts table asks of
  it, and one copy only".
- Each has the size, the studs, the undersides and the listed tubes of the design and the rulings, cell by cell, and
  gives its plates by the half cell where they ask for it. "a row has the size, the studs, the undersides and the tubes
  the design gives it, cell by cell".
- Each has its group and its names, and the three panels say that they have a front. "a row has the group and the names
  the design gives it, and only a panel says that it has a front".
- Each has the studs and the sockets of the design's table. The studs of a frame are over its opening and the stud of a
  jumper is in its middle. "a row has the studs and the sockets the design gives it: over the opening of a frame, in the
  middle of a jumper".

## The drawing against the row, the four checks of section 7.2

- The numbers drawn are those of section 7.1 and of the amendment to the spec. "the numbers of a drawing are the ones
  the design gives its family, in twentieths".
- First check: every cell or half cell claims a plate if and only if there is plastic in it, however little. "a cell or
  half cell claims a plate if and only if there is plastic in it".
- Second check: under every stud, the one of a jumper included, all of its disc is on plastic. "where a row has a stud,
  all of its disc is on plastic".
- Third check: a stud under a hollow is clear of the arches and slopes to within a twentieth of a stud, in the middle of
  a cell and half a stud off it. `i13` and `i23` are the exceptions, by name and by number: 1.68 twentieths. "a stud
  under a hollow stands clear of an arch or a slope to within a twentieth, but for the two long slopes".
- Third check, for the parts cut in plan: the hollows are the cells the cut goes through, every socket and every listed
  tube has plastic over all of a stud, and how far each hollow's middle is from the cut is written down. "a socket or a
  tube has plastic over all of a stud, and in a plan the hollows are the cells the cut goes through", "a stud under a
  cut cell: how far its middle is from the cut, on the plastic or off it", "the wall of a bracket, the cells of which
  are hollow, is clear of a stud under them".
- Fourth check: right and left are mirror images at every turn and along both axes, in outline and in what they say of
  their cells. The corner and cut-corner parts are their own. "an outline is the mirror image of its partner's at every
  turn, or of its own where it has no partner", "partners say the same of their cells, seen in the mirror".
- A pane fills its window and a leaf its doorway. They claim what the frame leaves free, by the half cell. The meshes
  share no volume and touch nowhere, with at most a tenth of a stud of air at each side, at the sill and at the lintel. "a
  pane fills its window and a leaf its doorway, touching nothing, with a line of air at each side, at the sill and at the
  lintel".

## The mesh

- It is the drawing and nothing else. "the body is the drawing: a point well inside one is inside the other, and a point
  well outside is outside", "every flat face of a drawing is in the body as a flat face, in its place or a clearance
  inside it", "a drawing keeps to the box of its part, and what reaches a side of it does so to the last bit".
- No new part has a hole in its surface. Of today's, 12 do (the dome and every part with side holes) and the test names
  them by that rule. "no surface has a hole: every edge is shared by two triangles that run along it in opposite
  directions".
- No face is inside out, and none is lit from the wrong side. "no face is inside out: every triangle faces the way its
  normals say, and a body has its volume inside".
- Every edge that sticks out is rounded as a brick's is, in steps of 24 degrees at most, and the light runs round it
  without a crease. "a body is moulded, not cut: no edge that sticks out is sharp, and the light runs round it without a
  crease".
- The rounding is as wide as a brick's, 0.035 studs, measured at the ends of every body along x, y and z but for the tip
  of a wing. "the edges are as round as a brick's: every body goes flat as far from its ends as a brick does".
- The clearance is a brick's: 0.0225 studs at each side, 0.0175 above and below. "a body keeps the clearance of a brick:
  0.0225 studs at each side and 0.0175 above and below".
- Twice the triangles of the plain brick of its size at most, three times for an arch. "a part has at most twice the
  triangles of the plain brick of its size, arches aside".
- The studs are a brick's studs, to the byte, on the plate the row has them on. "studs stand where the row has them, on
  the plate it has them on, and are the studs of a brick to the byte", "a stud stands on the highest plate its cell
  claims, whichever half of the cell that is in".
- The stud of a jumper is as big as any other and open, as dark inside as today's recesses. "the stud of a jumper is as
  big as any and hollow, with a dark wall and a darker floor".
- A bracket has two of today's side studs on its wall, the same corner for corner to a millionth of a stud. "a bracket has two side studs on its wall, as big as any and
  level with the middle of a brick beside it".
- Drawing a part does not write to its row, gives the same bytes each time and the attributes every part has. "drawing a
  part leaves its row alone and gives the same thing each time, laid out as every part is".
